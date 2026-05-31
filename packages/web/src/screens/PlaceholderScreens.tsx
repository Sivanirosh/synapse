// Insights and Chat are real destinations whose wiring lands with the local
// HTTP server (plan Phase 1/5/6). Until then they state honestly what is coming
// and what it will show, rather than faking charts or a working chat.
import { Icon } from "../components/Icon";

export function InsightsScreen() {
  return (
    <div className="stack" style={{ maxWidth: "62ch" }}>
      <div>
        <p className="t-label">Insights</p>
        <h2 className="t-headline" style={{ marginTop: 6 }}>Statistics &amp; Open Learner Model</h2>
      </div>
      <div className="panel" style={{ padding: "var(--s5)" }}>
        <span className="chip"><Icon name="insights" size={14} /> Wired next</span>
        <p className="t-body" style={{ marginTop: "var(--s3)" }}>
          This view reads projections from the local server: observed retention against FSRS predicted
          retrievability, calibration rate and prompt-rejection reasons, weak Retrieval Facets, and a
          per-Concept mastery model with its evidence trace. It never penalises memory for a bad prompt,
          and it encodes meaning with shape and value, not colour alone.
        </p>
        <ul className="muted" style={{ marginTop: "var(--s3)", paddingLeft: "1.1rem", lineHeight: 1.9 }}>
          <li>Retention vs predicted retrievability, per context</li>
          <li>Calibration burden and rejection reasons</li>
          <li>Concept mastery with a readable evidence trace</li>
        </ul>
      </div>
    </div>
  );
}

export function ChatScreen() {
  return (
    <div className="stack" style={{ maxWidth: "62ch" }}>
      <div>
        <p className="t-label">Chat</p>
        <h2 className="t-headline" style={{ marginTop: 6 }}>Study-context chat</h2>
      </div>
      <div className="panel" style={{ padding: "var(--s5)" }}>
        <span className="chip"><Icon name="chat" size={14} /> Wired next</span>
        <p className="t-body" style={{ marginTop: "var(--s3)" }}>
          Grounded, tool-governed conversation scoped to a Study Context: it reads permitted state through
          Read tools, drafts through Proposal tools, and asks for approval before any Commit. When you ask
          for an answer mid-study, it reuses the Learning Copilot pedagogy loop rather than just telling you.
        </p>
        <div className="row" style={{ marginTop: "var(--s4)", alignItems: "stretch", gap: "var(--s2)", opacity: 0.6 }}>
          <input
            type="text"
            disabled
            aria-label="Chat composer (available once wired)"
            placeholder="Ask about this context…"
            style={{
              flex: 1,
              font: "inherit",
              padding: "11px 14px",
              borderRadius: "var(--syn-r-control)",
              border: "1px solid var(--syn-border-strong)",
              background: "var(--syn-panel)",
              color: "var(--syn-ink)"
            }}
          />
          <button type="button" className="btn btn--accent" disabled>Send</button>
        </div>
      </div>
    </div>
  );
}
