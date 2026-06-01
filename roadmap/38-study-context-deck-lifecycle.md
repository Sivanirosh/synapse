# SYN-032 - Study Context Deck Lifecycle

Back-reference: `roadmap/00-matrix.md`, row `SYN-032`.

Status: `done`

## Scope

Expose Study Contexts as learner-facing Decks while preserving backend vocabulary and authority:

- create a Deck from Home;
- rename a Deck;
- archive/delete a Deck with confirmation and API-layer checks;
- open a Deck into Source Inbox, Authoring, Review, Chat, and Insights;
- show first-run empty state with a clear source-material entry point;
- show Deck summaries derived from backend projections, not frontend guesses.

## Out Of Scope

- Nested folders, cloud sharing, collaboration, and account-level workspace management are deferred.
- Legacy import/export is still `DEF-005`.
- Backup/export/restore is SYN-036.

## Data Model Changes

Use existing Study Context persistence where possible.

Allowed additions:

- archived/deleted status for Study Contexts if physical deletion would orphan learning evidence;
- learner-facing display name and optional description;
- created/updated timestamps if absent from persisted Study Context records.

Physical deletion must not leave orphaned source records, Retrieval Facets, Scheduler state, or Learning evidence references. If safe deletion is not possible, implement archive first and document physical deletion as deferred.

## API Changes

Add or harden Study Context routes:

- `GET /api/study-contexts`
- `POST /api/study-contexts`
- `PATCH /api/study-contexts/:id`
- `DELETE /api/study-contexts/:id` or `POST /api/study-contexts/:id/archive`
- `GET /api/dashboard`

Responses should use contract-shaped Deck summaries for the frontend while keeping backend Study Context identifiers stable.

Error contracts:

- duplicate or empty Deck name;
- missing Study Context;
- archive/delete blocked by active review or unsupported physical deletion;
- validation issues.

## UI States

- Success: Home shows real Deck cards with due count, card count, source count, last studied, and primary action.
- Empty: first-run Home has no demo data and guides the learner to create a Deck or add source material.
- Loading: Home and Deck detail wait on dashboard/context routes.
- Error: failed create/rename/delete surfaces inline and keeps current data visible.
- Permission-denied: local single-user app has no auth; destructive actions still require explicit user confirmation.
- Edge states: duplicate names, archived Deck hidden from default Home, Deck with no sources, Deck with sources but no ratified cards, Deck with ratified cards but nothing due.

## Migration / Backward Compatibility

Existing Study Contexts from earlier development databases must appear as Decks. Demo contexts, when explicitly loaded, should be marked as sample/demo and removable without affecting normal data.

## Permissions Model

No multi-user permissions. The API layer must enforce that source, authoring, review, chat, and statistics calls reference an existing non-archived Study Context unless the route explicitly supports archived views.

## Test Plan

- Store tests for create/rename/archive/reload.
- Route tests for validation and missing-context errors.
- Dashboard projection tests for Deck summaries.
- Home UI tests for empty, no-source, no-card, due, and error states.
- Playwright workflow for create Deck -> add source entry point -> reload -> Deck still present.

## Workflow Acceptance Test

1. User starts from a clean persistent runtime.
2. System shows an empty Home with no demo Decks.
3. User creates a Deck named "Bayes revision".
4. System persists the Study Context and Home shows one Deck with zero sources, zero cards, and zero due.
5. Edge condition: user tries to create another Deck with the same name.
6. System rejects the duplicate with a validation message and keeps the original Deck unchanged.
7. User restarts the app and opens Home.
8. Invariant: exactly one Deck exists, it has the same backend Study Context id, and no Scheduler state or source records were created by Deck creation alone.

## Acceptance Criteria

- Learner-facing Home uses Deck language while API/domain retains Study Context language.
- First-run state is empty and intentional.
- Deck CRUD is durable across reload and restart.
- Deck summaries are backend projections.
- No frontend code reimplements scheduling, due counts, or learning-state calculations.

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

## Implementation Notes

- Implemented archive-only deletion for Decks; physical deletion remains deferred until orphan-free source/facet/scheduler/evidence deletion semantics are designed.
- Verified Deck creation creates no Source Inbox entries, normalized sources, Concepts, scheduled Retrieval Facets, Scheduler state, or Learning evidence.
- Verified durable create, rename, archive, open, and reload/restart behavior through store, route, web data-client, and Playwright workflow tests.

## Open Questions Before `ready`

- Decide whether delete means archive-only for now. Recommended assumption: archive-only until a physical deletion invariant is explicitly designed.
