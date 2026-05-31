import { describe, expect, it } from "vitest";
import {
  ToolRegistryError,
  createInMemoryLearningEvidenceStore,
  createStudyActionProposalToolRegistry
} from "@synapse/adapters";

function createSource(mode: "personal" | "course-exam" = "personal") {
  const store = createInMemoryLearningEvidenceStore();
  const context = store.createStudyContext({
    name: "Physics",
    mode,
    studyLanguage: "en"
  });
  const inboxEntry = store.addSourceInboxEntry({
    studyContextId: context.id,
    contentType: "text/plain",
    body: "Impulse is force multiplied by time."
  });
  const normalized = store.normalizeSourceInboxEntry({
    sourceInboxEntryId: inboxEntry.id
  });

  return { store, context, source: normalized.source! };
}

describe("Tool Registry proposal tools", () => {
  it("creates candidate Retrieval Facet proposals without scheduling them", async () => {
    const { store, context, source } = createSource();
    const registry = createStudyActionProposalToolRegistry(store);

    const result = await registry.execute({
      toolName: "retrievalFacet.propose",
      scope: { studyContextId: context.id },
      arguments: {
        conceptSeed: "Impulse",
        expectedRecall: "Impulse is force multiplied by time.",
        sourceAnchorIds: [source.id]
      }
    });

    expect(result.mutationClass).toBe("proposal");
    expect(result.result).toMatchObject({
      proposal: {
        concept: {
          studyContextId: context.id,
          label: "Impulse"
        },
        candidate: {
          expectedRecall: "Impulse is force multiplied by time.",
          sourceAnchorIds: [source.id],
          status: "candidate"
        },
        requiresRatification: true,
        scheduled: false
      }
    });
    expect(store.listScheduledRetrievalFacets(context.id)).toEqual([]);
    expect(store.readLearningEvents().map((event) => event.type)).toEqual([
      "ConceptCreated",
      "RetrievalFacetProposed"
    ]);
  });

  it("rejects proposal inputs that would bypass authority or commit boundaries", async () => {
    const { store, context, source } = createSource("course-exam");
    const registry = createStudyActionProposalToolRegistry(store);
    const beforeEvents = store.readLearningEvents();

    await expect(
      registry.execute({
        toolName: "retrievalFacet.propose",
        scope: { studyContextId: context.id },
        arguments: {
          conceptSeed: "Impulse",
          expectedRecall: "Impulse is force multiplied by time.",
          sourceAnchorIds: [source.id]
        }
      })
    ).rejects.toMatchObject({
      name: "ToolRegistryError",
      code: "invalid_tool"
    } satisfies Partial<ToolRegistryError>);
    await expect(
      registry.execute({
        toolName: "source.promoteToAuthority",
        scope: { studyContextId: context.id },
        arguments: { sourceId: source.id }
      })
    ).rejects.toMatchObject({
      name: "ToolRegistryError",
      code: "tool_not_registered"
    } satisfies Partial<ToolRegistryError>);
    await expect(
      registry.execute({
        toolName: "retrievalFacet.ratify",
        scope: { studyContextId: context.id },
        arguments: { candidateId: "candidate-1" }
      })
    ).rejects.toMatchObject({
      name: "ToolRegistryError",
      code: "tool_not_registered"
    } satisfies Partial<ToolRegistryError>);

    expect(store.getSourceClassification(source.id)).toMatchObject({
      classification: "unclassified",
      defaulted: true
    });
    expect(store.listConcepts(context.id)).toEqual([]);
    expect(store.listScheduledRetrievalFacets(context.id)).toEqual([]);
    expect(store.readLearningEvents()).toEqual(beforeEvents);
  });
});
