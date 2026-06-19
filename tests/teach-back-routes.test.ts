import { describe, expect, it } from "vitest";
import { createSynapseLocalApi } from "../packages/server/src/local-api.ts";
import { ModelGatewayError, type ModelGateway, type ModelGatewayRequest } from "@synapse/domain/model-gateway";

describe("Teach-back routes", () => {
  it("returns a stable 404 when starting from an unknown Review Card", async () => {
    const api = createTestApi();

    const response = await postJsonRaw(api, "/api/review-cards/missing_card/teach-back/attempts", {});
    const body = await response.json();

    expect(response.status).toBe(404);
    expect(body).toMatchObject({
      error: {
        code: "teach_back_not_found",
        issues: [expect.objectContaining({ field: "retrievalFacetId", code: "not_found" })]
      }
    });
  });

  it("returns a stable 404 when submitting to an unknown Teach-back attempt", async () => {
    const api = createTestApi();

    const response = await postJsonRaw(api, "/api/teach-back/attempts/missing_attempt/explanation", {
      explanation: "I can explain it."
    });
    const body = await response.json();

    expect(response.status).toBe(404);
    expect(body).toMatchObject({
      error: {
        code: "teach_back_not_found",
        issues: [expect.objectContaining({ field: "attemptId", code: "not_found" })]
      }
    });
  });

  it("returns stable 422 errors for empty or duplicate Teach-back explanations", async () => {
    const api = createTestApi();
    const seeded = seedReviewCard(api);
    const started = await postJson<{ readonly attempt: { readonly id: string } }>(
      api,
      `/api/review-cards/${seeded.reviewCardId}/teach-back/attempts`,
      {}
    );

    const empty = await postJsonRaw(api, `/api/teach-back/attempts/${started.attempt.id}/explanation`, {
      explanation: "   "
    });
    expect(empty.status).toBe(422);
    expect(await empty.json()).toMatchObject({
      error: {
        code: "invalid_teach_back_request",
        issues: [expect.objectContaining({ field: "explanation", code: "required" })]
      }
    });

    await postJson(api, `/api/teach-back/attempts/${started.attempt.id}/explanation`, {
      explanation: "Bayes updates what I believed before after seeing evidence."
    });
    const duplicate = await postJsonRaw(api, `/api/teach-back/attempts/${started.attempt.id}/explanation`, {
      explanation: "A second explanation should not replace the first."
    });

    expect(duplicate.status).toBe(422);
    expect(await duplicate.json()).toMatchObject({
      error: {
        code: "invalid_teach_back_request",
        issues: [expect.objectContaining({ field: "attemptId", code: "already_answered" })]
      }
    });
  });

  it("persists a Learning Copilot generated Teach-back question and Efficacy metadata", async () => {
    const requests: ModelGatewayRequest[] = [];
    const modelGateway: ModelGateway = {
      async run(request) {
        requests.push(request);
        const text = JSON.stringify({
          question: "What changed when the new evidence arrived?",
          answerWithheld: true
        });

        return {
          id: "teach-back-model-question-1",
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
    const api = createTestApi({ modelGateway });
    const seeded = seedReviewCard(api);
    const started = await postJson<{ readonly attempt: { readonly id: string } }>(
      api,
      `/api/review-cards/${seeded.reviewCardId}/teach-back/attempts`,
      {}
    );

    const submitted = await postJson<{
      readonly assistantQuestion: { readonly text: string };
    }>(api, `/api/teach-back/attempts/${started.attempt.id}/explanation`, {
      explanation: "Bayes updates what I believed before after seeing evidence."
    });

    expect(submitted.assistantQuestion.text).toBe("What changed when the new evidence arrived?");
    expect(requests).toHaveLength(1);
    expect(requests[0]).toMatchObject({
      model: "local-learning-copilot-teach-back-question",
      responseFormat: "json"
    });
    const efficacy = api.store.readLearningEvents({ studyContextId: seeded.deckId })
      .find((event) => event.type === "EfficacyEvidenceRecorded");
    expect(efficacy?.payload).toMatchObject({
      workflow: "teach-back",
      move: "candid_question",
      answerWithheld: true,
      questionAsked: true,
      fallback: false,
      modelResponseId: "teach-back-model-question-1",
      model: "local-learning-copilot-teach-back-question"
    });
  });

  it("keeps Teach-back submission successful with safe fallback when the model is unavailable", async () => {
    const modelGateway: ModelGateway = {
      async run() {
        throw new ModelGatewayError("model_unavailable", "Local model is offline");
      }
    };
    const api = createTestApi({ modelGateway });
    const seeded = seedReviewCard(api);
    const started = await postJson<{ readonly attempt: { readonly id: string } }>(
      api,
      `/api/review-cards/${seeded.reviewCardId}/teach-back/attempts`,
      {}
    );

    const submitted = await postJson<{
      readonly assistantQuestion: { readonly text: string };
    }>(api, `/api/teach-back/attempts/${started.attempt.id}/explanation`, {
      explanation: "Bayes updates what I believed before after seeing evidence."
    });

    expect(submitted.assistantQuestion.text).toBe("Can you give a concrete example and explain why your explanation would still work there?");
    const efficacy = api.store.readLearningEvents({ studyContextId: seeded.deckId })
      .find((event) => event.type === "EfficacyEvidenceRecorded");
    expect(efficacy?.payload).toMatchObject({
      workflow: "teach-back",
      move: "candid_question",
      answerWithheld: true,
      questionAsked: true,
      fallback: true,
      fallbackReason: "model_unavailable"
    });
  });

  it("starts a deterministic Teach-back attempt from a Review Card and records explanation-first evidence", async () => {
    const api = createTestApi();
    const seeded = seedReviewCard(api);
    const beforeFacet = api.store.listScheduledRetrievalFacets(seeded.deckId)[0];
    expect(beforeFacet).toBeDefined();

    const started = await postJson<{
      readonly attempt: {
        readonly id: string;
        readonly studyContextId: string;
        readonly retrievalFacetId: string;
        readonly status: string;
        readonly prompt: string;
        readonly turns: readonly unknown[];
      };
    }>(api, `/api/review-cards/${seeded.reviewCardId}/teach-back/attempts`, {});

    expect(started.attempt).toMatchObject({
      studyContextId: seeded.deckId,
      retrievalFacetId: seeded.reviewCardId,
      status: "awaiting_explanation",
      prompt: "Explain this Review Card to a curious beginner. I will ask one question if anything is unclear.",
      turns: []
    });

    const submitted = await postJson<{
      readonly attempt: {
        readonly id: string;
        readonly status: string;
        readonly turns: readonly {
          readonly role: string;
          readonly kind: string;
          readonly text: string;
        }[];
      };
      readonly assistantQuestion: {
        readonly role: string;
        readonly kind: string;
        readonly text: string;
      };
    }>(api, `/api/teach-back/attempts/${started.attempt.id}/explanation`, {
      explanation: "Bayes updates what I believed before after seeing evidence."
    });

    expect(submitted.attempt.status).toBe("question_asked");
    expect(submitted.attempt.turns).toEqual([
      expect.objectContaining({
        role: "learner",
        kind: "explanation",
        text: "Bayes updates what I believed before after seeing evidence."
      }),
      expect.objectContaining({
        role: "assistant",
        kind: "candid_question",
        text: expect.stringContaining("Can you")
      })
    ]);
    expect(submitted.assistantQuestion.text).not.toContain("Posterior is proportional to likelihood times prior");

    const events = api.store.readLearningEvents({ studyContextId: seeded.deckId });
    expect(events.map((event) => event.type)).toEqual(expect.arrayContaining([
      "TeachBackAttemptStarted",
      "TeachBackExplanationSubmitted",
      "TeachBackQuestionAsked",
      "EfficacyEvidenceRecorded"
    ]));
    expect(events.some((event) => event.type === "MemoryOutcomeRecorded")).toBe(false);
    expect(events.some((event) => event.type === "ReviewEventRecorded")).toBe(false);

    const afterFacet = api.store.listScheduledRetrievalFacets(seeded.deckId)[0];
    expect(afterFacet?.schedulerState).toEqual(beforeFacet?.schedulerState);
  });
});

function createTestApi(options: { readonly modelGateway?: ModelGateway } = {}): ReturnType<typeof createSynapseLocalApi> {
  return createSynapseLocalApi({
    databasePath: ":memory:",
    seedDemoData: false,
    env: { SYNAPSE_MODEL_RUNTIME: "deterministic" },
    now: "2026-05-31T12:00:00.000Z",
    ...(options.modelGateway ? { modelGateway: options.modelGateway } : {})
  });
}

function seedReviewCard(api: ReturnType<typeof createSynapseLocalApi>) {
  const deck = api.store.createStudyContextDeck({
    name: "Bayes revision",
    studyLanguage: "en"
  });
  const inbox = api.store.addSourceInboxEntry({
    studyContextId: deck.id,
    title: "Bayes notes",
    body: "Posterior is proportional to likelihood times prior.",
    contentType: "text/markdown"
  });
  const normalized = api.store.normalizeSourceInboxEntry({ sourceInboxEntryId: inbox.id }).source;
  if (!normalized) throw new Error("Fixture source failed to normalize");
  api.store.promoteSourceToAuthority({ sourceId: normalized.id });
  const concept = api.store.createConcept({
    studyContextId: deck.id,
    seed: "Bayes theorem"
  });
  const candidate = api.store.proposeRetrievalFacet({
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
  const facet = api.store.ratifyRetrievalFacet({
    candidateId: candidate.id,
    ratifiedAt: "2026-05-31T12:00:00.000Z"
  });

  return {
    deckId: deck.id,
    reviewCardId: facet.id
  };
}

async function postJson<T>(api: ReturnType<typeof createSynapseLocalApi>, path: string, body: unknown): Promise<T> {
  const response = await postJsonRaw(api, path, body);
  expect(response.status).toBeLessThan(300);
  return await response.json() as T;
}

async function postJsonRaw(api: ReturnType<typeof createSynapseLocalApi>, path: string, body: unknown): Promise<Response> {
  return await api.handle(new Request(`http://127.0.0.1${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body)
  }));
}
