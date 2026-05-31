import {
  ModelGatewayError,
  type ModelGateway,
  type ModelGatewayChunk,
  type ModelGatewayFinishReason,
  type ModelGatewayRequest,
  type ModelGatewayResponse
} from "@synapse/domain/model-gateway";

export type DeterministicModelGatewayFixture = {
  readonly id?: string;
  readonly model?: string;
  readonly text?: string;
  readonly chunks?: readonly ModelGatewayChunk[];
};

export type ModelGatewayHttpRequest = {
  readonly method: "POST";
  readonly headers: Readonly<Record<string, string>>;
  readonly body: string;
  readonly signal?: AbortSignal;
};

export type ModelGatewayHttpResponse = {
  readonly ok: boolean;
  readonly status: number;
  readonly statusText?: string;
  readonly json: () => Promise<unknown>;
  readonly text: () => Promise<string>;
};

export type ModelGatewayHttpFetch = (
  url: string,
  request: ModelGatewayHttpRequest
) => Promise<ModelGatewayHttpResponse>;

export type LlamaCppModelGatewayOptions = {
  readonly baseUrl?: string;
  readonly model?: string;
  readonly temperature?: number;
  readonly timeoutMs?: number;
  readonly fetch?: ModelGatewayHttpFetch;
};

export type OllamaModelGatewayOptions = {
  readonly baseUrl?: string;
  readonly model?: string;
  readonly temperature?: number;
  readonly timeoutMs?: number;
  readonly fetch?: ModelGatewayHttpFetch;
};

export type LocalModelGatewayRuntime = "llama.cpp" | "ollama";

export type LocalModelGatewayOptions = {
  readonly runtime?: LocalModelGatewayRuntime;
  readonly baseUrl?: string;
  readonly model?: string;
  readonly temperature?: number;
  readonly timeoutMs?: number;
  readonly fetch?: ModelGatewayHttpFetch;
};

const DEFAULT_LLAMA_CPP_BASE_URL = "http://127.0.0.1:8081";
const DEFAULT_OLLAMA_BASE_URL = "http://127.0.0.1:11434";

export function createDeterministicModelGateway(fixture: DeterministicModelGatewayFixture = {}): ModelGateway {
  return {
    async run(request: ModelGatewayRequest): Promise<ModelGatewayResponse> {
      assertModelRequest(request);

      const chunks = fixture.chunks ?? [
        {
          type: "text-delta",
          text: fixture.text ?? ""
        },
        {
          type: "finish",
          finishReason: "stop"
        }
      ];

      if ((request.toolCallPolicy ?? "none") === "none" && chunks.some((chunk) => chunk.type === "tool-call")) {
        throw new ModelGatewayError("Tool calls are disabled for this Model Gateway request");
      }

      return {
        id: fixture.id ?? `model_${hashString(stableModelRequest(request, chunks))}`,
        model: fixture.model ?? request.model,
        text: fixture.text ?? chunks.filter(isTextDelta).map((chunk) => chunk.text).join(""),
        chunks,
        finishReason: inferFinishReason(chunks)
      };
    }
  };
}

export function createLlamaCppModelGateway(options: LlamaCppModelGatewayOptions = {}): ModelGateway {
  const baseUrl = normalizeBaseUrl(options.baseUrl ?? DEFAULT_LLAMA_CPP_BASE_URL);
  const fetcher = resolveFetch(options.fetch);

  return {
    async run(request: ModelGatewayRequest): Promise<ModelGatewayResponse> {
      assertModelRequest(request);

      const model = options.model ?? request.model;
      const payload = await postJson("llama.cpp", fetcher, `${baseUrl}/v1/chat/completions`, {
        model,
        messages: toLocalChatMessages(request.messages),
        stream: false,
        temperature: options.temperature ?? 0,
        ...(request.responseFormat === "json" ? { response_format: { type: "json_object" } } : {})
      }, options.timeoutMs);

      return parseOpenAiChatCompletion("llama.cpp", payload, model, request);
    }
  };
}

export function createOllamaModelGateway(options: OllamaModelGatewayOptions = {}): ModelGateway {
  const baseUrl = normalizeBaseUrl(options.baseUrl ?? DEFAULT_OLLAMA_BASE_URL);
  const fetcher = resolveFetch(options.fetch);

  return {
    async run(request: ModelGatewayRequest): Promise<ModelGatewayResponse> {
      assertModelRequest(request);

      const model = options.model ?? request.model;
      const payload = await postJson("Ollama", fetcher, `${baseUrl}/api/chat`, {
        model,
        messages: toLocalChatMessages(request.messages),
        stream: false,
        options: {
          temperature: options.temperature ?? 0
        },
        ...(request.responseFormat === "json" ? { format: "json" } : {})
      }, options.timeoutMs);

      return parseOllamaChatResponse(payload, model);
    }
  };
}

export function createLocalModelGateway(options: LocalModelGatewayOptions = {}): ModelGateway {
  if ((options.runtime ?? "llama.cpp") === "ollama") {
    return createOllamaModelGateway(options);
  }

  return createLlamaCppModelGateway(options);
}

export function createConfiguredLocalModelGateway(
  env: Readonly<Record<string, string | undefined>> = process.env
): ModelGateway {
  const runtime = parseLocalRuntime(env.SYNAPSE_MODEL_RUNTIME);

  return createLocalModelGateway({
    runtime,
    baseUrl:
      env.SYNAPSE_MODEL_BASE_URL ??
      (runtime === "ollama" ? env.OLLAMA_BASE_URL ?? DEFAULT_OLLAMA_BASE_URL : env.LLAMA_CPP_BASE_URL ?? DEFAULT_LLAMA_CPP_BASE_URL),
    model: env.SYNAPSE_MODEL ?? env.LLAMA_CPP_MODEL ?? env.OLLAMA_MODEL,
    temperature: parseTemperature(env.SYNAPSE_MODEL_TEMPERATURE),
    timeoutMs: parseTimeoutMs(env.SYNAPSE_MODEL_TIMEOUT_MS)
  });
}

function assertModelRequest(request: ModelGatewayRequest) {
  if (typeof request.model !== "string" || request.model.trim().length === 0) {
    throw new ModelGatewayError("Model Gateway request model is required");
  }

  if (!Array.isArray(request.messages) || request.messages.length === 0) {
    throw new ModelGatewayError("Model Gateway request requires at least one message");
  }

  for (const message of request.messages) {
    if (!["system", "user", "assistant", "tool"].includes(message.role)) {
      throw new ModelGatewayError("Model Gateway message role is unsupported");
    }

    if (typeof message.content !== "string") {
      throw new ModelGatewayError("Model Gateway message content must be a string");
    }
  }
}

function normalizeBaseUrl(value: string): string {
  return value.replace(/\/+$/, "");
}

function resolveFetch(fetcher?: ModelGatewayHttpFetch): ModelGatewayHttpFetch {
  if (fetcher) return fetcher;

  if (typeof globalThis.fetch === "function") {
    return globalThis.fetch as unknown as ModelGatewayHttpFetch;
  }

  throw new ModelGatewayError("A fetch implementation is required for the local Model Gateway adapter");
}

async function postJson(
  providerName: string,
  fetcher: ModelGatewayHttpFetch,
  url: string,
  body: unknown,
  timeoutMs?: number
): Promise<unknown> {
  let response: ModelGatewayHttpResponse;

  try {
    response = await fetcher(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json"
      },
      body: JSON.stringify(body),
      signal: timeoutMs ? AbortSignal.timeout(timeoutMs) : undefined
    });
  } catch (error) {
    throw new ModelGatewayError(`${providerName} request failed: ${errorMessage(error)}`);
  }

  if (!response.ok) {
    const responseText = await safeReadText(response);
    const statusText = response.statusText ? ` ${response.statusText}` : "";
    throw new ModelGatewayError(
      `${providerName} request failed with HTTP ${response.status}${statusText}${responseText ? `: ${truncate(responseText)}` : ""}`
    );
  }

  try {
    return await response.json();
  } catch (error) {
    throw new ModelGatewayError(`${providerName} response was not valid JSON: ${errorMessage(error)}`);
  }
}

function toLocalChatMessages(messages: ModelGatewayRequest["messages"]): readonly {
  readonly role: "system" | "user" | "assistant";
  readonly content: string;
}[] {
  return messages.map((message) => {
    if (message.role === "tool") {
      return {
        role: "user" as const,
        content: `Tool result:\n${message.content}`
      };
    }

    return {
      role: message.role,
      content: message.content
    };
  });
}

function parseOpenAiChatCompletion(
  providerName: string,
  payload: unknown,
  fallbackModel: string,
  request: ModelGatewayRequest
): ModelGatewayResponse {
  const root = asRecord(payload, `${providerName} response`);
  const choices = Array.isArray(root.choices) ? root.choices : [];
  const firstChoice = asRecord(choices[0], `${providerName} response choice`);
  const message = asRecord(firstChoice.message, `${providerName} response message`);
  const text = extractMessageText(message.content);
  const toolCalls = parseOpenAiToolCalls(message.tool_calls);

  if ((request.toolCallPolicy ?? "none") === "none" && toolCalls.length > 0) {
    throw new ModelGatewayError("Tool calls are disabled for this Model Gateway request");
  }

  const finishReason = toolCalls.length > 0 ? "tool-calls" : mapOpenAiFinishReason(firstChoice.finish_reason);
  const chunks: ModelGatewayChunk[] = [
    ...(text.length > 0 ? [{ type: "text-delta" as const, text }] : []),
    ...toolCalls,
    { type: "finish", finishReason }
  ];

  return {
    id: typeof root.id === "string" ? root.id : `${providerName}_${hashString(JSON.stringify(payload))}`,
    model: typeof root.model === "string" ? root.model : fallbackModel,
    text,
    chunks,
    finishReason
  };
}

function parseOllamaChatResponse(payload: unknown, fallbackModel: string): ModelGatewayResponse {
  const root = asRecord(payload, "Ollama response");
  const message = asRecord(root.message, "Ollama response message");
  const text = typeof message.content === "string" ? message.content : "";
  const finishReason = mapOllamaFinishReason(root.done_reason);
  const chunks: ModelGatewayChunk[] = [
    ...(text.length > 0 ? [{ type: "text-delta" as const, text }] : []),
    { type: "finish", finishReason }
  ];

  return {
    id: `ollama_${hashString(JSON.stringify(payload))}`,
    model: typeof root.model === "string" ? root.model : fallbackModel,
    text,
    chunks,
    finishReason
  };
}

function parseOpenAiToolCalls(value: unknown): readonly Extract<ModelGatewayChunk, { type: "tool-call" }>[] {
  if (!Array.isArray(value)) return [];

  return value.flatMap((candidate) => {
    const toolCall = asOptionalRecord(candidate);
    const fn = asOptionalRecord(toolCall?.function);
    const toolName = fn && typeof fn.name === "string" ? fn.name : undefined;

    if (!fn || !toolName) return [];

    return [
      {
        type: "tool-call" as const,
        toolName,
        argumentsJson: typeof fn.arguments === "string" ? fn.arguments : JSON.stringify(fn.arguments ?? {})
      }
    ];
  });
}

function extractMessageText(value: unknown): string {
  if (typeof value === "string") return value;

  if (Array.isArray(value)) {
    return value
      .map((part) => {
        const record = asOptionalRecord(part);
        return typeof record?.text === "string" ? record.text : "";
      })
      .join("");
  }

  return "";
}

function mapOpenAiFinishReason(value: unknown): ModelGatewayFinishReason {
  if (value === "length") return "length";
  if (value === "tool_calls") return "tool-calls";
  return "stop";
}

function mapOllamaFinishReason(value: unknown): ModelGatewayFinishReason {
  if (value === "length") return "length";
  return "stop";
}

function isTextDelta(chunk: ModelGatewayChunk): chunk is Extract<ModelGatewayChunk, { type: "text-delta" }> {
  return chunk.type === "text-delta";
}

function inferFinishReason(chunks: readonly ModelGatewayChunk[]): ModelGatewayFinishReason {
  const finish = chunks.find((chunk): chunk is Extract<ModelGatewayChunk, { type: "finish" }> => chunk.type === "finish");
  return finish?.finishReason ?? "stop";
}

function stableModelRequest(request: ModelGatewayRequest, chunks: readonly ModelGatewayChunk[]): string {
  return JSON.stringify({
    model: request.model,
    messages: request.messages,
    responseFormat: request.responseFormat ?? "text",
    toolCallPolicy: request.toolCallPolicy ?? "none",
    chunks
  });
}

function hashString(value: string): string {
  let hash = 0x811c9dc5;

  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }

  return (hash >>> 0).toString(16).padStart(8, "0");
}

function asRecord(value: unknown, label: string): Record<string, unknown> {
  const record = asOptionalRecord(value);

  if (!record) {
    throw new ModelGatewayError(`${label} was not an object`);
  }

  return record;
}

function asOptionalRecord(value: unknown): Record<string, unknown> | undefined {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : undefined;
}

async function safeReadText(response: ModelGatewayHttpResponse): Promise<string> {
  try {
    return await response.text();
  } catch {
    return "";
  }
}

function truncate(value: string): string {
  return value.length <= 500 ? value : `${value.slice(0, 500)}...`;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function parseLocalRuntime(value: string | undefined): LocalModelGatewayRuntime {
  return value === "ollama" ? "ollama" : "llama.cpp";
}

function parseTemperature(value: string | undefined): number | undefined {
  if (!value) return undefined;

  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function parseTimeoutMs(value: string | undefined): number | undefined {
  if (!value) return undefined;

  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
}
