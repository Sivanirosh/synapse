import { describe, expect, it } from "vitest";
import {
  buildDeckMetaLine,
  duePressureCells,
  duePressurePct,
  formatDueLabel,
  formatGlyphCells,
  formatPromptFormat,
  isCardDue,
  retentionPct,
} from "../packages/web/src/screens/decksUtils.ts";

describe("decksUtils", () => {
  describe("isCardDue", () => {
    it("is due when the timestamp is at or before now", () => {
      const now = Date.parse("2026-06-01T12:00:00Z");
      expect(isCardDue("2026-06-01T11:59:00Z", now)).toBe(true);
      expect(isCardDue("2026-06-02T12:00:00Z", now)).toBe(false);
    });

    it("is not due for an unparseable timestamp", () => {
      expect(isCardDue("not-a-date")).toBe(false);
    });
  });

  describe("formatPromptFormat", () => {
    it("title-cases each format", () => {
      expect(formatPromptFormat("recall")).toBe("Recall");
      expect(formatPromptFormat("cloze")).toBe("Cloze");
      expect(formatPromptFormat("choice")).toBe("Choice");
    });
  });

  describe("duePressurePct", () => {
    it("rounds due/card to a percentage", () => {
      expect(duePressurePct(3, 19)).toBe(16);
      expect(duePressurePct(5, 48)).toBe(10);
    });

    it("is 0 for an empty deck", () => {
      expect(duePressurePct(0, 0)).toBe(0);
    });
  });

  describe("duePressureCells", () => {
    it("fills round(due/card*100) across 5 cells with partial math", () => {
      // 16% over 5 cells (20% each) → 0 full cells + one partial at 0.8.
      const cells = duePressureCells(3, 19);
      expect(cells).toHaveLength(5);
      expect(cells[0]).toEqual({ state: "partial", fraction: 0.8 });
      expect(cells[1]).toEqual({ state: "empty" });
    });

    it("is all empty for a deck with nothing due", () => {
      expect(duePressureCells(0, 30).every((c) => c.state === "empty")).toBe(true);
    });
  });

  describe("formatGlyphCells", () => {
    it("returns a distinct 4-cell pattern per format", () => {
      const recall = formatGlyphCells("recall");
      const cloze = formatGlyphCells("cloze");
      const choice = formatGlyphCells("choice");
      expect(recall).toHaveLength(4);
      expect(recall).not.toEqual(cloze);
      expect(cloze).not.toEqual(choice);
      expect(recall).not.toEqual(choice);
    });
  });

  describe("buildDeckMetaLine", () => {
    it("includes retention when present", () => {
      expect(buildDeckMetaLine({ cardCount: 19, dueCount: 3, retention: 0.87 })).toBe(
        "19 cards · 3 due · 87% retention"
      );
    });

    it("omits retention when zero or missing", () => {
      expect(buildDeckMetaLine({ cardCount: 1, dueCount: 0, retention: 0 })).toBe("1 card · 0 due");
      expect(buildDeckMetaLine({ cardCount: 4, dueCount: 2 })).toBe("4 cards · 2 due");
    });
  });

  describe("retentionPct", () => {
    it("converts a 0-1 rate to an integer percentage", () => {
      expect(retentionPct(0.86)).toBe(86);
    });
    it("is null for zero or missing", () => {
      expect(retentionPct(0)).toBeNull();
      expect(retentionPct(undefined)).toBeNull();
    });
  });

  describe("formatDueLabel", () => {
    const now = Date.parse("2026-06-01T12:00:00Z");
    it("labels due/overdue cards Today", () => {
      expect(formatDueLabel("2026-06-01T09:00:00Z", now)).toEqual({ label: "Today", isDue: true });
    });
    it("labels tomorrow", () => {
      expect(formatDueLabel("2026-06-02T09:00:00Z", now)).toEqual({ label: "Tomorrow", isDue: false });
    });
    it("uses a short date further out", () => {
      const result = formatDueLabel("2026-06-10T09:00:00Z", now);
      expect(result.isDue).toBe(false);
      expect(result.label).not.toBe("Today");
      expect(result.label).not.toBe("Tomorrow");
    });
  });
});
