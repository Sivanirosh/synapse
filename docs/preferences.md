# Preferences

Preferences are local Learning experience memory. They do not own backend
Learning truth.

## Interface Locale

Interface locale controls UI chrome, translation keys, and regional formatting.
The first supported locales are:

- `en`
- `fr`

`createInterfaceLocalePreferenceStore(storage)` persists:

```json
{
  "interfaceLocale": "en"
}
```

The UI-system helpers are:

- `translate(key, interfaceLocale)`
- `formatInterfaceDate(value, interfaceLocale)`

Changing Interface locale must not mutate Study Context `studyLanguage`.

## Appearance

Appearance controls UI tokens and mode:

- `light`
- `night`
- `system`

Changing Appearance must not mutate Study Context data, Scheduler state,
Learning evidence, Statistics, or Open Learner Model projections.

## Study Language

Study language is not a preference. It is Study Context data owned by backend
Learning truth.

The persistence method is:

- `updateStudyContextLanguage({ studyContextId, studyLanguage })`

Changing Study language must not mutate Interface locale.

Covered by:

```bash
pnpm test -- tests/locale-study-language.test.ts
```
