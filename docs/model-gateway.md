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

## Local Runtime Adapters

`@synapse/adapters` also exports local model adapters:

- `createLlamaCppModelGateway(options)`: calls a llama.cpp server through its
  OpenAI-compatible `/v1/chat/completions` endpoint.
- `createOllamaModelGateway(options)`: calls Ollama's native `/api/chat`
  endpoint, useful when the available local model is managed by Ollama.
- `createLocalModelGateway(options)`: picks either runtime explicitly.
- `createConfiguredLocalModelGateway(env)`: reads `SYNAPSE_MODEL_RUNTIME`,
  `SYNAPSE_MODEL_BASE_URL`, `SYNAPSE_MODEL`, and
  `SYNAPSE_MODEL_TEMPERATURE`.

Recommended local settings for this workstation right now:

```bash
SYNAPSE_MODEL_RUNTIME=ollama
SYNAPSE_MODEL_BASE_URL=http://127.0.0.1:11434
SYNAPSE_MODEL=gemma4:e4b
SYNAPSE_MODEL_TIMEOUT_MS=120000
```

Run the local connection smoke check with:

```bash
pnpm check:model
```

On this workstation, the smoke check auto-detects Ollama at
`http://127.0.0.1:11434` and selects the local `gemma4:e4b` model when the
environment is not set.

For llama.cpp, start a compatible local server, then point Synapse at it:

```bash
llama-server -m /path/to/model.gguf --host 127.0.0.1 --port 8081
SYNAPSE_MODEL_RUNTIME=llama.cpp
SYNAPSE_MODEL_BASE_URL=http://127.0.0.1:8081
SYNAPSE_MODEL=local-gguf
```

GGUF files imported through Settings are copied into the Local Model Library
under the app model directory. Users can also copy `.gguf` files into that
directory and use `Scan folder` in Settings. See `docs/local-models.md` for the
storage, registry, and managed runtime contract.

Settings can start a managed `llama-server` process for the selected model when
`llama-server` is available on `PATH` or `SYNAPSE_LLAMA_SERVER_BIN` points to
the executable. The managed runtime is local-only and exposes the selected
model through the same OpenAI-compatible llama.cpp base URL used by the Model
Gateway.

The adapter always returns Synapse-owned `ModelGatewayResponse` chunks. Provider
responses never cross into domain, server route, or frontend code.

## User Configuration Surface

The local API exposes a redacted model connection contract at
`GET /api/model-connection` and accepts updates at `PATCH /api/model-connection`.
The Settings screen uses that route to switch between:

- Local runtimes: Ollama or llama.cpp, with a user-provided model id.
- API runtimes: any OpenAI-compatible endpoint with provider name, base URL,
  model id, and API key.

The route follows the AI SDK provider pattern: provider configuration
(`name`, `baseURL`, `apiKey`) creates the provider, then the selected `model`
is passed when Synapse builds the concrete language model. API keys are accepted
on update but are never returned by the API; the response only reports
`apiKeyConfigured`.

Environment defaults can seed the same connection shape. DeepSeek is the default API preset:

```bash
DEEPSEEK_API_KEY=...
# Optional overrides; these are the defaults when an API key is present.
SYNAPSE_MODEL_SOURCE=api
SYNAPSE_MODEL_PROVIDER_NAME=deepseek
SYNAPSE_MODEL_BASE_URL=https://api.deepseek.com/v1
SYNAPSE_MODEL=deepseek-v4-flash
```

`SYNAPSE_MODEL_API_KEY` is still accepted and takes precedence over
`DEEPSEEK_API_KEY`. If neither `SYNAPSE_MODEL_SOURCE` nor a model API key is
set, Synapse keeps the local runtime default. Set `SYNAPSE_MODEL_SOURCE=local`
to force local model mode even when `DEEPSEEK_API_KEY` is present.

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
