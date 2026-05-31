# SYN-009 Statistics Projections

Back-reference: [00-matrix.md](./00-matrix.md)

Status: `planned`

## Scope

Implement projection-backed Statistics over Learning evidence and Scheduler state. This slice exposes due counts, review volume, retention, calibration rate, prompt rejection reasons, scope confidence trend placeholder, and weak Retrieval Facets.

## Out Of Scope

Advanced visualizations, knowledge graph, predictive analytics, raw Prompt Instance text interpretation, and Model Gateway calls.

## Data Model Changes

Projection tables:

- `statistics_daily`
- `statistics_retrieval_facets`
- `statistics_calibration_reasons`

Projection input: Learning evidence and scheduler state.

## API Changes

Public module interface:

- `getStudyContextStatistics(studyContextId)`
- `rebuildStatistics(studyContextId)`

Server endpoint:

- `GET /study-contexts/:id/statistics`

The endpoint is a thin wrapper over the Statistics projection interface.

Error contracts: unknown Study Context, projection stale, rebuild failed.

## UI States

Success: Statistics summary visible.
Empty: no Learning evidence.
Loading: statistics query or rebuild.
Error: stale projection or rebuild failure.
Permission-denied: not applicable.
Edge states: Calibration outcomes exist without Memory outcomes.

## Migration / Backward Compatibility

Statistics projections are rebuildable from Learning evidence. No C++ analytics migration.

## Permissions Model

Local single-user. Statistics cannot read outside active Study Context.

## TDD Plan

1. RED: empty Study Context returns zero Statistics.
2. GREEN: implement empty projection query.
3. RED: Memory outcome updates review volume and retention.
4. GREEN: add projection reducer.
5. RED: Calibration outcome updates calibration rate without affecting retention.
6. GREEN: add calibration reducer.
7. RED: Statistics endpoint returns the same projection as the module interface.
8. GREEN: add thin route wrapper.

## Workflow Acceptance Test

1. Study Context has one Retrieval Facet.
2. User records one `Bad prompt` Calibration outcome.
3. User records one `Good` Memory outcome.
4. Edge condition: Statistics projection is deleted and rebuilt.
5. System rebuilds identical Statistics from Learning evidence.
6. Invariant: calibration rate and memory retention remain separate measurements.

## Acceptance Criteria

- Statistics reads projections, not raw UI state.
- Projection rebuild is deterministic.
- Calibration health is visible.
- Scope confidence trend placeholder is present or explicitly empty.
- Statistics has no Model Gateway dependency.
- Statistics endpoint is a thin wrapper over the projection interface.

## Definition Of Done

- [ ] Data model changes applied and migrated, or explicitly not needed.
- [ ] API endpoints implemented with documented contracts, or explicitly not needed.
- [ ] All named UI states implemented: success, empty, loading, error, permission-denied, and edge states.
- [ ] Permissions enforced at the API layer, not only the UI, when permissions apply.
- [ ] Migration / backward-compatibility behavior verified.
- [ ] Unit tests pass.
- [ ] Workflow acceptance test passes.
- [ ] Docs updated: README, API reference, user-facing docs, or architecture docs as applicable.
- [ ] Invariants checked: data integrity, idempotency, no orphaned records, no dangling references, and project-specific invariants.

## Open Questions Before `ready`

- First retention formula.
- First weak Retrieval Facet threshold.
