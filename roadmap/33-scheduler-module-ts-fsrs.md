# SYN-027 - Scheduler Module Around ts-fsrs

Back-reference: `roadmap/00-matrix.md`, row `SYN-027`.

Status: `completed`

## Source-Code Grounding

Before implementation, read these retrieved sources:

- `~/.opensrc/repos/github.com/open-spaced-repetition/ts-fsrs/main/packages/fsrs/src/fsrs.ts`
- `~/.opensrc/repos/github.com/open-spaced-repetition/ts-fsrs/main/packages/fsrs/src/abstract_scheduler.ts`
- `~/.opensrc/repos/github.com/open-spaced-repetition/ts-fsrs/main/packages/fsrs/src/types.ts`
- `~/.opensrc/repos/github.com/open-spaced-repetition/ts-fsrs/main/README.md`

Use `ts-fsrs` as source truth for scheduler transition semantics. Synapse owns the Scheduler interface, Review event invariants, and Learning evidence policy.

## Scope

Extract Scheduler code from the broad domain barrel into a Scheduler module:

- initial scheduler-state policy;
- Review event validation;
- FSRS adapter mapping;
- `schedule`;
- `estimateRetrievability`;
- optional preview/rollback/forget/reschedule affordances if useful for future UI and tests.

## Out of Scope

- SM-2 compatibility.
- Per-context scheduler tuning UI.
- Migration from legacy `sre_engine` scheduler data.
- Changing Memory rating vocabulary.
- Changing Feedback Verdict to Scheduler coupling; Feedback remains evidence only.

## Data Model Changes

No schema change is expected. Scheduler state shape must remain backward-compatible:

- `adapter`
- `adapterVersion`
- `parameterSetId`
- FSRS card fields
- due/reps/lapses/state

If additional FSRS fields are required, migration must default them deterministically.

## API Changes

Module exports:

- `createInitialSchedulerState(input)`
- `validateReviewEvent(input)`
- `schedule(reviewEvent)`
- `estimateRetrievability(state, now)`
- optional `previewMemoryOutcomes(state, now)`

Public callers must not import `ts-fsrs` directly.

## UI States

No direct UI redesign.

- Success: review screen still shows FSRS state and intervals.
- Empty: no due Retrieval Facets unchanged.
- Loading: no new loading state.
- Error: invalid Scheduler state/event maps to route error.
- Permission-denied: not applicable.
- Edge states: invalid previous state, mismatched Retrieval Facet, bad date, unsupported adapter version.

## Migration / Backward Compatibility

Existing Scheduler states must validate and transition. Deterministic fixture tests must pin current behavior before extraction.

## Permissions Model

No permissions. Scheduler accepts only validated Review events from backend/domain modules.

## Test Plan

- Golden `ts-fsrs@5.4.1` transition tests.
- Initial-state tests.
- Invalid Review event tests.
- Boundary test that only Scheduler module imports `ts-fsrs`.
- Workflow acceptance test below.

## Workflow Acceptance Test

1. User ratifies a Retrieval Facet.
2. Scheduler module creates initial state due immediately.
3. Review Orchestrator renders a Prompt Instance.
4. User submits Memory outcome `Good`.
5. Edge condition: a duplicate/stale Memory outcome tries to reuse a previous Scheduler state with the wrong Retrieval Facet ID.
6. Scheduler rejects the invalid event and the route returns an error.
7. Invariant: only the valid Review event updates due date; Calibration and Feedback Verdict never change Scheduler state.

## Acceptance Criteria

- Scheduler package details are hidden behind Synapse Scheduler module.
- Current FSRS behavior is preserved.
- Tests pin deterministic FSRS transitions.
- Domain barrel becomes smaller without changing public behavior.
- Implementation notes cite the `ts-fsrs` sources read.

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

None blocking. This slice can run in parallel with backend architecture slices after current tests are green.

