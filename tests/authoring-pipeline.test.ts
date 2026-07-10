import { describe, expect, it } from "vitest";
import { createDeterministicModelGateway, createInMemoryLearningEvidenceStore, readAiWorkflowTrace } from "@synapse/adapters";
import { ModelGatewayError, type ModelGateway, type ModelGatewayRequest } from "@synapse/domain/model-gateway";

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

function sourceGrounding(
  source: { readonly id: string },
  chunks: readonly { readonly id: string; readonly text: string }[],
  quote = "Posterior is proportional to likelihood times prior."
) {
  const chunk = chunks.find((item) => item.text.includes(quote)) ?? chunks[0]!;
  return {
    sourceAnchorIds: [source.id],
    sourceChunkIds: [chunk.id],
    sourceQuotes: [
      {
        sourceId: source.id,
        sourceChunkId: chunk.id,
        quote
      }
    ]
  };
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
    const { store, context, source, chunks } = createAuthoringSource();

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

  it("generates atomic Authoring candidates while preserving invalid outputs as rejected", async () => {
    const { store, context, source, chunks } = createAuthoringSource();
    const modelGateway: ModelGateway = {
      async run(request) {
        const task = JSON.parse(request.messages.find((message) => message.role === "user")?.content ?? "{}") as {
          readonly promptKind?: string;
        };
        const candidate = task.promptKind === "cloze"
          ? {
              conceptLabel: "Invalid cloze",
              promptText: "Fill the missing term in the posterior statement.",
              expectedRecall: "Posterior uses a normalizer.",
              answerKey: {
                expected: "Posterior uses a normalizer.",
                sourceQuotes: sourceGrounding(source, chunks).sourceQuotes
              },
              promptFormatPolicy: {
                primary: "cloze",
                alternates: ["recall"],
                cloze: {
                  text: "Posterior uses a normalizer.",
                  spans: [{ id: "bad", start: 50, end: 60, answer: "missing" }]
                }
              },
              ...sourceGrounding(source, chunks)
            }
          : task.promptKind === "choice"
            ? {
                conceptLabel: "Invalid choice",
                promptText: "Which statement describes the Bayesian update?",
                expectedRecall: "Likelihood updates the prior.",
                answerKey: {
                  expected: "Likelihood updates the prior.",
                  sourceQuotes: sourceGrounding(source, chunks).sourceQuotes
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
                ...sourceGrounding(source, chunks)
              }
            : {
            conceptLabel: "Bayes theorem",
            promptText: "How does Bayes theorem relate the posterior to the likelihood and prior?",
            expectedRecall: "Posterior is proportional to likelihood times prior.",
            answerKey: {
              expected: "Posterior is proportional to likelihood times prior.",
              sourceQuotes: sourceGrounding(source, chunks).sourceQuotes
            },
            promptFormatPolicy: {
              primary: "recall",
              alternates: [],
              recall: {
                promptText: "How does Bayes theorem relate the posterior to the likelihood and prior?"
              }
            },
            ...sourceGrounding(source, chunks)
          };
        const text = JSON.stringify({ candidate });

        return {
          id: `authoring-model-${task.promptKind}`,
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
      modelResponseId: "authoring-model-recall"
    });
    expect(result.candidates.filter((candidate) => candidate.status === "valid")).toHaveLength(1);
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
    expect(result.createdConceptIds).toEqual([]);
    expect(store.listScheduledRetrievalFacets(context.id)).toEqual([]);
    expect(store.getAuthoringRun(result.run.id)).toEqual(result.run);
    expect(store.listAuthoringCandidates(result.run.id)).toEqual(result.candidates);

    expect(result.run.generationTraceId).toEqual(expect.any(String));
    expect(result.candidates).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          promptText: "How does Bayes theorem relate the posterior to the likelihood and prior?",
          sourceChunkIds: [chunks[0]!.id],
          sourceQuotes: sourceGrounding(source, chunks).sourceQuotes,
          generationTraceId: result.run.generationTraceId
        })
      ])
    );
    expect(readAiWorkflowTrace(result.run.generationTraceId!)).toMatchObject({
      workflowId: "native-authoring",
      studyContextId: context.id,
      canonicalRefs: expect.objectContaining({
        studyContextId: context.id,
        authoringRunId: result.run.id,
        sourceIds: [source.id]
      }),
      events: expect.arrayContaining([
        expect.objectContaining({ type: "model-task-started" }),
        expect.objectContaining({ type: "model-task-completed" }),
        expect.objectContaining({
          type: "validation-result",
          data: expect.objectContaining({
            validCandidateCount: 1,
            rejectedCandidateCount: 2
          })
        })
      ])
    });
  });

  it("runs each requested question skill as its own atomic model session", async () => {
    const store = createInMemoryLearningEvidenceStore();
    const context = store.createStudyContext({
      name: "Atomic Bayes revision",
      mode: "personal",
      studyLanguage: "en"
    });
    const inboxEntry = store.addSourceInboxEntry({
      studyContextId: context.id,
      contentType: "text/markdown",
      body:
        "# Bayes\n\nPosterior is proportional to likelihood times prior. P(E) normalizes the posterior. Base-rate neglect ignores the prior."
    });
    const normalized = store.normalizeSourceInboxEntry({ sourceInboxEntryId: inboxEntry.id });
    const source = normalized.source!;
    const chunks = normalized.chunks;
    const requests: ModelGatewayRequest[] = [];
    const quoteFor = (quote: string) => sourceGrounding(source, chunks, quote);
    const modelGateway: ModelGateway = {
      async run(request) {
        requests.push(request);
        const userMessage = request.messages.find((message) => message.role === "user");
        const task = JSON.parse(userMessage?.content ?? "{}") as { readonly promptKind?: string };
        const promptKind = task.promptKind;
        const candidate = promptKind === "cloze"
          ? {
              conceptLabel: "Bayes normalizer",
              promptText: "Fill the missing normalizer in this Bayes statement.",
              expectedRecall: "P(E) normalizes the posterior.",
              answerKey: {
                expected: "P(E) normalizes the posterior.",
                sourceQuotes: quoteFor("P(E) normalizes the posterior.").sourceQuotes
              },
              promptFormatPolicy: {
                primary: "cloze",
                alternates: [],
                cloze: {
                  text: "P(E) normalizes the posterior.",
                  spans: [{ id: "normalizer", start: 0, end: 4, answer: "P(E)" }]
                }
              },
              ...quoteFor("P(E) normalizes the posterior.")
            }
          : promptKind === "choice"
            ? {
                conceptLabel: "Base-rate neglect",
                promptText: "Which statement best describes base-rate neglect?",
                expectedRecall: "Base-rate neglect ignores the prior.",
                answerKey: {
                  expected: "Base-rate neglect ignores the prior.",
                  sourceQuotes: quoteFor("Base-rate neglect ignores the prior.").sourceQuotes
                },
                promptFormatPolicy: {
                  primary: "choice",
                  alternates: [],
                  choice: {
                    options: [
                      { id: "a", text: "Base-rate neglect ignores the prior.", isCorrect: true, rationale: "Correct." },
                      {
                        id: "b",
                        text: "Base-rate neglect ignores the likelihood.",
                        isCorrect: false,
                        rationale: "The cited sentence says the prior is ignored."
                      }
                    ]
                  }
                },
                ...quoteFor("Base-rate neglect ignores the prior.")
              }
            : {
                conceptLabel: "Bayes posterior update",
                promptText: "How does Bayes theorem relate the posterior to the likelihood and prior?",
                expectedRecall: "Posterior is proportional to likelihood times prior.",
                answerKey: {
                  expected: "Posterior is proportional to likelihood times prior.",
                  sourceQuotes: quoteFor("Posterior is proportional to likelihood times prior.").sourceQuotes
                },
                promptFormatPolicy: {
                  primary: "recall",
                  alternates: [],
                  recall: {
                    promptText: "How does Bayes theorem relate the posterior to the likelihood and prior?"
                  }
                },
                ...quoteFor("Posterior is proportional to likelihood times prior.")
              };
        const text = JSON.stringify({ candidate });

        return {
          id: `atomic-${promptKind}`,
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
      skillAssetIds: ["builtin.recall-from-source", "builtin.cloze-from-source", "builtin.choice-from-source"],
      languagePolicy: {
        sourceLanguage: "en",
        outputLanguage: "en"
      },
      requestedAt: "2026-01-02T08:30:00.000Z"
    });

    const promptKinds = requests.map((request) => {
      const userMessage = request.messages.find((message) => message.role === "user");
      return (JSON.parse(userMessage?.content ?? "{}") as { readonly promptKind?: string }).promptKind;
    });

    expect(promptKinds).toEqual(["recall", "cloze", "choice"]);
    expect(new Set(requests.map((request) => request.metadata?.sessionId)).size).toBe(3);
    expect(result.run.status).toBe("completed");
    expect(result.candidates.map((candidate) => candidate.promptFormatPolicy?.primary)).toEqual(["recall", "cloze", "choice"]);
    expect(new Set(result.candidates.map((candidate) => candidate.expectedRecall)).size).toBe(3);
    expect(result.candidates.every((candidate) => candidate.status === "valid")).toBe(true);
  });

  it("plans about one atomic Authoring task per eligible Source section in large Source packs", async () => {
    const store = createInMemoryLearningEvidenceStore();
    const context = store.createStudyContext({
      name: "Large source revision",
      mode: "personal",
      studyLanguage: "en"
    });
    const body = Array.from({ length: 20 }, (_, index) => {
      const topic = index + 1;
      return `## Topic ${topic}\n\nTopic ${topic} explains focused claim ${topic} for source-grounded practice.`;
    }).join("\n\n");
    const inboxEntry = store.addSourceInboxEntry({
      studyContextId: context.id,
      contentType: "text/markdown",
      body
    });
    const normalized = store.normalizeSourceInboxEntry({ sourceInboxEntryId: inboxEntry.id });
    const source = normalized.source!;
    const chunks = normalized.chunks;
    const requests: ModelGatewayRequest[] = [];
    const modelGateway: ModelGateway = {
      async run(request) {
        requests.push(request);
        const userMessage = request.messages.find((message) => message.role === "user");
        const task = JSON.parse(userMessage?.content ?? "{}") as {
          readonly promptKind?: "recall" | "cloze" | "choice";
          readonly sourceChunk?: {
            readonly id?: string;
            readonly text?: string;
          };
          readonly sourceQuote?: string;
        };
        const promptKind = task.promptKind ?? "recall";
        const sourceChunkId = task.sourceChunk?.id ?? chunks[0]!.id;
        const quote = task.sourceQuote ?? task.sourceChunk?.text ?? chunks[0]!.text;
        const grounding = {
          sourceAnchorIds: [source.id],
          sourceChunkIds: [sourceChunkId],
          sourceQuotes: [
            {
              sourceId: source.id,
              sourceChunkId,
              quote
            }
          ]
        };
        const baseCandidate = {
          conceptLabel: `Topic ${requests.length}`,
          expectedRecall: quote,
          answerKey: {
            expected: quote,
            sourceQuotes: grounding.sourceQuotes
          },
          ...grounding
        };
        const candidate = promptKind === "cloze"
          ? {
              ...baseCandidate,
              promptText: "Complete the missing source phrase.",
              promptFormatPolicy: {
                primary: "cloze",
                alternates: [],
                cloze: {
                  text: quote,
                  spans: [{ id: "topic", start: 0, end: 5, answer: "Topic" }]
                }
              }
            }
          : promptKind === "choice"
            ? {
                ...baseCandidate,
                promptText: "Which statement is supported by this source section?",
                promptFormatPolicy: {
                  primary: "choice",
                  alternates: [],
                  choice: {
                    options: [
                      { id: "a", text: quote, isCorrect: true, rationale: "This option quotes the selected source section." },
                      { id: "b", text: "The source section discusses an unrelated claim.", isCorrect: false, rationale: "This claim is not in the selected source quote." }
                    ]
                  }
                }
              }
            : {
                ...baseCandidate,
                promptText: "What focused claim should be practiced from this source section?",
                promptFormatPolicy: {
                  primary: "recall",
                  alternates: [],
                  recall: {
                    promptText: "What focused claim should be practiced from this source section?"
                  }
                }
              };
        const text = JSON.stringify({ candidate });

        return {
          id: `large-pack-${requests.length}`,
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

    expect(chunks).toHaveLength(20);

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
    const promptKinds = requests.map((request) => {
      const userMessage = request.messages.find((message) => message.role === "user");
      return (JSON.parse(userMessage?.content ?? "{}") as { readonly promptKind?: string }).promptKind;
    });

    expect(promptKinds.slice(0, 6)).toEqual(["recall", "cloze", "choice", "recall", "cloze", "choice"]);
    expect(requests).toHaveLength(20);
    expect(result.candidates).toHaveLength(20);
    expect(new Set(requests.map((request) => {
      const userMessage = request.messages.find((message) => message.role === "user");
      return (JSON.parse(userMessage?.content ?? "{}") as { readonly sourceChunk?: { readonly id?: string } }).sourceChunk?.id;
    }))).toEqual(new Set(chunks.map((chunk) => chunk.id)));
    expect(readAiWorkflowTrace(result.run.generationTraceId!)).toMatchObject({
      task: {
        request: expect.objectContaining({
          eligibleTaskCount: 20,
          selectedSkillCount: 3,
          taskCount: 20
        })
      }
    });
  });

  it("rejects recall candidates whose concept label duplicates the expected answer", async () => {
    const { store, context, source, chunks } = createAuthoringSource();
    const duplicatedAnswer = "Posterior is proportional to likelihood times prior.";
    const modelGateway = createDeterministicModelGateway({
      id: "authoring-duplicate-answer-1",
      model: "local-authoring",
      text: JSON.stringify({
        candidates: [
          {
            conceptLabel: duplicatedAnswer,
            promptText: "How does Bayes theorem relate the posterior to the likelihood and prior?",
            expectedRecall: duplicatedAnswer,
            answerKey: {
              expected: duplicatedAnswer,
              sourceQuotes: sourceGrounding(source, chunks).sourceQuotes
            },
            promptFormatPolicy: {
              primary: "recall",
              alternates: [],
              recall: {
                promptText: "How does Bayes theorem relate the posterior to the likelihood and prior?"
              }
            },
            ...sourceGrounding(source, chunks)
          }
        ]
      })
    });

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

    expect(result.run.status).toBe("completed_with_rejections");
    expect(result.candidates).toEqual([
      expect.objectContaining({
        status: "rejected",
        validationIssues: expect.arrayContaining([expect.objectContaining({ code: "concept_label_duplicates_answer" })])
      })
    ]);
  });

  it("preserves invalid generated candidates as rejections without an automatic repair pass", async () => {
    const { store, context, source, chunks } = createAuthoringSource();
    const requests: ModelGatewayRequest[] = [];
    const modelGateway: ModelGateway = {
      async run(request) {
        requests.push(request);
        const text = JSON.stringify({
          candidate: {
            conceptLabel: "Bayes theorem",
            promptText: "How does Bayes theorem relate the posterior to the likelihood and prior?",
            expectedRecall: "Posterior is proportional to likelihood times prior.",
            answerKey: {
              expected: "Posterior is proportional to likelihood times prior.",
              sourceQuotes: sourceGrounding(source, chunks).sourceQuotes
            },
            promptFormatPolicy: {
              primary: "recall",
              alternates: [],
              recall: {
                promptText: "How does Bayes theorem relate the posterior to the likelihood and prior?"
              }
            },
            sourceChunkIds: [chunks[0]!.id],
            sourceQuotes: sourceGrounding(source, chunks).sourceQuotes,
            sourceAnchorIds: ["outside-source"]
          }
        });

        return {
          id: "authoring-invalid-1",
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

    expect(requests).toHaveLength(1);
    expect(requests[0]).toMatchObject({
      responseFormat: "json",
      responseJsonName: "RecallQuestionCandidate"
    });
    expect(requests[0]!.metadata?.repair).toBeUndefined();
    expect(result.run.status).toBe("completed_with_rejections");
    expect(result.candidates).toEqual([
      expect.objectContaining({
        status: "rejected",
        conceptLabel: "Bayes theorem",
        validationIssues: expect.arrayContaining([expect.objectContaining({ code: "source_required" })])
      })
    ]);
  });

  it("rejects atomic Authoring tasks instead of creating valid fallback cards when structured output fails", async () => {
    const { store, context, source, chunks } = createAuthoringSource();
    const modelGateway: ModelGateway = {
      async run() {
        throw new ModelGatewayError(
          "structured_output_invalid",
          "ollama request failed: No object generated: could not parse the response."
        );
      }
    };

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

    expect(result.run).toMatchObject({
      status: "completed_with_rejections"
    });
    expect(result.candidates).toHaveLength(3);
    expect(result.candidates.map((candidate) => candidate.promptFormatPolicy?.primary)).toEqual(["recall", "cloze", "choice"]);
    expect(result.candidates.every((candidate) => candidate.status === "rejected")).toBe(true);
    expect(result.candidates.flatMap((candidate) => candidate.validationIssues)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: "invalid_model_output",
          message: expect.stringContaining("could not parse")
        })
      ])
    );
    expect(result.candidates.flatMap((candidate) => candidate.validationIssues.map((issue) => issue.code))).toEqual([
      "invalid_model_output",
      "invalid_model_output",
      "invalid_model_output"
    ]);
    expect(result.candidates.every((candidate) => candidate.expectedRecall !== chunks[0]!.text)).toBe(true);
    expect(store.getAuthoringRun(result.run.id)).toEqual(result.run);
    expect(store.getLatestAuthoringRun(context.id)?.run).toEqual(result.run);

    const database = (store as unknown as {
      readonly database: {
        readonly prepare: (sql: string) => { readonly run: (...values: unknown[]) => unknown };
      };
    }).database;
    const legacyRunJson = JSON.stringify({ ...result.run, modelResponseId: null }).replace(
      '"modelResponseId":null',
      '"modelResponseId":undefined'
    );
    expect(legacyRunJson).toContain('"modelResponseId":undefined');
    database.prepare("UPDATE authoring_runs SET run_json = ? WHERE id = ?").run(legacyRunJson, result.run.id);
    expect(store.getAuthoringRun(result.run.id)).toEqual(result.run);
    expect(store.getLatestAuthoringRun(context.id)?.run).toEqual(result.run);
  });

  it("keeps recall candidates valid when a model incorrectly puts selected skills in alternates", async () => {
    const { store, context, source, chunks } = createAuthoringSource();
    const modelGateway = createDeterministicModelGateway({
      id: "authoring-alternate-invalid-1",
      model: "local-authoring",
      text: JSON.stringify({
        candidates: [
          {
            conceptLabel: "Bayes theorem",
            promptText: "How does Bayes theorem relate the posterior to the likelihood and prior?",
            expectedRecall: "Posterior is proportional to likelihood times prior.",
            answerKey: {
              expected: "Posterior is proportional to likelihood times prior.",
              sourceQuotes: sourceGrounding(source, chunks).sourceQuotes
            },
            promptFormatPolicy: {
              primary: "recall",
              alternates: ["cloze", "choice"],
              recall: {
                promptText: "How does Bayes theorem relate the posterior to the likelihood and prior?"
              }
            },
            ...sourceGrounding(source, chunks)
          }
        ]
      })
    });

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

    expect(result.run.status).toBe("completed");
    expect(result.candidates).toEqual([
      expect.objectContaining({
        status: "valid",
        promptFormatPolicy: expect.objectContaining({
          primary: "recall",
          alternates: []
        }),
        validationIssues: []
      })
    ]);
    const queued = store.sendCandidateToRatification(result.candidates[0]!.id);

    expect(queued.status).toBe("queued_for_ratification");
    expect(store.listFacetCandidates(store.listConcepts(context.id)[0]!.id)).toEqual([
      expect.objectContaining({
        status: "candidate",
        promptFormatPolicy: expect.objectContaining({
          primary: "recall",
          alternates: []
        })
      })
    ]);
  });

  it("discards generated Draft Cards without creating Ratification or Scheduler state", async () => {
    const { store, context, source, chunks } = createAuthoringSource();
    const modelGateway = createDeterministicModelGateway({
      id: "authoring-discard-1",
      model: "local-authoring",
      text: JSON.stringify({
        candidates: [
          {
            conceptLabel: "Bayes theorem",
            promptText: "How does Bayes theorem relate the posterior to the likelihood and prior?",
            expectedRecall: "Posterior is proportional to likelihood times prior.",
            answerKey: {
              expected: "Posterior is proportional to likelihood times prior.",
              sourceQuotes: sourceGrounding(source, chunks).sourceQuotes
            },
            promptFormatPolicy: {
              primary: "recall",
              alternates: [],
              recall: {
                promptText: "How does Bayes theorem relate the posterior to the likelihood and prior?"
              }
            },
            ...sourceGrounding(source, chunks)
          }
        ]
      })
    });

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
    const candidateId = result.candidates[0]!.id;
    const discarded = store.discardAuthoringCandidate(candidateId, "2026-01-02T08:35:00.000Z");

    expect(discarded).toMatchObject({
      id: candidateId,
      status: "discarded",
      statusUpdatedAt: "2026-01-02T08:35:00.000Z",
      ratificationCandidateId: undefined
    });
    expect(store.discardAuthoringCandidate(candidateId, "2026-01-02T08:36:00.000Z")).toEqual(discarded);
    expect(store.listAuthoringCandidates(result.run.id)).toEqual([discarded]);
    expect(() => store.sendCandidateToRatification(candidateId)).toThrowError(expect.objectContaining({ name: "AuthoringPipelineError" }));
    expect(store.listConcepts(context.id)).toEqual([]);
    expect(store.listScheduledRetrievalFacets(context.id)).toEqual([]);
  });

  it("preserves learner-facing recall promptText from Authoring through ratified Review rendering", async () => {
    const { store, context, source, chunks } = createAuthoringSource();
    const promptText = "How does Bayes theorem relate the posterior to the likelihood and prior?";
    const modelGateway = createDeterministicModelGateway({
      id: "authoring-review-prompt-1",
      model: "local-authoring",
      text: JSON.stringify({
        candidates: [
          {
            conceptLabel: "Bayes theorem",
            promptText,
            expectedRecall: "Posterior is proportional to likelihood times prior.",
            answerKey: {
              expected: "Posterior is proportional to likelihood times prior.",
              sourceQuotes: sourceGrounding(source, chunks).sourceQuotes
            },
            promptFormatPolicy: {
              primary: "recall",
              alternates: [],
              recall: {
                promptText
              }
            },
            ...sourceGrounding(source, chunks)
          }
        ]
      })
    });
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
    const queued = store.sendCandidateToRatification(result.candidates[0]!.id);
    const facet = store.ratifyRetrievalFacet({
      candidateId: queued.ratificationCandidateId!,
      ratifiedAt: "2026-01-02T08:31:00.000Z"
    });

    expect(facet.promptFormatPolicy.recall?.promptText).toBe(promptText);

    const review = store.startReviewSession({
      studyContextId: context.id,
      now: "2026-01-02T08:32:00.000Z"
    });

    expect(review.promptInstance).toMatchObject({
      promptKind: "recall",
      promptText,
      expectedRecall: "Posterior is proportional to likelihood times prior."
    });
  });
});
