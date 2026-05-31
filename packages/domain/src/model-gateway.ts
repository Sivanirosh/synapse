export type ModelGatewayJsonPrimitive = string | number | boolean | null;
export type ModelGatewayJsonValue =
  | ModelGatewayJsonPrimitive
  | ModelGatewayJsonObject
  | readonly ModelGatewayJsonValue[];
export type ModelGatewayJsonObject = {
  readonly [key: string]: ModelGatewayJsonValue;
};

export type ModelGatewayMessageRole = "system" | "user" | "assistant" | "tool";

export type ModelGatewayMessage = {
  readonly role: ModelGatewayMessageRole;
  readonly content: string;
};

export type ModelGatewayToolCallPolicy = "none" | "allow";
export type ModelGatewayResponseFormat = "text" | "json";
export type ModelGatewayFinishReason = "stop" | "length" | "tool-calls";

export type ModelGatewayTextDelta = {
  readonly type: "text-delta";
  readonly text: string;
};

export type ModelGatewayToolCall = {
  readonly type: "tool-call";
  readonly toolName: string;
  readonly argumentsJson: string;
};

export type ModelGatewayFinish = {
  readonly type: "finish";
  readonly finishReason: ModelGatewayFinishReason;
};

export type ModelGatewayChunk = ModelGatewayTextDelta | ModelGatewayToolCall | ModelGatewayFinish;

export type ModelGatewayRequest = {
  readonly model: string;
  readonly messages: readonly ModelGatewayMessage[];
  readonly responseFormat?: ModelGatewayResponseFormat;
  readonly toolCallPolicy?: ModelGatewayToolCallPolicy;
  readonly metadata?: ModelGatewayJsonObject;
};

export type ModelGatewayResponse = {
  readonly id: string;
  readonly model: string;
  readonly text: string;
  readonly chunks: readonly ModelGatewayChunk[];
  readonly finishReason: ModelGatewayFinishReason;
};

export type ModelGateway = {
  readonly run: (request: ModelGatewayRequest) => Promise<ModelGatewayResponse>;
};

export class ModelGatewayError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ModelGatewayError";
  }
}
