import { describe, expect, it } from "vitest";
import { createDataClientFromEnv } from "../packages/web/src/data/client.ts";

describe("web data client runtime selection", () => {
  it("does not silently fall back to fixtures when no API runtime is configured", async () => {
    const client = createDataClientFromEnv({});

    await expect(client.getDashboard()).rejects.toThrow("Synapse API base URL is not configured");
  });

  it("keeps fixture data available only through explicit fixture mode", async () => {
    const client = createDataClientFromEnv({ VITE_SYNAPSE_DATA_SOURCE: "fixture" });
    const dashboard = await client.getDashboard();

    expect(dashboard.contexts.map((context) => context.name)).toContain("Bayes revision");
  });
});
