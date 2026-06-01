import { useCallback, useEffect, useState } from "react";
import type { CSSProperties } from "react";
import type { ResolvedAppearanceMode } from "@synapse/ui-system";
import { EmptyState, LoadingState, RecoveryNotice } from "../components/UxState";
import { dataClient } from "../data/client";
import { classifyRecovery, errorMessage, type RecoveryKind } from "../data/recovery";
import type { InsightsView } from "../data/types";
import {
  buildRatingsCells,
  buildVerdictLine,
  classifyCell,
  computeOverallMastery,
  getRankGlyphSpec,
  severityTier,
  severityTierLabel,
  trendLabel,
  trendSymbol,
  type RatingTier,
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
}: {
  readonly pct: number;
  readonly appearanceMode: ResolvedAppearanceMode;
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
        aria-label={`Overall deck mastery — ${filled} percent`}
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

function RankGlyph({ rank }: { readonly rank: number }) {
  const spec = getRankGlyphSpec(rank);
  return (
    <span className={`weakness-item__glyph weakness-item__glyph--${spec.kind}`} aria-label={`Rank ${rank}`}>
      {spec.cells.map((on, i) => (
        <span key={i} className={`weakness-item__glyph-cell${on ? " is-on" : ""}`} aria-hidden />
      ))}
    </span>
  );
}

const RATING_KEY: ReadonlyArray<{ readonly tier: RatingTier; readonly label: string }> = [
  { tier: "again", label: "Again" },
  { tier: "hard", label: "Hard" },
  { tier: "good", label: "Good" },
  { tier: "easy", label: "Easy" },
];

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
          const message = errorMessage(caught, "Insights failed to load");
          setError(message);
          setErrorKind(classifyRecovery({ area: "insights", message }));
        }
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [studyContextId]);

  async function rebuild() {
    setRebuilding(true);
    setError(null);
    try {
      await dataClient.rebuildSemanticMemory(studyContextId);
      setInsights(await dataClient.getInsights(studyContextId));
    } catch (caught) {
      const message = errorMessage(caught, "Insights rebuild failed");
      setError(message);
      setErrorKind(classifyRecovery({ area: "insights", message }));
    } finally {
      setRebuilding(false);
    }
  }

  if (!insights && !error)
    return (
      <LoadingState
        title="Loading Insights"
        body="Synapse is reading Review history for this Deck."
      />
    );

  if (error && !insights)
    return <RecoveryNotice kind={errorKind} detail={error} onRetry={() => void rebuild()} />;

  const stats = insights!.statistics;
  const concepts = insights!.openLearnerModel.concepts;
  const semanticIndex = insights!.semanticIndex;
  const weakFacets = stats.weakRetrievalFacets;
  const overallMastery = computeOverallMastery(concepts);
  const verdictLine = buildVerdictLine(weakFacets.length);

  const sortedConcepts = [...concepts].sort(
    (a, b) => (a.masteryScore ?? 0) - (b.masteryScore ?? 0)
  );
  const sortedWeak = [...weakFacets].sort((a, b) => b.severityScore - a.severityScore);
  const topWeak = sortedWeak.slice(0, 5);
  const moreWeak = sortedWeak.length - topWeak.length;
  const ratings = stats.memoryRatings;
  const ratingCells = ratings ? buildRatingsCells(ratings) : [];

  return (
    <div className="insights" aria-label="Deck Insights">
      <div className="insights-surface">
        {/* ── View chrome ── */}
        <div className="view-chrome">
          <header>
            <div className="header__top">
              <div className="header__copy">
                <p className="header__kicker">Learning signals</p>
                <h2 className="header__headline">{verdictLine}</h2>
              </div>
              {onReviewNow && (
                <button type="button" className="btn btn--accent" onClick={onReviewNow}>
                  Review now
                </button>
              )}
            </div>
          </header>

          <nav aria-label="Insights views">
            <ul className="insights-tabs" role="tablist">
              <li role="presentation">
                <button type="button" className="insights-tab is-active" role="tab" aria-selected>
                  Overview
                </button>
              </li>
              <li role="presentation">
                <button type="button" className="insights-tab is-ghost" role="tab" aria-selected={false} disabled>
                  Weak signals
                </button>
              </li>
              <li role="presentation">
                <button type="button" className="insights-tab is-ghost" role="tab" aria-selected={false} disabled>
                  Progress
                </button>
              </li>
              <li role="presentation">
                <button type="button" className="insights-tab is-ghost" role="tab" aria-selected={false} disabled>
                  Diagnostics
                </button>
              </li>
            </ul>
          </nav>
        </div>

        {error && (
          <RecoveryNotice kind={errorKind} detail={error} compact onRetry={() => void rebuild()} />
        )}

        {/* ── Metrics band ── */}
        <section className="metrics-band" aria-label="Deck metrics">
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
                <p className="t-label">Overall mastery</p>
                <div className="metrics-hero__value-row">
                  <p className="metrics-hero__value num">{overallMastery}</p>
                  <span className="metrics-hero__pct">%</span>
                </div>
                <div className="metrics-hero__frame">
                  <span className="metrics-hero__frame-kicker">Concept coverage</span>
                  <p className="metrics-hero__frame-copy">
                    Open Learner Model across <span className="num">{concepts.length}</span> concept
                    {concepts.length !== 1 ? "s" : ""} in this deck.
                  </p>
                  <p className="metrics-hero__verdict">{verdictLine}</p>
                </div>
              </div>
              <div className="metrics-hero__viz">
                <HeroMatrix pct={overallMastery} appearanceMode={appearanceMode} />
              </div>
              <div className="metrics-hero__footer">
                <p className="metrics-hero__hint num">
                  {weakFacets.length} weak retrieval signal{weakFacets.length !== 1 ? "s" : ""} flagged
                </p>
                <p className="metrics-hero__legend" aria-hidden>
                  <span className="metrics-hero__legend-swatch" /> mastered
                  <span className="metrics-hero__legend-empty" /> remaining
                </p>
              </div>
            </div>
          </div>

          {/* Deck activity */}
          <div className="zone-panel">
            <GeoMark variant="tick" cells={GEO_TICK} />
            <div className="zone-panel__intro">
              <span className="zone-panel__kicker">Deck activity</span>
              <p className="zone-panel__frame">
                <span className="num">{stats.reviewVolume}</span> review
                {stats.reviewVolume !== 1 ? "s" : ""} logged — <span className="num">{stats.dueCount}</span>{" "}
                card{stats.dueCount !== 1 ? "s" : ""} due now.
              </p>
            </div>
            <div className="metrics-deck">
              <div className="metrics-stat">
                <p className="t-label">Due</p>
                <p className="metrics-stat__value num">{stats.dueCount}</p>
                <p className="metrics-stat__hint">ready now</p>
              </div>
              <div className="metrics-stat">
                <p className="t-label">Reviews</p>
                <p className="metrics-stat__value num">{stats.reviewVolume}</p>
                <p className="metrics-stat__hint">this deck</p>
              </div>
              <div className="metrics-stat">
                <p className="t-label">Retention</p>
                <p className="metrics-stat__value num">
                  {Math.round(stats.observedRetention.rate * 100)}
                  <span className="metrics-stat__suffix">%</span>
                </p>
                <p className="metrics-stat__hint num">
                  {stats.observedRetention.remembered}/{stats.observedRetention.total} remembered
                </p>
              </div>
              <div className="metrics-stat">
                <p className="t-label">Calibration</p>
                <p className="metrics-stat__value num">
                  {Math.round(stats.calibrationRate.rate * 100)}
                  <span className="metrics-stat__suffix">%</span>
                </p>
                <p className="metrics-stat__hint num">
                  {stats.calibrationRate.calibrationOutcomes}/{stats.calibrationRate.totalReviewOutcomes} flagged
                </p>
              </div>
            </div>
          </div>

          {/* Signal mix */}
          <div className="zone-panel">
            <GeoMark variant="corner" cells={GEO_CORNER_A} />
            <div className="zone-panel__intro">
              <span className="zone-panel__kicker">Signal mix</span>
              <p className="zone-panel__frame">
                <span className="num">{weakFacets.length}</span> weak retrieval signal
                {weakFacets.length !== 1 ? "s" : ""} — severity read by hatch pattern, not colour.
              </p>
            </div>
            <div className="metrics-signals">
              <div className="metrics-signal">
                <div className="metrics-signal__glyph metrics-signal__glyph--critical" aria-hidden />
                <div className="metrics-signal__body">
                  <p className="t-label">Critical</p>
                  <p className="metrics-signal__value num">
                    {stats.signalCounts.critical}
                    {weakFacets.length > 0 && (
                      <span className="metrics-signal__suffix">/{weakFacets.length}</span>
                    )}
                  </p>
                  <p className="metrics-signal__hint">severe</p>
                </div>
              </div>
              <div className="metrics-signal">
                <div className="metrics-signal__glyph metrics-signal__glyph--declining" aria-hidden />
                <div className="metrics-signal__body">
                  <p className="t-label">Declining</p>
                  <p className="metrics-signal__value num">{stats.signalCounts.declining}</p>
                  <p className="metrics-signal__hint">trending down</p>
                </div>
              </div>
              <div className="metrics-signal">
                <div className="metrics-signal__glyph metrics-signal__glyph--improving" aria-hidden />
                <div className="metrics-signal__body">
                  <p className="t-label">Improving</p>
                  <p className="metrics-signal__value num">{stats.signalCounts.improving}</p>
                  <p className="metrics-signal__hint">recovering</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ── Overview ── */}
        <section className="dash-overview" role="tabpanel" aria-label="Overview">
          {/* Learning progress */}
          {sortedConcepts.length > 0 ? (
            <section className="zone zone--progress zone-panel" aria-labelledby="learning-progress-heading">
              <GeoMark variant="corner" cells={GEO_CORNER_B} />
              <div className="zone-panel__intro">
                <span className="zone-panel__kicker">Concept mastery</span>
                <p className="zone-panel__frame">
                  Weakest concepts first — each strip is <span className="num">20</span> cells at{" "}
                  <span className="num">5</span>% precision.
                </p>
              </div>
              <div className="zone__head">
                <h3 className="zone__title" id="learning-progress-heading">
                  Learning progress
                </h3>
                <p className="zone__meta num">
                  {sortedConcepts.length} concept{sortedConcepts.length !== 1 ? "s" : ""} · weakest first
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
                      <MasteryStrip pct={pct} label={`${concept.label} — ${pct} percent mastery`} />
                      <p className="mastery-row__evidence">
                        {concept.ratifiedFacetCount} card{concept.ratifiedFacetCount !== 1 ? "s" : ""} ·{" "}
                        {concept.evidenceTraceIds.memory.length} rating
                        {concept.evidenceTraceIds.memory.length !== 1 ? "s" : ""}
                      </p>
                    </li>
                  );
                })}
              </ol>
            </section>
          ) : (
            <EmptyState
              title="No learning progress yet"
              body="Approve Draft Cards and review them to build this Deck's Insights."
            />
          )}

          {/* Detail: weak signals + memory ratings */}
          <div className="dash-detail">
            <div className="dash-weaknesses zone-panel">
              <GeoMark variant="tick" cells={GEO_TICK_B} />
              <div className="zone-panel__intro">
                <span className="zone-panel__kicker">Weak retrieval</span>
                <p className="zone-panel__frame">
                  Top facets by severity score — <span className="num">8</span>-cell micro-strips show
                  relative weakness.
                </p>
              </div>
              <div className="zone__head">
                <h3 className="zone__title">Top weak signals</h3>
                <p className="zone__meta num">{topWeak.length} shown</p>
              </div>
              {topWeak.length > 0 ? (
                <>
                  <ol className="weakness-list">
                    {topWeak.map((facet, idx) => {
                      const tier = severityTier(facet.severityScore);
                      const trend = facet.trend;
                      return (
                        <li className="weakness-item" key={facet.retrievalFacetId}>
                          <RankGlyph rank={idx + 1} />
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
                            aria-label={trendLabel(trend)}
                          >
                            {trendSymbol(trend)}
                          </span>
                          <span className={`severity-badge severity-badge--${tier}`}>
                            {severityTierLabel(tier)} <span className="num">{Math.round(facet.severityScore)}</span>
                          </span>
                          <MicroStrip pct={facet.severityScore} />
                        </li>
                      );
                    })}
                  </ol>
                  {moreWeak > 0 && (
                    <p className="attention-more">
                      +{moreWeak} more weak signal{moreWeak !== 1 ? "s" : ""}
                    </p>
                  )}
                </>
              ) : (
                <p className="ratings-empty">
                  No weak signals yet — keep reviewing to populate this view.
                </p>
              )}
            </div>

            <section className="dash-ratings zone-panel" aria-labelledby="memory-ratings-heading">
              <div className="zone-panel__intro">
                <span className="zone-panel__kicker">Recall judgment</span>
                <p className="zone-panel__frame">
                  {ratings ? (
                    <>
                      <span className="num">{ratings.total}</span> self-rating
                      {ratings.total !== 1 ? "s" : ""} — composition as a single{" "}
                      <span className="num">20</span>-cell strip.
                    </>
                  ) : (
                    <>Rate a few cards to see how you judge recall.</>
                  )}
                </p>
              </div>
              <h3 className="zone__title" id="memory-ratings-heading">
                Memory ratings
              </h3>
              {ratings ? (
                <div className="ratings-composition">
                  <p className="ratings-hero">
                    <span className="ratings-hero__value num">{ratings.total}</span>
                    <span className="ratings-hero__unit">ratings</span>
                  </p>
                  <div
                    className="ratings-pixel-row"
                    role="img"
                    aria-label={`Memory rating distribution: Again ${ratings.again.pct} percent, Hard ${ratings.hard.pct} percent, Good ${ratings.good.pct} percent, Easy ${ratings.easy.pct} percent.`}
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
                    {RATING_KEY.map(({ tier, label }) => (
                      <div className="ratings-key__item" key={tier}>
                        <span className={`ratings-key__swatch ratings-key__swatch--${tier}`} aria-hidden />
                        <span className="ratings-key__label">{label}</span>
                        <span className="ratings-key__stat num">{ratings[tier].count}</span>
                        <span className="ratings-key__pct num">{ratings[tier].pct}%</span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="ratings-empty">Rate a few cards to see how you judge recall.</p>
              )}
            </section>
          </div>
        </section>

        {/* ── Developer diagnostics ── */}
        <details className="developer-diagnostics">
          <summary>
            <GeoMark variant="rail" cells={GEO_RAIL} />
            Developer Diagnostics
          </summary>
          <div className="developer-diagnostics__body" style={{ display: "grid", gap: "var(--s4)" }}>
            <div className="developer-diagnostics__row">
              <div>
                <p className="t-label">Semantic Memory Index</p>
                <p className="t-title" style={{ marginTop: 4 }}>
                  <span className="num">
                    {semanticIndex.status} · {semanticIndex.recordCount} records
                  </span>
                </p>
              </div>
              <button
                type="button"
                className="btn btn--outline"
                onClick={() => void rebuild()}
                disabled={rebuilding}
              >
                {rebuilding ? "Rebuilding…" : "Rebuild index"}
              </button>
            </div>
            <dl className="diag-grid">
              <div>
                <dt>Study context</dt>
                <dd className="num">{semanticIndex.studyContextId}</dd>
              </div>
              <div>
                <dt>Last sequence</dt>
                <dd className="num">{semanticIndex.lastSequence}</dd>
              </div>
              <div>
                <dt>Rebuilt at</dt>
                <dd>{semanticIndex.rebuiltAt ? new Date(semanticIndex.rebuiltAt).toLocaleString() : "—"}</dd>
              </div>
              <div>
                <dt>Weak facets</dt>
                <dd className="num">{weakFacets.length}</dd>
              </div>
              <div>
                <dt>OLM concepts</dt>
                <dd className="num">{concepts.length}</dd>
              </div>
              <div>
                <dt>Index status</dt>
                <dd>{semanticIndex.status}</dd>
              </div>
            </dl>
          </div>
        </details>
      </div>
    </div>
  );
}
