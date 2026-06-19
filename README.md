# Synapse

Synapse is a local-first web app for AI-native spaced retrieval practice. It
preserves the core learning value of the legacy `sre-engine` app while moving
to a web architecture designed for rapid, test-driven iteration.

Start with:

- `CONTEXT.md` for domain language.
- `docs/adr/` for accepted architecture decisions.
- `docs/persistence.md` for the local SQLite and Learning evidence log contract.
- `docs/study-context.md` for Study Context identity, mode, and Study language.
- `docs/source-inbox.md` for accepted source entry types, limits, and errors.
- `docs/source-ingestion.md` for normalized source and chunk contracts.
- `docs/provenance-ledger.md` for source classification values and defaults.
- `docs/scheduler.md` for the FSRS ReviewEvent scheduler contract.
- `docs/flashcard-ratification.md` for Concepts, candidate Retrieval Facets,
  and learner Ratification.
- `docs/prompt-renderer.md` for deterministic Prompt Instance rendering.
- `docs/review-orchestrator.md` for the model-independent Review memory branch.
- `docs/model-gateway.md` for provider-independent model execution.
- `docs/agent-runtime.md` for workflow events, approvals, and checkpoint boundaries.
- `docs/tool-registry.md` for governed Read, Proposal, and Commit tool classes.
- `docs/chat.md` for Chat route events, Thread memory, and pedagogy-loop reuse.
- `docs/voice.md` for transport-only transcript routing and Voice status states.
- `docs/mvp-workflow.md` for the cross-slice foundation workflow proof.
- `docs/learning-copilot-proposals.md` for source-grounded AI proposal behavior.
- `docs/learning-copilot-tutor.md` for Pedagogy loop tutor turns and Efficacy evidence.
- `docs/statistics.md` for memory-health metric definitions.
- `docs/appearance.md` for semantic UI tokens and Appearance preference state.
- `docs/preferences.md` for Interface locale and Study language ownership.
- `docs/local-data-management.md` for SQLite storage, backup, restore, and reset.
- `docs/local-models.md` for GGUF model library storage and import behavior.
- `roadmap/00-matrix.md` for implementation order.
- `AGENTS.md` for agent workflow conventions.

## Local Workflow

Run the app with a single command:

```bash
pnpm install
pnpm dev
```

`pnpm dev` starts both the local API and the web app, then wires the browser to
`http://127.0.0.1:4184/api`. By default it expects Ollama at
`http://127.0.0.1:11434` with `gemma4:e4b`.

Normal app runs use durable SQLite storage at `.synapse/synapse.sqlite` unless
`SYNAPSE_DB` is set. Demo study content is opt-in:

```bash
SYNAPSE_DEMO_DATA=1 pnpm dev
```

Use explicit in-memory storage only for isolated tests:

```bash
SYNAPSE_DB=:memory: SYNAPSE_DEMO_DATA=1 pnpm dev:deterministic
```

Local data ownership and recovery are available from Settings and the local
API. Backups are directories containing a `synapse.sqlite` snapshot plus
`manifest.json` with schema version, app version, SHA-256 hash, file size, and
SQLite integrity status. Restore validates the manifest and is blocked when the
current runtime has data unless overwrite is explicitly confirmed.

GGUF model ownership is also local. Settings can import a `.gguf` file into the
Synapse model directory, which defaults to `~/.local/share/synapse/models` on
Linux. If a model is copied there manually, `Scan folder` registers it.
Settings can start, stop, and test a managed llama.cpp runtime for the selected
model when `llama-server` is installed or `SYNAPSE_LLAMA_SERVER_BIN` is set.

Useful local API routes:

```bash
curl http://127.0.0.1:4184/api/settings/storage
curl http://127.0.0.1:4184/api/settings/local-models
curl -X POST http://127.0.0.1:4184/api/settings/local-models/scan
curl -X POST http://127.0.0.1:4184/api/local-model/runtime/start \
  -H 'content-type: application/json' \
  -d '{"port":8081,"contextSize":8192}'
curl -X POST http://127.0.0.1:4184/api/settings/storage/backup \
  -H 'content-type: application/json' \
  -d '{}'
curl -X POST http://127.0.0.1:4184/api/settings/storage/restore \
  -H 'content-type: application/json' \
  -d '{"backupDirectory":".synapse/backups/synapse-backup-2026-06-01T09-00-00-000Z","overwrite":true,"confirmation":"RESTORE"}'
curl -X POST http://127.0.0.1:4184/api/settings/storage/reset \
  -H 'content-type: application/json' \
  -d '{"mode":"all","confirmation":"RESET ALL LOCAL DATA"}'
```

For a no-Ollama development run:

```bash
pnpm dev:deterministic
```

Open the app at `http://127.0.0.1:4173`.
If that port is already occupied, the launcher picks the next available port
and prints the URL to open.

```bash
pnpm install
pnpm typecheck
pnpm check:boundaries
pnpm test
pnpm test:evals
pnpm test:workflow
pnpm test:production
pnpm check:model
```

`pnpm test:production` runs the production-readiness workflow gate. It starts
the real local API and web app against a clean persistent SQLite database with
demo data and fixture mode disabled, drives the Deck -> source -> Authoring ->
Ratification -> Review -> Statistics path, simulates slow local-model feedback
for the written answer fallback, restarts the app, and verifies the persisted
single-card/single-Memory-outcome invariant.

`pnpm test:evals` runs the replayable AI Workflow Trace / Teach-back quality evals without requiring a real local model; `pnpm check` runs this eval command explicitly before the full test suite.

`pnpm check` runs the full local verification path.
`pnpm check:model` verifies the configured local model runtime through the
Model Gateway seam. On this workstation it auto-detects Ollama at
`http://127.0.0.1:11434` and uses `gemma4:e4b`.
