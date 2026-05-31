# Model Gateway seam

Synapse product modules will depend on a Model Gateway module instead of importing Vercel AI SDK or provider packages directly. Vercel AI SDK is accepted as the first adapter behind that seam because it provides streaming, provider management, and self-hosted model integration while still letting Synapse preserve its local-first model policy.

## Status

Accepted

## Consequences

- Domain and product modules must not import `ai`, `@ai-sdk/react`, or provider packages directly.
- The first Model Gateway adapter may use Vercel AI SDK Core and an Ollama-compatible provider.
- AI SDK UI hooks may be used only behind a Synapse-owned Chat tab adapter, not as the durable product model.
- Vercel AI Gateway and cloud providers remain outside the first migration unless a later ADR explicitly changes the local-first policy.
