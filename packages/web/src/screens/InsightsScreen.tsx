import { useCallback, useEffect, useState } from "react";
import type { CSSProperties } from "react";
import type { InterfaceMessageKey, ResolvedAppearanceMode } from "@synapse/ui-system";
import { useInterfaceText } from "../app/locale";
import { EmptyState, LoadingState, RecoveryNotice } from "../components/UxState";
import { dataClient } from "../data/client";
import { classifyRecovery, errorMessage, type RecoveryKind } from "../data/recovery";
import type { InsightsView } from "../data/types";
import {
  buildRatingsCells,
  classifyCell,
  computeOverallMastery,
  getRankGlyphSpec,
  severityTier,
  trendSymbol,
  type RatingTier,
  type SeverityTier,
  type Trend,
} from "./insightsUtils";

// ─── Pixel primitives ────────────────────────────────────────────────────────

type GeoCell = 0 | "arm" | "on";

function GeoMark({
  variant,
  cells,
}: {
  readonly variant: "tick" | "corner" | "rail";
  readonly cells: readonly GeoCell[];
}) {
  return (
    <span className={`geo-mark geo-mark--${variant}`} aria-hidden>
      {cells.map((cell, i) => (
        <span
          key={i}
          className={`geo-mark__cell${cell === "on" ? " is-on" : cell === "arm" ? " is-arm" : ""}`}
        />
      ))}
    </span>
  );
}

const GEO_TICK: readonly GeoCell[] = ["on", "arm", "arm", 0, 0, "arm"];
const GEO_CORNER_A: readonly GeoCell[] = ["on", "arm", 0, "arm", 0, 0, 0, 0, "arm"];
const GEO_CORNER_B: readonly GeoCell[] = ["on", "arm", "arm", "arm", 0, 0, 0, 0, "on"];
const GEO_TICK_B: readonly GeoCell[] = ["arm", "on", "arm", "arm", 0, "on"];
const GEO_RAIL: readonly GeoCell[] = ["on", 0, "arm", 0, "arm", "on", 0, 0];

const HERO_BRACKET: readonly ("corner" | "arm" | 0)[] = [
  "corner", "arm", "arm", 0,
  "arm", 0, 0, 0,
  "arm", 0, 0, 0,
  "arm", 0, 0, 0,
];

function replayMatrixEnter(setReady: (ready: boolean) => void): void {
  setReady(false);
  requestAnimationFrame(() => {
    requestAnimationFrame(() => setReady(true));
  });
}

// 10×10 hero mastery matrix; `pct` is 0–100.
function HeroMatrix({
  pct,
  appearanceMode,
  label,
}: {
  readonly pct: number;
  readonly appearanceMode: ResolvedAppearanceMode;
  readonly label: string;
}) {
  const filled = Math.min(100, Math.max(0, Math.round(pct)));
  const [ready, setReady] = useState(false);
  const replay = useCallback(() => replayMatrixEnter(setReady), []);

  useEffect(() => {
    replay();
  }, [pct, appearanceMode, replay]);

  return (
    <div className="metrics-hero__field">
      <div
        className={`metrics-hero__matrix${ready ? " is-ready" : ""}`}
        role="progressbar"
        aria-valuenow={filled}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label}
      >
        {Array.from({ length: 100 }, (_, i) => (
          <span
            key={i}
            className={`metrics-hero__cell${i < filled ? " is-filled" : ""}`}
            style={{ "--cell-i": String(i) } as CSSProperties}
            aria-hidden
          />
        ))}
      </div>
    </div>
  );
}

// 20-cell mastery hatch strip; `pct` is 0–100.
function MasteryStrip({ pct, label }: { readonly pct: number; readonly label: string }) {
  return (
    <div className="mastery-row__plot">
      <div
        className="mastery-row__pixels"
        role="progressbar"
        aria-valuenow={Math.round(pct)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label}
      >
        {Array.from({ length: 20 }, (_, i) => {
          const fill = classifyCell(i + 1, pct);
          return (
            <span
              key={i}
              className={[
                "mastery-row__pixel",
                fill.state === "full" ? "is-filled" : "",
                fill.state === "partial" ? "is-partial" : "",
              ]
                .filter(Boolean)
                .join(" ")}
              style={
                {
                  "--pixel-i": String(i),
                  ...(fill.state === "partial"
                    ? { "--pixel-fill-frac": String(fill.fraction) }
                    : {}),
                } as CSSProperties
              }
              aria-hidden
            />
          );
        })}
      </div>
    </div>
  );
}

// 8-cell micro severity strip; `pct` is 0–100.
function MicroStrip({ pct }: { readonly pct: number }) {
  return (
    <div className="weakness-item__score" aria-hidden>
      {Array.from({ length: 8 }, (_, i) => {
        const fill = classifyCell(i + 1, pct, 8);
        return (
          <span
            key={i}
            className={[
              "pixel-cell",
              fill.state === "full" ? "is-filled" : "",
              fill.state === "partial" ? "is-partial" : "",
            ]
              .filter(Boolean)
              .join(" ")}
            style={
              fill.state === "partial"
                ? ({ "--pixel-fill-frac": String(fill.fraction) } as CSSProperties)
                : undefined
            }
          />
        );
      })}
    </div>
  );
}

function RankGlyph({ rank, label }: { readonly rank: number; readonly label: string }) {
  const spec = getRankGlyphSpec(rank);
  return (
    <span className={`weakness-item__glyph weakness-item__glyph--${spec.kind}`} aria-label={label}>
      {spec.cells.map((on, i) => (
        <span key={i} className={`weakness-item__glyph-cell${on ? " is-on" : ""}`} aria-hidden />
      ))}
    </span>
  );
}

const RATING_KEY: ReadonlyArray<{ readonly tier: RatingTier; readonly labelKey: InterfaceMessageKey }> = [
  { tier: "again", labelKey: "insights.ratingAgain" },
  { tier: "hard", labelKey: "insights.ratingHard" },
  { tier: "good", labelKey: "insights.ratingGood" },
  { tier: "easy", labelKey: "insights.ratingEasy" },
];

const SEVERITY_LABEL_KEYS = {
  critical: "insights.criticalSeverity",
  high: "insights.highSeverity",
  moderate: "insights.moderateSeverity",
} as const satisfies Record<SeverityTier, InterfaceMessageKey>;

const TREND_LABEL_KEYS = {
  declining: "insights.trendDeclining",
  improving: "insights.trendImproving",
  stable: "insights.trendStable",
} as const satisfies Record<Trend, InterfaceMessageKey>;

// ─── Main screen ─────────────────────────────────────────────────────────────

export function InsightsScreen({
  studyContextId,
  appearanceMode,
  onReviewNow,
}: {
  readonly studyContextId: string;
  readonly appearanceMode: ResolvedAppearanceMode;
  readonly onReviewNow?: () => void;
}) {
  const text = useInterfaceText();
  const [insights, setInsights] = useState<InsightsView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [errorKind, setErrorKind] = useState<RecoveryKind>("unknown");
  const [rebuilding, setRebuilding] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const next = await dataClient.getInsights(studyContextId);
        if (!cancelled) setInsights(next);
      } catch (caught) {
        if (!cancelled) {
          const message = errorMessage(caught, text.message("insights.loadFailed"));
          setError(message);
          setErrorKind(classifyRecovery({ area: "insights", message }));
        }
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [studyContextId, text]);

  async function rebuild() {
    setRebuilding(true);
    setError(null);
    try {
      await dataClient.rebuildSemanticMemory(studyContextId);
      setInsights(await dataClient.getInsights(studyContextId));
    } catch (caught) {
      const message = errorMessage(caught, text.message("insights.rebuildFailed"));
      setError(message);
      setErrorKind(classifyRecovery({ area: "insights", message }));
    } finally {
      setRebuilding(false);
    }
  }

  if (!insights && !error)
    return (
      <LoadingState
        title={text.message("insights.loadingTitle")}
        body={text.message("insights.loadingBody")}
      />
    );

  if (error && !insights)
    return <RecoveryNotice kind={errorKind} detail={error} onRetry={() => void rebuild()} />;

  const stats = insights!.statistics;
  const concepts = insights!.openLearnerModel.concepts;
  const semanticIndex = insights!.semanticIndex;
  const weakFacets = stats.weakRetrievalFacets;
  const teachBackGaps = stats.teachBackGaps;
  const overallMastery = computeOverallMastery(concepts);
  const verdictLine =
    weakFacets.length === 0
      ? text.message("insights.verdictNone")
      : weakFacets.length === 1
        ? text.message("insights.verdictOne")
        : text.message("insights.verdictMany", { count: weakFacets.length });

  const sortedConcepts = [...concepts].sort(
    (a, b) => (a.masteryScore ?? 0) - (b.masteryScore ?? 0)
  );
  const sortedWeak = [...weakFacets].sort((a, b) => b.severityScore - a.severityScore);
  const topWeak = sortedWeak.slice(0, 5);
  const moreWeak = sortedWeak.length - topWeak.length;
  const ratings = stats.memoryRatings;
  const ratingCells = ratings ? buildRatingsCells(ratings) : [];

  return (
    <div className="insights" aria-label={text.message("insights.deckInsights")}>
      <div className="insights-surface">
        {/* ── View chrome ── */}
        <div className="view-chrome">
          <header>
            <div className="header__top">
              <div className="header__copy">
                <p className="header__kicker">{text.message("insights.learningSignals")}</p>
                <h2 className="header__headline">{verdictLine}</h2>
              </div>
              {onReviewNow && (
                <button type="button" className="btn btn--accent" onClick={onReviewNow}>
                  {text.message("insights.reviewNow")}
                </button>
              )}
            </div>
          </header>

        </div>

        {error && (
          <RecoveryNotice kind={errorKind} detail={error} compact onRetry={() => void rebuild()} />
        )}

        {/* ── Metrics band ── */}
        <section className="metrics-band" aria-label={text.message("insights.deckMetrics")}>
          {/* Hero */}
          <div className="metrics-hero">
            <div className="metrics-hero__canvas">
              <div className="metrics-hero__figure">
                <div className="metrics-hero__bracket" aria-hidden>
                  {HERO_BRACKET.map((cell, i) => (
                    <span
                      key={i}
                      className={`metrics-hero__bracket-cell${
                        cell === "corner" ? " is-corner" : cell === "arm" ? " is-arm" : ""
                      }`}
                    />
                  ))}
                </div>
                <p className="t-label">{text.message("insights.overallMastery")}</p>
                <div className="metrics-hero__value-row">
                  <p className="metrics-hero__value num">{overallMastery}</p>
                  <span className="metrics-hero__pct">%</span>
                </div>
                <div className="metrics-hero__frame">
                  <span className="metrics-hero__frame-kicker">{text.message("insights.conceptCoverage")}</span>
                  <p className="metrics-hero__frame-copy">
                    {text.message("insights.conceptCoverageFrame", { count: concepts.length })}
                  </p>
                  <p className="metrics-hero__verdict">{verdictLine}</p>
                </div>
              </div>
              <div className="metrics-hero__viz">
                <HeroMatrix
                  pct={overallMastery}
                  appearanceMode={appearanceMode}
                  label={text.message("insights.overallDeckMasteryLabel", { percent: overallMastery })}
                />
              </div>
              <div className="metrics-hero__footer">
                <p className="metrics-hero__hint num">
                  {text.message("insights.weakSignalsFlagged", { count: weakFacets.length })}
                </p>
                <p className="metrics-hero__legend" aria-hidden>
                  <span className="metrics-hero__legend-swatch" /> {text.message("insights.mastered")}
                  <span className="metrics-hero__legend-empty" /> {text.message("insights.remaining")}
                </p>
              </div>
            </div>
          </div>

          {/* Deck activity */}
          <div className="zone-panel">
            <GeoMark variant="tick" cells={GEO_TICK} />
            <div className="zone-panel__intro">
              <span className="zone-panel__kicker">{text.message("insights.deckActivity")}</span>
              <p className="zone-panel__frame">
                {text.message("insights.deckActivityFrame", {
                  reviews: stats.reviewVolume,
                  due: stats.dueCount,
                })}
              </p>
            </div>
            <div className="metrics-deck">
              <div className="metrics-stat">
                <p className="t-label">{text.message("insights.due")}</p>
                <p className="metrics-stat__value num">{stats.dueCount}</p>
                <p className="metrics-stat__hint">{text.message("insights.readyNow")}</p>
              </div>
              <div className="metrics-stat">
                <p className="t-label">{text.message("insights.reviews")}</p>
                <p className="metrics-stat__value num">{stats.reviewVolume}</p>
                <p className="metrics-stat__hint">{text.message("insights.thisDeck")}</p>
              </div>
              <div className="metrics-stat">
                <p className="t-label">{text.message("insights.retention")}</p>
                <p className="metrics-stat__value num">
                  {Math.round(stats.observedRetention.rate * 100)}
                  <span className="metrics-stat__suffix">%</span>
                </p>
                <p className="metrics-stat__hint num">
                  {text.message("insights.retentionHint", {
                    remembered: stats.observedRetention.remembered,
                    total: stats.observedRetention.total,
                  })}
                </p>
              </div>
              <div className="metrics-stat">
                <p className="t-label">{text.message("insights.calibration")}</p>
                <p className="metrics-stat__value num">
                  {Math.round(stats.calibrationRate.rate * 100)}
                  <span className="metrics-stat__suffix">%</span>
                </p>
                <p className="metrics-stat__hint num">
                  {text.message("insights.calibrationHint", {
                    flagged: stats.calibrationRate.calibrationOutcomes,
                    total: stats.calibrationRate.totalReviewOutcomes,
                  })}
                </p>
              </div>
            </div>
          </div>

          {/* Signal mix */}
          <div className="zone-panel">
            <GeoMark variant="corner" cells={GEO_CORNER_A} />
            <div className="zone-panel__intro">
              <span className="zone-panel__kicker">{text.message("insights.signalMix")}</span>
              <p className="zone-panel__frame">
                {text.message("insights.signalMixFrame", { count: weakFacets.length })}
              </p>
            </div>
            <div className="metrics-signals">
              <div className="metrics-signal">
                <div className="metrics-signal__glyph metrics-signal__glyph--critical" aria-hidden />
                <div className="metrics-signal__body">
                  <p className="t-label">{text.message("insights.critical")}</p>
                  <p className="metrics-signal__value num">
                    {stats.signalCounts.critical}
                    {weakFacets.length > 0 && (
                      <span className="metrics-signal__suffix">/{weakFacets.length}</span>
                    )}
                  </p>
                  <p className="metrics-signal__hint">{text.message("insights.severe")}</p>
                </div>
              </div>
              <div className="metrics-signal">
                <div className="metrics-signal__glyph metrics-signal__glyph--declining" aria-hidden />
                <div className="metrics-signal__body">
                  <p className="t-label">{text.message("insights.declining")}</p>
                  <p className="metrics-signal__value num">{stats.signalCounts.declining}</p>
                  <p className="metrics-signal__hint">{text.message("insights.trendingDown")}</p>
                </div>
              </div>
              <div className="metrics-signal">
                <div className="metrics-signal__glyph metrics-signal__glyph--improving" aria-hidden />
                <div className="metrics-signal__body">
                  <p className="t-label">{text.message("insights.improving")}</p>
                  <p className="metrics-signal__value num">{stats.signalCounts.improving}</p>
                  <p className="metrics-signal__hint">{text.message("insights.recovering")}</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ── Overview ── */}
        <section className="dash-overview" role="tabpanel" aria-label={text.message("insights.overview")}>
          {/* Learning progress */}
          {sortedConcepts.length > 0 ? (
            <section className="zone zone--progress zone-panel" aria-labelledby="learning-progress-heading">
              <GeoMark variant="corner" cells={GEO_CORNER_B} />
              <div className="zone-panel__intro">
                <span className="zone-panel__kicker">{text.message("insights.conceptMastery")}</span>
                <p className="zone-panel__frame">
                  {text.message("insights.learningProgressFrame")}
                </p>
              </div>
              <div className="zone__head">
                <h3 className="zone__title" id="learning-progress-heading">
                  {text.message("insights.learningProgress")}
                </h3>
                <p className="zone__meta num">
                  {text.message("insights.learningProgressMeta", { count: sortedConcepts.length })}
                </p>
              </div>
              <ol className="mastery-list">
                {sortedConcepts.map((concept, idx) => {
                  const pct = concept.masteryScore == null ? 0 : Math.round(concept.masteryScore * 100);
                  return (
                    <li className="mastery-row" key={concept.conceptId}>
                      <div className="mastery-row__meta">
                        <span className="mastery-row__rank num" aria-hidden>
                          {String(idx + 1).padStart(2, "0")}
                        </span>
                        <p className="mastery-row__caption">{concept.label}</p>
                      </div>
                      <div className="mastery-row__hero" aria-hidden>
                        <span className="mastery-row__pct num">
                          {concept.masteryScore == null ? "—" : pct}
                        </span>
                        {concept.masteryScore != null && (
                          <span className="mastery-row__pct-suffix">%</span>
                        )}
                      </div>
                      <MasteryStrip
                        pct={pct}
                        label={text.message("insights.conceptMasteryLabel", {
                          concept: concept.label,
                          percent: pct,
                        })}
                      />
                      <p className="mastery-row__evidence">
                        {text.message("insights.conceptEvidence", {
                          cards: concept.ratifiedFacetCount,
                          ratings: concept.evidenceTraceIds.memory.length,
                        })}
                      </p>
                    </li>
                  );
                })}
              </ol>
            </section>
          ) : (
            <EmptyState
              title={text.message("insights.noProgressTitle")}
              body={text.message("insights.noProgressBody")}
            />
          )}

          {/* Detail: weak signals + memory ratings */}
          <div className="dash-detail">
            <div className="dash-weaknesses zone-panel">
              <GeoMark variant="tick" cells={GEO_TICK_B} />
              <div className="zone-panel__intro">
                <span className="zone-panel__kicker">{text.message("insights.weakRetrieval")}</span>
                <p className="zone-panel__frame">
                  {text.message("insights.topWeakSignalsFrame")}
                </p>
              </div>
              <div className="zone__head">
                <h3 className="zone__title">{text.message("insights.topWeakSignals")}</h3>
                <p className="zone__meta num">{text.message("insights.topWeakSignalsShown", { count: topWeak.length })}</p>
              </div>
              {topWeak.length > 0 ? (
                <>
                  <ol className="weakness-list">
                    {topWeak.map((facet, idx) => {
                      const tier = severityTier(facet.severityScore);
                      const trend = facet.trend;
                      return (
                        <li className="weakness-item" key={facet.retrievalFacetId}>
                          <RankGlyph
                            rank={idx + 1}
                            label={text.message("insights.rankLabel", { rank: idx + 1 })}
                          />
                          <div className="weakness-item__copy">
                            <p className="weakness-item__name">
                              {facet.reasons[0] ?? facet.retrievalFacetId}
                            </p>
                            {facet.conceptLabel && (
                              <p className="weakness-item__concept">{facet.conceptLabel}</p>
                            )}
                          </div>
                          <span
                            className="weakness-item__trend"
                            aria-label={text.message(TREND_LABEL_KEYS[trend])}
                          >
                            {trendSymbol(trend)}
                          </span>
                          <span className={`severity-badge severity-badge--${tier}`}>
                            {text.message(SEVERITY_LABEL_KEYS[tier])}{" "}
                            <span className="num">{Math.round(facet.severityScore)}</span>
                          </span>
                          <MicroStrip pct={facet.severityScore} />
                        </li>
                      );
                    })}
                  </ol>
                  {moreWeak > 0 && (
                    <p className="attention-more">
                      {text.message("insights.moreWeakSignals", { count: moreWeak })}
                    </p>
                  )}
                </>
              ) : (
                <p className="ratings-empty">
                  {text.message("insights.noWeakSignals")}
                </p>
              )}
            </div>

            <section className="dash-weaknesses zone-panel" aria-labelledby="teach-back-gaps-heading">
              <div className="zone-panel__intro">
                <span className="zone-panel__kicker">{text.message("insights.teachBackGapsKicker")}</span>
                <p className="zone-panel__frame">
                  {text.message("insights.teachBackGapsFrame", { count: teachBackGaps.length })}
                </p>
              </div>
              <h3 className="zone__title" id="teach-back-gaps-heading">
                {text.message("insights.recurringExplanationGaps")}
              </h3>
              {teachBackGaps.length > 0 ? (
                <ol className="weakness-list">
                  {teachBackGaps.slice(0, 4).map((gap, idx) => (
                    <li className="weakness-item" key={`${gap.retrievalFacetId}-${gap.gap}`}>
                      <RankGlyph
                        rank={idx + 1}
                        label={text.message("insights.rankLabel", { rank: idx + 1 })}
                      />
                      <div className="weakness-item__copy">
                        <p className="weakness-item__name">{gap.gap}</p>
                        {gap.conceptLabel && <p className="weakness-item__concept">{gap.conceptLabel}</p>}
                        <p className="weakness-item__concept">
                          {text.message("insights.teachBackGapEvidence", { count: gap.evidenceEventIds.length })}
                        </p>
                      </div>
                      <span className="severity-badge severity-badge--moderate">
                        {text.message("insights.teachBackGapCount", { count: gap.count })}
                      </span>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="ratings-empty">{text.message("insights.noTeachBackGaps")}</p>
              )}
            </section>

            <section className="dash-ratings zone-panel" aria-labelledby="memory-ratings-heading">
              <div className="zone-panel__intro">
                <span className="zone-panel__kicker">{text.message("insights.recallJudgment")}</span>
                <p className="zone-panel__frame">
                  {ratings ? (
                    <>{text.message("insights.ratingsFrame", { count: ratings.total })}</>
                  ) : (
                    <>{text.message("insights.rateFewCards")}</>
                  )}
                </p>
              </div>
              <h3 className="zone__title" id="memory-ratings-heading">
                {text.message("insights.memoryRatings")}
              </h3>
              {ratings ? (
                <div className="ratings-composition">
                  <p className="ratings-hero">
                    <span className="ratings-hero__value num">{ratings.total}</span>
                    <span className="ratings-hero__unit">{text.message("insights.ratings")}</span>
                  </p>
                  <div
                    className="ratings-pixel-row"
                    role="img"
                    aria-label={text.message("insights.memoryRatingDistribution", {
                      again: ratings.again.pct,
                      hard: ratings.hard.pct,
                      good: ratings.good.pct,
                      easy: ratings.easy.pct,
                    })}
                  >
                    {ratingCells.map((tier, i) => (
                      <span
                        key={i}
                        className={`ratings-pixel${tier === "easy" ? "" : ` is-${tier}`}`}
                        style={{ "--pixel-i": String(i) } as CSSProperties}
                        aria-hidden
                      />
                    ))}
                  </div>
                  <div className="ratings-key">
                    {RATING_KEY.map(({ tier, labelKey }) => (
                      <div className="ratings-key__item" key={tier}>
                        <span className={`ratings-key__swatch ratings-key__swatch--${tier}`} aria-hidden />
                        <span className="ratings-key__label">{text.message(labelKey)}</span>
                        <span className="ratings-key__stat num">{ratings[tier].count}</span>
                        <span className="ratings-key__pct num">{ratings[tier].pct}%</span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="ratings-empty">{text.message("insights.rateFewCards")}</p>
              )}
            </section>
          </div>
        </section>

        {/* ── Developer diagnostics ── */}
        <details className="developer-diagnostics">
          <summary>
            <GeoMark variant="rail" cells={GEO_RAIL} />
            {text.message("common.developerDiagnostics")}
          </summary>
          <div className="developer-diagnostics__body" style={{ display: "grid", gap: "var(--s4)" }}>
            <div className="developer-diagnostics__row">
              <div>
                <p className="t-label">{text.message("insights.semanticMemoryIndex")}</p>
                <p className="t-title" style={{ marginTop: 4 }}>
                  <span className="num">
                    {text.message("insights.indexRecords", {
                      status: semanticIndex.status,
                      count: semanticIndex.recordCount,
                    })}
                  </span>
                </p>
              </div>
              <button
                type="button"
                className="btn btn--outline"
                onClick={() => void rebuild()}
                disabled={rebuilding}
              >
                {rebuilding ? text.message("insights.rebuilding") : text.message("insights.rebuildIndex")}
              </button>
            </div>
            <dl className="diag-grid">
              <div>
                <dt>{text.message("insights.studyContext")}</dt>
                <dd className="num">{semanticIndex.studyContextId}</dd>
              </div>
              <div>
                <dt>{text.message("insights.lastSequence")}</dt>
                <dd className="num">{semanticIndex.lastSequence}</dd>
              </div>
              <div>
                <dt>{text.message("insights.rebuiltAt")}</dt>
                <dd>{semanticIndex.rebuiltAt ? new Date(semanticIndex.rebuiltAt).toLocaleString() : "—"}</dd>
              </div>
              <div>
                <dt>{text.message("insights.weakFacets")}</dt>
                <dd className="num">{weakFacets.length}</dd>
              </div>
              <div>
                <dt>{text.message("insights.olmConcepts")}</dt>
                <dd className="num">{concepts.length}</dd>
              </div>
              <div>
                <dt>{text.message("insights.indexStatus")}</dt>
                <dd>{semanticIndex.status}</dd>
              </div>
            </dl>
          </div>
        </details>
      </div>
    </div>
  );
}
