import { describe, expect, it } from "vitest";
import {
  LearningCopilotProposalError,
  createDeterministicModelGateway,
  createInMemoryLearningEvidenceStore,
  proposeLearningCopilotFromSource
} from "@synapse/adapters";

function createSource(mode: "personal" | "course-exam" = "personal") {
  const store = createInMemoryLearningEvidenceStore();
  const context = store.createStudyContext({
    name: "Bayes revision",
    mode,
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

  return { store, context, source: normalized.source! };
}

function validProposalText(sourceId: string) {
  return JSON.stringify({
    conceptLabel: "Bayes theorem",
    retrievalFacets: [
      {
        expectedRecall: "Recall Bayes formula",
        sourceAnchorIds: [sourceId]
      }
    ]
  });
}

describe("Learning Copilot source-grounded proposals", () => {
  it("creates a draft Concept and candidate Retrieval Facets from deterministic Model Gateway output", async () => {
    const { store, context, source } = createSource();
    const modelGateway = createDeterministicModelGateway({
      text: validProposalText(source.id)
    });

    const result = await proposeLearningCopilotFromSource({
      store,
      modelGateway,
      studyContextId: context.id,
      sourceId: source.id
    });

    expect(result.concept).toMatchObject({
      studyContextId: context.id,
      label: "Bayes theorem"
    });
    expect(result.candidates).toEqual([
      expect.objectContaining({
        conceptId: result.concept.id,
        expectedRecall: "Recall Bayes formula",
        sourceAnchorIds: [source.id],
        status: "candidate"
      })
    ]);
    expect(store.listScheduledRetrievalFacets(context.id)).toEqual([]);
    expect(store.readLearningEvents().map((event) => event.type)).toEqual([
      "ConceptCreated",
      "RetrievalFacetProposed",
      "CopilotProposalRequested"
    ]);
  });

  it("rejects invalid model output without partial durable state", async () => {
    const { store, context, source } = createSource();
    const modelGateway = createDeterministicModelGateway({
      text: JSON.stringify({
        conceptLabel: "Bayes theorem",
        retrievalFacets: [
          {
            expectedRecall: "Recall Bayes formula",
            sourceAnchorIds: []
          }
        ]
      })
    });

    await expect(
      proposeLearningCopilotFromSource({
        store,
        modelGateway,
        studyContextId: context.id,
        sourceId: source.id
      })
    ).rejects.toThrow(LearningCopilotProposalError);
    expect(store.listConcepts(context.id)).toEqual([]);
    expect(store.listScheduledRetrievalFacets(context.id)).toEqual([]);
    expect(store.readLearningEvents()).toEqual([]);
  });

  it("applies Provenance Ledger authority gating before proposal persistence", async () => {
    const { store, context, source } = createSource("course-exam");
    const modelGateway = createDeterministicModelGateway({
      text: validProposalText(source.id)
    });

    await expect(
      proposeLearningCopilotFromSource({
        store,
        modelGateway,
        studyContextId: context.id,
        sourceId: source.id
      })
    ).rejects.toThrow(LearningCopilotProposalError);
    expect(store.getAuthorityEligibility(source.id)).toMatchObject({
      eligible: false,
      reason: "source_not_authority"
    });
    expect(store.listConcepts(context.id)).toEqual([]);
    expect(store.readLearningEvents()).toEqual([]);
  });
});
