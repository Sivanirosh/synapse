import { createLocalModelGateway } from "../packages/adapters/src/model-gateway.ts";

const DEFAULT_OLLAMA_BASE_URL = "http://127.0.0.1:11434";
const DEFAULT_LLAMA_CPP_BASE_URL = "http://127.0.0.1:8081";

const config = await resolveConfig(process.env);
const gateway = createLocalModelGateway(config);
const checkedAt = new Date().toISOString();
const startedAt = Date.now();
const response = await gateway.run({
  model: "local-model-health-check",
  messages: [
    {
      role: "system",
      content: "Reply with exactly synapse-local-ok and no other words."
    },
    {
      role: "user",
      content: "Local model connection smoke test."
    }
  ],
  responseFormat: "text",
  toolCallPolicy: "none"
});

const result = {
  runtime: config.runtime,
  baseUrl: config.baseUrl,
  configuredModel: config.model,
  status: "available",
  checkedAt,
  latencyMs: Date.now() - startedAt,
  model: response.model,
  finishReason: response.finishReason,
  responseText: response.text.trim().slice(0, 200)
};

console.log(JSON.stringify(result, null, 2));

if (!response.text.trim().includes("synapse-local-ok")) {
  process.exitCode = 1;
}

async function resolveConfig(env) {
  if (env.SYNAPSE_MODEL_RUNTIME) {
    const runtime = env.SYNAPSE_MODEL_RUNTIME === "ollama" ? "ollama" : "llama.cpp";
    return {
      runtime,
      baseUrl:
        env.SYNAPSE_MODEL_BASE_URL ??
        (runtime === "ollama" ? env.OLLAMA_BASE_URL ?? DEFAULT_OLLAMA_BASE_URL : env.LLAMA_CPP_BASE_URL ?? DEFAULT_LLAMA_CPP_BASE_URL),
      model: env.SYNAPSE_MODEL ?? env.OLLAMA_MODEL ?? env.LLAMA_CPP_MODEL,
      temperature: parseOptionalNumber(env.SYNAPSE_MODEL_TEMPERATURE) ?? 0,
      timeoutMs: parseOptionalNumber(env.SYNAPSE_MODEL_TIMEOUT_MS) ?? 120_000
    };
  }

  const ollama = await detectOllama(env.OLLAMA_BASE_URL ?? DEFAULT_OLLAMA_BASE_URL, env.SYNAPSE_MODEL ?? env.OLLAMA_MODEL);
  if (ollama) return ollama;

  const llamaCpp = await detectLlamaCpp(
    env.LLAMA_CPP_BASE_URL ?? DEFAULT_LLAMA_CPP_BASE_URL,
    env.SYNAPSE_MODEL ?? env.LLAMA_CPP_MODEL
  );
  if (llamaCpp) return llamaCpp;

  throw new Error(
    "No local model runtime detected. Start Ollama on 127.0.0.1:11434 or llama.cpp on 127.0.0.1:8081, or set SYNAPSE_MODEL_RUNTIME/SYNAPSE_MODEL_BASE_URL/SYNAPSE_MODEL."
  );
}

async function detectOllama(baseUrl, preferredModel) {
  try {
    const response = await fetch(`${stripTrailingSlash(baseUrl)}/api/tags`, {
      signal: AbortSignal.timeout(5_000)
    });
    if (!response.ok) return undefined;

    const payload = await response.json();
    const models = Array.isArray(payload.models) ? payload.models : [];
    const names = models.flatMap((model) => (typeof model?.name === "string" ? [model.name] : []));
    const localNames = names.filter((name) => !name.endsWith(":cloud"));
    const model = preferredModel ?? choosePreferredModel(localNames) ?? choosePreferredModel(names);

    if (!model) return undefined;

    return {
      runtime: "ollama",
      baseUrl: stripTrailingSlash(baseUrl),
      model,
      temperature: 0,
      timeoutMs: 120_000
    };
  } catch {
    return undefined;
  }
}

async function detectLlamaCpp(baseUrl, preferredModel) {
  try {
    const response = await fetch(`${stripTrailingSlash(baseUrl)}/v1/models`, {
      signal: AbortSignal.timeout(5_000)
    });
    if (!response.ok) return undefined;

    const payload = await response.json();
    const data = Array.isArray(payload.data) ? payload.data : [];
    const names = data.flatMap((model) => (typeof model?.id === "string" ? [model.id] : []));
    const model = preferredModel ?? choosePreferredModel(names) ?? "local-gguf";

    return {
      runtime: "llama.cpp",
      baseUrl: stripTrailingSlash(baseUrl),
      model,
      temperature: 0,
      timeoutMs: 120_000
    };
  } catch {
    return undefined;
  }
}

function choosePreferredModel(names) {
  return names.find((name) => name === "gemma4:e4b") ?? names[0];
}

function stripTrailingSlash(value) {
  return value.replace(/\/+$/, "");
}

function parseOptionalNumber(value) {
  if (!value) return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}
