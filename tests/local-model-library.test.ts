import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createSynapseLocalApi } from "../packages/server/src/local-api.ts";
import { createFakeLocalModelRuntimeController } from "../packages/server/src/routes/local-model-runtime.ts";
import { createHttpDataClient } from "../packages/web/src/data/http.ts";

describe("local model library", () => {
  it("imports a GGUF into the app model directory, selects it, and preserves Learning truth", async () => {
    const dir = mkdtempSync(join(tmpdir(), "synapse-local-models-"));
    const modelDirectory = join(dir, "models");
    const api = createSynapseLocalApi({
      modelDirectory,
      env: { SYNAPSE_MODEL_RUNTIME: "deterministic" },
      seedDemoData: false
    });
    const beforeEvents = api.store.readLearningEvents();

    try {
      const emptyResponse = await api.handle(new Request("http://127.0.0.1:4184/api/settings/local-models"));
      const empty = await emptyResponse.json();
      expect(emptyResponse.status).toBe(200);
      expect(empty).toMatchObject({
        localModels: {
          modelDirectory,
          models: []
        }
      });

      const formData = new FormData();
      formData.set("file", new File(["GGUF fixture bytes"], "Qwen3.6-27B-UD-Q3_K_XL.gguf"));
      formData.set("importedAt", "2026-06-01T09:30:00.000Z");

      const importResponse = await api.handle(new Request("http://127.0.0.1:4184/api/settings/local-models/import", {
        method: "POST",
        body: formData
      }));
      const imported = await importResponse.json();

      expect(importResponse.status).toBe(201);
      expect(imported).toMatchObject({
        modelConnection: {
          source: "local",
          runtime: "llama.cpp",
          providerName: "llama.cpp",
          baseUrl: "http://127.0.0.1:8081",
          model: "qwen3-6-27b-ud-q3-k-xl",
          apiKeyConfigured: false
        },
        localModels: {
          modelDirectory,
          selectedModelId: "qwen3-6-27b-ud-q3-k-xl",
          models: [
            {
              modelId: "qwen3-6-27b-ud-q3-k-xl",
              displayName: "Qwen3.6-27B-UD-Q3_K_XL",
              runtime: "llama.cpp",
              filename: "Qwen3.6-27B-UD-Q3_K_XL.gguf",
              path: join(modelDirectory, "Qwen3.6-27B-UD-Q3_K_XL.gguf"),
              sizeBytes: 18,
              importedAt: "2026-06-01T09:30:00.000Z",
              selected: true
            }
          ]
        }
      });
      expect(imported.localModels.models[0].sha256).toMatch(/^[0-9a-f]{64}$/);
      expect(readFileSync(join(modelDirectory, "Qwen3.6-27B-UD-Q3_K_XL.gguf"), "utf8")).toBe("GGUF fixture bytes");
      expect(api.store.readLearningEvents()).toEqual(beforeEvents);
    } finally {
      api.store.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("rejects invalid and duplicate model imports with structured errors", async () => {
    const dir = mkdtempSync(join(tmpdir(), "synapse-local-models-errors-"));
    const api = createSynapseLocalApi({
      modelDirectory: join(dir, "models"),
      env: { SYNAPSE_MODEL_RUNTIME: "deterministic" },
      seedDemoData: false
    });

    try {
      const invalid = new FormData();
      invalid.set("file", new File(["not a model"], "notes.txt"));

      const invalidResponse = await api.handle(new Request("http://127.0.0.1:4184/api/settings/local-models/import", {
        method: "POST",
        body: invalid
      }));

      expect(invalidResponse.status).toBe(400);
      expect(await invalidResponse.json()).toMatchObject({
        error: {
          code: "invalid_model_file"
        }
      });

      const first = new FormData();
      first.set("file", new File(["model"], "tiny.gguf"));
      expect((await api.handle(new Request("http://127.0.0.1:4184/api/settings/local-models/import", {
        method: "POST",
        body: first
      }))).status).toBe(201);

      const duplicate = new FormData();
      duplicate.set("file", new File(["model"], "tiny.gguf"));
      const duplicateResponse = await api.handle(new Request("http://127.0.0.1:4184/api/settings/local-models/import", {
        method: "POST",
        body: duplicate
      }));

      expect(duplicateResponse.status).toBe(409);
      expect(await duplicateResponse.json()).toMatchObject({
        error: {
          code: "model_duplicate"
        }
      });
      expect(existsSync(join(dir, "models", "tiny.gguf"))).toBe(true);
    } finally {
      api.store.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("scans existing GGUF files, reconciles missing files, and selects the first usable profile", async () => {
    const dir = mkdtempSync(join(tmpdir(), "synapse-local-models-scan-"));
    const modelDirectory = join(dir, "models");
    const modelPath = join(modelDirectory, "Qwen3.6-27B-UD-Q3_K_XL.gguf");
    mkdirSync(modelDirectory, { recursive: true });
    writeFileSync(modelPath, "GGUF scanned bytes", "utf8");
    const api = createSynapseLocalApi({
      modelDirectory,
      env: { SYNAPSE_MODEL_RUNTIME: "deterministic" },
      seedDemoData: false
    });
    const beforeEvents = api.store.readLearningEvents();

    try {
      const scanResponse = await api.handle(new Request("http://127.0.0.1:4184/api/settings/local-models/scan", {
        method: "POST"
      }));
      const scanned = await scanResponse.json();

      expect(scanResponse.status).toBe(200);
      expect(scanned).toMatchObject({
        registeredCount: 1,
        missingCount: 0,
        modelConnection: {
          source: "local",
          runtime: "llama.cpp",
          model: "qwen3-6-27b-ud-q3-k-xl"
        },
        localModels: {
          modelDirectory,
          selectedModelId: "qwen3-6-27b-ud-q3-k-xl",
          models: [
            {
              modelId: "qwen3-6-27b-ud-q3-k-xl",
              displayName: "Qwen3.6-27B-UD-Q3_K_XL",
              filename: "Qwen3.6-27B-UD-Q3_K_XL.gguf",
              filePresent: true,
              selected: true
            }
          ]
        }
      });
      expect(api.store.readLearningEvents()).toEqual(beforeEvents);

      unlinkSync(modelPath);
      const missingResponse = await api.handle(new Request("http://127.0.0.1:4184/api/settings/local-models/scan", {
        method: "POST"
      }));
      const missing = await missingResponse.json();

      expect(missingResponse.status).toBe(200);
      expect(missing).toMatchObject({
        registeredCount: 0,
        missingCount: 1,
        localModels: {
          models: [
            {
              modelId: "qwen3-6-27b-ud-q3-k-xl",
              filePresent: false
            }
          ]
        }
      });
    } finally {
      api.store.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("opens the model folder and removes registered profiles without deleting files by default", async () => {
    const dir = mkdtempSync(join(tmpdir(), "synapse-local-models-delete-"));
    const modelDirectory = join(dir, "models");
    const modelPath = join(modelDirectory, "tiny.gguf");
    mkdirSync(modelDirectory, { recursive: true });
    writeFileSync(modelPath, "tiny", "utf8");
    let openedDirectory = "";
    const api = createSynapseLocalApi({
      modelDirectory,
      env: { SYNAPSE_MODEL_RUNTIME: "deterministic" },
      seedDemoData: false,
      openLocalModelFolder: (directory) => {
        openedDirectory = directory;
        return true;
      }
    });

    try {
      expect((await api.handle(new Request("http://127.0.0.1:4184/api/settings/local-models/scan", {
        method: "POST"
      }))).status).toBe(200);

      const openResponse = await api.handle(new Request("http://127.0.0.1:4184/api/settings/local-models/open-folder", {
        method: "POST"
      }));
      expect(openResponse.status).toBe(200);
      expect(await openResponse.json()).toEqual({
        opened: true,
        modelDirectory
      });
      expect(openedDirectory).toBe(modelDirectory);

      const unsafeDelete = await api.handle(new Request("http://127.0.0.1:4184/api/settings/local-models/tiny", {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ deleteFile: true })
      }));
      expect(unsafeDelete.status).toBe(400);
      expect(await unsafeDelete.json()).toMatchObject({
        error: {
          code: "model_delete_confirmation_required"
        }
      });

      const unregisterResponse = await api.handle(new Request("http://127.0.0.1:4184/api/settings/local-models/tiny", {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ deleteFile: false })
      }));
      expect(unregisterResponse.status).toBe(200);
      expect(await unregisterResponse.json()).toMatchObject({
        localModels: {
          models: []
        }
      });
      expect(existsSync(modelPath)).toBe(true);
    } finally {
      api.store.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("starts, checks, and stops the managed llama.cpp runtime for the selected local model", async () => {
    const dir = mkdtempSync(join(tmpdir(), "synapse-local-models-runtime-"));
    const modelDirectory = join(dir, "models");
    mkdirSync(modelDirectory, { recursive: true });
    writeFileSync(join(modelDirectory, "tiny.gguf"), "tiny", "utf8");
    const api = createSynapseLocalApi({
      modelDirectory,
      env: { SYNAPSE_MODEL_RUNTIME: "deterministic" },
      seedDemoData: false,
      localModelRuntime: createFakeLocalModelRuntimeController(() => "2026-06-01T10:00:00.000Z")
    });

    try {
      expect((await api.handle(new Request("http://127.0.0.1:4184/api/settings/local-models/scan", {
        method: "POST"
      }))).status).toBe(200);

      const startResponse = await api.handle(new Request("http://127.0.0.1:4184/api/local-model/runtime/start", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ port: 8099, contextSize: 4096 })
      }));
      expect(startResponse.status).toBe(200);
      expect(await startResponse.json()).toMatchObject({
        runtime: {
          status: "running",
          managed: true,
          runtime: "llama.cpp",
          modelId: "tiny",
          baseUrl: "http://127.0.0.1:8099",
          port: 8099,
          pid: 4242
        }
      });

      const connectionResponse = await api.handle(new Request("http://127.0.0.1:4184/api/model-connection"));
      expect(await connectionResponse.json()).toMatchObject({
        modelConnection: {
          source: "local",
          runtime: "llama.cpp",
          baseUrl: "http://127.0.0.1:8099",
          model: "tiny"
        }
      });

      const deleteWhileRunning = await api.handle(new Request("http://127.0.0.1:4184/api/settings/local-models/tiny", {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ deleteFile: false })
      }));
      expect(deleteWhileRunning.status).toBe(409);
      expect(await deleteWhileRunning.json()).toMatchObject({
        error: {
          code: "model_in_use"
        }
      });

      const checkResponse = await api.handle(new Request("http://127.0.0.1:4184/api/local-model/runtime/check", {
        method: "POST"
      }));
      expect(await checkResponse.json()).toMatchObject({
        runtime: {
          status: "running",
          latencyMs: 1
        }
      });

      const stopResponse = await api.handle(new Request("http://127.0.0.1:4184/api/local-model/runtime/stop", {
        method: "POST"
      }));
      expect(await stopResponse.json()).toMatchObject({
        runtime: {
          status: "stopped",
          modelId: "tiny"
        }
      });
    } finally {
      api.store.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("persists the local model registry across API restarts and exposes it through the HTTP data client", async () => {
    const dir = mkdtempSync(join(tmpdir(), "synapse-local-models-client-"));
    const modelDirectory = join(dir, "models");
    const baseUrl = "http://127.0.0.1:4184/api";
    const originalFetch = globalThis.fetch;

    try {
      const firstApi = createSynapseLocalApi({
        modelDirectory,
        env: { SYNAPSE_MODEL_RUNTIME: "deterministic" },
        seedDemoData: false
      });
      globalThis.fetch = (input, init) => firstApi.handle(new Request(input, init)) as Promise<Response>;
      const firstClient = createHttpDataClient(baseUrl);
      const imported = await firstClient.importLocalModel(new File(["abc"], "Tiny Model.gguf"), {
        importedAt: "2026-06-01T09:31:00.000Z"
      });

      expect(imported.localModels.selectedModelId).toBe("tiny-model");
      firstApi.store.close();

      const restartedApi = createSynapseLocalApi({
        modelDirectory,
        env: { SYNAPSE_MODEL_RUNTIME: "deterministic" },
        seedDemoData: false
      });
      globalThis.fetch = (input, init) => restartedApi.handle(new Request(input, init)) as Promise<Response>;
      const restartedClient = createHttpDataClient(baseUrl);

      expect(await restartedClient.getLocalModels()).toMatchObject({
        modelDirectory,
        selectedModelId: "tiny-model",
        models: [
          expect.objectContaining({
            modelId: "tiny-model",
            selected: true
          })
        ]
      });
      restartedApi.store.close();
    } finally {
      globalThis.fetch = originalFetch;
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
