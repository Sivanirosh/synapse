import { describe, expect, it } from "vitest";
import { createDeterministicModelGateway } from "@synapse/adapters";
import type { ModelGatewayRequest } from "@synapse/domain/model-gateway";

describe("Model Gateway seam", () => {
  it("runs model requests through a provider-independent deterministic adapter", async () => {
    const gateway = createDeterministicModelGateway({
      text: '{"conceptLabels":["Bayes theorem"]}',
      model: "deterministic-local-fixture"
    });
    const request: ModelGatewayRequest = {
      model: "local-test-model",
      messages: [
        { role: "system", content: "Return proposal JSON." },
        { role: "user", content: "Source: Bayes formula." }
      ],
      responseFormat: "json",
      toolCallPolicy: "none"
    };

    const response = await gateway.run(request);

    expect(response).toMatchObject({
      model: "deterministic-local-fixture",
      text: '{"conceptLabels":["Bayes theorem"]}',
      finishReason: "stop"
    });
    expect(response.chunks).toEqual([
      { type: "text-delta", text: '{"conceptLabels":["Bayes theorem"]}' },
      { type: "finish", finishReason: "stop" }
    ]);
    expect(response).not.toHaveProperty("providerResponse");
    expect(response).not.toHaveProperty("schedulerState");
  });

  it("represents tool-call policy without provider-specific types", async () => {
    const gateway = createDeterministicModelGateway({
      chunks: [
        {
          type: "tool-call",
          toolName: "readSource",
          argumentsJson: '{"sourceId":"source-1"}'
        },
        { type: "finish", finishReason: "tool-calls" }
      ]
    });

    const response = await gateway.run({
      model: "local-test-model",
      messages: [{ role: "user", content: "Find relevant source." }],
      toolCallPolicy: "allow"
    });

    expect(response.chunks).toEqual([
      {
        type: "tool-call",
        toolName: "readSource",
        argumentsJson: '{"sourceId":"source-1"}'
      },
      { type: "finish", finishReason: "tool-calls" }
    ]);
    expect(response.text).toBe("");
  });
});
