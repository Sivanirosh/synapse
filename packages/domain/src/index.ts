import {
  isSchedulerState,
  type MemoryRating,
  type ReviewEvent,
  type SchedulerState
} from "./scheduler.ts";
export * from "./model-gateway.ts";
export * from "./scheduler.ts";

export const domainPackage = {
  name: "@synapse/domain",
  owns: "Learning truth"
} as const;

const CALIBRATION_OUTCOMES = [
  "Bad prompt",
  "Outside scope",
  "Wrong expected answer",
  "Not what I meant",
  "Useful, but different"
] as const;
const PROMPT_FORMATS = ["recall", "cloze", "choice"] as const;

export type LearningEvidenceCategory =
  | "memory"
  | "calibration"
  | "efficacy"
  | "teachback"
  | "source"
  | "provenance"
  | "ratification"
  | "overlay";

export type JsonPrimitive = string | number | boolean | null;
export type JsonArray = readonly JsonValue[];
export type JsonValue = JsonPrimitive | JsonObject | JsonArray;
export type JsonObject = { readonly [key: string]: JsonValue };

export type LearningEventInput = {
  readonly id?: string;
  readonly type: string;
  readonly category: LearningEvidenceCategory;
  readonly aggregateId: string;
  readonly studyContextId?: string;
  readonly payload: JsonObject;
  readonly occurredAt?: string;
  readonly causationId?: string;
  readonly correlationId?: string;
};

export type StoredLearningEvent = Required<Pick<LearningEventInput, "id" | "occurredAt">> &
  Omit<LearningEventInput, "id" | "occurredAt"> & {
    readonly sequence: number;
    readonly payloadHash: string;
    readonly recordedAt: string;
  };

export type LearningEvidenceProjection<TState extends JsonObject = JsonObject> = {
  readonly name: string;
  readonly initialState: () => TState;
  readonly apply: (state: TState, event: StoredLearningEvent) => TState;
};

export type ProjectionCheckpoint<TState extends JsonObject = JsonObject> = {
  readonly name: string;
  readonly lastSequence: number;
  readonly state: TState;
  readonly rebuiltAt: string;
};

export type StudyContextMode = "personal" | "course-exam";

export type CreateStudyContextInput = {
  readonly id?: string;
  readonly name: string;
  readonly mode: StudyContextMode;
  readonly studyLanguage: string;
  readonly description?: string;
};

export type StudyContext = {
  readonly id: string;
  readonly name: string;
  readonly mode: StudyContextMode;
  readonly studyLanguage: string;
  readonly description?: string;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly archivedAt?: string;
};

export type UpdateStudyContextLanguageInput = {
  readonly studyContextId: string;
  readonly studyLanguage: string;
};

export type CreateStudyContextDeckInput = {
  readonly name: string;
  readonly studyLanguage: string;
  readonly description?: string;
};

export type RenameStudyContextDeckInput = {
  readonly studyContextId: string;
  readonly name: string;
  readonly description?: string;
};

export type ArchiveStudyContextDeckInput = {
  readonly studyContextId: string;
  readonly archivedAt?: string;
};

export type SourceInboxContentType = "text/plain" | "text/markdown";

export type AddSourceInboxEntryInput = {
  readonly id?: string;
  readonly studyContextId: string;
  readonly contentType: SourceInboxContentType;
  readonly title?: string;
  readonly body: string;
};

export type SourceInboxEntry = {
  readonly id: string;
  readonly studyContextId: string;
  readonly contentType: SourceInboxContentType;
  readonly title?: string;
  readonly body: string;
  readonly bodyHash: string;
  readonly characterCount: number;
  readonly createdAt: string;
};

export type NormalizeSourceInboxEntryInput = {
  readonly sourceInboxEntryId: string;
  readonly maxChunkCharacters?: number;
};

export type NormalizedSourceRecord = {
  readonly id: string;
  readonly sourceInboxEntryId: string;
  readonly studyContextId: string;
  readonly contentType: SourceInboxContentType;
  readonly title?: string;
  readonly fingerprint: string;
  readonly normalizedText: string;
  readonly characterCount: number;
  readonly createdAt: string;
};

export type SourceChunk = {
  readonly id: string;
  readonly sourceId: string;
  readonly sequence: number;
  readonly headingPath: readonly string[];
  readonly text: string;
  readonly fingerprint: string;
  readonly startOffset?: number;
  readonly endOffset?: number;
  readonly createdAt: string;
};

export type SourceIngestError = {
  readonly id: string;
  readonly sourceInboxEntryId: string;
  readonly code: string;
  readonly message: string;
  readonly createdAt: string;
};

export type SourceNormalizationResult = {
  readonly source?: NormalizedSourceRecord;
  readonly chunks: readonly SourceChunk[];
  readonly errors: readonly SourceIngestError[];
};

export type SourceClassificationValue =
  | "authority_set"
  | "learner_added_exam_scope"
  | "learner_overlay"
  | "unclassified";

export type SourceClassification = {
  readonly sourceId: string;
  readonly studyContextId: string;
  readonly classification: SourceClassificationValue;
  readonly defaulted: boolean;
  readonly classifiedAt?: string;
};

export type ClassifySourceInput = {
  readonly sourceId: string;
  readonly classification: SourceClassificationValue;
};

export type PromoteSourceInput = {
  readonly sourceId: string;
};

export type SourceAuthorityEligibility = {
  readonly sourceId: string;
  readonly studyContextId: string;
  readonly classification: SourceClassificationValue;
  readonly eligible: boolean;
  readonly reason?: string;
};

export type Concept = {
  readonly id: string;
  readonly studyContextId: string;
  readonly label: string;
  readonly createdAt: string;
};

export type CreateConceptInput = {
  readonly id?: string;
  readonly studyContextId: string;
  readonly seed: string;
};

export type RetrievalFacetCandidateStatus = "candidate" | "ratified";

export type RetrievalFacetCandidate = {
  readonly id: string;
  readonly conceptId: string;
  readonly studyContextId: string;
  readonly expectedRecall: string;
  readonly answerKey?: AnswerKey;
  readonly promptFormatPolicy: PromptFormatPolicy;
  readonly sourceAnchorIds: readonly string[];
  readonly status: RetrievalFacetCandidateStatus;
  readonly createdAt: string;
};

export type ProposeRetrievalFacetInput = {
  readonly id?: string;
  readonly conceptId: string;
  readonly expectedRecall?: string;
  readonly answerKey?: AnswerKey;
  readonly promptFormatPolicy?: PromptFormatPolicy;
  readonly sourceAnchorIds: readonly string[];
};

export type RatifyRetrievalFacetInput = {
  readonly candidateId: string;
  readonly studyContextId?: string;
  readonly ratifiedAt: string;
};

export type RetrievalFacet = {
  readonly id: string;
  readonly candidateId: string;
  readonly conceptId: string;
  readonly studyContextId: string;
  readonly expectedRecall: string;
  readonly answerKey: AnswerKey;
  readonly promptFormatPolicy: PromptFormatPolicy;
  readonly sourceAnchorIds: readonly string[];
  readonly schedulerState: SchedulerState;
  readonly ratifiedAt: string;
};

export type AnswerKey = {
  readonly expected: string;
  readonly acceptedVariants?: readonly string[];
  readonly rubric?: readonly string[];
  readonly commonExclusions?: readonly string[];
  readonly sourceAnchorIds?: readonly string[];
  readonly sourceQuotes?: readonly AnswerKeySourceQuote[];
};

export type PromptFormat = (typeof PROMPT_FORMATS)[number];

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

export type PromptInstanceKind = PromptFormat;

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
  readonly promptKind: PromptInstanceKind;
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

export type DeterministicPromptRendererInput = {
  readonly retrievalFacet: RetrievalFacet;
  readonly promptFormat?: PromptFormat;
  readonly renderedAt: string;
};

export type ReviewSessionStatus = "active" | "completed";

export type ReviewSession = {
  readonly id: string;
  readonly studyContextId: string;
  readonly retrievalFacetId: string;
  readonly promptInstanceId: string;
  readonly status: ReviewSessionStatus;
  readonly startedAt: string;
  readonly completedAt?: string;
};

export type StartReviewSessionInput = {
  readonly id?: string;
  readonly studyContextId: string;
  readonly now: string;
};

export type ReviewSessionStartResult = {
  readonly session: ReviewSession;
  readonly promptInstance: PromptInstance;
};

export type ActivePromptContext = {
  readonly sessionId: string;
  readonly studyContextId: string;
  readonly retrievalFacetId: string;
  readonly promptInstance: PromptInstance;
  readonly expectedRecall: string;
  readonly answerKey: AnswerKey;
  readonly promptFormatPolicy: PromptFormatPolicy;
  readonly sourceAnchorIds: readonly string[];
};

export type SubmitMemoryOutcomeInput = {
  readonly sessionId: string;
  readonly promptInstanceId: string;
  readonly rating: MemoryRating;
  readonly reviewedAt: string;
  readonly responseTimeMs?: number;
};

export type MemoryOutcomeResult = {
  readonly session: ReviewSession;
  readonly promptInstance: PromptInstance;
  readonly reviewEvent: ReviewEvent;
  readonly previousSchedulerState: SchedulerState;
  readonly nextSchedulerState: SchedulerState;
};

export type CalibrationOutcome = (typeof CALIBRATION_OUTCOMES)[number];

export type SubmitCalibrationOutcomeInput = {
  readonly sessionId: string;
  readonly promptInstanceId: string;
  readonly outcome: CalibrationOutcome;
  readonly recordedAt: string;
  readonly reason?: string;
};

export type CalibrationOutcomeResult = {
  readonly session: ReviewSession;
  readonly promptInstance: PromptInstance;
  readonly calibrationOutcome: CalibrationOutcome;
  readonly reason?: string;
  readonly schedulerState: SchedulerState;
};

export type LearnerResponseKind = "text" | "choice" | "cloze" | "transcript";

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
  readonly suggestedMemoryOutcome?: MemoryRating;
};

export type SubmitLearnerResponseInput = {
  readonly id?: string;
  readonly sessionId: string;
  readonly promptInstanceId: string;
  readonly response: LearnerResponsePayload;
  readonly submittedAt: string;
};

export type SubmitLearnerResponseResult = {
  readonly learnerResponse: LearnerResponse;
  readonly deterministicFeedback: DeterministicFeedback;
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

export type FeedbackJobContext = {
  readonly job: FeedbackJob;
  readonly learnerResponse: LearnerResponse;
  readonly promptInstance: PromptInstance;
};

export type StartFeedbackJobInput = {
  readonly id?: string;
  readonly sessionId: string;
  readonly learnerResponseId: string;
  readonly requestedAt: string;
};

export type FeedbackVerdictCorrectness = "correct" | "partial" | "incorrect" | "unjudgeable";

export type FeedbackVerdict = {
  readonly id: string;
  readonly jobId: string;
  readonly sessionId: string;
  readonly promptInstanceId: string;
  readonly learnerResponseId: string;
  readonly retrievalFacetId: string;
  readonly studyContextId: string;
  readonly correctness: FeedbackVerdictCorrectness;
  readonly missingPieces: readonly string[];
  readonly misconceptionTags: readonly string[];
  readonly sourceAnchorIds: readonly string[];
  readonly suggestedMemoryOutcome?: MemoryRating;
  readonly feedbackText: string;
  readonly model: {
    readonly responseId: string;
    readonly model: string;
  };
  readonly createdAt: string;
};

export type TeachBackAttemptStatus = "awaiting_explanation" | "question_asked" | "turn_cap_reached" | "completed";

export type TeachBackTurnRole = "learner" | "assistant";

export type TeachBackTurnKind = "explanation" | "candid_question";

export type TeachBackTurn = {
  readonly id: string;
  readonly role: TeachBackTurnRole;
  readonly kind: TeachBackTurnKind;
  readonly text: string;
  readonly createdAt: string;
};

export type TeachBackSummary = {
  readonly id: string;
  readonly explainedWell: readonly string[];
  readonly missingPieces: readonly string[];
  readonly misconceptionTags: readonly string[];
  readonly sourceAnchorIds: readonly string[];
  readonly suggestedMemoryOutcome?: MemoryRating;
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

export type StartTeachBackAttemptInput = {
  readonly id?: string;
  readonly retrievalFacetId: string;
  readonly startedAt?: string;
};

export type StartTeachBackAttemptResult = {
  readonly attempt: TeachBackAttempt;
};

export type GetLatestTeachBackAttemptResult = {
  readonly attempt?: TeachBackAttempt;
};

export type SubmitTeachBackQuestionSource = {
  readonly text: string;
  readonly answerWithheld: true;
  readonly fallback: boolean;
  readonly fallbackReason?: string;
  readonly modelResponseId?: string;
  readonly model?: string;
};

export type SubmitTeachBackExplanationInput = {
  readonly attemptId: string;
  readonly explanation: string;
  readonly submittedAt?: string;
  readonly questionSource?: SubmitTeachBackQuestionSource;
};

export type SubmitTeachBackExplanationResult = {
  readonly attempt: TeachBackAttempt;
  readonly learnerTurn: TeachBackTurn;
  readonly assistantQuestion: TeachBackTurn;
};

export type CompleteTeachBackAttemptInput = {
  readonly attemptId: string;
  readonly summary: Omit<TeachBackSummary, "id" | "createdAt"> & {
    readonly id?: string;
    readonly createdAt?: string;
  };
  readonly completedAt?: string;
};

export type CompleteTeachBackAttemptResult = {
  readonly attempt: TeachBackAttempt;
  readonly summary: TeachBackSummary;
};

export type ProposeTeachBackGapCandidateInput = {
  readonly attemptId: string;
  readonly proposedAt?: string;
};

export type ProposeTeachBackGapCandidateResult = {
  readonly attempt: TeachBackAttempt;
  readonly candidate: RetrievalFacetCandidate;
  readonly reason: string;
  readonly readyForRatification: boolean;
};

export type RecordFeedbackVerdictInput = {
  readonly jobId: string;
  readonly verdict: Omit<
    FeedbackVerdict,
    | "id"
    | "jobId"
    | "sessionId"
    | "promptInstanceId"
    | "learnerResponseId"
    | "retrievalFacetId"
    | "studyContextId"
    | "createdAt"
  > & {
    readonly id?: string;
    readonly createdAt?: string;
  };
};

export type MarkFeedbackJobFailedInput = {
  readonly jobId: string;
  readonly failedAt: string;
  readonly errorCode: "feedback_model_unavailable" | "invalid_feedback_verdict" | "feedback_job_stale";
  readonly errorMessage: string;
};

export type GetStudyContextStatisticsInput = {
  readonly studyContextId: string;
  readonly now: string;
  readonly windowStart?: string;
  readonly windowEnd?: string;
};

export type StudyContextStatistics = {
  readonly studyContextId: string;
  readonly dueCount: number;
  readonly reviewVolume: number;
  readonly observedRetention: {
    readonly remembered: number;
    readonly total: number;
    readonly rate: number;
  };
  readonly predictedRetrievability: {
    readonly source: "scheduler";
    readonly average: number;
    readonly facets: readonly {
      readonly retrievalFacetId: string;
      readonly value: number;
    }[];
  };
  readonly calibrationRate: {
    readonly calibrationOutcomes: number;
    readonly totalReviewOutcomes: number;
    readonly rate: number;
  };
  readonly promptRejectionReasons: {
    readonly [reason: string]: number;
  };
  readonly scopeConfidence: {
    readonly facets: readonly {
      readonly retrievalFacetId: string;
      readonly score: number;
      readonly signals: readonly {
        readonly outcome: string;
        readonly delta: number;
        readonly promptInstanceId?: string;
        readonly eventId: string;
      }[];
    }[];
  };
  readonly weakRetrievalFacets: readonly WeakRetrievalFacet[];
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
  readonly teachBackGaps: readonly TeachBackGapSignal[];
};

export type TeachBackGapSignal = {
  readonly retrievalFacetId: string;
  readonly conceptId: string;
  readonly conceptLabel: string;
  readonly gap: string;
  readonly misconceptionTags: readonly string[];
  readonly count: number;
  readonly evidenceEventIds: readonly string[];
};

export type WeakRetrievalFacet = {
  readonly retrievalFacetId: string;
  readonly reasons: readonly string[];
  readonly severityScore: number;
  readonly conceptLabel: string;
  readonly trend: "declining" | "stable" | "improving";
};

export type OpenLearnerModel = {
  readonly studyContextId: string;
  readonly concepts: readonly OpenLearnerConceptMastery[];
};

export type OpenLearnerConceptMastery = {
  readonly conceptId: string;
  readonly label: string;
  readonly ratifiedFacetCount: number;
  readonly candidateOnlyCount: number;
  readonly schedulerBacked: boolean;
  readonly masteryScore: number | null;
  readonly predictedRetrievability: {
    readonly average: number;
    readonly facets: readonly {
      readonly retrievalFacetId: string;
      readonly value: number;
    }[];
  };
  readonly observedRetention: {
    readonly remembered: number;
    readonly total: number;
    readonly rate: number;
  };
  readonly calibrationBurden: {
    readonly calibrationOutcomes: number;
    readonly rate: number;
  };
  readonly efficacyEvidenceCounts: {
    readonly hint: number;
    readonly socratic_question: number;
    readonly candid_question: number;
    readonly worked_example: number;
    readonly answer_reveal: number;
  };
  readonly weakRetrievalFacets: readonly WeakRetrievalFacet[];
  readonly evidenceTraceIds: {
    readonly memory: readonly string[];
    readonly calibration: readonly string[];
    readonly efficacy: readonly string[];
    readonly scopeConfidence: readonly string[];
  };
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

export type SemanticMemoryIndexStatusValue = "missing" | "empty" | "ready" | "stale" | "error";

export type SemanticMemoryIndexStatus = {
  readonly studyContextId: string;
  readonly status: SemanticMemoryIndexStatusValue;
  readonly version: "deterministic-hybrid-v1";
  readonly recordCount: number;
  readonly lastSequence: number;
  readonly rebuiltAt?: string;
  readonly errorCode?: "index_rebuild_failed" | "index_stale" | "unsupported_embedding_provider";
  readonly errorMessage?: string;
};

export type RebuildSemanticMemoryIndexInput = {
  readonly studyContextId: string;
  readonly rebuiltAt?: string;
};

export type QuerySemanticMemoryIndexInput = {
  readonly studyContextId: string;
  readonly query: string;
  readonly filters?: {
    readonly kinds?: readonly SemanticMemoryRecordKind[];
    readonly sourceAnchorIds?: readonly string[];
    readonly retrievalFacetId?: string;
  };
  readonly limit?: number;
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
  readonly positiveExample?: JsonObject;
  readonly negativeExample?: JsonObject;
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

export type UpdateAuthoringCandidateInput = {
  readonly candidateId: string;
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

export type PreviewAuthoringRunInput = {
  readonly studyContextId: string;
  readonly sourceIds: readonly string[];
  readonly skillAssetIds: readonly string[];
  readonly languagePolicy?: AuthoringLanguagePolicy;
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

export type AuthoringRecipeProviderInput = PreviewAuthoringRunInput & {
  readonly requestedAt: string;
  readonly model?: string;
};

export type AuthoringRecipeProviderResult = {
  readonly providerId: string;
  readonly run: AuthoringRun;
  readonly candidates: readonly AuthoringCandidate[];
};

export type AuthoringRecipeProvider = {
  readonly capability: AuthoringRecipeProviderCapability;
  readonly generate: (input: AuthoringRecipeProviderInput) => Promise<AuthoringRecipeProviderResult>;
};

export class PromptRendererError extends Error {
  constructor(message: string, readonly code: string = "prompt_renderer_failed") {
    super(message);
    this.name = "PromptRendererError";
  }
}

export function renderDeterministicPromptInstance(input: DeterministicPromptRendererInput): PromptInstance {
  const facet = input.retrievalFacet;

  if (!isRecord(facet)) {
    throw new PromptRendererError("Retrieval Facet is required", "retrieval_facet_required");
  }

  if (!isSchedulerState(facet.schedulerState) || facet.schedulerState.retrievalFacetId !== facet.id) {
    throw new PromptRendererError(
      "Prompt renderer accepts only ratified Retrieval Facets with Scheduler state",
      "scheduler_state_required"
    );
  }

  const answerKey = normalizeRenderableAnswerKey(facet.answerKey, facet.expectedRecall);
  const expectedRecall = answerKey.expected;

  if (expectedRecall.length === 0) {
    throw new PromptRendererError("Retrieval Facet Answer Key is required", "answer_key_required");
  }

  const promptFormatPolicy = normalizeRenderablePromptFormatPolicy(facet.promptFormatPolicy);
  const promptFormat = input.promptFormat ?? promptFormatPolicy.primary;
  const allowedFormats = getAllowedPromptFormats(promptFormatPolicy);

  if (!allowedFormats.includes(promptFormat)) {
    throw new PromptRendererError("Prompt format is not allowed for this Retrieval Facet", "unsupported_prompt_format");
  }

  const renderedAt = normalizePromptDate(input.renderedAt, "renderedAt");
  const idSeed = [facet.id, facet.candidateId, promptFormat, expectedRecall, renderedAt].join("\u0000");
  const base: PromptInstanceBase = {
    id: `prompt_${hashString(idSeed)}`,
    renderer: "deterministic",
    promptKind: promptFormat,
    retrievalFacetId: facet.id,
    studyContextId: facet.studyContextId,
    promptText: renderPromptText(promptFormat, answerKey, promptFormatPolicy),
    expectedRecall,
    answerKey,
    references: {
      retrievalFacetId: facet.id,
      candidateId: facet.candidateId,
      conceptId: facet.conceptId,
      sourceAnchorIds: [...facet.sourceAnchorIds]
    },
    scopeAnchor: {
      kind: "retrieval-facet",
      retrievalFacetId: facet.id,
      sourceAnchorIds: [...facet.sourceAnchorIds]
    },
    renderedAt
  };

  switch (promptFormat) {
    case "recall":
      return {
        ...base,
        promptKind: "recall"
      };
    case "cloze": {
      const cloze = validateClozePromptSpec(promptFormatPolicy.cloze, answerKey);
      return {
        ...base,
        promptKind: "cloze",
        cloze
      };
    }
    case "choice": {
      const choice = validateChoicePromptSpec(promptFormatPolicy.choice);
      return {
        ...base,
        promptKind: "choice",
        choices: choice.options
      };
    }
  }
}

function normalizeRenderableAnswerKey(answerKey: AnswerKey | undefined, expectedRecall: unknown): AnswerKey {
  const expected =
    typeof answerKey?.expected === "string" && answerKey.expected.trim().length > 0
      ? answerKey.expected.trim()
      : typeof expectedRecall === "string"
        ? expectedRecall.trim()
        : "";

  return removeUndefinedAnswerKeyFields({
    expected,
    acceptedVariants: sanitizeStringArray(answerKey?.acceptedVariants),
    rubric: sanitizeStringArray(answerKey?.rubric),
    commonExclusions: sanitizeStringArray(answerKey?.commonExclusions),
    sourceAnchorIds: sanitizeStringArray(answerKey?.sourceAnchorIds),
    sourceQuotes: sanitizeAnswerKeySourceQuotes(answerKey?.sourceQuotes)
  });
}

function normalizeRenderablePromptFormatPolicy(policy: PromptFormatPolicy | undefined): PromptFormatPolicy {
  if (!isRecord(policy)) {
    return {
      primary: "recall",
      alternates: []
    };
  }

  if (!isPromptFormat(policy.primary)) {
    throw new PromptRendererError("Prompt format policy primary format is unsupported", "unsupported_prompt_format");
  }

  const alternates = Array.isArray(policy.alternates)
    ? uniqueStrings(policy.alternates.filter(isPromptFormat)).filter((format) => format !== policy.primary)
    : [];

  return {
    primary: policy.primary,
    alternates,
    recall: isRecord(policy.recall) ? (policy.recall as RecallPromptSpec) : undefined,
    cloze: isRecord(policy.cloze) ? (policy.cloze as ClozePromptSpec) : undefined,
    choice: isRecord(policy.choice) ? (policy.choice as ChoicePromptSpec) : undefined
  };
}

function getAllowedPromptFormats(policy: PromptFormatPolicy): readonly PromptFormat[] {
  return uniqueStrings([policy.primary, ...policy.alternates]) as readonly PromptFormat[];
}

function renderPromptText(format: PromptFormat, answerKey: AnswerKey, policy: PromptFormatPolicy): string {
  switch (format) {
    case "recall":
      return typeof policy.recall?.promptText === "string" && policy.recall.promptText.trim().length > 0
        ? policy.recall.promptText.trim()
        : "Write the answer from memory.";
    case "cloze":
      return `Fill the missing span: ${maskClozeText(validateClozePromptSpec(policy.cloze, answerKey))}`;
    case "choice":
      return "Choose the best answer.";
  }
}

function validateClozePromptSpec(spec: ClozePromptSpec | undefined, answerKey: AnswerKey): ClozePromptSpec {
  if (!isRecord(spec)) {
    throw new PromptRendererError("Cloze prompt requires cloze text and spans", "invalid_cloze_span");
  }

  const text = typeof spec.text === "string" ? spec.text : "";
  const spans = Array.isArray(spec.spans) ? spec.spans : [];

  if (text.trim().length === 0 || spans.length === 0) {
    throw new PromptRendererError("Cloze prompt requires non-empty text and spans", "invalid_cloze_span");
  }

  const normalizedSpans = spans.map((span, index): ClozeSpan => {
    if (!isRecord(span)) {
      throw new PromptRendererError(`Cloze span ${index} is invalid`, "invalid_cloze_span");
    }

    const id = typeof span.id === "string" ? span.id.trim() : "";
    const answer = typeof span.answer === "string" ? span.answer.trim() : "";
    const start = span.start;
    const end = span.end;

    if (
      id.length === 0 ||
      typeof start !== "number" ||
      typeof end !== "number" ||
      !Number.isInteger(start) ||
      !Number.isInteger(end) ||
      start < 0 ||
      end <= start ||
      end > text.length ||
      answer.length === 0
    ) {
      throw new PromptRendererError(`Cloze span ${index} has invalid bounds or answer`, "invalid_cloze_span");
    }

    const hiddenText = text.slice(start, end).trim();

    if (hiddenText.toLocaleLowerCase() !== answer.toLocaleLowerCase()) {
      throw new PromptRendererError(`Cloze span ${index} answer does not match hidden text`, "invalid_cloze_span");
    }

    if (!isAnswerGroundedInAnswerKey(answer, answerKey)) {
      throw new PromptRendererError(`Cloze span ${index} is not grounded in the Answer Key`, "invalid_cloze_span");
    }

    return {
      id,
      start,
      end,
      answer
    };
  });

  const sorted = [...normalizedSpans].sort((left, right) => left.start - right.start);

  for (let index = 1; index < sorted.length; index += 1) {
    if (sorted[index]!.start < sorted[index - 1]!.end) {
      throw new PromptRendererError("Cloze spans cannot overlap", "invalid_cloze_span");
    }
  }

  return {
    text,
    spans: normalizedSpans
  };
}

function validateChoicePromptSpec(spec: ChoicePromptSpec | undefined): ChoicePromptSpec {
  if (!isRecord(spec) || !Array.isArray(spec.options) || spec.options.length < 2) {
    throw new PromptRendererError(
      "Choice prompt requires at least two options",
      "choice_prompt_requires_correct_option"
    );
  }

  const options = spec.options.map((option, index): ChoicePromptOption => {
    if (!isRecord(option)) {
      throw new PromptRendererError(`Choice option ${index} is invalid`, "choice_prompt_requires_correct_option");
    }

    const id = typeof option.id === "string" ? option.id.trim() : "";
    const text = typeof option.text === "string" ? option.text.trim() : "";
    const rationale = typeof option.rationale === "string" ? option.rationale.trim() : undefined;

    if (id.length === 0 || text.length === 0 || typeof option.isCorrect !== "boolean") {
      throw new PromptRendererError(`Choice option ${index} is incomplete`, "choice_prompt_requires_correct_option");
    }

    if (!option.isCorrect && !rationale) {
      throw new PromptRendererError(
        `Choice distractor ${index} requires a rationale`,
        "choice_prompt_requires_distractor_rationales"
      );
    }

    return {
      id,
      text,
      isCorrect: option.isCorrect,
      rationale
    };
  });

  if (!options.some((option) => option.isCorrect)) {
    throw new PromptRendererError("Choice prompt requires a correct option", "choice_prompt_requires_correct_option");
  }

  return { options };
}

function maskClozeText(spec: ClozePromptSpec): string {
  return [...spec.spans]
    .sort((left, right) => right.start - left.start)
    .reduce((text, span) => `${text.slice(0, span.start)}____${text.slice(span.end)}`, spec.text);
}

function isAnswerGroundedInAnswerKey(answer: string, answerKey: AnswerKey): boolean {
  const answerText = answer.toLocaleLowerCase();
  const keyTexts = [answerKey.expected, ...(answerKey.acceptedVariants ?? [])].map((value) => value.toLocaleLowerCase());
  return keyTexts.some((value) => value.includes(answerText));
}

function sanitizeStringArray(values: readonly string[] | undefined): readonly string[] | undefined {
  if (!Array.isArray(values)) {
    return undefined;
  }

  const normalized = uniqueStrings(values.map((value) => (typeof value === "string" ? value.trim() : "")).filter(Boolean));
  return normalized.length > 0 ? normalized : undefined;
}

function sanitizeAnswerKeySourceQuotes(values: readonly AnswerKeySourceQuote[] | undefined): readonly AnswerKeySourceQuote[] | undefined {
  if (!Array.isArray(values)) {
    return undefined;
  }

  const normalized = values
    .map((value): AnswerKeySourceQuote | undefined => {
      if (!isRecord(value)) return undefined;
      const sourceId = typeof value.sourceId === "string" ? value.sourceId.trim() : "";
      const sourceChunkId = typeof value.sourceChunkId === "string" ? value.sourceChunkId.trim() : "";
      const quote = typeof value.quote === "string" ? value.quote.trim() : "";
      const startOffset = typeof value.startOffset === "number" && Number.isFinite(value.startOffset) ? value.startOffset : undefined;
      const endOffset = typeof value.endOffset === "number" && Number.isFinite(value.endOffset) ? value.endOffset : undefined;

      if (!sourceId || !quote) return undefined;

      return removeUndefinedObjectFields({
        sourceId,
        sourceChunkId: sourceChunkId || undefined,
        quote,
        startOffset,
        endOffset
      }) as AnswerKeySourceQuote;
    })
    .filter((value): value is AnswerKeySourceQuote => Boolean(value));

  return normalized.length > 0 ? normalized : undefined;
}

function removeUndefinedAnswerKeyFields(answerKey: AnswerKey): AnswerKey {
  return Object.fromEntries(Object.entries(answerKey).filter(([, value]) => value !== undefined)) as AnswerKey;
}

function removeUndefinedObjectFields<T extends Record<string, unknown>>(value: T): Partial<T> {
  return Object.fromEntries(Object.entries(value).filter(([, nested]) => nested !== undefined)) as Partial<T>;
}

function uniqueStrings<T extends string>(values: readonly T[]): T[] {
  return [...new Set(values)];
}

function isPromptFormat(value: unknown): value is PromptFormat {
  return typeof value === "string" && (PROMPT_FORMATS as readonly string[]).includes(value);
}

export function isCalibrationOutcome(value: unknown): value is CalibrationOutcome {
  return typeof value === "string" && (CALIBRATION_OUTCOMES as readonly string[]).includes(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalizePromptDate(value: unknown, field: string): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new PromptRendererError(`${field} is required`, "prompt_date_required");
  }

  if (Number.isNaN(new Date(value).getTime())) {
    throw new PromptRendererError(`${field} must be a valid date`, "invalid_prompt_date");
  }

  return new Date(value).toISOString();
}

function hashString(value: string): string {
  let hash = 0x811c9dc5;

  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }

  return (hash >>> 0).toString(16).padStart(8, "0");
}
