import { describe, expect, it } from "vitest";
import {
  OPENAI_CODEX_MODEL_BASE_URL,
  OPENAI_CODEX_MODEL_NAME,
  OPENAI_CODEX_MODEL_PROVIDER_NAME
} from "@synapse/contracts";
import {
  createApiProviderModelConnectionInput,
  createModelAccessSnapshot
} from "../packages/web/src/app/modelAccess";

const checkedAt = "2026-07-07T12:00:00.000Z";

describe("web Model Access setup", () => {
  it("turns the OpenAI Codex provider choice into a callable OpenAI-compatible connection", () => {
    expect(createApiProviderModelConnectionInput("openai-codex", " sk-openai ")).toEqual({
      source: "api",
      runtime: "openai-compatible",
      providerName: OPENAI_CODEX_MODEL_PROVIDER_NAME,
      baseUrl: OPENAI_CODEX_MODEL_BASE_URL,
      model: OPENAI_CODEX_MODEL_NAME,
      apiKey: "sk-openai"
    });
  });

  it("summarizes model access without leaking API endpoint mechanics", () => {
    const snapshot = createModelAccessSnapshot({
      modelConnection: {
        source: "api",
        runtime: "openai-compatible",
        providerName: OPENAI_CODEX_MODEL_PROVIDER_NAME,
        baseUrl: OPENAI_CODEX_MODEL_BASE_URL,
        model: OPENAI_CODEX_MODEL_NAME,
        apiKeyConfigured: true
      },
      localModel: {
        status: "available",
        checkedAt,
        latencyMs: 80,
        model: OPENAI_CODEX_MODEL_NAME
      },
      localModelRuntime: null,
      localModels: null,
      checking: false
    });

    expect(snapshot).toEqual({
      status: "connected",
      profileKind: "api",
      activeLabel: "OpenAI Codex",
      providerId: "openai-codex"
    });
    expect(JSON.stringify(snapshot)).not.toContain("api.openai.com");
    expect(JSON.stringify(snapshot)).not.toContain("openai-compatible");
  });
});
