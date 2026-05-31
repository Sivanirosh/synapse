# SYN-019 Native Authoring Pipeline And Versioned Question Skills

Back-reference: [00-matrix.md](./00-matrix.md)

Status: `done`

## Scope

Build the native Synapse source-to-question Authoring pipeline. It reads ingested source chunks and produces draft Concepts, Retrieval Facets, Answer Keys, Prompt format policies, source anchors, and Recall/Cloze/Choice prompt candidates through developer-editable Versioned skill assets. Output always enters the Ratification queue.

## Out Of Scope

Authoring workspace UI is SYN-020. External Unsloth/Data Recipe provider integration is deferred behind the Authoring Recipe Provider seam. User-editable skill assets are deferred.

## Data Model Changes

- Add `AuthoringRun` with source ids, Authoring language policy, selected Versioned skill asset versions, status, and run metadata.
- Add candidate rows for generated Recall, Cloze, and Choice prompt proposals.
- Add Versioned skill asset manifest format in repo assets.
- Add validation result records with rejection reasons.
- Add Ratification queue entries for accepted generated candidates.

## API Changes

Public module/server contracts:

- `listVersionedSkillAssets()`
- `previewAuthoringRun(input)`
- `startAuthoringRun(input)`
- `getAuthoringRun(runId)`
- `listAuthoringCandidates(runId)`
- `sendCandidateToRatification(candidateId)`

Error contracts:

- `source_required`
- `unsupported_source_type`
- `authoring_language_policy_required`
- `skill_asset_not_found`
- `invalid_model_output`
- `choice_distractor_rationale_required`
- `ratification_queue_write_failed`

## UI States

Success: candidates generated and queued for Ratification.
Empty: no eligible source chunks.
Loading: previewing, running, validating.
Error: invalid model output, unsupported source, failed validation.
Permission-denied: source not eligible under Study Context mode or Provenance Ledger.
Edge states: partial generation; duplicate candidate; Choice prompt without distractor rationale rejected; bilingual output requested explicitly; model unavailable.

## Migration / Backward Compatibility

No migration from the deferred Curriculum Authoring Workflow. This is a new native authoring path.

## Permissions Model

Backend enforces source eligibility and Ratification queue boundaries. Generated material cannot enter Scheduler state directly.

## Test Plan

- Versioned skill asset schema tests.
- Fake Model Gateway tests for Recall, Cloze, and Choice generation.
- Validation tests for source anchors, Answer Keys, prompt policies, cloze spans, and distractor rationales.
- Authoring language policy tests for explicit output language.
- Workflow test for generated candidates -> Ratification queue -> no scheduled Retrieval Facets.

## Workflow Acceptance Test

1. User selects normalized PDF-derived or markdown-derived source chunks.
2. System starts a native Authoring run with source language `en`, study language `en`, and Recall/Cloze/Choice skill assets.
3. Model returns candidates for all three prompt formats.
4. Edge condition: one Choice candidate lacks a distractor rationale and one Cloze candidate has an invalid span.
5. System rejects the invalid candidates, keeps valid candidates, and writes validation reasons.
6. Invariant: no generated candidate is scheduled; only Ratification queue entries can become Retrieval Facets later.

## Acceptance Criteria

- Native Authoring pipeline is the default source-to-question path.
- Recall, Cloze, and Choice generation are supported from the first implementation.
- Question generation skills are developer-editable Versioned skill assets.
- Authoring language policy is required.
- Choice distractor rationales are required.
- Generated candidates enter Ratification queue, not Scheduler state.
- No AGPL or stronger-licensed implementation code is copied into core.

## Definition Of Done

- [x] Data model changes applied and migrated, or explicitly not needed.
- [x] API endpoints implemented with documented contracts, or explicitly not needed.
- [x] All named backend states implemented: success, empty/unsupported source, loading represented by run start, error, permission-denied/source ineligible, and validation edge states. Frontend UI states are owned by SYN-020.
- [x] Permissions enforced at the API layer, not only the UI, when permissions apply.
- [x] Migration / backward-compatibility behavior verified.
- [x] Unit tests pass.
- [x] Workflow acceptance test passes.
- [x] Docs updated: README, API reference, user-facing docs, or architecture docs as applicable.
- [x] Invariants checked: data integrity, idempotency, no orphaned records, no dangling references, and project-specific invariants.

## Open Questions Before `ready`

- Resolved: first built-in skill assets are in the adapters package and exposed through `listVersionedSkillAssets()`.
- Resolved: deterministic fake output is covered in `tests/authoring-pipeline.test.ts` and `tests/authoring-routes.test.ts`.
