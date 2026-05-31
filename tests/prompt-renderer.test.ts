import { describe, expect, it } from "vitest";
import {
  createInitialSchedulerState,
  renderDeterministicPromptInstance,
  type RetrievalFacet
} from "@synapse/domain";

const renderedAt = "2026-01-03T09:00:00.000Z";

function createRetrievalFacet(): RetrievalFacet {
  const schedulerState = createInitialSchedulerState({
    retrievalFacetId: "11111111-1111-4111-8111-111111111111",
    now: "2026-01-02T08:30:00.000Z"
  });

  return {
    id: schedulerState.retrievalFacetId,
    candidateId: "22222222-2222-4222-8222-222222222222",
    conceptId: "33333333-3333-4333-8333-333333333333",
    studyContextId: "44444444-4444-4444-8444-444444444444",
    expectedRecall: "Recall Bayes formula",
    sourceAnchorIds: ["55555555-5555-4555-8555-555555555555"],
    schedulerState,
    ratifiedAt: "2026-01-02T08:30:00.000Z"
  };
}

describe("deterministic Prompt renderer", () => {
  it("renders a stable disposable Prompt Instance for a ratified Retrieval Facet", () => {
    const facet = createRetrievalFacet();

    const prompt = renderDeterministicPromptInstance({
      retrievalFacet: facet,
      renderedAt
    });

    expect(prompt).toMatchObject({
      retrievalFacetId: facet.id,
      studyContextId: facet.studyContextId,
      promptKind: "deterministic-recall",
      promptText: "Retrieve: Recall Bayes formula",
      expectedRecall: "Recall Bayes formula",
      renderedAt
    });
    expect(renderDeterministicPromptInstance({ retrievalFacet: facet, renderedAt })).toEqual(prompt);
  });

  it("carries reviewable references and provenance without duplicating Scheduler state", () => {
    const facet = createRetrievalFacet();

    const prompt = renderDeterministicPromptInstance({
      retrievalFacet: facet,
      renderedAt
    });

    expect(prompt.references).toEqual({
      retrievalFacetId: facet.id,
      candidateId: facet.candidateId,
      conceptId: facet.conceptId,
      sourceAnchorIds: facet.sourceAnchorIds
    });
    expect(prompt.scopeAnchor).toEqual({
      kind: "retrieval-facet",
      retrievalFacetId: facet.id,
      sourceAnchorIds: facet.sourceAnchorIds
    });
    expect(prompt).not.toHaveProperty("schedulerState");
    expect(prompt).not.toHaveProperty("due");
    expect(prompt).not.toHaveProperty("scheduledDays");
  });
});
