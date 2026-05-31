# SYN-026 - Local HTTP Route Modules

Back-reference: `roadmap/00-matrix.md`, row `SYN-026`.

Status: `completed`

## Source-Code Grounding

Before implementation, read these retrieved sources:

- `~/.opensrc/repos/github.com/vercel/ai-chatbot/main/app/(chat)/api/chat/route.ts`
- `~/.opensrc/repos/github.com/vercel/ai-chatbot/main/app/(chat)/api/chat/schema.ts`
- `~/.opensrc/repos/github.com/vercel/ai-chatbot/main/lib/ai/providers.ts`

Use Vercel Chatbot as source truth for route locality: request validation, stream construction, persistence finish behavior, and provider indirection are local to the route. Do not import Next.js patterns directly into Synapse.

## Scope

Split local HTTP transport from route behavior:

- local listener parses HTTP and dispatches;
- route modules own request validation, response mapping, and error contracts;
- composition root injects store, Model Gateway, Agent Runtime, Tool Registry, and time/test fixtures.

Route groups:

- Study Context and Source Inbox;
- Authoring;
- Review and Feedback;
- Chat and Review follow-up;
- Statistics/Open Learner Model/Semantic Memory;
- Settings/Model status;
- Voice transcript routing.

## Out of Scope

- Hosted deployment routes.
- Auth/session model.
- Replacing the local web server framework.
- Changing frontend contracts beyond necessary route error normalization.

## Data Model Changes

No durable model changes. Route modules may add request/response DTO types in contracts.

## API Changes

Endpoint paths should remain stable from `SYN-022`. Any changed endpoint must provide a compatibility redirect/alias or a documented migration.

Every route module must define:

- request shape;
- response shape;
- error codes;
- required injected modules;
- scope checks.

## UI States

- Success: frontend receives same data through HTTP client.
- Empty: route modules preserve empty lists/no-due/no-candidates semantics.
- Loading: frontend loading behavior unchanged.
- Error: error codes and messages are stable and documented.
- Permission-denied: scope-denied responses use stable codes.
- Edge states: missing Study Context, stale Feedback job, model unavailable, invalid candidate, missing checkpoint.

## Migration / Backward Compatibility

The old `local-api.ts` dispatcher may remain as a compatibility shell during the slice but must be thin by completion.

## Permissions Model

All Study Context scope, Semantic Memory query scope, Commit tool approval, and Ratification guards are enforced inside route modules or lower backend modules, never only in the frontend.

## Test Plan

- Route module tests for each route group.
- Local API smoke tests over real HTTP.
- Error contract tests.
- Frontend workflow test against local HTTP.
- Boundary tests still pass.

## Workflow Acceptance Test

1. Test starts local HTTP runtime with deterministic adapters.
2. User opens web app and loads Study Context list.
3. User runs Authoring, ratifies a candidate, starts Review, submits a Learner Response, and opens Chat follow-up.
4. Edge condition: Chat route receives a stale checkpoint ID.
5. Route module returns `checkpoint_not_found` without mutating Study memory.
6. User refreshes and Insights still load from the backend.
7. Invariant: local listener contains no domain-specific route behavior beyond dispatch, and frontend never imports backend internals.

## Acceptance Criteria

- `local-api.ts` is a thin transport adapter.
- Route behavior is grouped by domain vocabulary.
- Error contracts are documented and tested.
- Existing app workflows stay green.
- Implementation notes cite the Vercel Chatbot route sources read.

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

## Open Questions Before `ready`

`SYN-025` should be done or deliberately skipped before this starts, otherwise route splitting may move around unstable store implementation code.
