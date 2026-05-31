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
pnpm test:workflow
pnpm check:model
```

`pnpm check` runs the full local verification path.
`pnpm check:model` verifies the configured local model runtime through the
Model Gateway seam. On this workstation it auto-detects Ollama at
`http://127.0.0.1:11434` and uses `gemma4:e4b`.
