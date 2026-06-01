// Pure utility functions for DeckLibraryScreen (SYN-051 — decks-mock port).
// No side effects, no imports from domain/adapters — safe to unit test.
// Partial-fill math is shared with the Insights port via `classifyCell`.

import type { PromptFormat, SchedulerCardState } from "@synapse/contracts";
import { classifyCell, type CellFill } from "./insightsUtils";

/** True when the card's next due timestamp is at or before `now`. */
export function isCardDue(due: string, now = Date.now()): boolean {
  const ts = new Date(due).getTime();
  if (Number.isNaN(ts)) return false;
  return ts <= now;
}

/** Display label for a prompt format. */
export function formatPromptFormat(format: PromptFormat): string {
  switch (format) {
    case "recall":
      return "Recall";
    case "cloze":
      return "Cloze";
    case "choice":
      return "Choice";
  }
}

/** Scheduler states are already title-cased in the contract; passthrough. */
export function formatSchedulerState(state: SchedulerCardState): string {
  return state;
}

/**
 * Percentage of a deck's cards that are due, rounded to an integer 0–100.
 * Returns 0 when the deck has no cards.
 */
export function duePressurePct(dueCount: number, cardCount: number): number {
  if (cardCount <= 0) return 0;
  return Math.round((dueCount / cardCount) * 100);
}

/**
 * The 5-cell due-pressure strip for a deck (matches the mock's active-deck
 * strip). Reuses the shared partial-fill classifier so a deck that is, say,
 * 16% due renders the same way as a 16% Insights strip.
 */
export function duePressureCells(dueCount: number, cardCount: number, cells = 5): readonly CellFill[] {
  const pct = duePressurePct(dueCount, cardCount);
  return Array.from({ length: cells }, (_, i) => classifyCell(i + 1, pct, cells));
}

/**
 * 2×2 corner glyph pattern (row-major, 4 cells) keyed by prompt format. Each
 * format gets a visually distinct pattern so the glyph encodes format without
 * relying on colour.
 */
export function formatGlyphCells(format: PromptFormat): readonly (0 | 1)[] {
  switch (format) {
    case "recall":
      return [1, 0, 0, 1]; // diagonal
    case "cloze":
      return [1, 1, 0, 0]; // top row
    case "choice":
      return [1, 0, 1, 0]; // left column
  }
}

/**
 * Compose the deck meta line, e.g. "19 cards · 3 due · 87% retention".
 * Retention is omitted when it is missing or zero (backend may not provide it).
 */
export function buildDeckMetaLine(input: {
  readonly cardCount: number;
  readonly dueCount: number;
  readonly retention?: number;
}): string {
  const parts = [
    `${input.cardCount} ${input.cardCount === 1 ? "card" : "cards"}`,
    `${input.dueCount} due`,
  ];
  const pct = retentionPct(input.retention);
  if (pct != null) parts.push(`${pct}% retention`);
  return parts.join(" · ");
}

/** Retention as an integer percentage, or null when absent/zero. */
export function retentionPct(retention?: number): number | null {
  if (retention == null || retention <= 0) return null;
  // Contract stores retention as a 0–1 rate.
  return Math.round(retention * 100);
}

export type DueLabel = { readonly label: string; readonly isDue: boolean };

/**
 * Human-friendly due label relative to `now`:
 *   - due now / overdue → "Today"
 *   - tomorrow          → "Tomorrow"
 *   - else              → short date ("Jun 5")
 */
export function formatDueLabel(due: string, now = Date.now()): DueLabel {
  const ts = new Date(due).getTime();
  if (Number.isNaN(ts)) return { label: due, isDue: false };
  if (ts <= now) return { label: "Today", isDue: true };

  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);
  const startOfDue = new Date(ts);
  startOfDue.setHours(0, 0, 0, 0);
  const dayMs = 24 * 60 * 60 * 1000;
  const diffDays = Math.round((startOfDue.getTime() - startOfToday.getTime()) / dayMs);
  if (diffDays === 1) return { label: "Tomorrow", isDue: false };
  return {
    label: new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(new Date(ts)),
    isDue: false,
  };
}

/** Short medium date for inspector facts ("May 28, 2026"). */
export function formatDate(value: string): string {
  if (Number.isNaN(new Date(value).getTime())) return value;
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(new Date(value));
}
