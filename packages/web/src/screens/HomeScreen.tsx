import { translate, type InterfaceLocale } from "@synapse/ui-system";
import { Icon } from "../components/Icon";
import type { Dashboard, StudyContextSummary } from "../data/model";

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
  const nextContext = primary && primary.due > 0
    ? primary
    : dashboard.contexts.find((context) => context.due > 0) ?? primary;
  const dueNoun = dashboard.dueTotal === 1 ? "card" : "cards";

  return (
    <div className="home-page">
      <section className="panel panel--raised home-hero" aria-labelledby="home-title">
        <div className="home-hero__copy">
          <p className="t-label">Study desk</p>
          <h2 id="home-title" className="t-display">
            <span className="num">{dashboard.dueTotal}</span> {dueNoun} ready
          </h2>
          <p className="muted measure">
            {nextContext
              ? `Start with ${nextContext.name}. Synapse will keep scheduling, feedback, and learner evidence behind the local API.`
              : "No review is due right now. Add source material or come back when the scheduler opens the next session."}
          </p>
          <div className="home-hero__meta" aria-label="Current study state">
            {nextContext && <span className="chip">{nextContext.name}</span>}
            {nextContext && <span className="chip">{nextContext.studyLanguage}</span>}
            <span className="chip chip--accent num">{dashboard.dueTotal} due now</span>
          </div>
        </div>

        {nextContext && (
          <div className="home-hero__action">
            <button type="button" className="btn btn--accent home-primary-action" onClick={() => onStartReview(nextContext.id)}>
              <Icon name="review" size={18} />
              {translate("studyNow", locale)}
            </button>
            <p className="faint">Memory outcomes update FSRS after each answer.</p>
          </div>
        )}
      </section>

      <div className="home-grid">
        <div className="home-main stack">
          <section aria-label="Learning health" className="panel home-metric-strip">
            {dashboard.stats.map((stat) => (
              <div key={stat.key} className="home-metric">
                <p className="t-label">{stat.label}</p>
                <p className="home-metric__value num">{stat.value}</p>
              </div>
            ))}
          </section>

          <section aria-labelledby="contexts-title" className="panel home-context-panel">
            <div className="home-section-head">
              <div>
                <p className="t-label">Study contexts</p>
                <h3 id="contexts-title" className="t-title">Review queues</h3>
              </div>
              <span className="chip num">{dashboard.contexts.length} active</span>
            </div>
            <div className="home-context-list">
              {dashboard.contexts.map((ctx) => (
                <ContextRow key={ctx.id} context={ctx} onStartReview={onStartReview} />
              ))}
            </div>
          </section>
        </div>

        <aside className="panel home-recent-panel" aria-labelledby="recent-title">
          <div className="home-section-head">
            <div>
              <p className="t-label">Recent</p>
              <h3 id="recent-title" className="t-title">Evidence trail</h3>
            </div>
          </div>
          <ul className="home-recent-list">
            {dashboard.recent.map((line) => (
              <li key={line}>
                <span className="dot" aria-hidden="true" />
                <p className="muted">{line}</p>
              </li>
            ))}
          </ul>
        </aside>
      </div>
    </div>
  );
}

function ContextRow({
  context,
  onStartReview
}: {
  readonly context: StudyContextSummary;
  readonly onStartReview: (contextId: string) => void;
}) {
  const retention = Math.round(context.retention * 100);
  const mode = context.mode === "course-exam" ? "Course exam" : "Personal";

  return (
    <article className="home-context-row">
      <div className="home-context-row__main">
        <span className="home-context-mark" aria-hidden="true">
          <Icon name={context.due > 0 ? "review" : "check"} size={16} />
        </span>
        <div className="home-context-copy">
          <h4 className="t-title">{context.name}</h4>
          <p className="faint num">
            {context.facets} facets · {retention}% retention · {mode}
          </p>
        </div>
      </div>

      <div className="home-context-state">
        <div className="retention-meter" aria-label={`${context.name} retention ${retention}%`}>
          <span style={{ width: `${retention}%` }} />
        </div>
        {context.due > 0 ? (
          <button type="button" className="btn btn--sm" onClick={() => onStartReview(context.id)}>
            Review <span className="num">{context.due}</span>
            <Icon name="arrow-right" size={16} />
          </button>
        ) : (
          <span className="chip" aria-label={`${context.name} has no cards due`}>
            <Icon name="check" size={14} /> Clear
          </span>
        )}
      </div>
    </article>
  );
}
