// Pure utility functions for InsightsScreen (SYN-049).
// No side effects, no imports from domain/adapters — safe to unit test.

export type CellFill =
  | { readonly state: "full" }
  | { readonly state: "partial"; readonly fraction: number }
  | { readonly state: "empty" };

/**
 * Classify a 1-indexed cell position against a percentage value.
 * Strip has `STRIP_CELLS` cells; each cell covers `100 / STRIP_CELLS` percent.
 *   k  = floor(pct / cellPct)            → number of fully filled cells
 *   rem = pct - k * cellPct              → leftover percent within next cell
 * Cell i (1-indexed):
 *   i <= k          → full
 *   i === k+1, rem>0 → partial at rem/cellPct
 *   else            → empty
 */
export function classifyCell(
  cellIndex: number,
  pct: number,
  stripCells = 20
): CellFill {
  const cellPct = 100 / stripCells;
  const k = Math.floor(pct / cellPct);
  const rem = pct - k * cellPct;
  if (cellIndex <= k) return { state: "full" };
  if (rem > 0.001 && cellIndex === k + 1)
    return { state: "partial", fraction: rem / cellPct };
  return { state: "empty" };
}

/**
 * Mean mastery across all concepts, rounded to nearest integer (0–100).
 * Returns 0 when concepts is empty or all scores are null.
 */
export function computeOverallMastery(
  concepts: readonly { readonly masteryScore: number | null }[]
): number {
  const valid = concepts.filter((c): c is { masteryScore: number } =>
    c.masteryScore !== null
  );
  if (!valid.length) return 0;
  const mean = valid.reduce((s, c) => s + c.masteryScore, 0) / valid.length;
  return Math.round(mean * 100);
}

/**
 * Compose the verdict headline from the number of weak signals.
 */
export function buildVerdictLine(weakCount: number): string {
  if (weakCount === 0) return "Looking good — no weak signals detected.";
  if (weakCount === 1) return "Mostly steady — 1 area needs attention.";
  return `Mostly steady — ${weakCount} areas need attention.`;
}

// 3×3 rank-glyph bit patterns (9 cells, row-major).
// Each pattern has exactly `rank` cells set to 1.
const RANK_GLYPHS: Readonly<Record<number, readonly number[]>> = {
  1: [0, 0, 0,  0, 1, 0,  0, 0, 0], // center dot
  2: [0, 1, 0,  0, 1, 0,  0, 0, 0], // vertical pair
  3: [1, 0, 1,  0, 1, 0,  0, 0, 0], // cross upper arms
  4: [1, 1, 0,  1, 1, 0,  0, 0, 0], // 2×2 corner block
  5: [0, 0, 1,  0, 1, 1,  1, 1, 0], // tick
};

/**
 * Return the 9-cell bit pattern for a given rank (1-indexed).
 * Falls back to sequential fill for ranks > 5.
 */
export function getRankGlyphPattern(rank: number): readonly number[] {
  const n = Math.max(1, Math.min(9, rank));
  return (
    RANK_GLYPHS[n] ??
    Array.from({ length: 9 }, (_, i) => (i < n ? 1 : 0))
  );
}

/**
 * Format a rate (0–1) as a rounded percentage string, e.g. 0.87 → "87%".
 */
export function fmtPct(rate: number): string {
  return `${Math.round(rate * 100)}%`;
}

// ─── Weak-signal severity ────────────────────────────────────────────────────

export type SeverityTier = "critical" | "high" | "moderate";

/**
 * Map a 0–100 severity score onto a tier. Higher score = worse (matches the
 * domain's `signalCounts.critical = severityScore >= 70`).
 */
export function severityTier(score: number): SeverityTier {
  if (score >= 70) return "critical";
  if (score >= 40) return "high";
  return "moderate";
}

export function severityTierLabel(tier: SeverityTier): string {
  if (tier === "critical") return "Critical";
  if (tier === "high") return "High";
  return "Moderate";
}

// ─── Trend glyphs ────────────────────────────────────────────────────────────

export type Trend = "declining" | "stable" | "improving";

export function trendSymbol(trend: Trend): string {
  if (trend === "declining") return "↓";
  if (trend === "improving") return "↑";
  return "→";
}

export function trendLabel(trend: Trend): string {
  if (trend === "declining") return "Declining";
  if (trend === "improving") return "Improving";
  return "Stable";
}

// ─── Rank glyphs (mock 0.8.1: mixed pixel forms, `rank` filled units) ────────

export type RankGlyphKind = "dot" | "strip-h" | "corner" | "block" | "tick";

export type RankGlyphSpec = {
  readonly kind: RankGlyphKind;
  readonly cells: readonly number[];
};

const RANK_GLYPH_SPECS: Readonly<Record<number, RankGlyphSpec>> = {
  1: { kind: "dot", cells: [1] },
  2: { kind: "strip-h", cells: [1, 1] },
  3: { kind: "corner", cells: [1, 1, 1, 0] },
  4: { kind: "block", cells: [1, 1, 1, 1] },
  5: { kind: "tick", cells: [0, 0, 1, 0, 1, 1, 1, 1, 0] }
};

export function getRankGlyphSpec(rank: number): RankGlyphSpec {
  const n = Math.max(1, Math.min(5, rank));
  return RANK_GLYPH_SPECS[n] ?? RANK_GLYPH_SPECS[1];
}

// ─── Memory ratings composition ──────────────────────────────────────────────

export type RatingTier = "again" | "hard" | "good" | "easy";

type RatingsDistribution = {
  readonly again: { readonly count: number; readonly pct: number };
  readonly hard: { readonly count: number; readonly pct: number };
  readonly good: { readonly count: number; readonly pct: number };
  readonly easy: { readonly count: number; readonly pct: number };
};

/**
 * Allocate `cellCount` (default 20) cells across the four rating tiers in
 * proportion to their share, using largest-remainder rounding so the cells
 * always sum to exactly `cellCount`. Produces the single-strip composition
 * from the mock instead of four separate coloured bars.
 */
export function buildRatingsCells(
  ratings: RatingsDistribution,
  cellCount = 20
): readonly RatingTier[] {
  const order: readonly RatingTier[] = ["again", "hard", "good", "easy"];
  const shares = order.map((tier) => ratings[tier].pct / 100);
  const raw = shares.map((s) => s * cellCount);
  const floored = raw.map((v) => Math.floor(v));
  let remaining = cellCount - floored.reduce((sum, v) => sum + v, 0);
  const byRemainder = raw
    .map((v, i) => ({ i, frac: v - Math.floor(v) }))
    .sort((a, b) => b.frac - a.frac);
  const counts = [...floored];
  for (const { i } of byRemainder) {
    if (remaining <= 0) break;
    counts[i] += 1;
    remaining -= 1;
  }
  const cells: RatingTier[] = [];
  order.forEach((tier, i) => {
    for (let n = 0; n < counts[i]; n += 1) cells.push(tier);
  });
  return cells;
}
