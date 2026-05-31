import { Rating, State, createEmptyCard, fsrs, generatorParameters, type Card, type Grade } from "ts-fsrs";
export * from "./model-gateway.ts";

export const domainPackage = {
  name: "@synapse/domain",
  owns: "Learning truth"
} as const;

const FSRS_ADAPTER_VERSION = "ts-fsrs@5.4.1";
const FSRS_PARAMETER_SET_ID = "fsrs-v6-default-request-0.9-fuzz-off";
const FSRS_PARAMETERS = generatorParameters({
  request_retention: 0.9,
  maximum_interval: 36500,
  enable_fuzz: false,
  enable_short_term: true
});
const FSRS_SCHEDULER = fsrs(FSRS_PARAMETERS);
const MEMORY_RATINGS = ["Again", "Hard", "Good", "Easy"] as const;
const CALIBRATION_OUTCOMES = [
  "Bad prompt",
  "Outside scope",
  "Wrong expected answer",
  "Not what I meant",
  "Useful, but different"
] as const;
const PROMPT_FORMATS = ["recall", "cloze", "choice"] as const;
const REVIEW_EVENT_KEYS = new Set([
  "retrievalFacetId",
  "previousState",
  "rating",
  "reviewedAt",
  "responseTimeMs"
]);

export type LearningEvidenceCategory =
  | "memory"
  | "calibration"
  | "efficacy"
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
};

export type StudyContext = {
  readonly id: string;
  readonly name: string;
  readonly mode: StudyContextMode;
  readonly studyLanguage: string;
  readonly createdAt: string;
  readonly updatedAt: string;
};

export type UpdateStudyContextLanguageInput = {
  readonly studyContextId: string;
  readonly studyLanguage: string;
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
};

export type PromptFormat = (typeof PROMPT_FORMATS)[number];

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

export type MemoryRating = (typeof MEMORY_RATINGS)[number];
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
  readonly weakRetrievalFacets: readonly {
    readonly retrievalFacetId: string;
    readonly reasons: readonly string[];
  }[];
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
    readonly worked_example: number;
    readonly answer_reveal: number;
  };
  readonly weakRetrievalFacets: readonly {
    readonly retrievalFacetId: string;
    readonly reasons: readonly string[];
  }[];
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

export type SchedulerCardState = "New" | "Learning" | "Review" | "Relearning";

export type SchedulerState = {
  readonly retrievalFacetId: string;
  readonly adapter: "fsrs";
  readonly adapterVersion: typeof FSRS_ADAPTER_VERSION;
  readonly parameterSetId: typeof FSRS_PARAMETER_SET_ID;
  readonly due: string;
  readonly stability: number | null;
  readonly difficulty: number | null;
  readonly elapsedDays: number;
  readonly scheduledDays: number;
  readonly learningSteps: number;
  readonly reps: number;
  readonly lapses: number;
  readonly state: SchedulerCardState;
  readonly lastReview?: string;
  readonly rating?: MemoryRating;
};

export type InitialSchedulerStateInput = {
  readonly retrievalFacetId: string;
  readonly now: string;
};

export type ReviewEvent = {
  readonly retrievalFacetId: string;
  readonly previousState: SchedulerState;
  readonly rating: MemoryRating;
  readonly reviewedAt: string;
  readonly responseTimeMs?: number;
};

export class SchedulerInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SchedulerInputError";
  }
}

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

export function createInitialSchedulerState(input: InitialSchedulerStateInput): SchedulerState {
  assertNonEmptyString(input.retrievalFacetId, "retrievalFacetId");
  assertValidDateString(input.now, "now");

  return {
    retrievalFacetId: input.retrievalFacetId,
    adapter: "fsrs",
    adapterVersion: FSRS_ADAPTER_VERSION,
    parameterSetId: FSRS_PARAMETER_SET_ID,
    due: new Date(input.now).toISOString(),
    stability: null,
    difficulty: null,
    elapsedDays: 0,
    scheduledDays: 0,
    learningSteps: 0,
    reps: 0,
    lapses: 0,
    state: "New"
  };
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
    sourceAnchorIds: sanitizeStringArray(answerKey?.sourceAnchorIds)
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
      return "Write the answer from memory before revealing the expected answer.";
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

function removeUndefinedAnswerKeyFields(answerKey: AnswerKey): AnswerKey {
  return Object.fromEntries(Object.entries(answerKey).filter(([, value]) => value !== undefined)) as AnswerKey;
}

function uniqueStrings<T extends string>(values: readonly T[]): T[] {
  return [...new Set(values)];
}

export function createReviewEvent(input: unknown): ReviewEvent {
  if (!isRecord(input)) {
    throw new SchedulerInputError("Review event must be an object");
  }

  for (const key of Object.keys(input)) {
    if (!REVIEW_EVENT_KEYS.has(key)) {
      throw new SchedulerInputError(`Review event cannot contain ${key}`);
    }
  }

  const rating = input.rating;

  if (!isMemoryRating(rating)) {
    throw new SchedulerInputError("Scheduler Review events accept Memory outcomes only");
  }

  assertNonEmptyString(input.retrievalFacetId, "retrievalFacetId");
  assertValidDateString(input.reviewedAt, "reviewedAt");

  if (!isSchedulerState(input.previousState)) {
    throw new SchedulerInputError("Review event previousState is invalid");
  }

  if (input.previousState.retrievalFacetId !== input.retrievalFacetId) {
    throw new SchedulerInputError("Review event Retrieval Facet does not match previous scheduler state");
  }

  let responseTimeMs: number | undefined;

  if (input.responseTimeMs !== undefined) {
    if (typeof input.responseTimeMs !== "number" || !Number.isFinite(input.responseTimeMs) || input.responseTimeMs < 0) {
      throw new SchedulerInputError("Review event responseTimeMs must be a non-negative finite number");
    }

    responseTimeMs = input.responseTimeMs;
  }

  return {
    retrievalFacetId: input.retrievalFacetId,
    previousState: input.previousState,
    rating,
    reviewedAt: new Date(input.reviewedAt).toISOString(),
    responseTimeMs
  };
}

export function schedule(reviewEvent: ReviewEvent): SchedulerState {
  const card = toFsrsCard(reviewEvent.previousState);
  const result = FSRS_SCHEDULER.next(card, new Date(reviewEvent.reviewedAt), toFsrsRating(reviewEvent.rating));
  return fromFsrsCard(reviewEvent.retrievalFacetId, result.card, reviewEvent.rating);
}

export function isDue(state: SchedulerState, now: string): boolean {
  assertValidDateString(now, "now");
  return new Date(state.due).getTime() <= new Date(now).getTime();
}

export function estimateRetrievability(state: SchedulerState, now: string): number {
  assertValidDateString(now, "now");

  if (state.state === "New" || state.stability === null) {
    return 0;
  }

  return Number(FSRS_SCHEDULER.get_retrievability(toFsrsCard(state), new Date(now), false));
}

function toFsrsCard(state: SchedulerState): Card {
  const empty = createEmptyCard(new Date(state.due));

  return {
    ...empty,
    due: new Date(state.due),
    stability: state.stability ?? empty.stability,
    difficulty: state.difficulty ?? empty.difficulty,
    elapsed_days: state.elapsedDays,
    scheduled_days: state.scheduledDays,
    learning_steps: state.learningSteps,
    reps: state.reps,
    lapses: state.lapses,
    state: toFsrsState(state.state),
    last_review: state.lastReview ? new Date(state.lastReview) : undefined
  };
}

function fromFsrsCard(retrievalFacetId: string, card: Card, rating: MemoryRating): SchedulerState {
  return {
    retrievalFacetId,
    adapter: "fsrs",
    adapterVersion: FSRS_ADAPTER_VERSION,
    parameterSetId: FSRS_PARAMETER_SET_ID,
    due: card.due.toISOString(),
    stability: card.stability,
    difficulty: card.difficulty,
    elapsedDays: card.elapsed_days,
    scheduledDays: card.scheduled_days,
    learningSteps: card.learning_steps,
    reps: card.reps,
    lapses: card.lapses,
    state: State[card.state] as SchedulerCardState,
    lastReview: card.last_review?.toISOString(),
    rating
  };
}

function toFsrsRating(rating: MemoryRating): Grade {
  switch (rating) {
    case "Again":
      return Rating.Again as Grade;
    case "Hard":
      return Rating.Hard as Grade;
    case "Good":
      return Rating.Good as Grade;
    case "Easy":
      return Rating.Easy as Grade;
  }
}

function toFsrsState(state: SchedulerCardState): State {
  switch (state) {
    case "New":
      return State.New;
    case "Learning":
      return State.Learning;
    case "Review":
      return State.Review;
    case "Relearning":
      return State.Relearning;
  }
}

function isSchedulerState(value: unknown): value is SchedulerState {
  return (
    isRecord(value) &&
    value.adapter === "fsrs" &&
    typeof value.retrievalFacetId === "string" &&
    typeof value.due === "string" &&
    (typeof value.stability === "number" || value.stability === null) &&
    (typeof value.difficulty === "number" || value.difficulty === null) &&
    typeof value.reps === "number" &&
    typeof value.lapses === "number"
  );
}

function isMemoryRating(value: unknown): value is MemoryRating {
  return typeof value === "string" && (MEMORY_RATINGS as readonly string[]).includes(value);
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

function assertNonEmptyString(value: unknown, field: string): asserts value is string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new SchedulerInputError(`${field} is required`);
  }
}

function assertValidDateString(value: unknown, field: string): asserts value is string {
  assertNonEmptyString(value, field);

  if (Number.isNaN(new Date(value).getTime())) {
    throw new SchedulerInputError(`${field} must be a valid date`);
  }
}
