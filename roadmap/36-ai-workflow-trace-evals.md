# SYN-030 - AI Workflow Trace And Efficacy Evals

Back-reference: `roadmap/00-matrix.md`, row `SYN-030`.

Status: `completed`

## Source-Code Grounding

Before implementation, read these retrieved sources:

- `~/.opensrc/repos/github.com/langchain-ai/langgraphjs/main/docs/docs/concepts/persistence.md`
- `~/.opensrc/repos/github.com/langchain-ai/langgraphjs/main/docs/docs/concepts/memory.md`
- `~/.opensrc/repos/github.com/midday-ai/ai-sdk-tools/main/packages/devtools/README.md`
- `~/.opensrc/repos/github.com/midday-ai/ai-sdk-tools/main/packages/agents/README.md`
- `~/.opensrc/repos/github.com/assistant-ui/assistant-ui/main/packages/assistant-stream/README.md`
- `~/.opensrc/repos/github.com/continuedev/continue/main` source paths relevant to eval/check workflows, selected during implementation with `rg "eval|trace|check|tool"`.

Use these as source truth for event trace, replay, and devtool patterns. Synapse efficacy definitions remain in `docs/LLM-wiki`, ADR-0022, ADR-0024, and `CONTEXT.md`.

## Scope

Add an AI Workflow Trace and Efficacy Eval module that records and replays:

- prompt version;
- model/task operation;
- structured model output or stream events;
- tool calls and tool results;
- approval requests and responses;
- Feedback Verdict rubric outcome;
- Efficacy evidence links;
- local model availability/latency/error metadata.

This module supports tests and developer audit. It must not become the source of Learning truth.

## Out of Scope

- Full observability UI.
- Remote telemetry.
- Paid hosted eval dashboard.
- Replacing Learning evidence or Statistics.

## Data Model Changes

May add non-canonical trace tables/files:

- trace run;
- trace event;
- replay fixture metadata;
- eval rubric result.

Trace records must reference canonical IDs where available and remain deletable without data loss.

## API Changes

Module/server contracts:

- `recordAiWorkflowTrace(input)`
- `readAiWorkflowTrace(traceId)`
- `runAiWorkflowReplay(fixtureId)`
- `recordEfficacyEvalResult(input)`

Optional local HTTP endpoint for test/dev audit only:

- `GET /api/ai-traces/:traceId`
- `POST /api/ai-traces/replay`

## UI States

No production UI required.

- Success: development/audit view or test output can show trace/eval result.
- Empty: no trace recorded for workflow.
- Loading: replay/eval running.
- Error: replay fixture invalid or model unavailable.
- Permission-denied: trace reads cannot cross Study Context if exposed through local HTTP.
- Edge states: trace target deleted, model unavailable, approval denied, replay fixture from older prompt version.

## Migration / Backward Compatibility

Trace storage is optional and non-canonical. Old app data without traces remains valid. Deleting traces must not delete Learning evidence or Statistics.

## Permissions Model

Trace reads must be scoped to local user process and Study Context. If exposed in UI later, API-layer scope checks are required.

## Test Plan

- Trace schema and serialization tests.
- Replay fixture tests.
- Eval rubric tests for Feedback Verdict and tool-loop behavior.
- Workflow test with slow/unavailable local model.
- Deletion invariant tests proving traces are non-canonical.

## Workflow Acceptance Test

1. User submits a Learner Response that starts a Feedback job.
2. System records prompt version, Model Gateway task, partial/final model events, and validation result as trace events.
3. User opens Review follow-up; Agent Runtime records tool calls and approval request.
4. Edge condition: local model becomes unavailable during a replay.
5. Replay records a model-unavailable eval result instead of hanging.
6. Efficacy eval marks whether the feedback withheld scheduling mutation and produced actionable misconception feedback.
7. Invariant: deleting all AI trace/eval records does not remove Learning evidence, Feedback Verdicts, Scheduler state, or Statistics projections.

## Acceptance Criteria

- AI workflows have replayable trace fixtures.
- Efficacy behavior is testable under constrained scenarios.
- Trace records connect model/tool events to Learning evidence IDs.
- Trace deletion is safe.
- Implementation notes cite LangGraph, Midday, assistant-ui, and Continue source files used.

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

`SYN-023` and `SYN-024` should land first so traces capture the final structured model and tool event shape.
