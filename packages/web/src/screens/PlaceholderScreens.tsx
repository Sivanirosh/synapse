import { useEffect, useState, type FormEvent } from "react";
import type { ChatTurnEvent } from "@synapse/contracts";
import { Icon } from "../components/Icon";
import { dataClient } from "../data/client";
import type { InsightsView, VoiceTranscriptRouteResult } from "../data/types";

export function InsightsScreen({ studyContextId }: { readonly studyContextId: string }) {
  const [insights, setInsights] = useState<InsightsView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [rebuilding, setRebuilding] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const next = await dataClient.getInsights(studyContextId);
        if (!cancelled) setInsights(next);
      } catch (caught) {
        if (!cancelled) setError(caught instanceof Error ? caught.message : "Insights failed to load");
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
      setError(caught instanceof Error ? caught.message : "Semantic Memory rebuild failed");
    } finally {
      setRebuilding(false);
    }
  }

  if (!insights && !error) return <div className="panel loading-panel">Loading Statistics and Open Learner Model...</div>;

  return (
    <div className="stack">
      <div>
        <p className="t-label">Insights</p>
        <h2 className="t-headline" style={{ marginTop: 6 }}>Statistics &amp; Open Learner Model</h2>
      </div>
      {error && <p className="authoring-error" role="alert">{error}</p>}
      {insights && (
        <section className="stat-grid" aria-label="Backend statistics">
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
            <p className="t-label">Calibration</p>
            <p className="v num">{Math.round(insights.statistics.calibrationRate.rate * 100)}%</p>
          </div>
        </section>
      )}
      <div className="panel" style={{ padding: "var(--s5)" }}>
        <span className="chip"><Icon name="insights" size={14} /> Open Learner Model</span>
        {insights?.openLearnerModel.concepts.length ? (
          <div className="candidate-list" style={{ marginTop: "var(--s3)" }}>
            {insights.openLearnerModel.concepts.map((concept) => (
              <article key={concept.conceptId} className="candidate-row">
                <div className="candidate-row__head">
                  <span className="chip chip--accent">{concept.ratifiedFacetCount} facets</span>
                  <span className="chip">Mastery {concept.masteryScore == null ? "-" : `${Math.round(concept.masteryScore * 100)}%`}</span>
                </div>
                <h3 className="t-title">{concept.label}</h3>
                <p className="muted">Evidence traces: {concept.evidenceTraceIds.memory.length} memory, {concept.evidenceTraceIds.calibration.length} calibration.</p>
              </article>
            ))}
          </div>
        ) : (
          <p className="muted" style={{ marginTop: "var(--s3)" }}>No learner-model concepts yet. Ratify and review cards to populate this view.</p>
        )}
      </div>
      <div className="panel" style={{ padding: "var(--s5)" }}>
        <div className="between">
          <div>
            <p className="t-label">Semantic Memory Index</p>
            <p className="t-title">{insights?.semanticIndex.status ?? "unknown"} · <span className="num">{insights?.semanticIndex.recordCount ?? 0}</span> records</p>
          </div>
          <button type="button" className="btn" onClick={() => void rebuild()} disabled={rebuilding}>
            {rebuilding ? "Rebuilding" : "Rebuild index"}
          </button>
        </div>
      </div>
    </div>
  );
}

export function ChatScreen({ studyContextId }: { readonly studyContextId: string }) {
  const [draft, setDraft] = useState("");
  const [turns, setTurns] = useState<readonly { readonly role: "learner" | "assistant"; readonly text: string; readonly events?: readonly ChatTurnEvent[] }[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [voiceResult, setVoiceResult] = useState<VoiceTranscriptRouteResult | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = draft.trim();
    if (!text) return;
    setError(null);
    setTurns((current) => [...current, { role: "learner", text }]);
    setDraft("");
    try {
      const response = await dataClient.sendChatTurn(studyContextId, text);
      const grounded = response.events.find((item) => item.kind === "grounded-response");
      setTurns((current) => [
        ...current,
        {
          role: "assistant",
          text: grounded?.kind === "grounded-response" ? grounded.text : "The runtime returned tool events without a direct answer.",
          events: response.events
        }
      ]);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Chat turn failed");
    }
  }

  async function routeVoice() {
    const result = await dataClient.routeVoiceTranscript({
      target: "chat",
      studyContextId,
      threadId: "chat-tab",
      text: "Explain my latest weak concept."
    });
    setVoiceResult(result);
  }

  return (
    <div className="stack" style={{ maxWidth: "72ch" }}>
      <div>
        <p className="t-label">Chat</p>
        <h2 className="t-headline" style={{ marginTop: 6 }}>Study-context chat</h2>
      </div>
      <div className="panel" style={{ padding: "var(--s5)" }}>
        <span className="chip"><Icon name="chat" size={14} /> Grounded runtime</span>
        <div className="chat-dock__body" style={{ position: "relative", height: 300, marginTop: "var(--s3)" }}>
          {turns.length === 0 ? <p className="muted">Ask a grounded question about this Study Context.</p> : null}
          {turns.map((turn, index) => (
            <div key={index} className={`chat-turn chat-turn--${turn.role}`}>
              <p>{turn.text}</p>
              {turn.events?.map((event, eventIndex) => <span key={eventIndex} className="chip">{event.kind}</span>)}
            </div>
          ))}
        </div>
        {error && <p className="authoring-error" role="alert">{error}</p>}
        <form className="row" style={{ marginTop: "var(--s4)", alignItems: "stretch", gap: "var(--s2)" }} onSubmit={submit}>
          <input
            type="text"
            aria-label="Chat composer"
            placeholder="Ask about this context..."
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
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
          <button type="submit" className="btn btn--accent" disabled={!draft.trim()}>Send</button>
        </form>
        <div className="between" style={{ marginTop: "var(--s3)", gap: "var(--s3)" }}>
          <button type="button" className="btn btn--sm" onClick={() => void routeVoice()}>
            Route voice transcript
          </button>
          {voiceResult && <span className="chip chip--accent">Voice {voiceResult.status} to {voiceResult.target}</span>}
        </div>
      </div>
    </div>
  );
}
