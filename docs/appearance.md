# Appearance

Appearance is owned by `@synapse/ui-system`. Product UI consumes semantic
tokens instead of one-off colors.

## Modes

Supported preference modes:

- `light`
- `night`
- `system`

`resolveAppearanceMode(mode, environment)` resolves `system` to `light` or
`night` from `prefersDark`.

## Token Contract

`getAppearanceTokens(mode, environment)` returns semantic tokens:

- `color.surfaceCanvas`
- `color.surfacePanel`
- `color.textPrimary`
- `color.textMuted`
- `color.accent`
- `color.borderSubtle`
- `spacing.page`
- `spacing.stack`
- `radius.control`
- `radius.panel`
- `typography.fontFamily`

## Preference Persistence

`createAppearancePreferenceStore(storage)` accepts localStorage-like storage:

- `getItem(key)`
- `setItem(key, value)`

The storage key is internal to UI-system. Invalid or missing values resolve to
`{ mode: "system" }`.

Appearance preference changes affect Learning experience only. They do not
mutate Study Context, Scheduler, Learning evidence, Statistics, or any other
backend-owned Learning truth.

Covered by:

```bash
pnpm test -- tests/appearance.test.ts
```
