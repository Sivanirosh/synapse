# SYN-020 Authoring Workspace And Ratification Queue UI

Back-reference: [00-matrix.md](./00-matrix.md)

Status: `done`

## Scope

Add a separate Authoring workspace launched from Source Inbox. It uses Synapse-owned Authoring interaction grammar: recipe cards, preview-before-run, visual step flow, run history, candidate table, validation states, editable generated rows, and handoff into the Ratification queue.

## Out Of Scope

Native Authoring backend is SYN-019. External provider adapters are deferred. User-editable skill assets are deferred. Scheduled review UI is SYN-016.

## Data Model Changes

No new backend model changes beyond SYN-019. Web stores only local editing state until candidate changes are submitted through typed backend contracts.

## API Changes

Web consumes SYN-019 APIs:

- list skill assets
- preview/start/get Authoring run
- list candidates and validation results
- edit candidate draft
- send candidate to Ratification queue

Error contracts must be rendered inline, not through `window.alert()`.

## UI States

Success: generated candidates can be inspected, edited, and sent to Ratification queue.
Empty: no sources selected; no eligible chunks; no candidates yet.
Loading: previewing, running, validating, saving edits.
Error: run failed, candidate invalid, source unavailable.
Permission-denied: source not eligible for authoring under current Study Context mode.
Edge states: partial run results; duplicate candidate; invalid Choice distractor rationale; stale run after source changed; edited candidate requires revalidation.

## Migration / Backward Compatibility

No migration. Source Inbox remains source management; Authoring workspace is a new surface.

## Permissions Model

Frontend can edit draft presentation state, but backend validates all candidate changes before Ratification queue entry.

## Test Plan

- Component tests for empty/loading/error/partial result states.
- Playwright test for source -> Authoring workspace -> preview -> run -> edit -> Ratification queue.
- Boundary test that web uses contracts only.
- Accessibility tests for candidate table keyboard navigation and inline validation.

## Workflow Acceptance Test

1. User opens Source Inbox with one normalized source and launches Authoring workspace.
2. System shows recipe cards for Recall, Cloze, and Choice generation.
3. User previews and starts an Authoring run.
4. Edge condition: generation returns partial candidates and validation errors.
5. System displays valid candidates, invalid rows with reasons, and allows editing one invalid row.
6. User sends one fixed candidate to Ratification queue.
7. Invariant: Source Inbox still owns source storage, Authoring workspace owns generated candidate review, and no candidate is scheduled before Ratification.

## Acceptance Criteria

- Authoring workspace is separate from Source Inbox.
- UI follows Unsloth-like interaction grammar at the pattern level only.
- Candidate table supports validation state, editing, rejection, regeneration, and queue handoff.
- Ratification queue is visible as the bridge to scheduling.
- Mobile layout preserves source selection, run status, and candidate validation without overlap.

## Definition Of Done

- [x] Data model changes applied and migrated, or explicitly not needed.
- [x] API endpoints implemented with documented contracts, or explicitly not needed.
- [x] All named UI states implemented: success, empty, loading-ready, error path, permission-denied/source-ineligible placeholder path, and edge states.
- [x] Permissions enforced at the API layer, not only the UI, when permissions apply.
- [x] Migration / backward-compatibility behavior verified.
- [x] Unit tests pass.
- [x] Workflow acceptance test passes.
- [x] Docs updated: README, API reference, user-facing docs, or architecture docs as applicable.
- [x] Invariants checked: data integrity, idempotency, no orphaned records, no dangling references, and project-specific invariants.

## Open Questions Before `ready`

- Resolved: SYN-019 landed before this slice.
- Resolved: final palette/token update remains independent because the workspace uses semantic tokens.
