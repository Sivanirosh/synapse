# SYN-008 Learning Copilot And Model Gateway Proposal Path

Back-reference: [00-matrix.md](./00-matrix.md)

Status: `planned`

## Scope

Implement Model Gateway interface, deterministic model adapter, and Learning Copilot proposal path for draft Concept labels and candidate Retrieval Facets. This slice proves AI-native behavior behind seams without requiring a real local model in tests.

## Out Of Scope

Real Ollama quality, cloud providers, Vercel AI Gateway, autonomous commits, full LangGraph workflow, and prompt-rendering during Review sessions.

## Data Model Changes

Learning evidence events:

- `CopilotProposalRequested`
- `RetrievalFacetProposed` (reuses the event defined by SYN-005; this slice does not redefine event ownership)

No new scheduler tables.

## API Changes

Public module interfaces:

- `ModelGateway.run(request)`
- `LearningCopilot.proposeFromSource(studyContextId, sourceId)`

Server endpoint:

- `POST /study-contexts/:id/copilot/proposals`

Error contracts: model unavailable, invalid model output, provenance denied, proposal validation failure.

## UI States

Success: draft Concept labels and candidate Retrieval Facets visible.
Empty: no source selected.
Loading: proposal generation.
Error: model unavailable or invalid output.
Permission-denied: source not eligible for requested review mode.
Edge states: model proposes overlay-only authority claim and Provenance Ledger rejects it.

## Migration / Backward Compatibility

New module. Existing `sre_engine` Ollama prompts may be used as reference only.

## Permissions Model

Model output cannot mutate durable scheduled state. Proposal creation is allowed; Ratification remains separate.

## TDD Plan

1. RED: deterministic Model Gateway response creates draft Concept labels and candidate Retrieval Facets.
2. GREEN: implement Learning Copilot proposal parser and validation.
3. RED: invalid model output creates no candidate and returns a structured error.
4. GREEN: add validation failure path.
5. RED: proposal from ineligible source is rejected by Provenance Ledger.
6. GREEN: call Provenance Ledger before persisting candidates.

## Workflow Acceptance Test

1. User selects a normalized source in a personal Study Context.
2. Learning Copilot requests proposals through deterministic Model Gateway.
3. System displays one draft Concept label and two candidate Retrieval Facets.
4. Edge condition: the model response includes one candidate with no source anchor.
5. System rejects only the invalid candidate and surfaces a proposal warning.
6. Invariant: accepted candidates are unscheduled until Ratification.

## Acceptance Criteria

- Domain modules depend on Model Gateway interface, not provider packages.
- Learning Copilot can propose draft Concept labels and candidate Retrieval Facets without scheduling them.
- Invalid model output is contained.
- Provenance is checked before candidate persistence.
- Copilot proposal endpoint is a thin wrapper over Learning Copilot.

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

- Minimal proposal schema.
- Whether first real adapter is Ollama through AI SDK or direct Ollama-compatible provider.
