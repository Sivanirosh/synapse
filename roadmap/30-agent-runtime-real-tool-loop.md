# SYN-024 - Agent Runtime Real Tool Loop

Back-reference: `roadmap/00-matrix.md`, row `SYN-024`.

Status: `completed`

## Source-Code Grounding

Before implementation, read these retrieved sources:

- `~/.opensrc/repos/github.com/vercel/ai/main/content/docs/03-agents/02-building-agents.mdx`
- `~/.opensrc/repos/github.com/vercel/ai/main/content/docs/03-agents/04-loop-control.mdx`
- `~/.opensrc/repos/github.com/vercel/ai/main/content/docs/03-agents/06-tool-approvals.mdx`
- `~/.opensrc/repos/github.com/vercel/ai/main/architecture/stream-text-loop-control.md`
- `~/.opensrc/repos/github.com/vercel/ai-chatbot/main/app/(chat)/api/chat/route.ts`
- `~/.opensrc/repos/github.com/vercel/ai-chatbot/main/app/(chat)/api/chat/schema.ts`
- `~/.opensrc/repos/github.com/langchain-ai/langgraphjs/main/docs/docs/concepts/persistence.md`
- `~/.opensrc/repos/github.com/langchain-ai/langgraphjs/main/docs/docs/agents/human-in-the-loop.md`

Use AI SDK as source truth for the in-process tool loop and approval semantics. Use LangGraph as source truth for checkpoint and resume concepts. Do not make LangGraph state the source of Study memory.

## Scope

Replace the current model-backed runtime that emits synthetic tool events with a real Agent Runtime adapter that:

- lets the model call Read and Proposal tools through Tool Registry;
- pauses Commit tools until learner approval or Ratification;
- emits checkpoint-compatible events;
- resumes user turns and approval decisions;
- removes regex-derived tool requests.

This slice may use AI SDK `ToolLoopAgent` or equivalent `streamText` loop behind Synapse's Agent Runtime interface. The interface must remain compatible with a future LangGraph adapter.

## Out of Scope

- Production LangGraph database checkpointer.
- Multi-agent routing and subagents.
- Cloud tracing or hosted workflow runtime.
- Autonomous Commit tools without explicit learner approval.

## Data Model Changes

May add or refine adapter-owned thread/checkpoint records:

- thread ID;
- checkpoint ID;
- workflow ID;
- Study Context ID;
- event sequence;
- approval request/response state.

These records are Thread memory only. They must not replace Study memory, Learning evidence, Scheduler state, Provenance Ledger decisions, or Ratification records.

## API Changes

Agent Runtime module:

- `startWorkflow(input)` must execute a real tool loop.
- `continueWorkflow(input)` must support `user-turn` and `approval-decision`.
- `getCheckpoint(query)` must expose checkpoint state sufficient for resume.

Server route behavior:

- Chat and Review follow-up routes receive Agent Runtime events and map them into typed Chat turn events.
- Approval response route resumes the Agent Runtime rather than mutating directly.

Error contracts:

- `agent_runtime_unavailable`
- `tool_input_invalid`
- `tool_denied`
- `approval_required`
- `checkpoint_not_found`

## UI States

- Success: grounded assistant turn with visible tool/proposal/approval state.
- Empty: thread has no messages yet.
- Loading: agent loop in progress.
- Error: model/tool/runtime failure.
- Permission-denied: Commit tool attempted without approval or outside Study Context.
- Edge states: approval denied; stale approval response; checkpoint missing; local model unavailable.

## Migration / Backward Compatibility

Existing deterministic Agent Runtime fixtures must keep working for tests. Existing chat threads with old event shape should be read as completed text-only threads or discarded by documented migration logic if no durable user data exists.

## Permissions Model

Tool Registry enforces mutation classes at the API layer:

- Read tools inspect permitted Study Context state.
- Proposal tools create drafts only.
- Commit tools require explicit learner approval or Ratification.

## Test Plan

- Agent Runtime adapter tests for read, proposal, commit approval, denial, resume, and checkpoint missing.
- Tool Registry tests for mutation class enforcement.
- Chat route tests for event mapping.
- Boundary tests: LangGraph and AI SDK imports stay in adapters.
- Workflow acceptance test below.

## Workflow Acceptance Test

1. User opens Chat inside a Study Context with one normalized source and one ratified Retrieval Facet.
2. User asks, "What should I practice next from this source?"
3. Agent Runtime calls a Read tool, then a Proposal tool for a candidate Retrieval Facet.
4. Edge condition: model calls a Commit tool to ratify the proposal without approval.
5. Tool Registry rejects execution and Agent Runtime emits an approval request.
6. User denies approval; Agent Runtime resumes and explains that no durable change was made.
7. User asks again and approves a Ratification proposal.
8. System resumes from checkpoint and sends the candidate to Ratification.
9. Invariant: no scheduled Retrieval Facet exists before approval/Ratification, and Chat never mutates Scheduler state directly.

## Acceptance Criteria

- Synthetic regex-based tool events are removed.
- Tool loop behavior is owned by Agent Runtime.
- Approval decisions can pause and resume a thread.
- Thread memory remains separate from Study memory.
- Implementation notes cite the retrieved AI SDK, Vercel Chatbot, and LangGraph sources.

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

`SYN-023` should be done first so Agent Runtime consumes structured model stream semantics rather than the flattened compatibility interface.

