# SYN-001 Testable Monorepo Foundation

Back-reference: [00-matrix.md](./00-matrix.md)

Status: `ready`

## Scope

Create the TypeScript local monorepo skeleton and the test harness that all later tracer bullets use. This slice delivers no product behavior; it proves module seams, dependency direction, and repeatable commands. It also guards the central intra-domain rule that the Flashcard domain must not import Model Gateway or Learning Copilot, and the frontend/backend rule that web owns Learning experience while backend/domain modules own Learning truth.

Assumed starting stack: `pnpm` workspaces, TypeScript, Vitest for domain/server tests, Playwright for workflow tests, Vite + React for `web`, and a local Node server module. Framework choices can be revised by ADR before implementation if rejected.

## Out Of Scope

No real persistence, no real web workflow, no Model Gateway adapter, no LangGraph adapter, no Voice adapter. These begin in later slices.

## Data Model Changes

No product data model. Test fixtures may create in-memory sample records only.

## API Changes

Public package seams:

- `@synapse/domain`
- `@synapse/server`
- `@synapse/web`
- `@synapse/adapters`
- `@synapse/contracts`
- `@synapse/ui-system`

No HTTP endpoints yet.

Error contracts: package import or dependency-direction failures fail tests.

## UI States

Success: placeholder web shell renders.
Empty: shell has no Study Context selected.
Loading: not needed.
Error: shell can render a generic startup error placeholder.
Permission-denied: not applicable.
Edge states: missing package build fails typecheck; forbidden intra-domain import fails dependency-direction tests.

## Migration / Backward Compatibility

No migration from `sre_engine`. The old repo is read-only reference material.

## Permissions Model

Local single-user; no auth. Dependency-direction checks are the relevant enforcement gate.

## TDD Plan

1. RED: write a package import test that imports the public interfaces from each workspace package and fails before scaffolding.
2. GREEN: scaffold minimal packages.
3. RED: write dependency-direction test preventing `domain` from importing `server`, `web`, or `adapters`.
4. GREEN: add package config and lint/test rule.
5. RED: write a frontend/backend seam test preventing `web` from importing domain internals or adapters directly.
6. GREEN: add package-boundary rule and a `contracts` package for frontend-consumable API shapes.
7. RED: write intra-domain dependency test preventing `flashcard` from importing `model-gateway` or `learning-copilot`.
8. GREEN: add module-boundary rule.
9. RED: write a Playwright smoke test for the empty web shell.
10. GREEN: render minimal shell.

## Workflow Acceptance Test

1. Developer runs the documented install command.
2. System installs workspace dependencies.
3. Developer runs typecheck and tests.
4. Edge condition: a forbidden `domain -> adapters` import, a forbidden `web -> domain/internal` import, and a forbidden `flashcard -> model-gateway` import are introduced in fixtures.
5. System fails the dependency-direction test with a clear message.
6. Invariant: product modules can only be reached through public package interfaces, and frontend changes cannot alter Learning truth without crossing backend/domain contracts.

## Acceptance Criteria

- Workspace commands exist for `test`, `typecheck`, and `test:workflow`.
- Public package imports work.
- Dependency-direction test fails on forbidden imports.
- Frontend/backend seam test fails if web imports Learning truth internals or adapters directly.
- Intra-domain dependency test fails on `flashcard -> model-gateway` or `flashcard -> learning-copilot`.
- Empty web shell smoke test passes.
- `SYN-001` can be used as the base for later red-green-refactor work.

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

None. Stack assumption is accepted for the first scaffold unless superseded by ADR.
