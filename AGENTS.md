# Agent Instructions - Synapse

Synapse is a local-first web app migration of the mature learning core from
the legacy `sre-engine` C++/Qt app. The legacy repository is reference-only for
this project; do not modify `/home/sivanirosh/Bureau/sre_engine` while working
in this repo.

## Product Boundary

- Synapse is a **Local web app**: browser UI plus a local server process.
- Core study data, scheduling, model routing, voice transport, and persistence
  stay local unless a future accepted ADR changes that boundary.
- The foundation scope is the Flashcard domain, Scheduler, Chat tab, Voice
  pipeline, and Statistics. Deferred surfaces stay deferred until a new ADR or
  roadmap slice reactivates them.

## Build & Test

```bash
pnpm install
pnpm typecheck
pnpm check:boundaries
pnpm test
pnpm test:workflow
```

Use `pnpm check` before closing an implementation issue; it runs typecheck,
dependency-boundary checks, unit tests, and workflow acceptance tests.

After each implementation slice, run the independent implementation review gate
before closing the issue. See `docs/agents/implementation-review-gate.md`.

## Domain Conventions

- Use the terms in `CONTEXT.md` exactly. Avoid drifting to older `sre-engine`
  names where Synapse has a sharper domain term.
- Respect accepted ADRs in `docs/adr/`.
- Treat `roadmap/00-matrix.md` as the execution index and the numbered
  `roadmap/*.md` files as workpackage details.
- Implementation should be test-driven. Each vertical slice starts with a
  failing public-interface behavior test and ends with its workflow acceptance
  test.
- Frontend owns Learning experience: layout, visual design, interaction
  patterns, study flows, motion, onboarding, accessibility, responsive
  behavior, and client-side view state.
- Backend/domain modules own Learning truth: durable educational logic, FSRS
  scheduling, review history, learner progress, persistence, model
  orchestration, privacy rules, pedagogical behavior, Learning evidence,
  Provenance Ledger decisions, Statistics, and Open Learner Model policy.
- The boundary is a stable typed contract. Web code requests learning state,
  presents it, collects learner actions, and submits them back through
  contracts/UI-system modules. It must not import learning-domain internals,
  adapters, Scheduler internals, or persistence modules directly.
- A frontend redesign must not require changing FSRS logic. An FSRS or pedagogy
  improvement must not require redesigning the UI unless the accepted contract
  deliberately changes.

## Agent skills

### Issue tracker

Issues and PRDs are tracked in GitHub Issues for `Sivanirosh/synapse`. See
`docs/agents/issue-tracker.md`.

### Triage labels

This repo uses the default triage label vocabulary:
`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, and
`wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

This is a single-context repo: one root `CONTEXT.md` plus root `docs/adr/`.
See `docs/agents/domain.md`.

### Non-production artifacts

Audit, review, analysis, planning, and agent docs are not shipped with the app.
Register them in `docs/agents/non-production-artifacts.md`.
