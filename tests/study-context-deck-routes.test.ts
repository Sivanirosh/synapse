import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createSynapseLocalApi } from "../packages/server/src/local-api.ts";

describe("Study Context Deck lifecycle routes", () => {
  it("starts persistent runtime with an empty dashboard and creates a zero-state Deck", async () => {
    const dir = mkdtempSync(join(tmpdir(), "synapse-deck-routes-"));
    const databasePath = join(dir, "synapse.sqlite");

    try {
      const api = createSynapseLocalApi({
        databasePath,
        seedDemoData: false,
        env: { SYNAPSE_MODEL_RUNTIME: "deterministic" }
      });

      const emptyDashboard = await getJson<{ readonly contexts: readonly unknown[] }>(api, "/api/dashboard");
      expect(emptyDashboard.contexts).toEqual([]);

      const createdResponse = await api.handle(jsonRequest("/api/study-contexts", "POST", {
        name: "Bayes revision",
        studyLanguage: "en"
      }));
      const created = await createdResponse.json() as {
        readonly deck: {
          readonly id: string;
          readonly name: string;
          readonly sourceCount: number;
          readonly cardCount: number;
          readonly dueCount: number;
        };
      };

      expect(createdResponse.status).toBe(201);
      expect(created.deck).toMatchObject({
        name: "Bayes revision",
        sourceCount: 0,
        cardCount: 0,
        dueCount: 0
      });
      expect(api.store.listSourceInboxEntries(created.deck.id)).toEqual([]);
      expect(api.store.listScheduledRetrievalFacets(created.deck.id)).toEqual([]);
      expect(api.store.readLearningEvents({ studyContextId: created.deck.id })).toEqual([]);

      const restarted = createSynapseLocalApi({
        databasePath,
        seedDemoData: false,
        env: { SYNAPSE_MODEL_RUNTIME: "deterministic" }
      });
      const reloadedDashboard = await getJson<{
        readonly primaryContextId: string;
        readonly contexts: readonly { readonly id: string; readonly name: string }[];
      }>(restarted, "/api/dashboard");

      expect(reloadedDashboard.primaryContextId).toBe(created.deck.id);
      expect(reloadedDashboard.contexts).toEqual([
        expect.objectContaining({
          id: created.deck.id,
          name: "Bayes revision"
        })
      ]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("renames, opens, rejects duplicates, and archives Decks through public routes", async () => {
    const api = createSynapseLocalApi({
      databasePath: ":memory:",
      seedDemoData: false,
      env: { SYNAPSE_MODEL_RUNTIME: "deterministic" }
    });

    const first = await postDeck(api, "Bayes revision");
    await postDeck(api, "Linear algebra");

    const duplicate = await api.handle(jsonRequest("/api/study-contexts", "POST", {
      name: " bayes revision ",
      studyLanguage: "en"
    }));
    expect(duplicate.status).toBe(422);
    expect(await duplicate.json()).toMatchObject({
      error: {
        code: "study_context_validation_failed"
      }
    });

    const renamedResponse = await api.handle(jsonRequest(`/api/study-contexts/${first.id}`, "PATCH", {
      name: "Bayes exam prep"
    }));
    expect(renamedResponse.status).toBe(200);
    expect(await renamedResponse.json()).toMatchObject({
      deck: {
        id: first.id,
        name: "Bayes exam prep"
      }
    });

    const opened = await getJson<{ readonly deck: { readonly id: string; readonly name: string } }>(
      api,
      `/api/study-contexts/${first.id}`
    );
    expect(opened.deck).toMatchObject({
      id: first.id,
      name: "Bayes exam prep"
    });

    const archiveResponse = await api.handle(jsonRequest(`/api/study-contexts/${first.id}/archive`, "POST", {}));
    expect(archiveResponse.status).toBe(200);
    expect(await archiveResponse.json()).toMatchObject({
      deck: {
        id: first.id,
        status: "archived"
      }
    });

    expect((await getJson<{ readonly decks: readonly { readonly id: string }[] }>(api, "/api/study-contexts")).decks)
      .toHaveLength(1);
    const missingResponse = await api.handle(new Request(`http://127.0.0.1/api/study-contexts/${first.id}`));
    expect(missingResponse.status).toBe(404);
  });
});

async function postDeck(api: ReturnType<typeof createSynapseLocalApi>, name: string) {
  const response = await api.handle(jsonRequest("/api/study-contexts", "POST", {
    name,
    studyLanguage: "en"
  }));
  expect(response.status).toBe(201);
  const body = await response.json() as { readonly deck: { readonly id: string; readonly name: string } };
  return body.deck;
}

async function getJson<T>(api: ReturnType<typeof createSynapseLocalApi>, path: string): Promise<T> {
  const response = await api.handle(new Request(`http://127.0.0.1${path}`));
  expect(response.status).toBe(200);
  return await response.json() as T;
}

function jsonRequest(path: string, method: "POST" | "PATCH", body: unknown): Request {
  return new Request(`http://127.0.0.1${path}`, {
    method,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body)
  });
}
