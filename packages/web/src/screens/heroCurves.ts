// SYN-052: Home hero curve-glyph module.
//
// A pure, framework-free port of the home mock's parametric curve library
// (samples/home-mock.html, 0.7.0-curve-glyph). Each curve is a famous plane
// curve sampled in u ∈ [0, 1]; rasterizeCurve normalizes the samples into an
// N×N pixel grid using Bresenham segments so the result reads as one connected
// glyph. The screen (SYN-053) picks one curve per mount and renders the pixels
// in `order` so the staggered entrance traces the curve.
//
// This module imports nothing — it is the testable seam for the hero visual.

export type HeroPoint = { readonly x: number; readonly y: number };

export type HeroCurve = {
  readonly id: string;
  readonly name: string;
  readonly fn: (u: number) => HeroPoint;
};

export type HeroPixel = { readonly c: number; readonly r: number };

export type HeroRaster = {
  readonly size: number;
  readonly pixels: readonly HeroPixel[];
  readonly order: readonly string[];
};

export type RasterizeOptions = {
  readonly size?: number;
  readonly steps?: number;
  readonly stroke?: number;
};

const TAU = Math.PI * 2;

// Defaults mirror the mock so the production glyph matches the approved design.
const DEFAULT_SIZE = 21;
const DEFAULT_STEPS = 480;
const DEFAULT_STROKE = 1;
const PADDING = 2;

export const HERO_CURVES: readonly HeroCurve[] = [
  {
    id: "cardioid",
    name: "Cardioid",
    fn: (u) => {
      const t = u * TAU;
      const r = 1 + Math.cos(t);
      return { x: r * Math.cos(t), y: r * Math.sin(t) };
    },
  },
  {
    id: "trifolium",
    name: "Trifolium",
    fn: (u) => {
      const t = u * TAU;
      const r = Math.cos(3 * t);
      return { x: r * Math.cos(t), y: r * Math.sin(t) };
    },
  },
  {
    id: "limacon",
    name: "Limaçon",
    fn: (u) => {
      const t = u * TAU;
      const r = 1 + 0.45 * Math.cos(t);
      return { x: r * Math.cos(t), y: r * Math.sin(t) };
    },
  },
  {
    id: "trisectrix",
    name: "Limaçon trisectrix",
    fn: (u) => {
      const t = -Math.PI + 0.08 + u * (TAU - 0.16);
      const c = Math.cos(t / 3);
      const s = Math.sin(t / 3);
      return { x: c * c, y: s * c * 0.95 };
    },
  },
  {
    id: "astroid",
    name: "Astroid",
    fn: (u) => {
      const t = u * TAU;
      const c = Math.cos(t);
      const s = Math.sin(t);
      return { x: c * c * c, y: s * s * s };
    },
  },
  {
    id: "quadrifolium",
    name: "Quadrifolium",
    fn: (u) => {
      const t = u * TAU;
      const r = Math.cos(2 * t);
      return { x: r * Math.cos(t), y: r * Math.sin(t) };
    },
  },
  {
    id: "hypocycloid",
    name: "Hypocycloid",
    fn: (u) => {
      const t = u * TAU;
      const bigR = 4;
      const r = 1;
      const k = (bigR - r) / r;
      return {
        x: (bigR - r) * Math.cos(t) + r * Math.cos(k * t),
        y: (bigR - r) * Math.sin(t) - r * Math.sin(k * t),
      };
    },
  },
  {
    id: "deltoid",
    name: "Deltoid",
    fn: (u) => {
      const t = u * TAU;
      const bigR = 3;
      const r = 1;
      const k = (bigR - r) / r;
      return {
        x: (bigR - r) * Math.cos(t) + r * Math.cos(k * t),
        y: (bigR - r) * Math.sin(t) - r * Math.sin(k * t),
      };
    },
  },
  {
    id: "nephroid",
    name: "Nephroid",
    fn: (u) => {
      const t = u * TAU;
      const r = 1 + 2 * Math.cos(t);
      return { x: r * Math.cos(t), y: r * Math.sin(t) };
    },
  },
  {
    id: "lemniscate",
    name: "Lemniscate of Bernoulli",
    fn: (u) => {
      const t = -Math.PI / 2 + 0.12 + u * (Math.PI - 0.24);
      const c = Math.cos(2 * t);
      if (c < 0) return { x: NaN, y: NaN };
      const r = Math.sqrt(c);
      return { x: r * Math.cos(t), y: r * Math.sin(t) };
    },
  },
  {
    id: "rose8",
    name: "Rose (8 petals)",
    fn: (u) => {
      const t = u * TAU;
      const r = Math.cos(4 * t);
      return { x: r * Math.cos(t), y: r * Math.sin(t) };
    },
  },
  {
    id: "lissajous73",
    name: "Lissajous (7:3)",
    fn: (u) => {
      const t = u * TAU;
      return { x: Math.cos(3 * t), y: Math.sin(7 * t) };
    },
  },
];

function stamp(
  map: Map<string, HeroPixel>,
  order: string[],
  x: number,
  y: number,
  stroke: number,
  size: number
): void {
  for (let dy = -stroke; dy <= stroke; dy++) {
    for (let dx = -stroke; dx <= stroke; dx++) {
      if (Math.abs(dx) + Math.abs(dy) > stroke + 1) continue;
      const gx = x + dx;
      const gy = y + dy;
      if (gx < 0 || gy < 0 || gx >= size || gy >= size) continue;
      const key = `${gx},${gy}`;
      if (!map.has(key)) {
        map.set(key, { c: gx, r: gy });
        order.push(key);
      }
    }
  }
}

// Integer line raster (Bresenham) so consecutive samples join into one stroke.
function segment(
  map: Map<string, HeroPixel>,
  order: string[],
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  stroke: number,
  size: number
): void {
  const dx = Math.abs(x1 - x0);
  const dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;
  let x = x0;
  let y = y0;
  for (;;) {
    stamp(map, order, x, y, stroke, size);
    if (x === x1 && y === y1) break;
    const e2 = err * 2;
    if (e2 > -dy) {
      err -= dy;
      x += sx;
    }
    if (e2 < dx) {
      err += dx;
      y += sy;
    }
  }
}

export function rasterizeCurve(curve: HeroCurve, opts: RasterizeOptions = {}): HeroRaster {
  const size = opts.size ?? DEFAULT_SIZE;
  const steps = opts.steps ?? DEFAULT_STEPS;
  const stroke = opts.stroke ?? DEFAULT_STROKE;

  const samples: HeroPoint[] = [];
  for (let i = 0; i <= steps; i++) {
    const p = curve.fn(i / steps);
    if (p && Number.isFinite(p.x) && Number.isFinite(p.y)) samples.push(p);
  }
  if (samples.length < 2) return { size, pixels: [], order: [] };

  let minX = samples[0].x;
  let maxX = samples[0].x;
  let minY = samples[0].y;
  let maxY = samples[0].y;
  for (const p of samples) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }

  const span = Math.max(maxX - minX, maxY - minY, 0.001);
  const scale = (size - 1 - PADDING * 2) / span;
  const midX = (minX + maxX) / 2;
  const midY = (minY + maxY) / 2;
  const origin = (size - 1) / 2;

  const toGrid = (p: HeroPoint): { x: number; y: number } => ({
    x: Math.round(origin + (p.x - midX) * scale),
    // Flip y: curve space is math-positive-up, the grid is row-positive-down.
    y: Math.round(origin - (p.y - midY) * scale),
  });

  const map = new Map<string, HeroPixel>();
  const order: string[] = [];
  let prev = toGrid(samples[0]);
  stamp(map, order, prev.x, prev.y, stroke, size);
  for (let i = 1; i < samples.length; i++) {
    const next = toGrid(samples[i]);
    segment(map, order, prev.x, prev.y, next.x, next.y, stroke, size);
    prev = next;
  }

  return { size, pixels: order.map((key) => map.get(key)!), order };
}

// Total over the array for any rng in [0, 1); defaults to Math.random at runtime.
export function pickCurve(rng: () => number = Math.random): HeroCurve {
  const index = Math.min(HERO_CURVES.length - 1, Math.floor(rng() * HERO_CURVES.length));
  return HERO_CURVES[index];
}
