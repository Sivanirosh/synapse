import { describe, expect, it } from "vitest";
import { createInMemoryLearningEvidenceStore, createStudyCommitToolRegistry } from "@synapse/adapters";

const now = "2026-01-02T08:30:00.000Z";

function createStudyMemory() {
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
      expected: "The evidence term P(E) normalizes the posterior."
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
  store.recordFeedbackVerdict({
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

  return { store, context, source };
}

describe("Study Memory Retrieval module", () => {
  it("packages ranked evidence from canonical Study memory through a lexical adapter seam", () => {
    const { store, context } = createStudyMemory();

    const status = store.rebuildStudyMemoryRetrievalIndex({
      studyContextId: context.id,
      rebuiltAt: "2026-01-02T08:31:00.000Z"
    });
    const result = store.queryStudyMemory({
      studyContextId: context.id,
      query: "normalizer omitted evidence",
      filters: {
        kinds: ["feedback_verdict", "misconception_tag"]
      },
      limit: 5
    });

    expect(status).toMatchObject({
      adapter: "lexical-semantic-memory-index",
      vectorAdapter: "unsupported",
      freshness: "rebuilt"
    });
    expect(result.status).toMatchObject({
      adapter: "lexical-semantic-memory-index",
      freshness: "fresh"
    });
    expect(result.evidence).toEqual([
      expect.objectContaining({
        rank: 1,
        kind: expect.stringMatching(/feedback_verdict|misconception_tag/),
        matchedSignals: expect.arrayContaining(["normalizer"])
      }),
      ...result.evidence.slice(1).map((item) => expect.objectContaining({ rank: item.rank }))
    ]);
  });

  it("rebuilds after projection deletion without losing canonical memory", () => {
    const { store, context } = createStudyMemory();
    const beforeEvents = store.readLearningEvents({ studyContextId: context.id });
    const beforeSources = store.listNormalizedSources(context.id);

    store.rebuildStudyMemoryRetrievalIndex({
      studyContextId: context.id,
      rebuiltAt: "2026-01-02T08:31:00.000Z"
    });
    store.deleteSemanticMemoryIndex(context.id);

    const result = store.queryStudyMemory({
      studyContextId: context.id,
      query: "evidence normalizer",
      limit: 3
    });

    expect(result.status.status).toBe("ready");
    expect(result.evidence.length).toBeGreaterThan(0);
    expect(store.readLearningEvents({ studyContextId: context.id })).toEqual(beforeEvents);
    expect(store.listNormalizedSources(context.id)).toEqual(beforeSources);
  });

  it("lets Tool Registry query Study Memory Retrieval instead of raw projection rows", async () => {
    const { store, context } = createStudyMemory();
    const registry = createStudyCommitToolRegistry(store);

    const result = await registry.execute({
      toolName: "semanticMemory.query",
      scope: {
        studyContextId: context.id
      },
      arguments: {
        query: "normalizer",
        limit: 2
      }
    });

    expect(result.result.semanticMemory).toMatchObject({
      status: {
        adapter: "lexical-semantic-memory-index"
      },
      evidence: expect.arrayContaining([
        expect.objectContaining({ matchedSignals: expect.arrayContaining(["normalizer"]) })
      ])
    });
  });
});
