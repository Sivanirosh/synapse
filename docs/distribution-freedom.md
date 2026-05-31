# Distribution Freedom

Synapse core must remain usable without external authoring providers. This keeps
the project compatible with a permissive/open-core path and with a future hosted
premium tier.

## Rules

- Native Authoring is always available without external provider code.
- External recipe providers are optional adapters, never required core
  dependencies.
- Provider output is draft material only and must pass backend validation before
  Ratification.
- Ratification, Provenance Ledger, and Scheduler boundaries still apply to every
  provider.
- AGPL/GPL or stronger-copyleft implementation code must not be copied into
  Synapse core packages.

## Provider Boundary

Optional providers implement the `AuthoringRecipeProvider` interface. Provider
capability metadata includes supported source types, prompt formats, local/cloud
execution, availability, and license notes.

The default policy blocks stronger-copyleft providers and cloud-only providers.
The native provider remains available when optional providers are missing,
disabled, blocked, or removed.

## Guardrails

`pnpm check:boundaries` enforces:

- web cannot import learning-truth internals
- provider SDKs stay behind adapters
- LangGraph stays behind adapters
- external authoring provider implementation imports are blocked from core
- stronger-copyleft source markers are blocked from core source
- external authoring provider packages cannot become required dependencies

These checks are not legal advice. They are engineering guardrails that prevent
accidental lock-in while the licensing strategy remains open.
