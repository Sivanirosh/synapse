export type ModelGatewayJsonPrimitive = string | number | boolean | null;
export type ModelGatewayJsonValue =
  | ModelGatewayJsonPrimitive
  | ModelGatewayJsonObject
  | readonly ModelGatewayJsonValue[];
export type ModelGatewayJsonObject = {
  readonly [key: string]: ModelGatewayJsonValue;
};

export type ModelGatewayMessageRole = "system" | "user" | "assistant" | "tool";

export type ModelGatewayMessage = {
  readonly role: ModelGatewayMessageRole;
  readonly content: string;
};

export type ModelGatewayToolCallPolicy = "none" | "allow";
export type ModelGatewayResponseFormat = "text" | "json";
export type ModelGatewayFinishReason = "stop" | "length" | "tool-calls";

export type ModelGatewayTextDelta = {
  readonly type: "text-delta";
  readonly text: string;
};

export type ModelGatewayToolCall = {
  readonly type: "tool-call";
  readonly toolName: string;
  readonly argumentsJson: string;
};

export type ModelGatewayFinish = {
  readonly type: "finish";
  readonly finishReason: ModelGatewayFinishReason;
};

export type ModelGatewayChunk = ModelGatewayTextDelta | ModelGatewayToolCall | ModelGatewayFinish;

export type ModelGatewayRequest = {
  readonly model: string;
  readonly messages: readonly ModelGatewayMessage[];
  readonly responseFormat?: ModelGatewayResponseFormat;
  readonly responseJsonSchema?: ModelGatewayJsonObject;
  readonly responseJsonName?: string;
  readonly responseJsonDescription?: string;
  readonly toolCallPolicy?: ModelGatewayToolCallPolicy;
  readonly timeoutMs?: number;
  readonly maxOutputTokens?: number;
  readonly metadata?: ModelGatewayJsonObject;
};

export type ModelGatewayResponse = {
  readonly id: string;
  readonly model: string;
  readonly text: string;
  readonly chunks: readonly ModelGatewayChunk[];
  readonly finishReason: ModelGatewayFinishReason;
};

export type ModelGatewayErrorCode =
  | "model_unavailable"
  | "structured_output_invalid"
  | "stream_failed"
  | "provider_unsupported"
  | "timeout";

export type ModelGatewayStructuredResult<TValue extends ModelGatewayJsonValue> = {
  readonly id: string;
  readonly model: string;
  readonly value: TValue;
  readonly text: string;
  readonly chunks: readonly ModelGatewayChunk[];
  readonly finishReason: ModelGatewayFinishReason;
};

export type ModelGatewayFeedbackVerdict = ModelGatewayJsonObject & {
  readonly correctness: "correct" | "partial" | "incorrect" | "unjudgeable";
  readonly missingPieces: readonly string[];
  readonly misconceptionTags: readonly string[];
  readonly sourceAnchorIds: readonly string[];
  readonly suggestedMemoryOutcome: "Again" | "Hard" | "Good" | "Easy" | null;
  readonly feedbackText: string;
};

export type ModelGatewayFeedbackVerdictInput = {
  readonly model?: string;
  readonly promptInstance: ModelGatewayJsonValue;
  readonly answerKey: ModelGatewayJsonValue;
  readonly learnerResponse: ModelGatewayJsonValue;
  readonly timeoutMs?: number;
  readonly metadata?: ModelGatewayJsonObject;
};

export type ModelGatewayAuthoringCandidate = ModelGatewayJsonObject & {
  readonly conceptLabel?: string;
  readonly promptText?: string;
  readonly expectedRecall?: string;
  readonly answerKey?: ModelGatewayJsonObject;
  readonly promptFormatPolicy?: ModelGatewayJsonObject;
  readonly sourceAnchorIds?: readonly string[];
  readonly sourceChunkIds?: readonly string[];
  readonly sourceQuotes?: readonly ModelGatewayJsonObject[];
};

export type ModelGatewayAuthoringCandidatesValue = ModelGatewayJsonObject & {
  readonly candidates: readonly ModelGatewayAuthoringCandidate[];
};

export type ModelGatewayAuthoringCandidatesInput = {
  readonly model?: string;
  readonly sourceText: string;
  readonly languagePolicy: ModelGatewayJsonValue;
  readonly skillAssets: readonly ModelGatewayJsonObject[];
  readonly timeoutMs?: number;
  readonly metadata?: ModelGatewayJsonObject;
};

export type ModelGatewayQuestionCandidateValue = ModelGatewayJsonObject & {
  readonly candidate: ModelGatewayAuthoringCandidate;
};

export type ModelGatewayQuestionCandidateInput = {
  readonly model?: string;
  readonly promptKind: "recall" | "cloze" | "choice";
  readonly sourceText: string;
  readonly sourceChunk?: ModelGatewayJsonObject;
  readonly sourceQuote?: string;
  readonly languagePolicy: ModelGatewayJsonValue;
  readonly skillAsset: ModelGatewayJsonObject;
  readonly sessionId: string;
  readonly timeoutMs?: number;
  readonly metadata?: ModelGatewayJsonObject;
};

export type ModelGatewayTeachBackSourceContext = ModelGatewayJsonObject & {
  readonly sourceId: string;
  readonly title?: string;
  readonly text: string;
};

export type ModelGatewayTeachBackQuestionValue = ModelGatewayJsonObject & {
  readonly question: string;
  readonly answerWithheld: true;
};

export type ModelGatewayTeachBackSummaryValue = ModelGatewayJsonObject & {
  readonly explainedWell: readonly string[];
  readonly missingPieces: readonly string[];
  readonly misconceptionTags: readonly string[];
  readonly sourceAnchorIds: readonly string[];
  readonly suggestedMemoryOutcome?: "Again" | "Hard" | "Good" | "Easy" | null;
  readonly summaryText: string;
};

export type ModelGatewayTeachBackTurnContext = ModelGatewayJsonObject & {
  readonly role: "learner" | "assistant";
  readonly kind: "explanation" | "candid_question";
  readonly text: string;
};

export type ModelGatewayTeachBackQuestionInput = {
  readonly model?: string;
  readonly attemptId: string;
  readonly retrievalFacetId: string;
  readonly answerKey: ModelGatewayJsonValue;
  readonly learnerExplanation: string;
  readonly turnHistory?: readonly ModelGatewayTeachBackTurnContext[];
  readonly sourceContext: readonly ModelGatewayTeachBackSourceContext[];
  readonly timeoutMs?: number;
  readonly metadata?: ModelGatewayJsonObject;
};

export type ModelGatewayTeachBackSummaryInput = {
  readonly model?: string;
  readonly attemptId: string;
  readonly retrievalFacetId: string;
  readonly answerKey: ModelGatewayJsonValue;
  readonly turnHistory: readonly ModelGatewayTeachBackTurnContext[];
  readonly sourceContext: readonly ModelGatewayTeachBackSourceContext[];
  readonly timeoutMs?: number;
  readonly metadata?: ModelGatewayJsonObject;
};

export type ModelGatewayAgentTurnInput = {
  readonly model?: string;
  readonly system: string;
  readonly user: ModelGatewayJsonValue;
  readonly toolCallPolicy?: ModelGatewayToolCallPolicy;
  readonly timeoutMs?: number;
  readonly metadata?: ModelGatewayJsonObject;
};

export type ModelGatewayAgentTurnResult = {
  readonly id: string;
  readonly model: string;
  readonly text: string;
  readonly chunks: readonly ModelGatewayChunk[];
  readonly finishReason: ModelGatewayFinishReason;
};

export type ModelGatewayEmbeddingInput = {
  readonly model?: string;
  readonly texts: readonly string[];
  readonly timeoutMs?: number;
  readonly metadata?: ModelGatewayJsonObject;
};

export type ModelGatewayEmbeddingResult = {
  readonly model: string;
  readonly embeddings: readonly {
    readonly text: string;
    readonly vector: readonly number[];
  }[];
};

export type ModelGateway = {
  readonly run: (request: ModelGatewayRequest) => Promise<ModelGatewayResponse>;
  readonly generateFeedbackVerdict?: (
    input: ModelGatewayFeedbackVerdictInput
  ) => Promise<ModelGatewayStructuredResult<ModelGatewayFeedbackVerdict>>;
  readonly generateAuthoringCandidates?: (
    input: ModelGatewayAuthoringCandidatesInput
  ) => Promise<ModelGatewayStructuredResult<ModelGatewayAuthoringCandidatesValue>>;
  readonly generateQuestionCandidate?: (
    input: ModelGatewayQuestionCandidateInput
  ) => Promise<ModelGatewayStructuredResult<ModelGatewayQuestionCandidateValue>>;
  readonly generateTeachBackQuestion?: (
    input: ModelGatewayTeachBackQuestionInput
  ) => Promise<ModelGatewayStructuredResult<ModelGatewayTeachBackQuestionValue>>;
  readonly generateTeachBackSummary?: (
    input: ModelGatewayTeachBackSummaryInput
  ) => Promise<ModelGatewayStructuredResult<ModelGatewayTeachBackSummaryValue>>;
  readonly streamAgentTurn?: (input: ModelGatewayAgentTurnInput) => Promise<ModelGatewayAgentTurnResult>;
  readonly embedTexts?: (input: ModelGatewayEmbeddingInput) => Promise<ModelGatewayEmbeddingResult>;
};

export class ModelGatewayError extends Error {
  readonly code?: ModelGatewayErrorCode;

  constructor(message: string);
  constructor(code: ModelGatewayErrorCode, message: string);
  constructor(codeOrMessage: ModelGatewayErrorCode | string, message?: string) {
    super(message ?? codeOrMessage);
    this.name = "ModelGatewayError";
    this.code = message ? (codeOrMessage as ModelGatewayErrorCode) : undefined;
  }
}
