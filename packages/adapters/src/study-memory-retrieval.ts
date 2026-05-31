import type {
  QuerySemanticMemoryIndexInput,
  SemanticMemoryIndexQueryResult,
  SemanticMemoryIndexStatus,
  RebuildSemanticMemoryIndexInput,
  SemanticMemoryRecordKind
} from "@synapse/domain";

export type StudyMemoryRetrievalEvidence = {
  readonly rank: number;
  readonly score: number;
  readonly kind: SemanticMemoryRecordKind;
  readonly ownerId: string;
  readonly text: string;
  readonly sourceAnchorIds: readonly string[];
  readonly matchedSignals: readonly string[];
  readonly freshness: "fresh" | "stale" | "rebuilt";
  readonly record: SemanticMemoryIndexQueryResult["results"][number]["record"];
};

export type StudyMemoryRetrievalStatus = {
  readonly studyContextId: string;
  readonly status: SemanticMemoryIndexStatus["status"];
  readonly adapter: "lexical-semantic-memory-index";
  readonly vectorAdapter: "unsupported";
  readonly indexVersion: SemanticMemoryIndexStatus["version"];
  readonly recordCount: number;
  readonly lastSequence: number;
  readonly rebuiltAt?: string;
  readonly freshness: "fresh" | "stale" | "missing" | "error" | "rebuilt";
  readonly errorCode?: SemanticMemoryIndexStatus["errorCode"];
  readonly errorMessage?: string;
};

export type StudyMemoryQueryInput = Omit<QuerySemanticMemoryIndexInput, "filters"> & {
  readonly filters?: QuerySemanticMemoryIndexInput["filters"] & {
    readonly minimumScore?: number;
  };
};

export type StudyMemoryQueryResult = {
  readonly status: StudyMemoryRetrievalStatus;
  readonly evidence: readonly StudyMemoryRetrievalEvidence[];
};

export type StudyMemoryRetrievalStore = {
  readonly rebuildSemanticMemoryIndex: (input: RebuildSemanticMemoryIndexInput) => SemanticMemoryIndexStatus;
  readonly querySemanticMemoryIndex: (input: QuerySemanticMemoryIndexInput) => SemanticMemoryIndexQueryResult;
  readonly getSemanticIndexStatus: (studyContextId: string) => SemanticMemoryIndexStatus;
};

export type StudyMemoryRetrievalModule = {
  readonly rebuildStudyMemoryRetrievalIndex: (input: RebuildSemanticMemoryIndexInput) => StudyMemoryRetrievalStatus;
  readonly queryStudyMemory: (input: StudyMemoryQueryInput) => StudyMemoryQueryResult;
  readonly getStudyMemoryRetrievalStatus: (studyContextId: string) => StudyMemoryRetrievalStatus;
};

export function createStudyMemoryRetrievalModule(store: StudyMemoryRetrievalStore): StudyMemoryRetrievalModule {
  return {
    rebuildStudyMemoryRetrievalIndex(input) {
      return toStudyMemoryRetrievalStatus(store.rebuildSemanticMemoryIndex(input), "rebuilt");
    },
    queryStudyMemory(input) {
      const semantic = store.querySemanticMemoryIndex({
        studyContextId: input.studyContextId,
        query: input.query,
        filters: input.filters
          ? {
              kinds: input.filters.kinds,
              sourceAnchorIds: input.filters.sourceAnchorIds,
              retrievalFacetId: input.filters.retrievalFacetId
            }
          : undefined,
        limit: input.limit
      });
      const minimumScore = input.filters?.minimumScore ?? 0;

      return {
        status: toStudyMemoryRetrievalStatus(semantic.status),
        evidence: semantic.results
          .filter((result) => result.score >= minimumScore)
          .map((result, index) => ({
            rank: index + 1,
            score: result.score,
            kind: result.record.kind,
            ownerId: result.record.ownerId,
            text: result.record.text,
            sourceAnchorIds: result.record.sourceAnchorIds,
            matchedSignals: result.matchedTerms,
            freshness: semantic.status.status === "stale" ? "stale" : "fresh",
            record: result.record
          }))
      };
    },
    getStudyMemoryRetrievalStatus(studyContextId) {
      return toStudyMemoryRetrievalStatus(store.getSemanticIndexStatus(studyContextId));
    }
  };
}

function toStudyMemoryRetrievalStatus(
  status: SemanticMemoryIndexStatus,
  freshnessOverride?: StudyMemoryRetrievalStatus["freshness"]
): StudyMemoryRetrievalStatus {
  return {
    studyContextId: status.studyContextId,
    status: status.status,
    adapter: "lexical-semantic-memory-index",
    vectorAdapter: "unsupported",
    indexVersion: status.version,
    recordCount: status.recordCount,
    lastSequence: status.lastSequence,
    rebuiltAt: status.rebuiltAt,
    freshness: freshnessOverride ?? mapFreshness(status.status),
    errorCode: status.errorCode,
    errorMessage: status.errorMessage
  };
}

function mapFreshness(status: SemanticMemoryIndexStatus["status"]): StudyMemoryRetrievalStatus["freshness"] {
  if (status === "stale") return "stale";
  if (status === "missing") return "missing";
  if (status === "error") return "error";
  return "fresh";
}
