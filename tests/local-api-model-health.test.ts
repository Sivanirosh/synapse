import { describe, expect, it } from "vitest";
import { createSynapseLocalApi } from "../packages/server/src/local-api.ts";

describe("local API model health", () => {
  it("exposes an API index at the base API path", async () => {
    const api = createSynapseLocalApi({
      env: { SYNAPSE_MODEL_RUNTIME: "deterministic" },
      seedDemoData: false
    });

    const response = await api.handle(new Request("http://127.0.0.1:4184/api"));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toMatchObject({
      status: "ok",
      app: "synapse",
      basePath: "/api",
      endpoints: {
        localModel: "GET /api/local-model/check",
        chatDockTurn: "POST /api/chat-dock-turn"
      }
    });
  });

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

  it("exposes and updates redacted model connection settings", async () => {
    const api = createSynapseLocalApi({
      env: {
        SYNAPSE_MODEL_SOURCE: "api",
        SYNAPSE_MODEL_PROVIDER_NAME: "openai-compatible",
        SYNAPSE_MODEL_BASE_URL: "https://api.example.test/v1",
        SYNAPSE_MODEL: "api-model-a",
        SYNAPSE_MODEL_API_KEY: "secret-token"
      },
      seedDemoData: false
    });

    const getResponse = await api.handle(new Request("http://127.0.0.1:4184/api/model-connection"));
    const getBody = await getResponse.json();

    expect(getResponse.status).toBe(200);
    expect(getBody).toEqual({
      modelConnection: {
        source: "api",
        runtime: "openai-compatible",
        providerName: "openai-compatible",
        baseUrl: "https://api.example.test/v1",
        model: "api-model-a",
        apiKeyConfigured: true
      }
    });
    expect(JSON.stringify(getBody)).not.toContain("secret-token");

    const patchResponse = await api.handle(new Request("http://127.0.0.1:4184/api/model-connection", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        source: "local",
        runtime: "ollama",
        providerName: "ollama",
        baseUrl: "http://127.0.0.1:11434",
        model: "gemma4:e4b",
        apiKey: ""
      })
    }));
    const patchBody = await patchResponse.json();

    expect(patchResponse.status).toBe(200);
    expect(patchBody).toEqual({
      modelConnection: {
        source: "local",
        runtime: "ollama",
        providerName: "ollama",
        baseUrl: "http://127.0.0.1:11434",
        model: "gemma4:e4b",
        apiKeyConfigured: false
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

  it("returns checkpoint_not_found for stale chat approval without mutating Study memory", async () => {
    const api = createSynapseLocalApi({
      env: { SYNAPSE_MODEL_RUNTIME: "deterministic" }
    });
    const beforeEvents = api.store.readLearningEvents();

    const response = await api.handle(new Request("http://127.0.0.1:4184/api/chat-approval", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        threadId: "missing-thread",
        checkpointId: "missing-checkpoint",
        approvalRequestId: "approval-missing",
        approved: true,
        decidedAt: "2026-01-02T08:31:00.000Z"
      })
    }));
    const body = await response.json();

    expect(response.status).toBe(404);
    expect(body).toMatchObject({
      error: {
        code: "checkpoint_not_found"
      }
    });
    expect(api.store.readLearningEvents()).toEqual(beforeEvents);
  });
});
