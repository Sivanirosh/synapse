import { describe, expect, it } from "vitest";
import type { Dashboard, DeckSummary } from "@synapse/contracts";
import {
  SECONDS_PER_CARD,
  cardsReadyLabel,
  deriveHomeView,
  estimateSessionMinutes,
  greetingFor,
  shouldStartOnEnter,
} from "../packages/web/src/screens/homeUtils.ts";

function deck(overrides: Partial<DeckSummary> & { readonly id: string }): DeckSummary {
  return {
    id: overrides.id,
    name: overrides.name ?? overrides.id,
    mode: "flashcards",
    studyLanguage: "en",
    status: "active",
    sourceCount: 0,
    cardCount: overrides.cardCount ?? 10,
    dueCount: overrides.dueCount ?? overrides.due ?? 0,
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
    due: overrides.due ?? 0,
    ...overrides,
  };
}

function dashboard(contexts: readonly DeckSummary[], primaryContextId?: string): Dashboard {
  const dueTotal = contexts.reduce((sum, c) => sum + c.due, 0);
  return {
    dueTotal,
    primaryContextId: primaryContextId ?? contexts[0]?.id ?? "",
    stats: [],
    contexts,
    decks: contexts,
    recent: [],
  };
}

describe("homeUtils", () => {
  describe("deriveHomeView", () => {
    it("is first-run when there are no decks", () => {
      const view = deriveHomeView(dashboard([]));
      expect(view.state).toBe("first-run");
      expect(view.leadQueue).toBeNull();
      expect(view.dueElsewhere).toEqual([]);
      expect(view.reviewDecks).toEqual([]);
    });

    it("is caught-up when decks exist but nothing is due", () => {
      const view = deriveHomeView(dashboard([deck({ id: "a", due: 0 }), deck({ id: "b", due: 0 })]));
      expect(view.state).toBe("caught");
      expect(view.leadQueue).toBeNull();
      expect(view.reviewDecks).toEqual([]);
      expect(view.totalDue).toBe(0);
    });

    it("is single when exactly one deck is due", () => {
      const view = deriveHomeView(dashboard([deck({ id: "a", due: 3 }), deck({ id: "b", due: 0 })], "a"));
      expect(view.state).toBe("single");
      expect(view.leadQueue?.id).toBe("a");
      expect(view.dueElsewhere).toEqual([]);
      expect(view.reviewDecks.map((d) => d.id)).toEqual(["a"]);
      expect(view.totalDue).toBe(3);
    });

    it("is multi and leads with the primary deck when several are due", () => {
      const view = deriveHomeView(
        dashboard([deck({ id: "a", due: 3 }), deck({ id: "b", due: 5 }), deck({ id: "c", due: 0 })], "a")
      );
      expect(view.state).toBe("multi");
      expect(view.leadQueue?.id).toBe("a");
      expect(view.totalDue).toBe(8);
      // Due elsewhere lists ONLY the other due deck — never the lead, never the not-due deck.
      expect(view.dueElsewhere.map((d) => d.id)).toEqual(["b"]);
      expect(view.reviewDecks.map((d) => d.id)).toEqual(["b"]);
    });

    it("falls back to the first due deck when the primary deck is not due", () => {
      const view = deriveHomeView(
        dashboard([deck({ id: "a", due: 0 }), deck({ id: "b", due: 5 }), deck({ id: "c", due: 2 })], "a")
      );
      expect(view.state).toBe("multi");
      expect(view.leadQueue?.id).toBe("b");
      expect(view.dueElsewhere.map((d) => d.id)).toEqual(["c"]);
      expect(view.reviewDecks.map((d) => d.id)).toEqual(["c"]);
    });
  });

  describe("estimateSessionMinutes", () => {
    it("uses a documented ~90s/card constant rounded to whole minutes", () => {
      expect(SECONDS_PER_CARD).toBe(90);
      expect(estimateSessionMinutes(3)).toBe(5); // 4.5 → 5
      expect(estimateSessionMinutes(8)).toBe(12); // 12.0 → 12
    });

    it("is 0 when nothing is due", () => {
      expect(estimateSessionMinutes(0)).toBe(0);
    });
  });

  describe("cardsReadyLabel", () => {
    it("pluralizes the ready count", () => {
      expect(cardsReadyLabel(1)).toBe("1 card ready");
      expect(cardsReadyLabel(8)).toBe("8 cards ready");
    });
  });

  describe("greetingFor", () => {
    it("greets by local time of day", () => {
      const at = (h: number) => new Date(2026, 0, 1, h, 0, 0);
      expect(greetingFor(at(8))).toBe("Good morning");
      expect(greetingFor(at(14))).toBe("Good afternoon");
      expect(greetingFor(at(21))).toBe("Good evening");
    });
  });

  describe("shouldStartOnEnter", () => {
    it("starts on a bare Enter with no control focused", () => {
      expect(shouldStartOnEnter({ key: "Enter", activeTag: null })).toBe(true);
    });

    it("does not start when a field or control owns focus", () => {
      expect(shouldStartOnEnter({ key: "Enter", activeTag: "INPUT" })).toBe(false);
      expect(shouldStartOnEnter({ key: "Enter", activeTag: "BUTTON" })).toBe(false);
      expect(shouldStartOnEnter({ key: "Enter", activeTag: "DIV", isContentEditable: true })).toBe(false);
    });

    it("ignores non-Enter keys and modifier combinations", () => {
      expect(shouldStartOnEnter({ key: "a", activeTag: null })).toBe(false);
      expect(shouldStartOnEnter({ key: "Enter", activeTag: null, metaKey: true })).toBe(false);
      expect(shouldStartOnEnter({ key: "Enter", activeTag: null, ctrlKey: true })).toBe(false);
    });
  });
});
