import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import type { ChatTurnEvent, LocalModelHealthStatus, LocalModelRuntimeStatus, ModelConnectionConfig } from "@synapse/contracts";
import type { InterfaceFormatter, InterfaceMessageKey } from "@synapse/ui-system";
import { publicAssetPath } from "../app/assets";
import { useInterfaceText } from "../app/locale";
import { AgentReadStrip } from "../components/AgentWaitingIndicator";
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
  const text = useInterfaceText();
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
    const messageText = textInput.trim();
    if (!messageText || sending) return;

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
          text: messageText,
          createdAt: new Date().toISOString()
        }
      ]);
    }

    setDraft("");
    setSending(true);
    setNearBottom(true);

    try {
      const response = await dataClient.sendChatTurn(studyContextId, messageText);
      const grounded = response.events.find((item) => item.kind === "grounded-response");
      setTurns((current) => [
        ...current,
        {
          id: createTurnId("assistant"),
          role: "assistant",
          text: grounded?.kind === "grounded-response" ? grounded.text : text.message("chat.synapseCouldNotAnswer"),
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
    hasSuccessfulAssistantTurn: turns.some((turn) => turn.role === "assistant"),
    text
  });
  const modelName = modelConnection?.model ?? localModel?.model ?? "local model";

  return (
    <div className="chat-page">
      <header className="chat-page__header">
        <div>
          <p className="t-label">{text.message("nav.chat")}</p>
          <h2 className="t-headline">{text.message("chat.studyChat")}</h2>
        </div>
        <div className="chat-header-status">
          <Badge variant="outline" className="gap-1.5"><Icon name="chat" size={13} /> {text.message("chat.sourceGrounded")}</Badge>
          <Badge variant={modelStatus.ready ? "secondary" : "outline"} className="gap-1.5" aria-label={text.message("chat.statusLabel")}>
            <span className={`model-dot model-dot--${modelStatus.tone}`} aria-hidden="true" />
            {modelStatus.label}
          </Badge>
        </div>
      </header>

      <section ref={conversationRef} className="chat-conversation" aria-label={text.message("chat.studyContextConversation")}>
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
        <button type="button" className="chat-scroll-bottom icon-button" onClick={() => scrollToBottom("smooth")} aria-label={text.message("chat.scrollBottom")}>
          <Icon name="arrow-down" size={17} />
        </button>
      )}

      <footer className="chat-composer-wrap">
        {error && <RecoveryNotice kind={errorKind} detail={error} compact onRetry={() => void onCheckModel()} />}
        {!modelStatus.ready && (
          <div className={`chat-model-alert chat-model-alert--${modelStatus.tone}`} role="status">
            <span>{modelStatus.detail}</span>
            <Button type="button" size="sm" variant="outline" onClick={() => void onCheckModel()} disabled={localModelChecking}>
              {localModelChecking ? text.message("chat.checking") : text.message("chat.checkModel")}
            </Button>
          </div>
        )}
        <form className="chat-tab-composer" onSubmit={submit}>
          <textarea
            ref={textareaRef}
            aria-label={text.message("chat.composerLabel")}
            placeholder={text.message("chat.messagePlaceholder")}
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
            <Button type="button" variant="ghost" size="icon" onClick={() => void routeVoice()} aria-label={text.message("chat.routeVoice")} disabled={sending}>
              <Icon name="mic" size={16} />
            </Button>
            <Button type="submit" size="icon" aria-label={text.message("chat.send")} disabled={!draft.trim() || sending}>
              <Icon name="arrow-right" size={17} />
            </Button>
          </div>
        </form>
        <div className="chat-composer-meta">
          <span>{modelStatus.meta}</span>
          {voiceResult && <Badge variant="secondary">{text.message("chat.voiceStatus", { status: voiceResult.status, target: voiceResult.target })}</Badge>}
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
  const text = useInterfaceText();
  const logoSrc = publicAssetPath("logo.jpg");
  return (
    <div className="chat-empty-state">
      <img className="chat-empty-state__mark" src={logoSrc} alt="" aria-hidden="true" />
      <h3 className="t-headline">{text.message("chat.deckPrompt")}</h3>
      <p className="muted">{text.message("chat.emptyBody")}</p>
      <div className="chat-suggestion-grid" aria-label={text.message("chat.suggestedPrompts")}>
        {CHAT_SUGGESTIONS.map((suggestion) => (
          <button key={suggestion.labelKey} type="button" onClick={() => onSendSuggestion(text.message(suggestion.labelKey))} disabled={sending}>
            <Icon name={suggestion.icon} size={16} />
            <span>{text.message(suggestion.labelKey)}</span>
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
  const text = useInterfaceText();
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
            <p className="chat-message-author">{text.message("common.synapse")}</p>
            <p className="faint">{modelName}</p>
          </div>
          <span className="chat-message-time">{turn.latencyMs ? formatLatency(turn.latencyMs) : text.time(turn.createdAt)}</span>
        </div>
        <ChatMarkdown text={turn.text} />
        {turn.events && <ChatEventCards events={turn.events} />}
        <div className="chat-message-actions" aria-label={text.message("chat.assistantActions")}>
          <Button type="button" variant="ghost" size="sm" className="gap-1.5 text-muted-foreground" onClick={onCopy} aria-label={text.message("chat.copyResponse")}>
            <Icon name={copied ? "check" : "copy"} size={14} /> {copied ? text.message("chat.copied") : text.message("chat.copy")}
          </Button>
          <Button type="button" variant="ghost" size="sm" className="gap-1.5 text-muted-foreground" onClick={onRegenerate} disabled={sending} aria-label={text.message("chat.regenerateResponse")}>
            <Icon name="refresh" size={14} /> {text.message("chat.regenerate")}
          </Button>
        </div>
      </div>
    </article>
  );
}

function ChatProcessingTurn() {
  const text = useInterfaceText();
  return (
    <article className="chat-message-row chat-message-row--assistant chat-message-row--waiting">
      <span className="chat-message-avatar" aria-hidden="true">Sy</span>
      <div className="chat-message-content chat-message-content--processing">
        <p className="chat-message-author">{text.message("common.synapse")}</p>
        <div className="agent-waiting" role="status" aria-live="polite" aria-label={text.message("chat.processingState")}>
          <p className="agent-waiting__text">{text.message("chat.processingWriting")}</p>
          <AgentReadStrip />
        </div>
      </div>
    </article>
  );
}

function ChatEventCards({ events }: { readonly events: readonly ChatTurnEvent[] }) {
  const text = useInterfaceText();
  const visibleEvents = events.filter((event) => event.kind !== "grounded-response");
  if (!visibleEvents.length) return null;

  return (
    <div className="chat-event-cards" aria-label={text.message("chat.eventsLabel")}>
      {visibleEvents.map((event, index) => (
        <ChatEventCard key={`${event.kind}_${index}`} event={event} />
      ))}
    </div>
  );
}

function ChatEventCard({ event }: { readonly event: ChatTurnEvent }) {
  const text = useInterfaceText();
  const view = describeChatEvent(event, text);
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
          <summary>{text.message("chat.details")}</summary>
          <pre>{view.details}</pre>
        </details>
      )}
    </section>
  );
}

function describeChatEvent(event: ChatTurnEvent, text: InterfaceFormatter): {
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
      title: error ? text.message("chat.toolNeedsAttention") : event.toolName === "sourceContext.read" ? text.message("chat.readSources") : text.message("chat.checkedStudyData"),
      meta: event.toolName,
      body: error?.message ?? text.message("chat.eventToolBody"),
      details: JSON.stringify(event.result, null, 2),
      icon: error ? "flag" : "source",
      danger: Boolean(error)
    };
  }

  if (event.kind === "proposal") {
    return {
      title: text.message("chat.draftCardIdea"),
      meta: event.toolName,
      body: proposalTitle(event.result) ?? text.message("chat.proposalPrepared"),
      notice: text.message("chat.approvalRequired"),
      details: JSON.stringify(event.result, null, 2),
      icon: "check"
    };
  }

  if (event.kind === "approval-request") {
    return {
      title: text.message("chat.approvalRequired"),
      meta: event.approval.toolName,
      body: event.approval.proposedAction,
      details: JSON.stringify(event.approval.arguments, null, 2),
      icon: "flag"
    };
  }

  if (event.kind === "tutor-turn") {
    return {
      title: text.message("chat.tutorMove"),
      meta: event.move.replace(/_/g, " "),
      body: event.message,
      icon: "chat"
    };
  }

  return {
    title: text.message("chat.groundedResponse"),
    icon: "chat"
  };
}

function getChatModelStatus({
  localModel,
  localModelChecking,
  modelConnection,
  localModelRuntime,
  hasSuccessfulAssistantTurn,
  text
}: {
  readonly localModel: LocalModelHealthStatus | null;
  readonly localModelChecking: boolean;
  readonly modelConnection: ModelConnectionConfig | null;
  readonly localModelRuntime: LocalModelRuntimeStatus | null;
  readonly hasSuccessfulAssistantTurn: boolean;
  readonly text: InterfaceFormatter;
}) {
  const runtime = modelConnection?.runtime ?? localModelRuntime?.runtime ?? "deterministic";
  const model = modelConnection?.model ?? localModel?.model ?? "local model";

  if (localModelChecking && hasSuccessfulAssistantTurn) {
    return {
      ready: true,
      tone: "ready" as const,
      label: text.message("chat.modelAnswered"),
      detail: text.message("chat.modelAnsweredDetail"),
      meta: `${runtime} · ${model}`
    };
  }

  if (localModelChecking) {
    return {
      ready: false,
      tone: "checking" as const,
      label: text.message("chat.checkingModel"),
      detail: text.message("chat.checkingModelDetail"),
      meta: `${runtime} · ${model}`
    };
  }

  if (localModel?.status === "available" || localModelRuntime?.status === "running") {
    return {
      ready: true,
      tone: "ready" as const,
      label: runtime === "llama.cpp" ? text.message("chat.localModelReady") : text.message("chat.modelReady"),
      detail: text.message("chat.modelReadyDetail"),
      meta: `${runtime} · ${model}`
    };
  }

  if (modelConnection?.source === "api" && modelConnection.apiKeyConfigured) {
    return {
      ready: true,
      tone: "ready" as const,
      label: text.message("chat.apiConfigured"),
      detail: text.message("chat.willAnswer"),
      meta: `${runtime} · ${model}`
    };
  }

  if (modelConnection?.source === "api") {
    return {
      ready: false,
      tone: "offline" as const,
      label: text.message("chat.localModelOffline"),
      detail: localModel?.errorMessage ?? "Add an API key in Settings to use browser model calls.",
      meta: `${runtime} · ${model}`
    };
  }

  return {
    ready: false,
    tone: "offline" as const,
    label: text.message("chat.localModelOffline"),
    detail: localModel?.errorMessage ?? text.message("chat.localModelOfflineDetail"),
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

const CHAT_SUGGESTIONS: ReadonlyArray<{ readonly labelKey: InterfaceMessageKey; readonly icon: "review" | "source" | "check" | "chat" }> = [
  { labelKey: "chat.suggestion1", icon: "review" as const },
  { labelKey: "chat.suggestion2", icon: "source" as const },
  { labelKey: "chat.suggestion3", icon: "check" as const },
  { labelKey: "chat.suggestion4", icon: "chat" as const }
];
