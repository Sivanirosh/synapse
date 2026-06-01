# SYN-042 - Managed llama.cpp Runtime Supervision

Back-reference: `roadmap/00-matrix.md`, row `SYN-042`.

Status: `planned`

## Scope

Let Synapse start and supervise a local llama.cpp server for the selected GGUF
model profile from `SYN-041`:

- detect a `llama-server` executable from `SYNAPSE_LLAMA_SERVER_BIN` or `PATH`;
- launch llama.cpp with the selected GGUF path, loopback host, managed port,
  alias/model id, context size, and conservative defaults;
- stop or restart the managed process from Settings;
- expose runtime status, PID when available, port, selected model, startup
  phase, last health check, and redacted recent error output;
- route Model Gateway calls to the managed OpenAI-compatible
  `/v1/chat/completions` endpoint;
- preserve manual Review, Authoring recovery, and Feedback fallback when the
  local model is slow, unavailable, or fails to start.

## Out Of Scope

- Local Model Library import and registry are delivered by `SYN-041`.
- Guided onboarding and polished non-technical recovery are delivered by
  `SYN-043`.
- Bundling llama.cpp binaries with installers, compiling llama.cpp, updating
  llama.cpp, and selecting GPU backend packages are deferred.
- Advanced llama.cpp tuning UI for threads, GPU layers, KV cache, speculative
  decoding, and per-model presets is deferred.
- Remote llama.cpp hosts remain manual OpenAI-compatible model connections.

## Data Model Changes

No canonical Learning truth change is required.

Add local runtime configuration if needed:

- managed runtime enabled/disabled;
- selected local model id;
- preferred port, default `8081`;
- context size, default conservative value;
- optional executable path.

Runtime process state is ephemeral and must be recomputed from process health
and the `/v1/models` or `/v1/chat/completions` smoke check.

## API Changes

Add local-only runtime routes:

- `GET /api/local-model/runtime`
- `POST /api/local-model/runtime/start`
- `POST /api/local-model/runtime/stop`
- `POST /api/local-model/runtime/restart`
- `POST /api/local-model/runtime/check`

Runtime status shape:

```ts
type LocalModelRuntimeStatus = {
  status: "stopped" | "starting" | "running" | "error";
  managed: boolean;
  runtime: "llama.cpp";
  modelId?: string;
  modelPath?: string;
  baseUrl: string;
  port: number;
  pid?: number;
  checkedAt: string;
  latencyMs?: number;
  errorCode?: string;
  errorMessage?: string;
};
```

Start request:

```ts
type StartLocalModelRuntimeRequest = {
  modelId?: string;
  port?: number;
  contextSize?: number;
};
```

Error contracts:

- `model_not_selected`;
- `model_file_missing`;
- `llama_server_missing`;
- `llama_server_start_failed`;
- `port_in_use`;
- `model_unavailable`;
- `model_start_timeout`;
- `permission_denied`.

## UI States

- Success: Settings shows the selected model as running and connected.
- Empty: no selected local model, so the start action links back to model
  import/selection.
- Loading: starting, stopping, restarting, and checking health.
- Error: missing `llama-server`, startup failure, port in use, model health
  check failure, and model too slow to respond within timeout.
- Permission-denied: executable or model file cannot be read/executed.
- Edge states: managed process exits unexpectedly; another process already
  owns port 8081; user selects a different model while llama.cpp is running;
  manual external llama.cpp is already running and matches the selected model.

## Migration / Backward Compatibility

Existing manual llama.cpp configuration stays valid. If the user has a base URL
configured and no managed model selected, Synapse continues to use the manual
connection.

If a managed process is unavailable, Synapse reports a recoverable model error
and keeps non-model study workflows available.

## Permissions Model

The API layer is the only place allowed to spawn a process.

API enforcement:

- only `llama-server` from configured executable path or `PATH` is launched;
- arguments are passed as an argv array, never shell-interpolated;
- model path must match a registered profile from `SYN-041`;
- host is always `127.0.0.1`;
- managed port must be loopback and within an allowed local range;
- runtime routes never expose arbitrary command execution.

## Test Plan

- Unit tests for command construction and argument escaping.
- Route tests for missing binary, missing selected model, missing file, port in
  use, start timeout, and stopped/running status.
- Fake process supervisor tests for start, stop, unexpected exit, and restart.
- Model Gateway tests proving managed runtime connection maps to
  `createLlamaCppModelGateway`.
- Playwright Settings workflow for selected model -> start -> test connection.
- Workflow acceptance test below.

## Workflow Acceptance Test

1. User has imported and selected one GGUF model in the Local Model Library.
2. User opens Settings and clicks `Start Local Model`.
3. System launches `llama-server` on `127.0.0.1:8081` for the selected model
   and polls the OpenAI-compatible health endpoint.
4. System marks the model as running and the Model Gateway uses the managed
   base URL for Authoring, Feedback, and Chat.
5. Edge condition: another process already owns port `8081`.
6. System reports a port conflict, does not kill the other process, and offers
   retry on another managed port or manual connection.
7. User starts on an available port and runs the connection check.
8. Invariant: only registered GGUF files can be launched, the server binds only
   to loopback, Scheduler state does not depend on model availability, and
   Review manual rating remains available while the model starts or fails.

## Acceptance Criteria

- A user with an installed `llama-server` can start the selected GGUF from
  Settings without terminal commands.
- Synapse never imports llama.cpp provider details into domain, contracts, or
  web modules.
- Managed runtime failures are recoverable and do not block Review.
- Process spawning is constrained to registered model paths and loopback
  llama.cpp commands.
- Existing manual llama.cpp and Ollama configurations still work.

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

- Blocked by `SYN-041` because the supervisor must launch only registered local
  model profiles.

Assumption: the first implementation requires `llama-server` to already exist
on `PATH` or be configured through `SYNAPSE_LLAMA_SERVER_BIN`. Bundled binaries
are a later distribution slice.
