import { describe, expect, it } from "vitest";
import {
  createFakeVoiceTranscriptAdapter,
  createInMemoryLearningEvidenceStore,
  createTeachBackTranscriptTarget,
  routeVoiceTranscripts
} from "@synapse/adapters";

function createTeachBackSeedData() {
  const store = createInMemoryLearningEvidenceStore();
  const context = store.createStudyContext({
    name: "Bayes revision",
    mode: "personal",
    studyLanguage: "en"
  });

  const inbox = store.addSourceInboxEntry({
    studyContextId: context.id,
    title: "Bayes notes",
    body: "Posterior is proportional to likelihood times prior.",
    contentType: "text/markdown"
  });
  const normalized = store.normalizeSourceInboxEntry({ sourceInboxEntryId: inbox.id }).source;
  if (!normalized) throw new Error("Fixture source failed to normalize");
  store.promoteSourceToAuthority({ sourceId: normalized.id });

  const concept = store.createConcept({
    studyContextId: context.id,
    seed: "Bayes theorem"
  });
  const candidate = store.proposeRetrievalFacet({
    conceptId: concept.id,
    expectedRecall: "Posterior is proportional to likelihood times prior.",
    answerKey: {
      expected: "Posterior is proportional to likelihood times prior.",
      acceptedVariants: ["Posterior equals likelihood times prior up to normalization."],
      sourceAnchorIds: [normalized.id]
    },
    promptFormatPolicy: {
      primary: "recall",
      alternates: []
    },
    sourceAnchorIds: [normalized.id]
  });
  const facet = store.ratifyRetrievalFacet({
    candidateId: candidate.id,
    ratifiedAt: "2026-05-31T12:00:00.000Z"
  });

  const attempt = store.startTeachBackAttempt({
    retrievalFacetId: facet.id,
    startedAt: "2026-05-31T12:05:00.000Z"
  });

  return { store, context, facet, attempt, concept };
}

describe("Voice pipeline Teach-back routing", () => {
  it("routes fake Transcript events into an active Teach-back attempt buffer without mutating Study memory", async () => {
    const { store, attempt } = createTeachBackSeedData();
    const inputBuffer: unknown[] = [];
    const beforeLearningEvents = store.readLearningEvents();

    const result = await routeVoiceTranscripts({
      adapter: createFakeVoiceTranscriptAdapter({
        transcripts: [
          {
            id: "transcript_tb_1",
            text: "Posterior is proportional to likelihood times prior.",
            capturedAt: "2026-05-31T12:06:00.000Z"
          }
        ]
      }),
      target: createTeachBackTranscriptTarget({
        activeAttemptId: attempt.attempt.id,
        getTeachBackAttempt: store.getTeachBackAttempt.bind(store),
        appendTeachBackInput(input) {
          inputBuffer.push(input);
        }
      })
    });

    expect(result.state).toBe("listening");
    expect(result.results).toEqual([
      expect.objectContaining({
        status: "routed",
        target: "teach-back",
        transcriptId: "transcript_tb_1",
        attemptId: attempt.attempt.id
      })
    ]);
    expect(inputBuffer).toEqual([
      {
        attemptId: attempt.attempt.id,
        transcriptId: "transcript_tb_1",
        text: "Posterior is proportional to likelihood times prior."
      }
    ]);
    // Voice pipeline must not mutate Study memory
    expect(store.readLearningEvents()).toEqual(beforeLearningEvents);
  });

  it("ignores stale Teach-back context when the attempt has reached the turn cap", async () => {
    const { store, attempt } = createTeachBackSeedData();
    const inputBuffer: unknown[] = [];

    // Submit three explanations to reach the turn cap
    store.submitTeachBackExplanation({
      attemptId: attempt.attempt.id,
      explanation: "Bayes updates a prior after evidence.",
      submittedAt: "2026-05-31T12:06:00.000Z"
    });
    store.submitTeachBackExplanation({
      attemptId: attempt.attempt.id,
      explanation: "The prior changes because evidence supports some outcomes.",
      submittedAt: "2026-05-31T12:07:00.000Z"
    });
    store.submitTeachBackExplanation({
      attemptId: attempt.attempt.id,
      explanation: "For a test, positive result changes prior disease chance.",
      submittedAt: "2026-05-31T12:08:00.000Z"
    });

    const result = await routeVoiceTranscripts({
      adapter: createFakeVoiceTranscriptAdapter({
        transcripts: [
          {
            id: "transcript_tb_stale",
            text: "One more attempt.",
            capturedAt: "2026-05-31T12:09:00.000Z"
          }
        ]
      }),
      target: createTeachBackTranscriptTarget({
        activeAttemptId: attempt.attempt.id,
        getTeachBackAttempt: store.getTeachBackAttempt.bind(store),
        appendTeachBackInput(input) {
          inputBuffer.push(input);
        }
      })
    });

    expect(result.results).toEqual([
      {
        status: "ignored",
        target: "teach-back",
        transcriptId: "transcript_tb_stale",
        warning: {
          code: "stale_teach_back_context",
          message: "Teach-back attempt is no longer active or accepting explanations"
        }
      }
    ]);
    expect(inputBuffer).toEqual([]);
  });

  it("ignores stale Teach-back context when the attempt has been completed", async () => {
    const { store, attempt } = createTeachBackSeedData();

    // Submit one explanation so the attempt has content
    store.submitTeachBackExplanation({
      attemptId: attempt.attempt.id,
      explanation: "Posterior is proportional to likelihood times prior.",
      submittedAt: "2026-05-31T12:06:00.000Z"
    });

    // Complete the attempt
    store.completeTeachBackAttempt({
      attemptId: attempt.attempt.id,
      summary: {
        explainedWell: ["Good update intuition."],
        missingPieces: [],
        misconceptionTags: [],
        sourceAnchorIds: [],
        summaryText: "You explained Bayes well.",
        model: {
          responseId: "test-summary-1",
          model: "test-model"
        }
      },
      completedAt: "2026-05-31T12:10:00.000Z"
    });

    const inputBuffer: unknown[] = [];

    const result = await routeVoiceTranscripts({
      adapter: createFakeVoiceTranscriptAdapter({
        transcripts: [
          {
            id: "transcript_tb_completed",
            text: "I know this one.",
            capturedAt: "2026-05-31T12:11:00.000Z"
          }
        ]
      }),
      target: createTeachBackTranscriptTarget({
        activeAttemptId: attempt.attempt.id,
        getTeachBackAttempt: store.getTeachBackAttempt.bind(store),
        appendTeachBackInput(input) {
          inputBuffer.push(input);
        }
      })
    });

    expect(result.results).toEqual([
      {
        status: "ignored",
        target: "teach-back",
        transcriptId: "transcript_tb_completed",
        warning: {
          code: "stale_teach_back_context",
          message: "Teach-back attempt is no longer active or accepting explanations"
        }
      }
    ]);
    expect(inputBuffer).toEqual([]);
  });

  it("surfaces permission-denied state without routing Teach-back transcripts", async () => {
    const { store, attempt } = createTeachBackSeedData();

    const result = await routeVoiceTranscripts({
      adapter: createFakeVoiceTranscriptAdapter({
        state: "permission-denied"
      }),
      target: createTeachBackTranscriptTarget({
        activeAttemptId: attempt.attempt.id,
        getTeachBackAttempt: store.getTeachBackAttempt.bind(store),
        appendTeachBackInput() {
          throw new Error("Permission errors must not route transcripts");
        }
      })
    });

    expect(result).toMatchObject({
      state: "permission-denied",
      results: [],
      error: {
        code: "permission_denied"
      }
    });
  });

  it("surfaces device-unavailable state without routing Teach-back transcripts", async () => {
    const { store, attempt } = createTeachBackSeedData();

    const result = await routeVoiceTranscripts({
      adapter: createFakeVoiceTranscriptAdapter({
        state: "device-unavailable"
      }),
      target: createTeachBackTranscriptTarget({
        activeAttemptId: attempt.attempt.id,
        getTeachBackAttempt: store.getTeachBackAttempt.bind(store),
        appendTeachBackInput() {
          throw new Error("Device errors must not route transcripts");
        }
      })
    });

    expect(result).toMatchObject({
      state: "device-unavailable",
      results: [],
      error: {
        code: "device_unavailable"
      }
    });
  });

  it("ignores unknown attempt IDs without routing", async () => {
    const { store } = createTeachBackSeedData();
    const inputBuffer: unknown[] = [];

    const result = await routeVoiceTranscripts({
      adapter: createFakeVoiceTranscriptAdapter({
        transcripts: [
          {
            id: "transcript_unknown",
            text: "Some explanation.",
            capturedAt: "2026-05-31T12:06:00.000Z"
          }
        ]
      }),
      target: createTeachBackTranscriptTarget({
        activeAttemptId: "missing_attempt",
        getTeachBackAttempt: store.getTeachBackAttempt.bind(store),
        appendTeachBackInput(input) {
          inputBuffer.push(input);
        }
      })
    });

    expect(result.results).toEqual([
      {
        status: "ignored",
        target: "teach-back",
        transcriptId: "transcript_unknown",
        warning: {
          code: "stale_teach_back_context",
          message: "Teach-back attempt is no longer active or accepting explanations"
        }
      }
    ]);
    expect(inputBuffer).toEqual([]);
  });
});
