import { describe, expect, it } from "vitest";
import {
  PromptRendererError,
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
    answerKey: {
      expected: "Posterior is proportional to likelihood times prior.",
      acceptedVariants: ["The posterior is proportional to the likelihood multiplied by the prior."],
      sourceAnchorIds: ["55555555-5555-4555-8555-555555555555"]
    },
    promptFormatPolicy: {
      primary: "recall",
      alternates: ["cloze", "choice"],
      cloze: {
        text: "Posterior is proportional to likelihood times prior.",
        spans: [
          {
            id: "span_posterior",
            start: 0,
            end: 9,
            answer: "Posterior"
          }
        ]
      },
      choice: {
        options: [
          {
            id: "choice_correct",
            text: "Likelihood times prior, normalized by evidence.",
            isCorrect: true
          },
          {
            id: "choice_likelihood_only",
            text: "Likelihood alone determines the posterior.",
            isCorrect: false,
            rationale: "This ignores the prior, a common base-rate misconception."
          },
          {
            id: "choice_prior_only",
            text: "The prior alone determines the posterior.",
            isCorrect: false,
            rationale: "This ignores the likelihood contributed by the observed evidence."
          }
        ]
      }
    },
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
      promptKind: "recall",
      promptText: "Write the answer from memory before revealing the expected answer.",
      expectedRecall: "Posterior is proportional to likelihood times prior.",
      answerKey: facet.answerKey,
      renderedAt
    });
    expect(renderDeterministicPromptInstance({ retrievalFacet: facet, renderedAt })).toEqual(prompt);
  });

  it("renders Cloze and Choice Prompt Instances for the same Retrieval Facet without Scheduler state", () => {
    const facet = createRetrievalFacet();

    const cloze = renderDeterministicPromptInstance({
      retrievalFacet: facet,
      promptFormat: "cloze",
      renderedAt
    });
    const choice = renderDeterministicPromptInstance({
      retrievalFacet: facet,
      promptFormat: "choice",
      renderedAt
    });

    expect(cloze).toMatchObject({
      promptKind: "cloze",
      retrievalFacetId: facet.id,
      cloze: {
        text: "Posterior is proportional to likelihood times prior.",
        spans: [
          {
            id: "span_posterior",
            answer: "Posterior"
          }
        ]
      }
    });
    expect(choice).toMatchObject({
      promptKind: "choice",
      retrievalFacetId: facet.id
    });
    expect(choice.choices).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: "choice_correct",
          isCorrect: true
        }),
        expect.objectContaining({
          id: "choice_likelihood_only",
          isCorrect: false,
          rationale: "This ignores the prior, a common base-rate misconception."
        })
      ])
    );
    expect(cloze).not.toHaveProperty("schedulerState");
    expect(choice).not.toHaveProperty("schedulerState");
    expect(cloze.retrievalFacetId).toBe(choice.retrievalFacetId);
  });

  it("rejects invalid Cloze spans and Choice distractors with stable error codes", () => {
    const facet = createRetrievalFacet();
    const invalidClozeFacet: RetrievalFacet = {
      ...facet,
      promptFormatPolicy: {
        primary: "cloze",
        alternates: [],
        cloze: {
          text: "Posterior",
          spans: [
            {
              id: "bad_span",
              start: 8,
              end: 2,
              answer: "Posterior"
            }
          ]
        }
      }
    };
    const invalidChoiceFacet: RetrievalFacet = {
      ...facet,
      promptFormatPolicy: {
        primary: "choice",
        alternates: [],
        choice: {
          options: [
            {
              id: "correct",
              text: "Likelihood times prior.",
              isCorrect: true
            },
            {
              id: "distractor",
              text: "Prior only.",
              isCorrect: false
            }
          ]
        }
      }
    };

    expect(() =>
      renderDeterministicPromptInstance({
        retrievalFacet: invalidClozeFacet,
        renderedAt
      })
    ).toThrowError(expect.objectContaining({ name: "PromptRendererError", code: "invalid_cloze_span" }) as PromptRendererError);
    expect(() =>
      renderDeterministicPromptInstance({
        retrievalFacet: invalidChoiceFacet,
        renderedAt
      })
    ).toThrowError(
      expect.objectContaining({
        name: "PromptRendererError",
        code: "choice_prompt_requires_distractor_rationales"
      }) as PromptRendererError
    );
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
