import { describe, expect, it } from "vitest";
import {
  LearningCopilotTutorError,
  createDeterministicModelGateway,
  createInMemoryLearningEvidenceStore,
  nextTutorTurn
} from "@synapse/adapters";

const ratifiedAt = "2026-01-02T08:30:00.000Z";

function createActivePrompt() {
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

  return { store, context, facet, activePromptContext: store.getActivePromptContext(session.session.id) };
}

describe("Learning Copilot Pedagogy loop", () => {
  it("withholds the direct answer and records Efficacy evidence for a first help request", async () => {
    const { store, context, facet, activePromptContext } = createActivePrompt();
    const beforeState = store.listScheduledRetrievalFacets(context.id)[0]!.schedulerState;
    const modelGateway = createDeterministicModelGateway({
      text: JSON.stringify({
        move: "hint",
        message: "Focus on how the prior is updated by the likelihood."
      })
    });

    const turn = await nextTutorTurn({
      store,
      modelGateway,
      activePromptContext,
      learnerRequest: "Just tell me the answer.",
      requestedAt: "2026-01-02T08:30:30.000Z"
    });

    expect(turn).toMatchObject({
      move: "hint",
      message: "Focus on how the prior is updated by the likelihood.",
      studyContextId: context.id,
      retrievalFacetId: facet.id
    });
    expect(turn.move).not.toBe("answer_reveal");
    expect(store.listScheduledRetrievalFacets(context.id)[0]!.schedulerState).toEqual(beforeState);
    expect(store.readLearningEvents().map((event) => event.type)).toEqual([
      "ConceptCreated",
      "RetrievalFacetProposed",
      "RetrievalFacetRatified",
      "PromptInstanceRendered",
      "EfficacyEvidenceRecorded"
    ]);
  });

  it("contains invalid direct-answer model output without durable tutor evidence", async () => {
    const { store, activePromptContext } = createActivePrompt();
    const modelGateway = createDeterministicModelGateway({
      text: JSON.stringify({
        move: "answer_reveal",
        message: "Bayes formula is P(A|B)=P(B|A)P(A)/P(B)."
      })
    });

    await expect(
      nextTutorTurn({
        store,
        modelGateway,
        activePromptContext,
        learnerRequest: "Give me the answer.",
        requestedAt: "2026-01-02T08:30:30.000Z"
      })
    ).rejects.toThrow(LearningCopilotTutorError);
    expect(store.readLearningEvents().filter((event) => event.type === "EfficacyEvidenceRecorded")).toEqual([]);
  });
});
