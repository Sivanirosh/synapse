# Model Gateway

Model Gateway is Synapse's provider-independent model execution seam. Product
modules call the gateway contract; provider SDKs such as Vercel AI SDK stay
behind adapters.

## Public Contract

The contract is exported from `@synapse/domain/model-gateway`:

- `ModelGatewayRequest`
- `ModelGatewayResponse`
- `ModelGatewayChunk`
- `ModelGateway`
- `ModelGatewayError`

Requests contain:

- `model`
- `messages`
- `responseFormat`
- `toolCallPolicy`
- optional `metadata`

Responses contain:

- `id`
- `model`
- `text`
- `chunks`
- `finishReason`

Chunks are Synapse-owned shapes:

- `text-delta`
- `tool-call`
- `finish`

No provider response type, scheduler state, Retrieval Facet, Review session, or
Provenance Ledger object is part of the gateway response.

## Deterministic Adapter

`createDeterministicModelGateway(fixture)` is exported from `@synapse/adapters`.
It supports tests and later Learning Copilot fixtures without a real local
model. It can return text chunks or tool-call chunks and enforces
`toolCallPolicy: "none"` by rejecting tool-call output.

## Provider Boundary

Provider SDK imports are guarded by `scripts/check-boundaries.mjs`.

Allowed:

- `packages/adapters/src/**` may import provider SDK packages.

Rejected:

- domain modules
- server modules
- web modules
- contracts
- UI system

The first real provider adapter may use Vercel AI SDK Core and an
Ollama-compatible provider, but those types must be translated into the
Synapse-owned gateway contract before product code sees them.

Covered by:

```bash
pnpm test -- tests/model-gateway.test.ts tests/dependency-boundaries.test.ts
```
