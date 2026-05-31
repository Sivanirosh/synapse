# SYN-022 - Production Frontend/Backend Wiring

Back-reference: `roadmap/00-matrix.md`, row `SYN-022`.

## Scope

Deliver the non-deferred gaps from `frontend-backend-wiring-audit.html` as production wiring:

- local HTTP runtime that composes persistence, local model gateway, agent runtime, tool registry, and existing route wrappers;
- web `DataClient` port with fixture and HTTP implementations;
- Home, Authoring, Review, Chat Dock, Chat tab, Insights, Settings, and Voice transcript UI calling the app data port;
- app-level workflow tests that run the browser against the local backend under constrained deterministic conditions.

## Out of Scope

- Language tutoring, exams, wiki, knowledge graph visualization, legacy import/export, and CAW remain `explicitly_deferred`.
- Hosted premium deployment, auth, sync, and cloud providers remain outside this slice.
- Full PDF/OCR/media ingestion is outside this slice; text and markdown source ingestion must be production-wired.

## Data Model Changes

No canonical Learning data model change is required. The slice may add frontend API DTOs and server-side view mapping, but durable Learning truth remains in `SynapsePersistenceStore`.

## API Changes

Add a local HTTP API surface over existing server route wrappers and store methods:

1. Health and model status.
2. Study Context list/get/language update.
3. Source Inbox add/list/normalize-backed workspace view.
4. Authoring asset list, preview, run, candidates, and Ratification handoff.
5. Review session start, Learner Response, async Feedback job, Memory outcome, Calibration outcome.
6. Chat Dock open/follow-up/send through Agent Runtime and Tool Registry.
7. Statistics, Open Learner Model, Semantic Memory status/query/rebuild.
8. Voice transcript routing into Review/Chat payloads.

Errors must return stable JSON with a code and message/issues. The frontend must display loading, empty, error, model-unavailable, no-due, and validation states.

## UI States

- Success: each primary screen renders data from the HTTP client.
- Empty: no contexts, no sources, no due review, no candidates, no semantic memory results.
- Loading: every HTTP-backed screen has a visible loading state.
- Error: route/network/model errors render recoverable messages.
- Permission-denied: voice permission and semantic scope denial have explicit UI states.
- Edge states: local model unavailable, feedback pending/failed/completed, candidate rejected, unratified candidate not scheduled.

## Migration / Backward Compatibility

Existing fixture-driven tests and UI previews must continue to work. The HTTP client is selected only when configured; fixtures remain a non-production fallback and test seam.

## Permissions Model

No multi-user permissions exist in this local-first slice. API-layer guardrails still enforce study-context scope, semantic query scope, and Ratification-before-scheduling.

## Workflow Acceptance Test

1. The test starts a deterministic local API and opens the real web app with the HTTP client enabled.
2. The app loads Home from backend Study Context and Statistics state.
3. The user adds markdown source material in Authoring and previews a native recipe.
4. The user starts Authoring; the local model produces Recall, Cloze, and Choice candidates.
5. The user sends a candidate to Ratification and ratifies it.
6. The user enters Review; the backend starts a Review session and renders a Prompt Instance.
7. The user writes an answer; the app persists a Learner Response and starts an async Feedback job.
8. Edge condition: the model verdict may be slow or unavailable; the app still allows manual Memory rating.
9. The user submits a Memory outcome; backend FSRS state and Statistics update.
10. The user opens a Review follow-up Chat Dock; it is anchored to Prompt Instance, Answer Key, Learner Response, Feedback Verdict when available, and source context.
11. The user opens Insights; Statistics, Open Learner Model, and Semantic Memory status come from backend routes.
12. Invariant: frontend does not import `@synapse/domain`, `@synapse/adapters`, or `@synapse/server`; generated candidates are not scheduled until Ratification; Scheduler state changes only through Memory outcomes.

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

## Open Questions

None blocking. Assume text/markdown source ingestion is the production target for this slice and PDF/OCR is a future source adapter.
