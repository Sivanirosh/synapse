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

The first registries expose Read tools, one Proposal tool, and one Commit tool
behind explicit learner approval.

## Execution Scope

Tool calls carry:

- `toolName`
- `scope.studyContextId`
- optional `scope.now`
- optional request-level `approval`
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

## Initial Proposal Tool

`createStudyActionProposalToolRegistry(store)` registers all initial Read tools
plus:

- `retrievalFacet.propose`: creates a Concept plus one candidate Retrieval
  Facet draft from `conceptSeed`, `expectedRecall`, and `sourceAnchorIds`.

`retrievalFacet.propose` validates that every source anchor belongs to the
scoped Study Context and is authority-eligible before it creates any draft. It
returns `requiresRatification: true` and `scheduled: false`.

The Proposal registry still does not register commit tool names. Calls such as
`retrievalFacet.ratify` or `source.promoteToAuthority` fail with
`tool_not_registered` until the Commit-tool slice adds an approval gate.

## Initial Commit Tool

`createStudyCommitToolRegistry(store)` registers all initial Read tools, the
initial Proposal tool, plus:

- `retrievalFacet.ratify`: ratifies one candidate Retrieval Facet into a
  scheduled Retrieval Facet.

Commit tools require request-level approval:

```ts
approval: {
  approvalRequestId: "approval_1",
  approved: true,
  approvedBy: "learner",
  approvedAt: "2026-01-02T08:29:00.000Z",
  toolName: "retrievalFacet.ratify"
}
```

Approval supplied inside `arguments` is ignored and cannot authorize a Commit
tool. This keeps raw model output from masquerading as learner approval.

`retrievalFacet.ratify` also verifies that the candidate belongs to the scoped
Study Context before calling the durable Ratification contract.

## Boundary

Read tools consume existing backend/domain read contracts. They must not append
Learning evidence, create Concepts, create candidate Retrieval Facets, ratify
Retrieval Facets, promote sources, or update Scheduler state.

Proposal tools may create draft study state through existing domain contracts.
They must not ratify candidates, create scheduled Retrieval Facets, promote
source authority, or update Scheduler state.

Commit tools may mutate durable backend-owned Learning truth only after an
explicit learner approval token. The first Commit tool schedules a Retrieval
Facet only through Ratification; it does not create or edit candidates itself.
