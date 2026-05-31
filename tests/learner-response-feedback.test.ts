import { describe, expect, it } from "vitest";
import {
  FeedbackJobError,
  ReviewSessionError,
  createDeterministicModelGateway,
  createInMemoryLearningEvidenceStore,
  runFeedbackJob
} from "@synapse/adapters";
import { ModelGatewayError, type ModelGateway } from "@synapse/domain/model-gateway";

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
    answerKey: {
      expected: "Posterior is proportional to likelihood times prior.",
      acceptedVariants: ["Posterior equals likelihood times prior, up to normalization."]
    },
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

  return { store, context, facet, session };
}

function unavailableGateway(): ModelGateway {
  return {
    async run() {
      throw new ModelGatewayError("local model unavailable");
    }
  };
}

describe("Learner Response and Feedback job", () => {
  it("records a written Learner Response and computes deterministic feedback without touching Scheduler", () => {
    const { store, context, session } = createActivePrompt();
    const beforeState = store.listScheduledRetrievalFacets(context.id)[0]!.schedulerState;

    const result = store.submitLearnerResponse({
      sessionId: session.session.id,
      promptInstanceId: session.promptInstance.id,
      response: {
        kind: "text",
        text: "Posterior equals likelihood times prior, up to normalization."
      },
      submittedAt: "2026-01-02T08:30:10.000Z"
    });

    expect(result).toMatchObject({
      learnerResponse: {
        sessionId: session.session.id,
        promptInstanceId: session.promptInstance.id,
        retrievalFacetId: session.session.retrievalFacetId,
        payload: {
          kind: "text",
          text: "Posterior equals likelihood times prior, up to normalization."
        }
      },
      deterministicFeedback: {
        kind: "accepted_answer_match",
        correctness: "correct",
        suggestedMemoryOutcome: "Good"
      }
    });
    expect(store.listScheduledRetrievalFacets(context.id)[0]!.schedulerState).toEqual(beforeState);
    expect(store.readLearningEvents().map((event) => event.type)).toContain("LearnerResponseRecorded");
  });

  it("keeps manual Memory rating available when the local model is unavailable", async () => {
    const { store, context, session } = createActivePrompt();
    const response = store.submitLearnerResponse({
      sessionId: session.session.id,
      promptInstanceId: session.promptInstance.id,
      response: {
        kind: "text",
        text: "It uses likelihood and prior but I forgot the evidence term."
      },
      submittedAt: "2026-01-02T08:30:10.000Z"
    });
    const job = store.startFeedbackJob({
      sessionId: session.session.id,
      learnerResponseId: response.learnerResponse.id,
      requestedAt: "2026-01-02T08:30:11.000Z"
    });

    const failed = await runFeedbackJob({
      store,
      modelGateway: unavailableGateway(),
      jobId: job.id,
      model: "local-feedback-judge",
      requestedAt: "2026-01-02T08:30:12.000Z"
    });

    expect(failed).toMatchObject({
      status: "failed",
      errorCode: "feedback_model_unavailable"
    });

    const memory = store.submitMemoryOutcome({
      sessionId: session.session.id,
      promptInstanceId: session.promptInstance.id,
      rating: "Good",
      reviewedAt: "2026-01-02T08:30:20.000Z"
    });

    expect(memory.nextSchedulerState).toMatchObject({
      reps: 1,
      rating: "Good"
    });
    expect(store.getFeedbackJob(job.id)).toMatchObject({
      status: "failed",
      errorCode: "feedback_model_unavailable"
    });
  });

  it("fails the Feedback job instead of leaving it pending when the local model throws unexpectedly", async () => {
    const { store, session } = createActivePrompt();
    const response = store.submitLearnerResponse({
      sessionId: session.session.id,
      promptInstanceId: session.promptInstance.id,
      response: {
        kind: "text",
        text: "It is likelihood times prior."
      },
      submittedAt: "2026-01-02T08:30:10.000Z"
    });
    const job = store.startFeedbackJob({
      sessionId: session.session.id,
      learnerResponseId: response.learnerResponse.id,
      requestedAt: "2026-01-02T08:30:11.000Z"
    });
    let requestedTimeoutMs: number | undefined;
    let requestedSchemaName: string | undefined;
    const gateway: ModelGateway = {
      async run(request) {
        requestedTimeoutMs = request.timeoutMs;
        requestedSchemaName = request.responseJsonName;
        throw new Error("AI SDK request timed out");
      }
    };

    const failed = await runFeedbackJob({
      store,
      modelGateway: gateway,
      jobId: job.id,
      model: "local-feedback-judge",
      requestedAt: "2026-01-02T08:30:12.000Z",
      timeoutMs: 5_000
    });

    expect(requestedTimeoutMs).toBe(5_000);
    expect(requestedSchemaName).toBe("FeedbackVerdict");
    expect(failed).toMatchObject({
      status: "failed",
      errorCode: "feedback_model_unavailable",
      errorMessage: "AI SDK request timed out"
    });
    expect(store.getFeedbackJob(job.id)).toMatchObject({
      status: "failed",
      errorCode: "feedback_model_unavailable"
    });
  });

  it("records a validated Feedback Verdict as Learning evidence without changing Scheduler state", async () => {
    const { store, context, session } = createActivePrompt();
    const beforeState = store.listScheduledRetrievalFacets(context.id)[0]!.schedulerState;
    const response = store.submitLearnerResponse({
      sessionId: session.session.id,
      promptInstanceId: session.promptInstance.id,
      response: {
        kind: "text",
        text: "Posterior is likelihood times prior."
      },
      submittedAt: "2026-01-02T08:30:10.000Z"
    });
    const job = store.startFeedbackJob({
      sessionId: session.session.id,
      learnerResponseId: response.learnerResponse.id,
      requestedAt: "2026-01-02T08:30:11.000Z"
    });
    const modelGateway = createDeterministicModelGateway({
      id: "model_feedback_1",
      model: "local-feedback-judge",
      text: JSON.stringify({
        correctness: "partial",
        missingPieces: ["Name the evidence/normalizer when writing the full Bayes rule."],
        misconceptionTags: ["normalization-omitted"],
        sourceAnchorIds: [],
        suggestedMemoryOutcome: "Hard",
        feedbackText: "Good core relation, but the full formula still needs the evidence term."
      })
    });

    const completed = await runFeedbackJob({
      store,
      modelGateway,
      jobId: job.id,
      model: "local-feedback-judge",
      requestedAt: "2026-01-02T08:30:12.000Z"
    });

    expect(completed).toMatchObject({
      status: "completed",
      verdictId: expect.any(String)
    });
    expect(store.listScheduledRetrievalFacets(context.id)[0]!.schedulerState).toEqual(beforeState);
    expect(store.readLearningEvents().filter((event) => event.type === "FeedbackVerdictRecorded")).toEqual([
      expect.objectContaining({
        aggregateId: completed.verdictId,
        payload: expect.objectContaining({
          correctness: "partial",
          suggestedMemoryOutcome: "Hard",
          rawModelOutputStored: false
        })
      })
    ]);
  });

  it("uses the task-shaped Feedback Verdict operation instead of requiring legacy raw run callers", async () => {
    const { store, session } = createActivePrompt();
    const response = store.submitLearnerResponse({
      sessionId: session.session.id,
      promptInstanceId: session.promptInstance.id,
      response: {
        kind: "text",
        text: "Posterior is proportional to likelihood times prior."
      },
      submittedAt: "2026-01-02T08:30:10.000Z"
    });
    const job = store.startFeedbackJob({
      sessionId: session.session.id,
      learnerResponseId: response.learnerResponse.id,
      requestedAt: "2026-01-02T08:30:11.000Z"
    });
    let taskCalled = false;
    const modelGateway: ModelGateway = {
      async run() {
        throw new Error("legacy run should not be used for Feedback Verdict generation");
      },
      async generateFeedbackVerdict(input) {
        taskCalled = true;
        expect(input.promptInstance).toMatchObject({ id: session.promptInstance.id });
        return {
          id: "task_feedback_1",
          model: "task-shaped-feedback",
          value: {
            correctness: "correct",
            missingPieces: [],
            misconceptionTags: [],
            sourceAnchorIds: [],
            suggestedMemoryOutcome: "Good",
            feedbackText: "Correct."
          },
          text: "{}",
          chunks: [{ type: "finish", finishReason: "stop" }],
          finishReason: "stop"
        };
      }
    };

    const completed = await runFeedbackJob({
      store,
      modelGateway,
      jobId: job.id,
      requestedAt: "2026-01-02T08:30:12.000Z"
    });

    expect(taskCalled).toBe(true);
    expect(completed).toMatchObject({
      status: "completed",
      verdictId: expect.any(String)
    });
  });

  it("rejects invalid Feedback Verdict output before it becomes canonical evidence", async () => {
    const { store, session } = createActivePrompt();
    const response = store.submitLearnerResponse({
      sessionId: session.session.id,
      promptInstanceId: session.promptInstance.id,
      response: {
        kind: "text",
        text: "I do not know."
      },
      submittedAt: "2026-01-02T08:30:10.000Z"
    });
    const job = store.startFeedbackJob({
      sessionId: session.session.id,
      learnerResponseId: response.learnerResponse.id,
      requestedAt: "2026-01-02T08:30:11.000Z"
    });

    const failed = await runFeedbackJob({
      store,
      modelGateway: createDeterministicModelGateway({
        text: JSON.stringify({
          correctness: "perfect",
          feedbackText: ""
        })
      }),
      jobId: job.id,
      requestedAt: "2026-01-02T08:30:12.000Z"
    });

    expect(failed).toMatchObject({
      status: "failed",
      errorCode: "invalid_feedback_verdict"
    });
    expect(store.readLearningEvents().filter((event) => event.type === "FeedbackVerdictRecorded")).toEqual([]);
  });

  it("validates response shape per Prompt Instance and rejects duplicate responses", () => {
    const { store, session } = createActivePrompt();

    expect(() =>
      store.submitLearnerResponse({
        sessionId: session.session.id,
        promptInstanceId: session.promptInstance.id,
        response: {
          kind: "choice",
          selectedOptionId: "not-a-recall-response"
        },
        submittedAt: "2026-01-02T08:30:10.000Z"
      })
    ).toThrowError(expect.objectContaining({ name: "ReviewSessionError" }) as ReviewSessionError);

    store.submitLearnerResponse({
      sessionId: session.session.id,
      promptInstanceId: session.promptInstance.id,
      response: {
        kind: "text",
        text: "Posterior is proportional to likelihood times prior."
      },
      submittedAt: "2026-01-02T08:30:11.000Z"
    });

    expect(() =>
      store.submitLearnerResponse({
        sessionId: session.session.id,
        promptInstanceId: session.promptInstance.id,
        response: {
          kind: "text",
          text: "A second answer."
        },
        submittedAt: "2026-01-02T08:30:12.000Z"
      })
    ).toThrowError(
      expect.objectContaining({
        name: "ReviewSessionError",
        issues: [expect.objectContaining({ code: "duplicate_response" })]
      }) as ReviewSessionError
    );
  });
});
