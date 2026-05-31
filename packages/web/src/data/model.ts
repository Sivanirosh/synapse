// View-model types for the Synapse web UI. Local to @synapse/web (the import
// boundary forbids importing @synapse/domain). Durable learning DTOs come from
// @synapse/contracts; this file adds presentation-only metadata for the study
// desk fixture adapter.

import type {
  AuthoringCandidate,
  AuthoringLanguagePolicy,
  AuthoringRecipeProviderCapability,
  AuthoringRunPreview,
  AuthoringRunResult,
  AuthoringSkillAsset,
  ChatDockThread,
  ChatTurnEvent,
  DeterministicFeedback,
  FeedbackJob,
  FeedbackVerdict,
  LearnerResponsePayload,
  PromptInstance
} from "@synapse/contracts";

export type StudyContextMode = "personal" | "course-exam";

export type MemoryRating = "Again" | "Hard" | "Good" | "Easy";
export const MEMORY_RATINGS: readonly MemoryRating[] = ["Again", "Hard", "Good", "Easy"];

export type CalibrationReason =
  | "Bad prompt"
  | "Outside scope"
  | "Wrong expected answer"
  | "Not what I meant"
  | "Useful, but different";
export const CALIBRATION_REASONS: readonly CalibrationReason[] = [
  "Bad prompt",
  "Outside scope",
  "Wrong expected answer",
  "Not what I meant",
  "Useful, but different"
];

export type TutorMove = "hint" | "socratic_question" | "worked_example" | "answer_reveal";
export const MOVE_LABEL: Record<TutorMove, string> = {
  hint: "Hint",
  socratic_question: "Socratic question",
  worked_example: "Worked example",
  answer_reveal: "Answer"
};

export type SchedulerCardState = "New" | "Learning" | "Review" | "Relearning";

export type FsrsState = {
  readonly state: SchedulerCardState;
  readonly reps: number;
  readonly lapses: number;
  readonly stability: number | null;
  readonly difficulty: number | null;
  readonly due: string;
};

export type StudyContextSummary = {
  readonly id: string;
  readonly name: string;
  readonly mode: StudyContextMode;
  readonly studyLanguage: string;
  readonly due: number;
  readonly facets: number;
  readonly retention: number;
};

export type DashboardStat = {
  readonly key: string;
  readonly label: string;
  readonly value: string;
};

export type Dashboard = {
  readonly dueTotal: number;
  readonly primaryContextId: string;
  readonly stats: readonly DashboardStat[];
  readonly contexts: readonly StudyContextSummary[];
  readonly recent: readonly string[];
};

export type AuthoringSourceItem = {
  readonly id: string;
  readonly studyContextId: string;
  readonly title: string;
  readonly contentType: "text/plain" | "text/markdown" | "application/pdf" | "text/csv";
  readonly status: "normalized" | "error";
  readonly sourceLanguage: string;
  readonly chunkCount: number;
  readonly classification: "Authority Set" | "Learner Overlay";
  readonly updatedAt: string;
};

export type AuthoringWorkspaceState = {
  readonly sources: readonly AuthoringSourceItem[];
  readonly skillAssets: readonly AuthoringSkillAsset[];
  readonly providerCapabilities: readonly AuthoringRecipeProviderCapability[];
  readonly defaultLanguagePolicy: AuthoringLanguagePolicy;
  readonly latestPreview?: AuthoringRunPreview;
  readonly latestRun?: AuthoringRunResult;
  readonly candidates: readonly AuthoringCandidate[];
};

export type ScaffoldTurn = { readonly move: TutorMove; readonly text: string };

export type ReviewFeedbackScenario =
  | {
      readonly result: "failed";
      readonly deterministic: DeterministicFeedback;
      readonly job: FeedbackJob;
    }
  | {
      readonly result: "completed";
      readonly deterministic: DeterministicFeedback;
      readonly verdict: FeedbackVerdict;
    }
  | {
      readonly result: "late";
      readonly deterministic: DeterministicFeedback;
      readonly verdict: FeedbackVerdict;
    };

export type ReviewCard = {
  readonly facetId: string;
  readonly concept: string;
  readonly promptInstance: PromptInstance;
  readonly source: string;
  readonly classification: string;
  readonly fsrs: FsrsState;
  readonly scaffold: readonly ScaffoldTurn[];
  readonly feedbackScenario: ReviewFeedbackScenario;
  // Next-interval preview per rating. Illustrative until wired to the real
  // FSRS scheduler over HTTP (plan Phase 1); see fixtures.
  readonly intervals: Record<MemoryRating, string>;
};

export type ReviewFollowUpLaunch = {
  readonly studyContextId: string;
  readonly sessionId: string;
  readonly feedbackVerdictId?: string;
  readonly learnerResponsePayload?: LearnerResponsePayload;
};

export type ChatDockOpenResult =
  | {
      readonly ok: true;
      readonly thread: ChatDockThread;
      readonly notice?: string;
    }
  | {
      readonly ok: false;
      readonly thread: ChatDockThread;
      readonly errorCode: "missing_review_anchor" | "feedback_verdict_required" | "tool_permission_denied" | "model_unavailable" | "thread_stale";
      readonly notice: string;
    };

export type ChatDockTurn = {
  readonly id: string;
  readonly role: "learner" | "assistant" | "system";
  readonly text: string;
  readonly events?: readonly ChatTurnEvent[];
};
