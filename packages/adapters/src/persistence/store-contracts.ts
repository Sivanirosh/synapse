import type {
  ActivePromptContext,
  AuthoringCandidate,
  AuthoringRun,
  AuthoringRunPreview,
  AuthoringSkillAsset,
  CalibrationOutcomeResult,
  CompleteTeachBackAttemptInput,
  CompleteTeachBackAttemptResult,
  FeedbackJob,
  FeedbackJobContext,
  FeedbackVerdict,
  GetStudyContextStatisticsInput,
  MarkFeedbackJobFailedInput,
  MemoryOutcomeResult,
  OpenLearnerModel,
  PreviewAuthoringRunInput,
  PromptInstance,
  ProposeTeachBackGapCandidateInput,
  ProposeTeachBackGapCandidateResult,
  QuerySemanticMemoryIndexInput,
  RecordFeedbackVerdictInput,
  RebuildSemanticMemoryIndexInput,
  SemanticMemoryIndexQueryResult,
  SemanticMemoryIndexStatus,
  ReviewSessionStartResult,
  StartFeedbackJobInput,
  StartReviewSessionInput,
  StartTeachBackAttemptInput,
  StartTeachBackAttemptResult,
  StudyContextStatistics,
  LearnerResponse,
  SubmitCalibrationOutcomeInput,
  SubmitLearnerResponseInput,
  SubmitLearnerResponseResult,
  SubmitMemoryOutcomeInput,
  SubmitTeachBackExplanationInput,
  SubmitTeachBackExplanationResult,
  TeachBackAttempt,
  UpdateAuthoringCandidateInput
} from "@synapse/domain";
import type { ModelGateway } from "@synapse/domain/model-gateway";
import type { StudyMemoryQueryInput, StudyMemoryQueryResult, StudyMemoryRetrievalStatus } from "../study-memory-retrieval.ts";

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

export type TeachBackStore = {
  readonly startTeachBackAttempt: (input: StartTeachBackAttemptInput) => StartTeachBackAttemptResult;
  readonly getTeachBackAttempt: (attemptId: string) => TeachBackAttempt | undefined;
  readonly getLatestTeachBackAttemptForRetrievalFacet: (retrievalFacetId: string) => TeachBackAttempt | undefined;
  readonly submitTeachBackExplanation: (input: SubmitTeachBackExplanationInput) => SubmitTeachBackExplanationResult;
  readonly completeTeachBackAttempt: (input: CompleteTeachBackAttemptInput) => CompleteTeachBackAttemptResult;
  readonly proposeTeachBackGapCandidate: (input: ProposeTeachBackGapCandidateInput) => ProposeTeachBackGapCandidateResult;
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
  readonly rebuildStudyMemoryRetrievalIndex: (input: RebuildSemanticMemoryIndexInput) => StudyMemoryRetrievalStatus;
  readonly queryStudyMemory: (input: StudyMemoryQueryInput) => StudyMemoryQueryResult;
  readonly getStudyMemoryRetrievalStatus: (studyContextId: string) => StudyMemoryRetrievalStatus;
};

export type AuthoringStore = {
  readonly listVersionedSkillAssets: () => AuthoringSkillAsset[];
  readonly previewAuthoringRun: (input: PreviewAuthoringRunInput) => AuthoringRunPreview;
  readonly startAuthoringRun: (input: StartAuthoringRunInput) => Promise<AuthoringRunResult>;
  readonly getAuthoringRun: (runId: string) => AuthoringRun | undefined;
  readonly getLatestAuthoringRun: (studyContextId: string) => AuthoringRunResult | undefined;
  readonly listAuthoringCandidates: (runId: string) => AuthoringCandidate[];
  readonly discardAuthoringCandidate: (candidateId: string, discardedAt?: string) => AuthoringCandidate;
  readonly sendCandidateToRatification: (candidateId: string) => AuthoringCandidate;
  readonly updateAuthoringCandidate: (input: UpdateAuthoringCandidateInput) => AuthoringCandidate;
};
