import { useEffect, useState } from "react";
import type { CSSProperties } from "react";
import { ChevronDown } from "lucide-react";
import { EmptyState, LoadingState, RecoveryNotice } from "../components/UxState";
import { dataClient } from "../data/client";
import { classifyRecovery, errorMessage, type RecoveryKind } from "../data/recovery";
import type { InsightsView } from "../data/types";
import { Button } from "@/components/ui/button";
import {
  buildVerdictLine,
  classifyCell,
  computeOverallMastery,
  fmtPct,
  getRankGlyphPattern,
} from "./insightsUtils";

// ─── Pixel language mini-components ─────────────────────────────────────────

// 3×3 decorative geo-mark. All pixels are aria-hidden — purely visual accent.
const GEO_CROSS: readonly (0 | 1)[] = [0, 1, 0, 1, 1, 1, 0, 1, 0];
const GEO_CORNER: readonly (0 | 1)[] = [1, 1, 0, 1, 0, 0, 0, 0, 0];

function GeoMark({ pattern }: { readonly pattern: readonly (0 | 1)[] }) {
  return (
    <div className="geo-mark" aria-hidden>
      {pattern.map((filled, i) => (
        <span
          key={i}
          className={`geo-mark__cell ${
            filled ? "geo-mark__cell--filled" : "geo-mark__cell--empty"
          }`}
        />
      ))}
    </div>
  );
}

// 10×10 hero mastery matrix. `pct` is 0–100 (integer percent).
function HeroMatrix({ pct }: { readonly pct: number }) {
  const filled = Math.min(100, Math.round(pct));
  return (
    <div
      className="grid flex-shrink-0 gap-0.5"
      style={{ gridTemplateColumns: "repeat(10, minmax(0, 1fr))", width: "min(100%, 220px)" }}
      aria-label={`${pct}% mastery — pixel matrix`}
    >
      {Array.from({ length: 100 }, (_, i) => (
        <span
          key={i}
          className={`block aspect-square rounded-sm insights-cell${i < filled ? " is-filled" : ""}`}
          style={{ "--cell-i": String(i) } as CSSProperties}
          aria-hidden
        />
      ))}
    </div>
  );
}

// 20-cell hatch strip. `pct` is 0–100.
function PixelStrip({ pct }: { readonly pct: number }) {
  const CELLS = 20;
  return (
    <div
      className="grid w-full gap-0.5"
      style={{ gridTemplateColumns: `repeat(${CELLS}, minmax(0, 1fr))` }}
      aria-label={`${Math.round(pct)}% mastery`}
    >
      {Array.from({ length: CELLS }, (_, i) => {
        const fill = classifyCell(i + 1, pct);
        return (
          <span
            key={i}
            className={[
              "block h-3 rounded-sm insights-cell",
              fill.state === "full" ? "is-filled" : "",
              fill.state === "partial" ? "is-partial" : "",
            ]
              .filter(Boolean)
              .join(" ")}
            style={
              {
                "--cell-i": String(i),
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
  );
}

// 3×3 glyph: rank N → N filled cells in a distinctive pattern.
function RankGlyph({ rank }: { readonly rank: number }) {
  const pattern = getRankGlyphPattern(rank);
  return (
    <div
      className="grid flex-shrink-0 gap-0.5"
      style={{ gridTemplateColumns: "repeat(3, minmax(0, 1fr))", width: 22 }}
      aria-hidden
    >
      {pattern.map((filled, i) => (
        <span
          key={i}
          className={`block aspect-square rounded-sm insights-cell${filled ? " is-filled" : ""}`}
        />
      ))}
    </div>
  );
}

// Single KPI stat box.
function StatBox({
  label,
  value,
}: {
  readonly label: string;
  readonly value: number | string;
}) {
  return (
    <div className="rounded-xl border bg-card p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-foreground">
        {value}
      </p>
    </div>
  );
}

// ─── Main screen ─────────────────────────────────────────────────────────────

export function InsightsScreen({
  studyContextId,
}: {
  readonly studyContextId: string;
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

  const concepts = insights?.openLearnerModel.concepts ?? [];
  const weakFacets = insights?.statistics.weakRetrievalFacets ?? [];
  const overallMastery = computeOverallMastery(concepts);
  const verdictLine = buildVerdictLine(weakFacets.length);

  const sortedConcepts = [...concepts].sort(
    (a, b) => (a.masteryScore ?? 0) - (b.masteryScore ?? 0)
  );
  const topWeak = weakFacets.slice(0, 5);

  return (
    <div className="mx-auto flex w-full max-w-[900px] flex-col gap-10 px-4 py-8">

      {/* ── Page header ── */}
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">
          Learning signals
        </p>
        <h2 className="mt-1 text-3xl font-black tracking-tight text-foreground">{verdictLine}</h2>
      </header>

      {error && (
        <RecoveryNotice
          kind={errorKind}
          detail={error}
          compact
          onRetry={() => void rebuild()}
        />
      )}

      {insights && (
        <>
          {/* ── Hero: mastery value + 10×10 matrix ── */}
          <section
            className="relative pl-7"
            aria-label="Overall mastery"
          >
            <div className="absolute left-0 top-0">
              <GeoMark pattern={GEO_CORNER} />
            </div>
            <div className="flex flex-col gap-8 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex flex-col gap-3">
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                  Overall mastery
                </p>
                <div className="flex items-start gap-0.5">
                  <span className="font-mono text-7xl font-black leading-none tabular-nums text-foreground">
                    {overallMastery}
                  </span>
                  <span className="mt-3 text-2xl font-bold text-muted-foreground">%</span>
                </div>
                <p className="max-w-xs text-sm leading-relaxed text-muted-foreground">
                  Open Learner Model across {concepts.length} concept
                  {concepts.length !== 1 ? "s" : ""} in this deck.
                  {" "}{verdictLine}
                </p>
              </div>
              <HeroMatrix pct={overallMastery} />
            </div>
          </section>

          {/* ── Deck stat strip ── */}
          <section
            className="grid grid-cols-2 gap-3 sm:grid-cols-4"
            aria-label="Deck statistics"
          >
            <StatBox label="Due" value={insights.statistics.dueCount} />
            <StatBox label="Reviews" value={insights.statistics.reviewVolume} />
            <StatBox
              label="Retention"
              value={fmtPct(insights.statistics.observedRetention.rate)}
            />
            <StatBox
              label="Calibration"
              value={fmtPct(insights.statistics.calibrationRate.rate)}
            />
          </section>

          {/* ── Learning progress (OLM concept bars) ── */}
          {sortedConcepts.length > 0 ? (
            <section aria-label="Learning progress">
              <div className="mb-5 flex items-start gap-3">
                <GeoMark pattern={GEO_CROSS} />
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                    Learning progress
                  </p>
                  <p className="mt-0.5 text-sm text-muted-foreground">
                    {sortedConcepts.length} concept{sortedConcepts.length !== 1 ? "s" : ""}, weakest
                    first.
                  </p>
                </div>
              </div>
              <div className="flex flex-col gap-5">
                {sortedConcepts.map((concept) => {
                  const pct =
                    concept.masteryScore == null
                      ? 0
                      : Math.round(concept.masteryScore * 100);
                  return (
                    <article key={concept.conceptId} className="flex flex-col gap-2">
                      <div className="flex items-baseline justify-between gap-3">
                        <h3 className="text-sm font-semibold text-foreground">
                          {concept.label}
                        </h3>
                        <span className="shrink-0 font-mono text-sm tabular-nums text-muted-foreground">
                          {concept.masteryScore == null ? "—" : `${pct}%`}
                        </span>
                      </div>
                      <PixelStrip pct={pct} />
                      <p className="text-xs text-muted-foreground">
                        {concept.ratifiedFacetCount} review card
                        {concept.ratifiedFacetCount !== 1 ? "s" : ""} ·{" "}
                        {concept.evidenceTraceIds.memory.length} memory ratings
                      </p>
                    </article>
                  );
                })}
              </div>
            </section>
          ) : (
            <EmptyState
              title="No learning progress yet"
              body="Approve Draft Cards and review them to build this Deck's Insights."
            />
          )}

          {/* ── Top weak signals ── */}
          {topWeak.length > 0 && (
            <section aria-label="Weak signals">
              <div className="mb-5 flex items-start gap-3">
                <GeoMark pattern={GEO_CORNER} />
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                    Weak signals
                  </p>
                  <p className="mt-0.5 text-sm text-muted-foreground">
                    Top {topWeak.length} facet{topWeak.length !== 1 ? "s" : ""} with weak
                    retrieval.
                  </p>
                </div>
              </div>
              <div className="flex flex-col gap-2">
                {topWeak.map((facet, idx) => (
                  <div
                    key={facet.retrievalFacetId}
                    className="flex items-start gap-3 rounded-lg border bg-card px-4 py-3"
                  >
                    <RankGlyph rank={idx + 1} />
                    <div className="flex flex-col gap-0.5">
                      <p className="text-sm font-medium leading-snug text-foreground">
                        {facet.reasons[0] ?? facet.retrievalFacetId}
                      </p>
                      {facet.reasons.length > 1 && (
                        <p className="text-xs text-muted-foreground">
                          {facet.reasons.slice(1).join(" · ")}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* ── Developer diagnostics ── */}
          <details className="group rounded-xl border bg-card">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-5 py-4 text-sm font-semibold text-foreground">
              Developer Diagnostics
              <ChevronDown className="size-4 text-muted-foreground transition-transform group-open:rotate-180" />
            </summary>
            <div className="flex flex-wrap items-center justify-between gap-3 px-5 pb-5">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  Semantic Memory Index
                </p>
                <p className="mt-1 font-medium text-foreground">
                  {insights.semanticIndex.status} ·{" "}
                  <span className="tabular-nums">{insights.semanticIndex.recordCount}</span>{" "}
                  records
                </p>
              </div>
              <Button
                variant="outline"
                type="button"
                onClick={() => void rebuild()}
                disabled={rebuilding}
              >
                {rebuilding ? "Rebuilding…" : "Rebuild index"}
              </Button>
            </div>
          </details>
        </>
      )}
    </div>
  );
}
