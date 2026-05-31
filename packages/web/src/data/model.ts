// View-model types for the Synapse web UI. Local to @synapse/web (the import
// boundary forbids importing @synapse/domain). Shapes deliberately mirror the
// domain so the eventual swap to the HTTP client + promoted contracts is a
// rename, not a rewrite. See docs/frontend-redesign-plan.md (Phase 0/1).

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

export type ScaffoldTurn = { readonly move: TutorMove; readonly text: string };

export type ReviewCard = {
  readonly facetId: string;
  readonly concept: string;
  readonly promptText: string;
  readonly expectedRecall: string;
  readonly source: string;
  readonly classification: string;
  readonly fsrs: FsrsState;
  readonly scaffold: readonly ScaffoldTurn[];
  // Next-interval preview per rating. Illustrative until wired to the real
  // FSRS scheduler over HTTP (plan Phase 1); see fixtures.
  readonly intervals: Record<MemoryRating, string>;
};
