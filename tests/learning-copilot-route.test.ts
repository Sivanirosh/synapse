import { describe, expect, it } from "vitest";
import { createDeterministicModelGateway, createInMemoryLearningEvidenceStore } from "@synapse/adapters";
import { createCopilotProposalRoute } from "@synapse/server";

describe("Learning Copilot proposal route", () => {
  it("wraps source proposal behavior without owning proposal logic", async () => {
    const store = createInMemoryLearningEvidenceStore();
    const context = store.createStudyContext({
      name: "Bayes revision",
      mode: "personal",
      studyLanguage: "en"
    });
    const inboxEntry = store.addSourceInboxEntry({
      studyContextId: context.id,
      contentType: "text/plain",
      body: "Bayes formula source."
    });
    const normalized = store.normalizeSourceInboxEntry({
      sourceInboxEntryId: inboxEntry.id
    });
    const source = normalized.source!;
    const modelGateway = createDeterministicModelGateway({
      text: JSON.stringify({
        conceptLabel: "Bayes theorem",
        retrievalFacets: [
          {
            expectedRecall: "Recall Bayes formula",
            sourceAnchorIds: [source.id]
          }
        ]
      })
    });

    const response = await createCopilotProposalRoute({
      store,
      modelGateway,
      studyContextId: context.id,
      body: {
        sourceId: source.id
      }
    });

    expect(response.status).toBe(201);
    expect(response.body.result.candidates).toHaveLength(1);
    expect(store.listScheduledRetrievalFacets(context.id)).toEqual([]);
  });
});
