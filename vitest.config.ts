import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      // Mirrors packages/web/{vite,tsconfig} so tests that render the web app
      // can resolve its shadcn/ui components imported via the "@/" alias.
      "@": fileURLToPath(new URL("./packages/web/src", import.meta.url))
    }
  },
  test: {
    include: ["tests/**/*.test.ts"],
    globals: false
  }
});
