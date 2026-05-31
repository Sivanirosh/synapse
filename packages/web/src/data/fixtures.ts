// Fixture-backed data client. This is the SEAM that the local HTTP client will
// replace (plan Phase 1 / ADR-0022). The UI talks to `dataClient`; only this
// file knows the data is in-memory. No persistence, no real scheduler.
import type { Dashboard, ReviewCard, StudyContextSummary } from "./model";

const CONTEXTS: StudyContextSummary[] = [
  { id: "ctx-bayes", name: "Bayes revision", mode: "personal", studyLanguage: "EN", due: 5, facets: 48, retention: 0.86 },
  { id: "ctx-cfa", name: "CFA L1 — Derivatives", mode: "course-exam", studyLanguage: "EN", due: 5, facets: 120, retention: 0.79 },
  { id: "ctx-de", name: "German A2", mode: "personal", studyLanguage: "DE", due: 0, facets: 30, retention: 0.91 }
];

const DASHBOARD: Dashboard = {
  dueTotal: 10,
  primaryContextId: "ctx-bayes",
  stats: [
    { key: "due", label: "Due now", value: "10" },
    { key: "retention", label: "Retention", value: "86%" },
    { key: "calibration", label: "Calibration", value: "8%" },
    { key: "reviewed", label: "Reviewed · 7d", value: "143" }
  ],
  contexts: CONTEXTS,
  recent: [
    "Ratified 2 facets in Bayes revision",
    "Calibrated 1 prompt: Outside scope",
    "9 reviews yesterday · retention 86%"
  ]
};

const LADDER = (concept: string, hint: string, socratic: string, worked: string, answer: string): ReviewCard["scaffold"] => [
  { move: "hint", text: hint },
  { move: "socratic_question", text: socratic },
  { move: "worked_example", text: worked },
  { move: "answer_reveal", text: `${answer} (${concept})` }
];

const BAYES_QUEUE: ReviewCard[] = [
  {
    facetId: "f-bayes-1",
    concept: "Bayes' theorem",
    promptText: "How does the posterior relate to the likelihood and the prior?",
    expectedRecall: "The posterior is proportional to the likelihood times the prior: P(H|E) ∝ P(E|H)·P(H).",
    source: "Lecture 4 — Conditional probability",
    classification: "Authority Set",
    fsrs: { state: "Review", reps: 4, lapses: 1, stability: 12.3, difficulty: 5.2, due: "today" },
    scaffold: LADDER(
      "Bayes' theorem",
      "You multiply the prior by one thing and drop another. What do you drop, and why can you?",
      "If the evidence were equally likely under every hypothesis, what would happen to the posterior?",
      "P(H|E) = P(E|H)·P(H) / P(E). The denominator is constant across hypotheses, so it only rescales.",
      "Posterior ∝ likelihood × prior"
    ),
    intervals: { Again: "<10m", Hard: "3d", Good: "9d", Easy: "21d" }
  },
  {
    facetId: "f-cond-1",
    concept: "Conditional probability",
    promptText: "Define P(A | B) in terms of joint and marginal probability.",
    expectedRecall: "P(A | B) = P(A ∩ B) / P(B), defined when P(B) > 0.",
    source: "Lecture 4 — Conditional probability",
    classification: "Authority Set",
    fsrs: { state: "Review", reps: 6, lapses: 0, stability: 28.0, difficulty: 4.1, due: "today" },
    scaffold: LADDER(
      "Conditional probability",
      "It is a ratio of two probabilities you already know.",
      "What must be true about P(B) for the definition to make sense?",
      "Restrict the sample space to B, then measure how much of B is also A.",
      "P(A | B) = P(A ∩ B) / P(B)"
    ),
    intervals: { Again: "<10m", Hard: "8d", Good: "24d", Easy: "55d" }
  },
  {
    facetId: "f-indep-1",
    concept: "Independence",
    promptText: "When are two events A and B independent?",
    expectedRecall: "When P(A ∩ B) = P(A)·P(B), equivalently P(A | B) = P(A).",
    source: "Lecture 5 — Independence",
    classification: "Authority Set",
    fsrs: { state: "Learning", reps: 2, lapses: 1, stability: 3.4, difficulty: 6.7, due: "today" },
    scaffold: LADDER(
      "Independence",
      "Knowing B happened tells you nothing new about A.",
      "What does that mean for P(A | B) compared with P(A)?",
      "Independence means the joint factors into the product of marginals.",
      "P(A ∩ B) = P(A)·P(B)"
    ),
    intervals: { Again: "<10m", Hard: "1d", Good: "3d", Easy: "6d" }
  },
  {
    facetId: "f-total-1",
    concept: "Law of total probability",
    promptText: "How do you compute P(E) from a partition {H₁ … Hₙ}?",
    expectedRecall: "P(E) = Σ P(E | Hᵢ)·P(Hᵢ) over the partition.",
    source: "Lecture 5 — Independence",
    classification: "Authority Set",
    fsrs: { state: "Review", reps: 3, lapses: 0, stability: 9.1, difficulty: 5.0, due: "today" },
    scaffold: LADDER(
      "Law of total probability",
      "Split E across every way the world could be, then recombine.",
      "If the Hᵢ partition the space, how do their conditional contributions add up?",
      "Weight each conditional P(E | Hᵢ) by how likely that branch P(Hᵢ) is, then sum.",
      "P(E) = Σ P(E | Hᵢ)·P(Hᵢ)"
    ),
    intervals: { Again: "<10m", Hard: "4d", Good: "11d", Easy: "26d" }
  },
  {
    facetId: "f-prior-1",
    concept: "Prior vs posterior",
    promptText: "What changes between a prior and a posterior, and what causes the change?",
    expectedRecall: "The prior is belief before evidence; the posterior is belief after, updated by the likelihood of the observed evidence.",
    source: "Lecture 4 — Conditional probability",
    classification: "Learner Overlay",
    fsrs: { state: "New", reps: 0, lapses: 0, stability: null, difficulty: null, due: "today" },
    scaffold: LADDER(
      "Prior vs posterior",
      "One comes before seeing data, the other after.",
      "What is the single input that turns one into the other?",
      "The likelihood reweights the prior in light of what was actually observed.",
      "Prior = pre-evidence belief; posterior = prior updated by the likelihood"
    ),
    intervals: { Again: "<10m", Hard: "10m", Good: "1d", Easy: "4d" }
  }
];

const QUEUES: Record<string, ReviewCard[]> = {
  "ctx-bayes": BAYES_QUEUE,
  "ctx-cfa": BAYES_QUEUE.slice(0, 5),
  "ctx-de": []
};

export const dataClient = {
  getDashboard(): Dashboard {
    return DASHBOARD;
  },
  listContexts(): readonly StudyContextSummary[] {
    return CONTEXTS;
  },
  getContext(id: string): StudyContextSummary | undefined {
    return CONTEXTS.find((c) => c.id === id);
  },
  getReviewQueue(contextId: string): readonly ReviewCard[] {
    return QUEUES[contextId] ?? [];
  }
};

export type DataClient = typeof dataClient;
