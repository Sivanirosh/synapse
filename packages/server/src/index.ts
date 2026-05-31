import type { HealthStatus } from "@synapse/contracts";

export const serverPackage = {
  name: "@synapse/server",
  owns: "Local process surface"
} as const;

export function createHealthStatus(): HealthStatus {
  return {
    status: "ok",
    app: "synapse"
  };
}
