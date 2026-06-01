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
        candidate: {
          id: candidate.id,
          status: "ratified"
        },
        dashboard: {
          invalidate: true,
          studyContextId: context.id
        },
        retrievalFacet: {
          candidateId: candidate.id,
          studyContextId: context.id,
          schedulerState: {
            due: "2026-01-02T08:30:00.000Z"
          }
        },
        schedulerInitialState: {
          due: "2026-01-02T08:30:00.000Z",
          reps: 0,
          state: "New"
        },
        studyContextId: context.id
      }
    });

    expect(
      ratifyRetrievalFacetRoute({
        store,
        candidateId: candidate.id,
        body: {
          ratifiedAt: "2026-01-02T08:30:05.000Z"
        }
      })
    ).toEqual(response);
    expect(store.listScheduledRetrievalFacets(context.id)).toHaveLength(1);
  });

  it("rejects ratifying a candidate outside the selected Study Context", () => {
    const store = createInMemoryLearningEvidenceStore();
    const selected = store.createStudyContext({
      name: "Bayes revision",
      mode: "personal",
      studyLanguage: "en"
    });
    const other = store.createStudyContext({
      name: "Linear algebra",
      mode: "personal",
      studyLanguage: "en"
    });
    const concept = store.createConcept({
      studyContextId: other.id,
      seed: "Eigenvalues"
    });
    const candidate = store.proposeRetrievalFacet({
      conceptId: concept.id,
      expectedRecall: "An eigenvector changes by a scalar factor.",
      sourceAnchorIds: []
    });

    expect(
      ratifyRetrievalFacetRoute({
        store,
        candidateId: candidate.id,
        body: {
          studyContextId: selected.id,
          ratifiedAt: "2026-01-02T08:30:00.000Z"
        }
      })
    ).toMatchObject({
      status: 409,
      body: {
        error: {
          issues: [expect.objectContaining({ code: "permission_denied" })]
        }
      }
    });
    expect(store.listScheduledRetrievalFacets(other.id)).toEqual([]);
  });
});
