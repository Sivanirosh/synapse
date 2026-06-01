import { useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties } from "react";
import type {
  PromptFormat,
  ReviewCardDueFilter,
  ReviewCardListResponse,
  ReviewCardQuery,
  ReviewCardSort,
  ReviewCardSummary
} from "@synapse/contracts";
import type { InterfaceFormatter, InterfaceMessageKey } from "@synapse/ui-system";
import { useInterfaceText } from "../app/locale";
import { EmptyState, LoadingState, RecoveryNotice } from "../components/UxState";
import { Icon } from "../components/Icon";
import { dataClient } from "../data/client";
import { classifyRecovery, errorMessage, type RecoveryKind } from "../data/recovery";
import type { StudyContextSummary } from "../data/model";
import { classifyCell, type CellFill } from "./insightsUtils";
import { DeckCreateForm, type CreateDeckHandler } from "./DeckCreateForm";
import {
  duePressureCells,
  formatDate,
  formatDueLabel,
  formatGlyphCells,
  formatPromptFormat,
  formatSchedulerState,
  isCardDue,
  retentionPct
} from "./decksUtils";

const SELECTED_DECK_STORAGE_KEY = "synapse.deckLibrary.selectedDeckId";

const VIEW_TABS: ReadonlyArray<{ readonly due: ReviewCardDueFilter; readonly labelKey: InterfaceMessageKey }> = [
  { due: "all", labelKey: "decks.all" },
  { due: "due", labelKey: "decks.dueNow" },
  { due: "not-due", labelKey: "decks.notDue" }
];

const FORMAT_CHIPS: readonly PromptFormat[] = ["recall", "cloze", "choice"];

// ─── Pixel primitives (shared visual language with Insights) ─────────────────

function PixelStrip({
  base,
  extra,
  cells
}: {
  readonly base: string;
  readonly extra?: string;
  readonly cells: readonly CellFill[];
}) {
  return (
    <span className={extra ? `${base} ${extra}` : base} aria-hidden>
      {cells.map((cell, i) => (
        <span
          key={i}
          className={[
            `${base}__cell`,
            cell.state === "full" ? "is-filled" : "",
            cell.state === "partial" ? "is-partial" : ""
          ]
            .filter(Boolean)
            .join(" ")}
          style={cell.state === "partial" ? ({ "--pixel-fill-frac": String(cell.fraction) } as CSSProperties) : undefined}
        />
      ))}
    </span>
  );
}

function DeckGlyph({ format }: { readonly format?: PromptFormat }) {
  const cells = format ? formatGlyphCells(format) : ([1, 0, 0, 1] as const);
  return (
    <span className="deck-glyph deck-glyph--corner" aria-hidden>
      {cells.map((on, i) => (
        <span key={i} className={`deck-glyph__cell${on ? " is-on" : ""}`} />
      ))}
    </span>
  );
}

// ─── Main screen ─────────────────────────────────────────────────────────────

export function DeckLibraryScreen({
  decks,
  selectedDeckId,
  onSelectDeck,
  onStartReview,
  onAddMaterial,
  onCreateDeck
}: {
  readonly decks: readonly StudyContextSummary[];
  readonly selectedDeckId: string | null;
  readonly onSelectDeck: (deckId: string) => void;
  readonly onStartReview: (deckId: string) => void;
  readonly onAddMaterial: (deckId?: string) => void;
  readonly onCreateDeck: CreateDeckHandler;
}) {
  const text = useInterfaceText();
  const [hasAppliedStoredDeck, setHasAppliedStoredDeck] = useState(false);
  const [deckSearch, setDeckSearch] = useState("");
  const [queryText, setQueryText] = useState("");
  const [promptFormat, setPromptFormat] = useState<PromptFormat | "all">("all");
  const [due, setDue] = useState<ReviewCardDueFilter>("all");
  const [sort, setSort] = useState<ReviewCardSort>("created");
  const [response, setResponse] = useState<ReviewCardListResponse | null>(null);
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [checkedCardIds, setCheckedCardIds] = useState<ReadonlySet<string>>(new Set());
  const [detailCard, setDetailCard] = useState<ReviewCardSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorKind, setErrorKind] = useState<RecoveryKind>("unknown");
  const commandInputRef = useRef<HTMLInputElement>(null);

  const selectedDeck = useMemo(() => {
    return decks.find((deck) => deck.id === selectedDeckId) ?? decks[0];
  }, [decks, selectedDeckId]);

  const visibleDecks = useMemo(() => {
    const needle = deckSearch.trim().toLowerCase();
    if (!needle) return decks;
    return decks.filter((deck) => deck.name.toLowerCase().includes(needle));
  }, [decks, deckSearch]);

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
        setCheckedCardIds(new Set());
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

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        commandInputRef.current?.focus();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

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

  function selectDeck(deckId: string) {
    onSelectDeck(deckId);
    setSelectedCardId(null);
    setDetailCard(null);
  }

  function toggleChecked(cardId: string) {
    setCheckedCardIds((current) => {
      const next = new Set(current);
      if (next.has(cardId)) next.delete(cardId);
      else next.add(cardId);
      return next;
    });
  }

  if (decks.length === 0) {
    return (
      <div className="decks-screen decks-screen--empty">
        <EmptyState
          title={text.message("decks.noDecksTitle")}
          body={text.message("home.firstDeckBody")}
          action={(
            <DeckCreateForm
              className="deck-create deck-create--empty"
              idPrefix="decks-empty"
              onCreateDeck={onCreateDeck}
              onCreated={(deck) => selectDeck(deck.id)}
              autoFocus
            />
          )}
        />
      </div>
    );
  }

  const dueCount = selectedDeck ? deckDueCount(selectedDeck) : 0;
  const cardCount = selectedDeck ? deckCardCount(selectedDeck) : 0;
  const notDueCount = Math.max(0, cardCount - dueCount);
  const retention = selectedDeck ? retentionPct(deckRetention(selectedDeck)) : null;
  const cards = response?.cards ?? [];
  const total = response?.total ?? cardCount;
  const peekOpen = Boolean(selectedCardId);

  return (
    <div className="decks-screen">
      <div className="decks-surface">
        <header className="decks-header">
          <div className="decks-header__copy">
            <span className="geo-mark geo-mark--tick" aria-hidden>
              <span className="geo-mark__cell is-on" />
              <span className="geo-mark__cell is-arm" />
              <span className="geo-mark__cell is-arm" />
              <span className="geo-mark__cell" />
              <span className="geo-mark__cell" />
              <span className="geo-mark__cell is-arm" />
            </span>
            <p className="decks-header__eyebrow">{text.message("decks.library")}</p>
            <h1 className="decks-header__title">{selectedDeck?.name ?? text.message("nav.decks")}</h1>
            <p className="decks-header__meta num">
              <span>{formatDeckMetaLine({ cardCount, dueCount, retention: selectedDeck ? deckRetention(selectedDeck) : 0, text })}</span>
              {retention != null && (
                <PixelStrip
                  base="pixel-strip"
                  extra="pixel-strip--meta"
                  cells={Array.from({ length: 5 }, (_, i) => classifyCell(i + 1, retention, 5))}
                />
              )}
            </p>
          </div>
          {selectedDeck && (
            <div className="decks-header__actions">
              <button type="button" className="btn btn--ghost" onClick={() => onAddMaterial(selectedDeck.id)}>
                <Icon name="source" size={16} />
                {text.message("decks.addMaterial")}
              </button>
              <button
                type="button"
                className="btn btn--accent"
                disabled={dueCount <= 0}
                onClick={() => onStartReview(selectedDeck.id)}
              >
                {text.message("common.studyNow")} <span className="num">{dueCount}</span>
              </button>
            </div>
          )}
        </header>

        <div className="decks-body">
          {/* Rail */}
          <aside className="decks-col col-rail" aria-label={text.message("decks.allDecks")}>
            <p className="col-label">{text.message("decks.allDecks")}</p>
            <div className="col-body">
              <DeckCreateForm
                className="deck-create deck-create--rail"
                idPrefix="decks-rail"
                onCreateDeck={onCreateDeck}
                onCreated={(deck) => selectDeck(deck.id)}
                labelClassName="sr-only"
                placeholder={text.message("home.newDeck")}
                buttonClassName="deck-create__submit deck-create__submit--rail"
                buttonIcon="plus"
                showButtonText={false}
              />
              <div className="rail-search">
                <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
                  <circle cx="6.5" cy="6.5" r="4" />
                  <path d="M10 10l4 4" />
                </svg>
                <input
                  type="search"
                  placeholder={text.message("decks.findDeck")}
                  aria-label={text.message("decks.searchDecks")}
                  value={deckSearch}
                  onChange={(event) => setDeckSearch(event.target.value)}
                />
              </div>
              <ol className="deck-list" aria-label={text.message("decks.deckList")}>
                {visibleDecks.map((deck) => {
                  const deckDue = deckDueCount(deck);
                  const deckCards = deckCardCount(deck);
                  const active = deck.id === selectedDeck?.id;
                  const hasDue = deckDue > 0;
                  return (
                    <li key={deck.id}>
                      <button
                        type="button"
                        className={`deck-item${active ? " is-active" : ""}${hasDue ? " has-due" : ""}`}
                        aria-pressed={active}
                        onClick={() => selectDeck(deck.id)}
                      >
                        <span className="deck-item__head">
                          {active && <DeckGlyph />}
                          <span className="deck-item__name">{deck.name}</span>
                        </span>
                        <span className="deck-item__meta num">
                          <span>
                            {text.message("decks.cardsDue", { cards: deckCards, due: deckDue })}
                          </span>
                          {active && hasDue && (
                            <PixelStrip base="due-pressure" cells={duePressureCells(deckDue, deckCards)} />
                          )}
                        </span>
                      </button>
                    </li>
                  );
                })}
                {visibleDecks.length === 0 && <li className="deck-list__empty">{text.message("decks.matchNone", { query: deckSearch })}</li>}
              </ol>
            </div>
          </aside>

          {/* Main */}
          <main className="decks-col col-main" aria-label={text.message("decks.reviewCards")}>
            <p className="col-label">{text.message("decks.reviewCards")}</p>
            <div className="col-body">
              <div className="main-toolbar">
                <ul className="view-tabs" role="tablist" aria-label={text.message("decks.cardViews")}>
                  {VIEW_TABS.map((tab) => {
                    const count = tab.due === "all" ? cardCount : tab.due === "due" ? dueCount : notDueCount;
                    return (
                      <li key={tab.due} role="presentation">
                        <button
                          type="button"
                          className={`view-tab${due === tab.due ? " is-active" : ""}`}
                          role="tab"
                          aria-selected={due === tab.due}
                          onClick={() => setDue(tab.due)}
                        >
                          {text.message(tab.labelKey)} <span className="num">{count}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
              <div className="main-filters">
                <label className="command-input">
                  <span className="sr-only">{text.message("decks.search")}</span>
                  <kbd>⌘K</kbd>
                  <input
                    ref={commandInputRef}
                    type="search"
                    placeholder={text.message("decks.searchCards")}
                    aria-label={text.message("decks.searchCards")}
                    value={queryText}
                    onChange={(event) => setQueryText(event.target.value)}
                  />
                </label>
                <div className="filter-chips" role="group" aria-label={text.message("decks.filterGroup")}>
                  {FORMAT_CHIPS.map((format) => (
                    <button
                      key={format}
                      type="button"
                      className={`filter-chip${promptFormat === format ? " is-on" : ""}`}
                      aria-pressed={promptFormat === format}
                      onClick={() => setPromptFormat((current) => (current === format ? "all" : format))}
                    >
                      {formatPromptFormat(format)}
                    </button>
                  ))}
                  <button
                    type="button"
                    className="filter-chip filter-chip--clear"
                    onClick={() => {
                      setPromptFormat("all");
                      setQueryText("");
                    }}
                  >
                    {text.message("decks.clear")}
                  </button>
                </div>
              </div>

              {error && <RecoveryNotice kind={errorKind} detail={error} compact onRetry={retry} />}

              <div className="card-table">
                <div className="card-table__head" aria-hidden>
                  <span />
                  <span>{text.message("common.concept")}</span>
                  <span>{text.message("common.answer")}</span>
                  <span>{text.message("common.format")}</span>
                  <span>{text.message("common.state")}</span>
                  <SortHeader label={text.message("decks.due")} active={sort === "due"} onClick={() => setSort("due")} />
                  <span />
                </div>
                <div className="card-table__scroll">
                  {loading && (
                    <LoadingState title={text.message("decks.loadingCardsTitle")} body={text.message("decks.loadingCardsBody")} />
                  )}
                  {!loading && response && cards.length === 0 && (
                    <EmptyState
                      title={total === 0 ? text.message("decks.noReviewCardsTitle") : text.message("decks.noMatchingCardsTitle")}
                      body={total === 0
                        ? text.message("decks.noReviewCardsBody")
                        : text.message("decks.noMatchingCardsBody")}
                      action={total === 0 && selectedDeck ? (
                        <button type="button" className="btn btn--ghost" onClick={() => onAddMaterial(selectedDeck.id)}>
                          <Icon name="source" size={16} />
                          {text.message("decks.addMaterial")}
                        </button>
                      ) : undefined}
                    />
                  )}
                  {!loading && response && cards.length > 0 && (
                    <ol className="card-list">
                      {cards.map((card) => {
                        const cardDue = isCardDue(card.scheduler.due);
                        const dueLabel = formatDueLabel(card.scheduler.due);
                        const selected = card.id === selectedCardId;
                        return (
                          <li key={card.id}>
                            <div
                              className={`card-row${selected ? " is-selected" : ""}${cardDue ? " is-due" : ""}`}
                              role="button"
                              tabIndex={0}
                              aria-pressed={selected}
                              onClick={() => setSelectedCardId(card.id)}
                              onKeyDown={(event) => {
                                if (event.key === "Enter" || event.key === " ") {
                                  event.preventDefault();
                                  setSelectedCardId(card.id);
                                }
                              }}
                            >
                              <input
                                type="checkbox"
                                aria-label={text.message("decks.selectCard", { concept: card.conceptLabel })}
                                checked={checkedCardIds.has(card.id)}
                                onClick={(event) => event.stopPropagation()}
                                onChange={() => toggleChecked(card.id)}
                              />
                              <span className="cell-concept">{card.conceptLabel}</span>
                              <span className="cell-answer">{card.answerKeySummary}</span>
                              <span className="cell-format">{formatPromptFormat(card.primaryPromptFormat)}</span>
                              <span className="cell-state">{formatSchedulerState(card.scheduler.state)}</span>
                              <span className={`cell-due${dueLabel.isDue ? " is-due" : ""}`}>
                                {dueLabel.isDue && <span className="due-mark" aria-hidden />}
                                {dueLabel.label}
                              </span>
                              <span className="row-actions">
                                {selectedDeck && (
                                  <button
                                    type="button"
                                    className="row-action"
                                    disabled={dueCount <= 0}
                                    onClick={(event) => {
                                      event.stopPropagation();
                                      onStartReview(selectedDeck.id);
                                    }}
                                  >
                                    {text.message("decks.study")}
                                  </button>
                                )}
                              </span>
                            </div>
                          </li>
                        );
                      })}
                    </ol>
                  )}
                </div>
                {!loading && response && cards.length > 0 && (
                  <div className="card-table__foot">
                    <span className="num">
                      {checkedCardIds.size > 0
                        ? text.message("decks.selectedCount", { selected: checkedCardIds.size, visible: cards.length, total })
                        : text.message("decks.visibleCount", { visible: cards.length, total })}
                    </span>
                    <span>{text.message("decks.keyboardHint")}</span>
                  </div>
                )}
              </div>
            </div>
          </main>

          {/* Peek */}
          <CardPeek
            card={detailCard}
            loading={detailLoading}
            open={peekOpen}
            canStudy={dueCount > 0}
            onStudy={() => selectedDeck && onStartReview(selectedDeck.id)}
            onClose={() => {
              setSelectedCardId(null);
              setDetailCard(null);
            }}
          />
        </div>
      </div>
    </div>
  );
}

function SortHeader({
  label,
  active,
  onClick
}: {
  readonly label: string;
  readonly active: boolean;
  readonly onClick: () => void;
}) {
  return (
    <button type="button" className={`card-table__sort${active ? " is-active" : ""}`} onClick={onClick}>
      {label}
    </button>
  );
}

function CardPeek({
  card,
  loading,
  open,
  canStudy,
  onStudy,
  onClose
}: {
  readonly card: ReviewCardSummary | null;
  readonly loading: boolean;
  readonly open: boolean;
  readonly canStudy: boolean;
  readonly onStudy: () => void;
  readonly onClose: () => void;
}) {
  const text = useInterfaceText();
  return (
    <aside className={`decks-col col-peek${open ? " is-open" : ""}`} aria-label={text.message("decks.cardDetailLabel")}>
      <p className="col-label">{text.message("decks.inspector")}</p>
      <div className="col-body peek-content">
        {loading && <LoadingState title={text.message("decks.loadingDetail")} />}
        {!loading && !card && (
          <EmptyState
            title={text.message("decks.selectCardTitle")}
            body={text.message("decks.selectCardBody")}
          />
        )}
        {!loading && card && (
          <>
            <div className="peek-title-block">
              <span className="geo-mark geo-mark--corner" aria-hidden>
                <span className="geo-mark__cell is-on" />
                <span className="geo-mark__cell is-arm" />
                <span className="geo-mark__cell" />
                <span className="geo-mark__cell is-arm" />
              </span>
              <p className="peek-kicker">{text.message("decks.reviewCard")}</p>
              <h2 className="peek-title">{card.conceptLabel}</h2>
              <div className="peek-actions">
                <button type="button" className="btn btn--accent btn--sm" disabled={!canStudy} onClick={onStudy}>
                  {text.message("decks.study")}
                </button>
                <button type="button" className="btn btn--ghost btn--sm" aria-label={text.message("decks.closeInspector")} onClick={onClose}>
                  <Icon name="close" size={16} />
                </button>
              </div>
            </div>
            <section className="peek-section">
              <h3>{text.message("decks.expectedRecall")}</h3>
              <p>{card.expectedRecall}</p>
            </section>
            <section className="peek-section">
              <h3>{text.message("decks.answerKey")}</h3>
              <p>{card.answerKeySummary}</p>
            </section>
            <dl className="peek-facts num">
              <div>
                <dt>{text.message("common.format")}</dt>
                <dd>{card.promptFormats.map(formatPromptFormat).join(", ")}</dd>
              </div>
              <div>
                <dt>{text.message("decks.scheduler")}</dt>
                <dd className={isCardDue(card.scheduler.due) ? "is-due-today" : undefined}>
                  {isCardDue(card.scheduler.due) && <span className="due-mark" aria-hidden />}
                  {formatSchedulerState(card.scheduler.state)} · due {formatDueLabel(card.scheduler.due).label.toLowerCase()}
                </dd>
              </div>
              <div>
                <dt>{text.message("decks.history")}</dt>
                <dd>
                  {card.scheduler.reps} reps · {card.scheduler.lapses} {card.scheduler.lapses === 1 ? "lapse" : "lapses"}
                </dd>
              </div>
              <div>
                <dt>{text.message("decks.lastReview")}</dt>
                <dd>{card.scheduler.lastReview ? formatDate(card.scheduler.lastReview) : text.message("decks.notReviewed")}</dd>
              </div>
            </dl>
            <section className="peek-section">
              <h3>{text.message("decks.sources")}</h3>
              {card.sourceAnchorIds.length > 0 ? (
                <div className="anchor-list">
                  {card.sourceAnchorIds.map((sourceAnchorId) => (
                    <span key={sourceAnchorId} className="anchor-chip">{sourceAnchorId}</span>
                  ))}
                </div>
              ) : (
                <p className="muted">{text.message("decks.noSourceAnchors")}</p>
              )}
            </section>
          </>
        )}
      </div>
    </aside>
  );
}

function deckCardCount(deck: StudyContextSummary): number {
  const legacy = deck as Partial<StudyContextSummary> & { readonly facets?: number };
  return legacy.cardCount ?? legacy.facets ?? 0;
}

function formatDeckMetaLine({
  cardCount,
  dueCount,
  retention,
  text
}: {
  readonly cardCount: number;
  readonly dueCount: number;
  readonly retention?: number;
  readonly text: InterfaceFormatter;
}): string {
  const parts = [
    text.message("common.cards", { count: cardCount }),
    text.message("home.cardDue", { count: dueCount })
  ];
  const pct = retentionPct(retention);
  if (pct != null) parts.push(`${pct}% retention`);
  return parts.join(" · ");
}

function deckDueCount(deck: StudyContextSummary): number {
  const legacy = deck as Partial<StudyContextSummary> & { readonly due?: number };
  return legacy.dueCount ?? legacy.due ?? 0;
}

function deckRetention(deck: StudyContextSummary): number {
  const legacy = deck as Partial<StudyContextSummary> & { readonly retention?: number };
  return legacy.retention ?? 0;
}

function classifyDeckLibraryRecovery(message: string): RecoveryKind {
  if (/route_not_found|requested resource was not found|http 404/i.test(message)) return "api_unavailable";
  return classifyRecovery({ message });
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
