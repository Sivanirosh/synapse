# SYN-005 Flashcard Atom And Ratification

Back-reference: [00-matrix.md](./00-matrix.md)

Status: `planned`

## Scope

Implement the AI-native Flashcard domain atom: Concept, candidate Retrieval Facet, accepted Retrieval Facet, and Ratification. This slice proves that a bare seed or AI proposal does not create scheduler state until the learner ratifies a Retrieval Facet. Ratification uses the Scheduler initial-state contract from SYN-006; the Flashcard domain does not define FSRS state shape.

## Out Of Scope

Learning Copilot proposal quality, split/fork UX, source import compatibility, Anki import, and advanced user editing.

## Data Model Changes

Tables or projections:

- `concepts`
- `retrieval_facets`
- `facet_candidates`
- `facet_scheduler_state` storing the Scheduler-defined initial state for ratified Retrieval Facets

Learning evidence events:

- `ConceptCreated`
- `RetrievalFacetProposed`
- `RetrievalFacetRatified`
- `RetrievalFacetRejected`

## API Changes

Public module interface:

- `createConcept(studyContextId, seed)`
- `proposeRetrievalFacet(conceptId, proposal)`
- `ratifyRetrievalFacet(candidateId, ratificationInput)`
- `listScheduledRetrievalFacets(studyContextId)`

Thin server endpoint owned by this slice:

- `POST /retrieval-facets/:candidateId/ratify`

Error contracts: unknown Concept, candidate already ratified, missing authority eligibility when required, invalid empty expected recall.

## UI States

Success: Concept and candidate shown; ratified Retrieval Facet shown as scheduled.
Empty: no Concepts, no candidates.
Loading: not needed for domain-only behavior.
Error: invalid ratification.
Permission-denied: not applicable.
Edge states: duplicate ratification is idempotent or rejected clearly.

## Migration / Backward Compatibility

New schema. Legacy static front/back cards are deferred; a later importer can map them to ratified Retrieval Facets.

## Permissions Model

Local single-user. Ratification is explicit learner approval and must be required for scheduled state.

## TDD Plan

1. RED: bare seed creates Concept with zero scheduled Retrieval Facets.
2. GREEN: implement Concept creation.
3. RED: proposed Retrieval Facet remains candidate and unscheduled.
4. GREEN: add candidate persistence.
5. RED: Ratification calls Scheduler to create initial state and writes Learning evidence.
6. GREEN: implement Ratification transaction using Scheduler-defined initial state.
7. RED: route contract rejects duplicate or invalid Ratification.
8. GREEN: add thin route wrapper over the module interface.

## Workflow Acceptance Test

1. User creates Concept "Bayes' theorem" from a Source Inbox source.
2. System shows zero due reviews.
3. Learning Copilot or deterministic fixture proposes "Recall Bayes formula".
4. Edge condition: user closes app before accepting the proposal.
5. System reopens with the proposal still unscheduled.
6. User ratifies the proposal.
7. Invariant: exactly one Retrieval Facet is scheduled with Scheduler-defined initial state and one Ratification event exists.

## Acceptance Criteria

- Concepts never carry scheduler intervals.
- Candidates never appear as due Retrieval Facets.
- Ratification is the only path to scheduled Retrieval Facet state.
- Ratification writes Learning evidence atomically with Scheduler-defined initial-state creation.
- Ratification endpoint is a thin wrapper over the domain interface.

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

- Minimal fields for `expectedRecall`.
- Whether duplicate candidate detection is content-hash or source-anchor based.
- Persistence shape for opaque Scheduler state produced by SYN-006.
