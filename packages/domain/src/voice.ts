export type VoiceTransportState = "idle" | "listening" | "permission-denied" | "device-unavailable";

export type VoiceTranscriptEvent = {
  readonly id: string;
  readonly text: string;
  readonly capturedAt: string;
  readonly final: boolean;
  readonly source: "fake" | "browser";
};

export type VoiceTransportErrorCode = "permission_denied" | "device_unavailable";

export type VoiceTransportError = {
  readonly code: VoiceTransportErrorCode;
  readonly message: string;
};

export type VoiceCaptureResult = {
  readonly state: VoiceTransportState;
  readonly transcripts: readonly VoiceTranscriptEvent[];
  readonly error?: VoiceTransportError;
};

export type VoiceTranscriptAdapter = {
  readonly capture: () => Promise<VoiceCaptureResult>;
};

export type ReviewTranscriptInput = {
  readonly sessionId: string;
  readonly promptInstanceId: string;
  readonly transcriptId: string;
  readonly text: string;
};

export type ChatTranscriptInput = {
  readonly threadId: string;
  readonly studyContextId: string;
  readonly transcriptId: string;
  readonly text: string;
};

export type TeachBackTranscriptInput = {
  readonly attemptId: string;
  readonly transcriptId: string;
  readonly text: string;
};

export type VoiceTranscriptRoutingWarning = {
  readonly code: "stale_review_context" | "stale_chat_context" | "stale_teach_back_context";
  readonly message: string;
};

export type VoiceTranscriptRoutingResult =
  | {
      readonly status: "routed";
      readonly target: "review";
      readonly transcriptId: string;
      readonly sessionId: string;
      readonly promptInstanceId: string;
    }
  | {
      readonly status: "routed";
      readonly target: "chat";
      readonly transcriptId: string;
      readonly threadId: string;
      readonly studyContextId: string;
    }
  | {
      readonly status: "routed";
      readonly target: "teach-back";
      readonly transcriptId: string;
      readonly attemptId: string;
    }
  | {
      readonly status: "ignored";
      readonly target: "review" | "chat" | "teach-back";
      readonly transcriptId: string;
      readonly warning: VoiceTranscriptRoutingWarning;
    };

export type VoiceTranscriptTarget = {
  readonly name: "review" | "chat" | "teach-back";
  readonly routeTranscript: (event: VoiceTranscriptEvent) => Promise<VoiceTranscriptRoutingResult>;
};

export type VoicePipelineResult = {
  readonly state: VoiceTransportState;
  readonly results: readonly VoiceTranscriptRoutingResult[];
  readonly error?: VoiceTransportError;
};
