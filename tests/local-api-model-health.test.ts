import { describe, expect, it } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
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

  it("reports storage runtime and keeps demo data opt-in", async () => {
    const api = createSynapseLocalApi({
      databasePath: ":memory:",
      env: { SYNAPSE_MODEL_RUNTIME: "deterministic" }
    });

    const healthResponse = await api.handle(new Request("http://127.0.0.1:4184/api/health"));
    const health = await healthResponse.json();
    const dashboardResponse = await api.handle(new Request("http://127.0.0.1:4184/api/dashboard"));
    const dashboard = await dashboardResponse.json() as { readonly contexts: readonly { readonly name: string }[] };

    expect(health).toMatchObject({
      status: "ok",
      app: "synapse",
      runtime: {
        databaseMode: "memory-test",
        demoMode: false,
        modelSource: "local",
        modelRuntime: "deterministic"
      }
    });
    expect(dashboard.contexts.map((context) => context.name)).not.toContain("Bayes revision");
  });

  it("seeds the sample Bayes workspace only in explicit demo mode", async () => {
    const api = createSynapseLocalApi({
      databasePath: ":memory:",
      env: {
        SYNAPSE_MODEL_RUNTIME: "deterministic",
        SYNAPSE_DEMO_DATA: "1"
      }
    });

    const dashboardResponse = await api.handle(new Request("http://127.0.0.1:4184/api/dashboard"));
    const dashboard = await dashboardResponse.json() as { readonly contexts: readonly { readonly name: string }[] };

    expect(dashboard.contexts.map((context) => context.name)).toContain("Bayes revision");
  });

  it("persists Study Context state across API restarts when a database path is configured", () => {
    const dir = mkdtempSync(join(tmpdir(), "synapse-runtime-"));
    const databasePath = join(dir, "synapse.sqlite");

    try {
      const firstApi = createSynapseLocalApi({
        databasePath,
        env: { SYNAPSE_MODEL_RUNTIME: "deterministic" }
      });
      firstApi.store.createStudyContext({
        name: "Custom durable deck",
        mode: "personal",
        studyLanguage: "en"
      });

      const secondApi = createSynapseLocalApi({
        databasePath,
        env: { SYNAPSE_MODEL_RUNTIME: "deterministic" }
      });

      expect(secondApi.store.listStudyContexts().map((context) => context.name)).toEqual(["Custom durable deck"]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("does not allow test reset against a persistent runtime", async () => {
    const dir = mkdtempSync(join(tmpdir(), "synapse-runtime-"));
    const databasePath = join(dir, "synapse.sqlite");

    try {
      const api = createSynapseLocalApi({
        databasePath,
        env: { SYNAPSE_MODEL_RUNTIME: "deterministic" }
      });

      const response = await api.handle(new Request("http://127.0.0.1:4184/api/test/reset", { method: "POST" }));
      const body = await response.json();

      expect(response.status).toBe(403);
      expect(body).toMatchObject({
        error: {
          code: "test_reset_unavailable"
        }
      });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("uses DeepSeek v4 Flash defaults when a DeepSeek API key is available", async () => {
    const api = createSynapseLocalApi({
      env: {
        DEEPSEEK_API_KEY: "deepseek-secret"
      },
      seedDemoData: false
    });

    const getResponse = await api.handle(new Request("http://127.0.0.1:4184/api/model-connection"));
    const getBody = await getResponse.json();
    const healthResponse = await api.handle(new Request("http://127.0.0.1:4184/api/health"));
    const health = await healthResponse.json();

    expect(getResponse.status).toBe(200);
    expect(getBody).toEqual({
      modelConnection: {
        source: "api",
        runtime: "openai-compatible",
        providerName: "deepseek",
        baseUrl: "https://api.deepseek.com/v1",
        model: "deepseek-v4-flash",
        apiKeyConfigured: true
      }
    });
    expect(JSON.stringify(getBody)).not.toContain("deepseek-secret");
    expect(health.runtime).toMatchObject({
      modelSource: "api",
      modelRuntime: "openai-compatible"
    });
  });

  it("uses OpenAI Codex defaults when an OpenAI API key is available", async () => {
    const api = createSynapseLocalApi({
      env: {
        OPENAI_API_KEY: "openai-secret"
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
        providerName: "openai-codex",
        baseUrl: "https://api.openai.com/v1",
        model: "codex-mini-latest",
        apiKeyConfigured: true
      }
    });
    expect(JSON.stringify(getBody)).not.toContain("openai-secret");
  });

  it("honors explicit local model mode even when a DeepSeek API key exists", async () => {
    const api = createSynapseLocalApi({
      env: {
        SYNAPSE_MODEL_SOURCE: "local",
        SYNAPSE_MODEL_RUNTIME: "ollama",
        DEEPSEEK_API_KEY: "deepseek-secret"
      },
      seedDemoData: false
    });

    const response = await api.handle(new Request("http://127.0.0.1:4184/api/model-connection"));
    const body = await response.json();

    expect(body).toMatchObject({
      modelConnection: {
        source: "local",
        runtime: "ollama",
        providerName: "ollama",
        baseUrl: "http://127.0.0.1:11434",
        apiKeyConfigured: false
      }
    });
    expect(JSON.stringify(body)).not.toContain("deepseek-secret");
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
        model: "gemma4:e4b"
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
      env: { SYNAPSE_MODEL_RUNTIME: "deterministic" },
      seedDemoData: true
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
