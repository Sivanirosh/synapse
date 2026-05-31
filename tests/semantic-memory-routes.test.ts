import { describe, expect, it } from "vitest";
import { createInMemoryLearningEvidenceStore } from "@synapse/adapters";
import {
  getSemanticIndexStatusRoute,
  querySemanticMemoryIndexRoute,
  rebuildSemanticMemoryIndexRoute
} from "@synapse/server";

describe("Semantic Memory Index route contracts", () => {
  it("wraps status, rebuild, and query without exposing index internals", () => {
    const store = createInMemoryLearningEvidenceStore();
    const context = store.createStudyContext({
      name: "Bayes revision",
      mode: "personal",
      studyLanguage: "en"
    });
    const sourceEntry = store.addSourceInboxEntry({
      studyContextId: context.id,
      contentType: "text/plain",
      body: "Bayes theorem has an evidence normalizer."
    });
    store.normalizeSourceInboxEntry({
      sourceInboxEntryId: sourceEntry.id
    });

    expect(getSemanticIndexStatusRoute({ store, studyContextId: context.id })).toMatchObject({
      status: 200,
      body: {
        status: {
          status: "missing"
        }
      }
    });

    expect(
      rebuildSemanticMemoryIndexRoute({
        store,
        studyContextId: context.id,
        body: {
          rebuiltAt: "2026-01-02T08:31:00.000Z"
        }
      })
    ).toMatchObject({
      status: 200,
      body: {
        status: {
          status: "ready",
          recordCount: 1
        }
      }
    });

    expect(
      querySemanticMemoryIndexRoute({
        store,
        studyContextId: context.id,
        body: {
          query: "normalizer",
          limit: 3
        }
      })
    ).toMatchObject({
      status: 200,
      body: {
        result: {
          results: [expect.objectContaining({ score: expect.any(Number) })]
        }
      }
    });
  });

  it("returns a stable permission error for cross-context query scope", () => {
    const store = createInMemoryLearningEvidenceStore();
    const first = store.createStudyContext({
      name: "First",
      mode: "personal",
      studyLanguage: "en"
    });
    const sourceEntry = store.addSourceInboxEntry({
      studyContextId: first.id,
      contentType: "text/plain",
      body: "First context source."
    });
    const source = store.normalizeSourceInboxEntry({
      sourceInboxEntryId: sourceEntry.id
    }).source!;
    const second = store.createStudyContext({
      name: "Second",
      mode: "personal",
      studyLanguage: "en"
    });

    expect(
      querySemanticMemoryIndexRoute({
        store,
        studyContextId: second.id,
        body: {
          query: "source",
          filters: {
            sourceAnchorIds: [source.id]
          }
        }
      })
    ).toMatchObject({
      status: 403,
      body: {
        error: {
          code: "query_scope_denied"
        }
      }
    });
  });
});
