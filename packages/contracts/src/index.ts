export type HealthStatus = {
  readonly status: "ok";
  readonly app: "synapse";
};

export type ContractJsonPrimitive = string | number | boolean | null;
export type ContractJsonValue =
  | ContractJsonPrimitive
  | ContractJsonObject
  | readonly ContractJsonValue[];
export type ContractJsonObject = {
  readonly [key: string]: ContractJsonValue;
};

export type ChatTurnEvent =
  | {
      readonly kind: "grounded-response";
      readonly text: string;
    }
  | {
      readonly kind: "tool-result";
      readonly toolName: string;
      readonly mutationClass: "read";
      readonly result: ContractJsonObject;
    }
  | {
      readonly kind: "proposal";
      readonly toolName: string;
      readonly mutationClass: "proposal";
      readonly result: ContractJsonObject;
    }
  | {
      readonly kind: "approval-request";
      readonly approval: {
        readonly id: string;
        readonly requiredFor: "commit-tool" | "ratification";
        readonly toolCallId: string;
        readonly toolName: string;
        readonly proposedAction: string;
        readonly arguments: ContractJsonObject;
      };
    }
  | {
      readonly kind: "tutor-turn";
      readonly move: "hint" | "socratic_question" | "worked_example" | "answer_reveal";
      readonly message: string;
      readonly retrievalFacetId: string;
      readonly promptInstanceId: string;
    };

export type ChatTurnResponse = {
  readonly studyContextId: string;
  readonly threadId: string;
  readonly checkpointId: string;
  readonly events: readonly ChatTurnEvent[];
};

export type ChatSurfaceSnapshot = {
  readonly groundedAnswer: string;
  readonly proposalTitle: string;
  readonly approvalTitle: string;
  readonly tutorTurn: string;
};

export type VoiceSurfaceSnapshot = {
  readonly states: readonly {
    readonly label: string;
    readonly state: "idle" | "listening" | "permission-denied" | "device-unavailable" | "transcript-ready";
  }[];
};

export type MvpWorkflowSnapshot = {
  readonly studyContext: {
    readonly id: string;
    readonly name: string;
    readonly mode: "personal" | "course-exam";
    readonly studyLanguage: string;
  };
  readonly source: {
    readonly id: string;
    readonly status: "normalized" | "error";
    readonly contentType: "text/plain" | "text/markdown";
    readonly chunkCount: number;
  };
  readonly ratification: {
    readonly candidateId: string;
    readonly retrievalFacetId: string;
    readonly status: "ratified";
    readonly pendingVisible: boolean;
    readonly declinedVisible: boolean;
  };
  readonly review: {
    readonly tutorMove: "hint" | "socratic_question" | "worked_example" | "answer_reveal";
    readonly directAnswerWithheld: boolean;
    readonly calibrationOutcome: string;
    readonly memoryRating: string;
  };
  readonly scheduler: {
    readonly adapter: string;
    readonly reps: number;
    readonly rating: string;
    readonly due: string;
  };
  readonly statistics: {
    readonly reviewVolume: number;
    readonly calibrationRate: number;
    readonly openLearnerModelConcepts: number;
  };
  readonly edgeStates: {
    readonly provenanceIneligible: boolean;
    readonly ratificationPending: boolean;
    readonly ratificationDeclined: boolean;
  };
  readonly reconciliation: {
    readonly optimisticState: string;
    readonly authoritativeState: string;
  };
};

export const contractsPackage = {
  name: "@synapse/contracts",
  owns: "Frontend-consumable API shapes"
} as const;
