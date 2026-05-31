import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/workflow",
  testMatch: ["**/*.spec.ts"],
  use: {
    baseURL: "http://127.0.0.1:4173",
    trace: "on-first-retry"
  },
  webServer: {
    command: "pnpm --filter @synapse/web dev",
    url: "http://127.0.0.1:4173",
    reuseExistingServer: !process.env.CI,
    stdout: "pipe",
    stderr: "pipe"
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] }
    }
  ]
});
