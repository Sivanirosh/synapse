import { useEffect, useState } from "react";
import { Icon } from "../components/Icon";
import { EmptyState, LoadingState, RecoveryNotice } from "../components/UxState";
import { dataClient } from "../data/client";
import { classifyRecovery, errorMessage, type RecoveryKind } from "../data/recovery";
import type { InsightsView } from "../data/types";

export function InsightsScreen({ studyContextId }: { readonly studyContextId: string }) {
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

  if (!insights && !error) return <LoadingState title="Loading Insights" body="Synapse is reading Review history for this Deck." />;

  return (
    <div className="stack">
      <div>
        <p className="t-label">Insights</p>
        <h2 className="t-headline" style={{ marginTop: 6 }}>Insights</h2>
      </div>
      {error && <RecoveryNotice kind={errorKind} detail={error} compact onRetry={rebuild} />}
      {insights && (
        <section className="stat-grid" aria-label="Deck Insights">
          <div className="panel stat">
            <p className="t-label">Due</p>
            <p className="v num">{insights.statistics.dueCount}</p>
          </div>
          <div className="panel stat">
            <p className="t-label">Reviews</p>
            <p className="v num">{insights.statistics.reviewVolume}</p>
          </div>
          <div className="panel stat">
            <p className="t-label">Retention</p>
            <p className="v num">{Math.round(insights.statistics.observedRetention.rate * 100)}%</p>
          </div>
          <div className="panel stat">
            <p className="t-label">Prompt feedback</p>
            <p className="v num">{Math.round(insights.statistics.calibrationRate.rate * 100)}%</p>
          </div>
        </section>
      )}
      <div className="panel" style={{ padding: "var(--s5)" }}>
        <span className="chip"><Icon name="insights" size={14} /> Learning progress</span>
        {insights?.openLearnerModel.concepts.length ? (
          <div className="candidate-list" style={{ marginTop: "var(--s3)" }}>
            {insights.openLearnerModel.concepts.map((concept) => (
              <article key={concept.conceptId} className="candidate-row">
                <div className="candidate-row__head">
                  <span className="chip chip--accent">{concept.ratifiedFacetCount} Review Cards</span>
                  <span className="chip">Mastery {concept.masteryScore == null ? "-" : `${Math.round(concept.masteryScore * 100)}%`}</span>
                </div>
                <h3 className="t-title">{concept.label}</h3>
                <p className="muted">
                  Review history: {concept.evidenceTraceIds.memory.length} memory ratings, {concept.evidenceTraceIds.calibration.length} prompt flags.
                </p>
              </article>
            ))}
          </div>
        ) : (
          <EmptyState
            title="No learning progress yet"
            body="Approve Draft Cards and review them to build this Deck's Insights."
          />
        )}
      </div>
      <details className="panel developer-diagnostics" style={{ padding: "var(--s5)" }}>
        <summary>Developer Diagnostics</summary>
        <div className="between">
          <div>
            <p className="t-label">Semantic Memory Index</p>
            <p className="t-title">{insights?.semanticIndex.status ?? "unknown"} · <span className="num">{insights?.semanticIndex.recordCount ?? 0}</span> records</p>
          </div>
          <button type="button" className="btn" onClick={() => void rebuild()} disabled={rebuilding}>
            {rebuilding ? "Rebuilding" : "Rebuild index"}
          </button>
        </div>
      </details>
    </div>
  );
}
