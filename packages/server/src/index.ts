import type {
  ChatDockScope,
  ChatDockThread,
  ChatTurnEvent,
  ChatTurnResponse,
  ContractJsonObject,
  HealthStatus,
  LocalModelHealthStatus,
  MvpWorkflowSnapshot
} from "@synapse/contracts";
import {
  AuthoringPipelineError,
  FeedbackJobError,
  FlashcardRatificationError,
  LearningCopilotProposalError,
  LearningCopilotTutorError,
  ReviewSessionError,
  SemanticMemoryIndexError,
  nextTutorTurn,
  proposeLearningCopilotFromSource,
  type SynapsePersistenceStore
} from "@synapse/adapters";
import type { StartAuthoringRunInput } from "@synapse/adapters";
import type { AgentRuntime, AgentRuntimeEvent } from "@synapse/domain/agent-runtime";
import type {
  LearnerResponsePayload,
  PreviewAuthoringRunInput,
  QuerySemanticMemoryIndexInput,
  RecordFeedbackVerdictInput,
  UpdateAuthoringCandidateInput
} from "@synapse/domain";
import { ModelGatewayError, type ModelGateway } from "@synapse/domain/model-gateway";
import type { ToolExecutionResult, ToolRegistry } from "@synapse/domain/tool-registry";

export const serverPackage = {
  name: "@synapse/server",
  owns: "Local process surface"
} as const;

export { createSynapseLocalApi } from "./local-api.ts";
export type { SynapseLocalApi, SynapseLocalApiOptions } from "./local-api.ts";

export function createHealthStatus(runtime?: HealthStatus["runtime"]): HealthStatus {
  return {
    status: "ok",
    app: "synapse",
    ...(runtime ? { runtime } : {})
  };
}

export type CheckLocalModelRouteRequest = {
  readonly modelGateway: ModelGateway;
  readonly body?: {
    readonly model?: string;
    readonly checkedAt?: string;
  };
};

export async function checkLocalModelRoute(request: CheckLocalModelRouteRequest): Promise<
  | {
      readonly status: 200;
      readonly body: {
        readonly localModel: LocalModelHealthStatus;
      };
    }
  | {
      readonly status: 503;
      readonly body: {
        readonly localModel: LocalModelHealthStatus;
      };
    }
> {
  const checkedAt = request.body?.checkedAt ?? new Date().toISOString();
  const startedAt = Date.now();

  try {
    const response = await request.modelGateway.run({
      model: request.body?.model ?? "local-model-health-check",
      messages: [
        {
          role: "system",
          content: "Reply with exactly synapse-local-ok and no other words."
        },
        {
          role: "user",
          content: "Local model connection smoke test."
        }
      ],
      responseFormat: "text",
      toolCallPolicy: "none"
    });

    return {
      status: 200,
      body: {
        localModel: {
          status: "available",
          checkedAt,
          latencyMs: Date.now() - startedAt,
          model: response.model,
          finishReason: response.finishReason,
          responseText: response.text.trim().slice(0, 200)
        }
      }
    };
  } catch (error) {
    if (error instanceof ModelGatewayError) {
      return {
        status: 503,
        body: {
          localModel: {
            status: "unavailable",
            checkedAt,
            latencyMs: Date.now() - startedAt,
            errorMessage: error.message
          }
        }
      };
    }

    throw error;
  }
}

export type CreateMvpWorkflowRouteRequest = {
  readonly store: SynapsePersistenceStore;
  readonly modelGateway: ModelGateway;
  readonly body: {
    readonly now: string;
    readonly sourceMarkdown: string;
  };
};

export async function createMvpWorkflowRoute(request: CreateMvpWorkflowRouteRequest): Promise<{
  readonly status: 200;
  readonly body: {
    readonly snapshot: MvpWorkflowSnapshot;
  };
}> {
  const now = request.body.now;
  const context = request.store.createStudyContext({
    name: "MVP Personal Study",
    mode: "personal",
    studyLanguage: "en"
  });
  const sourceEntry = request.store.addSourceInboxEntry({
    studyContextId: context.id,
    contentType: "text/markdown",
    title: "MVP source",
    body: request.body.sourceMarkdown
  });
  const normalized = request.store.normalizeSourceInboxEntry({
    sourceInboxEntryId: sourceEntry.id
  });
  const source = normalized.source!;
  const concept = request.store.createConcept({
    studyContextId: context.id,
    seed: "Impulse"
  });
  const candidate = request.store.proposeRetrievalFacet({
    conceptId: concept.id,
    expectedRecall: "Impulse is force multiplied by time.",
    sourceAnchorIds: [source.id]
  });
  const facet = request.store.ratifyRetrievalFacet({
    candidateId: candidate.id,
    ratifiedAt: now
  });
  const calibrationSession = request.store.startReviewSession({
    studyContextId: context.id,
    now
  });
  const tutor = await nextTutorTurn({
    store: request.store,
    modelGateway: request.modelGateway,
    activePromptContext: request.store.getActivePromptContext(calibrationSession.session.id),
    learnerRequest: "Just tell me the answer.",
    requestedAt: addMinutes(now, 1),
    escalationState: "first_scaffold"
  });
  const calibration = request.store.submitCalibrationOutcome({
    sessionId: calibrationSession.session.id,
    promptInstanceId: calibrationSession.promptInstance.id,
    outcome: "Bad prompt",
    reason: "Prompt wording was not good enough for the learner.",
    recordedAt: addMinutes(now, 2)
  });
  const memorySession = request.store.startReviewSession({
    studyContextId: context.id,
    now: addMinutes(now, 3)
  });
  const memory = request.store.submitMemoryOutcome({
    sessionId: memorySession.session.id,
    promptInstanceId: memorySession.promptInstance.id,
    rating: "Good",
    reviewedAt: addMinutes(now, 4),
    responseTimeMs: 1200
  });
  const stats = request.store.getStudyContextStatistics({
    studyContextId: context.id,
    now: addMinutes(now, 5)
  });
  const openLearnerModel = request.store.getOpenLearnerModel({
    studyContextId: context.id,
    now: addMinutes(now, 5)
  });
  const edgeContext = request.store.createStudyContext({
    name: "MVP Course Edge",
    mode: "course-exam",
    studyLanguage: "en"
  });
  const edgeEntry = request.store.addSourceInboxEntry({
    studyContextId: edgeContext.id,
    contentType: "text/plain",
    body: "Unclassified course material."
  });
  const edgeSource = request.store.normalizeSourceInboxEntry({
    sourceInboxEntryId: edgeEntry.id
  }).source!;
  const edgeEligibility = request.store.getAuthorityEligibility(edgeSource.id);

  return {
    status: 200,
    body: {
      snapshot: {
        studyContext: {
          id: context.id,
          name: context.name,
          mode: context.mode,
          studyLanguage: context.studyLanguage
        },
        source: {
          id: source.id,
          status: normalized.errors.length === 0 ? "normalized" : "error",
          contentType: source.contentType,
          chunkCount: normalized.chunks.length
        },
        ratification: {
          candidateId: candidate.id,
          retrievalFacetId: facet.id,
          status: "ratified",
          pendingVisible: true,
          declinedVisible: true
        },
        review: {
          tutorMove: tutor.move,
          directAnswerWithheld: tutor.move === "hint" || tutor.move === "socratic_question",
          calibrationOutcome: calibration.calibrationOutcome,
          memoryRating: memory.reviewEvent.rating
        },
        scheduler: {
          adapter: memory.nextSchedulerState.adapter,
          reps: memory.nextSchedulerState.reps,
          rating: memory.nextSchedulerState.rating ?? "",
          due: memory.nextSchedulerState.due
        },
        statistics: {
          reviewVolume: stats.reviewVolume,
          calibrationRate: stats.calibrationRate.rate,
          openLearnerModelConcepts: openLearnerModel.concepts.length
        },
        edgeStates: {
          provenanceIneligible: !edgeEligibility.eligible,
          ratificationPending: true,
          ratificationDeclined: true
        },
        reconciliation: {
          optimisticState: "Memory outcome submitted",
          authoritativeState: "Backend Statistics and Open Learner Model updated"
        }
      }
    }
  };
}

function addMinutes(value: string, minutes: number): string {
  const date = new Date(value);
  date.setUTCMinutes(date.getUTCMinutes() + minutes);
  return date.toISOString();
}

export type CreateChatTurnRouteRequest = {
  readonly agentRuntime: AgentRuntime;
  readonly toolRegistry: ToolRegistry;
  readonly store?: Pick<SynapsePersistenceStore, "getActivePromptContext" | "appendLearningEvent">;
  readonly modelGateway?: ModelGateway;
  readonly studyContextId: string;
  readonly body: {
    readonly userTurn: string;
    readonly mode?: "grounded" | "tutor";
    readonly threadId?: string;
    readonly now?: string;
    readonly sessionId?: string;
    readonly escalationState?: "first_scaffold" | "answer_allowed";
    readonly model?: string;
  };
};

export type ContinueChatApprovalRouteRequest = {
  readonly agentRuntime: AgentRuntime;
  readonly toolRegistry: ToolRegistry;
  readonly body: {
    readonly threadId: string;
    readonly checkpointId?: string;
    readonly approvalRequestId: string;
    readonly approved: boolean;
    readonly decidedAt?: string;
    readonly reason?: string;
    readonly now?: string;
  };
};

export type OpenChatDockRouteRequest = {
  readonly studyContextId: string;
  readonly body: {
    readonly scope: ChatDockScope;
    readonly openedAt?: string;
  };
};

export function openChatDockRoute(request: OpenChatDockRouteRequest): {
  readonly status: 200;
  readonly body: {
    readonly thread: ChatDockThread;
  };
} {
  const openedAt = request.body.openedAt ?? new Date().toISOString();

  return {
    status: 200,
    body: {
      thread: {
        id: `context_${request.studyContextId}_${openedAt}`,
        mode: "context_only",
        studyContextId: request.studyContextId,
        title: "Study-context chat",
        openedAt
      }
    }
  };
}

export type StartReviewFollowUpThreadRouteRequest = {
  readonly store: Pick<SynapsePersistenceStore, "getFeedbackVerdict" | "getFeedbackJobContext">;
  readonly studyContextId: string;
  readonly body: {
    readonly sessionId: string;
    readonly feedbackVerdictId: string;
    readonly openedAt?: string;
  };
};

export function startReviewFollowUpThreadRoute(request: StartReviewFollowUpThreadRouteRequest):
  | {
      readonly status: 201;
      readonly body: {
        readonly thread: ChatDockThread;
      };
    }
  | ChatDockErrorResponse {
  const verdict = request.store.getFeedbackVerdict(request.body.feedbackVerdictId);

  if (!verdict) {
    return chatDockError(
      "feedback_verdict_required",
      "A Review follow-up thread requires a persisted Feedback Verdict"
    );
  }

  if (verdict.sessionId !== request.body.sessionId || verdict.studyContextId !== request.studyContextId) {
    return chatDockError("missing_review_anchor", "Feedback Verdict does not belong to this Review session");
  }

  try {
    const context = request.store.getFeedbackJobContext(verdict.jobId);

    if (
      context.job.verdictId !== verdict.id ||
      context.learnerResponse.id !== verdict.learnerResponseId ||
      context.promptInstance.id !== verdict.promptInstanceId
    ) {
      return chatDockError("missing_review_anchor", "Feedback Verdict anchor is inconsistent");
    }

    const openedAt = request.body.openedAt ?? new Date().toISOString();

    return {
      status: 201,
      body: {
        thread: {
          id: `review_${verdict.sessionId}_${verdict.id}`,
          mode: "review_follow_up",
          studyContextId: request.studyContextId,
          title: "Review follow-up",
          openedAt,
          anchor: {
            sessionId: verdict.sessionId,
            promptInstance: context.promptInstance,
            answerKey: context.promptInstance.answerKey,
            learnerResponse: context.learnerResponse,
            feedbackVerdict: verdict,
            sourceAnchorIds: verdict.sourceAnchorIds
          }
        }
      }
    };
  } catch (error) {
    return chatDockError("missing_review_anchor", "Feedback Verdict anchor could not be resolved");
  }
}

export type SendChatDockTurnRouteRequest = {
  readonly agentRuntime: AgentRuntime;
  readonly toolRegistry: ToolRegistry;
  readonly thread: ChatDockThread;
  readonly body: {
    readonly userTurn: string;
    readonly now?: string;
  };
};

export async function sendChatDockTurnRoute(request: SendChatDockTurnRouteRequest): Promise<{
  readonly status: 200;
  readonly body: ChatTurnResponse & {
    readonly thread: ChatDockThread;
  };
}> {
  const runtimeResult = await request.agentRuntime.startWorkflow({
    workflowId: request.thread.mode === "review_follow_up" ? "review-follow-up-chat" : "study-context-chat",
    studyContextId: request.thread.studyContextId,
    threadId: request.thread.id,
    userTurn: request.body.userTurn,
    metadata: {
      route: "chat-dock",
      mode: request.thread.mode,
      now: request.body.now ?? null,
      reviewAnchor: request.thread.anchor
        ? {
            sessionId: request.thread.anchor.sessionId,
            promptInstanceId: request.thread.anchor.promptInstance.id,
            learnerResponseId: request.thread.anchor.learnerResponse.id,
            feedbackVerdictId: request.thread.anchor.feedbackVerdict.id,
            promptText: request.thread.anchor.promptInstance.promptText,
            expectedAnswer: request.thread.anchor.answerKey.expected,
            learnerResponse: request.thread.anchor.learnerResponse.payload as ContractJsonObject,
            feedback: {
              correctness: request.thread.anchor.feedbackVerdict.correctness,
              missingPieces: request.thread.anchor.feedbackVerdict.missingPieces,
              misconceptionTags: request.thread.anchor.feedbackVerdict.misconceptionTags,
              suggestedMemoryOutcome: request.thread.anchor.feedbackVerdict.suggestedMemoryOutcome ?? null,
              feedbackText: request.thread.anchor.feedbackVerdict.feedbackText
            },
            sourceAnchorIds: request.thread.anchor.sourceAnchorIds
          }
        : null
    }
  });
  const events = await mapAgentRuntimeEvents({
    runtimeEvents: runtimeResult.events,
    toolRegistry: request.toolRegistry,
    studyContextId: request.thread.studyContextId,
    now: request.body.now
  });

  return {
    status: 200,
    body: {
      thread: request.thread,
      studyContextId: request.thread.studyContextId,
      threadId: runtimeResult.threadId,
      checkpointId: runtimeResult.checkpointId,
      events
    }
  };
}

export async function createChatTurnRoute(request: CreateChatTurnRouteRequest): Promise<{
  readonly status: 200;
  readonly body: ChatTurnResponse;
}> {
  if (request.body.mode === "tutor") {
    return createChatTutorTurn(request);
  }

  const runtimeResult = await request.agentRuntime.startWorkflow({
    workflowId: "study-context-chat",
    studyContextId: request.studyContextId,
    threadId: request.body.threadId,
    userTurn: request.body.userTurn,
    metadata: {
      route: "chat",
      now: request.body.now ?? null
    }
  });
  const events = await mapAgentRuntimeEvents({
    runtimeEvents: runtimeResult.events,
    toolRegistry: request.toolRegistry,
    studyContextId: request.studyContextId,
    now: request.body.now
  });

  return {
    status: 200,
    body: {
      studyContextId: request.studyContextId,
      threadId: runtimeResult.threadId,
      checkpointId: runtimeResult.checkpointId,
      events
    }
  };
}

export async function continueChatApprovalRoute(request: ContinueChatApprovalRouteRequest): Promise<
  | {
      readonly status: 200;
      readonly body: ChatTurnResponse;
    }
  | {
      readonly status: 404;
      readonly body: {
        readonly error: {
          readonly code: "checkpoint_not_found";
          readonly message: string;
        };
      };
    }
> {
  const checkpoint = request.agentRuntime.getCheckpoint({ threadId: request.body.threadId });

  if (!checkpoint) {
    return {
      status: 404,
      body: {
        error: {
          code: "checkpoint_not_found",
          message: "Agent Runtime checkpoint was not found"
        }
      }
    };
  }

  const runtimeResult = await request.agentRuntime.continueWorkflow({
    threadId: request.body.threadId,
    checkpointId: request.body.checkpointId,
    resume: {
      type: "approval-decision",
      approvalRequestId: request.body.approvalRequestId,
      approved: request.body.approved,
      decidedAt: request.body.decidedAt,
      reason: request.body.reason
    },
    metadata: {
      route: "chat-approval",
      now: request.body.now ?? null
    }
  });
  const studyContextId = checkpoint.studyContextId ?? "";
  const events = await mapAgentRuntimeEvents({
    runtimeEvents: runtimeResult.events,
    toolRegistry: request.toolRegistry,
    studyContextId,
    now: request.body.now
  });

  return {
    status: 200,
    body: {
      studyContextId,
      threadId: runtimeResult.threadId,
      checkpointId: runtimeResult.checkpointId,
      events
    }
  };
}

async function createChatTutorTurn(request: CreateChatTurnRouteRequest): Promise<{
  readonly status: 200;
  readonly body: ChatTurnResponse;
}> {
  if (!request.store || !request.modelGateway || !request.body.sessionId) {
    throw new LearningCopilotTutorError([
      {
        field: "mode",
        code: "tutor_context_required",
        message: "Chat tutor mode requires store, modelGateway, and sessionId"
      }
    ]);
  }

  const activePromptContext = request.store.getActivePromptContext(request.body.sessionId);
  const result = await nextTutorTurn({
    store: request.store,
    modelGateway: request.modelGateway,
    activePromptContext,
    learnerRequest: request.body.userTurn,
    requestedAt: request.body.now ?? new Date().toISOString(),
    escalationState: request.body.escalationState,
    model: request.body.model
  });

  return {
    status: 200,
    body: {
      studyContextId: request.studyContextId,
      threadId: `tutor_${result.sessionId}`,
      checkpointId: result.promptInstanceId,
      events: [
        {
          kind: "tutor-turn",
          move: result.move,
          message: result.message,
          retrievalFacetId: result.retrievalFacetId,
          promptInstanceId: result.promptInstanceId
        }
      ]
    }
  };
}

type ChatDockErrorCode =
  | "missing_review_anchor"
  | "feedback_verdict_required"
  | "tool_permission_denied"
  | "model_unavailable"
  | "thread_stale";

type ChatDockErrorResponse = {
  readonly status: 409;
  readonly body: {
    readonly error: {
      readonly code: ChatDockErrorCode;
      readonly message: string;
    };
  };
};

function chatDockError(code: ChatDockErrorCode, message: string): ChatDockErrorResponse {
  return {
    status: 409,
    body: {
      error: {
        code,
        message
      }
    }
  };
}

async function mapAgentRuntimeEvents({
  runtimeEvents,
  toolRegistry,
  studyContextId,
  now
}: {
  readonly runtimeEvents: readonly AgentRuntimeEvent[];
  readonly toolRegistry: ToolRegistry;
  readonly studyContextId: string;
  readonly now?: string;
}): Promise<ChatTurnEvent[]> {
  const events: ChatTurnEvent[] = [];

  for (const event of runtimeEvents) {
    if (event.type === "output") {
      events.push({
        kind: "grounded-response",
        text: event.text
      });
    } else if (event.type === "tool-result") {
      events.push(mapRuntimeToolResult(event));
    } else if (event.type === "tool-error") {
      events.push(mapToolError(event));
    } else if (event.type === "tool-request") {
      const result = await toolRegistry.execute({
        toolName: event.toolName,
        scope: {
          studyContextId,
          now
        },
        arguments: event.arguments
      });

      events.push(mapToolResult(result));
    } else if (event.type === "approval-request") {
      events.push(mapApprovalRequest(event));
    }
  }

  return events;
}

function mapRuntimeToolResult(event: Extract<AgentRuntimeEvent, { readonly type: "tool-result" }>): ChatTurnEvent {
  if (event.mutationClass === "proposal") {
    return {
      kind: "proposal",
      toolName: event.toolName,
      mutationClass: "proposal",
      result: event.result as ContractJsonObject
    };
  }

  return {
    kind: "tool-result",
    toolName: event.toolName,
    mutationClass: "read",
    result: {
      ...event.result,
      ...(event.mutationClass === "commit" ? { mutationClass: "commit" } : {})
    } as ContractJsonObject
  };
}

function mapToolError(event: Extract<AgentRuntimeEvent, { readonly type: "tool-error" }>): ChatTurnEvent {
  return {
    kind: "tool-result",
    toolName: event.toolName,
    mutationClass: "read",
    result: {
      error: {
        code: event.errorCode,
        message: event.message
      }
    }
  };
}

function mapToolResult(result: ToolExecutionResult): ChatTurnEvent {
  if (result.mutationClass === "proposal") {
    return {
      kind: "proposal",
      toolName: result.toolName,
      mutationClass: "proposal",
      result: result.result as ContractJsonObject
    };
  }

  return {
    kind: "tool-result",
    toolName: result.toolName,
    mutationClass: "read",
    result: result.result as ContractJsonObject
  };
}

function mapApprovalRequest(event: Extract<AgentRuntimeEvent, { readonly type: "approval-request" }>): ChatTurnEvent {
  return {
    kind: "approval-request",
    approval: {
      id: event.approval.id,
      requiredFor: event.approval.requiredFor,
      toolCallId: event.approval.toolCallId,
      toolName: event.approval.toolName,
      proposedAction: event.approval.proposedAction,
      arguments: event.approval.arguments as ContractJsonObject
    }
  };
}

export type RatifyRetrievalFacetRouteRequest = {
  readonly store: Pick<SynapsePersistenceStore, "ratifyRetrievalFacet">;
  readonly candidateId: string;
  readonly body: {
    readonly studyContextId?: string;
    readonly ratifiedAt?: string;
  };
};

export function ratifyRetrievalFacetRoute(request: RatifyRetrievalFacetRouteRequest) {
  try {
    const retrievalFacet = request.store.ratifyRetrievalFacet({
      candidateId: request.candidateId,
      studyContextId: request.body.studyContextId,
      ratifiedAt: request.body.ratifiedAt ?? new Date().toISOString()
    });

    return {
      status: 201,
      body: {
        retrievalFacet,
        studyContextId: retrievalFacet.studyContextId,
        schedulerInitialState: retrievalFacet.schedulerState,
        dashboard: {
          invalidate: true,
          studyContextId: retrievalFacet.studyContextId
        },
        candidate: {
          id: retrievalFacet.candidateId,
          status: "ratified"
        }
      }
    };
  } catch (error) {
    if (error instanceof FlashcardRatificationError) {
      return {
        status: 409,
        body: {
          error: {
            code: "ratification_failed",
            issues: error.issues
          }
        }
      };
    }

    throw error;
  }
}

export type StartReviewSessionRouteRequest = {
  readonly store: Pick<SynapsePersistenceStore, "startReviewSession">;
  readonly studyContextId: string;
  readonly body: {
    readonly now?: string;
  };
};

export function startReviewSessionRoute(request: StartReviewSessionRouteRequest) {
  try {
    const result = request.store.startReviewSession({
      studyContextId: request.studyContextId,
      now: request.body.now ?? new Date().toISOString()
    });

    return {
      status: 201,
      body: result
    };
  } catch (error) {
    return reviewSessionErrorResponse(error);
  }
}

export type GetActivePromptContextRouteRequest = {
  readonly store: Pick<SynapsePersistenceStore, "getActivePromptContext">;
  readonly sessionId: string;
};

export function getActivePromptContextRoute(request: GetActivePromptContextRouteRequest) {
  try {
    return {
      status: 200,
      body: {
        activePromptContext: request.store.getActivePromptContext(request.sessionId)
      }
    };
  } catch (error) {
    return reviewSessionErrorResponse(error);
  }
}

export type SubmitMemoryOutcomeRouteRequest = {
  readonly store: Pick<SynapsePersistenceStore, "submitMemoryOutcome">;
  readonly sessionId: string;
  readonly body: {
    readonly promptInstanceId: string;
    readonly rating: "Again" | "Hard" | "Good" | "Easy";
    readonly reviewedAt?: string;
    readonly responseTimeMs?: number;
  };
};

export function submitMemoryOutcomeRoute(request: SubmitMemoryOutcomeRouteRequest) {
  try {
    const result = request.store.submitMemoryOutcome({
      sessionId: request.sessionId,
      promptInstanceId: request.body.promptInstanceId,
      rating: request.body.rating,
      reviewedAt: request.body.reviewedAt ?? new Date().toISOString(),
      responseTimeMs: request.body.responseTimeMs
    });

    return {
      status: 200,
      body: {
        result
      }
    };
  } catch (error) {
    return reviewSessionErrorResponse(error);
  }
}

export type SubmitCalibrationOutcomeRouteRequest = {
  readonly store: Pick<SynapsePersistenceStore, "submitCalibrationOutcome">;
  readonly sessionId: string;
  readonly body: {
    readonly promptInstanceId: string;
    readonly outcome: "Bad prompt" | "Outside scope" | "Wrong expected answer" | "Not what I meant" | "Useful, but different";
    readonly recordedAt?: string;
    readonly reason?: string;
  };
};

export function submitCalibrationOutcomeRoute(request: SubmitCalibrationOutcomeRouteRequest) {
  try {
    const result = request.store.submitCalibrationOutcome({
      sessionId: request.sessionId,
      promptInstanceId: request.body.promptInstanceId,
      outcome: request.body.outcome,
      recordedAt: request.body.recordedAt ?? new Date().toISOString(),
      reason: request.body.reason
    });

    return {
      status: 200,
      body: {
        result
      }
    };
  } catch (error) {
    return reviewSessionErrorResponse(error);
  }
}

export type SubmitLearnerResponseRouteRequest = {
  readonly store: Pick<SynapsePersistenceStore, "submitLearnerResponse">;
  readonly sessionId: string;
  readonly body: {
    readonly promptInstanceId: string;
    readonly response: LearnerResponsePayload;
    readonly submittedAt?: string;
  };
};

export function submitLearnerResponseRoute(request: SubmitLearnerResponseRouteRequest) {
  try {
    const result = request.store.submitLearnerResponse({
      sessionId: request.sessionId,
      promptInstanceId: request.body.promptInstanceId,
      response: request.body.response,
      submittedAt: request.body.submittedAt ?? new Date().toISOString()
    });

    return {
      status: 201,
      body: {
        result
      }
    };
  } catch (error) {
    return reviewSessionErrorResponse(error);
  }
}

export type StartFeedbackJobRouteRequest = {
  readonly store: Pick<SynapsePersistenceStore, "startFeedbackJob">;
  readonly sessionId: string;
  readonly body: {
    readonly learnerResponseId: string;
    readonly requestedAt?: string;
  };
};

export function startFeedbackJobRoute(request: StartFeedbackJobRouteRequest) {
  try {
    const feedbackJob = request.store.startFeedbackJob({
      sessionId: request.sessionId,
      learnerResponseId: request.body.learnerResponseId,
      requestedAt: request.body.requestedAt ?? new Date().toISOString()
    });

    return {
      status: 202,
      body: {
        feedbackJob
      }
    };
  } catch (error) {
    return feedbackJobErrorResponse(error);
  }
}

export type GetFeedbackJobRouteRequest = {
  readonly store: Pick<SynapsePersistenceStore, "getFeedbackJob">;
  readonly jobId: string;
};

export function getFeedbackJobRoute(request: GetFeedbackJobRouteRequest) {
  const feedbackJob = request.store.getFeedbackJob(request.jobId);

  if (!feedbackJob) {
    return {
      status: 404,
      body: {
        error: {
          code: "feedback_job_not_found"
        }
      }
    };
  }

  return {
    status: 200,
    body: {
      feedbackJob
    }
  };
}

export type RecordFeedbackVerdictRouteRequest = {
  readonly store: Pick<SynapsePersistenceStore, "recordFeedbackVerdict">;
  readonly jobId: string;
  readonly body: {
    readonly verdict: Record<string, unknown>;
  };
};

export function recordFeedbackVerdictRoute(request: RecordFeedbackVerdictRouteRequest) {
  try {
    const feedbackJob = request.store.recordFeedbackVerdict({
      jobId: request.jobId,
      verdict: request.body.verdict as RecordFeedbackVerdictInput["verdict"]
    });

    return {
      status: 200,
      body: {
        feedbackJob
      }
    };
  } catch (error) {
    return feedbackJobErrorResponse(error);
  }
}

function reviewSessionErrorResponse(error: unknown): never | {
  readonly status: 409;
  readonly body: {
    readonly error: {
      readonly code: "review_session_failed";
      readonly issues: readonly unknown[];
    };
  };
} {
  if (error instanceof ReviewSessionError) {
    return {
      status: 409,
      body: {
        error: {
          code: "review_session_failed",
          issues: error.issues
        }
      }
    };
  }

  throw error;
}

function feedbackJobErrorResponse(error: unknown): never | {
  readonly status: 409;
  readonly body: {
    readonly error: {
      readonly code: "feedback_job_failed";
      readonly issues: readonly unknown[];
    };
  };
} {
  if (error instanceof FeedbackJobError) {
    return {
      status: 409,
      body: {
        error: {
          code: "feedback_job_failed",
          issues: error.issues
        }
      }
    };
  }

  throw error;
}

export type CreateCopilotProposalRouteRequest = {
  readonly store: Pick<
    SynapsePersistenceStore,
    | "getStudyContext"
    | "listNormalizedSources"
    | "getAuthorityEligibility"
    | "createConcept"
    | "proposeRetrievalFacet"
    | "listScheduledRetrievalFacets"
    | "appendLearningEvent"
  >;
  readonly modelGateway: ModelGateway;
  readonly studyContextId: string;
  readonly body: {
    readonly sourceId: string;
    readonly model?: string;
  };
};

export async function createCopilotProposalRoute(request: CreateCopilotProposalRouteRequest) {
  try {
    const result = await proposeLearningCopilotFromSource({
      store: request.store,
      modelGateway: request.modelGateway,
      studyContextId: request.studyContextId,
      sourceId: request.body.sourceId,
      model: request.body.model
    });

    return {
      status: 201,
      body: {
        result
      }
    };
  } catch (error) {
    if (error instanceof LearningCopilotProposalError) {
      return {
        status: 409,
        body: {
          error: {
            code: "copilot_proposal_failed",
            issues: error.issues
          }
        }
      };
    }

    throw error;
  }
}

export type CreateCopilotTutorTurnRouteRequest = {
  readonly store: Pick<SynapsePersistenceStore, "getActivePromptContext" | "appendLearningEvent">;
  readonly modelGateway: ModelGateway;
  readonly studyContextId: string;
  readonly body: {
    readonly sessionId: string;
    readonly learnerRequest: string;
    readonly requestedAt?: string;
    readonly escalationState?: "first_scaffold" | "answer_allowed";
    readonly model?: string;
  };
};

export async function createCopilotTutorTurnRoute(request: CreateCopilotTutorTurnRouteRequest) {
  try {
    const activePromptContext = request.store.getActivePromptContext(request.body.sessionId);

    if (activePromptContext.studyContextId !== request.studyContextId) {
      throw new LearningCopilotTutorError([
        {
          field: "studyContextId",
          code: "mismatch",
          message: "Active Prompt Instance does not belong to the requested Study Context"
        }
      ]);
    }

    const result = await nextTutorTurn({
      store: request.store,
      modelGateway: request.modelGateway,
      activePromptContext,
      learnerRequest: request.body.learnerRequest,
      requestedAt: request.body.requestedAt ?? new Date().toISOString(),
      escalationState: request.body.escalationState,
      model: request.body.model
    });

    return {
      status: 201,
      body: {
        result
      }
    };
  } catch (error) {
    if (error instanceof LearningCopilotTutorError) {
      return {
        status: 409,
        body: {
          error: {
            code: "copilot_tutor_turn_failed",
            issues: error.issues
          }
        }
      };
    }

    if (error instanceof ReviewSessionError) {
      return reviewSessionErrorResponse(error);
    }

    throw error;
  }
}

export type GetSemanticIndexStatusRouteRequest = {
  readonly store: Pick<SynapsePersistenceStore, "getSemanticIndexStatus">;
  readonly studyContextId: string;
};

export function getSemanticIndexStatusRoute(request: GetSemanticIndexStatusRouteRequest) {
  return {
    status: 200,
    body: {
      status: request.store.getSemanticIndexStatus(request.studyContextId)
    }
  };
}

export type RebuildSemanticMemoryIndexRouteRequest = {
  readonly store: Pick<SynapsePersistenceStore, "rebuildSemanticMemoryIndex">;
  readonly studyContextId: string;
  readonly body?: {
    readonly rebuiltAt?: string;
  };
};

export function rebuildSemanticMemoryIndexRoute(request: RebuildSemanticMemoryIndexRouteRequest) {
  try {
    return {
      status: 200,
      body: {
        status: request.store.rebuildSemanticMemoryIndex({
          studyContextId: request.studyContextId,
          rebuiltAt: request.body?.rebuiltAt
        })
      }
    };
  } catch (error) {
    if (error instanceof SemanticMemoryIndexError) {
      return semanticMemoryErrorResponse(error);
    }

    throw error;
  }
}

export type QuerySemanticMemoryIndexRouteRequest = {
  readonly store: Pick<SynapsePersistenceStore, "querySemanticMemoryIndex">;
  readonly studyContextId: string;
  readonly body: Omit<QuerySemanticMemoryIndexInput, "studyContextId">;
};

export function querySemanticMemoryIndexRoute(request: QuerySemanticMemoryIndexRouteRequest) {
  try {
    return {
      status: 200,
      body: {
        result: request.store.querySemanticMemoryIndex({
          ...request.body,
          studyContextId: request.studyContextId
        })
      }
    };
  } catch (error) {
    if (error instanceof SemanticMemoryIndexError) {
      return semanticMemoryErrorResponse(error);
    }

    throw error;
  }
}

function semanticMemoryErrorResponse(error: SemanticMemoryIndexError) {
  const scopeDenied = error.issues.some((issue) => issue.code === "query_scope_denied");

  return {
    status: scopeDenied ? 403 : 409,
    body: {
      error: {
        code: scopeDenied ? "query_scope_denied" : "index_rebuild_failed",
        issues: error.issues
      }
    }
  };
}

export type ListVersionedSkillAssetsRouteRequest = {
  readonly store: Pick<SynapsePersistenceStore, "listVersionedSkillAssets">;
};

export function listVersionedSkillAssetsRoute(request: ListVersionedSkillAssetsRouteRequest) {
  return {
    status: 200,
    body: {
      skillAssets: request.store.listVersionedSkillAssets()
    }
  };
}

export type PreviewAuthoringRunRouteRequest = {
  readonly store: Pick<SynapsePersistenceStore, "previewAuthoringRun">;
  readonly studyContextId: string;
  readonly body: Omit<PreviewAuthoringRunInput, "studyContextId">;
};

export function previewAuthoringRunRoute(request: PreviewAuthoringRunRouteRequest) {
  try {
    return {
      status: 200,
      body: {
        preview: request.store.previewAuthoringRun({
          ...request.body,
          studyContextId: request.studyContextId
        })
      }
    };
  } catch (error) {
    if (error instanceof AuthoringPipelineError) {
      return authoringPipelineErrorResponse(error);
    }

    throw error;
  }
}

export type StartAuthoringRunRouteRequest = {
  readonly store: Pick<SynapsePersistenceStore, "startAuthoringRun">;
  readonly modelGateway: ModelGateway;
  readonly studyContextId: string;
  readonly body: Omit<StartAuthoringRunInput, "studyContextId" | "modelGateway">;
};

export async function startAuthoringRunRoute(request: StartAuthoringRunRouteRequest) {
  try {
    return {
      status: 201,
      body: {
        result: await request.store.startAuthoringRun({
          ...request.body,
          studyContextId: request.studyContextId,
          modelGateway: request.modelGateway
        })
      }
    };
  } catch (error) {
    if (error instanceof AuthoringPipelineError) {
      return authoringPipelineErrorResponse(error);
    }

    throw error;
  }
}

export type GetAuthoringRunRouteRequest = {
  readonly store: Pick<SynapsePersistenceStore, "getAuthoringRun">;
  readonly runId: string;
};

export function getAuthoringRunRoute(request: GetAuthoringRunRouteRequest) {
  const run = request.store.getAuthoringRun(request.runId);

  if (!run) {
    return authoringNotFoundResponse("authoring_run_not_found", "runId");
  }

  return {
    status: 200,
    body: {
      run
    }
  };
}

export type GetLatestAuthoringRunRouteRequest = {
  readonly store: Pick<SynapsePersistenceStore, "getLatestAuthoringRun">;
  readonly studyContextId: string;
};

export function getLatestAuthoringRunRoute(request: GetLatestAuthoringRunRouteRequest) {
  const result = request.store.getLatestAuthoringRun(request.studyContextId);

  if (!result) {
    return authoringNotFoundResponse("authoring_run_not_found", "studyContextId");
  }

  return {
    status: 200,
    body: {
      result
    }
  };
}

export type ListAuthoringCandidatesRouteRequest = {
  readonly store: Pick<SynapsePersistenceStore, "getAuthoringRun" | "listAuthoringCandidates">;
  readonly runId: string;
};

export function listAuthoringCandidatesRoute(request: ListAuthoringCandidatesRouteRequest) {
  if (!request.store.getAuthoringRun(request.runId)) {
    return authoringNotFoundResponse("authoring_run_not_found", "runId");
  }

  return {
    status: 200,
    body: {
      candidates: request.store.listAuthoringCandidates(request.runId)
    }
  };
}

export type SendAuthoringCandidateToRatificationRouteRequest = {
  readonly store: Pick<SynapsePersistenceStore, "sendCandidateToRatification">;
  readonly candidateId: string;
};

export function sendAuthoringCandidateToRatificationRoute(
  request: SendAuthoringCandidateToRatificationRouteRequest
) {
  try {
    return {
      status: 200,
      body: {
        candidate: request.store.sendCandidateToRatification(request.candidateId)
      }
    };
  } catch (error) {
    if (error instanceof AuthoringPipelineError) {
      return authoringPipelineErrorResponse(error);
    }

    throw error;
  }
}

export type DiscardAuthoringCandidateRouteRequest = {
  readonly store: Pick<SynapsePersistenceStore, "discardAuthoringCandidate">;
  readonly candidateId: string;
  readonly body?: {
    readonly discardedAt?: string;
  };
};

export function discardAuthoringCandidateRoute(request: DiscardAuthoringCandidateRouteRequest) {
  try {
    return {
      status: 200,
      body: {
        candidate: request.store.discardAuthoringCandidate(request.candidateId, request.body?.discardedAt)
      }
    };
  } catch (error) {
    if (error instanceof AuthoringPipelineError) {
      return authoringPipelineErrorResponse(error);
    }

    throw error;
  }
}

export type UpdateAuthoringCandidateRouteRequest = {
  readonly store: Pick<SynapsePersistenceStore, "updateAuthoringCandidate">;
  readonly candidateId: string;
  readonly body: Omit<UpdateAuthoringCandidateInput, "candidateId">;
};

export function updateAuthoringCandidateRoute(request: UpdateAuthoringCandidateRouteRequest) {
  try {
    return {
      status: 200,
      body: {
        candidate: request.store.updateAuthoringCandidate({
          ...request.body,
          candidateId: request.candidateId
        })
      }
    };
  } catch (error) {
    if (error instanceof AuthoringPipelineError) {
      return authoringPipelineErrorResponse(error);
    }

    throw error;
  }
}

function authoringPipelineErrorResponse(error: AuthoringPipelineError) {
  return {
    status: 409,
    body: {
      error: {
        code: error.issues[0]?.code ?? "authoring_pipeline_failed",
        issues: error.issues
      }
    }
  };
}

function authoringNotFoundResponse(code: "authoring_run_not_found", field: string) {
  return {
    status: 404,
    body: {
      error: {
        code,
        issues: [
          {
            field,
            code,
            message: "Authoring resource was not found"
          }
        ]
      }
    }
  };
}

export type GetStudyContextStatisticsRouteRequest = {
  readonly store: Pick<SynapsePersistenceStore, "getStudyContextStatistics">;
  readonly studyContextId: string;
  readonly query: {
    readonly now?: string;
    readonly windowStart?: string;
    readonly windowEnd?: string;
  };
};

export function getStudyContextStatisticsRoute(request: GetStudyContextStatisticsRouteRequest) {
  return {
    status: 200,
    body: {
      statistics: request.store.getStudyContextStatistics({
        studyContextId: request.studyContextId,
        now: request.query.now ?? new Date().toISOString(),
        windowStart: request.query.windowStart,
        windowEnd: request.query.windowEnd
      })
    }
  };
}

export type GetOpenLearnerModelRouteRequest = {
  readonly store: Pick<SynapsePersistenceStore, "getOpenLearnerModel">;
  readonly studyContextId: string;
  readonly query: {
    readonly now?: string;
    readonly windowStart?: string;
    readonly windowEnd?: string;
  };
};

export function getOpenLearnerModelRoute(request: GetOpenLearnerModelRouteRequest) {
  return {
    status: 200,
    body: {
      openLearnerModel: request.store.getOpenLearnerModel({
        studyContextId: request.studyContextId,
        now: request.query.now ?? new Date().toISOString(),
        windowStart: request.query.windowStart,
        windowEnd: request.query.windowEnd
      })
    }
  };
}
