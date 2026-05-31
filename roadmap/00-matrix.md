# Synapse Execution Matrix

## Status State Machine

- `planned`: in the matrix, workpackage drafted, not started.
- `ready`: workpackage reviewed, open questions resolved, dependencies met.
- `in_progress`: active implementation.
- `blocked`: cannot proceed; blocker is named explicitly.
- `done`: every Definition of Done item is verified.
- `explicitly_deferred`: decision recorded to not implement; rationale and revisit condition are in the workpackage.

Do not use "mostly done", "wired later", "temporary", or similar hidden states.

## Dependency Vocabulary

- `Blocked by`: a hard prerequisite. The issue must not start until every listed blocker is complete.
- `Informs`: non-blocking context. The issue may start without it, but the linked artifact should be read before implementation.

Do not use "contributes to" for transitions; it is ambiguous for AFK agents.

## TDD Implementation Protocol

Every implementation slice is a vertical tracer bullet:

1. Write one failing public-interface behavior test.
2. Implement the smallest code path that passes it.
3. Repeat red -> green for the next behavior.
4. Refactor only while green.
5. Run the slice workflow acceptance test before marking the slice `done`.

Tests must exercise module interfaces and user workflows, not private functions, internal table shape, or framework plumbing. Fakes are allowed only at real seams: Model Gateway, Agent Runtime, Source Ingestion adapters, Prompt renderer, Voice adapter, and persistence adapter. Scheduler adapters are deterministic seams; use the real first scheduler adapter unless the slice explicitly tests a scheduler seam.

Learning-facing slices must also name one efficacy invariant before implementation. If a slice shapes review, tutoring, chat, proposal, or learner feedback behavior, at least one public-interface or workflow acceptance test must assert concrete pedagogical behavior and the resulting Efficacy evidence.

## Matrix

| Product Decision | Governing ADR(s) | Required Feature | Slice ID | Files / Modules Likely Touched | Success Criteria | Required Tests | Status | Explicit Deferrals |
|---|---|---|---|---|---|---|---|---|
| TypeScript local monorepo must be testable before product code | ADR-0004, ADR-0007, ADR-0025 | Workspace skeleton, module layout, test harness, CI-style commands | SYN-001 | `package.json`, `pnpm-workspace.yaml`, `tsconfig*`, `packages/domain`, `packages/server`, `packages/web`, `packages/adapters`, `packages/contracts`, `packages/ui-system`, `tests` | A fresh checkout runs typecheck, unit tests, and a placeholder workflow test; package-level and intra-domain dependency bans fail tests; web can change Learning experience without importing Learning truth internals | Public package import tests; dependency-direction test; intra-domain ban test; frontend/backend seam test; smoke workflow test | ready | No product behavior, no real UI, no SQLite schema beyond test fixture if needed |
| Local-first persistence needs evidence history and fast current state | ADR-0009 | SQLite persistence adapter, migration harness, Learning evidence log, projection rebuild hook | SYN-002 | `packages/adapters/sqlite`, `packages/domain/learning-evidence`, `packages/domain/projections`, `packages/server/db` | Learning evidence is append-only; projections can be rebuilt; schema migration is repeatable | Store/reload behavior tests; append-only invariant test; rebuild projection workflow test | planned | No Source Ingestion parsing, no Scheduler algorithm, no web UI |
| Learner needs a Source Inbox inside a Study Context | ADR-0011, ADR-0012, ADR-0013 | Study Context creation, Source Inbox, text/markdown Source Ingestion | SYN-003 | `packages/domain/study-context`, `packages/domain/source-ingestion`, `packages/adapters/source-*`, `packages/server/routes/source` | Personal Study Context can accept text/markdown and produce normalized source records without scheduled Retrieval Facets | Source Inbox public-interface tests; ingestion error tests; workflow test for drop -> normalized source | planned | PDF parsing, web links, OCR, embeddings, automatic Retrieval Facets |
| Provenance rules must not leak across callers | ADR-0006, ADR-0010, ADR-0012 | Provenance Ledger classification for personal and course/exam Study Context modes | SYN-004 | `packages/domain/provenance-ledger`, `packages/domain/study-context`, `packages/adapters/sqlite` | Source records classify into Authority Set, learner-added exam scope, or Learner Overlay; eligibility checks answer authority-bound review questions | Classification tests; authority eligibility tests; workflow test for personal and course/exam classification | planned | Polished course/exam UI, source-backed citation viewer, strict exam review UI |
| Flashcard atom is a ratified Retrieval Facet | ADR-0006, ADR-0007, ADR-0023 | Concept, candidate Retrieval Facet, Ratification, scheduler-state creation only after Ratification through Scheduler initial-state contract | SYN-005 | `packages/domain/flashcard`, `packages/domain/learning-evidence`, `packages/server/routes/flashcard` | Bare seeds create Concepts only; candidates are unscheduled; Ratification creates scheduled Retrieval Facets using Scheduler-defined initial FSRS state | Ratification behavior tests; no-scheduled-obligation invariant test; route contract test; workflow test for candidate -> ratified facet | planned | AI generation quality, advanced split/fork UX, imported Anki compatibility |
| Scheduler consumes Review events only | ADR-0008, ADR-0023 | Scheduler interface, initial-state contract, and FSRS first adapter over Review events | SYN-006 | `packages/domain/scheduler`, `packages/domain/review-event`, `packages/adapters/scheduler-fsrs` | Memory Review events update Retrieval Facet FSRS state; initial scheduler state is produced by Scheduler, not Flashcard; Calibration outcomes and Prompt Instance text are not representable as Scheduler input | FSRS transition tests; initial-state tests; Review event type tests; workflow test using direct ReviewEvent fixture | planned | SM-2 compatibility shim, fuzzing, per-context scheduler tuning, legacy scheduling migration |
| Review workflow must be model-independent | ADR-0014, ADR-0008 | Review Orchestrator and deterministic Prompt renderer | SYN-007 | `packages/domain/review-orchestrator`, `packages/domain/prompt-renderer`, `packages/domain/learning-evidence`, `packages/server/routes/review` | Due Retrieval Facet renders Prompt Instance; Memory outcome writes Review event/evidence; Calibration outcome writes evidence without interval change | Orchestrator public-interface tests; deterministic renderer tests; route contract test; workflow test for memory and calibration branches | planned | Learning Copilot renderer, voice answer input, advanced review modes |
| AI-native proposal and tutoring paths must be behind seams | ADR-0005, ADR-0007, ADR-0022 | Model Gateway interface, deterministic model adapter, Learning Copilot proposal path, Review Orchestrator help seam, Pedagogy loop, and Efficacy evidence | SYN-008 | `packages/domain/model-gateway`, `packages/domain/learning-copilot`, `packages/domain/learning-evidence`, `packages/adapters/model-deterministic`, `packages/adapters/model-ai-sdk`, `packages/server/routes/copilot` | Learning Copilot proposes draft Concept labels and candidate Retrieval Facets without mutating durable state; Review Orchestrator help requests route to the Pedagogy loop; tutoring behavior withholds answers, scaffolds first, and records Efficacy evidence | Fake Model Gateway tests; proposal invariant tests; Review help seam test; Pedagogy loop acceptance test; route contract test; workflow test for source -> proposal -> no schedule and review help -> scaffold -> evidence | planned | Real Ollama model quality, cloud providers, autonomous commits, local pedagogical judge harness |
| Statistics must reflect memory, calibration, and learner-model health | ADR-0021, ADR-0022, ADR-0024 | Projection-backed Statistics and Open Learner Model over Learning evidence and Scheduler state | SYN-009 | `packages/domain/statistics`, `packages/domain/projections`, `packages/adapters/sqlite`, `packages/server/routes/statistics` | Due counts, review volume, observed retention, predicted retrievability, calibration rate, rejection reasons, scope confidence trends from defined producers, weak Retrieval Facets, Efficacy evidence, and Concept-level mastery are queryable from projections | Projection tests; rebuild tests; scope confidence producer tests; Open Learner Model tests; workflow test after review and Pedagogy loop outcomes update stats | planned | Advanced charts, knowledge graph visualization, predictive analytics, opaque ML knowledge tracing |
| Multilingual and light/night behavior are foundation architecture | ADR-0019, ADR-0003, ADR-0004 | UI-system tokens, Interface locale, Study language, Appearance mode | SYN-010 | `packages/ui-system`, `packages/web`, `packages/domain/preferences`, `packages/domain/study-context` | UI consumes semantic Appearance tokens; Interface locale and Study language are independently persisted and tested | Token usage tests; locale/study-language separation tests; light/night workflow smoke test | planned | Full translation catalog, advanced accessibility panel, custom themes |
| MVP must connect the local server and browser UI end to end | ADR-0001, ADR-0003, ADR-0011, ADR-0014, ADR-0019, ADR-0021, ADR-0022, ADR-0023, ADR-0025 | Web shell for accepted MVP workflow | SYN-011 | `packages/web`, `packages/ui-system`, `packages/contracts`, `packages/server`, `packages/domain/*` | User can create personal Study Context, add source, accept proposed Retrieval Facet, receive scaffolded Copilot help, review it through FSRS scheduling, and see Statistics plus Open Learner Model update using existing thin route wrappers; frontend owns Learning experience while backend remains authoritative for Learning truth | Playwright workflow acceptance test; UI empty/loading/error tests; frontend/backend authority test; efficacy workflow assertion; server contract tests from originating slices remain green | planned | PDF, voice, course/exam polished UX, real model dependency in CI |
| Chat must be grounded and tool-governed | ADR-0015, ADR-0016, ADR-0017, ADR-0018 | Study Context-aware Chat tab, Agent Runtime seam, Tool Registry classes | SYN-012 | `packages/domain/agent-runtime`, `packages/domain/tool-registry`, `packages/web/chat`, `packages/adapters/langgraph`, `packages/server/routes/chat` | Chat can read Study memory, create proposals, and request approval for Commit tools without direct mutation | Tool class tests; fake Agent Runtime workflow test; human-approval test | planned | Full LangGraph production adapter, multi-agent workflows, cloud tracing |
| Voice must stay transport-only | ADR-0020 | Voice pipeline transcript transport, Review routing, and later Chat routing adapter | SYN-013 | `packages/domain/voice`, `packages/adapters/voice-browser`, `packages/adapters/stt-local`, `packages/web/voice`, `packages/server/routes/voice` | Transcript events route to Review input before Chat exists; Chat routing is a separate leaf after Chat tab; Voice pipeline does not call Model Gateway or mutate Study memory | Transcript routing tests; permission-denied UI test; workflow test with fake transcript adapter; Chat target routing test after Chat exists | planned | Real Whisper integration, TTS, wake word, continuous VAD |
| Language tutoring is outside the foundation | ADR-0003 | Explicit deferral for Language session, Turn, Mistake extraction, CEFR, Skill tree workflows | DEF-001 | `roadmap/14-deferral-language-tutoring.md` | Omission is visible; revisit condition is documented | No implementation tests until reactivated; future slice must add workflow acceptance tests | explicitly_deferred | Deferred until Flashcard domain, Learning Copilot, and Chat tab prove the foundation workflow |
| Exams are outside the foundation | ADR-0003 | Explicit deferral for exam manager, exam sessions, results, reports | DEF-002 | `roadmap/15-deferral-exams.md` | Omission is visible; revisit condition is documented | No implementation tests until reactivated; future slice must add workflow acceptance tests | explicitly_deferred | Deferred until authority-bound review mode is implemented and Provenance Ledger can guarantee exam-faithful prompts |
| Wiki is outside the foundation | ADR-0003 | Explicit deferral for standalone wiki pages and wiki search | DEF-003 | `roadmap/16-deferral-wiki.md` | Omission is visible; revisit condition is documented | No implementation tests until reactivated; future slice must add workflow acceptance tests | explicitly_deferred | Deferred unless Learner Overlay proves insufficient for notes and explanations |
| Knowledge graph visualization is outside the foundation | ADR-0003 | Explicit deferral for graph visualization and graph layout | DEF-004 | `roadmap/17-deferral-knowledge-graph.md` | Omission is visible; revisit condition is documented | No implementation tests until reactivated; future slice must add workflow acceptance tests | explicitly_deferred | Deferred until Retrieval Facet/source graph data exists and a concrete user workflow needs visualization |
| Legacy import/export is outside the foundation | ADR-0003 | Explicit deferral for CSV/JSON deck import/export from sre-engine | DEF-005 | `roadmap/18-deferral-legacy-import-export.md` | Omission is visible; revisit condition is documented | No implementation tests until reactivated; future slice must add workflow acceptance tests | explicitly_deferred | Deferred in favor of Source Inbox ingestion; revisit when legacy data migration is required |
| Curriculum Authoring Workflow is outside the foundation | ADR-0003 | Explicit deferral for CAW markdown workflow, generated cards, graph approval, pending-review deck workflow | DEF-006 | `roadmap/19-deferral-curriculum-authoring.md` | Omission is visible; revisit condition is documented | No implementation tests until reactivated; future slice must add workflow acceptance tests | explicitly_deferred | Deferred until Source Inbox, Provenance Ledger, Ratification, and Learning Copilot are stable |

## Cross-Slice MVP Workflow Acceptance Test

1. User creates a personal Study Context named "Bayes revision".
2. System renders the shell with Interface locale, Study language, and Appearance defaults from ui-system.
3. System shows an empty Source Inbox, no Concepts, no Retrieval Facets, no due reviews, and zero Statistics.
4. User drops markdown text explaining Bayes' theorem into the Source Inbox.
5. Source Ingestion normalizes the source; Provenance Ledger classifies it as personal Authority Set; no Retrieval Facet is scheduled.
6. Learning Copilot proposes one draft Concept label and two candidate Retrieval Facets from the source.
7. User ratifies one Retrieval Facet.
8. Review Orchestrator renders a Prompt Instance for that Retrieval Facet using a deterministic Prompt renderer.
9. User asks for help before answering.
10. Learning Copilot withholds the direct answer, offers a hint or Socratic question, and records Efficacy evidence.
11. User marks the prompt `Bad prompt`.
12. System records a Calibration outcome, does not update the Scheduler interval, and Statistics shows one calibration event.
13. User reviews again, receives an in-scope Prompt Instance, and gives `Good`.
14. FSRS Scheduler adapter updates the Retrieval Facet due date; Statistics shows one Memory outcome, one Calibration outcome, and Open Learner Model evidence for the related Concept.
15. Invariant: imported source remains immutable, no unratified candidate is scheduled, Prompt Instance text and Efficacy evidence are never part of Scheduler input, and Interface locale changes never mutate Study language.

## Next Implementable Slice

`SYN-001` / [#2](https://github.com/Sivanirosh/synapse/issues/2) is the first executable implementation issue. After it lands, [#7](https://github.com/Sivanirosh/synapse/issues/7) can start the Scheduler policy line, [#15](https://github.com/Sivanirosh/synapse/issues/15) can start the persistence line, [#25](https://github.com/Sivanirosh/synapse/issues/25) can start the Model Gateway seam, and [#29](https://github.com/Sivanirosh/synapse/issues/29) can start the UI-system line in parallel.

`SYN-002` through `SYN-013` remain roadmap-level slices. Several are decomposed into smaller GitHub leaf issues so AFK agents can work through TDD-sized behavior clusters. The complete issue mapping is in `roadmap/github-issues.md`.

`DEF-001` through `DEF-006` are intentionally `explicitly_deferred`.

## GitHub Leaf Issue Decomposition

Tracking issues preserve roadmap context and should not be implemented directly. Agents should pick the leaf implementation issues listed below once their blockers are complete.

| Roadmap slice | GitHub implementation leaves |
|---|---|
| SYN-001 | [#2](https://github.com/Sivanirosh/synapse/issues/2) |
| SYN-002 | [#15](https://github.com/Sivanirosh/synapse/issues/15), [#16](https://github.com/Sivanirosh/synapse/issues/16) |
| SYN-003 | [#17](https://github.com/Sivanirosh/synapse/issues/17), [#18](https://github.com/Sivanirosh/synapse/issues/18), [#19](https://github.com/Sivanirosh/synapse/issues/19) |
| SYN-004 | [#20](https://github.com/Sivanirosh/synapse/issues/20), [#21](https://github.com/Sivanirosh/synapse/issues/21) |
| SYN-005 | [#6](https://github.com/Sivanirosh/synapse/issues/6) |
| SYN-006 | [#7](https://github.com/Sivanirosh/synapse/issues/7) |
| SYN-007 | [#22](https://github.com/Sivanirosh/synapse/issues/22), [#23](https://github.com/Sivanirosh/synapse/issues/23), [#24](https://github.com/Sivanirosh/synapse/issues/24) |
| SYN-008 | [#25](https://github.com/Sivanirosh/synapse/issues/25), [#26](https://github.com/Sivanirosh/synapse/issues/26), [#36](https://github.com/Sivanirosh/synapse/issues/36) |
| SYN-009 | [#27](https://github.com/Sivanirosh/synapse/issues/27), [#28](https://github.com/Sivanirosh/synapse/issues/28), [#37](https://github.com/Sivanirosh/synapse/issues/37) |
| SYN-010 | [#29](https://github.com/Sivanirosh/synapse/issues/29), [#30](https://github.com/Sivanirosh/synapse/issues/30) |
| SYN-011 | [#12](https://github.com/Sivanirosh/synapse/issues/12) |
| SYN-012 | [#31](https://github.com/Sivanirosh/synapse/issues/31), [#32](https://github.com/Sivanirosh/synapse/issues/32), [#33](https://github.com/Sivanirosh/synapse/issues/33), [#34](https://github.com/Sivanirosh/synapse/issues/34), [#35](https://github.com/Sivanirosh/synapse/issues/35) |
| SYN-013 | [#14](https://github.com/Sivanirosh/synapse/issues/14), [#38](https://github.com/Sivanirosh/synapse/issues/38) |
