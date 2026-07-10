import type { LocalModelHealthStatus, ModelConnectionConfig } from "@synapse/contracts";
import type { LocalModelDataClient } from "../data/types";

type ModelConnectionClient = Pick<LocalModelDataClient, "checkLocalModel" | "getModelConnection">;

export type ModelConnectionSnapshot = {
  readonly modelConnection: ModelConnectionConfig | null;
  readonly modelConnectionError: string | null;
  readonly localModel: LocalModelHealthStatus;
};

export async function loadModelConnectionSnapshot(
  client: ModelConnectionClient,
  now: () => string = () => new Date().toISOString()
): Promise<ModelConnectionSnapshot> {
  let modelConnection: ModelConnectionConfig | null = null;
  let modelConnectionError: string | null = null;

  try {
    modelConnection = await client.getModelConnection();
  } catch (error) {
    modelConnectionError = readError(error, "Model connection config failed to load");
  }

  try {
    return {
      modelConnection,
      modelConnectionError,
      localModel: await client.checkLocalModel()
    };
  } catch (error) {
    return {
      modelConnection,
      modelConnectionError,
      localModel: {
        status: "unavailable",
        checkedAt: now(),
        latencyMs: 0,
        errorMessage: readError(error, "Local model health check failed")
      }
    };
  }
}

function readError(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}
