# Frontend redesign plan

Status: amended (2026-05-31). Companion to `PRODUCT.md`, `DESIGN.md`,
`CONTEXT.md`, the roadmap, and `docs/LLM-wiki/`. This plan covers wiring the
existing raw feature implementations into a redesigned, on-brand web frontend.
It supersedes SYN-011's "thin web flow" and extends SYN-010 (ui-system),
SYN-012 (chat), and SYN-013 (voice).

Amendment: the user accepted the restrained product UI grammar but rejected the
current warm graphite/ochre palette. Current frontend work should follow
`docs/frontend-unsloth-alignment-audit.md` and roadmap slices SYN-014 through
SYN-021: Review + Chat Dock first, then native Authoring. Palette changes must
flow through semantic Appearance tokens rather than hard-coded screen styles.

## A. Ground truth (what exists today)

Synapse has a rich raw backend and a storyboard frontend.

| Layer | Status |
|---|---|
| Domain (`@synapse/domain`) | Real. FSRS via `ts-fsrs@5.4.1`; full scheduler, prompt renderer, core types. |
| Persistence (`@synapse/adapters`) | Real. In-process store on `node:sqlite` (`:memory:` or file). Evidence log, projections, and all store methods. |
| AI seams | Real but deterministic. Model Gateway, Agent Runtime, Tool Registry, Learning Copilot (proposals + pedagogy/tutor loop), Voice. Ollama is a later swap behind the seam. |
| Server (`@synapse/server`) | Half. 12 route functions, no HTTP runtime wrapping them. |
| Web (`@synapse/web`) | Storyboard. `App.tsx` renders static snapshot props; no fetching, router, or real screens. |
| Tokens (`@synapse/ui-system`) | Stale. Old teal palette, 6 colors. Contradicts `DESIGN.md`. |

### API surface (server route functions, all in-process today)

`createHealthStatus`, `createMvpWorkflowRoute`, `createChatTurnRoute`,
`ratifyRetrievalFacetRoute`, `startReviewSessionRoute`,
`getActivePromptContextRoute`, `submitMemoryOutcomeRoute`,
`submitCalibrationOutcomeRoute`, `createCopilotProposalRoute`,
`createCopilotTutorTurnRoute`, `getStudyContextStatisticsRoute`,
`getOpenLearnerModelRoute`. Each takes a `SynapsePersistenceStore` (+ Model
Gateway / Agent Runtime / Tool Registry where relevant) and returns
`{ status, body }`.

### Domain model the UI renders (from `@synapse/domain`)

StudyContext (personal | course-exam) -> SourceInboxEntry ->
NormalizedSourceRecord + SourceChunk -> SourceClassification /
SourceAuthorityEligibility -> Concept -> RetrievalFacetCandidate ->
RetrievalFacet (with FSRS `SchedulerState`) -> PromptInstance -> ReviewSession /
ActivePromptContext -> MemoryRating (Again/Hard/Good/Easy) | CalibrationOutcome
(5 reasons) -> StudyContextStatistics -> OpenLearnerModel
(OpenLearnerConceptMastery with mastery, predicted retrievability, observed
retention, calibration burden, efficacy-evidence counts, evidence trace ids).

### Four structural gaps the redesign must close

1. **Transport.** Store runs on `node:sqlite` (server-only); web is browser
   React. Per ADR-0001 they cannot share memory, so we need a local Node HTTP
   server wrapping the route functions plus a typed fetch client. See
   [ADR 0022](./adr/0022-local-http-server-transport.md).
2. **Contracts.** Rich types live in `@synapse/domain`, but `web` may import only
   `@synapse/contracts` + `@synapse/ui-system` (enforced by
   `scripts/check-boundaries.mjs` and `tests/dependency-boundaries.test.ts`).
   Promote the wire DTOs into `@synapse/contracts`.
3. **Tokens.** Re-skin `ui-system` through semantic Appearance tokens. The old
   warm graphite/ochre set is no longer final; palette replacement is allowed
   as long as light/night, contrast, and token boundaries hold.
4. **Review-first screens.** The web app has a fixture-backed review desk, but
   it still lacks Recall/Cloze/Choice prompt rendering, written answer input,
   Feedback jobs, Feedback Verdicts, and Chat Dock.
5. **Authoring.** Source Inbox exists conceptually, but the native Authoring
   pipeline, Authoring workspace, Ratification queue, and versioned question
   skills need execution slices.

### Reference: sre-engine (the "something similar")

Full local SM-2 app (`/home/sivanirosh/Bureau/sre_engine`, QML/Qt, reference
only): Home, Decks, Browse, Exam, Insights, Graph, Curricula, Wiki, Language,
Docs, Settings. Synapse narrows to the foundation scope (deferrals DEF-001..006)
and upgrades SM-2 to FSRS. In scope: Study Hub, Concepts/Facets + Sources,
Review, Statistics/OLM, Chat, Voice, Settings. Deferred: Exam, Knowledge Graph,
Wiki, Language tutoring, Curriculum authoring, Docs, legacy import.

## B. The plan

### Guiding constraints

`DESIGN.md` remains the restraint/accessibility reference, but the palette is
reopened. Use the Unsloth Studio reference only as product/interaction grammar:
compact app shell, clear status strip, dense calm controls, accessible chat
dock, recipe cards, preview-before-run, validation states, editable rows, and
run history. Do not copy Unsloth code, branding, exact palette, assets, or AGPL
implementation. `PRODUCT.md` still governs: the interface disappears during
study; mobile-first; low-bandwidth; WCAG 2.2 AA; multilingual. Web import
boundary remains contracts + ui-system.

### Information architecture (Study-Context-centric)

- **Home**: across Study Contexts. What's due, recent activity, primary study
  action, create/open a context.
- **Study Context workspace** (the domain's unit of nesting), sections:
  **Sources** (Inbox + ingestion + provenance), **Authoring** (native
  source-to-question recipe runs + Ratification queue), **Concepts & Facets**
  (browse + Ratification), **Review** (the loop), **Insights** (Statistics +
  Open Learner Model), **Chat** (full tab) plus **Chat Dock** (always reachable).
- **Settings** (global): Appearance (light/night/system), Interface locale,
  default Study language.
- **Voice**: an affordance inside Review and Chat, not a nav destination.
- **Deferred** destinations are not built; if surfaced, honestly disabled.
- **Responsive**: desktop slim left rail; mobile bottom bar (Home, Library,
  Review, Insights, Chat) with Settings in the header. Mobile-first.

### Phases (each ends green on `pnpm check`)

| Phase | Goal | Key work |
|---|---|---|
| 0 · Foundations | Semantic tokens + shareable types | Expand `ui-system` tokens (data-viz, elevation, motion, focus ring, spacing); keep palette replaceable; CSS-variable token bridge; promote API DTOs into `@synapse/contracts`. |
| 1 · Transport | Browser can call backend | Local Node HTTP server (Hono recommended) instantiating the file-backed store + deterministic AI adapters, exposing the 12 routes; typed `apiClient` in web; Vite dev proxy; health check. |
| 2 · Shell + Home + Settings | App frame, disappearing UI | App shell, responsive nav, Appearance/locale/study-language wired to existing preference stores, Home with due/contexts, real empty/loading/error states. |
| 3 · Capture loop | Sources -> proposals -> ratified facets | Source Inbox + ingestion result + provenance; Copilot proposals; Ratification gate; Concepts & Facets browse. |
| 4 · Review loop (the heart) | Study that teaches | Review session, Recall/Cloze/Choice Prompt Instances, written Learner Response, async Feedback job, Feedback Verdict, Memory (Again/Hard/Good/Easy) + 5 Calibration reasons, scaffolded tutor turn, voice transcript as response, FSRS due/interval feedback. |
| 5 · Insight | Quiet, inspectable mastery | Statistics + Open Learner Model with evidence trace; colorblind-safe data viz (hue + shape/label); never a hero-metric dashboard. |
| 6 · Chat tab + Dock | Grounded, tool-governed | Full Chat tab plus global Chat Dock, Review follow-up thread anchors, grounded responses via Read tools, Proposal surfacing, pending Commit approval, Thread != Study memory, reuse of the Copilot pedagogy loop. |
| 7 · Authoring | Native source-to-question | Native Authoring pipeline, Versioned skill assets, Recall/Cloze/Choice candidate generation, Authoring language policy, Ratification queue, Authoring workspace with recipe-style interaction grammar. |
| 8 · Harden | Production-grade | WCAG 2.2 AA + keyboard + focus-visible, mobile pass, offline/low-bandwidth, reduced-motion, i18n expansion, refresh Playwright workflow, rerun `/impeccable document`. |

### Decisions (recommended defaults)

1. **Server runtime**: Hono on Node (tiny, typed) over raw `node:http` or
   Fastify.
2. **Data layer**: minimal typed fetch hooks (no TanStack Query) to honor the
   free/open/low-dep/offline-tolerant principle; revisit if caching grows.
3. **First milestone**: live end-to-end **AI-native review loop** = SYN-014,
   SYN-015, SYN-016, and SYN-017 first; defer Authoring workspace polish until
   the review contracts can consume generated material correctly.

### Cross-cutting

- Keep `vitest` + Playwright green every phase; update the MVP workflow spec as
  screens replace the storyboard.
- Respect deferrals; do not build Exam/Graph/Wiki/Language/Curricula/Docs.
- Ollama and real Whisper stay behind the Model Gateway / Voice seams; the
  redesign wires to deterministic adapters first.
- A throwaway design prototype explored UI directions before committing screens;
  it resolved to the two-pane "Study Desk" (Variant B), now folded into
  `packages/web/src/` (`app/`, `components/`, `screens/`) and removed. This plan
  governs what gets wired; those screens govern how it looks.
