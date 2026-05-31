# SYN-010 UI System Locale And Appearance

Back-reference: [00-matrix.md](./00-matrix.md)

Status: `planned`

## Scope

Implement the foundation UI-system module for Interface locale, Study language, and Appearance. This slice prevents the MVP UI from hard-coding strings, colors, or language assumptions before the first end-to-end web flow.

## Out Of Scope

Full translation catalog, advanced accessibility settings, custom theme editor, right-to-left layout, per-source translation, and polished design system documentation.

## Data Model Changes

Preference memory:

- `interfaceLocale`
- `appearanceMode` (`light` | `night` | `system`)
- default `studyLanguage` for new Study Contexts

Study Context:

- `studyLanguage`

## API Changes

Public module interfaces:

- `Appearance.tokens(mode)`
- `Locale.formatDate(value, interfaceLocale)`
- `Locale.translate(key, interfaceLocale)`
- `StudyLanguage.resolve(studyContextId, preferenceMemory)`

Server endpoints may be thin wrappers for preference persistence:

- `GET /preferences`
- `PATCH /preferences`

Error contracts: unsupported locale, unsupported study language, invalid appearance mode.

## UI States

Success: UI renders with semantic tokens and selected Interface locale.
Empty: no saved preferences; defaults apply.
Loading: preferences loading.
Error: invalid preference value or failed load.
Permission-denied: not applicable.
Edge states: Interface locale changes while Study language remains unchanged; light/night mode changes without changing domain state.

## Migration / Backward Compatibility

No migration from `sre_engine` preferences. Defaults are local: Interface locale `en`, Study language `en`, Appearance `system`.

## Permissions Model

Local single-user. Preferences are local and do not grant access to Study memory.

## TDD Plan

1. RED: semantic Appearance token lookup returns light/night variants without hard-coded product UI colors.
2. GREEN: implement Appearance token module.
3. RED: Interface locale formatting changes UI date format without changing Study language.
4. GREEN: implement locale/preference separation.
5. RED: Study Context stores Study language independently from Interface locale.
6. GREEN: add Study language preference and Study Context field.

## Workflow Acceptance Test

1. User starts with default Interface locale `en`, Study language `en`, and Appearance `system`.
2. User changes Appearance to `night`.
3. UI re-renders with semantic night tokens.
4. User changes Interface locale to `fr`.
5. Edge condition: active Study Context has Study language `de`.
6. System changes app chrome/date formatting to French while preserving Study language `de`.
7. Invariant: product UI consumes semantic tokens and no Study Context language changes because of Interface locale.

## Acceptance Criteria

- Interface locale and Study language are separate stored values.
- Appearance exposes semantic tokens for product UI.
- MVP UI can consume tokens before SYN-011.
- Tests fail on hard-coded colors in product UI once product UI exists.

## Definition Of Done

- [ ] Data model changes applied and migrated, or explicitly not needed.
- [ ] API endpoints implemented with documented contracts, or explicitly not needed.
- [ ] All named UI states implemented: success, empty, loading, error, permission-denied, and edge states.
- [ ] Permissions enforced at the API layer, not only the UI, when permissions apply.
- [ ] Migration / backward-compatibility behavior verified.
- [ ] Unit tests pass.
- [ ] Workflow acceptance test passes.
- [ ] Learning efficacy behavior verified, or explicitly not applicable.
- [ ] Docs updated: README, API reference, user-facing docs, or architecture docs as applicable.
- [ ] Invariants checked: data integrity, idempotency, no orphaned records, no dangling references, and project-specific invariants.

## Open Questions Before `ready`

- Initial supported Interface locales.
- Initial supported Study language list.
- Exact token names for semantic roles.
