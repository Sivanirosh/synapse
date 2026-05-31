import { describe, expect, it } from "vitest";
import {
  createFakeVoiceTranscriptAdapter,
  createInMemoryLearningEvidenceStore,
  createReviewTranscriptTarget,
  routeVoiceTranscripts
} from "@synapse/adapters";

function createActiveReview() {
  const store = createInMemoryLearningEvidenceStore();
  const context = store.createStudyContext({
    name: "Anatomy",
    mode: "personal",
    studyLanguage: "en"
  });
  const concept = store.createConcept({
    studyContextId: context.id,
    seed: "Neuron"
  });
  const candidate = store.proposeRetrievalFacet({
    conceptId: concept.id,
    expectedRecall: "A neuron transmits signals through electrical impulses.",
    sourceAnchorIds: []
  });
  const facet = store.ratifyRetrievalFacet({
    candidateId: candidate.id,
    ratifiedAt: "2026-01-02T08:30:00.000Z"
  });
  const review = store.startReviewSession({
    studyContextId: context.id,
    now: "2026-01-02T08:30:00.000Z"
  });
  const activePrompt = store.currentPrompt(review.session.id)!;

  return { store, context, facet, review, activePrompt };
}

describe("Voice pipeline Review routing", () => {
  it("routes fake Transcript events into active Review input without submitting a Review outcome", async () => {
    const { store, context, facet, review, activePrompt } = createActiveReview();
    const inputBuffer: unknown[] = [];
    const beforeSchedulerState = store.listScheduledRetrievalFacets(context.id)[0]!.schedulerState;

    const result = await routeVoiceTranscripts({
      adapter: createFakeVoiceTranscriptAdapter({
        transcripts: [
          {
            id: "transcript_1",
            text: "A neuron transmits electrical impulses.",
            capturedAt: "2026-01-02T08:31:00.000Z"
          }
        ]
      }),
      target: createReviewTranscriptTarget({
        activeSessionId: review.session.id,
        expectedPromptInstanceId: activePrompt.id,
        getActivePromptContext: store.getActivePromptContext.bind(store),
        appendReviewInput(input) {
          inputBuffer.push(input);
        }
      })
    });

    expect(result.state).toBe("listening");
    expect(result.results).toEqual([
      expect.objectContaining({
        status: "routed",
        target: "review",
        transcriptId: "transcript_1",
        sessionId: review.session.id,
        promptInstanceId: activePrompt.id
      })
    ]);
    expect(inputBuffer).toEqual([
      {
        sessionId: review.session.id,
        promptInstanceId: activePrompt.id,
        transcriptId: "transcript_1",
        text: "A neuron transmits electrical impulses."
      }
    ]);
    expect(store.listScheduledRetrievalFacets(context.id)[0]!.schedulerState).toEqual(beforeSchedulerState);
    expect(store.readLearningEvents().map((event) => event.type)).not.toContain("MemoryOutcomeRecorded");
    expect(store.listScheduledRetrievalFacets(context.id)[0]!.id).toBe(facet.id);
  });

  it("ignores stale Review context with a visible warning result", async () => {
    const { store, review } = createActiveReview();
    const inputBuffer: unknown[] = [];

    const result = await routeVoiceTranscripts({
      adapter: createFakeVoiceTranscriptAdapter({
        transcripts: [
          {
            id: "transcript_2",
            text: "Stale answer.",
            capturedAt: "2026-01-02T08:31:00.000Z"
          }
        ]
      }),
      target: createReviewTranscriptTarget({
        activeSessionId: review.session.id,
        expectedPromptInstanceId: "old_prompt",
        getActivePromptContext: store.getActivePromptContext.bind(store),
        appendReviewInput(input) {
          inputBuffer.push(input);
        }
      })
    });

    expect(result.results).toEqual([
      {
        status: "ignored",
        target: "review",
        transcriptId: "transcript_2",
        warning: {
          code: "stale_review_context",
          message: "Transcript target no longer matches the active Review prompt"
        }
      }
    ]);
    expect(inputBuffer).toEqual([]);
  });

  it("surfaces permission-denied and unavailable-device states without transcript routing", async () => {
    const { store, review, activePrompt } = createActiveReview();
    const target = createReviewTranscriptTarget({
      activeSessionId: review.session.id,
      expectedPromptInstanceId: activePrompt.id,
      getActivePromptContext: store.getActivePromptContext.bind(store),
      appendReviewInput() {
        throw new Error("Permission errors must not route transcripts");
      }
    });

    await expect(
      routeVoiceTranscripts({
        adapter: createFakeVoiceTranscriptAdapter({
          state: "permission-denied"
        }),
        target
      })
    ).resolves.toMatchObject({
      state: "permission-denied",
      results: [],
      error: {
        code: "permission_denied"
      }
    });
    await expect(
      routeVoiceTranscripts({
        adapter: createFakeVoiceTranscriptAdapter({
          state: "device-unavailable"
        }),
        target
      })
    ).resolves.toMatchObject({
      state: "device-unavailable",
      results: [],
      error: {
        code: "device_unavailable"
      }
    });
  });
});
