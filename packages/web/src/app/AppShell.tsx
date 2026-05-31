import { useEffect, useState } from "react";
import type { ChatDockThread, ChatTurnEvent, ChatTurnResponse, LocalModelHealthStatus } from "@synapse/contracts";
import type { AppearanceMode, InterfaceLocale, ResolvedAppearanceMode } from "@synapse/ui-system";
import { ChatDock } from "../components/ChatDock";
import { Shell } from "../components/Shell";
import { dataClient } from "../data/client";
import type { Dashboard, StudyContextSummary } from "../data/model";
import type { ChatDockTurn, ReviewFollowUpLaunch } from "../data/model";
import { AuthoringScreen } from "../screens/AuthoringScreen";
import { HomeScreen } from "../screens/HomeScreen";
import { ReviewScreen } from "../screens/ReviewScreen";
import { ChatScreen, InsightsScreen } from "../screens/PlaceholderScreens";
import { SettingsScreen } from "../screens/SettingsScreen";
import type { Screen } from "./nav";

export type AppShellProps = {
  readonly resolvedMode: ResolvedAppearanceMode;
  readonly appearancePref: AppearanceMode;
  readonly locale: InterfaceLocale;
  readonly onSetMode: (mode: AppearanceMode) => void;
  readonly onSetLocale: (locale: InterfaceLocale) => void;
};

export function AppShell(props: AppShellProps) {
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [dashboardError, setDashboardError] = useState<string | null>(null);
  const [screen, setScreen] = useState<Screen>("home");
  const [reviewContextId, setReviewContextId] = useState<string | null>(null);
  const [chatDockOpen, setChatDockOpen] = useState(false);
  const [chatThread, setChatThread] = useState<ChatDockThread | null>(null);
  const [chatNotice, setChatNotice] = useState<string | null>(null);
  const [chatTurns, setChatTurns] = useState<readonly ChatDockTurn[]>([]);
  const [localModel, setLocalModel] = useState<LocalModelHealthStatus | null>(null);
  const [localModelChecking, setLocalModelChecking] = useState(true);
  const activeContext = resolveActiveContext(dashboard, reviewContextId);

  useEffect(() => {
    let cancelled = false;

    async function loadDashboard() {
      try {
        const nextDashboard = await dataClient.getDashboard();
        if (cancelled) return;
        setDashboard(nextDashboard);
        setReviewContextId((current) => current ?? nextDashboard.primaryContextId);
        setDashboardError(null);
      } catch (error) {
        if (!cancelled) setDashboardError(error instanceof Error ? error.message : "Dashboard failed to load");
      }
    }

    void loadDashboard();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function checkModel() {
      setLocalModelChecking(true);
      try {
        const nextModel = await dataClient.checkLocalModel();
        if (!cancelled) setLocalModel(nextModel);
      } catch (error) {
        if (!cancelled) {
          setLocalModel({
            status: "unavailable",
            checkedAt: new Date().toISOString(),
            latencyMs: 0,
            errorMessage: error instanceof Error ? error.message : "Local model health check failed"
          });
        }
      } finally {
        if (!cancelled) setLocalModelChecking(false);
      }
    }

    void checkModel();
    return () => {
      cancelled = true;
    };
  }, []);

  function startReview(contextId: string) {
    setReviewContextId(contextId);
    setScreen("review");
  }

  function openChatThread(thread: ChatDockThread, notice?: string) {
    setChatThread(thread);
    setChatNotice(notice ?? null);
    setChatTurns([
      {
        id: `${thread.id}_ready`,
        role: "system",
        text:
          thread.mode === "review_follow_up"
            ? "Review follow-up is anchored to the Prompt Instance, Answer Key, Learner Response, Feedback Verdict, and permitted source context."
            : "Context-only chat can read permitted Study Context state and prepare proposals without changing Learning truth."
      }
    ]);
    setChatDockOpen(true);
  }

  async function openContextChatDock(notice?: string) {
    if (!activeContext) return;
    const result = await dataClient.openContextChatThread(activeContext.id, notice);
    openChatThread(result.thread, result.notice);
  }

  async function openReviewChatDock(input: ReviewFollowUpLaunch) {
    const result = await dataClient.startReviewFollowUpThread(input);
    openChatThread(result.thread, result.notice);
  }

  async function sendChatDockMessage(message: string): Promise<ChatTurnResponse> {
    if (!chatThread) {
      throw new Error("Chat Dock has no active thread");
    }

    const response = await dataClient.sendChatDockTurn(chatThread, message);
    const events = response.events;

    setChatTurns((turns) => [
      ...turns,
      {
        id: `${response.checkpointId}_learner`,
        role: "learner",
        text: message
      },
      {
        id: `${response.checkpointId}_assistant`,
        role: "assistant",
        text: chatEventsToText(events),
        events
      }
    ]);

    return response;
  }

  return (
    <>
      <Shell
        screen={screen}
        onNavigate={setScreen}
        locale={props.locale}
        resolvedMode={props.resolvedMode}
        onToggleMode={() => props.onSetMode(props.resolvedMode === "night" ? "light" : "night")}
        onOpenChatDock={() => void openContextChatDock()}
        contextName={activeContext?.name ?? "Loading"}
        due={dashboard?.dueTotal ?? 0}
        localModel={localModel}
        localModelChecking={localModelChecking}
      >
        {!dashboard && !dashboardError && <div className="panel loading-panel">Loading local learning state...</div>}
        {dashboardError && <div className="panel error-panel" role="alert">{dashboardError}</div>}
        {dashboard && screen === "home" && <HomeScreen dashboard={dashboard} locale={props.locale} onStartReview={startReview} />}
        {dashboard && activeContext && screen === "authoring" && <AuthoringScreen studyContextId={activeContext.id} />}
        {screen === "review" && (
          <ReviewScreen
            contextId={reviewContextId ?? dashboard?.primaryContextId ?? ""}
            onExit={() => setScreen("home")}
            onOpenReviewChat={(input) => void openReviewChatDock(input)}
          />
        )}
        {dashboard && activeContext && screen === "insights" && <InsightsScreen studyContextId={activeContext.id} />}
        {dashboard && activeContext && screen === "chat" && <ChatScreen studyContextId={activeContext.id} />}
        {screen === "settings" && (
          <SettingsScreen
            appearancePref={props.appearancePref}
            locale={props.locale}
            onSetMode={props.onSetMode}
            onSetLocale={props.onSetLocale}
          />
        )}
      </Shell>
      <ChatDock
        open={chatDockOpen}
        thread={chatThread}
        notice={chatNotice}
        turns={chatTurns}
        onClose={() => setChatDockOpen(false)}
        onSend={sendChatDockMessage}
      />
    </>
  );
}

function resolveActiveContext(dashboard: Dashboard | null, reviewContextId: string | null): StudyContextSummary | undefined {
  if (!dashboard) return undefined;
  return dashboard.contexts.find((context) => context.id === reviewContextId) ?? dashboard.contexts[0];
}

function chatEventsToText(events: readonly ChatTurnEvent[]): string {
  const response = events.find((event) => event.kind === "grounded-response");

  if (response?.kind === "grounded-response") {
    return response.text;
  }

  if (events.some((event) => event.kind === "proposal")) {
    return "I prepared a proposal. It requires Ratification before it can affect study memory.";
  }

  return "No grounded response was returned for this turn.";
}
