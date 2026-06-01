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

The UI-system Locale module owns app chrome messages and regional formatters.
New UI code should use the formatter path:

- `createInterfaceFormatter(interfaceLocale)`
- `formatter.message(key, params?)`
- `formatter.date(value)`
- `formatter.dateTime(value)`
- `formatter.time(value)`
- `formatter.number(value, options?)`

Compatibility helpers remain available for older call sites:

- `translate(key, interfaceLocale)`
- `formatInterfaceDate(value, interfaceLocale)`

Catalog completeness is validated by `validateInterfaceMessages()`. Product UI
copy should live in `@synapse/ui-system`; learner-authored text, Deck names,
Source material, Prompt Instances, Learner Responses, Feedback Verdicts, model
responses, and diagnostic details stay in their original Study language.

Changing Interface locale must not mutate Study Context `studyLanguage`.

Run the static copy guard with:

```bash
pnpm check:locale-copy
```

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
