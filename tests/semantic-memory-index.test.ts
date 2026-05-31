import { describe, expect, it } from "vitest";
import { createInMemoryLearningEvidenceStore } from "@synapse/adapters";

const now = "2026-01-02T08:30:00.000Z";

function createStudyMemoryWithFeedback() {
  const store = createInMemoryLearningEvidenceStore();
  const context = store.createStudyContext({
    name: "Bayes revision",
    mode: "personal",
    studyLanguage: "en"
  });
  const sourceEntry = store.addSourceInboxEntry({
    studyContextId: context.id,
    contentType: "text/plain",
    body: "Bayes theorem uses the evidence term P(E) as a normalizer for the posterior."
  });
  const source = store.normalizeSourceInboxEntry({
    sourceInboxEntryId: sourceEntry.id
  }).source!;
  const concept = store.createConcept({
    studyContextId: context.id,
    seed: "Bayes theorem"
  });
  const candidate = store.proposeRetrievalFacet({
    conceptId: concept.id,
    answerKey: {
      expected: "The evidence term P(E) normalizes the posterior.",
      acceptedVariants: ["P(E) is the normalizer."]
    },
    sourceAnchorIds: [source.id]
  });
  store.ratifyRetrievalFacet({
    candidateId: candidate.id,
    ratifiedAt: now
  });
  const session = store.startReviewSession({
    studyContextId: context.id,
    now
  });
  const response = store.submitLearnerResponse({
    sessionId: session.session.id,
    promptInstanceId: session.promptInstance.id,
    response: {
      kind: "text",
      text: "Posterior is likelihood times prior, but I forgot the normalizer."
    },
    submittedAt: "2026-01-02T08:30:10.000Z"
  });
  const job = store.startFeedbackJob({
    sessionId: session.session.id,
    learnerResponseId: response.learnerResponse.id,
    requestedAt: "2026-01-02T08:30:11.000Z"
  });
  const completed = store.recordFeedbackVerdict({
    jobId: job.id,
    verdict: {
      correctness: "partial",
      missingPieces: ["Mention the evidence normalizer P(E)."],
      misconceptionTags: ["normalizer-omitted"],
      sourceAnchorIds: [source.id],
      suggestedMemoryOutcome: "Hard",
      feedbackText: "Good core relation, but the evidence normalizer is missing.",
      model: {
        responseId: "model-feedback-1",
        model: "local-feedback-judge"
      },
      createdAt: "2026-01-02T08:30:12.000Z"
    }
  });

  return { store, context, source, verdictId: completed.verdictId! };
}

describe("Semantic Memory Index projection", () => {
  it("rebuilds a deterministic read-only index from canonical Study memory", () => {
    const { store, context, verdictId } = createStudyMemoryWithFeedback();

    const status = store.rebuildSemanticMemoryIndex({
      studyContextId: context.id,
      rebuiltAt: "2026-01-02T08:31:00.000Z"
    });

    expect(status).toMatchObject({
      studyContextId: context.id,
      status: "ready",
      version: "deterministic-hybrid-v1",
      recordCount: expect.any(Number)
    });
    expect(status.recordCount).toBeGreaterThanOrEqual(5);

    const results = store.querySemanticMemoryIndex({
      studyContextId: context.id,
      query: "normalizer evidence omitted",
      filters: {
        kinds: ["feedback_verdict", "misconception_tag"]
      },
      limit: 5
    });

    expect(results.status.status).toBe("ready");
    expect(results.results).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          record: expect.objectContaining({
            kind: "feedback_verdict",
            ownerId: verdictId,
            text: expect.stringContaining("normalizer")
          })
        }),
        expect.objectContaining({
          record: expect.objectContaining({
            kind: "misconception_tag",
            text: "normalizer-omitted"
          })
        })
      ])
    );
  });

  it("can be deleted and rebuilt without losing canonical evidence or source records", () => {
    const { store, context } = createStudyMemoryWithFeedback();
    const beforeEvents = store.readLearningEvents({ studyContextId: context.id });
    const beforeSources = store.listNormalizedSources(context.id);

    store.rebuildSemanticMemoryIndex({
      studyContextId: context.id,
      rebuiltAt: "2026-01-02T08:31:00.000Z"
    });
    store.deleteSemanticMemoryIndex(context.id);

    expect(store.getSemanticIndexStatus(context.id)).toMatchObject({
      status: "missing",
      recordCount: 0
    });

    const query = store.querySemanticMemoryIndex({
      studyContextId: context.id,
      query: "evidence normalizer",
      limit: 3
    });

    expect(query.status.status).toBe("ready");
    expect(query.results.length).toBeGreaterThan(0);
    expect(store.readLearningEvents({ studyContextId: context.id })).toEqual(beforeEvents);
    expect(store.listNormalizedSources(context.id)).toEqual(beforeSources);
  });

  it("denies cross-context source-anchor filters", () => {
    const { store, context, source } = createStudyMemoryWithFeedback();
    const other = store.createStudyContext({
      name: "Other",
      mode: "personal",
      studyLanguage: "en"
    });

    expect(() =>
      store.querySemanticMemoryIndex({
        studyContextId: other.id,
        query: "normalizer",
        filters: {
          sourceAnchorIds: [source.id]
        }
      })
    ).toThrowError(expect.objectContaining({ name: "SemanticMemoryIndexError" }));
  });
});
