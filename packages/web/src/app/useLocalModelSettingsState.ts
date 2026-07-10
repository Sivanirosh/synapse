import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import type {
  DeleteLocalModelRequest,
  ImportLocalModelOptions,
  ImportLocalModelResult,
  LocalModelHealthStatus,
  LocalModelLibrary,
  LocalModelRuntimeStatus,
  ModelConnectionConfig,
  StartLocalModelRuntimeRequest,
  UpdateModelConnectionRequest
} from "@synapse/contracts";
import { dataClient as defaultDataClient } from "../data/client";
import type { LocalModelDataClient } from "../data/types";
import { useInterfaceText } from "./locale";
import { loadModelConnectionSnapshot } from "./modelConnectionStatus";

export type LocalModelSettingsState = {
  readonly localModel: LocalModelHealthStatus | null;
  readonly localModels: LocalModelLibrary | null;
  readonly localModelRuntime: LocalModelRuntimeStatus | null;
  readonly modelConnection: ModelConnectionConfig | null;
  readonly localModelChecking: boolean;
  readonly modelConnectionSaving: boolean;
  readonly modelConnectionError: string | null;
  readonly localModelLibraryBusy: boolean;
  readonly localModelLibraryError: string | null;
  readonly localModelRuntimeBusy: boolean;
  readonly localModelRuntimeError: string | null;
  readonly saveModelConnection: (input: UpdateModelConnectionRequest) => Promise<void>;
  readonly refreshModelHealth: () => Promise<void>;
  readonly importLocalModel: (file: File, options?: ImportLocalModelOptions) => Promise<ImportLocalModelResult | undefined>;
  readonly selectLocalModel: (modelId: string) => Promise<ImportLocalModelResult | undefined>;
  readonly scanLocalModels: () => Promise<ImportLocalModelResult | undefined>;
  readonly deleteLocalModel: (modelId: string, input: DeleteLocalModelRequest) => Promise<ImportLocalModelResult | undefined>;
  readonly openLocalModelFolder: () => Promise<void>;
  readonly startLocalModelRuntime: (input?: StartLocalModelRuntimeRequest) => Promise<void>;
  readonly stopLocalModelRuntime: () => Promise<void>;
  readonly checkLocalModelRuntime: () => Promise<void>;
};

export function useLocalModelSettingsState(
  client: LocalModelDataClient = defaultDataClient
): LocalModelSettingsState {
  const text = useInterfaceText();
  const [localModel, setLocalModel] = useState<LocalModelHealthStatus | null>(null);
  const [localModels, setLocalModels] = useState<LocalModelLibrary | null>(null);
  const [localModelRuntime, setLocalModelRuntime] = useState<LocalModelRuntimeStatus | null>(null);
  const [modelConnection, setModelConnection] = useState<ModelConnectionConfig | null>(null);
  const [localModelChecking, setLocalModelChecking] = useState(true);
  const [modelConnectionSaving, setModelConnectionSaving] = useState(false);
  const [modelConnectionError, setModelConnectionError] = useState<string | null>(null);
  const [localModelLibraryBusy, setLocalModelLibraryBusy] = useState(false);
  const [localModelLibraryError, setLocalModelLibraryError] = useState<string | null>(null);
  const [localModelRuntimeBusy, setLocalModelRuntimeBusy] = useState(false);
  const [localModelRuntimeError, setLocalModelRuntimeError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadLocalModelState() {
      setLocalModelChecking(true);
      const [snapshot, library, runtime] = await Promise.all([
        loadModelConnectionSnapshot(client),
        Promise.resolve(client.getLocalModels()).catch(() => null),
        Promise.resolve(client.getLocalModelRuntime()).catch(() => null)
      ]);

      if (!cancelled) {
        setModelConnection(snapshot.modelConnection);
        setLocalModel(snapshot.localModel);
        setModelConnectionError(snapshot.modelConnectionError);
        setLocalModels(library);
        setLocalModelRuntime(runtime);
        setLocalModelChecking(false);
      }
    }

    void loadLocalModelState();
    return () => {
      cancelled = true;
    };
  }, [client]);

  const refreshModelHealth = useCallback(async () => {
    setLocalModelChecking(true);
    try {
      setLocalModel(await client.checkLocalModel());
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
  }, [client]);

  const saveModelConnection = useCallback(async (input: UpdateModelConnectionRequest) => {
    setModelConnectionSaving(true);
    setModelConnectionError(null);
    try {
      const nextConnection = await client.updateModelConnection(input);
      setModelConnection(nextConnection);
      setLocalModelChecking(true);
      setLocalModel(await client.checkLocalModel());
      toast.success(text.message("toast.modelConnectionSaved"));
    } catch (error) {
      const message = error instanceof Error ? error.message : "Model connection update failed";
      setModelConnectionError(message);
      toast.error(message);
    } finally {
      setLocalModelChecking(false);
      setModelConnectionSaving(false);
    }
  }, [client, text]);

  const importLocalModel = useCallback(async (
    file: File,
    options?: ImportLocalModelOptions
  ): Promise<ImportLocalModelResult | undefined> => {
    setLocalModelLibraryBusy(true);
    setLocalModelLibraryError(null);
    try {
      const result = await client.importLocalModel(file, options);
      setLocalModels(result.localModels);
      setModelConnection(result.modelConnection);
      setLocalModelChecking(true);
      setLocalModel(await client.checkLocalModel());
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
  }, [client, text]);

  const selectLocalModel = useCallback(async (modelId: string): Promise<ImportLocalModelResult | undefined> => {
    setLocalModelLibraryBusy(true);
    setLocalModelLibraryError(null);
    try {
      const result = await client.selectLocalModel(modelId);
      setLocalModels(result.localModels);
      setModelConnection(result.modelConnection);
      setLocalModelChecking(true);
      setLocalModel(await client.checkLocalModel());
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
  }, [client, text]);

  const scanLocalModels = useCallback(async (): Promise<ImportLocalModelResult | undefined> => {
    setLocalModelLibraryBusy(true);
    setLocalModelLibraryError(null);
    try {
      const result = await client.scanLocalModels();
      setLocalModels(result.localModels);
      setModelConnection(result.modelConnection);
      setLocalModelChecking(true);
      setLocalModel(await client.checkLocalModel());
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
  }, [client, text]);

  const deleteLocalModel = useCallback(async (
    modelId: string,
    input: DeleteLocalModelRequest
  ): Promise<ImportLocalModelResult | undefined> => {
    setLocalModelLibraryBusy(true);
    setLocalModelLibraryError(null);
    try {
      const result = await client.deleteLocalModel(modelId, input);
      setLocalModels(result.localModels);
      setModelConnection(result.modelConnection);
      setLocalModelChecking(true);
      setLocalModel(await client.checkLocalModel());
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
  }, [client, text]);

  const openLocalModelFolder = useCallback(async () => {
    setLocalModelLibraryError(null);
    try {
      await client.openLocalModelFolder();
    } catch (error) {
      setLocalModelLibraryError(error instanceof Error ? error.message : "Could not open the local model folder");
    }
  }, [client]);

  const startLocalModelRuntime = useCallback(async (input?: StartLocalModelRuntimeRequest) => {
    setLocalModelRuntimeBusy(true);
    setLocalModelRuntimeError(null);
    try {
      const runtime = await client.startLocalModelRuntime(input);
      setLocalModelRuntime(runtime);
      setLocalModelChecking(true);
      const [connection, nextModel] = await Promise.all([
        client.getModelConnection(),
        client.checkLocalModel()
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
  }, [client, text]);

  const stopLocalModelRuntime = useCallback(async () => {
    setLocalModelRuntimeBusy(true);
    setLocalModelRuntimeError(null);
    try {
      setLocalModelRuntime(await client.stopLocalModelRuntime());
      toast.success(text.message("toast.runtimeStopped"));
    } catch (error) {
      const message = error instanceof Error ? error.message : "llama.cpp could not be stopped";
      setLocalModelRuntimeError(message);
      toast.error(message);
    } finally {
      setLocalModelRuntimeBusy(false);
    }
  }, [client, text]);

  const checkLocalModelRuntime = useCallback(async () => {
    setLocalModelRuntimeBusy(true);
    setLocalModelRuntimeError(null);
    try {
      setLocalModelRuntime(await client.checkLocalModelRuntime());
      await refreshModelHealth();
      toast.success(text.message("toast.runtimeCheckComplete"));
    } catch (error) {
      const message = error instanceof Error ? error.message : "llama.cpp runtime check failed";
      setLocalModelRuntimeError(message);
      toast.error(message);
    } finally {
      setLocalModelRuntimeBusy(false);
    }
  }, [client, refreshModelHealth, text]);

  return {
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
  };
}
