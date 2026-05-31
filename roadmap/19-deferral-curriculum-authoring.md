# DEF-006 Curriculum Authoring Deferred

Back-reference: [00-matrix.md](./00-matrix.md)

Status: `explicitly_deferred`

## Scope

Record that the sre-engine Curriculum Authoring Workflow is not part of the Synapse foundation roadmap.

## Out Of Scope

Markdown curriculum parser, curriculum graph approval, generated cards, pending-review deck workflow, graph reconciliation, and exam-deck generation.

## Data Model Changes

None while deferred.

## API Changes

None while deferred.

## UI States

No UI while deferred.

## Migration / Backward Compatibility

No migration of sre-engine CAW tables or generated pending-review cards.

## Permissions Model

Not applicable while deferred.

## Test Plan

No implementation tests while deferred. Future CAW must obey Source Inbox, Provenance Ledger, Ratification, and Learning Copilot tool classes.

## Workflow Acceptance Test

1. User imports a structured curriculum markdown file into a Study Context.
2. System creates source context, draft Concept labels, and candidate Retrieval Facets.
3. User reviews generated candidates before scheduling.
4. Edge condition: model proposes a Retrieval Facet unsupported by Authority Set anchors.
5. System rejects or flags the candidate before Ratification.
6. Invariant: curriculum generation cannot create scheduled obligations or authority changes without explicit learner action.

## Acceptance Criteria

- Deferral is visible in the matrix.
- Revisit condition is documented.

## Revisit Condition

Revisit after Source Inbox, Provenance Ledger, Ratification, Learning Copilot, and Tool Registry are stable.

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

- Does CAW remain a separate workflow, or become a batch Source Inbox + Learning Copilot workflow?
