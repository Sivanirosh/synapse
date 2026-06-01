import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createDeterministicModelGateway, type SynapsePersistenceStore } from "@synapse/adapters";
import { createSynapseLocalApi } from "../packages/server/src/local-api.ts";

describe("local API storage management", () => {
  it("reports persistent storage health and creates a manifest-backed SQLite backup", async () => {
    await withRuntime(async ({ api, backupDirectory }) => {
      seedLearningRuntime(api.store);

      const storageResponse = await api.handle(new Request("http://127.0.0.1:4184/api/settings/storage"));
      const storage = await storageResponse.json();
      expect(storageResponse.status).toBe(200);
      expect(storage).toMatchObject({
        storage: {
          runtime: {
            databaseMode: "persistent"
          },
          health: {
            status: "ok",
            dataPresent: true,
            sqliteIntegrity: "ok"
          }
        }
      });

      const backupResponse = await api.handle(jsonRequest("http://127.0.0.1:4184/api/settings/storage/backup", {
        backupDirectory
      }));
      const backup = await backupResponse.json();
      const manifest = JSON.parse(readFileSync(join(backupDirectory, "manifest.json"), "utf8"));

      expect(backupResponse.status).toBe(201);
      expect(backup.backup).toMatchObject({
        directory: backupDirectory,
        manifest: {
          format: "synapse.sqlite-backup",
          schemaVersion: 1,
          integrity: {
            algorithm: "sha256",
            sqliteIntegrity: "ok"
          },
          rebuildable: {
            semanticMemoryIndex: true
          }
        }
      });
      expect(manifest.database.sha256).toBe(backup.backup.manifest.database.sha256);
    });
  });

  it("blocks restore into a non-empty runtime unless overwrite is explicitly confirmed", async () => {
    await withRuntime(async ({ api, backupDirectory }) => {
      seedLearningRuntime(api.store);
      await api.handle(jsonRequest("http://127.0.0.1:4184/api/settings/storage/backup", { backupDirectory }));

      const response = await api.handle(jsonRequest("http://127.0.0.1:4184/api/settings/storage/restore", {
        backupDirectory
      }));
      const body = await response.json();

      expect(response.status).toBe(409);
      expect(body).toMatchObject({
        error: {
          code: "restore_would_overwrite"
        }
      });
    });
  });

  it("restores a valid backup into a clean runtime without duplicating evidence or scheduler state", async () => {
    await withRuntime(async ({ api, backupDirectory }) => {
      const seeded = await seedLearningRuntime(api.store);
      const before = snapshotStore(api.store, seeded.contextId);

      await api.handle(jsonRequest("http://127.0.0.1:4184/api/settings/storage/backup", { backupDirectory }));

      const resetResponse = await api.handle(jsonRequest("http://127.0.0.1:4184/api/settings/storage/reset", {
        mode: "all",
        confirmation: "RESET ALL LOCAL DATA"
      }));
      expect(resetResponse.status).toBe(200);
      expect(api.store.listStudyContexts()).toEqual([]);

      const restoreResponse = await api.handle(jsonRequest("http://127.0.0.1:4184/api/settings/storage/restore", {
        backupDirectory
      }));
      expect(restoreResponse.status).toBe(200);

      const after = snapshotStore(api.store, seeded.contextId);
      expect(after).toEqual(before);
    });
  });

  it("requires destructive reset confirmation and can reset demo data separately from an empty all-data reset", async () => {
    await withRuntime(async ({ api }) => {
      seedLearningRuntime(api.store);

      const rejected = await api.handle(jsonRequest("http://127.0.0.1:4184/api/settings/storage/reset", {
        mode: "all",
        confirmation: "RESET"
      }));
      expect(rejected.status).toBe(400);
      expect(await rejected.json()).toMatchObject({
        error: {
          code: "destructive_confirmation_required"
        }
      });
      expect(api.store.listStudyContexts()).toHaveLength(1);

      const demo = await api.handle(jsonRequest("http://127.0.0.1:4184/api/settings/storage/reset", {
        mode: "demo",
        confirmation: "RESET DEMO DATA"
      }));
      expect(demo.status).toBe(200);
      expect(api.store.listStudyContexts().map((context) => context.name)).toEqual(["Bayes revision"]);

      const all = await api.handle(jsonRequest("http://127.0.0.1:4184/api/settings/storage/reset", {
        mode: "all",
        confirmation: "RESET ALL LOCAL DATA"
      }));
      expect(all.status).toBe(200);
      expect(api.store.listStudyContexts()).toEqual([]);
    });
  });
});

async function withRuntime(run: (input: {
  readonly api: ReturnType<typeof createSynapseLocalApi>;
  readonly databasePath: string;
  readonly backupDirectory: string;
}) => Promise<void> | void) {
  const dir = mkdtempSync(join(tmpdir(), "synapse-storage-"));
  const databasePath = join(dir, "synapse.sqlite");
  const backupDirectory = join(dir, "backup");
  const api = createSynapseLocalApi({
    databasePath,
    now: "2026-06-01T09:00:00.000Z",
    env: { SYNAPSE_MODEL_RUNTIME: "deterministic" }
  });

  try {
    await run({ api, databasePath, backupDirectory });
  } finally {
    api.store.close();
    rmSync(dir, { recursive: true, force: true });
  }
}

async function seedLearningRuntime(store: SynapsePersistenceStore) {
  const context = store.createStudyContext({
    name: "Local recovery deck",
    mode: "personal",
    studyLanguage: "en"
  });
  const entry = store.addSourceInboxEntry({
    studyContextId: context.id,
    title: "Recovery source",
    contentType: "text/markdown",
    body: "# Durable state\n\nBackups preserve source, authoring, ratification, scheduler, and evidence rows."
  });
  const normalized = store.normalizeSourceInboxEntry({ sourceInboxEntryId: entry.id });
  const source = normalized.source!;
  const quote = {
    sourceId: source.id,
    sourceChunkId: normalized.chunks[0]!.id,
    quote: "Backups preserve source, authoring, ratification, scheduler, and evidence rows."
  };
  store.promoteSourceToAuthority({ sourceId: source.id });
  const result = await store.startAuthoringRun({
    modelGateway: createDeterministicModelGateway({
      id: "storage-backup-authoring-model",
      model: "local-authoring",
      text: JSON.stringify({
        candidates: [
	          {
	            conceptLabel: "Durable local state",
	            promptText: "What does a Synapse backup preserve?",
	            expectedRecall: "Backups preserve the whole SQLite state.",
	            answerKey: {
	              expected: "Backups preserve the whole SQLite state.",
	              sourceQuotes: [quote]
	            },
	            promptFormatPolicy: {
	              primary: "recall",
	              alternates: [],
	              recall: {
	                promptText: "What does a Synapse backup preserve?"
	              }
	            },
	            sourceAnchorIds: [source.id],
	            sourceChunkIds: [normalized.chunks[0]!.id],
	            sourceQuotes: [quote]
	          }
        ]
      })
    }),
    studyContextId: context.id,
    sourceIds: [source.id],
    skillAssetIds: ["builtin.recall-from-source"],
    languagePolicy: {
      sourceLanguage: "en",
      outputLanguage: "en"
    },
    requestedAt: "2026-06-01T09:01:00.000Z"
  });
  const queued = store.sendCandidateToRatification(result.candidates[0]!.id);
  store.ratifyRetrievalFacet({
    candidateId: queued.ratificationCandidateId!,
    ratifiedAt: "2026-06-01T09:02:00.000Z"
  });
  const session = store.startReviewSession({
    studyContextId: context.id,
    now: "2026-06-01T09:03:00.000Z"
  });
  const response = store.submitLearnerResponse({
    sessionId: session.session.id,
    promptInstanceId: session.promptInstance.id,
    response: {
      kind: "text",
      text: "The backup keeps the SQLite file."
    },
    submittedAt: "2026-06-01T09:04:00.000Z"
  });
  store.startFeedbackJob({
    sessionId: session.session.id,
    learnerResponseId: response.learnerResponse.id,
    requestedAt: "2026-06-01T09:04:10.000Z"
  });
  store.submitMemoryOutcome({
    sessionId: session.session.id,
    promptInstanceId: session.promptInstance.id,
    rating: "Good",
    reviewedAt: "2026-06-01T09:05:00.000Z"
  });

  return { contextId: context.id };
}

function snapshotStore(store: SynapsePersistenceStore, contextId: string) {
  return {
    contexts: store.listStudyContexts(),
    events: store.readLearningEvents().map((event) => ({
      id: event.id,
      sequence: event.sequence,
      type: event.type,
      aggregateId: event.aggregateId
    })),
    scheduled: store.listScheduledRetrievalFacets(contextId).map((facet) => ({
      id: facet.id,
      schedulerState: facet.schedulerState
    })),
    authoring: store.getLatestAuthoringRun(contextId),
    statistics: store.getStudyContextStatistics({
      studyContextId: contextId,
      now: "2026-06-01T09:06:00.000Z"
    })
  };
}

function jsonRequest(url: string, body: unknown): Request {
  return new Request(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body)
  });
}
