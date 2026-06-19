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

  it("returns stable 422 errors for empty input and attempts past the Teach-back turn cap", async () => {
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
    await postJson(api, `/api/teach-back/attempts/${started.attempt.id}/explanation`, {
      explanation: "The prior changes because evidence points to one outcome."
    });
    await postJson(api, `/api/teach-back/attempts/${started.attempt.id}/explanation`, {
      explanation: "A positive test result changes a disease prior."
    });
    const overCap = await postJsonRaw(api, `/api/teach-back/attempts/${started.attempt.id}/explanation`, {
      explanation: "One more answer should wait for summary mode."
    });

    expect(overCap.status).toBe(422);
    expect(await overCap.json()).toMatchObject({
      error: {
        code: "invalid_teach_back_request",
        issues: [expect.objectContaining({ field: "attemptId", code: "turn_cap_reached" })]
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

  it("supports a capped multi-turn Teach-back loop re-anchored to prior turns", async () => {
    const requests: ModelGatewayRequest[] = [];
    const modelGateway: ModelGateway = {
      async run(request) {
        requests.push(request);
        const text = JSON.stringify({
          question: `Question ${requests.length}?`,
          answerWithheld: true
        });

        return {
          id: `teach-back-model-question-${requests.length}`,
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

    const first = await postJson<{
      readonly attempt: { readonly status: string; readonly turns: readonly { readonly role: string; readonly text: string }[] };
      readonly assistantQuestion: { readonly text: string };
    }>(api, `/api/teach-back/attempts/${started.attempt.id}/explanation`, {
      explanation: "Bayes updates a prior after evidence."
    });
    const second = await postJson<typeof first>(api, `/api/teach-back/attempts/${started.attempt.id}/explanation`, {
      explanation: "The prior changes because evidence supports some outcomes more than others."
    });
    const third = await postJson<typeof first>(api, `/api/teach-back/attempts/${started.attempt.id}/explanation`, {
      explanation: "For a medical test, a positive result changes the prior chance of disease."
    });

    expect(first.assistantQuestion.text).toBe("Question 1?");
    expect(second.assistantQuestion.text).toBe("Question 2?");
    expect(third.assistantQuestion.text).toBe("Question 3?");
    expect(third.attempt.status).toBe("turn_cap_reached");
    expect(third.attempt.turns.map((turn) => turn.role)).toEqual([
      "learner",
      "assistant",
      "learner",
      "assistant",
      "learner",
      "assistant"
    ]);
    expect(requests).toHaveLength(3);
    const secondPayload = JSON.parse(requests[1]!.messages.find((message) => message.role === "user")!.content);
    expect(secondPayload).toMatchObject({
      learnerExplanation: "The prior changes because evidence supports some outcomes more than others.",
      turnHistory: [
        expect.objectContaining({ role: "learner", text: "Bayes updates a prior after evidence." }),
        expect.objectContaining({ role: "assistant", text: "Question 1?" })
      ]
    });
  });

  it("completes a Teach-back attempt with a grounded advisory summary without scheduling", async () => {
    const requests: ModelGatewayRequest[] = [];
    const modelGateway: ModelGateway = {
      async run(request) {
        requests.push(request);
        if (request.model.includes("teach-back-summary")) {
          const text = JSON.stringify({
            explainedWell: ["You explained that evidence changes a prior belief."],
            missingPieces: ["Name the posterior-likelihood-prior relation."],
            misconceptionTags: ["normalizer-omitted"],
            sourceAnchorIds: [],
            suggestedMemoryOutcome: "Hard",
            summaryText: "Good update intuition. Missing: posterior is proportional to likelihood times prior. Suggested Memory outcome is advisory only."
          });
          return {
            id: "teach-back-summary-1",
            model: request.model,
            text,
            chunks: [
              { type: "text-delta", text },
              { type: "finish", finishReason: "stop" }
            ],
            finishReason: "stop"
          };
        }

        const text = JSON.stringify({ question: "What changed after evidence?", answerWithheld: true });
        return {
          id: `teach-back-question-${requests.length}`,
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
    const beforeFacet = api.store.listScheduledRetrievalFacets(seeded.deckId)[0];
    const started = await postJson<{ readonly attempt: { readonly id: string } }>(
      api,
      `/api/review-cards/${seeded.reviewCardId}/teach-back/attempts`,
      {}
    );
    await postJson(api, `/api/teach-back/attempts/${started.attempt.id}/explanation`, {
      explanation: "Bayes updates a prior after evidence."
    });

    const completed = await postJson<{
      readonly attempt: { readonly status: string; readonly summary?: { readonly suggestedMemoryOutcome?: string } };
      readonly summary: { readonly explainedWell: readonly string[]; readonly missingPieces: readonly string[]; readonly misconceptionTags: readonly string[]; readonly suggestedMemoryOutcome?: string; readonly summaryText: string };
    }>(api, `/api/teach-back/attempts/${started.attempt.id}/summary`, {});

    expect(completed.attempt.status).toBe("completed");
    expect(completed.summary).toMatchObject({
      explainedWell: ["You explained that evidence changes a prior belief."],
      missingPieces: ["Name the posterior-likelihood-prior relation."],
      misconceptionTags: ["normalizer-omitted"],
      suggestedMemoryOutcome: "Hard"
    });
    expect(completed.summary.summaryText).toContain("advisory only");
    expect(completed.attempt.summary?.suggestedMemoryOutcome).toBe("Hard");
    expect(api.store.listScheduledRetrievalFacets(seeded.deckId)[0]?.schedulerState).toEqual(beforeFacet?.schedulerState);
    const events = api.store.readLearningEvents({ studyContextId: seeded.deckId });
    expect(events.map((event) => event.type)).toEqual(expect.arrayContaining(["TeachBackAttemptCompleted", "EfficacyEvidenceRecorded"]));
    expect(events.some((event) => event.type === "MemoryOutcomeRecorded" || event.type === "ReviewEventRecorded")).toBe(false);
    expect(api.store.getOpenLearnerModel({ studyContextId: seeded.deckId, now: "2026-05-31T12:00:00.000Z" }).concepts[0]?.efficacyEvidenceCounts.candid_question).toBe(1);
  });

  it("projects recurring Teach-back gaps with evidence sources without scheduling", async () => {
    let responseId = 0;
    const modelGateway: ModelGateway = {
      async run(request) {
        responseId += 1;
        if (request.model.includes("teach-back-summary")) {
          const text = JSON.stringify({
            explainedWell: ["You explained evidence updates a prior."],
            missingPieces: ["Posterior is proportional to likelihood times prior."],
            misconceptionTags: ["posterior-relation-missing"],
            sourceAnchorIds: [],
            suggestedMemoryOutcome: "Hard",
            summaryText: "The same grounded relation is still missing. Suggested outcome is advisory only."
          });
          return {
            id: `summary-${responseId}`,
            model: request.model,
            text,
            chunks: [
              { type: "text-delta", text },
              { type: "finish", finishReason: "stop" }
            ],
            finishReason: "stop"
          };
        }
        const text = JSON.stringify({ question: "What changed after evidence?", answerWithheld: true });
        return {
          id: `question-${responseId}`,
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
    const beforeScheduledCount = api.store.listScheduledRetrievalFacets(seeded.deckId).length;

    for (const explanation of ["Bayes updates a prior.", "Evidence changes prior belief."]) {
      const started = await postJson<{ readonly attempt: { readonly id: string } }>(
        api,
        `/api/review-cards/${seeded.reviewCardId}/teach-back/attempts`,
        {}
      );
      await postJson(api, `/api/teach-back/attempts/${started.attempt.id}/explanation`, { explanation });
      await postJson(api, `/api/teach-back/attempts/${started.attempt.id}/summary`, {});
    }

    const completedEventIds = api.store.readLearningEvents({ studyContextId: seeded.deckId })
      .filter((event) => event.type === "TeachBackAttemptCompleted")
      .map((event) => event.id);
    const rebuilt = api.store.rebuildStatistics({ studyContextId: seeded.deckId, now: "2026-05-31T12:00:00.000Z" });

    expect(completedEventIds).toHaveLength(2);
    expect(rebuilt.teachBackGaps).toEqual([
      expect.objectContaining({
        retrievalFacetId: seeded.reviewCardId,
        conceptId: seeded.conceptId,
        conceptLabel: "Bayes theorem",
        gap: "Posterior is proportional to likelihood times prior.",
        misconceptionTags: ["posterior-relation-missing"],
        count: 2,
        evidenceEventIds: completedEventIds
      })
    ]);
    expect(api.store.listScheduledRetrievalFacets(seeded.deckId)).toHaveLength(beforeScheduledCount);
  });

  it("proposes a ratifiable candidate from a Teach-back gap without scheduling it", async () => {
    const modelGateway: ModelGateway = {
      async run(request) {
        if (request.model.includes("teach-back-summary")) {
          const text = JSON.stringify({
            explainedWell: ["You explained that evidence changes a prior belief."],
            missingPieces: ["Posterior is proportional to likelihood times prior."],
            misconceptionTags: ["posterior-relation-missing"],
            sourceAnchorIds: [],
            suggestedMemoryOutcome: "Hard",
            summaryText: "The gap is the exact posterior-likelihood-prior relation. Suggested outcome is advisory only."
          });
          return {
            id: "teach-back-summary-gap",
            model: request.model,
            text,
            chunks: [
              { type: "text-delta", text },
              { type: "finish", finishReason: "stop" }
            ],
            finishReason: "stop"
          };
        }
        const text = JSON.stringify({ question: "What changed after evidence?", answerWithheld: true });
        return {
          id: "question",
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
    await postJson(api, `/api/teach-back/attempts/${started.attempt.id}/explanation`, {
      explanation: "Bayes updates a prior after evidence."
    });
    await postJson(api, `/api/teach-back/attempts/${started.attempt.id}/summary`, {});
    const beforeScheduledCount = api.store.listScheduledRetrievalFacets(seeded.deckId).length;

    const proposed = await postJson<{
      readonly candidate: { readonly id: string; readonly expectedRecall: string; readonly answerKey?: { readonly expected: string }; readonly status: string };
      readonly reason: string;
      readonly readyForRatification: boolean;
    }>(api, `/api/teach-back/attempts/${started.attempt.id}/gap-candidate`, {});

    expect(proposed).toMatchObject({
      candidate: {
        expectedRecall: "Posterior is proportional to likelihood times prior.",
        answerKey: { expected: "Posterior is proportional to likelihood times prior." },
        status: "candidate"
      },
      reason: "gap found during Teach-back",
      readyForRatification: true
    });
    expect(api.store.listScheduledRetrievalFacets(seeded.deckId)).toHaveLength(beforeScheduledCount);
    expect(api.store.readLearningEvents({ aggregateId: started.attempt.id })).toEqual(expect.arrayContaining([
      expect.objectContaining({
        type: "TeachBackGapCandidateProposed",
        payload: expect.objectContaining({
          candidateId: proposed.candidate.id,
          reason: "gap found during Teach-back",
          readyForRatification: true
        })
      })
    ]));
  });

  it("rejects invalid Teach-back summaries before persistence", async () => {
    const modelGateway: ModelGateway = {
      async run(request) {
        if (request.model.includes("teach-back-summary")) {
          const text = JSON.stringify({
            explainedWell: [],
            missingPieces: ["Missing grounded relation."],
            misconceptionTags: [],
            sourceAnchorIds: [],
            suggestedMemoryOutcome: "Good",
            summaryText: ""
          });
          return {
            id: "invalid-summary",
            model: request.model,
            text,
            chunks: [
              { type: "text-delta", text },
              { type: "finish", finishReason: "stop" }
            ],
            finishReason: "stop"
          };
        }
        const text = JSON.stringify({ question: "What changed after evidence?", answerWithheld: true });
        return {
          id: "question",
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
    await postJson(api, `/api/teach-back/attempts/${started.attempt.id}/explanation`, {
      explanation: "Bayes updates a prior after evidence."
    });

    const response = await postJsonRaw(api, `/api/teach-back/attempts/${started.attempt.id}/summary`, {});

    expect(response.status).toBe(422);
    expect(await response.json()).toMatchObject({
      error: { code: "invalid_teach_back_request" }
    });
    expect(api.store.getTeachBackAttempt(started.attempt.id)?.summary).toBeUndefined();
    expect(api.store.readLearningEvents({ studyContextId: seeded.deckId }).some((event) => event.type === "TeachBackAttemptCompleted")).toBe(false);
  });

  it("returns the latest Teach-back attempt for a Review Card after multiple turns", async () => {
    const api = createTestApi();
    const seeded = seedReviewCard(api);
    const started = await postJson<{ readonly attempt: { readonly id: string } }>(
      api,
      `/api/review-cards/${seeded.reviewCardId}/teach-back/attempts`,
      {}
    );
    await postJson(api, `/api/teach-back/attempts/${started.attempt.id}/explanation`, {
      explanation: "Bayes updates a prior after evidence."
    });
    await postJson(api, `/api/teach-back/attempts/${started.attempt.id}/explanation`, {
      explanation: "Evidence changes how plausible the prior is."
    });

    const latest = await getJson<{
      readonly attempt?: {
        readonly id: string;
        readonly retrievalFacetId: string;
        readonly turns: readonly unknown[];
      };
    }>(api, `/api/review-cards/${seeded.reviewCardId}/teach-back/attempts/latest`);

    expect(latest.attempt).toMatchObject({
      id: started.attempt.id,
      retrievalFacetId: seeded.reviewCardId,
      turns: expect.arrayContaining([
        expect.objectContaining({ role: "learner", text: "Bayes updates a prior after evidence." }),
        expect.objectContaining({ role: "assistant" }),
        expect.objectContaining({ role: "learner", text: "Evidence changes how plausible the prior is." })
      ])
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
    reviewCardId: facet.id,
    conceptId: concept.id
  };
}

async function getJson<T>(api: ReturnType<typeof createSynapseLocalApi>, path: string): Promise<T> {
  const response = await api.handle(new Request(`http://127.0.0.1${path}`));
  expect(response.status).toBeLessThan(300);
  return await response.json() as T;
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
