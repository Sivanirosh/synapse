import type { ActivePromptContext, TeachBackAttempt } from "@synapse/domain";
import type {
  ChatTranscriptInput,
  ReviewTranscriptInput,
  TeachBackTranscriptInput,
  VoiceCaptureResult,
  VoicePipelineResult,
  VoiceTranscriptAdapter,
  VoiceTranscriptEvent,
  VoiceTranscriptRoutingResult,
  VoiceTranscriptTarget,
  VoiceTransportState
} from "@synapse/domain/voice";

export type FakeVoiceTranscriptAdapterFixture = {
  readonly state?: VoiceTransportState;
  readonly transcripts?: readonly {
    readonly id?: string;
    readonly text: string;
    readonly capturedAt?: string;
    readonly final?: boolean;
  }[];
};

export type ReviewTranscriptTargetInput = {
  readonly activeSessionId: string;
  readonly expectedPromptInstanceId: string;
  readonly getActivePromptContext: (sessionId: string) => ActivePromptContext;
  readonly appendReviewInput: (input: ReviewTranscriptInput) => void;
};

export type ChatTranscriptTargetInput = {
  readonly activeThreadId: string;
  readonly studyContextId: string;
  readonly isThreadActive: (threadId: string) => boolean;
  readonly appendChatInput: (input: ChatTranscriptInput) => void;
};

export type TeachBackTranscriptTargetInput = {
  readonly activeAttemptId: string;
  readonly getTeachBackAttempt: (attemptId: string) => TeachBackAttempt | undefined;
  readonly appendTeachBackInput: (input: TeachBackTranscriptInput) => void;
};

export function createFakeVoiceTranscriptAdapter(
  fixture: FakeVoiceTranscriptAdapterFixture = {}
): VoiceTranscriptAdapter {
  const state = fixture.state ?? "listening";

  return {
    async capture(): Promise<VoiceCaptureResult> {
      if (state === "permission-denied") {
        return {
          state,
          transcripts: [],
          error: {
            code: "permission_denied",
            message: "Microphone permission was denied"
          }
        };
      }

      if (state === "device-unavailable") {
        return {
          state,
          transcripts: [],
          error: {
            code: "device_unavailable",
            message: "No voice capture device is available"
          }
        };
      }

      return {
        state,
        transcripts: (fixture.transcripts ?? []).map((transcript, index): VoiceTranscriptEvent => ({
          id: transcript.id ?? `transcript_${index + 1}`,
          text: transcript.text,
          capturedAt: transcript.capturedAt ?? "2026-01-01T00:00:00.000Z",
          final: transcript.final ?? true,
          source: "fake"
        }))
      };
    }
  };
}

export function createReviewTranscriptTarget(input: ReviewTranscriptTargetInput): VoiceTranscriptTarget {
  return {
    name: "review",
    async routeTranscript(event: VoiceTranscriptEvent): Promise<VoiceTranscriptRoutingResult> {
      let activePrompt: ActivePromptContext;

      try {
        activePrompt = input.getActivePromptContext(input.activeSessionId);
      } catch {
        return staleReviewContext(event.id);
      }

      if (activePrompt.promptInstance.id !== input.expectedPromptInstanceId) {
        return staleReviewContext(event.id);
      }

      input.appendReviewInput({
        sessionId: input.activeSessionId,
        promptInstanceId: activePrompt.promptInstance.id,
        transcriptId: event.id,
        text: event.text
      });

      return {
        status: "routed",
        target: "review",
        transcriptId: event.id,
        sessionId: input.activeSessionId,
        promptInstanceId: activePrompt.promptInstance.id
      };
    }
  };
}

export function createTeachBackTranscriptTarget(input: TeachBackTranscriptTargetInput): VoiceTranscriptTarget {
  return {
    name: "teach-back",
    async routeTranscript(event: VoiceTranscriptEvent): Promise<VoiceTranscriptRoutingResult> {
      const attempt = input.getTeachBackAttempt(input.activeAttemptId);

      if (!attempt || attempt.status === "turn_cap_reached" || attempt.status === "completed") {
        return staleTeachBackContext(event.id);
      }

      input.appendTeachBackInput({
        attemptId: input.activeAttemptId,
        transcriptId: event.id,
        text: event.text
      });

      return {
        status: "routed",
        target: "teach-back",
        transcriptId: event.id,
        attemptId: input.activeAttemptId
      };
    }
  };
}

export function createChatTranscriptTarget(input: ChatTranscriptTargetInput): VoiceTranscriptTarget {
  return {
    name: "chat",
    async routeTranscript(event: VoiceTranscriptEvent): Promise<VoiceTranscriptRoutingResult> {
      if (!input.isThreadActive(input.activeThreadId)) {
        return staleChatContext(event.id);
      }

      input.appendChatInput({
        threadId: input.activeThreadId,
        studyContextId: input.studyContextId,
        transcriptId: event.id,
        text: event.text
      });

      return {
        status: "routed",
        target: "chat",
        transcriptId: event.id,
        threadId: input.activeThreadId,
        studyContextId: input.studyContextId
      };
    }
  };
}

export async function routeVoiceTranscripts({
  adapter,
  target
}: {
  readonly adapter: VoiceTranscriptAdapter;
  readonly target: VoiceTranscriptTarget;
}): Promise<VoicePipelineResult> {
  const capture = await adapter.capture();

  if (capture.error) {
    return {
      state: capture.state,
      results: [],
      error: capture.error
    };
  }

  return {
    state: capture.state,
    results: await Promise.all(capture.transcripts.map((transcript) => target.routeTranscript(transcript)))
  };
}

function staleReviewContext(transcriptId: string): VoiceTranscriptRoutingResult {
  return {
    status: "ignored",
    target: "review",
    transcriptId,
    warning: {
      code: "stale_review_context",
      message: "Transcript target no longer matches the active Review prompt"
    }
  };
}

function staleTeachBackContext(transcriptId: string): VoiceTranscriptRoutingResult {
  return {
    status: "ignored",
    target: "teach-back",
    transcriptId,
    warning: {
      code: "stale_teach_back_context",
      message: "Teach-back attempt is no longer active or accepting explanations"
    }
  };
}

function staleChatContext(transcriptId: string): VoiceTranscriptRoutingResult {
  return {
    status: "ignored",
    target: "chat",
    transcriptId,
    warning: {
      code: "stale_chat_context",
      message: "Transcript target no longer matches the active Chat thread"
    }
  };
}
