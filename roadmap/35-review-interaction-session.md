# SYN-029 - Review Interaction Session

Back-reference: `roadmap/00-matrix.md`, row `SYN-029`.

Status: `completed`

## Source-Code Grounding

Before implementation, read these retrieved sources:

- `~/.opensrc/repos/github.com/assistant-ui/assistant-ui/main/templates/minimal/app/assistant.tsx`
- `~/.opensrc/repos/github.com/assistant-ui/assistant-ui/main/templates/minimal/app/api/chat/route.ts`
- `~/.opensrc/repos/github.com/assistant-ui/assistant-ui/main/templates/langgraph/app/assistant.tsx`
- `~/.opensrc/repos/github.com/assistant-ui/assistant-ui/main/packages/assistant-stream/README.md`
- `~/.opensrc/repos/github.com/vercel/ai-chatbot/main/app/(chat)/api/chat/route.ts`

Use assistant-ui as source truth for runtime/provider separation and stream UI state, not as a required dependency. Synapse frontend still owns Learning experience and consumes typed contracts only.

## Scope

Extract frontend Review flow state into a `ReviewInteractionSession` module or hook:

- answer input state for Recall/Cloze/Choice/transcript;
- reveal and validation flow;
- Learner Response submission;
- Feedback job polling and late verdict state;
- manual Memory rating;
- Calibration outcome;
- Review follow-up entry point;
- source/scaffold panel state;
- keyboard and focus behavior.

The screen becomes layout-first and can be redesigned without touching Learning truth.

## Out of Scope

- Full visual redesign.
- New card metaphors.
- Changing backend contracts.
- Moving Scheduler/Feedback logic into frontend.
- Adopting assistant-ui as a dependency unless separately accepted.

## Data Model Changes

No durable data model changes. Frontend local state types may be added under `packages/web/src/review/*`.

## API Changes

No backend API change is required. The module consumes existing typed contracts and `DataClient` methods.

Frontend module interface should expose:

- current review phase;
- answer draft and validation;
- feedback state;
- available next actions;
- commands for submit/reveal/rate/calibrate/follow-up.

## UI States

- Success: prompt answered, feedback handled, Memory outcome submitted.
- Empty: no due cards.
- Loading: start session, submit response, feedback polling, submit rating.
- Error: route/model/client failure.
- Permission-denied: follow-up unavailable if Feedback Verdict anchor is missing or scope denied.
- Edge states: late feedback after manual rating, feedback failed, no Answer Key, invalid Cloze/Choice input, keyboard submit while pending.

## Migration / Backward Compatibility

Existing Review screen behavior must be preserved. Playwright snapshots and workflow assertions should be updated only for intentional layout changes.

## Permissions Model

Frontend does not enforce Learning truth. It may hide invalid actions, but backend remains authoritative for Review session, Feedback Verdict, Memory outcome, and follow-up anchor validation.

## Test Plan

- View-model/module tests for phase transitions.
- Component/view tests for UI states.
- Playwright review workflow test.
- Import-boundary test proving web does not import domain/adapters/server.
- Workflow acceptance test below.

## Workflow Acceptance Test

1. User starts a Review session with one Recall card.
2. Review Interaction Session exposes answer draft state and submit action.
3. User submits a written answer and sees Feedback pending.
4. Edge condition: Feedback Verdict arrives after the user manually rates `Good`.
5. UI shows late feedback saved without changing submitted Memory outcome.
6. User opens follow-up from the feedback affordance.
7. Invariant: frontend never computes FSRS intervals, never writes Learning evidence directly, and no layout change requires Scheduler tests to change.

## Acceptance Criteria

- ReviewScreen is mostly layout and rendering.
- Interaction state is testable without DOM layout.
- Backend contract remains the source of Learning truth.
- All existing review UX states remain represented.
- Implementation notes cite assistant-ui and Vercel Chatbot sources read.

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

None blocking. This can run after `SYN-022` as long as the HTTP `DataClient` contract remains stable.

