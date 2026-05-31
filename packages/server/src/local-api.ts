import {
  createConfiguredLocalModelGateway,
  createInMemoryLearningEvidenceStore,
  createLearningEvidenceStore,
  createStudyCommitToolRegistry,
  runFeedbackJob,
  type SynapsePersistenceStore
} from "@synapse/adapters";
import { ModelGatewayError, type ModelGateway, type ModelGatewayRequest, type ModelGatewayResponse } from "@synapse/domain/model-gateway";
import type { AgentRuntime, AgentRuntimeEvent, AgentRuntimeResult, AgentRuntimeStartInput } from "@synapse/domain/agent-runtime";
import type { PromptFormat, RetrievalFacet } from "@synapse/domain";
import { isDue } from "@synapse/domain";
import {
  checkLocalModelRoute,
  createChatTurnRoute,
  createHealthStatus,
  getFeedbackJobRoute,
  getOpenLearnerModelRoute,
  getSemanticIndexStatusRoute,
  getStudyContextStatisticsRoute,
  listAuthoringCandidatesRoute,
  listVersionedSkillAssetsRoute,
  openChatDockRoute,
  previewAuthoringRunRoute,
  querySemanticMemoryIndexRoute,
  ratifyRetrievalFacetRoute,
  rebuildSemanticMemoryIndexRoute,
  sendAuthoringCandidateToRatificationRoute,
  sendChatDockTurnRoute,
  startAuthoringRunRoute,
  startFeedbackJobRoute,
  startReviewFollowUpThreadRoute,
  startReviewSessionRoute,
  submitCalibrationOutcomeRoute,
  submitLearnerResponseRoute,
  submitMemoryOutcomeRoute
} from "./index.ts";
import type { ChatDockThread } from "@synapse/contracts";

const JSON_HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET,POST,PATCH,OPTIONS",
  "access-control-allow-headers": "content-type"
};

const DEFAULT_NOW = "2026-05-31T12:00:00.000Z";

export type SynapseLocalApiOptions = {
  readonly store?: SynapsePersistenceStore;
  readonly modelGateway?: ModelGateway;
  readonly agentRuntime?: AgentRuntime;
  readonly now?: string;
  readonly seedDemoData?: boolean;
  readonly databasePath?: string;
  readonly env?: Readonly<Record<string, string | undefined>>;
};

export type SynapseLocalApi = {
  readonly store: SynapsePersistenceStore;
  readonly modelGateway: ModelGateway;
  readonly agentRuntime: AgentRuntime;
  readonly handle: (request: Request) => Promise<Response>;
};

export function createSynapseLocalApi(options: SynapseLocalApiOptions = {}): SynapseLocalApi {
  const env = options.env ?? process.env;
  const now = options.now ?? DEFAULT_NOW;
  let store =
    options.store ??
    (options.databasePath || env.SYNAPSE_DB
      ? createLearningEvidenceStore(options.databasePath ?? env.SYNAPSE_DB!)
      : createInMemoryLearningEvidenceStore());
  const modelGateway = options.modelGateway ?? createModelGatewayForRuntime(env);
  const agentRuntime = options.agentRuntime ?? createGroundedLocalAgentRuntime(store);
  const threads = new Map<string, ChatDockThread>();
  const pendingReviewSessionStarts = new Map<string, Promise<{ readonly status: number; readonly body: unknown }>>();

  if (options.seedDemoData ?? true) {
    seedDemoStudyMemory(store, now);
  }

  return {
    store,
    modelGateway,
    agentRuntime,
    async handle(request: Request): Promise<Response> {
      if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: JSON_HEADERS });

      const url = new URL(request.url);
      const parts = url.pathname.replace(/^\/api\/?/, "").split("/").filter(Boolean);

      try {
        if (request.method === "POST" && parts.length === 2 && parts[0] === "test" && parts[1] === "reset") {
          if (env.SYNAPSE_MODEL_RUNTIME !== "deterministic") {
            return jsonError("test_reset_unavailable", "Test reset is available only for deterministic local API runs", 403);
          }
          store = createInMemoryLearningEvidenceStore();
          threads.clear();
          pendingReviewSessionStarts.clear();
          seedDemoStudyMemory(store, now);
          return json({ ok: true });
        }

        if (request.method === "GET" && parts.length === 1 && parts[0] === "health") {
          return json(createHealthStatus());
        }

        if ((request.method === "GET" || request.method === "POST") && parts.join("/") === "local-model/check") {
          return routeResponse(
            await checkLocalModelRoute({
              modelGateway,
              body: request.method === "POST" ? await optionalJson(request) : undefined
            })
          );
        }

        if (request.method === "GET" && parts.length === 1 && parts[0] === "dashboard") {
          return json(createDashboard(store, now));
        }

        if (request.method === "GET" && parts.length === 1 && parts[0] === "contexts") {
          return json({ contexts: store.listStudyContexts().map((context) => toContextSummary(store, context.id, now)) });
        }

        if (request.method === "GET" && parts.length === 2 && parts[0] === "contexts") {
          const context = toContextSummary(store, parts[1]!, now);
          return context ? json({ context }) : notFound("study_context_not_found");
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

        if (request.method === "POST" && parts.length === 4 && parts[0] === "authoring" && parts[1] === "candidates" && parts[3] === "ratification") {
          return routeResponse(sendAuthoringCandidateToRatificationRoute({ store, candidateId: parts[2]! }));
        }

        if (request.method === "POST" && parts.length === 4 && parts[0] === "ratification" && parts[1] === "candidates" && parts[3] === "ratify") {
          const response = ratifyRetrievalFacetRoute({
            store,
            candidateId: parts[2]!,
            body: await optionalJson(request)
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
            readonly target: "review" | "chat";
            readonly text: string;
            readonly sessionId?: string;
            readonly promptInstanceId?: string;
            readonly threadId?: string;
            readonly studyContextId?: string;
          }>(request);
          return json({
            result: {
              status: "routed",
              target: body.target,
              transcriptId: `transcript_${hashString(`${body.target}:${body.text}`)}`,
              sessionId: body.sessionId,
              promptInstanceId: body.promptInstanceId,
              threadId: body.threadId,
              studyContextId: body.studyContextId
            }
          });
        }

        return notFound("route_not_found");
      } catch (error) {
        if (error instanceof ModelGatewayError) {
          return jsonError("model_gateway_failed", error.message, 503);
        }

        return jsonError("local_api_failed", error instanceof Error ? error.message : "Local API request failed", 500);
      }
    }
  };
}

function createModelGatewayForRuntime(env: Readonly<Record<string, string | undefined>>): ModelGateway {
  if (env.SYNAPSE_MODEL_RUNTIME === "deterministic") {
    return createDeterministicSynapseModelGateway();
  }

  return createConfiguredLocalModelGateway(env);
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
        const clozeText = "Posterior is proportional to likelihood times prior.";
        const clozeAnswer = "likelihood";
        const clozeStart = clozeText.indexOf(clozeAnswer);
        const text = JSON.stringify({
          candidates: [
            {
              conceptLabel: "Bayes theorem",
              expectedRecall: "Posterior is proportional to likelihood times prior.",
              answerKey: {
                expected: "Posterior is proportional to likelihood times prior.",
                sourceAnchorIds
              },
              promptFormatPolicy: {
                primary: "recall",
                alternates: []
              },
              sourceAnchorIds
            },
            {
              conceptLabel: "Bayes cloze",
              expectedRecall: clozeText,
              answerKey: {
                expected: clozeText,
                sourceAnchorIds
              },
              promptFormatPolicy: {
                primary: "cloze",
                alternates: ["recall"],
                cloze: {
                  text: clozeText,
                  spans: [{ id: "likelihood", start: clozeStart, end: clozeStart + clozeAnswer.length, answer: clozeAnswer }]
                }
              },
              sourceAnchorIds: [sourceAnchorId]
            },
            {
              conceptLabel: "Bayes MCQ",
              expectedRecall: "Posterior is proportional to likelihood times prior.",
              answerKey: {
                expected: "Posterior is proportional to likelihood times prior.",
                sourceAnchorIds
              },
              promptFormatPolicy: {
                primary: "choice",
                alternates: ["recall"],
                choice: {
                  options: [
                    {
                      id: "correct",
                      text: "Posterior is proportional to likelihood times prior.",
                      isCorrect: true,
                      rationale: "This preserves the Bayesian update relation."
                    },
                    {
                      id: "reverse",
                      text: "Prior is proportional to likelihood times posterior.",
                      isCorrect: false,
                      rationale: "This reverses the role of the prior and posterior."
                    }
                  ]
                }
              },
              sourceAnchorIds
            }
          ]
        });
        return modelResponse({ id, model: request.model, text });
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

      return modelResponse({
        id,
        model: request.model,
        text: "I grounded this answer in your current Study Context and kept durable learning changes behind approval."
      });
    }
  };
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
  text
}: {
  readonly id: string;
  readonly model: string;
  readonly text: string;
}): ModelGatewayResponse {
  return {
    id,
    model,
    text,
    finishReason: "stop",
    chunks: [
      { type: "text-delta", text },
      { type: "finish", finishReason: "stop" }
    ]
  };
}

function createGroundedLocalAgentRuntime(store: SynapsePersistenceStore): AgentRuntime {
  return {
    async startWorkflow(input: AgentRuntimeStartInput): Promise<AgentRuntimeResult> {
      const threadId = input.threadId ?? `thread_${hashString(`${input.workflowId}:${input.userTurn}`)}`;
      const checkpointId = `checkpoint_${hashString(`${threadId}:${Date.now()}`)}`;
      const sourceIds = readReviewAnchorSourceIds(input.metadata) ?? store.listNormalizedSources(input.studyContextId ?? "").map((source) => source.id);
      const wantsCard = /card|flashcard|question|quiz|retrieval/i.test(input.userTurn);
      const events: AgentRuntimeEvent[] = [
        {
          id: `${checkpointId}_output`,
          workflowId: input.workflowId,
          studyContextId: input.studyContextId,
          threadId,
          checkpointId,
          createdAt: new Date().toISOString(),
          type: "output",
          text:
            input.workflowId === "review-follow-up-chat"
              ? "I can use the review answer, feedback verdict, and source anchors to clarify the misconception."
              : "I can read this Study Context and propose changes, but I will not mutate scheduling directly."
        },
        {
          id: `${checkpointId}_read`,
          workflowId: input.workflowId,
          studyContextId: input.studyContextId,
          threadId,
          checkpointId,
          createdAt: new Date().toISOString(),
          type: "tool-request",
          toolCallId: `${checkpointId}_source_read`,
          toolName: "sourceContext.read",
          arguments: {}
        },
        ...(wantsCard && sourceIds.length > 0
          ? [
              {
                id: `${checkpointId}_proposal`,
                workflowId: input.workflowId,
                studyContextId: input.studyContextId,
                threadId,
                checkpointId,
                createdAt: new Date().toISOString(),
                type: "tool-request" as const,
                toolCallId: `${checkpointId}_proposal_tool`,
                toolName: "retrievalFacet.propose",
                arguments: {
                  conceptSeed: "Follow-up misconception",
                  expectedRecall: "A misconception should become a ratified Retrieval Facet before scheduling.",
                  sourceAnchorIds: [sourceIds[0]!]
                }
              },
              {
                id: `${checkpointId}_approval`,
                workflowId: input.workflowId,
                studyContextId: input.studyContextId,
                threadId,
                checkpointId,
                createdAt: new Date().toISOString(),
                type: "approval-request" as const,
                approval: {
                  id: `${checkpointId}_approval_request`,
                  requiredFor: "ratification" as const,
                  toolCallId: `${checkpointId}_ratify_tool`,
                  toolName: "retrievalFacet.ratify",
                  proposedAction: "Send the proposed Retrieval Facet to Ratification",
                  arguments: { candidateId: "pending-from-chat" }
                }
              }
            ]
          : [])
      ];

      return {
        threadId,
        checkpointId,
        status: events.some((event) => event.type === "approval-request") ? "waiting-for-approval" : "completed",
        events
      };
    },
    async continueWorkflow() {
      throw new Error("Continue is not implemented for the local deterministic runtime yet");
    },
    getCheckpoint() {
      return undefined;
    }
  };
}

function readReviewAnchorSourceIds(metadata: AgentRuntimeStartInput["metadata"]): string[] | undefined {
  if (!metadata || typeof metadata !== "object") return undefined;
  const reviewAnchor = (metadata as { readonly reviewAnchor?: unknown }).reviewAnchor;
  if (!reviewAnchor || typeof reviewAnchor !== "object") return undefined;
  const sourceAnchorIds = (reviewAnchor as { readonly sourceAnchorIds?: unknown }).sourceAnchorIds;
  return Array.isArray(sourceAnchorIds) ? sourceAnchorIds.filter((value): value is string => typeof value === "string") : undefined;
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
    latestPreview: undefined,
    latestRun: undefined,
    candidates: [],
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

function hashString(value: string): string {
  let hash = 0x811c9dc5;

  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }

  return (hash >>> 0).toString(16).padStart(8, "0");
}
