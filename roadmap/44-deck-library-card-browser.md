# SYN-038 - Deck Library Card Browser

Back-reference: `roadmap/00-matrix.md`, row `SYN-038`.

Status: `done`

## Scope

Add a primary Decks tab that lets the learner inspect all active Decks and every scheduled Flashcard inside a selected Deck, without mutating Learning truth.

This slice delivers end to end:

- primary navigation entry for Decks;
- Deck list/selector using backend `DeckSummary` projections;
- selected-Deck persistence across reload when the Deck still exists;
- Review Card list for a selected Deck, backed by ratified Retrieval Facets;
- card detail read view with Concept label, prompt format policy, expected recall, Answer Key summary, due state, last reviewed metadata, source anchors, and scheduler state summary;
- search/filter/sort inside the selected Deck;
- stale-data recovery when a selected Deck or card disappears from the active view;
- typed HTTP/client contracts so frontend code does not import persistence, Scheduler internals, or Flashcard domain internals directly.

## Out Of Scope

- Editing Review Cards is `SYN-039`.
- Archive/delete/restore controls for Review Cards are `SYN-039`.
- Manual card creation is deferred until the Deck Library read and lifecycle paths are stable.
- Nested Deck hierarchy, Deck move/merge, Study by Tag, alternate session-mode menus, and legacy import/export parity are `SYN-040` / `DEF-005`.
- Physical deletion of historical learning records is out of scope.

## Data Model Changes

No canonical Learning truth changes are expected.

Allowed projection/query additions:

- a read model for `ReviewCardSummary` derived from ratified Retrieval Facets, Concepts, Scheduler state, Learning evidence, and source anchors;
- optional persisted frontend preference for last selected Deck id only if existing preference storage supports it cleanly.

The read model must not become a second source of truth. It is rebuildable from canonical Study memory.

## API Changes

Add or harden read-only routes:

- `GET /api/decks`
  - returns active `DeckSummary[]`;
- `GET /api/decks/:deckId/review-cards`
  - query params: `q`, `promptFormat`, `due`, `sort`;
  - returns `{ deck: DeckSummary, cards: ReviewCardSummary[] }`;
- `GET /api/review-cards/:reviewCardId`
  - returns a single card detail if the card belongs to an active Deck.

`ReviewCardSummary` should expose learner-facing names while preserving stable ids:

```ts
type ReviewCardSummary = {
  id: string;
  deckId: string;
  conceptId: string;
  conceptLabel: string;
  promptFormats: readonly PromptFormat[];
  primaryPromptFormat: PromptFormat;
  expectedRecall: string;
  answerKeySummary: string;
  sourceAnchorIds: readonly string[];
  scheduler: {
    state: SchedulerCardState;
    due: string;
    lastReview?: string;
    reps: number;
    lapses: number;
  };
  ratifiedAt: string;
};
```

Error contracts:

- missing Deck: `404 deck_not_found`;
- archived Deck: `409 deck_archived`;
- missing card: `404 review_card_not_found`;
- card belongs to a different Deck: `403 review_card_scope_denied`;
- invalid filter/sort: `422 invalid_review_card_query`.

## UI States

- Success: Decks tab shows active Decks and selected Deck card list with count, search, filters, and card detail.
- Empty: no Decks; selected Deck has no ratified Review Cards; search returns no cards.
- Loading: Deck list loading, selected Deck card list loading, card detail loading.
- Error: Deck list route failure, card list route failure, detail route failure, invalid query.
- Permission-denied: card belongs to a different Deck or archived Deck cannot be inspected through active Deck Library.
- Edge states: selected Deck archived after load, selected card removed from active projection after load, many cards requiring virtualized or paginated rendering, cards with no source anchors, cards with multiple allowed prompt formats.

## Migration / Backward Compatibility

Existing ratified Retrieval Facets must appear as Review Cards. Existing Decks from `SYN-032` continue to appear with the same ids. No migration should create, delete, or rewrite Scheduler state.

## Permissions Model

Synapse is local single-user, but API-layer scope checks still apply:

- card-list routes must validate that the Deck exists and is active;
- card-detail routes must validate that the requested card belongs to the requested or implied active Deck scope;
- frontend hidden controls are not sufficient.

## Test Plan

- Store/read-model tests for listing Review Cards by Deck.
- Route tests for missing Deck, archived Deck, scope-denied card detail, search, filter, and sort.
- Web data-client tests for Deck Library contracts.
- UI tests for success, empty, loading, error, permission-denied, and stale selected Deck states.
- Playwright workflow for Decks tab inspect/search/reload.
- Frontend/backend boundary test that Deck Library imports only contracts, UI-system, and data modules.

## Workflow Acceptance Test

1. User has two active Decks: "Bayes revision" with two ratified Review Cards and "History notes" with no ratified Review Cards.
2. User opens the primary Decks tab.
3. System shows both Decks with backend-derived source, card, due, and last-studied summaries.
4. User selects "Bayes revision".
5. System lists both Review Cards with Concept, prompt format, expected recall, due state, and source-anchor metadata.
6. User searches for text that matches exactly one card's expected recall.
7. System filters to one card and preserves the selected Deck across browser reload.
8. Edge condition: before the user opens the card detail, the selected Deck is archived by another local process.
9. System shows a stale-data recovery message, removes the archived Deck from the active list after refresh, and clears the selected card detail.
10. Invariant: no Scheduler state changes, no Learning evidence is appended, no unratified candidate appears in the list, and the frontend never imports persistence or Scheduler internals.

## Acceptance Criteria

- User can open a primary Decks tab.
- User can select any active Deck.
- User can see every ratified Review Card in that Deck.
- User can search across cards in the selected Deck.
- User can inspect card detail metadata needed to understand what will be reviewed.
- Reload preserves valid selected Deck state and recovers from stale selected Deck state.
- Card list and counts are backend projections, not frontend guesses.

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

None. Assumption for implementation: `Review Card` is the learner-facing label for a ratified Retrieval Facet in this surface.
