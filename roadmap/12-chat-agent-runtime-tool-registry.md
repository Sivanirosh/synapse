# SYN-012 Chat Agent Runtime And Tool Registry

Back-reference: [00-matrix.md](./00-matrix.md)

Status: `planned`

## Scope

Introduce Study Context-aware Chat tab, Agent Runtime seam, Tool Registry, and read/proposal/commit tool classes using fake Agent Runtime first. This slice proves grounded chat behavior, learner approval before durable mutations, and reuse of the Learning Copilot Pedagogy loop when the learner asks for direct answers in a study context.

## Out Of Scope

Production LangGraph adapter, long-running multi-agent workflows, cloud tracing, autonomous source ingestion, autonomous Ratification, and a separate chat-only tutoring policy.

## Data Model Changes

Tables or projections:

- `chat_threads`
- `thread_checkpoints` or adapter-owned equivalent
- optional `agent_tool_calls`

Learning evidence is written only through domain Commit tools.
Efficacy evidence is written only through the Learning Copilot Pedagogy loop.

## API Changes

Public module interfaces:

- `AgentRuntime.runThread(input)`
- `ToolRegistry.call(toolName, args, mutationClass)`

Server endpoints:

- `POST /study-contexts/:id/chat/threads`
- `POST /chat/threads/:id/messages`
- `POST /agent/commit-requests/:id/approve`

Error contracts: unknown tool, forbidden mutation class, missing approval, stale approval request, model unavailable.

## UI States

Success: chat response grounded in Study Context.
Empty: no thread messages.
Loading: agent running.
Error: model/tool failure.
Permission-denied: Commit tool requires approval.
Edge states: proposal created but approval declined.

## Migration / Backward Compatibility

No migration from `sre_engine` chat history. Thread memory starts fresh.

## Permissions Model

Read tools inspect permitted Study Context state. Proposal tools create drafts. Commit tools require explicit learner approval or Ratification.

## TDD Plan

1. RED: fake Agent Runtime calls Read tool to summarize active Study Context.
2. GREEN: implement Tool Registry read path.
3. RED: Proposal tool creates candidate Retrieval Facet without schedule.
4. GREEN: implement proposal path.
5. RED: Commit tool without approval is rejected.
6. GREEN: add approval gate.
7. RED: direct-answer study request routes through Learning Copilot Pedagogy loop instead of a chat-local prompt.
8. GREEN: wire the Chat tab to reuse the Pedagogy loop.

## Workflow Acceptance Test

1. User opens Chat tab inside a Study Context.
2. User asks "What should I practice from this source?"
3. Agent Runtime reads Source summary and proposes a candidate Retrieval Facet.
4. Edge condition: agent tries to ratify it without approval.
5. Tool Registry rejects the Commit tool call and creates an approval request instead.
6. User asks for the direct answer to a ratified Retrieval Facet.
7. Chat tab routes the request through Learning Copilot and receives a scaffolded tutor turn.
8. Invariant: no scheduled Retrieval Facet exists until learner approves Ratification, and chat does not own a separate tutoring policy.

## Acceptance Criteria

- Chat tab is Study Context-aware.
- Tool classes enforce read/proposal/commit behavior.
- Agent Runtime is behind a replaceable seam.
- Thread memory is separate from Study memory.
- Study-context direct-answer requests reuse the Learning Copilot Pedagogy loop.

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

- Minimal first tool list.
- LangGraph adapter package/version selection.
- Thread retention and deletion behavior.
