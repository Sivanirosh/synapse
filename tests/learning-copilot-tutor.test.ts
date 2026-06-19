import { describe, expect, it } from "vitest";
import {
  LearningCopilotTutorError,
  createDeterministicModelGateway,
  createInMemoryLearningEvidenceStore,
  generateTeachBackQuestion,
  nextTutorTurn
} from "@synapse/adapters";
import { ModelGatewayError, type ModelGateway, type ModelGatewayRequest } from "@synapse/domain/model-gateway";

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

  it("generates a grounded Teach-back candid question from permitted source context", async () => {
    const { store, attempt, source } = createTeachBackAttempt();
    const requests: ModelGatewayRequest[] = [];
    const modelGateway: ModelGateway = {
      async run(request) {
        requests.push(request);
        const text = JSON.stringify({
          question: "Why does the likelihood change what you believed before?",
          answerWithheld: true
        });

        return {
          id: "teach-back-question-model-1",
          model: request.model,
          text,
          chunks: [
            { type: "text-delta", text },
            { type: "finish", finishReason: "stop" }
          ],
          finishReason: "stop"
        };
      }
    };

    const result = await generateTeachBackQuestion({
      store,
      modelGateway,
      attempt,
      learnerExplanation: "Bayes updates a prior belief after evidence arrives.",
      requestedAt: "2026-01-02T08:30:30.000Z"
    });

    expect(result).toEqual({
      question: "Why does the likelihood change what you believed before?",
      answerWithheld: true,
      fallback: false,
      modelResponseId: "teach-back-question-model-1",
      model: "local-learning-copilot-teach-back-question"
    });
    expect(JSON.parse(requests[0]!.messages.find((message) => message.role === "user")!.content)).toMatchObject({
      learnerExplanation: "Bayes updates a prior belief after evidence arrives.",
      sourceContext: [
        expect.objectContaining({
          sourceId: source.id,
          text: "Posterior is proportional to likelihood times prior."
        })
      ]
    });
  });

  it("falls back when Teach-back model output is invalid or unavailable", async () => {
    const { store, attempt } = createTeachBackAttempt();
    const invalid = await generateTeachBackQuestion({
      store,
      modelGateway: createDeterministicModelGateway({ text: "not json" }),
      attempt,
      learnerExplanation: "Bayes changes a belief after evidence.",
      requestedAt: "2026-01-02T08:30:30.000Z"
    });
    const unavailableGateway: ModelGateway = {
      async run() {
        throw new ModelGatewayError("model_unavailable", "Local model is offline");
      }
    };
    const unavailable = await generateTeachBackQuestion({
      store,
      modelGateway: unavailableGateway,
      attempt,
      learnerExplanation: "Bayes changes a belief after evidence.",
      requestedAt: "2026-01-02T08:30:30.000Z"
    });

    expect(invalid).toMatchObject({ fallback: true, fallbackReason: "invalid_model_output", answerWithheld: true });
    expect(unavailable).toMatchObject({ fallback: true, fallbackReason: "model_unavailable", answerWithheld: true });
  });

  it("rejects Teach-back model output that reveals the Answer Key and falls back safely", async () => {
    const { store, attempt } = createTeachBackAttempt();
    const modelGateway = createDeterministicModelGateway({
      text: JSON.stringify({
        question: "Posterior is proportional to likelihood times prior, so can you say that back?",
        answerWithheld: true
      })
    });

    const result = await generateTeachBackQuestion({
      store,
      modelGateway,
      attempt,
      learnerExplanation: "Bayes changes a belief after evidence.",
      requestedAt: "2026-01-02T08:30:30.000Z"
    });

    expect(result).toEqual({
      question: "Can you give a concrete example and explain why your explanation would still work there?",
      answerWithheld: true,
      fallback: true,
      fallbackReason: "direct_answer_rejected"
    });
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

function createTeachBackAttempt() {
  const store = createInMemoryLearningEvidenceStore();
  const context = store.createStudyContext({
    name: "Bayes revision",
    mode: "personal",
    studyLanguage: "en"
  });
  const inbox = store.addSourceInboxEntry({
    studyContextId: context.id,
    title: "Bayes notes",
    body: "Posterior is proportional to likelihood times prior.",
    contentType: "text/markdown"
  });
  const normalized = store.normalizeSourceInboxEntry({ sourceInboxEntryId: inbox.id }).source;
  if (!normalized) throw new Error("Fixture source failed to normalize");
  store.promoteSourceToAuthority({ sourceId: normalized.id });
  const concept = store.createConcept({
    studyContextId: context.id,
    seed: "Bayes theorem"
  });
  const candidate = store.proposeRetrievalFacet({
    conceptId: concept.id,
    expectedRecall: "Posterior is proportional to likelihood times prior.",
    answerKey: {
      expected: "Posterior is proportional to likelihood times prior.",
      acceptedVariants: ["Posterior equals likelihood times prior up to normalization."],
      sourceAnchorIds: [normalized.id]
    },
    promptFormatPolicy: {
      primary: "recall",
      alternates: []
    },
    sourceAnchorIds: [normalized.id]
  });
  const facet = store.ratifyRetrievalFacet({
    candidateId: candidate.id,
    ratifiedAt
  });
  const { attempt } = store.startTeachBackAttempt({
    retrievalFacetId: facet.id,
    startedAt: ratifiedAt
  });

  return { store, context, source: normalized, facet, attempt };
}
