import { createHash, randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import type { JsonObject, JsonValue, LearningEventInput, StoredLearningEvent } from "@synapse/domain";

const LEARNING_EVENT_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const LEARNING_EVIDENCE_CATEGORIES = new Set([
  "memory",
  "calibration",
  "efficacy",
  "source",
  "provenance",
  "ratification",
  "overlay"
]);

export const adaptersPackage = {
  name: "@synapse/adapters",
  owns: "Local integration adapters"
} as const;

export class LearningEvidenceValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LearningEvidenceValidationError";
  }
}

export class LearningEvidenceConflictError extends Error {
  constructor(eventId: string) {
    super(`Learning event ${eventId} already exists with a different payload`);
    this.name = "LearningEvidenceConflictError";
  }
}

export type LearningEventFilter = {
  readonly studyContextId?: string;
  readonly aggregateId?: string;
};

export type LearningEvidenceStore = {
  readonly appendLearningEvent: (event: LearningEventInput) => StoredLearningEvent;
  readonly readLearningEvents: (filter?: LearningEventFilter) => StoredLearningEvent[];
};

export function createInMemoryLearningEvidenceStore(): LearningEvidenceStore {
  return createLearningEvidenceStore(":memory:");
}

export function createLearningEvidenceStore(location: string): LearningEvidenceStore {
  const database = new DatabaseSync(location);
  applyMigrations(database);
  return new SqliteLearningEvidenceStore(database);
}

class SqliteLearningEvidenceStore implements LearningEvidenceStore {
  constructor(private readonly database: DatabaseSync) {}

  appendLearningEvent(input: LearningEventInput): StoredLearningEvent {
    const event = normalizeLearningEvent(input);
    const payloadJson = stableStringify(event.payload);
    const payloadHash = hashPayload(payloadJson);
    const existing = this.database
      .prepare("SELECT payload_hash FROM learning_events WHERE id = ?")
      .get(event.id) as { payload_hash: string } | undefined;

    if (existing) {
      if (existing.payload_hash !== payloadHash) {
        throw new LearningEvidenceConflictError(event.id);
      }

      return this.readLearningEvents().find((stored) => stored.id === event.id)!;
    }

    this.database
      .prepare(
        `INSERT INTO learning_events (
          id,
          event_type,
          category,
          aggregate_id,
          study_context_id,
          payload_json,
          payload_hash,
          occurred_at,
          causation_id,
          correlation_id,
          recorded_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        event.id,
        event.type,
        event.category,
        event.aggregateId,
        event.studyContextId ?? null,
        payloadJson,
        payloadHash,
        event.occurredAt,
        event.causationId ?? null,
        event.correlationId ?? null,
        event.recordedAt
      );

    return this.readLearningEvents().find((stored) => stored.id === event.id)!;
  }

  readLearningEvents(filter: LearningEventFilter = {}): StoredLearningEvent[] {
    const clauses: string[] = [];
    const values: string[] = [];

    if (filter.studyContextId) {
      clauses.push("study_context_id = ?");
      values.push(filter.studyContextId);
    }

    if (filter.aggregateId) {
      clauses.push("aggregate_id = ?");
      values.push(filter.aggregateId);
    }

    const where = clauses.length > 0 ? ` WHERE ${clauses.join(" AND ")}` : "";
    const rows = this.database
      .prepare(
        `SELECT
          sequence,
          id,
          event_type,
          category,
          aggregate_id,
          study_context_id,
          payload_json,
          payload_hash,
          occurred_at,
          causation_id,
          correlation_id,
          recorded_at
        FROM learning_events${where}
        ORDER BY sequence ASC`
      )
      .all(...values) as SqliteLearningEventRow[];

    return rows.map((row) => ({
      sequence: row.sequence,
      id: row.id,
      type: row.event_type,
      category: row.category,
      aggregateId: row.aggregate_id,
      studyContextId: row.study_context_id ?? undefined,
      payload: JSON.parse(row.payload_json) as JsonObject,
      payloadHash: row.payload_hash,
      occurredAt: row.occurred_at,
      causationId: row.causation_id ?? undefined,
      correlationId: row.correlation_id ?? undefined,
      recordedAt: row.recorded_at
    }));
  }
}

type NormalizedLearningEvent = Required<Pick<LearningEventInput, "id" | "occurredAt">> &
  Omit<LearningEventInput, "id" | "occurredAt"> & {
    readonly recordedAt: string;
  };

type SqliteLearningEventRow = {
  readonly sequence: number;
  readonly id: string;
  readonly event_type: string;
  readonly category: StoredLearningEvent["category"];
  readonly aggregate_id: string;
  readonly study_context_id: string | null;
  readonly payload_json: string;
  readonly payload_hash: string;
  readonly occurred_at: string;
  readonly causation_id: string | null;
  readonly correlation_id: string | null;
  readonly recorded_at: string;
};

function applyMigrations(database: DatabaseSync) {
  database.exec(`
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      applied_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS learning_events (
      sequence INTEGER PRIMARY KEY AUTOINCREMENT,
      id TEXT NOT NULL UNIQUE,
      event_type TEXT NOT NULL,
      category TEXT NOT NULL,
      aggregate_id TEXT NOT NULL,
      study_context_id TEXT,
      payload_json TEXT NOT NULL,
      payload_hash TEXT NOT NULL,
      occurred_at TEXT NOT NULL,
      causation_id TEXT,
      correlation_id TEXT,
      recorded_at TEXT NOT NULL
    );

    INSERT OR IGNORE INTO schema_migrations (version, applied_at)
    VALUES (1, datetime('now'));
  `);
}

function normalizeLearningEvent(input: LearningEventInput): NormalizedLearningEvent {
  const eventId = input.id ?? randomUUID();

  if (!LEARNING_EVENT_ID_PATTERN.test(eventId)) {
    throw new LearningEvidenceValidationError("Learning event id must be a UUID string");
  }

  if (input.type.trim().length === 0) {
    throw new LearningEvidenceValidationError("Learning event type is required");
  }

  if (!LEARNING_EVIDENCE_CATEGORIES.has(input.category)) {
    throw new LearningEvidenceValidationError(`Unsupported Learning evidence category: ${input.category}`);
  }

  if (input.aggregateId.trim().length === 0) {
    throw new LearningEvidenceValidationError("Learning event aggregateId is required");
  }

  assertJsonObject(input.payload);

  const now = new Date().toISOString();

  return {
    ...input,
    id: eventId,
    occurredAt: input.occurredAt ?? now,
    recordedAt: now
  };
}

function assertJsonObject(value: unknown): asserts value is JsonObject {
  if (!isPlainJsonObject(value)) {
    throw new LearningEvidenceValidationError("Learning event payload must be a JSON object");
  }

  assertJsonValue(value, "payload");
}

function assertJsonValue(value: unknown, pathName: string): asserts value is JsonValue {
  if (value === null || typeof value === "string" || typeof value === "boolean") {
    return;
  }

  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      throw new LearningEvidenceValidationError(`Learning event ${pathName} must be finite JSON`);
    }

    return;
  }

  if (Array.isArray(value)) {
    value.forEach((item, index) => assertJsonValue(item, `${pathName}[${index}]`));
    return;
  }

  if (isPlainJsonObject(value)) {
    for (const [key, nested] of Object.entries(value)) {
      assertJsonValue(nested, `${pathName}.${key}`);
    }

    return;
  }

  throw new LearningEvidenceValidationError(`Learning event ${pathName} must be JSON-serializable`);
}

function isPlainJsonObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function stableStringify(value: JsonValue): string {
  if (Array.isArray(value)) {
    return `[${value.map(stableStringify).join(",")}]`;
  }

  if (isPlainJsonObject(value)) {
    return `{${Object.entries(value)
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, nested]) => `${JSON.stringify(key)}:${stableStringify(nested)}`)
      .join(",")}}`;
  }

  return JSON.stringify(value);
}

function hashPayload(payloadJson: string): string {
  return createHash("sha256").update(payloadJson).digest("hex");
}
