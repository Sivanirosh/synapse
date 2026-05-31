import { describe, expect, it } from "vitest";
import {
  createDeterministicModelGateway,
  createInMemoryLearningEvidenceStore
} from "@synapse/adapters";
import { createMvpWorkflowRoute } from "@synapse/server";

describe("MVP workflow route", () => {
  it("connects Study Context, Source Inbox, Ratification, Review, Copilot, Scheduler, Statistics, and OLM", async () => {
    const store = createInMemoryLearningEvidenceStore();

    const response = await createMvpWorkflowRoute({
      store,
      modelGateway: createDeterministicModelGateway({
        text: JSON.stringify({
          move: "hint",
          message: "Start from the definition in the source before revealing the answer."
        })
      }),
      body: {
        now: "2026-01-02T08:30:00.000Z",
        sourceMarkdown: "# Impulse\n\nImpulse is force multiplied by time."
      }
    });

    expect(response.status).toBe(200);
    expect(response.body.snapshot).toMatchObject({
      studyContext: {
        name: "MVP Personal Study",
        mode: "personal",
        studyLanguage: "en"
      },
      source: {
        status: "normalized",
        contentType: "text/markdown"
      },
      ratification: {
        status: "ratified",
        pendingVisible: true,
        declinedVisible: true
      },
      review: {
        tutorMove: "hint",
        directAnswerWithheld: true,
        calibrationOutcome: "Bad prompt",
        memoryRating: "Good"
      },
      scheduler: {
        adapter: "fsrs",
        reps: 1,
        rating: "Good"
      },
      statistics: {
        reviewVolume: 1,
        calibrationRate: 0.5,
        openLearnerModelConcepts: 1
      },
      edgeStates: {
        provenanceIneligible: true,
        ratificationPending: true,
        ratificationDeclined: true
      },
      reconciliation: {
        optimisticState: "Memory outcome submitted",
        authoritativeState: "Backend Statistics and Open Learner Model updated"
      }
    });
    expect(store.readLearningEvents().map((event) => event.type)).toEqual(
      expect.arrayContaining([
        "ConceptCreated",
        "RetrievalFacetProposed",
        "RetrievalFacetRatified",
        "PromptInstanceRendered",
        "EfficacyEvidenceRecorded",
        "CalibrationOutcomeRecorded",
        "MemoryOutcomeRecorded"
      ])
    );
    expect(
      store.getStudyContextStatistics({
        studyContextId: response.body.snapshot.studyContext.id,
        now: "2026-01-02T08:34:00.000Z"
      }).reviewVolume
    ).toBe(1);
  });
});
