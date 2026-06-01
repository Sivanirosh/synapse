# SYN-044 - Study Chat Panel Runtime UI Upgrade

Back-reference: [00-matrix.md](./00-matrix.md), row `SYN-044`.

Status: `done`

## Scope

Upgrade the Study Chat tab from a placeholder conversation into a capable local-model chat surface inspired by llama-ui patterns while staying inside Synapse's React/CSS product grammar. This slice delivers markdown/code/math/table rendering, assistant actions, structured tool/proposal/approval event cards, model-readiness status, auto-resizing composer behavior, processing feedback, and scroll-to-bottom recovery.

## Out Of Scope

- Token-by-token streaming transport; the current typed `sendChatTurn` response remains the contract.
- File attachments, MCP prompt/resource pickers, audio recording, and model selector dropdowns from llama-ui.
- Executing approval decisions from the Chat tab; this slice only renders approval-required state.
- Durable conversation history beyond existing Agent Runtime checkpoint behavior.

## Data Model Changes

No canonical Learning truth changes. Chat turn UI metadata such as copied state, regenerated turn state, and elapsed latency is browser-local presentation state only.

## API Changes

No endpoint or contract shape changes. The screen continues to consume:

- `POST /api/contexts/:studyContextId/chat-turn`
- `POST /api/voice/route-transcript`
- model health and model connection snapshots already exposed through Settings/AppShell state

## UI States

- Success: formatted assistant response, event cards, copy/regenerate actions, model status, and usable composer.
- Empty: suggestion prompts explain productive Study Chat actions without becoming a marketing surface.
- Loading: processing strip and pending assistant row while a turn is in flight.
- Error: existing recovery notice for model/API/chat failure remains visible above the composer.
- Permission-denied: tool/provenance denial events render as event cards rather than silent chips.
- Edge states: local model unavailable; user scrolls away while a response arrives; user regenerates an older assistant turn; clipboard copy fails; IME composition must not submit early.

## Migration / Backward Compatibility

Existing Chat tab entry point, heading, composer label, and voice-routing workflow remain compatible with current Playwright coverage. Existing plain-text responses render as markdown paragraphs.

## Permissions Model

No new permissions. Backend Tool Registry and Provenance Ledger continue to enforce read/proposal/commit boundaries. The frontend renders proposal and approval state but does not mutate Learning truth.

## Test Plan

- Add a workflow check that sends a Study Chat turn and verifies the upgraded assistant actions/event rendering are present.
- Keep existing Chat tab and voice transcript routing checks green.
- Run `pnpm check`, including dependency-boundary tests, to prove the web layer still consumes contracts/data rather than backend/domain internals.

## Workflow Acceptance Test

1. User opens the Chat tab for an active Deck.
2. System shows model readiness, source-grounded scope, empty-state suggestions, and an enabled composer.
3. User asks a Study Chat question.
4. System shows a processing state, then renders the assistant answer with structured event cards and copy/regenerate actions.
5. Edge condition: the user scrolls away or regenerates an assistant turn after the first answer.
6. System preserves the learner turn, replaces only the regenerated assistant response, offers scroll recovery, and keeps any model/tool failure in the recovery notice.
7. Invariant: Chat UI state never writes Scheduler state, Learning evidence, Retrieval Facets, Provenance decisions, Statistics, or Open Learner Model projections directly.

## Acceptance Criteria

- Assistant responses render markdown features needed for local model output: headings, lists, tables, inline code, fenced code blocks, and math.
- Code blocks expose copy actions and preserve language labels.
- Assistant turns expose copy and regenerate actions without duplicating learner messages.
- Tool, proposal, approval, and denial events render as inspectable cards.
- The composer auto-resizes, handles Enter/Shift+Enter, and respects IME composition.
- Scroll-to-bottom recovery appears when the user is away from the newest turn.
- Local model status is visible from the Chat tab.

## Definition Of Done

- [x] Data model changes applied and migrated, or explicitly not needed.
- [x] API endpoints implemented with documented contracts, or explicitly not needed.
- [x] All named UI states implemented: success, empty, loading, error, permission-denied, and edge states.
- [x] Permissions enforced at the API layer, not only the UI, when permissions apply.
- [x] Migration / backward-compatibility behavior verified.
- [x] Unit tests pass.
- [x] Workflow acceptance test passes.
- [x] Docs updated: README, API reference, user-facing docs, or architecture docs as applicable.
- [x] Invariants checked: data integrity, idempotency, no orphaned records, no dangling references, and project-specific invariants.

## Completion Notes

- Added a dedicated React Study Chat screen with auto-resizing composer, IME-safe submit handling, voice routing, processing state, scroll recovery, model-readiness status, copy, and regenerate actions.
- Added `ChatMarkdown` with GFM, line breaks, math rendering, KaTeX, syntax highlighting, safe external links, table wrapping, and copyable fenced code blocks.
- Replaced proposal/event chips with structured event cards that keep proposal and approval requirements visible without granting frontend mutation authority.
- Updated the Chat workflow acceptance test to assert proposal, approval, copy, regenerate, and voice-routing behavior.
- Verification: `pnpm --filter @synapse/web typecheck`, `pnpm test:workflow -- tests/workflow/empty-shell.spec.ts`, and `pnpm test:workflow -- tests/workflow/production-readiness.spec.ts`. The chained `pnpm check` command passed typecheck, boundaries, and 228 unit tests, but its workflow phase hit transient port/Vite-restart flakes when run immediately after Vitest.

## Open Questions

None blocking. Assumption: llama-ui is used as design and interaction reference, not as copied Svelte/Tailwind source.
