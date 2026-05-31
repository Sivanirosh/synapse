import { describe, expect, it } from "vitest";
import { createInMemoryLearningEvidenceStore } from "@synapse/adapters";
import {
  getActivePromptContextRoute,
  startReviewSessionRoute,
  submitCalibrationOutcomeRoute,
  submitMemoryOutcomeRoute
} from "@synapse/server";

const ratifiedAt = "2026-01-02T08:30:00.000Z";

function createStoreWithDueFacet() {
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

  return { store, context };
}

describe("Review Orchestrator route contracts", () => {
  it("wraps start, active context, and Memory outcome without owning domain logic", () => {
    const { store, context } = createStoreWithDueFacet();

    const started = startReviewSessionRoute({
      store,
      studyContextId: context.id,
      body: { now: ratifiedAt }
    });

    expect(started.status).toBe(201);
    const sessionId = started.body.session.id;
    const promptInstanceId = started.body.promptInstance.id;

    expect(
      getActivePromptContextRoute({
        store,
        sessionId
      })
    ).toMatchObject({
      status: 200,
      body: {
        activePromptContext: {
          sessionId,
          promptInstance: {
            id: promptInstanceId,
            promptKind: "recall"
          }
        }
      }
    });

    const submitted = submitMemoryOutcomeRoute({
      store,
      sessionId,
      body: {
        promptInstanceId,
        rating: "Good",
        reviewedAt: "2026-01-02T08:31:00.000Z"
      }
    });

    expect(submitted.status).toBe(200);
    expect(submitted.body.result.nextSchedulerState).toMatchObject({
      reps: 1,
      rating: "Good"
    });
  });

  it("wraps Calibration outcome submission and duplicate rejection", () => {
    const { store, context } = createStoreWithDueFacet();
    const started = startReviewSessionRoute({
      store,
      studyContextId: context.id,
      body: { now: ratifiedAt }
    });
    const sessionId = started.body.session.id;
    const promptInstanceId = started.body.promptInstance.id;

    const calibration = submitCalibrationOutcomeRoute({
      store,
      sessionId,
      body: {
        promptInstanceId,
        outcome: "Wrong expected answer",
        recordedAt: "2026-01-02T08:31:00.000Z"
      }
    });

    expect(calibration.status).toBe(200);
    expect(calibration.body.result.calibrationOutcome).toBe("Wrong expected answer");

    expect(
      submitMemoryOutcomeRoute({
        store,
        sessionId,
        body: {
          promptInstanceId,
          rating: "Good",
          reviewedAt: "2026-01-02T08:32:00.000Z"
        }
      })
    ).toMatchObject({
      status: 409,
      body: {
        error: {
          code: "review_session_failed",
          issues: [expect.objectContaining({ code: "duplicate_outcome" })]
        }
      }
    });
  });
});
