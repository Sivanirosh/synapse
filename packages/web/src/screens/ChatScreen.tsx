import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import type { ChatTurnEvent, LocalModelHealthStatus, LocalModelRuntimeStatus, ModelConnectionConfig } from "@synapse/contracts";
import { ChatMarkdown } from "../components/ChatMarkdown";
import { Icon } from "../components/Icon";
import { RecoveryNotice } from "../components/UxState";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { toLearnerFacingText } from "../components/InlineMessageText";
import { dataClient } from "../data/client";
import { classifyRecovery, errorMessage, type RecoveryKind } from "../data/recovery";
import type { VoiceTranscriptRouteResult } from "../data/types";

type ChatTurn = {
  readonly id: string;
  readonly role: "learner" | "assistant";
  readonly text: string;
  readonly events?: readonly ChatTurnEvent[];
  readonly createdAt: string;
  readonly latencyMs?: number;
};

export function ChatScreen({
  studyContextId,
  localModel,
  localModelChecking,
  modelConnection,
  localModelRuntime,
  onCheckModel
}: {
  readonly studyContextId: string;
  readonly localModel: LocalModelHealthStatus | null;
  readonly localModelChecking: boolean;
  readonly modelConnection: ModelConnectionConfig | null;
  readonly localModelRuntime: LocalModelRuntimeStatus | null;
  readonly onCheckModel: () => void | Promise<void>;
}) {
  const [draft, setDraft] = useState("");
  const [turns, setTurns] = useState<readonly ChatTurn[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [errorKind, setErrorKind] = useState<RecoveryKind>("unknown");
  const [voiceResult, setVoiceResult] = useState<VoiceTranscriptRouteResult | null>(null);
  const [sending, setSending] = useState(false);
  const [copiedTurnId, setCopiedTurnId] = useState<string | null>(null);
  const [nearBottom, setNearBottom] = useState(true);
  const composingRef = useRef(false);
  const conversationRef = useRef<HTMLElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    textarea.style.height = "auto";
    textarea.style.height = `${Math.min(textarea.scrollHeight, 180)}px`;
  }, [draft]);

  useEffect(() => {
    const conversation = conversationRef.current;
    if (!conversation) return;

    const handleScroll = () => {
      const distanceFromBottom = conversation.scrollHeight - conversation.clientHeight - conversation.scrollTop;
      setNearBottom(distanceFromBottom < 140);
    };

    conversation.addEventListener("scroll", handleScroll, { passive: true });
    handleScroll();
    return () => conversation.removeEventListener("scroll", handleScroll);
  }, []);

  useEffect(() => {
    if (nearBottom) scrollToBottom("smooth");
  }, [turns.length, sending, nearBottom]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await sendText(draft);
  }

  async function sendText(textInput: string, options: { readonly appendLearner?: boolean; readonly replaceFromIndex?: number } = {}) {
    const text = textInput.trim();
    if (!text || sending) return;

    const appendLearner = options.appendLearner ?? true;
    const startedAt = performance.now();
    setError(null);
    setVoiceResult(null);

    if (typeof options.replaceFromIndex === "number") {
      setTurns((current) => current.slice(0, options.replaceFromIndex));
    }

    if (appendLearner) {
      setTurns((current) => [
        ...current,
        {
          id: createTurnId("learner"),
          role: "learner",
          text,
          createdAt: new Date().toISOString()
        }
      ]);
    }

    setDraft("");
    setSending(true);
    setNearBottom(true);

    try {
      const response = await dataClient.sendChatTurn(studyContextId, text);
      const grounded = response.events.find((item) => item.kind === "grounded-response");
      setTurns((current) => [
        ...current,
        {
          id: createTurnId("assistant"),
          role: "assistant",
          text: grounded?.kind === "grounded-response" ? grounded.text : "I found study details but could not produce a direct answer.",
          events: response.events,
          createdAt: new Date().toISOString(),
          latencyMs: Math.max(1, Math.round(performance.now() - startedAt))
        }
      ]);
    } catch (caught) {
      const message = errorMessage(caught, "Chat turn failed");
      setError(message);
      setErrorKind(classifyRecovery({ area: "chat", message }));
    } finally {
      setSending(false);
    }
  }

  function handleComposerKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey && !composingRef.current && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void sendText(draft);
    }
  }

  async function copyTurn(turn: ChatTurn) {
    const ok = await copyText(toLearnerFacingText(turn.text));
    if (!ok) return;
    setCopiedTurnId(turn.id);
    window.setTimeout(() => setCopiedTurnId(null), 1400);
  }

  function regenerateTurn(index: number) {
    if (sending) return;
    const learnerTurn = findPreviousLearnerTurn(turns, index);
    if (!learnerTurn) return;
    void sendText(learnerTurn.text, { appendLearner: false, replaceFromIndex: index });
  }

  async function routeVoice() {
    try {
      setError(null);
      const result = await dataClient.routeVoiceTranscript({
        target: "chat",
        studyContextId,
        threadId: "chat-tab",
        text: "Explain my latest weak concept."
      });
      setVoiceResult(result);
    } catch (caught) {
      const message = errorMessage(caught, "Voice permission or routing failed");
      setError(message);
      setErrorKind(classifyRecovery({ area: "chat", message }));
    }
  }

  function scrollToBottom(behavior: ScrollBehavior = "auto") {
    const conversation = conversationRef.current;
    if (!conversation) return;
    conversation.scrollTo({ top: conversation.scrollHeight, behavior });
  }

  const modelStatus = getChatModelStatus({
    localModel,
    localModelChecking,
    modelConnection,
    localModelRuntime,
    hasSuccessfulAssistantTurn: turns.some((turn) => turn.role === "assistant")
  });
  const modelName = modelConnection?.model ?? localModel?.model ?? "local model";

  return (
    <div className="chat-page">
      <header className="chat-page__header">
        <div>
          <p className="t-label">Chat</p>
          <h2 className="t-headline">Study chat</h2>
        </div>
        <div className="chat-header-status">
          <Badge variant="outline" className="gap-1.5"><Icon name="chat" size={13} /> Source-grounded</Badge>
          <Badge variant={modelStatus.ready ? "secondary" : "outline"} className="gap-1.5" aria-label="Chat model status">
            <span className={`model-dot model-dot--${modelStatus.tone}`} aria-hidden="true" />
            {modelStatus.label}
          </Badge>
        </div>
      </header>

      <section ref={conversationRef} className="chat-conversation" aria-label="Study-context conversation">
        <div className="chat-conversation__inner" role="log" aria-live="polite">
          {turns.length === 0 ? (
            <ChatEmptyState sending={sending} onSendSuggestion={(suggestion) => void sendText(suggestion)} />
          ) : (
            turns.map((turn, index) => (
              <ChatMessage
                key={turn.id}
                turn={turn}
                modelName={modelName}
                copied={copiedTurnId === turn.id}
                sending={sending}
                onCopy={() => void copyTurn(turn)}
                onRegenerate={() => regenerateTurn(index)}
              />
            ))
          )}
          {sending && <ChatProcessingTurn />}
        </div>
      </section>

      {!nearBottom && (
        <button type="button" className="chat-scroll-bottom icon-button" onClick={() => scrollToBottom("smooth")} aria-label="Scroll to bottom">
          <Icon name="arrow-down" size={17} />
        </button>
      )}

      <footer className="chat-composer-wrap">
        {error && <RecoveryNotice kind={errorKind} detail={error} compact onRetry={() => void onCheckModel()} />}
        {!modelStatus.ready && (
          <div className={`chat-model-alert chat-model-alert--${modelStatus.tone}`} role="status">
            <span>{modelStatus.detail}</span>
            <Button type="button" size="sm" variant="outline" onClick={() => void onCheckModel()} disabled={localModelChecking}>
              {localModelChecking ? "Checking" : "Check model"}
            </Button>
          </div>
        )}
        <form className="chat-tab-composer" onSubmit={submit}>
          <textarea
            ref={textareaRef}
            aria-label="Chat composer"
            placeholder="Message Synapse..."
            rows={1}
            value={draft}
            disabled={sending}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={handleComposerKeyDown}
            onCompositionStart={() => {
              composingRef.current = true;
            }}
            onCompositionEnd={() => {
              composingRef.current = false;
            }}
          />
          <div className="chat-composer-actions">
            <Button type="button" variant="ghost" size="icon" onClick={() => void routeVoice()} aria-label="Route voice transcript" disabled={sending}>
              <Icon name="mic" size={16} />
            </Button>
            <Button type="submit" size="icon" aria-label="Send" disabled={!draft.trim() || sending}>
              <Icon name="arrow-right" size={17} />
            </Button>
          </div>
        </form>
        <div className="chat-composer-meta">
          <span>{modelStatus.meta}</span>
          {voiceResult && <Badge variant="secondary">Voice {voiceResult.status} to {voiceResult.target}</Badge>}
        </div>
      </footer>
    </div>
  );
}

function ChatEmptyState({
  sending,
  onSendSuggestion
}: {
  readonly sending: boolean;
  readonly onSendSuggestion: (suggestion: string) => void;
}) {
  return (
    <div className="chat-empty-state">
      <span className="chat-empty-state__mark" aria-hidden="true">Sy</span>
      <h3 className="t-headline">How can I help with this Deck?</h3>
      <p className="muted">Ask for a Source-grounded explanation, a misconception check, or a Draft Card idea.</p>
      <div className="chat-suggestion-grid" aria-label="Suggested chat prompts">
        {CHAT_SUGGESTIONS.map((suggestion) => (
          <button key={suggestion.text} type="button" onClick={() => onSendSuggestion(suggestion.text)} disabled={sending}>
            <Icon name={suggestion.icon} size={16} />
            <span>{suggestion.text}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function ChatMessage({
  turn,
  modelName,
  copied,
  sending,
  onCopy,
  onRegenerate
}: {
  readonly turn: ChatTurn;
  readonly modelName: string;
  readonly copied: boolean;
  readonly sending: boolean;
  readonly onCopy: () => void;
  readonly onRegenerate: () => void;
}) {
  if (turn.role === "learner") {
    return (
      <article className="chat-message-row chat-message-row--learner">
        <div className="chat-message-content" dir="auto">
          <p>{turn.text}</p>
        </div>
      </article>
    );
  }

  return (
    <article className="chat-message-row chat-message-row--assistant">
      <span className="chat-message-avatar" aria-hidden="true">Sy</span>
      <div className="chat-message-content">
        <div className="chat-message-head">
          <div>
            <p className="chat-message-author">Synapse</p>
            <p className="faint">{modelName}</p>
          </div>
          <span className="chat-message-time">{turn.latencyMs ? formatLatency(turn.latencyMs) : formatTime(turn.createdAt)}</span>
        </div>
        <ChatMarkdown text={turn.text} />
        {turn.events && <ChatEventCards events={turn.events} />}
        <div className="chat-message-actions" aria-label="Assistant message actions">
          <Button type="button" variant="ghost" size="sm" className="gap-1.5 text-muted-foreground" onClick={onCopy} aria-label="Copy response">
            <Icon name={copied ? "check" : "copy"} size={14} /> {copied ? "Copied" : "Copy"}
          </Button>
          <Button type="button" variant="ghost" size="sm" className="gap-1.5 text-muted-foreground" onClick={onRegenerate} disabled={sending} aria-label="Regenerate response">
            <Icon name="refresh" size={14} /> Regenerate
          </Button>
        </div>
      </div>
    </article>
  );
}

function ChatProcessingTurn() {
  return (
    <article className="chat-message-row chat-message-row--assistant">
      <span className="chat-message-avatar" aria-hidden="true">Sy</span>
      <div className="chat-message-content chat-message-content--processing">
        <div className="chat-processing-steps" aria-label="Chat processing state">
          {PROCESSING_STEPS.map((step, index) => (
            <span key={step} className={index === PROCESSING_STEPS.length - 1 ? "is-active" : ""}>
              {step}
            </span>
          ))}
        </div>
        <div className="chat-message-content--thinking" aria-hidden="true">
          <span /> <span /> <span />
        </div>
      </div>
    </article>
  );
}

function ChatEventCards({ events }: { readonly events: readonly ChatTurnEvent[] }) {
  const visibleEvents = events.filter((event) => event.kind !== "grounded-response");
  if (!visibleEvents.length) return null;

  return (
    <div className="chat-event-cards" aria-label="Grounding and proposal events">
      {visibleEvents.map((event, index) => (
        <ChatEventCard key={`${event.kind}_${index}`} event={event} />
      ))}
    </div>
  );
}

function ChatEventCard({ event }: { readonly event: ChatTurnEvent }) {
  const view = describeChatEvent(event);
  return (
    <section className={`chat-event-card ${view.danger ? "chat-event-card--danger" : ""}`}>
      <div className="chat-event-card__head">
        <span className="chat-event-card__icon"><Icon name={view.icon} size={14} /></span>
        <div>
          <p>{view.title}</p>
          {view.meta && <span>{view.meta}</span>}
        </div>
      </div>
      {view.notice && <Badge variant="secondary">{view.notice}</Badge>}
      {view.body && <p className="muted">{toLearnerFacingText(view.body)}</p>}
      {view.details && (
        <details className="developer-diagnostics developer-diagnostics--inline">
          <summary>Details</summary>
          <pre>{view.details}</pre>
        </details>
      )}
    </section>
  );
}

function describeChatEvent(event: ChatTurnEvent): {
  readonly title: string;
  readonly meta?: string;
  readonly body?: string;
  readonly notice?: string;
  readonly details?: string;
  readonly icon: "source" | "check" | "flag" | "chat";
  readonly danger?: boolean;
} {
  if (event.kind === "tool-result") {
    const error = getEventError(event.result);
    return {
      title: error ? "Tool needs attention" : event.toolName === "sourceContext.read" ? "Read Sources" : "Checked study data",
      meta: event.toolName,
      body: error?.message ?? "Synapse used a governed read tool for this answer.",
      details: JSON.stringify(event.result, null, 2),
      icon: error ? "flag" : "source",
      danger: Boolean(error)
    };
  }

  if (event.kind === "proposal") {
    return {
      title: "Draft Card idea",
      meta: event.toolName,
      body: proposalTitle(event.result) ?? "A proposal was prepared. It still needs learner approval before it can affect Review.",
      notice: "Approval required",
      details: JSON.stringify(event.result, null, 2),
      icon: "check"
    };
  }

  if (event.kind === "approval-request") {
    return {
      title: "Approval required",
      meta: event.approval.toolName,
      body: event.approval.proposedAction,
      details: JSON.stringify(event.approval.arguments, null, 2),
      icon: "flag"
    };
  }

  if (event.kind === "tutor-turn") {
    return {
      title: "Tutor move",
      meta: event.move.replace(/_/g, " "),
      body: event.message,
      icon: "chat"
    };
  }

  return {
    title: "Grounded response",
    icon: "chat"
  };
}

function getChatModelStatus({
  localModel,
  localModelChecking,
  modelConnection,
  localModelRuntime,
  hasSuccessfulAssistantTurn
}: {
  readonly localModel: LocalModelHealthStatus | null;
  readonly localModelChecking: boolean;
  readonly modelConnection: ModelConnectionConfig | null;
  readonly localModelRuntime: LocalModelRuntimeStatus | null;
  readonly hasSuccessfulAssistantTurn: boolean;
}) {
  const runtime = modelConnection?.runtime ?? localModelRuntime?.runtime ?? "deterministic";
  const model = modelConnection?.model ?? localModel?.model ?? "local model";

  if (localModelChecking && hasSuccessfulAssistantTurn) {
    return {
      ready: true,
      tone: "ready" as const,
      label: "Model answered",
      detail: "The selected model answered this Chat turn.",
      meta: `${runtime} · ${model}`
    };
  }

  if (localModelChecking) {
    return {
      ready: false,
      tone: "checking" as const,
      label: "Checking model",
      detail: "Synapse is checking whether the selected model can answer.",
      meta: `${runtime} · ${model}`
    };
  }

  if (localModel?.status === "available" || localModelRuntime?.status === "running") {
    return {
      ready: true,
      tone: "ready" as const,
      label: runtime === "llama.cpp" ? "Local model ready" : "Model ready",
      detail: "The selected model is ready for Study Chat.",
      meta: `${runtime} · ${model}`
    };
  }

  if (modelConnection?.source === "api") {
    return {
      ready: true,
      tone: "ready" as const,
      label: "API model configured",
      detail: "The configured API model will answer Study Chat turns.",
      meta: `${runtime} · ${model}`
    };
  }

  return {
    ready: false,
    tone: "offline" as const,
    label: "Local model offline",
    detail: localModel?.errorMessage ?? "Start or check the local model before relying on Study Chat answers.",
    meta: `${runtime} · ${model}`
  };
}

function findPreviousLearnerTurn(turns: readonly ChatTurn[], index: number): ChatTurn | undefined {
  for (let cursor = index - 1; cursor >= 0; cursor -= 1) {
    const turn = turns[cursor];
    if (turn?.role === "learner") return turn;
  }
  return undefined;
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

function createTurnId(prefix: string): string {
  return `${prefix}_${globalThis.crypto?.randomUUID?.() ?? `${Date.now()}_${Math.random().toString(36).slice(2)}`}`;
}

function getEventError(result: unknown): { readonly message?: string } | null {
  if (!isRecord(result)) return null;
  const error = result.error;
  return isRecord(error) ? { message: typeof error.message === "string" ? error.message : undefined } : null;
}

function proposalTitle(result: unknown): string | undefined {
  if (!isRecord(result)) return undefined;
  const proposal = result.proposal;
  if (isRecord(proposal) && typeof proposal.title === "string") return proposal.title;
  if (typeof result.title === "string") return result.title;
  return undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function formatLatency(latencyMs: number): string {
  if (latencyMs < 1000) return `${latencyMs} ms`;
  return `${(latencyMs / 1000).toFixed(1)} s`;
}

function formatTime(value: string): string {
  return new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit" }).format(new Date(value));
}

const CHAT_SUGGESTIONS = [
  { text: "What should I review next?", icon: "review" as const },
  { text: "Explain my weakest concept", icon: "source" as const },
  { text: "Turn this misconception into a card", icon: "check" as const },
  { text: "Give me a short worked example", icon: "chat" as const }
];

const PROCESSING_STEPS = ["Reading Deck", "Checking tools", "Writing response"] as const;
