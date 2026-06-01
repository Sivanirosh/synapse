# Study Context Chat

Chat is a Learning experience surface scoped to a Study Context. It can inspect
backend-owned Learning truth through governed tools, create draft proposals,
and surface approval requests. It does not own Scheduler state, Learning
evidence, Provenance decisions, Retrieval Facets, or Statistics.

## Route Contract

`createChatTurnRoute(request)` accepts:

- `agentRuntime`
- `toolRegistry`
- `studyContextId`
- `body.userTurn`
- optional `body.threadId`
- optional `body.now`

The grounded mode starts an Agent Runtime workflow and maps runtime events into
frontend-consumable Chat events:

- `grounded-response`: assistant text from runtime output.
- `tool-result`: Read tool output.
- `proposal`: Proposal tool output, such as `retrievalFacet.propose`.
- `approval-request`: pending learner approval for Ratification or Commit-tool
  behavior.

Commit tools are not executed by grounded Chat without request-level learner
approval. The first grounded flow surfaces approval requests so the UI can ask
the learner before any durable mutation.

## Pedagogy Loop Reuse

When `body.mode = "tutor"`, Chat delegates the learner turn to the existing
Learning Copilot tutor-turn path. It uses `nextTutorTurn` and records Efficacy
evidence through that module, instead of defining a separate Chat-only tutoring
policy.

This keeps direct-answer handling consistent during active retrieval practice:
first-turn direct answers remain blocked by the pedagogy loop unless the
escalation state allows them.

## Thread Memory Boundary

Agent Runtime checkpoints are Thread memory. They preserve conversation
continuity with `threadId`, `checkpointId`, workflow events, and transient
metadata. They are not Study memory.

Study memory remains backend/domain truth:

- Learning evidence
- Provenance Ledger state
- Retrieval Facets and candidates
- Scheduler state
- Statistics and Open Learner Model

Chat reads or mutates Study memory only through the Tool Registry and existing
domain contracts. A Proposal tool may create draft candidates; a Commit tool
requires explicit approval before durable mutation.

## UI Contract

The browser shell renders Chat states from frontend-consumable contracts:

- Grounded answer
- Proposal draft
- Approval required
- Scaffolded tutor turn

The Study Chat tab also owns the presentation mechanics around those states:

- Markdown, tables, fenced code blocks, and math are rendered in the browser as
  display concerns only.
- Assistant responses expose copy and regenerate actions. Regeneration resends
  the prior learner turn through the same Chat route instead of mutating Study
  memory directly.
- Tool results, proposals, and approval requests render as inspectable event
  cards so learner-visible grounding is not hidden in diagnostics.
- The composer auto-resizes, supports IME composition, and keeps voice transcript
  routing as a transport action.
- Local model readiness is visible in Chat, but Settings remains the model setup
  and runtime control surface.

The frontend owns layout, interaction model, and visual language. It consumes
contracts and UI-system tokens, not learning-domain internals or adapters.
