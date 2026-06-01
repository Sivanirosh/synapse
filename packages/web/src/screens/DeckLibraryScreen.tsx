import { useEffect, useMemo, useState } from "react";
import type {
  PromptFormat,
  ReviewCardDueFilter,
  ReviewCardListResponse,
  ReviewCardQuery,
  ReviewCardSort,
  ReviewCardSummary
} from "@synapse/contracts";
import { EmptyState, LoadingState, RecoveryNotice } from "../components/UxState";
import { Icon } from "../components/Icon";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { dataClient } from "../data/client";
import { classifyRecovery, errorMessage, type RecoveryKind } from "../data/recovery";
import type { StudyContextSummary } from "../data/model";

const SELECTED_DECK_STORAGE_KEY = "synapse.deckLibrary.selectedDeckId";

export function DeckLibraryScreen({
  decks,
  selectedDeckId,
  onSelectDeck,
  onStartReview,
  onAddMaterial
}: {
  readonly decks: readonly StudyContextSummary[];
  readonly selectedDeckId: string | null;
  readonly onSelectDeck: (deckId: string) => void;
  readonly onStartReview: (deckId: string) => void;
  readonly onAddMaterial: (deckId?: string) => void;
}) {
  const [hasAppliedStoredDeck, setHasAppliedStoredDeck] = useState(false);
  const [queryText, setQueryText] = useState("");
  const [promptFormat, setPromptFormat] = useState<PromptFormat | "all">("all");
  const [due, setDue] = useState<ReviewCardDueFilter>("all");
  const [sort, setSort] = useState<ReviewCardSort>("created");
  const [response, setResponse] = useState<ReviewCardListResponse | null>(null);
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [detailCard, setDetailCard] = useState<ReviewCardSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorKind, setErrorKind] = useState<RecoveryKind>("unknown");

  const selectedDeck = useMemo(() => {
    return decks.find((deck) => deck.id === selectedDeckId) ?? decks[0];
  }, [decks, selectedDeckId]);

  const query: ReviewCardQuery = useMemo(() => ({
    ...(queryText.trim() ? { q: queryText.trim() } : {}),
    promptFormat,
    due,
    sort
  }), [queryText, promptFormat, due, sort]);

  useEffect(() => {
    if (hasAppliedStoredDeck || decks.length === 0) return;
    const storedDeckId = readStoredDeckId();
    const storedDeck = storedDeckId ? decks.find((deck) => deck.id === storedDeckId) : undefined;
    const fallbackDeck = selectedDeckId ? decks.find((deck) => deck.id === selectedDeckId) : undefined;
    const nextDeck = storedDeck ?? fallbackDeck ?? decks[0];
    setHasAppliedStoredDeck(true);
    if (nextDeck && nextDeck.id !== selectedDeckId) onSelectDeck(nextDeck.id);
  }, [decks, hasAppliedStoredDeck, onSelectDeck, selectedDeckId]);

  useEffect(() => {
    if (!selectedDeck) return;
    writeStoredDeckId(selectedDeck.id);
  }, [selectedDeck]);

  useEffect(() => {
    if (!selectedDeck) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    setResponse(null);
    void Promise.resolve(dataClient.listDeckReviewCards(selectedDeck.id, query))
      .then((nextResponse) => {
        if (cancelled) return;
        setResponse(nextResponse);
        setSelectedCardId((current) => {
          if (current && nextResponse.cards.some((card) => card.id === current)) return current;
          return nextResponse.cards[0]?.id ?? null;
        });
      })
      .catch((caught) => {
        if (cancelled) return;
        const message = errorMessage(caught, "Deck cards failed to load");
        setError(message);
        setErrorKind(classifyDeckLibraryRecovery(message));
        setResponse(null);
        setSelectedCardId(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedDeck, query]);

  useEffect(() => {
    if (!selectedCardId) {
      setDetailCard(null);
      return;
    }
    let cancelled = false;
    setDetailLoading(true);
    void Promise.resolve(dataClient.getReviewCard(selectedCardId))
      .then((card) => {
        if (!cancelled) setDetailCard(card);
      })
      .catch((caught) => {
        if (cancelled) return;
        const message = errorMessage(caught, "Review Card failed to load");
        setError(message);
        setErrorKind(classifyDeckLibraryRecovery(message));
        setDetailCard(null);
      })
      .finally(() => {
        if (!cancelled) setDetailLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedCardId]);

  function retry() {
    if (!selectedDeck) return;
    setLoading(true);
    setError(null);
    void Promise.resolve(dataClient.listDeckReviewCards(selectedDeck.id, query))
      .then((nextResponse) => {
        setResponse(nextResponse);
        setSelectedCardId((current) => {
          if (current && nextResponse.cards.some((card) => card.id === current)) return current;
          return nextResponse.cards[0]?.id ?? null;
        });
      })
      .catch((caught) => {
        const message = errorMessage(caught, "Deck cards failed to load");
        setError(message);
        setErrorKind(classifyDeckLibraryRecovery(message));
      })
      .finally(() => setLoading(false));
  }

  if (decks.length === 0) {
    return (
      <div className="deck-library">
        <EmptyState
          title="No Decks yet"
          body="Create a Deck on Home, then add source material to build Review Cards."
        />
      </div>
    );
  }

  return (
    <div className="deck-library">
      <header className="deck-library__header">
        <div>
          <p className="t-label">Decks</p>
          <h2 className="t-headline">Browse Review Cards</h2>
        </div>
        {selectedDeck && (
          <div className="deck-library__header-actions">
            <Button variant="outline" type="button" className="gap-1.5" onClick={() => onAddMaterial(selectedDeck.id)}>
              <Icon name="source" size={16} />
              Add material
            </Button>
            <Button type="button" className="gap-1.5" disabled={deckDueCount(selectedDeck) <= 0} onClick={() => onStartReview(selectedDeck.id)}>
              <Icon name="review" size={16} />
              Study now
            </Button>
          </div>
        )}
      </header>

      <div className="deck-library__layout">
        <aside className="deck-library__decks" aria-label="Deck list">
          <p className="t-label">All Decks</p>
          <div className="deck-tab-list">
            {decks.map((deck) => (
              <button
                key={deck.id}
                type="button"
                className="deck-tab"
                aria-pressed={deck.id === selectedDeck?.id}
                onClick={() => {
                  onSelectDeck(deck.id);
                  setSelectedCardId(null);
                  setDetailCard(null);
                }}
              >
                <span>
                  <span className="deck-tab__name">{deck.name}</span>
                  <span className="deck-tab__meta">
                    <span className="num">{deckCardCount(deck)}</span> cards
                  </span>
                </span>
                <Badge variant={deckDueCount(deck) > 0 ? "secondary" : "outline"} className="shrink-0 tabular-nums">
                  {deckDueCount(deck)} due
                </Badge>
              </button>
            ))}
          </div>
        </aside>

        <section className="deck-library__cards" aria-labelledby="review-card-list-title">
          <div className="deck-library__toolbar">
            <div>
              <p className="t-label" id="review-card-list-title">{selectedDeck?.name ?? "Deck"}</p>
              <p className="muted deck-library__count">
                {formatCardListStatus({ loading, error, response })}
              </p>
            </div>
            <div className="deck-library__filters" aria-label="Review Card filters">
              <label>
                <span>Search</span>
                <input value={queryText} onChange={(event) => setQueryText(event.target.value)} placeholder="Concept, answer, source" />
              </label>
              <label>
                <span>Format</span>
                <select value={promptFormat} onChange={(event) => setPromptFormat(event.target.value as PromptFormat | "all")}>
                  <option value="all">All</option>
                  <option value="recall">Recall</option>
                  <option value="cloze">Cloze</option>
                  <option value="choice">Choice</option>
                </select>
              </label>
              <label>
                <span>Due</span>
                <select value={due} onChange={(event) => setDue(event.target.value as ReviewCardDueFilter)}>
                  <option value="all">All</option>
                  <option value="due">Due</option>
                  <option value="not-due">Not due</option>
                </select>
              </label>
              <label>
                <span>Sort</span>
                <select value={sort} onChange={(event) => setSort(event.target.value as ReviewCardSort)}>
                  <option value="created">Created</option>
                  <option value="due">Due date</option>
                  <option value="concept">Concept</option>
                </select>
              </label>
            </div>
          </div>

          {error && <RecoveryNotice kind={errorKind} detail={error} compact onRetry={retry} />}
          {loading && <LoadingState title="Loading Review Cards" body="Synapse is reading the local Review Card projection." />}
          {!loading && response && response.cards.length === 0 && (
            <EmptyState
              title={response.total === 0 ? "No Review Cards in this Deck" : "No matching Review Cards"}
              body={response.total === 0
                ? "Add source material and approve Draft Cards before this Deck has Review Cards."
                : "Clear the filters or search for another Concept, Answer Key, or source anchor."}
              action={response.total === 0 && selectedDeck ? (
                <Button variant="outline" type="button" className="gap-1.5" onClick={() => onAddMaterial(selectedDeck.id)}>
                  <Icon name="source" size={16} />
                  Add material
                </Button>
              ) : undefined}
            />
          )}
          {!loading && response && response.cards.length > 0 && (
            <div className="review-card-table" role="list" aria-label="Review Cards">
              {response.cards.map((card) => (
                <button
                  key={card.id}
                  type="button"
                  className="review-card-row"
                  aria-pressed={card.id === selectedCardId}
                  onClick={() => setSelectedCardId(card.id)}
                >
                  <span className="review-card-row__main">
                    <span className="review-card-row__title">{card.conceptLabel}</span>
                    <span className="review-card-row__answer">{card.answerKeySummary}</span>
                  </span>
                  <span className="review-card-row__meta">
                    <Badge variant="outline">{formatPromptFormat(card.primaryPromptFormat)}</Badge>
                    <Badge variant={isCardDue(card) ? "secondary" : "outline"}>{isCardDue(card) ? "Due" : "Not due"}</Badge>
                  </span>
                </button>
              ))}
            </div>
          )}
        </section>

        <CardDetail card={detailCard} loading={detailLoading} />
      </div>
    </div>
  );
}

function CardDetail({ card, loading }: { readonly card: ReviewCardSummary | null; readonly loading: boolean }) {
  if (loading) {
    return (
      <aside className="deck-library__detail" aria-label="Review Card detail">
        <LoadingState title="Loading card detail" />
      </aside>
    );
  }

  if (!card) {
    return (
      <aside className="deck-library__detail" aria-label="Review Card detail">
        <EmptyState title="Select a Review Card" body="Choose a row to inspect its prompt policy, Answer Key, source anchors, and Scheduler state." />
      </aside>
    );
  }

  return (
    <aside className="deck-library__detail" aria-label="Review Card detail">
      <div className="detail-block">
        <p className="t-label">Concept</p>
        <h3 className="t-title">{card.conceptLabel}</h3>
      </div>
      <div className="detail-block">
        <p className="t-label">Expected recall</p>
        <p>{card.expectedRecall}</p>
      </div>
      <div className="detail-block">
        <p className="t-label">Answer Key</p>
        <p>{card.answerKeySummary}</p>
      </div>
      <dl className="review-card-facts">
        <div>
          <dt>Prompt formats</dt>
          <dd>{card.promptFormats.map(formatPromptFormat).join(", ")}</dd>
        </div>
        <div>
          <dt>Scheduler</dt>
          <dd>{card.scheduler.state}, due {formatDate(card.scheduler.due)}</dd>
        </div>
        <div>
          <dt>Reviews</dt>
          <dd><span className="num">{card.scheduler.reps}</span> reps, <span className="num">{card.scheduler.lapses}</span> lapses</dd>
        </div>
        <div>
          <dt>Last reviewed</dt>
          <dd>{card.scheduler.lastReview ? formatDate(card.scheduler.lastReview) : "Not reviewed yet"}</dd>
        </div>
        <div>
          <dt>Ratified</dt>
          <dd>{formatDate(card.ratifiedAt)}</dd>
        </div>
      </dl>
      <div className="detail-block">
        <p className="t-label">Source anchors</p>
        {card.sourceAnchorIds.length > 0 ? (
          <div className="source-anchor-list">
            {card.sourceAnchorIds.map((sourceAnchorId) => (
              <Badge key={sourceAnchorId} variant="outline" className="font-mono text-xs font-normal">{sourceAnchorId}</Badge>
            ))}
          </div>
        ) : (
          <p className="muted">No source anchors recorded.</p>
        )}
      </div>
    </aside>
  );
}

function isCardDue(card: ReviewCardSummary): boolean {
  return new Date(card.scheduler.due).getTime() <= Date.now();
}

function formatCardListStatus(input: {
  readonly loading: boolean;
  readonly error: string | null;
  readonly response: ReviewCardListResponse | null;
}): string {
  if (input.loading) return "Loading Review Cards";
  if (input.error) return "Review Cards unavailable";
  if (input.response) return `${input.response.cards.length} of ${input.response.total} Review Cards`;
  return "No Review Cards loaded";
}

function deckCardCount(deck: StudyContextSummary): number {
  const legacy = deck as Partial<StudyContextSummary> & { readonly facets?: number };
  return legacy.cardCount ?? legacy.facets ?? 0;
}

function deckDueCount(deck: StudyContextSummary): number {
  const legacy = deck as Partial<StudyContextSummary> & { readonly due?: number };
  return legacy.dueCount ?? legacy.due ?? 0;
}

function classifyDeckLibraryRecovery(message: string): RecoveryKind {
  if (/route_not_found|requested resource was not found|http 404/i.test(message)) return "api_unavailable";
  return classifyRecovery({ message });
}

function formatPromptFormat(format: PromptFormat): string {
  switch (format) {
    case "recall":
      return "Recall";
    case "cloze":
      return "Cloze";
    case "choice":
      return "Choice";
  }
}

function formatDate(value: string): string {
  if (Number.isNaN(new Date(value).getTime())) return value;
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium"
  }).format(new Date(value));
}

function readStoredDeckId(): string | undefined {
  try {
    return window.localStorage.getItem(SELECTED_DECK_STORAGE_KEY) ?? undefined;
  } catch {
    return undefined;
  }
}

function writeStoredDeckId(deckId: string) {
  try {
    window.localStorage.setItem(SELECTED_DECK_STORAGE_KEY, deckId);
  } catch {
    // Browser storage may be unavailable in strict privacy contexts.
  }
}
