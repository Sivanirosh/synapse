import { describe, expect, it } from "vitest";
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
});
