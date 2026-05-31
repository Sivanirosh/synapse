# SYN-014 Review Prompt Contracts And Answer Key Readiness

Back-reference: [00-matrix.md](./00-matrix.md)

Status: `done`

GitHub issue: [#40](https://github.com/Sivanirosh/synapse/issues/40)

## Scope

Upgrade the review domain contracts so scheduled Retrieval Facets carry an Answer Key, a Prompt format policy, and first-class Prompt Instance formats: Recall prompt, Cloze prompt, and Choice prompt. Preserve the old Qt app value while adapting it to Synapse's AI-native architecture: Basic and Typed become Recall prompt variants, voice remains transcript input, and prompt formats never create independent Scheduler state.

## Out Of Scope

Learner Response persistence and Feedback job execution are SYN-015. Review UI rendering is SYN-016. Chat Dock is SYN-017. Authoring generation is SYN-019.

## Data Model Changes

- Add `AnswerKey` to candidate and ratified Retrieval Facet data.
- Add `PromptFormatPolicy` with primary format and allowed alternates.
- Replace `PromptInstanceKind = "deterministic-recall"` with a typed union for `recall`, `cloze`, and `choice`.
- Preserve backward compatibility by treating existing `expectedRecall` as a minimal Answer Key during migration/test fixture conversion.
- Add validation that Ratification fails unless Answer Key readiness is satisfied.

## API Changes

Public domain/contracts:

- `AnswerKey`
- `PromptFormatPolicy`
- `RecallPromptInstance`
- `ClozePromptInstance`
- `ChoicePromptInstance`
- `PromptInstance = RecallPromptInstance | ClozePromptInstance | ChoicePromptInstance`

Existing functions remain but accept/return the richer shapes:

- `proposeRetrievalFacet(input)`
- `ratifyRetrievalFacet(input)`
- `renderDeterministicPromptInstance(input)`
- `startReviewSession(input)`
- review route functions returning Prompt Instances

Error contracts:

- `answer_key_required`
- `unsupported_prompt_format`
- `invalid_cloze_span`
- `choice_prompt_requires_correct_option`
- `choice_prompt_requires_distractor_rationales`

## UI States

Success: a Prompt Instance includes enough typed fields for web to render Recall, Cloze, or Choice without domain imports.
Empty: no allowed prompt formats.
Loading: not applicable at domain contract level.
Error: unsupported prompt format, invalid Answer Key, invalid cloze span, invalid choice option.
Permission-denied: not applicable.
Edge states: existing expectedRecall-only fixtures are converted to minimal Recall prompt; multiple formats share one Retrieval Facet Scheduler state.

## Migration / Backward Compatibility

Existing in-memory and SQLite fixture data using `expectedRecall` must map to an Answer Key with one accepted answer. Existing deterministic review tests should continue after updating expectations to the richer prompt shape.

## Permissions Model

Local single-user. Backend validation enforces Answer Key readiness; frontend affordances are not trusted.

## Test Plan

- Unit tests for Answer Key readiness on Ratification.
- Unit tests for deterministic rendering of Recall, Cloze, and Choice Prompt Instances.
- Unit tests that invalid cloze spans and invalid choice options are rejected.
- Regression test that one Retrieval Facet can allow multiple formats while keeping one Scheduler state.
- Route/contract test that web-facing DTOs do not expose domain internals.

## Workflow Acceptance Test

1. User has a draft Retrieval Facet with Answer Key and Prompt format policy allowing Recall, Cloze, and Choice.
2. System ratifies it and creates one scheduled Retrieval Facet.
3. User starts Review session and the renderer selects a Recall prompt.
4. Edge condition: the same Retrieval Facet is later rendered as a Cloze prompt, then as a Choice prompt.
5. System records each Prompt Instance against the same Retrieval Facet without creating new Scheduler rows.
6. Invariant: Answer Key readiness is required before scheduling, and Prompt Instance text/options/spans never become Scheduler input.

## Acceptance Criteria

- Ratification blocks candidates without Answer Key readiness.
- Prompt format policy supports primary and alternate formats.
- Recall, Cloze, and Choice Prompt Instances are typed and contract-exported.
- Basic and Typed legacy behavior maps to Recall prompt.
- Choice prompt candidates require correct option and distractor rationales.
- Prompt format changes do not create independent Scheduler state.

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

None.
