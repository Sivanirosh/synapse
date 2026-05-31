import { describe, expect, it } from "vitest";
import { createDeterministicModelGateway } from "@synapse/adapters";
import { ModelGatewayError, type ModelGateway } from "@synapse/domain/model-gateway";
import { checkLocalModelRoute } from "@synapse/server";

describe("local model route", () => {
  it("reports an available local model through the Model Gateway seam", async () => {
    const response = await checkLocalModelRoute({
      modelGateway: createDeterministicModelGateway({
        model: "gemma4:e4b",
        text: "synapse-local-ok"
      }),
      body: {
        checkedAt: "2026-05-31T16:45:00.000Z"
      }
    });

    expect(response).toMatchObject({
      status: 200,
      body: {
        localModel: {
          status: "available",
          checkedAt: "2026-05-31T16:45:00.000Z",
          model: "gemma4:e4b",
          responseText: "synapse-local-ok"
        }
      }
    });
  });

  it("reports local model failures without leaking provider internals", async () => {
    const unavailableGateway: ModelGateway = {
      async run() {
        throw new ModelGatewayError("Ollama request failed: connection refused");
      }
    };

    const response = await checkLocalModelRoute({
      modelGateway: unavailableGateway,
      body: {
        checkedAt: "2026-05-31T16:45:00.000Z"
      }
    });

    expect(response).toMatchObject({
      status: 503,
      body: {
        localModel: {
          status: "unavailable",
          checkedAt: "2026-05-31T16:45:00.000Z",
          errorMessage: "Ollama request failed: connection refused"
        }
      }
    });
    expect(response.body.localModel).not.toHaveProperty("providerResponse");
  });
});
