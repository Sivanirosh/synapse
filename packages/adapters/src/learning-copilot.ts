import type {
  ActivePromptContext,
  Concept,
  LearningEventInput,
  NormalizedSourceRecord,
  RetrievalFacet,
  RetrievalFacetCandidate,
  SourceAuthorityEligibility,
  StudyContext
} from "@synapse/domain";
import type { ModelGateway } from "@synapse/domain/model-gateway";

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
