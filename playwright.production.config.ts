import { defineConfig, devices } from "@playwright/test";

const webPort = Number(process.env.SYNAPSE_PRODUCTION_GATE_WEB_PORT ?? 4393);
const webBaseUrl = `http://127.0.0.1:${webPort}`;

export default defineConfig({
  testDir: "./tests/workflow",
  testMatch: ["production-readiness.spec.ts"],
  workers: 1,
  timeout: 120_000,
  expect: {
    timeout: 15_000
  },
  use: {
    baseURL: webBaseUrl,
    trace: "on-first-retry"
  },
  projects: [
    {
      name: "production-readiness",
      use: { ...devices["Desktop Chrome"] }
    }
  ]
});
