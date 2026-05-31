# DEF-004 Knowledge Graph Deferred

Back-reference: [00-matrix.md](./00-matrix.md)

Status: `explicitly_deferred`

## Scope

Record that knowledge graph visualization and graph layout are not part of the foundation roadmap.

## Out Of Scope

Graph layout, interactive graph canvas, relationship editing, graph analytics, and graph visualization in the MVP.

## Data Model Changes

None while deferred.

## API Changes

None while deferred.

## UI States

No UI while deferred.

## Migration / Backward Compatibility

No migration of sre-engine card relationship graph.

## Permissions Model

Not applicable while deferred.

## Test Plan

No implementation tests while deferred. Future tests must prove graph data improves a concrete user workflow rather than visualizing internals.

## Workflow Acceptance Test

1. User has a Study Context with multiple Concepts and Retrieval Facets.
2. User opens a relationship view to inspect prerequisite or misconception links.
3. System renders only relationships backed by Learning evidence or source anchors.
4. Edge condition: Learning Copilot proposes an unsupported relationship.
5. System stores it as a proposal until learner approval.
6. Invariant: graph visualization cannot create authoritative relationships by display alone.

## Acceptance Criteria

- Deferral is visible in the matrix.
- Revisit condition is documented.

## Revisit Condition

Revisit when Retrieval Facet/source relationship data exists and a specific workflow needs visual navigation.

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

- Are graph relationships source-derived, learner-authored, AI-proposed, or all three?
