import { useEffect, useState, type ReactNode } from "react";
import { translate, type InterfaceLocale } from "@synapse/ui-system";
import { toast } from "sonner";
import { Icon } from "../components/Icon";
import type { Dashboard, StudyContextSummary } from "../data/model";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

// The study desk leads with one thing: the queue to pick up next. The lead
// block is the only raised surface and the only ochre lamp (Study now). Other
// queues and the evidence trail sit open on the canvas. Metrics live in
// Insights, not here. (DESIGN.md: Public Reading Room, One Lamp Rule.)
//
// Deck management (create / rename / archive) uses shadcn Dialog + AlertDialog +
// DropdownMenu so the flows are focus-trapped, keyboard-navigable, and themed.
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
  const [createOpen, setCreateOpen] = useState(false);
  const [renamingDeckId, setRenamingDeckId] = useState<string | null>(null);
  const [renameName, setRenameName] = useState("");
  const [archivingDeck, setArchivingDeck] = useState<StudyContextSummary | null>(null);
  const renamingDeck = renamingDeckId ? dashboard.contexts.find((context) => context.id === renamingDeckId) : undefined;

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
      const name = deckName;
      await onCreateDeck({ name, studyLanguage: "en" });
      setDeckName("");
      setCreateOpen(false);
      toast.success(`Deck "${name}" created`);
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "Deck could not be created";
      setError(message);
      toast.error(message);
    } finally {
      setPending(false);
    }
  }

  async function saveRename() {
    if (!renamingDeckId) return;
    setPending(true);
    setError(null);
    try {
      await onRenameDeck(renamingDeckId, renameName);
      setRenamingDeckId(null);
      setRenameName("");
      toast.success("Deck renamed");
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "Deck could not be renamed";
      setError(message);
      toast.error(message);
    } finally {
      setPending(false);
    }
  }

  async function confirmArchive() {
    if (!archivingDeck) return;
    const context = archivingDeck;
    setPending(true);
    setError(null);
    try {
      await onArchiveDeck(context.id);
      toast.success(`Deck "${context.name}" archived`);
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "Deck could not be archived";
      setError(message);
      toast.error(message);
    } finally {
      setArchivingDeck(null);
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
        {error && !createOpen && renamingDeckId === null && <p className="authoring-error" role="alert">{error}</p>}
      </section>

      {queues.length > 0 && (
        <section className="desk-queues" aria-labelledby="desk-queues-title">
          <div className="desk-queues__head">
            <p className="t-label" id="desk-queues-title">{leadQueue ? "Other Decks" : "Your Decks"}</p>
            <button
              type="button"
              className="btn btn--sm"
              onClick={() => {
                setDeckName("");
                setError(null);
                setCreateOpen(true);
              }}
            >
              <Icon name="source" size={16} />
              New Deck
            </button>
          </div>
          <ul className="desk-queue-list">
            {queues.map((context) => (
              <QueueRow
                key={context.id}
                context={context}
                onStartReview={onStartReview}
                onOpenDeck={onOpenDeck}
                onStartRename={(deck) => {
                  setRenamingDeckId(deck.id);
                  setRenameName(deck.name);
                  setError(null);
                }}
                onArchive={(deck) => setArchivingDeck(deck)}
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

      <Dialog
        open={createOpen}
        onOpenChange={(open) => {
          setCreateOpen(open);
          if (!open) {
            setDeckName("");
            setError(null);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New Deck</DialogTitle>
            <DialogDescription>Name your Deck, then add source material when you're ready to build review cards.</DialogDescription>
          </DialogHeader>
          <form
            className="flex flex-col gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              void createDeck();
            }}
          >
            <Label htmlFor="new-deck-name">Deck name</Label>
            <Input
              id="new-deck-name"
              value={deckName}
              onChange={(event) => setDeckName(event.target.value)}
              placeholder="New Deck"
              autoFocus
            />
            {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
            <DialogFooter className="mt-2">
              <DialogClose asChild>
                <Button type="button" variant="outline">Cancel</Button>
              </DialogClose>
              <Button type="submit" disabled={pending || deckName.trim().length === 0}>Create Deck</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={renamingDeckId !== null}
        onOpenChange={(open) => {
          if (!open) {
            setRenamingDeckId(null);
            setRenameName("");
            setError(null);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{renamingDeck ? `Rename "${renamingDeck.name}"` : "Rename your Deck"}</DialogTitle>
            <DialogDescription>Give this Deck a new name. Its sources and cards are unaffected.</DialogDescription>
          </DialogHeader>
          <form
            className="flex flex-col gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              void saveRename();
            }}
          >
            <Label htmlFor="rename-deck-input" className="sr-only">Rename Deck</Label>
            <Input
              id="rename-deck-input"
              value={renameName}
              onChange={(event) => setRenameName(event.target.value)}
              autoFocus
            />
            {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
            <DialogFooter className="mt-2">
              <DialogClose asChild>
                <Button type="button" variant="outline">Cancel</Button>
              </DialogClose>
              <Button type="submit" disabled={pending || renameName.trim().length === 0}>Save Deck name</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={archivingDeck !== null} onOpenChange={(open) => { if (!open) setArchivingDeck(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Archive {archivingDeck?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              The Deck and its cards leave your study desk. You can restore it later from a backup.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => void confirmArchive()}>Archive</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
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
  onStartReview,
  onOpenDeck,
  onStartRename,
  onArchive
}: {
  readonly context: StudyContextSummary;
  readonly onStartReview: (contextId: string) => void;
  readonly onOpenDeck: (contextId: string) => void;
  readonly onStartRename: (context: StudyContextSummary) => void;
  readonly onArchive: (context: StudyContextSummary) => void;
}) {
  return (
    <li>
      <DeckRowShell context={context} onStartRename={onStartRename} onArchive={onArchive}>
        {context.due > 0 ? (
          <button type="button" className="btn btn--sm" onClick={() => onStartReview(context.id)}>
            <Icon name="review" size={16} />
            Study now
          </button>
        ) : (
          <button type="button" className="btn btn--sm" aria-label={`Open ${context.name}`} onClick={() => onOpenDeck(context.id)}>
            <Icon name="source" size={16} />
            Open
          </button>
        )}
      </DeckRowShell>
    </li>
  );
}

function DeckRowShell({
  context,
  children,
  onStartRename,
  onArchive
}: {
  readonly context: StudyContextSummary;
  readonly children: ReactNode;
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
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              aria-label={`Deck actions for ${context.name}`}
            >
              <Icon name="more" size={18} />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {/* Defer one tick: lets the menu finish closing before the dialog
                grabs focus, dodging the Radix menu→dialog focus/pointer race. */}
            <DropdownMenuItem onSelect={() => setTimeout(() => onStartRename(context), 0)}>Rename</DropdownMenuItem>
            <DropdownMenuItem variant="destructive" onSelect={() => setTimeout(() => onArchive(context), 0)}>Archive</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}
