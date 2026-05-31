# SYN-009 Statistics Projections And Open Learner Model

Back-reference: [00-matrix.md](./00-matrix.md)

Status: `planned`

## Scope

Implement projection-backed Statistics over Learning evidence and Scheduler state. This slice exposes due counts, review volume, observed retention, predicted retrievability, calibration rate, prompt rejection reasons, scope confidence trends from defined producers, weak Retrieval Facets, Efficacy evidence summaries, and an Open Learner Model for inspectable Concept-level mastery.

Definitions are governed by ADR-0024:

- Predicted retrievability comes from Scheduler state, initially FSRS `R` or the adapter's equivalent retrievability estimate.
- Observed retention is remembered Memory outcomes (`Hard`, `Good`, `Easy`) divided by total Memory outcomes in the selected window.
- Open Learner Model mastery is an inspectable Concept projection over ratified facets, predicted retrievability, observed retention, calibration burden, Efficacy evidence counts, weak facets, and evidence trace ids.
- Scope confidence trends are derived from Scope confidence signals: `Outside scope`, `Not what I meant`, `Bad prompt`, `Wrong expected answer`, and deterministic Prompt Instance `scopeAnchor` metadata.

## Out Of Scope

Advanced visualizations, knowledge graph visualization, predictive analytics, raw Prompt Instance text interpretation, opaque ML knowledge tracing, local pedagogical judge scoring, and Model Gateway calls.

## Data Model Changes

Projection tables:

- `statistics_daily`
- `statistics_retrieval_facets`
- `statistics_calibration_reasons`
- `statistics_efficacy`
- `statistics_concept_mastery`

Projection input: Learning evidence, Scheduler state, and deterministic Prompt Instance metadata produced by the Prompt renderer or Review Orchestrator.

## API Changes

Public module interface:

- `getStudyContextStatistics(studyContextId)`
- `getOpenLearnerModel(studyContextId)`
- `rebuildStatistics(studyContextId)`

Server endpoint:

- `GET /study-contexts/:id/statistics`
- `GET /study-contexts/:id/open-learner-model`

The endpoint is a thin wrapper over the Statistics projection interface.

Error contracts: unknown Study Context, projection stale, rebuild failed.

## UI States

Success: Statistics summary visible.
Empty: no Learning evidence.
Loading: statistics query or rebuild.
Error: stale projection or rebuild failure.
Permission-denied: not applicable.
Edge states: Calibration outcomes exist without Memory outcomes; Efficacy evidence exists before the first Memory outcome; Concept has candidate Retrieval Facets but no ratified Retrieval Facets.

## Migration / Backward Compatibility

Statistics projections are rebuildable from Learning evidence. No C++ analytics migration.

## Permissions Model

Local single-user. Statistics cannot read outside active Study Context.

## TDD Plan

1. RED: empty Study Context returns zero Statistics and an empty Open Learner Model.
2. GREEN: implement empty projection query.
3. RED: Memory outcome updates review volume and retention.
4. GREEN: add projection reducer.
5. RED: Calibration outcome updates calibration rate and scope-confidence signals without affecting observed retention.
6. GREEN: add calibration and scope-confidence reducers.
7. RED: Efficacy evidence updates scaffold counts without affecting observed retention.
8. GREEN: add efficacy reducer.
9. RED: Scheduler state projects predicted retrievability separately from observed retention.
10. GREEN: add predicted retrievability reducer/query.
11. RED: Concept-level Open Learner Model reports mastery summary with evidence trace.
12. GREEN: add concept mastery projection.
13. RED: Statistics endpoint returns the same projection as the module interface.
14. GREEN: add thin route wrapper.

## Workflow Acceptance Test

1. Study Context has one Retrieval Facet.
2. User records one `Bad prompt` Calibration outcome.
3. Learning Copilot records one hint as Efficacy evidence.
4. User records one `Good` Memory outcome.
5. Edge condition: Statistics projection is deleted and rebuilt.
6. System rebuilds identical Statistics and Open Learner Model from Learning evidence.
7. Invariant: calibration rate, observed retention, predicted retrievability, scope confidence, and Efficacy evidence remain separate measurements, and the Open Learner Model exposes evidence rather than opaque model judgement.

## Acceptance Criteria

- Statistics reads projections, not raw UI state.
- Projection rebuild is deterministic.
- Calibration health is visible.
- Scope confidence trend is produced from Calibration outcomes and Prompt Instance scope anchors.
- Observed retention and predicted retrievability are separate named measurements.
- Efficacy evidence is queryable without affecting retention.
- Open Learner Model exposes Concept-level mastery with evidence trace.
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
- [ ] Learning efficacy behavior verified, or explicitly not applicable.
- [ ] Docs updated: README, API reference, user-facing docs, or architecture docs as applicable.
- [ ] Invariants checked: data integrity, idempotency, no orphaned records, no dangling references, and project-specific invariants.

## Open Questions Before `ready`

- First weak Retrieval Facet threshold.
- Exact first weak Retrieval Facet threshold.
