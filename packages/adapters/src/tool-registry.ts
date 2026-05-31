import {
  ToolRegistryError,
  createToolRegistry,
  type ToolDefinition,
  type ToolApproval,
  type ToolExecutionContext,
  type ToolRegistry
} from "@synapse/domain/tool-registry";
import type {
  GetStudyContextStatisticsInput,
  NormalizedSourceRecord,
  RetrievalFacet,
  RetrievalFacetCandidate,
  QuerySemanticMemoryIndexInput,
  SemanticMemoryIndexQueryResult,
  SemanticMemoryRecordKind,
  SourceAuthorityEligibility,
  SourceClassification,
  Concept,
  StudyContext,
  StudyContextStatistics
} from "@synapse/domain";
import type { AgentRuntimeJsonObject } from "@synapse/domain/agent-runtime";
import type { StudyMemoryQueryInput, StudyMemoryQueryResult } from "./study-memory-retrieval.ts";

export { ToolRegistryError } from "@synapse/domain/tool-registry";
export type {
  ToolDefinition,
  ToolExecutionRequest,
  ToolExecutionResult,
  ToolExecutionScope,
  ToolMutationClass,
  ToolRegistry,
  ToolSummary
} from "@synapse/domain/tool-registry";

export type StudyMemoryReadToolStore = {
  readonly getStudyContext: (id: string) => StudyContext | undefined;
  readonly listNormalizedSources: (studyContextId: string) => NormalizedSourceRecord[];
  readonly getSourceClassification: (sourceId: string) => SourceClassification;
  readonly getAuthorityEligibility: (sourceId: string) => SourceAuthorityEligibility;
  readonly listScheduledRetrievalFacets: (studyContextId: string) => RetrievalFacet[];
  readonly getStudyContextStatistics: (input: GetStudyContextStatisticsInput) => StudyContextStatistics;
  readonly querySemanticMemoryIndex: (input: QuerySemanticMemoryIndexInput) => SemanticMemoryIndexQueryResult;
  readonly queryStudyMemory?: (input: StudyMemoryQueryInput) => StudyMemoryQueryResult;
};

export type StudyActionProposalToolStore = StudyMemoryReadToolStore & {
  readonly createConcept: (input: { readonly studyContextId: string; readonly seed: string }) => Concept;
  readonly proposeRetrievalFacet: (input: {
    readonly conceptId: string;
    readonly expectedRecall: string;
    readonly sourceAnchorIds: readonly string[];
  }) => RetrievalFacetCandidate;
};

export type StudyCommitToolStore = StudyActionProposalToolStore & {
  readonly listConcepts: (studyContextId: string) => Concept[];
  readonly listFacetCandidates: (conceptId: string) => RetrievalFacetCandidate[];
  readonly ratifyRetrievalFacet: (input: {
    readonly candidateId: string;
    readonly ratifiedAt: string;
  }) => RetrievalFacet;
};

export function createStudyMemoryReadToolRegistry(store: StudyMemoryReadToolStore): ToolRegistry {
  return createToolRegistry([
    createStudyContextReadTool(store),
    createSourceContextReadTool(store),
    createRetrievalFacetsReadTool(store),
    createSemanticMemoryQueryTool(store),
    createStatisticsReadTool(store)
  ]);
}

export function createStudyActionProposalToolRegistry(store: StudyActionProposalToolStore): ToolRegistry {
  return createToolRegistry([
    createStudyContextReadTool(store),
    createSourceContextReadTool(store),
    createRetrievalFacetsReadTool(store),
    createSemanticMemoryQueryTool(store),
    createStatisticsReadTool(store),
    createRetrievalFacetProposalTool(store)
  ]);
}

export function createStudyCommitToolRegistry(store: StudyCommitToolStore): ToolRegistry {
  return createToolRegistry([
    createStudyContextReadTool(store),
    createSourceContextReadTool(store),
    createRetrievalFacetsReadTool(store),
    createSemanticMemoryQueryTool(store),
    createStatisticsReadTool(store),
    createRetrievalFacetProposalTool(store),
    createRetrievalFacetRatificationCommitTool(store)
  ]);
}

function createStudyContextReadTool(store: StudyMemoryReadToolStore): ToolDefinition {
  return {
    name: "studyContext.read",
    description: "Read the active Study Context identity, mode, and Study language.",
    mutationClass: "read",
    execute({ scope }) {
      const studyContextId = requireStudyContextId(scope);
      const studyContext = store.getStudyContext(studyContextId);

      return {
        studyContext: studyContext
          ? {
              id: studyContext.id,
              name: studyContext.name,
              mode: studyContext.mode,
              studyLanguage: studyContext.studyLanguage,
              createdAt: studyContext.createdAt,
              updatedAt: studyContext.updatedAt
            }
          : null
      };
    }
  };
}

function createSourceContextReadTool(store: StudyMemoryReadToolStore): ToolDefinition {
  return {
    name: "sourceContext.read",
    description: "Read normalized source and Provenance Ledger context for the active Study Context.",
    mutationClass: "read",
    execute({ scope }) {
      const studyContextId = requireStudyContextId(scope);

      return {
        sources: store.listNormalizedSources(studyContextId).map((source) => {
          const classification = store.getSourceClassification(source.id);
          const eligibility = store.getAuthorityEligibility(source.id);

          return mapSourceContext(source, classification, eligibility);
        })
      };
    }
  };
}

function createRetrievalFacetsReadTool(store: StudyMemoryReadToolStore): ToolDefinition {
  return {
    name: "retrievalFacets.read",
    description: "Read scheduled Retrieval Facets for the active Study Context.",
    mutationClass: "read",
    execute({ scope }) {
      const studyContextId = requireStudyContextId(scope);

      return {
        retrievalFacets: store.listScheduledRetrievalFacets(studyContextId).map((facet) => ({
          id: facet.id,
          candidateId: facet.candidateId,
          conceptId: facet.conceptId,
          studyContextId: facet.studyContextId,
          expectedRecall: facet.expectedRecall,
          answerKey: facet.answerKey as unknown as AgentRuntimeJsonObject,
          promptFormatPolicy: facet.promptFormatPolicy as unknown as AgentRuntimeJsonObject,
          sourceAnchorIds: [...facet.sourceAnchorIds],
          schedulerState: facet.schedulerState as unknown as AgentRuntimeJsonObject,
          ratifiedAt: facet.ratifiedAt
        }))
      };
    }
  };
}

function createStatisticsReadTool(store: StudyMemoryReadToolStore): ToolDefinition {
  return {
    name: "statistics.read",
    description: "Read Statistics projection values for the active Study Context.",
    mutationClass: "read",
    execute(context) {
      const studyContextId = requireStudyContextId(context.scope);
      const now = readNow(context);

      return {
        statistics: store.getStudyContextStatistics({
          studyContextId,
          now,
          windowStart: readOptionalString(context.arguments.windowStart),
          windowEnd: readOptionalString(context.arguments.windowEnd)
        }) as unknown as AgentRuntimeJsonObject
      };
    }
  };
}

function createSemanticMemoryQueryTool(store: StudyMemoryReadToolStore): ToolDefinition {
  return {
    name: "semanticMemory.query",
    description: "Read related source, answer, learner response, and feedback evidence from the rebuildable Semantic Memory Index.",
    mutationClass: "read",
    execute(context) {
      const studyContextId = requireStudyContextId(context.scope);

      if (store.queryStudyMemory) {
        const studyMemory = store.queryStudyMemory({
          studyContextId,
          query: requireStringArgument(context.arguments.query, "query", "semanticMemory.query"),
          filters: readSemanticMemoryFilters(context.arguments.filters),
          limit: readOptionalNumber(context.arguments.limit)
        });

        return {
          semanticMemory: {
            ...studyMemory,
            results: studyMemory.evidence.map((item) => ({
              record: item.record,
              score: item.score,
              matchedTerms: item.matchedSignals
            }))
          }
        };
      }

      return {
        semanticMemory: store.querySemanticMemoryIndex({
          studyContextId,
          query: requireStringArgument(context.arguments.query, "query", "semanticMemory.query"),
          filters: readSemanticMemoryFilters(context.arguments.filters),
          limit: readOptionalNumber(context.arguments.limit)
        }) as unknown as AgentRuntimeJsonObject
      };
    }
  };
}

function createRetrievalFacetProposalTool(store: StudyActionProposalToolStore): ToolDefinition {
  return {
    name: "retrievalFacet.propose",
    description: "Create a candidate Retrieval Facet draft that still requires Ratification.",
    mutationClass: "proposal",
    execute(context) {
      const studyContextId = requireStudyContextId(context.scope);
      const conceptSeed = requireStringArgument(context.arguments.conceptSeed, "conceptSeed", "retrievalFacet.propose");
      const expectedRecall = requireStringArgument(
        context.arguments.expectedRecall,
        "expectedRecall",
        "retrievalFacet.propose"
      );
      const sourceAnchorIds = requireStringArrayArgument(
        context.arguments.sourceAnchorIds,
        "sourceAnchorIds",
        "retrievalFacet.propose"
      );

      assertAuthorityEligibleSourceAnchors({
        store,
        studyContextId,
        sourceAnchorIds,
        toolName: "retrievalFacet.propose"
      });

      const concept = store.createConcept({
        studyContextId,
        seed: conceptSeed
      });
      const candidate = store.proposeRetrievalFacet({
        conceptId: concept.id,
        expectedRecall,
        sourceAnchorIds
      });

      return {
        proposal: {
          concept: mapConcept(concept),
          candidate: mapCandidate(candidate),
          requiresRatification: true,
          scheduled: false
        }
      };
    }
  };
}

function createRetrievalFacetRatificationCommitTool(store: StudyCommitToolStore): ToolDefinition {
  return {
    name: "retrievalFacet.ratify",
    description: "Ratify a candidate Retrieval Facet into a scheduled Retrieval Facet after learner approval.",
    mutationClass: "commit",
    execute(context) {
      const studyContextId = requireStudyContextId(context.scope);
      const approval = requireLearnerApproval(context, "retrievalFacet.ratify");
      const candidateId = requireStringArgument(context.arguments.candidateId, "candidateId", "retrievalFacet.ratify");
      const ratifiedAt = requireStringArgument(context.arguments.ratifiedAt, "ratifiedAt", "retrievalFacet.ratify");

      assertCandidateInScope({
        store,
        studyContextId,
        candidateId,
        toolName: "retrievalFacet.ratify"
      });

      const retrievalFacet = store.ratifyRetrievalFacet({
        candidateId,
        ratifiedAt
      });

      return {
        commit: {
          retrievalFacet: mapRetrievalFacet(retrievalFacet),
          approval: mapApproval(approval)
        }
      };
    }
  };
}

function requireStudyContextId(scope: ToolExecutionContext["scope"]): string {
  if (typeof scope.studyContextId !== "string" || scope.studyContextId.trim().length === 0) {
    throw new ToolRegistryError("invalid_scope", "Tool execution requires a Study Context scope");
  }

  return scope.studyContextId;
}

function requireLearnerApproval(context: ToolExecutionContext, toolName: string): ToolApproval {
  const approval = context.approval;

  if (!approval) {
    throw new ToolRegistryError("approval_required", `${toolName} requires request-level learner approval`, toolName);
  }

  if (!approval.approved) {
    throw new ToolRegistryError("approval_rejected", `${toolName} approval was rejected`, toolName);
  }

  if (approval.approvedBy !== "learner" || approval.toolName !== toolName) {
    throw new ToolRegistryError("approval_required", `${toolName} approval does not match the Commit tool`, toolName);
  }

  return approval;
}

function requireStringArgument(value: unknown, field: string, toolName: string): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new ToolRegistryError("invalid_tool", `${toolName} requires ${field}`, toolName);
  }

  return value.trim();
}

function requireStringArrayArgument(value: unknown, field: string, toolName: string): readonly string[] {
  if (
    !Array.isArray(value) ||
    value.length === 0 ||
    value.some((item) => typeof item !== "string" || item.trim().length === 0)
  ) {
    throw new ToolRegistryError("invalid_tool", `${toolName} requires non-empty ${field}`, toolName);
  }

  return value.map((item) => item.trim());
}

function assertAuthorityEligibleSourceAnchors({
  store,
  studyContextId,
  sourceAnchorIds,
  toolName
}: {
  readonly store: StudyActionProposalToolStore;
  readonly studyContextId: string;
  readonly sourceAnchorIds: readonly string[];
  readonly toolName: string;
}) {
  const sources = new Set(store.listNormalizedSources(studyContextId).map((source) => source.id));

  for (const sourceId of sourceAnchorIds) {
    if (!sources.has(sourceId)) {
      throw new ToolRegistryError("invalid_tool", `${toolName} source anchor is outside the Study Context`, toolName);
    }

    const eligibility = store.getAuthorityEligibility(sourceId);

    if (!eligibility.eligible) {
      throw new ToolRegistryError(
        "invalid_tool",
        `${toolName} requires authority-eligible source anchors`,
        toolName
      );
    }
  }
}

function assertCandidateInScope({
  store,
  studyContextId,
  candidateId,
  toolName
}: {
  readonly store: StudyCommitToolStore;
  readonly studyContextId: string;
  readonly candidateId: string;
  readonly toolName: string;
}) {
  const candidate = store
    .listConcepts(studyContextId)
    .flatMap((concept) => store.listFacetCandidates(concept.id))
    .find((item) => item.id === candidateId);

  if (!candidate) {
    throw new ToolRegistryError("invalid_tool", `${toolName} candidate is outside the Study Context`, toolName);
  }

  if (candidate.status !== "candidate") {
    throw new ToolRegistryError("invalid_tool", `${toolName} candidate is already ratified`, toolName);
  }
}

function readSemanticMemoryFilters(value: unknown): QuerySemanticMemoryIndexInput["filters"] | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;

  const record = value as Record<string, unknown>;

  return {
    kinds: readOptionalStringArray(record.kinds) as readonly SemanticMemoryRecordKind[] | undefined,
    sourceAnchorIds: readOptionalStringArray(record.sourceAnchorIds),
    retrievalFacetId: readOptionalString(record.retrievalFacetId)
  };
}

function readOptionalStringArray(value: unknown): readonly string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const strings = value.filter((item): item is string => typeof item === "string" && item.trim().length > 0);
  return strings.length > 0 ? strings.map((item) => item.trim()) : undefined;
}

function readOptionalNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : undefined;
}

function readNow(context: ToolExecutionContext): string {
  const argumentNow = readOptionalString(context.arguments.now);
  const scopeNow = context.scope.now;
  const now = argumentNow ?? scopeNow;

  if (!now) {
    throw new ToolRegistryError("invalid_scope", "statistics.read requires scope.now or arguments.now", "statistics.read");
  }

  return now;
}

function mapConcept(concept: Concept): AgentRuntimeJsonObject {
  return {
    id: concept.id,
    studyContextId: concept.studyContextId,
    label: concept.label,
    createdAt: concept.createdAt
  };
}

function mapCandidate(candidate: RetrievalFacetCandidate): AgentRuntimeJsonObject {
  return {
    id: candidate.id,
    conceptId: candidate.conceptId,
    studyContextId: candidate.studyContextId,
    expectedRecall: candidate.expectedRecall,
    answerKey: (candidate.answerKey ?? null) as AgentRuntimeJsonObject | null,
    promptFormatPolicy: candidate.promptFormatPolicy as unknown as AgentRuntimeJsonObject,
    sourceAnchorIds: [...candidate.sourceAnchorIds],
    status: candidate.status,
    createdAt: candidate.createdAt
  };
}

function mapRetrievalFacet(facet: RetrievalFacet): AgentRuntimeJsonObject {
  return {
    id: facet.id,
    candidateId: facet.candidateId,
    conceptId: facet.conceptId,
    studyContextId: facet.studyContextId,
    expectedRecall: facet.expectedRecall,
    answerKey: facet.answerKey as unknown as AgentRuntimeJsonObject,
    promptFormatPolicy: facet.promptFormatPolicy as unknown as AgentRuntimeJsonObject,
    sourceAnchorIds: [...facet.sourceAnchorIds],
    schedulerState: facet.schedulerState as unknown as AgentRuntimeJsonObject,
    ratifiedAt: facet.ratifiedAt
  };
}

function mapApproval(approval: ToolApproval): AgentRuntimeJsonObject {
  return {
    approvalRequestId: approval.approvalRequestId,
    approved: approval.approved,
    approvedBy: approval.approvedBy,
    approvedAt: approval.approvedAt,
    toolName: approval.toolName
  };
}

function readOptionalString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim().length > 0 ? value : undefined;
}

function mapSourceContext(
  source: NormalizedSourceRecord,
  classification: SourceClassification,
  eligibility: SourceAuthorityEligibility
): AgentRuntimeJsonObject {
  return {
    sourceId: source.id,
    title: source.title ?? null,
    contentType: source.contentType,
    characterCount: source.characterCount,
    classification: classification.classification,
    classificationDefaulted: classification.defaulted,
    authorityEligible: eligibility.eligible,
    authorityReason: eligibility.reason ?? null
  };
}
