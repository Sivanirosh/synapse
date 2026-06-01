import { dirname, join } from "node:path";
import type {
  HealthStatus,
  StorageBackupRequest,
  StorageBackupResult,
  StorageInfo,
  StorageManagementErrorCode,
  StorageResetRequest,
  StorageRestoreRequest
} from "@synapse/contracts";
import {
  InvalidSynapseBackupError,
  UnsupportedSynapseBackupSchemaError,
  createSynapseSqliteBackup,
  inspectSynapseSqliteStorage,
  type SynapseSqliteBackup
} from "@synapse/adapters";

type SettingsStorageRuntime = NonNullable<HealthStatus["runtime"]>;

export type SettingsStorageRouteRequest = {
  readonly runtime: SettingsStorageRuntime;
  readonly now: string;
  readonly appVersion: string;
  readonly defaultBackupDirectory?: string;
  readonly hasData: () => boolean;
  readonly restoreFromBackup: (backupDirectory: string) => SynapseSqliteBackup;
  readonly resetStorage: (mode: "demo" | "all") => void;
};

export function getSettingsStorageRoute(request: SettingsStorageRouteRequest) {
  return routeWithStorageErrors(() => ({
    status: 200 as const,
    body: {
      storage: createStorageInfo(request)
    }
  }));
}

export function createSettingsStorageBackupRoute(
  request: SettingsStorageRouteRequest & { readonly body?: StorageBackupRequest }
) {
  return routeWithStorageErrors(() => {
    const databasePath = requirePersistentDatabasePath(request.runtime);
    const backupDirectory =
      request.body?.backupDirectory ??
      join(dirname(databasePath), "backups", `synapse-backup-${request.now.replace(/[:.]/g, "-")}`);
    const backup = createSynapseSqliteBackup({
      databasePath,
      backupDirectory,
      appVersion: request.appVersion,
      createdAt: request.now
    });

    return {
      status: 201 as const,
      body: {
        backup: toBackupResult(backup)
      }
    };
  });
}

export function restoreSettingsStorageRoute(
  request: SettingsStorageRouteRequest & { readonly body: StorageRestoreRequest }
) {
  return routeWithStorageErrors(() => {
    requirePersistentDatabasePath(request.runtime);

    if (request.hasData() && !(request.body.overwrite && request.body.confirmation === "RESTORE")) {
      return storageErrorResponse(
        "restore_would_overwrite",
        "Restore would overwrite existing local data. Confirm overwrite to continue.",
        409
      );
    }

    const backup = request.restoreFromBackup(request.body.backupDirectory);
    return {
      status: 200 as const,
      body: {
        backup: toBackupResult(backup),
        storage: createStorageInfo(request)
      }
    };
  });
}

export function resetSettingsStorageRoute(
  request: SettingsStorageRouteRequest & { readonly body: StorageResetRequest }
) {
  return routeWithStorageErrors(() => {
    requirePersistentDatabasePath(request.runtime);
    const requiredConfirmation = request.body.mode === "demo" ? "RESET DEMO DATA" : "RESET ALL LOCAL DATA";

    if (request.body.confirmation !== requiredConfirmation) {
      return storageErrorResponse(
        "destructive_confirmation_required",
        `Type ${requiredConfirmation} to confirm this destructive reset.`,
        400
      );
    }

    request.resetStorage(request.body.mode);
    return {
      status: 200 as const,
      body: {
        ok: true,
        storage: createStorageInfo(request)
      }
    };
  });
}

function createStorageInfo(request: SettingsStorageRouteRequest): StorageInfo {
  const databasePath = request.runtime.databasePath;
  if (request.runtime.databaseMode !== "persistent" || !databasePath) {
    return {
      runtime: request.runtime,
      health: {
        status: "unavailable",
        checkedAt: request.now,
        databaseMode: request.runtime.databaseMode,
        databasePath,
        defaultBackupDirectory: request.defaultBackupDirectory,
        dataPresent: request.hasData(),
        writable: false,
        sqliteIntegrity: "not_checked",
        errorCode: "storage_unavailable",
        errorMessage: "Backup, restore, and reset require a persistent SQLite database path."
      }
    };
  }

  const inspected = inspectSynapseSqliteStorage(databasePath);
  return {
    runtime: request.runtime,
    health: {
      status: inspected.sqliteIntegrity === "ok" ? "ok" : "error",
      checkedAt: request.now,
      databaseMode: "persistent",
      databasePath: inspected.databasePath,
      dataDirectory: inspected.dataDirectory,
      defaultBackupDirectory: request.defaultBackupDirectory,
      dataPresent: inspected.dataPresent,
      writable: true,
      databaseSizeBytes: inspected.databaseSizeBytes,
      sqliteIntegrity: inspected.sqliteIntegrity,
      ...(inspected.sqliteIntegrity === "ok"
        ? {}
        : {
            errorCode: "database_busy" as const,
            errorMessage: "SQLite integrity check did not return ok."
          })
    }
  };
}

function toBackupResult(backup: SynapseSqliteBackup): StorageBackupResult {
  return {
    directory: backup.directory,
    manifestPath: backup.manifestPath,
    databasePath: backup.databasePath,
    manifest: backup.manifest
  };
}

function requirePersistentDatabasePath(runtime: SettingsStorageRuntime): string {
  if (runtime.databaseMode !== "persistent" || !runtime.databasePath) {
    throw new StorageRouteError(
      "storage_unavailable",
      "Backup, restore, and reset require a persistent SQLite database path.",
      409
    );
  }

  return runtime.databasePath;
}

function routeWithStorageErrors<T extends { readonly status: number; readonly body: unknown }>(run: () => T): T {
  try {
    return run();
  } catch (error) {
    if (error instanceof StorageRouteError) {
      return storageErrorResponse(error.code, error.message, error.status) as T;
    }

    if (error instanceof UnsupportedSynapseBackupSchemaError) {
      return storageErrorResponse("schema_version_unsupported", error.message, 422) as T;
    }

    if (error instanceof InvalidSynapseBackupError) {
      return storageErrorResponse("invalid_backup", error.message, 422) as T;
    }

    if (isPermissionError(error)) {
      return storageErrorResponse(
        "permission_denied",
        error instanceof Error ? error.message : "Filesystem permission denied.",
        403
      ) as T;
    }

    return storageErrorResponse(
      "database_busy",
      error instanceof Error ? error.message : "Storage operation failed.",
      500
    ) as T;
  }
}

function storageErrorResponse(code: StorageManagementErrorCode, message: string, status: number) {
  return {
    status,
    body: {
      error: {
        code,
        message
      }
    }
  };
}

function isPermissionError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const code = (error as { readonly code?: unknown }).code;
  return code === "EACCES" || code === "EPERM";
}

class StorageRouteError extends Error {
  constructor(
    readonly code: StorageManagementErrorCode,
    message: string,
    readonly status: number
  ) {
    super(message);
    this.name = "StorageRouteError";
  }
}
