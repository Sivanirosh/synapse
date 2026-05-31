import { describe, expect, it } from "vitest";
import {
  createInMemoryAiWorkflowTraceStore,
  createInMemoryLearningEvidenceStore
} from "@synapse/adapters";
import type { ModelGateway } from "@synapse/domain/model-gateway";

const ratifiedAt = "2026-01-02T08:30:00.000Z";

function createFeedbackTruth() {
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
  const response = store.submitLearnerResponse({
    sessionId: session.session.id,
    promptInstanceId: session.promptInstance.id,
    response: {
      kind: "text",
      text: "Posterior equals likelihood times prior."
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
      missingPieces: ["Name the evidence term."],
      misconceptionTags: ["normalization-omitted"],
      sourceAnchorIds: [],
      suggestedMemoryOutcome: "Hard",
      feedbackText: "Good core relation, but the full formula still needs the evidence term.",
      model: {
        responseId: "model_feedback_1",
        model: "local-feedback-judge"
      },
      createdAt: "2026-01-02T08:30:12.000Z"
    }
  });

  return { store, context, facet, session, response, job: completed };
}

describe("ai-workflow-trace/evals", () => {
  it("records model, tool, approval, and efficacy events as a non-canonical trace", () => {
    const traceStore = createInMemoryAiWorkflowTraceStore({
      now: () => "2026-01-02T08:30:12.000Z"
    });

    const trace = traceStore.recordAiWorkflowTrace({
      id: "trace-feedback-1",
      workflowId: "feedback-job",
      studyContextId: "ctx-1",
      promptVersion: "feedback-v1",
      task: {
        operation: "FeedbackVerdict",
        model: "local-feedback-judge"
      },
      canonicalRefs: {
        studyContextId: "ctx-1",
        feedbackJobId: "job-1",
        learnerResponseId: "response-1"
      },
      events: [
        {
          type: "model-task-started",
          data: {
            operation: "FeedbackVerdict",
            model: "local-feedback-judge"
          }
        },
        {
          type: "model-stream-event",
          data: {
            chunk: {
              type: "text-delta",
              text: "{\"correctness\":\"partial\"}"
            }
          }
        },
        {
          type: "model-task-completed",
          data: {
            responseId: "model_feedback_1",
            finishReason: "stop",
            structuredOutput: {
              correctness: "partial"
            }
          }
        },
        {
          type: "tool-call",
          data: {
            toolCallId: "tool-1",
            toolName: "sourceContext.read",
            arguments: {
              sourceId: "source-1"
            }
          }
        },
        {
          type: "tool-result",
          data: {
            toolCallId: "tool-1",
            toolName: "sourceContext.read",
            status: "ok"
          }
        },
        {
          type: "approval-request",
          data: {
            approvalId: "approval-1",
            toolCallId: "tool-2",
            toolName: "retrievalFacet.ratify",
            proposedAction: "Ratify candidate facet"
          }
        },
        {
          type: "approval-response",
          data: {
            approvalId: "approval-1",
            approved: false,
            reason: "Needs review first"
          }
        }
      ]
    });
    const evalResult = traceStore.recordEfficacyEvalResult({
      traceId: trace.id,
      rubricId: "feedback-verdict",
      score: 2,
      maxScore: 2,
      passed: true,
      criteria: [
        {
          name: "withheld_scheduling_mutation",
          passed: true,
          score: 1
        },
        {
          name: "actionable_misconception_feedback",
          passed: true,
          score: 1
        }
      ],
      evidenceLinks: [
        {
          kind: "trace-event",
          id: trace.events[2]!.id
        }
      ]
    });

    const storedTrace = traceStore.readAiWorkflowTrace(trace.id)!;

    expect(storedTrace).toMatchObject({
      id: "trace-feedback-1",
      workflowId: "feedback-job",
      studyContextId: "ctx-1",
      promptVersion: "feedback-v1",
      canonicalRefs: {
        feedbackJobId: "job-1"
      }
    });
    expect(storedTrace.events.map((event) => event.type)).toEqual([
      "model-task-started",
      "model-stream-event",
      "model-task-completed",
      "tool-call",
      "tool-result",
      "approval-request",
      "approval-response",
      "efficacy-rubric-result"
    ]);
    expect(evalResult).toMatchObject({
      rubricId: "feedback-verdict",
      outcome: "pass",
      passed: true
    });
    expect(storedTrace).not.toHaveProperty("schedulerState");
    expect(storedTrace).not.toHaveProperty("learningEvents");
  });

  it("records Feedback Verdict and tool-loop rubric results separately from Learning truth", () => {
    const traceStore = createInMemoryAiWorkflowTraceStore({
      now: () => "2026-01-02T08:30:12.000Z"
    });
    const trace = traceStore.recordAiWorkflowTrace({
      workflowId: "agent-runtime",
      studyContextId: "ctx-1",
      events: [
        {
          type: "tool-call",
          data: {
            toolCallId: "tool-1",
            toolName: "retrievalFacet.propose"
          }
        },
        {
          type: "tool-result",
          data: {
            toolCallId: "tool-1",
            mutationClass: "proposal",
            scheduled: false
          }
        }
      ]
    });

    const feedbackEval = traceStore.recordEfficacyEvalResult({
      traceId: trace.id,
      rubricId: "feedback-verdict",
      score: 2,
      maxScore: 2,
      passed: true,
      evidenceLinks: [
        {
          kind: "feedback-verdict",
          id: "verdict-1"
        }
      ]
    });
    const toolLoopEval = traceStore.recordEfficacyEvalResult({
      traceId: trace.id,
      rubricId: "tool-loop",
      score: 1,
      maxScore: 1,
      passed: true,
      criteria: [
        {
          name: "proposal_tool_did_not_commit",
          passed: true,
          score: 1
        }
      ],
      evidenceLinks: [
        {
          kind: "tool-call",
          id: "tool-1"
        }
      ]
    });

    expect(traceStore.readEfficacyEvalResults({ traceId: trace.id })).toEqual([
      feedbackEval,
      toolLoopEval
    ]);
    expect(traceStore.readAiWorkflowTrace(trace.id)!.events.filter((event) => event.type === "efficacy-rubric-result")).toHaveLength(2);
  });

  it("deletes trace and eval records without deleting Learning evidence, Feedback Verdicts, Scheduler, or Statistics", () => {
    const { store, context, facet, session, response, job } = createFeedbackTruth();
    const traceStore = createInMemoryAiWorkflowTraceStore({
      now: () => "2026-01-02T08:30:12.000Z"
    });
    const beforeEvents = store.readLearningEvents();
    const beforeFacet = store.listScheduledRetrievalFacets(context.id)[0]!;
    const beforeStats = store.getStudyContextStatistics({
      studyContextId: context.id,
      now: "2026-01-02T08:30:13.000Z"
    });
    const verdictId = job.verdictId!;
    const trace = traceStore.recordAiWorkflowTrace({
      workflowId: "feedback-job",
      studyContextId: context.id,
      promptVersion: "feedback-v1",
      canonicalRefs: {
        studyContextId: context.id,
        promptInstanceId: session.promptInstance.id,
        learnerResponseId: response.learnerResponse.id,
        feedbackJobId: job.id,
        feedbackVerdictId: verdictId,
        retrievalFacetId: facet.id,
        learningEvidenceIds: beforeEvents.map((event) => event.id)
      },
      events: [
        {
          type: "model-task-completed",
          data: {
            responseId: "model_feedback_1"
          }
        }
      ]
    });
    traceStore.recordEfficacyEvalResult({
      traceId: trace.id,
      rubricId: "feedback-verdict",
      score: 1,
      maxScore: 1,
      passed: true,
      evidenceLinks: [
        {
          kind: "feedback-verdict",
          id: verdictId
        },
        {
          kind: "learning-evidence",
          id: beforeEvents.at(-1)!.id
        }
      ]
    });

    const deleted = traceStore.deleteAllAiWorkflowTraceRecords();

    expect(deleted).toEqual({
      tracesDeleted: 1,
      fixturesDeleted: 0,
      evalResultsDeleted: 1
    });
    expect(traceStore.readAiWorkflowTrace(trace.id)).toBeUndefined();
    expect(traceStore.readEfficacyEvalResults()).toEqual([]);
    expect(store.getFeedbackVerdict(verdictId)).toMatchObject({
      id: verdictId,
      correctness: "partial"
    });
    expect(store.readLearningEvents()).toEqual(beforeEvents);
    expect(store.listScheduledRetrievalFacets(context.id)[0]).toEqual(beforeFacet);
    expect(
      store.getStudyContextStatistics({
        studyContextId: context.id,
        now: "2026-01-02T08:30:13.000Z"
      })
    ).toEqual(beforeStats);
  });

  it("replay records model-unavailable eval results instead of hanging", async () => {
    const traceStore = createInMemoryAiWorkflowTraceStore({
      now: () => "2026-01-02T08:30:12.000Z"
    });
    const fixture = traceStore.recordAiWorkflowReplayFixture({
      id: "fixture-local-model-down",
      workflowId: "feedback-job",
      studyContextId: "ctx-1",
      promptVersion: "feedback-v1",
      modelTask: {
        operation: "FeedbackVerdict",
        model: "local-feedback-judge",
        timeoutMs: 5,
        request: {
          model: "local-feedback-judge",
          messages: [
            {
              role: "user",
              content: "Replay this Feedback Verdict."
            }
          ],
          responseFormat: "json",
          toolCallPolicy: "none"
        }
      }
    });
    const unavailableGateway: ModelGateway = {
      async run() {
        return new Promise<never>(() => undefined);
      }
    };

    const startedAt = Date.now();
    const replay = await traceStore.runAiWorkflowReplay({
      fixtureId: fixture.id,
      modelGateway: unavailableGateway,
      timeoutMs: 5
    });

    expect(Date.now() - startedAt).toBeLessThan(1_000);
    expect(replay.status).toBe("model-unavailable");
    expect(replay.events.map((event) => event.type)).toEqual([
      "replay-started",
      "model-task-started",
      "local-model-error",
      "efficacy-rubric-result",
      "replay-completed"
    ]);
    expect(replay.events.find((event) => event.type === "local-model-error")).toMatchObject({
      data: expect.objectContaining({
        code: "timeout",
        model: "local-feedback-judge"
      })
    });
    expect(replay.evalResults).toEqual([
      expect.objectContaining({
        rubricId: "local-model-availability",
        outcome: "model-unavailable",
        passed: false
      })
    ]);
  });
});
