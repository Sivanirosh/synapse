import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { createDeterministicModelGateway, createLearningEvidenceStore } from "@synapse/adapters";
import { createDataClientFromEnv } from "../packages/web/src/data/client.ts";
import { createHttpDataClient } from "../packages/web/src/data/http.ts";
import { createSynapseLocalApi } from "../packages/server/src/local-api.ts";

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

  it("rehydrates Authoring workspace and queue state through the HTTP data client after API restart", async () => {
    const root = await mkdtemp(path.join(tmpdir(), "synapse-web-authoring-"));
    const databasePath = path.join(root, "synapse.sqlite");
    const baseUrl = "http://127.0.0.1:4184/api";
    const originalFetch = globalThis.fetch;

    try {
      const store = createLearningEvidenceStore(databasePath);
      const context = store.createStudyContext({
        name: "Bayes revision",
        mode: "personal",
        studyLanguage: "en"
      });
      const inboxEntry = store.addSourceInboxEntry({
        studyContextId: context.id,
        contentType: "text/markdown",
        body: "# Bayes\n\nPosterior is proportional to likelihood times prior."
      });
      const normalized = store.normalizeSourceInboxEntry({ sourceInboxEntryId: inboxEntry.id });
      const source = normalized.source!;
      const quote = {
        sourceId: source.id,
        sourceChunkId: normalized.chunks[0]!.id,
        quote: "Posterior is proportional to likelihood times prior."
      };
      const firstApi = createSynapseLocalApi({
        store,
        modelGateway: createDeterministicModelGateway({
          id: "web-authoring-model-1",
          model: "local-authoring",
          text: JSON.stringify({
            candidates: [
	              {
	                conceptLabel: "Bayes theorem",
	                promptText: "How does Bayes theorem relate the posterior to the likelihood and prior?",
	                expectedRecall: "Posterior is proportional to likelihood times prior.",
	                answerKey: {
	                  expected: "Posterior is proportional to likelihood times prior.",
	                  sourceQuotes: [quote]
	                },
	                promptFormatPolicy: {
	                  primary: "recall",
	                  alternates: [],
	                  recall: {
	                    promptText: "How does Bayes theorem relate the posterior to the likelihood and prior?"
	                  }
	                },
	                sourceAnchorIds: [source.id],
	                sourceChunkIds: [normalized.chunks[0]!.id],
	                sourceQuotes: [quote]
	              }
            ]
          })
        })
      });

      globalThis.fetch = (input, init) => firstApi.handle(new Request(input, init)) as Promise<Response>;
      const firstClient = createHttpDataClient(baseUrl);
      const result = await firstClient.startAuthoringRun(context.id, {
        sourceIds: [source.id],
        skillAssetIds: ["builtin.recall-from-source"],
        languagePolicy: {
          sourceLanguage: "en",
          outputLanguage: "en"
        },
        requestedAt: "2026-01-02T08:29:00.000Z"
      });

      expect(result.candidates[0]).toMatchObject({
        status: "valid",
        answerKey: expect.objectContaining({ expected: "Posterior is proportional to likelihood times prior." }),
        promptFormatPolicy: expect.objectContaining({ primary: "recall" }),
        modelResponseId: "web-authoring-model-1"
      });
      expect(firstApi.store.listScheduledRetrievalFacets(context.id)).toEqual([]);

      const restartedApi = createSynapseLocalApi({ databasePath });
      globalThis.fetch = (input, init) => restartedApi.handle(new Request(input, init)) as Promise<Response>;
      const restartedClient = createHttpDataClient(baseUrl);

      expect(await restartedClient.getAuthoringWorkspace(context.id)).toMatchObject({
        latestRun: {
          run: { id: result.run.id },
          candidates: [
            expect.objectContaining({
              id: result.candidates[0]!.id,
              status: "valid"
            })
          ]
        }
      });

      const queued = await restartedClient.sendAuthoringCandidateToRatification(result.candidates[0]!.id);
      expect(await restartedClient.sendAuthoringCandidateToRatification(result.candidates[0]!.id)).toEqual(queued);
      expect(await restartedClient.getAuthoringWorkspace(context.id)).toMatchObject({
        latestRun: {
          candidates: [
            expect.objectContaining({
              id: queued.id,
              status: "queued_for_ratification",
              ratificationCandidateId: expect.any(String)
            })
          ]
        }
      });
      expect(restartedApi.store.listScheduledRetrievalFacets(context.id)).toEqual([]);
    } finally {
      globalThis.fetch = originalFetch;
      await rm(root, { recursive: true, force: true });
    }
  });
});
