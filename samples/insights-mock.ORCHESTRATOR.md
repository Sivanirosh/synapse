# Insights mock — ORCHESTRATOR report (final)

**Final artifact:** `samples/insights-mock.html` (`0.6.0-dashboard-home`)  
**Orchestrator pass date:** 2026-06-01  
**Pipeline role:** WRITER → REVIEWER → VALIDATOR → **ORCHESTRATOR** → INTEGRATOR → QA  
**User bar:** very light · aerial · graphic · professional · 3-second scan

---

## Upstream gates

| Stage | Outcome |
|-------|---------|
| **Reviewer** | **PASS** — all zones PASS, zero P0 |
| **Validator** | **APPROVED 10/10** — strict 0–2 rubric |

---

## Revision cycles

| Cycle | Trigger | Action | Outcome |
|-------|---------|--------|---------|
| 0 | Pass-2 REVISE (v0.3) | Baseline | 7.4/10, multiple P0 FAIL |
| 1 | Full rewrite | v0.4.0-writer-cycle1 | All P0 addressed |
| 2 | KPI density polish | v0.4.0-writer-final | 10/10 validator |

**Total cycles:** 2 (within 5-cycle budget)

---

## Final gate status

### **APPROVED 10/10** — ready for React integration

Open mock: [file:///home/sivanirosh/git_repos/synapse/samples/insights-mock.html](file:///home/sivanirosh/git_repos/synapse/samples/insights-mock.html)

---

## What changed from v0.3 → v0.4

| Area | v0.3 | v0.4 |
|------|------|------|
| **Primary insight** | h1 "How this Deck is going" + muted scan-line | h1 *Mostly steady. 2 areas need attention.* |
| **Metric channel** | Scan-line + KPI strip (duplicate) | KPI strip only — authoritative band |
| **Canvas** | `#fbfbfc` + radial accent wash | Flat `#f7f7f8` (production token) |
| **Needs attention** | Paragraphs, badges, zone desc | Numbered rows, left rule, one scan line each |
| **Learning progress** | Zone desc with Scheduler jargon | Title only; open zone, 3px bars |
| **Demo chrome** | Top dashed bar | Bottom footnote |
| **Empty state** | Comment only | Comment + collapsible preview |

---

## React mapping brief

Target: extract from `PlaceholderScreens.tsx` → `InsightsScreen` + subcomponents.  
Layout: `max-w-[720px]`, `gap-12`, match mock vertical rhythm.

### Component tree

```
InsightsScreen
├── InsightsHeader          (eyebrow, h1 verdict, Review now)
├── InsightsKpiStrip        (4 metrics, hints, dividers at md+)
├── InsightsReviewActivity  (v0.5 — 84-bar sparkline; Phase A empty)
├── InsightsOrnamentsGrid   (v0.5 — sm 2-col; ratings then attention)
│   ├── InsightsMemoryRatings
│   └── InsightsNeedsAttention
├── InsightsLearningProgress (OLM concepts, weakest first)
├── InsightsDiagnostics     (details, rebuild, diag grid, JSON)
└── (no mock footnote in production)
```

### Header (breaking change from v0.3 mapping)

| Mock | React | Notes |
|------|-------|-------|
| `.t-label` Insights · deck | i18n eyebrow | `{deckDisplayName}` |
| `.t-headline` verdict | `<h1>` | **Derived** from statistics — not static section title |
| `.btn--accent` Review now | shadcn `Button` default | When `dueCount > 0` |
| ~~`.scan-line`~~ | **Removed** | Do not port — KPI strip is sole metric scan |

### KPI strip

Props: `InsightsView["statistics"]`.

| KPI | Hint logic (i18n) |
|-----|-------------------|
| Due | `ready now` when `dueCount > 0` |
| Reviews | value only |
| Observed retention | `{remembered}/{total} remembered · steady` when rate ≥ threshold |
| Calibration | `{flagged}/{total} flagged · mostly aligned` when rate low |

CSS: `.kpi-strip` with `border-y`, column `border-l` at md+.

### Needs attention

Render when `weakRetrievalFacets.length > 0`.

```tsx
<section className="zone zone--attention border-l-[3px] border-[var(--syn-border-strong)] pl-4">
  <ol className="attention-list">
    {facets.map((f, i) => (
      <li key={f.id} className="attention-item grid grid-cols-[1.75rem_1fr] …">
        <span className="attention-item__num">{i + 1}</span>
        <div>
          <p className="t-title">{facetTitle}</p>
          <p className="attention-item__scan">{scanLineForReason(f)}</p>
        </div>
      </li>
    ))}
  </ol>
</section>
```

Empty branch:

```tsx
<p className="attention-item__scan">
  {t("insights.attention.empty")}
</p>
```

### Learning progress

Sort `openLearnerModel.concepts` by `masteryScore` ascending.  
3px neutral progress fill. Faint evidence line optional in v1.

### CSS additions (v0.4 delta)

```css
.zone--attention { border-left: 3px solid var(--syn-border-strong); padding-left: 1rem; }
.attention-item { grid-template-columns: 1.75rem 1fr; }
.kpi__hint { font-size: 0.76rem; color: var(--syn-muted); font-weight: 420; }
.progress { height: 3px; }
```

Remove from production port: `.scan-line`, `.zone__desc`, `.badge`, top `.demo-bar`, radial body gradient.

### Contract

`InsightsView` via `dataClient.getInsights(studyContextId)` — `packages/web/src/data/types.ts`.

---

## Integrator checklist

1. Port **h1 verdict** derivation — replace "How this Deck is going" section title.
2. **Do not** implement scan-line — KPI strip + h1 suffice.
3. KPI strip with hints + vertical dividers at md+.
4. Needs attention: left rule, numbering, one scan line; join facet id → display name.
5. Empty needs-attention positive copy when `weakFacets.length === 0`.
6. OLM weakest-first, 3px neutral progress.
7. Diagnostics collapsed, outline rebuild only.
8. Remove mock footnote + empty-state preview from production.
9. Browser QA: 320px wrap, light/night, verdict i18n pluralization.

---

## Pipeline status

WRITER ✓ → REVIEWER ✓ → VALIDATOR ✓ → **ORCHESTRATOR ✓ (APPROVED 10/10)** → INTEGRATOR → QA

---

## Progress bar elevation pass (2026-06-01)

**Artifact:** `samples/insights-mock.html` → `0.4.1-progress-elevation`

Targeted polish on **Learning progress** only — all other zones unchanged (h1 verdict, KPI band, needs attention, flat canvas).

| Before (v0.4) | After (v0.4.1) |
|---------------|----------------|
| 3px neutral ink/muted fill strip | shadcn `Progress` pattern: **8px** (`h-2`), `rounded-full` |
| Track `--syn-sunken` | Track `primary/20` via `--progress-track` (`color-mix` on `--primary`) |
| Muted gray indicator | Indicator `--primary` (`--syn-accent`) — uniform, no RAG gamification |
| Bold ink percentage | Label + pct row: `0.875rem` / `font-weight: 500`, pct `--muted-foreground`, tabular-nums |
| Generic `aria-label` | Concept-named labels (`{concept} — {n} percent mastery`) |
| No motion | Width transition 400ms; disabled under `prefers-reduced-motion` |

**Token bridge:** `--primary`, `--secondary`, `--muted-foreground` aligned with `packages/web/src/tailwind.css`.

**React port note:** use shadcn `<Progress value={masteryPct} />` when component lands; until then replicate `.progress` / `.progress__fill` classes from mock.

**Integrator checklist delta:** item 6 — replace "3px neutral progress" with shadcn Progress (h-2, primary track/indicator).

---

## Editorial mastery pass (2026-06-01)

**Artifact:** `samples/insights-mock.html` → `0.4.2-editorial-mastery`

User rejected v0.4.1 generic shadcn rounded bar (`primary/20` track). Replaced with **Stripe Dashboard / Vercel analytics** editorial pattern — typographic hero + hairline underline.

| Before (v0.4.1) | After (v0.4.2) |
|-----------------|----------------|
| 8px rounded pill bar, pct beside title | **2.5rem hero numeral** + muted `%` suffix |
| Title row + bar | Small-caps caption + monospace rank (`01`–`03`) |
| Generic track fill | **1px hairline** track; accent fill only (One Lamp Rule) |
| Prose evidence line | Monospace micro-label (`6 cards · 9 ratings · 2 flags`) |
| shadcn Progress semantics | `role="progressbar"` on `.mastery-row__track`; visible pct `aria-hidden` |

**Reference:** Stripe large-numeral confidence + Vercel “percentage as hero, bar as whisper” + Linear monospace rank micro-label.

**Concept data (weakest-first):** Réforme et divisions cantonales 42% · Confédération et neutralité 58% · Fondation et mythes fondateurs 71%.

**React port note:** `.mastery-row` stack — caption, hero pct, 1px track; no shadcn `<Progress>` pill.

---

## Graphic mastery pass (2026-06-01)

**Artifact:** `samples/insights-mock.html` → `0.4.3-graphic-mastery`

User feedback on v0.4.2: editorial direction good, but **1px hairline track too thin** — not graphical enough.

| Before (v0.4.2) | After (v0.4.3) |
|-----------------|----------------|
| 1px hairline track | **8px** rounded capsule track (`--mastery-track-h`) |
| Flat border-strong trough | Muted dual-tone trough via `color-mix` on sunken/raised |
| No segment structure | **5-segment** tick grid via `::before` (graphic weight, not RAG) |
| Tight bar spacing (`margin-top: 8px`) | Full-width track with **`margin-top: 16px`** — bar reads as second focal point after hero numeral |
| Night: hairline on border | Night: raised-mix trough + stronger segment ticks for contrast |

**Unchanged:** hero numerals (2.5rem), monospace rank, small-caps caption, ruled list band, accent `#5b5bd6` fill only, `role="progressbar"` on track, flat/no shadows.

**React port note:** replicate `.mastery-row__track` (8px capsule + segment pseudo + fill overlay); keep editorial stack — not shadcn pill beside label.

---

## Pixel mastery pass (2026-06-01)

**Artifact:** `samples/insights-mock.html` → `0.4.4-pixel-mastery`

User feedback on v0.4.3: capsule bar still reads generic SaaS. Replaced smooth rounded track with a **discrete pixel matrix plot** — the visualization is the personality.

| Before (v0.4.3) | After (v0.4.4) |
|-----------------|----------------|
| 8px rounded capsule + 5-segment ticks | **2×10 pixel matrix** (20 cells, 5% each) |
| Continuous width fill overlay | Discrete square cells, filled left-to-right (row-major) |
| Full-width track | Compact **128×28px** grid (`11px` cells, `2px` gap, `3px` frame pad) |
| Pill border-radius on fill | **1px** cell radius max; square retro-game aesthetic |
| CSS-only width transition | Staggered `pixel-pop` on filled cells; `prefers-reduced-motion` safe |

**Pixel grid spec:** 10 cols × 2 rows = 20 pixels · 11×11px cells · 2px gaps · muted trough empty cells · accent `#5b5bd6` on filled only · monospace-framed container · night mode raised-mix trough.

**Fill counts (rounded):** 42% → 8 · 58% → 12 · 71% → 14.

**Unchanged:** hero numerals (2.5rem), monospace rank `01`–`03`, small-caps caption, ruled list band, evidence micro-label, `role="progressbar"` + `aria-valuenow` on `.mastery-row__plot`.

**React port note:** render 20-cell grid from `masteryScore`; map `Math.round(score * 20 / 100)` filled cells — no shadcn `<Progress>` pill or capsule bar.

---

## Pixel gradient pass (2026-06-01)

**Artifact:** `samples/insights-mock.html` → `0.4.5-pixel-gradient`

User feedback on v0.4.4: empty cells faded into trough — gradient not visible. All 20 boxes must read as a lit LED ladder / heatmap strip.

| Before (v0.4.4) | After (v0.4.5) |
|-----------------|----------------|
| Empty cells = muted trough gray (near-invisible) | **Every cell** shows its slot hue at ~28% mix (36% night) + 1px inset border |
| Filled cells = flat `#5b5bd6` | Filled cells = **per-index gradient color** at full opacity |
| No positional color encoding | **Cool→warm indigo ladder:** `#d8d8ea` → `#a8a8ff` → `#5b5bd6` → `#3838a0` |
| Generic empty/filled binary | `data-index="1"`–`20` + `--pixel-color` computed from 4-stop RGB lerp |

**Gradient scheme (full spectrum always visible):** index 1 = cool gray-lavender; mid strip = lavender `#a8a8ff`; index ~15 = Synapse accent `#5b5bd6`; index 20 = deep indigo. Unfilled = same hue family, muted fill + inset border (not transparent). Filled = solid slot color. No R/Y/G gamification.

**A11y:** `role="progressbar"` retained on `.mastery-row__plot`; added `aria-valuetext="{n} percent"`.

**Unchanged:** hero numerals, monospace rank, small-caps caption, ruled list band, evidence micro-label, 2×10 grid geometry, pixel-pop motion.

**React port note:** precompute 20 gradient stops once; apply `--pixel-color` per cell; unfilled `color-mix` ~28% / filled solid — port CSS vars from mock.

---

## Pixel inline metric pass (2026-06-01)

**Artifact:** `samples/insights-mock.html` → `0.4.6-pixel-inline`

User feedback on v0.4.5: hero percentage and 2×10 pixel plot should share one horizontal scan line.

| Before (v0.4.5) | After (v0.4.6) |
|-----------------|----------------|
| Stacked: hero numeral → plot below | **`.mastery-row__metric` flex row:** hero left (~4rem) + plot `flex: 1` beside |
| Separate vertical rhythm | `align-items: center`; gap `16–24px` |

**Layout choice:** numeral **left** (fixed ~4rem), pixel matrix **right** (natural width, plot region flexes). Evidence line stays below.

**Narrow:** ≤420px — hero `3.25rem`, numeral clamp down, pixels `9px` cells (no wrap).

**Unchanged:** gradient ladder, rank/caption, ruled band, night mode, `role="progressbar"` on `.mastery-row__plot`.

**React port note:** wrap hero + pixel grid in one flex metric row; keep pct `aria-hidden` on hero cluster when plot exposes `aria-valuenow` / `aria-valuetext`.

---

## Pixel gradient parametrized pass (2026-06-01)

**Artifact:** `samples/insights-mock.html` → `0.4.7-pixel-gradient-param`

User feedback on v0.4.6: gradient was positional across the full 20-cell strip (index 1→20), not tied to mastery %. Fill edge should land on the hue for that %, not cell 20’s deep indigo.

| Before (v0.4.6) | After (v0.4.7) |
|-----------------|----------------|
| `t = (index−1)/19` for every cell | **Filled:** `t = position / masteryPct` where `position = (index/20)×100` |
| Fill count `round(pct×20/100)` | **Filled class:** `position ≤ masteryPct` (aligned with color math) |
| Unfilled = same slot hue as index ladder | **Unfilled:** `t = position/100` (full-strip ghost preview); CSS ~28% mix unchanged |

**Gradient stops (unchanged):** cool `#d8d8ea` (t=0) → lavender `#a8a8ff` (0.47) → accent `#5b5bd6` (0.74) → deep `#3838a0` (1). Four-stop RGB lerp via `gradientAtT(t)`.

**Example:** 42% row — right edge of fill (~40% position) maps to `t≈0.95` (deep indigo family, not cell-20-only). 71% row — fill reaches `t≈0.99` at 70% position (warmer/deeper than 42% edge). Unfilled cells show 45%…100% strip hues at ghost opacity.

**Unchanged:** inline hero+plot flex, 2×10 / 11px cells, editorial rank/caption, night mode, `role="progressbar"`, no R/Y/G.

**React port note:** pass `masteryPct` into per-cell color fn; filled `t = pos/pct`, ghost `t = pos/100`; reuse `gradientAtT` + CSS `color-mix` for unfilled.

---

## Pixel fill exact pass (2026-06-01)

**Artifact:** `samples/insights-mock.html` → `0.4.8-pixel-fill-exact`

User feedback on v0.4.7: fill used cell-center `position = (index/20)×100` with `position ≤ v` — mathematically wrong. Fill must equal **exactly v%** of strip width with per-cell partial on the boundary.

| Before (v0.4.7) | After (v0.4.8) |
|-----------------|----------------|
| `position = (index/20)×100`; filled if `position ≤ v` | Cell i spans `[(i−1)·5%, i·5%]`; `k = floor(v/5)`, `rem = v mod 5` |
| No partial boundary cell | Full cells 1..k; cell k+1 partial at `rem/5` via `::after width` |
| Fill width ≈ cell-centers ≤ v (off by up to ~2.5%) | `filledWidth = k·5 + rem = v` exactly |
| Gradient t at cell center vs v | Filled: `t = x/v` (mid or partial-fill mid); ghost: `t = x/100` |

**Fill formula:** `k = floor(v/5)` · full = indices 1..k · partial = index k+1 at fraction `(v mod 5)/5` when remainder > 0 · ghost when `(i−1)·5 ≥ v`.

**Verify (in HTML comment):** 42 → 8 full + cell 9 @ 0.4 · 58 → 11 + cell 12 @ 0.6 · 71 → 14 + cell 15 @ 0.2.

**Unchanged:** inline hero+plot flex, all 20 boxes visible, editorial rank/caption/evidence, night mode, `aria-valuenow` / `aria-valuetext`.

**React port note:** classify each cell `{ full | partial | ghost }`; partial cell inner fill width = `(v mod 5)/5`; do not use `round(v×20/100)` or center-point comparison.

---

## Pixel three-lines pass (2026-06-01)

**Artifact:** `samples/insights-mock.html` → `0.4.9-pixel-three-lines`

User feedback on v0.4.8: 2×10 row-major grid caused fill/gradient confusion when reading. Replace with **3 stacked horizontal lines** — each line is its own pixel strip with **identical** fill for that row's mastery value.

| Before (v0.4.8) | After (v0.4.9) |
|-----------------|----------------|
| Single 2×10 matrix (10 cols × 2 rows) | **3× `.mastery-row__line`**, each with one horizontal strip |
| Row-major fill read ambiguous | Same fill replicated on all 3 lines — LED ladder / stacked waveform |
| 10 cols × 2 rows grid | **20 cols × 1 row** per line (`grid-template-columns: repeat(20, …)`) |

**Structure per plot:**

```
.mastery-row__plot (flex column, gap 3px)
  .mastery-row__line × 3
    .mastery-row__pixels (20 cells)
      .mastery-row__pixel × 20
```

**Geometry:** 20 cells per line · 5% each · `--pixel-size: 10px` (8px ≤420px) · `--pixel-gap: 2px` · plot line gap **3px**.

**Fill math (unchanged from v0.4.8, applied per line):** `k = floor(v/5)`, `rem = v mod 5` · full 1..k · partial k+1 at `rem/5` · ghost when `(i−1)·5 ≥ v` · filled `t = x/v`, ghost `t = x/100`.

**Unchanged:** inline hero+plot flex, editorial rank/caption/evidence, night mode, `role="progressbar"`, exact partial boundary cells.

**React port note:** map one `buildPixelStrip(v)` × 3 inside `.mastery-row__plot`; do not use 2×10 row-major indexing.

---

## Pixel dense pass (2026-06-01)

**Artifact:** `samples/insights-mock.html` → `0.4.10-pixel-dense`

User feedback on v0.4.9: strips felt loose — rows and cells should read as one **dense pixel matrix** (high density, nearly touching).

| Before (v0.4.9) | After (v0.4.10) |
|-----------------|-----------------|
| Plot line gap **3px** | **1px** (`.mastery-row__plot`) |
| Cell gap **2px** | **1px** (`--pixel-gap`) |
| Cell **10px** (8px ≤420px) | **9px** (8px ≤420px) |
| Strip frame pad **2px 3px** | **1px** all sides |

**Unchanged:** 3 lines · v0.4.8 fill math per line · gradient by % · inline numeral+plot · editorial rank/caption/evidence · night mode · a11y.

**React port note:** keep `gap: 1px` on plot column and pixel grid; prefer 9px cells at default breakpoint.

---

## Pixel hatch pass (2026-06-01)

**Artifact:** `samples/insights-mock.html` → `0.4.11-pixel-hatch`

User feedback on v0.4.10: filled cells need **editorial hatching** — diagonal texture on top of gradient fill, ghost cells stay muted.

| Before (v0.4.10) | After (v0.4.11) |
|------------------|-----------------|
| Filled = solid `--pixel-color` | Filled = **layered hatch + color** (`background: var(--pixel-hatch), var(--pixel-color)`) |
| Partial `::after` = solid color | Partial fill portion = same hatch overlay |
| Ghost/unfilled = muted preview only | Ghost unchanged — no hatch |

**Hatch technique:** `repeating-linear-gradient(-45deg, …)` on `.mastery-row__pixels` as `--pixel-hatch` — 2px transparent + 1px line, ~3px repeat. Line color: `color-mix(in oklab, var(--syn-ink) 20%, transparent)` light; `#ffffff 16%` night. Applies to `.is-filled` and `.is-partial::after` only.

**Unchanged:** 3 dense lines · 20 cells · v0.4.8 fill math · % gradient · inline numeral · editorial layout.

**React port note:** define `--pixel-hatch` on pixel grid container; stack hatch + `--pixel-color` on filled/partial cells only.

---

## Pixel hatch contrast pass (2026-06-01)

**Artifact:** `samples/insights-mock.html` → `0.4.12-pixel-hatch-contrast`

User feedback on v0.4.11: remove gradient color entirely — hatching only, high binary contrast between filled and empty cells.

| Before (v0.4.11) | After (v0.4.12) |
|------------------|-----------------|
| Per-cell `--pixel-color` from 4-stop RGB lerp | **No gradient** — removed `gradientAtT`, `GRADIENT_STOPS`, `pixelColorForCell` |
| Filled = hatch + cool→indigo hue | Filled = **dark ink + white diagonal hatch** (light) / **light fill + dark hatch** (night) |
| Ghost = muted hue preview at ~28% mix | Ghost = **flat empty trough**, no hatch |
| Low filled/empty contrast | **High contrast** — instant binary read |

**Color tokens (light mode):**

| Role | Value |
|------|-------|
| Empty cell | `#e7e7ec` (`--pixel-empty`) |
| Empty border | `#d6d7de` (`--pixel-empty-border`) |
| Filled base | `#1a1b1f` (`--pixel-filled`, `--syn-ink`) |
| Hatch line | `rgba(255,255,255,0.42)` on filled |
| Strip trough | `#eeeef1` (`--syn-sunken`) |

**Color tokens (night mode):**

| Role | Value |
|------|-------|
| Empty cell | `#16161c` |
| Empty border | `#22222a` |
| Filled base | `#ececf0` |
| Hatch line | `rgba(10,10,13,0.38)` on filled |
| Strip trough | `#08080b` (`--syn-sunken`) |

**Hatch:** single diagonal `-45deg`, 2px transparent + 1px line (~3px repeat). Applies to `.is-filled` and `.is-partial::after` only — partial hatch clipped to fill width.

**Unchanged:** 3 dense lines · 20 cells · v0.4.8 fill math · inline numeral+plot · editorial rank/caption/evidence · `role="progressbar"` · `aria-valuenow` / `aria-valuetext`.

**React port note:** classify cells `{ full | partial | ghost }` only — no per-index color fn. CSS vars on `.mastery-row__pixels` for mode-aware filled/empty tokens; stack `--pixel-hatch` + `--pixel-filled` on filled/partial.

---

## Pixel single row pass (2026-06-01)

**Artifact:** `samples/insights-mock.html` → `0.4.13-pixel-single-row`

User feedback on v0.4.12: mastery plot should be **one row** of pixels, not three stacked lines.

| Before (v0.4.12) | After (v0.4.13) |
|------------------|-----------------|
| 3× `.mastery-row__line` wrappers, column flex on plot | **1×** `.mastery-row__pixels` per progressbar |
| Taller 3-line ladder | Compact single strip beside hero % |

**Unchanged:** 20 cells · v0.4.8 fill math · hatch-only contrast · inline numeral+plot · rank/caption/evidence · night mode · `role="progressbar"`.

---

## Ornaments pass (2026-06-01)

**Artifact:** `samples/insights-mock.html` → `0.5.0-ornaments`

Wireframe ornaments added between KPI band and Learning progress. Demo state populated for Histoire suisse; Phase A empty variants documented in HTML comments + collapsible preview.

### Page flow (v0.5)

| # | Zone | Contract / Phase A |
|---|------|-------------------|
| 1 | Header + h1 verdict + Review now | `statistics` + derived verdict |
| 2 | KPI strip | `statistics` |
| 3 | **Review activity** card | *No API yet* — empty: honest message, no fake axes |
| 4 | **Ornaments grid** (sm 2-col; stack mobile, ratings first) | |
| 4a | Memory ratings card | *No API yet* — Again/Hard/Good/Easy breakdown |
| 4b | Needs attention card | `weakRetrievalFacets` + facet display names |
| 5 | Learning progress | `openLearnerModel.concepts` (pixel hatch single row) |
| 6 | Developer diagnostics | `semanticIndex`, JSON snapshot |

### Review activity

- 84 vertical bars (`12 weeks × 7 days`), container `190px`, no grid/y-axis.
- Muted ink bars; **ochre (`--syn-ochre`) for today only** (last bar in demo).
- JS builds sparse heights; empty branch in comment + preview `<details>`.

```tsx
// Future: dailyReviewCounts: readonly number[]  // length 84
<section className="rounded-[var(--syn-r-panel)] border border-[var(--syn-border)] bg-card shadow-none p-6">
  <ActivitySparkline data={dailyCounts} highlightIndex={todayIndex} empty={total === 0} />
</section>
```

Empty copy (i18n): `insights.activity.empty` → "Review a few cards to see activity here".

### Memory ratings

Demo rows: Again 12 (8%) · Hard 34 (22%) · Good 89 (58%) · Easy 18 (12%) · footer `153 memory ratings recorded`.

- 12-block hatch ornament per row (matches pixel language, not shadcn `<Progress>`).
- `data-pct` drives filled block count in mock JS; port as `ratingBreakdown: { again, hard, good, easy }`.

```tsx
<RatingBreakdownRow label="Good" count={89} pct={58} />
// CSS: .rating-row__blocks × 12, .rating-block.is-filled + hatch vars
```

### Needs attention (v0.5 layout)

Replaces v0.4 numbered left-rule list with **flat card + outline badges** (no destructive red).

| Mock | React |
|------|-------|
| `.facet-badge` outline | `Badge variant="outline"` — muted border, no `destructive` |
| Bullet + badge + concept | Map `reasons[]` → badge label; join `retrievalFacetId` → card title |
| Max 5 rows | `facets.slice(0, 5)` |
| `.attention-more` | `+{n} more` when `facets.length > 5` |

Empty copy: `insights.attention.empty` → "Nothing flagged. Keep reviewing."

Reason → badge mapping (align with `buildWeakRetrievalFacets` reasons):

- `recent lapse` / low retention → "Low recall in reviews"
- due / reinforcement signals → "Due for reinforcement"
- calibration → "Calibration drift"

### Component tree (v0.5 delta)

```
InsightsScreen
├── InsightsHeader
├── InsightsKpiStrip
├── InsightsReviewActivity      // NEW — Phase A empty until API
├── InsightsOrnamentsGrid       // sm:grid-cols-2, stack mobile
│   ├── InsightsMemoryRatings   // NEW — Phase A empty until API
│   └── InsightsNeedsAttention  // badge bullets, not numbered list
├── InsightsLearningProgress    // unchanged pixel single-row
└── InsightsDiagnostics
```

### CSS additions (v0.5)

```css
.card { box-shadow: none; border: 1px solid var(--syn-border); }
.activity-bar.is-today { background: var(--syn-ochre); }
.ornaments-grid { @media (min-width: 560px) { grid-template-columns: 1fr 1fr; } }
.facet-badge { border: 1px solid var(--syn-border-strong); background: transparent; }
.rating-block.is-filled { background: var(--rating-hatch), var(--rating-filled); }
```

Remove from React port: v0.4 `.zone--attention` left rule + `.attention-item__num` numbering (unless product wants both patterns).

### Integrator checklist delta (v0.5)

1. Insert Review activity + ornaments grid **after** KPI strip, **before** Learning progress.
2. Gate activity chart on future `dailyReviewCounts` (or hide zone until API lands).
3. Gate memory ratings on future `memoryRatingBreakdown` (or hide until API lands).
4. Needs attention: outline badges only; slice(0,5) + overflow link/copy.
5. Keep Learning progress pixel hatch row unchanged from v0.4.13.
6. Browser QA: 320px stack order (ratings → attention), ochre today bar in light/night.

---

## Ornaments minimal pass (2026-06-01)

**Artifact:** `samples/insights-mock.html` → `0.5.1-ornaments-minimal`

User bar: **minimal · highly graphical · no card chrome · no zone explainer paragraphs**. Rework Review activity, Memory ratings, Needs attention only — header, h1 verdict, KPI band, Learning progress pixel hatch, diagnostics unchanged.

### Reference patterns researched (2–3 considered)

| # | Product / pattern | What we studied | Why considered |
|---|-------------------|-----------------|----------------|
| 1 | **GitHub contribution graph** ([activity-graph](https://github.com/hsablonniere/activity-graph), [Kibo UI contribution graph](https://www.kibo-ui.com/components/contribution-graph)) | CSS-grid day cells, week column gaps, intensity via fill not axes | Canonical sparse-activity calendar; minimal when labels hidden |
| 2 | **Vercel / Stripe analytics whisper charts** ([shadcn monochrome sparkline](https://www.shadcn.io/blocks/stats-sparkline-monochrome-card), Stripe Dashboard editorial numerals) | Axis-free 64px sparklines, monochrome stroke, large numeral + hairline bar | Matches aerial editorial tone already in KPI + mastery zones |
| 3 | **Linear / Raycast triage lists** ([Linear My issues Focus](https://linear.app/docs/my-issues), [Raycast List accessories](https://developers.raycast.com/api-reference/user-interface/list)) | Numbered priority rows, outline tag accessories, one scan line per item, hairline separators | Needs-attention without paragraph bullets or destructive red |

**Rejected for this pass:** GitHub dot-grid (84 cells read as heatmap not volume — bars preserve sparse height semantics); per-row hatch block matrix (v0.5.0 — too dense); shadcn card stacks with lede copy (admin-dashboard feel).

### UI direction chosen per zone

| Zone | Direction | Rationale |
|------|-----------|-----------|
| **Review activity** | Ultra-thin vertical bars, **no card border**, 112px hero height, 3px week gaps (`7n`), tiny `12 weeks` meta | Vercel axis-free sparkline restraint + GitHub week rhythm; chart is the zone |
| **Memory ratings** | **153 hero numeral** + 6px stacked proportion strip (flex 8/22/58/12) + 4-column whisper key | Stripe large-numeral + whisper bar — distribution at a glance, no table rows |
| **Needs attention** | **Numbered list** (`01`–`05` monospace), hairline row rules, **outline pill** + concept on **one line**, `+N more` | Linear Focus / Raycast List.Item accessories — scannable triage, not bullet paragraphs |

### What changed from v0.5.0 → v0.5.1

| Area | v0.5.0 | v0.5.1 |
|------|--------|--------|
| **Layout chrome** | `.card` borders + lede paragraphs | Open `.zone` bands, hairline separators like KPI strip |
| **Review activity** | 190px sunken bordered trough | 112px borderless flex bars, week gaps, ochre today only |
| **Memory ratings** | 4 rows × label/count/pct + 12 hatch blocks | Hero 153 + proportion strip + compact 4-col key |
| **Needs attention** | Bullet dots + square outline badges | Numbered rows + round outline pills + ellipsis concept |

### React mapping delta (v0.5.1)

```tsx
// Review activity — no Card wrapper
<section className="border-t pt-6">
  <div className="flex items-baseline justify-between">
    <h2 className="t-section">Review activity</h2>
    <span className="text-[0.68rem] text-faint">12 weeks</span>
  </div>
  <ActivitySparkline bars={dailyCounts} todayIndex={83} />
</section>

// Memory ratings — stacked strip, not RatingBreakdownRow list
<RatingsComposition total={153} segments={[{ key: 'again', count: 12, pct: 8 }, …]} />

// Needs attention — restore numbering + pill (not v0.5 badge bullets)
<ol className="attention-list">
  {facets.slice(0, 5).map((f, i) => (
    <li key={f.id} className="attention-item">
      <span className="attention-item__num">{String(i + 1).padStart(2, '0')}</span>
      <div className="attention-item__line">
        <FacetPill reason={f.reasons[0]} />
        <span className="attention-item__concept">{displayName}</span>
      </div>
    </li>
  ))}
</ol>
```

**CSS additions:** `.zone--activity`, `.ratings-stack`, `.ratings-key`, `.attention-item`, `.facet-pill` (round outline).  
**Remove from port:** v0.5.0 `.card` ornament wrappers, `.rating-row__blocks`, `.attention-bullets`, `.facet-badge` square badges, zone lede copy.

**Integrator checklist delta (v0.5.1):**

1. Drop Card chrome on ornament zones — hairline open bands only.
2. Activity chart: borderless, week-gap bars, ochre today.
3. Ratings: hero total + flex proportion strip; no per-rating hatch rows.
4. Attention: numbered + pill + one-line concept; slice(0,5) + overflow.
5. Keep Learning progress pixel hatch unchanged from v0.4.13.

---

## Dashboard home pass (2026-06-01)

**Artifact:** `samples/insights-mock.html` → `0.6.0-dashboard-home`

User direction: remove Review activity (84-bar zone); replace with **IWRM-inspired dashboard home** from [weakness-reasoning-dashboard.surge.sh](https://weakness-reasoning-dashboard.surge.sh/) — layout and tab structure adapted to Synapse Insights with **pixelized, minimal** graphics coherent with v0.5.1 ornaments.

### Reference → Synapse tab mapping

| Reference (IWRM) | Synapse Insights mock | Mock state |
|------------------|----------------------|------------|
| Dashboard | **Overview** | Active |
| Severity | **Weak signals** | Ghost / disabled |
| AI Reasoning | *(deferred)* | — |
| Study Plan | **Progress** | Ghost / disabled |
| *(header live badge)* | **Diagnostics** tab | Ghost; collapsible panel kept below fold |

### What was copied from reference (adapted, not branded)

| Reference element | Synapse adaptation |
|-------------------|-------------------|
| Tab nav + hairline active indicator | `.insights-tabs` — accent `#5b5bd6`, ghost disabled tabs |
| OVERALL MASTERY hero + large % | 58% (avg of OLM concepts), subtitle `5 weak signals · 3 concepts tracked` |
| Stat chips row (Critical / Declining / Improving) | **Critical 2/5 · Due 3 · Improving 1** — Synapse KPI vocabulary |
| Severity Distribution graphic | **Signal severity** — pixel column histogram (Critical accent-filled) |
| Performance Over Time chart | **Retention trend** — 14-day pixel spark columns, ochre today |
| Domain Health cards | **Concept health** — 3 Histoire suisse rows + 10-cell mastery strips |
| Top Weaknesses ranked list | **Top weak signals** — rank, glyph, name, trend arrows, outline severity badge, 8-cell score strip |
| Memory / engagement breakdown | **Memory ratings** — kept at bottom of Overview (v0.5.1 whisper strip) |

### Removed

- **Review activity** zone entirely (84 bars, `.zone--activity`, `.activity-chart` JS)
- Separate **Needs attention** ornaments grid — merged into Top weak signals list
- v0.5.0/v0.5.1 two-column ornaments layout

### Pixel techniques used

| Technique | Where |
|-----------|-------|
| Hatch-filled binary cells (`--pixel-hatch` + `--pixel-filled`) | Concept strips, weakness score strips, mastery rows |
| Shared `.pixel-cell` / `.pixel-strip` tokens | Dashboard graphics + learning progress |
| Column histogram (stacked 8px pixel bars) | Signal severity distribution |
| Spark columns (4px cells, stacked) | 14-day retention trend; ochre `--syn-ochre` today column |
| 5×5 pixel ring (hero ornament) | Overall mastery sidebar glyph |
| Compact 10-cell / 8-cell strips | Concept health + weakness scores (exact partial fill math) |
| Outline severity badges (no fill) | Critical / High / Moderate — flat, no shadow |

### Page flow (v0.6)

| # | Zone |
|---|------|
| 1 | Header + h1 verdict + Review now |
| 2 | KPI strip (Due 3, Reviews 47, Retention 87%, Calibration 8%) |
| 3 | **Tab bar** (Overview active) |
| 4 | **Overview tab panel** — hero, stats, graphics, concept health, top weak signals, memory ratings |
| 5 | Learning progress (pixel hatch single row — unchanged v0.4.13) |
| 6 | Developer diagnostics (collapsed) |

### Demo data (Histoire suisse)

- Overall mastery: **58%** (mean of 42 / 58 / 71)
- Concepts: Réforme 42%, Confédération 58%, Fondation 71%
- Weak signals: 5 visible + 2 more; Critical 2/5
- KPI band: Due 3, retention 87%, calibration 8%

### React component tree (v0.6 delta)

```
InsightsScreen
├── InsightsHeader
├── InsightsKpiStrip
├── InsightsTabNav                    // NEW — Overview | Weak signals | Progress | Diagnostics
├── InsightsOverviewPanel             // NEW — replaces ReviewActivity + OrnamentsGrid
│   ├── InsightsMasteryHero           // overall % + stat chips
│   ├── InsightsSignalSeverityChart   // pixel histogram
│   ├── InsightsRetentionTrend        // 14-day pixel spark
│   ├── InsightsConceptHealth         // compact rows + mini strips
│   ├── InsightsTopWeakSignals        // ranked list (was NeedsAttention)
│   └── InsightsMemoryRatings         // moved inside Overview
├── InsightsLearningProgress          // unchanged
└── InsightsDiagnostics
```

**Remove from React port:** `InsightsReviewActivity`, v0.5 `InsightsOrnamentsGrid`, standalone `InsightsNeedsAttention` (absorbed into `InsightsTopWeakSignals`).

### Integrator checklist delta (v0.6)

1. Insert tab nav after KPI strip; Overview is default route/tab.
2. **Do not** port Review activity — removed by product decision.
3. Map `weakRetrievalFacets` → Top weak signals list with trend + severity + score strip.
4. Map `openLearnerModel.concepts` → Concept health rows (weakest-first optional; mock shows all 3).
5. Future `retentionTrend: number[]` (14-day) feeds pixel spark; severity buckets from facet severity enum.
6. Memory ratings stays in Overview until dedicated tab ships.
7. Keep Learning progress pixel hatch row unchanged from v0.4.13.
8. Browser QA: tab ghost states, 320px weakness row wrap, light/night pixel contrast.

---

## Layout pass (2026-06-01)

**Artifact:** `samples/insights-mock.html` → `0.6.1-layout-10`  
**Gate:** **APPROVED 10/10** (layout rubric, 4 iteration cycles)  
**Validator:** `samples/insights-mock.VALIDATION.md`

User bar: improve overall layout only — iterate to strict 10/10 before shipping HTML.

### References compared

| Reference | What we took |
|-----------|--------------|
| [IWRM dashboard](https://weakness-reasoning-dashboard.surge.sh/) | Overview tab structure: mastery hero + stat chips, 2-col graphics, ranked weaknesses |
| Linear 2024 UI | Header + tabs as unified view chrome; hairline list separators; reduced panel noise |
| Vercel analytics | Flat open zones, tabular nums, no nested card shadows |
| Stripe dashboard home | KPI divider band; large numeral + whisper proportion bar for ratings |
| Raycast lists | Ranked rows with compact accessories (trend, badge, score strip) |

### Layout FAILs fixed (v0.6.0)

1. **Duplicate Due** — KPI band + hero stat chip both showed Due 3 → hero now Critical / Declining / Improving (IWRM vocabulary)
2. **Concept health ↔ Learning progress overlap** — same 42/58/71% twice → Concept health removed; Learning progress is sole mastery surface
3. **Learning progress outside tab panel** — broke Overview IA → moved inside `.dash-overview`
4. **Tab placement** — tabs floated below KPI, disconnected from verdict → `.view-chrome` wraps header + tabs
5. **Box mosaic** — dash-hero/dash-stat/dash-panel each bordered → open `.mastery-band` + `.dash-graphic` with hairlines only
6. **Memory ratings orphan** — full-width footer → 2-col `.dash-detail` (weak signals 1.55fr + ratings sidebar 1fr)
7. **Vertical bloat** — 1905 lines, s7 gaps → ~1628 lines, s6 rhythm, tighter row padding

### Page flow (v0.6.1)

| # | Zone |
|---|------|
| 1 | View chrome — header verdict + Review now + tab bar |
| 2 | KPI strip (global deck stats — Due lives here only) |
| 3 | **Overview tab panel** |
| 3a | Mastery band — 58% hero + Critical 2/5 · Declining 2 · Improving 1 |
| 3b | Graphics 2-col — Signal severity · Retention trend |
| 3c | Learning progress — pixel hatch rows (weakest first) |
| 3d | Detail 2-col — Top weak signals · Memory ratings sidebar |
| 4 | Developer diagnostics (collapsed) |

### React component tree delta (v0.6.1)

```
InsightsScreen
├── InsightsViewChrome              // NEW — header + tab nav
│   ├── InsightsHeader
│   └── InsightsTabNav
├── InsightsKpiStrip                // global, above tab panel
├── InsightsOverviewPanel
│   ├── InsightsMasteryBand         // was InsightsMasteryHero + boxed stat chips
│   ├── InsightsGraphicsRow         // open 2-col, not bordered dash-panel cards
│   ├── InsightsLearningProgress    // moved INSIDE overview (was sibling)
│   └── InsightsDetailRow           // NEW — 2-col weak signals + ratings
└── InsightsDiagnostics
```

**Remove from React port:** `InsightsConceptHealth` (merged into Learning progress inside Overview).

### Integrator checklist delta (v0.6.1)

1. Wrap header + tabs in shared chrome container — tabs directly under h1 verdict.
2. KPI strip stays **outside** tab panel as global deck context.
3. Do **not** render Concept health mini-rows if Learning progress is on Overview — one mastery surface.
4. Hero stat chips: Critical / Declining / Improving — **not** Due (Due is KPI-only).
5. Overview detail row: `grid-cols-[1.55fr_1fr]` at md+; stack mobile (weak signals → ratings).
6. Learning progress inside Overview tab route, not a sibling section below fold.
7. Drop bordered `.card` / `.dash-panel` wrappers on overview graphics — open zones only.
8. Browser QA: 320px stack order, md+ ratings left-border divider, tab chrome alignment.

---

## Merged metrics pass (2026-06-01)

**Artifact:** `samples/insights-mock.html` → `0.6.2-merged-metrics`

User feedback on v0.6.1: KPI strip + mastery band read as two separate metric rows — merge into one unified scan band.

| Before (v0.6.1) | After (v0.6.2) |
|-----------------|----------------|
| KPI strip (4 cols) + mastery band (hero + 3 stats) | **Single `.metrics-band`** — 8 cells, one `border-y` zone |
| 5×5 hero ring ornament | Inline **10-cell pixel whisper** beside mastery % |
| Loud R/Y/G on Critical / Declining / Improving values | **Muted label tints only**; values stay ink |
| Duplicate hairline between bands | Removed — one horizontal strip |

**Layout:** Option B — mastery hero left (`1.35fr`), Due · Reviews · Retention · Calibration · Critical · Declining · Improving as compact columns right. Mobile: mastery spans full width, then 2-col wrap.

**Placement:** Unified band sits after view chrome, before Overview tab panel (global deck context preserved).

**React port delta:** replace `InsightsKpiStrip` + `InsightsMasteryBand` with single `InsightsMetricsBand` component.

---

## Remove overview plots (2026-06-01)

**Artifact:** `samples/insights-mock.html` → `0.6.3-remove-plots`

User feedback: Signal severity histogram and Retention trend spark panels removed from Overview. Overview now flows metrics band → Learning progress → weak signals / ratings / diagnostics. Severity badges on weak-signals list unchanged.
