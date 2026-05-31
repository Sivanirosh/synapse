# SYN-006 Scheduler Review Events

Back-reference: [00-matrix.md](./00-matrix.md)

Status: `planned`

## Scope

Implement the Scheduler module over Review events with FSRS as the first production Scheduler adapter. The public interface creates initial scheduler state for a newly ratified Retrieval Facet and consumes only Retrieval Facet scheduler state plus Memory outcomes for later transitions. This slice does not write Learning evidence; Review Orchestrator owns outcome evidence in SYN-007.

## Out Of Scope

SM-2 compatibility shim, fuzzing, per-Study Context tuning, prompt quality scoring, legacy scheduling migration, and direct Prompt Instance access.

## Data Model Changes

Tables or projections:

- `SchedulerState` contract for FSRS state
- optional `scheduler_config` contract

This slice defines the scheduler-state shape and initial-state policy; persistence of scheduler state for Retrieval Facets happens when SYN-005 ratifies a candidate. No Learning evidence events are owned by this slice. `MemoryOutcomeRecorded` is owned by SYN-007, which produces Review events for the Scheduler.

## API Changes

Public module interface:

- `createInitialSchedulerState(input)`
- `schedule(reviewEvent)`
- `isDue(schedulerState, now)`

`ReviewEvent` contains retrieval facet id, previous scheduler state, Memory outcome, timestamp, optional response time.

Error contracts: unknown Retrieval Facet, unrated candidate, invalid previous state, unsupported Memory outcome. Calibration outcomes are not valid Review events.

## UI States

No direct UI. Success: initial state and next state can be computed. Empty: not applicable. Error: invalid Review event or invalid previous state. Loading and permission-denied not applicable.

## Migration / Backward Compatibility

No migration from C++ SM-2 records in this slice. SM-2 parity is deferred until a legacy import or compatibility workflow requires it.

## Permissions Model

Local single-user. Scheduler accepts only well-formed Review events. Review Orchestrator becomes the production caller in SYN-007, but SYN-006 tests construct Review events directly.

## TDD Plan

1. RED: `Good` on a new Retrieval Facet schedules a future due date.
2. GREEN: implement minimal FSRS transition through the Scheduler interface.
3. RED: Calibration outcome is not representable as Scheduler input.
4. GREEN: enforce Review event type.
5. RED: Prompt Instance text is not accepted by Scheduler interface.
6. GREEN: keep Review event small and typed.
7. RED: deterministic FSRS fixture yields stable next due date, stability, and difficulty.
8. GREEN: add adapter fixture coverage without exposing FSRS package details to callers.
9. RED: initial state for a ratified Retrieval Facet is due immediately and uses the pinned FSRS new-card policy.
10. GREEN: implement `createInitialSchedulerState`.

## Workflow Acceptance Test

1. Test fixture asks Scheduler to create initial state for a newly ratified Retrieval Facet.
2. System returns an initial state due immediately with deterministic new-card defaults.
3. Test fixture constructs a Review event with Memory outcome `Good`.
4. Scheduler consumes the Review event through the FSRS Scheduler adapter and returns updated scheduler state.
5. Edge condition: test fixture attempts to construct Scheduler input from `Bad prompt`.
6. System rejects it at the Review event interface because Calibration outcomes are not representable Scheduler input.
7. Invariant: Scheduler state changes only from valid Review events containing Memory outcomes.

## Acceptance Criteria

- Scheduler consumes Review events only.
- Memory outcomes update FSRS scheduler state.
- Scheduler owns initial scheduler-state shape and due-immediately policy.
- Calibration outcomes never update intervals.
- FSRS implementation details do not leak into Review Orchestrator or Prompt renderer.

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

- Exact FSRS package and pinned default parameter set for deterministic fixtures.
