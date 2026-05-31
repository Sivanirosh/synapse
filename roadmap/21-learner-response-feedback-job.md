# SYN-015 Learner Response And Feedback Job

Back-reference: [00-matrix.md](./00-matrix.md)

Status: `done`

GitHub issue: [#41](https://github.com/Sivanirosh/synapse/issues/41)

## Scope

Add the review-time answer flow: Learner Response submission, immediate deterministic feedback when possible, asynchronous Feedback job execution through the Model Gateway, validated Feedback Verdict persistence as Learning evidence, and manual Memory rating fallback when the model is slow or unavailable.

## Out Of Scope

Prompt format contracts are SYN-014. Review UI presentation is SYN-016. Review follow-up chat is SYN-017. Semantic indexing of verdicts is SYN-018.

## Data Model Changes

- Add `LearnerResponse` evidence payloads.
- Add `FeedbackJob` with status `pending | streaming | completed | failed | stale`.
- Add `FeedbackVerdict` validated envelope: correctness, missing pieces, misconception tags, source anchors, suggested Memory outcome, compact feedback text, model metadata, prompt instance id, response id.
- Store validated Feedback Verdict as Learning evidence; raw model output is not stored as canonical truth.

## API Changes

Public module/server contracts:

- `submitLearnerResponse(sessionId, promptInstanceId, response)`
- `startFeedbackJob(sessionId, learnerResponseId)`
- `getFeedbackJob(jobId)`
- `recordFeedbackVerdict(jobId, verdict)`
- `submitMemoryOutcome(...)` remains Review Orchestrator-owned.

Error contracts:

- `response_required`
- `unsupported_response_for_prompt`
- `feedback_model_unavailable`
- `invalid_feedback_verdict`
- `feedback_job_stale`
- `duplicate_response`

## UI States

Success: response submitted, verdict appears, user can rate memory.
Empty: blank response cannot be submitted unless prompt type allows self-rating without text.
Loading: feedback pending or streaming.
Error: model unavailable, invalid verdict, stale job.
Permission-denied: not applicable.
Edge states: deterministic feedback available before LLM verdict; user rates manually before verdict; late verdict arrives after rating and is appended without changing Scheduler state.

## Migration / Backward Compatibility

Existing Review sessions without Learner Responses remain valid. Existing `submitMemoryOutcome` and `submitCalibrationOutcome` tests continue to pass.

## Permissions Model

Local single-user. Backend enforces that a Learner Response belongs to the active session/prompt and that Feedback Verdicts cannot mutate Scheduler state.

## Test Plan

- Unit tests for Learner Response validation per prompt format.
- Unit tests for deterministic feedback on exact/fuzzy Recall answers.
- Fake Model Gateway tests for valid and invalid Feedback Verdict envelopes.
- Store tests that Feedback Verdict evidence is append-only.
- Route tests for pending, failed, stale, and completed Feedback jobs.

## Workflow Acceptance Test

1. User receives a Recall prompt and submits a written Learner Response.
2. System records the response and starts a Feedback job.
3. System immediately shows deterministic feedback if accepted variants match.
4. Edge condition: local model is unavailable before the LLM verdict completes.
5. System shows a retryable feedback error and still allows manual Memory rating.
6. Invariant: Scheduler updates only after the user submits a Memory outcome, not when feedback is pending, failed, or completed.

## Acceptance Criteria

- Learner Responses are persisted as Learning evidence.
- Feedback jobs are asynchronous and non-blocking.
- Feedback Verdicts are schema-validated before persistence.
- Manual rating remains available when feedback is pending or failed.
- Late verdicts can be appended as Learning evidence without changing existing Scheduler outcomes.
- Raw model output does not cross the trust boundary into canonical state.

## Definition Of Done

- [x] Data model changes applied and migrated, or explicitly not needed.
- [x] API endpoints implemented with documented contracts, or explicitly not needed.
- [x] All named UI states implemented: success, empty, loading, error, permission-denied, and edge states.
- [x] Permissions enforced at the API layer, not only the UI, when permissions apply.
- [x] Migration / backward-compatibility behavior verified.
- [x] Unit tests pass.
- [x] Workflow acceptance test passes.
- [x] Docs updated: README, API reference, user-facing docs, or architecture docs as applicable.
- [x] Invariants checked: data integrity, idempotency, no orphaned records, no dangling references, and project-specific invariants.

## Open Questions Before `ready`

- Blocked by SYN-014 contract changes.
