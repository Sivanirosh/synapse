import { describe, expect, it } from "vitest";
import { createInMemoryLearningEvidenceStore } from "@synapse/adapters";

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
      answerKey: {
        expected: "Recall Bayes formula"
      },
      promptFormatPolicy: {
        primary: "recall",
        alternates: []
      },
      sourceAnchorIds: [source.id],
      status: "candidate"
    });
    expect(store.listScheduledRetrievalFacets(context.id)).toEqual([]);
  });

  it("blocks Ratification when Answer Key readiness is missing", () => {
    const { store, context, source } = createStudySource();
    const concept = store.createConcept({
      studyContextId: context.id,
      seed: "Bayes theorem"
    });
    const candidate = store.proposeRetrievalFacet({
      conceptId: concept.id,
      sourceAnchorIds: [source.id]
    });

    expect(candidate).toMatchObject({
      expectedRecall: "",
      answerKey: undefined,
      status: "candidate"
    });
    expect(() =>
      store.ratifyRetrievalFacet({
        candidateId: candidate.id,
        ratifiedAt
      })
    ).toThrowError(
      expect.objectContaining({
        name: "FlashcardRatificationError",
        issues: [expect.objectContaining({ code: "answer_key_required" })]
      })
    );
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
      answerKey: {
        expected: "Recall Bayes formula"
      },
      promptFormatPolicy: {
        primary: "recall",
        alternates: []
      },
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

  it("ratifies one Retrieval Facet with Recall, Cloze, and Choice formats while keeping one Scheduler state", () => {
    const { store, context, source } = createStudySource();
    const concept = store.createConcept({
      studyContextId: context.id,
      seed: "Bayes theorem"
    });
    const candidate = store.proposeRetrievalFacet({
      conceptId: concept.id,
      answerKey: {
        expected: "Posterior is proportional to likelihood times prior.",
        sourceAnchorIds: [source.id]
      },
      promptFormatPolicy: {
        primary: "recall",
        alternates: ["cloze", "choice"],
        cloze: {
          text: "Posterior is proportional to likelihood times prior.",
          spans: [{ id: "posterior", start: 0, end: 9, answer: "Posterior" }]
        },
        choice: {
          options: [
            { id: "correct", text: "Likelihood times prior.", isCorrect: true },
            {
              id: "distractor",
              text: "Prior only.",
              isCorrect: false,
              rationale: "This ignores how evidence changes belief."
            }
          ]
        }
      },
      sourceAnchorIds: [source.id]
    });

    const facet = store.ratifyRetrievalFacet({
      candidateId: candidate.id,
      ratifiedAt
    });

    expect(facet.promptFormatPolicy).toMatchObject({
      primary: "recall",
      alternates: ["cloze", "choice"]
    });
    expect(store.listScheduledRetrievalFacets(context.id)).toHaveLength(1);
    expect(store.listScheduledRetrievalFacets(context.id)[0]!.schedulerState.retrievalFacetId).toBe(facet.id);
  });

  it("makes duplicate Ratification idempotent without duplicate Scheduler obligations", () => {
    const { store, context, source } = createStudySource();
    const concept = store.createConcept({
      studyContextId: source.studyContextId,
      seed: "Bayes theorem"
    });
    const candidate = store.proposeRetrievalFacet({
      conceptId: concept.id,
      expectedRecall: "Recall Bayes formula",
      sourceAnchorIds: [source.id]
    });

    const first = store.ratifyRetrievalFacet({
      candidateId: candidate.id,
      ratifiedAt
    });
    const repeated = store.ratifyRetrievalFacet({
      candidateId: candidate.id,
      ratifiedAt: "2026-01-02T08:30:05.000Z"
    });

    expect(repeated).toEqual(first);
    expect(store.listScheduledRetrievalFacets(context.id)).toEqual([first]);
    expect(store.readLearningEvents().filter((event) => event.type === "RetrievalFacetRatified")).toHaveLength(1);
  });
});
