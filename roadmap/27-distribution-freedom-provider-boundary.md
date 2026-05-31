# SYN-021 Distribution Freedom And Provider Boundary

Back-reference: [00-matrix.md](./00-matrix.md)

Status: `done`

## Scope

Protect distribution freedom for MIT/open-core and future premium online offerings. Add explicit provider boundaries for optional external authoring tools, dependency/license guardrails for core packages, and documentation that AGPL or stronger-licensed implementation code cannot be copied or required in Synapse core.

## Out Of Scope

Legal advice, final licensing strategy, hosted premium implementation, and any direct Unsloth Studio integration.

## Data Model Changes

No durable learning data model changes.

## API Changes

- Define `AuthoringRecipeProvider` interface as an optional adapter seam.
- Add provider capability metadata: supported source types, prompt formats, local/cloud requirement, license note, availability.
- Core Authoring pipeline remains usable without any external provider.

Error contracts:

- `provider_unavailable`
- `provider_license_blocked`
- `provider_output_invalid`

## UI States

Success: native provider available; optional providers listed only when installed/enabled.
Empty: no external providers installed.
Loading: provider discovery.
Error: provider unavailable or invalid output.
Permission-denied: provider blocked by policy or unavailable under distribution mode.
Edge states: optional provider removed after prior runs; native pipeline still works.

## Migration / Backward Compatibility

No migration. Optional providers must not be required to open existing Study Contexts or review existing Retrieval Facets.

## Permissions Model

Provider output is draft material only. Provider availability does not grant permission to bypass Ratification, Provenance Ledger, or backend validation.

## Test Plan

- Dependency guard test for forbidden core imports or copied provider paths.
- Provider interface tests using a fake optional provider.
- Native pipeline availability test with no external providers installed.
- Documentation check for distribution freedom constraints.

## Workflow Acceptance Test

1. User opens Authoring workspace with no external providers installed.
2. System shows native Authoring pipeline as available.
3. Edge condition: optional provider discovery fails or is disabled by policy.
4. System hides or marks the optional provider unavailable and keeps native authoring usable.
5. Invariant: no required Synapse package imports external provider implementation code, and generated output from any provider still enters Ratification queue.

## Acceptance Criteria

- Core authoring works without external providers.
- Optional provider seam exists without provider lock-in.
- License/dependency guardrails are documented and testable.
- Stronger-licensed tools may inform integration but are not copied into core.
- Future premium online deployment is not blocked by core dependency choices made in this slice.

## Definition Of Done

- [x] Data model changes applied and migrated, or explicitly not needed.
- [x] API endpoints implemented with documented contracts, or explicitly not needed.
- [x] All named UI states implemented: native provider success, empty external-provider list, discovery-ready state, policy-blocked provider tests, and invalid-provider edge state.
- [x] Permissions enforced at the API layer, not only the UI, when permissions apply.
- [x] Migration / backward-compatibility behavior verified.
- [x] Unit tests pass.
- [x] Workflow acceptance test passes.
- [x] Docs updated: README, API reference, user-facing docs, or architecture docs as applicable.
- [x] Invariants checked: data integrity, idempotency, no orphaned records, no dangling references, and project-specific invariants.

## Open Questions Before `ready`

- Resolved: first enforcement is a dependency/import scanner plus documentation. Legal review remains out of scope.
