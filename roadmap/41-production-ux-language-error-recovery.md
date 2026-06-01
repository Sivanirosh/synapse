# SYN-035 - Production UX Language And Error Recovery

Back-reference: `roadmap/00-matrix.md`, row `SYN-035`.

Status: `done`

## Scope

Make the implemented functionality feel like a coherent product instead of a developer harness:

- replace internal labels in learner flows with learner-facing terms;
- move technical diagnostics to Settings or Developer mode;
- add progressive disclosure for advanced state such as scheduler writes, model traces, and ratification metadata;
- provide recoverable empty/error states for API unavailable, model unavailable, source invalid, authoring failed, feedback failed, and no due cards;
- preserve the frontend/backend boundary: UI language changes must not modify Scheduler, Ratification, or Learning evidence logic.

## Out Of Scope

- Full visual rebrand, marketing site, advanced motion system, and assistant-ui dependency adoption are deferred.
- New backend learning features are outside this slice.
- Data backup/restore is SYN-036.

## Data Model Changes

No canonical Learning truth changes are expected.

Allowed additions:

- user preference for showing developer diagnostics;
- persisted dismissal for demo/import guidance if needed.

## API Changes

No new learning APIs are expected.

May add:

- settings route for developer diagnostics preference;
- richer error codes from existing routes if current codes are too generic for recovery UX.

## UI States

- Success: Home, Authoring, Review, Chat, Insights, and Settings use learner-facing copy and stable layout.
- Empty: first-run, no Decks, no sources, no generated drafts, no ratified cards, no due reviews.
- Loading: route-level skeleton or inline progress for each screen.
- Error: API unavailable, model unavailable, generation failed, feedback failed, source validation failed, ratification failed.
- Permission-denied: voice permission, file/storage permission, source out of scope.
- Edge states: slow local model, stale authoring run, invalid candidate, duplicate submit, offline API, fixture/test mode warning only in developer mode.

## Migration / Backward Compatibility

No data migration. Existing tests may need updated copy selectors; prefer role/test-id selectors for workflow tests and keep copy assertions for critical learner-facing terms only.

## Permissions Model

No new permissions. Any UI affordance that hides technical state must not hide API-layer denials or destructive confirmations.

## Test Plan

- UI tests for empty/loading/error states.
- Accessibility and responsive checks for Home, Authoring, Review, Chat, and Settings.
- Playwright API-unavailable and model-unavailable workflows.
- Snapshot or screenshot review for primary screens if the repo keeps visual artifacts.
- Boundary test that frontend copy/view modules do not import backend/domain internals.

## Workflow Acceptance Test

1. User starts the app with a persistent empty database and unavailable local model.
2. Home shows learner-facing empty state and Settings shows model unavailable with recovery guidance.
3. User creates a Deck and adds source text.
4. Edge condition: Authoring fails because the model is unavailable.
5. System keeps the source, explains the failure, offers retry/manual path, and does not create fake generated cards.
6. User later starts the model and retries Authoring.
7. Invariant: UI copy changes and error recovery never create Learning evidence, Retrieval Facets, or Scheduler state without backend confirmation.

## Acceptance Criteria

- Primary UI does not expose implementation-first labels unless developer diagnostics are enabled.
- Every core screen has clear empty, loading, error, and recovery states.
- Model/API failures do not look like broken product state.
- The UI remains flexible while backend Learning truth remains authoritative.

## Definition Of Done

- [x] Data model changes applied and migrated, or explicitly not needed. No canonical Learning truth or persistence schema changes were needed.
- [x] API endpoints implemented with documented contracts, or explicitly not needed. Existing route errors were sufficient for UI recovery mapping.
- [x] All named UI states implemented: success, empty, loading, error, permission-denied, and edge states.
- [x] Permissions enforced at the API layer, not only the UI, when permissions apply. UI recovery preserves API denials.
- [x] Migration / backward-compatibility behavior verified. No migration required.
- [x] Unit tests pass.
- [x] Workflow acceptance test passes.
- [x] Docs updated: README, API reference, user-facing docs, or architecture docs as applicable. Roadmap status updated; no public API docs changed.
- [x] Invariants checked: data integrity, idempotency, no orphaned records, no dangling references, and project-specific invariants.

## Open Questions Before `ready`

- Resolved with Deck, Source, Draft Card, Review Card, Due, Insights, Local Model, and Developer Diagnostics as the primary product vocabulary.
