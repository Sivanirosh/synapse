import { Rating, State, createEmptyCard, fsrs, generatorParameters, type Card, type Grade } from "ts-fsrs";
export * from "./model-gateway";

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
  readonly sourceAnchorIds: readonly string[];
  readonly status: RetrievalFacetCandidateStatus;
  readonly createdAt: string;
};

export type ProposeRetrievalFacetInput = {
  readonly id?: string;
  readonly conceptId: string;
  readonly expectedRecall: string;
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
  readonly sourceAnchorIds: readonly string[];
  readonly schedulerState: SchedulerState;
  readonly ratifiedAt: string;
};

export type PromptInstanceKind = "deterministic-recall";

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

export type PromptInstance = {
  readonly id: string;
  readonly renderer: "deterministic";
  readonly promptKind: PromptInstanceKind;
  readonly retrievalFacetId: string;
  readonly studyContextId: string;
  readonly promptText: string;
  readonly expectedRecall: string;
  readonly references: PromptInstanceReferences;
  readonly scopeAnchor: PromptInstanceScopeAnchor;
  readonly renderedAt: string;
};

export type DeterministicPromptRendererInput = {
  readonly retrievalFacet: RetrievalFacet;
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
  constructor(message: string) {
    super(message);
    this.name = "PromptRendererError";
  }
}

export function renderDeterministicPromptInstance(input: DeterministicPromptRendererInput): PromptInstance {
  const facet = input.retrievalFacet;

  if (!isRecord(facet)) {
    throw new PromptRendererError("Retrieval Facet is required");
  }

  if (!isSchedulerState(facet.schedulerState) || facet.schedulerState.retrievalFacetId !== facet.id) {
    throw new PromptRendererError("Prompt renderer accepts only ratified Retrieval Facets with Scheduler state");
  }

  const expectedRecall = typeof facet.expectedRecall === "string" ? facet.expectedRecall.trim() : "";

  if (expectedRecall.length === 0) {
    throw new PromptRendererError("Retrieval Facet expectedRecall is required");
  }

  const renderedAt = normalizePromptDate(input.renderedAt, "renderedAt");
  const promptText = `Retrieve: ${expectedRecall}`;
  const idSeed = [facet.id, facet.candidateId, expectedRecall, renderedAt].join("\u0000");

  return {
    id: `prompt_${hashString(idSeed)}`,
    renderer: "deterministic",
    promptKind: "deterministic-recall",
    retrievalFacetId: facet.id,
    studyContextId: facet.studyContextId,
    promptText,
    expectedRecall,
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

export function isCalibrationOutcome(value: unknown): value is CalibrationOutcome {
  return typeof value === "string" && (CALIBRATION_OUTCOMES as readonly string[]).includes(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalizePromptDate(value: unknown, field: string): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new PromptRendererError(`${field} is required`);
  }

  if (Number.isNaN(new Date(value).getTime())) {
    throw new PromptRendererError(`${field} must be a valid date`);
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
