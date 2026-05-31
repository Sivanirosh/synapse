import { describe, expect, it } from "vitest";
import { createInMemoryLearningEvidenceStore } from "@synapse/adapters";
import { ratifyRetrievalFacetRoute } from "@synapse/server";

describe("Ratification route contract", () => {
  it("wraps candidate-to-ratified-facet behavior without owning domain logic", () => {
    const store = createInMemoryLearningEvidenceStore();
    const context = store.createStudyContext({
      name: "Bayes revision",
      mode: "personal",
      studyLanguage: "en"
    });
    const concept = store.createConcept({
      studyContextId: context.id,
      seed: "Bayes theorem"
    });
    const candidate = store.proposeRetrievalFacet({
      conceptId: concept.id,
      expectedRecall: "Recall Bayes formula",
      sourceAnchorIds: []
    });

    const response = ratifyRetrievalFacetRoute({
      store,
      candidateId: candidate.id,
      body: {
        ratifiedAt: "2026-01-02T08:30:00.000Z"
      }
    });

    expect(response).toMatchObject({
      status: 201,
      body: {
        retrievalFacet: {
          candidateId: candidate.id,
          schedulerState: {
            due: "2026-01-02T08:30:00.000Z"
          }
        }
      }
    });

    expect(
      ratifyRetrievalFacetRoute({
        store,
        candidateId: candidate.id,
        body: {
          ratifiedAt: "2026-01-02T08:30:00.000Z"
        }
      })
    ).toMatchObject({
      status: 409
    });
  });
});
