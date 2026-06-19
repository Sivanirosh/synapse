import { describe, expect, it } from "vitest";
import { createInMemoryLearningEvidenceStore } from "@synapse/adapters";

const ratifiedAt = "2026-01-02T08:30:00.000Z";
const reviewedAt = "2026-01-02T08:31:00.000Z";

function createReviewedFacet(rating: "Again" | "Hard" | "Good" | "Easy" = "Good") {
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
  store.ratifyRetrievalFacet({
    candidateId: candidate.id,
    ratifiedAt
  });
  const session = store.startReviewSession({
    studyContextId: context.id,
    now: ratifiedAt
  });
  store.submitMemoryOutcome({
    sessionId: session.session.id,
    promptInstanceId: session.promptInstance.id,
    rating,
    reviewedAt
  });

  return { store, context };
}

describe("Statistics memory-health projection", () => {
  it("returns zero metrics for an empty Study Context", () => {
    const store = createInMemoryLearningEvidenceStore();
    const context = store.createStudyContext({
      name: "Empty",
      mode: "personal",
      studyLanguage: "en"
    });

    expect(
      store.getStudyContextStatistics({
        studyContextId: context.id,
        now: ratifiedAt
      })
    ).toEqual({
      studyContextId: context.id,
      dueCount: 0,
      reviewVolume: 0,
      observedRetention: {
        remembered: 0,
        total: 0,
        rate: 0
      },
      predictedRetrievability: {
        source: "scheduler",
        average: 0,
        facets: []
      },
      calibrationRate: {
        calibrationOutcomes: 0,
        totalReviewOutcomes: 0,
        rate: 0
      },
      promptRejectionReasons: {},
      scopeConfidence: {
        facets: []
      },
      weakRetrievalFacets: [],
      memoryRatings: null,
      signalCounts: { critical: 0, declining: 0, improving: 0 },
      teachBackGaps: []
    });
  });

  it("derives review volume and observed retention from Memory outcomes", () => {
    const { store, context } = createReviewedFacet("Good");

    const stats = store.getStudyContextStatistics({
      studyContextId: context.id,
      now: "2026-01-03T08:31:00.000Z"
    });

    expect(stats.reviewVolume).toBe(1);
    expect(stats.observedRetention).toEqual({
      remembered: 1,
      total: 1,
      rate: 1
    });
    expect(stats.predictedRetrievability.source).toBe("scheduler");
    expect(stats.predictedRetrievability.facets).toHaveLength(1);
    expect(stats.predictedRetrievability.average).toBeGreaterThan(0);
    expect(stats.predictedRetrievability.average).toBeLessThanOrEqual(1);
  });

  it("keeps Again out of remembered Memory outcomes", () => {
    const { store, context } = createReviewedFacet("Again");

    expect(
      store.getStudyContextStatistics({
        studyContextId: context.id,
        now: "2026-01-03T08:31:00.000Z"
      }).observedRetention
    ).toEqual({
      remembered: 0,
      total: 1,
      rate: 0
    });
  });

  it("rebuilds deterministic memory-health metrics", () => {
    const { store, context } = createReviewedFacet("Good");
    const input = {
      studyContextId: context.id,
      now: "2026-01-03T08:31:00.000Z"
    };

    expect(store.rebuildStatistics(input)).toEqual(store.getStudyContextStatistics(input));
  });
});
