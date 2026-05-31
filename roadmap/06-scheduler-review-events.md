# SYN-006 Scheduler Review Events

Back-reference: [00-matrix.md](./00-matrix.md)

Status: `planned`

## Scope

Implement the Scheduler module over Review events. The first adapter may be SM-2-compatible, but its public interface consumes only Retrieval Facet state and Memory outcomes. This slice does not write Learning evidence; Review Orchestrator owns outcome evidence in SYN-007.

## Out Of Scope

FSRS, fuzzing, per-Study Context tuning, prompt quality scoring, and direct Prompt Instance access.

## Data Model Changes

Tables or projections:

- `facet_scheduler_state`
- optional `scheduler_config`

No Learning evidence events are owned by this slice. `MemoryOutcomeRecorded` is owned by SYN-007, which produces Review events for the Scheduler.

## API Changes

Public module interface:

- `schedule(reviewEvent)`
- `getDueRetrievalFacets(studyContextId, now)`

`ReviewEvent` contains retrieval facet id, previous scheduler state, Memory outcome, timestamp, optional response time.

Error contracts: unknown Retrieval Facet, unrated candidate, invalid previous state, unsupported Memory outcome. Calibration outcomes are not valid Review events.

## UI States

No direct UI. Success: due Retrieval Facets can be queried. Empty: no due facets. Error: invalid Review event. Loading and permission-denied not applicable.

## Migration / Backward Compatibility

No migration from C++ SM-2 records in this slice. Algorithm parity can be checked against `sre_engine` tests as reference.

## Permissions Model

Local single-user. Scheduler accepts only well-formed Review events. Review Orchestrator becomes the production caller in SYN-007, but SYN-006 tests construct Review events directly.

## TDD Plan

1. RED: `Good` on a new Retrieval Facet schedules a future due date.
2. GREEN: implement minimal SM-2-compatible transition.
3. RED: Calibration outcome is not representable as Scheduler input.
4. GREEN: enforce Review event type.
5. RED: Prompt Instance text is not accepted by Scheduler interface.
6. GREEN: keep Review event small and typed.

## Workflow Acceptance Test

1. Test fixture creates a ratified Retrieval Facet with scheduler state due now.
2. Test fixture constructs a Review event with Memory outcome `Good`.
3. Scheduler consumes the Review event and returns updated scheduler state.
4. Edge condition: test fixture attempts to construct Scheduler input from `Bad prompt`.
5. System rejects it at the Review event interface because Calibration outcomes are not representable Scheduler input.
6. Invariant: Scheduler state changes only from valid Review events containing Memory outcomes.

## Acceptance Criteria

- Scheduler consumes Review events only.
- Memory outcomes update scheduler state.
- Calibration outcomes never update intervals.
- Due query returns ratified Retrieval Facets only.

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

- Exact first scheduler algorithm name exposed in user settings.
- Whether initial due date is immediate or next-day after Ratification.
