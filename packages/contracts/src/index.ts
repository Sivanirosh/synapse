export type HealthStatus = {
  readonly status: "ok";
  readonly app: "synapse";
  readonly runtime?: {
    readonly databaseMode: "persistent" | "memory-test" | "injected";
    readonly databasePath?: string;
    readonly demoMode: boolean;
    readonly modelSource?: ModelConnectionSource;
    readonly modelRuntime?: ModelConnectionRuntime;
  };
};

export type StorageBackupManifest = {
  readonly format: "synapse.sqlite-backup";
  readonly schemaVersion: 1;
  readonly appVersion: string;
  readonly createdAt: string;
  readonly database: {
    readonly mode: "persistent";
    readonly sourcePath: string;
    readonly fileName: "synapse.sqlite";
    readonly sizeBytes: number;
    readonly sha256: string;
  };
  readonly integrity: {
    readonly algorithm: "sha256";
    readonly sqliteIntegrity: "ok";
    readonly checkedAt: string;
  };
  readonly rebuildable: {
    readonly semanticMemoryIndex: true;
    readonly statisticsProjections: true;
  };
};

export type StorageHealthStatus = {
  readonly status: "ok" | "unavailable" | "error";
  readonly checkedAt: string;
  readonly databaseMode: "persistent" | "memory-test" | "injected";
  readonly databasePath?: string;
  readonly dataDirectory?: string;
  readonly defaultBackupDirectory?: string;
  readonly dataPresent: boolean;
  readonly writable: boolean;
  readonly databaseSizeBytes?: number;
  readonly sqliteIntegrity?: "ok" | "error" | "not_checked";
  readonly errorCode?: StorageManagementErrorCode;
  readonly errorMessage?: string;
};

export type StorageInfo = {
  readonly runtime: NonNullable<HealthStatus["runtime"]>;
  readonly health: StorageHealthStatus;
};

export type StorageBackupRequest = {
  readonly backupDirectory?: string;
};

export type StorageBackupResult = {
  readonly directory: string;
  readonly manifestPath: string;
  readonly databasePath: string;
  readonly manifest: StorageBackupManifest;
};

export type StorageRestoreRequest = {
  readonly backupDirectory: string;
  readonly overwrite?: boolean;
  readonly confirmation?: "RESTORE";
};

export type StorageResetRequest = {
  readonly mode: "demo" | "all";
  readonly confirmation?: "RESET DEMO DATA" | "RESET ALL LOCAL DATA";
};

export type StorageManagementErrorCode =
  | "storage_unavailable"
  | "database_busy"
  | "invalid_backup"
  | "schema_version_unsupported"
  | "permission_denied"
  | "restore_would_overwrite"
  | "destructive_confirmation_required";

export type LocalModelHealthStatus = {
  readonly status: "available" | "unavailable";
  readonly checkedAt: string;
  readonly latencyMs: number;
  readonly model?: string;
  readonly finishReason?: "stop" | "length" | "tool-calls";
  readonly responseText?: string;
  readonly errorMessage?: string;
};

export type LocalModelLibraryErrorCode =
  | "invalid_model_file"
  | "model_file_too_large"
  | "model_duplicate"
  | "model_storage_unavailable"
  | "permission_denied"
  | "insufficient_storage"
  | "model_not_found"
  | "model_delete_confirmation_required"
  | "model_in_use"
  | "open_folder_unsupported";

export type LocalModelProfile = {
  readonly modelId: string;
  readonly displayName: string;
  readonly runtime: "llama.cpp";
  readonly filename: string;
  readonly path: string;
  readonly sizeBytes: number;
  readonly sha256?: string;
  readonly importedAt: string;
  readonly selected: boolean;
  readonly filePresent?: boolean;
};

export type LocalModelLibrary = {
  readonly modelDirectory: string;
  readonly selectedModelId?: string;
  readonly models: readonly LocalModelProfile[];
};

export type ImportLocalModelOptions = {
  readonly importedAt?: string;
};

export type ImportLocalModelResult = {
  readonly localModels: LocalModelLibrary;
  readonly modelConnection: ModelConnectionConfig;
};

export type ScanLocalModelLibraryResult = ImportLocalModelResult & {
  readonly registeredCount: number;
  readonly missingCount: number;
};

export type DeleteLocalModelRequest = {
  readonly deleteFile: boolean;
  readonly confirmation?: "DELETE LOCAL MODEL FILE";
};

export type DeleteLocalModelResult = {
  readonly localModels: LocalModelLibrary;
  readonly modelConnection: ModelConnectionConfig;
};

export type OpenLocalModelFolderResult = {
  readonly opened: boolean;
  readonly modelDirectory: string;
};

export type LocalModelRuntimeErrorCode =
  | "model_not_selected"
  | "model_file_missing"
  | "llama_server_missing"
  | "llama_server_start_failed"
  | "port_in_use"
  | "model_unavailable"
  | "model_start_timeout"
  | "permission_denied";

export type LocalModelRuntimeStatus = {
  readonly status: "stopped" | "starting" | "running" | "error";
  readonly managed: boolean;
  readonly runtime: "llama.cpp";
  readonly modelId?: string;
  readonly modelPath?: string;
  readonly baseUrl: string;
  readonly port: number;
  readonly pid?: number;
  readonly checkedAt: string;
  readonly latencyMs?: number;
  readonly errorCode?: LocalModelRuntimeErrorCode;
  readonly errorMessage?: string;
};

export type StartLocalModelRuntimeRequest = {
  readonly modelId?: string;
  readonly port?: number;
  readonly contextSize?: number;
};

export type ModelConnectionSource = "local" | "api";
export type ModelConnectionRuntime = "ollama" | "llama.cpp" | "openai-compatible" | "deterministic";

export type ModelConnectionConfig = {
  readonly source: ModelConnectionSource;
  readonly runtime: ModelConnectionRuntime;
  readonly providerName: string;
  readonly baseUrl: string;
  readonly model: string;
  readonly temperature?: number;
  readonly timeoutMs?: number;
  readonly apiKeyConfigured: boolean;
};

export const DEEPSEEK_MODEL_PROVIDER_NAME = "deepseek";
export const DEEPSEEK_MODEL_BASE_URL = "https://api.deepseek.com/v1";
export const DEEPSEEK_MODEL_NAME = "deepseek-v4-flash";

export const OPENAI_CODEX_MODEL_PROVIDER_NAME = "openai-codex";
export const OPENAI_CODEX_MODEL_BASE_URL = "https://api.openai.com/v1";
export const OPENAI_CODEX_MODEL_NAME = "codex-mini-latest";

export type StudyContextMode = "personal" | "course-exam";

export type DeckStatus = "active" | "archived";

export type DeckSummary = {
  readonly id: string;
  readonly name: string;
  readonly mode: StudyContextMode;
  readonly studyLanguage: string;
  readonly description?: string;
  readonly status: DeckStatus;
  readonly sourceCount: number;
  readonly cardCount: number;
  readonly dueCount: number;
  readonly lastStudiedAt?: string;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly archivedAt?: string;
  readonly due: number;
  readonly facets: number;
  readonly retention: number;
};

export type SchedulerCardState = "New" | "Learning" | "Review" | "Relearning";

export type ReviewCardSchedulerSummary = {
  readonly state: SchedulerCardState;
  readonly due: string;
  readonly lastReview?: string;
  readonly reps: number;
  readonly lapses: number;
  readonly stability: number | null;
  readonly difficulty: number | null;
};

export type ReviewCardSummary = {
  readonly id: string;
  readonly deckId: string;
  readonly conceptId: string;
  readonly conceptLabel: string;
  readonly promptFormats: readonly PromptFormat[];
  readonly primaryPromptFormat: PromptFormat;
  readonly expectedRecall: string;
  readonly answerKeySummary: string;
  readonly sourceAnchorIds: readonly string[];
  readonly scheduler: ReviewCardSchedulerSummary;
  readonly ratifiedAt: string;
};

export type ReviewCardDueFilter = "all" | "due" | "not-due";
export type ReviewCardSort = "created" | "due" | "concept";

export type ReviewCardQuery = {
  readonly q?: string;
  readonly promptFormat?: PromptFormat | "all";
  readonly due?: ReviewCardDueFilter;
  readonly sort?: ReviewCardSort;
};

export type ReviewCardListResponse = {
  readonly deck: DeckSummary;
  readonly cards: readonly ReviewCardSummary[];
  readonly total: number;
  readonly query: ReviewCardQuery;
};

export type DashboardStat = {
  readonly key: string;
  readonly label: string;
  readonly value: string;
};

export type Dashboard = {
  readonly dueTotal: number;
  readonly primaryContextId: string;
  readonly stats: readonly DashboardStat[];
  readonly contexts: readonly DeckSummary[];
  readonly decks: readonly DeckSummary[];
  readonly recent: readonly string[];
};

export type CreateDeckRequest = {
  readonly name: string;
  readonly studyLanguage?: string;
  readonly description?: string;
};

export type RenameDeckRequest = {
  readonly name?: string;
  readonly description?: string;
};

export type UpdateModelConnectionRequest = {
  readonly source?: ModelConnectionSource;
  readonly runtime?: ModelConnectionRuntime;
  readonly providerName?: string;
  readonly baseUrl?: string;
  readonly model?: string;
  readonly apiKey?: string;
  readonly temperature?: number;
  readonly timeoutMs?: number;
};

export type ContractJsonPrimitive = string | number | boolean | null;
export type ContractJsonValue =
  | ContractJsonPrimitive
  | ContractJsonObject
  | readonly ContractJsonValue[];
export type ContractJsonObject = {
  readonly [key: string]: ContractJsonValue;
};

export type AnswerKey = {
  readonly expected: string;
  readonly acceptedVariants?: readonly string[];
  readonly rubric?: readonly string[];
  readonly commonExclusions?: readonly string[];
  readonly sourceAnchorIds?: readonly string[];
  readonly sourceQuotes?: readonly AnswerKeySourceQuote[];
};

export type PromptFormat = "recall" | "cloze" | "choice";

export type AnswerKeySourceQuote = {
  readonly sourceId: string;
  readonly sourceChunkId?: string;
  readonly quote: string;
  readonly startOffset?: number;
  readonly endOffset?: number;
};

export type RecallPromptSpec = {
  readonly promptText: string;
};

export type ClozeSpan = {
  readonly id: string;
  readonly start: number;
  readonly end: number;
  readonly answer: string;
};

export type ClozePromptSpec = {
  readonly text: string;
  readonly spans: readonly ClozeSpan[];
};

export type ChoicePromptOption = {
  readonly id: string;
  readonly text: string;
  readonly isCorrect: boolean;
  readonly rationale?: string;
};

export type ChoicePromptSpec = {
  readonly options: readonly ChoicePromptOption[];
};

export type PromptFormatPolicy = {
  readonly primary: PromptFormat;
  readonly alternates: readonly PromptFormat[];
  readonly recall?: RecallPromptSpec;
  readonly cloze?: ClozePromptSpec;
  readonly choice?: ChoicePromptSpec;
};

export type PromptInstanceReferences = {
  readonly retrievalFacetId: string;
  readonly candidateId: string;
  readonly conceptId: string;
  readonly sourceAnchorIds: readonly string[];
};

export type PromptInstanceScopeAnchor = {
  readonly kind: "retrieval-facet";
  readonly retrievalFacetId: string;
  readonly sourceAnchorIds: readonly string[];
};

export type PromptInstanceBase = {
  readonly id: string;
  readonly renderer: "deterministic";
  readonly promptKind: PromptFormat;
  readonly retrievalFacetId: string;
  readonly studyContextId: string;
  readonly promptText: string;
  readonly expectedRecall: string;
  readonly answerKey: AnswerKey;
  readonly references: PromptInstanceReferences;
  readonly scopeAnchor: PromptInstanceScopeAnchor;
  readonly renderedAt: string;
};

export type RecallPromptInstance = PromptInstanceBase & {
  readonly promptKind: "recall";
};

export type ClozePromptInstance = PromptInstanceBase & {
  readonly promptKind: "cloze";
  readonly cloze: ClozePromptSpec;
};

export type ChoicePromptInstance = PromptInstanceBase & {
  readonly promptKind: "choice";
  readonly choices: readonly ChoicePromptOption[];
};

export type PromptInstance = RecallPromptInstance | ClozePromptInstance | ChoicePromptInstance;

export type LearnerResponsePayload =
  | {
      readonly kind: "text" | "transcript";
      readonly text: string;
      readonly confidence?: number;
    }
  | {
      readonly kind: "choice";
      readonly selectedOptionId: string;
      readonly confidence?: number;
    }
  | {
      readonly kind: "cloze";
      readonly answers: readonly {
        readonly spanId: string;
        readonly text: string;
      }[];
      readonly confidence?: number;
    };

export type LearnerResponse = {
  readonly id: string;
  readonly sessionId: string;
  readonly promptInstanceId: string;
  readonly retrievalFacetId: string;
  readonly studyContextId: string;
  readonly payload: LearnerResponsePayload;
  readonly submittedAt: string;
};

export type DeterministicFeedback = {
  readonly kind: "accepted_answer_match" | "not_available";
  readonly correctness: "correct" | "unjudged";
  readonly feedbackText: string;
  readonly suggestedMemoryOutcome?: "Again" | "Hard" | "Good" | "Easy";
};

export type FeedbackJobStatus = "pending" | "streaming" | "completed" | "failed" | "stale";

export type FeedbackJob = {
  readonly id: string;
  readonly sessionId: string;
  readonly promptInstanceId: string;
  readonly learnerResponseId: string;
  readonly retrievalFacetId: string;
  readonly studyContextId: string;
  readonly status: FeedbackJobStatus;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly completedAt?: string;
  readonly failedAt?: string;
  readonly errorCode?: string;
  readonly errorMessage?: string;
  readonly verdictId?: string;
};

export type FeedbackVerdict = {
  readonly id: string;
  readonly jobId: string;
  readonly sessionId: string;
  readonly promptInstanceId: string;
  readonly learnerResponseId: string;
  readonly retrievalFacetId: string;
  readonly studyContextId: string;
  readonly correctness: "correct" | "partial" | "incorrect" | "unjudgeable";
  readonly missingPieces: readonly string[];
  readonly misconceptionTags: readonly string[];
  readonly sourceAnchorIds: readonly string[];
  readonly suggestedMemoryOutcome?: "Again" | "Hard" | "Good" | "Easy";
  readonly feedbackText: string;
  readonly model: {
    readonly responseId: string;
    readonly model: string;
  };
  readonly createdAt: string;
};

export type TeachBackAttemptStatus = "awaiting_explanation" | "question_asked" | "turn_cap_reached" | "completed";

export type TeachBackTurn = {
  readonly id: string;
  readonly role: "learner" | "assistant";
  readonly kind: "explanation" | "candid_question";
  readonly text: string;
  readonly createdAt: string;
};

export type TeachBackSummary = {
  readonly id: string;
  readonly explainedWell: readonly string[];
  readonly missingPieces: readonly string[];
  readonly misconceptionTags: readonly string[];
  readonly sourceAnchorIds: readonly string[];
  readonly suggestedMemoryOutcome?: "Again" | "Hard" | "Good" | "Easy";
  readonly summaryText: string;
  readonly model: {
    readonly responseId: string;
    readonly model: string;
  };
  readonly createdAt: string;
};

export type TeachBackAttempt = {
  readonly id: string;
  readonly studyContextId: string;
  readonly retrievalFacetId: string;
  readonly answerKey: AnswerKey;
  readonly sourceAnchorIds: readonly string[];
  readonly status: TeachBackAttemptStatus;
  readonly prompt: string;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly turns: readonly TeachBackTurn[];
  readonly summary?: TeachBackSummary;
};

export type StartTeachBackAttemptResult = {
  readonly attempt: TeachBackAttempt;
};

export type GetLatestTeachBackAttemptResult = {
  readonly attempt?: TeachBackAttempt;
};

export type SubmitTeachBackExplanationRequest = {
  readonly explanation: string;
};

export type SubmitTeachBackExplanationResult = {
  readonly attempt: TeachBackAttempt;
  readonly learnerTurn: TeachBackTurn;
  readonly assistantQuestion: TeachBackTurn;
};

export type TeachBackGapCandidate = {
  readonly id: string;
  readonly conceptId: string;
  readonly studyContextId: string;
  readonly expectedRecall: string;
  readonly answerKey?: AnswerKey;
  readonly promptFormatPolicy: PromptFormatPolicy;
  readonly sourceAnchorIds: readonly string[];
  readonly status: "candidate" | "ratified";
  readonly createdAt: string;
};

export type TeachBackGapCandidateResult = {
  readonly attempt: TeachBackAttempt;
  readonly candidate: TeachBackGapCandidate;
  readonly reason: string;
  readonly readyForRatification: boolean;
};

export type CompleteTeachBackAttemptResult = {
  readonly attempt: TeachBackAttempt;
  readonly summary: TeachBackSummary;
};

export type ChatTurnEvent =
  | {
      readonly kind: "grounded-response";
      readonly text: string;
    }
  | {
      readonly kind: "tool-result";
      readonly toolName: string;
      readonly mutationClass: "read";
      readonly result: ContractJsonObject;
    }
  | {
      readonly kind: "proposal";
      readonly toolName: string;
      readonly mutationClass: "proposal";
      readonly result: ContractJsonObject;
    }
  | {
      readonly kind: "approval-request";
      readonly approval: {
        readonly id: string;
        readonly requiredFor: "commit-tool" | "ratification";
        readonly toolCallId: string;
        readonly toolName: string;
        readonly proposedAction: string;
        readonly arguments: ContractJsonObject;
      };
    }
  | {
      readonly kind: "tutor-turn";
      readonly move: "hint" | "socratic_question" | "worked_example" | "answer_reveal";
      readonly message: string;
      readonly retrievalFacetId: string;
      readonly promptInstanceId: string;
    };

export type ChatTurnResponse = {
  readonly studyContextId: string;
  readonly threadId: string;
  readonly checkpointId: string;
  readonly events: readonly ChatTurnEvent[];
};

export type ChatDockThreadMode = "context_only" | "review_follow_up";

export type ReviewFollowUpAnchor = {
  readonly sessionId: string;
  readonly promptInstance: PromptInstance;
  readonly answerKey: AnswerKey;
  readonly learnerResponse: LearnerResponse;
  readonly feedbackVerdict: FeedbackVerdict;
  readonly sourceAnchorIds: readonly string[];
};

export type ChatDockThread = {
  readonly id: string;
  readonly mode: ChatDockThreadMode;
  readonly studyContextId: string;
  readonly title: string;
  readonly openedAt: string;
  readonly anchor?: ReviewFollowUpAnchor;
};

export type ChatDockScope =
  | {
      readonly mode: "context_only";
    }
  | {
      readonly mode: "review_follow_up";
      readonly sessionId: string;
      readonly feedbackVerdictId: string;
    };

export type SemanticMemoryRecordKind =
  | "source_chunk"
  | "answer_key"
  | "learner_response"
  | "feedback_verdict"
  | "misconception_tag"
  | "follow_up_summary"
  | "learner_overlay";

export type SemanticMemoryIndexRecord = {
  readonly id: string;
  readonly studyContextId: string;
  readonly kind: SemanticMemoryRecordKind;
  readonly ownerId: string;
  readonly text: string;
  readonly sourceAnchorIds: readonly string[];
  readonly retrievalFacetId?: string;
  readonly promptInstanceId?: string;
  readonly learnerResponseId?: string;
  readonly feedbackVerdictId?: string;
  readonly eventSequence?: number;
  readonly createdAt: string;
};

export type SemanticMemoryIndexStatus = {
  readonly studyContextId: string;
  readonly status: "missing" | "empty" | "ready" | "stale" | "error";
  readonly version: "deterministic-hybrid-v1";
  readonly recordCount: number;
  readonly lastSequence: number;
  readonly rebuiltAt?: string;
  readonly errorCode?: "index_rebuild_failed" | "index_stale" | "unsupported_embedding_provider";
  readonly errorMessage?: string;
};

export type SemanticMemoryIndexQueryResult = {
  readonly status: SemanticMemoryIndexStatus;
  readonly results: readonly {
    readonly record: SemanticMemoryIndexRecord;
    readonly score: number;
    readonly matchedTerms: readonly string[];
  }[];
};

export type AuthoringLanguagePolicy = {
  readonly sourceLanguage: string;
  readonly outputLanguage: string;
  readonly allowBilingual?: boolean;
};

export type AuthoringSkillAsset = {
  readonly id: string;
  readonly version: string;
  readonly promptKind: PromptFormat;
  readonly title: string;
  readonly description: string;
  readonly instruction?: string;
  readonly outputSchemaName?: string;
  readonly positiveExample?: ContractJsonObject;
  readonly negativeExample?: ContractJsonObject;
  readonly developerEditable: true;
};

export type AuthoringRunStatus = "previewed" | "completed" | "completed_with_rejections" | "failed";

export type AuthoringRun = {
  readonly id: string;
  readonly studyContextId: string;
  readonly sourceIds: readonly string[];
  readonly languagePolicy: AuthoringLanguagePolicy;
  readonly skillAssetRefs: readonly {
    readonly id: string;
    readonly version: string;
  }[];
  readonly status: AuthoringRunStatus;
  readonly requestedAt: string;
  readonly completedAt?: string;
  readonly modelResponseId?: string;
  readonly generationTraceId?: string;
};

export type AuthoringValidationIssue = {
  readonly field: string;
  readonly code:
    | "source_required"
    | "unsupported_source_type"
    | "authoring_language_policy_required"
    | "skill_asset_not_found"
    | "invalid_model_output"
    | "prompt_text_required"
    | "prompt_discloses_answer"
    | "concept_label_duplicates_answer"
    | "source_quote_required"
    | "source_quote_not_in_source"
    | "choice_distractor_rationale_required"
    | "invalid_cloze_span"
    | "authoring_candidate_discard_failed"
    | "ratification_queue_write_failed";
  readonly message: string;
};

export type AuthoringCandidateStatus =
  | "draft"
  | "valid"
  | "rejected"
  | "discarded"
  | "queued_for_ratification"
  | "ratified"
  | "superseded";

export type AuthoringCandidate = {
  readonly id: string;
  readonly runId: string;
  readonly status: AuthoringCandidateStatus;
  readonly statusUpdatedAt: string;
  readonly conceptLabel: string;
  readonly promptText?: string;
  readonly expectedRecall: string;
  readonly answerKey?: AnswerKey;
  readonly promptFormatPolicy?: PromptFormatPolicy;
  readonly sourceAnchorIds: readonly string[];
  readonly sourceChunkIds?: readonly string[];
  readonly sourceQuotes?: readonly AnswerKeySourceQuote[];
  readonly ratificationCandidateId?: string;
  readonly modelResponseId?: string;
  readonly generationTraceId?: string;
  readonly validationIssues: readonly AuthoringValidationIssue[];
  readonly createdAt: string;
};

export type AuthoringRunPreview = {
  readonly studyContextId: string;
  readonly sourceIds: readonly string[];
  readonly languagePolicy: AuthoringLanguagePolicy;
  readonly skillAssets: readonly AuthoringSkillAsset[];
  readonly sourceChunkCount: number;
};

export type AuthoringProviderAvailability =
  | {
      readonly status: "available";
    }
  | {
      readonly status: "unavailable" | "blocked_by_policy";
      readonly reason: string;
    };

export type AuthoringProviderLicense = {
  readonly spdx: string;
  readonly strongerCopyleft: boolean;
  readonly implementationRequired: boolean;
  readonly note: string;
};

export type AuthoringRecipeProviderCapability = {
  readonly id: string;
  readonly title: string;
  readonly execution: "local" | "cloud" | "either";
  readonly supportedContentTypes: readonly string[];
  readonly promptFormats: readonly PromptFormat[];
  readonly license: AuthoringProviderLicense;
  readonly availability: AuthoringProviderAvailability;
};

export type PreviewAuthoringRunRequest = {
  readonly sourceIds: readonly string[];
  readonly skillAssetIds: readonly string[];
  readonly languagePolicy?: AuthoringLanguagePolicy;
};

export type StartAuthoringRunRequest = PreviewAuthoringRunRequest & {
  readonly requestedAt: string;
  readonly model?: string;
};

export type UpdateAuthoringCandidateRequest = {
  readonly conceptLabel?: string;
  readonly promptText?: string;
  readonly expectedRecall?: string;
  readonly answerKey?: AnswerKey;
  readonly promptFormatPolicy?: PromptFormatPolicy;
  readonly sourceAnchorIds?: readonly string[];
  readonly sourceChunkIds?: readonly string[];
  readonly sourceQuotes?: readonly AnswerKeySourceQuote[];
  readonly status?: AuthoringCandidateStatus;
  readonly updatedAt?: string;
};

export type AuthoringRunResult = {
  readonly run: AuthoringRun;
  readonly candidates: readonly AuthoringCandidate[];
  readonly createdConceptIds: readonly string[];
};

export type ChatSurfaceSnapshot = {
  readonly groundedAnswer: string;
  readonly proposalTitle: string;
  readonly approvalTitle: string;
  readonly tutorTurn: string;
};

export type VoiceSurfaceSnapshot = {
  readonly states: readonly {
    readonly label: string;
    readonly state: "idle" | "listening" | "permission-denied" | "device-unavailable" | "transcript-ready";
  }[];
};

export type MvpWorkflowSnapshot = {
  readonly studyContext: {
    readonly id: string;
    readonly name: string;
    readonly mode: "personal" | "course-exam";
    readonly studyLanguage: string;
  };
  readonly source: {
    readonly id: string;
    readonly status: "normalized" | "error";
    readonly contentType: "text/plain" | "text/markdown";
    readonly chunkCount: number;
  };
  readonly ratification: {
    readonly candidateId: string;
    readonly retrievalFacetId: string;
    readonly status: "ratified";
    readonly pendingVisible: boolean;
    readonly declinedVisible: boolean;
  };
  readonly review: {
    readonly tutorMove: "hint" | "socratic_question" | "worked_example" | "answer_reveal";
    readonly directAnswerWithheld: boolean;
    readonly calibrationOutcome: string;
    readonly memoryRating: string;
  };
  readonly scheduler: {
    readonly adapter: string;
    readonly reps: number;
    readonly rating: string;
    readonly due: string;
  };
  readonly statistics: {
    readonly reviewVolume: number;
    readonly calibrationRate: number;
    readonly openLearnerModelConcepts: number;
  };
  readonly edgeStates: {
    readonly provenanceIneligible: boolean;
    readonly ratificationPending: boolean;
    readonly ratificationDeclined: boolean;
  };
  readonly reconciliation: {
    readonly optimisticState: string;
    readonly authoritativeState: string;
  };
};

export const contractsPackage = {
  name: "@synapse/contracts",
  owns: "Frontend-consumable API shapes"
} as const;
