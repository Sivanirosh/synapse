// PROTOTYPE — throwaway mock data. No backend wiring (read-only prototype).
// Shapes loosely mirror @synapse/domain so the eventual wiring is obvious.

export type Move = "hint" | "socratic_question" | "worked_example" | "answer_reveal";

export const MOVE_LABEL: Record<Move, string> = {
  hint: "Hint",
  socratic_question: "Socratic question",
  worked_example: "Worked example",
  answer_reveal: "Answer"
};

export const SCAFFOLD: { move: Move; text: string }[] = [
  { move: "hint", text: "You multiply the prior by one thing and drop another. What do you drop, and why can you?" },
  { move: "socratic_question", text: "If the evidence were equally likely under every hypothesis, what would happen to the posterior?" },
  { move: "worked_example", text: "P(H|E) = P(E|H)·P(H) / P(E). The denominator P(E) is constant across hypotheses, so it only rescales." },
  { move: "answer_reveal", text: "Posterior is proportional to likelihood times prior: P(H|E) ∝ P(E|H)·P(H)." }
];

export const RATINGS = [
  { key: "Again", interval: "<1m", hint: "1" },
  { key: "Hard", interval: "3d", hint: "2" },
  { key: "Good", interval: "9d", hint: "3" },
  { key: "Easy", interval: "21d", hint: "4" }
] as const;

export const CALIBRATION = [
  "Bad prompt",
  "Outside scope",
  "Wrong expected answer",
  "Not what I meant",
  "Useful, but different"
] as const;

export const SESSION = {
  contextName: "Bayes revision",
  studyLanguage: "EN",
  position: 3,
  total: 12,
  facet: {
    concept: "Bayes' theorem",
    promptText: "How does the posterior relate to the likelihood and the prior?",
    expectedRecall: "Posterior is proportional to likelihood times prior.",
    source: "Lecture 4 — Conditional probability",
    classification: "Authority Set",
    fsrs: { state: "Review", reps: 4, lapses: 1, stability: 12.3, difficulty: 5.2, due: "today" }
  }
};

export const CONTEXTS = [
  { name: "Bayes revision", due: 12, facets: 48, retention: 0.86, mode: "personal" },
  { name: "CFA L1 — Derivatives", due: 5, facets: 120, retention: 0.79, mode: "course-exam" },
  { name: "German A2", due: 0, facets: 30, retention: 0.91, mode: "personal" }
];

export const RECENT = [
  "Ratified 2 facets in Bayes revision",
  "Calibrated 1 prompt: Outside scope",
  "9 reviews, retention 86%"
];

export function pct(value: number): string {
  return `${Math.round(value * 100)}%`;
}
