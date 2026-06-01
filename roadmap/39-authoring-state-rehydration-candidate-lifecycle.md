# SYN-033 - Authoring State Rehydration And Candidate Lifecycle

Back-reference: `roadmap/00-matrix.md`, row `SYN-033`.

Status: `done`

## Scope

Make Authoring a durable production workflow instead of a transient UI panel:

- reload latest preview, run, valid candidates, rejected candidates, and candidate statuses from backend state;
- persist candidate lifecycle states: draft, valid, rejected, queued for Ratification, ratified, superseded;
- persist Ratification queue handoff instead of relying on React state;
- preserve generated candidate source anchors, Answer Keys, prompt format policy, validation issues, and model trace ids;
- support navigation away, browser reload, and app restart without losing Authoring context.

## Out Of Scope

- User-editable Versioned skill asset editor is deferred.
- External recipe provider marketplace is deferred.
- PDF/OCR ingestion adapters are deferred unless already present behind Source Ingestion.
- Bulk moderation and collaborative authoring are deferred.

## Data Model Changes

Expected additions or hardening:

- `authoring_runs` query by Study Context and latest status;
- `authoring_candidates.status`;
- `authoring_candidates.status_updated_at`;
- optional `ratification_queue_entries` if queue membership should be separate from candidate records;
- idempotency key for candidate-to-queue handoff.

Candidate status transitions must be explicit and irreversible where appropriate:

```text
draft -> valid -> queued_for_ratification -> ratified
draft -> rejected
valid -> rejected
queued_for_ratification -> superseded
```

## API Changes

Add or harden Authoring routes:

- `GET /api/authoring/workspace?studyContextId=...`
- `POST /api/authoring/preview`
- `POST /api/authoring/runs`
- `GET /api/authoring/runs/:id`
- `GET /api/authoring/runs/:id/candidates`
- `POST /api/authoring/candidates/:id/queue`
- `PATCH /api/authoring/candidates/:id`

All responses must include durable status and validation state.

Error contracts:

- missing source;
- stale source fingerprint;
- invalid candidate;
- candidate already queued;
- candidate already ratified;
- source not eligible under current Study Context mode.

## UI States

- Success: Authoring reloads the latest run and candidate queue from backend state.
- Empty: no source selected, no eligible chunks, or no previous run.
- Loading: workspace, preview, generation, candidate edit, and queue handoff.
- Error: source missing, model unavailable, run failed, save failed, stale candidate.
- Permission-denied: source not eligible for Authoring under current Study Context mode.
- Edge states: partial generation, invalid Choice distractor rationale, invalid Cloze span, queued candidate, already-ratified candidate, stale run after source change, app restart during generation.

## Migration / Backward Compatibility

Existing authoring candidates without status should migrate to `valid` or `rejected` based on stored validation result. Existing local UI-only queue state cannot be recovered and should be treated as not queued unless ratified facets already exist.

## Permissions Model

The API layer validates candidate status transitions and source eligibility. Frontend controls may hide invalid actions, but backend remains authoritative.

## Test Plan

- Store migration tests for candidate status defaults.
- Route tests for workspace rehydration and candidate transition errors.
- Idempotency tests for queue handoff.
- Playwright workflow for generate -> reload -> queue -> restart -> status still queued.
- Edge test for stale source fingerprint.

## Workflow Acceptance Test

1. User opens a Deck with one normalized source.
2. User runs Authoring and receives one valid Recall candidate, one valid Cloze candidate, and one rejected Choice candidate.
3. System persists the run and candidates.
4. Edge condition: user reloads the browser before sending any candidate to Ratification.
5. System rehydrates the same run with the same valid/rejected statuses and source anchors.
6. User sends one valid candidate to Ratification queue.
7. User restarts the app.
8. Invariant: the queued candidate remains queued exactly once, the rejected candidate remains rejected, and no Scheduler state exists before Ratification.

## Acceptance Criteria

- Authoring workspace state is backend-rehydratable.
- Candidate lifecycle is durable and typed.
- Queue handoff is idempotent.
- UI no longer treats local component state as the source of Ratification status.
- Source anchors and Answer Keys survive reload/restart.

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

- Decide whether Ratification queue entries are separate records or candidate status values. Recommended assumption: candidate status is enough unless multiple queue destinations are introduced.
