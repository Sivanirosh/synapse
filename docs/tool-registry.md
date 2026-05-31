# Tool Registry

Tool Registry is the governed tool seam used by Agent Runtime. It exposes
named tools with an explicit mutation class so Chat and future agent workflows
can inspect or propose work without blurring authority boundaries.

The generic contract lives at `@synapse/domain/tool-registry`. Adapter-owned
tool sets are exported from `@synapse/adapters`.

## Mutation Classes

- `read`: inspect permitted Study memory; no drafts and no durable mutation.
- `proposal`: create candidate study actions; cannot schedule or promote
  authority.
- `commit`: mutate durable state only with explicit learner approval or
  Ratification.

Only `read` tools exist in the first registry.

## Execution Scope

Tool calls carry:

- `toolName`
- `scope.studyContextId`
- optional `scope.now`
- structured JSON `arguments`

Read tools reject missing Study Context scope. `statistics.read` also requires
`scope.now` or `arguments.now` so Statistics stay deterministic.

## Initial Read Tools

`createStudyMemoryReadToolRegistry(store)` registers:

- `studyContext.read`: Study Context identity, mode, and Study language.
- `sourceContext.read`: normalized sources plus Provenance Ledger
  classification and authority eligibility.
- `retrievalFacets.read`: scheduled Retrieval Facets and their scheduler state.
- `statistics.read`: backend-owned Statistics for the scoped Study Context.

The registry does not register proposal or commit tool names. Calls such as
`retrievalFacet.propose` or `retrievalFacet.ratify` fail with
`tool_not_registered` until later slices add their governed mutation classes.

## Boundary

Read tools consume existing backend/domain read contracts. They must not append
Learning evidence, create Concepts, create candidate Retrieval Facets, ratify
Retrieval Facets, promote sources, or update Scheduler state.
