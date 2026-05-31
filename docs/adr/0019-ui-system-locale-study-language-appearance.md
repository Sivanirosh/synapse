# UI system owns locale, study language, and Appearance

Synapse ui-system will separate Interface locale, Study language, and Appearance. Interface locale controls visible UI strings and regional formatting; Study language controls source materials, Prompt Instances, Transcripts, explanations, and model responses inside a Study Context; Appearance owns light/night/system mode and semantic design tokens.

## Status

Accepted

## Consequences

- Product UI consumes semantic Appearance tokens instead of hard-coded colors.
- Prompt rendering and Chat tab receive Preference memory and Study Context language settings, but they do not own UI localization.
- Interface locale changes must not silently change Study language.
- Study language changes must not silently change app chrome language.
- Light/night/system mode is available from the foundation architecture, not added as later styling.
