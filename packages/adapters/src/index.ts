export * from "./agent-runtime.ts";
export * from "./ai-workflow-trace.ts";
export * from "./learning-copilot.ts";
export * from "./model-gateway.ts";
export * from "./persistence/index.ts";
export * from "./study-memory-retrieval.ts";
export * from "./tool-registry.ts";
export * from "./voice.ts";

export const adaptersPackage = {
  name: "@synapse/adapters",
  owns: "Local integration adapters"
} as const;
