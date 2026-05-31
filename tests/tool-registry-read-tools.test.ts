import { describe, expect, it } from "vitest";
import {
  ToolRegistryError,
  createInMemoryLearningEvidenceStore,
  createStudyMemoryReadToolRegistry
} from "@synapse/adapters";

describe("Tool Registry read tools", () => {
  it("registers and executes read-only Study memory tools", async () => {
    const store = createInMemoryLearningEvidenceStore();
    const context = store.createStudyContext({
      name: "Biology",
      mode: "personal",
      studyLanguage: "en"
    });
    const inboxEntry = store.addSourceInboxEntry({
      studyContextId: context.id,
      contentType: "text/markdown",
      title: "Mitosis notes",
      body: "# Mitosis\n\nMitosis separates duplicated chromosomes."
    });
    const normalized = store.normalizeSourceInboxEntry({
      sourceInboxEntryId: inboxEntry.id
    });
    const concept = store.createConcept({
      studyContextId: context.id,
      seed: "Mitosis"
    });
    const candidate = store.proposeRetrievalFacet({
      conceptId: concept.id,
      expectedRecall: "Mitosis separates duplicated chromosomes.",
      sourceAnchorIds: normalized.chunks.map((chunk) => chunk.id)
    });
    const facet = store.ratifyRetrievalFacet({
      candidateId: candidate.id,
      ratifiedAt: "2026-01-01T00:00:00.000Z"
    });
    const registry = createStudyMemoryReadToolRegistry(store);

    const studyContext = await registry.execute({
      toolName: "studyContext.read",
      scope: { studyContextId: context.id },
      arguments: {}
    });
    const sourceContext = await registry.execute({
      toolName: "sourceContext.read",
      scope: { studyContextId: context.id },
      arguments: {}
    });
    const retrievalFacets = await registry.execute({
      toolName: "retrievalFacets.read",
      scope: { studyContextId: context.id },
      arguments: {}
    });
    const statistics = await registry.execute({
      toolName: "statistics.read",
      scope: { studyContextId: context.id, now: "2026-01-01T00:00:00.000Z" },
      arguments: {}
    });
    const semanticMemory = await registry.execute({
      toolName: "semanticMemory.query",
      scope: { studyContextId: context.id },
      arguments: {
        query: "duplicated chromosomes",
        limit: 3
      }
    });

    expect(registry.listTools().map((tool) => tool.name)).toEqual([
      "retrievalFacets.read",
      "semanticMemory.query",
      "sourceContext.read",
      "statistics.read",
      "studyContext.read"
    ]);
    expect(registry.listTools().every((tool) => tool.mutationClass === "read")).toBe(true);
    expect(studyContext.result).toMatchObject({
      studyContext: {
        id: context.id,
        name: "Biology",
        studyLanguage: "en"
      }
    });
    expect(sourceContext.result).toMatchObject({
      sources: [
        {
          sourceId: normalized.source!.id,
          classification: "authority_set",
          authorityEligible: true
        }
      ]
    });
    expect(retrievalFacets.result).toMatchObject({
      retrievalFacets: [
        {
          id: facet.id,
          conceptId: concept.id,
          expectedRecall: "Mitosis separates duplicated chromosomes."
        }
      ]
    });
    expect(statistics.result).toMatchObject({
      statistics: {
        studyContextId: context.id,
        dueCount: 1,
        reviewVolume: 0
      }
    });
    expect(semanticMemory.result).toMatchObject({
      semanticMemory: {
        status: {
          status: "ready"
        },
        results: expect.arrayContaining([expect.objectContaining({ score: expect.any(Number) })])
      }
    });
  });

  it("does not expose proposal or commit mutations through the read-tool registry", async () => {
    const store = createInMemoryLearningEvidenceStore();
    const context = store.createStudyContext({
      name: "History",
      mode: "personal",
      studyLanguage: "en"
    });
    const registry = createStudyMemoryReadToolRegistry(store);
    const beforeEvents = store.readLearningEvents();

    await expect(
      registry.execute({
        toolName: "retrievalFacet.propose",
        scope: { studyContextId: context.id },
        arguments: { expectedRecall: "Draft card" }
      })
    ).rejects.toMatchObject({
      name: "ToolRegistryError",
      code: "tool_not_registered"
    } satisfies Partial<ToolRegistryError>);
    await registry.execute({
      toolName: "studyContext.read",
      scope: { studyContextId: context.id },
      arguments: {}
    });

    expect(store.readLearningEvents()).toEqual(beforeEvents);
    expect(store.listConcepts(context.id)).toEqual([]);
    expect(store.listScheduledRetrievalFacets(context.id)).toEqual([]);
  });
});
