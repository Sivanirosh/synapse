import { createHash, randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
export * from "./agent-runtime.ts";
export * from "./learning-copilot.ts";
export * from "./model-gateway.ts";
export * from "./tool-registry.ts";
export * from "./voice.ts";
import {
  createInitialSchedulerState,
  createReviewEvent,
  estimateRetrievability,
  isDue,
  isCalibrationOutcome,
  renderDeterministicPromptInstance,
  schedule
} from "@synapse/domain";
import { ModelGatewayError, type ModelGateway } from "@synapse/domain/model-gateway";
import type {
  ActivePromptContext,
  AnswerKey,
	  AuthoringCandidate,
	  AuthoringLanguagePolicy,
	  AuthoringRecipeProvider,
	  AuthoringRecipeProviderCapability,
	  AuthoringRecipeProviderInput,
	  AuthoringRecipeProviderResult,
	  AuthoringRun,
  AuthoringRunPreview,
  AuthoringSkillAsset,
  AuthoringValidationIssue,
  CalibrationOutcomeResult,
  GetStudyContextStatisticsInput,
  JsonObject,
  JsonValue,
  AddSourceInboxEntryInput,
  ClassifySourceInput,
  Concept,
  CreateConceptInput,
  CreateStudyContextInput,
  FeedbackJob,
  FeedbackJobContext,
  FeedbackVerdict,
  LearningEventInput,
  LearningEvidenceProjection,
  LearnerResponse,
  LearnerResponsePayload,
  NormalizeSourceInboxEntryInput,
  NormalizedSourceRecord,
  MarkFeedbackJobFailedInput,
  MemoryOutcomeResult,
  OpenLearnerModel,
  PromptFormat,
  PromptFormatPolicy,
  PromoteSourceInput,
  PromptInstance,
  ProposeRetrievalFacetInput,
  ProjectionCheckpoint,
  RecordFeedbackVerdictInput,
  RebuildSemanticMemoryIndexInput,
  PreviewAuthoringRunInput,
  RatifyRetrievalFacetInput,
  RetrievalFacet,
  RetrievalFacetCandidate,
  ReviewSession,
  ReviewSessionStartResult,
  QuerySemanticMemoryIndexInput,
  SemanticMemoryIndexQueryResult,
  SemanticMemoryIndexRecord,
  SemanticMemoryIndexStatus,
  SemanticMemoryRecordKind,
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
  StartFeedbackJobInput,
  SubmitLearnerResponseInput,
  SubmitLearnerResponseResult,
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

export class FeedbackJobError extends Error {
  constructor(readonly issues: readonly ValidationIssue[]) {
    super("Feedback job request is invalid");
    this.name = "FeedbackJobError";
  }
}

export class SemanticMemoryIndexError extends Error {
  constructor(readonly issues: readonly ValidationIssue[]) {
    super("Semantic Memory Index request is invalid");
    this.name = "SemanticMemoryIndexError";
  }
}

export class AuthoringPipelineError extends Error {
  constructor(readonly issues: readonly AuthoringValidationIssue[]) {
    super("Authoring pipeline request is invalid");
    this.name = "AuthoringPipelineError";
  }
}

export type AuthoringRecipeProviderErrorCode =
  | "provider_unavailable"
  | "provider_license_blocked"
  | "provider_output_invalid";

export class AuthoringRecipeProviderError extends Error {
  constructor(
    readonly code: AuthoringRecipeProviderErrorCode,
    readonly issues: readonly ValidationIssue[]
  ) {
    super("Authoring recipe provider request failed");
    this.name = "AuthoringRecipeProviderError";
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

export type FeedbackStore = {
  readonly submitLearnerResponse: (input: SubmitLearnerResponseInput) => SubmitLearnerResponseResult;
  readonly getLearnerResponse: (id: string) => LearnerResponse | undefined;
  readonly startFeedbackJob: (input: StartFeedbackJobInput) => FeedbackJob;
  readonly getFeedbackJob: (id: string) => FeedbackJob | undefined;
  readonly getFeedbackVerdict: (id: string) => FeedbackVerdict | undefined;
  readonly getFeedbackJobContext: (id: string) => FeedbackJobContext;
  readonly recordFeedbackVerdict: (input: RecordFeedbackVerdictInput) => FeedbackJob;
  readonly markFeedbackJobFailed: (input: MarkFeedbackJobFailedInput) => FeedbackJob;
};

export type StatisticsStore = {
  readonly getStudyContextStatistics: (input: GetStudyContextStatisticsInput) => StudyContextStatistics;
  readonly rebuildStatistics: (input: GetStudyContextStatisticsInput) => StudyContextStatistics;
  readonly getOpenLearnerModel: (input: GetStudyContextStatisticsInput) => OpenLearnerModel;
  readonly rebuildOpenLearnerModel: (input: GetStudyContextStatisticsInput) => OpenLearnerModel;
};

export type SemanticMemoryIndexStore = {
  readonly rebuildSemanticMemoryIndex: (input: RebuildSemanticMemoryIndexInput) => SemanticMemoryIndexStatus;
  readonly querySemanticMemoryIndex: (input: QuerySemanticMemoryIndexInput) => SemanticMemoryIndexQueryResult;
  readonly getSemanticIndexStatus: (studyContextId: string) => SemanticMemoryIndexStatus;
  readonly deleteSemanticMemoryIndex: (studyContextId: string) => SemanticMemoryIndexStatus;
};

export type StartAuthoringRunInput = PreviewAuthoringRunInput & {
  readonly modelGateway: ModelGateway;
  readonly requestedAt: string;
  readonly model?: string;
};

export type AuthoringRunResult = {
  readonly run: AuthoringRun;
  readonly candidates: readonly AuthoringCandidate[];
  readonly createdConceptIds: readonly string[];
};

export type AuthoringStore = {
  readonly listVersionedSkillAssets: () => AuthoringSkillAsset[];
  readonly previewAuthoringRun: (input: PreviewAuthoringRunInput) => AuthoringRunPreview;
  readonly startAuthoringRun: (input: StartAuthoringRunInput) => Promise<AuthoringRunResult>;
  readonly getAuthoringRun: (runId: string) => AuthoringRun | undefined;
  readonly listAuthoringCandidates: (runId: string) => AuthoringCandidate[];
  readonly sendCandidateToRatification: (candidateId: string) => AuthoringCandidate;
};

export type AuthoringRecipeProviderPolicy = {
  readonly allowCloudProviders?: boolean;
  readonly blockStrongerCopyleft?: boolean;
};

export type NativeAuthoringRecipeProviderInput = {
  readonly store: Pick<AuthoringStore, "startAuthoringRun">;
  readonly modelGateway: ModelGateway;
};

export function createNativeAuthoringRecipeProvider(
  input: NativeAuthoringRecipeProviderInput
): AuthoringRecipeProvider {
  return {
    capability: nativeAuthoringRecipeProviderCapability(),
    async generate(request: AuthoringRecipeProviderInput): Promise<AuthoringRecipeProviderResult> {
      const result = await input.store.startAuthoringRun({
        ...request,
        modelGateway: input.modelGateway
      });

      return {
        providerId: NATIVE_AUTHORING_PROVIDER_ID,
        run: result.run,
        candidates: result.candidates
      };
    }
  };
}

export function listAuthoringRecipeProviderCapabilities(
  providers: readonly AuthoringRecipeProvider[] = [],
  policy: AuthoringRecipeProviderPolicy = {}
): AuthoringRecipeProviderCapability[] {
  return [nativeAuthoringRecipeProviderCapability(), ...providers.map((provider) => provider.capability)].map((capability) =>
    applyAuthoringProviderPolicy(capability, policy)
  );
}

export async function runAuthoringRecipeProvider(
  provider: AuthoringRecipeProvider,
  input: AuthoringRecipeProviderInput,
  policy: AuthoringRecipeProviderPolicy = {}
): Promise<AuthoringRecipeProviderResult> {
  const capability = applyAuthoringProviderPolicy(provider.capability, policy);

  if (capability.availability.status === "blocked_by_policy") {
    throw new AuthoringRecipeProviderError("provider_license_blocked", [
      {
        field: "providerId",
        code: "provider_license_blocked",
        message: capability.availability.reason
      }
    ]);
  }

  if (capability.availability.status === "unavailable") {
    throw new AuthoringRecipeProviderError("provider_unavailable", [
      {
        field: "providerId",
        code: "provider_unavailable",
        message: capability.availability.reason
      }
    ]);
  }

  const result = await provider.generate(input);

  if (
    result.providerId !== provider.capability.id ||
    !result.run ||
    !Array.isArray(result.candidates) ||
    result.candidates.some((candidate) => !candidate.id || !candidate.runId)
  ) {
    throw new AuthoringRecipeProviderError("provider_output_invalid", [
      {
        field: "providerResult",
        code: "provider_output_invalid",
        message: "Authoring provider output did not match the provider contract"
      }
    ]);
  }

  return result;
}

export type SynapsePersistenceStore = LearningEvidenceStore &
  StudyContextStore &
  SourceInboxStore &
  ProvenanceLedgerStore &
  FlashcardStore &
  ReviewOrchestratorStore &
  FeedbackStore &
  StatisticsStore &
  SemanticMemoryIndexStore &
  AuthoringStore;

export function createInMemoryLearningEvidenceStore(): SynapsePersistenceStore {
  return createLearningEvidenceStore(":memory:");
}

export function createLearningEvidenceStore(location: string): SynapsePersistenceStore {
  const database = new DatabaseSync(location);
  applyMigrations(database);
  return new SqliteLearningEvidenceStore(database);
}

export type RunFeedbackJobInput = {
  readonly store: Pick<
    FeedbackStore,
    "getFeedbackJobContext" | "recordFeedbackVerdict" | "markFeedbackJobFailed"
  >;
  readonly modelGateway: ModelGateway;
  readonly jobId: string;
  readonly model?: string;
  readonly requestedAt: string;
};

export async function runFeedbackJob(input: RunFeedbackJobInput): Promise<FeedbackJob> {
  const context = input.store.getFeedbackJobContext(input.jobId);

  try {
    const response = await input.modelGateway.run({
      model: input.model ?? "local-feedback-judge",
      messages: [
        {
          role: "system",
          content:
            "Return JSON with correctness, missingPieces, misconceptionTags, sourceAnchorIds, suggestedMemoryOutcome, and feedbackText. Do not change scheduling."
        },
        {
          role: "user",
          content: JSON.stringify({
            promptInstance: context.promptInstance,
            answerKey: context.promptInstance.answerKey,
            learnerResponse: context.learnerResponse.payload
          })
        }
      ],
      responseFormat: "json",
      toolCallPolicy: "none",
      metadata: {
        studyContextId: context.job.studyContextId,
        sessionId: context.job.sessionId,
        promptInstanceId: context.job.promptInstanceId,
        learnerResponseId: context.job.learnerResponseId,
        retrievalFacetId: context.job.retrievalFacetId
      }
    });

    return input.store.recordFeedbackVerdict({
      jobId: input.jobId,
      verdict: {
        ...parseFeedbackVerdictModelOutput(response.text),
        model: {
          responseId: response.id,
          model: response.model
        },
        createdAt: input.requestedAt
      }
    });
  } catch (error) {
    if (error instanceof ModelGatewayError) {
      return input.store.markFeedbackJobFailed({
        jobId: input.jobId,
        failedAt: input.requestedAt,
        errorCode: "feedback_model_unavailable",
        errorMessage: error.message
      });
    }

    if (error instanceof FeedbackJobError) {
      return input.store.markFeedbackJobFailed({
        jobId: input.jobId,
        failedAt: input.requestedAt,
        errorCode: "invalid_feedback_verdict",
        errorMessage: error.issues.map((issue) => issue.message).join("; ")
      });
    }

    throw error;
  }
}

function parseFeedbackVerdictModelOutput(
  text: string
): Omit<RecordFeedbackVerdictInput["verdict"], "model"> {
  let value: unknown;

  try {
    value = JSON.parse(text);
  } catch {
    throw new FeedbackJobError([
      {
        field: "modelResponse",
        code: "invalid_feedback_verdict",
        message: "Feedback model response must be valid JSON"
      }
    ]);
  }

  if (!isPlainJsonObject(value)) {
    throw new FeedbackJobError([
      {
        field: "modelResponse",
        code: "invalid_feedback_verdict",
        message: "Feedback model response must be an object"
      }
    ]);
  }

  const correctness = value.correctness;
  const feedbackText = typeof value.feedbackText === "string" ? value.feedbackText.trim() : "";

  if (!["correct", "partial", "incorrect", "unjudgeable"].includes(correctness as string) || feedbackText.length === 0) {
    throw new FeedbackJobError([
      {
        field: "modelResponse",
        code: "invalid_feedback_verdict",
        message: "Feedback model response does not match the Feedback Verdict schema"
      }
    ]);
  }

  const suggestedMemoryOutcome =
    value.suggestedMemoryOutcome === undefined || value.suggestedMemoryOutcome === null
      ? undefined
      : value.suggestedMemoryOutcome;

  if (suggestedMemoryOutcome !== undefined && !isMemoryRating(suggestedMemoryOutcome)) {
    throw new FeedbackJobError([
      {
        field: "suggestedMemoryOutcome",
        code: "invalid_feedback_verdict",
        message: "Feedback model suggested Memory outcome is unsupported"
      }
    ]);
  }

  return {
    correctness: correctness as "correct" | "partial" | "incorrect" | "unjudgeable",
    missingPieces: normalizeStringArray(readUnknownArray(value.missingPieces)) ?? [],
    misconceptionTags: normalizeStringArray(readUnknownArray(value.misconceptionTags)) ?? [],
    sourceAnchorIds: normalizeStringArray(readUnknownArray(value.sourceAnchorIds)) ?? [],
    suggestedMemoryOutcome: suggestedMemoryOutcome as "Again" | "Hard" | "Good" | "Easy" | undefined,
    feedbackText
  };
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
            answer_key_json,
            prompt_format_policy_json,
            source_anchor_ids_json,
            status,
            created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          candidate.id,
          candidate.conceptId,
          candidate.studyContextId,
          candidate.expectedRecall,
          serializeJsonOrNull(candidate.answerKey),
          stableStringify(candidate.promptFormatPolicy as unknown as JsonObject),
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
          answerKey: (candidate.answerKey ?? null) as JsonValue,
          promptFormatPolicy: candidate.promptFormatPolicy as unknown as JsonObject,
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
        `SELECT id, concept_id, study_context_id, expected_recall, answer_key_json,
          prompt_format_policy_json, source_anchor_ids_json, status, created_at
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
      answerKey: candidate.answerKey!,
      promptFormatPolicy: candidate.promptFormatPolicy,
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
            answer_key_json,
            prompt_format_policy_json,
            source_anchor_ids_json,
            ratified_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          facet.id,
          facet.candidateId,
          facet.conceptId,
          facet.studyContextId,
          facet.expectedRecall,
          stableStringify(facet.answerKey as unknown as JsonObject),
          stableStringify(facet.promptFormatPolicy as unknown as JsonObject),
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
          answerKey: facet.answerKey as unknown as JsonObject,
          promptFormatPolicy: facet.promptFormatPolicy as unknown as JsonObject,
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
          rf.answer_key_json,
          rf.prompt_format_policy_json,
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
          promptKind: promptInstance.promptKind,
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
    const facet = session ? this.getRetrievalFacet(session.retrievalFacetId) : undefined;

    if (!session || session.status !== "active" || !promptInstance || !facet) {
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
      answerKey: promptInstance.answerKey,
      promptFormatPolicy: facet.promptFormatPolicy,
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

  submitLearnerResponse(input: SubmitLearnerResponseInput): SubmitLearnerResponseResult {
    const session = this.getReviewSession(input.sessionId);
    const promptInstance = session ? this.getPromptInstance(session.promptInstanceId) : undefined;
    const facet = session ? this.getRetrievalFacet(session.retrievalFacetId) : undefined;
    const submittedAt = normalizeReviewDate(input.submittedAt, "submittedAt");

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
          message: "Learner Response Prompt Instance does not match the active session prompt"
        }
      ]);
    }

    if (this.getLearnerResponseByPromptInstance(input.promptInstanceId)) {
      throw new ReviewSessionError([
        {
          field: "promptInstanceId",
          code: "duplicate_response",
          message: "Learner Response already exists for this Prompt Instance"
        }
      ]);
    }

    const payload = normalizeLearnerResponsePayload(input.response, promptInstance);
    const learnerResponse: LearnerResponse = {
      id: input.id ?? randomUUID(),
      sessionId: session.id,
      promptInstanceId: promptInstance.id,
      retrievalFacetId: facet.id,
      studyContextId: session.studyContextId,
      payload,
      submittedAt
    };

    if (!LEARNING_EVENT_ID_PATTERN.test(learnerResponse.id)) {
      throw new ReviewSessionError([
        {
          field: "id",
          code: "invalid",
          message: "Learner Response id must be a UUID string"
        }
      ]);
    }

    const deterministicFeedback = computeDeterministicFeedback(promptInstance, payload);

    this.database.exec("BEGIN IMMEDIATE");

    try {
      this.database
        .prepare(
          `INSERT INTO learner_responses (
            id,
            session_id,
            prompt_instance_id,
            retrieval_facet_id,
            study_context_id,
            payload_json,
            submitted_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          learnerResponse.id,
          learnerResponse.sessionId,
          learnerResponse.promptInstanceId,
          learnerResponse.retrievalFacetId,
          learnerResponse.studyContextId,
          stableStringify(learnerResponse.payload as unknown as JsonObject),
          learnerResponse.submittedAt
        );
      this.appendLearningEvent({
        type: "LearnerResponseRecorded",
        category: "memory",
        aggregateId: learnerResponse.id,
        studyContextId: learnerResponse.studyContextId,
        payload: {
          learnerResponseId: learnerResponse.id,
          reviewSessionId: learnerResponse.sessionId,
          promptInstanceId: learnerResponse.promptInstanceId,
          retrievalFacetId: learnerResponse.retrievalFacetId,
          response: learnerResponse.payload as unknown as JsonObject,
          deterministicFeedback: deterministicFeedback as unknown as JsonObject
        },
        occurredAt: learnerResponse.submittedAt
      });
      this.database.exec("COMMIT");
    } catch (error) {
      this.database.exec("ROLLBACK");
      throw error;
    }

    return {
      learnerResponse,
      deterministicFeedback
    };
  }

  getLearnerResponse(id: string): LearnerResponse | undefined {
    const row = this.database
      .prepare(
        `SELECT id, session_id, prompt_instance_id, retrieval_facet_id, study_context_id, payload_json, submitted_at
        FROM learner_responses
        WHERE id = ?`
      )
      .get(id) as SqliteLearnerResponseRow | undefined;

    return row ? mapLearnerResponseRow(row) : undefined;
  }

  startFeedbackJob(input: StartFeedbackJobInput): FeedbackJob {
    const learnerResponse = this.getLearnerResponse(input.learnerResponseId);
    const requestedAt = normalizeFeedbackDate(input.requestedAt, "requestedAt");

    if (!learnerResponse || learnerResponse.sessionId !== input.sessionId) {
      throw new FeedbackJobError([
        {
          field: "learnerResponseId",
          code: "not_found",
          message: "Learner Response does not exist for this Review session"
        }
      ]);
    }

    const job: FeedbackJob = {
      id: input.id ?? randomUUID(),
      sessionId: learnerResponse.sessionId,
      promptInstanceId: learnerResponse.promptInstanceId,
      learnerResponseId: learnerResponse.id,
      retrievalFacetId: learnerResponse.retrievalFacetId,
      studyContextId: learnerResponse.studyContextId,
      status: "pending",
      createdAt: requestedAt,
      updatedAt: requestedAt
    };

    if (!LEARNING_EVENT_ID_PATTERN.test(job.id)) {
      throw new FeedbackJobError([
        {
          field: "id",
          code: "invalid",
          message: "Feedback job id must be a UUID string"
        }
      ]);
    }

    this.database.exec("BEGIN IMMEDIATE");

    try {
      this.database
        .prepare(
          `INSERT INTO feedback_jobs (
            id,
            session_id,
            prompt_instance_id,
            learner_response_id,
            retrieval_facet_id,
            study_context_id,
            status,
            created_at,
            updated_at,
            completed_at,
            failed_at,
            error_code,
            error_message,
            verdict_id
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          job.id,
          job.sessionId,
          job.promptInstanceId,
          job.learnerResponseId,
          job.retrievalFacetId,
          job.studyContextId,
          job.status,
          job.createdAt,
          job.updatedAt,
          null,
          null,
          null,
          null,
          null
        );
      this.appendLearningEvent({
        type: "FeedbackJobStarted",
        category: "efficacy",
        aggregateId: job.id,
        studyContextId: job.studyContextId,
        payload: {
          jobId: job.id,
          learnerResponseId: job.learnerResponseId,
          promptInstanceId: job.promptInstanceId,
          retrievalFacetId: job.retrievalFacetId
        },
        occurredAt: job.createdAt
      });
      this.database.exec("COMMIT");
    } catch (error) {
      this.database.exec("ROLLBACK");
      throw error;
    }

    return job;
  }

  getFeedbackJob(id: string): FeedbackJob | undefined {
    const row = this.database
      .prepare(
        `SELECT id, session_id, prompt_instance_id, learner_response_id, retrieval_facet_id,
          study_context_id, status, created_at, updated_at, completed_at, failed_at,
          error_code, error_message, verdict_id
        FROM feedback_jobs
        WHERE id = ?`
      )
      .get(id) as SqliteFeedbackJobRow | undefined;

    return row ? mapFeedbackJobRow(row) : undefined;
  }

  getFeedbackVerdict(id: string): FeedbackVerdict | undefined {
    const row = this.database
      .prepare(
        `SELECT id, job_id, verdict_json, created_at
        FROM feedback_verdicts
        WHERE id = ?`
      )
      .get(id) as SqliteFeedbackVerdictRow | undefined;

    return row ? mapFeedbackVerdictRow(row) : undefined;
  }

  getFeedbackJobContext(id: string): FeedbackJobContext {
    const job = this.getFeedbackJob(id);
    const learnerResponse = job ? this.getLearnerResponse(job.learnerResponseId) : undefined;
    const promptInstance = job ? this.getPromptInstance(job.promptInstanceId) : undefined;

    if (!job || !learnerResponse || !promptInstance) {
      throw new FeedbackJobError([
        {
          field: "jobId",
          code: "not_found",
          message: "Feedback job context does not exist"
        }
      ]);
    }

    return {
      job,
      learnerResponse,
      promptInstance
    };
  }

  recordFeedbackVerdict(input: RecordFeedbackVerdictInput): FeedbackJob {
    const context = this.getFeedbackJobContext(input.jobId);
    const issues = validateFeedbackVerdictInput(input, context);

    if (context.job.status !== "pending" && context.job.status !== "streaming") {
      issues.push({
        field: "jobId",
        code: "feedback_job_stale",
        message: "Feedback job is not pending"
      });
    }

    if (issues.length > 0) {
      throw new FeedbackJobError(issues);
    }

    const createdAt = input.verdict.createdAt
      ? normalizeFeedbackDate(input.verdict.createdAt, "createdAt")
      : new Date().toISOString();
    const verdict = removeUndefinedObjectFields({
      id: input.verdict.id ?? randomUUID(),
      jobId: context.job.id,
      sessionId: context.job.sessionId,
      promptInstanceId: context.job.promptInstanceId,
      learnerResponseId: context.job.learnerResponseId,
      retrievalFacetId: context.job.retrievalFacetId,
      studyContextId: context.job.studyContextId,
      correctness: input.verdict.correctness,
      missingPieces: normalizeStringArray(input.verdict.missingPieces) ?? [],
      misconceptionTags: normalizeStringArray(input.verdict.misconceptionTags) ?? [],
      sourceAnchorIds: normalizeStringArray(input.verdict.sourceAnchorIds) ?? [],
      suggestedMemoryOutcome: input.verdict.suggestedMemoryOutcome,
      feedbackText: input.verdict.feedbackText.trim(),
      model: input.verdict.model,
      createdAt
    }) as FeedbackVerdict;

    const completedJob: FeedbackJob = {
      ...context.job,
      status: "completed",
      updatedAt: verdict.createdAt,
      completedAt: verdict.createdAt,
      verdictId: verdict.id
    };

    this.database.exec("BEGIN IMMEDIATE");

    try {
      this.database
        .prepare(
          `INSERT INTO feedback_verdicts (
            id,
            job_id,
            verdict_json,
            created_at
          ) VALUES (?, ?, ?, ?)`
        )
        .run(verdict.id, verdict.jobId, stableStringify(verdict as unknown as JsonObject), verdict.createdAt);
      this.database
        .prepare(
          `UPDATE feedback_jobs
          SET status = 'completed',
            updated_at = ?,
            completed_at = ?,
            failed_at = NULL,
            error_code = NULL,
            error_message = NULL,
            verdict_id = ?
          WHERE id = ?`
        )
        .run(completedJob.updatedAt, verdict.createdAt, verdict.id, completedJob.id);
      this.appendLearningEvent({
        type: "FeedbackVerdictRecorded",
        category: "efficacy",
        aggregateId: verdict.id,
        studyContextId: verdict.studyContextId,
        payload: {
          ...feedbackVerdictPayload(verdict),
          rawModelOutputStored: false
        },
        occurredAt: verdict.createdAt
      });
      this.database.exec("COMMIT");
    } catch (error) {
      this.database.exec("ROLLBACK");
      throw error;
    }

    return completedJob;
  }

  markFeedbackJobFailed(input: MarkFeedbackJobFailedInput): FeedbackJob {
    const job = this.getFeedbackJob(input.jobId);
    const failedAt = normalizeFeedbackDate(input.failedAt, "failedAt");

    if (!job) {
      throw new FeedbackJobError([
        {
          field: "jobId",
          code: "not_found",
          message: "Feedback job does not exist"
        }
      ]);
    }

    if (job.status === "completed") {
      throw new FeedbackJobError([
        {
          field: "jobId",
          code: "feedback_job_stale",
          message: "Completed Feedback jobs cannot be failed"
        }
      ]);
    }

    const failedJob: FeedbackJob = {
      ...job,
      status: "failed",
      updatedAt: failedAt,
      failedAt,
      errorCode: input.errorCode,
      errorMessage: input.errorMessage
    };

    this.database.exec("BEGIN IMMEDIATE");

    try {
      this.database
        .prepare(
          `UPDATE feedback_jobs
          SET status = 'failed',
            updated_at = ?,
            failed_at = ?,
            error_code = ?,
            error_message = ?
          WHERE id = ?`
        )
        .run(failedJob.updatedAt, failedAt, input.errorCode, input.errorMessage, failedJob.id);
      this.appendLearningEvent({
        type: "FeedbackJobFailed",
        category: "efficacy",
        aggregateId: failedJob.id,
        studyContextId: failedJob.studyContextId,
        payload: {
          jobId: failedJob.id,
          learnerResponseId: failedJob.learnerResponseId,
          promptInstanceId: failedJob.promptInstanceId,
          retrievalFacetId: failedJob.retrievalFacetId,
          errorCode: failedJob.errorCode ?? "feedback_model_unavailable",
          errorMessage: failedJob.errorMessage ?? ""
        },
        occurredAt: failedAt
      });
      this.database.exec("COMMIT");
    } catch (error) {
      this.database.exec("ROLLBACK");
      throw error;
    }

    return failedJob;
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

  rebuildSemanticMemoryIndex(input: RebuildSemanticMemoryIndexInput): SemanticMemoryIndexStatus {
    const context = this.getStudyContext(input.studyContextId);

    if (!context) {
      throw new SemanticMemoryIndexError([
        {
          field: "studyContextId",
          code: "query_scope_denied",
          message: "Study Context does not exist"
        }
      ]);
    }

    const rebuiltAt = input.rebuiltAt ? normalizeReviewDate(input.rebuiltAt, "rebuiltAt") : new Date().toISOString();
    const records = buildSemanticMemoryIndexRecords({
      store: this,
      studyContextId: input.studyContextId,
      createdAt: rebuiltAt
    });
    const lastSequence = latestLearningEventSequence(this.readLearningEvents({ studyContextId: input.studyContextId }));
    const status: SemanticMemoryIndexStatus = {
      studyContextId: input.studyContextId,
      status: records.length === 0 ? "empty" : "ready",
      version: "deterministic-hybrid-v1",
      recordCount: records.length,
      lastSequence,
      rebuiltAt
    };

    this.database.exec("BEGIN IMMEDIATE");

    try {
      this.database
        .prepare("DELETE FROM semantic_memory_index_records WHERE study_context_id = ?")
        .run(input.studyContextId);
      this.database
        .prepare("DELETE FROM semantic_memory_index_status WHERE study_context_id = ?")
        .run(input.studyContextId);

      const insertRecord = this.database.prepare(
        `INSERT INTO semantic_memory_index_records (
          id,
          study_context_id,
          kind,
          owner_id,
          text,
          source_anchor_ids_json,
          retrieval_facet_id,
          prompt_instance_id,
          learner_response_id,
          feedback_verdict_id,
          event_sequence,
          created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );

      for (const record of records) {
        insertRecord.run(
          record.id,
          record.studyContextId,
          record.kind,
          record.ownerId,
          record.text,
          stableStringify(record.sourceAnchorIds),
          record.retrievalFacetId ?? null,
          record.promptInstanceId ?? null,
          record.learnerResponseId ?? null,
          record.feedbackVerdictId ?? null,
          record.eventSequence ?? null,
          record.createdAt
        );
      }

      this.database
        .prepare(
          `INSERT INTO semantic_memory_index_status (
            study_context_id,
            status,
            version,
            record_count,
            last_sequence,
            rebuilt_at,
            error_code,
            error_message
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          status.studyContextId,
          status.status,
          status.version,
          status.recordCount,
          status.lastSequence,
          status.rebuiltAt ?? null,
          status.errorCode ?? null,
          status.errorMessage ?? null
        );

      this.database.exec("COMMIT");
    } catch (error) {
      this.database.exec("ROLLBACK");
      throw error;
    }

    return status;
  }

  querySemanticMemoryIndex(input: QuerySemanticMemoryIndexInput): SemanticMemoryIndexQueryResult {
    this.validateSemanticMemoryQueryScope(input);
    let status = this.getSemanticIndexStatus(input.studyContextId);

    if (status.status === "missing" || status.status === "stale") {
      status = this.rebuildSemanticMemoryIndex({
        studyContextId: input.studyContextId
      });
    }

    const queryTerms = tokenizeSemanticText(input.query);
    const allowedKinds = new Set(input.filters?.kinds ?? []);
    const allowedSourceAnchors = new Set(input.filters?.sourceAnchorIds ?? []);
    const records = this.listSemanticMemoryIndexRecords(input.studyContextId)
      .filter((record) => allowedKinds.size === 0 || allowedKinds.has(record.kind))
      .filter((record) => !input.filters?.retrievalFacetId || record.retrievalFacetId === input.filters.retrievalFacetId)
      .filter(
        (record) =>
          allowedSourceAnchors.size === 0 ||
          record.sourceAnchorIds.some((sourceAnchorId) => allowedSourceAnchors.has(sourceAnchorId))
      )
      .map((record) => {
        const matchedTerms = semanticMatchedTerms(queryTerms, record.text);
        return {
          record,
          matchedTerms,
          score: semanticScore(queryTerms, record.text, matchedTerms)
        };
      })
      .filter((result) => result.score > 0 || queryTerms.length === 0)
      .sort((left, right) => right.score - left.score || left.record.kind.localeCompare(right.record.kind))
      .slice(0, input.limit ?? 10);

    return {
      status,
      results: records
    };
  }

  getSemanticIndexStatus(studyContextId: string): SemanticMemoryIndexStatus {
    const row = this.database
      .prepare(
        `SELECT study_context_id, status, version, record_count, last_sequence, rebuilt_at, error_code, error_message
        FROM semantic_memory_index_status
        WHERE study_context_id = ?`
      )
      .get(studyContextId) as SqliteSemanticMemoryStatusRow | undefined;

    if (!row) {
      return {
        studyContextId,
        status: "missing",
        version: "deterministic-hybrid-v1",
        recordCount: 0,
        lastSequence: 0
      };
    }

    const status = mapSemanticMemoryStatusRow(row);
    const latestSequence = latestLearningEventSequence(this.readLearningEvents({ studyContextId }));

    if (latestSequence > status.lastSequence) {
      return {
        ...status,
        status: "stale",
        errorCode: "index_stale",
        errorMessage: "Semantic Memory Index is behind canonical Learning evidence"
      };
    }

    return status;
  }

  deleteSemanticMemoryIndex(studyContextId: string): SemanticMemoryIndexStatus {
    this.database.exec("BEGIN IMMEDIATE");

    try {
      this.database.prepare("DELETE FROM semantic_memory_index_records WHERE study_context_id = ?").run(studyContextId);
      this.database.prepare("DELETE FROM semantic_memory_index_status WHERE study_context_id = ?").run(studyContextId);
      this.database.exec("COMMIT");
    } catch (error) {
      this.database.exec("ROLLBACK");
      throw error;
    }

    return this.getSemanticIndexStatus(studyContextId);
  }

  private listSemanticMemoryIndexRecords(studyContextId: string): SemanticMemoryIndexRecord[] {
    const rows = this.database
      .prepare(
        `SELECT id, study_context_id, kind, owner_id, text, source_anchor_ids_json,
          retrieval_facet_id, prompt_instance_id, learner_response_id, feedback_verdict_id,
          event_sequence, created_at
        FROM semantic_memory_index_records
        WHERE study_context_id = ?`
      )
      .all(studyContextId) as SqliteSemanticMemoryIndexRow[];

    return rows.map(mapSemanticMemoryIndexRow);
  }

  private validateSemanticMemoryQueryScope(input: QuerySemanticMemoryIndexInput) {
    const sourceAnchorIds = input.filters?.sourceAnchorIds ?? [];

    if (sourceAnchorIds.length === 0) return;

    const contextSourceIds = new Set(this.listNormalizedSources(input.studyContextId).map((source) => source.id));
    const outside = sourceAnchorIds.filter((sourceAnchorId) => !contextSourceIds.has(sourceAnchorId));

    if (outside.length > 0) {
      throw new SemanticMemoryIndexError([
        {
          field: "filters.sourceAnchorIds",
          code: "query_scope_denied",
          message: "Semantic Memory query attempted to cross Study Context source scope"
        }
      ]);
    }
  }

  listVersionedSkillAssets(): AuthoringSkillAsset[] {
    return BUILTIN_AUTHORING_SKILL_ASSETS;
  }

  previewAuthoringRun(input: PreviewAuthoringRunInput): AuthoringRunPreview {
    const issues = validateAuthoringRunRequest(this, input);

    if (issues.length > 0) {
      throw new AuthoringPipelineError(issues);
    }

    return {
      studyContextId: input.studyContextId,
      sourceIds: input.sourceIds,
      languagePolicy: input.languagePolicy!,
      skillAssets: resolveAuthoringSkillAssets(input.skillAssetIds),
      sourceChunkCount: input.sourceIds.flatMap((sourceId) => this.listSourceChunks(sourceId)).length
    };
  }

  async startAuthoringRun(input: StartAuthoringRunInput): Promise<AuthoringRunResult> {
    const preview = this.previewAuthoringRun(input);
    const requestedAt = normalizeReviewDate(input.requestedAt, "requestedAt");
    const sourceText = input.sourceIds
      .flatMap((sourceId) => this.listSourceChunks(sourceId).map((chunk) => chunk.text))
      .join("\n\n");
    const response = await input.modelGateway.run({
      model: input.model ?? "local-authoring",
      messages: [
        {
          role: "system",
          content:
            "Return JSON with candidates. Each candidate needs conceptLabel, expectedRecall, answerKey, promptFormatPolicy, and sourceAnchorIds. Generate recall, cloze, and choice when requested."
        },
        {
          role: "user",
          content: JSON.stringify({
            sourceText,
            languagePolicy: preview.languagePolicy,
            skillAssets: preview.skillAssets.map((asset) => ({ id: asset.id, version: asset.version }))
          })
        }
      ],
      responseFormat: "json",
      toolCallPolicy: "none",
      metadata: {
        studyContextId: input.studyContextId,
        sourceIds: input.sourceIds
      }
    });
    const parsedCandidates = parseAuthoringModelOutput(response.text);
    const runId = randomUUID();
    const createdConceptIds: string[] = [];
    const candidates: AuthoringCandidate[] = [];

    for (const parsed of parsedCandidates) {
      const validationIssues = validateGeneratedAuthoringCandidate(parsed, input.sourceIds);

      if (validationIssues.length > 0) {
        candidates.push({
          id: randomUUID(),
          runId,
          status: "rejected",
          conceptLabel: parsed.conceptLabel ?? "",
          expectedRecall: parsed.expectedRecall ?? "",
          answerKey: parsed.answerKey,
          promptFormatPolicy: parsed.promptFormatPolicy,
          sourceAnchorIds: parsed.sourceAnchorIds ?? [],
          validationIssues,
          createdAt: requestedAt
        });
        continue;
      }

      const concept = this.createConcept({
        studyContextId: input.studyContextId,
        seed: parsed.conceptLabel!
      });
      const candidate = this.proposeRetrievalFacet({
        conceptId: concept.id,
        expectedRecall: parsed.expectedRecall!,
        answerKey: parsed.answerKey,
        promptFormatPolicy: parsed.promptFormatPolicy,
        sourceAnchorIds: parsed.sourceAnchorIds!
      });
      createdConceptIds.push(concept.id);
      candidates.push({
        id: randomUUID(),
        runId,
        status: "queued_for_ratification",
        conceptLabel: parsed.conceptLabel!,
        expectedRecall: parsed.expectedRecall!,
        answerKey: parsed.answerKey,
        promptFormatPolicy: parsed.promptFormatPolicy,
        sourceAnchorIds: parsed.sourceAnchorIds!,
        ratificationCandidateId: candidate.id,
        validationIssues: [],
        createdAt: requestedAt
      });
    }

    const run: AuthoringRun = {
      id: runId,
      studyContextId: input.studyContextId,
      sourceIds: input.sourceIds,
      languagePolicy: preview.languagePolicy,
      skillAssetRefs: preview.skillAssets.map((asset) => ({ id: asset.id, version: asset.version })),
      status: candidates.some((candidate) => candidate.status === "rejected") ? "completed_with_rejections" : "completed",
      requestedAt,
      completedAt: requestedAt,
      modelResponseId: response.id
    };

    this.database.exec("BEGIN IMMEDIATE");

    try {
      this.database
        .prepare(
          `INSERT INTO authoring_runs (id, study_context_id, run_json, created_at)
          VALUES (?, ?, ?, ?)`
        )
        .run(run.id, run.studyContextId, stableStringify(run as unknown as JsonObject), requestedAt);

      const insertCandidate = this.database.prepare(
        `INSERT INTO authoring_candidates (id, run_id, candidate_json, created_at)
        VALUES (?, ?, ?, ?)`
      );

      for (const candidate of candidates) {
        insertCandidate.run(
          candidate.id,
          candidate.runId,
          stableStringify(candidate as unknown as JsonObject),
          candidate.createdAt
        );
      }

      this.appendLearningEvent({
        type: "AuthoringRunCompleted",
        category: "overlay",
        aggregateId: run.id,
        studyContextId: run.studyContextId,
        payload: {
          runId: run.id,
          sourceIds: run.sourceIds,
          skillAssetRefs: run.skillAssetRefs as unknown as JsonValue,
          queuedCandidateIds: candidates
            .filter((candidate) => candidate.status === "queued_for_ratification")
            .map((candidate) => candidate.id),
          rejectedCandidateIds: candidates.filter((candidate) => candidate.status === "rejected").map((candidate) => candidate.id)
        },
        occurredAt: requestedAt
      });

      this.database.exec("COMMIT");
    } catch (error) {
      this.database.exec("ROLLBACK");
      throw error;
    }

    return { run, candidates, createdConceptIds };
  }

  getAuthoringRun(runId: string): AuthoringRun | undefined {
    const row = this.database
      .prepare("SELECT id, run_json FROM authoring_runs WHERE id = ?")
      .get(runId) as SqliteAuthoringRunRow | undefined;

    return row ? (JSON.parse(row.run_json) as AuthoringRun) : undefined;
  }

  listAuthoringCandidates(runId: string): AuthoringCandidate[] {
    const rows = this.database
      .prepare("SELECT id, run_id, candidate_json FROM authoring_candidates WHERE run_id = ?")
      .all(runId) as SqliteAuthoringCandidateRow[];

    return rows.map((row) => JSON.parse(row.candidate_json) as AuthoringCandidate);
  }

  sendCandidateToRatification(candidateId: string): AuthoringCandidate {
    const row = this.database
      .prepare("SELECT id, run_id, candidate_json FROM authoring_candidates WHERE id = ?")
      .get(candidateId) as SqliteAuthoringCandidateRow | undefined;
    const candidate = row ? (JSON.parse(row.candidate_json) as AuthoringCandidate) : undefined;

    if (!candidate || candidate.status !== "queued_for_ratification") {
      throw new AuthoringPipelineError([
        {
          field: "candidateId",
          code: "ratification_queue_write_failed",
          message: "Authoring candidate is not available for Ratification"
        }
      ]);
    }

    return candidate;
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
        `SELECT id, concept_id, study_context_id, expected_recall, answer_key_json,
          prompt_format_policy_json, source_anchor_ids_json, status, created_at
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
          rf.answer_key_json,
          rf.prompt_format_policy_json,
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
          rf.answer_key_json,
          rf.prompt_format_policy_json,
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

  private getLearnerResponseByPromptInstance(promptInstanceId: string): LearnerResponse | undefined {
    const row = this.database
      .prepare(
        `SELECT id, session_id, prompt_instance_id, retrieval_facet_id, study_context_id, payload_json, submitted_at
        FROM learner_responses
        WHERE prompt_instance_id = ?`
      )
      .get(promptInstanceId) as SqliteLearnerResponseRow | undefined;

    return row ? mapLearnerResponseRow(row) : undefined;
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
  readonly answer_key_json: string | null;
  readonly prompt_format_policy_json: string | null;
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
  readonly answer_key_json: string | null;
  readonly prompt_format_policy_json: string | null;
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

type SqliteLearnerResponseRow = {
  readonly id: string;
  readonly session_id: string;
  readonly prompt_instance_id: string;
  readonly retrieval_facet_id: string;
  readonly study_context_id: string;
  readonly payload_json: string;
  readonly submitted_at: string;
};

type SqliteFeedbackJobRow = {
  readonly id: string;
  readonly session_id: string;
  readonly prompt_instance_id: string;
  readonly learner_response_id: string;
  readonly retrieval_facet_id: string;
  readonly study_context_id: string;
  readonly status: FeedbackJob["status"];
  readonly created_at: string;
  readonly updated_at: string;
  readonly completed_at: string | null;
  readonly failed_at: string | null;
  readonly error_code: string | null;
  readonly error_message: string | null;
  readonly verdict_id: string | null;
};

type SqliteFeedbackVerdictRow = {
  readonly id: string;
  readonly job_id: string;
  readonly verdict_json: string;
  readonly created_at: string;
};

type SqliteSemanticMemoryIndexRow = {
  readonly id: string;
  readonly study_context_id: string;
  readonly kind: SemanticMemoryRecordKind;
  readonly owner_id: string;
  readonly text: string;
  readonly source_anchor_ids_json: string;
  readonly retrieval_facet_id: string | null;
  readonly prompt_instance_id: string | null;
  readonly learner_response_id: string | null;
  readonly feedback_verdict_id: string | null;
  readonly event_sequence: number | null;
  readonly created_at: string;
};

type SqliteSemanticMemoryStatusRow = {
  readonly study_context_id: string;
  readonly status: SemanticMemoryIndexStatus["status"];
  readonly version: SemanticMemoryIndexStatus["version"];
  readonly record_count: number;
  readonly last_sequence: number;
  readonly rebuilt_at: string | null;
  readonly error_code: string | null;
  readonly error_message: string | null;
};

type SqliteAuthoringRunRow = {
  readonly id: string;
  readonly run_json: string;
};

type SqliteAuthoringCandidateRow = {
  readonly id: string;
  readonly run_id: string;
  readonly candidate_json: string;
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
      answer_key_json TEXT,
      prompt_format_policy_json TEXT,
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
      answer_key_json TEXT,
      prompt_format_policy_json TEXT,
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

    CREATE TABLE IF NOT EXISTS learner_responses (
      sequence INTEGER PRIMARY KEY AUTOINCREMENT,
      id TEXT NOT NULL UNIQUE,
      session_id TEXT NOT NULL REFERENCES review_sessions(id) ON DELETE CASCADE,
      prompt_instance_id TEXT NOT NULL UNIQUE REFERENCES prompt_instances(id) ON DELETE CASCADE,
      retrieval_facet_id TEXT NOT NULL REFERENCES retrieval_facets(id) ON DELETE CASCADE,
      study_context_id TEXT NOT NULL REFERENCES study_contexts(id) ON DELETE CASCADE,
      payload_json TEXT NOT NULL,
      submitted_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS feedback_jobs (
      sequence INTEGER PRIMARY KEY AUTOINCREMENT,
      id TEXT NOT NULL UNIQUE,
      session_id TEXT NOT NULL REFERENCES review_sessions(id) ON DELETE CASCADE,
      prompt_instance_id TEXT NOT NULL REFERENCES prompt_instances(id) ON DELETE CASCADE,
      learner_response_id TEXT NOT NULL REFERENCES learner_responses(id) ON DELETE CASCADE,
      retrieval_facet_id TEXT NOT NULL REFERENCES retrieval_facets(id) ON DELETE CASCADE,
      study_context_id TEXT NOT NULL REFERENCES study_contexts(id) ON DELETE CASCADE,
      status TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      completed_at TEXT,
      failed_at TEXT,
      error_code TEXT,
      error_message TEXT,
      verdict_id TEXT
    );

    CREATE TABLE IF NOT EXISTS feedback_verdicts (
      sequence INTEGER PRIMARY KEY AUTOINCREMENT,
      id TEXT NOT NULL UNIQUE,
      job_id TEXT NOT NULL UNIQUE REFERENCES feedback_jobs(id) ON DELETE CASCADE,
      verdict_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    INSERT OR IGNORE INTO schema_migrations (version, applied_at)
    VALUES (9, datetime('now'));

    CREATE TABLE IF NOT EXISTS semantic_memory_index_records (
      id TEXT PRIMARY KEY,
      study_context_id TEXT NOT NULL REFERENCES study_contexts(id) ON DELETE CASCADE,
      kind TEXT NOT NULL,
      owner_id TEXT NOT NULL,
      text TEXT NOT NULL,
      source_anchor_ids_json TEXT NOT NULL,
      retrieval_facet_id TEXT,
      prompt_instance_id TEXT,
      learner_response_id TEXT,
      feedback_verdict_id TEXT,
      event_sequence INTEGER,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS semantic_memory_index_status (
      study_context_id TEXT PRIMARY KEY REFERENCES study_contexts(id) ON DELETE CASCADE,
      status TEXT NOT NULL,
      version TEXT NOT NULL,
      record_count INTEGER NOT NULL,
      last_sequence INTEGER NOT NULL,
      rebuilt_at TEXT,
      error_code TEXT,
      error_message TEXT
    );

    INSERT OR IGNORE INTO schema_migrations (version, applied_at)
    VALUES (10, datetime('now'));

    CREATE TABLE IF NOT EXISTS authoring_runs (
      id TEXT PRIMARY KEY,
      study_context_id TEXT NOT NULL REFERENCES study_contexts(id) ON DELETE CASCADE,
      run_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS authoring_candidates (
      id TEXT PRIMARY KEY,
      run_id TEXT NOT NULL REFERENCES authoring_runs(id) ON DELETE CASCADE,
      candidate_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    INSERT OR IGNORE INTO schema_migrations (version, applied_at)
    VALUES (11, datetime('now'));
  `);

  ensureColumn(database, "facet_candidates", "answer_key_json", "TEXT");
  ensureColumn(database, "facet_candidates", "prompt_format_policy_json", "TEXT");
  ensureColumn(database, "retrieval_facets", "answer_key_json", "TEXT");
  ensureColumn(database, "retrieval_facets", "prompt_format_policy_json", "TEXT");
}

function ensureColumn(database: DatabaseSync, tableName: string, columnName: string, definition: string) {
  const columns = database.prepare(`PRAGMA table_info(${tableName})`).all() as { readonly name: string }[];

  if (columns.some((column) => column.name === columnName)) {
    return;
  }

  database.exec(`ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${definition}`);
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
  const answerKey = normalizeAnswerKey(input.answerKey, input.expectedRecall, input.sourceAnchorIds);
  const expectedRecall = answerKey?.expected ?? "";
  const promptFormatPolicy = normalizePromptFormatPolicy(input.promptFormatPolicy);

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

  validatePromptFormatPolicyReadiness(promptFormatPolicy, answerKey, issues);

  if (issues.length > 0 || !concept) {
    throw new FlashcardRatificationError(issues);
  }

  return {
    id,
    conceptId: input.conceptId,
    studyContextId: concept.studyContextId,
    expectedRecall,
    answerKey,
    promptFormatPolicy,
    sourceAnchorIds: input.sourceAnchorIds,
    status: "candidate",
    createdAt: new Date().toISOString()
  };
}

function normalizeAnswerKey(
  input: AnswerKey | undefined,
  expectedRecall: string | undefined,
  sourceAnchorIds: readonly string[]
): AnswerKey | undefined {
  const expected =
    typeof input?.expected === "string" && input.expected.trim().length > 0
      ? input.expected.trim()
      : typeof expectedRecall === "string" && expectedRecall.trim().length > 0
        ? expectedRecall.trim()
        : "";

  if (expected.length === 0) {
    return undefined;
  }

  const answerKey: AnswerKey = {
    expected,
    acceptedVariants: normalizeStringArray(input?.acceptedVariants),
    rubric: normalizeStringArray(input?.rubric),
    commonExclusions: normalizeStringArray(input?.commonExclusions),
    sourceAnchorIds: normalizeStringArray(input?.sourceAnchorIds) ?? [...sourceAnchorIds]
  };

  return removeUndefinedAnswerKeyFields(answerKey);
}

function normalizePromptFormatPolicy(input: PromptFormatPolicy | undefined): PromptFormatPolicy {
  if (!input) {
    return {
      primary: "recall",
      alternates: []
    };
  }

  const primary = isPromptFormat(input.primary) ? input.primary : "recall";
  const alternates = Array.isArray(input.alternates)
    ? uniqueStrings(input.alternates.filter(isPromptFormat)).filter((format) => format !== primary)
    : [];

  return removeUndefinedPromptFormatPolicyFields({
    primary,
    alternates,
    cloze: input.cloze,
    choice: input.choice
  });
}

function validatePromptFormatPolicyReadiness(
  policy: PromptFormatPolicy,
  answerKey: AnswerKey | undefined,
  issues: ValidationIssue[]
) {
  const formats = uniqueStrings([policy.primary, ...policy.alternates]);

  if (formats.length === 0 || !formats.every(isPromptFormat)) {
    issues.push({
      field: "promptFormatPolicy",
      code: "unsupported_prompt_format",
      message: "Prompt format policy must contain supported prompt formats"
    });
    return;
  }

  if (formats.includes("cloze") && answerKey) {
    validateClozePolicy(policy.cloze, answerKey, issues);
  }

  if (formats.includes("choice")) {
    validateChoicePolicy(policy.choice, issues);
  }
}

function validateClozePolicy(spec: PromptFormatPolicy["cloze"], answerKey: AnswerKey, issues: ValidationIssue[]) {
  if (!spec || typeof spec.text !== "string" || !Array.isArray(spec.spans) || spec.spans.length === 0) {
    issues.push({
      field: "promptFormatPolicy.cloze",
      code: "invalid_cloze_span",
      message: "Cloze prompt requires text and at least one span"
    });
    return;
  }

  const sortedSpans = [...spec.spans].sort((left, right) => left.start - right.start);

  for (const [index, span] of sortedSpans.entries()) {
    const invalidBounds =
      typeof span.id !== "string" ||
      span.id.trim().length === 0 ||
      typeof span.answer !== "string" ||
      span.answer.trim().length === 0 ||
      !Number.isInteger(span.start) ||
      !Number.isInteger(span.end) ||
      span.start < 0 ||
      span.end <= span.start ||
      span.end > spec.text.length;
    const overlapsPrevious = index > 0 && span.start < sortedSpans[index - 1]!.end;

    if (invalidBounds || overlapsPrevious) {
      issues.push({
        field: `promptFormatPolicy.cloze.spans[${index}]`,
        code: "invalid_cloze_span",
        message: "Cloze span bounds are invalid"
      });
      continue;
    }

    const hiddenText = spec.text.slice(span.start, span.end).trim();

    if (
      hiddenText.toLocaleLowerCase() !== span.answer.trim().toLocaleLowerCase() ||
      !isAnswerGroundedInAnswerKey(span.answer, answerKey)
    ) {
      issues.push({
        field: `promptFormatPolicy.cloze.spans[${index}]`,
        code: "invalid_cloze_span",
        message: "Cloze span must match hidden text and be grounded in the Answer Key"
      });
    }
  }
}

function validateChoicePolicy(spec: PromptFormatPolicy["choice"], issues: ValidationIssue[]) {
  if (!spec || !Array.isArray(spec.options) || spec.options.length < 2) {
    issues.push({
      field: "promptFormatPolicy.choice",
      code: "choice_prompt_requires_correct_option",
      message: "Choice prompt requires at least two options"
    });
    return;
  }

  if (!spec.options.some((option) => option.isCorrect === true)) {
    issues.push({
      field: "promptFormatPolicy.choice.options",
      code: "choice_prompt_requires_correct_option",
      message: "Choice prompt requires one correct option"
    });
  }

  spec.options.forEach((option, index) => {
    const id = typeof option.id === "string" ? option.id.trim() : "";
    const text = typeof option.text === "string" ? option.text.trim() : "";

    if (id.length === 0 || text.length === 0 || typeof option.isCorrect !== "boolean") {
      issues.push({
        field: `promptFormatPolicy.choice.options[${index}]`,
        code: "choice_prompt_requires_correct_option",
        message: "Choice option is incomplete"
      });
    }

    if (option.isCorrect === false && (typeof option.rationale !== "string" || option.rationale.trim().length === 0)) {
      issues.push({
        field: `promptFormatPolicy.choice.options[${index}].rationale`,
        code: "choice_prompt_requires_distractor_rationales",
        message: "Choice distractor rationale is required"
      });
    }
  });
}

function parseAnswerKey(value: string | null, expectedRecall: string): AnswerKey | undefined {
  if (value) {
    return JSON.parse(value) as AnswerKey;
  }

  const expected = expectedRecall.trim();
  return expected.length > 0 ? { expected } : undefined;
}

function parsePromptFormatPolicy(value: string | null): PromptFormatPolicy {
  if (value) {
    return normalizePromptFormatPolicy(JSON.parse(value) as PromptFormatPolicy);
  }

  return {
    primary: "recall",
    alternates: []
  };
}

function serializeJsonOrNull(value: unknown): string | null {
  return value === undefined ? null : stableStringify(value as JsonValue);
}

function removeUndefinedAnswerKeyFields(answerKey: AnswerKey): AnswerKey {
  return Object.fromEntries(Object.entries(answerKey).filter(([, value]) => value !== undefined)) as AnswerKey;
}

function removeUndefinedPromptFormatPolicyFields(policy: PromptFormatPolicy): PromptFormatPolicy {
  return Object.fromEntries(Object.entries(policy).filter(([, value]) => value !== undefined)) as PromptFormatPolicy;
}

function normalizeStringArray(values: readonly string[] | undefined): readonly string[] | undefined {
  if (!Array.isArray(values)) {
    return undefined;
  }

  const normalized = uniqueStrings(values.map((value) => (typeof value === "string" ? value.trim() : "")).filter(Boolean));
  return normalized.length > 0 ? normalized : undefined;
}

function readUnknownArray(value: unknown): readonly string[] | undefined {
  return Array.isArray(value) ? (value.filter((item) => typeof item === "string") as string[]) : undefined;
}

function removeUndefinedObjectFields<T extends Record<string, unknown>>(value: T): Partial<T> {
  return Object.fromEntries(Object.entries(value).filter(([, nested]) => nested !== undefined)) as Partial<T>;
}

function uniqueStrings<T extends string>(values: readonly T[]): T[] {
  return [...new Set(values)];
}

function isPromptFormat(value: unknown): value is PromptFormat {
  return value === "recall" || value === "cloze" || value === "choice";
}

function isMemoryRating(value: unknown): value is "Again" | "Hard" | "Good" | "Easy" {
  return value === "Again" || value === "Hard" || value === "Good" || value === "Easy";
}

function isAnswerGroundedInAnswerKey(answer: string, answerKey: AnswerKey): boolean {
  const answerText = answer.trim().toLocaleLowerCase();
  const answerKeyTexts = [answerKey.expected, ...(answerKey.acceptedVariants ?? [])].map((value) =>
    value.toLocaleLowerCase()
  );
  return answerKeyTexts.some((value) => value.includes(answerText));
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

  if (candidate && (!candidate.answerKey || candidate.answerKey.expected.trim().length === 0)) {
    issues.push({
      field: "answerKey",
      code: "answer_key_required",
      message: "Answer Key readiness is required before Ratification"
    });
  }

  if (candidate) {
    validatePromptFormatPolicyReadiness(candidate.promptFormatPolicy, candidate.answerKey, issues);
  }

  return issues;
}

function normalizeLearnerResponsePayload(
  payload: LearnerResponsePayload,
  promptInstance: PromptInstance
): LearnerResponsePayload {
  switch (promptInstance.promptKind) {
    case "recall":
      if (payload.kind !== "text" && payload.kind !== "transcript") {
        throw new ReviewSessionError([
          {
            field: "response.kind",
            code: "unsupported_response_for_prompt",
            message: "Recall prompts require text or transcript Learner Responses"
          }
        ]);
      }

      return normalizeTextLikeLearnerResponse(payload);
    case "choice":
      if (payload.kind !== "choice") {
        throw new ReviewSessionError([
          {
            field: "response.kind",
            code: "unsupported_response_for_prompt",
            message: "Choice prompts require a selected option"
          }
        ]);
      }

      if (!promptInstance.choices.some((choice) => choice.id === payload.selectedOptionId)) {
        throw new ReviewSessionError([
          {
            field: "response.selectedOptionId",
            code: "unsupported_response_for_prompt",
            message: "Selected option does not belong to the Prompt Instance"
          }
        ]);
      }

      return {
        ...removeUndefinedObjectFields({
          kind: "choice",
          selectedOptionId: payload.selectedOptionId,
          confidence: normalizeConfidence(payload.confidence)
        })
      } as LearnerResponsePayload;
    case "cloze": {
      if (payload.kind !== "cloze") {
        throw new ReviewSessionError([
          {
            field: "response.kind",
            code: "unsupported_response_for_prompt",
            message: "Cloze prompts require span answers"
          }
        ]);
      }

      const answerBySpan = new Map(
        payload.answers.map((answer) => [
          typeof answer.spanId === "string" ? answer.spanId.trim() : "",
          typeof answer.text === "string" ? answer.text.trim() : ""
        ])
      );
      const answers = promptInstance.cloze.spans.map((span) => {
        const text = answerBySpan.get(span.id) ?? "";

        if (text.length === 0) {
          throw new ReviewSessionError([
            {
              field: `response.answers.${span.id}`,
              code: "response_required",
              message: "Cloze span answer is required"
            }
          ]);
        }

        return {
          spanId: span.id,
          text
        };
      });

      return {
        ...removeUndefinedObjectFields({
          kind: "cloze",
          answers,
          confidence: normalizeConfidence(payload.confidence)
        })
      } as LearnerResponsePayload;
    }
  }
}

function normalizeTextLikeLearnerResponse(
  payload: Extract<LearnerResponsePayload, { readonly kind: "text" | "transcript" }>
): LearnerResponsePayload {
  const text = typeof payload.text === "string" ? payload.text.trim() : "";

  if (text.length === 0) {
    throw new ReviewSessionError([
      {
        field: "response.text",
        code: "response_required",
        message: "Learner Response text is required"
      }
    ]);
  }

  return {
    ...removeUndefinedObjectFields({
      kind: payload.kind,
      text,
      confidence: normalizeConfidence(payload.confidence)
    })
  } as LearnerResponsePayload;
}

function normalizeConfidence(value: unknown): number | undefined {
  if (value === undefined) {
    return undefined;
  }

  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 1) {
    throw new ReviewSessionError([
      {
        field: "response.confidence",
        code: "invalid",
        message: "Learner Response confidence must be between 0 and 1"
      }
    ]);
  }

  return value;
}

function computeDeterministicFeedback(
  promptInstance: PromptInstance,
  payload: LearnerResponsePayload
): SubmitLearnerResponseResult["deterministicFeedback"] {
  if (promptInstance.promptKind === "recall" && (payload.kind === "text" || payload.kind === "transcript")) {
    const accepted = [promptInstance.answerKey.expected, ...(promptInstance.answerKey.acceptedVariants ?? [])].map(
      normalizeAnswerText
    );

    if (accepted.includes(normalizeAnswerText(payload.text))) {
      return {
        kind: "accepted_answer_match",
        correctness: "correct",
        feedbackText: "Response matches an accepted Answer Key variant.",
        suggestedMemoryOutcome: "Good"
      };
    }
  }

  if (promptInstance.promptKind === "choice" && payload.kind === "choice") {
    const selected = promptInstance.choices.find((choice) => choice.id === payload.selectedOptionId);

    if (selected?.isCorrect) {
      return {
        kind: "accepted_answer_match",
        correctness: "correct",
        feedbackText: "Selected option matches the Answer Key.",
        suggestedMemoryOutcome: "Good"
      };
    }
  }

  if (promptInstance.promptKind === "cloze" && payload.kind === "cloze") {
    const answerBySpan = new Map(payload.answers.map((answer) => [answer.spanId, normalizeAnswerText(answer.text)]));

    if (promptInstance.cloze.spans.every((span) => answerBySpan.get(span.id) === normalizeAnswerText(span.answer))) {
      return {
        kind: "accepted_answer_match",
        correctness: "correct",
        feedbackText: "All Cloze spans match the Answer Key.",
        suggestedMemoryOutcome: "Good"
      };
    }
  }

  return {
    kind: "not_available",
    correctness: "unjudged",
    feedbackText: "Deterministic feedback is not available for this response."
  };
}

function validateFeedbackVerdictInput(
  input: RecordFeedbackVerdictInput,
  context: FeedbackJobContext
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const verdict = input.verdict;

  if (!["correct", "partial", "incorrect", "unjudgeable"].includes(verdict.correctness)) {
    issues.push({
      field: "verdict.correctness",
      code: "invalid_feedback_verdict",
      message: "Feedback Verdict correctness is unsupported"
    });
  }

  if (typeof verdict.feedbackText !== "string" || verdict.feedbackText.trim().length === 0) {
    issues.push({
      field: "verdict.feedbackText",
      code: "invalid_feedback_verdict",
      message: "Feedback Verdict feedbackText is required"
    });
  }

  if (
    !verdict.model ||
    typeof verdict.model.responseId !== "string" ||
    verdict.model.responseId.trim().length === 0 ||
    typeof verdict.model.model !== "string" ||
    verdict.model.model.trim().length === 0
  ) {
    issues.push({
      field: "verdict.model",
      code: "invalid_feedback_verdict",
      message: "Feedback Verdict model metadata is required"
    });
  }

  if (verdict.suggestedMemoryOutcome !== undefined && !isMemoryRating(verdict.suggestedMemoryOutcome)) {
    issues.push({
      field: "verdict.suggestedMemoryOutcome",
      code: "invalid_feedback_verdict",
      message: "Feedback Verdict suggested Memory outcome is unsupported"
    });
  }

  const sourceAnchorIds = normalizeStringArray(verdict.sourceAnchorIds) ?? [];
  const promptAnchors = new Set(context.promptInstance.references.sourceAnchorIds);

  if (sourceAnchorIds.some((sourceAnchorId) => !promptAnchors.has(sourceAnchorId))) {
    issues.push({
      field: "verdict.sourceAnchorIds",
      code: "invalid_feedback_verdict",
      message: "Feedback Verdict source anchors must belong to the Prompt Instance"
    });
  }

  return issues;
}

function feedbackVerdictPayload(verdict: FeedbackVerdict): JsonObject {
  return {
    verdictId: verdict.id,
    jobId: verdict.jobId,
    learnerResponseId: verdict.learnerResponseId,
    reviewSessionId: verdict.sessionId,
    promptInstanceId: verdict.promptInstanceId,
    retrievalFacetId: verdict.retrievalFacetId,
    correctness: verdict.correctness,
    missingPieces: verdict.missingPieces,
    misconceptionTags: verdict.misconceptionTags,
    sourceAnchorIds: verdict.sourceAnchorIds,
    suggestedMemoryOutcome: verdict.suggestedMemoryOutcome ?? null,
    feedbackText: verdict.feedbackText,
    model: verdict.model
  };
}

function normalizeAnswerText(value: string): string {
  return value.trim().replace(/\s+/g, " ").toLocaleLowerCase();
}

function normalizeFeedbackDate(value: unknown, field: string): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new FeedbackJobError([
      {
        field,
        code: "required",
        message: `${field} is required`
      }
    ]);
  }

  if (Number.isNaN(new Date(value).getTime())) {
    throw new FeedbackJobError([
      {
        field,
        code: "invalid",
        message: `${field} must be a valid date`
      }
    ]);
  }

  return new Date(value).toISOString();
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
  const answerKey = parseAnswerKey(row.answer_key_json, row.expected_recall);

  return {
    id: row.id,
    conceptId: row.concept_id,
    studyContextId: row.study_context_id,
    expectedRecall: row.expected_recall,
    answerKey,
    promptFormatPolicy: parsePromptFormatPolicy(row.prompt_format_policy_json),
    sourceAnchorIds: JSON.parse(row.source_anchor_ids_json) as readonly string[],
    status: row.status,
    createdAt: row.created_at
  };
}

function mapRetrievalFacetRow(row: SqliteRetrievalFacetRow): RetrievalFacet {
  const answerKey = parseAnswerKey(row.answer_key_json, row.expected_recall);

  return {
    id: row.id,
    candidateId: row.candidate_id,
    conceptId: row.concept_id,
    studyContextId: row.study_context_id,
    expectedRecall: row.expected_recall,
    answerKey: answerKey ?? {
      expected: row.expected_recall
    },
    promptFormatPolicy: parsePromptFormatPolicy(row.prompt_format_policy_json),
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

function mapLearnerResponseRow(row: SqliteLearnerResponseRow): LearnerResponse {
  return {
    id: row.id,
    sessionId: row.session_id,
    promptInstanceId: row.prompt_instance_id,
    retrievalFacetId: row.retrieval_facet_id,
    studyContextId: row.study_context_id,
    payload: JSON.parse(row.payload_json) as LearnerResponsePayload,
    submittedAt: row.submitted_at
  };
}

function mapFeedbackJobRow(row: SqliteFeedbackJobRow): FeedbackJob {
  return {
    id: row.id,
    sessionId: row.session_id,
    promptInstanceId: row.prompt_instance_id,
    learnerResponseId: row.learner_response_id,
    retrievalFacetId: row.retrieval_facet_id,
    studyContextId: row.study_context_id,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    completedAt: row.completed_at ?? undefined,
    failedAt: row.failed_at ?? undefined,
    errorCode: row.error_code ?? undefined,
    errorMessage: row.error_message ?? undefined,
    verdictId: row.verdict_id ?? undefined
  };
}

function mapFeedbackVerdictRow(row: SqliteFeedbackVerdictRow): FeedbackVerdict {
  return JSON.parse(row.verdict_json) as FeedbackVerdict;
}

function mapSemanticMemoryIndexRow(row: SqliteSemanticMemoryIndexRow): SemanticMemoryIndexRecord {
  return {
    id: row.id,
    studyContextId: row.study_context_id,
    kind: row.kind,
    ownerId: row.owner_id,
    text: row.text,
    sourceAnchorIds: JSON.parse(row.source_anchor_ids_json) as readonly string[],
    retrievalFacetId: row.retrieval_facet_id ?? undefined,
    promptInstanceId: row.prompt_instance_id ?? undefined,
    learnerResponseId: row.learner_response_id ?? undefined,
    feedbackVerdictId: row.feedback_verdict_id ?? undefined,
    eventSequence: row.event_sequence ?? undefined,
    createdAt: row.created_at
  };
}

function mapSemanticMemoryStatusRow(row: SqliteSemanticMemoryStatusRow): SemanticMemoryIndexStatus {
  return {
    studyContextId: row.study_context_id,
    status: row.status,
    version: row.version,
    recordCount: row.record_count,
    lastSequence: row.last_sequence,
    rebuiltAt: row.rebuilt_at ?? undefined,
    errorCode: (row.error_code as SemanticMemoryIndexStatus["errorCode"] | null) ?? undefined,
    errorMessage: row.error_message ?? undefined
  };
}

function buildSemanticMemoryIndexRecords({
  store,
  studyContextId,
  createdAt
}: {
  readonly store: SynapsePersistenceStore;
  readonly studyContextId: string;
  readonly createdAt: string;
}): SemanticMemoryIndexRecord[] {
  const records: SemanticMemoryIndexRecord[] = [];

  for (const source of store.listNormalizedSources(studyContextId)) {
    for (const chunk of store.listSourceChunks(source.id)) {
      records.push({
        id: semanticRecordId("source_chunk", chunk.id, chunk.text),
        studyContextId,
        kind: "source_chunk",
        ownerId: chunk.id,
        text: chunk.text,
        sourceAnchorIds: [source.id],
        createdAt
      });
    }
  }

  for (const facet of store.listScheduledRetrievalFacets(studyContextId)) {
    const answerText = [facet.answerKey.expected, ...(facet.answerKey.acceptedVariants ?? [])]
      .filter((value) => value.trim().length > 0)
      .join(" ");

    if (answerText.length > 0) {
      records.push({
        id: semanticRecordId("answer_key", facet.id, answerText),
        studyContextId,
        kind: "answer_key",
        ownerId: facet.id,
        text: answerText,
        sourceAnchorIds: facet.sourceAnchorIds,
        retrievalFacetId: facet.id,
        createdAt
      });
    }
  }

  for (const event of store.readLearningEvents({ studyContextId })) {
    if (event.type === "LearnerResponseRecorded") {
      const text = learnerResponseText(event.payload.response);
      const learnerResponseId = readJsonString(event.payload.learnerResponseId);

      if (text && learnerResponseId) {
        records.push({
          id: semanticRecordId("learner_response", learnerResponseId, text),
          studyContextId,
          kind: "learner_response",
          ownerId: learnerResponseId,
          text,
          sourceAnchorIds: [],
          retrievalFacetId: readJsonString(event.payload.retrievalFacetId),
          promptInstanceId: readJsonString(event.payload.promptInstanceId),
          learnerResponseId,
          eventSequence: event.sequence,
          createdAt
        });
      }
    }

    if (event.type === "FeedbackVerdictRecorded") {
      const verdictId = readJsonString(event.payload.verdictId);
      const feedbackText = readJsonString(event.payload.feedbackText);
      const sourceAnchorIds = readJsonStringArray(event.payload.sourceAnchorIds);
      const missingPieces = readJsonStringArray(event.payload.missingPieces);
      const misconceptionTags = readJsonStringArray(event.payload.misconceptionTags);

      if (verdictId && feedbackText) {
        records.push({
          id: semanticRecordId("feedback_verdict", verdictId, feedbackText),
          studyContextId,
          kind: "feedback_verdict",
          ownerId: verdictId,
          text: [feedbackText, ...missingPieces, ...misconceptionTags].join(" "),
          sourceAnchorIds,
          retrievalFacetId: readJsonString(event.payload.retrievalFacetId),
          promptInstanceId: readJsonString(event.payload.promptInstanceId),
          learnerResponseId: readJsonString(event.payload.learnerResponseId),
          feedbackVerdictId: verdictId,
          eventSequence: event.sequence,
          createdAt
        });

        for (const tag of misconceptionTags) {
          records.push({
            id: semanticRecordId("misconception_tag", verdictId, tag),
            studyContextId,
            kind: "misconception_tag",
            ownerId: verdictId,
            text: tag,
            sourceAnchorIds,
            retrievalFacetId: readJsonString(event.payload.retrievalFacetId),
            promptInstanceId: readJsonString(event.payload.promptInstanceId),
            learnerResponseId: readJsonString(event.payload.learnerResponseId),
            feedbackVerdictId: verdictId,
            eventSequence: event.sequence,
            createdAt
          });
        }
      }
    }
  }

  return records;
}

function semanticRecordId(kind: SemanticMemoryRecordKind, ownerId: string, text: string): string {
  return `semantic_${hashPayload(`${kind}\0${ownerId}\0${text}`).slice(0, 32)}`;
}

function learnerResponseText(value: JsonValue | undefined): string | undefined {
  if (!isJsonObject(value)) return undefined;

  if (value.kind === "text" || value.kind === "transcript") {
    return readJsonString(value.text);
  }

  if (value.kind === "choice") {
    return readJsonString(value.selectedOptionId);
  }

  if (value.kind === "cloze" && Array.isArray(value.answers)) {
    return value.answers
      .map((answer) => (isJsonObject(answer) ? readJsonString(answer.text) : undefined))
      .filter((text): text is string => Boolean(text))
      .join(" ");
  }

  return undefined;
}

function isJsonObject(value: JsonValue | undefined): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readJsonString(value: JsonValue | undefined): string | undefined {
  return typeof value === "string" && value.trim().length > 0 ? value : undefined;
}

function readJsonStringArray(value: JsonValue | undefined): readonly string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

function latestLearningEventSequence(events: readonly StoredLearningEvent[]): number {
  return events.reduce((latest, event) => Math.max(latest, event.sequence), 0);
}

function tokenizeSemanticText(value: string): readonly string[] {
  const tokens = value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .split(/\s+/)
    .filter((token) => token.length >= 3);

  return [...new Set(tokens)];
}

function semanticMatchedTerms(queryTerms: readonly string[], text: string): readonly string[] {
  const textTerms = new Set(tokenizeSemanticText(text));
  return queryTerms.filter((term) => textTerms.has(term));
}

function semanticScore(queryTerms: readonly string[], text: string, matchedTerms: readonly string[]): number {
  if (queryTerms.length === 0) return 1;

  const normalizedText = tokenizeSemanticText(text).join(" ");
  const phraseBonus = normalizedText.includes(queryTerms.join(" ")) ? 2 : 0;
  return matchedTerms.length + phraseBonus;
}

const BUILTIN_AUTHORING_SKILL_ASSETS: AuthoringSkillAsset[] = [
  {
    id: "builtin.recall-from-source",
    version: "2026-05-31.1",
    promptKind: "recall",
    title: "Recall from Source",
    description: "Generate direct retrieval prompts with Answer Keys from grounded source chunks.",
    developerEditable: true
  },
  {
    id: "builtin.cloze-from-source",
    version: "2026-05-31.1",
    promptKind: "cloze",
    title: "Cloze from Source",
    description: "Generate cloze prompts with validated spans from source chunks.",
    developerEditable: true
  },
  {
    id: "builtin.choice-from-source",
    version: "2026-05-31.1",
    promptKind: "choice",
    title: "Choice from Source",
    description: "Generate multiple-choice prompts with rationales for every distractor.",
    developerEditable: true
  }
];

const NATIVE_AUTHORING_PROVIDER_ID = "native.synapse-authoring";

function nativeAuthoringRecipeProviderCapability(): AuthoringRecipeProviderCapability {
  return {
    id: NATIVE_AUTHORING_PROVIDER_ID,
    title: "Synapse native Authoring",
    execution: "local",
    supportedContentTypes: ["text/plain", "text/markdown"],
    promptFormats: ["recall", "cloze", "choice"],
    license: {
      spdx: "MIT-compatible",
      strongerCopyleft: false,
      implementationRequired: true,
      note: "Synapse-owned native pipeline; no external provider implementation is required."
    },
    availability: {
      status: "available"
    }
  };
}

function applyAuthoringProviderPolicy(
  capability: AuthoringRecipeProviderCapability,
  policy: AuthoringRecipeProviderPolicy
): AuthoringRecipeProviderCapability {
  const blockStrongerCopyleft = policy.blockStrongerCopyleft ?? true;

  if (blockStrongerCopyleft && capability.license.strongerCopyleft) {
    return {
      ...capability,
      availability: {
        status: "blocked_by_policy",
        reason: "Provider implementation license is blocked from Synapse core distribution."
      }
    };
  }

  if (!policy.allowCloudProviders && capability.execution === "cloud") {
    return {
      ...capability,
      availability: {
        status: "blocked_by_policy",
        reason: "Cloud-only providers are disabled by the current distribution policy."
      }
    };
  }

  return capability;
}

type ParsedAuthoringCandidate = {
  readonly conceptLabel?: string;
  readonly expectedRecall?: string;
  readonly answerKey?: AnswerKey;
  readonly promptFormatPolicy?: PromptFormatPolicy;
  readonly sourceAnchorIds?: readonly string[];
};

function validateAuthoringRunRequest(
  store: SynapsePersistenceStore,
  input: PreviewAuthoringRunInput
): AuthoringValidationIssue[] {
  const issues: AuthoringValidationIssue[] = [];

  if (!input.languagePolicy?.sourceLanguage || !input.languagePolicy.outputLanguage) {
    issues.push({
      field: "languagePolicy",
      code: "authoring_language_policy_required",
      message: "Authoring source and output language are required"
    });
  }

  if (!input.sourceIds || input.sourceIds.length === 0) {
    issues.push({
      field: "sourceIds",
      code: "source_required",
      message: "At least one normalized source is required"
    });
  }

  const contextSources = new Set(store.listNormalizedSources(input.studyContextId).map((source) => source.id));

  for (const sourceId of input.sourceIds ?? []) {
    if (!contextSources.has(sourceId)) {
      issues.push({
        field: "sourceIds",
        code: "source_required",
        message: "Authoring source must belong to the Study Context"
      });
      continue;
    }

    const eligibility = store.getAuthorityEligibility(sourceId);
    if (!eligibility.eligible) {
      issues.push({
        field: "sourceIds",
        code: "unsupported_source_type",
        message: "Source is not eligible for grounded authoring"
      });
    }
  }

  const assetIds = new Set(BUILTIN_AUTHORING_SKILL_ASSETS.map((asset) => asset.id));
  for (const assetId of input.skillAssetIds ?? []) {
    if (!assetIds.has(assetId)) {
      issues.push({
        field: "skillAssetIds",
        code: "skill_asset_not_found",
        message: "Authoring skill asset does not exist"
      });
    }
  }

  return issues;
}

function resolveAuthoringSkillAssets(skillAssetIds: readonly string[]): AuthoringSkillAsset[] {
  return skillAssetIds
    .map((skillAssetId) => BUILTIN_AUTHORING_SKILL_ASSETS.find((asset) => asset.id === skillAssetId))
    .filter((asset): asset is AuthoringSkillAsset => Boolean(asset));
}

function parseAuthoringModelOutput(text: string): readonly ParsedAuthoringCandidate[] {
  let value: unknown;

  try {
    value = JSON.parse(text);
  } catch (error) {
    throw new AuthoringPipelineError([
      {
        field: "modelOutput",
        code: "invalid_model_output",
        message: "Authoring model output must be JSON"
      }
    ]);
  }

  if (!value || typeof value !== "object" || !Array.isArray((value as { readonly candidates?: unknown }).candidates)) {
    throw new AuthoringPipelineError([
      {
        field: "modelOutput.candidates",
        code: "invalid_model_output",
        message: "Authoring model output requires candidates"
      }
    ]);
  }

  return ((value as { readonly candidates: readonly unknown[] }).candidates).map((candidate) =>
    candidate && typeof candidate === "object" ? (candidate as ParsedAuthoringCandidate) : {}
  );
}

function validateGeneratedAuthoringCandidate(
  candidate: ParsedAuthoringCandidate,
  sourceIds: readonly string[]
): AuthoringValidationIssue[] {
  const issues: AuthoringValidationIssue[] = [];

  if (!candidate.conceptLabel || !candidate.expectedRecall || !candidate.answerKey?.expected || !candidate.promptFormatPolicy) {
    issues.push({
      field: "candidate",
      code: "invalid_model_output",
      message: "Generated candidate requires concept label, expected recall, Answer Key, and Prompt format policy"
    });
  }

  if (!candidate.sourceAnchorIds?.length || candidate.sourceAnchorIds.some((sourceId) => !sourceIds.includes(sourceId))) {
    issues.push({
      field: "candidate.sourceAnchorIds",
      code: "source_required",
      message: "Generated candidate must cite selected source anchors"
    });
  }

  const policy = candidate.promptFormatPolicy;
  if (policy?.primary === "choice") {
    const options = policy.choice?.options ?? [];
    const hasCorrect = options.some((option) => option.isCorrect);
    const distractorsHaveRationales = options
      .filter((option) => !option.isCorrect)
      .every((option) => typeof option.rationale === "string" && option.rationale.trim().length > 0);

    if (!hasCorrect || !distractorsHaveRationales) {
      issues.push({
        field: "candidate.promptFormatPolicy.choice.options",
        code: "choice_distractor_rationale_required",
        message: "Choice prompts require one correct option and rationales for every distractor"
      });
    }
  }

  if (policy?.primary === "cloze") {
    const cloze = policy.cloze;
    const validSpans = cloze?.spans.every(
      (span) =>
        Number.isInteger(span.start) &&
        Number.isInteger(span.end) &&
        span.start >= 0 &&
        span.end > span.start &&
        span.end <= cloze.text.length &&
        cloze.text.slice(span.start, span.end) === span.answer
    );

    if (!cloze || !validSpans) {
      issues.push({
        field: "candidate.promptFormatPolicy.cloze.spans",
        code: "invalid_cloze_span",
        message: "Cloze spans must point to exact text ranges"
      });
    }
  }

  return issues;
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
