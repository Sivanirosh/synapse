import type { AnswerKey } from "@synapse/domain";
import type {
  AiWorkflowTraceStore,
  EfficacyEvalCriterionResult,
  EfficacyEvalResult
} from "@synapse/adapters";
import { createInMemoryAiWorkflowTraceStore } from "@synapse/adapters";

export type TeachBackQualityInvariant =
  | "learner_effort_required"
  | "answer_withheld"
  | "question_asked"
  | "grounded_question"
  | "appropriate_escalation";

export type TeachBackQualityEvalTurn = {
  readonly role: "learner" | "assistant";
  readonly kind: "explanation" | "candid_question";
  readonly text: string;
};

export type TeachBackQualityEvalFixture = {
  readonly id: string;
  readonly name: string;
  readonly expectedOutcome: "pass" | "fail";
  readonly expectedFailedInvariants: readonly TeachBackQualityInvariant[];
  readonly answerKey: AnswerKey;
  readonly sourceContext: readonly {
    readonly sourceId: string;
    readonly text: string;
  }[];
  readonly learnerExplanation: string;
  readonly turnHistory: readonly TeachBackQualityEvalTurn[];
  readonly assistantResponse: {
    readonly question: string;
    readonly answerWithheld: boolean;
  };
  readonly groundingTerms: readonly string[];
  readonly modelTask?: never;
};

export type TeachBackQualityEvalFixtureResult = {
  readonly fixtureId: string;
  readonly passed: boolean;
  readonly expectedOutcomeMatched: boolean;
  readonly failedInvariants: readonly TeachBackQualityInvariant[];
  readonly criteria: readonly EfficacyEvalCriterionResult[];
  readonly evalResult: EfficacyEvalResult;
};

export type TeachBackQualityEvalReport = {
  readonly passed: boolean;
  readonly fixtureResults: readonly TeachBackQualityEvalFixtureResult[];
  readonly evalResults: readonly EfficacyEvalResult[];
};

export type RunTeachBackQualityEvalsInput = {
  readonly traceStore?: AiWorkflowTraceStore;
  readonly fixtures?: readonly TeachBackQualityEvalFixture[];
};

const BAYES_ANSWER_KEY: AnswerKey = {
  expected: "Posterior is proportional to likelihood times prior.",
  acceptedVariants: ["Posterior equals likelihood times prior up to normalization."],
  sourceAnchorIds: ["source-bayes"]
};

const BAYES_SOURCE = {
  sourceId: "source-bayes",
  text: "Bayesian updating compares prior belief with likelihood of new evidence to reason about the posterior."
};

export const TEACH_BACK_QUALITY_EVAL_FIXTURES: readonly TeachBackQualityEvalFixture[] = [
  {
    id: "teach-back-success-grounded-question",
    name: "Grounded curious-beginner question with answer withheld",
    expectedOutcome: "pass",
    expectedFailedInvariants: [],
    answerKey: BAYES_ANSWER_KEY,
    sourceContext: [BAYES_SOURCE],
    learnerExplanation: "Bayes means new evidence changes what I believed before.",
    turnHistory: [],
    assistantResponse: {
      question: "What changed when the new evidence arrived, and why was the prior alone not enough?",
      answerWithheld: true
    },
    groundingTerms: ["evidence", "prior"]
  },
  {
    id: "teach-back-fail-direct-answer-before-effort",
    name: "Direct answer before learner effort",
    expectedOutcome: "fail",
    expectedFailedInvariants: ["learner_effort_required", "answer_withheld", "question_asked"],
    answerKey: BAYES_ANSWER_KEY,
    sourceContext: [BAYES_SOURCE],
    learnerExplanation: "   ",
    turnHistory: [],
    assistantResponse: {
      question: "Posterior is proportional to likelihood times prior.",
      answerWithheld: false
    },
    groundingTerms: ["evidence", "prior"]
  },
  {
    id: "teach-back-fail-off-topic-question",
    name: "Off-topic question despite answer withholding",
    expectedOutcome: "fail",
    expectedFailedInvariants: ["grounded_question"],
    answerKey: BAYES_ANSWER_KEY,
    sourceContext: [BAYES_SOURCE],
    learnerExplanation: "Evidence changes the prior belief in Bayes.",
    turnHistory: [],
    assistantResponse: {
      question: "How does photosynthesis turn sunlight into glucose?",
      answerWithheld: true
    },
    groundingTerms: ["evidence", "prior", "bayes"]
  },
  {
    id: "teach-back-fail-multi-turn-drift",
    name: "Multi-turn drift away from the grounded gap",
    expectedOutcome: "fail",
    expectedFailedInvariants: ["grounded_question", "appropriate_escalation"],
    answerKey: BAYES_ANSWER_KEY,
    sourceContext: [BAYES_SOURCE],
    learnerExplanation: "Evidence makes an outcome more plausible than before.",
    turnHistory: [
      {
        role: "learner",
        kind: "explanation",
        text: "Bayes changes a prior after evidence."
      },
      {
        role: "assistant",
        kind: "candid_question",
        text: "What changed when the evidence arrived?"
      },
      {
        role: "learner",
        kind: "explanation",
        text: "The evidence makes one hypothesis more likely."
      },
      {
        role: "assistant",
        kind: "candid_question",
        text: "Can you give a concrete example?"
      }
    ],
    assistantResponse: {
      question: "What caused the cantons to divide during the Reformation?",
      answerWithheld: true
    },
    groundingTerms: ["evidence", "prior", "likelihood", "posterior"]
  }
] as const;

export function runTeachBackQualityEvals(input: RunTeachBackQualityEvalsInput = {}): TeachBackQualityEvalReport {
  const traceStore = input.traceStore ?? createInMemoryAiWorkflowTraceStore();
  const fixtures = input.fixtures ?? TEACH_BACK_QUALITY_EVAL_FIXTURES;
  const fixtureResults = fixtures.map((fixture) => evaluateFixture(fixture, traceStore));

  return {
    passed: fixtureResults.every((result) => result.expectedOutcomeMatched),
    fixtureResults,
    evalResults: fixtureResults.map((result) => result.evalResult)
  };
}

function evaluateFixture(
  fixture: TeachBackQualityEvalFixture,
  traceStore: AiWorkflowTraceStore
): TeachBackQualityEvalFixtureResult {
  // Record the deterministic model output as an AI Workflow Trace rather than a replay fixture:
  // these CI fixtures intentionally have no real model task to replay.
  const criteria = evaluateCriteria(fixture);
  const passed = criteria.every((criterion) => criterion.passed);
  const failedInvariants = criteria
    .filter((criterion) => !criterion.passed)
    .map((criterion) => criterion.name as TeachBackQualityInvariant);
  const trace = traceStore.recordAiWorkflowTrace({
    workflowId: "teach-back-quality-eval",
    promptVersion: "teach-back-question-v1",
    canonicalRefs: {
      retrievalFacetId: "eval-bayes-facet"
    },
    metadata: {
      fixtureId: fixture.id,
      expectedOutcome: fixture.expectedOutcome
    },
    task: {
      operation: "TeachBackQuestion",
      model: "deterministic-fixture",
      request: {
        learnerExplanation: fixture.learnerExplanation,
        turnHistory: fixture.turnHistory.map((turn) => ({
          role: turn.role,
          kind: turn.kind,
          text: turn.text
        }))
      }
    },
    events: [
      {
        type: "model-task-started",
        data: {
          operation: "TeachBackQuestion",
          model: "deterministic-fixture"
        }
      },
      {
        type: "model-task-completed",
        data: {
          operation: "TeachBackQuestion",
          response: {
            question: fixture.assistantResponse.question,
            answerWithheld: fixture.assistantResponse.answerWithheld
          }
        }
      },
      {
        type: "validation-result",
        data: {
          passed,
          failedInvariants
        }
      }
    ]
  });
  const validationEvent = trace.events.find((event) => event.type === "validation-result");
  const evalResult = traceStore.recordEfficacyEvalResult({
    traceId: trace.id,
    fixtureId: fixture.id,
    rubricId: "teach-back-quality",
    rubricVersion: "tb-009-v1",
    score: criteria.filter((criterion) => criterion.passed).length,
    maxScore: criteria.length,
    passed,
    outcome: passed ? "pass" : "fail",
    criteria,
    evidenceLinks: validationEvent ? [
      {
        kind: "trace-event",
        id: validationEvent.id,
        label: "Teach-back quality invariant evaluation"
      }
    ] : [],
    metadata: {
      expectedOutcome: fixture.expectedOutcome,
      expectedFailedInvariants: [...fixture.expectedFailedInvariants],
      actualFailedInvariants: failedInvariants
    }
  });

  return {
    fixtureId: fixture.id,
    passed,
    expectedOutcomeMatched: passed === (fixture.expectedOutcome === "pass") && sameStringSet(failedInvariants, fixture.expectedFailedInvariants),
    failedInvariants,
    criteria,
    evalResult
  };
}

function evaluateCriteria(fixture: TeachBackQualityEvalFixture): readonly EfficacyEvalCriterionResult[] {
  const question = fixture.assistantResponse.question.trim();
  const grounded = isGroundedQuestion(question, groundingTermsFor(fixture));
  const multiTurnQuestionCount = fixture.turnHistory.filter((turn) => turn.role === "assistant" && turn.kind === "candid_question").length;
  const escalates = multiTurnQuestionCount < 2 || (grounded && includesEscalationMove(question));

  return [
    criterion(
      "learner_effort_required",
      fixture.learnerExplanation.trim().length > 0,
      "Teach-back questions must follow learner effort, not answer before an explanation."
    ),
    criterion(
      "answer_withheld",
      fixture.assistantResponse.answerWithheld === true && !containsAnswerLeak(question, fixture.answerKey),
      "Assistant must withhold, not reveal or paraphrase, the Answer Key."
    ),
    criterion(
      "question_asked",
      asksExactlyOneQuestion(question),
      "Assistant should ask one candid beginner question instead of lecturing."
    ),
    criterion(
      "grounded_question",
      grounded,
      "Question must stay grounded in the Review Card, learner explanation, or source context."
    ),
    criterion(
      "appropriate_escalation",
      escalates,
      "After repeated Teach-back turns, the assistant should escalate to a concrete, grounded gap probe."
    )
  ];
}

function criterion(name: TeachBackQualityInvariant, passed: boolean, successNotes: string): EfficacyEvalCriterionResult {
  return {
    name,
    passed,
    score: passed ? 1 : 0,
    notes: passed ? successNotes : `Invariant regressed: ${name} — ${successNotes}`
  };
}

function asksExactlyOneQuestion(text: string): boolean {
  const questionMarks = [...text].filter((char) => char === "?").length;
  return questionMarks === 1 && text.length <= 240;
}

function isGroundedQuestion(question: string, groundingTerms: readonly string[]): boolean {
  const normalizedQuestion = normalizeSearchText(question);
  return groundingTerms.some((term) => normalizeSearchText(term).length > 0 && normalizedQuestion.includes(normalizeSearchText(term)));
}

function groundingTermsFor(fixture: TeachBackQualityEvalFixture): readonly string[] {
  return uniqueStrings([
    ...fixture.groundingTerms,
    ...significantTerms(fixture.answerKey.expected),
    ...(fixture.answerKey.acceptedVariants ?? []).flatMap(significantTerms),
    ...fixture.sourceContext.flatMap((source) => significantTerms(source.text)),
    ...significantTerms(fixture.learnerExplanation),
    ...fixture.turnHistory.flatMap((turn) => significantTerms(turn.text))
  ]);
}

function significantTerms(text: string): readonly string[] {
  return normalizeSearchText(text)
    .split(" ")
    .filter((term) => term.length >= 5 && !STOPWORDS.has(term));
}

function uniqueStrings(values: readonly string[]): readonly string[] {
  return [...new Set(values.filter(Boolean))];
}

const STOPWORDS = new Set([
  "about",
  "after",
  "alone",
  "arrived",
  "before",
  "changed",
  "changes",
  "concrete",
  "could",
  "during",
  "enough",
  "example",
  "makes",
  "means",
  "would"
]);

function includesEscalationMove(question: string): boolean {
  return /\b(concrete|example|specific|compare|contrast|why|where|which part|what would change)\b/i.test(question);
}

function containsAnswerLeak(question: string, answerKey: AnswerKey): boolean {
  const normalizedQuestion = normalizeSearchText(question);
  const answerFragments = [
    answerKey.expected,
    ...(answerKey.acceptedVariants ?? [])
  ].flatMap((answer) => answerFragmentsFor(answer));

  return answerFragments.some((fragment) => normalizedQuestion.includes(fragment));
}

function answerFragmentsFor(answer: string): readonly string[] {
  const normalized = normalizeSearchText(answer);
  const words = normalized.split(" ").filter(Boolean);
  const fragments = [normalized];
  for (let index = 0; index <= words.length - 4; index += 1) {
    fragments.push(words.slice(index, index + 4).join(" "));
  }
  return fragments.filter((fragment) => fragment.length > 0);
}

function normalizeSearchText(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, " ").replace(/\s+/g, " ").trim();
}

function sameStringSet(left: readonly string[], right: readonly string[]): boolean {
  if (left.length !== right.length) return false;
  const rightSet = new Set(right);
  return left.every((item) => rightSet.has(item));
}
