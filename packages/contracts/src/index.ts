export type HealthStatus = {
  readonly status: "ok";
  readonly app: "synapse";
};

export type LocalModelHealthStatus = {
  readonly status: "available" | "unavailable";
  readonly checkedAt: string;
  readonly latencyMs: number;
  readonly model?: string;
  readonly finishReason?: "stop" | "length" | "tool-calls";
  readonly responseText?: string;
  readonly errorMessage?: string;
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
};

export type PromptFormat = "recall" | "cloze" | "choice";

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
};

export type AuthoringValidationIssue = {
  readonly field: string;
  readonly code:
    | "source_required"
    | "unsupported_source_type"
    | "authoring_language_policy_required"
    | "skill_asset_not_found"
    | "invalid_model_output"
    | "choice_distractor_rationale_required"
    | "invalid_cloze_span"
    | "ratification_queue_write_failed";
  readonly message: string;
};

export type AuthoringCandidateStatus = "queued_for_ratification" | "rejected";

export type AuthoringCandidate = {
  readonly id: string;
  readonly runId: string;
  readonly status: AuthoringCandidateStatus;
  readonly conceptLabel: string;
  readonly expectedRecall: string;
  readonly answerKey?: AnswerKey;
  readonly promptFormatPolicy?: PromptFormatPolicy;
  readonly sourceAnchorIds: readonly string[];
  readonly ratificationCandidateId?: string;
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
