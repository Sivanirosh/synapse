# SYN-004 Provenance Ledger Classification

Back-reference: [00-matrix.md](./00-matrix.md)

Status: `planned`

## Scope

Implement Provenance Ledger classification and authority-bound eligibility checks for personal and course/exam Study Context modes. Product callers ask domain questions; they do not inspect source tables directly.

## Out Of Scope

Full citation UI, source-backed promotion workflows beyond minimal state transition, strict exam review UX, embeddings.

## Data Model Changes

Tables or projections:

- `authority_sources`
- `learner_overlay_items`
- `source_classifications`
- `source_anchors`

Learning evidence events:

- `SourceClassified`
- `AuthorityPromoted`
- `OverlaySaved`

## API Changes

Public module interface:

- `classifySource(studyContextId, sourceId, classification)`
- `canGroundRetrievalFacet(facetId, reviewMode)`
- `canRenderPromptInstance(promptDraft, reviewMode)`
- `anchorsForExpectedRecall(facetId)`

HTTP endpoints can be added only as thin server wrappers if needed by UI.

Error contracts: unknown source, invalid transition, unsupported classification for Study Context mode, missing authority anchor.

## UI States

Success: classification visible.
Empty: no sources to classify.
Loading: not needed for domain interface.
Error: invalid transition.
Permission-denied: not applicable.
Edge states: overlay-only prompt rejected for authority-bound review.

## Migration / Backward Compatibility

New schema. Existing Source Inbox items default by Study Context mode: personal -> Authority Set, course/exam -> unclassified until chosen.

## Permissions Model

Local single-user. Authority promotion is still a Commit tool in later Agent Runtime slices and requires explicit learner action.

## TDD Plan

1. RED: personal Source Inbox source is eligible as Authority Set.
2. GREEN: implement default personal classification.
3. RED: course/exam source remains unclassified until classified.
4. GREEN: implement mode-aware classification.
5. RED: overlay-only material cannot ground strict authority-bound Prompt Instance.
6. GREEN: implement eligibility checks.

## Workflow Acceptance Test

1. User creates a course/exam Study Context.
2. User adds one source and one Learner Overlay note.
3. System leaves source unclassified and overlay outside Authority Set.
4. Edge condition: Learning Copilot asks to render strict exam prompt using overlay-only material.
5. Provenance Ledger rejects it with an eligibility reason.
6. Invariant: only Authority Set anchors can justify expected recall in authority-bound review.

## Acceptance Criteria

- Personal and course/exam modes classify differently.
- Authority-bound eligibility is answered through Provenance Ledger.
- Overlay-only material cannot become exam truth without promotion.
- Promotion writes Learning evidence.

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

- Names for first review modes: `personal`, `authority_bound`, `exam_prep`.
- Exact classification enum values for learner-added exam scope.
