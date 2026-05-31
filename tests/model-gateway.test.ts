import { describe, expect, it } from "vitest";
import {
  createDeterministicModelGateway,
  createLlamaCppModelGateway,
  createOllamaModelGateway,
  type ModelGatewayHttpFetch
} from "@synapse/adapters";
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

  it("adapts llama.cpp's OpenAI-compatible chat endpoint into Synapse chunks", async () => {
    const requests: { readonly url: string; readonly body: unknown }[] = [];
    const fetcher: ModelGatewayHttpFetch = async (url, request) => {
      const body = JSON.parse(request.body) as Record<string, unknown>;
      requests.push({ url, body });

      return {
        ok: true,
        status: 200,
        async json() {
          return {
            id: "chatcmpl-local",
            model: body.model,
            choices: [
              {
                message: {
                  role: "assistant",
                  content: "{\"move\":\"hint\",\"message\":\"Start from the likelihood.\"}"
                },
                finish_reason: "stop"
              }
            ]
          };
        },
        async text() {
          return "";
        }
      };
    };
    const gateway = createLlamaCppModelGateway({
      baseUrl: "http://127.0.0.1:8081/",
      model: "gemma4:e4b",
      fetch: fetcher
    });

    const response = await gateway.run({
      model: "local-learning-copilot-tutor",
      messages: [
        { role: "system", content: "Return tutor JSON." },
        { role: "user", content: "I am stuck." }
      ],
      responseFormat: "json",
      toolCallPolicy: "none"
    });

    expect(requests).toEqual([
      {
        url: "http://127.0.0.1:8081/v1/chat/completions",
        body: {
          model: "gemma4:e4b",
          messages: [
            { role: "system", content: "Return tutor JSON." },
            { role: "user", content: "I am stuck." }
          ],
          stream: false,
          temperature: 0,
          response_format: { type: "json_object" }
        }
      }
    ]);
    expect(response).toEqual({
      id: "chatcmpl-local",
      model: "gemma4:e4b",
      text: "{\"move\":\"hint\",\"message\":\"Start from the likelihood.\"}",
      chunks: [
        { type: "text-delta", text: "{\"move\":\"hint\",\"message\":\"Start from the likelihood.\"}" },
        { type: "finish", finishReason: "stop" }
      ],
      finishReason: "stop"
    });
  });

  it("adapts the available Ollama local runtime without leaking Ollama response shapes", async () => {
    const requests: { readonly url: string; readonly body: unknown }[] = [];
    const fetcher: ModelGatewayHttpFetch = async (url, request) => {
      const body = JSON.parse(request.body) as Record<string, unknown>;
      requests.push({ url, body });

      return {
        ok: true,
        status: 200,
        async json() {
          return {
            model: body.model,
            message: {
              role: "assistant",
              content: "Grounded answer from a local model."
            },
            done: true,
            done_reason: "stop"
          };
        },
        async text() {
          return "";
        }
      };
    };
    const gateway = createOllamaModelGateway({
      baseUrl: "http://127.0.0.1:11434",
      model: "gemma4:e4b",
      fetch: fetcher
    });

    const response = await gateway.run({
      model: "local-learning-copilot-proposal",
      messages: [{ role: "user", content: "Explain Bayes." }],
      toolCallPolicy: "none"
    });

    expect(requests).toEqual([
      {
        url: "http://127.0.0.1:11434/api/chat",
        body: {
          model: "gemma4:e4b",
          messages: [{ role: "user", content: "Explain Bayes." }],
          stream: false,
          options: { temperature: 0 }
        }
      }
    ]);
    expect(response).toMatchObject({
      model: "gemma4:e4b",
      text: "Grounded answer from a local model.",
      finishReason: "stop"
    });
    expect(response).not.toHaveProperty("message");
    expect(response).not.toHaveProperty("done");
  });

  it("surfaces local model runtime failures as Model Gateway errors", async () => {
    const fetcher: ModelGatewayHttpFetch = async () => ({
      ok: false,
      status: 500,
      statusText: "Internal Server Error",
      async json() {
        return {};
      },
      async text() {
        return "model failed to load";
      }
    });
    const gateway = createLlamaCppModelGateway({
      baseUrl: "http://127.0.0.1:8081",
      model: "gemma4:e4b",
      fetch: fetcher
    });

    await expect(
      gateway.run({
        model: "local-learning-copilot-tutor",
        messages: [{ role: "user", content: "Help" }],
        toolCallPolicy: "none"
      })
    ).rejects.toThrow("llama.cpp request failed with HTTP 500 Internal Server Error: model failed to load");
  });
});
