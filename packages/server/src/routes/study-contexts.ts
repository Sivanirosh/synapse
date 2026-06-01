import type {
  CreateDeckRequest,
  Dashboard,
  DeckSummary,
  RenameDeckRequest
} from "@synapse/contracts";
import { StudyContextValidationError, type SynapsePersistenceStore } from "@synapse/adapters";

export type RouteResult<TBody> = {
  readonly status: number;
  readonly body: TBody;
};

export function getDashboardRoute(request: {
  readonly store: SynapsePersistenceStore;
  readonly now: string;
}): RouteResult<Dashboard> {
  return {
    status: 200,
    body: createDashboard(request.store, request.now)
  };
}

export function listStudyContextDecksRoute(request: {
  readonly store: SynapsePersistenceStore;
  readonly now: string;
}): RouteResult<{ readonly decks: readonly DeckSummary[]; readonly contexts: readonly DeckSummary[] }> {
  const decks = request.store
    .listStudyContexts()
    .map((context) => toDeckSummary(request.store, context.id, request.now))
    .filter(isDeckSummary);
  return {
    status: 200,
    body: {
      decks,
      contexts: decks
    }
  };
}

export function getStudyContextDeckRoute(request: {
  readonly store: SynapsePersistenceStore;
  readonly studyContextId: string;
  readonly now: string;
}): RouteResult<{ readonly deck: DeckSummary } | { readonly error: RouteErrorBody }> {
  const deck = toDeckSummary(request.store, request.studyContextId, request.now);
  if (!deck) return routeError("study_context_not_found", "Study Context does not exist", 404);
  return {
    status: 200,
    body: { deck }
  };
}

export function createStudyContextDeckRoute(request: {
  readonly store: SynapsePersistenceStore;
  readonly body: CreateDeckRequest;
  readonly now: string;
}): RouteResult<{ readonly deck: DeckSummary } | { readonly error: RouteErrorBody }> {
  try {
    const context = request.store.createStudyContextDeck({
      name: request.body.name,
      studyLanguage: request.body.studyLanguage ?? "en",
      description: request.body.description
    });
    return {
      status: 201,
      body: {
        deck: toDeckSummary(request.store, context.id, request.now)!
      }
    };
  } catch (error) {
    return validationRouteError(error);
  }
}

export function renameStudyContextDeckRoute(request: {
  readonly store: SynapsePersistenceStore;
  readonly studyContextId: string;
  readonly body: RenameDeckRequest;
  readonly now: string;
}): RouteResult<{ readonly deck: DeckSummary } | { readonly error: RouteErrorBody }> {
  try {
    const context = request.store.renameStudyContextDeck({
      studyContextId: request.studyContextId,
      name: request.body.name ?? "",
      description: request.body.description
    });
    return {
      status: 200,
      body: {
        deck: toDeckSummary(request.store, context.id, request.now)!
      }
    };
  } catch (error) {
    return validationRouteError(error);
  }
}

export function archiveStudyContextDeckRoute(request: {
  readonly store: SynapsePersistenceStore;
  readonly studyContextId: string;
  readonly now: string;
}): RouteResult<{ readonly deck: DeckSummary } | { readonly error: RouteErrorBody }> {
  try {
    const archived = request.store.archiveStudyContextDeck({
      studyContextId: request.studyContextId
    });
    return {
      status: 200,
      body: {
        deck: {
          ...toArchivedDeckSummary(request.store, archived.id, request.now, archived),
          status: "archived"
        }
      }
    };
  } catch (error) {
    return validationRouteError(error);
  }
}

function createDashboard(store: SynapsePersistenceStore, now: string): Dashboard {
  const decks = store
    .listStudyContexts()
    .map((context) => toDeckSummary(store, context.id, now))
    .filter(isDeckSummary);
  const primaryContextId = decks[0]?.id ?? "";
  const primaryStats = primaryContextId
    ? store.getStudyContextStatistics({ studyContextId: primaryContextId, now })
    : undefined;
  const dueTotal = decks.reduce((total, deck) => total + deck.dueCount, 0);

  return {
    dueTotal,
    primaryContextId,
    stats: [
      { key: "due", label: "Due now", value: String(dueTotal) },
      { key: "retention", label: "Retention", value: `${Math.round((primaryStats?.observedRetention.rate ?? 0) * 100)}%` },
      { key: "calibration", label: "Calibration", value: `${Math.round((primaryStats?.calibrationRate.rate ?? 0) * 100)}%` },
      { key: "reviewed", label: "Reviewed", value: String(primaryStats?.reviewVolume ?? 0) }
    ],
    contexts: decks,
    decks,
    recent: decks.length === 0
      ? []
      : [
          `${decks.length} Deck${decks.length === 1 ? "" : "s"} loaded from backend`,
          `${primaryStats?.dueCount ?? 0} Retrieval Facets due in the primary context`,
          "Learning truth is served by the local API"
        ]
  };
}

export function toDeckSummary(
  store: SynapsePersistenceStore,
  studyContextId: string,
  now: string
): DeckSummary | undefined {
  const context = store.getStudyContext(studyContextId);
  if (!context) return undefined;
  return toArchivedDeckSummary(store, context.id, now, context);
}

function toArchivedDeckSummary(
  store: SynapsePersistenceStore,
  studyContextId: string,
  now: string,
  context: NonNullable<ReturnType<SynapsePersistenceStore["getStudyContext"]>>
): DeckSummary {
  const statistics = store.getStudyContextStatistics({ studyContextId, now });
  const facets = store.listScheduledRetrievalFacets(studyContextId);
  const lastStudiedAt = findLastStudiedAt(store, studyContextId);

  return {
    id: context.id,
    name: context.name,
    mode: context.mode,
    studyLanguage: context.studyLanguage,
    description: context.description,
    status: context.archivedAt ? "archived" : "active",
    sourceCount: store.listNormalizedSources(studyContextId).length,
    cardCount: facets.length,
    dueCount: statistics.dueCount,
    lastStudiedAt,
    createdAt: context.createdAt,
    updatedAt: context.updatedAt,
    archivedAt: context.archivedAt,
    due: statistics.dueCount,
    facets: facets.length,
    retention: statistics.observedRetention.rate
  };
}

function findLastStudiedAt(store: SynapsePersistenceStore, studyContextId: string): string | undefined {
  return store
    .readLearningEvents({ studyContextId })
    .filter((event) => event.type === "MemoryOutcomeRecorded" || event.type === "CalibrationOutcomeRecorded")
    .map((event) => event.occurredAt)
    .sort()
    .at(-1);
}

function isDeckSummary(deck: DeckSummary | undefined): deck is DeckSummary {
  return deck !== undefined;
}

type RouteErrorBody = {
  readonly code: string;
  readonly message: string;
  readonly issues?: readonly {
    readonly field: string;
    readonly code: string;
    readonly message: string;
  }[];
};

function validationRouteError(error: unknown): RouteResult<{ readonly error: RouteErrorBody }> {
  if (error instanceof StudyContextValidationError) {
    const notFound = error.issues.some((issue) => issue.code === "not_found");
    return {
      status: notFound ? 404 : 422,
      body: {
        error: {
          code: "study_context_validation_failed",
          message: error.message,
          issues: error.issues
        }
      }
    };
  }

  throw error;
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
