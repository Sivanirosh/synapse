import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { checkBoundaries } from "../scripts/check-boundaries.mjs";

async function withFixture(
  files: Record<string, string>,
  run: (root: string) => Promise<void>
) {
  const root = await mkdtemp(path.join(tmpdir(), "synapse-boundaries-"));

  try {
    for (const [relativePath, contents] of Object.entries(files)) {
      const absolutePath = path.join(root, relativePath);
      await mkdir(path.dirname(absolutePath), { recursive: true });
      await writeFile(absolutePath, contents, "utf8");
    }

    await run(root);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

describe("dependency boundaries", () => {
  it("rejects domain imports of server, web, or adapters", async () => {
    await withFixture(
      {
        "packages/domain/src/illegal.ts": 'import "@synapse/adapters";\n'
      },
      async (root) => {
        const result = await checkBoundaries(root);

        expect(result.violations).toContainEqual(
          expect.objectContaining({
            rule: "domain-does-not-import-runtime-modules"
          })
        );
      }
    );
  });

  it("rejects web imports of Learning truth internals or adapters", async () => {
    await withFixture(
      {
        "packages/web/src/illegal.ts": 'import "@synapse/domain";\nimport "@synapse/adapters";\n'
      },
      async (root) => {
        const result = await checkBoundaries(root);

        expect(result.violations).toEqual(
          expect.arrayContaining([
            expect.objectContaining({
              rule: "web-consumes-contracts-not-learning-truth"
            }),
            expect.objectContaining({
              rule: "web-does-not-import-adapters"
            })
          ])
        );
      }
    );
  });

  it("rejects flashcard imports of Model Gateway or Learning Copilot", async () => {
    await withFixture(
      {
        "packages/domain/src/flashcard/illegal.ts":
          'import "../model-gateway";\nimport "@synapse/domain/learning-copilot";\n'
      },
      async (root) => {
        const result = await checkBoundaries(root);

        expect(result.violations).toEqual(
          expect.arrayContaining([
            expect.objectContaining({
              rule: "flashcard-does-not-import-model-gateway"
            }),
            expect.objectContaining({
              rule: "flashcard-does-not-import-learning-copilot"
            })
          ])
        );
      }
    );
  });

  it("rejects provider SDK imports outside adapters", async () => {
    await withFixture(
      {
        "packages/domain/src/model-usage.ts": 'import { generateText } from "ai";\n',
        "packages/server/src/model-usage.ts": 'import { useChat } from "@ai-sdk/react";\n',
        "packages/adapters/src/model-provider.ts": 'import { generateText } from "ai";\n'
      },
      async (root) => {
        const result = await checkBoundaries(root);

        expect(result.violations).toEqual(
          expect.arrayContaining([
            expect.objectContaining({
              rule: "provider-sdk-only-in-adapters",
              file: "packages/domain/src/model-usage.ts"
            }),
            expect.objectContaining({
              rule: "provider-sdk-only-in-adapters",
              file: "packages/server/src/model-usage.ts"
            })
          ])
        );
        expect(result.violations).not.toContainEqual(
          expect.objectContaining({
            rule: "provider-sdk-only-in-adapters",
            file: "packages/adapters/src/model-provider.ts"
          })
        );
      }
    );
  });

  it("rejects Statistics imports of Model Gateway", async () => {
    await withFixture(
      {
        "packages/domain/src/statistics/illegal.ts": 'import "@synapse/domain/model-gateway";\n'
      },
      async (root) => {
        const result = await checkBoundaries(root);

        expect(result.violations).toContainEqual(
          expect.objectContaining({
            rule: "statistics-does-not-import-model-gateway"
          })
        );
      }
    );
  });

  it("keeps LangGraph behind Agent Runtime adapters", async () => {
    await withFixture(
      {
        "packages/domain/src/agent-runtime-usage.ts": 'import { StateGraph } from "@langchain/langgraph";\n',
        "packages/server/src/agent-runtime-usage.ts": 'import { StateGraph } from "@langchain/langgraph";\n',
        "packages/adapters/src/langgraph-agent-runtime.ts": 'import { StateGraph } from "@langchain/langgraph";\n'
      },
      async (root) => {
        const result = await checkBoundaries(root);

        expect(result.violations).toEqual(
          expect.arrayContaining([
            expect.objectContaining({
              rule: "langgraph-only-in-adapters",
              file: "packages/domain/src/agent-runtime-usage.ts"
            }),
            expect.objectContaining({
              rule: "langgraph-only-in-adapters",
              file: "packages/server/src/agent-runtime-usage.ts"
            })
          ])
        );
        expect(result.violations).not.toContainEqual(
          expect.objectContaining({
            rule: "langgraph-only-in-adapters",
            file: "packages/adapters/src/langgraph-agent-runtime.ts"
          })
        );
      }
    );
  });

  it("keeps the Voice pipeline transport-only", async () => {
    await withFixture(
      {
        "packages/adapters/src/voice/illegal.ts":
          'import "@synapse/domain/model-gateway";\nimport "@synapse/domain/agent-runtime";\n',
        "packages/adapters/src/voice/review-target.ts": 'import type { ActivePromptContext } from "@synapse/domain";\n'
      },
      async (root) => {
        const result = await checkBoundaries(root);

        expect(result.violations).toEqual(
          expect.arrayContaining([
            expect.objectContaining({
              rule: "voice-pipeline-transport-only",
              file: "packages/adapters/src/voice/illegal.ts",
              import: "@synapse/domain/model-gateway"
            }),
            expect.objectContaining({
              rule: "voice-pipeline-transport-only",
              file: "packages/adapters/src/voice/illegal.ts",
              import: "@synapse/domain/agent-runtime"
            })
          ])
        );
        expect(result.violations).not.toContainEqual(
          expect.objectContaining({
            rule: "voice-pipeline-transport-only",
            file: "packages/adapters/src/voice/review-target.ts"
          })
        );
      }
    );
  });

  it("blocks copied external authoring provider implementation code from core source", async () => {
    await withFixture(
      {
        "packages/adapters/src/unsloth-copy.ts": "// AGPL-3.0 implementation marker\nexport const copied = true;\n",
        "packages/domain/src/provider.ts": 'import "unsloth-studio";\n'
      },
      async (root) => {
        const result = await checkBoundaries(root);

        expect(result.violations).toEqual(
          expect.arrayContaining([
            expect.objectContaining({
              rule: "stronger-copyleft-source-not-core",
              file: "packages/adapters/src/unsloth-copy.ts"
            }),
            expect.objectContaining({
              rule: "external-authoring-provider-implementation-not-core",
              file: "packages/domain/src/provider.ts"
            })
          ])
        );
      }
    );
  });

  it("blocks external authoring providers as required package dependencies", async () => {
    await withFixture(
      {
        "packages/adapters/package.json": JSON.stringify({
          dependencies: {
            "vercel-labs/opensrc": "1.0.0"
          }
        })
      },
      async (root) => {
        const result = await checkBoundaries(root);

        expect(result.violations).toContainEqual(
          expect.objectContaining({
            rule: "external-authoring-provider-not-required-dependency",
            file: "packages/adapters/package.json"
          })
        );
      }
    );
  });
});
