import type { ChatTurnEvent, ChatTurnResponse, ContractJsonObject, HealthStatus } from "@synapse/contracts";
import {
  FlashcardRatificationError,
  LearningCopilotProposalError,
  LearningCopilotTutorError,
  ReviewSessionError,
  nextTutorTurn,
  proposeLearningCopilotFromSource,
  type SynapsePersistenceStore
} from "@synapse/adapters";
import type { AgentRuntime, AgentRuntimeEvent } from "@synapse/domain/agent-runtime";
import type { ModelGateway } from "@synapse/domain/model-gateway";
import type { ToolExecutionResult, ToolRegistry } from "@synapse/domain/tool-registry";

export const serverPackage = {
  name: "@synapse/server",
  owns: "Local process surface"
} as const;

export function createHealthStatus(): HealthStatus {
  return {
    status: "ok",
    app: "synapse"
  };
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
  const events: ChatTurnEvent[] = [];

  for (const event of runtimeResult.events) {
    if (event.type === "output") {
      events.push({
        kind: "grounded-response",
        text: event.text
      });
    } else if (event.type === "tool-request") {
      const result = await request.toolRegistry.execute({
        toolName: event.toolName,
        scope: {
          studyContextId: request.studyContextId,
          now: request.body.now
        },
        arguments: event.arguments
      });

      events.push(mapToolResult(result));
    } else if (event.type === "approval-request") {
      events.push(mapApprovalRequest(event));
    }
  }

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
    readonly ratifiedAt?: string;
  };
};

export function ratifyRetrievalFacetRoute(request: RatifyRetrievalFacetRouteRequest) {
  try {
    const retrievalFacet = request.store.ratifyRetrievalFacet({
      candidateId: request.candidateId,
      ratifiedAt: request.body.ratifiedAt ?? new Date().toISOString()
    });

    return {
      status: 201,
      body: {
        retrievalFacet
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
