import { describe, expect, it } from "vitest";
import {
  createAiSdkOpenAiCompatibleModelGateway,
  createDeterministicModelGateway,
  generateAuthoringCandidatesWithModelGateway,
  generateQuestionCandidateWithModelGateway,
  createLlamaCppModelGateway,
  createLocalModelGateway,
  createOllamaModelGateway,
  generateTeachBackQuestionWithModelGateway,
  type ModelGatewayHttpFetch
} from "@synapse/adapters";
import {
  OPENAI_CODEX_MODEL_BASE_URL,
  OPENAI_CODEX_MODEL_NAME,
  OPENAI_CODEX_MODEL_PROVIDER_NAME
} from "@synapse/contracts";
import { ModelGatewayError, type ModelGateway, type ModelGatewayRequest } from "@synapse/domain/model-gateway";

describe("Model Gateway seam", () => {
  it("runs model requests through a provider-independent deterministic adapter", async () => {
    const gateway = createDeterministicModelGateway({
      text: '{"conceptLabels":["Bayes theorem"]}',
      model: "deterministic-local-fixture"
    });
    const request: ModelGatewayRequest = {
      model: "local-test-model",
      messages: [
        { role: "system", content: "Return proposal JSON." },
        { role: "user", content: "Source: Bayes formula." }
      ],
      responseFormat: "json",
      toolCallPolicy: "none"
    };

    const response = await gateway.run(request);

    expect(response).toMatchObject({
      model: "deterministic-local-fixture",
      text: '{"conceptLabels":["Bayes theorem"]}',
      finishReason: "stop"
    });
    expect(response.chunks).toEqual([
      { type: "text-delta", text: '{"conceptLabels":["Bayes theorem"]}' },
      { type: "finish", finishReason: "stop" }
    ]);
    expect(response).not.toHaveProperty("providerResponse");
    expect(response).not.toHaveProperty("schedulerState");
  });

  it("represents tool-call policy without provider-specific types", async () => {
    const gateway = createDeterministicModelGateway({
      chunks: [
        {
          type: "tool-call",
          toolName: "readSource",
          argumentsJson: '{"sourceId":"source-1"}'
        },
        { type: "finish", finishReason: "tool-calls" }
      ]
    });

    const response = await gateway.run({
      model: "local-test-model",
      messages: [{ role: "user", content: "Find relevant source." }],
      toolCallPolicy: "allow"
    });

    expect(response.chunks).toEqual([
      {
        type: "tool-call",
        toolName: "readSource",
        argumentsJson: '{"sourceId":"source-1"}'
      },
      { type: "finish", finishReason: "tool-calls" }
    ]);
    expect(response.text).toBe("");
  });

  it("adapts llama.cpp's OpenAI-compatible chat endpoint into Synapse chunks", async () => {
    const requests: { readonly url: string; readonly body: unknown }[] = [];
    const fetcher: ModelGatewayHttpFetch = async (url, request) => {
      const body = JSON.parse(request.body) as Record<string, unknown>;
      requests.push({ url, body });

      return {
        ok: true,
        status: 200,
        async json() {
          return {
            id: "chatcmpl-local",
            model: body.model,
            choices: [
              {
                message: {
                  role: "assistant",
                  content: "{\"move\":\"hint\",\"message\":\"Start from the likelihood.\"}"
                },
                finish_reason: "stop"
              }
            ]
          };
        },
        async text() {
          return "";
        }
      };
    };
    const gateway = createLlamaCppModelGateway({
      baseUrl: "http://127.0.0.1:8081/",
      model: "gemma4:e4b",
      fetch: fetcher
    });

    const response = await gateway.run({
      model: "local-learning-copilot-tutor",
      messages: [
        { role: "system", content: "Return tutor JSON." },
        { role: "user", content: "I am stuck." }
      ],
      responseFormat: "json",
      toolCallPolicy: "none"
    });

    expect(requests).toEqual([
      {
        url: "http://127.0.0.1:8081/v1/chat/completions",
        body: {
          model: "gemma4:e4b",
          messages: [
            { role: "system", content: "Return tutor JSON." },
            { role: "user", content: "I am stuck." }
          ],
          stream: false,
          temperature: 0,
          response_format: { type: "json_object" }
        }
      }
    ]);
    expect(response).toEqual({
      id: "chatcmpl-local",
      model: "gemma4:e4b",
      text: "{\"move\":\"hint\",\"message\":\"Start from the likelihood.\"}",
      chunks: [
        { type: "text-delta", text: "{\"move\":\"hint\",\"message\":\"Start from the likelihood.\"}" },
        { type: "finish", finishReason: "stop" }
      ],
      finishReason: "stop"
    });
  });

  it("adapts the available Ollama local runtime without leaking Ollama response shapes", async () => {
    const requests: { readonly url: string; readonly body: unknown }[] = [];
    const fetcher: ModelGatewayHttpFetch = async (url, request) => {
      const body = JSON.parse(request.body) as Record<string, unknown>;
      requests.push({ url, body });

      return {
        ok: true,
        status: 200,
        async json() {
          return {
            model: body.model,
            message: {
              role: "assistant",
              content: "Grounded answer from a local model."
            },
            done: true,
            done_reason: "stop"
          };
        },
        async text() {
          return "";
        }
      };
    };
    const gateway = createOllamaModelGateway({
      baseUrl: "http://127.0.0.1:11434",
      model: "gemma4:e4b",
      fetch: fetcher
    });

    const response = await gateway.run({
      model: "local-learning-copilot-proposal",
      messages: [{ role: "user", content: "Explain Bayes." }],
      toolCallPolicy: "none"
    });

    expect(requests).toEqual([
      {
        url: "http://127.0.0.1:11434/api/chat",
        body: {
          model: "gemma4:e4b",
          messages: [{ role: "user", content: "Explain Bayes." }],
          stream: false,
          options: { temperature: 0 }
        }
      }
    ]);
    expect(response).toMatchObject({
      model: "gemma4:e4b",
      text: "Grounded answer from a local model.",
      finishReason: "stop"
    });
    expect(response).not.toHaveProperty("message");
    expect(response).not.toHaveProperty("done");
  });

  it("runs the production local gateway through AI SDK OpenAI-compatible chat completions", async () => {
    const requests: { readonly url: string; readonly body: Record<string, unknown> }[] = [];
    const fetcher: ModelGatewayHttpFetch = async (url, request) => {
      const body = JSON.parse(request.body) as Record<string, unknown>;
      requests.push({ url, body });

      return {
        ok: true,
        status: 200,
        async json() {
          return {
            id: "chatcmpl-ai-sdk-local",
            object: "chat.completion",
            created: 1,
            model: body.model,
            choices: [
              {
                index: 0,
                message: {
                  role: "assistant",
                  content: "{\"feedbackText\":\"Use the normalizer too.\",\"correctness\":\"partial\"}"
                },
                finish_reason: "stop"
              }
            ],
            usage: {
              prompt_tokens: 8,
              completion_tokens: 6,
              total_tokens: 14
            }
          };
        },
        async text() {
          return "";
        }
      };
    };
    const gateway = createLocalModelGateway({
      runtime: "ollama",
      baseUrl: "http://127.0.0.1:11434",
      model: "gemma4:e4b",
      fetch: fetcher,
      timeoutMs: 12_000
    });

    const response = await gateway.run({
      model: "local-feedback-judge",
      messages: [
        { role: "system", content: "Return feedback JSON." },
        { role: "user", content: "Answer: likelihood times prior." }
      ],
      responseFormat: "json",
      responseJsonSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          feedbackText: { type: "string" },
          correctness: { type: "string", enum: ["partial"] }
        },
        required: ["feedbackText", "correctness"]
      },
      responseJsonName: "FeedbackVerdict",
      toolCallPolicy: "none",
      timeoutMs: 5_000
    });

    expect(requests).toHaveLength(1);
    expect(requests[0]!.url).toBe("http://127.0.0.1:11434/v1/chat/completions");
    expect(requests[0]!.body).toMatchObject({
      model: "gemma4:e4b",
      messages: [
        { role: "system", content: "Return feedback JSON." },
        { role: "user", content: "Answer: likelihood times prior." }
      ],
      response_format: expect.objectContaining({
        type: "json_schema",
        json_schema: expect.objectContaining({
          name: "FeedbackVerdict"
        })
      })
    });
    expect(JSON.parse(response.text)).toEqual({
      feedbackText: "Use the normalizer too.",
      correctness: "partial"
    });
    expect(response).toMatchObject({
      id: "chatcmpl-ai-sdk-local",
      model: "gemma4:e4b",
      finishReason: "stop"
    });
  });

  it("can call the OpenAI Codex model through the OpenAI-compatible adapter", async () => {
    const requests: { readonly url: string; readonly headers: Record<string, string>; readonly body: Record<string, unknown> }[] = [];
    const fetcher: ModelGatewayHttpFetch = async (url, request) => {
      const body = JSON.parse(request.body) as Record<string, unknown>;
      requests.push({ url, headers: request.headers, body });

      return {
        ok: true,
        status: 200,
        async json() {
          return {
            id: "chatcmpl-openai-codex",
            object: "chat.completion",
            created: 1,
            model: body.model,
            choices: [
              {
                index: 0,
                message: {
                  role: "assistant",
                  content: "Use Codex for source-grounded code reasoning."
                },
                finish_reason: "stop"
              }
            ],
            usage: {
              prompt_tokens: 8,
              completion_tokens: 6,
              total_tokens: 14
            }
          };
        },
        async text() {
          return "";
        }
      };
    };
    const gateway = createAiSdkOpenAiCompatibleModelGateway({
      providerName: OPENAI_CODEX_MODEL_PROVIDER_NAME,
      baseUrl: OPENAI_CODEX_MODEL_BASE_URL,
      model: OPENAI_CODEX_MODEL_NAME,
      apiKey: "sk-openai",
      fetch: fetcher
    });

    const response = await gateway.run({
      model: "authoring-code-helper",
      messages: [{ role: "user", content: "Explain the scheduler adapter." }],
      toolCallPolicy: "none"
    });

    expect(requests).toHaveLength(1);
    expect(requests[0]!.url).toBe("https://api.openai.com/v1/chat/completions");
    expect(requests[0]!.headers.authorization).toBe("Bearer sk-openai");
    expect(requests[0]!.body).toMatchObject({
      model: OPENAI_CODEX_MODEL_NAME,
      messages: [{ role: "user", content: "Explain the scheduler adapter." }]
    });
    expect(response).toMatchObject({
      id: "chatcmpl-openai-codex",
      model: OPENAI_CODEX_MODEL_NAME,
      text: "Use Codex for source-grounded code reasoning.",
      finishReason: "stop"
    });
  });

  it("falls back to prompted JSON when OpenAI-compatible providers reject response_format", async () => {
    const requests: { readonly url: string; readonly body: Record<string, unknown> }[] = [];
    const fetcher: ModelGatewayHttpFetch = async (url, request) => {
      const body = JSON.parse(request.body) as Record<string, unknown>;
      requests.push({ url, body });

      if (body.response_format) {
        return {
          ok: false,
          status: 400,
          async json() {
            return {
              error: {
                message: "response_format is not supported for this model"
              }
            };
          },
          async text() {
            return JSON.stringify({
              error: {
                message: "response_format is not supported for this model"
              }
            });
          }
        };
      }

      return {
        ok: true,
        status: 200,
        async json() {
          return {
            id: "chatcmpl-prompted-json",
            object: "chat.completion",
            created: 1,
            model: body.model,
            choices: [
              {
                index: 0,
                message: {
                  role: "assistant",
                  content: "{\"feedbackText\":\"Prompted JSON worked.\",\"correctness\":\"partial\"}"
                },
                finish_reason: "stop"
              }
            ],
            usage: {
              prompt_tokens: 12,
              completion_tokens: 7,
              total_tokens: 19
            }
          };
        },
        async text() {
          return "";
        }
      };
    };
    const gateway = createLocalModelGateway({
      runtime: "llama.cpp",
      baseUrl: "https://api.example.test/v1",
      model: "deepseek-v4-flash",
      apiKey: "test-key",
      fetch: fetcher,
      timeoutMs: 12_000
    });

    const response = await gateway.run({
      model: "local-feedback-judge",
      messages: [
        { role: "system", content: "Return feedback JSON." },
        { role: "user", content: "Answer: likelihood times prior." }
      ],
      responseFormat: "json",
      responseJsonSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          feedbackText: { type: "string" },
          correctness: { type: "string", enum: ["partial"] }
        },
        required: ["feedbackText", "correctness"]
      },
      responseJsonName: "FeedbackVerdict",
      toolCallPolicy: "none",
      timeoutMs: 5_000
    });

    expect(requests.map((request) => request.body.response_format)).toEqual([
      expect.objectContaining({ type: "json_schema" }),
      expect.objectContaining({ type: "json_object" }),
      undefined
    ]);
    expect(JSON.parse(response.text)).toEqual({
      feedbackText: "Prompted JSON worked.",
      correctness: "partial"
    });
    const finalMessages = requests.at(-1)!.body.messages as Array<{ readonly role: string; readonly content: string }>;
    expect(finalMessages.some((message) => message.content.includes("Return only valid JSON text"))).toBe(true);
    // The schema is dropped from response_format on fallback, so it must travel in the
    // prompt instead — otherwise the model invents its own shape and parsing fails.
    const promptText = finalMessages.map((message) => message.content).join("\n");
    expect(promptText).toContain("JSON Schema:");
    expect(promptText).toContain("\"correctness\"");
    // The json_object fallback (request 2) must also carry the schema in its prompt.
    const jsonObjectMessages = requests[1]!.body.messages as Array<{ readonly content: string }>;
    expect(jsonObjectMessages.map((message) => message.content).join("\n")).toContain("JSON Schema:");
  });

  it("falls back to prompted JSON when structured output parsing yields no object", async () => {
    const requests: { readonly url: string; readonly body: Record<string, unknown> }[] = [];
    const fetcher: ModelGatewayHttpFetch = async (url, request) => {
      const body = JSON.parse(request.body) as Record<string, unknown>;
      requests.push({ url, body });
      const promptedFallback = !body.response_format;

      return {
        ok: true,
        status: 200,
        async json() {
          return {
            id: promptedFallback ? "chatcmpl-prompted-json" : `chatcmpl-empty-object-${requests.length}`,
            object: "chat.completion",
            created: 1,
            model: body.model,
            choices: [
              {
                index: 0,
                message: {
                  role: "assistant",
                  content: promptedFallback ? "{\"feedbackText\":\"Prompted JSON worked.\",\"correctness\":\"partial\"}" : ""
                },
                finish_reason: "stop"
              }
            ],
            usage: {
              prompt_tokens: 12,
              completion_tokens: 7,
              total_tokens: 19
            }
          };
        },
        async text() {
          return "";
        }
      };
    };
    const gateway = createLocalModelGateway({
      runtime: "llama.cpp",
      baseUrl: "https://api.example.test/v1",
      model: "deepseek-v4-flash",
      apiKey: "test-key",
      fetch: fetcher,
      timeoutMs: 12_000
    });

    const response = await gateway.run({
      model: "local-feedback-judge",
      messages: [
        { role: "system", content: "Return feedback JSON." },
        { role: "user", content: "Answer: likelihood times prior." }
      ],
      responseFormat: "json",
      responseJsonSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          feedbackText: { type: "string" },
          correctness: { type: "string", enum: ["partial"] }
        },
        required: ["feedbackText", "correctness"]
      },
      responseJsonName: "FeedbackVerdict",
      toolCallPolicy: "none",
      timeoutMs: 5_000
    });

    expect(requests.map((request) => request.body.response_format)).toEqual([
      expect.objectContaining({ type: "json_schema" }),
      expect.objectContaining({ type: "json_object" }),
      undefined
    ]);
    expect(JSON.parse(response.text)).toEqual({
      feedbackText: "Prompted JSON worked.",
      correctness: "partial"
    });
    const promptText = (requests.at(-1)!.body.messages as Array<{ readonly content: string }>).map((message) => message.content).join("\n");
    expect(promptText).toContain("Do not wrap the JSON in Markdown fences");
    expect(promptText).toContain("JSON Schema:");
  });

  it("constrains authoring candidates with a named JSON schema and allowed source anchors", async () => {
    const requests: { readonly url: string; readonly body: Record<string, unknown> }[] = [];
    const fetcher: ModelGatewayHttpFetch = async (url, request) => {
      const body = JSON.parse(request.body) as Record<string, unknown>;
      requests.push({ url, body });

      return {
        ok: true,
        status: 200,
        async json() {
          return {
            id: "chatcmpl-authoring",
            object: "chat.completion",
            created: 1,
            model: body.model,
            choices: [
              {
                index: 0,
                message: {
                  role: "assistant",
                  content: JSON.stringify({
                    candidates: [
	                      {
	                        conceptLabel: "Bayes theorem",
	                        promptText: "How does Bayes theorem relate the posterior to the likelihood and prior?",
	                        expectedRecall: "Posterior is proportional to likelihood times prior.",
	                        answerKey: {
	                          expected: "Posterior is proportional to likelihood times prior."
	                        },
	                        promptFormatPolicy: {
	                          primary: "recall",
	                          alternates: [],
	                          recall: {
	                            promptText: "How does Bayes theorem relate the posterior to the likelihood and prior?"
	                          }
	                        },
	                        sourceAnchorIds: ["source-1"]
                      }
                    ]
                  })
                },
                finish_reason: "stop"
              }
            ],
            usage: {
              prompt_tokens: 16,
              completion_tokens: 12,
              total_tokens: 28
            }
          };
        },
        async text() {
          return "";
        }
      };
    };
    const gateway = createLocalModelGateway({
      runtime: "llama.cpp",
      baseUrl: "http://127.0.0.1:8081",
      model: "gemma4:e4b",
      fetch: fetcher
    });

    const response = await generateAuthoringCandidatesWithModelGateway(gateway, {
      model: "local-authoring",
      sourceText: "Posterior is proportional to likelihood times prior.",
      languagePolicy: { sourceLanguage: "en", outputLanguage: "en" },
      skillAssets: [{ id: "builtin.recall-from-source", version: "2026-05-31.1", promptKind: "recall" }],
      metadata: {
        studyContextId: "ctx-1",
        sourceIds: ["source-1"]
      }
    });

    expect(requests).toHaveLength(1);
    expect(requests[0]!.body).toMatchObject({
      model: "gemma4:e4b",
      response_format: expect.objectContaining({
        type: "json_schema",
        json_schema: expect.objectContaining({
          name: "AuthoringCandidates"
        })
      })
    });
    const userMessage = (requests[0]!.body.messages as Array<{ role: string; content: string }>).find(
      (message) => message.role === "user"
    );
    expect(JSON.parse(userMessage!.content)).toMatchObject({
      requestedPromptFormats: ["recall"],
      allowedSourceAnchorIds: ["source-1"]
    });
    expect(response.value.candidates[0]).toMatchObject({
      conceptLabel: "Bayes theorem",
      sourceAnchorIds: ["source-1"]
    });
  });

  it("runs an atomic question-generation task through the same provider-agnostic gateway seam", async () => {
    const requests: ModelGatewayRequest[] = [];
    const gateway: ModelGateway = {
      async run(request) {
        requests.push(request);
        const text = JSON.stringify({
          candidate: {
            conceptLabel: "Bayes posterior update",
            promptText: "How does Bayes theorem relate the posterior to the likelihood and prior?",
            expectedRecall: "Posterior is proportional to likelihood times prior.",
            answerKey: {
              expected: "Posterior is proportional to likelihood times prior."
            },
            promptFormatPolicy: {
              primary: "recall",
              alternates: [],
              recall: {
                promptText: "How does Bayes theorem relate the posterior to the likelihood and prior?"
              }
            },
            sourceAnchorIds: ["source-1"],
            sourceChunkIds: ["chunk-1"],
            sourceQuotes: [
              {
                sourceId: "source-1",
                sourceChunkId: "chunk-1",
                quote: "Posterior is proportional to likelihood times prior."
              }
            ]
          }
        });

        return {
          id: "question-candidate-1",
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

    const result = await generateQuestionCandidateWithModelGateway(gateway, {
      model: "api-or-local-authoring",
      promptKind: "recall",
      sourceText: "Posterior is proportional to likelihood times prior.",
      sourceChunk: {
        id: "chunk-1",
        sourceId: "source-1",
        text: "Posterior is proportional to likelihood times prior."
      },
      languagePolicy: { sourceLanguage: "en", outputLanguage: "en" },
      skillAsset: { id: "builtin.recall-from-source", version: "2026-05-31.1", promptKind: "recall" },
      sessionId: "authoring-task-1",
      metadata: {
        studyContextId: "ctx-1",
        sourceIds: ["source-1"]
      }
    });

    expect(requests).toHaveLength(1);
    expect(requests[0]).toMatchObject({
      responseFormat: "json",
      responseJsonName: "RecallQuestionCandidate",
      metadata: expect.objectContaining({
        sessionId: "authoring-task-1"
      })
    });
    expect(JSON.parse(requests[0]!.messages.find((message) => message.role === "user")!.content)).toMatchObject({
      promptKind: "recall",
      sessionId: "authoring-task-1",
      allowedSourceAnchorIds: ["source-1"]
    });
    expect(result).toMatchObject({
      id: "question-candidate-1",
      value: {
        candidate: expect.objectContaining({
          conceptLabel: "Bayes posterior update",
          sourceAnchorIds: ["source-1"]
        })
      }
    });
  });

  it("accepts recall question candidates when local models omit the duplicated recall prompt policy", async () => {
    const gateway: ModelGateway = {
      async run(request) {
        const text = JSON.stringify({
          candidate: {
            conceptLabel: "Bayes posterior update",
            promptText: "How does Bayes theorem relate the posterior to the likelihood and prior?",
            expectedRecall: "Posterior is proportional to likelihood times prior.",
            answerKey: {
              expected: "Posterior is proportional to likelihood times prior.",
              sourceQuotes: [
                {
                  sourceId: "source-1",
                  sourceChunkId: "chunk-1",
                  quote: "Posterior is proportional to likelihood times prior."
                }
              ]
            },
            promptFormatPolicy: {
              primary: "recall",
              alternates: []
            },
            sourceAnchorIds: ["source-1"],
            sourceChunkIds: ["chunk-1"],
            sourceQuotes: [
              {
                sourceId: "source-1",
                sourceChunkId: "chunk-1",
                quote: "Posterior is proportional to likelihood times prior."
              }
            ]
          }
        });

        return {
          id: "question-candidate-missing-recall-policy",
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

    const result = await generateQuestionCandidateWithModelGateway(gateway, {
      model: "api-or-local-authoring",
      promptKind: "recall",
      sourceText: "Posterior is proportional to likelihood times prior.",
      sourceChunk: {
        id: "chunk-1",
        sourceId: "source-1",
        text: "Posterior is proportional to likelihood times prior."
      },
      languagePolicy: { sourceLanguage: "en", outputLanguage: "en" },
      skillAsset: { id: "builtin.recall-from-source", version: "2026-05-31.1", promptKind: "recall" },
      sessionId: "authoring-task-1",
      metadata: {
        studyContextId: "ctx-1",
        sourceIds: ["source-1"]
      }
    });

    expect(result.value.candidate).toMatchObject({
      promptText: "How does Bayes theorem relate the posterior to the likelihood and prior?",
      promptFormatPolicy: {
        primary: "recall",
        recall: {
          promptText: "How does Bayes theorem relate the posterior to the likelihood and prior?"
        }
      }
    });
  });

  it("generates a schema-validated Teach-back candid question through the task-shaped gateway", async () => {
    const requests: ModelGatewayRequest[] = [];
    const gateway: ModelGateway = {
      async run(request) {
        requests.push(request);
        const text = JSON.stringify({
          question: "Why does the prior need to change after seeing evidence?",
          answerWithheld: true
        });

        return {
          id: "teach-back-question-1",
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

    const result = await generateTeachBackQuestionWithModelGateway(gateway, {
      model: "local-learning-copilot-teach-back-question",
      attemptId: "teach_back_1",
      retrievalFacetId: "facet_1",
      answerKey: { expected: "Posterior is proportional to likelihood times prior.", acceptedVariants: [], sourceAnchorIds: ["source-1"] },
      learnerExplanation: "Bayes updates a prior after evidence arrives.",
      sourceContext: [
        {
          sourceId: "source-1",
          title: "Bayes notes",
          text: "Posterior is proportional to likelihood times prior."
        }
      ],
      metadata: {
        studyContextId: "ctx-1"
      }
    });

    expect(requests).toHaveLength(1);
    expect(requests[0]).toMatchObject({
      responseFormat: "json",
      responseJsonName: "TeachBackQuestion",
      toolCallPolicy: "none",
      metadata: expect.objectContaining({
        studyContextId: "ctx-1",
        attemptId: "teach_back_1",
        retrievalFacetId: "facet_1"
      })
    });
    expect(requests[0]!.messages[0]!.content).toContain("curious beginner");
    expect(JSON.parse(requests[0]!.messages.find((message) => message.role === "user")!.content)).toMatchObject({
      attemptId: "teach_back_1",
      retrievalFacetId: "facet_1",
      learnerExplanation: "Bayes updates a prior after evidence arrives.",
      sourceContext: [expect.objectContaining({ sourceId: "source-1" })]
    });
    expect(result).toMatchObject({
      id: "teach-back-question-1",
      value: {
        question: "Why does the prior need to change after seeing evidence?",
        answerWithheld: true
      }
    });
  });

  it("repairs authoring output that only contains a title before persistence validation", async () => {
    const requests: ModelGatewayRequest[] = [];
    const gateway: ModelGateway = {
      async run(request) {
        requests.push(request);
        const isRepair = Boolean(request.metadata?.repair);
        const text = JSON.stringify({
          candidates: [
            isRepair
	              ? {
	                  conceptLabel: "Swiss Confederation founding date",
	                  promptText: "When was the Swiss Confederation traditionally founded?",
	                  expectedRecall: "The traditional founding date of the Swiss Confederation is 1 August 1291.",
	                  answerKey: {
	                    expected: "1 August 1291"
	                  },
	                  promptFormatPolicy: {
	                    primary: "recall",
	                    alternates: [],
	                    recall: {
	                      promptText: "When was the Swiss Confederation traditionally founded?"
	                    }
	                  },
	                  sourceAnchorIds: ["source-1"]
                }
              : {
                  conceptLabel: "Date de la fondation de la Confédération suisse"
                }
          ]
        });

        return {
          id: isRepair ? "authoring-shape-repair-1" : "authoring-bad-shape-1",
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

    const response = await generateAuthoringCandidatesWithModelGateway(gateway, {
      model: "local-authoring",
      sourceText: "La Confédération suisse est traditionnellement fondée le 1er août 1291.",
      languagePolicy: { sourceLanguage: "fr", outputLanguage: "fr" },
      skillAssets: [{ id: "builtin.recall-from-source", version: "2026-05-31.1" }],
      metadata: {
        studyContextId: "ctx-1",
        sourceIds: ["source-1"]
      }
    });

    expect(requests).toHaveLength(2);
    expect(requests[1]!.metadata?.repair).toMatchObject({
      validationIssues: [
        {
          field: "modelOutput",
          code: "structured_output_invalid"
        }
      ]
    });
    expect(response).toMatchObject({
      id: "authoring-shape-repair-1",
      value: {
        candidates: [
          expect.objectContaining({
            expectedRecall: "The traditional founding date of the Swiss Confederation is 1 August 1291.",
            sourceAnchorIds: ["source-1"]
          })
        ]
      }
    });
  });

  it("surfaces local model runtime failures as Model Gateway errors", async () => {
    const fetcher: ModelGatewayHttpFetch = async () => ({
      ok: false,
      status: 500,
      statusText: "Internal Server Error",
      async json() {
        return {};
      },
      async text() {
        return "model failed to load";
      }
    });
    const gateway = createLlamaCppModelGateway({
      baseUrl: "http://127.0.0.1:8081",
      model: "gemma4:e4b",
      fetch: fetcher
    });

    await expect(
      gateway.run({
        model: "local-learning-copilot-tutor",
        messages: [{ role: "user", content: "Help" }],
        toolCallPolicy: "none"
      })
    ).rejects.toThrow("llama.cpp request failed with HTTP 500 Internal Server Error: model failed to load");
  });

  it("generates a task-shaped Feedback Verdict with centralized structured validation", async () => {
    const gateway = createDeterministicModelGateway({
      id: "feedback_response_1",
      model: "local-feedback-judge",
      text: JSON.stringify({
        correctness: "partial",
        missingPieces: ["Mention the normalizer."],
        misconceptionTags: ["normalizer-omitted"],
        sourceAnchorIds: ["source-1"],
        suggestedMemoryOutcome: "Hard",
        feedbackText: "You recalled the relation but omitted the evidence term."
      })
    });

    const result = await gateway.generateFeedbackVerdict!({
      model: "local-feedback-judge",
      promptInstance: { id: "prompt-1", promptText: "State Bayes theorem." },
      answerKey: { expected: "Posterior is proportional to likelihood times prior.", sourceAnchorIds: ["source-1"] },
      learnerResponse: { kind: "text", text: "Likelihood times prior." },
      metadata: { studyContextId: "ctx-1" }
    });

    expect(result).toMatchObject({
      id: "feedback_response_1",
      model: "local-feedback-judge",
      value: {
        correctness: "partial",
        missingPieces: ["Mention the normalizer."],
        misconceptionTags: ["normalizer-omitted"],
        sourceAnchorIds: ["source-1"],
        suggestedMemoryOutcome: "Hard",
        feedbackText: "You recalled the relation but omitted the evidence term."
      }
    });
  });

  it("normalizes optional Feedback Verdict list fields from provider-shaped JSON", async () => {
    const gateway = createDeterministicModelGateway({
      text: JSON.stringify({
        correctness: "partial",
        missingPieces: "Mention the evidence term.",
        suggestedMemoryOutcome: null,
        feedbackText: "You recalled the relation but left out the normalizer."
      })
    });

    const result = await gateway.generateFeedbackVerdict!({
      model: "local-feedback-judge",
      promptInstance: { id: "prompt-1", promptText: "State Bayes theorem." },
      answerKey: { expected: "Posterior is proportional to likelihood times prior.", sourceAnchorIds: ["source-1"] },
      learnerResponse: { kind: "text", text: "Likelihood times prior." }
    });

    expect(result.value).toMatchObject({
      correctness: "partial",
      missingPieces: ["Mention the evidence term."],
      misconceptionTags: [],
      sourceAnchorIds: [],
      suggestedMemoryOutcome: null,
      feedbackText: "You recalled the relation but left out the normalizer."
    });
  });

  it("normalizes provider-shaped Feedback Verdict correctness labels", async () => {
    const gateway = createDeterministicModelGateway({
      text: JSON.stringify({
        correctness: "Partiellement correcte",
        missingPieces: [],
        misconceptionTags: [],
        sourceAnchorIds: [],
        suggestedMemoryOutcome: "hard",
        feedbackText: "La réponse est incomplète."
      })
    });

    const result = await gateway.generateFeedbackVerdict!({
      model: "local-feedback-judge",
      promptInstance: { id: "prompt-1", promptText: "State Bayes theorem." },
      answerKey: { expected: "Posterior is proportional to likelihood times prior." },
      learnerResponse: { kind: "text", text: "Likelihood times prior." }
    });

    expect(result.value.correctness).toBe("partial");
    expect(result.value.suggestedMemoryOutcome).toBe("Hard");
  });

  it("rejects malformed task-shaped Feedback Verdict output with a stable error code", async () => {
    const gateway = createDeterministicModelGateway({
      text: JSON.stringify({
        correctness: "perfect",
        missingPieces: [],
        misconceptionTags: [],
        sourceAnchorIds: [],
        suggestedMemoryOutcome: null,
        feedbackText: "Looks good."
      })
    });

    await expect(
      gateway.generateFeedbackVerdict!({
        promptInstance: { id: "prompt-1" },
        answerKey: { expected: "Posterior is proportional to likelihood times prior." },
        learnerResponse: { kind: "text", text: "I know it." }
      })
    ).rejects.toMatchObject({
      name: "ModelGatewayError",
      code: "structured_output_invalid"
    } satisfies Partial<ModelGatewayError>);
  });

  it("surfaces the raw provider output when a Feedback Verdict fails to parse", async () => {
    // Provider returns the verdict nested under a wrapper key, so top-level
    // correctness is undefined. The thrown error must show what came back so the
    // failure is diagnosable instead of opaque in developer diagnostics.
    const rawOutput = JSON.stringify({
      FeedbackVerdict: { correctness: "correct", feedbackText: "Nice." }
    });
    const gateway = createDeterministicModelGateway({ text: rawOutput });

    await expect(
      gateway.generateFeedbackVerdict!({
        promptInstance: { id: "prompt-1" },
        answerKey: { expected: "Posterior is proportional to likelihood times prior." },
        learnerResponse: { kind: "text", text: "I know it." }
      })
    ).rejects.toMatchObject({
      name: "ModelGatewayError",
      code: "structured_output_invalid",
      message: expect.stringContaining(rawOutput)
    });
  });

  it("reports embeddings as an unsupported provider capability until a retrieval adapter is selected", async () => {
    const gateway = createDeterministicModelGateway();

    await expect(gateway.embedTexts!({ texts: ["Bayes theorem"] })).rejects.toMatchObject({
      name: "ModelGatewayError",
      code: "provider_unsupported"
    } satisfies Partial<ModelGatewayError>);
  });
});
