import type {
  ChatDockThread,
  ChatTurnResponse,
  DeleteLocalModelRequest,
  DeleteLocalModelResult,
  HealthStatus,
  ImportLocalModelOptions,
  ImportLocalModelResult,
  LearnerResponsePayload,
  LocalModelLibrary,
  LocalModelHealthStatus,
  LocalModelRuntimeStatus,
  ModelConnectionConfig,
  OpenLocalModelFolderResult,
  DeckSummary,
  ReviewCardListResponse,
  ReviewCardQuery,
  ReviewCardSummary,
  ScanLocalModelLibraryResult,
  StartLocalModelRuntimeRequest,
  StorageBackupRequest,
  StorageBackupResult,
  StorageInfo,
  StorageResetRequest,
  StorageRestoreRequest,
  UpdateModelConnectionRequest
} from "@synapse/contracts";
import type { CalibrationReason, MemoryRating } from "./model";
import type {
  ChatDockOpenResult,
  ReviewFollowUpLaunch
} from "./model";
import type {
  DataClient,
  FeedbackJobSnapshot,
  InsightsView,
  ReviewSessionView,
  VoiceTranscriptRouteResult
} from "./types";
import { normalizeInsightsView } from "./normalizeInsightsView";

export function createHttpDataClient(baseUrl: string): DataClient {
  const api = baseUrl.replace(/\/+$/, "");

  return {
    async getHealth(): Promise<HealthStatus> {
      return getJson(`${api}/health`);
    },
    async getStorageInfo(): Promise<StorageInfo> {
      return (await getJson<{ storage: StorageInfo }>(`${api}/settings/storage`)).storage;
    },
    async createStorageBackup(input: StorageBackupRequest = {}): Promise<StorageBackupResult> {
      return (await postJson<{ backup: StorageBackupResult }>(`${api}/settings/storage/backup`, input)).backup;
    },
    async restoreStorageBackup(input: StorageRestoreRequest): Promise<StorageBackupResult> {
      return (await postJson<{ backup: StorageBackupResult }>(`${api}/settings/storage/restore`, input)).backup;
    },
    async resetStorage(input: StorageResetRequest): Promise<{ readonly ok: true; readonly storage: StorageInfo }> {
      return postJson(`${api}/settings/storage/reset`, input);
    },
    async getLocalModels(): Promise<LocalModelLibrary> {
      return (await getJson<{ localModels: LocalModelLibrary }>(`${api}/settings/local-models`)).localModels;
    },
    async importLocalModel(file: File, options: ImportLocalModelOptions = {}): Promise<ImportLocalModelResult> {
      const formData = new FormData();
      formData.set("file", file);
      if (options.importedAt) formData.set("importedAt", options.importedAt);
      return requestJson(`${api}/settings/local-models/import`, {
        method: "POST",
        body: formData
      });
    },
    async scanLocalModels(): Promise<ScanLocalModelLibraryResult> {
      return postJson(`${api}/settings/local-models/scan`, {});
    },
    async selectLocalModel(modelId: string): Promise<ImportLocalModelResult> {
      return requestJson(`${api}/settings/local-models/${encodeURIComponent(modelId)}/select`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: "{}"
      });
    },
    async deleteLocalModel(modelId: string, input: DeleteLocalModelRequest): Promise<DeleteLocalModelResult> {
      return requestJson(`${api}/settings/local-models/${encodeURIComponent(modelId)}`, {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(input)
      });
    },
    async openLocalModelFolder(): Promise<OpenLocalModelFolderResult> {
      return postJson(`${api}/settings/local-models/open-folder`, {});
    },
    async getLocalModelRuntime(): Promise<LocalModelRuntimeStatus> {
      return (await getJson<{ runtime: LocalModelRuntimeStatus }>(`${api}/local-model/runtime`)).runtime;
    },
    async startLocalModelRuntime(input: StartLocalModelRuntimeRequest = {}): Promise<LocalModelRuntimeStatus> {
      return (await postJson<{ runtime: LocalModelRuntimeStatus }>(`${api}/local-model/runtime/start`, input)).runtime;
    },
    async stopLocalModelRuntime(): Promise<LocalModelRuntimeStatus> {
      return (await postJson<{ runtime: LocalModelRuntimeStatus }>(`${api}/local-model/runtime/stop`, {})).runtime;
    },
    async restartLocalModelRuntime(input: StartLocalModelRuntimeRequest = {}): Promise<LocalModelRuntimeStatus> {
      return (await postJson<{ runtime: LocalModelRuntimeStatus }>(`${api}/local-model/runtime/restart`, input)).runtime;
    },
    async checkLocalModelRuntime(): Promise<LocalModelRuntimeStatus> {
      return (await postJson<{ runtime: LocalModelRuntimeStatus }>(`${api}/local-model/runtime/check`, {})).runtime;
    },
    async checkLocalModel(): Promise<LocalModelHealthStatus> {
      return (await getJson<{ localModel: LocalModelHealthStatus }>(`${api}/local-model/check`)).localModel;
    },
    async getModelConnection(): Promise<ModelConnectionConfig> {
      return (await getJson<{ modelConnection: ModelConnectionConfig }>(`${api}/model-connection`)).modelConnection;
    },
    async updateModelConnection(input: UpdateModelConnectionRequest): Promise<ModelConnectionConfig> {
      return (await patchJson<{ modelConnection: ModelConnectionConfig }>(`${api}/model-connection`, input)).modelConnection;
    },
    async getDashboard() {
      return getJson(`${api}/dashboard`);
    },
    async createDeck(input) {
      return (await postJson<{ deck: DeckSummary }>(`${api}/study-contexts`, input)).deck;
    },
    async renameDeck(id, name) {
      return (await patchJson<{ deck: DeckSummary }>(`${api}/study-contexts/${id}`, { name })).deck;
    },
    async archiveDeck(id) {
      return (await postJson<{ deck: DeckSummary }>(`${api}/study-contexts/${id}/archive`, {})).deck;
    },
    async listDeckReviewCards(deckId: string, query: ReviewCardQuery = {}): Promise<ReviewCardListResponse> {
      const search = new URLSearchParams();
      if (query.q) search.set("q", query.q);
      if (query.promptFormat) search.set("promptFormat", query.promptFormat);
      if (query.due) search.set("due", query.due);
      if (query.sort) search.set("sort", query.sort);
      const suffix = search.toString() ? `?${search.toString()}` : "";
      return getJson(`${api}/decks/${deckId}/review-cards${suffix}`);
    },
    async getReviewCard(reviewCardId: string): Promise<ReviewCardSummary> {
      return (await getJson<{ card: ReviewCardSummary }>(`${api}/review-cards/${reviewCardId}`)).card;
    },
    async listContexts() {
      return (await getJson<{ contexts: DataClient extends { listContexts: () => infer T } ? Awaited<T> : never }>(`${api}/contexts`)).contexts;
    },
    async getContext(id: string) {
      return (await getJson<{ context: Awaited<ReturnType<DataClient["getContext"]>> }>(`${api}/contexts/${id}`)).context;
    },
    async updateStudyContextLanguage(id: string, studyLanguage: string) {
      return (await patchJson<{ context: Awaited<ReturnType<DataClient["updateStudyContextLanguage"]>> }>(`${api}/contexts/${id}/language`, { studyLanguage })).context;
    },
    async getReviewQueue(contextId: string) {
      try {
        const session = await this.startReviewSession(contextId);
        return [session.card];
      } catch {
        return [];
      }
    },
    async startReviewSession(contextId: string): Promise<ReviewSessionView> {
      return postJson(`${api}/contexts/${contextId}/review/sessions`, {});
    },
    async submitLearnerResponse(sessionId: string, promptInstanceId: string, response: LearnerResponsePayload) {
      return (await postJson<{ result: { learnerResponse: Awaited<ReturnType<DataClient["submitLearnerResponse"]>> } }>(
        `${api}/review/sessions/${sessionId}/learner-response`,
        { promptInstanceId, response }
      )).result.learnerResponse;
    },
    async startFeedbackJob(sessionId: string, learnerResponseId: string) {
      return (await postJson<{ feedbackJob: Awaited<ReturnType<DataClient["startFeedbackJob"]>> }>(
        `${api}/review/sessions/${sessionId}/feedback-jobs`,
        { learnerResponseId }
      )).feedbackJob;
    },
    async getFeedbackJob(jobId: string): Promise<FeedbackJobSnapshot> {
      return getJson(`${api}/feedback-jobs/${jobId}`);
    },
    async submitMemoryOutcome(sessionId: string, promptInstanceId: string, rating: MemoryRating) {
      return (await postJson<{ result: unknown }>(`${api}/review/sessions/${sessionId}/memory-outcome`, {
        promptInstanceId,
        rating
      })).result;
    },
    async submitCalibrationOutcome(sessionId: string, promptInstanceId: string, outcome: CalibrationReason) {
      return (await postJson<{ result: unknown }>(`${api}/review/sessions/${sessionId}/calibration-outcome`, {
        promptInstanceId,
        outcome
      })).result;
    },
    async startTeachBackAttempt(reviewCardId: string) {
      return (await postJson<{ attempt: Awaited<ReturnType<DataClient["startTeachBackAttempt"]>> }>(
        `${api}/review-cards/${reviewCardId}/teach-back/attempts`,
        {}
      )).attempt;
    },
    async getLatestTeachBackAttempt(reviewCardId: string) {
      return (await getJson<{ attempt?: Awaited<ReturnType<DataClient["getLatestTeachBackAttempt"]>> }>(
        `${api}/review-cards/${reviewCardId}/teach-back/attempts/latest`
      )).attempt;
    },
    async submitTeachBackExplanation(attemptId: string, explanation: string) {
      return postJson(`${api}/teach-back/attempts/${attemptId}/explanation`, { explanation });
    },
    async completeTeachBackAttempt(attemptId: string) {
      return postJson(`${api}/teach-back/attempts/${attemptId}/summary`, {});
    },
    async proposeTeachBackGapCandidate(attemptId: string) {
      return postJson(`${api}/teach-back/attempts/${attemptId}/gap-candidate`, {});
    },
    async getAuthoringWorkspace(studyContextId: string) {
      return (await getJson<{ workspace: Awaited<ReturnType<DataClient["getAuthoringWorkspace"]>> }>(
        `${api}/contexts/${studyContextId}/authoring-workspace`
      )).workspace;
    },
    async addSourceToInbox(studyContextId, input) {
      return (await postJson<{ source: Awaited<ReturnType<DataClient["addSourceToInbox"]>> }>(
        `${api}/contexts/${studyContextId}/sources`,
        input
      )).source;
    },
    async listVersionedSkillAssets() {
      return (await getJson<{ skillAssets: Awaited<ReturnType<DataClient["listVersionedSkillAssets"]>> }>(`${api}/authoring/skill-assets`)).skillAssets;
    },
    async listAuthoringRecipeProviders() {
      return (await this.getAuthoringWorkspace((await this.getDashboard()).primaryContextId)).providerCapabilities;
    },
    async previewAuthoringRun(studyContextId, input) {
      return (await postJson<{ preview: Awaited<ReturnType<DataClient["previewAuthoringRun"]>> }>(
        `${api}/contexts/${studyContextId}/authoring/preview`,
        input
      )).preview;
    },
    async startAuthoringRun(studyContextId, input) {
      return (await postJson<{ result: Awaited<ReturnType<DataClient["startAuthoringRun"]>> }>(
        `${api}/contexts/${studyContextId}/authoring/runs`,
        input
      )).result;
    },
    async discardAuthoringCandidate(candidateId) {
      return (await postJson<{ candidate: Awaited<ReturnType<DataClient["discardAuthoringCandidate"]>> }>(
        `${api}/authoring/candidates/${candidateId}/discard`,
        {}
      )).candidate;
    },
    async sendAuthoringCandidateToRatification(candidateId) {
      return (await postJson<{ candidate: Awaited<ReturnType<DataClient["sendAuthoringCandidateToRatification"]>> }>(
        `${api}/authoring/candidates/${candidateId}/ratification`,
        {}
      )).candidate;
    },
    async ratifyRetrievalFacet(candidateId) {
      return postJson(`${api}/ratification/candidates/${candidateId}/ratify`, {});
    },
    async openContextChatThread(studyContextId, notice): Promise<ChatDockOpenResult> {
      const body = await postJson<{ thread: ChatDockThread }>(`${api}/contexts/${studyContextId}/chat-open`, {
        scope: { mode: "context_only" }
      });
      return { ok: true, thread: body.thread, notice };
    },
    async startReviewFollowUpThread(input: ReviewFollowUpLaunch): Promise<ChatDockOpenResult> {
      if (!input.feedbackVerdictId) {
        const body = await postJson<{ thread: ChatDockThread }>(`${api}/contexts/${input.studyContextId}/chat-open`, {
          scope: { mode: "context_only" }
        });
        return {
          ok: false,
          thread: body.thread,
          errorCode: "feedback_verdict_required",
          notice: "A persisted Feedback Verdict is required before review follow-up chat can open."
        };
      }

      const body = await postJson<{ thread: ChatDockThread }>(`${api}/contexts/${input.studyContextId}/review-follow-up`, {
        sessionId: input.sessionId,
        feedbackVerdictId: input.feedbackVerdictId
      });
      return { ok: true, thread: body.thread };
    },
    async sendChatDockTurn(thread: ChatDockThread, userTurn: string): Promise<ChatTurnResponse> {
      return postJson(`${api}/chat-dock-turn`, { threadId: thread.id, userTurn });
    },
    async sendChatTurn(studyContextId: string, userTurn: string): Promise<ChatTurnResponse> {
      return postJson<ChatTurnResponse>(
        `${api}/contexts/${studyContextId}/chat-turn`,
        { userTurn }
      );
    },
    async getInsights(studyContextId: string): Promise<InsightsView> {
      const raw = await getJson<Parameters<typeof normalizeInsightsView>[0]>(
        `${api}/contexts/${studyContextId}/insights`
      );
      return normalizeInsightsView(raw);
    },
    async rebuildSemanticMemory(studyContextId: string) {
      return postJson(`${api}/contexts/${studyContextId}/semantic-memory/rebuild`, {});
    },
    async routeVoiceTranscript(input): Promise<VoiceTranscriptRouteResult> {
      return (await postJson<{ result: VoiceTranscriptRouteResult }>(`${api}/voice-transcript`, input)).result;
    }
  };
}

async function getJson<T>(url: string): Promise<T> {
  return requestJson<T>(url, { method: "GET" });
}

async function postJson<T>(url: string, body: unknown): Promise<T> {
  return requestJson<T>(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body)
  });
}

async function patchJson<T>(url: string, body: unknown): Promise<T> {
  return requestJson<T>(url, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body)
  });
}

async function requestJson<T>(url: string, init: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  const text = await response.text();
  const payload = text ? JSON.parse(text) as unknown : undefined;

  if (!response.ok) {
    const message = readErrorMessage(payload) ?? `Synapse API request failed with HTTP ${response.status}`;
    throw new Error(message);
  }

  return payload as T;
}

function readErrorMessage(payload: unknown): string | undefined {
  if (!payload || typeof payload !== "object") return undefined;
  const error = (payload as { readonly error?: unknown }).error;
  if (!error || typeof error !== "object") return undefined;
  const message = (error as { readonly message?: unknown }).message;
  if (typeof message === "string") return message;
  const issues = (error as { readonly issues?: unknown }).issues;
  if (Array.isArray(issues) && issues[0] && typeof issues[0] === "object") {
    const issueMessage = (issues[0] as { readonly message?: unknown }).message;
    if (typeof issueMessage === "string") return issueMessage;
  }
  return undefined;
}
