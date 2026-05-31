export type HealthStatus = {
  readonly status: "ok";
  readonly app: "synapse";
};

export const contractsPackage = {
  name: "@synapse/contracts",
  owns: "Frontend-consumable API shapes"
} as const;
