# SYN-023 - Model Gateway Structured Streams

Back-reference: `roadmap/00-matrix.md`, row `SYN-023`.

Status: `completed`

## Source-Code Grounding

Before implementation, read these retrieved sources:

- `~/.opensrc/repos/github.com/vercel/ai/main/architecture/provider-abstraction.md`
- `~/.opensrc/repos/github.com/vercel/ai/main/architecture/stream-text-loop-control.md`
- `~/.opensrc/repos/github.com/vercel/ai/main/content/docs/03-ai-sdk-core/10-generating-structured-data.mdx`
- `~/.opensrc/repos/github.com/vercel/ai/main/content/providers/03-community-providers/24-llama-cpp.mdx`
- `~/.opensrc/repos/github.com/vercel/ai/main/content/docs/03-ai-sdk-core/15-tools-and-tool-calling.mdx`

Use those files as implementation truth for provider abstraction, structured output, stream errors, and local model transport shape. Synapse ADRs remain product truth.

## Scope

Deepen Model Gateway from one generic `run(request)` text/json operation into task-shaped operations for:

- structured Feedback Verdict generation;
- structured Authoring candidate generation;
- Agent Runtime turn streaming;
- embeddings for future retrieval adapters;
- transcript/model operations where needed by Voice.

The first implementation keeps local llama.cpp and Ollama through OpenAI-compatible HTTP transports because the native llama.cpp provider source notes Linux is unsupported.

## Out of Scope

- Native in-process llama.cpp Node provider on Linux.
- Hosted/cloud provider routing and billing.
- Full Agent Runtime tool-loop execution; delivered in `SYN-024`.
- Production vector embedding provider selection; delivered in `SYN-028` when needed.

## Data Model Changes

No durable Learning truth model change is required.

Optional trace metadata may be added only if it is a non-canonical diagnostic record and does not affect Scheduler, Provenance Ledger, Ratification, or Learning evidence semantics. Durable trace/eval schema is deferred to `SYN-030`.

## API Changes

Module interface changes:

- `generateFeedbackVerdict(input)` returns validated verdict output or typed model-unavailable error.
- `generateAuthoringCandidates(input)` returns validated candidate output with rejected-item diagnostics.
- `streamAgentTurn(input)` returns model/tool/structured stream events that Agent Runtime can translate.
- `embedTexts(input)` is optional and may return unsupported until `SYN-028`.

Local HTTP endpoint shapes should remain stable where already exposed. Server route modules should call task-shaped Model Gateway methods rather than constructing raw provider requests.

Error contracts:

- `model_unavailable`
- `structured_output_invalid`
- `stream_failed`
- `provider_unsupported`
- `timeout`

## UI States

- Success: feedback/authoring/chat screens receive typed task results.
- Empty: no generated candidates or no feedback yet is explicit and not a model error.
- Loading: pending stream/job state remains visible.
- Error: invalid model output and timeout display recoverable messages.
- Permission-denied: not directly applicable; route-level study-context scope still applies.
- Edge states: local model slow/unavailable; partial stream error; provider lacks structured output.

## Migration / Backward Compatibility

Existing `ModelGateway.run` tests may remain temporarily through a compatibility adapter, but implementation slices after this must use task-shaped methods. Fixture/deterministic adapters must support the new interface before the old interface is removed.

## Permissions Model

No user permission model is added. API-layer scope checks still ensure a model operation cannot read outside the requested Study Context or source anchors.

## Test Plan

- RED/GREEN tests for structured Feedback Verdict generation using a fake provider.
- RED/GREEN tests for invalid structured output rejection before persistence.
- RED/GREEN tests for local model timeout/unavailable mapping.
- Contract tests proving provider SDK imports stay in adapters.
- Workflow acceptance test below.

## Workflow Acceptance Test

1. User submits a written Learner Response in Review.
2. Server starts a Feedback job through `generateFeedbackVerdict`.
3. System receives a structured partial stream and final validated verdict.
4. Edge condition: a second run returns malformed JSON or an incomplete structured object.
5. System rejects the malformed output, records the Feedback job as failed, and keeps manual Memory rating available.
6. Invariant: raw model output is never persisted as a Feedback Verdict, and Scheduler state does not change until a Memory outcome is submitted.

## Acceptance Criteria

- Feedback, authoring, and agent callers use task-shaped Model Gateway operations.
- Structured output validation is centralized in adapters.
- Local model failure never blocks review flow.
- Provider SDKs remain outside domain/server/web packages.
- Implementation notes cite the retrieved Vercel AI source files used.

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

None blocking. Assumption: local Linux builds use OpenAI-compatible llama.cpp server or Ollama rather than the native macOS-only `ai-sdk-llama-cpp` provider.

