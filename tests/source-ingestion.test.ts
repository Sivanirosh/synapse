import { describe, expect, it } from "vitest";
import { createInMemoryLearningEvidenceStore } from "@synapse/adapters";

function createContextWithSource() {
  const store = createInMemoryLearningEvidenceStore();
  const context = store.createStudyContext({
    name: "Bayes revision",
    mode: "personal",
    studyLanguage: "en"
  });

  return { store, context };
}

describe("Source Ingestion", () => {
  it("normalizes markdown into an immutable source record and heading/paragraph chunks", () => {
    const { store, context } = createContextWithSource();
    const entry = store.addSourceInboxEntry({
      studyContextId: context.id,
      contentType: "text/markdown",
      title: "Bayes notes",
      body: "# Bayes\n\nPrior belief.\n\n## Likelihood\n\nEvidence update.\nSecond line."
    });

    const result = store.normalizeSourceInboxEntry({
      sourceInboxEntryId: entry.id
    });

    expect(result.errors).toEqual([]);
    expect(result.source).toMatchObject({
      sourceInboxEntryId: entry.id,
      studyContextId: context.id,
      contentType: "text/markdown",
      title: "Bayes notes",
      normalizedText: "# Bayes\n\nPrior belief.\n\n## Likelihood\n\nEvidence update.\nSecond line."
    });
    expect(store.listSourceChunks(result.source!.id)).toMatchObject([
      {
        sequence: 1,
        headingPath: ["Bayes"],
        text: "Prior belief."
      },
      {
        sequence: 2,
        headingPath: ["Bayes", "Likelihood"],
        text: "Evidence update.\nSecond line."
      }
    ]);
  });

  it("produces deterministic fingerprints and chunks across repeated runs", () => {
    const { store, context } = createContextWithSource();
    const entry = store.addSourceInboxEntry({
      studyContextId: context.id,
      contentType: "text/plain",
      body: "First paragraph.\n\nSecond paragraph."
    });

    const first = store.normalizeSourceInboxEntry({
      sourceInboxEntryId: entry.id
    });
    const second = store.normalizeSourceInboxEntry({
      sourceInboxEntryId: entry.id
    });

    expect(second.source).toEqual(first.source);
    expect(store.listSourceChunks(first.source!.id)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          sequence: 1,
          text: "First paragraph.",
          fingerprint: expect.stringMatching(/^[0-9a-f]{64}$/)
        }),
        expect.objectContaining({
          sequence: 2,
          text: "Second paragraph.",
          fingerprint: expect.stringMatching(/^[0-9a-f]{64}$/)
        })
      ])
    );
  });

  it("records ingest errors for oversized chunks without corrupting prior normalized sources", () => {
    const { store, context } = createContextWithSource();
    const goodEntry = store.addSourceInboxEntry({
      studyContextId: context.id,
      contentType: "text/plain",
      body: "Short paragraph."
    });
    const badEntry = store.addSourceInboxEntry({
      studyContextId: context.id,
      contentType: "text/plain",
      body: "x".repeat(41)
    });

    store.normalizeSourceInboxEntry({
      sourceInboxEntryId: goodEntry.id,
      maxChunkCharacters: 40
    });
    const failed = store.normalizeSourceInboxEntry({
      sourceInboxEntryId: badEntry.id,
      maxChunkCharacters: 40
    });

    expect(failed.source).toBeUndefined();
    expect(failed.errors).toEqual([
      expect.objectContaining({
        sourceInboxEntryId: badEntry.id,
        code: "chunk_too_large"
      })
    ]);
    expect(store.listNormalizedSources(context.id)).toHaveLength(1);
    expect(store.listSourceIngestErrors(badEntry.id)).toEqual(failed.errors);
  });

  it("never creates scheduled learning obligations during ingestion", () => {
    const { store, context } = createContextWithSource();
    const entry = store.addSourceInboxEntry({
      studyContextId: context.id,
      contentType: "text/plain",
      body: "Source material only."
    });

    store.normalizeSourceInboxEntry({
      sourceInboxEntryId: entry.id
    });

    expect(store.readLearningEvents()).toEqual([]);
    expect(store.listConcepts(context.id)).toEqual([]);
    expect(store.listFacetCandidates(context.id)).toEqual([]);
    expect(store.listScheduledRetrievalFacets(context.id)).toEqual([]);
  });
});
