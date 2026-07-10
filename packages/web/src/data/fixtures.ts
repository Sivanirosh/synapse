// Fixture-backed data client. This is the SEAM that the local HTTP client will
// replace (plan Phase 1 / ADR-0022). The UI talks to `dataClient`; only this
// file knows the data is in-memory. No persistence, no real scheduler.
import {
  DEEPSEEK_MODEL_BASE_URL,
  DEEPSEEK_MODEL_NAME,
  DEEPSEEK_MODEL_PROVIDER_NAME
} from "@synapse/contracts";
import type {
  AnswerKey,
  AuthoringCandidate,
  AuthoringLanguagePolicy,
  AuthoringRecipeProviderCapability,
  AuthoringRunPreview,
  AuthoringRunResult,
  AuthoringSkillAsset,
  ChatDockThread,
  ChatTurnResponse,
  ChoicePromptOption,
  ClozePromptSpec,
  DeterministicFeedback,
  DeleteLocalModelRequest,
  DeleteLocalModelResult,
  FeedbackJob,
  FeedbackVerdict,
  ImportLocalModelOptions,
  ImportLocalModelResult,
  LearnerResponsePayload,
  LocalModelLibrary,
  LocalModelRuntimeStatus,
  OpenLocalModelFolderResult,
  PromptInstance,
  PromptInstanceBase,
  PreviewAuthoringRunRequest,
  ReviewCardListResponse,
  ReviewCardQuery,
  ScanLocalModelLibraryResult,
  ReviewCardSummary,
  SubmitTeachBackExplanationResult,
  TeachBackAttempt,
  StartLocalModelRuntimeRequest,
  StartAuthoringRunRequest,
  StorageBackupResult,
  StorageInfo,
  StorageResetRequest,
  StorageRestoreRequest,
  UpdateModelConnectionRequest
} from "@synapse/contracts";
import type {
  AuthoringSourceItem,
  AuthoringWorkspaceState,
  ChatDockOpenResult,
  Dashboard,
  ReviewCard,
  ReviewFollowUpLaunch,
  StudyContextSummary
} from "./model";
import type { DataClient, FeedbackJobSnapshot, ReviewSessionView, VoiceTranscriptRouteResult } from "./types";

const RENDERED_AT = "2026-05-31T12:00:00.000Z";
const FIXTURE_TEACH_BACK_QUESTION_CAP = 3;
const fixtureTeachBackAttempts = new Map<string, TeachBackAttempt>();
const fixtureTeachBackGapCandidates = new Map<string, Awaited<ReturnType<DataClient["proposeTeachBackGapCandidate"]>>>();

const CONTEXTS: StudyContextSummary[] = [
  createFixtureDeck({ id: "ctx-bayes", name: "Bayes revision", mode: "personal", studyLanguage: "en", due: 5, facets: 48, retention: 0.86 }),
  createFixtureDeck({ id: "ctx-cfa", name: "CFA L1: Derivatives", mode: "course-exam", studyLanguage: "en", due: 5, facets: 120, retention: 0.79 }),
  createFixtureDeck({ id: "ctx-de", name: "German A2", mode: "personal", studyLanguage: "de", due: 0, facets: 30, retention: 0.91 }),
  createFixtureDeck({ id: "ctx-histoire", name: "Histoire suisse", mode: "personal", studyLanguage: "fr", due: 3, facets: 19, retention: 0.87 })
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
  decks: CONTEXTS,
  recent: [
    "Ratified 2 facets in Bayes revision",
    "Calibrated 1 prompt: Outside scope",
    "9 reviews yesterday · retention 86%"
  ]
};

function createFixtureDeck(input: {
  readonly id: string;
  readonly name: string;
  readonly mode: StudyContextSummary["mode"];
  readonly studyLanguage: string;
  readonly due: number;
  readonly facets: number;
  readonly retention: number;
}): StudyContextSummary {
  return {
    ...input,
    status: "active",
    sourceCount: input.facets > 0 ? 1 : 0,
    cardCount: input.facets,
    dueCount: input.due,
    createdAt: RENDERED_AT,
    updatedAt: RENDERED_AT
  };
}

const AUTHORING_SOURCES: readonly AuthoringSourceItem[] = [
  {
    id: "src-prob-lecture-4",
    studyContextId: "ctx-bayes",
    title: "Lecture 4 - Conditional probability",
    contentType: "text/markdown",
    status: "normalized",
    sourceLanguage: "en",
    chunkCount: 1,
    classification: "Authority Set",
    updatedAt: "2026-05-31T12:00:00.000Z"
  },
  {
    id: "src-prob-lecture-5",
    studyContextId: "ctx-bayes",
    title: "Lecture 5 - Independence",
    contentType: "application/pdf",
    status: "normalized",
    sourceLanguage: "en",
    chunkCount: 2,
    classification: "Authority Set",
    updatedAt: "2026-05-30T14:10:00.000Z"
  },
  {
    id: "src-cfa-derivatives",
    studyContextId: "ctx-cfa",
    title: "CFA derivatives notes",
    contentType: "text/csv",
    status: "normalized",
    sourceLanguage: "en",
    chunkCount: 3,
    classification: "Authority Set",
    updatedAt: "2026-05-29T09:45:00.000Z"
  }
];

const AUTHORING_SKILL_ASSETS: readonly AuthoringSkillAsset[] = [
  {
    id: "builtin.recall-from-source",
    version: "2026-05-31.1",
    promptKind: "recall",
    title: "Recall from source",
    description: "Generate direct written-answer prompts grounded in selected chunks.",
    developerEditable: true
  },
  {
    id: "builtin.cloze-from-source",
    version: "2026-05-31.1",
    promptKind: "cloze",
    title: "Cloze from source",
    description: "Generate fillable spans for exact formulas and definitions.",
    developerEditable: true
  },
  {
    id: "builtin.choice-from-source",
    version: "2026-05-31.1",
    promptKind: "choice",
    title: "Choice from source",
    description: "Generate MCQ candidates with grounded distractor rationales.",
    developerEditable: true
  }
];

const AUTHORING_PROVIDER_CAPABILITIES: readonly AuthoringRecipeProviderCapability[] = [
  {
    id: "native.synapse-authoring",
    title: "Synapse native Authoring",
    execution: "local",
    supportedContentTypes: ["text/plain", "text/markdown"],
    promptFormats: ["recall", "cloze", "choice"],
    license: {
      spdx: "MIT-compatible",
      strongerCopyleft: false,
      implementationRequired: true,
      note: "Synapse-owned native pipeline."
    },
    availability: {
      status: "available"
    }
  }
];

const DEFAULT_AUTHORING_LANGUAGE_POLICY: AuthoringLanguagePolicy = {
  sourceLanguage: "en",
  outputLanguage: "en"
};

const LADDER = (concept: string, hint: string, socratic: string, worked: string, answer: string): ReviewCard["scaffold"] => [
  { move: "hint", text: hint },
  { move: "socratic_question", text: socratic },
  { move: "worked_example", text: worked },
  { move: "answer_reveal", text: `${answer} (${concept})` }
];

function answerKey(expected: string, acceptedVariants: readonly string[] = []): AnswerKey {
  return {
    expected,
    acceptedVariants,
    rubric: ["Correct core relationship", "Uses the right probability objects", "Avoids unsupported extra claims"],
    commonExclusions: ["Do not reward a formula with the likelihood and prior reversed."],
    sourceAnchorIds: ["src-prob-lecture-4"]
  };
}

function promptBase({
  id,
  promptKind,
  facetId,
  promptText,
  expectedRecall,
  answer
}: {
  readonly id: string;
  readonly promptKind: PromptInstance["promptKind"];
  readonly facetId: string;
  readonly promptText: string;
  readonly expectedRecall: string;
  readonly answer: AnswerKey;
}): PromptInstanceBase {
  return {
    id,
    renderer: "deterministic",
    promptKind,
    retrievalFacetId: facetId,
    studyContextId: "ctx-bayes",
    promptText,
    expectedRecall,
    answerKey: answer,
    references: {
      retrievalFacetId: facetId,
      candidateId: `${facetId}-candidate`,
      conceptId: `${facetId}-concept`,
      sourceAnchorIds: answer.sourceAnchorIds ?? []
    },
    scopeAnchor: {
      kind: "retrieval-facet",
      retrievalFacetId: facetId,
      sourceAnchorIds: answer.sourceAnchorIds ?? []
    },
    renderedAt: RENDERED_AT
  };
}

function recallPrompt({
  id,
  facetId,
  promptText,
  expectedRecall,
  acceptedVariants = []
}: {
  readonly id: string;
  readonly facetId: string;
  readonly promptText: string;
  readonly expectedRecall: string;
  readonly acceptedVariants?: readonly string[];
}): PromptInstance {
  return {
    ...promptBase({
      id,
      promptKind: "recall",
      facetId,
      promptText,
      expectedRecall,
      answer: answerKey(expectedRecall, acceptedVariants)
    }),
    promptKind: "recall"
  };
}

function clozeSpec(text: string, targets: readonly { readonly id: string; readonly answer: string }[]): ClozePromptSpec {
  let cursor = 0;
  return {
    text,
    spans: targets.map((target) => {
      const start = text.indexOf(target.answer, cursor);
      if (start < 0) throw new Error(`Fixture cloze span not found: ${target.answer}`);
      const end = start + target.answer.length;
      cursor = end;
      return { id: target.id, start, end, answer: target.answer };
    })
  };
}

function clozePrompt({
  id,
  facetId,
  promptText,
  expectedRecall,
  cloze
}: {
  readonly id: string;
  readonly facetId: string;
  readonly promptText: string;
  readonly expectedRecall: string;
  readonly cloze: ClozePromptSpec;
}): PromptInstance {
  return {
    ...promptBase({
      id,
      promptKind: "cloze",
      facetId,
      promptText,
      expectedRecall,
      answer: answerKey(expectedRecall)
    }),
    promptKind: "cloze",
    cloze
  };
}

function choicePrompt({
  id,
  facetId,
  promptText,
  expectedRecall,
  choices
}: {
  readonly id: string;
  readonly facetId: string;
  readonly promptText: string;
  readonly expectedRecall: string;
  readonly choices: readonly ChoicePromptOption[];
}): PromptInstance {
  return {
    ...promptBase({
      id,
      promptKind: "choice",
      facetId,
      promptText,
      expectedRecall,
      answer: answerKey(expectedRecall)
    }),
    promptKind: "choice",
    choices
  };
}

function deterministic(kind: DeterministicFeedback["kind"]): DeterministicFeedback {
  if (kind === "accepted_answer_match") {
    return {
      kind,
      correctness: "correct",
      feedbackText: "Your answer matches an accepted answer key variant.",
      suggestedMemoryOutcome: "Good"
    };
  }

  return {
    kind,
    correctness: "unjudged",
    feedbackText: "The deterministic checker cannot judge this response. Manual rating remains available."
  };
}

function failedJob(id: string, promptInstance: PromptInstance): FeedbackJob {
  return {
    id: `${id}-job`,
    sessionId: "session-fixture-review",
    promptInstanceId: promptInstance.id,
    learnerResponseId: `${id}-learner-response`,
    retrievalFacetId: promptInstance.retrievalFacetId,
    studyContextId: promptInstance.studyContextId,
    status: "failed",
    createdAt: RENDERED_AT,
    updatedAt: RENDERED_AT,
    failedAt: RENDERED_AT,
    errorCode: "feedback_model_unavailable",
    errorMessage: "Local llama.cpp feedback model is unavailable."
  };
}

function verdict(id: string, promptInstance: PromptInstance, correctness: FeedbackVerdict["correctness"]): FeedbackVerdict {
  return {
    id: `${id}-verdict`,
    jobId: `${id}-job`,
    sessionId: "session-fixture-review",
    promptInstanceId: promptInstance.id,
    learnerResponseId: `${id}-learner-response`,
    retrievalFacetId: promptInstance.retrievalFacetId,
    studyContextId: promptInstance.studyContextId,
    correctness,
    missingPieces: correctness === "correct" ? [] : ["State the denominator condition explicitly."],
    misconceptionTags: correctness === "incorrect" ? ["joint-vs-conditional"] : [],
    sourceAnchorIds: promptInstance.scopeAnchor.sourceAnchorIds,
    suggestedMemoryOutcome: correctness === "correct" ? "Good" : "Hard",
    feedbackText:
      correctness === "correct"
        ? "The answer is complete and grounded in the expected source."
        : "You have the right object, but the condition for the denominator needs to be made explicit.",
    model: {
      responseId: `${id}-local-response`,
      model: "llama.cpp local fixture"
    },
    createdAt: RENDERED_AT
  };
}

const BAYES_PROMPT = recallPrompt({
  id: "pi-bayes-1",
  facetId: "f-bayes-1",
  promptText: "How does the posterior relate to the likelihood and the prior?",
  expectedRecall: "The posterior is proportional to the likelihood times the prior: P(H|E) ∝ P(E|H)·P(H).",
  acceptedVariants: ["Posterior ∝ likelihood × prior", "P(H|E) is proportional to P(E|H) times P(H)."]
});

const CONDITIONAL_PROMPT = clozePrompt({
  id: "pi-cond-1",
  facetId: "f-cond-1",
  promptText: "Complete the conditional probability definition.",
  expectedRecall: "P(A | B) = P(A ∩ B) / P(B), defined when P(B) > 0.",
  cloze: clozeSpec("P(A | B) = P(A ∩ B) / P(B), defined when P(B) > 0.", [
    { id: "joint", answer: "P(A ∩ B)" },
    { id: "marginal", answer: "P(B)" },
    { id: "condition", answer: "P(B) > 0" }
  ])
});

const INDEPENDENCE_PROMPT = choicePrompt({
  id: "pi-indep-1",
  facetId: "f-indep-1",
  promptText: "Which statement is the strongest definition of independence for events A and B?",
  expectedRecall: "P(A ∩ B) = P(A)·P(B).",
  choices: [
    { id: "joint-product", text: "P(A ∩ B) = P(A)·P(B)", isCorrect: true, rationale: "The joint factors into the marginals." },
    { id: "equal-events", text: "P(A) = P(B)", isCorrect: false, rationale: "Equal marginal probabilities do not imply independence." },
    { id: "mutually-exclusive", text: "P(A ∩ B) = 0", isCorrect: false, rationale: "Mutual exclusivity is usually the opposite of independence unless an event is impossible." }
  ]
});

const TOTAL_PROBABILITY_PROMPT = clozePrompt({
  id: "pi-total-1",
  facetId: "f-total-1",
  promptText: "Complete the law of total probability over a partition.",
  expectedRecall: "P(E) = Σ P(E | Hᵢ)·P(Hᵢ) over the partition.",
  cloze: clozeSpec("P(E) = Σ P(E | Hᵢ)·P(Hᵢ) over the partition.", [
    { id: "conditional", answer: "P(E | Hᵢ)" },
    { id: "prior", answer: "P(Hᵢ)" }
  ])
});

const PRIOR_PROMPT = recallPrompt({
  id: "pi-prior-1",
  facetId: "f-prior-1",
  promptText: "What changes between a prior and a posterior, and what causes the change?",
  expectedRecall: "The prior is belief before evidence; the posterior is belief after, updated by the likelihood of the observed evidence.",
  acceptedVariants: ["Prior before evidence, posterior after evidence."]
});

const BAYES_QUEUE: ReviewCard[] = [
  {
    facetId: "f-bayes-1",
    concept: "Bayes' theorem",
    promptInstance: BAYES_PROMPT,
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
    feedbackScenario: {
      result: "failed",
      deterministic: deterministic("not_available"),
      job: failedJob("bayes", BAYES_PROMPT)
    },
    intervals: { Again: "<10m", Hard: "3d", Good: "9d", Easy: "21d" }
  },
  {
    facetId: "f-cond-1",
    concept: "Conditional probability",
    promptInstance: CONDITIONAL_PROMPT,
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
    feedbackScenario: {
      result: "completed",
      deterministic: deterministic("accepted_answer_match"),
      verdict: verdict("conditional", CONDITIONAL_PROMPT, "correct")
    },
    intervals: { Again: "<10m", Hard: "8d", Good: "24d", Easy: "55d" }
  },
  {
    facetId: "f-indep-1",
    concept: "Independence",
    promptInstance: INDEPENDENCE_PROMPT,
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
    feedbackScenario: {
      result: "late",
      deterministic: deterministic("not_available"),
      verdict: verdict("independence", INDEPENDENCE_PROMPT, "partial")
    },
    intervals: { Again: "<10m", Hard: "1d", Good: "3d", Easy: "6d" }
  },
  {
    facetId: "f-total-1",
    concept: "Law of total probability",
    promptInstance: TOTAL_PROBABILITY_PROMPT,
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
    feedbackScenario: {
      result: "completed",
      deterministic: deterministic("accepted_answer_match"),
      verdict: verdict("total", TOTAL_PROBABILITY_PROMPT, "correct")
    },
    intervals: { Again: "<10m", Hard: "4d", Good: "11d", Easy: "26d" }
  },
  {
    facetId: "f-prior-1",
    concept: "Prior vs posterior",
    promptInstance: PRIOR_PROMPT,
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
    feedbackScenario: {
      result: "failed",
      deterministic: deterministic("not_available"),
      job: failedJob("prior", PRIOR_PROMPT)
    },
    intervals: { Again: "<10m", Hard: "10m", Good: "1d", Easy: "4d" }
  }
];

const QUEUES: Record<string, ReviewCard[]> = {
  "ctx-bayes": BAYES_QUEUE,
  "ctx-cfa": BAYES_QUEUE.slice(0, 5),
  "ctx-de": []
};

let latestAuthoringRun: AuthoringRunResult | undefined;

function listAuthoringSources(studyContextId: string): readonly AuthoringSourceItem[] {
  return AUTHORING_SOURCES.filter((source) => source.studyContextId === studyContextId);
}

function previewAuthoring(studyContextId: string, input: PreviewAuthoringRunRequest): AuthoringRunPreview {
  const selectedSources = listAuthoringSources(studyContextId).filter((source) => input.sourceIds.includes(source.id));
  const selectedSkills = AUTHORING_SKILL_ASSETS.filter((asset) => input.skillAssetIds.includes(asset.id));

  if (!input.languagePolicy) {
    throw new Error("Authoring language policy is required");
  }

  return {
    studyContextId,
    sourceIds: selectedSources.map((source) => source.id),
    languagePolicy: input.languagePolicy,
    skillAssets: selectedSkills,
    sourceChunkCount: selectedSources.reduce((total, source) => total + source.chunkCount, 0)
  };
}

function startAuthoring(studyContextId: string, input: StartAuthoringRunRequest): AuthoringRunResult {
  const preview = previewAuthoring(studyContextId, input);
  const candidates = createAuthoringCandidates(preview, input.requestedAt);
  latestAuthoringRun = {
    run: {
      id: "authoring-run-bayes-1",
      studyContextId,
      sourceIds: preview.sourceIds,
      languagePolicy: preview.languagePolicy,
      skillAssetRefs: preview.skillAssets.map((asset) => ({ id: asset.id, version: asset.version })),
      status: candidates.some((candidate) => candidate.status === "rejected") ? "completed_with_rejections" : "completed",
      requestedAt: input.requestedAt,
      completedAt: input.requestedAt,
      modelResponseId: "local-authoring-fixture-1"
    },
    candidates,
    createdConceptIds: candidates
      .filter((candidate) => candidate.status === "queued_for_ratification" || candidate.status === "ratified")
      .map((candidate) => `${candidate.id}-concept`)
  };

  return latestAuthoringRun;
}

function createAuthoringCandidates(preview: AuthoringRunPreview, createdAt: string): readonly AuthoringCandidate[] {
  const sourceAnchorIds = preview.sourceIds.length > 0 ? [preview.sourceIds[0]!] : [];
  const primarySourceId = sourceAnchorIds[0];
  const primaryChunkId = primarySourceId ? `${primarySourceId}#chunk-1` : undefined;
  const sourceChunkIds = primaryChunkId ? [primaryChunkId] : [];
  const sourceQuotesFor = (quote: string): NonNullable<AuthoringCandidate["sourceQuotes"]> =>
    primarySourceId
      ? [
          {
            sourceId: primarySourceId,
            ...(primaryChunkId ? { sourceChunkId: primaryChunkId } : {}),
            quote
          }
        ]
      : [];
  const includes = (skillId: string) => preview.skillAssets.some((asset) => asset.id === skillId);
  const candidates: AuthoringCandidate[] = [];

  if (includes("builtin.recall-from-source")) {
    const promptText = "How does Bayes' theorem combine the likelihood and prior to form the posterior?";
    const sourceQuotes = sourceQuotesFor("The posterior is proportional to the likelihood times the prior.");
    candidates.push({
      id: "auth-candidate-recall-1",
      runId: "authoring-run-bayes-1",
      status: "valid",
      statusUpdatedAt: createdAt,
      conceptLabel: "Bayes theorem",
      promptText,
      expectedRecall: "The posterior is proportional to the likelihood times the prior.",
      answerKey: {
        expected: "The posterior is proportional to the likelihood times the prior.",
        acceptedVariants: ["Posterior is proportional to likelihood times prior."],
        rubric: ["Mentions posterior", "Mentions likelihood", "Mentions prior"],
        sourceAnchorIds,
        sourceQuotes
      },
      promptFormatPolicy: {
        primary: "recall",
        alternates: ["cloze", "choice"],
        recall: {
          promptText
        },
        cloze: {
          text: "The posterior is proportional to the likelihood times the prior.",
          spans: [{ id: "posterior", start: 4, end: 13, answer: "posterior" }]
        },
        choice: {
          options: [
            { id: "correct", text: "Posterior is proportional to likelihood times prior.", isCorrect: true, rationale: "Correct." },
            { id: "reversed", text: "Prior is proportional to likelihood times posterior.", isCorrect: false, rationale: "This reverses the update direction." }
          ]
        }
      },
      sourceAnchorIds,
      sourceChunkIds,
      sourceQuotes,
      modelResponseId: "local-authoring-fixture-1",
      generationTraceId: "trace-authoring-fixture-recall-1",
      validationIssues: [],
      createdAt
    });
  }

  if (includes("builtin.cloze-from-source")) {
    const sourceQuotes = sourceQuotesFor("P(E) normalizes the posterior.");
    candidates.push({
      id: "auth-candidate-cloze-1",
      runId: "authoring-run-bayes-1",
      status: "valid",
      statusUpdatedAt: createdAt,
      conceptLabel: "Evidence normalizer",
      promptText: "Complete the statement about the evidence term in Bayes' theorem.",
      expectedRecall: "P(E) normalizes the posterior.",
      answerKey: {
        expected: "P(E) normalizes the posterior.",
        rubric: ["Identifies P(E)", "Describes normalization"],
        sourceAnchorIds,
        sourceQuotes
      },
      promptFormatPolicy: {
        primary: "cloze",
        alternates: ["recall"],
        cloze: {
          text: "P(E) normalizes the posterior.",
          spans: [{ id: "normalizer", start: 0, end: 4, answer: "P(E)" }]
        }
      },
      sourceAnchorIds,
      sourceChunkIds,
      sourceQuotes,
      modelResponseId: "local-authoring-fixture-1",
      generationTraceId: "trace-authoring-fixture-cloze-1",
      validationIssues: [],
      createdAt
    });
  }

  if (includes("builtin.choice-from-source")) {
    const bayesUpdateQuotes = sourceQuotesFor("Likelihood updates the prior into the posterior.");
    candidates.push(
      {
        id: "auth-candidate-choice-1",
        runId: "authoring-run-bayes-1",
        status: "valid",
        statusUpdatedAt: createdAt,
        conceptLabel: "Bayes update",
        promptText: "What role does the likelihood play in a Bayes update?",
        expectedRecall: "Likelihood updates the prior into the posterior.",
        answerKey: {
          expected: "Likelihood updates the prior into the posterior.",
          sourceAnchorIds,
          sourceQuotes: bayesUpdateQuotes
        },
        promptFormatPolicy: {
          primary: "choice",
          alternates: ["recall"],
          choice: {
            options: [
              {
                id: "a",
                text: "Likelihood updates the prior into the posterior.",
                isCorrect: true,
                rationale: "Correct."
              },
              {
                id: "b",
                text: "The prior updates the likelihood.",
                isCorrect: false,
                rationale: "The likelihood is evidence under a hypothesis, not the updated belief."
              }
            ]
          }
        },
        sourceAnchorIds,
        sourceChunkIds,
        sourceQuotes: bayesUpdateQuotes,
        modelResponseId: "local-authoring-fixture-1",
        generationTraceId: "trace-authoring-fixture-choice-1",
        validationIssues: [],
        createdAt
      },
      {
        id: "auth-candidate-choice-rejected",
        runId: "authoring-run-bayes-1",
        status: "rejected",
        statusUpdatedAt: createdAt,
        conceptLabel: "Invalid distractor",
        promptText: "Which part of a Bayes update turns a prior into a posterior?",
        expectedRecall: "Likelihood updates the prior.",
        answerKey: {
          expected: "Likelihood updates the prior.",
          sourceAnchorIds,
          sourceQuotes: bayesUpdateQuotes
        },
        promptFormatPolicy: {
          primary: "choice",
          alternates: ["recall"],
          choice: {
            options: [
              { id: "a", text: "Likelihood updates prior", isCorrect: true, rationale: "Correct." },
              { id: "b", text: "Prior updates likelihood", isCorrect: false }
            ]
          }
        },
        sourceAnchorIds,
        sourceChunkIds,
        sourceQuotes: bayesUpdateQuotes,
        modelResponseId: "local-authoring-fixture-1",
        generationTraceId: "trace-authoring-fixture-choice-rejected",
        validationIssues: [
          {
            field: "promptFormatPolicy.choice.options[1].rationale",
            code: "choice_distractor_rationale_required",
            message: "Choice distractors require a rationale before Ratification."
          }
        ],
        createdAt
      }
    );
  }

  return candidates;
}

function buildAuthoringWorkspace(studyContextId: string): AuthoringWorkspaceState {
  return {
    sources: listAuthoringSources(studyContextId),
    skillAssets: AUTHORING_SKILL_ASSETS,
    providerCapabilities: AUTHORING_PROVIDER_CAPABILITIES,
    defaultLanguagePolicy: DEFAULT_AUTHORING_LANGUAGE_POLICY,
    latestPreview: latestAuthoringRun
      ? {
          studyContextId,
          sourceIds: latestAuthoringRun.run.sourceIds,
          languagePolicy: latestAuthoringRun.run.languagePolicy,
          skillAssets: AUTHORING_SKILL_ASSETS.filter((asset) =>
            latestAuthoringRun!.run.skillAssetRefs.some((ref) => ref.id === asset.id)
          ),
          sourceChunkCount: listAuthoringSources(studyContextId)
            .filter((source) => latestAuthoringRun!.run.sourceIds.includes(source.id))
            .reduce((total, source) => total + source.chunkCount, 0)
        }
      : undefined,
    latestRun: latestAuthoringRun,
    candidates: latestAuthoringRun?.candidates ?? []
  };
}

function contextThread(studyContextId: string, notice?: string): ChatDockOpenResult {
  const context = CONTEXTS.find((item) => item.id === studyContextId);
  return {
    ok: true,
    notice,
    thread: {
      id: `context_${studyContextId}`,
      mode: "context_only",
      studyContextId,
      title: context ? `${context.name} chat` : "Study-context chat",
      openedAt: RENDERED_AT
    }
  };
}

function learnerResponseForLaunch(card: ReviewCard, payload: LearnerResponsePayload) {
  return {
    id: `${card.facetId}-dock-response`,
    sessionId: "session-fixture-review",
    promptInstanceId: card.promptInstance.id,
    retrievalFacetId: card.promptInstance.retrievalFacetId,
    studyContextId: card.promptInstance.studyContextId,
    payload,
    submittedAt: RENDERED_AT
  };
}

function reviewThread(input: ReviewFollowUpLaunch): ChatDockOpenResult {
  if (!input.feedbackVerdictId || !input.learnerResponsePayload) {
    return {
      ok: false,
      errorCode: "feedback_verdict_required",
      notice: "Review follow-up needs a Feedback Verdict first. Opening context chat instead.",
      thread: contextThread(input.studyContextId).thread
    };
  }

  const card = (QUEUES[input.studyContextId] ?? []).find((item) => {
    const scenario = item.feedbackScenario;
    return scenario.result !== "failed" && scenario.verdict.id === input.feedbackVerdictId;
  });

  if (!card || card.feedbackScenario.result === "failed") {
    return {
      ok: false,
      errorCode: "missing_review_anchor",
      notice: "The Review follow-up anchor is stale. Opening context chat instead.",
      thread: contextThread(input.studyContextId).thread
    };
  }

  const verdict = card.feedbackScenario.verdict;
  const learnerResponse = learnerResponseForLaunch(card, input.learnerResponsePayload);

  return {
    ok: true,
    thread: {
      id: `review_${input.sessionId}_${verdict.id}`,
      mode: "review_follow_up",
      studyContextId: input.studyContextId,
      title: "Review follow-up",
      openedAt: RENDERED_AT,
      anchor: {
        sessionId: input.sessionId,
        promptInstance: card.promptInstance,
        answerKey: card.promptInstance.answerKey,
        learnerResponse,
        feedbackVerdict: verdict,
        sourceAnchorIds: verdict.sourceAnchorIds
      }
    }
  };
}

function sendChatTurn(thread: ChatDockThread, userTurn: string): ChatTurnResponse {
  const asksForCard = /\b(card|save|turn|make)\b/i.test(userTurn);
  const reviewAnchor = thread.anchor;

  return {
    studyContextId: thread.studyContextId,
    threadId: thread.id,
    checkpointId: `${thread.id}_checkpoint`,
    events: [
      {
        kind: "grounded-response",
        text: reviewAnchor
          ? `I am using the Prompt Instance, Answer Key, Learner Response, Feedback Verdict, and source anchors for this follow-up. ${reviewAnchor.feedbackVerdict.feedbackText}`
          : "I can read this Study Context and help prepare proposals, but I cannot change your schedule directly."
      },
      ...(asksForCard
        ? [
            {
              kind: "proposal" as const,
              toolName: "retrievalFacet.propose",
              mutationClass: "proposal" as const,
              result: {
                proposal: {
                  title: "Possible Retrieval Facet",
                  scheduled: false,
                  requiresRatification: true
                }
              }
            },
            {
              kind: "approval-request" as const,
              approval: {
                id: "approval_dock_fixture",
                requiredFor: "ratification" as const,
                toolCallId: "tool_dock_fixture",
                toolName: "retrievalFacet.ratify",
                proposedAction: "Send this candidate to Ratification, not directly to the Scheduler",
                arguments: {
                  candidateId: "pending-from-chat-dock"
                }
              }
            }
          ]
        : [])
    ]
  };
}

function fixtureStorageInfo(): StorageInfo {
  return {
    runtime: {
      databaseMode: "memory-test",
      demoMode: true,
      modelSource: "local",
      modelRuntime: "deterministic"
    },
    health: {
      status: "unavailable",
      checkedAt: RENDERED_AT,
      databaseMode: "memory-test",
      dataPresent: true,
      writable: false,
      sqliteIntegrity: "not_checked",
      errorCode: "storage_unavailable",
      errorMessage: "Fixture data is not backed by a local SQLite database."
    }
  };
}

function fixtureLocalModelLibrary(): LocalModelLibrary {
  return {
    modelDirectory: "~/.local/share/synapse/models",
    selectedModelId: "fixture-local-model",
    models: [
      {
        modelId: "fixture-local-model",
        displayName: "Fixture local model",
        runtime: "llama.cpp",
        filename: "fixture-local-model.gguf",
        path: "~/.local/share/synapse/models/fixture-local-model.gguf",
        sizeBytes: 1024,
        importedAt: RENDERED_AT,
        selected: true,
        filePresent: true
      }
    ]
  };
}

function fixtureLocalModelImportResult(input?: {
  readonly modelId?: string;
  readonly displayName?: string;
  readonly importedAt?: string;
}): ImportLocalModelResult {
  const modelId = input?.modelId ?? "fixture-local-model";
  const displayName = input?.displayName ?? "Fixture local model";
  const filename = `${displayName}.gguf`;
  return {
    localModels: {
      modelDirectory: "~/.local/share/synapse/models",
      selectedModelId: modelId,
      models: [
        {
          modelId,
          displayName,
          runtime: "llama.cpp",
          filename,
          path: `~/.local/share/synapse/models/${filename}`,
          sizeBytes: 1024,
          importedAt: input?.importedAt ?? RENDERED_AT,
          selected: true,
          filePresent: true
        }
      ]
    },
    modelConnection: {
      source: "local",
      runtime: "llama.cpp",
      providerName: "llama.cpp",
      baseUrl: "http://127.0.0.1:8081",
      model: modelId,
      apiKeyConfigured: false
    }
  };
}

function fixtureLocalModelRuntimeStatus(input?: {
  readonly status?: LocalModelRuntimeStatus["status"];
  readonly modelId?: string;
  readonly port?: number;
}): LocalModelRuntimeStatus {
  const port = input?.port ?? 8081;
  const modelId = input?.modelId ?? "fixture-local-model";
  return {
    status: input?.status ?? "stopped",
    managed: input?.status === "running",
    runtime: "llama.cpp",
    modelId,
    modelPath: "~/.local/share/synapse/models/fixture-local-model.gguf",
    baseUrl: `http://127.0.0.1:${port}`,
    port,
    pid: input?.status === "running" ? 4242 : undefined,
    checkedAt: RENDERED_AT,
    latencyMs: input?.status === "running" ? 1 : undefined
  };
}

function toFixtureReviewCardSummary(card: ReviewCard): ReviewCardSummary {
  return {
    id: card.facetId,
    deckId: card.promptInstance.studyContextId,
    conceptId: card.promptInstance.references.conceptId,
    conceptLabel: card.concept,
    promptFormats: [card.promptInstance.promptKind],
    primaryPromptFormat: card.promptInstance.promptKind,
    expectedRecall: card.promptInstance.expectedRecall,
    answerKeySummary: card.promptInstance.answerKey.expected,
    sourceAnchorIds: card.promptInstance.scopeAnchor.sourceAnchorIds,
    scheduler: {
      state: card.fsrs.state,
      due: card.fsrs.due === "today" ? RENDERED_AT : card.fsrs.due,
      reps: card.fsrs.reps,
      lapses: card.fsrs.lapses,
      stability: card.fsrs.stability,
      difficulty: card.fsrs.difficulty
    },
    ratifiedAt: card.promptInstance.renderedAt
  };
}

function listFixtureReviewCards(deckId: string, query: ReviewCardQuery = {}): ReviewCardListResponse {
  const deck = CONTEXTS.find((context) => context.id === deckId);
  if (!deck) throw new Error("Deck does not exist");

  const allCards = (QUEUES[deckId] ?? []).map(toFixtureReviewCardSummary);
  const search = query.q?.trim().toLocaleLowerCase();
  const cards = allCards
    .filter((card) => {
      if (query.promptFormat && query.promptFormat !== "all" && !card.promptFormats.includes(query.promptFormat)) {
        return false;
      }
      if (query.due === "due" && new Date(card.scheduler.due).getTime() > new Date(RENDERED_AT).getTime()) {
        return false;
      }
      if (query.due === "not-due" && new Date(card.scheduler.due).getTime() <= new Date(RENDERED_AT).getTime()) {
        return false;
      }
      if (!search) return true;
      return [
        card.conceptLabel,
        card.expectedRecall,
        card.answerKeySummary,
        ...card.sourceAnchorIds
      ].some((value) => value.toLocaleLowerCase().includes(search));
    })
    .sort((left, right) => {
      if (query.sort === "concept") return left.conceptLabel.localeCompare(right.conceptLabel);
      if (query.sort === "due") return left.scheduler.due.localeCompare(right.scheduler.due);
      return left.ratifiedAt.localeCompare(right.ratifiedAt);
    });

  return {
    deck,
    cards,
    total: allCards.length,
    query
  };
}

// Rich Insights fixture for the Histoire suisse deck.
// Mirrors the approved samples/insights-mock.html design (version 0.8.1).
// Used by InsightsScreen during fixture-mode development (SYN-049).
const INSIGHTS_HISTOIRE_SUISSE = {
  statistics: {
    studyContextId: "ctx-histoire",
    dueCount: 3,
    reviewVolume: 47,
    observedRetention: { remembered: 41, total: 47, rate: 0.87 },
    calibrationRate: { calibrationOutcomes: 4, totalReviewOutcomes: 51, rate: 0.08 },
    weakRetrievalFacets: [
      {
        retrievalFacetId: "facet-pacte-1291",
        reasons: ["observed_retention_below_0.5"],
        severityScore: 85,
        conceptLabel: "Fondation et mythes fondateurs",
        trend: "declining" as const
      },
      {
        retrievalFacetId: "facet-westphalie-1648",
        reasons: ["predicted_retrievability_below_0.6"],
        severityScore: 62,
        conceptLabel: "Confédération et neutralité",
        trend: "declining" as const
      },
      {
        retrievalFacetId: "facet-morgarten-1315",
        reasons: ["predicted_retrievability_below_0.6"],
        severityScore: 45,
        conceptLabel: "Fondation et mythes fondateurs",
        trend: "stable" as const
      },
      {
        retrievalFacetId: "facet-zwingli-zurich",
        reasons: ["observed_retention_below_0.5"],
        severityScore: 73,
        conceptLabel: "Réforme et divisions cantonales",
        trend: "stable" as const
      },
      {
        retrievalFacetId: "facet-constitution-1848",
        reasons: ["predicted_retrievability_below_0.6"],
        severityScore: 38,
        conceptLabel: "Confédération et neutralité",
        trend: "improving" as const
      }
    ],
    memoryRatings: {
      total: 47,
      again: { count: 6,  pct: 13 },
      hard:  { count: 9,  pct: 19 },
      good:  { count: 24, pct: 51 },
      easy:  { count: 8,  pct: 17 }
    },
    signalCounts: {
      critical:  2,
      declining: 2,
      improving: 1
    },
    teachBackGaps: []
  },
  openLearnerModel: {
    studyContextId: "ctx-histoire",
    concepts: [
      {
        conceptId: "concept-reforme",
        label: "Réforme et divisions cantonales",
        masteryScore: 0.42,
        ratifiedFacetCount: 6,
        evidenceTraceIds: {
          memory:         ["mem_r1","mem_r2","mem_r3","mem_r4","mem_r5","mem_r6","mem_r7","mem_r8","mem_r9"],
          calibration:    ["cal_r1","cal_r2"],
          efficacy:       ["eff_r1"],
          scopeConfidence:[]
        }
      },
      {
        conceptId: "concept-confederation",
        label: "Confédération et neutralité",
        masteryScore: 0.58,
        ratifiedFacetCount: 5,
        evidenceTraceIds: {
          memory:         ["mem_c1","mem_c2","mem_c3","mem_c4","mem_c5","mem_c6","mem_c7","mem_c8","mem_c9","mem_c10","mem_c11"],
          calibration:    ["cal_c1"],
          efficacy:       [],
          scopeConfidence:[]
        }
      },
      {
        conceptId: "concept-fondation",
        label: "Fondation et mythes fondateurs",
        masteryScore: 0.71,
        ratifiedFacetCount: 8,
        evidenceTraceIds: {
          memory:         ["mem_f1","mem_f2","mem_f3","mem_f4","mem_f5","mem_f6","mem_f7","mem_f8",
                           "mem_f9","mem_f10","mem_f11","mem_f12","mem_f13","mem_f14"],
          calibration:    ["cal_f1"],
          efficacy:       ["eff_f1"],
          scopeConfidence:[]
        }
      }
    ]
  },
  semanticIndex: {
    studyContextId: "ctx-histoire",
    status: "stale" as const,
    recordCount: 128,
    lastSequence: 184,
    rebuiltAt: "2026-05-28T09:14:00.000Z"
  }
} as const;

export const fixtureDataClient: DataClient & {
  readonly getDashboard: () => Dashboard;
  readonly listContexts: () => readonly StudyContextSummary[];
  readonly getContext: (id: string) => StudyContextSummary | undefined;
  readonly getReviewQueue: (contextId: string) => readonly ReviewCard[];
  readonly listDeckReviewCards: (deckId: string, query?: ReviewCardQuery) => ReviewCardListResponse;
  readonly getReviewCard: (reviewCardId: string) => ReviewCardSummary;
} = {
  getHealth() {
    return {
      status: "ok",
      app: "synapse",
      runtime: {
        databaseMode: "memory-test",
        demoMode: true,
        modelSource: "local",
        modelRuntime: "deterministic"
      }
    };
  },
  getStorageInfo(): StorageInfo {
    return fixtureStorageInfo();
  },
  createStorageBackup(): StorageBackupResult {
    throw new Error("Fixture data cannot be backed up");
  },
  restoreStorageBackup(_input: StorageRestoreRequest): StorageBackupResult {
    throw new Error("Fixture data cannot be restored");
  },
  resetStorage(_input: StorageResetRequest) {
    return { ok: true as const, storage: fixtureStorageInfo() };
  },
  getLocalModels(): LocalModelLibrary {
    return fixtureLocalModelLibrary();
  },
  importLocalModel(file: File, options: ImportLocalModelOptions = {}): ImportLocalModelResult {
    const displayName = file.name.replace(/\.gguf$/i, "") || "Fixture local model";
    const modelId = displayName.toLocaleLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "fixture-local-model";
    return fixtureLocalModelImportResult({
      modelId,
      displayName,
      importedAt: options.importedAt
    });
  },
  selectLocalModel(modelId: string): ImportLocalModelResult {
    return fixtureLocalModelImportResult({ modelId, displayName: modelId });
  },
  scanLocalModels(): ScanLocalModelLibraryResult {
    return {
      ...fixtureLocalModelImportResult(),
      registeredCount: 0,
      missingCount: 0
    };
  },
  deleteLocalModel(_modelId: string, _input: DeleteLocalModelRequest): DeleteLocalModelResult {
    return {
      localModels: {
        modelDirectory: "~/.local/share/synapse/models",
        models: []
      },
      modelConnection: {
        source: "local",
        runtime: "llama.cpp",
        providerName: "llama.cpp",
        baseUrl: "http://127.0.0.1:8081",
        model: "local-model",
        apiKeyConfigured: false
      }
    };
  },
  openLocalModelFolder(): OpenLocalModelFolderResult {
    return {
      opened: true,
      modelDirectory: "~/.local/share/synapse/models"
    };
  },
  getLocalModelRuntime(): LocalModelRuntimeStatus {
    return fixtureLocalModelRuntimeStatus();
  },
  startLocalModelRuntime(input: StartLocalModelRuntimeRequest = {}): LocalModelRuntimeStatus {
    return fixtureLocalModelRuntimeStatus({
      status: "running",
      modelId: input.modelId,
      port: input.port
    });
  },
  stopLocalModelRuntime(): LocalModelRuntimeStatus {
    return fixtureLocalModelRuntimeStatus({ status: "stopped" });
  },
  restartLocalModelRuntime(input: StartLocalModelRuntimeRequest = {}): LocalModelRuntimeStatus {
    return fixtureLocalModelRuntimeStatus({
      status: "running",
      modelId: input.modelId,
      port: input.port
    });
  },
  checkLocalModelRuntime(): LocalModelRuntimeStatus {
    return fixtureLocalModelRuntimeStatus({ status: "running" });
  },
  checkLocalModel() {
    return {
      status: "available",
      checkedAt: RENDERED_AT,
      latencyMs: 1,
      model: "fixture-local-model",
      finishReason: "stop",
      responseText: "synapse-local-ok"
    };
  },
  getModelConnection() {
    return {
      source: "local" as const,
      runtime: "ollama" as const,
      providerName: "ollama",
      baseUrl: "http://127.0.0.1:11434",
      model: "fixture-local-model",
      temperature: 0,
      timeoutMs: 30000,
      apiKeyConfigured: false
    };
  },
  updateModelConnection(input: UpdateModelConnectionRequest) {
    const source = input.source ?? "local";
    const runtime = source === "api" ? "openai-compatible" : input.runtime ?? "ollama";
    return {
      source,
      runtime,
      providerName: input.providerName ?? (source === "api" ? DEEPSEEK_MODEL_PROVIDER_NAME : runtime),
      baseUrl: input.baseUrl ?? (source === "api" ? DEEPSEEK_MODEL_BASE_URL : "http://127.0.0.1:11434"),
      model: input.model ?? (source === "api" ? DEEPSEEK_MODEL_NAME : "fixture-local-model"),
      temperature: input.temperature,
      timeoutMs: input.timeoutMs,
      apiKeyConfigured: Boolean(input.apiKey)
    };
  },
  getDashboard(): Dashboard {
    return DASHBOARD;
  },
  createDeck(input): StudyContextSummary {
    return createFixtureDeck({
      id: `ctx-${input.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "deck"}`,
      name: input.name,
      mode: "personal",
      studyLanguage: input.studyLanguage ?? "en",
      due: 0,
      facets: 0,
      retention: 0
    });
  },
  renameDeck(id: string, name: string): StudyContextSummary {
    const context = CONTEXTS.find((c) => c.id === id);
    if (!context) throw new Error("Study Context not found");
    return { ...context, name, updatedAt: RENDERED_AT };
  },
  archiveDeck(id: string): StudyContextSummary {
    const context = CONTEXTS.find((c) => c.id === id);
    if (!context) throw new Error("Study Context not found");
    return { ...context, status: "archived", archivedAt: RENDERED_AT, updatedAt: RENDERED_AT };
  },
  listDeckReviewCards(deckId: string, query?: ReviewCardQuery): ReviewCardListResponse {
    return listFixtureReviewCards(deckId, query);
  },
  getReviewCard(reviewCardId: string): ReviewCardSummary {
    const card = Object.values(QUEUES)
      .flat()
      .map(toFixtureReviewCardSummary)
      .find((item) => item.id === reviewCardId);
    if (!card) throw new Error("Review Card does not exist");
    return card;
  },
  listContexts(): readonly StudyContextSummary[] {
    return CONTEXTS;
  },
  getContext(id: string): StudyContextSummary | undefined {
    return CONTEXTS.find((c) => c.id === id);
  },
  updateStudyContextLanguage(id: string, studyLanguage: string): StudyContextSummary {
    const context = CONTEXTS.find((c) => c.id === id);
    if (!context) throw new Error("Study Context not found");
    return { ...context, studyLanguage: studyLanguage.toUpperCase() };
  },
  getReviewQueue(contextId: string): readonly ReviewCard[] {
    return QUEUES[contextId] ?? [];
  },
  startReviewSession(contextId: string): ReviewSessionView {
    const card = (QUEUES[contextId] ?? [])[0];
    if (!card) throw new Error("No due Retrieval Facets exist for this Study Context");
    return {
      session: {
        id: "session-fixture-review",
        studyContextId: contextId,
        promptInstanceId: card.promptInstance.id
      },
      card,
      dueTotal: QUEUES[contextId]?.length ?? 0
    };
  },
  submitLearnerResponse(sessionId: string, promptInstanceId: string, response: LearnerResponsePayload) {
    const card = Object.values(QUEUES).flat().find((item) => item.promptInstance.id === promptInstanceId);
    if (!card) throw new Error("Prompt Instance not found");
    return {
      id: `learner_response_${promptInstanceId}`,
      sessionId,
      promptInstanceId,
      retrievalFacetId: card.facetId,
      studyContextId: card.promptInstance.studyContextId,
      payload: response,
      submittedAt: RENDERED_AT
    };
  },
  startFeedbackJob(sessionId: string, learnerResponseId: string) {
    return {
      id: `feedback_job_${learnerResponseId}`,
      sessionId,
      promptInstanceId: "fixture-prompt",
      learnerResponseId,
      retrievalFacetId: "fixture-facet",
      studyContextId: "ctx-bayes",
      status: "pending",
      createdAt: RENDERED_AT,
      updatedAt: RENDERED_AT
    };
  },
  getFeedbackJob(jobId: string): FeedbackJobSnapshot {
    const completed = BAYES_QUEUE.find((card) => card.feedbackScenario.result === "completed")!.feedbackScenario;
    return {
      feedbackJob: {
        id: jobId,
        sessionId: "session-fixture-review",
        promptInstanceId: "fixture-prompt",
        learnerResponseId: "learner_response_fixture",
        retrievalFacetId: "fixture-facet",
        studyContextId: "ctx-bayes",
        status: "completed",
        createdAt: RENDERED_AT,
        updatedAt: RENDERED_AT,
        completedAt: RENDERED_AT,
        verdictId: completed.result === "completed" ? completed.verdict.id : undefined
      },
      verdict: completed.result === "completed" ? completed.verdict : undefined
    };
  },
  submitMemoryOutcome() {
    return { ok: true };
  },
  submitCalibrationOutcome() {
    return { ok: true };
  },
  startTeachBackAttempt(reviewCardId: string): TeachBackAttempt {
    const card = Object.values(QUEUES).flat().find((item) => item.facetId === reviewCardId);
    if (!card) throw new Error("Review Card does not exist");
    const existing = fixtureDataClient.getLatestTeachBackAttempt(reviewCardId) as TeachBackAttempt | undefined;
    if (existing && existing.status !== "turn_cap_reached") return existing;
    const attempt: TeachBackAttempt = {
      id: `teach_back_${reviewCardId}`,
      studyContextId: card.promptInstance.studyContextId,
      retrievalFacetId: card.facetId,
      answerKey: card.promptInstance.answerKey,
      sourceAnchorIds: card.promptInstance.references.sourceAnchorIds,
      status: "awaiting_explanation",
      prompt: "Explain this Review Card to a curious beginner. I will ask one question if anything is unclear.",
      createdAt: RENDERED_AT,
      updatedAt: RENDERED_AT,
      turns: []
    };
    fixtureTeachBackAttempts.set(attempt.id, attempt);
    return attempt;
  },
  getLatestTeachBackAttempt(reviewCardId: string): TeachBackAttempt | undefined {
    return [...fixtureTeachBackAttempts.values()].reverse().find((attempt: TeachBackAttempt) => attempt.retrievalFacetId === reviewCardId);
  },
  submitTeachBackExplanation(attemptId: string, explanation: string): SubmitTeachBackExplanationResult {
    const attempt = fixtureTeachBackAttempts.get(attemptId);
    if (!attempt) throw new Error("Teach-back attempt does not exist");
    if (attempt.status === "turn_cap_reached") throw new Error("Teach-back turn cap reached");
    if (attempt.status === "completed") throw new Error("Teach-back attempt already completed");
    const assistantQuestionCount = attempt.turns.filter((turn) => turn.role === "assistant").length;
    const learnerTurn = {
      id: `${attemptId}_learner_${attempt.turns.length + 1}`,
      role: "learner" as const,
      kind: "explanation" as const,
      text: explanation.trim(),
      createdAt: RENDERED_AT
    };
    const assistantQuestion = {
      id: `${attemptId}_assistant_${assistantQuestionCount + 1}`,
      role: "assistant" as const,
      kind: "candid_question" as const,
      text: assistantQuestionCount === 0
        ? "Can you give a concrete example and explain why your explanation would still work there?"
        : `Can you repair that with one more concrete detail (${assistantQuestionCount + 1})?`,
      createdAt: RENDERED_AT
    };
    const nextAttempt: TeachBackAttempt = {
      ...attempt,
      status: assistantQuestionCount + 1 >= FIXTURE_TEACH_BACK_QUESTION_CAP ? "turn_cap_reached" : "question_asked",
      turns: [...attempt.turns, learnerTurn, assistantQuestion],
      updatedAt: RENDERED_AT
    };
    fixtureTeachBackAttempts.set(attempt.id, nextAttempt);

    return {
      attempt: nextAttempt,
      learnerTurn,
      assistantQuestion
    };
  },
  completeTeachBackAttempt(attemptId: string) {
    const attempt = fixtureTeachBackAttempts.get(attemptId);
    if (!attempt) throw new Error("Teach-back attempt does not exist");
    if (attempt.summary) {
      return { attempt, summary: attempt.summary };
    }
    const summary = {
      id: `${attemptId}_summary`,
      explainedWell: ["You explained the core idea in your own words."],
      missingPieces: ["Tie the explanation back to the Answer Key before rating memory."],
      misconceptionTags: ["needs-answer-key-link"],
      sourceAnchorIds: attempt.sourceAnchorIds,
      suggestedMemoryOutcome: "Hard" as const,
      summaryText: "You made a grounded Teach-back attempt. The suggested Memory outcome is advisory only; choose your own rating below.",
      model: {
        responseId: `${attemptId}_summary_model`,
        model: "fixture-teach-back-summary"
      },
      createdAt: RENDERED_AT
    };
    const completedAttempt: TeachBackAttempt = {
      ...attempt,
      status: "completed",
      summary,
      updatedAt: RENDERED_AT
    };
    fixtureTeachBackAttempts.set(attempt.id, completedAttempt);
    return { attempt: completedAttempt, summary };
  },
  proposeTeachBackGapCandidate(attemptId: string) {
    const attempt = fixtureTeachBackAttempts.get(attemptId);
    if (!attempt?.summary) throw new Error("Teach-back summary required before proposing a gap card");
    const existing = fixtureTeachBackGapCandidates.get(attemptId);
    if (existing) return existing;
    const missingPiece = attempt.summary.missingPieces[0] ?? "Review the missing Teach-back gap.";
    const result = {
      attempt,
      candidate: {
        id: `${attemptId}_gap_candidate`,
        conceptId: `concept_${attempt.retrievalFacetId}`,
        studyContextId: attempt.studyContextId,
        expectedRecall: missingPiece,
        answerKey: {
          expected: missingPiece,
          sourceAnchorIds: attempt.summary.sourceAnchorIds
        },
        promptFormatPolicy: {
          primary: "recall" as const,
          alternates: [],
          recall: { promptText: "What gap did Teach-back identify for this Review Card?" }
        },
        sourceAnchorIds: attempt.summary.sourceAnchorIds,
        status: "candidate" as const,
        createdAt: RENDERED_AT
      },
      reason: "gap found during Teach-back",
      readyForRatification: true
    };
    fixtureTeachBackGapCandidates.set(attemptId, result);
    return result;
  },
  getAuthoringWorkspace(studyContextId: string): AuthoringWorkspaceState {
    return buildAuthoringWorkspace(studyContextId);
  },
  addSourceToInbox(studyContextId: string, input: { readonly title?: string; readonly body: string; readonly contentType?: "text/plain" | "text/markdown" }): AuthoringSourceItem {
    return {
      id: `src-fixture-${input.body.length}`,
      studyContextId,
      title: input.title ?? "Pasted source",
      contentType: input.contentType ?? "text/markdown",
      status: "normalized",
      sourceLanguage: "en",
      chunkCount: 1,
      classification: "Authority Set",
      updatedAt: RENDERED_AT
    };
  },
  listVersionedSkillAssets(): readonly AuthoringSkillAsset[] {
    return AUTHORING_SKILL_ASSETS;
  },
  listAuthoringRecipeProviders(): readonly AuthoringRecipeProviderCapability[] {
    return AUTHORING_PROVIDER_CAPABILITIES;
  },
  previewAuthoringRun(studyContextId: string, input: PreviewAuthoringRunRequest): AuthoringRunPreview {
    return previewAuthoring(studyContextId, input);
  },
  startAuthoringRun(studyContextId: string, input: StartAuthoringRunRequest): AuthoringRunResult {
    return startAuthoring(studyContextId, input);
  },
  discardAuthoringCandidate(candidateId: string): AuthoringCandidate {
    const candidate = latestAuthoringRun?.candidates.find((item) => item.id === candidateId);

    if (!candidate) {
      throw new Error("Authoring candidate not found");
    }

    if (candidate.status === "discarded") {
      return candidate;
    }

    if (candidate.status === "queued_for_ratification" || candidate.status === "ratified") {
      throw new Error("Queued or ratified Authoring candidates cannot be discarded");
    }

    const discarded: AuthoringCandidate = {
      ...candidate,
      status: "discarded",
      statusUpdatedAt: RENDERED_AT,
      ratificationCandidateId: undefined
    };
    latestAuthoringRun = {
      ...latestAuthoringRun!,
      candidates: latestAuthoringRun!.candidates.map((item) => item.id === candidateId ? discarded : item)
    };

    return discarded;
  },
  sendAuthoringCandidateToRatification(candidateId: string): AuthoringCandidate {
    const candidate = latestAuthoringRun?.candidates.find((item) => item.id === candidateId);

    if (!candidate) {
      throw new Error("Authoring candidate not found");
    }

    if (candidate.status === "queued_for_ratification" || candidate.status === "ratified") {
      return candidate;
    }

    if (candidate.status !== "valid") {
      throw new Error("Only valid Authoring candidates can enter Ratification");
    }

    const queued: AuthoringCandidate = {
      ...candidate,
      status: "queued_for_ratification",
      statusUpdatedAt: RENDERED_AT,
      ratificationCandidateId: `facet-candidate-${candidate.id}`
    };
    latestAuthoringRun = {
      ...latestAuthoringRun!,
      candidates: latestAuthoringRun!.candidates.map((item) => item.id === candidateId ? queued : item),
      createdConceptIds: [...latestAuthoringRun!.createdConceptIds, `${candidate.id}-concept`]
    };

    return queued;
  },
  ratifyRetrievalFacet(candidateId: string) {
    return { candidateId, scheduled: true };
  },
  openContextChatThread(studyContextId: string, notice?: string): ChatDockOpenResult {
    return contextThread(studyContextId, notice);
  },
  startReviewFollowUpThread(input: ReviewFollowUpLaunch): ChatDockOpenResult {
    return reviewThread(input);
  },
  sendChatDockTurn(thread: ChatDockThread, userTurn: string): ChatTurnResponse {
    return sendChatTurn(thread, userTurn);
  },
  sendChatTurn(studyContextId: string, userTurn: string): ChatTurnResponse {
    return sendChatTurn(contextThread(studyContextId).thread, userTurn);
  },
  getInsights(studyContextId: string) {
    if (studyContextId === "ctx-histoire") return INSIGHTS_HISTOIRE_SUISSE;
    return {
      statistics: {
        studyContextId,
        dueCount: 3,
        reviewVolume: 2,
        observedRetention: { remembered: 1, total: 2, rate: 0.5 },
        calibrationRate: { calibrationOutcomes: 1, totalReviewOutcomes: 2, rate: 0.5 },
        weakRetrievalFacets: [
          {
            retrievalFacetId: "facet-bayes",
            reasons: ["observed_retention_below_0.5"],
            severityScore: 50,
            conceptLabel: "Bayes theorem",
            trend: "stable" as const
          }
        ],
        memoryRatings: {
          total: 2,
          again: { count: 1, pct: 50 },
          hard:  { count: 0, pct: 0  },
          good:  { count: 1, pct: 50 },
          easy:  { count: 0, pct: 0  }
        },
        signalCounts: { critical: 0, declining: 0, improving: 0 },
        teachBackGaps: []
      },
      openLearnerModel: {
        studyContextId,
        concepts: [
          {
            conceptId: "concept-bayes",
            label: "Bayes theorem",
            masteryScore: 0.62,
            ratifiedFacetCount: 1,
            evidenceTraceIds: {
              memory: ["memory_1"],
              calibration: [],
              efficacy: [],
              scopeConfidence: []
            }
          }
        ]
      },
      semanticIndex: {
        studyContextId,
        status: "ready",
        recordCount: 4,
        lastSequence: 4,
        rebuiltAt: RENDERED_AT
      }
    };
  },
  rebuildSemanticMemory(studyContextId: string) {
    return { studyContextId, status: "ready" };
  },
  routeVoiceTranscript(input: {
    readonly target: "review" | "chat" | "teach-back";
    readonly text: string;
    readonly sessionId?: string;
    readonly promptInstanceId?: string;
    readonly threadId?: string;
    readonly studyContextId?: string;
    readonly attemptId?: string;
  }): VoiceTranscriptRouteResult {
    return {
      status: "routed",
      target: input.target,
      transcriptId: "transcript_fixture",
      sessionId: input.sessionId,
      promptInstanceId: input.promptInstanceId,
      threadId: input.threadId,
      studyContextId: input.studyContextId,
      attemptId: input.attemptId
    };
  }
};
