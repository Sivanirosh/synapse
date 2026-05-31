# SYN-017 Chat Dock And Review Follow-Up Threads

Back-reference: [00-matrix.md](./00-matrix.md)

Status: `done`

## Scope

Add a global Chat Dock reachable from any panel and a Review follow-up thread launched after a Feedback Verdict. The dock reads typed backend context; it does not scrape frontend component state, grade answers, or own scheduling. Review follow-up threads are anchored to Prompt Instance, Answer Key, Learner Response, Feedback Verdict, and permitted source context.

## Out Of Scope

Full LangGraph production adapter, autonomous agent workflows, cloud tracing, and long-lived tutor memory. Semantic retrieval enrichment is SYN-018.

## Data Model Changes

- Add thread metadata for `context_only` and `review_follow_up` threads.
- Add optional follow-up summary evidence if a user chooses to save a clarified misconception or overlay candidate.
- Thread memory remains non-authoritative and distinct from Study memory.

## API Changes

Contracts/server:

- `openChatDock(scope)`
- `startReviewFollowUpThread(sessionId, feedbackVerdictId)`
- `sendChatDockTurn(threadId, userTurn)`
- optional `saveFollowUpSummary(threadId, summary)` as Proposal or Commit tool depending on action.

Error contracts:

- `missing_review_anchor`
- `feedback_verdict_required`
- `tool_permission_denied`
- `model_unavailable`
- `thread_stale`

## UI States

Success: dock opens from any screen; follow-up thread opens with review context.
Empty: no current Study Context; no Feedback Verdict for review follow-up.
Loading: opening thread, sending turn, streaming response.
Error: model unavailable, missing anchor, tool denied.
Permission-denied: Provenance Ledger denies requested source context or tool action.
Edge states: user opens dock during active review before feedback; dock switches from context-only to review-follow-up after verdict; thread summary save rejected or requires approval.

## Migration / Backward Compatibility

Existing Chat tab route remains. Chat Dock is an access surface over the same Chat/Agent Runtime seams.

## Permissions Model

Backend enforces tool class and provenance rules. The dock can propose actions but cannot commit durable state without Ratification or explicit approval.

## Test Plan

- Unit tests for review follow-up thread anchor construction.
- Route tests for missing/invalid anchors.
- Agent Runtime fake tests for read-only grounding.
- Playwright test for dock opening from Home, Review, and Settings.
- Workflow test for follow-up after Feedback Verdict.

## Workflow Acceptance Test

1. User submits a Learner Response and receives a Feedback Verdict.
2. User opens Chat Dock from the Review screen.
3. System starts a Review follow-up thread anchored to Prompt Instance, Answer Key, Learner Response, Feedback Verdict, and source context.
4. Edge condition: the model asks to save a new Retrieval Facet directly.
5. System routes the action as a proposal requiring Ratification, not as a direct scheduler mutation.
6. Invariant: Thread memory may support the conversation, but Study memory changes only through Tool Registry classes and explicit approval/Ratification.

## Acceptance Criteria

- Chat Dock is reachable from every primary panel.
- Review follow-up thread uses typed backend context, not UI scraping.
- Chat Dock can operate in context-only mode outside review.
- Review follow-up cannot grade, schedule, or mutate Learning truth directly.
- Tool/provenance denials are visible and recoverable.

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

## Completion Notes

- Added Chat Dock contract DTOs, context-only opening, Review follow-up thread anchor construction, and a dock turn route over Agent Runtime and Tool Registry.
- Added persisted Feedback Verdict lookup so Review follow-up threads anchor to stored Prompt Instance, Answer Key, Learner Response, Feedback Verdict, and source anchors.
- Added global Chat Dock UI access from the app shell and Review follow-up launch after a Feedback Verdict. Chat can show proposals and approval requirements, but does not mutate scheduler state.
- Verification: `pnpm check`.
