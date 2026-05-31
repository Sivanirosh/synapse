export type AgentRuntimeJsonPrimitive = string | number | boolean | null;
export type AgentRuntimeJsonValue =
  | AgentRuntimeJsonPrimitive
  | AgentRuntimeJsonObject
  | readonly AgentRuntimeJsonValue[];
export type AgentRuntimeJsonObject = {
  readonly [key: string]: AgentRuntimeJsonValue;
};

export type AgentRuntimeStatus = "completed" | "interrupted" | "waiting-for-approval";

export type AgentRuntimeStartInput = {
  readonly workflowId: string;
  readonly studyContextId?: string;
  readonly threadId?: string;
  readonly userTurn: string;
  readonly metadata?: AgentRuntimeJsonObject;
};

export type AgentRuntimeContinueInput = {
  readonly threadId: string;
  readonly checkpointId?: string;
  readonly resume: AgentRuntimeResumeSignal;
  readonly metadata?: AgentRuntimeJsonObject;
};

export type AgentRuntimeResumeSignal =
  | {
      readonly type: "user-turn";
      readonly userTurn: string;
    }
  | {
      readonly type: "tool-result";
      readonly toolCallId: string;
      readonly result: AgentRuntimeJsonObject;
    }
  | {
      readonly type: "approval-decision";
      readonly approvalRequestId: string;
      readonly approved: boolean;
      readonly decidedAt?: string;
      readonly reason?: string;
    };

export type AgentRuntimeCheckpointQuery = {
  readonly threadId: string;
};

export type AgentRuntimeApprovalRequest = {
  readonly id: string;
  readonly requiredFor: "commit-tool" | "ratification";
  readonly toolCallId: string;
  readonly toolName: string;
  readonly proposedAction: string;
  readonly arguments: AgentRuntimeJsonObject;
};

export type AgentRuntimeToolMutationClass = "read" | "proposal" | "commit";

export type AgentRuntimeEventBase = {
  readonly id: string;
  readonly workflowId: string;
  readonly threadId: string;
  readonly checkpointId: string;
  readonly createdAt: string;
  readonly studyContextId?: string;
};

export type AgentRuntimeOutputEvent = AgentRuntimeEventBase & {
  readonly type: "output";
  readonly text: string;
};

export type AgentRuntimeToolRequestEvent = AgentRuntimeEventBase & {
  readonly type: "tool-request";
  readonly toolCallId: string;
  readonly toolName: string;
  readonly arguments: AgentRuntimeJsonObject;
};

export type AgentRuntimeToolResultEvent = AgentRuntimeEventBase & {
  readonly type: "tool-result";
  readonly toolCallId: string;
  readonly toolName: string;
  readonly mutationClass: AgentRuntimeToolMutationClass;
  readonly result: AgentRuntimeJsonObject;
};

export type AgentRuntimeToolErrorEvent = AgentRuntimeEventBase & {
  readonly type: "tool-error";
  readonly toolCallId: string;
  readonly toolName: string;
  readonly errorCode: string;
  readonly message: string;
};

export type AgentRuntimeInterruptEvent = AgentRuntimeEventBase & {
  readonly type: "interrupt";
  readonly reason: string;
  readonly resumable: boolean;
};

export type AgentRuntimeApprovalRequestEvent = AgentRuntimeEventBase & {
  readonly type: "approval-request";
  readonly approval: AgentRuntimeApprovalRequest;
};

export type AgentRuntimeEvent =
  | AgentRuntimeOutputEvent
  | AgentRuntimeToolRequestEvent
  | AgentRuntimeToolResultEvent
  | AgentRuntimeToolErrorEvent
  | AgentRuntimeInterruptEvent
  | AgentRuntimeApprovalRequestEvent;

export type AgentRuntimeResult = {
  readonly threadId: string;
  readonly checkpointId: string;
  readonly status: AgentRuntimeStatus;
  readonly events: readonly AgentRuntimeEvent[];
};

export type AgentRuntimeCheckpoint = {
  readonly threadId: string;
  readonly checkpointId: string;
  readonly workflowId: string;
  readonly studyContextId?: string;
  readonly userTurn: string;
  readonly metadata?: AgentRuntimeJsonObject;
  readonly status: AgentRuntimeStatus;
  readonly events: readonly AgentRuntimeEvent[];
  readonly updatedAt: string;
};

export type AgentRuntime = {
  readonly startWorkflow: (input: AgentRuntimeStartInput) => Promise<AgentRuntimeResult>;
  readonly continueWorkflow: (input: AgentRuntimeContinueInput) => Promise<AgentRuntimeResult>;
  readonly getCheckpoint: (query: AgentRuntimeCheckpointQuery) => AgentRuntimeCheckpoint | undefined;
};

export class AgentRuntimeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AgentRuntimeError";
  }
}
