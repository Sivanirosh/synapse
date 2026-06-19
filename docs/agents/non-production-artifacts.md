# Non-production artifacts

Canonical inventory of repo files that support planning, audit, review,
analysis, and documentation. They are **not** bundled into or required to run
the Synapse app in production.

Production runtime lives under `packages/` plus root build config
(`package.json`, `pnpm-workspace.yaml`, `tsconfig.base.json`).

When you add a new audit, review, analysis, planning, or agent doc, register it
here.

## Root planning and product docs

| Path | Role |
|---|---|
| `CONTEXT.md` | Domain glossary and product boundary |
| `PRODUCT.md` | Product positioning and scope |
| `DESIGN.md` | Design system direction (Public Reading Room) |
| `AGENTS.md` | Agent workflow conventions |
| `README.md` | Repo onboarding and doc index |

## Architecture decisions

| Path | Role |
|---|---|
| `docs/adr/*.md` | Accepted architecture decision records |

## Execution and deferral planning

| Path | Role |
|---|---|
| `roadmap/00-matrix.md` | Execution index and slice status |
| `roadmap/01-*.md` … `roadmap/36-*.md` | Vertical-slice workpackages |
| `roadmap/14-*.md` … `roadmap/19-*.md` | Explicit deferral records |
| `roadmap/github-issues.md` | Roadmap ↔ GitHub issue mapping |
| `roadmap/60-teach-back-mode-issue-drafts.md` | Draft GitHub issue pack for Teach-back mode planning |

## Module contract docs

Developer-facing API and behavior contracts. Authoritative for implementation,
not shipped to learners.

| Path | Role |
|---|---|
| `docs/agent-runtime.md` | Agent Runtime seam |
| `docs/appearance.md` | Appearance tokens and preference state |
| `docs/chat.md` | Chat route, Thread memory, pedagogy reuse |
| `docs/flashcard-ratification.md` | Concepts, candidates, Ratification |
| `docs/learning-copilot-proposals.md` | Source-grounded AI proposals |
| `docs/learning-copilot-tutor.md` | Pedagogy loop and Efficacy evidence |
| `docs/model-gateway.md` | Provider-independent model execution |
| `docs/mvp-workflow.md` | Cross-slice foundation workflow proof |
| `docs/persistence.md` | SQLite and Learning evidence log |
| `docs/preferences.md` | Interface locale and Study language |
| `docs/prompt-renderer.md` | Deterministic Prompt Instance rendering |
| `docs/provenance-ledger.md` | Source classification and eligibility |
| `docs/review-orchestrator.md` | Model-independent Review loop |
| `docs/scheduler.md` | FSRS ReviewEvent scheduler contract |
| `docs/source-inbox.md` | Source entry types and limits |
| `docs/source-ingestion.md` | Normalized source and chunk contracts |
| `docs/statistics.md` | Memory-health metric definitions |
| `docs/study-context.md` | Study Context identity and mode |
| `docs/tool-registry.md` | Read, Proposal, and Commit tool classes |
| `docs/voice.md` | Transport-only transcript routing |

## Analysis, audit, and redesign

| Path | Role |
|---|---|
| `docs/frontend-redesign-plan.md` | Proposed frontend wiring plan |
| `docs/LLM-wiki/` | Research wiki, gap analysis, synthesis (see `index.md`, `log.md`) |
| `frontend-backend-wiring-audit.html` | Generated frontend/backend functionality wiring audit |
| `roadmap-audit.html` | Generated roadmap audit snapshot |
| `roadmap-issue-review.html` | Generated GitHub issue review snapshot |

## Agent operations

| Path | Role |
|---|---|
| `docs/agents/domain.md` | How agents consume domain docs |
| `docs/agents/implementation-review-gate.md` | Independent post-slice review gate for implementation agents |
| `docs/agents/issue-tracker.md` | GitHub issue conventions |
| `docs/agents/triage-labels.md` | Triage label vocabulary |
| `docs/agents/non-production-artifacts.md` | This inventory |

## Dev-only code (not production UI)

| Path | Role |
|---|---|
| `tests/` | Unit and workflow acceptance tests |
| `scripts/check-boundaries.mjs` | Package import boundary checker |
| `playwright.config.ts` | Workflow test runner config |
| `vitest.config.ts` | Unit test runner config |

## Generated and local-only (gitignored)

Listed in `.gitignore`; never ship with the app.

| Path | Role |
|---|---|
| `node_modules/` | Package dependencies |
| `dist/`, `build/`, `coverage/` | Build and coverage output |
| `playwright-report/`, `test-results/` | Test run artifacts |
| `.env`, `*.sqlite`, `*.db` | Local secrets and learner data |

## Production runtime (for contrast)

These **are** required for the local app. Do **not** add them here.

- `packages/adapters/src/` (except docs)
- `packages/contracts/src/`
- `packages/domain/src/` (except docs)
- `packages/server/src/`
- `packages/ui-system/src/`
- `packages/web/src/`
- `packages/web/index.html`, `packages/web/vite.config.ts`
