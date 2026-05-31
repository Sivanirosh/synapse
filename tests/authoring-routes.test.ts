import { describe, expect, it } from "vitest";
import { createDeterministicModelGateway, createInMemoryLearningEvidenceStore } from "@synapse/adapters";
import {
  getAuthoringRunRoute,
  listAuthoringCandidatesRoute,
  listVersionedSkillAssetsRoute,
  previewAuthoringRunRoute,
  ratifyRetrievalFacetRoute,
  sendAuthoringCandidateToRatificationRoute,
  startAuthoringRunRoute
} from "@synapse/server";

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

  return { store, context, source: normalized.source! };
}

describe("Native Authoring route contracts", () => {
  it("lists assets, previews, starts, reads, and hands candidates to Ratification without scheduling", async () => {
    const { store, context, source } = createAuthoringSource();
    const modelGateway = createDeterministicModelGateway({
      id: "authoring-route-model-1",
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
              alternates: ["cloze", "choice"],
              cloze: {
                text: "Posterior is proportional to likelihood times prior.",
                spans: [{ id: "posterior", start: 0, end: 9, answer: "Posterior" }]
              },
              choice: {
                options: [
                  {
                    id: "a",
                    text: "Posterior is proportional to likelihood times prior.",
                    isCorrect: true,
                    rationale: "Correct."
                  },
                  {
                    id: "b",
                    text: "The prior is proportional to the posterior alone.",
                    isCorrect: false,
                    rationale: "This drops the likelihood term."
                  }
                ]
              }
            },
            sourceAnchorIds: [source.id]
          }
        ]
      })
    });

    const assets = listVersionedSkillAssetsRoute({ store });
    expect(assets).toMatchObject({
      status: 200,
      body: {
        skillAssets: expect.arrayContaining([
          expect.objectContaining({ id: "builtin.recall-from-source", developerEditable: true }),
          expect.objectContaining({ id: "builtin.cloze-from-source", developerEditable: true }),
          expect.objectContaining({ id: "builtin.choice-from-source", developerEditable: true })
        ])
      }
    });

    const skillAssetIds = assets.body.skillAssets.map((asset) => asset.id);
    const preview = previewAuthoringRunRoute({
      store,
      studyContextId: context.id,
      body: {
        sourceIds: [source.id],
        skillAssetIds,
        languagePolicy: {
          sourceLanguage: "en",
          outputLanguage: "en"
        }
      }
    });

    expect(preview).toMatchObject({
      status: 200,
      body: {
        preview: {
          sourceChunkCount: 1,
          skillAssets: expect.arrayContaining([expect.objectContaining({ promptKind: "choice" })])
        }
      }
    });

    const started = await startAuthoringRunRoute({
      store,
      modelGateway,
      studyContextId: context.id,
      body: {
        sourceIds: [source.id],
        skillAssetIds,
        languagePolicy: {
          sourceLanguage: "en",
          outputLanguage: "en"
        },
        requestedAt: "2026-01-02T08:30:00.000Z"
      }
    });

    expect(started).toMatchObject({
      status: 201,
      body: {
        result: {
          run: {
            status: "completed",
            modelResponseId: "authoring-route-model-1"
          },
          candidates: [expect.objectContaining({ status: "queued_for_ratification" })]
        }
      }
    });
    expect(store.listScheduledRetrievalFacets(context.id)).toEqual([]);

    const runId = started.body.result.run.id;
    const candidateId = started.body.result.candidates[0]!.id;

    expect(getAuthoringRunRoute({ store, runId })).toMatchObject({
      status: 200,
      body: {
        run: {
          id: runId
        }
      }
    });
    expect(listAuthoringCandidatesRoute({ store, runId })).toMatchObject({
      status: 200,
      body: {
        candidates: [expect.objectContaining({ id: candidateId })]
      }
    });
    const handedOff = sendAuthoringCandidateToRatificationRoute({ store, candidateId });

    expect(handedOff).toMatchObject({
      status: 200,
      body: {
        candidate: {
          id: candidateId,
          ratificationCandidateId: expect.any(String)
        }
      }
    });
    expect(
      ratifyRetrievalFacetRoute({
        store,
        candidateId: handedOff.body.candidate.ratificationCandidateId!,
        body: {}
      })
    ).toMatchObject({
      status: 201,
      body: {
        retrievalFacet: {
          expectedRecall: "Posterior is proportional to likelihood times prior."
        }
      }
    });
  });

  it("returns stable authoring errors for missing policy and missing runs", () => {
    const { store, context, source } = createAuthoringSource();

    expect(
      previewAuthoringRunRoute({
        store,
        studyContextId: context.id,
        body: {
          sourceIds: [source.id],
          skillAssetIds: ["builtin.recall-from-source"]
        }
      })
    ).toMatchObject({
      status: 409,
      body: {
        error: {
          code: "authoring_language_policy_required"
        }
      }
    });

    expect(getAuthoringRunRoute({ store, runId: "missing-run" })).toMatchObject({
      status: 404,
      body: {
        error: {
          code: "authoring_run_not_found"
        }
      }
    });
  });
});
