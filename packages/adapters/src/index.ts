import { createHash, randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
export * from "./agent-runtime";
export * from "./learning-copilot";
export * from "./model-gateway";
export * from "./tool-registry";
export * from "./voice";
import {
  createInitialSchedulerState,
  createReviewEvent,
  estimateRetrievability,
  isDue,
  isCalibrationOutcome,
  renderDeterministicPromptInstance,
  schedule
} from "@synapse/domain";
import type {
  ActivePromptContext,
  CalibrationOutcomeResult,
  GetStudyContextStatisticsInput,
  JsonObject,
  JsonValue,
  AddSourceInboxEntryInput,
  ClassifySourceInput,
  Concept,
  CreateConceptInput,
  CreateStudyContextInput,
  LearningEventInput,
  LearningEvidenceProjection,
  NormalizeSourceInboxEntryInput,
  NormalizedSourceRecord,
  MemoryOutcomeResult,
  OpenLearnerModel,
  PromoteSourceInput,
  PromptInstance,
  ProposeRetrievalFacetInput,
  ProjectionCheckpoint,
  RatifyRetrievalFacetInput,
  RetrievalFacet,
  RetrievalFacetCandidate,
  ReviewSession,
  ReviewSessionStartResult,
  StudyContextStatistics,
  SubmitCalibrationOutcomeInput,
  StartReviewSessionInput,
  SubmitMemoryOutcomeInput,
  SourceChunk,
  SourceInboxEntry,
  SourceInboxContentType,
  SourceIngestError,
  SourceClassification,
  SourceClassificationValue,
  SourceAuthorityEligibility,
  SourceNormalizationResult,
  StudyContext,
  StudyContextMode,
  StoredLearningEvent,
  UpdateStudyContextLanguageInput
} from "@synapse/domain";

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
const STUDY_CONTEXT_MODES = new Set(["personal", "course-exam"]);
const STUDY_LANGUAGE_PATTERN = /^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/;
const SOURCE_INBOX_CONTENT_TYPES = new Set(["text/plain", "text/markdown"]);
const MAX_SOURCE_INBOX_CHARACTERS = 200_000;
const DEFAULT_MAX_CHUNK_CHARACTERS = 4_000;
const SOURCE_CLASSIFICATIONS = new Set([
  "authority_set",
  "learner_added_exam_scope",
  "learner_overlay",
  "unclassified"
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

export type ValidationIssue = {
  readonly field: string;
  readonly code: string;
  readonly message: string;
};

export class StudyContextValidationError extends Error {
  constructor(readonly issues: readonly ValidationIssue[]) {
    super("Study Context creation request is invalid");
    this.name = "StudyContextValidationError";
  }
}

export class SourceInboxValidationError extends Error {
  constructor(readonly issues: readonly ValidationIssue[]) {
    super("Source Inbox entry request is invalid");
    this.name = "SourceInboxValidationError";
  }
}

export class ProvenanceClassificationError extends Error {
  constructor(readonly issues: readonly ValidationIssue[]) {
    super("Source classification request is invalid");
    this.name = "ProvenanceClassificationError";
  }
}

export class FlashcardRatificationError extends Error {
  constructor(readonly issues: readonly ValidationIssue[]) {
    super("Flashcard Ratification request is invalid");
    this.name = "FlashcardRatificationError";
  }
}

export class ReviewSessionError extends Error {
  constructor(readonly issues: readonly ValidationIssue[]) {
    super("Review session request is invalid");
    this.name = "ReviewSessionError";
  }
}

export type LearningEventFilter = {
  readonly studyContextId?: string;
  readonly aggregateId?: string;
};

export type LearningEvidenceStore = {
  readonly appendLearningEvent: (event: LearningEventInput) => StoredLearningEvent;
  readonly readLearningEvents: (filter?: LearningEventFilter) => StoredLearningEvent[];
  readonly rebuildProjection: <TState extends JsonObject>(
    projection: LearningEvidenceProjection<TState>
  ) => ProjectionCheckpoint<TState>;
  readonly getProjectionCheckpoint: <TState extends JsonObject = JsonObject>(
    name: string
  ) => ProjectionCheckpoint<TState> | undefined;
};

export type StudyContextStore = {
  readonly createStudyContext: (input: CreateStudyContextInput) => StudyContext;
  readonly getStudyContext: (id: string) => StudyContext | undefined;
  readonly listStudyContexts: () => StudyContext[];
  readonly updateStudyContextLanguage: (input: UpdateStudyContextLanguageInput) => StudyContext;
};

export type SourceInboxStore = {
  readonly addSourceInboxEntry: (input: AddSourceInboxEntryInput) => SourceInboxEntry;
  readonly listSourceInboxEntries: (studyContextId: string) => SourceInboxEntry[];
  readonly normalizeSourceInboxEntry: (input: NormalizeSourceInboxEntryInput) => SourceNormalizationResult;
  readonly listNormalizedSources: (studyContextId: string) => NormalizedSourceRecord[];
  readonly listSourceChunks: (sourceId: string) => SourceChunk[];
  readonly listSourceIngestErrors: (sourceInboxEntryId: string) => SourceIngestError[];
};

export type ProvenanceLedgerStore = {
  readonly getSourceClassification: (sourceId: string) => SourceClassification;
  readonly classifySource: (input: ClassifySourceInput) => SourceClassification;
  readonly getAuthorityEligibility: (sourceId: string) => SourceAuthorityEligibility;
  readonly promoteSourceToAuthority: (input: PromoteSourceInput) => SourceClassification;
  readonly promoteSourceToLearnerAddedExamScope: (input: PromoteSourceInput) => SourceClassification;
};

export type FlashcardStore = {
  readonly createConcept: (input: CreateConceptInput) => Concept;
  readonly listConcepts: (studyContextId: string) => Concept[];
  readonly proposeRetrievalFacet: (input: ProposeRetrievalFacetInput) => RetrievalFacetCandidate;
  readonly listFacetCandidates: (conceptId: string) => RetrievalFacetCandidate[];
  readonly ratifyRetrievalFacet: (input: RatifyRetrievalFacetInput) => RetrievalFacet;
  readonly listScheduledRetrievalFacets: (studyContextId: string) => RetrievalFacet[];
};

export type ReviewOrchestratorStore = {
  readonly startReviewSession: (input: StartReviewSessionInput) => ReviewSessionStartResult;
  readonly currentPrompt: (sessionId: string) => PromptInstance | undefined;
  readonly getActivePromptContext: (sessionId: string) => ActivePromptContext;
  readonly submitMemoryOutcome: (input: SubmitMemoryOutcomeInput) => MemoryOutcomeResult;
  readonly submitCalibrationOutcome: (input: SubmitCalibrationOutcomeInput) => CalibrationOutcomeResult;
};

export type StatisticsStore = {
  readonly getStudyContextStatistics: (input: GetStudyContextStatisticsInput) => StudyContextStatistics;
  readonly rebuildStatistics: (input: GetStudyContextStatisticsInput) => StudyContextStatistics;
  readonly getOpenLearnerModel: (input: GetStudyContextStatisticsInput) => OpenLearnerModel;
  readonly rebuildOpenLearnerModel: (input: GetStudyContextStatisticsInput) => OpenLearnerModel;
};

export type SynapsePersistenceStore = LearningEvidenceStore &
  StudyContextStore &
  SourceInboxStore &
  ProvenanceLedgerStore &
  FlashcardStore &
  ReviewOrchestratorStore &
  StatisticsStore;

export function createInMemoryLearningEvidenceStore(): SynapsePersistenceStore {
  return createLearningEvidenceStore(":memory:");
}

export function createLearningEvidenceStore(location: string): SynapsePersistenceStore {
  const database = new DatabaseSync(location);
  applyMigrations(database);
  return new SqliteLearningEvidenceStore(database);
}

class SqliteLearningEvidenceStore implements SynapsePersistenceStore {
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

  rebuildProjection<TState extends JsonObject>(
    projection: LearningEvidenceProjection<TState>
  ): ProjectionCheckpoint<TState> {
    const events = this.readLearningEvents();
    const state = events.reduce((current, event) => projection.apply(current, event), projection.initialState());
    const checkpoint: ProjectionCheckpoint<TState> = {
      name: projection.name,
      lastSequence: events.at(-1)?.sequence ?? 0,
      state,
      rebuiltAt: new Date().toISOString()
    };
    const stateJson = stableStringify(checkpoint.state);

    this.database.exec("BEGIN IMMEDIATE");

    try {
      this.database
        .prepare(
          `INSERT INTO projection_state (
            name,
            last_sequence,
            state_json,
            rebuilt_at
          ) VALUES (?, ?, ?, ?)
          ON CONFLICT(name) DO UPDATE SET
            last_sequence = excluded.last_sequence,
            state_json = excluded.state_json,
            rebuilt_at = excluded.rebuilt_at`
        )
        .run(checkpoint.name, checkpoint.lastSequence, stateJson, checkpoint.rebuiltAt);
      this.database.exec("COMMIT");
    } catch (error) {
      this.database.exec("ROLLBACK");
      throw error;
    }

    return checkpoint;
  }

  getProjectionCheckpoint<TState extends JsonObject = JsonObject>(
    name: string
  ): ProjectionCheckpoint<TState> | undefined {
    const row = this.database
      .prepare(
        `SELECT name, last_sequence, state_json, rebuilt_at
        FROM projection_state
        WHERE name = ?`
      )
      .get(name) as SqliteProjectionStateRow | undefined;

    if (!row) {
      return undefined;
    }

    return {
      name: row.name,
      lastSequence: row.last_sequence,
      state: JSON.parse(row.state_json) as TState,
      rebuiltAt: row.rebuilt_at
    };
  }

  createStudyContext(input: CreateStudyContextInput): StudyContext {
    const context = normalizeStudyContext(input);

    this.database
      .prepare(
        `INSERT INTO study_contexts (
          id,
          name,
          mode,
          study_language,
          created_at,
          updated_at
        ) VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(context.id, context.name, context.mode, context.studyLanguage, context.createdAt, context.updatedAt);

    return context;
  }

  getStudyContext(id: string): StudyContext | undefined {
    const row = this.database
      .prepare(
        `SELECT id, name, mode, study_language, created_at, updated_at
        FROM study_contexts
        WHERE id = ?`
      )
      .get(id) as SqliteStudyContextRow | undefined;

    return row ? mapStudyContextRow(row) : undefined;
  }

  listStudyContexts(): StudyContext[] {
    const rows = this.database
      .prepare(
        `SELECT id, name, mode, study_language, created_at, updated_at
        FROM study_contexts
        ORDER BY created_at ASC, id ASC`
      )
      .all() as SqliteStudyContextRow[];

    return rows.map(mapStudyContextRow);
  }

  updateStudyContextLanguage(input: UpdateStudyContextLanguageInput): StudyContext {
    const existing = this.getStudyContext(input.studyContextId);
    const studyLanguage = typeof input.studyLanguage === "string" ? input.studyLanguage.trim() : "";

    if (!existing) {
      throw new StudyContextValidationError([
        {
          field: "studyContextId",
          code: "not_found",
          message: "Study Context does not exist"
        }
      ]);
    }

    if (!STUDY_LANGUAGE_PATTERN.test(studyLanguage)) {
      throw new StudyContextValidationError([
        {
          field: "studyLanguage",
          code: "invalid",
          message: "Study language must be a BCP 47-style language tag"
        }
      ]);
    }

    const updated: StudyContext = {
      ...existing,
      studyLanguage,
      updatedAt: new Date().toISOString()
    };

    this.database
      .prepare("UPDATE study_contexts SET study_language = ?, updated_at = ? WHERE id = ?")
      .run(updated.studyLanguage, updated.updatedAt, updated.id);

    return updated;
  }

  addSourceInboxEntry(input: AddSourceInboxEntryInput): SourceInboxEntry {
    const entry = normalizeSourceInboxEntry(input, this.getStudyContext(input.studyContextId));

    this.database
      .prepare(
        `INSERT INTO source_inbox_items (
          id,
          study_context_id,
          content_type,
          title,
          body,
          body_hash,
          character_count,
          created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        entry.id,
        entry.studyContextId,
        entry.contentType,
        entry.title ?? null,
        entry.body,
        entry.bodyHash,
        entry.characterCount,
        entry.createdAt
      );

    return entry;
  }

  listSourceInboxEntries(studyContextId: string): SourceInboxEntry[] {
    const rows = this.database
      .prepare(
        `SELECT id, study_context_id, content_type, title, body, body_hash, character_count, created_at
        FROM source_inbox_items
        WHERE study_context_id = ?
        ORDER BY sequence ASC`
      )
      .all(studyContextId) as SqliteSourceInboxEntryRow[];

    return rows.map(mapSourceInboxEntryRow);
  }

  normalizeSourceInboxEntry(input: NormalizeSourceInboxEntryInput): SourceNormalizationResult {
    const existingSource = this.getNormalizedSourceByInboxEntry(input.sourceInboxEntryId);

    if (existingSource) {
      return {
        source: existingSource,
        chunks: this.listSourceChunks(existingSource.id),
        errors: this.listSourceIngestErrors(input.sourceInboxEntryId)
      };
    }

    const existingErrors = this.listSourceIngestErrors(input.sourceInboxEntryId);

    if (existingErrors.length > 0) {
      return {
        chunks: [],
        errors: existingErrors
      };
    }

    const entry = this.getSourceInboxEntry(input.sourceInboxEntryId);

    if (!entry) {
      const error = this.insertSourceIngestError({
        sourceInboxEntryId: input.sourceInboxEntryId,
        code: "source_inbox_entry_not_found",
        message: "Source Inbox entry does not exist"
      });
      return {
        chunks: [],
        errors: [error]
      };
    }

    const maxChunkCharacters = input.maxChunkCharacters ?? DEFAULT_MAX_CHUNK_CHARACTERS;
    const normalizedText = normalizeSourceText(entry.body);
    const chunkDrafts = chunkSourceText({
      text: normalizedText,
      contentType: entry.contentType,
      maxChunkCharacters
    });

    if (chunkDrafts.errors.length > 0) {
      const errors = chunkDrafts.errors.map((error) =>
        this.insertSourceIngestError({
          sourceInboxEntryId: input.sourceInboxEntryId,
          code: error.code,
          message: error.message
        })
      );

      return {
        chunks: [],
        errors
      };
    }

    const now = new Date().toISOString();
    const source: NormalizedSourceRecord = {
      id: randomUUID(),
      sourceInboxEntryId: entry.id,
      studyContextId: entry.studyContextId,
      contentType: entry.contentType,
      title: entry.title,
      fingerprint: hashPayload(`${entry.contentType}\0${normalizedText}`),
      normalizedText,
      characterCount: normalizedText.length,
      createdAt: now
    };
    const chunks = chunkDrafts.chunks.map((chunk, index): SourceChunk => {
      const sequence = index + 1;
      return {
        id: randomUUID(),
        sourceId: source.id,
        sequence,
        headingPath: chunk.headingPath,
        text: chunk.text,
        fingerprint: hashPayload(`${source.fingerprint}\0${sequence}\0${chunk.text}`),
        startOffset: chunk.startOffset,
        endOffset: chunk.endOffset,
        createdAt: now
      };
    });

    this.database.exec("BEGIN IMMEDIATE");

    try {
      this.database
        .prepare(
          `INSERT INTO normalized_sources (
            id,
            source_inbox_entry_id,
            study_context_id,
            content_type,
            title,
            fingerprint,
            normalized_text,
            character_count,
            created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          source.id,
          source.sourceInboxEntryId,
          source.studyContextId,
          source.contentType,
          source.title ?? null,
          source.fingerprint,
          source.normalizedText,
          source.characterCount,
          source.createdAt
        );

      for (const chunk of chunks) {
        this.insertSourceChunk(chunk);
      }

      this.database.exec("COMMIT");
    } catch (error) {
      this.database.exec("ROLLBACK");
      throw error;
    }

    return {
      source,
      chunks,
      errors: []
    };
  }

  listNormalizedSources(studyContextId: string): NormalizedSourceRecord[] {
    const rows = this.database
      .prepare(
        `SELECT id, source_inbox_entry_id, study_context_id, content_type, title, fingerprint,
          normalized_text, character_count, created_at
        FROM normalized_sources
        WHERE study_context_id = ?
        ORDER BY sequence ASC`
      )
      .all(studyContextId) as SqliteNormalizedSourceRow[];

    return rows.map(mapNormalizedSourceRow);
  }

  listSourceChunks(sourceId: string): SourceChunk[] {
    const rows = this.database
      .prepare(
        `SELECT id, source_id, chunk_sequence, heading_path_json, text, fingerprint,
          start_offset, end_offset, created_at
        FROM source_chunks
        WHERE source_id = ?
        ORDER BY chunk_sequence ASC`
      )
      .all(sourceId) as SqliteSourceChunkRow[];

    return rows.map(mapSourceChunkRow);
  }

  listSourceIngestErrors(sourceInboxEntryId: string): SourceIngestError[] {
    const rows = this.database
      .prepare(
        `SELECT id, source_inbox_entry_id, code, message, created_at
        FROM source_ingest_errors
        WHERE source_inbox_entry_id = ?
        ORDER BY sequence ASC`
      )
      .all(sourceInboxEntryId) as SqliteSourceIngestErrorRow[];

    return rows.map(mapSourceIngestErrorRow);
  }

  getSourceClassification(sourceId: string): SourceClassification {
    const source = this.getNormalizedSource(sourceId);

    if (!source) {
      throw new ProvenanceClassificationError([
        {
          field: "sourceId",
          code: "not_found",
          message: "Normalized source does not exist"
        }
      ]);
    }

    const explicit = this.getExplicitSourceClassification(sourceId);

    if (explicit) {
      return explicit;
    }

    const context = this.getStudyContext(source.studyContextId);
    const classification = context?.mode === "personal" ? "authority_set" : "unclassified";

    return {
      sourceId: source.id,
      studyContextId: source.studyContextId,
      classification,
      defaulted: true
    };
  }

  classifySource(input: ClassifySourceInput): SourceClassification {
    const source = this.getNormalizedSource(input.sourceId);
    const issues = validateSourceClassification(input, source);

    if (source) {
      const context = this.getStudyContext(source.studyContextId);

      if (context?.mode === "personal" && input.classification === "learner_added_exam_scope") {
        issues.push({
          field: "classification",
          code: "unsupported",
          message: "Personal Study Context sources cannot be learner-added exam scope"
        });
      }
    }

    if (issues.length > 0 || !source) {
      throw new ProvenanceClassificationError(issues);
    }

    const classifiedAt = new Date().toISOString();

    this.database
      .prepare(
        `INSERT INTO source_classifications (
          source_id,
          study_context_id,
          classification,
          classified_at
        ) VALUES (?, ?, ?, ?)
        ON CONFLICT(source_id) DO UPDATE SET
          classification = excluded.classification,
          classified_at = excluded.classified_at`
      )
      .run(input.sourceId, source.studyContextId, input.classification, classifiedAt);

    return {
      sourceId: input.sourceId,
      studyContextId: source.studyContextId,
      classification: input.classification,
      defaulted: false,
      classifiedAt
    };
  }

  getAuthorityEligibility(sourceId: string): SourceAuthorityEligibility {
    const classification = this.getSourceClassification(sourceId);

    if (classification.classification === "authority_set") {
      return {
        sourceId,
        studyContextId: classification.studyContextId,
        classification: classification.classification,
        eligible: true
      };
    }

    return {
      sourceId,
      studyContextId: classification.studyContextId,
      classification: classification.classification,
      eligible: false,
      reason: authorityIneligibilityReason(classification.classification)
    };
  }

  promoteSourceToAuthority(input: PromoteSourceInput): SourceClassification {
    const classification = this.classifySource({
      sourceId: input.sourceId,
      classification: "authority_set"
    });
    this.appendLearningEvent({
      type: "SourcePromotedToAuthority",
      category: "provenance",
      aggregateId: input.sourceId,
      studyContextId: classification.studyContextId,
      payload: {
        sourceId: input.sourceId,
        classification: "authority_set"
      }
    });
    return classification;
  }

  promoteSourceToLearnerAddedExamScope(input: PromoteSourceInput): SourceClassification {
    const classification = this.classifySource({
      sourceId: input.sourceId,
      classification: "learner_added_exam_scope"
    });
    this.appendLearningEvent({
      type: "SourcePromotedToLearnerAddedExamScope",
      category: "provenance",
      aggregateId: input.sourceId,
      studyContextId: classification.studyContextId,
      payload: {
        sourceId: input.sourceId,
        classification: "learner_added_exam_scope"
      }
    });
    return classification;
  }

  createConcept(input: CreateConceptInput): Concept {
    const concept = normalizeConcept(input, this.getStudyContext(input.studyContextId));

    this.database.exec("BEGIN IMMEDIATE");

    try {
      this.database
        .prepare(
          `INSERT INTO concepts (
            id,
            study_context_id,
            label,
            created_at
          ) VALUES (?, ?, ?, ?)`
        )
        .run(concept.id, concept.studyContextId, concept.label, concept.createdAt);
      this.appendLearningEvent({
        type: "ConceptCreated",
        category: "ratification",
        aggregateId: concept.id,
        studyContextId: concept.studyContextId,
        payload: {
          conceptId: concept.id,
          label: concept.label
        }
      });
      this.database.exec("COMMIT");
    } catch (error) {
      this.database.exec("ROLLBACK");
      throw error;
    }

    return concept;
  }

  listConcepts(studyContextId: string): Concept[] {
    const rows = this.database
      .prepare(
        `SELECT id, study_context_id, label, created_at
        FROM concepts
        WHERE study_context_id = ?
        ORDER BY sequence ASC`
      )
      .all(studyContextId) as SqliteConceptRow[];

    return rows.map(mapConceptRow);
  }

  proposeRetrievalFacet(input: ProposeRetrievalFacetInput): RetrievalFacetCandidate {
    const concept = this.getConcept(input.conceptId);
    const candidate = normalizeRetrievalFacetCandidate(input, concept);

    this.database.exec("BEGIN IMMEDIATE");

    try {
      this.database
        .prepare(
          `INSERT INTO facet_candidates (
            id,
            concept_id,
            study_context_id,
            expected_recall,
            source_anchor_ids_json,
            status,
            created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          candidate.id,
          candidate.conceptId,
          candidate.studyContextId,
          candidate.expectedRecall,
          stableStringify(candidate.sourceAnchorIds),
          candidate.status,
          candidate.createdAt
        );
      this.appendLearningEvent({
        type: "RetrievalFacetProposed",
        category: "ratification",
        aggregateId: candidate.id,
        studyContextId: candidate.studyContextId,
        payload: {
          candidateId: candidate.id,
          conceptId: candidate.conceptId,
          expectedRecall: candidate.expectedRecall,
          sourceAnchorIds: candidate.sourceAnchorIds
        }
      });
      this.database.exec("COMMIT");
    } catch (error) {
      this.database.exec("ROLLBACK");
      throw error;
    }

    return candidate;
  }

  listFacetCandidates(conceptId: string): RetrievalFacetCandidate[] {
    const rows = this.database
      .prepare(
        `SELECT id, concept_id, study_context_id, expected_recall, source_anchor_ids_json, status, created_at
        FROM facet_candidates
        WHERE concept_id = ?
        ORDER BY sequence ASC`
      )
      .all(conceptId) as SqliteRetrievalFacetCandidateRow[];

    return rows.map(mapRetrievalFacetCandidateRow);
  }

  ratifyRetrievalFacet(input: RatifyRetrievalFacetInput): RetrievalFacet {
    const candidate = this.getRetrievalFacetCandidate(input.candidateId);
    const issues = validateRatificationInput(input, candidate);

    if (issues.length > 0 || !candidate) {
      throw new FlashcardRatificationError(issues);
    }

    const existing = this.getRetrievalFacetByCandidate(input.candidateId);

    if (existing || candidate.status === "ratified") {
      throw new FlashcardRatificationError([
        {
          field: "candidateId",
          code: "already_ratified",
          message: "Retrieval Facet candidate is already ratified"
        }
      ]);
    }

    const schedulerState = createInitialSchedulerState({
      retrievalFacetId: randomUUID(),
      now: input.ratifiedAt
    });
    const facet: RetrievalFacet = {
      id: schedulerState.retrievalFacetId,
      candidateId: candidate.id,
      conceptId: candidate.conceptId,
      studyContextId: candidate.studyContextId,
      expectedRecall: candidate.expectedRecall,
      sourceAnchorIds: candidate.sourceAnchorIds,
      schedulerState,
      ratifiedAt: new Date(input.ratifiedAt).toISOString()
    };

    this.database.exec("BEGIN IMMEDIATE");

    try {
      this.database
        .prepare(
          `INSERT INTO retrieval_facets (
            id,
            candidate_id,
            concept_id,
            study_context_id,
            expected_recall,
            source_anchor_ids_json,
            ratified_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          facet.id,
          facet.candidateId,
          facet.conceptId,
          facet.studyContextId,
          facet.expectedRecall,
          stableStringify(facet.sourceAnchorIds),
          facet.ratifiedAt
        );
      this.database
        .prepare(
          `INSERT INTO facet_scheduler_state (
            retrieval_facet_id,
            scheduler_state_json
          ) VALUES (?, ?)`
        )
        .run(facet.id, stableStringify(facet.schedulerState as unknown as JsonObject));
      this.database.prepare("UPDATE facet_candidates SET status = 'ratified' WHERE id = ?").run(candidate.id);
      this.appendLearningEvent({
        type: "RetrievalFacetRatified",
        category: "ratification",
        aggregateId: facet.id,
        studyContextId: facet.studyContextId,
        payload: {
          retrievalFacetId: facet.id,
          candidateId: facet.candidateId,
          conceptId: facet.conceptId,
          schedulerState: facet.schedulerState as unknown as JsonObject
        }
      });
      this.database.exec("COMMIT");
    } catch (error) {
      this.database.exec("ROLLBACK");
      throw error;
    }

    return facet;
  }

  listScheduledRetrievalFacets(studyContextId: string): RetrievalFacet[] {
    const rows = this.database
      .prepare(
        `SELECT
          rf.id,
          rf.candidate_id,
          rf.concept_id,
          rf.study_context_id,
          rf.expected_recall,
          rf.source_anchor_ids_json,
          rf.ratified_at,
          fss.scheduler_state_json
        FROM retrieval_facets rf
        INNER JOIN facet_scheduler_state fss ON fss.retrieval_facet_id = rf.id
        WHERE rf.study_context_id = ?
        ORDER BY rf.sequence ASC`
      )
      .all(studyContextId) as SqliteRetrievalFacetRow[];

    return rows.map(mapRetrievalFacetRow);
  }

  startReviewSession(input: StartReviewSessionInput): ReviewSessionStartResult {
    const now = normalizeReviewDate(input.now, "now");
    const studyContext = this.getStudyContext(input.studyContextId);

    if (!studyContext) {
      throw new ReviewSessionError([
        {
          field: "studyContextId",
          code: "not_found",
          message: "Study Context does not exist"
        }
      ]);
    }

    const facet = this.listScheduledRetrievalFacets(input.studyContextId)
      .filter((candidate) => isDue(candidate.schedulerState, now))
      .sort((left, right) => left.schedulerState.due.localeCompare(right.schedulerState.due))[0];

    if (!facet) {
      throw new ReviewSessionError([
        {
          field: "studyContextId",
          code: "no_due_retrieval_facets",
          message: "No due Retrieval Facets exist for this Study Context"
        }
      ]);
    }

    const promptInstance = renderDeterministicPromptInstance({
      retrievalFacet: facet,
      renderedAt: now
    });
    const session: ReviewSession = {
      id: input.id ?? randomUUID(),
      studyContextId: input.studyContextId,
      retrievalFacetId: facet.id,
      promptInstanceId: promptInstance.id,
      status: "active",
      startedAt: now
    };

    if (!LEARNING_EVENT_ID_PATTERN.test(session.id)) {
      throw new ReviewSessionError([
        {
          field: "id",
          code: "invalid",
          message: "Review session id must be a UUID string"
        }
      ]);
    }

    this.database.exec("BEGIN IMMEDIATE");

    try {
      this.database
        .prepare(
          `INSERT INTO review_sessions (
            id,
            study_context_id,
            retrieval_facet_id,
            prompt_instance_id,
            status,
            started_at,
            completed_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          session.id,
          session.studyContextId,
          session.retrievalFacetId,
          session.promptInstanceId,
          session.status,
          session.startedAt,
          null
        );
      this.database
        .prepare(
          `INSERT INTO prompt_instances (
            id,
            session_id,
            retrieval_facet_id,
            study_context_id,
            prompt_json,
            rendered_at
          ) VALUES (?, ?, ?, ?, ?, ?)`
        )
        .run(
          promptInstance.id,
          session.id,
          promptInstance.retrievalFacetId,
          promptInstance.studyContextId,
          stableStringify(promptInstance as unknown as JsonObject),
          promptInstance.renderedAt
        );
      this.appendLearningEvent({
        type: "PromptInstanceRendered",
        category: "memory",
        aggregateId: promptInstance.id,
        studyContextId: promptInstance.studyContextId,
        payload: {
          promptInstanceId: promptInstance.id,
          reviewSessionId: session.id,
          retrievalFacetId: promptInstance.retrievalFacetId,
          references: promptInstance.references as unknown as JsonObject,
          scopeAnchor: promptInstance.scopeAnchor as unknown as JsonObject
        }
      });
      this.database.exec("COMMIT");
    } catch (error) {
      this.database.exec("ROLLBACK");
      throw error;
    }

    return { session, promptInstance };
  }

  currentPrompt(sessionId: string): PromptInstance | undefined {
    const session = this.getReviewSession(sessionId);

    if (!session || session.status !== "active") {
      return undefined;
    }

    return this.getPromptInstance(session.promptInstanceId);
  }

  getActivePromptContext(sessionId: string): ActivePromptContext {
    const session = this.getReviewSession(sessionId);
    const promptInstance = session ? this.getPromptInstance(session.promptInstanceId) : undefined;

    if (!session || session.status !== "active" || !promptInstance) {
      throw new ReviewSessionError([
        {
          field: "sessionId",
          code: "stale_or_missing",
          message: "Review session has no active Prompt Instance"
        }
      ]);
    }

    return {
      sessionId: session.id,
      studyContextId: session.studyContextId,
      retrievalFacetId: session.retrievalFacetId,
      promptInstance,
      expectedRecall: promptInstance.expectedRecall,
      sourceAnchorIds: promptInstance.references.sourceAnchorIds
    };
  }

  submitMemoryOutcome(input: SubmitMemoryOutcomeInput): MemoryOutcomeResult {
    const session = this.getReviewSession(input.sessionId);
    const promptInstance = session ? this.getPromptInstance(session.promptInstanceId) : undefined;
    const facet = session ? this.getRetrievalFacet(session.retrievalFacetId) : undefined;

    if (session && session.status !== "active") {
      throw new ReviewSessionError([
        {
          field: "sessionId",
          code: "duplicate_outcome",
          message: "Review session already has a recorded outcome"
        }
      ]);
    }

    if (!session || session.status !== "active" || !promptInstance || !facet) {
      throw new ReviewSessionError([
        {
          field: "sessionId",
          code: "stale_or_missing",
          message: "Review session is not active"
        }
      ]);
    }

    if (input.promptInstanceId !== session.promptInstanceId) {
      throw new ReviewSessionError([
        {
          field: "promptInstanceId",
          code: "mismatch",
          message: "Memory outcome Prompt Instance does not match the active session prompt"
        }
      ]);
    }

    const reviewEvent = createReviewEvent({
      retrievalFacetId: facet.id,
      previousState: facet.schedulerState,
      rating: input.rating,
      reviewedAt: input.reviewedAt,
      responseTimeMs: input.responseTimeMs
    });
    const nextSchedulerState = schedule(reviewEvent);
    const completedSession: ReviewSession = {
      ...session,
      status: "completed",
      completedAt: reviewEvent.reviewedAt
    };

    this.database.exec("BEGIN IMMEDIATE");

    try {
      this.database
        .prepare("UPDATE facet_scheduler_state SET scheduler_state_json = ? WHERE retrieval_facet_id = ?")
        .run(stableStringify(nextSchedulerState as unknown as JsonObject), facet.id);
      this.database
        .prepare("UPDATE review_sessions SET status = 'completed', completed_at = ? WHERE id = ?")
        .run(reviewEvent.reviewedAt, completedSession.id);
      this.appendLearningEvent({
        type: "MemoryOutcomeRecorded",
        category: "memory",
        aggregateId: promptInstance.id,
        studyContextId: promptInstance.studyContextId,
        payload: {
          reviewSessionId: completedSession.id,
          promptInstanceId: promptInstance.id,
          retrievalFacetId: facet.id,
          rating: reviewEvent.rating,
          responseTimeMs: reviewEvent.responseTimeMs ?? null,
          previousSchedulerState: reviewEvent.previousState as unknown as JsonObject,
          nextSchedulerState: nextSchedulerState as unknown as JsonObject
        },
        occurredAt: reviewEvent.reviewedAt
      });
      this.database.exec("COMMIT");
    } catch (error) {
      this.database.exec("ROLLBACK");
      throw error;
    }

    return {
      session: completedSession,
      promptInstance,
      reviewEvent,
      previousSchedulerState: facet.schedulerState,
      nextSchedulerState
    };
  }

  submitCalibrationOutcome(input: SubmitCalibrationOutcomeInput): CalibrationOutcomeResult {
    const session = this.getReviewSession(input.sessionId);
    const promptInstance = session ? this.getPromptInstance(session.promptInstanceId) : undefined;
    const facet = session ? this.getRetrievalFacet(session.retrievalFacetId) : undefined;
    const recordedAt = normalizeReviewDate(input.recordedAt, "recordedAt");

    if (session && session.status !== "active") {
      throw new ReviewSessionError([
        {
          field: "sessionId",
          code: "duplicate_outcome",
          message: "Review session already has a recorded outcome"
        }
      ]);
    }

    if (!session || session.status !== "active" || !promptInstance || !facet) {
      throw new ReviewSessionError([
        {
          field: "sessionId",
          code: "stale_or_missing",
          message: "Review session is not active"
        }
      ]);
    }

    if (input.promptInstanceId !== session.promptInstanceId) {
      throw new ReviewSessionError([
        {
          field: "promptInstanceId",
          code: "mismatch",
          message: "Calibration outcome Prompt Instance does not match the active session prompt"
        }
      ]);
    }

    if (!isCalibrationOutcome(input.outcome)) {
      throw new ReviewSessionError([
        {
          field: "outcome",
          code: "unsupported",
          message: "Unsupported Calibration outcome"
        }
      ]);
    }

    const completedSession: ReviewSession = {
      ...session,
      status: "completed",
      completedAt: recordedAt
    };

    this.database.exec("BEGIN IMMEDIATE");

    try {
      this.database
        .prepare("UPDATE review_sessions SET status = 'completed', completed_at = ? WHERE id = ?")
        .run(recordedAt, completedSession.id);
      this.appendLearningEvent({
        type: "CalibrationOutcomeRecorded",
        category: "calibration",
        aggregateId: promptInstance.id,
        studyContextId: promptInstance.studyContextId,
        payload: {
          reviewSessionId: completedSession.id,
          promptInstanceId: promptInstance.id,
          retrievalFacetId: facet.id,
          outcome: input.outcome,
          reason: input.reason ?? null,
          schedulerStateUnchanged: true,
          scopeAnchor: promptInstance.scopeAnchor as unknown as JsonObject
        },
        occurredAt: recordedAt
      });
      this.database.exec("COMMIT");
    } catch (error) {
      this.database.exec("ROLLBACK");
      throw error;
    }

    return {
      session: completedSession,
      promptInstance,
      calibrationOutcome: input.outcome,
      reason: input.reason,
      schedulerState: facet.schedulerState
    };
  }

  getStudyContextStatistics(input: GetStudyContextStatisticsInput): StudyContextStatistics {
    const now = normalizeReviewDate(input.now, "now");
    const windowStart = input.windowStart ? normalizeReviewDate(input.windowStart, "windowStart") : undefined;
    const windowEnd = input.windowEnd ? normalizeReviewDate(input.windowEnd, "windowEnd") : undefined;
    const facets = this.listScheduledRetrievalFacets(input.studyContextId);
    const events = this.readLearningEvents({ studyContextId: input.studyContextId });
    const memoryEvents = events.filter(
      (event) =>
        event.type === "MemoryOutcomeRecorded" &&
        isWithinStatisticsWindow(event.occurredAt, {
          windowStart,
          windowEnd
        })
    );
    const calibrationEvents = events.filter(
      (event) =>
        event.type === "CalibrationOutcomeRecorded" &&
        isWithinStatisticsWindow(event.occurredAt, {
          windowStart,
          windowEnd
        })
    );
    const remembered = memoryEvents.filter((event) => isRememberedMemoryRating(event.payload.rating)).length;
    const predictedFacets = facets.map((facet) => ({
      retrievalFacetId: facet.id,
      value: estimateRetrievability(facet.schedulerState, now)
    }));
    const promptRejectionReasons = countCalibrationReasons(calibrationEvents);
    const scopeConfidenceFacets = buildScopeConfidenceFacets(calibrationEvents);
    const weakRetrievalFacets = buildWeakRetrievalFacets({
      facets,
      predictedFacets,
      memoryEvents
    });

    return {
      studyContextId: input.studyContextId,
      dueCount: facets.filter((facet) => isDue(facet.schedulerState, now)).length,
      reviewVolume: memoryEvents.length,
      observedRetention: {
        remembered,
        total: memoryEvents.length,
        rate: memoryEvents.length === 0 ? 0 : remembered / memoryEvents.length
      },
      predictedRetrievability: {
        source: "scheduler",
        average:
          predictedFacets.length === 0
            ? 0
            : predictedFacets.reduce((sum, facet) => sum + facet.value, 0) / predictedFacets.length,
        facets: predictedFacets
      },
      calibrationRate: {
        calibrationOutcomes: calibrationEvents.length,
        totalReviewOutcomes: memoryEvents.length + calibrationEvents.length,
        rate:
          memoryEvents.length + calibrationEvents.length === 0
            ? 0
            : calibrationEvents.length / (memoryEvents.length + calibrationEvents.length)
      },
      promptRejectionReasons,
      scopeConfidence: {
        facets: scopeConfidenceFacets
      },
      weakRetrievalFacets
    };
  }

  rebuildStatistics(input: GetStudyContextStatisticsInput): StudyContextStatistics {
    return this.getStudyContextStatistics(input);
  }

  getOpenLearnerModel(input: GetStudyContextStatisticsInput): OpenLearnerModel {
    const now = normalizeReviewDate(input.now, "now");
    const windowStart = input.windowStart ? normalizeReviewDate(input.windowStart, "windowStart") : undefined;
    const windowEnd = input.windowEnd ? normalizeReviewDate(input.windowEnd, "windowEnd") : undefined;
    const events = this.readLearningEvents({ studyContextId: input.studyContextId }).filter((event) =>
      isWithinStatisticsWindow(event.occurredAt, { windowStart, windowEnd })
    );
    const allFacets = this.listScheduledRetrievalFacets(input.studyContextId);

    return {
      studyContextId: input.studyContextId,
      concepts: this.listConcepts(input.studyContextId).map((concept) => {
        const candidates = this.listFacetCandidates(concept.id);
        const facets = allFacets.filter((facet) => facet.conceptId === concept.id);
        const facetIds = new Set(facets.map((facet) => facet.id));
        const memoryEvents = events.filter(
          (event) => event.type === "MemoryOutcomeRecorded" && isFacetEvent(event, facetIds)
        );
        const calibrationEvents = events.filter(
          (event) => event.type === "CalibrationOutcomeRecorded" && isFacetEvent(event, facetIds)
        );
        const efficacyEvents = events.filter(
          (event) => event.type === "EfficacyEvidenceRecorded" && isFacetEvent(event, facetIds)
        );
        const predictedFacets = facets.map((facet) => ({
          retrievalFacetId: facet.id,
          value: estimateRetrievability(facet.schedulerState, now)
        }));
        const remembered = memoryEvents.filter((event) => isRememberedMemoryRating(event.payload.rating)).length;
        const observedRetention = {
          remembered,
          total: memoryEvents.length,
          rate: memoryEvents.length === 0 ? 0 : remembered / memoryEvents.length
        };
        const predictedAverage =
          predictedFacets.length === 0
            ? 0
            : predictedFacets.reduce((sum, facet) => sum + facet.value, 0) / predictedFacets.length;
        const calibrationBurden = {
          calibrationOutcomes: calibrationEvents.length,
          rate:
            memoryEvents.length + calibrationEvents.length === 0
              ? 0
              : calibrationEvents.length / (memoryEvents.length + calibrationEvents.length)
        };
        const weakRetrievalFacets = buildWeakRetrievalFacets({
          facets,
          predictedFacets,
          memoryEvents
        });
        const scopeConfidence = buildScopeConfidenceFacets(calibrationEvents);

        return {
          conceptId: concept.id,
          label: concept.label,
          ratifiedFacetCount: facets.length,
          candidateOnlyCount: candidates.filter((candidate) => candidate.status === "candidate").length,
          schedulerBacked: facets.length > 0,
          masteryScore:
            facets.length === 0
              ? null
              : observedRetention.total > 0
                ? (predictedAverage + observedRetention.rate) / 2
                : predictedAverage,
          predictedRetrievability: {
            average: predictedAverage,
            facets: predictedFacets
          },
          observedRetention,
          calibrationBurden,
          efficacyEvidenceCounts: countEfficacyMoves(efficacyEvents),
          weakRetrievalFacets,
          evidenceTraceIds: {
            memory: memoryEvents.map((event) => event.id),
            calibration: calibrationEvents.map((event) => event.id),
            efficacy: efficacyEvents.map((event) => event.id),
            scopeConfidence: scopeConfidence.flatMap((facet) => facet.signals.map((signal) => signal.eventId))
          }
        };
      })
    };
  }

  rebuildOpenLearnerModel(input: GetStudyContextStatisticsInput): OpenLearnerModel {
    return this.getOpenLearnerModel(input);
  }

  private getSourceInboxEntry(id: string): SourceInboxEntry | undefined {
    const row = this.database
      .prepare(
        `SELECT id, study_context_id, content_type, title, body, body_hash, character_count, created_at
        FROM source_inbox_items
        WHERE id = ?`
      )
      .get(id) as SqliteSourceInboxEntryRow | undefined;

    return row ? mapSourceInboxEntryRow(row) : undefined;
  }

  private getNormalizedSourceByInboxEntry(sourceInboxEntryId: string): NormalizedSourceRecord | undefined {
    const row = this.database
      .prepare(
        `SELECT id, source_inbox_entry_id, study_context_id, content_type, title, fingerprint,
          normalized_text, character_count, created_at
        FROM normalized_sources
        WHERE source_inbox_entry_id = ?`
      )
      .get(sourceInboxEntryId) as SqliteNormalizedSourceRow | undefined;

    return row ? mapNormalizedSourceRow(row) : undefined;
  }

  private getNormalizedSource(sourceId: string): NormalizedSourceRecord | undefined {
    const row = this.database
      .prepare(
        `SELECT id, source_inbox_entry_id, study_context_id, content_type, title, fingerprint,
          normalized_text, character_count, created_at
        FROM normalized_sources
        WHERE id = ?`
      )
      .get(sourceId) as SqliteNormalizedSourceRow | undefined;

    return row ? mapNormalizedSourceRow(row) : undefined;
  }

  private getExplicitSourceClassification(sourceId: string): SourceClassification | undefined {
    const row = this.database
      .prepare(
        `SELECT source_id, study_context_id, classification, classified_at
        FROM source_classifications
        WHERE source_id = ?`
      )
      .get(sourceId) as SqliteSourceClassificationRow | undefined;

    return row ? mapSourceClassificationRow(row) : undefined;
  }

  private getConcept(id: string): Concept | undefined {
    const row = this.database
      .prepare(
        `SELECT id, study_context_id, label, created_at
        FROM concepts
        WHERE id = ?`
      )
      .get(id) as SqliteConceptRow | undefined;

    return row ? mapConceptRow(row) : undefined;
  }

  private getRetrievalFacetCandidate(id: string): RetrievalFacetCandidate | undefined {
    const row = this.database
      .prepare(
        `SELECT id, concept_id, study_context_id, expected_recall, source_anchor_ids_json, status, created_at
        FROM facet_candidates
        WHERE id = ?`
      )
      .get(id) as SqliteRetrievalFacetCandidateRow | undefined;

    return row ? mapRetrievalFacetCandidateRow(row) : undefined;
  }

  private getRetrievalFacetByCandidate(candidateId: string): RetrievalFacet | undefined {
    const row = this.database
      .prepare(
        `SELECT
          rf.id,
          rf.candidate_id,
          rf.concept_id,
          rf.study_context_id,
          rf.expected_recall,
          rf.source_anchor_ids_json,
          rf.ratified_at,
          fss.scheduler_state_json
        FROM retrieval_facets rf
        INNER JOIN facet_scheduler_state fss ON fss.retrieval_facet_id = rf.id
        WHERE rf.candidate_id = ?`
      )
      .get(candidateId) as SqliteRetrievalFacetRow | undefined;

    return row ? mapRetrievalFacetRow(row) : undefined;
  }

  private getRetrievalFacet(id: string): RetrievalFacet | undefined {
    const row = this.database
      .prepare(
        `SELECT
          rf.id,
          rf.candidate_id,
          rf.concept_id,
          rf.study_context_id,
          rf.expected_recall,
          rf.source_anchor_ids_json,
          rf.ratified_at,
          fss.scheduler_state_json
        FROM retrieval_facets rf
        INNER JOIN facet_scheduler_state fss ON fss.retrieval_facet_id = rf.id
        WHERE rf.id = ?`
      )
      .get(id) as SqliteRetrievalFacetRow | undefined;

    return row ? mapRetrievalFacetRow(row) : undefined;
  }

  private getReviewSession(id: string): ReviewSession | undefined {
    const row = this.database
      .prepare(
        `SELECT id, study_context_id, retrieval_facet_id, prompt_instance_id, status, started_at, completed_at
        FROM review_sessions
        WHERE id = ?`
      )
      .get(id) as SqliteReviewSessionRow | undefined;

    return row ? mapReviewSessionRow(row) : undefined;
  }

  private getPromptInstance(id: string): PromptInstance | undefined {
    const row = this.database
      .prepare(
        `SELECT id, session_id, retrieval_facet_id, study_context_id, prompt_json, rendered_at
        FROM prompt_instances
        WHERE id = ?`
      )
      .get(id) as SqlitePromptInstanceRow | undefined;

    return row ? mapPromptInstanceRow(row) : undefined;
  }

  private insertSourceChunk(chunk: SourceChunk) {
    this.database
      .prepare(
        `INSERT INTO source_chunks (
          id,
          source_id,
          chunk_sequence,
          heading_path_json,
          text,
          fingerprint,
          start_offset,
          end_offset,
          created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        chunk.id,
        chunk.sourceId,
        chunk.sequence,
        stableStringify(chunk.headingPath),
        chunk.text,
        chunk.fingerprint,
        chunk.startOffset ?? null,
        chunk.endOffset ?? null,
        chunk.createdAt
      );
  }

  private insertSourceIngestError(input: {
    readonly sourceInboxEntryId: string;
    readonly code: string;
    readonly message: string;
  }): SourceIngestError {
    const error: SourceIngestError = {
      id: randomUUID(),
      sourceInboxEntryId: input.sourceInboxEntryId,
      code: input.code,
      message: input.message,
      createdAt: new Date().toISOString()
    };

    this.database
      .prepare(
        `INSERT INTO source_ingest_errors (
          id,
          source_inbox_entry_id,
          code,
          message,
          created_at
        ) VALUES (?, ?, ?, ?, ?)`
      )
      .run(error.id, error.sourceInboxEntryId, error.code, error.message, error.createdAt);

    return error;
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

type SqliteProjectionStateRow = {
  readonly name: string;
  readonly last_sequence: number;
  readonly state_json: string;
  readonly rebuilt_at: string;
};

type SqliteStudyContextRow = {
  readonly id: string;
  readonly name: string;
  readonly mode: StudyContextMode;
  readonly study_language: string;
  readonly created_at: string;
  readonly updated_at: string;
};

type SqliteSourceInboxEntryRow = {
  readonly id: string;
  readonly study_context_id: string;
  readonly content_type: SourceInboxContentType;
  readonly title: string | null;
  readonly body: string;
  readonly body_hash: string;
  readonly character_count: number;
  readonly created_at: string;
};

type SqliteNormalizedSourceRow = {
  readonly id: string;
  readonly source_inbox_entry_id: string;
  readonly study_context_id: string;
  readonly content_type: SourceInboxContentType;
  readonly title: string | null;
  readonly fingerprint: string;
  readonly normalized_text: string;
  readonly character_count: number;
  readonly created_at: string;
};

type SqliteSourceChunkRow = {
  readonly id: string;
  readonly source_id: string;
  readonly chunk_sequence: number;
  readonly heading_path_json: string;
  readonly text: string;
  readonly fingerprint: string;
  readonly start_offset: number | null;
  readonly end_offset: number | null;
  readonly created_at: string;
};

type SqliteSourceIngestErrorRow = {
  readonly id: string;
  readonly source_inbox_entry_id: string;
  readonly code: string;
  readonly message: string;
  readonly created_at: string;
};

type SqliteSourceClassificationRow = {
  readonly source_id: string;
  readonly study_context_id: string;
  readonly classification: SourceClassificationValue;
  readonly classified_at: string;
};

type SqliteConceptRow = {
  readonly id: string;
  readonly study_context_id: string;
  readonly label: string;
  readonly created_at: string;
};

type SqliteRetrievalFacetCandidateRow = {
  readonly id: string;
  readonly concept_id: string;
  readonly study_context_id: string;
  readonly expected_recall: string;
  readonly source_anchor_ids_json: string;
  readonly status: RetrievalFacetCandidate["status"];
  readonly created_at: string;
};

type SqliteRetrievalFacetRow = {
  readonly id: string;
  readonly candidate_id: string;
  readonly concept_id: string;
  readonly study_context_id: string;
  readonly expected_recall: string;
  readonly source_anchor_ids_json: string;
  readonly ratified_at: string;
  readonly scheduler_state_json: string;
};

type SqliteReviewSessionRow = {
  readonly id: string;
  readonly study_context_id: string;
  readonly retrieval_facet_id: string;
  readonly prompt_instance_id: string;
  readonly status: ReviewSession["status"];
  readonly started_at: string;
  readonly completed_at: string | null;
};

type SqlitePromptInstanceRow = {
  readonly id: string;
  readonly session_id: string;
  readonly retrieval_facet_id: string;
  readonly study_context_id: string;
  readonly prompt_json: string;
  readonly rendered_at: string;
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

    CREATE TABLE IF NOT EXISTS projection_state (
      name TEXT PRIMARY KEY,
      last_sequence INTEGER NOT NULL,
      state_json TEXT NOT NULL,
      rebuilt_at TEXT NOT NULL
    );

    INSERT OR IGNORE INTO schema_migrations (version, applied_at)
    VALUES (2, datetime('now'));

    CREATE TABLE IF NOT EXISTS study_contexts (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      mode TEXT NOT NULL,
      study_language TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    INSERT OR IGNORE INTO schema_migrations (version, applied_at)
    VALUES (3, datetime('now'));

    CREATE TABLE IF NOT EXISTS source_inbox_items (
      sequence INTEGER PRIMARY KEY AUTOINCREMENT,
      id TEXT NOT NULL UNIQUE,
      study_context_id TEXT NOT NULL REFERENCES study_contexts(id) ON DELETE CASCADE,
      content_type TEXT NOT NULL,
      title TEXT,
      body TEXT NOT NULL,
      body_hash TEXT NOT NULL,
      character_count INTEGER NOT NULL,
      created_at TEXT NOT NULL
    );

    INSERT OR IGNORE INTO schema_migrations (version, applied_at)
    VALUES (4, datetime('now'));

    CREATE TABLE IF NOT EXISTS normalized_sources (
      sequence INTEGER PRIMARY KEY AUTOINCREMENT,
      id TEXT NOT NULL UNIQUE,
      source_inbox_entry_id TEXT NOT NULL UNIQUE REFERENCES source_inbox_items(id) ON DELETE CASCADE,
      study_context_id TEXT NOT NULL REFERENCES study_contexts(id) ON DELETE CASCADE,
      content_type TEXT NOT NULL,
      title TEXT,
      fingerprint TEXT NOT NULL,
      normalized_text TEXT NOT NULL,
      character_count INTEGER NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS source_chunks (
      sequence INTEGER PRIMARY KEY AUTOINCREMENT,
      id TEXT NOT NULL UNIQUE,
      source_id TEXT NOT NULL REFERENCES normalized_sources(id) ON DELETE CASCADE,
      chunk_sequence INTEGER NOT NULL,
      heading_path_json TEXT NOT NULL,
      text TEXT NOT NULL,
      fingerprint TEXT NOT NULL,
      start_offset INTEGER,
      end_offset INTEGER,
      created_at TEXT NOT NULL,
      UNIQUE(source_id, chunk_sequence)
    );

    CREATE TABLE IF NOT EXISTS source_ingest_errors (
      sequence INTEGER PRIMARY KEY AUTOINCREMENT,
      id TEXT NOT NULL UNIQUE,
      source_inbox_entry_id TEXT NOT NULL,
      code TEXT NOT NULL,
      message TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    INSERT OR IGNORE INTO schema_migrations (version, applied_at)
    VALUES (5, datetime('now'));

    CREATE TABLE IF NOT EXISTS source_classifications (
      source_id TEXT PRIMARY KEY REFERENCES normalized_sources(id) ON DELETE CASCADE,
      study_context_id TEXT NOT NULL REFERENCES study_contexts(id) ON DELETE CASCADE,
      classification TEXT NOT NULL,
      classified_at TEXT NOT NULL
    );

    INSERT OR IGNORE INTO schema_migrations (version, applied_at)
    VALUES (6, datetime('now'));

    CREATE TABLE IF NOT EXISTS concepts (
      sequence INTEGER PRIMARY KEY AUTOINCREMENT,
      id TEXT NOT NULL UNIQUE,
      study_context_id TEXT NOT NULL REFERENCES study_contexts(id) ON DELETE CASCADE,
      label TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS facet_candidates (
      sequence INTEGER PRIMARY KEY AUTOINCREMENT,
      id TEXT NOT NULL UNIQUE,
      concept_id TEXT NOT NULL REFERENCES concepts(id) ON DELETE CASCADE,
      study_context_id TEXT NOT NULL REFERENCES study_contexts(id) ON DELETE CASCADE,
      expected_recall TEXT NOT NULL,
      source_anchor_ids_json TEXT NOT NULL,
      status TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS retrieval_facets (
      sequence INTEGER PRIMARY KEY AUTOINCREMENT,
      id TEXT NOT NULL UNIQUE,
      candidate_id TEXT NOT NULL UNIQUE REFERENCES facet_candidates(id) ON DELETE CASCADE,
      concept_id TEXT NOT NULL REFERENCES concepts(id) ON DELETE CASCADE,
      study_context_id TEXT NOT NULL REFERENCES study_contexts(id) ON DELETE CASCADE,
      expected_recall TEXT NOT NULL,
      source_anchor_ids_json TEXT NOT NULL,
      ratified_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS facet_scheduler_state (
      retrieval_facet_id TEXT PRIMARY KEY REFERENCES retrieval_facets(id) ON DELETE CASCADE,
      scheduler_state_json TEXT NOT NULL
    );

    INSERT OR IGNORE INTO schema_migrations (version, applied_at)
    VALUES (7, datetime('now'));

    CREATE TABLE IF NOT EXISTS review_sessions (
      sequence INTEGER PRIMARY KEY AUTOINCREMENT,
      id TEXT NOT NULL UNIQUE,
      study_context_id TEXT NOT NULL REFERENCES study_contexts(id) ON DELETE CASCADE,
      retrieval_facet_id TEXT NOT NULL REFERENCES retrieval_facets(id) ON DELETE CASCADE,
      prompt_instance_id TEXT NOT NULL UNIQUE,
      status TEXT NOT NULL,
      started_at TEXT NOT NULL,
      completed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS prompt_instances (
      sequence INTEGER PRIMARY KEY AUTOINCREMENT,
      id TEXT NOT NULL UNIQUE,
      session_id TEXT NOT NULL UNIQUE REFERENCES review_sessions(id) ON DELETE CASCADE,
      retrieval_facet_id TEXT NOT NULL REFERENCES retrieval_facets(id) ON DELETE CASCADE,
      study_context_id TEXT NOT NULL REFERENCES study_contexts(id) ON DELETE CASCADE,
      prompt_json TEXT NOT NULL,
      rendered_at TEXT NOT NULL
    );

    INSERT OR IGNORE INTO schema_migrations (version, applied_at)
    VALUES (8, datetime('now'));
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

function normalizeStudyContext(input: CreateStudyContextInput): StudyContext {
  const issues: ValidationIssue[] = [];
  const id = input.id ?? randomUUID();
  const name = typeof input.name === "string" ? input.name.trim() : "";
  const mode = input.mode as string;
  const studyLanguage = typeof input.studyLanguage === "string" ? input.studyLanguage.trim() : "";

  if (!LEARNING_EVENT_ID_PATTERN.test(id)) {
    issues.push({
      field: "id",
      code: "invalid",
      message: "Study Context id must be a UUID string"
    });
  }

  if (name.length === 0) {
    issues.push({
      field: "name",
      code: "required",
      message: "Study Context name is required"
    });
  }

  if (!STUDY_CONTEXT_MODES.has(mode)) {
    issues.push({
      field: "mode",
      code: "unsupported",
      message: "Study Context mode must be personal or course-exam"
    });
  }

  if (!STUDY_LANGUAGE_PATTERN.test(studyLanguage)) {
    issues.push({
      field: "studyLanguage",
      code: "invalid",
      message: "Study language must be a BCP 47-style language tag"
    });
  }

  if (issues.length > 0) {
    throw new StudyContextValidationError(issues);
  }

  const now = new Date().toISOString();

  return {
    id,
    name,
    mode: mode as StudyContextMode,
    studyLanguage,
    createdAt: now,
    updatedAt: now
  };
}

function mapStudyContextRow(row: SqliteStudyContextRow): StudyContext {
  return {
    id: row.id,
    name: row.name,
    mode: row.mode,
    studyLanguage: row.study_language,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function normalizeSourceInboxEntry(
  input: AddSourceInboxEntryInput,
  studyContext: StudyContext | undefined
): SourceInboxEntry {
  const issues: ValidationIssue[] = [];
  const id = input.id ?? randomUUID();
  const body = typeof input.body === "string" ? input.body : "";
  const title = typeof input.title === "string" && input.title.trim().length > 0 ? input.title.trim() : undefined;
  const contentType = input.contentType as string;

  if (!LEARNING_EVENT_ID_PATTERN.test(id)) {
    issues.push({
      field: "id",
      code: "invalid",
      message: "Source Inbox entry id must be a UUID string"
    });
  }

  if (!studyContext) {
    issues.push({
      field: "studyContextId",
      code: "not_found",
      message: "Study Context does not exist"
    });
  }

  if (!SOURCE_INBOX_CONTENT_TYPES.has(contentType)) {
    issues.push({
      field: "contentType",
      code: "unsupported",
      message: "Source Inbox accepts text/plain and text/markdown entries"
    });
  }

  if (body.trim().length === 0) {
    issues.push({
      field: "body",
      code: "required",
      message: "Source Inbox entry body is required"
    });
  }

  if (body.length > MAX_SOURCE_INBOX_CHARACTERS) {
    issues.push({
      field: "body",
      code: "too_large",
      message: `Source Inbox entry body must be ${MAX_SOURCE_INBOX_CHARACTERS} characters or fewer`
    });
  }

  if (issues.length > 0) {
    throw new SourceInboxValidationError(issues);
  }

  return {
    id,
    studyContextId: input.studyContextId,
    contentType: contentType as SourceInboxContentType,
    title,
    body,
    bodyHash: hashPayload(`${contentType}\0${body}`),
    characterCount: body.length,
    createdAt: new Date().toISOString()
  };
}

function mapSourceInboxEntryRow(row: SqliteSourceInboxEntryRow): SourceInboxEntry {
  return {
    id: row.id,
    studyContextId: row.study_context_id,
    contentType: row.content_type,
    title: row.title ?? undefined,
    body: row.body,
    bodyHash: row.body_hash,
    characterCount: row.character_count,
    createdAt: row.created_at
  };
}

function mapNormalizedSourceRow(row: SqliteNormalizedSourceRow): NormalizedSourceRecord {
  return {
    id: row.id,
    sourceInboxEntryId: row.source_inbox_entry_id,
    studyContextId: row.study_context_id,
    contentType: row.content_type,
    title: row.title ?? undefined,
    fingerprint: row.fingerprint,
    normalizedText: row.normalized_text,
    characterCount: row.character_count,
    createdAt: row.created_at
  };
}

function mapSourceChunkRow(row: SqliteSourceChunkRow): SourceChunk {
  return {
    id: row.id,
    sourceId: row.source_id,
    sequence: row.chunk_sequence,
    headingPath: JSON.parse(row.heading_path_json) as readonly string[],
    text: row.text,
    fingerprint: row.fingerprint,
    startOffset: row.start_offset ?? undefined,
    endOffset: row.end_offset ?? undefined,
    createdAt: row.created_at
  };
}

function mapSourceIngestErrorRow(row: SqliteSourceIngestErrorRow): SourceIngestError {
  return {
    id: row.id,
    sourceInboxEntryId: row.source_inbox_entry_id,
    code: row.code,
    message: row.message,
    createdAt: row.created_at
  };
}

function mapSourceClassificationRow(row: SqliteSourceClassificationRow): SourceClassification {
  return {
    sourceId: row.source_id,
    studyContextId: row.study_context_id,
    classification: row.classification,
    defaulted: false,
    classifiedAt: row.classified_at
  };
}

function validateSourceClassification(
  input: ClassifySourceInput,
  source: NormalizedSourceRecord | undefined
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  if (!source) {
    issues.push({
      field: "sourceId",
      code: "not_found",
      message: "Normalized source does not exist"
    });
  }

  if (!SOURCE_CLASSIFICATIONS.has(input.classification)) {
    issues.push({
      field: "classification",
      code: "unsupported",
      message: "Unsupported source classification"
    });
  }

  return issues;
}

function authorityIneligibilityReason(classification: SourceClassificationValue): string {
  switch (classification) {
    case "learner_added_exam_scope":
      return "learner_added_exam_scope_not_authority";
    case "learner_overlay":
      return "learner_overlay_not_authority";
    case "unclassified":
      return "source_not_authority";
    case "authority_set":
      return "eligible";
  }
}

function normalizeConcept(input: CreateConceptInput, studyContext: StudyContext | undefined): Concept {
  const issues: ValidationIssue[] = [];
  const id = input.id ?? randomUUID();
  const label = typeof input.seed === "string" ? input.seed.trim() : "";

  if (!LEARNING_EVENT_ID_PATTERN.test(id)) {
    issues.push({
      field: "id",
      code: "invalid",
      message: "Concept id must be a UUID string"
    });
  }

  if (!studyContext) {
    issues.push({
      field: "studyContextId",
      code: "not_found",
      message: "Study Context does not exist"
    });
  }

  if (label.length === 0) {
    issues.push({
      field: "seed",
      code: "required",
      message: "Concept seed is required"
    });
  }

  if (issues.length > 0 || !studyContext) {
    throw new FlashcardRatificationError(issues);
  }

  return {
    id,
    studyContextId: input.studyContextId,
    label,
    createdAt: new Date().toISOString()
  };
}

function normalizeRetrievalFacetCandidate(
  input: ProposeRetrievalFacetInput,
  concept: Concept | undefined
): RetrievalFacetCandidate {
  const issues: ValidationIssue[] = [];
  const id = input.id ?? randomUUID();
  const expectedRecall = typeof input.expectedRecall === "string" ? input.expectedRecall.trim() : "";

  if (!LEARNING_EVENT_ID_PATTERN.test(id)) {
    issues.push({
      field: "id",
      code: "invalid",
      message: "Candidate id must be a UUID string"
    });
  }

  if (!concept) {
    issues.push({
      field: "conceptId",
      code: "not_found",
      message: "Concept does not exist"
    });
  }

  if (expectedRecall.length === 0) {
    issues.push({
      field: "expectedRecall",
      code: "required",
      message: "Expected recall is required"
    });
  }

  if (issues.length > 0 || !concept) {
    throw new FlashcardRatificationError(issues);
  }

  return {
    id,
    conceptId: input.conceptId,
    studyContextId: concept.studyContextId,
    expectedRecall,
    sourceAnchorIds: input.sourceAnchorIds,
    status: "candidate",
    createdAt: new Date().toISOString()
  };
}

function validateRatificationInput(
  input: RatifyRetrievalFacetInput,
  candidate: RetrievalFacetCandidate | undefined
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  if (!candidate) {
    issues.push({
      field: "candidateId",
      code: "not_found",
      message: "Retrieval Facet candidate does not exist"
    });
  }

  if (Number.isNaN(new Date(input.ratifiedAt).getTime())) {
    issues.push({
      field: "ratifiedAt",
      code: "invalid",
      message: "Ratification time must be a valid date"
    });
  }

  return issues;
}

function normalizeReviewDate(value: unknown, field: string): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new ReviewSessionError([
      {
        field,
        code: "required",
        message: `${field} is required`
      }
    ]);
  }

  if (Number.isNaN(new Date(value).getTime())) {
    throw new ReviewSessionError([
      {
        field,
        code: "invalid",
        message: `${field} must be a valid date`
      }
    ]);
  }

  return new Date(value).toISOString();
}

function isWithinStatisticsWindow(
  occurredAt: string,
  window: {
    readonly windowStart?: string;
    readonly windowEnd?: string;
  }
): boolean {
  const occurred = new Date(occurredAt).getTime();

  if (window.windowStart && occurred < new Date(window.windowStart).getTime()) {
    return false;
  }

  if (window.windowEnd && occurred > new Date(window.windowEnd).getTime()) {
    return false;
  }

  return true;
}

function isRememberedMemoryRating(value: unknown): boolean {
  return value === "Hard" || value === "Good" || value === "Easy";
}

function countCalibrationReasons(events: readonly StoredLearningEvent[]): Record<string, number> {
  return events.reduce<Record<string, number>>((counts, event) => {
    const outcome = typeof event.payload.outcome === "string" ? event.payload.outcome : "Unknown";
    counts[outcome] = (counts[outcome] ?? 0) + 1;
    return counts;
  }, {});
}

function buildScopeConfidenceFacets(events: readonly StoredLearningEvent[]): StudyContextStatistics["scopeConfidence"]["facets"] {
  const byFacet = new Map<
    string,
    {
      score: number;
      signals: {
        outcome: string;
        delta: number;
        promptInstanceId?: string;
        eventId: string;
      }[];
    }
  >();

  for (const event of events) {
    const retrievalFacetId = typeof event.payload.retrievalFacetId === "string" ? event.payload.retrievalFacetId : undefined;
    const outcome = typeof event.payload.outcome === "string" ? event.payload.outcome : "Unknown";

    if (!retrievalFacetId) {
      continue;
    }

    const delta = scopeConfidenceDelta(outcome);
    const entry = byFacet.get(retrievalFacetId) ?? {
      score: 1,
      signals: []
    };
    const promptInstanceId =
      typeof event.payload.promptInstanceId === "string" ? event.payload.promptInstanceId : undefined;

    entry.score = clamp01(entry.score + delta);
    entry.signals.push({
      outcome,
      delta,
      promptInstanceId,
      eventId: event.id
    });
    byFacet.set(retrievalFacetId, entry);
  }

  return [...byFacet.entries()].map(([retrievalFacetId, entry]) => ({
    retrievalFacetId,
    score: entry.score,
    signals: entry.signals
  }));
}

function buildWeakRetrievalFacets(input: {
  readonly facets: readonly RetrievalFacet[];
  readonly predictedFacets: readonly {
    readonly retrievalFacetId: string;
    readonly value: number;
  }[];
  readonly memoryEvents: readonly StoredLearningEvent[];
}): StudyContextStatistics["weakRetrievalFacets"] {
  const predicted = new Map(input.predictedFacets.map((facet) => [facet.retrievalFacetId, facet.value]));
  const memoryByFacet = new Map<string, { remembered: number; total: number }>();

  for (const event of input.memoryEvents) {
    const retrievalFacetId = typeof event.payload.retrievalFacetId === "string" ? event.payload.retrievalFacetId : undefined;

    if (!retrievalFacetId) {
      continue;
    }

    const current = memoryByFacet.get(retrievalFacetId) ?? { remembered: 0, total: 0 };
    current.total += 1;

    if (isRememberedMemoryRating(event.payload.rating)) {
      current.remembered += 1;
    }

    memoryByFacet.set(retrievalFacetId, current);
  }

  return input.facets.flatMap((facet) => {
    const reasons: string[] = [];
    const memory = memoryByFacet.get(facet.id);
    const retrievability = predicted.get(facet.id) ?? 0;

    if (memory && memory.total > 0 && memory.remembered / memory.total < 0.5) {
      reasons.push("observed_retention_below_0.5");
    }

    if (facet.schedulerState.reps > 0 && retrievability < 0.6) {
      reasons.push("predicted_retrievability_below_0.6");
    }

    return reasons.length > 0
      ? [
          {
            retrievalFacetId: facet.id,
            reasons
          }
        ]
      : [];
  });
}

function isFacetEvent(event: StoredLearningEvent, facetIds: ReadonlySet<string>): boolean {
  return typeof event.payload.retrievalFacetId === "string" && facetIds.has(event.payload.retrievalFacetId);
}

function countEfficacyMoves(events: readonly StoredLearningEvent[]): OpenLearnerModel["concepts"][number]["efficacyEvidenceCounts"] {
  const counts = {
    hint: 0,
    socratic_question: 0,
    worked_example: 0,
    answer_reveal: 0
  };

  for (const event of events) {
    switch (event.payload.move) {
      case "hint":
        counts.hint += 1;
        break;
      case "socratic_question":
        counts.socratic_question += 1;
        break;
      case "worked_example":
        counts.worked_example += 1;
        break;
      case "answer_reveal":
        counts.answer_reveal += 1;
        break;
    }
  }

  return counts;
}

function scopeConfidenceDelta(outcome: string): number {
  if (outcome === "Outside scope" || outcome === "Not what I meant") {
    return -0.25;
  }

  return 0;
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function mapConceptRow(row: SqliteConceptRow): Concept {
  return {
    id: row.id,
    studyContextId: row.study_context_id,
    label: row.label,
    createdAt: row.created_at
  };
}

function mapRetrievalFacetCandidateRow(row: SqliteRetrievalFacetCandidateRow): RetrievalFacetCandidate {
  return {
    id: row.id,
    conceptId: row.concept_id,
    studyContextId: row.study_context_id,
    expectedRecall: row.expected_recall,
    sourceAnchorIds: JSON.parse(row.source_anchor_ids_json) as readonly string[],
    status: row.status,
    createdAt: row.created_at
  };
}

function mapRetrievalFacetRow(row: SqliteRetrievalFacetRow): RetrievalFacet {
  return {
    id: row.id,
    candidateId: row.candidate_id,
    conceptId: row.concept_id,
    studyContextId: row.study_context_id,
    expectedRecall: row.expected_recall,
    sourceAnchorIds: JSON.parse(row.source_anchor_ids_json) as readonly string[],
    schedulerState: JSON.parse(row.scheduler_state_json) as RetrievalFacet["schedulerState"],
    ratifiedAt: row.ratified_at
  };
}

function mapReviewSessionRow(row: SqliteReviewSessionRow): ReviewSession {
  return {
    id: row.id,
    studyContextId: row.study_context_id,
    retrievalFacetId: row.retrieval_facet_id,
    promptInstanceId: row.prompt_instance_id,
    status: row.status,
    startedAt: row.started_at,
    completedAt: row.completed_at ?? undefined
  };
}

function mapPromptInstanceRow(row: SqlitePromptInstanceRow): PromptInstance {
  return JSON.parse(row.prompt_json) as PromptInstance;
}

type ChunkDraft = {
  readonly headingPath: readonly string[];
  readonly text: string;
  readonly startOffset?: number;
  readonly endOffset?: number;
};

function normalizeSourceText(text: string): string {
  return text.replace(/\r\n?/g, "\n").trim();
}

function chunkSourceText(input: {
  readonly text: string;
  readonly contentType: SourceInboxContentType;
  readonly maxChunkCharacters: number;
}): { readonly chunks: readonly ChunkDraft[]; readonly errors: readonly { code: string; message: string }[] } {
  const chunks = input.contentType === "text/markdown" ? chunkMarkdown(input.text) : chunkParagraphs(input.text, []);
  const oversized = chunks.find((chunk) => chunk.text.length > input.maxChunkCharacters);

  if (oversized) {
    return {
      chunks: [],
      errors: [
        {
          code: "chunk_too_large",
          message: `Source chunk exceeds ${input.maxChunkCharacters} characters`
        }
      ]
    };
  }

  return {
    chunks,
    errors: []
  };
}

function chunkParagraphs(text: string, headingPath: readonly string[]): ChunkDraft[] {
  return collectParagraphChunks(
    text.split("\n").map((content, index, lines) => {
      const startOffset = lines.slice(0, index).join("\n").length + (index === 0 ? 0 : 1);
      return {
        content,
        startOffset,
        endOffset: startOffset + content.length
      };
    }),
    headingPath
  );
}

function chunkMarkdown(text: string): ChunkDraft[] {
  const lines = text.split("\n");
  const lineRecords = lines.map((content, index) => {
    const startOffset = lines.slice(0, index).join("\n").length + (index === 0 ? 0 : 1);
    return {
      content,
      startOffset,
      endOffset: startOffset + content.length
    };
  });
  const chunks: ChunkDraft[] = [];
  const headingStack: { level: number; title: string }[] = [];
  let paragraphLines: typeof lineRecords = [];

  const flushParagraph = () => {
    chunks.push(...collectParagraphChunks(paragraphLines, headingStack.map((heading) => heading.title)));
    paragraphLines = [];
  };

  for (const line of lineRecords) {
    const heading = line.content.match(/^(#{1,6})\s+(.+?)\s*#*$/);

    if (heading) {
      flushParagraph();
      const level = heading[1].length;
      const title = heading[2].trim();
      while (headingStack.at(-1) && headingStack.at(-1)!.level >= level) {
        headingStack.pop();
      }
      headingStack.push({ level, title });
      continue;
    }

    paragraphLines.push(line);
  }

  flushParagraph();
  return chunks;
}

function collectParagraphChunks(
  lines: readonly { readonly content: string; readonly startOffset: number; readonly endOffset: number }[],
  headingPath: readonly string[]
): ChunkDraft[] {
  const chunks: ChunkDraft[] = [];
  let current: typeof lines = [];

  const flush = () => {
    const nonBlank = current.filter((line) => line.content.trim().length > 0);

    if (nonBlank.length > 0) {
      chunks.push({
        headingPath,
        text: nonBlank.map((line) => line.content.trim()).join("\n"),
        startOffset: nonBlank[0].startOffset,
        endOffset: nonBlank.at(-1)!.endOffset
      });
    }

    current = [];
  };

  for (const line of lines) {
    if (line.content.trim().length === 0) {
      flush();
    } else {
      current = [...current, line];
    }
  }

  flush();
  return chunks;
}
