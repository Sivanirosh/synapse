import { describe, expect, it } from "vitest";
import { CHECK_SPINE, COMPLETE_CHECK_GLYPH, generateGeometricBurst } from "../packages/web/src/review/reviewCelebration.ts";

describe("generateGeometricBurst", () => {
  it("returns deterministic geometric clusters with geo-mark cell states", () => {
    const first = generateGeometricBurst(10, 3);
    const second = generateGeometricBurst(10, 3);

    expect(first).toEqual(second);
    expect(first).toHaveLength(10);
    expect(first.every((c) => c.ty < 0)).toBe(true);
    expect(first.every((c) => c.rot % 90 === 0)).toBe(true);
    expect(first.every((c) => c.cells.every((s) => s === "on" || s === "arm" || s === "empty"))).toBe(true);
    expect(first.every((c) => c.cells.some((s) => s === "on"))).toBe(true);
    expect(first.some((c) => c.cols === 2 && c.rows === 3)).toBe(true);
  });

  it("varies patterns when session salt changes", () => {
    const a = generateGeometricBurst(8, 1);
    const b = generateGeometricBurst(8, 9);
    expect(a).not.toEqual(b);
  });
});

describe("COMPLETE_CHECK_GLYPH", () => {
  it("is 10 rows × 13 cols with a 2-cell-wide stroke", () => {
    expect(COMPLETE_CHECK_GLYPH.rows).toBe(10);
    expect(COMPLETE_CHECK_GLYPH.cols).toBe(13);
    expect(COMPLETE_CHECK_GLYPH.cells).toHaveLength(26);
  });

  it("left arm descends (r increases, c increases) to valley at (8,4)", () => {
    const left = CHECK_SPINE.slice(0, 5);
    expect(left[4]).toMatchObject({ r: 8, c: 4 });
    for (let i = 1; i < left.length; i++) {
      expect(left[i]!.r).toBe(left[i - 1]!.r + 1);
      expect(left[i]!.c).toBe(left[i - 1]!.c + 1);
    }
  });

  it("right arm ascends (r decreases, c increases) from valley to tip at (0,12)", () => {
    const right = CHECK_SPINE.slice(4);
    expect(right[0]).toMatchObject({ r: 8, c: 4 });
    expect(right[right.length - 1]).toMatchObject({ r: 0, c: 12 });
    for (let i = 1; i < right.length; i++) {
      expect(right[i]!.r).toBe(right[i - 1]!.r - 1);
      expect(right[i]!.c).toBe(right[i - 1]!.c + 1);
    }
  });

  it("adds a parallel width row below each spine cell", () => {
    for (const spine of CHECK_SPINE) {
      expect(COMPLETE_CHECK_GLYPH.cells.some((c) => c.r === spine.r + 1 && c.c === spine.c)).toBe(true);
    }
  });
});
