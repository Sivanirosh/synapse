# SYN-048 - Complete Interface-Locale Translation Rollout

Back-reference: [00-matrix.md](./00-matrix.md), row `SYN-048`.

Status: `done`

Completed on 2026-06-01 for the current runtime app chrome in
`packages/web/src`. Interface locale copy now flows through the ui-system
English/French catalog while Deck names, Source material, Prompt Instances,
Learner Responses, Feedback Verdicts, model responses, and diagnostics remain
outside Interface-locale translation.

## Scope

Translate all current Interface-locale app chrome into English and French through the deep ui-system Locale module. This includes navigation, headings, labels, buttons, segmented controls, empty/loading/error/recovery states, ARIA labels, placeholders, confirmation prompts, status chips, local model/storage copy, Review flow chrome, Authoring workflow chrome, Deck Library chrome, Chat chrome, Insights chrome, and Settings chrome.

This slice clears the hardcoded-copy baseline created by SYN-047 for current product UI.

## Out Of Scope

- Translating Study language content: Deck names, Source material, Prompt Instances, Learner Responses, Feedback Verdicts, model responses, source quotes, generated Draft Card text, and learner-authored text.
- Bilingual Review Cards or automatic Source translation.
- RTL layout.
- Locales beyond `en` and `fr`.
- External translator workflow, translation memory, or custom locale pack loading.

## Data Model Changes

No Learning truth or persistence changes. Interface locale remains Preference memory. No migration is required for existing Decks, Sources, Review Cards, or Learning evidence.

## API Changes

No server endpoint changes.

Frontend/catalog changes:

- all app chrome message keys live in ui-system;
- messages support required parameters and plurals;
- shared recovery copy uses the same formatter path;
- document `lang`/`dir` and regional formatters are already provided by SYN-046.

## UI States

- Success: every primary screen renders translated app chrome in `en` and `fr`.
- Empty: first-run Home, empty Deck Library, no Sources, no Draft Cards, no Review Cards, no due Review, empty Chat, and no Insights states are translated.
- Loading: route-level skeletons, Review loading, Authoring run progress, Chat processing, model checks, and storage/model actions are translated.
- Error: API unavailable, model unavailable, generation failed, feedback failed, source invalid, ratification failed, permission denied, and unknown recovery chrome is translated while preserving diagnostic details.
- Permission-denied: permission/recovery labels are translated and backend denial detail is preserved.
- Edge states: locale changes during pending Review, Chat, Authoring, model/runtime/storage actions; dynamic names and Study language text are not translated.

## Migration / Backward Compatibility

No persisted data migration. Existing English copy selectors in tests should move to roles, accessible names from the catalog, or locale-aware helper assertions. Copy assertions remain only where learner-facing language is part of the product contract.

## Permissions Model

No new permissions. Translation does not change backend authorization, Tool Registry policy, Provenance Ledger decisions, Ratification, Scheduler state, or model routing.

## Test Plan

- Catalog completeness tests for all current message keys in `en` and `fr`.
- Unit tests for representative pluralized/dynamic messages.
- Playwright workflow that switches Interface locale and visits Home, Decks, Authoring, Review, Chat, Insights, and Settings.
- Accessibility-name tests for translated controls and icon buttons.
- Responsive/visual smoke checks for French text expansion in dense controls.
- Frontend/backend boundary and no-Learning-truth-mutation tests remain green.

## Workflow Acceptance Test

1. User opens Synapse in English with one active Deck, one French Source, one due Review Card, one unavailable local model, and one empty Chat thread.
2. System renders English app chrome on Home, Decks, Authoring, Review, Chat, Insights, and Settings while preserving Deck names and Source text exactly.
3. User switches Interface locale to French.
4. Edge condition: the local model unavailable recovery notice, Review answer form, Authoring language policy controls, and Deck Library filters are all visible during the switch.
5. System translates app chrome, ARIA labels, placeholders, status labels, and regional formatting to French; diagnostic details and learner/study/model content remain unchanged.
6. Invariant: no locale switch writes Learning evidence, creates or edits Retrieval Facets, changes Scheduler state, changes Study language, changes Authoring language policy, or rewrites model output.

## Acceptance Criteria

- Switching Interface locale to French translates every current app chrome surface.
- Catalog completeness guard has no untranslated chrome baseline.
- Dynamic messages use typed parameters and plural rules instead of string concatenation in screens.
- Dates, times, and numbers use ui-system regional formatters.
- Study language and learner/model content are visibly preserved.
- French text expansion does not break core mobile and desktop layouts.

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

## Open Questions

- Blocked by SYN-045, SYN-046, and SYN-047.
- Decide whether Developer Diagnostics summary labels are Interface-locale chrome in this slice or remain English-only diagnostics under the allowlist.
