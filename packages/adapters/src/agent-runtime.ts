import {
  AgentRuntimeError,
  type AgentRuntime,
  type AgentRuntimeApprovalRequest,
  type AgentRuntimeCheckpoint,
  type AgentRuntimeContinueInput,
  type AgentRuntimeEvent,
  type AgentRuntimeJsonObject,
  type AgentRuntimeResult,
  type AgentRuntimeStartInput,
  type AgentRuntimeStatus
} from "@synapse/domain/agent-runtime";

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
  | DeterministicAgentRuntimeInterruptEvent
  | DeterministicAgentRuntimeApprovalRequestEvent;

export type DeterministicAgentRuntimeFixture = {
  readonly startEvents?: readonly DeterministicAgentRuntimeEvent[];
  readonly continueEvents?: readonly DeterministicAgentRuntimeEvent[];
  readonly now?: string;
};

const DEFAULT_NOW = "2026-01-01T00:00:00.000Z";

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

function assertStartInput(input: AgentRuntimeStartInput) {
  if (typeof input.workflowId !== "string" || input.workflowId.trim().length === 0) {
    throw new AgentRuntimeError("Agent Runtime workflowId is required");
  }

  if (typeof input.userTurn !== "string" || input.userTurn.trim().length === 0) {
    throw new AgentRuntimeError("Agent Runtime userTurn is required");
  }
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
