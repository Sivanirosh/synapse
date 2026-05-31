import { describe, expect, it } from "vitest";
import { SourceInboxValidationError, createInMemoryLearningEvidenceStore } from "@synapse/adapters";

describe("Source Inbox store", () => {
  it("adds text and markdown entries to a Study Context Source Inbox", () => {
    const store = createInMemoryLearningEvidenceStore();
    const context = store.createStudyContext({
      name: "Bayes revision",
      mode: "personal",
      studyLanguage: "en"
    });

    const textEntry = store.addSourceInboxEntry({
      studyContextId: context.id,
      contentType: "text/plain",
      title: "Plain note",
      body: "Bayes theorem updates a prior with likelihood evidence."
    });
    const markdownEntry = store.addSourceInboxEntry({
      studyContextId: context.id,
      contentType: "text/markdown",
      title: "Markdown note",
      body: "# Bayes\n\nPosterior is proportional to prior times likelihood."
    });

    expect(store.listSourceInboxEntries(context.id)).toMatchObject([
      {
        id: textEntry.id,
        studyContextId: context.id,
        contentType: "text/plain",
        title: "Plain note",
        body: "Bayes theorem updates a prior with likelihood evidence.",
        characterCount: 55
      },
      {
        id: markdownEntry.id,
        studyContextId: context.id,
        contentType: "text/markdown",
        title: "Markdown note",
        body: "# Bayes\n\nPosterior is proportional to prior times likelihood."
      }
    ]);
  });

  it("rejects unsupported, empty, oversized, and parentless entries with structured errors", () => {
    const store = createInMemoryLearningEvidenceStore();
    const context = store.createStudyContext({
      name: "Bayes revision",
      mode: "personal",
      studyLanguage: "en"
    });

    expect(() =>
      store.addSourceInboxEntry({
        studyContextId: context.id,
        contentType: "application/pdf" as never,
        body: "not supported"
      })
    ).toThrow(SourceInboxValidationError);

    try {
      store.addSourceInboxEntry({
        studyContextId: "11111111-1111-4111-8111-111111111111",
        contentType: "text/plain",
        body: " "
      });
    } catch (error) {
      expect(error).toBeInstanceOf(SourceInboxValidationError);
      expect((error as SourceInboxValidationError).issues).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            field: "studyContextId",
            code: "not_found"
          }),
          expect.objectContaining({
            field: "body",
            code: "required"
          })
        ])
      );
    }

    expect(() =>
      store.addSourceInboxEntry({
        studyContextId: context.id,
        contentType: "text/plain",
        body: "x".repeat(200_001)
      })
    ).toThrow(SourceInboxValidationError);
    expect(store.listSourceInboxEntries(context.id)).toEqual([]);
  });

  it("does not create Concepts, candidates, Retrieval Facets, or Scheduler input", () => {
    const store = createInMemoryLearningEvidenceStore();
    const context = store.createStudyContext({
      name: "Bayes revision",
      mode: "personal",
      studyLanguage: "en"
    });

    store.addSourceInboxEntry({
      studyContextId: context.id,
      contentType: "text/plain",
      body: "A learner-provided source entry."
    });

    expect(store.readLearningEvents()).toEqual([]);
    expect(store.listConcepts(context.id)).toEqual([]);
    expect(store.listFacetCandidates(context.id)).toEqual([]);
    expect(store.listScheduledRetrievalFacets(context.id)).toEqual([]);
  });
});
