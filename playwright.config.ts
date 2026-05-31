import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/workflow",
  testMatch: ["**/*.spec.ts"],
  use: {
    baseURL: "http://127.0.0.1:4193",
    trace: "on-first-retry"
  },
  webServer: [
    {
      command: "SYNAPSE_MODEL_RUNTIME=deterministic SYNAPSE_API_PORT=4184 pnpm dev:api",
      url: "http://127.0.0.1:4184/api/health",
      reuseExistingServer: !process.env.CI,
      stdout: "pipe",
      stderr: "pipe"
    },
    {
      command: "VITE_SYNAPSE_DATA_SOURCE=http VITE_SYNAPSE_API_BASE_URL=http://127.0.0.1:4184/api pnpm --filter @synapse/web exec vite --host 127.0.0.1 --port 4193 --strictPort",
      url: "http://127.0.0.1:4193",
      reuseExistingServer: !process.env.CI,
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
