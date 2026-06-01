# SYN-041 - Local Model Library Import And Selection

Back-reference: `roadmap/00-matrix.md`, row `SYN-041`.

Status: `ready`

## Scope

Create the local model library that treats GGUF files as learner-owned app data,
not repository assets:

- define the Synapse model directory under the user's app-data location, with
  Linux default `~/.local/share/synapse/models`;
- import `.gguf` files from Settings with a file picker and copy them into the
  model directory;
- scan the model directory for `.gguf` files that were copied there manually;
- persist a local model registry with model id, display name, runtime,
  filename, absolute local path, size, imported timestamp, and checksum when
  available from the copy stream;
- let the learner select one registered model as the active llama.cpp model
  profile;
- keep existing manual model connection settings working for Ollama,
  llama.cpp, and OpenAI-compatible API providers.

This slice delivers an end-to-end import/list/select workflow. It does not
start a llama.cpp process; that is `SYN-042`.

## Out Of Scope

- Managed llama.cpp process launch, stop, restart, and log handling are
  delivered by `SYN-042`.
- Guided non-technical onboarding polish, removal/reveal actions, and richer
  recovery copy are delivered by `SYN-043`.
- Bundled llama.cpp binaries, GPU-specific presets, model downloads, Hugging
  Face browsing, quantization recommendations, and model marketplace behavior
  are deferred.
- GGUF model bytes are not stored in SQLite, Git, backups, or Learning evidence.

## Data Model Changes

No canonical Learning truth change is required.

Add local settings or preference-backed registry metadata for:

- `modelId`;
- `displayName`;
- `runtime`, initially `llama.cpp`;
- `filename`;
- `path`;
- `sizeBytes`;
- `sha256`, if computed during import or scan;
- `importedAt`;
- `selected`.

The registry is Preference memory or local runtime configuration. It must not
be represented as Study memory, Learning evidence, Scheduler state, Statistics,
or Open Learner Model data.

## API Changes

Add local-only Settings routes:

- `GET /api/settings/local-models`
- `POST /api/settings/local-models/import`
- `POST /api/settings/local-models/scan`
- `PATCH /api/settings/local-models/:modelId/select`

Response shape:

```ts
type LocalModelLibrary = {
  modelDirectory: string;
  selectedModelId?: string;
  models: LocalModelProfile[];
};

type LocalModelProfile = {
  modelId: string;
  displayName: string;
  runtime: "llama.cpp";
  filename: string;
  path: string;
  sizeBytes: number;
  sha256?: string;
  importedAt: string;
  selected: boolean;
};
```

`POST /api/settings/local-models/import` accepts multipart form data with a
single `.gguf` file. The server streams the upload to the model directory and
rejects invalid extension, empty file, duplicate model id, path traversal,
unsupported multipart data, permission denied, and insufficient storage.

`POST /api/settings/local-models/scan` registers `.gguf` files already present
inside the model directory. It never scans arbitrary filesystem paths.

Selecting a local model updates the redacted model connection so normal model
operations use:

- `source: "local"`;
- `runtime: "llama.cpp"`;
- `baseUrl: "http://127.0.0.1:8081"` unless already configured otherwise;
- `model` equal to the selected profile id or alias.

Error contracts:

- `invalid_model_file`;
- `model_file_too_large`;
- `model_duplicate`;
- `model_storage_unavailable`;
- `permission_denied`;
- `insufficient_storage`;
- `model_not_found`.

## UI States

- Success: Settings shows the model directory, imported GGUF models, selected
  model, and the active connection profile.
- Empty: no registered models and no `.gguf` files in the model directory;
  Settings offers `Add GGUF Model`.
- Loading: importing large file, scanning model directory, selecting model.
- Error: invalid file type, duplicate file, interrupted import, insufficient
  storage, unsupported browser upload, and registry write failure.
- Permission-denied: server cannot create or write the model directory.
- Edge states: manually moved GGUF exists before registry; duplicate import of
  the same file; stale registry entry points to a missing file; imported model
  is selected while llama.cpp is not running.

## Migration / Backward Compatibility

If no model registry exists, Settings returns an empty library and preserves the
current model connection behavior.

Environment-driven model configuration remains valid. A selected registry
profile becomes the UI-managed local default, but it must not erase API keys or
API provider settings unless the learner explicitly switches source back to
local.

Existing files in `~/.local/share/synapse/models` are left untouched until the
scan route registers them.

## Permissions Model

The local API owns filesystem access. The browser only uploads a user-selected
file or asks the API to scan the app model directory.

API enforcement:

- imports are restricted to `.gguf`;
- filenames are sanitized before writing;
- writes stay inside the app model directory;
- scan is restricted to the app model directory;
- registry selection rejects missing or non-GGUF files;
- no model import route accepts arbitrary shell commands or model runner flags.

## Test Plan

- Unit tests for model directory resolution and filename sanitization.
- Route tests for import, scan, duplicate detection, invalid extension,
  missing selected file, and permission-denied mapping.
- Persistence tests proving registry metadata survives API restart.
- Web data-client tests for local model library contracts.
- Settings UI tests for empty, import loading, success, error, and selected
  states.
- Workflow acceptance test below.

## Workflow Acceptance Test

1. User opens Settings on a clean persistent runtime.
2. System shows an empty Local Model Library and the app model directory.
3. User chooses `Qwen3.6-27B-UD-Q3_K_XL.gguf` with `Add GGUF Model`.
4. System copies the file into the Synapse model directory, registers one
   `llama.cpp` model profile, and marks it selected.
5. Edge condition: user tries to import the same GGUF again.
6. System reports a duplicate model and keeps the existing registered profile
   selected without copying a second file.
7. User restarts the local API and reopens Settings.
8. Invariant: the registry still contains exactly one profile, model bytes are
   stored only under the model directory, no model bytes are stored in SQLite or
   Git, and no Learning evidence or Scheduler state is created.

## Acceptance Criteria

- A non-technical user can add a GGUF from Settings without typing a path.
- Manually copied GGUF files in the app model directory can be registered by
  scan.
- The selected model profile feeds the existing Model Gateway connection shape.
- Invalid, duplicate, missing, and permission-denied cases are recoverable.
- GGUF files are treated as local app data, not repository or Learning truth.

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

None blocking.

Assumption: the first implementation stores local model registry metadata in
the existing local persistence/settings layer, while GGUF bytes live only in the
app model directory.
