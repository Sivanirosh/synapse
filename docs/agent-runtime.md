# Agent Runtime

Agent Runtime is Synapse's product-owned seam for stateful AI workflows. It
owns Thread memory behavior such as workflow events, interruptions, approval
requests, and checkpoint/resume state. It does not own Study memory.

The public contract lives at `@synapse/domain/agent-runtime`. Implementations
live behind adapters, starting with `createDeterministicAgentRuntime` in
`@synapse/adapters` for tests and local workflow development.

## Runtime Events

Runtime events are provider-neutral and carry the active `workflowId`,
`threadId`, `checkpointId`, and optional `studyContextId`.

- `output`: assistant-facing text emitted by the workflow.
- `tool-request`: a governed request for a named tool plus JSON arguments.
- `interrupt`: resumable workflow pause, usually waiting for tool results or a
  human decision.
- `approval-request`: a human approval boundary for Ratification or Commit-tool
  behavior.

Approval requests include:

- `id`: stable approval request id.
- `requiredFor`: `commit-tool` or `ratification`.
- `toolCallId`: tool call being approved.
- `toolName`: governed tool name.
- `proposedAction`: learner-readable action summary.
- `arguments`: structured JSON input for the proposed action.

Approved Commit-tool execution uses a Tool Registry request-level approval
token derived from this event. Approval must not be supplied as raw model
arguments.

## Checkpoint Boundary

Checkpoints are Thread memory. They preserve workflow continuity for one Chat
or agent thread:

- `threadId`
- `checkpointId`
- `workflowId`
- optional `studyContextId`
- latest `userTurn`
- presentation/model metadata
- latest runtime events

Checkpoints must not be treated as durable Study memory. Scheduler state,
Learning evidence, Provenance decisions, Retrieval Facets, Statistics, and Open
Learner Model state remain backend/domain truth and must be read or mutated
through governed domain contracts.

## Adapter Boundary

LangGraph is accepted as a future implementation detail behind Agent Runtime,
not as a product dependency. Boundary checks reject LangGraph imports outside
`packages/adapters/src`.

The deterministic adapter exists so product behavior can be tested without a
real LangGraph graph or model call. Future LangGraph support should implement
the same `AgentRuntime` interface and keep LangGraph checkpoint state separate
from Synapse Study memory.
