import { describe, expect, it } from "vitest";
import { createInMemoryLearningEvidenceStore } from "@synapse/adapters";
import {
  getFeedbackJobRoute,
  recordFeedbackVerdictRoute,
  startFeedbackJobRoute,
  submitLearnerResponseRoute
} from "@synapse/server";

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
  store.ratifyRetrievalFacet({
    candidateId: candidate.id,
    ratifiedAt
  });
  const session = store.startReviewSession({
    studyContextId: context.id,
    now: ratifiedAt
  });

  return { store, session };
}

describe("Feedback route contracts", () => {
  it("wraps Learner Response, Feedback job, and Feedback Verdict without owning review logic", () => {
    const { store, session } = createActivePrompt();

    const response = submitLearnerResponseRoute({
      store,
      sessionId: session.session.id,
      body: {
        promptInstanceId: session.promptInstance.id,
        response: {
          kind: "text",
          text: "Recall Bayes formula"
        },
        submittedAt: "2026-01-02T08:30:10.000Z"
      }
    });

    expect(response).toMatchObject({
      status: 201,
      body: {
        result: {
          deterministicFeedback: {
            correctness: "correct"
          }
        }
      }
    });

    const job = startFeedbackJobRoute({
      store,
      sessionId: session.session.id,
      body: {
        learnerResponseId: response.body.result.learnerResponse.id,
        requestedAt: "2026-01-02T08:30:11.000Z"
      }
    });

    expect(job).toMatchObject({
      status: 202,
      body: {
        feedbackJob: {
          status: "pending"
        }
      }
    });

    const completed = recordFeedbackVerdictRoute({
      store,
      jobId: job.body.feedbackJob.id,
      body: {
        verdict: {
          correctness: "correct",
          missingPieces: [],
          misconceptionTags: [],
          sourceAnchorIds: [],
          suggestedMemoryOutcome: "Good",
          feedbackText: "Matches the expected answer.",
          model: {
            responseId: "model_feedback_route",
            model: "local-feedback-judge"
          },
          createdAt: "2026-01-02T08:30:12.000Z"
        }
      }
    });

    expect(completed).toMatchObject({
      status: 200,
      body: {
        feedbackJob: {
          status: "completed",
          verdictId: expect.any(String)
        }
      }
    });
    expect(
      getFeedbackJobRoute({
        store,
        jobId: job.body.feedbackJob.id
      })
    ).toMatchObject({
      status: 200,
      body: {
        feedbackJob: {
          status: "completed"
        }
      }
    });
  });

  it("returns stable route errors for duplicate responses and invalid verdicts", () => {
    const { store, session } = createActivePrompt();
    const first = submitLearnerResponseRoute({
      store,
      sessionId: session.session.id,
      body: {
        promptInstanceId: session.promptInstance.id,
        response: {
          kind: "text",
          text: "Recall Bayes formula"
        },
        submittedAt: "2026-01-02T08:30:10.000Z"
      }
    });

    expect(
      submitLearnerResponseRoute({
        store,
        sessionId: session.session.id,
        body: {
          promptInstanceId: session.promptInstance.id,
          response: {
            kind: "text",
            text: "Second response"
          },
          submittedAt: "2026-01-02T08:30:11.000Z"
        }
      })
    ).toMatchObject({
      status: 409,
      body: {
        error: {
          code: "review_session_failed",
          issues: [expect.objectContaining({ code: "duplicate_response" })]
        }
      }
    });

    const job = startFeedbackJobRoute({
      store,
      sessionId: session.session.id,
      body: {
        learnerResponseId: first.body.result.learnerResponse.id,
        requestedAt: "2026-01-02T08:30:12.000Z"
      }
    });

    expect(
      recordFeedbackVerdictRoute({
        store,
        jobId: job.body.feedbackJob.id,
        body: {
          verdict: {
            correctness: "perfect",
            missingPieces: [],
            misconceptionTags: [],
            sourceAnchorIds: [],
            feedbackText: "",
            model: {
              responseId: "model_bad",
              model: "local-feedback-judge"
            }
          }
        }
      })
    ).toMatchObject({
      status: 409,
      body: {
        error: {
          code: "feedback_job_failed",
          issues: expect.arrayContaining([expect.objectContaining({ code: "invalid_feedback_verdict" })])
        }
      }
    });
  });
});
