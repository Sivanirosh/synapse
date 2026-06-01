import { describe, expect, it } from "vitest";
import { createDeterministicModelGateway, createInMemoryLearningEvidenceStore } from "@synapse/adapters";
import type { ModelGateway, ModelGatewayRequest } from "@synapse/domain/model-gateway";

function createAuthoringSource() {
  const store = createInMemoryLearningEvidenceStore();
  const context = store.createStudyContext({
    name: "Bayes revision",
    mode: "personal",
    studyLanguage: "en"
  });
  const inboxEntry = store.addSourceInboxEntry({
    studyContextId: context.id,
    contentType: "text/markdown",
    body: "# Bayes\n\nPosterior is proportional to likelihood times prior. P(E) normalizes the posterior."
  });
  const normalized = store.normalizeSourceInboxEntry({
    sourceInboxEntryId: inboxEntry.id
  });

  return { store, context, source: normalized.source!, chunks: normalized.chunks };
}

describe("Native Authoring pipeline", () => {
  it("lists developer-editable versioned skill assets for Recall, Cloze, and Choice", () => {
    const store = createInMemoryLearningEvidenceStore();

    expect(store.listVersionedSkillAssets()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: "builtin.recall-from-source", promptKind: "recall", version: expect.any(String) }),
        expect.objectContaining({ id: "builtin.cloze-from-source", promptKind: "cloze", version: expect.any(String) }),
        expect.objectContaining({ id: "builtin.choice-from-source", promptKind: "choice", version: expect.any(String) })
      ])
    );
  });

  it("requires an explicit Authoring language policy before preview or run", async () => {
    const { store, context, source } = createAuthoringSource();

    expect(() =>
      store.previewAuthoringRun({
        studyContextId: context.id,
        sourceIds: [source.id],
        skillAssetIds: ["builtin.recall-from-source"]
      })
    ).toThrowError(expect.objectContaining({ name: "AuthoringPipelineError" }));

    await expect(
      store.startAuthoringRun({
        modelGateway: createDeterministicModelGateway({ text: "{}" }),
        studyContextId: context.id,
        sourceIds: [source.id],
        skillAssetIds: ["builtin.recall-from-source"],
        requestedAt: "2026-01-02T08:30:00.000Z"
      })
    ).rejects.toThrowError(expect.objectContaining({ name: "AuthoringPipelineError" }));
  });

  it("generates valid Recall, Cloze, and Choice candidates into Ratification queue while rejecting invalid candidates", async () => {
    const { store, context, source } = createAuthoringSource();
    const modelGateway = createDeterministicModelGateway({
      id: "authoring-model-1",
      model: "local-authoring",
      text: JSON.stringify({
        candidates: [
          {
            conceptLabel: "Bayes theorem",
            expectedRecall: "Posterior is proportional to likelihood times prior.",
            answerKey: {
              expected: "Posterior is proportional to likelihood times prior."
            },
            promptFormatPolicy: {
              primary: "recall",
              alternates: []
            },
            sourceAnchorIds: [source.id]
          },
          {
            conceptLabel: "Bayes normalizer",
            expectedRecall: "P(E) normalizes the posterior.",
            answerKey: {
              expected: "P(E) normalizes the posterior."
            },
            promptFormatPolicy: {
              primary: "cloze",
              alternates: ["recall"],
              cloze: {
                text: "P(E) normalizes the posterior.",
                spans: [{ id: "normalizer", start: 0, end: 4, answer: "P(E)" }]
              }
            },
            sourceAnchorIds: [source.id]
          },
          {
            conceptLabel: "Bayes update choice",
            expectedRecall: "Likelihood updates the prior into the posterior.",
            answerKey: {
              expected: "Likelihood updates the prior into the posterior."
            },
            promptFormatPolicy: {
              primary: "choice",
              alternates: ["recall"],
              choice: {
                options: [
                  { id: "a", text: "Likelihood updates the prior into the posterior.", isCorrect: true, rationale: "Correct." },
                  { id: "b", text: "The prior updates the likelihood.", isCorrect: false, rationale: "The likelihood is the evidence model, not the updated belief." }
                ]
              }
            },
            sourceAnchorIds: [source.id]
          },
          {
            conceptLabel: "Invalid choice",
            expectedRecall: "Likelihood updates the prior.",
            answerKey: {
              expected: "Likelihood updates the prior."
            },
            promptFormatPolicy: {
              primary: "choice",
              alternates: ["recall"],
              choice: {
                options: [
                  { id: "a", text: "Likelihood updates prior", isCorrect: true, rationale: "Correct." },
                  { id: "b", text: "Prior updates likelihood", isCorrect: false }
                ]
              }
            },
            sourceAnchorIds: [source.id]
          },
          {
            conceptLabel: "Invalid cloze",
            expectedRecall: "Posterior uses a normalizer.",
            answerKey: {
              expected: "Posterior uses a normalizer."
            },
            promptFormatPolicy: {
              primary: "cloze",
              alternates: ["recall"],
              cloze: {
                text: "Posterior uses a normalizer.",
                spans: [{ id: "bad", start: 50, end: 60, answer: "missing" }]
              }
            },
            sourceAnchorIds: [source.id]
          }
        ]
      })
    });

    const preview = store.previewAuthoringRun({
      studyContextId: context.id,
      sourceIds: [source.id],
      skillAssetIds: ["builtin.recall-from-source", "builtin.cloze-from-source", "builtin.choice-from-source"],
      languagePolicy: {
        sourceLanguage: "en",
        outputLanguage: "en"
      }
    });
    const result = await store.startAuthoringRun({
      modelGateway,
      studyContextId: context.id,
      sourceIds: [source.id],
      skillAssetIds: preview.skillAssets.map((asset) => asset.id),
      languagePolicy: preview.languagePolicy,
      requestedAt: "2026-01-02T08:30:00.000Z"
    });

    expect(result.run).toMatchObject({
      status: "completed_with_rejections",
      modelResponseId: "authoring-model-1"
    });
    expect(result.candidates.filter((candidate) => candidate.status === "queued_for_ratification")).toHaveLength(3);
    expect(result.candidates.filter((candidate) => candidate.status === "rejected")).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          validationIssues: expect.arrayContaining([expect.objectContaining({ code: "choice_distractor_rationale_required" })])
        }),
        expect.objectContaining({
          validationIssues: expect.arrayContaining([expect.objectContaining({ code: "invalid_cloze_span" })])
        })
      ])
    );
    expect(store.listScheduledRetrievalFacets(context.id)).toEqual([]);
    expect(store.listFacetCandidates(result.createdConceptIds[0]!).some((candidate) => candidate.status === "candidate")).toBe(true);
    expect(store.getAuthoringRun(result.run.id)).toEqual(result.run);
    expect(store.listAuthoringCandidates(result.run.id)).toEqual(result.candidates);
  });

  it("repairs invalid generated candidates once before preserving rejections", async () => {
    const { store, context, source } = createAuthoringSource();
    const requests: ModelGatewayRequest[] = [];
    const modelGateway: ModelGateway = {
      async run(request) {
        requests.push(request);
        const isRepair = Boolean(request.metadata?.repair);
        const text = JSON.stringify({
          candidates: [
            isRepair
              ? {
                  conceptLabel: "Bayes theorem",
                  expectedRecall: "Posterior is proportional to likelihood times prior.",
                  answerKey: {
                    expected: "Posterior is proportional to likelihood times prior."
                  },
                  promptFormatPolicy: {
                    primary: "recall",
                    alternates: []
                  },
                  sourceAnchorIds: [source.id]
                }
              : {
                  conceptLabel: "Bayes theorem",
                  expectedRecall: "Posterior is proportional to likelihood times prior.",
                  answerKey: {
                    expected: "Posterior is proportional to likelihood times prior."
                  },
                  promptFormatPolicy: {
                    primary: "recall",
                    alternates: []
                  },
                  sourceAnchorIds: ["outside-source"]
                }
          ]
        });

        return {
          id: isRepair ? "authoring-repair-1" : "authoring-initial-1",
          model: request.model,
          text,
          chunks: [
            { type: "text-delta", text },
            { type: "finish", finishReason: "stop" }
          ],
          finishReason: "stop"
        };
      }
    };

    const result = await store.startAuthoringRun({
      modelGateway,
      studyContextId: context.id,
      sourceIds: [source.id],
      skillAssetIds: ["builtin.recall-from-source"],
      languagePolicy: {
        sourceLanguage: "en",
        outputLanguage: "en"
      },
      requestedAt: "2026-01-02T08:30:00.000Z"
    });

    expect(requests).toHaveLength(2);
    expect(requests[0]).toMatchObject({
      responseFormat: "json",
      responseJsonName: "AuthoringCandidates"
    });
    expect(requests[1]!.metadata?.repair).toMatchObject({
      validationIssues: [
        expect.objectContaining({
          candidateIndex: 0
        })
      ]
    });
    expect(result.run.status).toBe("completed");
    expect(result.candidates).toEqual([
      expect.objectContaining({
        status: "queued_for_ratification",
        conceptLabel: "Bayes theorem",
        validationIssues: []
      })
    ]);
  });

  it("keeps recall candidates valid when a model incorrectly puts selected skills in alternates", async () => {
    const { store, context, source } = createAuthoringSource();
    const modelGateway = createDeterministicModelGateway({
      id: "authoring-alternate-invalid-1",
      model: "local-authoring",
      text: JSON.stringify({
        candidates: [
          {
            conceptLabel: "Bayes theorem",
            expectedRecall: "Posterior is proportional to likelihood times prior.",
            answerKey: {
              expected: "Posterior is proportional to likelihood times prior."
            },
            promptFormatPolicy: {
              primary: "recall",
              alternates: ["cloze", "choice"]
            },
            sourceAnchorIds: [source.id]
          }
        ]
      })
    });

    const result = await store.startAuthoringRun({
      modelGateway,
      studyContextId: context.id,
      sourceIds: [source.id],
      skillAssetIds: ["builtin.recall-from-source", "builtin.cloze-from-source", "builtin.choice-from-source"],
      languagePolicy: {
        sourceLanguage: "en",
        outputLanguage: "en"
      },
      requestedAt: "2026-01-02T08:30:00.000Z"
    });

    expect(result.run.status).toBe("completed");
    expect(result.candidates).toEqual([
      expect.objectContaining({
        status: "queued_for_ratification",
        promptFormatPolicy: {
          primary: "recall",
          alternates: []
        },
        validationIssues: []
      })
    ]);
    expect(store.listFacetCandidates(result.createdConceptIds[0]!)).toEqual([
      expect.objectContaining({
        status: "candidate",
        promptFormatPolicy: {
          primary: "recall",
          alternates: []
        }
      })
    ]);
  });
});
