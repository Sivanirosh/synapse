import { useCallback, useEffect, useRef, useState } from "react";
import type { LocalModelHealthStatus, ModelConnectionConfig, UpdateModelConnectionRequest } from "@synapse/contracts";
import type { AppearanceMode, InterfaceLocale, ResolvedAppearanceMode } from "@synapse/ui-system";
import { Shell } from "../components/Shell";
import { dataClient } from "../data/client";
import type { Dashboard, StudyContextSummary } from "../data/model";
import { AuthoringScreen } from "../screens/AuthoringScreen";
import { HomeScreen } from "../screens/HomeScreen";
import { ReviewScreen } from "../screens/ReviewScreen";
import { ChatScreen, InsightsScreen } from "../screens/PlaceholderScreens";
import { SettingsScreen } from "../screens/SettingsScreen";
import type { Screen } from "./nav";
import { loadModelConnectionSnapshot } from "./modelConnectionStatus";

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
  const [localModel, setLocalModel] = useState<LocalModelHealthStatus | null>(null);
  const [modelConnection, setModelConnection] = useState<ModelConnectionConfig | null>(null);
  const [localModelChecking, setLocalModelChecking] = useState(true);
  const [modelConnectionSaving, setModelConnectionSaving] = useState(false);
  const [modelConnectionError, setModelConnectionError] = useState<string | null>(null);
  const activeContext = resolveActiveContext(dashboard, reviewContextId);
  const hasLoadedDashboard = useRef(false);

  const refreshDashboard = useCallback(async () => {
    try {
      const nextDashboard = await dataClient.getDashboard();
      setDashboard(nextDashboard);
      setReviewContextId((current) => current ?? nextDashboard.primaryContextId);
      setDashboardError(null);
    } catch (error) {
      setDashboardError(error instanceof Error ? error.message : "Dashboard failed to load");
    }
  }, []);

  useEffect(() => {
    void refreshDashboard();
  }, [refreshDashboard]);

  useEffect(() => {
    if (!hasLoadedDashboard.current) {
      hasLoadedDashboard.current = true;
      return;
    }

    if (screen === "home") {
      void refreshDashboard();
    }
  }, [screen, refreshDashboard]);

  useEffect(() => {
    let cancelled = false;

    async function loadModelConnection() {
      setLocalModelChecking(true);
      const snapshot = await loadModelConnectionSnapshot(dataClient);
      if (!cancelled) {
        setModelConnection(snapshot.modelConnection);
        setLocalModel(snapshot.localModel);
        setModelConnectionError(snapshot.modelConnectionError);
        setLocalModelChecking(false);
      }
    }

    void loadModelConnection();
    return () => {
      cancelled = true;
    };
  }, []);

  async function saveModelConnection(input: UpdateModelConnectionRequest) {
    setModelConnectionSaving(true);
    setModelConnectionError(null);
    try {
      const nextConnection = await dataClient.updateModelConnection(input);
      setModelConnection(nextConnection);
      setLocalModelChecking(true);
      const nextModel = await dataClient.checkLocalModel();
      setLocalModel(nextModel);
    } catch (error) {
      setModelConnectionError(error instanceof Error ? error.message : "Model connection update failed");
    } finally {
      setLocalModelChecking(false);
      setModelConnectionSaving(false);
    }
  }

  async function refreshModelHealth() {
    setLocalModelChecking(true);
    try {
      setLocalModel(await dataClient.checkLocalModel());
    } catch (error) {
      setLocalModel({
        status: "unavailable",
        checkedAt: new Date().toISOString(),
        latencyMs: 0,
        errorMessage: error instanceof Error ? error.message : "Model health check failed"
      });
    } finally {
      setLocalModelChecking(false);
    }
  }

  function startReview(contextId: string) {
    setReviewContextId(contextId);
    setScreen("review");
  }

  return (
    <Shell
      screen={screen}
      onNavigate={setScreen}
      locale={props.locale}
      resolvedMode={props.resolvedMode}
      onToggleMode={() => props.onSetMode(props.resolvedMode === "night" ? "light" : "night")}
      contextName={activeContext?.name ?? "Loading"}
      due={dashboard?.dueTotal ?? 0}
      localModel={localModel}
      localModelChecking={localModelChecking}
    >
      {!dashboard && !dashboardError && <div className="panel loading-panel">Loading local learning state...</div>}
      {dashboardError && <div className="panel error-panel" role="alert">{dashboardError}</div>}
      {dashboard && screen === "home" && <HomeScreen dashboard={dashboard} locale={props.locale} onStartReview={startReview} />}
      {dashboard && activeContext && screen === "authoring" && (
        <AuthoringScreen studyContextId={activeContext.id} onLearningStateChanged={refreshDashboard} />
      )}
      {screen === "review" && (
        <ReviewScreen
          contextId={reviewContextId ?? dashboard?.primaryContextId ?? ""}
          onExit={() => setScreen("home")}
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
          modelConnection={modelConnection}
          localModel={localModel}
          modelChecking={localModelChecking}
          modelSaving={modelConnectionSaving}
          modelError={modelConnectionError}
          onSaveModelConnection={saveModelConnection}
          onCheckModel={refreshModelHealth}
        />
      )}
    </Shell>
  );
}

function resolveActiveContext(dashboard: Dashboard | null, reviewContextId: string | null): StudyContextSummary | undefined {
  if (!dashboard) return undefined;
  return dashboard.contexts.find((context) => context.id === reviewContextId) ?? dashboard.contexts[0];
}
