import { describe, expect, it } from "vitest";
import { createDeterministicModelGateway, createInMemoryLearningEvidenceStore } from "@synapse/adapters";
import { createCopilotTutorTurnRoute } from "@synapse/server";

describe("Learning Copilot tutor route", () => {
  it("composes active Prompt Instance context into the Pedagogy loop", async () => {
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
      ratifiedAt: "2026-01-02T08:30:00.000Z"
    });
    const session = store.startReviewSession({
      studyContextId: context.id,
      now: "2026-01-02T08:30:00.000Z"
    });
    const modelGateway = createDeterministicModelGateway({
      text: JSON.stringify({
        move: "socratic_question",
        message: "Which part of the formula represents the prior?"
      })
    });

    const response = await createCopilotTutorTurnRoute({
      store,
      modelGateway,
      studyContextId: context.id,
      body: {
        sessionId: session.session.id,
        learnerRequest: "What is the answer?",
        requestedAt: "2026-01-02T08:30:30.000Z"
      }
    });

    expect(response.status).toBe(201);
    expect(response.body.result).toMatchObject({
      move: "socratic_question",
      message: "Which part of the formula represents the prior?"
    });
  });
});
