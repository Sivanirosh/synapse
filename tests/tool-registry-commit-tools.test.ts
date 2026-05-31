import { describe, expect, it } from "vitest";
import {
  ToolRegistryError,
  createInMemoryLearningEvidenceStore,
  createStudyCommitToolRegistry
} from "@synapse/adapters";

function createCandidate() {
  const store = createInMemoryLearningEvidenceStore();
  const context = store.createStudyContext({
    name: "Chemistry",
    mode: "personal",
    studyLanguage: "en"
  });
  const concept = store.createConcept({
    studyContextId: context.id,
    seed: "Ionic bond"
  });
  const candidate = store.proposeRetrievalFacet({
    conceptId: concept.id,
    expectedRecall: "An ionic bond forms through electron transfer.",
    sourceAnchorIds: []
  });

  return { store, context, candidate };
}

describe("Tool Registry commit tools", () => {
  it("rejects Retrieval Facet Ratification without explicit learner approval", async () => {
    const { store, context, candidate } = createCandidate();
    const registry = createStudyCommitToolRegistry(store);

    await expect(
      registry.execute({
        toolName: "retrievalFacet.ratify",
        scope: { studyContextId: context.id },
        arguments: {
          candidateId: candidate.id,
          ratifiedAt: "2026-01-02T08:30:00.000Z"
        }
      })
    ).rejects.toMatchObject({
      name: "ToolRegistryError",
      code: "approval_required"
    } satisfies Partial<ToolRegistryError>);

    expect(store.listScheduledRetrievalFacets(context.id)).toEqual([]);
  });

  it("ratifies a candidate only when the Commit tool has request-level learner approval", async () => {
    const { store, context, candidate } = createCandidate();
    const registry = createStudyCommitToolRegistry(store);

    const result = await registry.execute({
      toolName: "retrievalFacet.ratify",
      scope: { studyContextId: context.id },
      approval: {
        approvalRequestId: "approval_1",
        approved: true,
        approvedBy: "learner",
        approvedAt: "2026-01-02T08:29:00.000Z",
        toolName: "retrievalFacet.ratify"
      },
      arguments: {
        candidateId: candidate.id,
        ratifiedAt: "2026-01-02T08:30:00.000Z"
      }
    });

    expect(result.mutationClass).toBe("commit");
    expect(result.result).toMatchObject({
      commit: {
        retrievalFacet: {
          candidateId: candidate.id,
          schedulerState: {
            due: "2026-01-02T08:30:00.000Z"
          }
        },
        approval: {
          approvalRequestId: "approval_1",
          approvedBy: "learner"
        }
      }
    });
    expect(store.listScheduledRetrievalFacets(context.id)).toHaveLength(1);
  });

  it("does not allow raw model arguments to masquerade as approval", async () => {
    const { store, context, candidate } = createCandidate();
    const registry = createStudyCommitToolRegistry(store);

    await expect(
      registry.execute({
        toolName: "retrievalFacet.ratify",
        scope: { studyContextId: context.id },
        arguments: {
          candidateId: candidate.id,
          ratifiedAt: "2026-01-02T08:30:00.000Z",
          approval: {
            approvalRequestId: "approval_1",
            approved: true,
            approvedBy: "learner"
          }
        }
      })
    ).rejects.toMatchObject({
      name: "ToolRegistryError",
      code: "approval_required"
    } satisfies Partial<ToolRegistryError>);

    expect(store.listScheduledRetrievalFacets(context.id)).toEqual([]);
  });
});
