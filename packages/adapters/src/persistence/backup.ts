import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";

export const SYNAPSE_SQLITE_BACKUP_SCHEMA_VERSION = 1;
export const SYNAPSE_SQLITE_BACKUP_DATABASE_FILE = "synapse.sqlite";
export const SYNAPSE_SQLITE_BACKUP_MANIFEST_FILE = "manifest.json";

export type SynapseSqliteBackupManifest = {
  readonly format: "synapse.sqlite-backup";
  readonly schemaVersion: typeof SYNAPSE_SQLITE_BACKUP_SCHEMA_VERSION;
  readonly appVersion: string;
  readonly createdAt: string;
  readonly database: {
    readonly mode: "persistent";
    readonly sourcePath: string;
    readonly fileName: typeof SYNAPSE_SQLITE_BACKUP_DATABASE_FILE;
    readonly sizeBytes: number;
    readonly sha256: string;
  };
  readonly integrity: {
    readonly algorithm: "sha256";
    readonly sqliteIntegrity: "ok";
    readonly checkedAt: string;
  };
  readonly rebuildable: {
    readonly semanticMemoryIndex: true;
    readonly statisticsProjections: true;
  };
};

export type CreateSynapseSqliteBackupInput = {
  readonly databasePath: string;
  readonly backupDirectory: string;
  readonly appVersion: string;
  readonly createdAt: string;
};

export type SynapseSqliteBackup = {
  readonly directory: string;
  readonly manifestPath: string;
  readonly databasePath: string;
  readonly manifest: SynapseSqliteBackupManifest;
};

const DATA_TABLES = [
  "learning_events",
  "study_contexts",
  "source_inbox_items",
  "normalized_sources",
  "concepts",
  "facet_candidates",
  "retrieval_facets",
  "facet_scheduler_state",
  "review_sessions",
  "prompt_instances",
  "learner_responses",
  "feedback_jobs",
  "feedback_verdicts",
  "authoring_runs",
  "authoring_candidates"
] as const;

export function createSynapseSqliteBackup(input: CreateSynapseSqliteBackupInput): SynapseSqliteBackup {
  const sourcePath = normalizePersistentDatabasePath(input.databasePath);
  const directory = resolve(input.backupDirectory);
  const backupDatabasePath = join(directory, SYNAPSE_SQLITE_BACKUP_DATABASE_FILE);
  const manifestPath = join(directory, SYNAPSE_SQLITE_BACKUP_MANIFEST_FILE);

  mkdirSync(directory, { recursive: true });
  rmSync(backupDatabasePath, { force: true });
  rmSync(manifestPath, { force: true });

  const source = new DatabaseSync(sourcePath);
  try {
    source.exec(`VACUUM INTO ${quoteSqlString(backupDatabasePath)}`);
  } finally {
    source.close();
  }

  const integrity = checkSqliteIntegrity(backupDatabasePath);
  if (integrity !== "ok") {
    rmSync(backupDatabasePath, { force: true });
    throw new Error(`SQLite integrity check failed for backup: ${integrity}`);
  }

  const stat = statSync(backupDatabasePath);
  const sha256 = hashFileSha256(backupDatabasePath);
  const manifest: SynapseSqliteBackupManifest = {
    format: "synapse.sqlite-backup",
    schemaVersion: SYNAPSE_SQLITE_BACKUP_SCHEMA_VERSION,
    appVersion: input.appVersion,
    createdAt: input.createdAt,
    database: {
      mode: "persistent",
      sourcePath,
      fileName: SYNAPSE_SQLITE_BACKUP_DATABASE_FILE,
      sizeBytes: stat.size,
      sha256
    },
    integrity: {
      algorithm: "sha256",
      sqliteIntegrity: "ok",
      checkedAt: input.createdAt
    },
    rebuildable: {
      semanticMemoryIndex: true,
      statisticsProjections: true
    }
  };

  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");

  return {
    directory,
    manifestPath,
    databasePath: backupDatabasePath,
    manifest
  };
}

export function readSynapseSqliteBackup(backupDirectory: string): SynapseSqliteBackup {
  const directory = resolve(backupDirectory);
  const manifestPath = join(directory, SYNAPSE_SQLITE_BACKUP_MANIFEST_FILE);
  const databasePath = join(directory, SYNAPSE_SQLITE_BACKUP_DATABASE_FILE);
  const manifest = parseBackupManifest(readFileSync(manifestPath, "utf8"));

  validateSynapseSqliteBackup({ manifest, databasePath });

  return {
    directory,
    manifestPath,
    databasePath,
    manifest
  };
}

export function restoreSynapseSqliteBackup(input: {
  readonly backupDirectory: string;
  readonly databasePath: string;
}): SynapseSqliteBackup {
  const backup = readSynapseSqliteBackup(input.backupDirectory);
  const targetPath = normalizePersistentDatabasePath(input.databasePath);
  const targetDirectory = dirname(targetPath);
  const tempPath = join(targetDirectory, `.restore-${process.pid}-${Date.now()}.sqlite`);

  mkdirSync(targetDirectory, { recursive: true });
  copyFileSync(backup.databasePath, tempPath);
  validateSynapseSqliteBackup({ manifest: backup.manifest, databasePath: tempPath });
  removeSqliteDatabaseFiles(targetPath);
  renameSync(tempPath, targetPath);

  return backup;
}

export function resetSynapseSqliteDatabase(databasePath: string) {
  removeSqliteDatabaseFiles(normalizePersistentDatabasePath(databasePath));
}

export function inspectSynapseSqliteStorage(databasePath: string) {
  const resolvedPath = normalizePersistentDatabasePath(databasePath);
  const exists = existsSync(resolvedPath);
  const sizeBytes = exists ? statSync(resolvedPath).size : 0;
  const sqliteIntegrity = exists ? checkSqliteIntegrity(resolvedPath) : "ok";
  const dataPresent = exists ? !isSynapseSqliteDatabaseEmpty(resolvedPath) : false;

  return {
    databasePath: resolvedPath,
    dataDirectory: dirname(resolvedPath),
    databaseSizeBytes: sizeBytes,
    sqliteIntegrity: sqliteIntegrity === "ok" ? "ok" as const : "error" as const,
    dataPresent
  };
}

export function isSynapseSqliteDatabaseEmpty(databasePath: string): boolean {
  const resolvedPath = normalizePersistentDatabasePath(databasePath);
  if (!existsSync(resolvedPath)) return true;

  const database = new DatabaseSync(resolvedPath, { readOnly: true });
  try {
    for (const table of DATA_TABLES) {
      if (!tableExists(database, table)) continue;
      const row = database.prepare(`SELECT COUNT(*) AS count FROM ${table}`).get() as { readonly count: number };
      if (row.count > 0) return false;
    }
    return true;
  } finally {
    database.close();
  }
}

export function hashFileSha256(path: string): string {
  return createHash("sha256").update(readFileSync(path)).digest("hex");
}

function validateSynapseSqliteBackup(input: {
  readonly manifest: SynapseSqliteBackupManifest;
  readonly databasePath: string;
}) {
  if (input.manifest.schemaVersion !== SYNAPSE_SQLITE_BACKUP_SCHEMA_VERSION) {
    throw new UnsupportedSynapseBackupSchemaError(input.manifest.schemaVersion);
  }

  if (input.manifest.database.fileName !== SYNAPSE_SQLITE_BACKUP_DATABASE_FILE) {
    throw new InvalidSynapseBackupError("Backup manifest points at an unsupported database file");
  }

  if (!existsSync(input.databasePath)) {
    throw new InvalidSynapseBackupError("Backup database file is missing");
  }

  const stat = statSync(input.databasePath);
  if (stat.size !== input.manifest.database.sizeBytes) {
    throw new InvalidSynapseBackupError("Backup database size does not match the manifest");
  }

  const sha256 = hashFileSha256(input.databasePath);
  if (sha256 !== input.manifest.database.sha256) {
    throw new InvalidSynapseBackupError("Backup database hash does not match the manifest");
  }

  const integrity = checkSqliteIntegrity(input.databasePath);
  if (integrity !== "ok") {
    throw new InvalidSynapseBackupError(`Backup database failed SQLite integrity check: ${integrity}`);
  }
}

function parseBackupManifest(raw: string): SynapseSqliteBackupManifest {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new InvalidSynapseBackupError("Backup manifest is not valid JSON");
  }

  if (!parsed || typeof parsed !== "object") {
    throw new InvalidSynapseBackupError("Backup manifest must be an object");
  }

  const manifest = parsed as Partial<SynapseSqliteBackupManifest>;
  if (manifest.format !== "synapse.sqlite-backup") {
    throw new InvalidSynapseBackupError("Backup manifest has an unsupported format");
  }

  if (manifest.schemaVersion !== SYNAPSE_SQLITE_BACKUP_SCHEMA_VERSION) {
    throw new UnsupportedSynapseBackupSchemaError(manifest.schemaVersion ?? "missing");
  }

  if (!manifest.database || manifest.database.fileName !== SYNAPSE_SQLITE_BACKUP_DATABASE_FILE || typeof manifest.database.sha256 !== "string") {
    throw new InvalidSynapseBackupError("Backup manifest is missing database integrity metadata");
  }

  if (typeof manifest.database.sizeBytes !== "number") {
    throw new InvalidSynapseBackupError("Backup manifest is missing database size metadata");
  }

  return manifest as SynapseSqliteBackupManifest;
}

function checkSqliteIntegrity(databasePath: string): string {
  const database = new DatabaseSync(databasePath, { readOnly: true });
  try {
    const row = database.prepare("PRAGMA integrity_check").get() as { readonly integrity_check: string };
    return row.integrity_check;
  } finally {
    database.close();
  }
}

function tableExists(database: DatabaseSync, tableName: string): boolean {
  const row = database
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?")
    .get(tableName) as { readonly name: string } | undefined;
  return Boolean(row);
}

function removeSqliteDatabaseFiles(databasePath: string) {
  rmSync(databasePath, { force: true });
  rmSync(`${databasePath}-wal`, { force: true });
  rmSync(`${databasePath}-shm`, { force: true });
}

function normalizePersistentDatabasePath(databasePath: string): string {
  if (databasePath === ":memory:" || databasePath.trim().length === 0) {
    throw new Error("A persistent SQLite database path is required");
  }

  return resolve(databasePath);
}

function quoteSqlString(value: string): string {
  return `'${value.replaceAll("'", "''")}'`;
}

export class InvalidSynapseBackupError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidSynapseBackupError";
  }
}

export class UnsupportedSynapseBackupSchemaError extends Error {
  constructor(readonly schemaVersion: unknown) {
    super(`Synapse backup schema version ${String(schemaVersion)} is not supported`);
    this.name = "UnsupportedSynapseBackupSchemaError";
  }
}
