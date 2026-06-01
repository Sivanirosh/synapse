# SYN-050 Insights Contract Extension — Memory Ratings and Signal Severity

Back-reference: [00-matrix.md](./00-matrix.md)

Status: `planned`

Blocked by: SYN-049

## Scope

Extend `InsightsView` with two fields the mock requires but the current API
does not expose, then render the corresponding surfaces in `InsightsScreen`.

**New contract fields:**

1. `memoryRatings` — per-session distribution of the four Memory outcome
   labels (`Again`, `Hard`, `Good`, `Easy`) as counts and percentages, so
   the screen can render the 20-cell hatch composition strip.
2. `weakRetrievalFacets[].severityScore` — a 0–100 numeric score derived
   from lapse rate and scheduling pressure, used for the mini 8-cell
   pixel strip per facet.
3. `weakRetrievalFacets[].conceptLabel` — the Concept label the facet
   belongs to, so the screen can show concept attribution without a second
   fetch.
4. `weakRetrievalFacets[].trend` — one of `"declining" | "stable" | "improving"`,
   derived from the most recent memory outcomes for the facet.
5. Signal-mix counts: `signalCounts: { critical: number; declining: number;
   improving: number }` — backend-computed signal-mix counts so the screen
   never owns classification logic.

**Screen surfaces unlocked:**

- **Signal-mix snapshot** — Critical / Declining / Improving trio with
  pattern glyphs; counts come from `signalCounts`.
- **Memory ratings 20-cell strip** — `memoryRatings` distribution rendered
  as hatch pixels (Again = cross-hatch, Hard = diagonal, Good = horizontal,
  Easy = empty).
- **Ratings key** — Again / Hard / Good / Easy counts and percentages.
- **Weak-signal severity mini-strip** — 8-cell compact strip per facet using
  `severityScore`.
- **Weak-signal trend arrow** — `↓ / → / ↑` from `trend`.
- **Weak-signal concept attribution** — concept label below facet name.

## Out Of Scope

- Predicted retrievability trend sparkline — deferred.
- Scope-confidence timeline chart — deferred.
- Per-facet `scopeAnchor` metadata display — deferred.
- Tab navigation — deferred.
- i18n — deferred to SYN-046/SYN-048.

## Data Model Changes

No new persistent tables required. The new fields are projections over
existing `learning_evidence` rows (Memory outcome type + facet +
timestamp).

The statistics projection query for `GET /contexts/:id/insights` is
extended to compute:

- **`memoryRatings`**: `COUNT(*)` grouped by `memory_outcome_label` over
  all Memory evidence rows for the Study Context.
- **`severityScore`** per weak facet: weighted lapse rate over the last
  N reviews (definition: `(lapse_count / total_count) * 100`, clamped to
  1–99; exact threshold for "weak" is an open question resolved before
  `ready`).
- **`conceptLabel`** per weak facet: join `retrieval_facets` →
  `concepts` on `concept_id`.
- **`trend`** per weak facet: compare `observedRetention.rate` over the
  last 3 reviews vs the previous 3; `declining` if delta < -0.1, `improving`
  if delta > 0.1, `stable` otherwise.
- **`signalCounts`**: count facets where `severityScore >= 70` as
  `critical`; `trend === "declining"` as `declining`; `trend === "improving"`
  as `improving`.

## API Changes

### `InsightsView` type extension (`packages/web/src/data/types.ts`)

```typescript
// New top-level field
readonly memoryRatings: {
  readonly total: number;
  readonly again: { readonly count: number; readonly pct: number };
  readonly hard:  { readonly count: number; readonly pct: number };
  readonly good:  { readonly count: number; readonly pct: number };
  readonly easy:  { readonly count: number; readonly pct: number };
} | null;  // null when no Memory outcomes exist

readonly signalCounts: {
  readonly critical:  number;
  readonly declining: number;
  readonly improving: number;
};

// Enriched weak facet (existing array, extended items)
readonly statistics: {
  // ... existing fields unchanged ...
  readonly weakRetrievalFacets: readonly {
    readonly retrievalFacetId: string;
    readonly reasons: readonly string[];
    // NEW
    readonly severityScore: number;        // 0–100
    readonly conceptLabel: string;
    readonly trend: "declining" | "stable" | "improving";
  }[];
};
```

**Backward compatibility rule:** `memoryRatings` is `null` when no Memory
evidence exists; `signalCounts` defaults to `{ critical:0, declining:0,
improving:0 }` when `weakRetrievalFacets` is empty.  Clients that ignore new
fields (e.g. workflow tests written against SYN-049) continue to pass.

### Server route (`GET /contexts/:id/insights`)

Thin route wrapper extended to include the new projection fields. No new
endpoint is created. Route validation updated to pass the new shape through.

**Error contracts** (unchanged): unknown Study Context → 404; projection
stale → 200 with stale flag; rebuild failure → 500.

## UI States

All states from SYN-049 are preserved.  New conditional rendering:

| Condition | Change |
|---|---|
| `memoryRatings === null` | Ratings strip and key hidden; section not rendered |
| `signalCounts` all zero | Signal-mix shown with zeroes, no special empty state |
| `weakRetrievalFacets[].severityScore` present | Mini strip rendered; score shown in badge |
| `trend` present | Arrow rendered; absent or `stable` renders `→` |

## Migration / Backward Compatibility

The new fields are projections over existing `learning_evidence`.  Old
databases with no Memory outcomes will return `memoryRatings: null`.  No
schema migration needed.

## Permissions Model

Local single-user. Statistics cannot read outside active Study Context;
this remains enforced in the route layer (no change).

## TDD Plan

1. RED: `InsightsView.memoryRatings` is `null` when no Memory evidence
   exists.
2. GREEN: extend projection query to count memory outcomes.
3. RED: `memoryRatings.again.pct + hard.pct + good.pct + easy.pct === 100`
   when at least one of each outcome type exists.
4. GREEN: add pct computation (round to nearest integer; handle rounding
   error on last bucket).
5. RED: `severityScore` for a facet with 3 lapses out of 5 reviews is
   `round(3/5 * 100) = 60`.
6. GREEN: implement severity-score projection.
7. RED: `conceptLabel` is the `label` field from the owning Concept.
8. GREEN: add join in projection query.
9. RED: `trend` is `"declining"` when last-3 retention rate is 0.2 below
   prev-3.
10. GREEN: implement trend window comparison.
11. RED: `signalCounts.critical` equals the count of facets where
    `severityScore >= 70`.
12. GREEN: add signal-count aggregation.
13. RED: `InsightsScreen` renders the 20-cell ratings strip when
    `memoryRatings` is present.
14. GREEN: add conditional render in `InsightsScreen`.
15. RED: `InsightsScreen` hides ratings strip when `memoryRatings === null`.
16. GREEN: guard already in previous step; confirm with test.

## Workflow Acceptance Test

```text
1. Study Context has one ratified Retrieval Facet with 8 review history
   events: 1 Again, 2 Hard, 4 Good, 1 Easy.
2. User opens Insights.
3. System returns InsightsView with:
   - memoryRatings: { total: 8, again: { count:1, pct:12 }, hard: { count:2,
     pct:25 }, good: { count:4, pct:50 }, easy: { count:1, pct:12 } }.
   - weakRetrievalFacets[0].severityScore computed from lapse rate.
   - weakRetrievalFacets[0].trend from windowed retention delta.
   - signalCounts reflecting the single facet's score and trend.
4. Screen renders a 20-cell hatch strip: first ~1 cell cross-hatch (Again),
   next ~2 cells diagonal (Hard), next ~4 cells horizontal (Good), last
   ~1 cell empty (Easy).
5. Edge condition: user triggers projection rebuild (Rebuild index button).
6. System rebuilds all projection fields from Learning evidence; rebuilt
   memoryRatings and severityScore are identical to pre-rebuild values.
7. Edge condition: Study Context has no Memory outcomes (only Calibration
   outcomes).
8. System returns memoryRatings: null; screen hides the ratings strip
   without error; all other sections render normally.
9. Invariant: signal-mix classification (critical / declining / improving)
   is computed on the backend from projection data; InsightsScreen never
   re-classifies facets using frontend logic; pnpm check:boundaries passes.
```

## Acceptance Criteria

- `memoryRatings` percentages sum to 100 (integer rounding handled).
- `severityScore` is deterministic: same evidence always produces same score.
- Projection rebuild produces identical output.
- `InsightsScreen` renders ratings strip only when `memoryRatings !== null`.
- Signal-mix counts are backend-owned; frontend does not re-derive them.
- `pnpm check` (typecheck + boundaries + unit tests + workflow tests) passes.

## Definition Of Done

- [ ] Data model changes applied and migrated, or explicitly not needed.
- [ ] API endpoints implemented with documented contracts, or explicitly not
      needed.
- [ ] All named UI states implemented: success, empty (null memoryRatings),
      loading, error, backward-compat degradation.
- [ ] Permissions enforced at the API layer, not only the UI.
- [ ] Migration / backward-compatibility behavior verified.
- [ ] Unit tests pass.
- [ ] Workflow acceptance test passes.
- [ ] `pnpm check` passes.
- [ ] Docs updated: API reference updated with new `InsightsView` fields.
- [ ] Invariants checked: rounding invariant tested; rebuild determinism
      tested; no frontend classification logic.

## Open Questions Before `ready`

1. **Weak-facet threshold**: what `lapse_rate` threshold classifies a facet
   as "weak"?  Current SYN-009 open question. Resolve in SYN-009 or accept
   a provisional value (e.g. `severityScore >= 50`) before this slice moves
   to `ready`.
2. **Trend window size**: 3-vs-3 reviews is a provisional window. Accept or
   revise before implementation.
3. **Rounding policy for pct**: if `again.pct + hard.pct + good.pct +
   easy.pct !== 100` due to integer rounding, add remainder to the largest
   bucket (standard largest-remainder method).  Confirm this policy.
4. **Route location**: confirm whether the `insights` projection lives in
   `packages/server/src/local-api.ts` directly or a separate
   `packages/server/src/routes/insights.ts` module (consistent with
   SYN-026 route split).
