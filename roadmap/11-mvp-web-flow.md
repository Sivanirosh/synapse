# SYN-011 MVP Web Flow

Back-reference: [00-matrix.md](./00-matrix.md)

Status: `planned`

## Scope

Wire the browser UI and local server into the accepted MVP workflow using route wrappers and module interfaces delivered by prior slices: create personal Study Context, add text/markdown source, run Learning Copilot proposal path, ratify one Retrieval Facet, receive scaffolded Copilot help, review it through FSRS scheduling, and see Statistics plus Open Learner Model update. The frontend owns Learning experience in this workflow, but backend/domain modules remain authoritative for Learning truth.

## Out Of Scope

PDF, Voice pipeline, full Chat tab, LangGraph, polished course/exam mode, local pedagogical judge harness, real model dependency in CI, mobile targets.

## Data Model Changes

No new domain tables beyond SYN-002 through SYN-010.

## API Changes

Server endpoints consumed end to end. Thin route wrappers are owned by the originating slices where behavior first appears. The web package consumes server/API contracts and must not import domain internals or adapters to implement learning decisions:

- `POST /study-contexts`
- `POST /study-contexts/:id/source-inbox`
- `POST /study-contexts/:id/copilot/proposals`
- `POST /study-contexts/:id/copilot/tutor-turns`
- `POST /retrieval-facets/:candidateId/ratify`
- `POST /study-contexts/:id/review-sessions`
- `POST /review-sessions/:id/outcomes`
- `GET /study-contexts/:id/statistics`
- `GET /study-contexts/:id/open-learner-model`

Error contracts: validation errors are structured and renderable; stale session returns conflict; model unavailable returns retryable error; answer reveal before allowed escalation returns a domain error.

## UI States

Success: whole workflow completes.
Empty: no Study Context, empty Source Inbox, no proposals, no reviews, zero Statistics.
Loading: create, ingest, propose, ratify, render prompt, generate tutor turn, submit outcome, load Statistics.
Error: validation, model unavailable, stale session, projection stale.
Permission-denied: provenance-ineligible source or candidate cannot be used for authority-bound proposal/review mode.
Edge states: Calibration outcome does not update due date; tutor hint records Efficacy evidence without revealing answer or updating Scheduler state; Ratification confirmation can be pending or declined without scheduling the candidate; optimistic UI state must reconcile to backend-authoritative results without inventing local Learning truth. Commit-tool approval-pending is owned by SYN-012d and is outside this MVP slice.

## Migration / Backward Compatibility

No migration from `sre_engine`. UI text should reference Synapse domain vocabulary.

## Permissions Model

Local single-user. Server enforces workflow state transitions, not only UI button visibility.

## TDD Plan

1. RED: Playwright test for first-run empty shell.
2. GREEN: implement shell and server health using ui-system Appearance tokens.
3. RED: workflow test creates Study Context and ingests source.
4. GREEN: wire UI/server.
5. RED: workflow test proposes, ratifies, reviews, and sees Statistics update.
6. GREEN: complete vertical path using deterministic adapters.
7. RED: workflow test asks for help before answering and asserts scaffold-first behavior plus Efficacy evidence.
8. GREEN: wire Copilot tutor-turn path into the review surface.

## Workflow Acceptance Test

1. User opens Synapse for the first time.
2. System renders with default Interface locale and Appearance tokens.
3. User creates personal Study Context "Bayes revision" with Study language `en`.
4. User pastes markdown into Source Inbox.
5. User asks for practice proposals and ratifies one Retrieval Facet.
6. User starts Review session and receives a Prompt Instance.
7. User asks for help before answering.
8. System withholds the direct answer, shows a hint or Socratic question, and records Efficacy evidence.
9. Edge condition: user chooses `Bad prompt`.
10. System records Calibration outcome and due date remains unchanged.
11. User reviews again and chooses `Good`.
12. System updates due date through FSRS, updates Statistics, and shows Open Learner Model evidence for the related Concept.
13. Edge condition: an optimistic UI action receives a rejected or corrected backend result.
14. System presents the backend result and does not persist a frontend-only Learning truth.
15. Invariant: unratified proposals are not scheduled, imported source remains immutable, Efficacy evidence is not Scheduler input, frontend code does not own Learning truth, and Interface locale stays separate from Study language.

## Acceptance Criteria

- Accepted cross-slice MVP workflow passes in Playwright with deterministic adapters.
- UI renders empty/loading/error states for each step.
- UI renders provenance-ineligible and Ratification-pending/declined edge states for the tested flow.
- UI reconciles optimistic presentation state to backend-authoritative Learning truth.
- Server enforces state transitions through route wrappers owned by prior slices.
- Review help path uses Learning Copilot Pedagogy loop and records Efficacy evidence.
- Open Learner Model is visible from Statistics after review/evidence updates.
- UI consumes SYN-010 Appearance tokens and keeps Interface locale separate from Study language.
- No real model is required for CI.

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

- Minimal first visual layout.
- Whether proposal UI appears in Source Inbox or separate Review setup screen.
