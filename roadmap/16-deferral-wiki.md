# DEF-003 Wiki Deferred

Back-reference: [00-matrix.md](./00-matrix.md)

Status: `explicitly_deferred`

## Scope

Record that sre-engine standalone wiki pages and wiki search are not part of the Synapse foundation roadmap.

## Out Of Scope

Wiki page CRUD, page hierarchy, wiki search, reparenting, and standalone documentation views.

## Data Model Changes

None while deferred.

## API Changes

None while deferred.

## UI States

No UI while deferred.

## Migration / Backward Compatibility

No migration of sre-engine wiki tables.

## Permissions Model

Not applicable while deferred.

## Test Plan

No implementation tests while deferred. A future slice must prove why Learner Overlay is insufficient before adding a separate note/wiki module.

## Workflow Acceptance Test

1. User saves multiple Learner Overlay notes in a Study Context.
2. User needs a structured reference page that is not tied to one source or Retrieval Facet.
3. System creates a wiki-like page linked to the Study Context.
4. Edge condition: user edits the page with content that conflicts with Authority Set material.
5. System keeps the page as Learner Overlay unless explicitly promoted.
6. Invariant: wiki content cannot silently become Authority Set.

## Acceptance Criteria

- Deferral is visible in the matrix.
- Revisit condition is documented.

## Revisit Condition

Revisit only if Learner Overlay and Source Inbox cannot cover study notes and synthesis needs.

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

- Does a separate wiki deepen the product, or duplicate Learner Overlay?
