# SYN-040 - Deck Organization Legacy Parity

Back-reference: `roadmap/00-matrix.md`, row `SYN-040`.

Status: `explicitly_deferred`

## Scope

Record that broader sre-engine Deck manager parity is intentionally not part of the first Deck Library implementation.

Deferred capabilities:

- nested Deck hierarchy/subdecks;
- Deck move/reparent;
- Deck merge;
- Study by Tag;
- alternate session-mode menus such as weak areas, fast drill, leeches, and practice all;
- CSV/JSON import/export parity, governed more specifically by `DEF-005`.

## Out Of Scope

`SYN-038` still delivers read-only Deck/Card inspection. `SYN-039` still delivers Review Card edit/archive/delete lifecycle management. This deferral does not block those focused Deck Library slices.

## Data Model Changes

None while deferred.

Future reactivation would likely need:

- `study_contexts.parent_id` or a separate Deck organization table;
- ordering fields for sibling Decks;
- merge/move lifecycle evidence;
- tag model or tag projection if Study by Tag is revived;
- route-level rules for preserving source, Retrieval Facet, Scheduler, and Learning evidence references during hierarchy and merge operations.

## API Changes

None while deferred.

Future routes may include:

- `PATCH /api/decks/:deckId/parent`;
- `POST /api/decks/:sourceDeckId/merge`;
- `GET /api/deck-tree`;
- `GET /api/tags`;
- `POST /api/review/sessions/tag`;
- import/export routes only after `DEF-005` is reactivated.

## UI States

No UI while deferred.

Future UI must cover success, empty, loading, error, permission-denied, and edge states for:

- empty hierarchy;
- cyclic reparent prevention;
- merge target unavailable;
- stale Deck tree after another local process changes organization;
- tag with no active Review Cards;
- import row validation errors.

## Migration / Backward Compatibility

No migration while deferred. Future hierarchy must migrate existing flat Decks as top-level Decks without changing their Study Context ids.

## Permissions Model

Not applicable while deferred. Future APIs must enforce scope and acyclicity at the API layer.

## Test Plan

No implementation tests while deferred.

Future reactivation must include:

- hierarchy store tests;
- route tests for reparent, merge, cycle prevention, and stale target errors;
- Playwright workflow for Deck tree operations;
- import/export workflow tests if `DEF-005` is also reactivated.

## Workflow Acceptance Test

1. User opens a future Deck tree with "CFA" and child Deck "Ethics".
2. User moves "Ethics" under "Exam prep".
3. System updates the tree and preserves Review Card ids and Scheduler state.
4. Edge condition: user attempts to move "Exam prep" under its own descendant.
5. System rejects the move with a cycle-prevention error.
6. User merges a leaf Deck into another Deck.
7. Invariant: no Review Card loses Learning evidence, no Scheduler state is duplicated, and all moved/merged cards remain scoped to one active Deck.

## Acceptance Criteria

- Deferral is visible in the matrix.
- Focused Deck Library read/manage slices are not blocked by hierarchy or import/export parity.
- Revisit condition is documented.

## Revisit Condition

Revisit after `SYN-038` and `SYN-039` are done and users have enough real Deck/Card volume that hierarchy, merge, tag study, alternate session modes, or import/export become necessary for daily use.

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

- Which legacy organization capability has the strongest current user need: hierarchy, merge, tag study, alternate session modes, or import/export?
- Should tags belong to Review Cards, Concepts, source anchors, or Learner Overlay?
