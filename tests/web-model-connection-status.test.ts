import { describe, expect, it } from "vitest";
import type { LocalModelHealthStatus, ModelConnectionConfig } from "@synapse/contracts";
import { loadModelConnectionSnapshot } from "../packages/web/src/app/modelConnectionStatus";

describe("web model connection status", () => {
  it("keeps the local model live when the optional connection config route is unavailable", async () => {
    const liveModel: LocalModelHealthStatus = {
      status: "available",
      checkedAt: "2026-05-31T21:00:00.000Z",
      latencyMs: 42,
      model: "gemma4:e4b",
      finishReason: "stop",
      responseText: "synapse-local-ok"
    };

    const snapshot = await loadModelConnectionSnapshot({
      async getModelConnection(): Promise<ModelConnectionConfig> {
        throw new Error("route_not_found");
      },
      async checkLocalModel() {
        return liveModel;
      }
    });

    expect(snapshot.modelConnection).toBeNull();
    expect(snapshot.modelConnectionError).toBe("route_not_found");
    expect(snapshot.localModel).toEqual(liveModel);
  });

  it("reports unavailable only when the health check itself fails", async () => {
    const snapshot = await loadModelConnectionSnapshot(
      {
        async getModelConnection(): Promise<ModelConnectionConfig> {
          throw new Error("route_not_found");
        },
        async checkLocalModel(): Promise<LocalModelHealthStatus> {
          throw new Error("ollama unavailable");
        }
      },
      () => "2026-05-31T22:00:00.000Z"
    );

    expect(snapshot.localModel).toEqual({
      status: "unavailable",
      checkedAt: "2026-05-31T22:00:00.000Z",
      latencyMs: 0,
      errorMessage: "ollama unavailable"
    });
  });
});
