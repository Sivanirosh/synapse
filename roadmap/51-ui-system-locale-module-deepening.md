# SYN-045 - UI-System Locale Module Deepening

Back-reference: [00-matrix.md](./00-matrix.md), row `SYN-045`.

Status: `done`

Completed on 2026-06-01 with `createInterfaceFormatter`, typed Interface
message keys, English/French catalog validation, regional formatters, and a
compatibility `translate()` wrapper.

## Scope

Deepen `@synapse/ui-system` from a small `translate(key, locale): string` helper into the stable Interface locale module that all later translation work must use. This slice delivers typed message descriptors, parameter interpolation, plural/select helpers, date/time/number formatting, fallback policy, and catalog validation for the first supported Interface locales: `en` and `fr`.

The goal is locality: screens should not need to know catalog shape, fallback rules, regional formatting details, or plural grammar. They should request learner-facing Interface-locale messages through one ui-system interface.

## Out Of Scope

- Translating every current screen. That is SYN-048.
- Propagating locale to every screen. That is SYN-046.
- Hardcoded-copy inventory and CI guardrails. That is SYN-047.
- Study language translation, Prompt Instance translation, Source translation, model response translation, RTL layout, external translation management, and custom locale packs.

## Data Model Changes

No canonical Learning truth changes. No persistence schema changes. Interface locale remains Preference memory through the existing local preference store.

Allowed ui-system type changes:

- replace or wrap the current `TranslationKey` union with a typed message descriptor map;
- add message parameter types for count, names, statuses, dates, and short dynamic fragments;
- add locale-aware formatter helpers for dates, times, numbers, and relative/status text.

## API Changes

No server endpoint changes.

Public ui-system interface additions should be documented in `docs/preferences.md`. Expected shape:

- `createMessageFormatter(interfaceLocale)`
- `formatMessage(key, params?)`
- `formatDate(value, options?)`
- `formatTime(value, options?)`
- `formatNumber(value, options?)`
- catalog validation that fails on missing locale keys or invalid descriptor params

Existing `translate(key, interfaceLocale)` may stay temporarily as a compatibility wrapper, but new code should use the deeper formatter interface.

Error contracts:

- unsupported Interface locale;
- missing message key;
- missing or invalid message parameters;
- invalid date/number input when a formatter cannot produce a meaningful UI value.

## UI States

- Success: callers receive localized strings and regional formatting for supported locales.
- Empty: missing saved preference falls back to Interface locale `en`.
- Loading: not applicable at the module level; callers may use the same formatter before or after screen data loads.
- Error: unsupported locale, missing key, or bad parameters fail in tests and expose a deterministic error in development.
- Permission-denied: not applicable; locale preference does not grant access.
- Edge states: French plural rules, zero/one/many counts, unknown dynamic status, invalid date, and fallback behavior are covered by tests.

## Migration / Backward Compatibility

Existing stored `synapse.interfaceLocale` values remain valid. Unknown stored values continue to fall back to `en`. Existing `translate()` call sites remain compatible until SYN-046/SYN-048 migrate them.

## Permissions Model

No permissions apply. Changing Interface locale must not call backend mutation endpoints and must not create Learning evidence, Retrieval Facets, Scheduler state, Statistics, or Open Learner Model projections.

## Test Plan

- Unit tests for supported locales, fallback locale, unsupported locale rejection, missing key detection, and catalog completeness.
- Unit tests for parameter interpolation and plural/select messages in English and French.
- Unit tests for date/time/number formatting through the ui-system interface, not browser-default `undefined` locale.
- Regression test that changing Interface locale does not mutate Study language.

## Workflow Acceptance Test

1. User starts with no saved Interface locale preference.
2. System resolves Interface locale `en`, creates a message formatter, and formats a count-sensitive due-card label.
3. User changes Interface locale to `fr`.
4. Edge condition: the caller requests the same due-card label with zero, one, and multiple counts, plus a date value.
5. System returns French messages and French regional formatting, or a deterministic development error for invalid parameters.
6. Invariant: only Preference memory changes; Study language and Learning truth remain untouched.

## Acceptance Criteria

- Product UI can request localized messages and regional formatters through one ui-system interface.
- Message parameters and plural/select behavior are typed and tested.
- Missing keys and missing locale entries fail catalog validation.
- Unsupported locales still fail deterministically.
- `translate()` remains either compatible or deliberately replaced with a documented migration path.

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

None blocking. Assumption: use a Synapse-owned typed message module plus standard `Intl.*` formatters first; introduce a third-party ICU/messageformat dependency only if this slice proves the local descriptor approach is too shallow.
