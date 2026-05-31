# DEF-002 Exams Deferred

Back-reference: [00-matrix.md](./00-matrix.md)

Status: `explicitly_deferred`

## Scope

Record that sre-engine exam manager, exam sessions, exam results, and report exports are not part of the foundation roadmap.

## Out Of Scope

Exam CRUD, question import, timed sessions, scoring, result history, report export, and mock-exam assembly.

## Data Model Changes

None while deferred.

## API Changes

None while deferred.

## UI States

No UI while deferred.

## Migration / Backward Compatibility

No migration of sre-engine exam tables.

## Permissions Model

Not applicable while deferred.

## Test Plan

No implementation tests while deferred. A future reactivation slice must test authority-bound review and scoring through public interfaces.

## Workflow Acceptance Test

1. User creates a course/exam Study Context.
2. User marks source material as course-core Authority Set.
3. User starts strict exam review.
4. Edge condition: Learner Overlay contains an appealing but unauthorised example.
5. System excludes overlay-only subject matter from exam prompt expected recall.
6. Invariant: exam-faithful prompts remain grounded in Authority Set.

## Acceptance Criteria

- Deferral is visible in the matrix.
- Revisit condition is documented.

## Revisit Condition

Revisit after Provenance Ledger supports authority-bound review modes and the Review Orchestrator has stable Prompt Instance evidence.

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

- Is strict exam mode a separate workflow or a Review session mode?
