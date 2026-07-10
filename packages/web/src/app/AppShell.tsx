import { useCallback, useEffect, useRef, useState } from "react";
import type { AppearanceMode, InterfaceLocale, ResolvedAppearanceMode } from "@synapse/ui-system";
import { Shell } from "../components/Shell";
import { LoadingState, RecoveryNotice } from "../components/UxState";
import { dataClient } from "../data/client";
import { classifyRecovery } from "../data/recovery";
import type { Dashboard, StudyContextSummary } from "../data/model";
import { AuthoringDeckStartScreen, AuthoringScreen } from "../screens/AuthoringScreen";
import { DeckLibraryScreen } from "../screens/DeckLibraryScreen";
import { HomeScreen } from "../screens/HomeScreen";
import { ChatScreen } from "../screens/ChatScreen";
import { ReviewScreen } from "../screens/ReviewScreen";
import { TeachBackScreen } from "../screens/TeachBackScreen";
import { InsightsScreen } from "../screens/InsightsScreen";
import { SettingsScreen } from "../screens/SettingsScreen";
import type { Screen } from "./nav";
import { useLocalModelSettingsState } from "./useLocalModelSettingsState";
import { useStorageSettingsState } from "./useStorageSettingsState";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useInterfaceText } from "./locale";

export type AppShellProps = {
  readonly resolvedMode: ResolvedAppearanceMode;
  readonly appearancePref: AppearanceMode;
  readonly locale: InterfaceLocale;
  readonly onSetMode: (mode: AppearanceMode) => void;
  readonly onSetLocale: (locale: InterfaceLocale) => void;
};

export function AppShell(props: AppShellProps) {
  const text = useInterfaceText();
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [dashboardError, setDashboardError] = useState<string | null>(null);
  const [screen, setScreen] = useState<Screen>("home");
  const [reviewContextId, setReviewContextId] = useState<string | null>(null);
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

  const {
    localModel,
    localModels,
    localModelRuntime,
    modelConnection,
    localModelChecking,
    modelConnectionSaving,
    modelConnectionError,
    localModelLibraryBusy,
    localModelLibraryError,
    localModelRuntimeBusy,
    localModelRuntimeError,
    saveModelConnection,
    refreshModelHealth,
    importLocalModel,
    selectLocalModel,
    scanLocalModels,
    deleteLocalModel,
    openLocalModelFolder,
    startLocalModelRuntime,
    stopLocalModelRuntime,
    checkLocalModelRuntime
  } = useLocalModelSettingsState();

  const {
    runtimeHealth,
    storageInfo,
    storageBusy,
    storageError,
    lastBackup,
    createStorageBackup,
    restoreStorageBackup,
    resetStorage
  } = useStorageSettingsState({ onLearningDataChanged: refreshDashboard });

  const activeContext = resolveActiveContext(dashboard, reviewContextId);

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

  function startReview(contextId: string) {
    setReviewContextId(contextId);
    setScreen("review");
  }

  async function createDeck(input: { readonly name: string; readonly studyLanguage?: string }) {
    const deck = await dataClient.createDeck(input);
    setReviewContextId(deck.id);
    await refreshDashboard();
    return deck;
  }

  return (
    <TooltipProvider delayDuration={200}>
      <Shell
      screen={screen}
      onNavigate={setScreen}
      locale={props.locale}
      resolvedMode={props.resolvedMode}
      onToggleMode={() => props.onSetMode(props.resolvedMode === "night" ? "light" : "night")}
      contextName={activeContext?.name ?? (dashboard ? text.message("common.noDeckSelected") : text.message("common.loadingDecks"))}
      due={dashboard?.dueTotal ?? 0}
      localModel={localModel}
      localModelChecking={localModelChecking}
    >
      {!dashboard && !dashboardError && screen === "home" && <HomeSkeleton />}
      {!dashboard && !dashboardError && screen !== "home" && screen !== "settings" && (
        <LoadingState title={text.message("common.loadingDecks")} body={text.message("common.loadingRuntimeBody")} />
      )}
      {dashboardError && (
        <RecoveryNotice
          kind={classifyRecovery({ area: "dashboard", message: dashboardError })}
          detail={dashboardError}
          onRetry={() => void refreshDashboard()}
          onSettings={() => setScreen("settings")}
        />
      )}
      {dashboard && screen === "home" && (
        <HomeScreen
          dashboard={dashboard}
          appearanceMode={props.resolvedMode}
          onStartReview={startReview}
          onCreateDeck={createDeck}
          onAddMaterial={(contextId) => {
            if (contextId) setReviewContextId(contextId);
            setScreen("authoring");
          }}
          onOpenInsights={() => setScreen("insights")}
          onOpenDecks={() => setScreen("decks")}
        />
      )}
      {dashboard && screen === "authoring" && (
        activeContext ? (
          <AuthoringScreen
            studyContextId={activeContext.id}
            currentDeckName={activeContext.name}
            onCreateDeck={createDeck}
            onLearningStateChanged={refreshDashboard}
          />
        ) : (
          <AuthoringDeckStartScreen onCreateDeck={createDeck} />
        )
      )}
      {dashboard && screen === "decks" && (
        <DeckLibraryScreen
          decks={dashboard.contexts}
          selectedDeckId={reviewContextId}
          onSelectDeck={setReviewContextId}
          onStartReview={startReview}
          onCreateDeck={createDeck}
          onAddMaterial={(contextId) => {
            if (contextId) setReviewContextId(contextId);
            setScreen("authoring");
          }}
        />
      )}
      {screen === "review" && (
        <ReviewScreen
          contextId={reviewContextId ?? dashboard?.primaryContextId ?? ""}
          onExit={() => setScreen("home")}
        />
      )}
      {dashboard && activeContext && screen === "teach-back" && (
        <TeachBackScreen
          studyContextId={activeContext.id}
          currentDeckName={activeContext.name}
        />
      )}
      {dashboard && activeContext && screen === "insights" && (
        <InsightsScreen
          studyContextId={activeContext.id}
          appearanceMode={props.resolvedMode}
          onReviewNow={() => {
            setReviewContextId(activeContext.id);
            setScreen("review");
          }}
        />
      )}
      {dashboard && activeContext && screen === "chat" && (
        <ChatScreen
          studyContextId={activeContext.id}
          localModel={localModel}
          localModelChecking={localModelChecking}
          modelConnection={modelConnection}
          localModelRuntime={localModelRuntime}
          onCheckModel={refreshModelHealth}
        />
      )}
      {screen === "settings" && (
        <SettingsScreen
          appearancePref={props.appearancePref}
          locale={props.locale}
          onSetMode={props.onSetMode}
          onSetLocale={props.onSetLocale}
          modelConnection={modelConnection}
          runtimeHealth={runtimeHealth}
          storageInfo={storageInfo}
          storageBusy={storageBusy}
          storageError={storageError}
          lastBackup={lastBackup}
          localModels={localModels}
          localModelLibraryBusy={localModelLibraryBusy}
          localModelLibraryError={localModelLibraryError}
          localModelRuntime={localModelRuntime}
          localModelRuntimeBusy={localModelRuntimeBusy}
          localModelRuntimeError={localModelRuntimeError}
          localModel={localModel}
          modelChecking={localModelChecking}
          modelSaving={modelConnectionSaving}
          modelError={modelConnectionError}
          onSaveModelConnection={saveModelConnection}
          onCheckModel={refreshModelHealth}
          onImportLocalModel={importLocalModel}
          onScanLocalModels={scanLocalModels}
          onSelectLocalModel={selectLocalModel}
          onDeleteLocalModel={deleteLocalModel}
          onOpenLocalModelFolder={openLocalModelFolder}
          onStartLocalModelRuntime={startLocalModelRuntime}
          onStopLocalModelRuntime={stopLocalModelRuntime}
          onCheckLocalModelRuntime={checkLocalModelRuntime}
          onCreateBackup={createStorageBackup}
          onRestoreBackup={restoreStorageBackup}
          onResetStorage={resetStorage}
        />
      )}
      </Shell>
      <Toaster
        theme={props.resolvedMode === "night" ? "dark" : "light"}
        position="bottom-right"
        closeButton
      />
    </TooltipProvider>
  );
}

function resolveActiveContext(dashboard: Dashboard | null, reviewContextId: string | null): StudyContextSummary | undefined {
  if (!dashboard) return undefined;
  return dashboard.contexts.find((context) => context.id === reviewContextId) ?? dashboard.contexts[0];
}

// Mirrors the study desk's shape so the first paint settles into the same
// layout instead of swapping a spinner for content.
function HomeSkeleton() {
  return (
    <div className="mx-auto flex w-full max-w-[720px] flex-col gap-8" aria-hidden="true">
      <div className="rounded-2xl border bg-card p-7 shadow-sm sm:p-9">
        <div className="h-3 w-44 animate-pulse rounded bg-foreground/10" />
        <div className="mt-4 h-9 w-64 animate-pulse rounded-lg bg-foreground/10" />
        <div className="mt-3 h-4 w-28 animate-pulse rounded bg-foreground/10" />
        <div className="mt-7 h-10 w-36 animate-pulse rounded-lg bg-foreground/10" />
      </div>
      <div className="flex flex-col gap-3">
        <div className="mx-1 h-4 w-24 animate-pulse rounded bg-foreground/10" />
        <div className="divide-y divide-border overflow-hidden rounded-xl border bg-card">
          {[0, 1].map((row) => (
            <div key={row} className="flex items-center justify-between gap-3 px-5 py-4">
              <div className="flex flex-col gap-2">
                <div className="h-4 w-40 animate-pulse rounded bg-foreground/10" />
                <div className="h-3 w-52 animate-pulse rounded bg-foreground/10" />
              </div>
              <div className="h-8 w-24 animate-pulse rounded-lg bg-foreground/10" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
