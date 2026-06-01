# SYN-039 - Review Card Lifecycle Management

Back-reference: `roadmap/00-matrix.md`, row `SYN-039`.

Status: `planned`

## Scope

Let learners correct and remove scheduled Flashcards from the Decks tab while preserving backend Learning truth.

This slice delivers end to end:

- edit controls for Review Card wording, Answer Key fields, and Prompt format policy;
- archive/delete-from-review controls for Review Cards;
- optional restore for archived Review Cards if the archive model supports it cleanly;
- lifecycle Learning evidence for edits and archive/delete actions;
- projection updates so Home, Decks, Review, and Insights agree after mutation;
- stale mutation recovery when a card changed or was archived by another local process;
- API-layer validation for Deck/card scope, active state, and scheduler-safe mutation.

## Out Of Scope

- Physical erase of historical Learning evidence is out of scope.
- Bulk card operations are out of scope.
- Manual card creation is out of scope unless a minimal edit form can be safely reused without new creation semantics.
- Legacy static-card round trip is `DEF-005`.
- Nested Deck hierarchy, Deck move/merge, tag study, and alternate session modes are `SYN-040`.
- Automatic scheduler migration after changing the semantic meaning of a Review Card is deferred.

## Data Model Changes

Expected additions:

- `retrieval_facets.status`: `active | archived`;
- `retrieval_facets.updated_at`;
- optional `retrieval_facet_revisions` table, or equivalent append-only revision evidence, for edit history;
- lifecycle Learning evidence types such as `RetrievalFacetEdited`, `RetrievalFacetArchived`, and `RetrievalFacetRestored`.

Rules:

- archive/delete-from-review removes a Review Card from future Review queues without deleting historical Learning evidence;
- existing Scheduler state is retained for historical traceability and excluded from active due projections while archived;
- editing wording/Answer Key/prompt policy must not duplicate Scheduler state;
- if an edit changes the memory target enough that scheduler continuity is invalid, the API must reject it or require a future split/fork flow.

## API Changes

Add mutation routes:

- `PATCH /api/review-cards/:reviewCardId`
  - body: editable expected recall, Answer Key, Prompt format policy, optional source anchors;
  - response: updated `ReviewCardSummary`;
- `POST /api/review-cards/:reviewCardId/archive`
  - body: `{ reason?: string, expectedVersion?: string }`;
  - response: archived summary or lifecycle status;
- `POST /api/review-cards/:reviewCardId/restore`
  - optional if restore is included;
- `GET /api/decks/:deckId/review-cards?status=active|archived|all`
  - may be added if archived-card inspection is in scope.

Error contracts:

- missing card: `404 review_card_not_found`;
- archived card mutation blocked: `409 review_card_archived`;
- stale version: `409 review_card_stale`;
- semantic rewrite rejected: `422 semantic_rewrite_requires_new_card`;
- invalid Answer Key: `422 answer_key_invalid`;
- invalid prompt policy: `422 prompt_policy_invalid`;
- scope denied: `403 review_card_scope_denied`.

## UI States

- Success: learner edits a Review Card, sees saved state, and sees projections update.
- Empty: no active cards; archived-card list empty if shown.
- Loading: edit form loading, save pending, archive pending, restore pending.
- Error: validation failure, route failure, stale version, model-independent semantic rewrite rejection.
- Permission-denied: card scope mismatch or archived Deck mutation blocked.
- Edge states: card due while being archived, active Review session already has the card loaded, edit conflicts after reload, invalid Answer Key readiness, Choice prompt missing correct option or distractor rationale.

## Migration / Backward Compatibility

Existing Retrieval Facets migrate to `active`. Missing `updated_at` defaults to `ratifiedAt`. Historical Learning evidence remains append-only and readable. Existing due counts must remain unchanged after migration.

## Permissions Model

No multi-user auth. API-layer checks still enforce:

- card belongs to an active Deck;
- mutation request targets the latest known card version when `expectedVersion` is supplied;
- archived cards are excluded from Review selection even if the UI fails to hide them.

## Test Plan

- Store tests for edit, archive, optional restore, migration defaults, and lifecycle evidence.
- Route tests for validation errors, stale version, archived mutation, and scope denial.
- Scheduler invariant tests proving archive excludes future review without orphaning scheduler history.
- Projection tests proving Home/Decks/Review/Insights agree after edit/archive.
- Playwright workflow for edit -> reload -> archive -> Review queue excludes card.
- Restart workflow proving lifecycle status persists.

## Workflow Acceptance Test

1. User opens Decks tab and selects "Bayes revision" with two active Review Cards.
2. User opens one Review Card detail and edits its expected recall and Answer Key wording.
3. System validates Answer Key readiness, saves the edit, appends lifecycle evidence, and keeps the same Scheduler state id.
4. User archives the second Review Card.
5. System removes the archived card from active Decks and Review projections while retaining historical detail in evidence-backed state.
6. Edge condition: user tries to submit a Memory outcome for an active Review session that had already loaded the archived card.
7. System rejects or converts the stale review outcome into a non-scheduling recovery state and prompts the user to refresh the session.
8. User restarts the app and returns to Decks.
9. Invariant: exactly one active Review Card remains in the Deck, the edited card has one Scheduler state, the archived card has no future due obligation, and all lifecycle actions are represented in Learning evidence.

## Acceptance Criteria

- User can edit wording, Answer Key, and prompt policy for an existing Review Card.
- User can archive/delete a Review Card from future review.
- Mutations are durable across reload and restart.
- Mutations append lifecycle evidence instead of rewriting history silently.
- Scheduler state is never duplicated or orphaned.
- Home, Decks, Review, and Insights agree after mutation.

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

- Confirm that learner-facing "delete" means archive/delete-from-review, not physical erase.
- Decide whether restore is required in the first mutation slice or deferred.
- Define the exact threshold where an edit becomes a semantic rewrite that must create a future split/fork instead of preserving Scheduler continuity.
