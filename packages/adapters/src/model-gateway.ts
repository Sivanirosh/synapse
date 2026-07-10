import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { generateText, jsonSchema, Output } from "ai";
import { z } from "zod";
import {
  ModelGatewayError,
  type ModelGateway,
  type ModelGatewayAgentTurnInput,
  type ModelGatewayAgentTurnResult,
  type ModelGatewayAuthoringCandidate,
  type ModelGatewayAuthoringCandidatesInput,
  type ModelGatewayAuthoringCandidatesValue,
  type ModelGatewayChunk,
  type ModelGatewayEmbeddingInput,
  type ModelGatewayEmbeddingResult,
  type ModelGatewayFeedbackVerdict,
  type ModelGatewayFeedbackVerdictInput,
  type ModelGatewayFinishReason,
  type ModelGatewayJsonObject,
  type ModelGatewayJsonValue,
  type ModelGatewayQuestionCandidateInput,
  type ModelGatewayQuestionCandidateValue,
  type ModelGatewayTeachBackQuestionInput,
  type ModelGatewayTeachBackQuestionValue,
  type ModelGatewayTeachBackSummaryInput,
  type ModelGatewayTeachBackSummaryValue,
  type ModelGatewayRequest,
  type ModelGatewayResponse,
  type ModelGatewayStructuredResult
} from "@synapse/domain/model-gateway";

export type DeterministicModelGatewayFixture = {
  readonly id?: string;
  readonly model?: string;
  readonly text?: string;
  readonly chunks?: readonly ModelGatewayChunk[];
};

export type ModelGatewayHttpRequest = {
  readonly method: "POST";
  readonly headers: Readonly<Record<string, string>>;
  readonly body: string;
  readonly signal?: AbortSignal;
};

export type ModelGatewayHttpResponse = {
  readonly ok: boolean;
  readonly status: number;
  readonly statusText?: string;
  readonly json: () => Promise<unknown>;
  readonly text: () => Promise<string>;
};

export type ModelGatewayHttpFetch = (
  url: string,
  request: ModelGatewayHttpRequest
) => Promise<ModelGatewayHttpResponse>;

export type LlamaCppModelGatewayOptions = {
  readonly baseUrl?: string;
  readonly model?: string;
  readonly apiKey?: string;
  readonly temperature?: number;
  readonly timeoutMs?: number;
  readonly fetch?: ModelGatewayHttpFetch;
};

export type OllamaModelGatewayOptions = {
  readonly baseUrl?: string;
  readonly model?: string;
  readonly apiKey?: string;
  readonly temperature?: number;
  readonly timeoutMs?: number;
  readonly fetch?: ModelGatewayHttpFetch;
};

export type LocalModelGatewayRuntime = "llama.cpp" | "ollama";

export type LocalModelGatewayOptions = {
  readonly runtime?: LocalModelGatewayRuntime;
  readonly baseUrl?: string;
  readonly model?: string;
  readonly apiKey?: string;
  readonly temperature?: number;
  readonly timeoutMs?: number;
  readonly supportsStructuredOutputs?: boolean;
  readonly strictJsonSchema?: boolean;
  readonly fetch?: ModelGatewayHttpFetch;
};

const DEFAULT_LLAMA_CPP_BASE_URL = "http://127.0.0.1:8081";
const DEFAULT_OLLAMA_BASE_URL = "http://127.0.0.1:11434";
const DEFAULT_TOTAL_TIMEOUT_MS = 30_000;

export function createDeterministicModelGateway(fixture: DeterministicModelGatewayFixture = {}): ModelGateway {
  return createTaskShapedModelGateway(
    async (request: ModelGatewayRequest): Promise<ModelGatewayResponse> => {
      assertModelRequest(request);

      const chunks = fixture.chunks ?? [
        {
          type: "text-delta",
          text: fixture.text ?? ""
        },
        {
          type: "finish",
          finishReason: "stop"
        }
      ];

      if ((request.toolCallPolicy ?? "none") === "none" && chunks.some((chunk) => chunk.type === "tool-call")) {
        throw new ModelGatewayError("Tool calls are disabled for this Model Gateway request");
      }

      return {
        id: fixture.id ?? `model_${hashString(stableModelRequest(request, chunks))}`,
        model: fixture.model ?? request.model,
        text: fixture.text ?? chunks.filter(isTextDelta).map((chunk) => chunk.text).join(""),
        chunks,
        finishReason: inferFinishReason(chunks)
      };
    }
  );
}

export function createLlamaCppModelGateway(options: LlamaCppModelGatewayOptions = {}): ModelGateway {
  const baseUrl = normalizeBaseUrl(options.baseUrl ?? DEFAULT_LLAMA_CPP_BASE_URL);
  const fetcher = resolveFetch(options.fetch);

  return createTaskShapedModelGateway(
    async (request: ModelGatewayRequest): Promise<ModelGatewayResponse> => {
      assertModelRequest(request);

      const model = options.model ?? request.model;
      const payload = await postJson("llama.cpp", fetcher, `${baseUrl}/v1/chat/completions`, {
        model,
        messages: toLocalChatMessages(request.messages),
        stream: false,
        temperature: options.temperature ?? 0,
        ...(request.responseFormat === "json" ? { response_format: toOpenAiResponseFormat(request) } : {})
      }, request.timeoutMs ?? options.timeoutMs).catch((error) => {
        if (request.responseFormat !== "json" || !request.responseJsonSchema) throw error;

        return postJson("llama.cpp", fetcher, `${baseUrl}/v1/chat/completions`, {
          model,
          messages: toLocalChatMessages(request.messages),
          stream: false,
          temperature: options.temperature ?? 0,
          response_format: { type: "json_object" }
        }, request.timeoutMs ?? options.timeoutMs);
      });

      return parseOpenAiChatCompletion("llama.cpp", payload, model, request);
    }
  );
}

export function createOllamaModelGateway(options: OllamaModelGatewayOptions = {}): ModelGateway {
  const baseUrl = normalizeBaseUrl(options.baseUrl ?? DEFAULT_OLLAMA_BASE_URL);
  const fetcher = resolveFetch(options.fetch);

  return createTaskShapedModelGateway(
    async (request: ModelGatewayRequest): Promise<ModelGatewayResponse> => {
      assertModelRequest(request);

      const model = options.model ?? request.model;
      const payload = await postJson("Ollama", fetcher, `${baseUrl}/api/chat`, {
        model,
        messages: toLocalChatMessages(request.messages),
        stream: false,
        options: {
          temperature: options.temperature ?? 0
        },
        ...(request.responseFormat === "json" ? { format: request.responseJsonSchema ?? "json" } : {})
      }, request.timeoutMs ?? options.timeoutMs).catch((error) => {
        if (request.responseFormat !== "json" || !request.responseJsonSchema) throw error;

        return postJson("Ollama", fetcher, `${baseUrl}/api/chat`, {
          model,
          messages: toLocalChatMessages(request.messages),
          stream: false,
          options: {
            temperature: options.temperature ?? 0
          },
          format: "json"
        }, request.timeoutMs ?? options.timeoutMs);
      });

      return parseOllamaChatResponse(payload, model);
    }
  );
}

export function createLocalModelGateway(options: LocalModelGatewayOptions = {}): ModelGateway {
  const runtime = options.runtime ?? "llama.cpp";
  return createAiSdkOpenAiCompatibleModelGateway({
    providerName: runtime,
    baseUrl: options.baseUrl ?? (runtime === "ollama" ? DEFAULT_OLLAMA_BASE_URL : DEFAULT_LLAMA_CPP_BASE_URL),
    model: options.model,
    apiKey: options.apiKey ?? (runtime === "ollama" ? "ollama" : "local"),
    temperature: options.temperature,
    timeoutMs: options.timeoutMs,
    supportsStructuredOutputs: options.supportsStructuredOutputs ?? true,
    strictJsonSchema: options.strictJsonSchema ?? (runtime === "ollama" ? false : true),
    fetch: options.fetch
  });
}

export function createConfiguredLocalModelGateway(
  env: Readonly<Record<string, string | undefined>> = process.env
): ModelGateway {
  const runtime = parseLocalRuntime(env.SYNAPSE_MODEL_RUNTIME);

  return createLocalModelGateway({
    runtime,
    baseUrl:
      env.SYNAPSE_MODEL_BASE_URL ??
      (runtime === "ollama" ? env.OLLAMA_BASE_URL ?? DEFAULT_OLLAMA_BASE_URL : env.LLAMA_CPP_BASE_URL ?? DEFAULT_LLAMA_CPP_BASE_URL),
    model: env.SYNAPSE_MODEL ?? env.LLAMA_CPP_MODEL ?? env.OLLAMA_MODEL,
    apiKey: env.SYNAPSE_MODEL_API_KEY,
    temperature: parseTemperature(env.SYNAPSE_MODEL_TEMPERATURE),
    timeoutMs: parseTimeoutMs(env.SYNAPSE_MODEL_TIMEOUT_MS),
    supportsStructuredOutputs: parseBoolean(env.SYNAPSE_MODEL_STRUCTURED_OUTPUTS),
    strictJsonSchema: parseBoolean(env.SYNAPSE_MODEL_STRICT_JSON_SCHEMA)
  });
}

export type AiSdkOpenAiCompatibleModelGatewayOptions = {
  readonly providerName: string;
  readonly baseUrl: string;
  readonly model?: string;
  readonly apiKey?: string;
  readonly temperature?: number;
  readonly timeoutMs?: number;
  readonly supportsStructuredOutputs?: boolean;
  readonly strictJsonSchema?: boolean;
  readonly fetch?: ModelGatewayHttpFetch;
};

export function createAiSdkOpenAiCompatibleModelGateway(
  options: AiSdkOpenAiCompatibleModelGatewayOptions
): ModelGateway {
  const provider = createOpenAICompatible({
    name: options.providerName,
    baseURL: toOpenAiCompatibleBaseUrl(options.baseUrl),
    apiKey: options.apiKey,
    includeUsage: true,
    supportsStructuredOutputs: options.supportsStructuredOutputs ?? true,
    fetch: options.fetch ? adaptModelGatewayFetch(options.fetch) : undefined
  });

  return createTaskShapedModelGateway(
    async (request: ModelGatewayRequest): Promise<ModelGatewayResponse> => {
      assertModelRequest(request);
      const model = options.model ?? request.model;
      const startedAt = Date.now();

      try {
        const result = await generateAiSdkTextWithStructuredFallback(provider(model), request, options);
        const text = request.responseFormat === "json" ? JSON.stringify(result.output) : result.text;
        const finishReason = mapAiSdkFinishReason(result.finishReason);

        return {
          id: result.response.id ?? `${options.providerName}_${hashString(`${model}:${startedAt}:${text}`)}`,
          model: result.response.modelId ?? model,
          text,
          chunks: [
            ...(text.length > 0 ? [{ type: "text-delta" as const, text }] : []),
            { type: "finish" as const, finishReason }
          ],
          finishReason
        };
      } catch (error) {
        throw new ModelGatewayError(classifyProviderError(error), `${options.providerName} request failed: ${errorMessage(error)}`);
      }
    }
  );
}

export async function generateFeedbackVerdictWithModelGateway(
  gateway: ModelGateway,
  input: ModelGatewayFeedbackVerdictInput
) {
  if (gateway.generateFeedbackVerdict) {
    return gateway.generateFeedbackVerdict(input);
  }

  return generateFeedbackVerdictWithRun(gateway.run, input);
}

export async function generateAuthoringCandidatesWithModelGateway(
  gateway: ModelGateway,
  input: ModelGatewayAuthoringCandidatesInput
) {
  if (gateway.generateAuthoringCandidates) {
    return gateway.generateAuthoringCandidates(input);
  }

  return generateAuthoringCandidatesWithRun(gateway.run, input);
}

export async function generateQuestionCandidateWithModelGateway(
  gateway: ModelGateway,
  input: ModelGatewayQuestionCandidateInput
) {
  if (gateway.generateQuestionCandidate) {
    return gateway.generateQuestionCandidate(input);
  }

  return generateQuestionCandidateWithRun(gateway.run, input);
}

export async function generateTeachBackQuestionWithModelGateway(
  gateway: ModelGateway,
  input: ModelGatewayTeachBackQuestionInput
) {
  if (gateway.generateTeachBackQuestion) {
    return gateway.generateTeachBackQuestion(input);
  }

  return generateTeachBackQuestionWithRun(gateway.run, input);
}

export async function generateTeachBackSummaryWithModelGateway(
  gateway: ModelGateway,
  input: ModelGatewayTeachBackSummaryInput
) {
  if (gateway.generateTeachBackSummary) {
    return gateway.generateTeachBackSummary(input);
  }

  return generateTeachBackSummaryWithRun(gateway.run, input);
}

export async function streamAgentTurnWithModelGateway(gateway: ModelGateway, input: ModelGatewayAgentTurnInput) {
  if (gateway.streamAgentTurn) {
    return gateway.streamAgentTurn(input);
  }

  return streamAgentTurnWithRun(gateway.run, input);
}

function createTaskShapedModelGateway(run: ModelGateway["run"]): ModelGateway {
  return {
    run,
    generateFeedbackVerdict(input) {
      return generateFeedbackVerdictWithRun(run, input);
    },
    generateAuthoringCandidates(input) {
      return generateAuthoringCandidatesWithRun(run, input);
    },
    generateQuestionCandidate(input) {
      return generateQuestionCandidateWithRun(run, input);
    },
    generateTeachBackQuestion(input) {
      return generateTeachBackQuestionWithRun(run, input);
    },
    generateTeachBackSummary(input) {
      return generateTeachBackSummaryWithRun(run, input);
    },
    streamAgentTurn(input) {
      return streamAgentTurnWithRun(run, input);
    },
    embedTexts(input) {
      return embedTextsUnsupported(input);
    }
  };
}

const TEACH_BACK_QUESTION_RESPONSE_SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    question: {
      type: "string"
    },
    answerWithheld: {
      const: true
    }
  },
  required: ["question", "answerWithheld"]
} as const;

const TEACH_BACK_SUMMARY_RESPONSE_SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    explainedWell: {
      type: "array",
      items: { type: "string" }
    },
    missingPieces: {
      type: "array",
      items: { type: "string" }
    },
    misconceptionTags: {
      type: "array",
      items: { type: "string" }
    },
    sourceAnchorIds: {
      type: "array",
      items: { type: "string" }
    },
    suggestedMemoryOutcome: {
      anyOf: [
        { type: "string", enum: ["Again", "Hard", "Good", "Easy"] },
        { type: "null" }
      ]
    },
    summaryText: {
      type: "string"
    }
  },
  required: ["explainedWell", "missingPieces", "misconceptionTags", "sourceAnchorIds", "suggestedMemoryOutcome", "summaryText"]
} as const;

const FEEDBACK_VERDICT_RESPONSE_SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    correctness: {
      type: "string",
      enum: ["correct", "partial", "incorrect", "unjudgeable"]
    },
    missingPieces: {
      type: "array",
      items: { type: "string" }
    },
    misconceptionTags: {
      type: "array",
      items: { type: "string" }
    },
    sourceAnchorIds: {
      type: "array",
      items: { type: "string" }
    },
    suggestedMemoryOutcome: {
      anyOf: [
        {
          type: "string",
          enum: ["Again", "Hard", "Good", "Easy"]
        },
        { type: "null" }
      ]
    },
    feedbackText: {
      type: "string"
    }
  },
  required: [
    "correctness",
    "missingPieces",
    "misconceptionTags",
    "sourceAnchorIds",
    "suggestedMemoryOutcome",
    "feedbackText"
  ]
} as const;

async function generateFeedbackVerdictWithRun(
  run: ModelGateway["run"],
  input: ModelGatewayFeedbackVerdictInput
) {
  const response = await run({
    model: input.model ?? "local-feedback-judge",
    messages: [
      {
        role: "system",
        content:
          "Return only a Feedback Verdict object matching the provided JSON Schema. Use exact enum values. suggestedMemoryOutcome is a recommendation only and must not change scheduling."
      },
      {
        role: "user",
        content: JSON.stringify({
          promptInstance: input.promptInstance,
          answerKey: input.answerKey,
          learnerResponse: input.learnerResponse
        })
      }
    ],
    responseFormat: "json",
    responseJsonSchema: FEEDBACK_VERDICT_RESPONSE_SCHEMA,
    responseJsonName: "FeedbackVerdict",
    responseJsonDescription:
      "A bounded review feedback verdict for one learner response. It is recorded as learning evidence and does not mutate scheduling.",
    toolCallPolicy: "none",
    timeoutMs: input.timeoutMs ?? 20_000,
    metadata: input.metadata
  });

  let value: ModelGatewayFeedbackVerdict;
  try {
    value = parseFeedbackVerdictValue(response.text);
  } catch (error) {
    // Surface what the provider actually returned. Feedback Verdict parsing is the
    // only place provider output drift is fatal, and the raw text is otherwise
    // discarded here — leaving the failure opaque in developer diagnostics and
    // forcing blind normalization guesses. Bounded via truncate(); this is model
    // feedback output, never credentials.
    if (error instanceof ModelGatewayError && error.code === "structured_output_invalid") {
      const snippet = response.text.trim().length > 0 ? truncate(response.text) : "(empty response)";
      throw new ModelGatewayError(error.code, `${error.message} — model returned: ${snippet}`);
    }
    throw error;
  }

  return {
    id: response.id,
    model: response.model,
    value,
    text: response.text,
    chunks: response.chunks,
    finishReason: response.finishReason
  };
}

async function generateAuthoringCandidatesWithRun(
  run: ModelGateway["run"],
  input: ModelGatewayAuthoringCandidatesInput
) {
  const response = await runAuthoringCandidatesRequest(run, input);

  try {
    return toAuthoringCandidatesResult(response);
  } catch (error) {
    if (!(error instanceof ModelGatewayError) || error.code !== "structured_output_invalid") throw error;
    if (readOptionalJsonObject(input.metadata?.repair)) throw error;

    const repairResponse = await runAuthoringCandidatesRequest(run, {
      ...input,
      metadata: {
        ...(input.metadata ?? {}),
        repair: {
          previousModelOutput: response.text,
          validationIssues: [
            {
              field: "modelOutput",
              code: error.code,
              message: error.message
            }
          ]
        }
      }
    });

    return toAuthoringCandidatesResult(repairResponse);
  }
}

async function generateQuestionCandidateWithRun(
  run: ModelGateway["run"],
  input: ModelGatewayQuestionCandidateInput
) {
  const allowedSourceAnchorIds = Array.isArray(input.metadata?.sourceIds)
    ? input.metadata.sourceIds.filter((sourceId): sourceId is string => typeof sourceId === "string")
    : [];
  const response = await run({
    model: input.model ?? "local-authoring",
    messages: [
      {
        role: "system",
        content: questionCandidateSystemPrompt(input.promptKind)
      },
      {
        role: "user",
        content: JSON.stringify({
          sessionId: input.sessionId,
          promptKind: input.promptKind,
          sourceText: input.sourceText,
          sourceChunk: input.sourceChunk,
          sourceQuote: input.sourceQuote,
          languagePolicy: input.languagePolicy,
          skillAsset: input.skillAsset,
          allowedSourceAnchorIds
        })
      }
    ],
    responseFormat: "json",
    responseJsonSchema: z.toJSONSchema(
      createQuestionCandidateResponseSchema(input.promptKind, allowedSourceAnchorIds)
    ) as ModelGatewayJsonObject,
    responseJsonName: `${capitalizePromptKind(input.promptKind)}QuestionCandidate`,
    responseJsonDescription:
      "One source-grounded Synapse question-generation candidate for a single prompt format and Authoring session.",
    toolCallPolicy: "none",
    timeoutMs: input.timeoutMs,
    metadata: {
      ...(input.metadata ?? {}),
      sessionId: input.sessionId,
      promptKind: input.promptKind
    }
  });

  return toQuestionCandidateResult(response, input.promptKind);
}

async function generateTeachBackQuestionWithRun(
  run: ModelGateway["run"],
  input: ModelGatewayTeachBackQuestionInput
) {
  const response = await run({
    model: input.model ?? "local-learning-copilot-teach-back-question",
    messages: [
      {
        role: "system",
        content:
          "Return only a TeachBackQuestion JSON object matching the provided JSON Schema. Act externally like a curious beginner: ask exactly one candid question about the learner's explanation. Internally use the Retrieval Facet, Answer Key, and permitted source context to spot what is unclear. Do not reveal, restate, paraphrase, or complete the answer. Do not include any answer field. Set answerWithheld to true."
      },
      {
        role: "user",
        content: JSON.stringify({
          attemptId: input.attemptId,
          retrievalFacetId: input.retrievalFacetId,
          answerKey: input.answerKey,
          learnerExplanation: input.learnerExplanation,
          turnHistory: input.turnHistory ?? [],
          sourceContext: input.sourceContext
        })
      }
    ],
    responseFormat: "json",
    responseJsonSchema: TEACH_BACK_QUESTION_RESPONSE_SCHEMA,
    responseJsonName: "TeachBackQuestion",
    responseJsonDescription:
      "One answer-withholding candid question for Synapse Teach-back mode. It is grounded internally but reads like a curious beginner question.",
    toolCallPolicy: "none",
    timeoutMs: input.timeoutMs ?? 20_000,
    metadata: {
      ...(input.metadata ?? {}),
      attemptId: input.attemptId,
      retrievalFacetId: input.retrievalFacetId
    }
  });

  return toTeachBackQuestionResult(response);
}

async function generateTeachBackSummaryWithRun(
  run: ModelGateway["run"],
  input: ModelGatewayTeachBackSummaryInput
) {
  const response = await run({
    model: input.model ?? "local-learning-copilot-teach-back-summary",
    messages: [
      {
        role: "system",
        content:
          "Return only a TeachBackSummary JSON object matching the provided JSON Schema. Summarize the learner's Teach-back attempt against the Answer Key and permitted source context. State what was explained well, missing or weak pieces, and grounded misconception tags when present. suggestedMemoryOutcome is advisory only and must not update scheduling. Do not create new cards or Ratification output here."
      },
      {
        role: "user",
        content: JSON.stringify({
          attemptId: input.attemptId,
          retrievalFacetId: input.retrievalFacetId,
          answerKey: input.answerKey,
          turnHistory: input.turnHistory,
          sourceContext: input.sourceContext
        })
      }
    ],
    responseFormat: "json",
    responseJsonSchema: TEACH_BACK_SUMMARY_RESPONSE_SCHEMA,
    responseJsonName: "TeachBackSummary",
    responseJsonDescription:
      "A grounded advisory summary for a Synapse Teach-back attempt. It is Learning evidence and never mutates scheduling.",
    toolCallPolicy: "none",
    timeoutMs: input.timeoutMs ?? 20_000,
    metadata: {
      ...(input.metadata ?? {}),
      attemptId: input.attemptId,
      retrievalFacetId: input.retrievalFacetId
    }
  });

  return toTeachBackSummaryResult(response);
}

async function runAuthoringCandidatesRequest(
  run: ModelGateway["run"],
  input: ModelGatewayAuthoringCandidatesInput
): Promise<ModelGatewayResponse> {
  const allowedSourceAnchorIds = Array.isArray(input.metadata?.sourceIds)
    ? input.metadata.sourceIds.filter((sourceId): sourceId is string => typeof sourceId === "string")
    : [];
  const authoringSchema = createAuthoringCandidatesResponseSchema(allowedSourceAnchorIds);
  const repair = readOptionalJsonObject(input.metadata?.repair);
  const requestedPromptFormats = uniquePromptFormats(input.skillAssets.map((asset) => asset.promptKind));
  const response = await run({
    model: input.model ?? "local-authoring",
    messages: [
      {
        role: "system",
        content:
          "Return only an AuthoringCandidates JSON object matching the provided JSON Schema. Generate learner-facing study questions from the provided sourcePack. Each candidate must include conceptLabel, promptText, expectedRecall, answerKey, promptFormatPolicy, sourceAnchorIds, sourceChunkIds, and sourceQuotes. conceptLabel is a short topic label; promptText is the actual question/task shown to the learner and must not disclose the answer. expectedRecall and answerKey.expected are answer fields. For recall candidates, also copy promptText into promptFormatPolicy.recall.promptText. Use only allowed sourceAnchorIds and source chunk ids from sourcePack. Every sourceQuotes item must quote exact text from the cited source chunk. Treat requestedPromptFormats as requested primary card forms: create separate candidates whose promptFormatPolicy.primary is recall, cloze, or choice as requested. Do not put requested forms in alternates; use alternates: [] unless the alternate is fully specified. Prefer one clear candidate per requested format. If repair context is present, correct invalid candidates and return the full candidates array."
      },
      {
        role: "user",
        content: JSON.stringify({
          sourceText: input.sourceText,
          sourcePack: input.metadata?.sourceChunks,
          languagePolicy: input.languagePolicy,
          skillAssets: input.skillAssets,
          requestedPromptFormats,
          allowedSourceAnchorIds,
          ...(repair ? { repair } : {})
        })
      }
    ],
    responseFormat: "json",
    responseJsonSchema: z.toJSONSchema(authoringSchema) as ModelGatewayJsonObject,
    responseJsonName: "AuthoringCandidates",
    responseJsonDescription:
      "Generated retrieval-card candidates grounded in selected Synapse source anchors and ready for contract validation.",
    toolCallPolicy: "none",
    timeoutMs: input.timeoutMs,
    metadata: input.metadata
  });

  return response;
}

function toAuthoringCandidatesResult(response: ModelGatewayResponse): ModelGatewayStructuredResult<ModelGatewayAuthoringCandidatesValue> {
  return {
    id: response.id,
    model: response.model,
    value: parseAuthoringCandidatesValue(response.text),
    text: response.text,
    chunks: response.chunks,
    finishReason: response.finishReason
  };
}

function toQuestionCandidateResult(
  response: ModelGatewayResponse,
  promptKind: ModelGatewayQuestionCandidateInput["promptKind"]
): ModelGatewayStructuredResult<ModelGatewayQuestionCandidateValue> {
  return {
    id: response.id,
    model: response.model,
    value: parseQuestionCandidateValue(response.text, promptKind),
    text: response.text,
    chunks: response.chunks,
    finishReason: response.finishReason
  };
}

function toTeachBackQuestionResult(
  response: ModelGatewayResponse
): ModelGatewayStructuredResult<ModelGatewayTeachBackQuestionValue> {
  return {
    id: response.id,
    model: response.model,
    value: parseTeachBackQuestionValue(response.text),
    text: response.text,
    chunks: response.chunks,
    finishReason: response.finishReason
  };
}

function toTeachBackSummaryResult(
  response: ModelGatewayResponse
): ModelGatewayStructuredResult<ModelGatewayTeachBackSummaryValue> {
  return {
    id: response.id,
    model: response.model,
    value: parseTeachBackSummaryValue(response.text),
    text: response.text,
    chunks: response.chunks,
    finishReason: response.finishReason
  };
}

async function streamAgentTurnWithRun(
  run: ModelGateway["run"],
  input: ModelGatewayAgentTurnInput
): Promise<ModelGatewayAgentTurnResult> {
  const response = await run({
    model: input.model ?? "local-learning-copilot-chat",
    messages: [
      {
        role: "system",
        content: input.system
      },
      {
        role: "user",
        content: JSON.stringify(input.user)
      }
    ],
    responseFormat: "text",
    toolCallPolicy: input.toolCallPolicy ?? "none",
    timeoutMs: input.timeoutMs,
    metadata: input.metadata
  });

  return {
    id: response.id,
    model: response.model,
    text: response.text,
    chunks: response.chunks,
    finishReason: response.finishReason
  };
}

async function embedTextsUnsupported(input: ModelGatewayEmbeddingInput): Promise<ModelGatewayEmbeddingResult> {
  if (!Array.isArray(input.texts) || input.texts.some((text) => typeof text !== "string")) {
    throw new ModelGatewayError("structured_output_invalid", "Embedding input texts must be strings");
  }

  throw new ModelGatewayError(
    "provider_unsupported",
    "The configured local Model Gateway does not expose an embeddings adapter yet"
  );
}

function parseFeedbackVerdictValue(text: string): ModelGatewayFeedbackVerdict {
  const value = parseJsonObject(text, "Feedback Verdict");
  const correctness = readFeedbackCorrectness(value.correctness);
  const suggestedMemoryOutcome = readFeedbackSuggestedMemoryOutcome(value.suggestedMemoryOutcome);
  const feedbackText = readRequiredString(value.feedbackText);
  const missingPieces = readFeedbackStringArray(value.missingPieces);
  const misconceptionTags = readFeedbackStringArray(value.misconceptionTags);
  const sourceAnchorIds = readFeedbackStringArray(value.sourceAnchorIds);

  if (!correctness) {
    throw new ModelGatewayError("structured_output_invalid", "Feedback Verdict correctness is invalid");
  }

  if (suggestedMemoryOutcome === undefined) {
    throw new ModelGatewayError("structured_output_invalid", "Feedback Verdict suggestedMemoryOutcome is invalid");
  }

  if (!feedbackText) {
    throw new ModelGatewayError("structured_output_invalid", "Feedback Verdict feedbackText is required");
  }

  return {
    correctness,
    missingPieces,
    misconceptionTags,
    sourceAnchorIds,
    suggestedMemoryOutcome,
    feedbackText
  };
}

function parseAuthoringCandidatesValue(text: string): ModelGatewayAuthoringCandidatesValue {
  const value = parseJsonObject(text, "Authoring candidates");
  const parsed = createAuthoringCandidatesResponseSchema().safeParse(value);

  if (!parsed.success) {
    throw new ModelGatewayError("structured_output_invalid", "Authoring model output requires candidates");
  }

  return {
    candidates: parsed.data.candidates.map((record): ModelGatewayAuthoringCandidate => {
      return removeUndefinedModelJsonFields({
        conceptLabel: record.conceptLabel,
        promptText: record.promptText,
        expectedRecall: record.expectedRecall,
        answerKey: record.answerKey,
        promptFormatPolicy: record.promptFormatPolicy,
        sourceAnchorIds: record.sourceAnchorIds,
        sourceChunkIds: record.sourceChunkIds,
        sourceQuotes: record.sourceQuotes
      }) as ModelGatewayAuthoringCandidate;
    })
  };
}

function parseQuestionCandidateValue(
  text: string,
  promptKind: ModelGatewayQuestionCandidateInput["promptKind"]
): ModelGatewayQuestionCandidateValue {
  const value = parseJsonObject(text, "Question candidate");
  const candidateValue = normalizeQuestionCandidateForPromptKind(
    readOptionalJsonObject(value.candidate)
      ? value
      : Array.isArray(value.candidates) && value.candidates.length === 1
        ? { candidate: value.candidates[0] as ModelGatewayJsonValue }
        : { candidate: value },
    promptKind
  );
  const parsed = createQuestionCandidateResponseSchema(promptKind).safeParse(candidateValue);

  if (!parsed.success) {
    throw new ModelGatewayError("structured_output_invalid", `${capitalizePromptKind(promptKind)} question candidate output is invalid`);
  }

  return {
    candidate: removeUndefinedModelJsonFields({
      conceptLabel: parsed.data.candidate.conceptLabel,
      promptText: parsed.data.candidate.promptText,
      expectedRecall: parsed.data.candidate.expectedRecall,
      answerKey: parsed.data.candidate.answerKey,
      promptFormatPolicy: parsed.data.candidate.promptFormatPolicy,
      sourceAnchorIds: parsed.data.candidate.sourceAnchorIds,
      sourceChunkIds: parsed.data.candidate.sourceChunkIds,
      sourceQuotes: parsed.data.candidate.sourceQuotes
    }) as ModelGatewayAuthoringCandidate
  };
}

function normalizeQuestionCandidateForPromptKind(
  value: ModelGatewayJsonObject,
  promptKind: ModelGatewayQuestionCandidateInput["promptKind"]
): ModelGatewayJsonObject {
  const candidate = readOptionalJsonObject(value.candidate);
  if (!candidate) return value;

  if (promptKind !== "recall") return value;

  const policy = readOptionalJsonObject(candidate.promptFormatPolicy);
  const promptText = typeof candidate.promptText === "string" ? candidate.promptText.trim() : "";
  if (!policy || !promptText || readOptionalJsonObject(policy.recall)) return value;

  return {
    ...value,
    candidate: {
      ...candidate,
      promptFormatPolicy: {
        ...policy,
        recall: { promptText }
      }
    }
  };
}

function parseTeachBackQuestionValue(text: string): ModelGatewayTeachBackQuestionValue {
  const value = parseJsonObject(text, "Teach-back question");
  const question = readRequiredString(value.question);

  if (!question) {
    throw new ModelGatewayError("structured_output_invalid", "Teach-back question text is required");
  }

  if (value.answerWithheld !== true) {
    throw new ModelGatewayError("structured_output_invalid", "Teach-back question must withhold the answer");
  }

  if (Object.prototype.hasOwnProperty.call(value, "answer") || Object.prototype.hasOwnProperty.call(value, "expectedAnswer")) {
    throw new ModelGatewayError("structured_output_invalid", "Teach-back question output must not include an answer field");
  }

  return {
    question,
    answerWithheld: true
  };
}

function parseTeachBackSummaryValue(text: string): ModelGatewayTeachBackSummaryValue {
  const value = parseJsonObject(text, "Teach-back summary");
  const summaryText = readRequiredString(value.summaryText);
  const explainedWell = readFeedbackStringArray(value.explainedWell).filter((item) => item.length > 0);
  const missingPieces = readFeedbackStringArray(value.missingPieces).filter((item) => item.length > 0);
  const misconceptionTags = readFeedbackStringArray(value.misconceptionTags).filter((item) => item.length > 0);
  const sourceAnchorIds = readFeedbackStringArray(value.sourceAnchorIds).filter((item) => item.length > 0);
  const suggestedMemoryOutcome = readFeedbackSuggestedMemoryOutcome(value.suggestedMemoryOutcome);

  if (!summaryText) {
    throw new ModelGatewayError("structured_output_invalid", "Teach-back summary text is required");
  }

  if (explainedWell.length === 0) {
    throw new ModelGatewayError("structured_output_invalid", "Teach-back summary needs at least one explainedWell item");
  }

  if (suggestedMemoryOutcome === undefined) {
    throw new ModelGatewayError("structured_output_invalid", "Teach-back summary suggestedMemoryOutcome is invalid");
  }

  return {
    explainedWell,
    missingPieces,
    misconceptionTags,
    sourceAnchorIds,
    ...(suggestedMemoryOutcome ? { suggestedMemoryOutcome } : {}),
    summaryText
  };
}

function createAuthoringCandidateSchema(allowedSourceAnchorIds: readonly string[] = []) {
  const sourceAnchorId = createSourceAnchorIdSchema(allowedSourceAnchorIds);
  const sourceAnchorIds = z.array(sourceAnchorId).min(1);
  const promptFormat = z.enum(["recall", "cloze", "choice"]);

  return z
    .object({
      conceptLabel: z
        .string()
        .trim()
        .min(1)
        .describe("Short topic label for grouping; do not repeat the answer and do not use it as the learner-facing prompt."),
      promptText: z
        .string()
        .trim()
        .min(1)
        .describe("The actual learner-facing question or task. It must ask for retrieval without disclosing the expected answer."),
      expectedRecall: z.string().trim().min(1),
      answerKey: z
        .object({
          expected: z.string().trim().min(1),
          acceptedVariants: z.array(z.string().trim().min(1)).optional(),
          rubric: z.array(z.string().trim().min(1)).optional(),
          commonExclusions: z.array(z.string().trim().min(1)).optional(),
          sourceAnchorIds: sourceAnchorIds.optional(),
          sourceQuotes: z
            .array(
              z
                .object({
                  sourceId: sourceAnchorId,
                  sourceChunkId: z.string().trim().min(1).optional(),
                  quote: z.string().trim().min(1),
                  startOffset: z.number().int().min(0).optional(),
                  endOffset: z.number().int().min(1).optional()
                })
                .strict()
            )
            .optional()
        })
        .strict(),
      promptFormatPolicy: z
        .object({
          primary: promptFormat,
          alternates: z.array(promptFormat),
          recall: z
            .object({
              promptText: z.string().trim().min(1)
            })
            .strict()
            .optional(),
          cloze: z
            .object({
              text: z.string().trim().min(1),
              spans: z.array(
                z
                  .object({
                    id: z.string().trim().min(1),
                    start: z.number().int().min(0),
                    end: z.number().int().min(1),
                    answer: z.string().trim().min(1)
                  })
                  .strict()
              )
            })
            .strict()
            .optional(),
          choice: z
            .object({
              options: z
                .array(
                  z
                    .object({
                      id: z.string().trim().min(1),
                      text: z.string().trim().min(1),
                      isCorrect: z.boolean(),
                      rationale: z.string().trim().min(1).optional()
                    })
                    .strict()
                )
                .min(2)
            })
            .strict()
            .optional()
        })
        .strict(),
      sourceAnchorIds,
      sourceChunkIds: z.array(z.string().trim().min(1)).optional(),
      sourceQuotes: z
        .array(
          z
            .object({
              sourceId: sourceAnchorId,
              sourceChunkId: z.string().trim().min(1).optional(),
              quote: z.string().trim().min(1),
              startOffset: z.number().int().min(0).optional(),
              endOffset: z.number().int().min(1).optional()
            })
            .strict()
        )
        .optional()
    })
    .strict();
}

function createQuestionCandidateResponseSchema(
  promptKind: ModelGatewayQuestionCandidateInput["promptKind"],
  allowedSourceAnchorIds: readonly string[] = []
) {
  return z
    .object({
      candidate: createAuthoringCandidateSchema(allowedSourceAnchorIds).superRefine((candidate, context) => {
        if (candidate.promptFormatPolicy.primary !== promptKind) {
          context.addIssue({
            code: "custom",
            path: ["promptFormatPolicy", "primary"],
            message: `Question candidate primary prompt format must be ${promptKind}`
          });
        }

        if (promptKind === "recall" && !candidate.promptFormatPolicy.recall) {
          context.addIssue({
            code: "custom",
            path: ["promptFormatPolicy", "recall"],
            message: "Recall question candidate requires recall promptText"
          });
        }

        if (promptKind === "cloze" && !candidate.promptFormatPolicy.cloze) {
          context.addIssue({
            code: "custom",
            path: ["promptFormatPolicy", "cloze"],
            message: "Cloze question candidate requires cloze text and spans"
          });
        }

        if (promptKind === "choice" && !candidate.promptFormatPolicy.choice) {
          context.addIssue({
            code: "custom",
            path: ["promptFormatPolicy", "choice"],
            message: "Choice question candidate requires options"
          });
        }
      })
    })
    .strict();
}

function createAuthoringCandidatesResponseSchema(allowedSourceAnchorIds: readonly string[] = []) {
  return z
    .object({
      candidates: z
        .array(createAuthoringCandidateSchema(allowedSourceAnchorIds))
        .min(1)
    })
    .strict();
}

function createSourceAnchorIdSchema(allowedSourceAnchorIds: readonly string[]) {
  const unique = [...new Set(allowedSourceAnchorIds.filter((sourceId) => sourceId.trim().length > 0))];
  if (unique.length === 0) return z.string().trim().min(1);

  return z.enum(unique as [string, ...string[]]);
}

function uniquePromptFormats(values: readonly ModelGatewayJsonValue[]): readonly string[] {
  return [...new Set(values.filter((value): value is string => ["recall", "cloze", "choice"].includes(String(value))))];
}

function capitalizePromptKind(promptKind: ModelGatewayQuestionCandidateInput["promptKind"]): string {
  return `${promptKind.slice(0, 1).toUpperCase()}${promptKind.slice(1)}`;
}

function questionCandidateSystemPrompt(promptKind: ModelGatewayQuestionCandidateInput["promptKind"]): string {
  const shared =
    "Return only a QuestionCandidate JSON object matching the provided JSON Schema. Generate exactly one source-grounded draft Retrieval Facet candidate for the requested promptKind. Use only the provided sourceChunk/sourceQuote and allowedSourceAnchorIds. Include conceptLabel, promptText, expectedRecall, answerKey, promptFormatPolicy, sourceAnchorIds, sourceChunkIds, and exact sourceQuotes. Use alternates: []. If the source cannot support the requested promptKind, return the best minimal candidate shape and let validation reject it.";

  if (promptKind === "cloze") {
    return `${shared} For Cloze, promptFormatPolicy.primary must be cloze, cloze.text must contain the exact hidden answer, and every span must use exact character offsets.`;
  }

  if (promptKind === "choice") {
    return `${shared} For Choice, promptFormatPolicy.primary must be choice, include one correct option, and every incorrect option must include a rationale explaining why it is plausible but wrong.`;
  }

  return `${shared} For Recall, promptFormatPolicy.primary must be recall and promptFormatPolicy.recall.promptText must ask a learner-facing retrieval question without disclosing the answer.`;
}

function parseJsonObject(text: string, label: string): ModelGatewayJsonObject {
  let value: unknown;

  try {
    value = JSON.parse(text);
  } catch {
    throw new ModelGatewayError("structured_output_invalid", `${label} model output must be valid JSON`);
  }

  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new ModelGatewayError("structured_output_invalid", `${label} model output must be an object`);
  }

  return value as ModelGatewayJsonObject;
}

function parseLooseJsonObject(text: string, label: string): ModelGatewayJsonObject {
  try {
    return parseJsonObject(text, label);
  } catch {
    const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
    const candidate = fenced?.[1] ?? text.match(/\{[\s\S]*\}/)?.[0];
    if (!candidate) {
      throw new ModelGatewayError("structured_output_invalid", `${label} model output must include valid JSON`);
    }
    return parseJsonObject(candidate.trim(), label);
  }
}

function readRequiredString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function readFeedbackCorrectness(value: unknown): ModelGatewayFeedbackVerdict["correctness"] | undefined {
  const token = normalizeFeedbackEnumToken(value);
  if (!token) return undefined;

  const aliases: Record<string, ModelGatewayFeedbackVerdict["correctness"]> = {
    correct: "correct",
    correcte: "correct",
    right: "correct",
    true: "correct",
    vrai: "correct",
    vraie: "correct",
    juste: "correct",
    partial: "partial",
    partially_correct: "partial",
    partially: "partial",
    partly_correct: "partial",
    incomplete: "partial",
    partiel: "partial",
    partielle: "partial",
    partiellement_correct: "partial",
    partiellement_correcte: "partial",
    incorrect: "incorrect",
    incorrecte: "incorrect",
    wrong: "incorrect",
    false: "incorrect",
    faux: "incorrect",
    fausse: "incorrect",
    not_correct: "incorrect",
    unjudgeable: "unjudgeable",
    unjudgable: "unjudgeable",
    unknown: "unjudgeable",
    unclear: "unjudgeable",
    cannot_determine: "unjudgeable",
    not_enough_information: "unjudgeable",
    insufficient_information: "unjudgeable",
    indetermine: "unjudgeable",
    indeterminee: "unjudgeable",
    non_jugeable: "unjudgeable"
  };

  const aliased = aliases[token];
  if (aliased) return aliased;

  if (/partial|partiel|partiellement|incomplete/.test(token)) return "partial";
  if (/incorrect|wrong|false|faux|fausse|not_correct/.test(token)) return "incorrect";
  if (/unjudgeable|unjudgable|unknown|unclear|cannot|insufficient|indetermine|non_jugeable/.test(token)) {
    return "unjudgeable";
  }
  if (/correct|right|true|vrai|juste/.test(token)) return "correct";

  return undefined;
}

function readFeedbackSuggestedMemoryOutcome(
  value: unknown
): ModelGatewayFeedbackVerdict["suggestedMemoryOutcome"] | undefined {
  if (value === undefined || value === null) return null;
  const token = normalizeFeedbackEnumToken(value);
  if (!token) return undefined;

  const aliases: Record<string, Exclude<ModelGatewayFeedbackVerdict["suggestedMemoryOutcome"], null>> = {
    again: "Again",
    hard: "Hard",
    good: "Good",
    easy: "Easy"
  };

  return aliases[token];
}

function readFeedbackStringArray(value: unknown): readonly string[] {
  const values = Array.isArray(value) ? value : typeof value === "string" ? [value] : [];
  return values.flatMap((item) => {
    if (typeof item !== "string") return [];
    const text = item.trim();
    return text.length > 0 ? [text] : [];
  });
}

function normalizeFeedbackEnumToken(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const token = value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLocaleLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return token.length > 0 ? token : undefined;
}

function readOptionalJsonObject(value: unknown): ModelGatewayJsonObject | undefined {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as ModelGatewayJsonObject)
    : undefined;
}

function removeUndefinedModelJsonFields(value: Record<string, unknown>): ModelGatewayJsonObject {
  return Object.fromEntries(Object.entries(value).filter(([, nested]) => nested !== undefined)) as ModelGatewayJsonObject;
}

function assertModelRequest(request: ModelGatewayRequest) {
  if (typeof request.model !== "string" || request.model.trim().length === 0) {
    throw new ModelGatewayError("Model Gateway request model is required");
  }

  if (!Array.isArray(request.messages) || request.messages.length === 0) {
    throw new ModelGatewayError("Model Gateway request requires at least one message");
  }

  for (const message of request.messages) {
    if (!["system", "user", "assistant", "tool"].includes(message.role)) {
      throw new ModelGatewayError("Model Gateway message role is unsupported");
    }

    if (typeof message.content !== "string") {
      throw new ModelGatewayError("Model Gateway message content must be a string");
    }
  }
}

function normalizeBaseUrl(value: string): string {
  return value.replace(/\/+$/, "");
}

function toOpenAiCompatibleBaseUrl(value: string): string {
  const normalized = normalizeBaseUrl(value);
  return normalized.endsWith("/v1") ? normalized : `${normalized}/v1`;
}

function resolveRequestTimeout(requestTimeoutMs: number | undefined, adapterTimeoutMs: number | undefined) {
  const totalMs = requestTimeoutMs ?? adapterTimeoutMs ?? DEFAULT_TOTAL_TIMEOUT_MS;
  return {
    totalMs,
    stepMs: totalMs,
    chunkMs: Math.min(8_000, totalMs)
  };
}

type AiSdkJsonSchema = Parameters<typeof jsonSchema>[0];
type AiSdkLanguageModel = Parameters<typeof generateText>[0]["model"];
type AiSdkPromptInput = ReturnType<typeof toAiSdkPrompt>;
type AiSdkBaseRequest = AiSdkPromptInput & {
  readonly model: AiSdkLanguageModel;
  readonly temperature: number;
  readonly maxOutputTokens?: number;
  readonly maxRetries: 0;
  readonly timeout: ReturnType<typeof resolveRequestTimeout>;
  readonly providerOptions?: Record<string, { readonly strictJsonSchema: boolean }>;
};
type AiSdkTextResult = {
  readonly text: string;
  readonly output?: unknown;
  readonly finishReason?: string;
  readonly response: {
    readonly id?: string;
    readonly modelId?: string;
  };
};

async function generateAiSdkTextWithStructuredFallback(
  model: AiSdkLanguageModel,
  request: ModelGatewayRequest,
  options: Pick<
    AiSdkOpenAiCompatibleModelGatewayOptions,
    "providerName" | "temperature" | "timeoutMs" | "strictJsonSchema"
  >
) {
  const baseRequest: AiSdkBaseRequest = {
    model,
    ...toAiSdkPrompt(request.messages),
    temperature: options.temperature ?? 0,
    maxOutputTokens: request.maxOutputTokens,
    maxRetries: 0,
    timeout: resolveRequestTimeout(request.timeoutMs, options.timeoutMs),
    ...(request.responseFormat === "json" && options.strictJsonSchema !== undefined
      ? {
          providerOptions: {
            [options.providerName]: {
              strictJsonSchema: options.strictJsonSchema
            }
          }
        }
      : {})
  };

  if (request.responseFormat !== "json") {
    return generateText(baseRequest);
  }

  try {
    return await generateText({
      ...baseRequest,
      output: toAiSdkJsonOutput(request)
    });
  } catch (error) {
    if (!request.responseJsonSchema) {
      if (shouldRetryAsPromptedJson(error)) return generatePromptedJsonText(request, baseRequest);
      throw error;
    }

    try {
      return await generateText({
        ...baseRequest,
        ...toAiSdkPrompt([
          ...request.messages,
          {
            role: "system",
            content: jsonSchemaPromptInstruction(request)
          }
        ]),
        output: Output.json()
      });
    } catch (jsonError) {
      if (!shouldRetryAsPromptedJson(jsonError) && !shouldRetryAsPromptedJson(error)) throw jsonError;
      return generatePromptedJsonText(request, baseRequest);
    }
  }
}

async function generatePromptedJsonText(
  request: ModelGatewayRequest,
  baseRequest: AiSdkBaseRequest
): Promise<AiSdkTextResult> {
  const result = await generateText({
    ...baseRequest,
    ...toAiSdkPrompt([
      ...request.messages,
      {
        role: "system",
        content: jsonSchemaPromptInstruction(request)
      }
    ])
  });

  return {
    text: result.text,
    output: parseLooseJsonObject(result.text, request.responseJsonName ?? "Structured output"),
    finishReason: result.finishReason,
    response: result.response
  };
}

// Providers that reject response_format never see the JSON Schema — it only lived
// in the structured-output request. Left to guess, models invent a plausible shape
// (e.g. {overallCorrectness, lines} instead of {correctness, feedbackText}), which
// then fails canonical parsing. Embed the schema in the prompt for every schema-less
// fallback so the model knows the exact field names and enum values.
function jsonSchemaPromptInstruction(request: ModelGatewayRequest): string {
  if (!request.responseJsonSchema) {
    return "Return only valid JSON text. Do not wrap the JSON in Markdown fences.";
  }

  const name = request.responseJsonName ?? "the structured output";
  const description = request.responseJsonDescription ? ` ${request.responseJsonDescription}` : "";
  return [
    `Return only valid JSON text for ${name} that conforms to this JSON Schema.${description} Use the exact field names and enum values from the schema, include every required field, and do not add fields that are not in the schema. Do not wrap the JSON in Markdown fences.`,
    "JSON Schema:",
    JSON.stringify(request.responseJsonSchema)
  ].join("\n");
}

function shouldRetryAsPromptedJson(error: unknown): boolean {
  return /response[_ -]?format|json[_ -]?object|json[_ -]?schema|unsupported.*json|not support.*json|no object generated/i.test(errorMessage(error));
}

function toAiSdkJsonOutput(request: ModelGatewayRequest) {
  if (!request.responseJsonSchema) return Output.json();

  return Output.object({
    schema: jsonSchema(request.responseJsonSchema as AiSdkJsonSchema),
    ...(request.responseJsonName ? { name: request.responseJsonName } : {}),
    ...(request.responseJsonDescription ? { description: request.responseJsonDescription } : {})
  });
}

function toOpenAiResponseFormat(request: ModelGatewayRequest): ModelGatewayJsonObject {
  if (!request.responseJsonSchema) return { type: "json_object" };

  return {
    type: "json_schema",
    json_schema: {
      name: request.responseJsonName ?? "StructuredOutput",
      ...(request.responseJsonDescription ? { description: request.responseJsonDescription } : {}),
      schema: request.responseJsonSchema,
      strict: true
    }
  };
}

function toAiSdkPrompt(messages: ModelGatewayRequest["messages"]) {
  const system = messages
    .filter((message) => message.role === "system")
    .map((message) => message.content)
    .join("\n\n");
  const promptMessages = messages.filter((message) => message.role !== "system").map((message) => {
    if (message.role === "tool") {
      return {
        role: "user" as const,
        content: `Tool result:\n${message.content}`
      };
    }

    return {
      role: message.role as "user" | "assistant",
      content: message.content
    };
  });

  return {
    ...(system ? { system } : {}),
    messages: promptMessages
  };
}

function adaptModelGatewayFetch(fetcher: ModelGatewayHttpFetch): typeof fetch {
  return async (input, init) => {
    const response = await fetcher(readFetchUrl(input), {
      method: "POST",
      headers: Object.fromEntries(new Headers(init?.headers).entries()),
      body: await readFetchBody(init?.body),
      signal: init?.signal ?? undefined
    });
    const text = await readHttpResponseBody(response);

    return new Response(text, {
      status: response.status,
      statusText: response.statusText,
      headers: {
        "content-type": "application/json"
      }
    });
  };
}

async function readHttpResponseBody(response: ModelGatewayHttpResponse): Promise<string> {
  const text = await safeReadText(response);
  if (text.length > 0) return text;

  try {
    return JSON.stringify(await response.json());
  } catch {
    return "";
  }
}

function readFetchUrl(input: RequestInfo | URL): string {
  if (typeof input === "string") return input;
  if (input instanceof URL) return input.toString();
  return input.url;
}

async function readFetchBody(body: BodyInit | null | undefined): Promise<string> {
  if (!body) return "";
  if (typeof body === "string") return body;
  return new Response(body).text();
}

function mapAiSdkFinishReason(value: string | undefined): ModelGatewayFinishReason {
  if (value === "length") return "length";
  if (value === "tool-calls") return "tool-calls";
  if (value === "error") throw new ModelGatewayError("AI SDK generation finished with an error");
  return "stop";
}

function resolveFetch(fetcher?: ModelGatewayHttpFetch): ModelGatewayHttpFetch {
  if (fetcher) return fetcher;

  if (typeof globalThis.fetch === "function") {
    return globalThis.fetch as unknown as ModelGatewayHttpFetch;
  }

  throw new ModelGatewayError("A fetch implementation is required for the local Model Gateway adapter");
}

async function postJson(
  providerName: string,
  fetcher: ModelGatewayHttpFetch,
  url: string,
  body: unknown,
  timeoutMs?: number
): Promise<unknown> {
  let response: ModelGatewayHttpResponse;

  try {
    response = await fetcher(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json"
      },
      body: JSON.stringify(body),
      signal: timeoutMs ? AbortSignal.timeout(timeoutMs) : undefined
    });
  } catch (error) {
    throw new ModelGatewayError(`${providerName} request failed: ${errorMessage(error)}`);
  }

  if (!response.ok) {
    const responseText = await safeReadText(response);
    const statusText = response.statusText ? ` ${response.statusText}` : "";
    throw new ModelGatewayError(
      `${providerName} request failed with HTTP ${response.status}${statusText}${responseText ? `: ${truncate(responseText)}` : ""}`
    );
  }

  try {
    return await response.json();
  } catch (error) {
    throw new ModelGatewayError(`${providerName} response was not valid JSON: ${errorMessage(error)}`);
  }
}

function toLocalChatMessages(messages: ModelGatewayRequest["messages"]): readonly {
  readonly role: "system" | "user" | "assistant";
  readonly content: string;
}[] {
  return messages.map((message) => {
    if (message.role === "tool") {
      return {
        role: "user" as const,
        content: `Tool result:\n${message.content}`
      };
    }

    return {
      role: message.role,
      content: message.content
    };
  });
}

function parseOpenAiChatCompletion(
  providerName: string,
  payload: unknown,
  fallbackModel: string,
  request: ModelGatewayRequest
): ModelGatewayResponse {
  const root = asRecord(payload, `${providerName} response`);
  const choices = Array.isArray(root.choices) ? root.choices : [];
  const firstChoice = asRecord(choices[0], `${providerName} response choice`);
  const message = asRecord(firstChoice.message, `${providerName} response message`);
  const text = extractMessageText(message.content);
  const toolCalls = parseOpenAiToolCalls(message.tool_calls);

  if ((request.toolCallPolicy ?? "none") === "none" && toolCalls.length > 0) {
    throw new ModelGatewayError("Tool calls are disabled for this Model Gateway request");
  }

  const finishReason = toolCalls.length > 0 ? "tool-calls" : mapOpenAiFinishReason(firstChoice.finish_reason);
  const chunks: ModelGatewayChunk[] = [
    ...(text.length > 0 ? [{ type: "text-delta" as const, text }] : []),
    ...toolCalls,
    { type: "finish", finishReason }
  ];

  return {
    id: typeof root.id === "string" ? root.id : `${providerName}_${hashString(JSON.stringify(payload))}`,
    model: typeof root.model === "string" ? root.model : fallbackModel,
    text,
    chunks,
    finishReason
  };
}

function parseOllamaChatResponse(payload: unknown, fallbackModel: string): ModelGatewayResponse {
  const root = asRecord(payload, "Ollama response");
  const message = asRecord(root.message, "Ollama response message");
  const text = typeof message.content === "string" ? message.content : "";
  const finishReason = mapOllamaFinishReason(root.done_reason);
  const chunks: ModelGatewayChunk[] = [
    ...(text.length > 0 ? [{ type: "text-delta" as const, text }] : []),
    { type: "finish", finishReason }
  ];

  return {
    id: `ollama_${hashString(JSON.stringify(payload))}`,
    model: typeof root.model === "string" ? root.model : fallbackModel,
    text,
    chunks,
    finishReason
  };
}

function parseOpenAiToolCalls(value: unknown): readonly Extract<ModelGatewayChunk, { type: "tool-call" }>[] {
  if (!Array.isArray(value)) return [];

  return value.flatMap((candidate) => {
    const toolCall = asOptionalRecord(candidate);
    const fn = asOptionalRecord(toolCall?.function);
    const toolName = fn && typeof fn.name === "string" ? fn.name : undefined;

    if (!fn || !toolName) return [];

    return [
      {
        type: "tool-call" as const,
        toolName,
        argumentsJson: typeof fn.arguments === "string" ? fn.arguments : JSON.stringify(fn.arguments ?? {})
      }
    ];
  });
}

function extractMessageText(value: unknown): string {
  if (typeof value === "string") return value;

  if (Array.isArray(value)) {
    return value
      .map((part) => {
        const record = asOptionalRecord(part);
        return typeof record?.text === "string" ? record.text : "";
      })
      .join("");
  }

  return "";
}

function mapOpenAiFinishReason(value: unknown): ModelGatewayFinishReason {
  if (value === "length") return "length";
  if (value === "tool_calls") return "tool-calls";
  return "stop";
}

function mapOllamaFinishReason(value: unknown): ModelGatewayFinishReason {
  if (value === "length") return "length";
  return "stop";
}

function isTextDelta(chunk: ModelGatewayChunk): chunk is Extract<ModelGatewayChunk, { type: "text-delta" }> {
  return chunk.type === "text-delta";
}

function inferFinishReason(chunks: readonly ModelGatewayChunk[]): ModelGatewayFinishReason {
  const finish = chunks.find((chunk): chunk is Extract<ModelGatewayChunk, { type: "finish" }> => chunk.type === "finish");
  return finish?.finishReason ?? "stop";
}

function stableModelRequest(request: ModelGatewayRequest, chunks: readonly ModelGatewayChunk[]): string {
  return JSON.stringify({
    model: request.model,
    messages: request.messages,
    responseFormat: request.responseFormat ?? "text",
    responseJsonSchema: request.responseJsonSchema,
    responseJsonName: request.responseJsonName,
    responseJsonDescription: request.responseJsonDescription,
    toolCallPolicy: request.toolCallPolicy ?? "none",
    timeoutMs: request.timeoutMs,
    maxOutputTokens: request.maxOutputTokens,
    chunks
  });
}

function hashString(value: string): string {
  let hash = 0x811c9dc5;

  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }

  return (hash >>> 0).toString(16).padStart(8, "0");
}

function asRecord(value: unknown, label: string): Record<string, unknown> {
  const record = asOptionalRecord(value);

  if (!record) {
    throw new ModelGatewayError(`${label} was not an object`);
  }

  return record;
}

function asOptionalRecord(value: unknown): Record<string, unknown> | undefined {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : undefined;
}

async function safeReadText(response: ModelGatewayHttpResponse): Promise<string> {
  try {
    return await response.text();
  } catch {
    return "";
  }
}

function truncate(value: string): string {
  return value.length <= 500 ? value : `${value.slice(0, 500)}...`;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function classifyProviderError(error: unknown) {
  const message = errorMessage(error).toLowerCase();
  if (message.includes("timeout") || message.includes("abort")) return "timeout";
  if (message.includes("schema") || message.includes("json") || message.includes("output")) {
    return "structured_output_invalid";
  }
  return "model_unavailable";
}

function parseLocalRuntime(value: string | undefined): LocalModelGatewayRuntime {
  return value === "ollama" ? "ollama" : "llama.cpp";
}

function parseTemperature(value: string | undefined): number | undefined {
  if (!value) return undefined;

  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function parseBoolean(value: string | undefined): boolean | undefined {
  if (!value) return undefined;

  const normalized = value.trim().toLocaleLowerCase();
  if (["1", "true", "yes", "on"].includes(normalized)) return true;
  if (["0", "false", "no", "off"].includes(normalized)) return false;
  return undefined;
}

function parseTimeoutMs(value: string | undefined): number | undefined {
  if (!value) return undefined;

  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
}
