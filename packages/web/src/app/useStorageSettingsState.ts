import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import type {
  HealthStatus,
  StorageBackupResult,
  StorageInfo,
  StorageResetRequest,
  StorageRestoreRequest
} from "@synapse/contracts";
import { dataClient as defaultDataClient } from "../data/client";
import type { StorageDataClient } from "../data/types";
import { useInterfaceText } from "./locale";

export type StorageSettingsState = {
  readonly runtimeHealth: HealthStatus | null;
  readonly storageInfo: StorageInfo | null;
  readonly storageBusy: boolean;
  readonly storageError: string | null;
  readonly lastBackup: StorageBackupResult | null;
  readonly refreshStorageInfo: () => Promise<StorageInfo>;
  readonly createStorageBackup: () => Promise<void>;
  readonly restoreStorageBackup: (input: StorageRestoreRequest) => Promise<void>;
  readonly resetStorage: (input: StorageResetRequest) => Promise<void>;
};

export function useStorageSettingsState({
  client = defaultDataClient,
  onLearningDataChanged
}: {
  readonly client?: StorageDataClient;
  readonly onLearningDataChanged: () => Promise<void>;
}): StorageSettingsState {
  const text = useInterfaceText();
  const [runtimeHealth, setRuntimeHealth] = useState<HealthStatus | null>(null);
  const [storageInfo, setStorageInfo] = useState<StorageInfo | null>(null);
  const [storageBusy, setStorageBusy] = useState(false);
  const [storageError, setStorageError] = useState<string | null>(null);
  const [lastBackup, setLastBackup] = useState<StorageBackupResult | null>(null);

  const refreshStorageInfo = useCallback(async () => {
    const [health, storage] = await Promise.all([
      Promise.resolve(client.getHealth()).catch(() => null),
      Promise.resolve(client.getStorageInfo())
    ]);
    setRuntimeHealth(health);
    setStorageInfo(storage);
    return storage;
  }, [client]);

  useEffect(() => {
    let cancelled = false;

    async function loadStorageInfo() {
      const [health, storage] = await Promise.all([
        Promise.resolve(client.getHealth()).catch(() => null),
        Promise.resolve(client.getStorageInfo()).catch(() => null)
      ]);
      if (!cancelled) {
        setRuntimeHealth(health);
        setStorageInfo(storage);
      }
    }

    void loadStorageInfo();
    return () => {
      cancelled = true;
    };
  }, [client]);

  const createStorageBackup = useCallback(async () => {
    setStorageBusy(true);
    setStorageError(null);
    try {
      const backup = await client.createStorageBackup();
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
  }, [client, refreshStorageInfo, text]);

  const restoreStorageBackup = useCallback(async (input: StorageRestoreRequest) => {
    setStorageBusy(true);
    setStorageError(null);
    try {
      const backup = await client.restoreStorageBackup(input);
      setLastBackup(backup);
      await refreshStorageInfo();
      await onLearningDataChanged();
      toast.success(text.message("toast.backupRestored"));
    } catch (error) {
      const message = error instanceof Error ? error.message : "Restore failed";
      setStorageError(message);
      toast.error(message);
    } finally {
      setStorageBusy(false);
    }
  }, [client, onLearningDataChanged, refreshStorageInfo, text]);

  const resetStorage = useCallback(async (input: StorageResetRequest) => {
    setStorageBusy(true);
    setStorageError(null);
    try {
      await client.resetStorage(input);
      setLastBackup(null);
      await refreshStorageInfo();
      await onLearningDataChanged();
      toast.success(input.mode === "demo" ? text.message("toast.demoDataReset") : text.message("toast.localDataReset"));
    } catch (error) {
      const message = error instanceof Error ? error.message : "Reset failed";
      setStorageError(message);
      toast.error(message);
    } finally {
      setStorageBusy(false);
    }
  }, [client, onLearningDataChanged, refreshStorageInfo, text]);

  return {
    runtimeHealth,
    storageInfo,
    storageBusy,
    storageError,
    lastBackup,
    refreshStorageInfo,
    createStorageBackup,
    restoreStorageBackup,
    resetStorage
  };
}
