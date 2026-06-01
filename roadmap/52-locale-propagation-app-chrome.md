# SYN-046 - Locale Propagation Across App Chrome

Back-reference: [00-matrix.md](./00-matrix.md), row `SYN-046`.

Status: `done`

Completed on 2026-06-01 with an app-wide `InterfaceLocaleProvider`,
`useInterfaceText()`, document `lang`/`dir` propagation, and shared app chrome
using the ui-system formatter path.

## Scope

Make Interface locale reachable from every app chrome surface through one frontend path after SYN-045 lands. This slice adds an app-level locale provider or equivalent hook, updates document `lang` and `dir`, migrates shared state formatters to ui-system, and removes current prop-drilling gaps where only `Shell`, `HomeScreen`, and `SettingsScreen` receive locale.

## Out Of Scope

- Completing all English/French translations. That is SYN-048.
- Building hardcoded-copy guardrails. That is SYN-047.
- Changing Study language ownership, Authoring language policy behavior, model response language, or backend Learning truth.

## Data Model Changes

No Learning truth changes. Interface locale remains Preference memory. Frontend-only provider state may mirror the existing preference hook but must not become a second persistence source.

## API Changes

No server endpoint changes.

Frontend interface changes:

- app-level `InterfaceLocale` provider/hook or equivalent localized formatter access;
- document metadata update for `lang` and `dir`;
- shared `formatDate`, `formatTime`, and `formatNumber` usage through ui-system;
- screen props simplified where locale is no longer manually threaded through every route.

## UI States

- Success: Home, Decks, Authoring, Review, Chat, Insights, Settings, Shell, shared state components, and recovery notices can all read Interface locale.
- Empty: empty screens still render through the locale provider when no Decks, Sources, Draft Cards, Review Cards, or Insights exist.
- Loading: skeletons, loading panels, pending model/review/chat states render through the locale provider.
- Error: recovery notices and route load failures can render localized chrome without changing error details.
- Permission-denied: permission/recovery notices render localized chrome while preserving backend denial details.
- Edge states: locale changes while a Review session, Chat turn, Authoring run, or model check is pending; current UI state is preserved.

## Migration / Backward Compatibility

Existing screens continue to render in English until SYN-048 translates their message keys. This slice should avoid changing user workflow behavior except for document metadata and formatter source.

## Permissions Model

No new permissions. Locale propagation is presentation state only. Backend permissions and Learning truth remain enforced by existing route/domain modules.

## Test Plan

- App-shell test for provider availability on all primary screens.
- Document `lang`/`dir` test for `en` and `fr`.
- Formatter test proving screen date/time/status rendering uses ui-system locale instead of `Intl.DateTimeFormat(undefined)`.
- Frontend/backend boundary test remains green.
- Workflow smoke test for switching locale during pending app state.

## Workflow Acceptance Test

1. User opens the app in English and navigates through Home, Decks, Authoring, Review, Chat, Insights, and Settings.
2. System renders each route inside the same Interface locale provider and sets document `lang="en"`.
3. User switches Interface locale to French from Settings.
4. Edge condition: Chat has a pending turn and Review has a pending Feedback job during the switch.
5. System sets document `lang="fr"`, keeps both pending states alive, and lets every route read the new formatter without remounting Learning truth.
6. Invariant: no locale provider update imports backend/domain internals or mutates Study language, Scheduler state, Learning evidence, Statistics, or Open Learner Model projections.

## Acceptance Criteria

- Every primary route can access the ui-system Interface locale formatter.
- Document `lang` and `dir` follow Interface locale.
- Date/time/number formatting no longer uses browser-default locale in product UI.
- Locale changes preserve active Review, Chat, Authoring, model, and storage UI state.
- Frontend/backend import-boundary checks stay green.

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

- Blocked until SYN-045 defines the formatter interface.
- Confirm whether `dir` should remain `ltr` for `en` and `fr` only, with RTL support explicitly deferred until a future locale expands the supported set.
