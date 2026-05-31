import {
  ToolRegistryError,
  createToolRegistry,
  type ToolDefinition,
  type ToolExecutionContext,
  type ToolRegistry
} from "@synapse/domain/tool-registry";
import type {
  GetStudyContextStatisticsInput,
  NormalizedSourceRecord,
  RetrievalFacet,
  SourceAuthorityEligibility,
  SourceClassification,
  StudyContext,
  StudyContextStatistics
} from "@synapse/domain";
import type { AgentRuntimeJsonObject } from "@synapse/domain/agent-runtime";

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
};

export function createStudyMemoryReadToolRegistry(store: StudyMemoryReadToolStore): ToolRegistry {
  return createToolRegistry([
    createStudyContextReadTool(store),
    createSourceContextReadTool(store),
    createRetrievalFacetsReadTool(store),
    createStatisticsReadTool(store)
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

function requireStudyContextId(scope: ToolExecutionContext["scope"]): string {
  if (typeof scope.studyContextId !== "string" || scope.studyContextId.trim().length === 0) {
    throw new ToolRegistryError("invalid_scope", "Tool execution requires a Study Context scope");
  }

  return scope.studyContextId;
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
