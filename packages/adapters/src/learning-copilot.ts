import type {
  ActivePromptContext,
  AnswerKey,
  Concept,
  LearningEventInput,
  NormalizedSourceRecord,
  RetrievalFacet,
  TeachBackAttempt,
  TeachBackSummary,
  RetrievalFacetCandidate,
  SourceAuthorityEligibility,
  StudyContext
} from "@synapse/domain";
import { ModelGatewayError, type ModelGateway, type ModelGatewayJsonObject, type ModelGatewayTeachBackSourceContext } from "@synapse/domain/model-gateway";
import { generateTeachBackQuestionWithModelGateway, generateTeachBackSummaryWithModelGateway } from "./model-gateway.ts";

export type LearningCopilotProposalIssue = {
  readonly field: string;
  readonly code: string;
  readonly message: string;
};

export class LearningCopilotProposalError extends Error {
  constructor(readonly issues: readonly LearningCopilotProposalIssue[]) {
    super("Learning Copilot proposal request is invalid");
    this.name = "LearningCopilotProposalError";
  }
}

export class LearningCopilotTutorError extends Error {
  constructor(readonly issues: readonly LearningCopilotProposalIssue[]) {
    super("Learning Copilot tutor turn request is invalid");
    this.name = "LearningCopilotTutorError";
  }
}

export type LearningCopilotProposalStore = {
  readonly getStudyContext: (id: string) => StudyContext | undefined;
  readonly listNormalizedSources: (studyContextId: string) => NormalizedSourceRecord[];
  readonly getAuthorityEligibility: (sourceId: string) => SourceAuthorityEligibility;
  readonly createConcept: (input: { readonly studyContextId: string; readonly seed: string }) => Concept;
  readonly proposeRetrievalFacet: (input: {
    readonly conceptId: string;
    readonly expectedRecall: string;
    readonly sourceAnchorIds: readonly string[];
  }) => RetrievalFacetCandidate;
  readonly listScheduledRetrievalFacets: (studyContextId: string) => RetrievalFacet[];
  readonly appendLearningEvent: (input: LearningEventInput) => unknown;
};

export type LearningCopilotProposalRequest = {
  readonly store: LearningCopilotProposalStore;
  readonly modelGateway: ModelGateway;
  readonly studyContextId: string;
  readonly sourceId: string;
  readonly model?: string;
};

export type LearningCopilotProposalResult = {
  readonly concept: Concept;
  readonly candidates: readonly RetrievalFacetCandidate[];
  readonly modelResponseId: string;
  readonly warnings: readonly string[];
};

export type TutorMove = "hint" | "socratic_question" | "worked_example" | "answer_reveal";
export type TutorEscalationState = "first_scaffold" | "answer_allowed";

export type LearningCopilotTutorStore = {
  readonly appendLearningEvent: (input: LearningEventInput) => unknown;
};

export type LearningCopilotTeachBackStore = {
  readonly listNormalizedSources: (studyContextId: string) => NormalizedSourceRecord[];
};

export type LearningCopilotTeachBackQuestionRequest = {
  readonly store: LearningCopilotTeachBackStore;
  readonly modelGateway: ModelGateway;
  readonly attempt: TeachBackAttempt;
  readonly learnerExplanation: string;
  readonly requestedAt: string;
  readonly model?: string;
  readonly timeoutMs?: number;
};

export type LearningCopilotTeachBackSummaryRequest = {
  readonly store: LearningCopilotTeachBackStore;
  readonly modelGateway: ModelGateway;
  readonly attempt: TeachBackAttempt;
  readonly requestedAt: string;
  readonly model?: string;
  readonly timeoutMs?: number;
};

export type LearningCopilotTeachBackQuestionResult = {
  readonly question: string;
  readonly answerWithheld: true;
  readonly fallback: boolean;
  readonly fallbackReason?: "model_unavailable" | "invalid_model_output" | "direct_answer_rejected";
  readonly modelResponseId?: string;
  readonly model?: string;
};

export type LearningCopilotTeachBackSummaryResult = Omit<TeachBackSummary, "id" | "createdAt">;

export type LearningCopilotTutorTurnRequest = {
  readonly store: LearningCopilotTutorStore;
  readonly modelGateway: ModelGateway;
  readonly activePromptContext: ActivePromptContext;
  readonly learnerRequest: string;
  readonly requestedAt: string;
  readonly escalationState?: TutorEscalationState;
  readonly model?: string;
};

export type LearningCopilotTutorTurnResult = {
  readonly move: TutorMove;
  readonly message: string;
  readonly studyContextId: string;
  readonly sessionId: string;
  readonly retrievalFacetId: string;
  readonly promptInstanceId: string;
  readonly modelResponseId: string;
};

type ParsedProposal = {
  readonly conceptLabel: string;
  readonly retrievalFacets: readonly {
    readonly expectedRecall: string;
    readonly sourceAnchorIds: readonly string[];
  }[];
};

type ParsedTutorTurn = {
  readonly move: TutorMove;
  readonly message: string;
};

export async function proposeLearningCopilotFromSource(
  input: LearningCopilotProposalRequest
): Promise<LearningCopilotProposalResult> {
  const studyContext = input.store.getStudyContext(input.studyContextId);
  const source = input.store.listNormalizedSources(input.studyContextId).find((candidate) => candidate.id === input.sourceId);

  if (!studyContext || !source) {
    throw new LearningCopilotProposalError([
      {
        field: !studyContext ? "studyContextId" : "sourceId",
        code: "not_found",
        message: !studyContext ? "Study Context does not exist" : "Source does not exist in Study Context"
      }
    ]);
  }

  assertSourceEligible(input.store.getAuthorityEligibility(input.sourceId), "sourceId");

  const response = await input.modelGateway.run({
    model: input.model ?? "local-learning-copilot-proposal",
    messages: [
      {
        role: "system",
        content:
          "Return JSON with conceptLabel and retrievalFacets. Each retrieval facet must include expectedRecall and sourceAnchorIds."
      },
      {
        role: "user",
        content: source.normalizedText
      }
    ],
    responseFormat: "json",
    toolCallPolicy: "none",
    metadata: {
      studyContextId: input.studyContextId,
      sourceId: input.sourceId
    }
  });
  const proposal = parseProposal(response.text);
  const normalizedSources = input.store.listNormalizedSources(input.studyContextId);

  validateProposal(proposal, normalizedSources, input.store);

  const concept = input.store.createConcept({
    studyContextId: input.studyContextId,
    seed: proposal.conceptLabel
  });
  const candidates = proposal.retrievalFacets.map((facet) =>
    input.store.proposeRetrievalFacet({
      conceptId: concept.id,
      expectedRecall: facet.expectedRecall,
      sourceAnchorIds: facet.sourceAnchorIds
    })
  );

  input.store.appendLearningEvent({
    type: "CopilotProposalRequested",
    category: "overlay",
    aggregateId: concept.id,
    studyContextId: input.studyContextId,
    payload: {
      modelResponseId: response.id,
      sourceId: input.sourceId,
      conceptId: concept.id,
      candidateIds: candidates.map((candidate) => candidate.id)
    }
  });

  return {
    concept,
    candidates,
    modelResponseId: response.id,
    warnings: []
  };
}

export async function generateTeachBackQuestion(
  input: LearningCopilotTeachBackQuestionRequest
): Promise<LearningCopilotTeachBackQuestionResult> {
  const learnerExplanation = typeof input.learnerExplanation === "string" ? input.learnerExplanation.trim() : "";

  if (learnerExplanation.length === 0) {
    throw new LearningCopilotTutorError([
      {
        field: "learnerExplanation",
        code: "required",
        message: "learnerExplanation is required"
      }
    ]);
  }

  try {
    const response = await generateTeachBackQuestionWithModelGateway(input.modelGateway, {
      model: input.model ?? "local-learning-copilot-teach-back-question",
      attemptId: input.attempt.id,
      retrievalFacetId: input.attempt.retrievalFacetId,
      answerKey: toModelGatewayJsonObject(input.attempt.answerKey, "Answer Key"),
      learnerExplanation,
      turnHistory: input.attempt.turns.map((turn) => ({
        role: turn.role,
        kind: turn.kind,
        text: turn.text
      })),
      sourceContext: buildTeachBackSourceContext(input.store, input.attempt),
      timeoutMs: input.timeoutMs ?? 20_000,
      metadata: {
        studyContextId: input.attempt.studyContextId,
        attemptId: input.attempt.id,
        retrievalFacetId: input.attempt.retrievalFacetId,
        requestedAt: input.requestedAt
      }
    });
    const question = normalizeTeachBackQuestion(response.value.question, input.attempt.answerKey);

    return {
      question,
      answerWithheld: true,
      fallback: false,
      modelResponseId: response.id,
      model: response.model
    };
  } catch (error) {
    if (error instanceof ModelGatewayError) {
      return safeTeachBackFallback(error.code === "structured_output_invalid" ? "invalid_model_output" : "model_unavailable");
    }

    if (error instanceof LearningCopilotTutorError) {
      return safeTeachBackFallback("direct_answer_rejected");
    }

    return safeTeachBackFallback("model_unavailable");
  }
}

export async function generateTeachBackSummary(
  input: LearningCopilotTeachBackSummaryRequest
): Promise<LearningCopilotTeachBackSummaryResult> {
  normalizeDate(input.requestedAt, "requestedAt");

  if (input.attempt.turns.filter((turn) => turn.role === "learner").length === 0) {
    throw new LearningCopilotTutorError([
      {
        field: "attemptId",
        code: "insufficient_effort",
        message: "Teach-back summary requires learner effort first"
      }
    ]);
  }

  try {
    const response = await generateTeachBackSummaryWithModelGateway(input.modelGateway, {
      model: input.model ?? "local-learning-copilot-teach-back-summary",
      attemptId: input.attempt.id,
      retrievalFacetId: input.attempt.retrievalFacetId,
      answerKey: toModelGatewayJsonObject(input.attempt.answerKey, "Answer Key"),
      turnHistory: input.attempt.turns.map((turn) => ({
        role: turn.role,
        kind: turn.kind,
        text: turn.text
      })),
      sourceContext: buildTeachBackSourceContext(input.store, input.attempt),
      timeoutMs: input.timeoutMs ?? 20_000,
      metadata: {
        studyContextId: input.attempt.studyContextId,
        attemptId: input.attempt.id,
        retrievalFacetId: input.attempt.retrievalFacetId,
        requestedAt: input.requestedAt
      }
    });

    return validateTeachBackSummary({
      explainedWell: response.value.explainedWell,
      missingPieces: response.value.missingPieces,
      misconceptionTags: response.value.misconceptionTags,
      sourceAnchorIds: response.value.sourceAnchorIds,
      ...(response.value.suggestedMemoryOutcome ? { suggestedMemoryOutcome: response.value.suggestedMemoryOutcome } : {}),
      summaryText: response.value.summaryText,
      model: {
        responseId: response.id,
        model: response.model
      }
    }, input.attempt);
  } catch (error) {
    if (error instanceof LearningCopilotTutorError) throw error;
    if (error instanceof ModelGatewayError) {
      throw new LearningCopilotTutorError([
        {
          field: "modelResponse",
          code: error.code === "model_unavailable" ? "model_unavailable" : "invalid_teach_back_summary",
          message: error.message
        }
      ]);
    }
    throw error;
  }
}

export async function nextTutorTurn(input: LearningCopilotTutorTurnRequest): Promise<LearningCopilotTutorTurnResult> {
  const requestedAt = normalizeDate(input.requestedAt, "requestedAt");
  const learnerRequest = typeof input.learnerRequest === "string" ? input.learnerRequest.trim() : "";

  if (learnerRequest.length === 0) {
    throw new LearningCopilotTutorError([
      {
        field: "learnerRequest",
        code: "required",
        message: "learnerRequest is required"
      }
    ]);
  }

  const response = await input.modelGateway.run({
    model: input.model ?? "local-learning-copilot-tutor",
    messages: [
      {
        role: "system",
        content:
          "Return JSON with move and message. During active retrieval practice, scaffold before revealing answers."
      },
      {
        role: "user",
        content: JSON.stringify({
          learnerRequest,
          expectedRecall: input.activePromptContext.expectedRecall,
          promptText: input.activePromptContext.promptInstance.promptText
        })
      }
    ],
    responseFormat: "json",
    toolCallPolicy: "none",
    metadata: {
      studyContextId: input.activePromptContext.studyContextId,
      sessionId: input.activePromptContext.sessionId,
      retrievalFacetId: input.activePromptContext.retrievalFacetId,
      promptInstanceId: input.activePromptContext.promptInstance.id
    }
  });
  const turn = parseTutorTurn(response.text);
  const escalationState = input.escalationState ?? "first_scaffold";

  if (escalationState === "first_scaffold" && turn.move !== "hint" && turn.move !== "socratic_question") {
    throw new LearningCopilotTutorError([
      {
        field: "move",
        code: "direct_answer_not_allowed_first",
        message: "Direct answers and worked examples are not allowed as the first active-retrieval tutor move"
      }
    ]);
  }

  input.store.appendLearningEvent({
    type: "EfficacyEvidenceRecorded",
    category: "efficacy",
    aggregateId: input.activePromptContext.promptInstance.id,
    studyContextId: input.activePromptContext.studyContextId,
    payload: {
      move: turn.move,
      message: turn.message,
      sessionId: input.activePromptContext.sessionId,
      promptInstanceId: input.activePromptContext.promptInstance.id,
      retrievalFacetId: input.activePromptContext.retrievalFacetId,
      modelResponseId: response.id,
      escalationState
    },
    occurredAt: requestedAt
  });

  return {
    move: turn.move,
    message: turn.message,
    studyContextId: input.activePromptContext.studyContextId,
    sessionId: input.activePromptContext.sessionId,
    retrievalFacetId: input.activePromptContext.retrievalFacetId,
    promptInstanceId: input.activePromptContext.promptInstance.id,
    modelResponseId: response.id
  };
}

function buildTeachBackSourceContext(
  store: LearningCopilotTeachBackStore,
  attempt: TeachBackAttempt
): readonly ModelGatewayTeachBackSourceContext[] {
  const allowedSourceIds = new Set([
    ...attempt.sourceAnchorIds,
    ...(attempt.answerKey.sourceAnchorIds ?? []),
    ...(attempt.answerKey.sourceQuotes ?? []).map((quote) => quote.sourceId)
  ]);

  if (allowedSourceIds.size === 0) return [];

  return store.listNormalizedSources(attempt.studyContextId)
    .filter((source) => allowedSourceIds.has(source.id))
    .map((source) => ({
      sourceId: source.id,
      ...(source.title ? { title: source.title } : {}),
      text: source.normalizedText.slice(0, 4_000)
    }));
}

function toModelGatewayJsonObject(value: AnswerKey, label: string): ModelGatewayJsonObject {
  try {
    const serialized = JSON.parse(JSON.stringify(value)) as unknown;
    if (!serialized || typeof serialized !== "object" || Array.isArray(serialized)) {
      throw new Error(`${label} must serialize to a JSON object`);
    }

    return serialized as ModelGatewayJsonObject;
  } catch (error) {
    throw new ModelGatewayError(
      "structured_output_invalid",
      `${label} is not serializable for Model Gateway use: ${error instanceof Error ? error.message : "unknown serialization error"}`
    );
  }
}

function validateTeachBackSummary(
  value: LearningCopilotTeachBackSummaryResult,
  attempt: TeachBackAttempt
): LearningCopilotTeachBackSummaryResult {
  const explainedWell = normalizeStringList(value.explainedWell);
  const missingPieces = normalizeStringList(value.missingPieces);
  const misconceptionTags = normalizeStringList(value.misconceptionTags).map((tag) => tag.toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-|-$/g, ""));
  const allowedSourceAnchors = new Set([
    ...attempt.sourceAnchorIds,
    ...(attempt.answerKey.sourceAnchorIds ?? []),
    ...(attempt.answerKey.sourceQuotes ?? []).map((quote) => quote.sourceId)
  ]);
  const sourceAnchorIds = normalizeStringList(value.sourceAnchorIds);
  const summaryText = typeof value.summaryText === "string" ? value.summaryText.trim() : "";

  if (explainedWell.length === 0) {
    throw new LearningCopilotTutorError([
      {
        field: "explainedWell",
        code: "required",
        message: "Teach-back summary must state what the learner explained well"
      }
    ]);
  }

  if (!summaryText) {
    throw new LearningCopilotTutorError([
      {
        field: "summaryText",
        code: "required",
        message: "Teach-back summary text is required"
      }
    ]);
  }

  if (sourceAnchorIds.some((sourceAnchorId) => !allowedSourceAnchors.has(sourceAnchorId))) {
    throw new LearningCopilotTutorError([
      {
        field: "sourceAnchorIds",
        code: "ungrounded_source_anchor",
        message: "Teach-back summary source anchors must belong to the attempt context"
      }
    ]);
  }

  return {
    explainedWell,
    missingPieces,
    misconceptionTags: misconceptionTags.filter((tag) => tag.length > 0),
    sourceAnchorIds,
    ...(value.suggestedMemoryOutcome ? { suggestedMemoryOutcome: value.suggestedMemoryOutcome } : {}),
    summaryText,
    model: value.model
  };
}

function normalizeStringList(value: readonly string[] | undefined): readonly string[] {
  return Array.isArray(value)
    ? [...new Set(value.map((item) => item.trim()).filter((item) => item.length > 0))]
    : [];
}

function normalizeTeachBackQuestion(question: string, answerKey: AnswerKey): string {
  const trimmed = question.trim();

  if (!trimmed || !trimmed.includes("?")) {
    throw new ModelGatewayError("structured_output_invalid", "Teach-back model output must ask a candid question");
  }

  const normalizedQuestion = normalizeForAnswerRevealCheck(trimmed);
  const answerFragments = [answerKey.expected, ...(answerKey.acceptedVariants ?? [])]
    .map(normalizeForAnswerRevealCheck)
    .filter((fragment) => fragment.length >= 12);

  if (answerFragments.some((fragment) => normalizedQuestion.includes(fragment))) {
    throw new LearningCopilotTutorError([
      {
        field: "question",
        code: "direct_answer_not_allowed",
        message: "Teach-back questions must not reveal the Answer Key"
      }
    ]);
  }

  return trimmed;
}

function normalizeForAnswerRevealCheck(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function safeTeachBackFallback(
  fallbackReason: NonNullable<LearningCopilotTeachBackQuestionResult["fallbackReason"]>
): LearningCopilotTeachBackQuestionResult {
  return {
    question: "Can you give a concrete example and explain why your explanation would still work there?",
    answerWithheld: true,
    fallback: true,
    fallbackReason
  };
}

function parseProposal(text: string): ParsedProposal {
  let value: unknown;

  try {
    value = JSON.parse(text);
  } catch {
    throw new LearningCopilotProposalError([
      {
        field: "modelResponse",
        code: "invalid_json",
        message: "Model response must be valid JSON"
      }
    ]);
  }

  if (!isRecord(value)) {
    throw invalidSchema("modelResponse", "Model response must be an object");
  }

  const conceptLabel = typeof value.conceptLabel === "string" ? value.conceptLabel.trim() : "";

  if (conceptLabel.length === 0) {
    throw invalidSchema("conceptLabel", "conceptLabel is required");
  }

  if (!Array.isArray(value.retrievalFacets) || value.retrievalFacets.length === 0) {
    throw invalidSchema("retrievalFacets", "retrievalFacets must be a non-empty array");
  }

  return {
    conceptLabel,
    retrievalFacets: value.retrievalFacets.map((facet, index) => parseFacet(facet, index))
  };
}

function parseFacet(value: unknown, index: number): ParsedProposal["retrievalFacets"][number] {
  if (!isRecord(value)) {
    throw invalidSchema(`retrievalFacets[${index}]`, "Retrieval Facet proposal must be an object");
  }

  const expectedRecall = typeof value.expectedRecall === "string" ? value.expectedRecall.trim() : "";

  if (expectedRecall.length === 0) {
    throw invalidSchema(`retrievalFacets[${index}].expectedRecall`, "expectedRecall is required");
  }

  if (!Array.isArray(value.sourceAnchorIds) || value.sourceAnchorIds.length === 0) {
    throw invalidSchema(`retrievalFacets[${index}].sourceAnchorIds`, "sourceAnchorIds must be a non-empty array");
  }

  const sourceAnchorIds = value.sourceAnchorIds.map((sourceAnchor, anchorIndex) => {
    if (typeof sourceAnchor !== "string" || sourceAnchor.trim().length === 0) {
      throw invalidSchema(
        `retrievalFacets[${index}].sourceAnchorIds[${anchorIndex}]`,
        "sourceAnchorIds must contain non-empty strings"
      );
    }

    return sourceAnchor;
  });

  return {
    expectedRecall,
    sourceAnchorIds
  };
}

function validateProposal(
  proposal: ParsedProposal,
  normalizedSources: readonly NormalizedSourceRecord[],
  store: LearningCopilotProposalStore
) {
  const sourceIds = new Set(normalizedSources.map((source) => source.id));

  proposal.retrievalFacets.forEach((facet, index) => {
    facet.sourceAnchorIds.forEach((sourceAnchorId, anchorIndex) => {
      if (!sourceIds.has(sourceAnchorId)) {
        throw invalidSchema(
          `retrievalFacets[${index}].sourceAnchorIds[${anchorIndex}]`,
          "source anchor must belong to the Study Context"
        );
      }

      assertSourceEligible(
        store.getAuthorityEligibility(sourceAnchorId),
        `retrievalFacets[${index}].sourceAnchorIds[${anchorIndex}]`
      );
    });
  });
}

function parseTutorTurn(text: string): ParsedTutorTurn {
  let value: unknown;

  try {
    value = JSON.parse(text);
  } catch {
    throw new LearningCopilotTutorError([
      {
        field: "modelResponse",
        code: "invalid_json",
        message: "Tutor model response must be valid JSON"
      }
    ]);
  }

  if (!isRecord(value)) {
    throw invalidTutorSchema("modelResponse", "Tutor model response must be an object");
  }

  if (!isTutorMove(value.move)) {
    throw invalidTutorSchema("move", "Tutor move is unsupported");
  }

  const message = typeof value.message === "string" ? value.message.trim() : "";

  if (message.length === 0) {
    throw invalidTutorSchema("message", "Tutor message is required");
  }

  return {
    move: value.move,
    message
  };
}

function isTutorMove(value: unknown): value is TutorMove {
  return (
    value === "hint" ||
    value === "socratic_question" ||
    value === "worked_example" ||
    value === "answer_reveal"
  );
}

function assertSourceEligible(eligibility: SourceAuthorityEligibility, field: string) {
  if (!eligibility.eligible) {
    throw new LearningCopilotProposalError([
      {
        field,
        code: "source_not_authority",
        message: "Source is not eligible to ground Learning Copilot proposals"
      }
    ]);
  }
}

function invalidSchema(field: string, message: string): never {
  throw new LearningCopilotProposalError([
    {
      field,
      code: "invalid_model_output",
      message
    }
  ]);
}

function invalidTutorSchema(field: string, message: string): never {
  throw new LearningCopilotTutorError([
    {
      field,
      code: "invalid_model_output",
      message
    }
  ]);
}

function normalizeDate(value: unknown, field: string): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new LearningCopilotTutorError([
      {
        field,
        code: "required",
        message: `${field} is required`
      }
    ]);
  }

  if (Number.isNaN(new Date(value).getTime())) {
    throw new LearningCopilotTutorError([
      {
        field,
        code: "invalid",
        message: `${field} must be a valid date`
      }
    ]);
  }

  return new Date(value).toISOString();
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
