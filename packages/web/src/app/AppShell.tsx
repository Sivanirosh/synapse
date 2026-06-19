import { useCallback, useEffect, useRef, useState } from "react";
import type {
  DeleteLocalModelRequest,
  HealthStatus,
  ImportLocalModelOptions,
  ImportLocalModelResult,
  LocalModelLibrary,
  LocalModelHealthStatus,
  LocalModelRuntimeStatus,
  ModelConnectionConfig,
  StartLocalModelRuntimeRequest,
  StorageBackupResult,
  StorageInfo,
  StorageResetRequest,
  StorageRestoreRequest,
  UpdateModelConnectionRequest
} from "@synapse/contracts";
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
import { loadModelConnectionSnapshot } from "./modelConnectionStatus";
import { toast } from "sonner";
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
  const [localModel, setLocalModel] = useState<LocalModelHealthStatus | null>(null);
  const [runtimeHealth, setRuntimeHealth] = useState<HealthStatus | null>(null);
  const [storageInfo, setStorageInfo] = useState<StorageInfo | null>(null);
  const [storageBusy, setStorageBusy] = useState(false);
  const [storageError, setStorageError] = useState<string | null>(null);
  const [lastBackup, setLastBackup] = useState<StorageBackupResult | null>(null);
  const [localModels, setLocalModels] = useState<LocalModelLibrary | null>(null);
  const [localModelLibraryBusy, setLocalModelLibraryBusy] = useState(false);
  const [localModelLibraryError, setLocalModelLibraryError] = useState<string | null>(null);
  const [localModelRuntime, setLocalModelRuntime] = useState<LocalModelRuntimeStatus | null>(null);
  const [localModelRuntimeBusy, setLocalModelRuntimeBusy] = useState(false);
  const [localModelRuntimeError, setLocalModelRuntimeError] = useState<string | null>(null);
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
      const [snapshot, health] = await Promise.all([
        loadModelConnectionSnapshot(dataClient),
        Promise.resolve(dataClient.getHealth()).catch(() => null)
      ]);
      const [storage, library, localRuntime] = await Promise.all([
        Promise.resolve(dataClient.getStorageInfo()).catch(() => null),
        Promise.resolve(dataClient.getLocalModels()).catch(() => null),
        Promise.resolve(dataClient.getLocalModelRuntime()).catch(() => null)
      ]);
      if (!cancelled) {
        setModelConnection(snapshot.modelConnection);
        setLocalModel(snapshot.localModel);
        setModelConnectionError(snapshot.modelConnectionError);
        setRuntimeHealth(health);
        setStorageInfo(storage);
        setLocalModels(library);
        setLocalModelRuntime(localRuntime);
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
      toast.success(text.message("toast.modelConnectionSaved"));
    } catch (error) {
      const message = error instanceof Error ? error.message : "Model connection update failed";
      setModelConnectionError(message);
      toast.error(message);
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

  async function refreshStorageInfo() {
    const [health, storage] = await Promise.all([
      Promise.resolve(dataClient.getHealth()).catch(() => null),
      Promise.resolve(dataClient.getStorageInfo())
    ]);
    setRuntimeHealth(health);
    setStorageInfo(storage);
    return storage;
  }

  async function importLocalModel(file: File, options?: ImportLocalModelOptions): Promise<ImportLocalModelResult | undefined> {
    setLocalModelLibraryBusy(true);
    setLocalModelLibraryError(null);
    try {
      const result = await dataClient.importLocalModel(file, options);
      setLocalModels(result.localModels);
      setModelConnection(result.modelConnection);
      setLocalModelChecking(true);
      const nextModel = await dataClient.checkLocalModel();
      setLocalModel(nextModel);
      toast.success(text.message("toast.modelImported"));
      return result;
    } catch (error) {
      const message = error instanceof Error ? error.message : "Local model import failed";
      setLocalModelLibraryError(message);
      toast.error(message);
      return undefined;
    } finally {
      setLocalModelChecking(false);
      setLocalModelLibraryBusy(false);
    }
  }

  async function selectLocalModel(modelId: string): Promise<ImportLocalModelResult | undefined> {
    setLocalModelLibraryBusy(true);
    setLocalModelLibraryError(null);
    try {
      const result = await dataClient.selectLocalModel(modelId);
      setLocalModels(result.localModels);
      setModelConnection(result.modelConnection);
      setLocalModelChecking(true);
      const nextModel = await dataClient.checkLocalModel();
      setLocalModel(nextModel);
      toast.success(text.message("toast.modelSelected"));
      return result;
    } catch (error) {
      const message = error instanceof Error ? error.message : "Local model selection failed";
      setLocalModelLibraryError(message);
      toast.error(message);
      return undefined;
    } finally {
      setLocalModelChecking(false);
      setLocalModelLibraryBusy(false);
    }
  }

  async function scanLocalModels(): Promise<ImportLocalModelResult | undefined> {
    setLocalModelLibraryBusy(true);
    setLocalModelLibraryError(null);
    try {
      const result = await dataClient.scanLocalModels();
      setLocalModels(result.localModels);
      setModelConnection(result.modelConnection);
      setLocalModelChecking(true);
      const nextModel = await dataClient.checkLocalModel();
      setLocalModel(nextModel);
      toast.success(text.message("toast.modelScan", { count: result.localModels.models.length }));
      return result;
    } catch (error) {
      const message = error instanceof Error ? error.message : "Local model scan failed";
      setLocalModelLibraryError(message);
      toast.error(message);
      return undefined;
    } finally {
      setLocalModelChecking(false);
      setLocalModelLibraryBusy(false);
    }
  }

  async function deleteLocalModel(modelId: string, input: DeleteLocalModelRequest): Promise<ImportLocalModelResult | undefined> {
    setLocalModelLibraryBusy(true);
    setLocalModelLibraryError(null);
    try {
      const result = await dataClient.deleteLocalModel(modelId, input);
      setLocalModels(result.localModels);
      setModelConnection(result.modelConnection);
      setLocalModelChecking(true);
      const nextModel = await dataClient.checkLocalModel();
      setLocalModel(nextModel);
      toast.success(input.deleteFile ? text.message("toast.modelFileDeleted") : text.message("toast.modelRemoved"));
      return result;
    } catch (error) {
      const message = error instanceof Error ? error.message : "Local model removal failed";
      setLocalModelLibraryError(message);
      toast.error(message);
      return undefined;
    } finally {
      setLocalModelChecking(false);
      setLocalModelLibraryBusy(false);
    }
  }

  async function openLocalModelFolder() {
    setLocalModelLibraryError(null);
    try {
      await dataClient.openLocalModelFolder();
    } catch (error) {
      setLocalModelLibraryError(error instanceof Error ? error.message : "Could not open the local model folder");
    }
  }

  async function startLocalModelRuntime(input?: StartLocalModelRuntimeRequest) {
    setLocalModelRuntimeBusy(true);
    setLocalModelRuntimeError(null);
    try {
      const runtime = await dataClient.startLocalModelRuntime(input);
      setLocalModelRuntime(runtime);
      setLocalModelChecking(true);
      const [connection, nextModel] = await Promise.all([
        dataClient.getModelConnection(),
        dataClient.checkLocalModel()
      ]);
      setModelConnection(connection);
      setLocalModel(nextModel);
      toast.success(text.message("toast.runtimeStarted", { port: runtime.port }));
    } catch (error) {
      const message = error instanceof Error ? error.message : "llama.cpp could not be started";
      setLocalModelRuntimeError(message);
      toast.error(message);
    } finally {
      setLocalModelChecking(false);
      setLocalModelRuntimeBusy(false);
    }
  }

  async function stopLocalModelRuntime() {
    setLocalModelRuntimeBusy(true);
    setLocalModelRuntimeError(null);
    try {
      setLocalModelRuntime(await dataClient.stopLocalModelRuntime());
      toast.success(text.message("toast.runtimeStopped"));
    } catch (error) {
      const message = error instanceof Error ? error.message : "llama.cpp could not be stopped";
      setLocalModelRuntimeError(message);
      toast.error(message);
    } finally {
      setLocalModelRuntimeBusy(false);
    }
  }

  async function checkLocalModelRuntime() {
    setLocalModelRuntimeBusy(true);
    setLocalModelRuntimeError(null);
    try {
      setLocalModelRuntime(await dataClient.checkLocalModelRuntime());
      await refreshModelHealth();
      toast.success(text.message("toast.runtimeCheckComplete"));
    } catch (error) {
      const message = error instanceof Error ? error.message : "llama.cpp runtime check failed";
      setLocalModelRuntimeError(message);
      toast.error(message);
    } finally {
      setLocalModelRuntimeBusy(false);
    }
  }

  async function createStorageBackup() {
    setStorageBusy(true);
    setStorageError(null);
    try {
      const backup = await dataClient.createStorageBackup();
      setLastBackup(backup);
      await refreshStorageInfo();
      toast.success(text.message("toast.backupCreated"));
    } catch (error) {
      const message = error instanceof Error ? error.message : "Backup failed";
      setStorageError(message);
      toast.error(message);
    } finally {
      setStorageBusy(false);
    }
  }

  async function restoreStorageBackup(input: StorageRestoreRequest) {
    setStorageBusy(true);
    setStorageError(null);
    try {
      const backup = await dataClient.restoreStorageBackup(input);
      setLastBackup(backup);
      await refreshStorageInfo();
      await refreshDashboard();
      toast.success(text.message("toast.backupRestored"));
    } catch (error) {
      const message = error instanceof Error ? error.message : "Restore failed";
      setStorageError(message);
      toast.error(message);
    } finally {
      setStorageBusy(false);
    }
  }

  async function resetStorage(input: StorageResetRequest) {
    setStorageBusy(true);
    setStorageError(null);
    try {
      await dataClient.resetStorage(input);
      setLastBackup(null);
      await refreshStorageInfo();
      await refreshDashboard();
      toast.success(input.mode === "demo" ? text.message("toast.demoDataReset") : text.message("toast.localDataReset"));
    } catch (error) {
      const message = error instanceof Error ? error.message : "Reset failed";
      setStorageError(message);
      toast.error(message);
    } finally {
      setStorageBusy(false);
    }
  }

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

  async function renameDeck(contextId: string, name: string) {
    const deck = await dataClient.renameDeck(contextId, name);
    await refreshDashboard();
    return deck;
  }

  async function archiveDeck(contextId: string) {
    const deck = await dataClient.archiveDeck(contextId);
    setReviewContextId((current) => current === contextId ? null : current);
    await refreshDashboard();
    return deck;
  }

  function openDeck(contextId: string) {
    setReviewContextId(contextId);
    setScreen("authoring");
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
          locale={props.locale}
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
