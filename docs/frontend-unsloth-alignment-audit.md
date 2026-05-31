# Frontend Alignment Audit

Status: planning input for SYN-016, SYN-017, SYN-020.

This audit applies `redesign-existing-projects` to the current Synapse web app. It is not a redesign brief by itself; it identifies what must be handled by execution-grade slices without breaking the frontend/backend separation in ADR-0025.

## Scan

- Framework: React 19 on Vite.
- Styling: vanilla CSS in `packages/web/src/styles.css`, with semantic tokens from `@synapse/ui-system`.
- Icons: one custom inline SVG set in `packages/web/src/components/Icon.tsx`; no icon dependency.
- App state: current web UI is fixture-backed through `packages/web/src/data/fixtures.ts`.
- Boundary: `@synapse/web` must consume `@synapse/contracts` and `@synapse/ui-system`, not domain internals.
- Current visual direction: "Public Reading Room" warm graphite/ochre. The user accepted the restrained product grammar but rejected the palette.
- Target product grammar: Unsloth Studio-inspired interaction language, without copying brand, code, exact palette, or AGPL implementation.

## Diagnosis

### Product-Flow Gaps

- Review currently has reveal-first behavior; it lacks the preserved written-answer cell from the Qt app.
- `Basic` and `Typed` legacy behavior is not represented as a merged `Recall prompt` contract.
- `Cloze prompt` and `Choice prompt` are not first-class UI states.
- Review has tutor scaffold buttons but no `Learner Response`, `Feedback job`, `Feedback Verdict`, or follow-up chat handoff.
- The chat affordance is a nav destination only; there is no global `Chat Dock` reachable from every panel.
- Voice is not visibly routed as transcript-to-response in Review.
- Source Inbox and Authoring are not separated in UI; Authoring workspace does not exist yet.
- Ratification queue for generated material does not exist in web UI.

### Visual And Interaction Gaps

- The current review layout is close to a study desk, but it does not yet match the Unsloth-style product grammar: compact top model/status strip, dense but calm controls, persistent dock entry, editable generated rows, recipe cards, preview-before-run, and validation states.
- Palette is unresolved. Current warm graphite/ochre should be treated as a replaceable token set, not the final brand palette.
- Buttons have hover, active, and focus states, but loading, pending, stale, and invalid-output states need screen-specific components instead of generic placeholders.
- Cards and panels use a mostly uniform radius and surface language. Future UI slices should tighten inner controls and reserve softer radius for outer containers.
- The review page already uses desktop side panes, but mobile states for answer input, feedback streaming, and Chat Dock need explicit acceptance tests.

### State Gaps

- Missing review states: answer empty, response submitted, deterministic feedback available, feedback pending, feedback failed, late verdict received, manual rating before verdict, stale feedback job, unsupported prompt format.
- Missing prompt-format states: cloze blank spans, cloze invalid span, choice selected/unselected, choice distractor rationale visible in authoring review, recall accepted variants visible when relevant.
- Missing chat states: dock closed, dock open, review-anchored thread, context-only thread, model unavailable, tool/provenance denied, follow-up summary saved or discarded.
- Missing authoring states: source selected, no eligible chunks, preview rows, running recipe, partial generation, invalid candidate, duplicate candidate, candidate accepted/edited/merged/split/rejected/regenerated.

### Code Quality Gaps

- Product screens still mirror domain shapes in `packages/web/src/data/model.ts`; the next real implementation should promote needed DTOs into `@synapse/contracts`.
- Several UI styles use inline `style` props for spacing and labels. They are acceptable for the current prototype but should be consolidated as components during implementation slices.
- `App.tsx` uses `minHeight: "100vh"`; the app shell CSS should prefer `100dvh` where viewport height matters on mobile.
- No metadata/favicons pass has been done; this is not part of the review-first slices.

## Fix Direction

- Do not rewrite the frontend. Extend the current shell and review surface through typed contracts.
- Replace palette through semantic tokens only; do not hard-code visual decisions inside review logic.
- Make Review + Chat Dock the first visual implementation target.
- Make Authoring workspace a later visual target using Unsloth-like interaction grammar: recipe cards, preview-before-run, visual step flow, run history, candidate table, validation states, editable rows, and ratification handoff.
- Keep any Unsloth reference at the pattern level. Do not copy code, assets, brand, exact palette, or AGPL-licensed implementation.

## Roadmap Mapping

- SYN-014: prompt contracts, Answer Key readiness, Prompt format policy.
- SYN-015: Learner Response, Feedback job, Feedback Verdict evidence.
- SYN-016: Review UI alignment and answer-input states.
- SYN-017: Chat Dock and Review follow-up threads.
- SYN-019: Native Authoring pipeline and Versioned skill assets.
- SYN-020: Authoring workspace and Ratification queue UI.
