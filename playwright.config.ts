import { defineConfig, devices } from "@playwright/test";

const apiPort = Number(process.env.SYNAPSE_WORKFLOW_API_PORT ?? 4284);
const webPort = Number(process.env.SYNAPSE_WORKFLOW_WEB_PORT ?? 4293);
const apiBaseUrl = `http://127.0.0.1:${apiPort}/api`;
const webBaseUrl = `http://127.0.0.1:${webPort}`;

export default defineConfig({
  testDir: "./tests/workflow",
  testMatch: ["**/*.spec.ts"],
  use: {
    baseURL: webBaseUrl,
    trace: "on-first-retry"
  },
  webServer: [
    {
      command: `SYNAPSE_MODEL_RUNTIME=deterministic SYNAPSE_DB=:memory: SYNAPSE_DEMO_DATA=1 SYNAPSE_API_PORT=${apiPort} SYNAPSE_WEB_PORT=${webPort} SYNAPSE_MODEL_DIRECTORY=test-results/models pnpm dev:api`,
      url: `${apiBaseUrl}/health`,
      reuseExistingServer: false,
      stdout: "pipe",
      stderr: "pipe"
    },
    {
      command: `VITE_SYNAPSE_DATA_SOURCE=http VITE_SYNAPSE_API_BASE_URL=${apiBaseUrl} pnpm --filter @synapse/web exec vite --host 127.0.0.1 --port ${webPort} --strictPort`,
      url: webBaseUrl,
      reuseExistingServer: false,
      stdout: "pipe",
      stderr: "pipe"
    }
  ],
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] }
    }
  ]
});
