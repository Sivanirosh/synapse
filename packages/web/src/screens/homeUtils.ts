// Pure derivation for the Home Session Launcher (SYN-053 — home-mock port).
// No side effects, no DOM, no domain/adapters imports — safe to unit test and
// boundary-clean. HomeScreen.tsx is a thin renderer over `deriveHomeView`.

import type { Dashboard, DeckSummary } from "@synapse/contracts";

/**
 * Session-length heuristic. The mock whispers "~90 sec per card"; until the
 * scheduler exposes a real per-deck estimate this single constant drives the
 * "~M min" verdict. Revisit if a measured estimate becomes available.
 */
export const SECONDS_PER_CARD = 90;

export type HomeState = "single" | "multi" | "caught" | "first-run";

export type HomeView = {
  readonly state: HomeState;
  /** The deck `Study now` / `Enter` starts, or null when nothing is due. */
  readonly leadQueue: DeckSummary | null;
  /** Every deck with due > 0, in dashboard order. */
  readonly dueDecks: readonly DeckSummary[];
  /** Due decks excluding the lead — what "Due elsewhere" lists. */
  readonly dueElsewhere: readonly DeckSummary[];
  /** Deck rows shown in the review bar under the hero. Includes the lead for a single due deck. */
  readonly reviewDecks: readonly DeckSummary[];
  readonly totalDue: number;
  readonly sessionMinutes: number;
};

/**
 * Derive the launcher view from the existing Dashboard view-model. No new data:
 * lead = primary deck if it is due, else the first due deck. State is single /
 * multi / caught / first-run by due-deck count (and deck count for first-run).
 */
export function deriveHomeView(dashboard: Dashboard): HomeView {
  const decks = dashboard.contexts;
  const dueDecks = decks.filter((deck) => deck.due > 0);
  const primary = decks.find((deck) => deck.id === dashboard.primaryContextId);
  const leadQueue = primary && primary.due > 0 ? primary : dueDecks[0] ?? null;
  const dueElsewhere = leadQueue ? dueDecks.filter((deck) => deck.id !== leadQueue.id) : [];
  const reviewDecks = dueDecks.length === 1 ? dueDecks : dueElsewhere;
  const totalDue = dueDecks.reduce((sum, deck) => sum + deck.due, 0);

  const state: HomeState =
    decks.length === 0
      ? "first-run"
      : dueDecks.length === 0
        ? "caught"
        : dueDecks.length === 1
          ? "single"
          : "multi";

  return {
    state,
    leadQueue,
    dueDecks,
    dueElsewhere,
    reviewDecks,
    totalDue,
    sessionMinutes: estimateSessionMinutes(totalDue),
  };
}

/** Whole-minute session estimate from due count; 0 when nothing is due. */
export function estimateSessionMinutes(dueCount: number): number {
  if (dueCount <= 0) return 0;
  return Math.max(1, Math.round((dueCount * SECONDS_PER_CARD) / 60));
}

/** Verdict count phrase, e.g. "8 cards ready" / "1 card ready". */
export function cardsReadyLabel(totalDue: number): string {
  return `${totalDue} ${totalDue === 1 ? "card" : "cards"} ready`;
}

/** Time-of-day greeting matching the mock's eyebrow. */
export function greetingFor(date: Date = new Date()): string {
  const hour = date.getHours();
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

export type EnterGuardInput = {
  readonly key: string;
  readonly metaKey?: boolean;
  readonly ctrlKey?: boolean;
  readonly altKey?: boolean;
  readonly shiftKey?: boolean;
  /** `tagName` of the focused element, or null when nothing owns focus. */
  readonly activeTag?: string | null;
  readonly isContentEditable?: boolean;
};

const FOCUS_GUARD_TAGS = new Set(["INPUT", "TEXTAREA", "SELECT", "BUTTON", "A"]);

/**
 * The `Enter`-starts-the-lead-queue accelerator should only fire on a bare
 * Enter while no field or control owns focus (those handle Enter themselves, so
 * we would double-fire) and while no modifier is held.
 */
export function shouldStartOnEnter(input: EnterGuardInput): boolean {
  if (input.key !== "Enter") return false;
  if (input.metaKey || input.ctrlKey || input.altKey || input.shiftKey) return false;
  if (input.isContentEditable) return false;
  if (input.activeTag && FOCUS_GUARD_TAGS.has(input.activeTag)) return false;
  return true;
}
