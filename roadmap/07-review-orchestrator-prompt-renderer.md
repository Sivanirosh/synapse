# SYN-007 Review Orchestrator And Prompt Renderer

Back-reference: [00-matrix.md](./00-matrix.md)

Status: `planned`

## Scope

Implement Review Orchestrator and a deterministic Prompt renderer. This is the first complete review loop without a model: select due Retrieval Facet, render Prompt Instance, expose active Prompt Instance context for later help requests, accept Memory or Calibration outcome, write Learning evidence, and call Scheduler only for Memory outcomes.

## Out Of Scope

Learning Copilot prompt rendering, voice input, multi-card sessions, advanced review modes, and UI polish.

## Data Model Changes

Tables or projections:

- `review_sessions`
- `prompt_instances`

Learning evidence events:

- `PromptInstanceRendered`
- `MemoryOutcomeRecorded`
- `CalibrationOutcomeRecorded`

## API Changes

Public module interface:

- `startReviewSession(studyContextId, options)`
- `currentPrompt(sessionId)`
- `getActivePromptContext(sessionId)`
- `submitMemoryOutcome(sessionId, outcome)`
- `submitCalibrationOutcome(sessionId, outcome, reason)`

Thin server endpoints owned by this slice:

- `POST /study-contexts/:id/review-sessions`
- `POST /review-sessions/:id/outcomes`
- `GET /review-sessions/:id/active-prompt-context`

Error contracts: no due Retrieval Facets, stale session, unknown Prompt Instance, outcome submitted twice.

## UI States

Success: Prompt Instance shown and outcome accepted.
Empty: no due Retrieval Facets.
Loading: rendering prompt.
Error: stale session or render failure.
Permission-denied: not applicable.
Edge states: duplicate submit, prompt renderer failure, Calibration outcome branch.

## Migration / Backward Compatibility

New workflow. No Qt review-session migration.

## Permissions Model

Local single-user. Review Orchestrator enforces that only due ratified Retrieval Facets enter sessions.

## TDD Plan

1. RED: start session with one due Retrieval Facet returns deterministic Prompt Instance.
2. GREEN: implement deterministic Prompt renderer and session state.
3. RED: Memory outcome writes evidence and updates Scheduler.
4. GREEN: wire Scheduler through Review event.
5. RED: Calibration outcome writes evidence and does not call Scheduler.
6. GREEN: add calibration path.
7. RED: route contract rejects stale or duplicate outcome submission.
8. GREEN: add thin route wrappers over the Orchestrator interface.
9. RED: active Prompt Instance context is queryable without importing Learning Copilot.
10. GREEN: expose review-help context for later Pedagogy loop composition.

## Workflow Acceptance Test

1. User starts Review session in a Study Context with one due Retrieval Facet.
2. System renders deterministic Prompt Instance.
3. User marks `Wrong expected answer`.
4. Edge condition: user then tries to submit `Good` for the same Prompt Instance.
5. System rejects duplicate outcome and preserves the Calibration outcome.
6. Invariant: Scheduler state is unchanged and one Calibration outcome event exists.

## Acceptance Criteria

- Review Orchestrator can run without Model Gateway.
- Prompt Instances are persisted as evidence.
- Active Prompt Instance context is available for Learning Copilot without Review Orchestrator depending on Model Gateway.
- Memory and Calibration branches are distinct.
- Duplicate outcome submission is prevented.
- Review session endpoints are thin wrappers over Review Orchestrator.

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

- First deterministic Prompt Instance text shape.
- Whether single-card sessions are sufficient for the first workflow test.
