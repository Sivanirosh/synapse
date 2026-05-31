import { describe, expect, it } from "vitest";
import { createInMemoryLearningEvidenceStore } from "@synapse/adapters";

const ratifiedAt = "2026-01-02T08:30:00.000Z";

function createSession() {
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
  const facet = store.ratifyRetrievalFacet({
    candidateId: candidate.id,
    ratifiedAt
  });
  const session = store.startReviewSession({
    studyContextId: context.id,
    now: ratifiedAt
  });

  return { store, context, facet, session };
}

describe("Statistics calibration and weak-facet projection", () => {
  it("derives calibration rate, rejection reasons, and scope-confidence signal without changing Scheduler state", () => {
    const { store, context, facet, session } = createSession();
    const beforeState = store.listScheduledRetrievalFacets(context.id)[0]!.schedulerState;

    store.submitCalibrationOutcome({
      sessionId: session.session.id,
      promptInstanceId: session.promptInstance.id,
      outcome: "Outside scope",
      recordedAt: "2026-01-02T08:31:00.000Z"
    });

    const stats = store.getStudyContextStatistics({
      studyContextId: context.id,
      now: "2026-01-02T08:31:00.000Z"
    });

    expect(stats.calibrationRate).toEqual({
      calibrationOutcomes: 1,
      totalReviewOutcomes: 1,
      rate: 1
    });
    expect(stats.promptRejectionReasons).toEqual({
      "Outside scope": 1
    });
    expect(stats.scopeConfidence.facets).toEqual([
      expect.objectContaining({
        retrievalFacetId: facet.id,
        score: 0.75,
        signals: [
          expect.objectContaining({
            outcome: "Outside scope",
            delta: -0.25
          })
        ]
      })
    ]);
    expect(stats.observedRetention).toEqual({
      remembered: 0,
      total: 0,
      rate: 0
    });
    expect(store.listScheduledRetrievalFacets(context.id)[0]!.schedulerState).toEqual(beforeState);
  });

  it("keeps prompt-quality reasons separate from scope-confidence decreases", () => {
    const { store, context, facet, session } = createSession();

    store.submitCalibrationOutcome({
      sessionId: session.session.id,
      promptInstanceId: session.promptInstance.id,
      outcome: "Wrong expected answer",
      recordedAt: "2026-01-02T08:31:00.000Z"
    });

    const stats = store.getStudyContextStatistics({
      studyContextId: context.id,
      now: "2026-01-02T08:31:00.000Z"
    });

    expect(stats.promptRejectionReasons).toEqual({
      "Wrong expected answer": 1
    });
    expect(stats.scopeConfidence.facets).toEqual([
      expect.objectContaining({
        retrievalFacetId: facet.id,
        score: 1,
        signals: [
          expect.objectContaining({
            outcome: "Wrong expected answer",
            delta: 0
          })
        ]
      })
    ]);
  });

  it("marks weak Retrieval Facets from low observed retention", () => {
    const { store, context, facet, session } = createSession();

    store.submitMemoryOutcome({
      sessionId: session.session.id,
      promptInstanceId: session.promptInstance.id,
      rating: "Again",
      reviewedAt: "2026-01-02T08:31:00.000Z"
    });

    expect(
      store.getStudyContextStatistics({
        studyContextId: context.id,
        now: "2026-01-03T08:31:00.000Z"
      }).weakRetrievalFacets
    ).toEqual([
      expect.objectContaining({
        retrievalFacetId: facet.id,
        reasons: expect.arrayContaining(["observed_retention_below_0.5"])
      })
    ]);
  });

  it("rebuilds deterministic calibration and weak-facet metrics", () => {
    const { store, context, session } = createSession();
    const input = {
      studyContextId: context.id,
      now: "2026-01-02T08:31:00.000Z"
    };

    store.submitCalibrationOutcome({
      sessionId: session.session.id,
      promptInstanceId: session.promptInstance.id,
      outcome: "Not what I meant",
      recordedAt: "2026-01-02T08:31:00.000Z"
    });

    expect(store.rebuildStatistics(input)).toEqual(store.getStudyContextStatistics(input));
  });
});
