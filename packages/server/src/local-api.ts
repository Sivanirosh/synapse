import {
  createAiSdkOpenAiCompatibleModelGateway,
  createConfiguredLocalModelGateway,
  createInMemoryLearningEvidenceStore,
  createLearningEvidenceStore,
  createModelBackedAgentRuntime,
  createStudyCommitToolRegistry,
  resetSynapseSqliteDatabase,
  restoreSynapseSqliteBackup,
  runFeedbackJob,
  type SynapsePersistenceStore
} from "@synapse/adapters";
import { dirname, join } from "node:path";
import { homedir } from "node:os";
import type { ChatDockThread, LocalModelProfile, ModelConnectionConfig, UpdateModelConnectionRequest } from "@synapse/contracts";
import { ModelGatewayError, type ModelGateway, type ModelGatewayRequest, type ModelGatewayResponse } from "@synapse/domain/model-gateway";
import type { AgentRuntime } from "@synapse/domain/agent-runtime";
import type { PromptFormat, RetrievalFacet } from "@synapse/domain";
import { isDue } from "@synapse/domain";
import {
  checkLocalModelRoute,
  createLocalModelRuntimeController,
  createChatTurnRoute,
  createHealthStatus,
  archiveStudyContextDeckRoute,
  createStudyContextDeckRoute,
  deleteLocalModelRoute,
  getDashboardRoute,
  getAuthoringRunRoute,
  getFeedbackJobRoute,
  getOpenLearnerModelRoute,
  getReviewCardRoute,
  getSemanticIndexStatusRoute,
  getStudyContextDeckRoute,
  getStudyContextStatisticsRoute,
  getLocalModelLibraryRoute,
  getSettingsStorageRoute,
  importLocalModelRoute,
  LocalModelRuntimeRouteError,
  LocalModelLibraryRouteError,
  type LocalModelRuntimeController,
  continueChatApprovalRoute,
  completeTeachBackAttemptRoute,
  discardAuthoringCandidateRoute,
  listAuthoringCandidatesRoute,
  listDeckReviewCardsRoute,
  listStudyContextDecksRoute,
  listVersionedSkillAssetsRoute,
  openLocalModelFolderRoute,
  openChatDockRoute,
  previewAuthoringRunRoute,
  proposeTeachBackGapCandidateRoute,
  querySemanticMemoryIndexRoute,
  ratifyRetrievalFacetRoute,
  readLocalModelLibrary,
  rebuildSemanticMemoryIndexRoute,
  resetSettingsStorageRoute,
  restoreSettingsStorageRoute,
  renameStudyContextDeckRoute,
  sendAuthoringCandidateToRatificationRoute,
  sendChatDockTurnRoute,
  createSettingsStorageBackupRoute,
  selectLocalModelRoute,
  scanLocalModelLibraryRoute,
  startAuthoringRunRoute,
  startFeedbackJobRoute,
  getLatestTeachBackAttemptRoute,
  startReviewFollowUpThreadRoute,
  startReviewSessionRoute,
  submitCalibrationOutcomeRoute,
  submitLearnerResponseRoute,
  submitMemoryOutcomeRoute,
  submitTeachBackExplanationRoute,
  startTeachBackAttemptRoute,
  updateAuthoringCandidateRoute
} from "./routes/index.ts";

const JSON_HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET,POST,PATCH,DELETE,OPTIONS",
  "access-control-allow-headers": "content-type"
};

const DEFAULT_NOW = "2026-05-31T12:00:00.000Z";
const DEFAULT_LLAMA_CPP_BASE_URL = "http://127.0.0.1:8081";
const DEFAULT_OLLAMA_BASE_URL = "http://127.0.0.1:11434";
const DEFAULT_OPENAI_COMPATIBLE_BASE_URL = "https://api.openai.com/v1";

export type SynapseLocalApiOptions = {
  readonly store?: SynapsePersistenceStore;
  readonly modelGateway?: ModelGateway;
  readonly agentRuntime?: AgentRuntime;
  readonly localModelRuntime?: LocalModelRuntimeController;
  readonly openLocalModelFolder?: (modelDirectory: string) => boolean;
  readonly now?: string;
  readonly seedDemoData?: boolean;
  readonly databasePath?: string;
  readonly modelDirectory?: string;
  readonly env?: Readonly<Record<string, string | undefined>>;
};

type RuntimeDatabaseMode = "persistent" | "memory-test" | "injected";

export type SynapseLocalApi = {
  readonly store: SynapsePersistenceStore;
  readonly modelGateway: ModelGateway;
  readonly agentRuntime: AgentRuntime;
  readonly handle: (request: Request) => Promise<Response>;
};

export function createSynapseLocalApi(options: SynapseLocalApiOptions = {}): SynapseLocalApi {
  const env = options.env ?? process.env;
  const now = options.now ?? DEFAULT_NOW;
  const databasePath = options.databasePath ?? env.SYNAPSE_DB;
  const modelDirectory = options.modelDirectory ?? resolveDefaultModelDirectory(env);
  const databaseMode: RuntimeDatabaseMode = options.store
    ? "injected"
    : databasePath === ":memory:" || !databasePath
      ? "memory-test"
      : "persistent";
  let store =
    options.store ??
    (databasePath
      ? createLearningEvidenceStore(databasePath)
      : createInMemoryLearningEvidenceStore());
  let modelConnection = createModelConnectionState(env);
  let modelGateway = options.modelGateway ?? createModelGatewayForConnection(modelConnection, env);
  const seedDemoData = options.seedDemoData ?? parseBooleanEnv(env.SYNAPSE_DEMO_DATA ?? env.SYNAPSE_SEED_DEMO_DATA ?? env.SYNAPSE_SEED_DEMO, false);
  const appVersion = env.SYNAPSE_APP_VERSION ?? "0.0.0";
  const defaultBackupDirectory =
    databaseMode === "persistent" && databasePath ? join(dirname(databasePath), "backups") : undefined;
  const threads = new Map<string, ChatDockThread>();
  const pendingReviewSessionStarts = new Map<string, Promise<{ readonly status: number; readonly body: unknown }>>();
  const localModelRuntime = options.localModelRuntime ?? createLocalModelRuntimeController({
    env,
    now: () => new Date().toISOString()
  });

  if (seedDemoData) {
    seedDemoStudyMemory(store, now);
  }

  function createAgentRuntime() {
    return options.agentRuntime ?? createModelBackedAgentRuntime({
      store,
      modelGateway,
      toolRegistry: createStudyCommitToolRegistry(store),
      model: env.SYNAPSE_CHAT_MODEL ?? env.SYNAPSE_MODEL,
      timeoutMs: parseOptionalPositiveNumber(env.SYNAPSE_CHAT_TIMEOUT_MS ?? env.SYNAPSE_MODEL_TIMEOUT_MS)
    });
  }

  let agentRuntime = createAgentRuntime();

  return {
    get store() {
      return store;
    },
    get modelGateway() {
      return modelGateway;
    },
    get agentRuntime() {
      return agentRuntime;
    },
    async handle(request: Request): Promise<Response> {
      if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: JSON_HEADERS });

      const url = new URL(request.url);
      const parts = url.pathname.replace(/^\/api\/?/, "").split("/").filter(Boolean);

      try {
        if (request.method === "GET" && parts.length === 0) {
          return json(createApiIndex());
        }

        if (request.method === "POST" && parts.length === 2 && parts[0] === "test" && parts[1] === "reset") {
          if (env.SYNAPSE_MODEL_RUNTIME !== "deterministic") {
            return jsonError("test_reset_unavailable", "Test reset is available only for deterministic local API runs", 403);
          }
          if (databaseMode !== "memory-test") {
            return jsonError("test_reset_unavailable", "Test reset is available only for explicit memory-test local API runs", 403);
          }
          store = createInMemoryLearningEvidenceStore();
          threads.clear();
          pendingReviewSessionStarts.clear();
          if (seedDemoData) seedDemoStudyMemory(store, now);
          agentRuntime = createAgentRuntime();
          return json({ ok: true });
        }

        if (request.method === "GET" && parts.length === 1 && parts[0] === "health") {
          return json(createHealthStatus(createRuntimeHealth()));
        }

        if (request.method === "GET" && parts.length === 2 && parts[0] === "settings" && parts[1] === "storage") {
          return routeResponse(getSettingsStorageRoute(createStorageRouteRequest()));
        }

        if (request.method === "GET" && parts.length === 2 && parts[0] === "settings" && parts[1] === "local-models") {
          return routeResponse(getLocalModelLibraryRoute({ modelDirectory }));
        }

        if (request.method === "POST" && parts.length === 3 && parts[0] === "settings" && parts[1] === "local-models" && parts[2] === "import") {
          const route = await importLocalModelRoute({
            modelDirectory,
            formData: await request.formData(),
            now
          });
          applySelectedLocalModel(route.body.selectedProfile);
          return json({
            localModels: route.body.localModels,
            modelConnection: redactModelConnection(modelConnection)
          }, route.status);
        }

        if (request.method === "POST" && parts.length === 3 && parts[0] === "settings" && parts[1] === "local-models" && parts[2] === "scan") {
          const route = scanLocalModelLibraryRoute({
            modelDirectory,
            now,
            modelConnection: redactModelConnection(modelConnection)
          });
          if (route.body.selectedProfile) {
            applySelectedLocalModel(route.body.selectedProfile);
          }
          return json({
            localModels: route.body.localModels,
            modelConnection: redactModelConnection(modelConnection),
            registeredCount: route.body.registeredCount,
            missingCount: route.body.missingCount
          }, route.status);
        }

        if (request.method === "POST" && parts.length === 3 && parts[0] === "settings" && parts[1] === "local-models" && parts[2] === "open-folder") {
          return routeResponse(openLocalModelFolderRoute({
            modelDirectory,
            opener: options.openLocalModelFolder
          }));
        }

        if (request.method === "PATCH" && parts.length === 4 && parts[0] === "settings" && parts[1] === "local-models" && parts[3] === "select") {
          const route = selectLocalModelRoute({
            modelDirectory,
            modelId: decodeURIComponent(parts[2]!)
          });
          applySelectedLocalModel(route.body.selectedProfile);
          return json({
            localModels: route.body.localModels,
            modelConnection: redactModelConnection(modelConnection)
          }, route.status);
        }

        if (request.method === "DELETE" && parts.length === 3 && parts[0] === "settings" && parts[1] === "local-models") {
          const route = deleteLocalModelRoute({
            modelDirectory,
            modelId: decodeURIComponent(parts[2]!),
            body: await requiredJson(request),
            modelConnection: redactModelConnection(modelConnection),
            isRuntimeUsingModel: (modelId) => localModelRuntime.isUsingModel(modelId)
          });
          if (modelConnection.model === decodeURIComponent(parts[2]!)) {
            modelConnection = updateModelConnectionState(modelConnection, {
              model: defaultModelForRuntime("llama.cpp")
            });
            if (!options.modelGateway) {
              modelGateway = createModelGatewayForConnection(modelConnection, env);
              agentRuntime = createAgentRuntime();
            }
          }
          return json({
            localModels: route.body.localModels,
            modelConnection: redactModelConnection(modelConnection)
          }, route.status);
        }

        if (request.method === "GET" && parts.join("/") === "local-model/runtime") {
          return json({ runtime: localModelRuntime.status() });
        }

        if (request.method === "POST" && parts.join("/") === "local-model/runtime/start") {
          const body = await optionalJson<{ readonly modelId?: string; readonly port?: number; readonly contextSize?: number }>(request);
          const runtime = await localModelRuntime.start({
            profile: getSelectedLocalModelProfile(typeof body.modelId === "string" ? body.modelId : undefined),
            body
          });
          const selectedProfile = getSelectedLocalModelProfile(runtime.modelId);
          if (selectedProfile) {
            applySelectedLocalModel(selectedProfile, runtime.baseUrl);
          }
          return json({ runtime });
        }

        if (request.method === "POST" && parts.join("/") === "local-model/runtime/stop") {
          return json({ runtime: await localModelRuntime.stop() });
        }

        if (request.method === "POST" && parts.join("/") === "local-model/runtime/restart") {
          const body = await optionalJson<{ readonly modelId?: string; readonly port?: number; readonly contextSize?: number }>(request);
          const runtime = await localModelRuntime.restart({
            profile: getSelectedLocalModelProfile(typeof body.modelId === "string" ? body.modelId : undefined),
            body
          });
          const selectedProfile = getSelectedLocalModelProfile(runtime.modelId);
          if (selectedProfile) {
            applySelectedLocalModel(selectedProfile, runtime.baseUrl);
          }
          return json({ runtime });
        }

        if (request.method === "POST" && parts.join("/") === "local-model/runtime/check") {
          return json({ runtime: await localModelRuntime.check() });
        }

        if (request.method === "POST" && parts.length === 3 && parts[0] === "settings" && parts[1] === "storage" && parts[2] === "backup") {
          return routeResponse(createSettingsStorageBackupRoute({
            ...createStorageRouteRequest(),
            body: await optionalJson(request)
          }));
        }

        if (request.method === "POST" && parts.length === 3 && parts[0] === "settings" && parts[1] === "storage" && parts[2] === "restore") {
          return routeResponse(restoreSettingsStorageRoute({
            ...createStorageRouteRequest(),
            body: await requiredJson(request)
          }));
        }

        if (request.method === "POST" && parts.length === 3 && parts[0] === "settings" && parts[1] === "storage" && parts[2] === "reset") {
          return routeResponse(resetSettingsStorageRoute({
            ...createStorageRouteRequest(),
            body: await requiredJson(request)
          }));
        }

        if ((request.method === "GET" || request.method === "POST") && parts.join("/") === "local-model/check") {
          return routeResponse(
            await checkLocalModelRoute({
              modelGateway,
              body: request.method === "POST" ? await optionalJson(request) : undefined
            })
          );
        }

        if (request.method === "GET" && parts.length === 1 && parts[0] === "model-connection") {
          return json({ modelConnection: redactModelConnection(modelConnection) });
        }

        if (request.method === "PATCH" && parts.length === 1 && parts[0] === "model-connection") {
          modelConnection = updateModelConnectionState(modelConnection, await requiredJson<UpdateModelConnectionRequest>(request));
          if (!options.modelGateway) {
            modelGateway = createModelGatewayForConnection(modelConnection, env);
            agentRuntime = createAgentRuntime();
          }
          return json({ modelConnection: redactModelConnection(modelConnection) });
        }

        if (request.method === "GET" && parts.length === 1 && parts[0] === "dashboard") {
          return routeResponse(getDashboardRoute({ store, now }));
        }

        if (request.method === "GET" && parts.length === 1 && parts[0] === "decks") {
          return routeResponse(listStudyContextDecksRoute({ store, now }));
        }

        if (request.method === "GET" && parts.length === 3 && parts[0] === "decks" && parts[2] === "review-cards") {
          return routeResponse(
            listDeckReviewCardsRoute({
              store,
              deckId: parts[1]!,
              query: Object.fromEntries(url.searchParams),
              now
            })
          );
        }

        if (request.method === "GET" && parts.length === 2 && parts[0] === "review-cards") {
          return routeResponse(
            getReviewCardRoute({
              store,
              reviewCardId: parts[1]!,
              now
            })
          );
        }

        if (request.method === "GET" && parts.length === 5 && parts[0] === "review-cards" && parts[2] === "teach-back" && parts[3] === "attempts" && parts[4] === "latest") {
          return routeResponse(
            getLatestTeachBackAttemptRoute({
              store,
              reviewCardId: parts[1]!
            })
          );
        }

        if (request.method === "POST" && parts.length === 4 && parts[0] === "review-cards" && parts[2] === "teach-back" && parts[3] === "attempts") {
          return routeResponse(
            startTeachBackAttemptRoute({
              store,
              reviewCardId: parts[1]!,
              now
            })
          );
        }

        if (request.method === "POST" && parts.length === 4 && parts[0] === "teach-back" && parts[1] === "attempts" && parts[3] === "explanation") {
          return routeResponse(
            await submitTeachBackExplanationRoute({
              store,
              modelGateway,
              attemptId: parts[2]!,
              now,
              body: await requiredJson(request)
            })
          );
        }

        if (request.method === "POST" && parts.length === 4 && parts[0] === "teach-back" && parts[1] === "attempts" && parts[3] === "summary") {
          return routeResponse(
            await completeTeachBackAttemptRoute({
              store,
              modelGateway,
              attemptId: parts[2]!,
              now
            })
          );
        }

        if (request.method === "POST" && parts.length === 4 && parts[0] === "teach-back" && parts[1] === "attempts" && parts[3] === "gap-candidate") {
          return routeResponse(
            proposeTeachBackGapCandidateRoute({
              store,
              attemptId: parts[2]!,
              now
            })
          );
        }

        if (request.method === "GET" && parts.length === 1 && parts[0] === "study-contexts") {
          return routeResponse(listStudyContextDecksRoute({ store, now }));
        }

        if (request.method === "POST" && parts.length === 1 && parts[0] === "study-contexts") {
          return routeResponse(
            createStudyContextDeckRoute({
              store,
              now,
              body: await requiredJson(request)
            })
          );
        }

        if (request.method === "GET" && parts.length === 2 && parts[0] === "study-contexts") {
          return routeResponse(
            getStudyContextDeckRoute({
              store,
              studyContextId: parts[1]!,
              now
            })
          );
        }

        if (request.method === "PATCH" && parts.length === 2 && parts[0] === "study-contexts") {
          return routeResponse(
            renameStudyContextDeckRoute({
              store,
              studyContextId: parts[1]!,
              now,
              body: await requiredJson(request)
            })
          );
        }

        if (request.method === "POST" && parts.length === 3 && parts[0] === "study-contexts" && parts[2] === "archive") {
          return routeResponse(
            archiveStudyContextDeckRoute({
              store,
              studyContextId: parts[1]!,
              now
            })
          );
        }

        if (request.method === "GET" && parts.length === 1 && parts[0] === "contexts") {
          const response = listStudyContextDecksRoute({ store, now });
          return json({ contexts: response.body.contexts });
        }

        if (request.method === "GET" && parts.length === 2 && parts[0] === "contexts") {
          const response = getStudyContextDeckRoute({
            store,
            studyContextId: parts[1]!,
            now
          });
          if ("error" in response.body) return routeResponse(response);
          return json({ context: response.body.deck });
        }

        if (request.method === "PATCH" && parts.length === 3 && parts[0] === "contexts" && parts[2] === "language") {
          const body = await requiredJson<{ readonly studyLanguage: string }>(request);
          return json({
            context: toContextSummary(
              store,
              store.updateStudyContextLanguage({
                studyContextId: parts[1]!,
                studyLanguage: body.studyLanguage
              }).id,
              now
            )
          });
        }

        if (request.method === "GET" && parts.length === 3 && parts[0] === "contexts" && parts[2] === "authoring-workspace") {
          return json({ workspace: createAuthoringWorkspace(store, parts[1]!, now) });
        }

        if (request.method === "GET" && parts.length === 2 && parts[0] === "authoring" && parts[1] === "workspace") {
          const studyContextId = url.searchParams.get("studyContextId");
          if (!studyContextId) return jsonError("study_context_required", "studyContextId query parameter is required", 409);
          return json({ workspace: createAuthoringWorkspace(store, studyContextId, now) });
        }

        if (request.method === "POST" && parts.length === 3 && parts[0] === "contexts" && parts[2] === "sources") {
          const body = await requiredJson<{
            readonly title?: string;
            readonly body: string;
            readonly contentType?: "text/plain" | "text/markdown";
          }>(request);
          const entry = store.addSourceInboxEntry({
            studyContextId: parts[1]!,
            title: body.title,
            body: body.body,
            contentType: body.contentType ?? "text/markdown"
          });
          const normalized = store.normalizeSourceInboxEntry({ sourceInboxEntryId: entry.id });

          if (normalized.source) {
            store.promoteSourceToAuthority({ sourceId: normalized.source.id });
          }

          return json(
            {
              source: normalized.source ? toAuthoringSourceItem(store, normalized.source.id) : undefined,
              errors: normalized.errors
            },
            normalized.source ? 201 : 409
          );
        }

        if (request.method === "POST" && parts.length === 4 && parts[0] === "contexts" && parts[2] === "authoring" && parts[3] === "preview") {
          return routeResponse(
            previewAuthoringRunRoute({
              store,
              studyContextId: parts[1]!,
              body: await requiredJson(request)
            })
          );
        }

        if (request.method === "POST" && parts.length === 4 && parts[0] === "contexts" && parts[2] === "authoring" && parts[3] === "runs") {
          return routeResponse(
            await startAuthoringRunRoute({
              store,
              modelGateway,
              studyContextId: parts[1]!,
              body: await requiredJson(request)
            })
          );
        }

        if (request.method === "GET" && parts.length === 4 && parts[0] === "authoring" && parts[1] === "runs" && parts[3] === "candidates") {
          return routeResponse(listAuthoringCandidatesRoute({ store, runId: parts[2]! }));
        }

        if (request.method === "GET" && parts.length === 3 && parts[0] === "authoring" && parts[1] === "runs") {
          return routeResponse(getAuthoringRunRoute({ store, runId: parts[2]! }));
        }

        if (request.method === "POST" && parts.length === 4 && parts[0] === "authoring" && parts[1] === "candidates" && parts[3] === "ratification") {
          return routeResponse(sendAuthoringCandidateToRatificationRoute({ store, candidateId: parts[2]! }));
        }

        if (request.method === "POST" && parts.length === 4 && parts[0] === "authoring" && parts[1] === "candidates" && parts[3] === "queue") {
          return routeResponse(sendAuthoringCandidateToRatificationRoute({ store, candidateId: parts[2]! }));
        }

        if (request.method === "POST" && parts.length === 4 && parts[0] === "authoring" && parts[1] === "candidates" && parts[3] === "discard") {
          return routeResponse(discardAuthoringCandidateRoute({
            store,
            candidateId: parts[2]!,
            body: await optionalJson(request)
          }));
        }

        if (request.method === "PATCH" && parts.length === 3 && parts[0] === "authoring" && parts[1] === "candidates") {
          return routeResponse(
            updateAuthoringCandidateRoute({
              store,
              candidateId: parts[2]!,
              body: await requiredJson(request)
            })
          );
        }

        if (request.method === "POST" && parts.length === 4 && parts[0] === "ratification" && parts[1] === "candidates" && parts[3] === "ratify") {
          const body = await optionalJson<{ readonly studyContextId?: string; readonly ratifiedAt?: string }>(request);
          const response = ratifyRetrievalFacetRoute({
            store,
            candidateId: parts[2]!,
            body: {
              ...body,
              ratifiedAt: body.ratifiedAt ?? now
            }
          });
          return routeResponse(response);
        }

        if (request.method === "GET" && parts.length === 2 && parts[0] === "authoring" && parts[1] === "skill-assets") {
          return routeResponse(listVersionedSkillAssetsRoute({ store }));
        }

        if (request.method === "POST" && parts.length === 4 && parts[0] === "contexts" && parts[2] === "review" && parts[3] === "sessions") {
          const body = await optionalJson<{ readonly now?: string }>(request);
          const studyContextId = parts[1]!;
          const startKey = `${studyContextId}:${body.now ?? "auto"}`;
          const pending =
            pendingReviewSessionStarts.get(startKey) ??
            Promise.resolve()
              .then(() => {
                const response = startReviewSessionRoute({
                  store,
                  studyContextId,
                  body
                });

                if (response.status !== 201) return response;

                return {
                  status: 201,
                  body: {
                    session: response.body.session,
                    card: toReviewCard(store, response.body.promptInstance.retrievalFacetId, response.body.promptInstance, now),
                    dueTotal: countDue(store, studyContextId, now)
                  }
                };
              })
              .finally(() => pendingReviewSessionStarts.delete(startKey));

          pendingReviewSessionStarts.set(startKey, pending);
          return routeResponse(await pending);
        }

        if (request.method === "POST" && parts.length === 4 && parts[0] === "review" && parts[1] === "sessions" && parts[3] === "learner-response") {
          return routeResponse(
            submitLearnerResponseRoute({
              store,
              sessionId: parts[2]!,
              body: await requiredJson(request)
            })
          );
        }

        if (request.method === "POST" && parts.length === 4 && parts[0] === "review" && parts[1] === "sessions" && parts[3] === "feedback-jobs") {
          const response = startFeedbackJobRoute({
            store,
            sessionId: parts[2]!,
            body: await requiredJson(request)
          });

          if (response.status === 202) {
            queueMicrotask(() => {
              void runFeedbackJob({
                store,
                modelGateway,
                jobId: response.body.feedbackJob.id,
                requestedAt: new Date().toISOString()
              });
            });
          }

          return routeResponse(response);
        }

        if (request.method === "GET" && parts.length === 2 && parts[0] === "feedback-jobs") {
          const route = getFeedbackJobRoute({ store, jobId: parts[1]! });
          if (route.status !== 200) return routeResponse(route);
          const feedbackJob = route.body.feedbackJob;
          if (!feedbackJob) return notFound("feedback_job_not_found");
          return json({
            feedbackJob,
            verdict: feedbackJob.verdictId
              ? store.getFeedbackVerdict(feedbackJob.verdictId)
              : undefined
          });
        }

        if (request.method === "POST" && parts.length === 4 && parts[0] === "review" && parts[1] === "sessions" && parts[3] === "memory-outcome") {
          return routeResponse(
            submitMemoryOutcomeRoute({
              store,
              sessionId: parts[2]!,
              body: await requiredJson(request)
            })
          );
        }

        if (request.method === "POST" && parts.length === 4 && parts[0] === "review" && parts[1] === "sessions" && parts[3] === "calibration-outcome") {
          return routeResponse(
            submitCalibrationOutcomeRoute({
              store,
              sessionId: parts[2]!,
              body: await requiredJson(request)
            })
          );
        }

        if (request.method === "POST" && parts.length === 3 && parts[0] === "contexts" && parts[2] === "chat-open") {
          const response = openChatDockRoute({
            studyContextId: parts[1]!,
            body: await optionalJson(request)
          });
          threads.set(response.body.thread.id, response.body.thread);
          return routeResponse(response);
        }

        if (request.method === "POST" && parts.length === 3 && parts[0] === "contexts" && parts[2] === "review-follow-up") {
          const response = startReviewFollowUpThreadRoute({
            store,
            studyContextId: parts[1]!,
            body: await requiredJson(request)
          });
          if (response.status === 201) threads.set(response.body.thread.id, response.body.thread);
          return routeResponse(response);
        }

        if (request.method === "POST" && parts.length === 1 && parts[0] === "chat-dock-turn") {
          const body = await requiredJson<{ readonly threadId: string; readonly userTurn: string; readonly now?: string }>(request);
          const thread = threads.get(body.threadId);

          if (!thread) return jsonError("thread_stale", "Chat thread is no longer active", 409);

          return routeResponse(
            await sendChatDockTurnRoute({
              agentRuntime,
              toolRegistry: createStudyCommitToolRegistry(store),
              thread,
              body
            })
          );
        }

        if (request.method === "POST" && parts.length === 1 && parts[0] === "chat-approval") {
          return routeResponse(await continueChatApprovalRoute({
            agentRuntime,
            toolRegistry: createStudyCommitToolRegistry(store),
            body: await requiredJson(request)
          }));
        }

        if (request.method === "POST" && parts.length === 3 && parts[0] === "contexts" && parts[2] === "chat-turn") {
          const body = await requiredJson<{ readonly userTurn: string; readonly now?: string }>(request);
          return routeResponse(await createChatTurnRoute({
            agentRuntime,
            toolRegistry: createStudyCommitToolRegistry(store),
            studyContextId: parts[1]!,
            body
          }));
        }

        if (request.method === "GET" && parts.length === 3 && parts[0] === "contexts" && parts[2] === "insights") {
          const query = Object.fromEntries(url.searchParams);
          const statistics = getStudyContextStatisticsRoute({
            store,
            studyContextId: parts[1]!,
            query
          }).body.statistics;
          const openLearnerModel = getOpenLearnerModelRoute({
            store,
            studyContextId: parts[1]!,
            query
          }).body.openLearnerModel;
          const semanticIndex = getSemanticIndexStatusRoute({
            store,
            studyContextId: parts[1]!
          }).body.status;

          return json({ statistics, openLearnerModel, semanticIndex });
        }

        if (request.method === "POST" && parts.length === 4 && parts[0] === "contexts" && parts[2] === "semantic-memory" && parts[3] === "rebuild") {
          return routeResponse(
            rebuildSemanticMemoryIndexRoute({
              store,
              studyContextId: parts[1]!,
              body: await optionalJson(request)
            })
          );
        }

        if (request.method === "POST" && parts.length === 4 && parts[0] === "contexts" && parts[2] === "semantic-memory" && parts[3] === "query") {
          return routeResponse(
            querySemanticMemoryIndexRoute({
              store,
              studyContextId: parts[1]!,
              body: await requiredJson(request)
            })
          );
        }

        if (request.method === "POST" && parts.length === 1 && parts[0] === "voice-transcript") {
          const body = await requiredJson<{
            readonly target: "review" | "chat" | "teach-back";
            readonly text: string;
            readonly sessionId?: string;
            readonly promptInstanceId?: string;
            readonly threadId?: string;
            readonly studyContextId?: string;
            readonly attemptId?: string;
          }>(request);
          return json({
            result: {
              status: "routed",
              target: body.target,
              transcriptId: `transcript_${hashString(`${body.target}:${body.text}`)}`,
              sessionId: body.sessionId,
              promptInstanceId: body.promptInstanceId,
              threadId: body.threadId,
              studyContextId: body.studyContextId,
              attemptId: body.attemptId
            }
          });
        }

        return notFound("route_not_found");
      } catch (error) {
        if (error instanceof LocalModelLibraryRouteError) {
          return jsonError(error.code, error.message, error.status);
        }

        if (error instanceof LocalModelRuntimeRouteError) {
          return jsonError(error.code, error.message, error.status);
        }

        if (error instanceof ModelGatewayError) {
          return jsonError("model_gateway_failed", error.message, 503);
        }

        return jsonError("local_api_failed", error instanceof Error ? error.message : "Local API request failed", 500);
      }
    }
  };

  function createRuntimeHealth() {
    return {
      databaseMode,
      ...(databaseMode === "persistent" && databasePath ? { databasePath } : {}),
      demoMode: seedDemoData,
      modelSource: modelConnection.source,
      modelRuntime: modelConnection.runtime
    };
  }

  function createStorageRouteRequest() {
    return {
      runtime: createRuntimeHealth(),
      now,
      appVersion,
      defaultBackupDirectory,
      hasData: () => store.listStudyContexts().length > 0 || store.readLearningEvents().length > 0,
      restoreFromBackup: (backupDirectory: string) => replacePersistentDatabase(() => restoreSynapseSqliteBackup({
        backupDirectory,
        databasePath: requirePersistentDatabasePath()
      })),
      resetStorage: (mode: "demo" | "all") => {
        replacePersistentDatabase(() => {
          resetSynapseSqliteDatabase(requirePersistentDatabasePath());
          return undefined;
        });
        if (mode === "demo") seedDemoStudyMemory(store, now);
      }
    };
  }

  function applySelectedLocalModel(profile: LocalModelProfile, baseUrl?: string) {
    modelConnection = updateModelConnectionState(modelConnection, {
      source: "local",
      runtime: "llama.cpp",
      providerName: "llama.cpp",
      baseUrl: baseUrl ?? (modelConnection.source === "local" && modelConnection.runtime === "llama.cpp"
        ? modelConnection.baseUrl
        : DEFAULT_LLAMA_CPP_BASE_URL),
      model: profile.modelId
    });
    if (!options.modelGateway) {
      modelGateway = createModelGatewayForConnection(modelConnection, env);
      agentRuntime = createAgentRuntime();
    }
  }

  function getSelectedLocalModelProfile(modelId?: string): LocalModelProfile | undefined {
    const library = readLocalModelLibrary(modelDirectory);
    const selectedModelId = modelId ?? library.selectedModelId;
    return selectedModelId
      ? library.models.find((model) => model.modelId === selectedModelId && model.filePresent !== false)
      : undefined;
  }

  function replacePersistentDatabase<T>(operation: () => T): T {
    const persistentDatabasePath = requirePersistentDatabasePath();
    store.close();
    try {
      return operation();
    } finally {
      store = createLearningEvidenceStore(persistentDatabasePath);
      threads.clear();
      pendingReviewSessionStarts.clear();
      agentRuntime = createAgentRuntime();
    }
  }

  function requirePersistentDatabasePath(): string {
    if (databaseMode !== "persistent" || !databasePath) {
      throw new Error("A persistent SQLite database path is required");
    }

    return databasePath;
  }
}

type ModelConnectionState = ModelConnectionConfig & {
  readonly apiKey?: string;
};

function createModelGatewayForConnection(
  config: ModelConnectionState,
  env: Readonly<Record<string, string | undefined>>
): ModelGateway {
  if (config.runtime === "deterministic" || env.SYNAPSE_MODEL_RUNTIME === "deterministic") {
    return createDeterministicSynapseModelGateway();
  }

  if (config.source === "api") {
    return createAiSdkOpenAiCompatibleModelGateway({
      providerName: config.providerName,
      baseUrl: config.baseUrl,
      model: config.model,
      apiKey: config.apiKey,
      temperature: config.temperature,
      timeoutMs: config.timeoutMs
    });
  }

  return createConfiguredLocalModelGateway({
    ...env,
    SYNAPSE_MODEL_RUNTIME: config.runtime,
    SYNAPSE_MODEL_BASE_URL: config.baseUrl,
    SYNAPSE_MODEL: config.model,
    SYNAPSE_MODEL_API_KEY: config.apiKey,
    SYNAPSE_MODEL_TEMPERATURE: config.temperature === undefined ? undefined : String(config.temperature),
    SYNAPSE_MODEL_TIMEOUT_MS: config.timeoutMs === undefined ? undefined : String(config.timeoutMs)
  });
}

function createModelConnectionState(env: Readonly<Record<string, string | undefined>>): ModelConnectionState {
  if (env.SYNAPSE_MODEL_RUNTIME === "deterministic") {
    return {
      source: "local",
      runtime: "deterministic",
      providerName: "deterministic",
      baseUrl: "memory://deterministic",
      model: "deterministic-local",
      apiKeyConfigured: false
    };
  }

  const source = env.SYNAPSE_MODEL_SOURCE === "api" ? "api" : "local";
  const runtime = source === "api" ? "openai-compatible" : parseModelConnectionLocalRuntime(env.SYNAPSE_MODEL_RUNTIME);
  const baseUrl =
    source === "api"
      ? env.SYNAPSE_MODEL_BASE_URL ?? env.SYNAPSE_MODEL_API_BASE_URL ?? DEFAULT_OPENAI_COMPATIBLE_BASE_URL
      : env.SYNAPSE_MODEL_BASE_URL ??
        (runtime === "ollama" ? env.OLLAMA_BASE_URL ?? DEFAULT_OLLAMA_BASE_URL : env.LLAMA_CPP_BASE_URL ?? DEFAULT_LLAMA_CPP_BASE_URL);
  const apiKey = env.SYNAPSE_MODEL_API_KEY;

  return {
    source,
    runtime,
    providerName: env.SYNAPSE_MODEL_PROVIDER_NAME ?? (source === "api" ? "openai-compatible" : runtime),
    baseUrl,
    model: env.SYNAPSE_MODEL ?? env.LLAMA_CPP_MODEL ?? env.OLLAMA_MODEL ?? defaultModelForRuntime(runtime),
    temperature: parseOptionalPositiveNumber(env.SYNAPSE_MODEL_TEMPERATURE),
    timeoutMs: parseOptionalPositiveNumber(env.SYNAPSE_MODEL_TIMEOUT_MS),
    apiKey,
    apiKeyConfigured: Boolean(apiKey)
  };
}

function updateModelConnectionState(
  current: ModelConnectionState,
  request: UpdateModelConnectionRequest
): ModelConnectionState {
  const source = request.source ?? current.source;
  const runtime = source === "api" ? "openai-compatible" : normalizeModelConnectionRuntime(request.runtime ?? current.runtime);
  const baseUrl = normalizeRequiredString(request.baseUrl ?? current.baseUrl, "baseUrl");
  const model = normalizeRequiredString(request.model ?? current.model, "model");
  const providerName = normalizeRequiredString(request.providerName ?? (source === "api" ? current.providerName : runtime), "providerName");
  const apiKey = request.apiKey === undefined ? current.apiKey : request.apiKey.trim() || undefined;

  return {
    source,
    runtime,
    providerName,
    baseUrl,
    model,
    temperature: request.temperature ?? current.temperature,
    timeoutMs: request.timeoutMs ?? current.timeoutMs,
    apiKey,
    apiKeyConfigured: Boolean(apiKey)
  };
}

function redactModelConnection(config: ModelConnectionState): ModelConnectionConfig {
  return {
    source: config.source,
    runtime: config.runtime,
    providerName: config.providerName,
    baseUrl: config.baseUrl,
    model: config.model,
    temperature: config.temperature,
    timeoutMs: config.timeoutMs,
    apiKeyConfigured: config.apiKeyConfigured
  };
}

function createApiIndex() {
  return {
    status: "ok",
    app: "synapse",
    basePath: "/api",
    providerBoundary: "local-model-gateway",
    endpoints: {
      health: "GET /api/health",
      storage: "GET /api/settings/storage",
      storageBackup: "POST /api/settings/storage/backup",
      storageRestore: "POST /api/settings/storage/restore",
      storageReset: "POST /api/settings/storage/reset",
      localModels: "GET /api/settings/local-models",
      localModelImport: "POST /api/settings/local-models/import",
      localModelScan: "POST /api/settings/local-models/scan",
      localModelRuntime: "GET/POST /api/local-model/runtime",
      localModel: "GET /api/local-model/check",
      modelConnection: "GET/PATCH /api/model-connection",
      dashboard: "GET /api/dashboard",
      decks: "GET /api/decks",
      deckReviewCards: "GET /api/decks/:deckId/review-cards",
      reviewCard: "GET /api/review-cards/:reviewCardId",
      teachBackAttempt: "POST /api/review-cards/:reviewCardId/teach-back/attempts",
      latestTeachBackAttempt: "GET /api/review-cards/:reviewCardId/teach-back/attempts/latest",
      teachBackExplanation: "POST /api/teach-back/attempts/:attemptId/explanation",
      teachBackSummary: "POST /api/teach-back/attempts/:attemptId/summary",
      teachBackGapCandidate: "POST /api/teach-back/attempts/:attemptId/gap-candidate",
      studyContexts: "GET/POST /api/study-contexts",
      studyContext: "GET/PATCH /api/study-contexts/:studyContextId",
      archiveStudyContext: "POST /api/study-contexts/:studyContextId/archive",
      contexts: "GET /api/contexts",
      contextChat: "POST /api/contexts/:studyContextId/chat-open",
      chatDockTurn: "POST /api/chat-dock-turn",
      chatTurn: "POST /api/contexts/:studyContextId/chat-turn",
      reviewSession: "POST /api/contexts/:studyContextId/review/sessions",
      authoringWorkspace: "GET /api/contexts/:studyContextId/authoring-workspace"
    }
  };
}

function createDeterministicSynapseModelGateway(): ModelGateway {
  return {
    async run(request: ModelGatewayRequest): Promise<ModelGatewayResponse> {
      const id = `model_${hashString(JSON.stringify(request))}`;

      if (request.model === "local-model-health-check") {
        return modelResponse({ id, model: "deterministic-local", text: "synapse-local-ok" });
      }

      if (request.model.includes("authoring")) {
        const sourceAnchorIds = Array.isArray(request.metadata?.sourceIds)
          ? request.metadata.sourceIds.filter((value): value is string => typeof value === "string")
          : [];
        const sourceAnchorId = sourceAnchorIds[0] ?? "source_missing";
        const sourceChunk = readFirstAuthoringSourceChunk(request.metadata?.sourceChunks, sourceAnchorIds);
        const sourceChunkIds = sourceChunk ? [sourceChunk.id] : [];
        const quote = readGroundedAuthoringQuote(sourceChunk?.text);
        const sourceQuotes = sourceChunk
          ? [
              {
                sourceId: sourceChunk.sourceId,
                sourceChunkId: sourceChunk.id,
                quote
              }
            ]
          : [];
        const conceptLabel = readAuthoringConceptLabel(sourceChunk) ?? "Source recall";
        const promptText = `What is the key point to recall about ${conceptLabel}?`;
        const clozeText = quote;
        const clozeAnswer = readClozeAnswer(clozeText);
        const clozeStart = clozeText.indexOf(clozeAnswer);
        const requestedPromptKind = readAuthoringPromptKind(request);
        const candidates = [
          {
            conceptLabel,
            promptText,
            expectedRecall: quote,
            answerKey: {
              expected: quote,
              sourceAnchorIds,
              sourceQuotes
            },
            promptFormatPolicy: {
              primary: "recall",
              alternates: [],
              recall: {
                promptText
              }
            },
            sourceAnchorIds,
            sourceChunkIds,
            sourceQuotes
          },
          {
            conceptLabel: `${conceptLabel} cloze`,
            promptText: `Complete the grounded statement about ${conceptLabel}.`,
            expectedRecall: clozeText,
            answerKey: {
              expected: clozeText,
              sourceAnchorIds,
              sourceQuotes
            },
            promptFormatPolicy: {
              primary: "cloze",
              alternates: [],
              cloze: {
                text: clozeText,
                spans: [{ id: "likelihood", start: clozeStart, end: clozeStart + clozeAnswer.length, answer: clozeAnswer }]
              }
            },
            sourceAnchorIds: [sourceAnchorId],
            sourceChunkIds,
            sourceQuotes
          },
          {
            conceptLabel: `${conceptLabel} choice`,
            promptText: `Which statement best matches the source material about ${conceptLabel}?`,
            expectedRecall: quote,
            answerKey: {
              expected: quote,
              sourceAnchorIds,
              sourceQuotes
            },
            promptFormatPolicy: {
              primary: "choice",
              alternates: [],
              choice: {
                options: [
                  {
                    id: "correct",
                    text: quote,
                    isCorrect: true,
                    rationale: "This matches the cited source quote."
                  },
                  {
                    id: "unsupported-generalization",
                    text: "The source only gives background context and no recallable claim.",
                    isCorrect: false,
                    rationale: "The cited source contains a specific claim that should be retrieved."
                  }
                ]
              }
            },
            sourceAnchorIds,
            sourceChunkIds,
            sourceQuotes
          }
        ];
        const candidate = candidates.find((item) => item.promptFormatPolicy.primary === requestedPromptKind) ?? candidates[0]!;
        const text = JSON.stringify(requestedPromptKind ? { candidate } : { candidates });
        return modelResponse({ id, model: request.model, text });
      }

      if (request.model.includes("teach-back-summary")) {
        const sourceAnchorIds = readFeedbackRequestSourceAnchors(request);
        return modelResponse({
          id,
          model: request.model,
          text: JSON.stringify({
            explainedWell: ["You explained that evidence changes a prior belief."],
            missingPieces: ["Name how the posterior relates likelihood to the prior."],
            misconceptionTags: ["normalizer-omitted"],
            sourceAnchorIds,
            suggestedMemoryOutcome: "Hard",
            summaryText: "You captured the update idea. The missing piece is the grounded relation between posterior, likelihood, and prior. Treat this as guidance only; choose your own Memory outcome."
          })
        });
      }

      if (request.model.includes("teach-back")) {
        return modelResponse({
          id,
          model: request.model,
          text: JSON.stringify({
            question: "Can you give a concrete example where new evidence changes a prior belief?",
            answerWithheld: true
          })
        });
      }

      if (request.model.includes("feedback")) {
        const sourceAnchorIds = readFeedbackRequestSourceAnchors(request);
        return modelResponse({
          id,
          model: request.model,
          text: JSON.stringify({
            correctness: "partial",
            missingPieces: ["Mention normalization when relevant."],
            misconceptionTags: ["normalizer-omitted"],
            sourceAnchorIds,
            suggestedMemoryOutcome: "Hard",
            feedbackText: "Good core relation. Tighten it by naming the normalizing evidence term when the source expects it."
          })
        });
      }

      if ((request.toolCallPolicy ?? "none") === "allow") {
        const agentTurn = readAgentTurnRequest(request);
        const wantsProposal = /card|flashcard|question|quiz|retrieval|misconception/i.test(agentTurn.userTurn);
        const sourceAnchorId = agentTurn.sourceAnchorIds[0] ?? agentTurn.sourceIds[0];

        if (wantsProposal && sourceAnchorId) {
          return modelResponse({
            id,
            model: request.model,
            text: "I can read this Study Context and prepare a ratifiable proposal without changing scheduling directly.",
            toolCalls: [
              {
                toolName: "sourceContext.read",
                argumentsJson: "{}"
              },
              {
                toolName: "retrievalFacet.propose",
                argumentsJson: JSON.stringify({
                  conceptSeed: "Normalizer misconception",
                  expectedRecall: "The evidence term normalizes the posterior in Bayes theorem.",
                  sourceAnchorIds: [sourceAnchorId]
                })
              }
            ]
          });
        }
      }

      return modelResponse({
        id,
        model: request.model,
        text: "I can read this Study Context and ground the answer while keeping durable learning changes behind approval."
      });
    }
  };
}

type DeterministicAuthoringSourceChunk = {
  readonly id: string;
  readonly sourceId: string;
  readonly sequence?: number;
  readonly headingPath?: readonly string[];
  readonly text: string;
};

function readFirstAuthoringSourceChunk(
  value: unknown,
  allowedSourceIds: readonly string[]
): DeterministicAuthoringSourceChunk | undefined {
  if (!Array.isArray(value)) return undefined;

  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const chunk = item as {
      readonly id?: unknown;
      readonly sourceId?: unknown;
      readonly sequence?: unknown;
      readonly headingPath?: unknown;
      readonly text?: unknown;
    };
    if (typeof chunk.id !== "string" || typeof chunk.sourceId !== "string" || typeof chunk.text !== "string") continue;
    if (allowedSourceIds.length > 0 && !allowedSourceIds.includes(chunk.sourceId)) continue;

    return {
      id: chunk.id,
      sourceId: chunk.sourceId,
      ...(typeof chunk.sequence === "number" ? { sequence: chunk.sequence } : {}),
      ...(Array.isArray(chunk.headingPath)
        ? { headingPath: chunk.headingPath.filter((heading): heading is string => typeof heading === "string") }
        : {}),
      text: chunk.text
    };
  }

  return undefined;
}

function readGroundedAuthoringQuote(text: string | undefined): string {
  const trimmed = text?.trim() ?? "";
  if (!trimmed) return "Source material should be converted into a grounded recall claim.";

  const sentenceMatch = trimmed.match(/^.{24,220}?[.!?](?=\s|$)/s);
  if (sentenceMatch?.[0]) return sentenceMatch[0].trim();

  return trimmed.slice(0, 220).trim();
}

function readAuthoringConceptLabel(chunk: DeterministicAuthoringSourceChunk | undefined): string | undefined {
  const heading = chunk?.headingPath?.at(-1)?.trim();
  if (heading) return heading;
  if (chunk?.sequence !== undefined) return `Source chunk ${chunk.sequence + 1}`;
  return undefined;
}

function readAuthoringPromptKind(request: ModelGatewayRequest): "recall" | "cloze" | "choice" | undefined {
  const userMessage = request.messages.find((message) => message.role === "user");
  if (!userMessage) return undefined;

  try {
    const payload = JSON.parse(userMessage.content) as { readonly promptKind?: unknown };
    if (payload.promptKind === "recall" || payload.promptKind === "cloze" || payload.promptKind === "choice") {
      return payload.promptKind;
    }
  } catch {
    return undefined;
  }

  return undefined;
}

function readClozeAnswer(text: string): string {
  const candidate = text.match(/\b[A-Za-z][A-Za-z0-9()|-]{5,}\b/)?.[0];
  return candidate ?? text.slice(0, Math.min(8, text.length));
}

function readAgentTurnRequest(request: ModelGatewayRequest): {
  readonly userTurn: string;
  readonly sourceAnchorIds: readonly string[];
  readonly sourceIds: readonly string[];
} {
  const userMessage = request.messages.find((message) => message.role === "user");
  if (!userMessage) return { userTurn: "", sourceAnchorIds: [], sourceIds: [] };

  try {
    const payload = JSON.parse(userMessage.content) as {
      readonly userTurn?: unknown;
      readonly reviewAnchor?: { readonly sourceAnchorIds?: unknown };
      readonly sources?: readonly { readonly id?: unknown }[];
    };

    return {
      userTurn: typeof payload.userTurn === "string" ? payload.userTurn : "",
      sourceAnchorIds: Array.isArray(payload.reviewAnchor?.sourceAnchorIds)
        ? payload.reviewAnchor.sourceAnchorIds.filter((value): value is string => typeof value === "string")
        : [],
      sourceIds: Array.isArray(payload.sources)
        ? payload.sources.map((source) => source.id).filter((value): value is string => typeof value === "string")
        : []
    };
  } catch {
    return { userTurn: "", sourceAnchorIds: [], sourceIds: [] };
  }
}

function readFeedbackRequestSourceAnchors(request: ModelGatewayRequest): string[] {
  const userMessage = request.messages.find((message) => message.role === "user");
  if (!userMessage) return [];

  try {
    const payload = JSON.parse(userMessage.content) as {
      readonly answerKey?: { readonly sourceAnchorIds?: unknown };
    };
    const sourceAnchorIds = payload.answerKey?.sourceAnchorIds;
    return Array.isArray(sourceAnchorIds)
      ? sourceAnchorIds.filter((value): value is string => typeof value === "string")
      : [];
  } catch {
    return [];
  }
}

function modelResponse({
  id,
  model,
  text,
  toolCalls = []
}: {
  readonly id: string;
  readonly model: string;
  readonly text: string;
  readonly toolCalls?: readonly {
    readonly toolName: string;
    readonly argumentsJson: string;
  }[];
}): ModelGatewayResponse {
  const finishReason = toolCalls.length > 0 ? "tool-calls" : "stop";
  return {
    id,
    model,
    text,
    finishReason,
    chunks: [
      ...(text.length > 0 ? [{ type: "text-delta" as const, text }] : []),
      ...toolCalls.map((toolCall) => ({
        type: "tool-call" as const,
        toolName: toolCall.toolName,
        argumentsJson: toolCall.argumentsJson
      })),
      { type: "finish" as const, finishReason }
    ]
  };
}

function seedDemoStudyMemory(store: SynapsePersistenceStore, now: string) {
  if (store.listStudyContexts().length > 0) return;

  const context = store.createStudyContext({
    name: "Bayes revision",
    mode: "personal",
    studyLanguage: "en"
  });
  const entry = store.addSourceInboxEntry({
    studyContextId: context.id,
    contentType: "text/markdown",
    title: "Lecture 4 - Conditional probability",
    body: "# Bayes theorem\n\nPosterior is proportional to likelihood times prior. Conditional probability divides the joint event by the conditioning event."
  });
  const normalized = store.normalizeSourceInboxEntry({ sourceInboxEntryId: entry.id });
  const source = normalized.source!;
  store.promoteSourceToAuthority({ sourceId: source.id });

  createSeedFacet({
    store,
    studyContextId: context.id,
    sourceId: source.id,
    conceptSeed: "Bayes theorem",
    expectedRecall: "Posterior is proportional to likelihood times prior.",
    promptFormat: "recall",
    now
  });
  createSeedFacet({
    store,
    studyContextId: context.id,
    sourceId: source.id,
    conceptSeed: "Conditional probability",
    expectedRecall: "P(A | B) = P(A and B) / P(B), with P(B) > 0.",
    promptFormat: "cloze",
    now
  });
  createSeedFacet({
    store,
    studyContextId: context.id,
    sourceId: source.id,
    conceptSeed: "Independence",
    expectedRecall: "Events A and B are independent when P(A and B) = P(A) * P(B).",
    promptFormat: "choice",
    now
  });
}

function createSeedFacet({
  store,
  studyContextId,
  sourceId,
  conceptSeed,
  expectedRecall,
  promptFormat,
  now
}: {
  readonly store: SynapsePersistenceStore;
  readonly studyContextId: string;
  readonly sourceId: string;
  readonly conceptSeed: string;
  readonly expectedRecall: string;
  readonly promptFormat: PromptFormat;
  readonly now: string;
}) {
  const concept = store.createConcept({ studyContextId, seed: conceptSeed });
  const candidate = store.proposeRetrievalFacet({
    conceptId: concept.id,
    expectedRecall,
    answerKey: {
      expected: expectedRecall,
      sourceAnchorIds: [sourceId]
    },
    promptFormatPolicy: createPromptFormatPolicy(promptFormat, expectedRecall),
    sourceAnchorIds: [sourceId]
  });
  store.ratifyRetrievalFacet({ candidateId: candidate.id, ratifiedAt: now });
}

function createPromptFormatPolicy(promptFormat: PromptFormat, expectedRecall: string) {
  if (promptFormat === "cloze") {
    const answer = expectedRecall.includes("P(A | B)") ? "P(A | B)" : expectedRecall.split(" ")[0]!;
    const start = expectedRecall.indexOf(answer);
    return {
      primary: "cloze" as const,
      alternates: ["recall" as const],
      cloze: {
        text: expectedRecall,
        spans: [{ id: "blank_1", start, end: start + answer.length, answer }]
      }
    };
  }

  if (promptFormat === "choice") {
    return {
      primary: "choice" as const,
      alternates: ["recall" as const],
      choice: {
        options: [
          {
            id: "correct",
            text: expectedRecall,
            isCorrect: true,
            rationale: "Correct definition."
          },
          {
            id: "distractor",
            text: "The events are independent when one event guarantees the other.",
            isCorrect: false,
            rationale: "Guarantee is dependence, not independence."
          }
        ]
      }
    };
  }

  return {
    primary: "recall" as const,
    alternates: []
  };
}

function createDashboard(store: SynapsePersistenceStore, now: string) {
  const contexts = store.listStudyContexts().map((context) => toContextSummary(store, context.id, now)).filter(Boolean);
  const primaryContextId = contexts[0]?.id ?? "";
  const primaryStats = primaryContextId
    ? store.getStudyContextStatistics({ studyContextId: primaryContextId, now })
    : undefined;

  return {
    dueTotal: contexts.reduce((total, context) => total + (context?.due ?? 0), 0),
    primaryContextId,
    stats: [
      { key: "due", label: "Due now", value: String(contexts.reduce((total, context) => total + (context?.due ?? 0), 0)) },
      { key: "retention", label: "Retention", value: `${Math.round((primaryStats?.observedRetention.rate ?? 0) * 100)}%` },
      { key: "calibration", label: "Calibration", value: `${Math.round((primaryStats?.calibrationRate.rate ?? 0) * 100)}%` },
      { key: "reviewed", label: "Reviewed", value: String(primaryStats?.reviewVolume ?? 0) }
    ],
    contexts,
    recent: [
      `${contexts.length} Study Context${contexts.length === 1 ? "" : "s"} loaded from backend`,
      `${primaryStats?.dueCount ?? 0} Retrieval Facets due in the primary context`,
      "Learning truth is served by the local API"
    ]
  };
}

function toContextSummary(store: SynapsePersistenceStore, contextId: string, now: string) {
  const context = store.getStudyContext(contextId);
  if (!context) return undefined;
  const statistics = store.getStudyContextStatistics({ studyContextId: context.id, now });
  const facets = store.listScheduledRetrievalFacets(context.id);

  return {
    id: context.id,
    name: context.name,
    mode: context.mode,
    studyLanguage: context.studyLanguage.toUpperCase(),
    due: statistics.dueCount,
    facets: facets.length,
    retention: statistics.observedRetention.rate
  };
}

function createAuthoringWorkspace(store: SynapsePersistenceStore, studyContextId: string, now: string) {
  const latestRun = store.getLatestAuthoringRun(studyContextId);

  return {
    sources: store.listNormalizedSources(studyContextId).map((source) => toAuthoringSourceItem(store, source.id)),
    skillAssets: store.listVersionedSkillAssets(),
    providerCapabilities: [
      {
        id: "native.synapse-authoring",
        title: "Synapse native Authoring",
        execution: "local",
        supportedContentTypes: ["text/plain", "text/markdown"],
        promptFormats: ["recall", "cloze", "choice"],
        license: {
          spdx: "MIT-compatible",
          strongerCopyleft: false,
          implementationRequired: true,
          note: "Synapse-owned native pipeline."
        },
        availability: { status: "available" }
      }
    ],
    defaultLanguagePolicy: {
      sourceLanguage: store.getStudyContext(studyContextId)?.studyLanguage ?? "en",
      outputLanguage: store.getStudyContext(studyContextId)?.studyLanguage ?? "en"
    },
    latestPreview: latestRun
      ? {
          studyContextId,
          sourceIds: latestRun.run.sourceIds,
          languagePolicy: latestRun.run.languagePolicy,
          skillAssets: store.listVersionedSkillAssets().filter((asset) =>
            latestRun.run.skillAssetRefs.some((ref) => ref.id === asset.id)
          ),
          sourceChunkCount: latestRun.run.sourceIds.flatMap((sourceId) => store.listSourceChunks(sourceId)).length
        }
      : undefined,
    latestRun,
    candidates: latestRun?.candidates ?? [],
    checkedAt: now
  };
}

function toAuthoringSourceItem(store: SynapsePersistenceStore, sourceId: string) {
  const source = store.listStudyContexts()
    .flatMap((context) => store.listNormalizedSources(context.id))
    .find((item) => item.id === sourceId);

  if (!source) throw new Error(`Source ${sourceId} not found`);

  const classification = store.getSourceClassification(source.id);

  return {
    id: source.id,
    studyContextId: source.studyContextId,
    title: source.title ?? "Untitled source",
    contentType: source.contentType,
    status: "normalized" as const,
    sourceLanguage: "en",
    chunkCount: store.listSourceChunks(source.id).length,
    classification: classification.classification === "learner_overlay" ? "Learner Overlay" : "Authority Set",
    updatedAt: source.createdAt
  };
}

function toReviewCard(store: SynapsePersistenceStore, retrievalFacetId: string, promptInstance: unknown, now: string) {
  const facet = store.listStudyContexts()
    .flatMap((context) => store.listScheduledRetrievalFacets(context.id))
    .find((item) => item.id === retrievalFacetId);

  if (!facet) throw new Error(`Retrieval Facet ${retrievalFacetId} not found`);

  const concepts = store.listConcepts(facet.studyContextId);
  const concept = concepts.find((item) => item.id === facet.conceptId);
  const sourceId = facet.sourceAnchorIds[0];
  const source = sourceId ? toAuthoringSourceItem(store, sourceId) : undefined;

  return {
    facetId: facet.id,
    concept: concept?.label ?? "Retrieval Facet",
    promptInstance,
    source: source?.title ?? "No source anchor",
    classification: source?.classification ?? "Authority Set",
    fsrs: toFsrsState(facet),
    scaffold: [
      { move: "hint", text: "Name the key relation first; details can come after." },
      { move: "socratic_question", text: "Which term updates the prior in this source?" },
      { move: "worked_example", text: `A concise answer would include: ${facet.answerKey?.expected ?? facet.expectedRecall}` },
      { move: "answer_reveal", text: facet.answerKey?.expected ?? facet.expectedRecall }
    ],
    feedbackScenario: {
      result: "failed",
      deterministic: {
        kind: "not_available",
        correctness: "unjudged",
        feedbackText: "Feedback has not been requested yet."
      },
      job: {
        id: "not-started",
        sessionId: "not-started",
        promptInstanceId: "not-started",
        learnerResponseId: "not-started",
        retrievalFacetId: facet.id,
        studyContextId: facet.studyContextId,
        status: "pending",
        createdAt: now,
        updatedAt: now
      }
    },
    intervals: {
      Again: "5m",
      Hard: "1d",
      Good: "3d",
      Easy: "7d"
    }
  };
}

function toFsrsState(facet: RetrievalFacet) {
  return {
    state: facet.schedulerState.state,
    reps: facet.schedulerState.reps,
    lapses: facet.schedulerState.lapses,
    stability: facet.schedulerState.stability,
    difficulty: facet.schedulerState.difficulty,
    due: facet.schedulerState.due
  };
}

function countDue(store: SynapsePersistenceStore, studyContextId: string, now: string): number {
  return store.listScheduledRetrievalFacets(studyContextId).filter((facet) => isDue(facet.schedulerState, now)).length;
}

async function optionalJson<T = Record<string, unknown>>(request: Request): Promise<T> {
  if (!request.headers.get("content-type")?.includes("application/json")) return {} as T;
  const text = await request.text();
  return text.trim().length === 0 ? ({} as T) : (JSON.parse(text) as T);
}

async function requiredJson<T = Record<string, unknown>>(request: Request): Promise<T> {
  return (await request.json()) as T;
}

function routeResponse(response: { readonly status: number; readonly body: unknown }): Response {
  return json(response.body, response.status);
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: JSON_HEADERS });
}

function jsonError(code: string, message: string, status: number): Response {
  return json({ error: { code, message } }, status);
}

function notFound(code: string): Response {
  return jsonError(code, "The requested resource was not found", 404);
}

function parseOptionalPositiveNumber(value: string | undefined): number | undefined {
  if (!value) return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
}

function parseBooleanEnv(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined) return fallback;
  const normalized = value.trim().toLowerCase();
  if (["1", "true", "yes", "on"].includes(normalized)) return true;
  if (["0", "false", "no", "off", ""].includes(normalized)) return false;
  return fallback;
}

function parseModelConnectionLocalRuntime(value: string | undefined): "ollama" | "llama.cpp" {
  return value === "ollama" ? "ollama" : "llama.cpp";
}

function normalizeModelConnectionRuntime(value: ModelConnectionConfig["runtime"]): "ollama" | "llama.cpp" {
  if (value === "ollama" || value === "llama.cpp") return value;
  return "llama.cpp";
}

function defaultModelForRuntime(runtime: ModelConnectionConfig["runtime"]): string {
  if (runtime === "ollama") return "llama3.2";
  if (runtime === "deterministic") return "deterministic-local";
  return "local-model";
}

function resolveDefaultModelDirectory(env: Readonly<Record<string, string | undefined>>): string {
  if (env.SYNAPSE_MODEL_DIRECTORY?.trim()) return env.SYNAPSE_MODEL_DIRECTORY.trim();
  const dataHome = env.XDG_DATA_HOME?.trim() || join(homedir(), ".local", "share");
  return join(dataHome, "synapse", "models");
}

function normalizeRequiredString(value: string, field: string): string {
  const normalized = value.trim();
  if (normalized.length === 0) {
    throw new Error(`Model connection ${field} is required`);
  }
  return normalized;
}

function hashString(value: string): string {
  let hash = 0x811c9dc5;

  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }

  return (hash >>> 0).toString(16).padStart(8, "0");
}
