# SYN-052 — Home hero visual system + curve-glyph module

Back-reference: `roadmap/00-matrix.md` row "Home must adopt the approved
session-launcher mock's pixel identity and motion, reusing the Insights pixel
language" (Slice ID **SYN-052**).

Source of truth for the visuals: `samples/home-mock.html` (version
`0.7.0-curve-glyph`).

## Status

`ready` — no open question blocks implementation; dependencies (Insights pixel
tokens) already exist in `packages/web/src/styles.css`.

## Scope

Deliver the reusable foundation the new Home screen renders against, end to end:

1. **Pixel/hatch hero CSS** ported from the mock into `styles.css`, reusing the
   existing shared `--syn-*` / `--pixel-*` / `--hatch-*` tokens introduced for
   Insights (SYN-049): `.hero`, `.hero__body`, `.hero__grid`, `.hero__copy`,
   `.hero__greeting`, `.hero__verdict`, `.hero__subtitle`, `.hero__meta-row`,
   `.session-strip` + `.session-strip__cell`, `.hero__viz`, `.hero-mark` +
   `.hero-mark__pixel`, `.hero__divider`, `.hero__foot`, `.btn-study`,
   `.btn-secondary`, `.hero__hint`, `.due-zone` + `.due-list` + `.due-row` +
   `.btn-row`. `.geo-mark` is already in `styles.css` (Insights) and is reused,
   not duplicated.
2. **Animation**: staggered `hero-enter` entrance (opacity + translateY + blur,
   `--enter-i` delays), `is-ready`/`is-swapping` replay hooks, hero-mark pixel
   pop along the curve trace order (`--cell-i`), and a
   `@media (prefers-reduced-motion: reduce)` fallback that disables transforms
   and transitions.
3. **`heroCurves` module** at `packages/web/src/screens/heroCurves.ts`: a pure,
   framework-free TypeScript port of the mock's parametric curve library and
   rasterizer. Public surface:
   - `HERO_CURVES: readonly HeroCurve[]` where
     `HeroCurve = { id: string; name: string; fn: (u: number) => { x: number; y: number } }`.
   - `rasterizeCurve(curve: HeroCurve, opts?: { size?: number; steps?: number; stroke?: number }): { size: number; pixels: { c: number; r: number }[]; order: string[] }`.
   - `pickCurve(rng?: () => number): HeroCurve` for deterministic selection in
     tests and random selection at runtime.
   The 12 curves from the mock are ported verbatim: cardioid, trifolium,
   limaçon, limaçon trisectrix, astroid, quadrifolium, hypocycloid, deltoid,
   nephroid, lemniscate of Bernoulli, rose (8 petals), Lissajous (7:3).

## Out of scope

- Consuming the module in the screen — that is **SYN-053**.
- The dev-only preview-state toggle and curve-name footnote from the mock
  footer — excluded from production (see Explicit Deferrals).
- Any `Dashboard`/contract change — none required (see Data model changes).
- Localization of any copy — deferred to SYN-046 / SYN-048.

## Data model changes

None. This slice adds presentation CSS and a pure client module only. No
contract, route, persistence, or fixture change.

## API changes

None.

## UI states

This slice ships CSS + a module, not a screen, but the classes it defines must
support every state the consuming screen (SYN-053) will render:

- **Populated mark**: `.hero-mark` with rasterized pixels visible after
  `.hero.is-ready`.
- **Reduced motion**: all hero pixels/`hero-enter` elements visible with no
  transform when `prefers-reduced-motion: reduce`.
- **Light and night**: every class resolves color only from `--syn-*` /
  `--pixel-*` tokens; no hard-coded light-only colors.
- **Degenerate curve**: if a curve rasterizes to `< 2` pixels, `rasterizeCurve`
  returns an empty `pixels`/`order` (consumer renders nothing rather than
  throwing).

## Migration / backward-compatibility behavior

No migration. New CSS classes are additive; the existing `.desk*` classes used
by the current Home remain until SYN-053 removes their usage. No class rename
collides with Insights/Decks (`.hero-mark` is Home-specific; `.geo-mark` is
shared and unchanged).

## Permissions model

Not applicable — no API surface, no learner data.

## Test plan

Unit (`tests/web-hero-curves.test.ts`, real module, no fakes):

1. Every entry in `HERO_CURVES` rasterizes to `≥ 2` pixels at the default size.
2. `rasterizeCurve` never emits a pixel outside `[0, size)` on either axis.
3. Non-finite samples (e.g. lemniscate's invalid-domain `NaN` branch) are
   skipped, not emitted.
4. `rasterizeCurve(curve)` is deterministic: two calls for the same curve+size
   produce identical `order`.
5. `pickCurve(() => 0)` returns the first curve and `pickCurve(() => 0.999...)`
   returns the last — selection is total over the array.

CSS / boundary:

6. Reduced-motion smoke: assert the `@media (prefers-reduced-motion: reduce)`
   block sets `transition: none` for `.hero-mark__pixel` (string/snapshot check
   or jsdom computed-style check).
7. Frontend boundary test (`pnpm check:boundaries`) still passes —
   `heroCurves.ts` imports nothing outside the web package.

### Workflow acceptance test

```text
1. A consumer mounts a container and calls rasterizeCurve(pickCurve(seededRng)).
2. The module returns { size, pixels, order } with pixels.length >= 2 and order.length === pixels.length.
3. The consumer requests the same curve again with the same size.
4. Edge condition: the chosen curve is the lemniscate, whose parameterization yields NaN over part of its domain.
5. The module skips every NaN sample and still returns a non-empty, in-bounds pixel set.
6. Invariant: for the same (curve, size), both rasterizations return byte-identical `order` arrays — rendering is reproducible and never depends on hidden global state.
```

## Acceptance criteria (from matrix)

- `rasterizeCurve` maps every registered curve into the grid with ≥2 connected
  pixels, rejects non-finite samples, and is deterministic for a given
  curve+size.
- Hero/strip/mark classes render in light and night from existing tokens.
- `prefers-reduced-motion` disables transforms.
- Frontend imports only contracts/ui-system/data modules.

## Definition of Done

- [ ] Data model changes applied/migrated, or explicitly not needed. (Not needed.)
- [ ] API endpoints implemented with contracts, or explicitly not needed. (Not needed.)
- [ ] All named UI states implemented: populated mark, reduced motion, light, night, degenerate curve.
- [ ] Permissions enforced at API layer when applicable. (Not applicable.)
- [ ] Migration / backward-compatibility verified (additive CSS, no rename collision).
- [ ] Unit tests pass (`tests/web-hero-curves.test.ts`).
- [ ] Workflow acceptance test passes.
- [ ] Docs updated: this workpackage + matrix row; `samples/home-mock.WRITER.md` notes the production module path.
- [ ] Invariants checked: rasterization determinism; no out-of-bounds pixels; no import-boundary violation (`pnpm check`).

## Open questions

- None blocking. Default grid size mirrors the mock (`size = 21`, `stroke = 1`,
  `steps = 480`); these become `rasterizeCurve` options so SYN-053 can tune
  without editing the module.
