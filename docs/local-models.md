# Local Models

Synapse treats GGUF model files as learner-owned local app data, not source
code and not Learning truth.

## Storage

The default Linux model directory is:

```bash
~/.local/share/synapse/models
```

Set `SYNAPSE_MODEL_DIRECTORY` to override it for development or tests.

The Local Model Library writes:

- copied `.gguf` model files;
- `local-models.json`, a small registry with model id, display name, runtime,
  filename, local path, size, checksum, imported timestamp, and selected model.

The registry is local runtime configuration. GGUF bytes are never written to
SQLite, Git, Learning evidence, Scheduler state, Statistics, or Open Learner
Model projections.

Users may either import a GGUF file from Settings or place a `.gguf` file
directly in the model directory and press `Scan folder`. Scanning registers new
files, marks missing registered files as unavailable, and selects the first
usable model when no usable selection exists.

## Local API

- `GET /api/settings/local-models` returns the model directory and registered
  profiles.
- `POST /api/settings/local-models/import` accepts multipart form data with one
  `.gguf` file, copies it into the model directory, registers it, selects it,
  and updates the local llama.cpp model connection.
- `POST /api/settings/local-models/scan` reconciles manually copied `.gguf`
  files in the model directory with the registry and reports `registeredCount`
  plus `missingCount`.
- `PATCH /api/settings/local-models/:modelId/select` selects an already
  registered model profile.
- `DELETE /api/settings/local-models/:modelId` removes a registered profile.
  Passing `deleteFile: true` also deletes the copied GGUF file and requires the
  confirmation phrase `DELETE LOCAL MODEL FILE`.
- `POST /api/settings/local-models/open-folder` asks the local server to open
  the model directory in the platform file manager when supported.
- `GET /api/local-model/runtime` returns the managed llama.cpp runtime state.
- `POST /api/local-model/runtime/start` starts `llama-server` for the selected
  registered model.
- `POST /api/local-model/runtime/stop` stops the managed process.
- `POST /api/local-model/runtime/check` probes the managed runtime's
  `/health` endpoint.

Import and scan reject invalid extensions, empty files, duplicate
filenames/model ids, path traversal, permission errors, and insufficient
storage. Runtime start rejects missing model files, missing `llama-server`, and
ports already in use.

## Settings

Settings exposes `Add GGUF Model`, `Scan folder`, `Open folder`, profile
selection/removal, and Start/Stop/Test controls for the managed llama.cpp
runtime. The browser only sends the user-selected file to the local API;
filesystem writes and process management stay in the local server process.

After import, Synapse configures the Model Gateway for llama.cpp using:

```text
source: local
runtime: llama.cpp
baseUrl: http://127.0.0.1:8081
model: <selected model id>
```

Managed runtime start updates the same Model Gateway connection to the selected
port. By default it runs on `http://127.0.0.1:8081`.

Set `SYNAPSE_LLAMA_SERVER_BIN` if `llama-server` is not on `PATH`.
