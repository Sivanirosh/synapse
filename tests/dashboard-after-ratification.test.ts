import { describe, expect, it } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createSynapseLocalApi } from "../packages/server/src/local-api.ts";

describe("dashboard after ratification", () => {
  it("counts ratified Retrieval Facets as due when ratification uses the local API clock", async () => {
    const now = "2026-05-31T12:00:00.000Z";
    const api = createSynapseLocalApi({
      seedDemoData: false,
      now,
      env: { SYNAPSE_MODEL_RUNTIME: "deterministic" }
    });

    const context = api.store.createStudyContext({
      name: "Histoire suisse",
      mode: "personal",
      studyLanguage: "fr"
    });
    const inboxEntry = api.store.addSourceInboxEntry({
      studyContextId: context.id,
      contentType: "text/markdown",
      title: "Histoire de la Suisse",
      body: "# Confederation\n\nLe pacte de 1291 fonde la Confederation suisse."
    });
    const normalized = api.store.normalizeSourceInboxEntry({ sourceInboxEntryId: inboxEntry.id });
    const concept = api.store.createConcept({
      studyContextId: context.id,
      seed: "Confederation suisse"
    });
    const candidate = api.store.proposeRetrievalFacet({
      conceptId: concept.id,
      expectedRecall: "Le pacte de 1291 fonde la Confederation suisse.",
      answerKey: {
        expected: "Le pacte de 1291 fonde la Confederation suisse.",
        sourceAnchorIds: [normalized.source!.id]
      },
      sourceAnchorIds: [normalized.source!.id]
    });

    const ratifyResponse = await api.handle(
      new Request(`http://127.0.0.1/api/ratification/candidates/${candidate.id}/ratify`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({})
      })
    );
    expect(ratifyResponse.status).toBe(201);

    const dashboardResponse = await api.handle(new Request("http://127.0.0.1/api/dashboard"));
    const dashboard = (await dashboardResponse.json()) as {
      readonly dueTotal: number;
      readonly contexts: readonly { readonly id: string; readonly due: number; readonly facets: number }[];
    };

    expect(dashboard.dueTotal).toBe(1);
    expect(dashboard.contexts.find((item) => item.id === context.id)).toMatchObject({
      due: 1,
      facets: 1
    });
  });

  it("keeps Home, Review, Statistics, and Deck summaries coherent after retry and restart", async () => {
    const dir = mkdtempSync(join(tmpdir(), "synapse-ratification-projection-"));
    const databasePath = join(dir, "synapse.sqlite");
    const now = "2026-06-01T09:00:00.000Z";
    const reviewedAt = "2026-06-01T09:01:00.000Z";

    try {
      const api = createSynapseLocalApi({
        databasePath,
        seedDemoData: false,
        now,
        env: { SYNAPSE_MODEL_RUNTIME: "deterministic" }
      });
      const otherContext = api.store.createStudyContext({
        name: "Linear algebra",
        mode: "personal",
        studyLanguage: "en"
      });
      const context = api.store.createStudyContext({
        name: "Bayes revision",
        mode: "personal",
        studyLanguage: "en"
      });
      const concept = api.store.createConcept({
        studyContextId: context.id,
        seed: "Bayes theorem"
      });
      const candidate = api.store.proposeRetrievalFacet({
        conceptId: concept.id,
        expectedRecall: "Posterior is proportional to likelihood times prior.",
        sourceAnchorIds: []
      });

      const firstRatify = await postJson<{
        readonly retrievalFacet: {
          readonly id: string;
          readonly schedulerState: { readonly due: string; readonly reps: number; readonly state: string };
        };
      }>(api, `/api/ratification/candidates/${candidate.id}/ratify`, { studyContextId: context.id });
      const repeatedRatify = await postJson<{
        readonly retrievalFacet: {
          readonly id: string;
          readonly schedulerState: { readonly due: string; readonly reps: number; readonly state: string };
        };
      }>(api, `/api/ratification/candidates/${candidate.id}/ratify`, { studyContextId: context.id });

      expect(repeatedRatify).toEqual(firstRatify);
      expect(firstRatify.retrievalFacet.schedulerState).toMatchObject({
        due: now,
        reps: 0,
        state: "New"
      });
      expect(api.store.listScheduledRetrievalFacets(context.id)).toHaveLength(1);

      const dashboard = await getJson<{
        readonly dueTotal: number;
        readonly decks: readonly {
          readonly id: string;
          readonly name: string;
          readonly cardCount: number;
          readonly dueCount: number;
        }[];
      }>(api, "/api/dashboard");
      expect(dashboard.dueTotal).toBe(1);
      expect(dashboard.decks.find((deck) => deck.id === otherContext.id)).toMatchObject({
        name: "Linear algebra",
        cardCount: 0,
        dueCount: 0
      });
      expect(dashboard.decks.find((deck) => deck.id === context.id)).toMatchObject({
        name: "Bayes revision",
        cardCount: 1,
        dueCount: 1
      });

      const review = await postJson<{
        readonly session: { readonly id: string; readonly promptInstanceId: string };
        readonly card: { readonly facetId: string };
      }>(api, `/api/contexts/${context.id}/review/sessions`, { now });
      expect(review.card.facetId).toBe(firstRatify.retrievalFacet.id);

      await postJson(api, `/api/review/sessions/${review.session.id}/memory-outcome`, {
        promptInstanceId: review.session.promptInstanceId,
        rating: "Good",
        reviewedAt
      }, 200);

      const restarted = createSynapseLocalApi({
        databasePath,
        seedDemoData: false,
        now: reviewedAt,
        env: { SYNAPSE_MODEL_RUNTIME: "deterministic" }
      });
      const restartedDashboard = await getJson<{
        readonly decks: readonly { readonly id: string; readonly cardCount: number; readonly dueCount: number }[];
      }>(restarted, "/api/dashboard");
      const insights = await getJson<{
        readonly statistics: { readonly dueCount: number; readonly reviewVolume: number };
        readonly openLearnerModel: {
          readonly concepts: readonly { readonly ratifiedFacetCount: number; readonly evidenceTraceIds: { readonly memory: readonly string[] } }[];
        };
      }>(restarted, `/api/contexts/${context.id}/insights?now=${encodeURIComponent(reviewedAt)}`);

      expect(restarted.store.listScheduledRetrievalFacets(context.id)).toHaveLength(1);
      expect(restartedDashboard.decks.find((deck) => deck.id === context.id)).toMatchObject({
        cardCount: 1,
        dueCount: insights.statistics.dueCount
      });
      expect(insights.statistics.reviewVolume).toBe(1);
      expect(insights.openLearnerModel.concepts[0]).toMatchObject({
        ratifiedFacetCount: 1,
        evidenceTraceIds: {
          memory: [expect.any(String)]
        }
      });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

async function getJson<T>(api: ReturnType<typeof createSynapseLocalApi>, path: string): Promise<T> {
  const response = await api.handle(new Request(`http://127.0.0.1${path}`));
  expect(response.status).toBe(200);
  return await response.json() as T;
}

async function postJson<T = unknown>(
  api: ReturnType<typeof createSynapseLocalApi>,
  path: string,
  body: unknown,
  expectedStatus = 201
): Promise<T> {
  const response = await api.handle(
    new Request(`http://127.0.0.1${path}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body)
    })
  );
  expect(response.status).toBe(expectedStatus);
  return await response.json() as T;
}
