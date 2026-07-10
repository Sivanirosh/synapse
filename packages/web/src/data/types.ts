import type {
  AuthoringCandidate,
  AuthoringRecipeProviderCapability,
  AuthoringRunPreview,
  AuthoringRunResult,
  AuthoringSkillAsset,
  ChatDockThread,
  ChatTurnResponse,
  CreateDeckRequest,
  DeckSummary,
  FeedbackJob,
  FeedbackVerdict,
  HealthStatus,
  DeleteLocalModelRequest,
  DeleteLocalModelResult,
  ImportLocalModelOptions,
  ImportLocalModelResult,
  LearnerResponse,
  LearnerResponsePayload,
  LocalModelLibrary,
  LocalModelHealthStatus,
  LocalModelRuntimeStatus,
  ModelConnectionConfig,
  OpenLocalModelFolderResult,
  PreviewAuthoringRunRequest,
  ReviewCardListResponse,
  ReviewCardQuery,
  ScanLocalModelLibraryResult,
  ReviewCardSummary,
  StartLocalModelRuntimeRequest,
  StartAuthoringRunRequest,
  CompleteTeachBackAttemptResult,
  SubmitTeachBackExplanationResult,
  TeachBackAttempt,
  TeachBackGapCandidateResult,
  StorageBackupRequest,
  StorageBackupResult,
  StorageInfo,
  StorageResetRequest,
  StorageRestoreRequest,
  UpdateModelConnectionRequest
} from "@synapse/contracts";
import type {
  AuthoringSourceItem,
  AuthoringWorkspaceState,
  ChatDockOpenResult,
  Dashboard,
  ReviewCard,
  ReviewFollowUpLaunch,
  StudyContextSummary
} from "./model";
import type { CalibrationReason, MemoryRating } from "./model";

type MaybePromise<T> = T | Promise<T>;

export type ReviewSessionView = {
  readonly session: {
    readonly id: string;
    readonly studyContextId: string;
    readonly promptInstanceId: string;
  };
  readonly card: ReviewCard;
  readonly dueTotal: number;
};

export type FeedbackJobSnapshot = {
  readonly feedbackJob: FeedbackJob;
  readonly verdict?: FeedbackVerdict;
};

export type InsightsView = {
  readonly statistics: {
    readonly studyContextId: string;
    readonly dueCount: number;
    readonly reviewVolume: number;
    readonly observedRetention: { readonly rate: number; readonly remembered: number; readonly total: number };
    readonly calibrationRate: { readonly rate: number; readonly calibrationOutcomes: number; readonly totalReviewOutcomes: number };
    readonly weakRetrievalFacets: readonly {
      readonly retrievalFacetId: string;
      readonly reasons: readonly string[];
      readonly severityScore: number;
      readonly conceptLabel: string;
      readonly trend: "declining" | "stable" | "improving";
    }[];
    readonly memoryRatings: {
      readonly total: number;
      readonly again: { readonly count: number; readonly pct: number };
      readonly hard:  { readonly count: number; readonly pct: number };
      readonly good:  { readonly count: number; readonly pct: number };
      readonly easy:  { readonly count: number; readonly pct: number };
    } | null;
    readonly signalCounts: {
      readonly critical: number;
      readonly declining: number;
      readonly improving: number;
    };
    readonly teachBackGaps: readonly {
      readonly retrievalFacetId: string;
      readonly conceptId: string;
      readonly conceptLabel: string;
      readonly gap: string;
      readonly misconceptionTags: readonly string[];
      readonly count: number;
      readonly evidenceEventIds: readonly string[];
    }[];
  };
  readonly openLearnerModel: {
    readonly studyContextId: string;
    readonly concepts: readonly {
      readonly conceptId: string;
      readonly label: string;
      readonly masteryScore: number | null;
      readonly ratifiedFacetCount: number;
      readonly evidenceTraceIds: {
        readonly memory: readonly string[];
        readonly calibration: readonly string[];
        readonly efficacy: readonly string[];
        readonly scopeConfidence: readonly string[];
      };
    }[];
  };
  readonly semanticIndex: {
    readonly studyContextId: string;
    readonly status: "missing" | "empty" | "ready" | "stale" | "error";
    readonly recordCount: number;
    readonly lastSequence: number;
    readonly rebuiltAt?: string;
  };
};

export type VoiceTranscriptRouteResult = {
  readonly status: "routed" | "ignored";
  readonly target: "review" | "chat" | "teach-back";
  readonly transcriptId: string;
  readonly sessionId?: string;
  readonly promptInstanceId?: string;
  readonly threadId?: string;
  readonly studyContextId?: string;
  readonly attemptId?: string;
};

type RuntimeDataClient = {
  readonly getHealth: () => MaybePromise<HealthStatus>;
};

export type StorageDataClient = RuntimeDataClient & {
  readonly getStorageInfo: () => MaybePromise<StorageInfo>;
  readonly createStorageBackup: (input?: StorageBackupRequest) => MaybePromise<StorageBackupResult>;
  readonly restoreStorageBackup: (input: StorageRestoreRequest) => MaybePromise<StorageBackupResult>;
  readonly resetStorage: (input: StorageResetRequest) => MaybePromise<{ readonly ok: true; readonly storage: StorageInfo }>;
};

export type LocalModelDataClient = RuntimeDataClient & {
  readonly getLocalModels: () => MaybePromise<LocalModelLibrary>;
  readonly importLocalModel: (file: File, options?: ImportLocalModelOptions) => MaybePromise<ImportLocalModelResult>;
  readonly scanLocalModels: () => MaybePromise<ScanLocalModelLibraryResult>;
  readonly selectLocalModel: (modelId: string) => MaybePromise<ImportLocalModelResult>;
  readonly deleteLocalModel: (modelId: string, input: DeleteLocalModelRequest) => MaybePromise<DeleteLocalModelResult>;
  readonly openLocalModelFolder: () => MaybePromise<OpenLocalModelFolderResult>;
  readonly getLocalModelRuntime: () => MaybePromise<LocalModelRuntimeStatus>;
  readonly startLocalModelRuntime: (input?: StartLocalModelRuntimeRequest) => MaybePromise<LocalModelRuntimeStatus>;
  readonly stopLocalModelRuntime: () => MaybePromise<LocalModelRuntimeStatus>;
  readonly restartLocalModelRuntime: (input?: StartLocalModelRuntimeRequest) => MaybePromise<LocalModelRuntimeStatus>;
  readonly checkLocalModelRuntime: () => MaybePromise<LocalModelRuntimeStatus>;
  readonly checkLocalModel: () => MaybePromise<LocalModelHealthStatus>;
  readonly getModelConnection: () => MaybePromise<ModelConnectionConfig>;
  readonly updateModelConnection: (input: UpdateModelConnectionRequest) => MaybePromise<ModelConnectionConfig>;
};

type DashboardDataClient = {
  readonly getDashboard: () => MaybePromise<Dashboard>;
};

type DeckDataClient = {
  readonly createDeck: (input: CreateDeckRequest) => MaybePromise<DeckSummary>;
  readonly renameDeck: (id: string, name: string) => MaybePromise<DeckSummary>;
  readonly archiveDeck: (id: string) => MaybePromise<DeckSummary>;
  readonly listDeckReviewCards: (deckId: string, query?: ReviewCardQuery) => MaybePromise<ReviewCardListResponse>;
  readonly getReviewCard: (reviewCardId: string) => MaybePromise<ReviewCardSummary>;
  readonly listContexts: () => MaybePromise<readonly StudyContextSummary[]>;
  readonly getContext: (id: string) => MaybePromise<StudyContextSummary | undefined>;
  readonly updateStudyContextLanguage: (id: string, studyLanguage: string) => MaybePromise<StudyContextSummary>;
};

type ReviewDataClient = {
  readonly getReviewQueue: (contextId: string) => MaybePromise<readonly ReviewCard[]>;
  readonly startReviewSession: (contextId: string) => MaybePromise<ReviewSessionView>;
  readonly submitLearnerResponse: (
    sessionId: string,
    promptInstanceId: string,
    response: LearnerResponsePayload
  ) => MaybePromise<LearnerResponse>;
  readonly startFeedbackJob: (sessionId: string, learnerResponseId: string) => MaybePromise<FeedbackJob>;
  readonly getFeedbackJob: (jobId: string) => MaybePromise<FeedbackJobSnapshot>;
  readonly submitMemoryOutcome: (
    sessionId: string,
    promptInstanceId: string,
    rating: MemoryRating
  ) => MaybePromise<unknown>;
  readonly submitCalibrationOutcome: (
    sessionId: string,
    promptInstanceId: string,
    outcome: CalibrationReason
  ) => MaybePromise<unknown>;
};

type TeachBackDataClient = {
  readonly startTeachBackAttempt: (reviewCardId: string) => MaybePromise<TeachBackAttempt>;
  readonly getLatestTeachBackAttempt: (reviewCardId: string) => MaybePromise<TeachBackAttempt | undefined>;
  readonly submitTeachBackExplanation: (
    attemptId: string,
    explanation: string
  ) => MaybePromise<SubmitTeachBackExplanationResult>;
  readonly completeTeachBackAttempt: (attemptId: string) => MaybePromise<CompleteTeachBackAttemptResult>;
  readonly proposeTeachBackGapCandidate: (attemptId: string) => MaybePromise<TeachBackGapCandidateResult>;
};

type AuthoringDataClient = {
  readonly getAuthoringWorkspace: (studyContextId: string) => MaybePromise<AuthoringWorkspaceState>;
  readonly addSourceToInbox: (
    studyContextId: string,
    input: { readonly title?: string; readonly body: string; readonly contentType?: "text/plain" | "text/markdown" }
  ) => MaybePromise<AuthoringSourceItem>;
  readonly listVersionedSkillAssets: () => MaybePromise<readonly AuthoringSkillAsset[]>;
  readonly listAuthoringRecipeProviders: () => MaybePromise<readonly AuthoringRecipeProviderCapability[]>;
  readonly previewAuthoringRun: (
    studyContextId: string,
    input: PreviewAuthoringRunRequest
  ) => MaybePromise<AuthoringRunPreview>;
  readonly startAuthoringRun: (
    studyContextId: string,
    input: StartAuthoringRunRequest
  ) => MaybePromise<AuthoringRunResult>;
  readonly discardAuthoringCandidate: (candidateId: string) => MaybePromise<AuthoringCandidate>;
  readonly sendAuthoringCandidateToRatification: (candidateId: string) => MaybePromise<AuthoringCandidate>;
  readonly ratifyRetrievalFacet: (candidateId: string) => MaybePromise<unknown>;
};

type ChatDataClient = {
  readonly openContextChatThread: (studyContextId: string, notice?: string) => MaybePromise<ChatDockOpenResult>;
  readonly startReviewFollowUpThread: (input: ReviewFollowUpLaunch) => MaybePromise<ChatDockOpenResult>;
  readonly sendChatDockTurn: (thread: ChatDockThread, userTurn: string) => MaybePromise<ChatTurnResponse>;
  readonly sendChatTurn: (studyContextId: string, userTurn: string) => MaybePromise<ChatTurnResponse>;
};

type InsightsDataClient = {
  readonly getInsights: (studyContextId: string) => MaybePromise<InsightsView>;
  readonly rebuildSemanticMemory: (studyContextId: string) => MaybePromise<unknown>;
};

type VoiceDataClient = {
  readonly routeVoiceTranscript: (input: {
    readonly target: "review" | "chat" | "teach-back";
    readonly text: string;
    readonly sessionId?: string;
    readonly promptInstanceId?: string;
    readonly threadId?: string;
    readonly studyContextId?: string;
    readonly attemptId?: string;
  }) => MaybePromise<VoiceTranscriptRouteResult>;
};

export type DataClient = StorageDataClient &
  LocalModelDataClient &
  DashboardDataClient &
  DeckDataClient &
  ReviewDataClient &
  TeachBackDataClient &
  AuthoringDataClient &
  ChatDataClient &
  InsightsDataClient &
  VoiceDataClient;
