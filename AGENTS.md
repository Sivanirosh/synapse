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

The implementation stack is not scaffolded yet. Until `SYN-001` lands, there
are no repository-wide build commands.

Once `SYN-001` is implemented, agents should use the commands defined by that
slice as the canonical local workflow for typecheck, unit tests, and workflow
acceptance tests.

## Domain Conventions

- Use the terms in `CONTEXT.md` exactly. Avoid drifting to older `sre-engine`
  names where Synapse has a sharper domain term.
- Respect accepted ADRs in `docs/adr/`.
- Treat `roadmap/00-matrix.md` as the execution index and the numbered
  `roadmap/*.md` files as workpackage details.
- Implementation should be test-driven. Each vertical slice starts with a
  failing public-interface behavior test and ends with its workflow acceptance
  test.
- Frontend owns Learning experience: layout, interaction model, visual
  language, and client-side view state. Backend/domain modules own Learning
  truth: durable learning state, Scheduler state, Provenance Ledger decisions,
  Learning evidence, Statistics, and Open Learner Model policy. Web code should
  consume contracts and UI-system modules instead of importing learning-domain
  internals or adapters directly.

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
