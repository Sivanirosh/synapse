import { useEffect, useState, type ReactNode } from "react";
import { translate, type InterfaceLocale } from "@synapse/ui-system";
import { Icon } from "../components/Icon";
import type { Dashboard, StudyContextSummary } from "../data/model";

// The study desk leads with one thing: the queue to pick up next. The lead
// block is the only raised surface and the only ochre lamp (Study now). Other
// queues and the evidence trail sit open on the canvas. Metrics live in
// Insights, not here. (DESIGN.md: Public Reading Room, One Lamp Rule.)
export function HomeScreen({
  dashboard,
  locale,
  onStartReview,
  onOpenDeck,
  onCreateDeck,
  onRenameDeck,
  onArchiveDeck,
  onAddMaterial
}: {
  readonly dashboard: Dashboard;
  readonly locale: InterfaceLocale;
  readonly onStartReview: (contextId: string) => void;
  readonly onOpenDeck: (contextId: string) => void;
  readonly onCreateDeck: (input: { readonly name: string; readonly studyLanguage?: string }) => Promise<StudyContextSummary>;
  readonly onRenameDeck: (contextId: string, name: string) => Promise<StudyContextSummary>;
  readonly onArchiveDeck: (contextId: string) => Promise<StudyContextSummary>;
  readonly onAddMaterial: (contextId?: string) => void;
}) {
  const primary = dashboard.contexts.find((context) => context.id === dashboard.primaryContextId);
  const leadQueue = primary && primary.due > 0 ? primary : dashboard.contexts.find((context) => context.due > 0);
  const queues = leadQueue ? dashboard.contexts.filter((context) => context.id !== leadQueue.id) : dashboard.contexts;
  const [deckName, setDeckName] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionDeckId, setActionDeckId] = useState<string | null>(null);
  const [renamingDeckId, setRenamingDeckId] = useState<string | null>(null);
  const [renameName, setRenameName] = useState("");

  // Power-user accelerator: Enter starts the lead queue. Skip it whenever a
  // control or field owns focus (the element handles Enter itself, so we would
  // double-fire) and whenever a modifier is held.
  useEffect(() => {
    if (!leadQueue) return;
    const contextId = leadQueue.id;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Enter" || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
      const active = document.activeElement as HTMLElement | null;
      const tag = active?.tagName;
      if (active && (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || tag === "BUTTON" || tag === "A" || active.isContentEditable)) {
        return;
      }
      event.preventDefault();
      onStartReview(contextId);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [leadQueue, onStartReview]);

  async function createDeck() {
    setPending(true);
    setError(null);
    try {
      await onCreateDeck({ name: deckName, studyLanguage: "en" });
      setDeckName("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Deck could not be created");
    } finally {
      setPending(false);
    }
  }

  async function saveRename(contextId: string) {
    setPending(true);
    setError(null);
    try {
      await onRenameDeck(contextId, renameName);
      setRenamingDeckId(null);
      setRenameName("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Deck could not be renamed");
    } finally {
      setPending(false);
    }
  }

  async function archiveDeck(context: StudyContextSummary) {
    setActionDeckId(null);
    if (!window.confirm(`Archive ${context.name}?`)) return;
    setPending(true);
    setError(null);
    try {
      await onArchiveDeck(context.id);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Deck could not be archived");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="desk">
      <section className="desk-lead" aria-labelledby="desk-lead-title">
        {leadQueue ? (
          <>
            <p className="t-label desk-lead__eyebrow">Pick up where you left off</p>
            <h2 id="desk-lead-title" className="t-headline desk-lead__title">{leadQueue.name}</h2>
            <p className="muted desk-lead__sub">
              <span className="num">{leadQueue.due}</span> {leadQueue.due === 1 ? "card" : "cards"} due
            </p>
            <div className="desk-lead__action">
              <button type="button" className="btn btn--accent desk-study" onClick={() => onStartReview(leadQueue.id)}>
                <Icon name="review" size={18} />
                {translate("studyNow", locale)}
              </button>
              <span className="desk-enter-hint faint" aria-hidden="true">
                or press <kbd>Enter</kbd>
              </span>
            </div>
          </>
        ) : dashboard.contexts.length > 0 ? (
          <>
            <p className="t-label desk-lead__eyebrow">Study desk</p>
            <h2 id="desk-lead-title" className="t-headline desk-lead__title">You're caught up</h2>
            <p className="muted desk-lead__sub measure">
              Nothing is due right now. Add new material to keep building, or come back when the next review opens.
            </p>
            <div className="desk-lead__action">
              <button type="button" className="btn btn--accent desk-study" onClick={() => onAddMaterial(primary?.id ?? dashboard.contexts[0]?.id)}>
                <Icon name="source" size={18} />
                Add material
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="t-label desk-lead__eyebrow">Welcome</p>
            <h2 id="desk-lead-title" className="t-headline desk-lead__title">Start your first Deck</h2>
            <p className="muted desk-lead__sub measure">
              Create a Deck, then add source material when you are ready to build review cards.
            </p>
            <form
              className="deck-create"
              onSubmit={(event) => {
                event.preventDefault();
                void createDeck();
              }}
            >
              <label htmlFor="deck-name">Deck name</label>
              <div className="deck-create__row">
                <input
                  id="deck-name"
                  value={deckName}
                  onChange={(event) => setDeckName(event.target.value)}
                  placeholder="Bayes revision"
                />
                <button type="submit" className="btn btn--accent" disabled={pending}>
                  <Icon name="source" size={18} />
                  Create Deck
                </button>
              </div>
            </form>
          </>
        )}
        {error && <p className="authoring-error" role="alert">{error}</p>}
      </section>

      {queues.length > 0 && (
        <section className="desk-queues" aria-labelledby="desk-queues-title">
          <div className="desk-queues__head">
            <p className="t-label" id="desk-queues-title">{leadQueue ? "Other Decks" : "Your Decks"}</p>
            <form
              className="deck-create deck-create--compact"
              onSubmit={(event) => {
                event.preventDefault();
                void createDeck();
              }}
            >
              <label htmlFor="deck-name-compact">Deck name</label>
              <input
                id="deck-name-compact"
                value={deckName}
                onChange={(event) => setDeckName(event.target.value)}
                placeholder="New Deck"
              />
              <button type="submit" className="btn btn--sm" disabled={pending}>Create Deck</button>
            </form>
          </div>
          <ul className="desk-queue-list">
            {queues.map((context) => (
              <QueueRow
                key={context.id}
                context={context}
                actionDeckId={actionDeckId}
                renamingDeckId={renamingDeckId}
                renameName={renameName}
                pending={pending}
                onStartReview={onStartReview}
                onOpenDeck={onOpenDeck}
                onOpenActions={setActionDeckId}
                onStartRename={(deck) => {
                  setActionDeckId(null);
                  setRenamingDeckId(deck.id);
                  setRenameName(deck.name);
                }}
                onRenameName={setRenameName}
                onSaveRename={(contextId) => void saveRename(contextId)}
                onCancelRename={() => {
                  setRenamingDeckId(null);
                  setRenameName("");
                }}
                onArchive={(deck) => void archiveDeck(deck)}
              />
            ))}
          </ul>
        </section>
      )}

      {dashboard.recent.length > 0 && (
        <section className="desk-recent" aria-labelledby="desk-recent-title">
          <p className="t-label" id="desk-recent-title">Recent learning activity</p>
          <ul className="desk-recent-list">
            {dashboard.recent.map((line) => (
              <li key={line}>
                <span className="desk-dot" aria-hidden="true" />
                <p>{formatRecentActivity(line)}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function formatRecentActivity(line: string): string {
  return line
    .replace(/\bRetrieval Facet\b/g, "Review Card")
    .replace(/\bRetrieval Facets\b/g, "Review Cards")
    .replace(/\bfacet\b/gi, "card")
    .replace(/\bratified\b/gi, "approved")
    .replace(/\bcalibrated\b/gi, "flagged")
    .replace("Learning truth is served by the local API", "Your learning progress is saved locally");
}

function QueueRow({
  context,
  actionDeckId,
  renamingDeckId,
  renameName,
  pending,
  onStartReview,
  onOpenDeck,
  onOpenActions,
  onStartRename,
  onRenameName,
  onSaveRename,
  onCancelRename,
  onArchive
}: {
  readonly context: StudyContextSummary;
  readonly actionDeckId: string | null;
  readonly renamingDeckId: string | null;
  readonly renameName: string;
  readonly pending: boolean;
  readonly onStartReview: (contextId: string) => void;
  readonly onOpenDeck: (contextId: string) => void;
  readonly onOpenActions: (contextId: string | null) => void;
  readonly onStartRename: (context: StudyContextSummary) => void;
  readonly onRenameName: (name: string) => void;
  readonly onSaveRename: (contextId: string) => void;
  readonly onCancelRename: () => void;
  readonly onArchive: (context: StudyContextSummary) => void;
}) {
  const isRenaming = renamingDeckId === context.id;

  if (isRenaming) {
    return (
      <li>
        <form
          className="desk-queue deck-rename"
          onSubmit={(event) => {
            event.preventDefault();
            onSaveRename(context.id);
          }}
        >
          <label htmlFor={`rename-${context.id}`}>Rename Deck</label>
          <input
            id={`rename-${context.id}`}
            value={renameName}
            onChange={(event) => onRenameName(event.target.value)}
          />
          <button type="submit" className="btn btn--sm" disabled={pending}>Save Deck name</button>
          <button type="button" className="btn btn--ghost btn--sm" onClick={onCancelRename}>Cancel</button>
        </form>
      </li>
    );
  }

  if (context.due > 0) {
    return (
      <li>
        <DeckRowShell context={context} actionDeckId={actionDeckId} onOpenActions={onOpenActions} onStartRename={onStartRename} onArchive={onArchive}>
          <button type="button" className="btn btn--sm" onClick={() => onStartReview(context.id)}>
            <Icon name="review" size={16} />
            Study now
          </button>
        </DeckRowShell>
      </li>
    );
  }

  return (
    <li>
      <DeckRowShell context={context} actionDeckId={actionDeckId} onOpenActions={onOpenActions} onStartRename={onStartRename} onArchive={onArchive}>
        <button type="button" className="btn btn--sm" aria-label={`Open ${context.name}`} onClick={() => onOpenDeck(context.id)}>
          <Icon name="source" size={16} />
          Open
        </button>
      </DeckRowShell>
    </li>
  );
}

function DeckRowShell({
  context,
  actionDeckId,
  children,
  onOpenActions,
  onStartRename,
  onArchive
}: {
  readonly context: StudyContextSummary;
  readonly actionDeckId: string | null;
  readonly children: ReactNode;
  readonly onOpenActions: (contextId: string | null) => void;
  readonly onStartRename: (context: StudyContextSummary) => void;
  readonly onArchive: (context: StudyContextSummary) => void;
}) {
  return (
    <div className="desk-queue desk-queue--deck">
      <div className="desk-queue__main">
        <span className="desk-queue__name">{context.name}</span>
        <span className="desk-queue__meta" aria-label={`${context.name} summary`}>
          <span>{context.sourceCount} {context.sourceCount === 1 ? "source" : "sources"}</span>
          <span>{context.cardCount} {context.cardCount === 1 ? "card" : "cards"}</span>
          <span>{context.dueCount} due</span>
        </span>
      </div>
      <div className="deck-actions">
        {children}
        <button
          type="button"
          className="btn btn--ghost btn--sm"
          aria-label={`Deck actions for ${context.name}`}
          aria-haspopup="menu"
          aria-expanded={actionDeckId === context.id}
          onClick={() => onOpenActions(actionDeckId === context.id ? null : context.id)}
        >
          <Icon name="more" size={18} />
        </button>
        {actionDeckId === context.id && (
          <div className="deck-menu" role="menu">
            <button type="button" role="menuitem" onClick={() => onStartRename(context)}>Rename</button>
            <button type="button" role="menuitem" onClick={() => onArchive(context)}>Archive</button>
          </div>
        )}
      </div>
    </div>
  );
}
