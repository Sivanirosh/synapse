import type { InsightsView } from "./types";

const DEFAULT_SIGNAL_COUNTS: InsightsView["statistics"]["signalCounts"] = {
  critical: 0,
  declining: 0,
  improving: 0
};

type RawWeakFacet = Partial<InsightsView["statistics"]["weakRetrievalFacets"][number]> &
  Pick<InsightsView["statistics"]["weakRetrievalFacets"][number], "retrievalFacetId">;

type RawInsightsView = Omit<InsightsView, "statistics"> & {
  readonly statistics: Omit<InsightsView["statistics"], "weakRetrievalFacets" | "teachBackGaps"> & {
    readonly signalCounts?: InsightsView["statistics"]["signalCounts"];
    readonly memoryRatings?: InsightsView["statistics"]["memoryRatings"];
    readonly weakRetrievalFacets?: readonly RawWeakFacet[];
    readonly teachBackGaps?: InsightsView["statistics"]["teachBackGaps"];
  };
};

export function normalizeInsightsView(raw: RawInsightsView): InsightsView {
  return {
    ...raw,
    statistics: {
      ...raw.statistics,
      memoryRatings: raw.statistics.memoryRatings ?? null,
      signalCounts: raw.statistics.signalCounts ?? DEFAULT_SIGNAL_COUNTS,
      teachBackGaps: raw.statistics.teachBackGaps ?? [],
      weakRetrievalFacets: (raw.statistics.weakRetrievalFacets ?? []).map((facet) => ({
        retrievalFacetId: facet.retrievalFacetId,
        reasons: facet.reasons ?? [],
        severityScore: facet.severityScore ?? 0,
        conceptLabel: facet.conceptLabel ?? "",
        trend: facet.trend ?? "stable"
      }))
    }
  };
}
