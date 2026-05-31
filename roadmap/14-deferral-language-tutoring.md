# DEF-001 Language Tutoring Deferred

Back-reference: [00-matrix.md](./00-matrix.md)

Status: `explicitly_deferred`

## Scope

Record that the sre-engine Language tutoring surface is not part of the Synapse foundation roadmap.

## Out Of Scope

Language session, Turn persistence, Mistake extraction, CEFR estimation, Skill tree mastery, language-specific tutor prompts, and save-as-Flashcard flows.

## Data Model Changes

None while deferred.

## API Changes

None while deferred.

## UI States

No UI while deferred.

## Migration / Backward Compatibility

No migration of sre-engine language tables or session history.

## Permissions Model

Not applicable while deferred.

## Test Plan

No implementation tests while deferred. A future reactivation slice must start with a public-interface workflow test through Study Context-aware Chat tab or Learning Copilot.

## Workflow Acceptance Test

1. User opens a Study Context with Study language `de`.
2. User starts a Language session from the Chat tab.
3. System records Turns and extracts one Mistake.
4. Edge condition: extracted Mistake proposes a Retrieval Facet outside the Authority Set.
5. System keeps it as a candidate and requires Ratification.
6. Invariant: language tutoring cannot create scheduled Retrieval Facets without Ratification.

## Acceptance Criteria

- Deferral is visible in the matrix.
- Revisit condition is documented.

## Revisit Condition

Revisit after SYN-012 proves Study Context-aware AI and tool approval, or when language tutoring becomes the next primary product workflow.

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

- Does language tutoring remain a separate surface, or become a Study Context-aware Chat workflow?
