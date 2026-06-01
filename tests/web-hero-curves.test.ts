import { describe, expect, it } from "vitest";
import {
  HERO_CURVES,
  pickCurve,
  rasterizeCurve,
  type HeroCurve,
} from "../packages/web/src/screens/heroCurves.ts";

describe("heroCurves", () => {
  describe("HERO_CURVES", () => {
    it("registers the famous plane curves with unique ids", () => {
      expect(HERO_CURVES.length).toBeGreaterThanOrEqual(12);
      const ids = new Set(HERO_CURVES.map((c) => c.id));
      expect(ids.size).toBe(HERO_CURVES.length);
    });
  });

  describe("rasterizeCurve", () => {
    it("maps every registered curve to at least 2 pixels", () => {
      for (const curve of HERO_CURVES) {
        const raster = rasterizeCurve(curve);
        expect(raster.pixels.length, curve.id).toBeGreaterThanOrEqual(2);
        expect(raster.order.length).toBe(raster.pixels.length);
      }
    });

    it("never emits a pixel outside the grid", () => {
      const size = 21;
      for (const curve of HERO_CURVES) {
        for (const px of rasterizeCurve(curve, { size }).pixels) {
          expect(px.c, curve.id).toBeGreaterThanOrEqual(0);
          expect(px.r, curve.id).toBeGreaterThanOrEqual(0);
          expect(px.c, curve.id).toBeLessThan(size);
          expect(px.r, curve.id).toBeLessThan(size);
        }
      }
    });

    it("skips non-finite samples instead of emitting them", () => {
      const naughty: HeroCurve = {
        id: "naughty",
        name: "Naughty",
        // Half the domain is invalid (NaN), the rest is a clean diagonal.
        fn: (u) => (u < 0.5 ? { x: NaN, y: NaN } : { x: u, y: u }),
      };
      const raster = rasterizeCurve(naughty);
      expect(raster.pixels.length).toBeGreaterThanOrEqual(2);
      for (const px of raster.pixels) {
        expect(Number.isFinite(px.c)).toBe(true);
        expect(Number.isFinite(px.r)).toBe(true);
      }
    });

    it("is deterministic for a given curve and size", () => {
      const curve = HERO_CURVES[0];
      const a = rasterizeCurve(curve, { size: 21 });
      const b = rasterizeCurve(curve, { size: 21 });
      expect(a.order).toEqual(b.order);
    });
  });

  describe("pickCurve", () => {
    it("selects across the whole array from the rng", () => {
      expect(pickCurve(() => 0)).toBe(HERO_CURVES[0]);
      expect(pickCurve(() => 0.999999)).toBe(HERO_CURVES[HERO_CURVES.length - 1]);
    });
  });
});
