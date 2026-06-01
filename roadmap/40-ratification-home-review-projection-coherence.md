# SYN-034 - Ratification Home Review Projection Coherence

Back-reference: `roadmap/00-matrix.md`, row `SYN-034`.

Status: `done`

## Scope

Close the gap between accepting generated material and seeing usable study content:

- ratifying a queued candidate creates exactly one scheduled Retrieval Facet;
- Home updates the corresponding Deck card count and due count from backend projections;
- Review starts from the newly ratified card when due;
- Statistics/Open Learner Model reflect the new scheduled facet and later Memory outcomes;
- route/UI refresh behavior is explicit after Ratification;
- duplicate submits cannot create duplicate Scheduler obligations.

## Out Of Scope

- Advanced card browser, bulk merge/split, and manual scheduler migration UI are deferred.
- Scheduler algorithm redesign is outside this slice.
- Visual redesign of Review cards is outside this slice.

## Data Model Changes

Expected hardening:

- unique relationship from authoring candidate to ratified Retrieval Facet;
- ratification idempotency key or unique constraint;
- projection fields for Deck card count and due count if not already available;
- orphan checks between Retrieval Facets, Scheduler state, source anchors, and authoring candidate ids.

## API Changes

Add or harden:

- `POST /api/ratification/candidates/:id/ratify`
- `GET /api/dashboard`
- `POST /api/review/session`
- `GET /api/statistics`

Ratification response should include:

- ratified Retrieval Facet id;
- Study Context id;
- scheduler initial state;
- dashboard invalidation/update hint;
- candidate lifecycle status.

Error contracts:

- candidate missing;
- candidate not queued;
- candidate invalid;
- candidate already ratified;
- scheduler initialization failed.

## UI States

- Success: after Ratification, Home shows updated Deck summary and Review can start the card.
- Empty: Deck with no ratified cards remains clearly different from Deck with no sources.
- Loading: Ratification submit, dashboard refresh, review session start.
- Error: failed ratification, duplicate submit, dashboard refresh failure, no due cards.
- Permission-denied: API rejects ratifying candidates outside the selected Study Context.
- Edge states: double-click Ratify, browser reload immediately after Ratification, candidate ratified in another tab, scheduler state exists but dashboard projection is stale.

## Migration / Backward Compatibility

Existing ratified Retrieval Facets should be discoverable by dashboard/review projections even if they were created before authoring candidate ids were stored. Migration should not duplicate scheduler state.

## Permissions Model

The API layer validates Study Context scope and candidate status before Ratification. Frontend cannot ratify by constructing arbitrary Retrieval Facet payloads that bypass queue validation.

## Test Plan

- Store tests for ratification idempotency and no duplicate Scheduler obligations.
- Dashboard projection tests for ratified cards and due counts.
- Review route tests for newly ratified due cards.
- Statistics route tests after Ratification and after Memory outcome.
- Playwright workflow: queue candidate -> ratify -> Home -> Review -> Memory outcome -> restart.

## Workflow Acceptance Test

1. User has one queued Authoring candidate in Deck "Bayes revision".
2. User clicks Ratify.
3. System creates one Retrieval Facet with initial Scheduler state and marks the candidate ratified.
4. Home refreshes and shows one card and one due item for that Deck.
5. Edge condition: user double-clicks Ratify or the request is retried.
6. System returns the existing ratified result and does not create another Retrieval Facet or Scheduler state.
7. User starts Review and answers the card.
8. User restarts the app.
9. Invariant: exactly one scheduled Retrieval Facet exists for the candidate, Home and Review agree on due state, and Scheduler state changed only after the Memory outcome.

## Acceptance Criteria

- Ratification is idempotent.
- Home, Review, and Statistics all read the same backend Learning truth.
- New cards appear without requiring a full manual browser restart.
- Restart preserves ratified cards and scheduler state.
- Projection stale states are detectable and recoverable.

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

None blocking after SYN-033 defines durable candidate lifecycle status.
