import {
  AgentRuntimeError,
  type AgentRuntime,
  type AgentRuntimeApprovalRequest,
  type AgentRuntimeCheckpoint,
  type AgentRuntimeContinueInput,
  type AgentRuntimeEvent,
  type AgentRuntimeEventBase,
  type AgentRuntimeJsonObject,
  type AgentRuntimeResult,
  type AgentRuntimeStartInput,
  type AgentRuntimeStatus
} from "@synapse/domain/agent-runtime";
import type { NormalizedSourceRecord, RetrievalFacet, SourceChunk, StudyContext } from "@synapse/domain";
import {
  ModelGatewayError,
  type ModelGateway,
  type ModelGatewayAgentTurnResult,
  type ModelGatewayChunk
} from "@synapse/domain/model-gateway";
import { ToolRegistryError, type ToolApproval, type ToolRegistry } from "@synapse/domain/tool-registry";
import { streamAgentTurnWithModelGateway } from "./model-gateway.ts";

export type DeterministicAgentRuntimeOutputEvent = {
  readonly type: "output";
  readonly text: string;
};

export type DeterministicAgentRuntimeToolRequestEvent = {
  readonly type: "tool-request";
  readonly toolCallId: string;
  readonly toolName: string;
  readonly arguments: AgentRuntimeJsonObject;
};

export type DeterministicAgentRuntimeToolResultEvent = {
  readonly type: "tool-result";
  readonly toolCallId: string;
  readonly toolName: string;
  readonly mutationClass: "read" | "proposal" | "commit";
  readonly result: AgentRuntimeJsonObject;
};

export type DeterministicAgentRuntimeToolErrorEvent = {
  readonly type: "tool-error";
  readonly toolCallId: string;
  readonly toolName: string;
  readonly errorCode: string;
  readonly message: string;
};

export type DeterministicAgentRuntimeInterruptEvent = {
  readonly type: "interrupt";
  readonly reason: string;
  readonly resumable: boolean;
};

export type DeterministicAgentRuntimeApprovalRequestEvent = {
  readonly type: "approval-request";
  readonly approval: AgentRuntimeApprovalRequest;
};

export type DeterministicAgentRuntimeEvent =
  | DeterministicAgentRuntimeOutputEvent
  | DeterministicAgentRuntimeToolRequestEvent
  | DeterministicAgentRuntimeToolResultEvent
  | DeterministicAgentRuntimeToolErrorEvent
  | DeterministicAgentRuntimeInterruptEvent
  | DeterministicAgentRuntimeApprovalRequestEvent;

export type DeterministicAgentRuntimeFixture = {
  readonly startEvents?: readonly DeterministicAgentRuntimeEvent[];
  readonly continueEvents?: readonly DeterministicAgentRuntimeEvent[];
  readonly now?: string;
};

export type ModelBackedAgentRuntimeStore = {
  readonly getStudyContext: (studyContextId: string) => StudyContext | undefined;
  readonly listNormalizedSources: (studyContextId: string) => NormalizedSourceRecord[];
  readonly listSourceChunks: (sourceId: string) => SourceChunk[];
  readonly listScheduledRetrievalFacets: (studyContextId: string) => RetrievalFacet[];
};

export type ModelBackedAgentRuntimeOptions = {
  readonly store: ModelBackedAgentRuntimeStore;
  readonly modelGateway: ModelGateway;
  readonly toolRegistry?: ToolRegistry;
  readonly model?: string;
  readonly timeoutMs?: number;
  readonly now?: () => string;
};

const DEFAULT_NOW = "2026-01-01T00:00:00.000Z";
const DEFAULT_CHAT_MODEL = "local-learning-copilot-chat";
const DEFAULT_CHAT_TIMEOUT_MS = 45_000;

export function createDeterministicAgentRuntime(fixture: DeterministicAgentRuntimeFixture = {}): AgentRuntime {
  const checkpoints = new Map<string, AgentRuntimeCheckpoint>();
  const now = fixture.now ?? DEFAULT_NOW;

  return {
    async startWorkflow(input: AgentRuntimeStartInput): Promise<AgentRuntimeResult> {
      assertStartInput(input);

      const threadId = input.threadId ?? `thread_${hashString(stableJson(input))}`;
      const checkpointId = `checkpoint_${hashString(`${threadId}:start:${stableJson(fixture.startEvents ?? [])}`)}`;
      const events = enrichEvents({
        events: fixture.startEvents ?? [],
        workflowId: input.workflowId,
        studyContextId: input.studyContextId,
        threadId,
        checkpointId,
        now,
        sequencePrefix: "start"
      });
      const status = inferStatus(events);

      checkpoints.set(threadId, {
        threadId,
        checkpointId,
        workflowId: input.workflowId,
        studyContextId: input.studyContextId,
        userTurn: input.userTurn,
        metadata: input.metadata,
        status,
        events,
        updatedAt: now
      });

      return { threadId, checkpointId, status, events };
    },
    async continueWorkflow(input: AgentRuntimeContinueInput): Promise<AgentRuntimeResult> {
      const checkpoint = checkpoints.get(input.threadId);

      if (!checkpoint) {
        throw new AgentRuntimeError(`Agent Runtime thread ${input.threadId} does not have a checkpoint`);
      }

      const checkpointId = `checkpoint_${hashString(`${input.threadId}:continue:${stableJson(input.resume)}`)}`;
      const events = enrichEvents({
        events: fixture.continueEvents ?? [],
        workflowId: checkpoint.workflowId,
        studyContextId: checkpoint.studyContextId,
        threadId: input.threadId,
        checkpointId,
        now,
        sequencePrefix: "continue"
      });
      const status = inferStatus(events);
      const nextCheckpoint: AgentRuntimeCheckpoint = {
        ...checkpoint,
        checkpointId,
        metadata: input.metadata ?? checkpoint.metadata,
        status,
        events,
        updatedAt: now
      };

      checkpoints.set(input.threadId, nextCheckpoint);

      return { threadId: input.threadId, checkpointId, status, events };
    },
    getCheckpoint({ threadId }) {
      return checkpoints.get(threadId);
    }
  };
}

export function createModelBackedAgentRuntime(options: ModelBackedAgentRuntimeOptions): AgentRuntime {
  const checkpoints = new Map<string, AgentRuntimeCheckpoint>();

  async function runWorkflow(input: AgentRuntimeStartInput): Promise<AgentRuntimeResult> {
    assertStartInput(input);

    const now = options.now?.() ?? new Date().toISOString();
    const threadId = input.threadId ?? `thread_${hashString(stableJson(input))}`;
    const checkpointId = `checkpoint_${hashString(`${threadId}:${now}:${input.userTurn}`)}`;
    const studyContext = input.studyContextId ? options.store.getStudyContext(input.studyContextId) : undefined;
    const sourceAnchorIds = readReviewAnchorSourceIds(input.metadata);
    const sources = input.studyContextId
      ? buildGroundingSources(options.store, input.studyContextId, sourceAnchorIds)
      : [];
    const retrievalFacets = input.studyContextId
      ? options.store.listScheduledRetrievalFacets(input.studyContextId).slice(0, 8).map(toPromptFacet)
      : [];
    const reviewAnchor = readReviewAnchorSummary(input.metadata);

    let response: ModelGatewayAgentTurnResult;

    try {
      response = await streamAgentTurnWithModelGateway(options.modelGateway, {
        model: options.model ?? DEFAULT_CHAT_MODEL,
        system:
          "You are Synapse's grounded learning copilot. Answer the learner using only the supplied Study Context, source snippets, Retrieval Facets, and review anchor. Be concise, pedagogical, and actionable. Do not merely state what you can do. If the learner asks for revision help, give a concrete mini-plan using named concepts from the supplied context. You may prepare proposals, but you must not claim to change scheduling, FSRS state, review history, or durable Learning truth directly. If the supplied context is insufficient, say what source is missing.",
        user: {
          workflowId: input.workflowId,
          userTurn: input.userTurn,
          studyContext: studyContext as unknown as AgentRuntimeJsonObject,
          reviewAnchor: (reviewAnchor ?? null) as unknown as AgentRuntimeJsonObject | null,
          sources: sources as unknown as readonly AgentRuntimeJsonObject[],
          retrievalFacets: retrievalFacets as unknown as readonly AgentRuntimeJsonObject[]
        },
        toolCallPolicy: options.toolRegistry ? "allow" : "none",
        timeoutMs: options.timeoutMs ?? DEFAULT_CHAT_TIMEOUT_MS,
        metadata: {
          studyContextId: input.studyContextId ?? null,
          workflowId: input.workflowId,
          threadId,
          route: readString(input.metadata?.route) ?? "agent-runtime"
        }
      });
    } catch (error) {
      throw new AgentRuntimeError(
        error instanceof ModelGatewayError
          ? error.message
          : `Local chat model failed: ${error instanceof Error ? error.message : String(error)}`
      );
    }

    const events = await modelResponseToRuntimeEvents({
      response,
      toolRegistry: options.toolRegistry,
      workflowId: input.workflowId,
      studyContextId: input.studyContextId,
      threadId,
      checkpointId,
      now,
      fallbackText: fallbackGroundedText(input.workflowId)
    });
    const status = inferStatus(events);
    const checkpoint: AgentRuntimeCheckpoint = {
      threadId,
      checkpointId,
      workflowId: input.workflowId,
      studyContextId: input.studyContextId,
      userTurn: input.userTurn,
      metadata: input.metadata,
      status,
      events,
      updatedAt: now
    };

    checkpoints.set(threadId, checkpoint);
    return { threadId, checkpointId, status, events };
  }

  return {
    startWorkflow: runWorkflow,
    async continueWorkflow(input) {
      const checkpoint = checkpoints.get(input.threadId);

      if (!checkpoint) {
        throw new AgentRuntimeError(`Agent Runtime thread ${input.threadId} does not have a checkpoint`);
      }

      if (input.resume.type === "approval-decision") {
        const now = options.now?.() ?? new Date().toISOString();
        const checkpointId = `checkpoint_${hashString(`${input.threadId}:approval:${stableJson(input.resume)}:${now}`)}`;
        const events = await resumeApprovalDecision({
          checkpoint,
          checkpointId,
          resume: input.resume,
          toolRegistry: options.toolRegistry,
          now
        });
        const status = inferStatus(events);
        const nextCheckpoint: AgentRuntimeCheckpoint = {
          ...checkpoint,
          checkpointId,
          metadata: input.metadata ?? checkpoint.metadata,
          status,
          events,
          updatedAt: now
        };

        checkpoints.set(input.threadId, nextCheckpoint);
        return { threadId: input.threadId, checkpointId, status, events };
      }

      if (input.resume.type === "user-turn") {
        return runWorkflow({
          workflowId: checkpoint.workflowId,
          studyContextId: checkpoint.studyContextId,
          threadId: input.threadId,
          userTurn: input.resume.userTurn,
          metadata: input.metadata ?? checkpoint.metadata
        });
      }

      throw new AgentRuntimeError("Model-backed Agent Runtime cannot resume from external tool results");
    },
    getCheckpoint({ threadId }) {
      return checkpoints.get(threadId);
    }
  };
}

async function modelResponseToRuntimeEvents({
  response,
  toolRegistry,
  workflowId,
  studyContextId,
  threadId,
  checkpointId,
  now,
  fallbackText
}: {
  readonly response: ModelGatewayAgentTurnResult;
  readonly toolRegistry?: ToolRegistry;
  readonly workflowId: string;
  readonly studyContextId?: string;
  readonly threadId: string;
  readonly checkpointId: string;
  readonly now: string;
  readonly fallbackText: string;
}): Promise<AgentRuntimeEvent[]> {
  const events: AgentRuntimeEvent[] = [];
  const base = {
    workflowId,
    studyContextId,
    threadId,
    checkpointId,
    createdAt: now
  };
  const text = response.text.trim();

  if (text.length > 0) {
    events.push({
      ...base,
      id: `${checkpointId}_output`,
      type: "output",
      text
    });
  }

  let toolIndex = 0;

  for (const chunk of response.chunks) {
    if (chunk.type !== "tool-call") continue;

    toolIndex += 1;
    events.push(
      ...(await executeModelToolCall({
        chunk,
        toolRegistry,
        base,
        eventIdPrefix: `${checkpointId}_tool_${toolIndex}`
      }))
    );
  }

  if (events.length === 0) {
    events.push({
      ...base,
      id: `${checkpointId}_fallback_output`,
      type: "output",
      text: fallbackText
    });
  }

  return events;
}

async function executeModelToolCall({
  chunk,
  toolRegistry,
  base,
  eventIdPrefix
}: {
  readonly chunk: Extract<ModelGatewayChunk, { readonly type: "tool-call" }>;
  readonly toolRegistry?: ToolRegistry;
  readonly base: Omit<AgentRuntimeEventBase, "id" | "type">;
  readonly eventIdPrefix: string;
}): Promise<AgentRuntimeEvent[]> {
  const argumentsObject = parseToolArguments(chunk.argumentsJson, chunk.toolName);
  const tool = toolRegistry?.listTools().find((candidate) => candidate.name === chunk.toolName);
  const toolCallId = `${eventIdPrefix}_${hashString(`${chunk.toolName}:${chunk.argumentsJson}`)}`;

  if (!toolRegistry || !tool) {
    return [
      {
        ...base,
        id: `${eventIdPrefix}_error`,
        type: "tool-error",
        toolCallId,
        toolName: chunk.toolName,
        errorCode: "tool_not_registered",
        message: `Tool ${chunk.toolName} is not available to the Agent Runtime`
      }
    ];
  }

  if (tool.mutationClass === "commit") {
    return [
      {
        ...base,
        id: `${eventIdPrefix}_approval`,
        type: "approval-request",
        approval: {
          id: `${eventIdPrefix}_approval_request`,
          requiredFor: chunk.toolName === "retrievalFacet.ratify" ? "ratification" : "commit-tool",
          toolCallId,
          toolName: chunk.toolName,
          proposedAction: `Approve ${chunk.toolName}`,
          arguments: argumentsObject
        }
      }
    ];
  }

  try {
    const result = await toolRegistry.execute({
      toolName: chunk.toolName,
      scope: {
        studyContextId: base.studyContextId,
        now: base.createdAt
      },
      arguments: argumentsObject
    });

    return [
      {
        ...base,
        id: `${eventIdPrefix}_result`,
        type: "tool-result",
        toolCallId,
        toolName: result.toolName,
        mutationClass: result.mutationClass,
        result: result.result
      }
    ];
  } catch (error) {
    return [
      {
        ...base,
        id: `${eventIdPrefix}_error`,
        type: "tool-error",
        toolCallId,
        toolName: chunk.toolName,
        errorCode: error instanceof ToolRegistryError ? error.code : "tool_failed",
        message: error instanceof Error ? error.message : String(error)
      }
    ];
  }
}

async function resumeApprovalDecision({
  checkpoint,
  checkpointId,
  resume,
  toolRegistry,
  now
}: {
  readonly checkpoint: AgentRuntimeCheckpoint;
  readonly checkpointId: string;
  readonly resume: Extract<AgentRuntimeContinueInput["resume"], { readonly type: "approval-decision" }>;
  readonly toolRegistry?: ToolRegistry;
  readonly now: string;
}): Promise<AgentRuntimeEvent[]> {
  const approvalEvent = checkpoint.events.find(
    (event): event is Extract<AgentRuntimeEvent, { readonly type: "approval-request" }> =>
      event.type === "approval-request" && event.approval.id === resume.approvalRequestId
  );
  const base = {
    workflowId: checkpoint.workflowId,
    studyContextId: checkpoint.studyContextId,
    threadId: checkpoint.threadId,
    checkpointId,
    createdAt: now
  };

  if (!approvalEvent) {
    return [
      {
        ...base,
        id: `${checkpointId}_approval_missing`,
        type: "tool-error",
        toolCallId: resume.approvalRequestId,
        toolName: "approval",
        errorCode: "approval_not_found",
        message: "Approval request could not be found for this checkpoint"
      }
    ];
  }

  if (!resume.approved) {
    return [
      {
        ...base,
        id: `${checkpointId}_approval_denied`,
        type: "output",
        text: `Approval denied; no durable action was taken.${resume.reason ? ` Reason: ${resume.reason}` : ""}`
      }
    ];
  }

  if (!toolRegistry) {
    return [
      {
        ...base,
        id: `${checkpointId}_approval_no_registry`,
        type: "tool-error",
        toolCallId: approvalEvent.approval.toolCallId,
        toolName: approvalEvent.approval.toolName,
        errorCode: "tool_registry_unavailable",
        message: "Agent Runtime cannot execute an approved Commit tool without a Tool Registry"
      }
    ];
  }

  const approval: ToolApproval = {
    approvalRequestId: approvalEvent.approval.id,
    approved: true,
    approvedBy: "learner",
    approvedAt: resume.decidedAt ?? now,
    toolName: approvalEvent.approval.toolName
  };

  try {
    const result = await toolRegistry.execute({
      toolName: approvalEvent.approval.toolName,
      scope: {
        studyContextId: checkpoint.studyContextId,
        now
      },
      approval,
      arguments: withDefaultCommitArguments(approvalEvent.approval.arguments, now)
    });

    return [
      {
        ...base,
        id: `${checkpointId}_commit_result`,
        type: "tool-result",
        toolCallId: approvalEvent.approval.toolCallId,
        toolName: result.toolName,
        mutationClass: result.mutationClass,
        result: result.result
      }
    ];
  } catch (error) {
    return [
      {
        ...base,
        id: `${checkpointId}_commit_error`,
        type: "tool-error",
        toolCallId: approvalEvent.approval.toolCallId,
        toolName: approvalEvent.approval.toolName,
        errorCode: error instanceof ToolRegistryError ? error.code : "tool_failed",
        message: error instanceof Error ? error.message : String(error)
      }
    ];
  }
}

function withDefaultCommitArguments(argumentsObject: AgentRuntimeJsonObject, now: string): AgentRuntimeJsonObject {
  if (typeof argumentsObject.ratifiedAt === "string") return argumentsObject;
  return {
    ...argumentsObject,
    ratifiedAt: now
  };
}

function parseToolArguments(argumentsJson: string, toolName: string): AgentRuntimeJsonObject {
  try {
    const value = JSON.parse(argumentsJson);
    if (value && typeof value === "object" && !Array.isArray(value)) {
      return value as AgentRuntimeJsonObject;
    }
  } catch {
    // handled below
  }

  throw new AgentRuntimeError(`Model called ${toolName} with invalid JSON arguments`);
}

function assertStartInput(input: AgentRuntimeStartInput) {
  if (typeof input.workflowId !== "string" || input.workflowId.trim().length === 0) {
    throw new AgentRuntimeError("Agent Runtime workflowId is required");
  }

  if (typeof input.userTurn !== "string" || input.userTurn.trim().length === 0) {
    throw new AgentRuntimeError("Agent Runtime userTurn is required");
  }
}

function buildGroundingSources(
  store: ModelBackedAgentRuntimeStore,
  studyContextId: string,
  sourceAnchorIds: readonly string[]
) {
  const allowed = sourceAnchorIds.length > 0 ? new Set(sourceAnchorIds) : undefined;

  return store
    .listNormalizedSources(studyContextId)
    .filter((source) => !allowed || allowed.has(source.id))
    .slice(0, 6)
    .map((source) => {
      const chunks = store
        .listSourceChunks(source.id)
        .slice(0, 8)
        .map((chunk) => ({
          id: chunk.id,
          headingPath: chunk.headingPath,
          text: truncate(chunk.text, 1_200)
        }));

      return {
        id: source.id,
        title: source.title ?? "Untitled source",
        contentType: source.contentType,
        text: truncate(source.normalizedText, 2_400),
        chunks
      };
    });
}

function toPromptFacet(facet: RetrievalFacet) {
  return {
    id: facet.id,
    expectedRecall: facet.expectedRecall,
    answerKey: facet.answerKey,
    promptFormat: facet.promptFormatPolicy.primary,
    sourceAnchorIds: facet.sourceAnchorIds,
    schedulerState: {
      state: facet.schedulerState.state,
      due: facet.schedulerState.due,
      reps: facet.schedulerState.reps,
      lapses: facet.schedulerState.lapses
    }
  };
}

function readReviewAnchorSourceIds(metadata: AgentRuntimeStartInput["metadata"]): string[] {
  const reviewAnchor = readRecord(metadata?.reviewAnchor);
  const sourceAnchorIds = reviewAnchor?.sourceAnchorIds;

  return Array.isArray(sourceAnchorIds)
    ? sourceAnchorIds.filter((value): value is string => typeof value === "string")
    : [];
}

function readReviewAnchorSummary(metadata: AgentRuntimeStartInput["metadata"]) {
  const reviewAnchor = readRecord(metadata?.reviewAnchor);
  if (!reviewAnchor) return undefined;

  return {
    sessionId: readString(reviewAnchor.sessionId),
    promptInstanceId: readString(reviewAnchor.promptInstanceId),
    learnerResponseId: readString(reviewAnchor.learnerResponseId),
    feedbackVerdictId: readString(reviewAnchor.feedbackVerdictId),
    promptText: readString(reviewAnchor.promptText),
    expectedAnswer: readString(reviewAnchor.expectedAnswer),
    learnerResponse: readRecord(reviewAnchor.learnerResponse),
    feedback: readRecord(reviewAnchor.feedback),
    sourceAnchorIds: readReviewAnchorSourceIds(metadata)
  };
}

function readRecord(value: unknown): Record<string, unknown> | undefined {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

function readString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : undefined;
}

function fallbackGroundedText(workflowId: string): string {
  return workflowId === "review-follow-up-chat"
    ? "I can use the review answer, feedback verdict, and source anchors to clarify the misconception."
    : "I can read this Study Context and ground the answer without changing Learning truth directly.";
}

function truncate(value: string, maxLength: number): string {
  return value.length <= maxLength ? value : `${value.slice(0, maxLength)}...`;
}

function enrichEvents({
  events,
  workflowId,
  studyContextId,
  threadId,
  checkpointId,
  now,
  sequencePrefix
}: {
  readonly events: readonly DeterministicAgentRuntimeEvent[];
  readonly workflowId: string;
  readonly studyContextId?: string;
  readonly threadId: string;
  readonly checkpointId: string;
  readonly now: string;
  readonly sequencePrefix: string;
}): AgentRuntimeEvent[] {
  return events.map((event, index) => {
    const base = {
      id: `runtime_event_${hashString(`${threadId}:${checkpointId}:${sequencePrefix}:${index}`)}`,
      workflowId,
      studyContextId,
      threadId,
      checkpointId,
      createdAt: now
    };

    return { ...base, ...event };
  });
}

function inferStatus(events: readonly AgentRuntimeEvent[]): AgentRuntimeStatus {
  if (events.some((event) => event.type === "approval-request")) {
    return "waiting-for-approval";
  }

  if (events.some((event) => event.type === "interrupt")) {
    return "interrupted";
  }

  return "completed";
}

function stableJson(value: unknown): string {
  return JSON.stringify(sortJson(value));
}

function sortJson(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(sortJson);
  }

  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value)
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([key, item]) => [key, sortJson(item)])
    );
  }

  return value;
}

function hashString(value: string): string {
  let hash = 0x811c9dc5;

  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }

  return (hash >>> 0).toString(16).padStart(8, "0");
}
