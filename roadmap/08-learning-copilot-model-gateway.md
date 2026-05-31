# SYN-008 Learning Copilot, Model Gateway, And Pedagogy Loop

Back-reference: [00-matrix.md](./00-matrix.md)

Status: `planned`

## Scope

Implement Model Gateway interface, deterministic model adapter, Learning Copilot proposal path for draft Concept labels and candidate Retrieval Facets, and the first Pedagogy loop. This slice proves AI-native behavior behind seams without requiring a real local model in tests and gives tutoring behavior one owning module. The Model Gateway seam can land independently after SYN-001; proposal behavior waits for Provenance Ledger and Ratification; Pedagogy loop review-help behavior waits for Review Orchestrator active Prompt Instance context.

## Out Of Scope

Real Ollama quality, cloud providers, Vercel AI Gateway, autonomous commits, full LangGraph workflow, local pedagogical judge harness, and polished chat UI.

## Data Model Changes

Learning evidence events:

- `CopilotProposalRequested`
- `RetrievalFacetProposed` (reuses the event defined by SYN-005; this slice does not redefine event ownership)
- `EfficacyEvidenceRecorded`

No new scheduler tables.

## API Changes

Public module interfaces:

- `ModelGateway.run(request)`
- `LearningCopilot.proposeFromSource(studyContextId, sourceId)`
- `LearningCopilot.nextTutorTurn(activePromptContext, learnerRequest)`

Server endpoint:

- `POST /study-contexts/:id/copilot/proposals`
- `POST /study-contexts/:id/copilot/tutor-turns`

Route ownership:

- SYN-008a owns no HTTP route; it is a pure Model Gateway seam.
- SYN-008b owns `POST /study-contexts/:id/copilot/proposals`.
- SYN-008c owns `POST /study-contexts/:id/copilot/tutor-turns` and composes Review Orchestrator active Prompt Instance context from SYN-007 without making Review Orchestrator import Learning Copilot.

Error contracts: model unavailable, invalid model output, provenance denied, proposal validation failure, unknown Prompt Instance, unsupported tutoring state, answer reveal requested before an allowed escalation.

## UI States

Success: draft Concept labels and candidate Retrieval Facets visible.
Empty: no source selected.
Loading: proposal generation or tutor turn generation.
Error: model unavailable, invalid output, or unsupported tutor state.
Permission-denied: source not eligible for requested review mode.
Edge states: model proposes overlay-only authority claim and Provenance Ledger rejects it.

## Migration / Backward Compatibility

New module. Existing `sre_engine` Ollama prompts may be used as reference only.

## Permissions Model

Model output cannot mutate durable scheduled state. Proposal creation is allowed; Ratification remains separate. Tutor turns may record Efficacy evidence but must not create Review events or scheduler state.

## TDD Plan

1. RED: deterministic Model Gateway response creates draft Concept labels and candidate Retrieval Facets.
2. GREEN: implement Learning Copilot proposal parser and validation.
3. RED: invalid model output creates no candidate and returns a structured error.
4. GREEN: add validation failure path.
5. RED: proposal from ineligible source is rejected by Provenance Ledger.
6. GREEN: call Provenance Ledger before persisting candidates.
7. RED: learner asks for the answer using Review Orchestrator active Prompt Instance context and the Pedagogy loop returns a hint or Socratic question first.
8. GREEN: implement `nextTutorTurn` with deterministic scaffold policy.
9. RED: tutor turn writes Efficacy evidence without producing a Review event.
10. GREEN: append `EfficacyEvidenceRecorded` through Learning evidence.

## Workflow Acceptance Test

1. User selects a normalized source in a personal Study Context.
2. Learning Copilot requests proposals through deterministic Model Gateway.
3. System displays one draft Concept label and two candidate Retrieval Facets.
4. Edge condition: the model response includes one candidate with no source anchor.
5. System rejects only the invalid candidate and surfaces a proposal warning.
6. User later reviews a ratified Retrieval Facet and asks for help before answering.
7. Server composes Review Orchestrator active Prompt Instance context into `LearningCopilot.nextTutorTurn`.
8. Learning Copilot withholds the direct answer, returns a hint or Socratic question, and records Efficacy evidence.
9. Invariant: accepted candidates are unscheduled until Ratification, Review Orchestrator owns active Prompt Instance state without importing Learning Copilot, and tutor turns never update Scheduler state.

## Acceptance Criteria

- Domain modules depend on Model Gateway interface, not provider packages.
- Learning Copilot can propose draft Concept labels and candidate Retrieval Facets without scheduling them.
- Invalid model output is contained.
- Provenance is checked before candidate persistence.
- Copilot proposal endpoint is a thin wrapper over Learning Copilot.
- Learning Copilot owns the first Pedagogy loop.
- Pedagogy loop consumes Review Orchestrator active Prompt Instance context through a defined composition seam.
- Direct answer reveal is not the first tutor move when retrieval practice is active.
- Efficacy evidence is appended for scaffolded tutor turns and is separate from Review events.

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

- Minimal proposal schema.
- Whether first real adapter is Ollama through AI SDK or direct Ollama-compatible provider.
- Minimal tutor-turn schema and escalation states.
