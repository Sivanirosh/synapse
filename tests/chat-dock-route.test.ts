import { describe, expect, it } from "vitest";
import {
  createDeterministicAgentRuntime,
  createInMemoryLearningEvidenceStore,
  createModelBackedAgentRuntime,
  createStudyCommitToolRegistry
} from "@synapse/adapters";
import type { ModelGateway, ModelGatewayRequest } from "@synapse/domain/model-gateway";
import {
  openChatDockRoute,
  sendChatDockTurnRoute,
  startReviewFollowUpThreadRoute
} from "@synapse/server";

const ratifiedAt = "2026-01-02T08:30:00.000Z";

function createReviewWithVerdict() {
  const store = createInMemoryLearningEvidenceStore();
  const context = store.createStudyContext({
    name: "Bayes revision",
    mode: "personal",
    studyLanguage: "en"
  });
  const inboxEntry = store.addSourceInboxEntry({
    studyContextId: context.id,
    contentType: "text/plain",
    body: "Bayes theorem uses the evidence term as a normalizer."
  });
  const source = store.normalizeSourceInboxEntry({
    sourceInboxEntryId: inboxEntry.id
  }).source!;
  const concept = store.createConcept({
    studyContextId: context.id,
    seed: "Bayes theorem"
  });
  const candidate = store.proposeRetrievalFacet({
    conceptId: concept.id,
    answerKey: {
      expected: "Posterior is proportional to likelihood times prior."
    },
    sourceAnchorIds: [source.id]
  });
  store.ratifyRetrievalFacet({
    candidateId: candidate.id,
    ratifiedAt
  });
  const session = store.startReviewSession({
    studyContextId: context.id,
    now: ratifiedAt
  });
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
  const completed = store.recordFeedbackVerdict({
    jobId: job.id,
    verdict: {
      correctness: "partial",
      missingPieces: ["Mention normalization by evidence."],
      misconceptionTags: ["normalizer-omitted"],
      sourceAnchorIds: [source.id],
      suggestedMemoryOutcome: "Hard",
      feedbackText: "Good core relation, but the evidence normalizer is missing.",
      model: {
        responseId: "model-feedback-1",
        model: "local-feedback-judge"
      },
      createdAt: "2026-01-02T08:30:12.000Z"
    }
  });

  return { store, context, source, session, response, job: completed };
}

describe("Chat Dock routes", () => {
  it("opens context-only dock threads without review anchors", () => {
    const response = openChatDockRoute({
      studyContextId: "ctx-bayes",
      body: {
        scope: { mode: "context_only" },
        openedAt: "2026-01-02T08:30:00.000Z"
      }
    });

    expect(response).toMatchObject({
      status: 200,
      body: {
        thread: {
          mode: "context_only",
          studyContextId: "ctx-bayes"
        }
      }
    });
    expect(response.body.thread).not.toHaveProperty("anchor");
  });

  it("uses the local Model Gateway for chat dock grounded responses", async () => {
    const { store, context } = createReviewWithVerdict();
    const thread = openChatDockRoute({
      studyContextId: context.id,
      body: {
        scope: { mode: "context_only" },
        openedAt: "2026-01-02T08:30:13.000Z"
      }
    }).body.thread;
    const requests: ModelGatewayRequest[] = [];
    const modelGateway: ModelGateway = {
      async run(request) {
        requests.push(request);
        return {
          id: "model_chat_1",
          model: request.model,
          text: "Revise Bayes by first recalling the posterior, likelihood, and prior relation from the provided source.",
          chunks: [
            {
              type: "text-delta",
              text: "Revise Bayes by first recalling the posterior, likelihood, and prior relation from the provided source."
            },
            { type: "finish", finishReason: "stop" }
          ],
          finishReason: "stop"
        };
      }
    };

    const response = await sendChatDockTurnRoute({
      agentRuntime: createModelBackedAgentRuntime({
        store,
        modelGateway,
        model: "gemma4:e4b",
        now: () => "2026-01-02T08:30:14.000Z"
      }),
      toolRegistry: createStudyCommitToolRegistry(store),
      thread,
      body: {
        userTurn: "Can you help me revise this?",
        now: "2026-01-02T08:30:14.000Z"
      }
    });

    expect(requests).toHaveLength(1);
    expect(requests[0]).toMatchObject({
      model: "gemma4:e4b",
      responseFormat: "text",
      toolCallPolicy: "none"
    });
    const userPayload = JSON.parse(requests[0]!.messages.find((message) => message.role === "user")!.content);
    expect(userPayload).toMatchObject({
      workflowId: "study-context-chat",
      userTurn: "Can you help me revise this?",
      studyContext: {
        id: context.id,
        name: "Bayes revision"
      }
    });
    expect(userPayload.sources[0].text).toContain("Bayes theorem uses the evidence term");
    expect(response.body.events).toEqual([
      {
        kind: "grounded-response",
        text: "Revise Bayes by first recalling the posterior, likelihood, and prior relation from the provided source."
      }
    ]);
  });

  it("starts a review follow-up thread from a persisted Feedback Verdict anchor", () => {
    const { store, context, session, response, job } = createReviewWithVerdict();

    const started = startReviewFollowUpThreadRoute({
      store,
      studyContextId: context.id,
      body: {
        sessionId: session.session.id,
        feedbackVerdictId: job.verdictId!,
        openedAt: "2026-01-02T08:30:13.000Z"
      }
    });

    expect(started).toMatchObject({
      status: 201,
      body: {
        thread: {
          mode: "review_follow_up",
          studyContextId: context.id,
          anchor: {
            learnerResponse: {
              id: response.learnerResponse.id
            },
            feedbackVerdict: {
              id: job.verdictId,
              correctness: "partial"
            },
            promptInstance: {
              answerKey: {
                expected: "Posterior is proportional to likelihood times prior."
              }
            }
          }
        }
      }
    });
  });

  it("returns stable errors when the review follow-up anchor is missing", () => {
    const { store, context, session } = createReviewWithVerdict();

    expect(
      startReviewFollowUpThreadRoute({
        store,
        studyContextId: context.id,
        body: {
          sessionId: session.session.id,
          feedbackVerdictId: "missing-verdict",
          openedAt: "2026-01-02T08:30:13.000Z"
        }
      })
    ).toMatchObject({
      status: 409,
      body: {
        error: {
          code: "feedback_verdict_required"
        }
      }
    });
  });

  it("sends dock turns through Agent Runtime without committing Learning truth directly", async () => {
    const { store, context, source, session, job } = createReviewWithVerdict();
    const thread = startReviewFollowUpThreadRoute({
      store,
      studyContextId: context.id,
      body: {
        sessionId: session.session.id,
        feedbackVerdictId: job.verdictId!,
        openedAt: "2026-01-02T08:30:13.000Z"
      }
    }).body.thread;
    const beforeScheduled = store.listScheduledRetrievalFacets(context.id);

    const response = await sendChatDockTurnRoute({
      agentRuntime: createDeterministicAgentRuntime({
        startEvents: [
          { type: "output", text: "The missing normalizer should become a proposal, not a direct schedule change." },
          {
            type: "tool-request",
            toolCallId: "proposal_1",
            toolName: "retrievalFacet.propose",
            arguments: {
              conceptSeed: "Bayes normalizer",
              expectedRecall: "The evidence term P(E) normalizes the posterior.",
              answerKey: {
                expected: "The evidence term P(E) normalizes the posterior."
              },
              sourceAnchorIds: [source.id]
            }
          },
          {
            type: "approval-request",
            approval: {
              id: "approval_1",
              requiredFor: "ratification",
              toolCallId: "commit_1",
              toolName: "retrievalFacet.ratify",
              proposedAction: "Ratify the Bayes normalizer candidate",
              arguments: { candidateId: "pending-from-chat" }
            }
          }
        ]
      }),
      toolRegistry: createStudyCommitToolRegistry(store),
      thread,
      body: {
        userTurn: "Can you make this misconception into a card?",
        now: "2026-01-02T08:30:14.000Z"
      }
    });

    expect(response.body.events.map((event) => event.kind)).toEqual([
      "grounded-response",
      "proposal",
      "approval-request"
    ]);
    expect(store.listScheduledRetrievalFacets(context.id)).toEqual(beforeScheduled);
  });
});
