import type {
  PromptFormat,
  ReviewCardDueFilter,
  ReviewCardListResponse,
  ReviewCardQuery,
  ReviewCardSort,
  ReviewCardSummary
} from "@synapse/contracts";
import type { SynapsePersistenceStore } from "@synapse/adapters";
import type { RetrievalFacet, StoredLearningEvent } from "@synapse/domain";
import { toDeckSummary, type RouteResult } from "./study-contexts.ts";

type RouteErrorBody = {
  readonly code: string;
  readonly message: string;
  readonly issues?: readonly {
    readonly field: string;
    readonly code: string;
    readonly message: string;
  }[];
};

const PROMPT_FORMATS: readonly PromptFormat[] = ["recall", "cloze", "choice"];
const DUE_FILTERS: readonly ReviewCardDueFilter[] = ["all", "due", "not-due"];
const SORTS: readonly ReviewCardSort[] = ["created", "due", "concept"];

export function listDeckReviewCardsRoute(request: {
  readonly store: SynapsePersistenceStore;
  readonly deckId: string;
  readonly query?: Record<string, string | undefined>;
  readonly now: string;
}): RouteResult<ReviewCardListResponse | { readonly error: RouteErrorBody }> {
  const deck = toDeckSummary(request.store, request.deckId, request.now);
  if (!deck) return routeError("deck_not_found", "Deck does not exist", 404);

  const query = parseReviewCardQuery(request.query ?? {});
  if ("error" in query) return query.error;

  const allCards = createReviewCardSummaries(request.store, request.deckId);
  const cards = sortReviewCards(
    filterReviewCards(allCards, query.value, request.now),
    query.value.sort ?? "created"
  );

  return {
    status: 200,
    body: {
      deck,
      cards,
      total: allCards.length,
      query: query.value
    }
  };
}

export function getReviewCardRoute(request: {
  readonly store: SynapsePersistenceStore;
  readonly reviewCardId: string;
  readonly now: string;
}): RouteResult<{ readonly card: ReviewCardSummary } | { readonly error: RouteErrorBody }> {
  const card = request.store
    .listStudyContexts()
    .flatMap((context) => createReviewCardSummaries(request.store, context.id))
    .find((item) => item.id === request.reviewCardId);

  if (!card) return routeError("review_card_not_found", "Review Card does not exist", 404);

  return {
    status: 200,
    body: { card }
  };
}

function parseReviewCardQuery(raw: Record<string, string | undefined>):
  | { readonly value: ReviewCardQuery }
  | { readonly error: RouteResult<{ readonly error: RouteErrorBody }> } {
  const query: ReviewCardQuery = {
    q: normalizeOptionalString(raw.q),
    promptFormat: normalizePromptFormat(raw.promptFormat),
    due: normalizeDueFilter(raw.due),
    sort: normalizeSort(raw.sort)
  };

  const issues = [
    raw.promptFormat !== undefined && query.promptFormat === undefined
      ? { field: "promptFormat", code: "unsupported", message: "Unsupported prompt format filter" }
      : undefined,
    raw.due !== undefined && query.due === undefined
      ? { field: "due", code: "unsupported", message: "Unsupported due filter" }
      : undefined,
    raw.sort !== undefined && query.sort === undefined
      ? { field: "sort", code: "unsupported", message: "Unsupported sort value" }
      : undefined
  ].filter(isIssue);

  if (issues.length > 0) {
    return {
      error: {
        status: 422,
        body: {
          error: {
            code: "invalid_review_card_query",
            message: "Review Card query is invalid",
            issues
          }
        }
      }
    };
  }

  return {
    value: removeUndefinedQuery(query)
  };
}

function createReviewCardSummaries(
  store: SynapsePersistenceStore,
  deckId: string
): readonly ReviewCardSummary[] {
  const concepts = new Map(store.listConcepts(deckId).map((concept) => [concept.id, concept.label]));
  const reviewEvents = store
    .readLearningEvents({ studyContextId: deckId })
    .filter((event) => event.type === "MemoryOutcomeRecorded" || event.type === "CalibrationOutcomeRecorded");

  return store.listScheduledRetrievalFacets(deckId).map((facet) => toReviewCardSummary(facet, concepts, reviewEvents));
}

function toReviewCardSummary(
  facet: RetrievalFacet,
  concepts: ReadonlyMap<string, string>,
  reviewEvents: readonly StoredLearningEvent[]
): ReviewCardSummary {
  const promptFormats = uniquePromptFormats([
    facet.promptFormatPolicy.primary,
    ...facet.promptFormatPolicy.alternates
  ]);

  return {
    id: facet.id,
    deckId: facet.studyContextId,
    conceptId: facet.conceptId,
    conceptLabel: concepts.get(facet.conceptId) ?? "Review Card",
    promptFormats,
    primaryPromptFormat: facet.promptFormatPolicy.primary,
    expectedRecall: facet.expectedRecall,
    answerKeySummary: facet.answerKey.expected,
    sourceAnchorIds: facet.sourceAnchorIds,
    scheduler: {
      state: facet.schedulerState.state,
      due: facet.schedulerState.due,
      lastReview: facet.schedulerState.lastReview ?? findLastReviewAt(reviewEvents, facet.id),
      reps: facet.schedulerState.reps,
      lapses: facet.schedulerState.lapses,
      stability: facet.schedulerState.stability,
      difficulty: facet.schedulerState.difficulty
    },
    ratifiedAt: facet.ratifiedAt
  };
}

function filterReviewCards(
  cards: readonly ReviewCardSummary[],
  query: ReviewCardQuery,
  now: string
): readonly ReviewCardSummary[] {
  const search = query.q?.toLocaleLowerCase();
  const promptFormat = query.promptFormat === "all" ? undefined : query.promptFormat;
  const dueFilter = query.due ?? "all";

  return cards.filter((card) => {
    if (promptFormat && !card.promptFormats.includes(promptFormat)) return false;

    if (dueFilter !== "all") {
      const due = new Date(card.scheduler.due).getTime() <= new Date(now).getTime();
      if (dueFilter === "due" && !due) return false;
      if (dueFilter === "not-due" && due) return false;
    }

    if (!search) return true;
    return [
      card.conceptLabel,
      card.expectedRecall,
      card.answerKeySummary,
      ...card.sourceAnchorIds
    ].some((value) => value.toLocaleLowerCase().includes(search));
  });
}

function sortReviewCards(cards: readonly ReviewCardSummary[], sort: ReviewCardSort): readonly ReviewCardSummary[] {
  return [...cards].sort((left, right) => {
    switch (sort) {
      case "concept":
        return left.conceptLabel.localeCompare(right.conceptLabel) || left.ratifiedAt.localeCompare(right.ratifiedAt);
      case "due":
        return left.scheduler.due.localeCompare(right.scheduler.due) || left.ratifiedAt.localeCompare(right.ratifiedAt);
      case "created":
        return left.ratifiedAt.localeCompare(right.ratifiedAt);
    }
  });
}

function normalizeOptionalString(value: string | undefined): string | undefined {
  const normalized = value?.trim();
  return normalized ? normalized : undefined;
}

function normalizePromptFormat(value: string | undefined): ReviewCardQuery["promptFormat"] | undefined {
  if (value === undefined || value === "all") return value;
  return PROMPT_FORMATS.includes(value as PromptFormat) ? value as PromptFormat : undefined;
}

function normalizeDueFilter(value: string | undefined): ReviewCardDueFilter | undefined {
  if (value === undefined) return undefined;
  return DUE_FILTERS.includes(value as ReviewCardDueFilter) ? value as ReviewCardDueFilter : undefined;
}

function normalizeSort(value: string | undefined): ReviewCardSort | undefined {
  if (value === undefined) return undefined;
  return SORTS.includes(value as ReviewCardSort) ? value as ReviewCardSort : undefined;
}

function removeUndefinedQuery(query: ReviewCardQuery): ReviewCardQuery {
  return {
    ...(query.q ? { q: query.q } : {}),
    ...(query.promptFormat ? { promptFormat: query.promptFormat } : {}),
    ...(query.due ? { due: query.due } : {}),
    ...(query.sort ? { sort: query.sort } : {})
  };
}

function uniquePromptFormats(values: readonly PromptFormat[]): readonly PromptFormat[] {
  return values.filter((value, index) => values.indexOf(value) === index);
}

function findLastReviewAt(events: readonly StoredLearningEvent[], retrievalFacetId: string): string | undefined {
  return events
    .filter((event) => eventPayloadRetrievalFacetId(event) === retrievalFacetId)
    .map((event) => event.occurredAt)
    .sort()
    .at(-1);
}

function eventPayloadRetrievalFacetId(event: StoredLearningEvent): string | undefined {
  const value = event.payload.retrievalFacetId;
  return typeof value === "string" ? value : undefined;
}

function isIssue(value: unknown): value is NonNullable<RouteErrorBody["issues"]>[number] {
  return value !== undefined;
}

function routeError(
  code: string,
  message: string,
  status: number
): RouteResult<{ readonly error: RouteErrorBody }> {
  return {
    status,
    body: {
      error: {
        code,
        message
      }
    }
  };
}
