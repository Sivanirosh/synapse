// Session-complete celebration — geometric burst clusters (geo-mark vocabulary),
// not confetti. Each particle is a small random 2×2 or 2×3 pixel pattern.

export type PixelGlyphCell = {
  readonly r: number;
  readonly c: number;
  readonly order: number;
};

/** Centerline — short left arm + long right arm meeting at (8,4). */
const CHECK_SPINE = [
  { r: 4, c: 0, order: 0 },
  { r: 5, c: 1, order: 1 },
  { r: 6, c: 2, order: 2 },
  { r: 7, c: 3, order: 3 },
  { r: 8, c: 4, order: 4 },
  { r: 7, c: 5, order: 5 },
  { r: 6, c: 6, order: 6 },
  { r: 5, c: 7, order: 7 },
  { r: 4, c: 8, order: 8 },
  { r: 3, c: 9, order: 9 },
  { r: 2, c: 10, order: 10 },
  { r: 1, c: 11, order: 11 },
  { r: 0, c: 12, order: 12 }
] as const satisfies readonly PixelGlyphCell[];

function boldenSpine(
  spine: readonly PixelGlyphCell[],
  offset: { readonly dr: number; readonly dc: number }
): readonly PixelGlyphCell[] {
  const byKey = new Map<string, PixelGlyphCell>();
  for (const cell of spine) {
    for (const candidate of [
      cell,
      { r: cell.r + offset.dr, c: cell.c + offset.dc, order: cell.order }
    ]) {
      byKey.set(`${candidate.r}-${candidate.c}`, candidate);
    }
  }
  return [...byKey.values()];
}

/** 10×13 raster — 2-cell-wide ✓ (spine + parallel width row). */
export const COMPLETE_CHECK_GLYPH = {
  rows: 10,
  cols: 13,
  cells: boldenSpine(CHECK_SPINE, { dr: 1, dc: 0 })
} as const;

export { CHECK_SPINE };

export type GeoCellState = "on" | "arm" | "empty";

export type GeometricBurstCluster = {
  readonly tx: number;
  readonly ty: number;
  readonly rot: number;
  readonly cols: number;
  readonly rows: number;
  readonly cells: readonly GeoCellState[];
  readonly delay: number;
  readonly dur: number;
};

/** 2×2 corner / bracket / diagonal glyphs */
const PATTERNS_2X2: readonly (readonly GeoCellState[])[] = [
  ["on", "arm", "empty", "arm"],
  ["on", "empty", "empty", "on"],
  ["arm", "on", "on", "arm"],
  ["on", "on", "empty", "empty"],
  ["empty", "on", "on", "empty"],
  ["on", "arm", "arm", "empty"],
  ["empty", "arm", "on", "on"]
];

/** 2×3 tick / rail fragments (insights geo-mark language) */
const PATTERNS_2X3: readonly (readonly GeoCellState[])[] = [
  ["on", "arm", "arm", "empty", "empty", "arm"],
  ["arm", "on", "arm", "arm", "empty", "on"],
  ["empty", "on", "arm", "on", "arm", "empty"],
  ["on", "empty", "arm", "arm", "on", "empty"],
  ["arm", "arm", "on", "empty", "on", "arm"]
];

function pseudoRandom(index: number, salt: number): number {
  const x = Math.sin(index * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function pickPattern(index: number, sessionSalt: number): { readonly cols: number; readonly rows: number; readonly cells: readonly GeoCellState[] } {
  const useTick = pseudoRandom(index, sessionSalt + 1.3) > 0.42;
  if (useTick) {
    const template = PATTERNS_2X3[Math.floor(pseudoRandom(index, sessionSalt + 5.7) * PATTERNS_2X3.length)]!;
    return { cols: 2, rows: 3, cells: template };
  }
  const template = PATTERNS_2X2[Math.floor(pseudoRandom(index, sessionSalt + 9.1) * PATTERNS_2X2.length)]!;
  return { cols: 2, rows: 2, cells: template };
}

/** Dual-wave burst — upper semicircle (180°) of random geometric mini-glyphs. */
export function generateGeometricBurst(count = 22, sessionSalt = 0): readonly GeometricBurstCluster[] {
  return Array.from({ length: count }, (_, i) => {
    const wave = i % 2;
    const lane = Math.floor(i / 2);
    const r1 = pseudoRandom(lane, wave + sessionSalt + 1.7);
    const r2 = pseudoRandom(lane, wave + sessionSalt + 4.2);
    const r3 = pseudoRandom(lane, wave + sessionSalt + 9.4);

    // Full upper semicircle: left (−π) through top (−π/2) to right (0).
    const angle = -Math.PI + r1 * Math.PI;
    const dist = 56 + r2 * (wave === 0 ? 152 : 124);
    const tx = Math.cos(angle) * dist * (0.92 + r3 * 0.22);
    const ty = Math.sin(angle) * dist - (10 + r2 * 18);

    const pattern = pickPattern(lane + wave * 13, sessionSalt);
    const rot = Math.floor(pseudoRandom(lane, wave + sessionSalt + 6.1) * 4) * 90;

    return {
      tx: Math.round(tx),
      ty: Math.round(ty),
      rot,
      cols: pattern.cols,
      rows: pattern.rows,
      cells: pattern.cells,
      delay: wave * 150 + Math.floor(r3 * 95),
      dur: 1240 + Math.floor(r1 * 560)
    };
  });
}

/** @deprecated Use generateGeometricBurst — kept for test migration. */
export function generatePixelConfetti(count = 22, sessionSalt = 0): readonly GeometricBurstCluster[] {
  return generateGeometricBurst(count, sessionSalt);
}

export type PixelConfettiPiece = GeometricBurstCluster;
