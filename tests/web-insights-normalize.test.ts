import { describe, expect, it } from "vitest";
import { normalizeInsightsView } from "../packages/web/src/data/normalizeInsightsView.ts";

describe("normalizeInsightsView", () => {
  it("fills SYN-050 fields missing from older API responses", () => {
    const normalized = normalizeInsightsView({
      statistics: {
        studyContextId: "ctx-1",
        dueCount: 1,
        reviewVolume: 2,
        observedRetention: { remembered: 1, total: 2, rate: 0.5 },
        calibrationRate: { calibrationOutcomes: 0, totalReviewOutcomes: 2, rate: 0 },
        weakRetrievalFacets: [
          {
            retrievalFacetId: "facet-1",
            reasons: ["Low retrievability"]
          }
        ]
      },
      openLearnerModel: { studyContextId: "ctx-1", concepts: [] },
      semanticIndex: {
        studyContextId: "ctx-1",
        status: "missing",
        recordCount: 0,
        lastSequence: 0
      }
    });

    expect(normalized.statistics.signalCounts).toEqual({
      critical: 0,
      declining: 0,
      improving: 0
    });
    expect(normalized.statistics.memoryRatings).toBeNull();
    expect(normalized.statistics.weakRetrievalFacets[0]).toEqual({
      retrievalFacetId: "facet-1",
      reasons: ["Low retrievability"],
      severityScore: 0,
      conceptLabel: "",
      trend: "stable"
    });
  });
});
