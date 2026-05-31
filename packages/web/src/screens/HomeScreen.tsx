import { translate, type InterfaceLocale } from "@synapse/ui-system";
import { Icon } from "../components/Icon";
import type { Dashboard } from "../data/model";

export function HomeScreen({
  dashboard,
  locale,
  onStartReview
}: {
  readonly dashboard: Dashboard;
  readonly locale: InterfaceLocale;
  readonly onStartReview: (contextId: string) => void;
}) {
  const primary = dashboard.contexts.find((context) => context.id === dashboard.primaryContextId);

  return (
    <div className="stack">
      <section className="between" style={{ alignItems: "flex-end", flexWrap: "wrap", gap: "var(--s4)" }}>
        <div>
          <p className="t-label">Study desk</p>
          <h2 className="t-display" style={{ marginTop: 6 }}>
            <span className="num">{dashboard.dueTotal}</span> cards ready to review.
          </h2>
        </div>
        {primary && (
          <button type="button" className="btn btn--accent" style={{ padding: "13px 22px", fontSize: "1.02rem" }} onClick={() => onStartReview(primary.id)}>
            <Icon name="review" size={18} />
            {translate("studyNow", locale)}
          </button>
        )}
      </section>

      <section aria-label="Learning health" className="stat-grid">
        {dashboard.stats.map((stat) => (
          <div key={stat.key} className="panel stat">
            <p className="t-label">{stat.label}</p>
            <p className="v num">{stat.value}</p>
          </div>
        ))}
      </section>

      <section aria-labelledby="contexts-title" className="stack" style={{ gap: "var(--s3)" }}>
        <h3 id="contexts-title" className="t-label">Study contexts</h3>
        <div className="panel">
          {dashboard.contexts.map((ctx, index) => (
            <div
              key={ctx.id}
              className="between"
              style={{ padding: "15px 18px", borderBottom: index < dashboard.contexts.length - 1 ? "1px solid var(--syn-border)" : undefined }}
            >
              <div style={{ minWidth: 0 }}>
                <p className="t-body" style={{ fontWeight: 580 }}>{ctx.name}</p>
                <p className="faint num" style={{ fontSize: "0.82rem", marginTop: 2 }}>
                  {ctx.facets} facets · {Math.round(ctx.retention * 100)}% retention · {ctx.mode === "course-exam" ? "course / exam" : "personal"}
                </p>
              </div>
              {ctx.due > 0 ? (
                <button type="button" className="btn btn--sm" onClick={() => onStartReview(ctx.id)}>
                  Review <span className="num">{ctx.due}</span>
                  <Icon name="arrow-right" size={16} />
                </button>
              ) : (
                <span className="chip" aria-label="No cards due">
                  <Icon name="check" size={14} /> clear
                </span>
              )}
            </div>
          ))}
        </div>
      </section>

      <section aria-labelledby="recent-title" className="stack" style={{ gap: "var(--s2)" }}>
        <h3 id="recent-title" className="t-label">Recent</h3>
        {dashboard.recent.map((line) => (
          <p key={line} className="muted" style={{ fontSize: "0.9rem", display: "flex", gap: "var(--s2)" }}>
            <span className="dot" style={{ marginTop: 8 }} aria-hidden="true" />
            {line}
          </p>
        ))}
      </section>
    </div>
  );
}
