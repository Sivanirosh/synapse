import { describe, expect, it } from "vitest";
import { createDeterministicModelGateway, createInMemoryLearningEvidenceStore } from "@synapse/adapters";
import {
  discardAuthoringCandidateRoute,
  getAuthoringRunRoute,
  getLatestAuthoringRunRoute,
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

  return { store, context, source: normalized.source!, chunks: normalized.chunks };
}

describe("Native Authoring route contracts", () => {
  it("lists assets, previews, starts, reads, and hands candidates to Ratification without scheduling", async () => {
    const { store, context, source, chunks } = createAuthoringSource();
    const quote = {
      sourceId: source.id,
      sourceChunkId: chunks[0]!.id,
      quote: "Posterior is proportional to likelihood times prior."
    };
    const modelGateway = createDeterministicModelGateway({
      id: "authoring-route-model-1",
      model: "local-authoring",
      text: JSON.stringify({
        candidates: [
	          {
	            conceptLabel: "Bayes theorem",
	            promptText: "How does Bayes theorem relate the posterior to the likelihood and prior?",
	            expectedRecall: "Posterior is proportional to likelihood times prior.",
	            answerKey: {
	              expected: "Posterior is proportional to likelihood times prior.",
	              sourceQuotes: [quote]
	            },
	            promptFormatPolicy: {
	              primary: "recall",
	              alternates: ["cloze", "choice"],
	              recall: {
	                promptText: "How does Bayes theorem relate the posterior to the likelihood and prior?"
	              },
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
	            sourceAnchorIds: [source.id],
	            sourceChunkIds: [chunks[0]!.id],
	            sourceQuotes: [quote]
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

    const skillAssetIds = ["builtin.recall-from-source"];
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
          skillAssets: [expect.objectContaining({ promptKind: "recall" })]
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
          candidates: [expect.objectContaining({ status: "valid" })]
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
    const repeatedHandOff = sendAuthoringCandidateToRatificationRoute({ store, candidateId });

    expect(handedOff).toMatchObject({
      status: 200,
      body: {
        candidate: {
          id: candidateId,
          status: "queued_for_ratification",
          ratificationCandidateId: expect.any(String)
        }
      }
    });
    expect(repeatedHandOff).toEqual(handedOff);
    expect(getLatestAuthoringRunRoute({ store, studyContextId: context.id })).toMatchObject({
      status: 200,
      body: {
        result: {
          run: { id: runId },
          candidates: [
            expect.objectContaining({
              id: candidateId,
              status: "queued_for_ratification",
              answerKey: expect.objectContaining({ expected: "Posterior is proportional to likelihood times prior." }),
              promptFormatPolicy: expect.objectContaining({ primary: "recall" }),
              sourceAnchorIds: [source.id],
              modelResponseId: "authoring-route-model-1"
            })
          ]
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

  it("discards generated candidates before Ratification", async () => {
    const { store, context, source, chunks } = createAuthoringSource();
    const quote = {
      sourceId: source.id,
      sourceChunkId: chunks[0]!.id,
      quote: "Posterior is proportional to likelihood times prior."
    };
    const modelGateway = createDeterministicModelGateway({
      id: "authoring-route-discard-1",
      model: "local-authoring",
      text: JSON.stringify({
        candidates: [
          {
            conceptLabel: "Bayes theorem",
            promptText: "How does Bayes theorem relate the posterior to the likelihood and prior?",
            expectedRecall: "Posterior is proportional to likelihood times prior.",
            answerKey: {
              expected: "Posterior is proportional to likelihood times prior.",
              sourceQuotes: [quote]
            },
            promptFormatPolicy: {
              primary: "recall",
              alternates: [],
              recall: {
                promptText: "How does Bayes theorem relate the posterior to the likelihood and prior?"
              }
            },
            sourceAnchorIds: [source.id],
            sourceChunkIds: [chunks[0]!.id],
            sourceQuotes: [quote]
          }
        ]
      })
    });
    const started = await startAuthoringRunRoute({
      store,
      modelGateway,
      studyContextId: context.id,
      body: {
        sourceIds: [source.id],
        skillAssetIds: ["builtin.recall-from-source"],
        languagePolicy: {
          sourceLanguage: "en",
          outputLanguage: "en"
        },
        requestedAt: "2026-01-02T08:30:00.000Z"
      }
    });
    const candidateId = started.body.result.candidates[0]!.id;

    expect(discardAuthoringCandidateRoute({
      store,
      candidateId,
      body: { discardedAt: "2026-01-02T08:35:00.000Z" }
    })).toMatchObject({
      status: 200,
      body: {
        candidate: {
          id: candidateId,
          status: "discarded",
          statusUpdatedAt: "2026-01-02T08:35:00.000Z"
        }
      }
    });
    expect(sendAuthoringCandidateToRatificationRoute({ store, candidateId })).toMatchObject({
      status: 409,
      body: {
        error: {
          code: "authoring_candidate_discard_failed"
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
