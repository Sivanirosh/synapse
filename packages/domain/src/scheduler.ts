import { Rating, State, createEmptyCard, fsrs, generatorParameters, type Card, type Grade } from "ts-fsrs";

// Grounded in ts-fsrs 5.4.1:
// fsrs.ts exposes fsrs().next/get_retrievability; abstract_scheduler.ts defines review validation and logs;
// types.ts defines scheduler preview/review contracts; README.md documents createEmptyCard + Rating usage.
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
const REVIEW_EVENT_KEYS = new Set([
  "retrievalFacetId",
  "previousState",
  "rating",
  "reviewedAt",
  "responseTimeMs"
]);

export type MemoryRating = (typeof MEMORY_RATINGS)[number];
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

export function validateReviewEvent(input: unknown): ReviewEvent {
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

export function createReviewEvent(input: unknown): ReviewEvent {
  return validateReviewEvent(input);
}

export function schedule(reviewEvent: ReviewEvent): SchedulerState {
  const validEvent = validateReviewEvent(reviewEvent);
  const card = toFsrsCard(validEvent.previousState);
  const result = FSRS_SCHEDULER.next(card, new Date(validEvent.reviewedAt), toFsrsRating(validEvent.rating));
  return fromFsrsCard(validEvent.retrievalFacetId, result.card, validEvent.rating);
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

export function isSchedulerState(value: unknown): value is SchedulerState {
  return (
    isRecord(value) &&
    value.adapter === "fsrs" &&
    value.adapterVersion === FSRS_ADAPTER_VERSION &&
    value.parameterSetId === FSRS_PARAMETER_SET_ID &&
    typeof value.retrievalFacetId === "string" &&
    value.retrievalFacetId.trim().length > 0 &&
    isValidDateString(value.due) &&
    (isFiniteNumber(value.stability) || value.stability === null) &&
    (isFiniteNumber(value.difficulty) || value.difficulty === null) &&
    isFiniteNumber(value.elapsedDays) &&
    isFiniteNumber(value.scheduledDays) &&
    isFiniteNumber(value.learningSteps) &&
    isFiniteNumber(value.reps) &&
    isFiniteNumber(value.lapses) &&
    isSchedulerCardState(value.state) &&
    (value.lastReview === undefined || isValidDateString(value.lastReview)) &&
    (value.rating === undefined || isMemoryRating(value.rating))
  );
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

function isMemoryRating(value: unknown): value is MemoryRating {
  return typeof value === "string" && (MEMORY_RATINGS as readonly string[]).includes(value);
}

function isSchedulerCardState(value: unknown): value is SchedulerCardState {
  return typeof value === "string" && ["New", "Learning", "Review", "Relearning"].includes(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function assertNonEmptyString(value: unknown, field: string): asserts value is string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new SchedulerInputError(`${field} is required`);
  }
}

function assertValidDateString(value: unknown, field: string): asserts value is string {
  assertNonEmptyString(value, field);

  if (!isValidDateString(value)) {
    throw new SchedulerInputError(`${field} must be a valid date`);
  }
}

function isValidDateString(value: unknown): value is string {
  return typeof value === "string" && !Number.isNaN(new Date(value).getTime());
}
