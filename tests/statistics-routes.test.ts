import { describe, expect, it } from "vitest";
import { createInMemoryLearningEvidenceStore } from "@synapse/adapters";
import { getOpenLearnerModelRoute, getStudyContextStatisticsRoute } from "@synapse/server";

describe("Statistics route contracts", () => {
  it("wraps Statistics and Open Learner Model queries", () => {
    const store = createInMemoryLearningEvidenceStore();
    const context = store.createStudyContext({
      name: "Bayes revision",
      mode: "personal",
      studyLanguage: "en"
    });

    expect(
      getStudyContextStatisticsRoute({
        store,
        studyContextId: context.id,
        query: {
          now: "2026-01-02T08:30:00.000Z"
        }
      })
    ).toMatchObject({
      status: 200,
      body: {
        statistics: {
          studyContextId: context.id,
          reviewVolume: 0
        }
      }
    });
    expect(
      getOpenLearnerModelRoute({
        store,
        studyContextId: context.id,
        query: {
          now: "2026-01-02T08:30:00.000Z"
        }
      })
    ).toEqual({
      status: 200,
      body: {
        openLearnerModel: {
          studyContextId: context.id,
          concepts: []
        }
      }
    });
  });
});
