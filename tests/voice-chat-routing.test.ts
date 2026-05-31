import { describe, expect, it } from "vitest";
import {
  createChatTranscriptTarget,
  createFakeVoiceTranscriptAdapter,
  routeVoiceTranscripts
} from "@synapse/adapters";

describe("Voice pipeline Chat routing", () => {
  it("routes Transcript events into the active Chat input target", async () => {
    const chatInput: unknown[] = [];

    const result = await routeVoiceTranscripts({
      adapter: createFakeVoiceTranscriptAdapter({
        transcripts: [
          {
            id: "transcript_chat_1",
            text: "Explain the weak retrieval facet.",
            capturedAt: "2026-01-02T08:31:00.000Z"
          }
        ]
      }),
      target: createChatTranscriptTarget({
        activeThreadId: "thread-1",
        studyContextId: "ctx-1",
        isThreadActive(threadId) {
          return threadId === "thread-1";
        },
        appendChatInput(input) {
          chatInput.push(input);
        }
      })
    });

    expect(result.results).toEqual([
      expect.objectContaining({
        status: "routed",
        target: "chat",
        transcriptId: "transcript_chat_1",
        threadId: "thread-1",
        studyContextId: "ctx-1"
      })
    ]);
    expect(chatInput).toEqual([
      {
        threadId: "thread-1",
        studyContextId: "ctx-1",
        transcriptId: "transcript_chat_1",
        text: "Explain the weak retrieval facet."
      }
    ]);
  });

  it("ignores stale or inactive Chat context with a visible warning result", async () => {
    const chatInput: unknown[] = [];

    const result = await routeVoiceTranscripts({
      adapter: createFakeVoiceTranscriptAdapter({
        transcripts: [
          {
            id: "transcript_chat_2",
            text: "This should not be sent.",
            capturedAt: "2026-01-02T08:31:00.000Z"
          }
        ]
      }),
      target: createChatTranscriptTarget({
        activeThreadId: "thread-stale",
        studyContextId: "ctx-1",
        isThreadActive() {
          return false;
        },
        appendChatInput(input) {
          chatInput.push(input);
        }
      })
    });

    expect(result.results).toEqual([
      {
        status: "ignored",
        target: "chat",
        transcriptId: "transcript_chat_2",
        warning: {
          code: "stale_chat_context",
          message: "Transcript target no longer matches the active Chat thread"
        }
      }
    ]);
    expect(chatInput).toEqual([]);
  });
});
