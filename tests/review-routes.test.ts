import { describe, expect, it } from "vitest";
import { createInMemoryLearningEvidenceStore } from "@synapse/adapters";
import { getActivePromptContextRoute, startReviewSessionRoute, submitMemoryOutcomeRoute } from "@synapse/server";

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
            id: promptInstanceId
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
});
