import { useState, type FormEvent } from "react";
import type { ChatDockThread, ChatTurnEvent, ChatTurnResponse } from "@synapse/contracts";
import type { ChatDockTurn } from "../data/model";
import { Icon } from "./Icon";

export function ChatDock({
  open,
  thread,
  notice,
  turns,
  onClose,
  onSend
}: {
  readonly open: boolean;
  readonly thread: ChatDockThread | null;
  readonly notice?: string | null;
  readonly turns: readonly ChatDockTurn[];
  readonly onClose: () => void;
  readonly onSend: (message: string) => ChatTurnResponse | Promise<ChatTurnResponse>;
}) {
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open || !thread) return null;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const message = draft.trim();
    if (!message) return;
    setSending(true);
    setError(null);
    try {
      await onSend(message);
      setDraft("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Chat turn failed");
    } finally {
      setSending(false);
    }
  }

  return (
    <aside className="chat-dock" aria-label="Chat Dock" aria-live="polite">
      <header className="chat-dock__head">
        <div>
          <p className="t-label">{thread.mode === "review_follow_up" ? "Review follow-up" : "Context chat"}</p>
          <h2 className="t-title">{thread.title}</h2>
        </div>
        <button type="button" className="btn btn--ghost btn--sm" aria-label="Close chat dock" onClick={onClose}>
          <Icon name="close" size={16} />
        </button>
      </header>

      <div className="chat-dock__meta">
        {thread.anchor ? (
          <>
            <span className="chip chip--accent">Feedback verdict</span>
            <span className="chip">Answer key</span>
            <span className="chip">Source anchored</span>
          </>
        ) : (
          <span className="chip">Context-only</span>
        )}
      </div>

      {notice && <p className="chat-dock__notice">{notice}</p>}
      {error && <p className="chat-dock__notice" role="alert">{error}</p>}

      <div className="chat-dock__body">
        {turns.map((turn) => (
          <div key={turn.id} className={`chat-turn chat-turn--${turn.role}`}>
            <p>{turn.text}</p>
            {turn.events?.length ? <ChatEvents events={turn.events} /> : null}
          </div>
        ))}
      </div>

      <form className="chat-dock__composer" onSubmit={submit}>
        <input
          aria-label="Chat Dock message"
          value={draft}
          placeholder="Ask a grounded follow-up..."
          onChange={(event) => setDraft(event.target.value)}
        />
        <button type="submit" className="btn btn--accent" disabled={!draft.trim() || sending}>
          {sending ? "Sending" : "Send"}
        </button>
      </form>
    </aside>
  );
}

function ChatEvents({ events }: { readonly events: readonly ChatTurnEvent[] }) {
  return (
    <div className="chat-events">
      {events.map((event, index) => {
        if (event.kind === "grounded-response") {
          return <span key={index} className="chip">Grounded</span>;
        }
        if (event.kind === "proposal") {
          return <span key={index} className="chip chip--accent">Proposal requires ratification</span>;
        }
        if (event.kind === "approval-request") {
          return <span key={index} className="chip">Approval required</span>;
        }
        if (event.kind === "tool-result") {
          return <span key={index} className="chip">Read tool</span>;
        }
        return <span key={index} className="chip">Tutor turn</span>;
      })}
    </div>
  );
}
