import { describe, expect, it } from "vitest";
import { FlashcardRatificationError, createInMemoryLearningEvidenceStore } from "@synapse/adapters";

const ratifiedAt = "2026-01-02T08:30:00.000Z";

function createStudySource() {
  const store = createInMemoryLearningEvidenceStore();
  const context = store.createStudyContext({
    name: "Bayes revision",
    mode: "personal",
    studyLanguage: "en"
  });
  const entry = store.addSourceInboxEntry({
    studyContextId: context.id,
    contentType: "text/plain",
    body: "Bayes formula source."
  });
  const normalized = store.normalizeSourceInboxEntry({
    sourceInboxEntryId: entry.id
  });

  return { store, context, source: normalized.source! };
}

describe("Flashcard Concept, candidate Retrieval Facet, and Ratification", () => {
  it("creates a bare Concept with zero scheduled Retrieval Facets", () => {
    const { store, context } = createStudySource();

    const concept = store.createConcept({
      studyContextId: context.id,
      seed: "Bayes theorem"
    });

    expect(concept).toMatchObject({
      studyContextId: context.id,
      label: "Bayes theorem"
    });
    expect(store.listScheduledRetrievalFacets(context.id)).toEqual([]);
    expect(store.readLearningEvents()).toEqual([
      expect.objectContaining({
        type: "ConceptCreated",
        category: "ratification",
        aggregateId: concept.id
      })
    ]);
  });

  it("keeps candidate Retrieval Facets unscheduled until Ratification", () => {
    const { store, context, source } = createStudySource();
    const concept = store.createConcept({
      studyContextId: context.id,
      seed: "Bayes theorem"
    });

    const candidate = store.proposeRetrievalFacet({
      conceptId: concept.id,
      expectedRecall: "Recall Bayes formula",
      sourceAnchorIds: [source.id]
    });

    expect(candidate).toMatchObject({
      conceptId: concept.id,
      expectedRecall: "Recall Bayes formula",
      sourceAnchorIds: [source.id],
      status: "candidate"
    });
    expect(store.listScheduledRetrievalFacets(context.id)).toEqual([]);
  });

  it("ratifies a candidate into one scheduled Retrieval Facet with Scheduler-defined initial state", () => {
    const { store, context, source } = createStudySource();
    const concept = store.createConcept({
      studyContextId: context.id,
      seed: "Bayes theorem"
    });
    const candidate = store.proposeRetrievalFacet({
      conceptId: concept.id,
      expectedRecall: "Recall Bayes formula",
      sourceAnchorIds: [source.id]
    });

    const facet = store.ratifyRetrievalFacet({
      candidateId: candidate.id,
      ratifiedAt
    });

    expect(facet).toMatchObject({
      conceptId: concept.id,
      studyContextId: context.id,
      expectedRecall: "Recall Bayes formula",
      sourceAnchorIds: [source.id],
      schedulerState: {
        adapter: "fsrs",
        due: ratifiedAt,
        reps: 0,
        lapses: 0,
        state: "New"
      }
    });
    expect(store.listScheduledRetrievalFacets(context.id)).toEqual([facet]);
    expect(store.readLearningEvents().map((event) => event.type)).toEqual([
      "ConceptCreated",
      "RetrievalFacetProposed",
      "RetrievalFacetRatified"
    ]);
  });

  it("rejects duplicate Ratification clearly", () => {
    const { store, source } = createStudySource();
    const concept = store.createConcept({
      studyContextId: source.studyContextId,
      seed: "Bayes theorem"
    });
    const candidate = store.proposeRetrievalFacet({
      conceptId: concept.id,
      expectedRecall: "Recall Bayes formula",
      sourceAnchorIds: [source.id]
    });

    store.ratifyRetrievalFacet({
      candidateId: candidate.id,
      ratifiedAt
    });

    expect(() =>
      store.ratifyRetrievalFacet({
        candidateId: candidate.id,
        ratifiedAt
      })
    ).toThrow(FlashcardRatificationError);
  });
});
