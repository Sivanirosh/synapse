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
