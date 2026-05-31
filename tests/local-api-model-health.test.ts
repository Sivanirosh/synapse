import { describe, expect, it } from "vitest";
import { createSynapseLocalApi } from "../packages/server/src/local-api.ts";

describe("local API model health", () => {
  it("supports browser-readable GET health checks for the local model", async () => {
    const api = createSynapseLocalApi({
      env: { SYNAPSE_MODEL_RUNTIME: "deterministic" },
      seedDemoData: false
    });

    const response = await api.handle(new Request("http://127.0.0.1:4184/api/local-model/check"));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toMatchObject({
      localModel: {
        status: "available",
        model: "deterministic-local",
        responseText: "synapse-local-ok"
      }
    });
  });
});

describe("local API review session start", () => {
  it("deduplicates concurrent browser replay of the initial review start command", async () => {
    const api = createSynapseLocalApi({
      env: { SYNAPSE_MODEL_RUNTIME: "deterministic" }
    });

    const dashboardResponse = await api.handle(new Request("http://127.0.0.1:4184/api/dashboard"));
    const dashboard = await dashboardResponse.json() as { readonly primaryContextId: string };

    const [first, second] = await Promise.all([
      api.handle(new Request(`http://127.0.0.1:4184/api/contexts/${dashboard.primaryContextId}/review/sessions`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{}"
      })),
      api.handle(new Request(`http://127.0.0.1:4184/api/contexts/${dashboard.primaryContextId}/review/sessions`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{}"
      }))
    ]);

    const firstBody = await first.json() as { readonly session: { readonly id: string } };
    const secondBody = await second.json() as { readonly session: { readonly id: string } };

    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    expect(secondBody.session.id).toBe(firstBody.session.id);
  });
});
