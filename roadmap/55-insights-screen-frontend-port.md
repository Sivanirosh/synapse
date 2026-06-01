# SYN-049 Insights Screen — Frontend Port

Back-reference: [00-matrix.md](./00-matrix.md)

Status: `planned`

## Scope

Replace the placeholder `InsightsScreen` component with a dedicated screen that
faithfully implements the approved `samples/insights-mock.html` design using the
**existing `InsightsView` contract** — no backend changes.

Delivered end to end:

- **Verdict headline** — composed from `weakRetrievalFacets.length` and the
  count of concepts below a mastery threshold ("2 areas need attention").
- **Hero mastery matrix** — 10×10 pixel grid; fill = mean of
  `openLearnerModel.concepts[].masteryScore`; cells stagger in on first
  render using `prefers-reduced-motion` guard.
- **Deck-stat strip** — `dueCount`, `reviewVolume`, `observedRetention.rate`,
  `calibrationRate.rate` from `statistics`.
- **Signal snapshot** — count of `weakRetrievalFacets` rendered with
  pattern-based severity glyphs (cross-hatch / diagonal / horizontal) instead
  of color.  Classification heuristic: all weak facets shown with pattern
  only; Critical/Declining/Improving buckets deferred to SYN-050 when
  backend data exists.
- **Learning progress (OLM)** — `openLearnerModel.concepts` sorted
  weakest-first; each row has a 20-cell hatch pixel strip
  (`masteryScore * 100`, 5 % per cell, partial-fill math).
- **Top weak signals** — up to five entries from `weakRetrievalFacets[]`;
  rank glyphs encode position (1–5 cells on a 3×3 grid); severity badge uses
  `reasons[]` to pick pattern variant.
- **Developer diagnostics** — `semanticIndex` fields unchanged from
  current placeholder; Rebuild button unchanged.
- **All UI states**: loading (skeleton), error (`RecoveryNotice`), empty
  (no concepts yet), partial (concepts exist but no weak facets).

The new file lives at `packages/web/src/screens/InsightsScreen.tsx`.
`InsightsScreen` is removed from `PlaceholderScreens.tsx`.
`AppShell.tsx` import is updated to the new file.

## Out Of Scope

- Memory ratings 20-cell distribution strip → SYN-050.
- Signal-mix Critical / Declining / Improving classification → SYN-050.
- Weak facet severity scores (numeric) → SYN-050.
- Tab navigation (Weak signals / Progress / Diagnostics tabs) — deferred;
  tab row is rendered as disabled affordance only.
- i18n of any hardcoded English copy → SYN-046/SYN-048.
- Any new API endpoint or type change in `InsightsView`.

## Data Model Changes

None. This slice is frontend-only.

## API Changes

None. Uses the existing `dataClient.getInsights(studyContextId)` call and
the `InsightsView` type already in `packages/web/src/data/types.ts`.

### `InsightsView` fields consumed

| Field | Usage in screen |
|-------|-----------------|
| `statistics.dueCount` | Deck-stat strip |
| `statistics.reviewVolume` | Deck-stat strip |
| `statistics.observedRetention.rate` | Deck-stat strip |
| `statistics.calibrationRate.rate` | Deck-stat strip |
| `statistics.weakRetrievalFacets[]` | Signal count, weak-signal list, verdict count |
| `openLearnerModel.concepts[].label` | OLM concept rows |
| `openLearnerModel.concepts[].masteryScore` | Hero fill, bar fill, sort |
| `openLearnerModel.concepts[].ratifiedFacetCount` | Row evidence copy |
| `openLearnerModel.concepts[].evidenceTraceIds.*` | Row evidence copy |
| `semanticIndex.*` | Diagnostics section |

### Derived/computed (frontend-only)

| Derived value | Formula |
|---|---|
| Overall mastery % | `mean(concepts[].masteryScore) * 100` (null-safe; 0 when empty) |
| Hero matrix fill | `round(overallMastery)` cells of 100 |
| Verdict attention count | `weakRetrievalFacets.length` for "N areas need attention" |
| Concepts sorted weakest-first | `[...concepts].sort((a,b) => (a.masteryScore??0) - (b.masteryScore??0))` |
| Weak facet reasons label | First entry of `reasons[]` |

## CSS Changes

New section added to `packages/web/src/styles.css` under comment
`/* === Insights screen === */`.  All new selectors are namespaced to the
Insights screen to avoid leaking into other screens.

New CSS variables (appended to `:root`):
- `--syn-ease-out: cubic-bezier(0.23, 1, 0.32, 1)` — strong ease-out for
  stagger animations (distinct from existing `--ease`).
- `--pixel-empty`, `--pixel-empty-border`, `--pixel-filled` — pixel-cell
  fill tokens.
- `--pixel-hatch`, `--hatch-cross`, `--hatch-horizontal` — hatch pattern
  gradients shared by matrix cells, concept bars, glyphs, and badges.

New classes (minimum viable set for this slice):
- `.insights-surface`, `.view-chrome`, `.insights-tabs`, `.insights-tab`
- `.metrics-band`, `.metrics-hero__*`, `.metrics-deck`, `.metrics-stat*`
- `.metrics-signals`, `.metrics-signal*`
- `.zone-panel`, `.geo-mark` and variants (`--tick`, `--corner`)
- `.zone`, `.zone__head`, `.zone--progress`
- `.mastery-list`, `.mastery-row*`
- `.dash-overview`, `.dash-detail`, `.dash-weaknesses`
- `.weakness-list`, `.weakness-item*`, `.severity-badge*`
- `.pixel-cell`, `.mastery-row__pixel`, `.mastery-row__pixels`
- `.developer-diagnostics*`

Night-mode overrides follow immediately after each block, keyed on
`[data-appearance-mode="night"]`.

`prefers-reduced-motion` override disables all animations.

## UI States

| State | Trigger | Rendering |
|-------|---------|-----------|
| **Loading** | `insights === null && error === null` | `<LoadingState>` (unchanged from current placeholder) |
| **Error** | `error !== null` | `<RecoveryNotice>` (unchanged) |
| **Empty — no concepts** | `insights && concepts.length === 0` | Hero matrix at 0%, stats strip still shown, OLM section shows `<EmptyState>` with "Approve cards and review them to build this Deck's Insights." |
| **Partial — no weak facets** | `insights && weakRetrievalFacets.length === 0` | Verdict headline "Looking good — no weak signals." Signal snapshot shows 0. Weak signals list hidden. |
| **Success** | `insights && concepts.length > 0` | Full layout |

## Migration / Backward Compatibility

None required. `InsightsScreen` is currently a placeholder. The import in
`AppShell.tsx` is a single-line swap.

## Permissions Model

Local single-user. No additional enforcement needed.

## TDD Plan

1. RED: `InsightsScreen` renders `LoadingState` when `insights` is `null` and
   no error.
2. GREEN: minimal component with loading branch.
3. RED: `InsightsScreen` renders `RecoveryNotice` when `error` is set.
4. GREEN: add error branch.
5. RED: `InsightsScreen` renders `EmptyState` in OLM section when
   `concepts` is empty.
6. GREEN: add empty-OLM branch.
7. RED: hero matrix fill equals `round(mean(masteryScores)) ` cells out of
   100 when concepts exist.
8. GREEN: implement `computeOverallMastery` utility + matrix render.
9. RED: concept list is sorted weakest-first.
10. GREEN: add sort in component.
11. RED: 20-cell bar for a concept at 42 % has exactly 8 full cells and one
    partial cell at 0.4 fill fraction.
12. GREEN: implement `classifyCell` logic (already exists in mock; port to
    `insightsUtils.ts`).
13. RED: weak-signal rank-1 glyph has exactly 1 filled cell in the 3×3 grid.
14. GREEN: implement `buildRankGlyph` utility.
15. Refactor utilities into `packages/web/src/screens/insightsUtils.ts`;
    screen imports only computed props.

## Workflow Acceptance Test

```text
1. User navigates to the Insights tab for a Study Context that has two
   ratified Review Cards with review history (fixture: Histoire suisse mock
   data, 47 reviews, 3 concepts).
2. System calls dataClient.getInsights(studyContextId) and receives
   InsightsView with 3 concepts and 2 weak facets.
3. Screen renders: verdict headline ("Mostly steady — 2 areas need
   attention"), hero matrix with 58 cells filled (mean mastery 58%),
   deck stats (Due 3, Reviews 47, Retention 87%, Calibration 8%), three
   concept rows sorted weakest-first (42% → 58% → 71%), two weak-signal
   rows with rank glyphs 1 and 2.
4. Edge condition: openLearnerModel.concepts is empty (zero-review fixture).
5. System shows EmptyState inside the Learning progress zone without
   crashing; verdict headline reads "No data yet."; hero matrix fills 0 cells.
6. Edge condition: user resizes viewport to 375 px wide.
7. Screen remains usable: hero stacks vertically, concept bars full-width,
   weak-signal rows wrap at narrow column.
8. Invariant: InsightsScreen.tsx never imports any module from
   packages/domain, packages/adapters, or packages/server; all data flows
   through InsightsView; pnpm check:boundaries passes.
```

## Acceptance Criteria

- Verdict headline is computed from data, not hardcoded.
- Hero matrix fill matches `round(mean(masteryScores))` exactly.
- Concept bars use exact 5 %-per-cell partial-fill math.
- Concepts are always sorted weakest-first.
- Weak-signal glyph has exactly N filled cells for rank N.
- All four UI states are reachable and tested.
- `pnpm typecheck`, `pnpm check:boundaries`, and `pnpm test` pass.

## Definition Of Done

- [ ] Data model changes applied and migrated, or explicitly not needed.
- [ ] API endpoints implemented with documented contracts, or explicitly not
      needed.
- [ ] All named UI states implemented: loading, error, empty-concepts,
      no-weak-facets, success.
- [ ] Permissions enforced at the API layer, not only the UI, when
      permissions apply.
- [ ] Migration / backward-compatibility behavior verified.
- [ ] Unit tests pass.
- [ ] Workflow acceptance test passes.
- [ ] `pnpm check` (typecheck + boundaries + unit tests + workflow tests)
      passes.
- [ ] Docs updated: `samples/insights-mock.ORCHESTRATOR.md` note that the
      mock was ported; no other doc changes needed for a purely frontend slice.
- [ ] Invariants checked: no frontend import of backend internals; partial-fill
      math is tested; all concept mastery scores handled including `null`.

## Resolved Design Decisions

1. **CSS strategy** — **Use Tailwind for all layout, spacing, typography,
   and color.** Tailwind's `dark:` prefix is already wired to
   `[data-appearance-mode="night"]` via the `@custom-variant dark` declaration
   in `tailwind.css` line 15 — night mode works with standard `dark:` classes.
   Add a minimal CSS section in `styles.css` only for the four things Tailwind
   cannot express:
   - `--pixel-*` and `--hatch-*` CSS custom properties (complex
     `repeating-linear-gradient` strings).
   - `@keyframes pixel-pop` for the stagger entrance animation.
   - `animation-delay: calc(var(--cell-i) * Nms)` — dynamic delay from a CSS
     custom property is not expressible in Tailwind.
   - `prefers-reduced-motion` guard over those animations.
   Everything else (grid layout, borders, text color, opacity, transitions)
   is Tailwind utilities in JSX.

2. **Appearance mode selector** — **Confirmed working.** `theme.ts` line 46
   sets `document.documentElement.dataset.appearanceMode = tokens.mode`
   (`"light"` | `"night"`).  `tailwind.css` registers
   `@custom-variant dark (&:where([data-appearance-mode="night"], ...))`.
   Standard `dark:` Tailwind classes respond to night mode automatically.

3. **Fixture data richness** — **Resolved.** A `ctx-histoire` deck (Histoire
   suisse, 19 cards, 3 due, French study language) is added to `CONTEXTS` in
   `fixtures.ts`. `getInsights` returns the full Histoire suisse dataset for
   `ctx-histoire` and keeps the minimal Bayes dataset for all other context IDs
   so no existing workflow test assertions change.

## Open Questions Before `ready`

1. **Weak-facet concept label**: `weakRetrievalFacets[]` has only
   `retrievalFacetId` and `reasons[]`, no concept label. For SYN-049 render
   `reasons[0]` as concept attribution copy; resolved in SYN-050 when the
   contract is extended with `conceptLabel`.
