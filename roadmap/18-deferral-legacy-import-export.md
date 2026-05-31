# DEF-005 Legacy Import Export Deferred

Back-reference: [00-matrix.md](./00-matrix.md)

Status: `explicitly_deferred`

## Scope

Record that legacy CSV/JSON deck import/export from sre-engine is not part of the foundation roadmap.

## Out Of Scope

CSV import/export, JSON import/export, legacy Deck migration, Anki import, and round-tripping static front/back cards.

## Data Model Changes

None while deferred.

## API Changes

None while deferred.

## UI States

No UI while deferred.

## Migration / Backward Compatibility

No legacy deck migration in foundation. Source Inbox is the foundation ingestion path.

## Permissions Model

Not applicable while deferred.

## Test Plan

No implementation tests while deferred. A future importer must prove that imported material creates source context or candidate Retrieval Facets without bypassing Ratification.

## Workflow Acceptance Test

1. User imports a legacy CSV deck.
2. System maps rows into a Study Context as source/candidate material.
3. User previews candidate Retrieval Facets.
4. Edge condition: imported row lacks enough expected recall detail.
5. System reports a candidate error instead of scheduling it.
6. Invariant: legacy import cannot create scheduled Retrieval Facets without Ratification or an explicit trusted migration mode.

## Acceptance Criteria

- Deferral is visible in the matrix.
- Revisit condition is documented.

## Revisit Condition

Revisit when preserving existing user data becomes necessary or after the foundation workflow stabilizes.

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

- Should legacy flashcards map directly to ratified Retrieval Facets or require preview Ratification?
