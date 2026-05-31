import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import type { ChatTurnEvent } from "@synapse/contracts";
import { Icon } from "../components/Icon";
import { InlineMessageText } from "../components/InlineMessageText";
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
  const [sending, setSending] = useState(false);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end", behavior: "smooth" });
  }, [turns.length, sending]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await sendDraft();
  }

  async function sendDraft() {
    const text = draft.trim();
    if (!text || sending) return;
    setError(null);
    setTurns((current) => [...current, { role: "learner", text }]);
    setDraft("");
    setSending(true);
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
    } finally {
      setSending(false);
    }
  }

  function handleComposerKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void sendDraft();
    }
  }

  async function sendSuggestion(text: string) {
    if (sending) return;
    setDraft(text);
    setError(null);
    setTurns((current) => [...current, { role: "learner", text }]);
    setDraft("");
    setSending(true);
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
    } finally {
      setSending(false);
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
    <div className="chat-page">
      <header className="chat-page__header">
        <div>
          <p className="t-label">Chat</p>
          <h2 className="t-headline">Study-context chat</h2>
        </div>
        <span className="chip"><Icon name="chat" size={14} /> Grounded runtime</span>
      </header>

      <section className="chat-conversation" aria-label="Study-context conversation">
        <div className="chat-conversation__inner" role="log" aria-live="polite">
          {turns.length === 0 ? (
            <div className="chat-empty-state">
              <span className="chat-empty-state__mark" aria-hidden="true">Sy</span>
              <h3 className="t-headline">How can I help with this context?</h3>
              <p className="muted">
                Ask for a grounded explanation, a misconception check, or a proposal you can ratify later.
              </p>
              <div className="chat-suggestion-grid" aria-label="Suggested chat prompts">
                {CHAT_SUGGESTIONS.map((suggestion) => (
                  <button key={suggestion} type="button" onClick={() => void sendSuggestion(suggestion)} disabled={sending}>
                    {suggestion}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            turns.map((turn, index) => (
              <article key={index} className={`chat-message-row chat-message-row--${turn.role}`}>
                {turn.role === "assistant" && <span className="chat-message-avatar" aria-hidden="true">Sy</span>}
                <div className="chat-message-content">
                  <InlineMessageText text={turn.text} />
                  {turn.events && <ChatEventPills events={turn.events} />}
                </div>
              </article>
            ))
          )}
          {sending && (
            <article className="chat-message-row chat-message-row--assistant">
              <span className="chat-message-avatar" aria-hidden="true">Sy</span>
              <div className="chat-message-content chat-message-content--thinking">
                <span /> <span /> <span />
              </div>
            </article>
          )}
          <div ref={endRef} />
        </div>
      </section>

      <footer className="chat-composer-wrap">
        {error && <p className="authoring-error" role="alert">{error}</p>}
        <form className="chat-tab-composer" onSubmit={submit}>
          <textarea
            aria-label="Chat composer"
            placeholder="Message Synapse..."
            rows={1}
            value={draft}
            disabled={sending}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={handleComposerKeyDown}
          />
          <button type="submit" className="chat-send-button" aria-label="Send" disabled={!draft.trim() || sending}>
            <Icon name="arrow-right" size={17} />
          </button>
        </form>
        <div className="chat-composer-meta">
          <button type="button" className="btn btn--sm" onClick={() => void routeVoice()}>
            Route voice transcript
          </button>
          {voiceResult && <span className="chip chip--accent">Voice {voiceResult.status} to {voiceResult.target}</span>}
        </div>
      </footer>
    </div>
  );
}

const CHAT_SUGGESTIONS = [
  "What should I review next?",
  "Explain my weakest concept",
  "Turn this misconception into a card"
] as const;

function ChatEventPills({ events }: { readonly events: readonly ChatTurnEvent[] }) {
  const labels = events.flatMap((event) => chatEventLabels(event));
  if (!labels.length) return null;
  return (
    <div className="chat-event-pills">
      {labels.map((label, index) => <span key={`${label}_${index}`} className="chip">{label}</span>)}
    </div>
  );
}

function chatEventLabels(event: ChatTurnEvent): readonly string[] {
  if (event.kind === "tool-result") return [event.toolName === "sourceContext.read" ? "Read context" : event.toolName];
  if (event.kind === "proposal") return ["Proposal", "Ratification required"];
  if (event.kind === "approval-request") return ["Ratification required"];
  if (event.kind === "tutor-turn") return ["Tutor move"];
  return [];
}
