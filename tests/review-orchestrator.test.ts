import { describe, expect, it } from "vitest";
import { ReviewSessionError, createInMemoryLearningEvidenceStore } from "@synapse/adapters";

const ratifiedAt = "2026-01-02T08:30:00.000Z";
const reviewedAt = "2026-01-02T08:31:00.000Z";

function createDueFacet() {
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

  return { store, context, concept, facet };
}

describe("Review Orchestrator memory branch", () => {
  it("selects a due Retrieval Facet and renders a deterministic Prompt Instance", () => {
    const { store, context, facet } = createDueFacet();

    const started = store.startReviewSession({
      studyContextId: context.id,
      now: ratifiedAt
    });

    expect(started.session).toMatchObject({
      studyContextId: context.id,
      retrievalFacetId: facet.id,
      promptInstanceId: started.promptInstance.id,
      status: "active",
      startedAt: ratifiedAt
    });
    expect(started.promptInstance).toMatchObject({
      retrievalFacetId: facet.id,
      promptKind: "recall",
      promptText: "Write the answer from memory.",
      expectedRecall: "Recall Bayes formula"
    });
    expect(store.currentPrompt(started.session.id)).toEqual(started.promptInstance);
    expect(store.readLearningEvents().map((event) => event.type)).toEqual([
      "ConceptCreated",
      "RetrievalFacetProposed",
      "RetrievalFacetRatified",
      "PromptInstanceRendered"
    ]);
  });

  it("exposes active Prompt Instance context without Scheduler state", () => {
    const { store, context, facet } = createDueFacet();
    const started = store.startReviewSession({
      studyContextId: context.id,
      now: ratifiedAt
    });

    const activeContext = store.getActivePromptContext(started.session.id);

    expect(activeContext).toMatchObject({
      sessionId: started.session.id,
      studyContextId: context.id,
      retrievalFacetId: facet.id,
      expectedRecall: "Recall Bayes formula",
      promptInstance: started.promptInstance
    });
    expect(activeContext).not.toHaveProperty("schedulerState");
    expect(activeContext.promptInstance).not.toHaveProperty("schedulerState");
  });

  it("treats duplicate active session starts for the same Prompt Instance as idempotent", () => {
    const { store, context, facet } = createDueFacet();

    const first = store.startReviewSession({
      studyContextId: context.id,
      now: ratifiedAt
    });
    const second = store.startReviewSession({
      studyContextId: context.id,
      now: ratifiedAt
    });

    expect(second).toEqual(first);
    expect(second.session).toMatchObject({
      retrievalFacetId: facet.id,
      promptInstanceId: first.promptInstance.id,
      status: "active"
    });
    expect(store.readLearningEvents().filter((event) => event.type === "PromptInstanceRendered")).toHaveLength(1);
  });

  it("records a Memory outcome and updates Scheduler through a Review event", () => {
    const { store, context, facet } = createDueFacet();
    const started = store.startReviewSession({
      studyContextId: context.id,
      now: ratifiedAt
    });

    const result = store.submitMemoryOutcome({
      sessionId: started.session.id,
      promptInstanceId: started.promptInstance.id,
      rating: "Good",
      reviewedAt,
      responseTimeMs: 1500
    });

    expect(result.session).toMatchObject({
      id: started.session.id,
      status: "completed",
      completedAt: reviewedAt
    });
    expect(result.reviewEvent).toMatchObject({
      retrievalFacetId: facet.id,
      rating: "Good",
      reviewedAt,
      responseTimeMs: 1500
    });
    expect(result.nextSchedulerState).toMatchObject({
      retrievalFacetId: facet.id,
      reps: 1,
      rating: "Good"
    });
    expect(store.listScheduledRetrievalFacets(context.id)[0]!.schedulerState).toEqual(result.nextSchedulerState);
    expect(store.readLearningEvents().map((event) => event.type)).toEqual([
      "ConceptCreated",
      "RetrievalFacetProposed",
      "RetrievalFacetRatified",
      "PromptInstanceRendered",
      "MemoryOutcomeRecorded"
    ]);
  });

  it.each(["Bad prompt", "Outside scope", "Wrong expected answer", "Not what I meant", "Useful, but different"] as const)(
    "records Calibration outcome '%s' without changing Scheduler state",
    (outcome) => {
      const { store, context } = createDueFacet();
      const started = store.startReviewSession({
        studyContextId: context.id,
        now: ratifiedAt
      });
      const beforeState = store.listScheduledRetrievalFacets(context.id)[0]!.schedulerState;

      const result = store.submitCalibrationOutcome({
        sessionId: started.session.id,
        promptInstanceId: started.promptInstance.id,
        outcome,
        reason: "Prompt did not test the intended target.",
        recordedAt: reviewedAt
      });

      expect(result.session).toMatchObject({
        id: started.session.id,
        status: "completed",
        completedAt: reviewedAt
      });
      expect(result.calibrationOutcome).toBe(outcome);
      expect(store.listScheduledRetrievalFacets(context.id)[0]!.schedulerState).toEqual(beforeState);
      expect(store.readLearningEvents().map((event) => event.type)).toEqual([
        "ConceptCreated",
        "RetrievalFacetProposed",
        "RetrievalFacetRatified",
        "PromptInstanceRendered",
        "CalibrationOutcomeRecorded"
      ]);
    }
  );

  it("rejects duplicate outcome submission for the same Prompt Instance", () => {
    const { store, context } = createDueFacet();
    const started = store.startReviewSession({
      studyContextId: context.id,
      now: ratifiedAt
    });

    store.submitCalibrationOutcome({
      sessionId: started.session.id,
      promptInstanceId: started.promptInstance.id,
      outcome: "Wrong expected answer",
      recordedAt: reviewedAt
    });

    expect(() =>
      store.submitMemoryOutcome({
        sessionId: started.session.id,
        promptInstanceId: started.promptInstance.id,
        rating: "Good",
        reviewedAt: "2026-01-02T08:32:00.000Z"
      })
    ).toThrow(ReviewSessionError);
    expect(store.readLearningEvents().filter((event) => event.type.endsWith("OutcomeRecorded"))).toHaveLength(1);
  });

  it("rejects starting a session when no Retrieval Facets are due", () => {
    const { store, context } = createDueFacet();

    expect(() =>
      store.startReviewSession({
        studyContextId: context.id,
        now: "2026-01-02T08:29:00.000Z"
      })
    ).toThrow(ReviewSessionError);
  });
});
