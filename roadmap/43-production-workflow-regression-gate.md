# SYN-037 - Production Workflow Regression Gate

Back-reference: `roadmap/00-matrix.md`, row `SYN-037`.

Status: `done`

## Scope

Create the release-blocking workflow gate that prevents the current "test mode" failures from returning:

- empty install with no demo data;
- durable Deck creation;
- source ingestion;
- Authoring run and candidate rehydration;
- durable Ratification queue handoff;
- ratify-to-Home projection;
- ratify-to-Review queue;
- learner answer, feedback fallback, and Memory outcome;
- restart persistence;
- fixture-disabled normal runtime;
- local model unavailable/slow fallback.

## Out Of Scope

- Hosted CI matrix, installer QA, load testing, and paid-tier deployment checks are deferred.
- Visual regression system is optional unless already available.
- New product features are outside this slice.

## Data Model Changes

No direct data model changes. This slice may reveal required fixes in earlier slices, but it should not create new Learning truth concepts.

## API Changes

No new API endpoints are expected. This slice may require test harness hooks for:

- launching a clean persistent API;
- using deterministic model mode;
- simulating slow/unavailable local model;
- reading runtime health.

Test hooks must not be reachable as normal product features unless explicitly guarded.

## UI States

- Success: the full workflow reaches Home, Review, Insights, and Settings with persistent state.
- Empty: clean install starts empty.
- Loading: all route transitions tolerate backend latency.
- Error: unavailable model/API cases are recoverable.
- Permission-denied: storage or voice permission failures are covered where applicable.
- Edge states: restart mid-workflow, duplicate ratification, fixture mode disabled, slow feedback verdict.

## Migration / Backward Compatibility

The test suite should run against a clean database and at least one migrated database fixture from the previous schema when migrations exist.

## Permissions Model

Tests must verify API-layer enforcement for Study Context scope, Ratification-before-scheduling, fixture guard, and destructive data-management confirmations where implemented.

## Test Plan

- Add a production-readiness Playwright suite that starts the real local API and web app.
- Add restart/reload harness for persistence checks.
- Add fixture-disabled guard test for normal runtime.
- Add slow/unavailable model tests.
- Add full `pnpm check` or documented equivalent to the release gate.

## Workflow Acceptance Test

1. Test starts the app in normal persistent runtime with no demo flag and fixture mode disabled.
2. User creates a Deck, adds source text, runs Authoring, and queues one valid candidate.
3. User reloads the browser.
4. System rehydrates Deck, source, Authoring run, candidate, and queue state.
5. User ratifies the candidate.
6. Home shows one card due; Review starts that card.
7. Edge condition: local model is unavailable when the learner submits a written answer.
8. System records the Learner Response, shows feedback fallback, and allows manual Memory outcome.
9. User submits `Good`, then the whole app restarts.
10. Invariant: Home, Review, Statistics, Authoring history, Learning evidence, and Scheduler state all reflect the same single card and single Memory outcome; no demo content or fixture content appears.

## Acceptance Criteria

- A single documented command runs the production-readiness workflow gate.
- The gate fails if demo data appears in normal runtime.
- The gate fails if state disappears after reload or restart.
- The gate fails if Home/Review disagree after Ratification.
- The gate fails if normal runtime silently uses fixtures.
- The gate is part of the required closeout for production-readiness slices.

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

## Closeout Notes

- `pnpm test:production` is the documented production-readiness gate.
- The gate uses a clean persistent SQLite database, fixture-disabled HTTP data
  client, demo mode disabled, and an OpenAI-compatible local-model harness.
- The gate reloads before Ratification, restarts API and web after Review, and
  verifies that Home, Review, Statistics, Authoring, and API invariants agree on
  one ratified card and one Memory outcome.
