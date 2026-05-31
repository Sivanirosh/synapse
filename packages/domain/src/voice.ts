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

export type VoiceTranscriptRoutingWarning = {
  readonly code: "stale_review_context";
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
      readonly status: "ignored";
      readonly target: "review";
      readonly transcriptId: string;
      readonly warning: VoiceTranscriptRoutingWarning;
    };

export type VoiceTranscriptTarget = {
  readonly name: "review";
  readonly routeTranscript: (event: VoiceTranscriptEvent) => Promise<VoiceTranscriptRoutingResult>;
};

export type VoicePipelineResult = {
  readonly state: VoiceTransportState;
  readonly results: readonly VoiceTranscriptRoutingResult[];
  readonly error?: VoiceTransportError;
};
