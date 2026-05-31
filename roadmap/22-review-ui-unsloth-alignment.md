# SYN-016 Review UI Alignment And Answer Input

Back-reference: [00-matrix.md](./00-matrix.md)

Status: `done`

GitHub issue: [#42](https://github.com/Sivanirosh/synapse/issues/42)

## Scope

Upgrade the existing Review screen without a full rewrite. It must render Recall, Cloze, and Choice Prompt Instances, provide the preserved written-answer cell, surface deterministic and LLM feedback states, keep manual Memory rating available, show calibration separately, and align product grammar with the Unsloth Studio-style interaction pattern while using Synapse-owned palette/tokens.

## Out Of Scope

Backend prompt contracts are SYN-014. Feedback job behavior is SYN-015. Chat Dock is SYN-017. Authoring workspace is SYN-020. Final brand palette is not solved here beyond semantic token use.

## Data Model Changes

No backend model changes owned by this slice. Web view-model DTOs should come from `@synapse/contracts`.

## API Changes

Web consumes contracts from SYN-014 and SYN-015:

- Prompt Instance union
- Learner Response submit result
- Feedback job status
- Feedback Verdict
- Memory and Calibration outcome endpoints

The frontend must not import `@synapse/domain` or `@synapse/adapters`.

## UI States

Success: prompt renders, response submits, feedback appears, rating completes.
Empty: no due prompts; empty response disabled with inline reason.
Loading: prompt loading; feedback pending/streaming; outcome submitting.
Error: prompt load failure; feedback failure; invalid response; stale session.
Permission-denied: provenance-ineligible review mode or backend-denied prompt.
Edge states: late verdict after manual rating; cloze invalid span display; choice with no option selected; calibration instead of memory; mobile answer input + feedback stack.

## Migration / Backward Compatibility

Current fixture-backed Review screen can be kept as a storyboard adapter while real contracts land. Existing Playwright review invariant must be updated, not removed.

## Permissions Model

Frontend presents only. Backend owns review state transitions, feedback validity, and Scheduler updates.

## Test Plan

- Component/view tests for Recall, Cloze, and Choice rendering using contract fixtures.
- Playwright test for written answer -> feedback pending -> manual rating fallback.
- Playwright test for mobile review layout with answer input and feedback panel.
- Boundary test remains green: web cannot import learning-domain internals.
- Accessibility checks for focus order, keyboard response submit, and rating controls.

## Workflow Acceptance Test

1. User opens a Review session on a Recall prompt.
2. System focuses a written-answer field and shows the Chat Dock affordance without opening it.
3. User submits a response and feedback enters pending state.
4. Edge condition: Feedback job fails with model unavailable.
5. System keeps the response visible, shows inline retry/manual-rating options, and allows the user to choose `Good`.
6. Invariant: the UI never computes FSRS or mutates local Learning truth; it reconciles to backend outcome state.

## Acceptance Criteria

- Review UI renders all three Prompt Instance formats.
- Written-answer cell is part of the review flow.
- Feedback pending, failed, completed, and late-arrival states are visible.
- Manual rating fallback is available whenever feedback is unavailable.
- Calibration outcome remains visually and behaviorally separate from Memory outcome.
- Product grammar is Unsloth-aligned in density, controls, panels, and chat affordance, without copying palette/code/branding.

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

## Completion Notes

- Web review fixtures now consume `@synapse/contracts` Prompt Instance and Feedback DTOs while keeping FSRS preview state as presentation metadata.
- The Review screen renders Recall, Cloze, and Choice prompts, records a Learner Response payload before answer reveal, and surfaces pending, failed, completed, and late feedback states.
- Manual Memory rating and Calibration remain separate UI branches. The web layer still does not import `@synapse/domain`, `@synapse/adapters`, or `@synapse/server`.
- The Chat Dock is still only an affordance in this slice. SYN-017 owns the global dock and Review follow-up thread.
- Verification: `pnpm check`.
