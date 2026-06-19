// Implementation grounding for SYN-029: the assistant-ui templates, assistant-stream
// README, and Vercel ai-chatbot route keep runtime/transport state outside the
// render surface and append typed job/stream updates into UI state. Review follows
// the same split without adding those dependencies.
import type {
  ChatDockThread,
  ChatTurnEvent,
  FeedbackJob,
  FeedbackVerdict,
  LearnerResponsePayload,
  PromptInstance,
  TeachBackAttempt,
  TeachBackGapCandidateResult
} from "@synapse/contracts";
import {
  MEMORY_RATINGS,
  type CalibrationReason,
  type MemoryRating,
  type ReviewCard,
  type ReviewFeedbackScenario
} from "../data/model";

export type FeedbackDisplayState = "idle" | "pending" | ReviewFeedbackScenario["result"];

export type ResponseDraft =
  | { readonly kind: "text"; readonly text: string }
  | { readonly kind: "choice"; readonly selectedOptionId: string | null }
  | { readonly kind: "cloze"; readonly answers: Record<string, string> };

export type FollowUpTurn = {
  readonly id: string;
  readonly role: "learner" | "assistant";
  readonly text: string;
  readonly events?: readonly ChatTurnEvent[];
};

export type SubmittedOutcome =
  | { readonly kind: "memory"; readonly rating: MemoryRating }
  | { readonly kind: "calibration"; readonly calibration: CalibrationReason };

export type ReviewInteractionStatus = "loading" | "error" | "empty" | "active" | "complete";

export type ReviewInteractionState = {
  readonly contextId: string;
  readonly contextName: string;
  readonly sessionId: string | null;
  readonly card: ReviewCard | undefined;
  readonly totalDue: number;
  readonly loading: boolean;
  readonly loadError: string | null;
  readonly completed: boolean;
  readonly revealed: boolean;
  readonly scaffoldStep: number;
  readonly rating: MemoryRating | null;
  readonly memoryOutcomeSource: "agent" | "learner" | null;
  readonly outcomeOverrideOpen: boolean;
  readonly promptProblemOpen: boolean;
  readonly calibration: CalibrationReason | null;
  readonly submittedOutcome: SubmittedOutcome | null;
  readonly reviewedCount: number;
  readonly feedbackState: FeedbackDisplayState;
  readonly submittedPayload: LearnerResponsePayload | null;
  readonly draft: ResponseDraft;
  readonly learnerResponseId: string | null;
  readonly feedbackJobId: string | null;
  readonly feedbackVerdict: FeedbackVerdict | null;
  readonly feedbackScenario: ReviewFeedbackScenario | null;
  readonly followUpThread: ChatDockThread | null;
  readonly followUpTurns: readonly FollowUpTurn[];
  readonly followUpDraft: string;
  readonly followUpSending: boolean;
  readonly followUpError: string | null;
  readonly teachBackAttempt: TeachBackAttempt | null;
  readonly teachBackDraft: string;
  readonly teachBackStarting: boolean;
  readonly teachBackSubmitting: boolean;
  readonly teachBackSummarizing: boolean;
  readonly teachBackGapProposing: boolean;
  readonly teachBackGapProposal: TeachBackGapCandidateResult | null;
  readonly teachBackError: string | null;
};

export type ReviewInteractionView = {
  readonly status: ReviewInteractionStatus;
  readonly done: boolean;
  readonly prompt: PromptInstance | undefined;
  readonly total: number;
  readonly responseSubmitted: boolean;
  readonly phase: string;
  readonly validation: string | null;
  readonly canSubmit: boolean;
  readonly availableActions: {
    readonly canRevealAnswer: boolean;
    readonly canRateMemory: boolean;
    readonly canSubmitOutcome: boolean;
    readonly canRequestScaffold: boolean;
    readonly canStartFollowUp: boolean;
  };
};

export type ReviewInteractionAction =
  | { readonly type: "loadStarted"; readonly contextId: string }
  | {
      readonly type: "loadSucceeded";
      readonly contextName?: string;
      readonly sessionId: string;
      readonly card: ReviewCard;
      readonly totalDue: number;
    }
  | { readonly type: "loadEmpty"; readonly contextName?: string }
  | { readonly type: "loadFailed"; readonly message: string }
  | {
      readonly type: "advanceLoadedNext";
      readonly sessionId: string;
      readonly card: ReviewCard;
      readonly totalDue: number;
    }
  | { readonly type: "advanceCompleted" }
  | { readonly type: "advanceFailed"; readonly message: string }
  | { readonly type: "draftChanged"; readonly draft: ResponseDraft }
  | { readonly type: "responseSubmitted"; readonly payload: LearnerResponsePayload }
  | {
      readonly type: "feedbackJobStarted";
      readonly learnerResponseId: string;
      readonly feedbackJobId: string;
    }
  | { readonly type: "feedbackCompleted"; readonly verdict: FeedbackVerdict }
  | { readonly type: "feedbackFailed"; readonly scenario: Extract<ReviewFeedbackScenario, { readonly result: "failed" }> }
  | { readonly type: "revealedChanged"; readonly revealed: boolean }
  | { readonly type: "outcomeOverrideToggled"; readonly open: boolean }
  | { readonly type: "promptProblemToggled"; readonly open: boolean }
  | { readonly type: "ratingSelected"; readonly rating: MemoryRating }
  | { readonly type: "calibrationSelected"; readonly calibration: CalibrationReason }
  | { readonly type: "outcomeSubmitted"; readonly outcome: SubmittedOutcome }
  | { readonly type: "reviewCounted" }
  | { readonly type: "scaffoldAdvanced" }
  | { readonly type: "followUpDraftChanged"; readonly draft: string }
  | { readonly type: "followUpSendingStarted"; readonly text: string; readonly turnId: string }
  | { readonly type: "followUpThreadReady"; readonly thread: ChatDockThread }
  | { readonly type: "followUpThreadCleared" }
  | {
      readonly type: "followUpAssistantTurnAdded";
      readonly turnId: string;
      readonly text: string;
      readonly events: readonly ChatTurnEvent[];
    }
  | { readonly type: "followUpFailed"; readonly message: string }
  | { readonly type: "followUpSendingFinished" }
  | { readonly type: "teachBackStarting" }
  | { readonly type: "teachBackStarted"; readonly attempt: TeachBackAttempt }
  | { readonly type: "teachBackRestored"; readonly attempt: TeachBackAttempt }
  | { readonly type: "teachBackDraftChanged"; readonly draft: string }
  | { readonly type: "teachBackSubmitting" }
  | { readonly type: "teachBackSubmitted"; readonly attempt: TeachBackAttempt }
  | { readonly type: "teachBackSummarizing" }
  | { readonly type: "teachBackSummarized"; readonly attempt: TeachBackAttempt }
  | { readonly type: "teachBackGapProposing" }
  | { readonly type: "teachBackGapProposed"; readonly proposal: TeachBackGapCandidateResult }
  | { readonly type: "teachBackFailed"; readonly message: string };

export function createInitialReviewInteractionState(contextId: string): ReviewInteractionState {
  return {
    contextId,
    contextName: "Study Context",
    sessionId: null,
    card: undefined,
    totalDue: 0,
    loading: true,
    loadError: null,
    completed: false,
    revealed: false,
    scaffoldStep: 0,
    rating: null,
    memoryOutcomeSource: null,
    outcomeOverrideOpen: false,
    promptProblemOpen: false,
    calibration: null,
    submittedOutcome: null,
    reviewedCount: 0,
    feedbackState: "idle",
    submittedPayload: null,
    draft: createDraft(undefined),
    learnerResponseId: null,
    feedbackJobId: null,
    feedbackVerdict: null,
    feedbackScenario: null,
    followUpThread: null,
    followUpTurns: [],
    followUpDraft: "",
    followUpSending: false,
    followUpError: null,
    teachBackAttempt: null,
    teachBackDraft: "",
    teachBackStarting: false,
    teachBackSubmitting: false,
    teachBackSummarizing: false,
    teachBackGapProposing: false,
    teachBackGapProposal: null,
    teachBackError: null
  };
}

export function reviewInteractionReducer(
  state: ReviewInteractionState,
  action: ReviewInteractionAction
): ReviewInteractionState {
  switch (action.type) {
    case "loadStarted":
      return {
        ...createInitialReviewInteractionState(action.contextId),
        contextName: state.contextId === action.contextId ? state.contextName : "Study Context"
      };
    case "loadSucceeded":
      return {
        ...resetCardInteraction(state, action.card),
        contextName: action.contextName ?? state.contextName,
        sessionId: action.sessionId,
        card: action.card,
        totalDue: action.totalDue,
        loading: false,
        loadError: null,
        completed: false
      };
    case "loadEmpty":
      return {
        ...state,
        contextName: action.contextName ?? state.contextName,
        sessionId: null,
        card: undefined,
        totalDue: 0,
        loading: false,
        loadError: null,
        completed: false
      };
    case "loadFailed":
      return {
        ...state,
        loading: false,
        loadError: action.message
      };
    case "advanceLoadedNext":
      return {
        ...resetCardInteraction(state, action.card),
        sessionId: action.sessionId,
        card: action.card,
        totalDue: action.totalDue,
        loadError: null,
        completed: false
      };
    case "advanceCompleted":
      return {
        ...state,
        card: undefined,
        completed: true,
        loadError: null
      };
    case "advanceFailed":
      return {
        ...state,
        loadError: action.message
      };
    case "draftChanged":
      return {
        ...state,
        draft: action.draft
      };
    case "responseSubmitted":
      return {
        ...state,
        submittedPayload: action.payload,
        feedbackState: "pending",
        feedbackScenario: null,
        feedbackVerdict: null,
        learnerResponseId: null,
        feedbackJobId: null
      };
    case "feedbackJobStarted":
      return {
        ...state,
        learnerResponseId: action.learnerResponseId,
        feedbackJobId: action.feedbackJobId
      };
    case "feedbackCompleted": {
      const result: FeedbackDisplayState =
        state.rating || state.submittedOutcome?.kind === "memory" ? "late" : "completed";
      const suggestedOutcome = normalizeSuggestedMemoryOutcome(action.verdict);
      const shouldUseAgentOutcome = result === "completed" && !state.rating && !state.calibration && suggestedOutcome;
      return {
        ...state,
        feedbackState: result,
        feedbackVerdict: action.verdict,
        rating: shouldUseAgentOutcome ? suggestedOutcome : state.rating,
        memoryOutcomeSource: shouldUseAgentOutcome ? "agent" : state.memoryOutcomeSource,
        outcomeOverrideOpen: shouldUseAgentOutcome ? false : state.outcomeOverrideOpen,
        feedbackScenario: {
          result,
          deterministic: {
            kind: "not_available",
            correctness: "unjudged",
            feedbackText: result === "late" ? "LLM verdict recorded after manual rating." : "LLM verdict recorded."
          },
          verdict: action.verdict
        }
      };
    }
    case "feedbackFailed":
      return {
        ...state,
        feedbackState: "failed",
        outcomeOverrideOpen: true,
        feedbackScenario: action.scenario
      };
    case "revealedChanged":
      return {
        ...state,
        revealed: action.revealed
      };
    case "outcomeOverrideToggled":
      return {
        ...state,
        outcomeOverrideOpen: action.open
      };
    case "promptProblemToggled":
      return {
        ...state,
        promptProblemOpen: action.open
      };
    case "ratingSelected":
      return {
        ...state,
        rating: action.rating,
        memoryOutcomeSource: "learner",
        calibration: null,
        outcomeOverrideOpen: true
      };
    case "calibrationSelected":
      return {
        ...state,
        rating: null,
        memoryOutcomeSource: null,
        outcomeOverrideOpen: true,
        promptProblemOpen: true,
        calibration: action.calibration
      };
    case "outcomeSubmitted":
      return {
        ...state,
        submittedOutcome: action.outcome
      };
    case "reviewCounted":
      return {
        ...state,
        reviewedCount: state.reviewedCount + 1
      };
    case "scaffoldAdvanced":
      return {
        ...state,
        scaffoldStep: state.card ? Math.min(state.scaffoldStep + 1, state.card.scaffold.length) : state.scaffoldStep
      };
    case "followUpDraftChanged":
      return {
        ...state,
        followUpDraft: action.draft
      };
    case "followUpSendingStarted":
      return {
        ...state,
        followUpDraft: "",
        followUpError: null,
        followUpSending: true,
        followUpTurns: [
          ...state.followUpTurns,
          { id: action.turnId, role: "learner", text: action.text }
        ]
      };
    case "followUpThreadReady":
      return {
        ...state,
        followUpThread: action.thread
      };
    case "followUpThreadCleared":
      return {
        ...state,
        followUpThread: null
      };
    case "followUpAssistantTurnAdded":
      return {
        ...state,
        followUpTurns: [
          ...state.followUpTurns,
          {
            id: action.turnId,
            role: "assistant",
            text: action.text,
            events: action.events
          }
        ]
      };
    case "followUpFailed":
      return {
        ...state,
        followUpError: action.message
      };
    case "followUpSendingFinished":
      return {
        ...state,
        followUpSending: false
      };
    case "teachBackStarting":
      return {
        ...state,
        teachBackStarting: true,
        teachBackError: null
      };
    case "teachBackStarted":
      return {
        ...state,
        teachBackAttempt: action.attempt,
        teachBackStarting: false,
        teachBackError: null
      };
    case "teachBackRestored":
      if (!state.card || state.teachBackAttempt || action.attempt.retrievalFacetId !== state.card.facetId) return state;
      return {
        ...state,
        teachBackAttempt: action.attempt,
        teachBackError: null
      };
    case "teachBackDraftChanged":
      return {
        ...state,
        teachBackDraft: action.draft
      };
    case "teachBackSubmitting":
      return {
        ...state,
        teachBackSubmitting: true,
        teachBackError: null
      };
    case "teachBackSubmitted":
      return {
        ...state,
        teachBackAttempt: action.attempt,
        teachBackDraft: "",
        teachBackSubmitting: false,
        teachBackError: null
      };
    case "teachBackSummarizing":
      return {
        ...state,
        teachBackSummarizing: true,
        teachBackError: null
      };
    case "teachBackSummarized":
      return {
        ...state,
        teachBackAttempt: action.attempt,
        teachBackSummarizing: false,
        teachBackError: null
      };
    case "teachBackGapProposing":
      return {
        ...state,
        teachBackGapProposing: true,
        teachBackError: null
      };
    case "teachBackGapProposed":
      return {
        ...state,
        teachBackGapProposing: false,
        teachBackGapProposal: action.proposal,
        teachBackError: null
      };
    case "teachBackFailed":
      return {
        ...state,
        teachBackStarting: false,
        teachBackSubmitting: false,
        teachBackSummarizing: false,
        teachBackGapProposing: false,
        teachBackError: action.message
      };
  }
}

export function createDraft(prompt: PromptInstance | undefined): ResponseDraft {
  if (!prompt) return { kind: "text", text: "" };
  if (prompt.promptKind === "choice") return { kind: "choice", selectedOptionId: null };
  if (prompt.promptKind === "cloze") {
    return {
      kind: "cloze",
      answers: Object.fromEntries(prompt.cloze.spans.map((span) => [span.id, ""]))
    };
  }
  return { kind: "text", text: "" };
}

export function draftIsReady(prompt: PromptInstance, draft: ResponseDraft): boolean {
  if (prompt.promptKind === "choice") return draft.kind === "choice" && draft.selectedOptionId != null;
  if (prompt.promptKind === "cloze") {
    return draft.kind === "cloze" && prompt.cloze.spans.every((span) => draft.answers[span.id]?.trim());
  }
  return draft.kind === "text" && draft.text.trim().length > 0;
}

export function draftToPayload(prompt: PromptInstance, draft: ResponseDraft): LearnerResponsePayload {
  if (prompt.promptKind === "choice" && draft.kind === "choice" && draft.selectedOptionId) {
    return { kind: "choice", selectedOptionId: draft.selectedOptionId };
  }
  if (prompt.promptKind === "cloze" && draft.kind === "cloze") {
    return {
      kind: "cloze",
      answers: prompt.cloze.spans.map((span) => ({ spanId: span.id, text: draft.answers[span.id] ?? "" }))
    };
  }
  return { kind: "text", text: draft.kind === "text" ? draft.text : "" };
}

export function validationMessage(prompt: PromptInstance, draft: ResponseDraft): string | null {
  if (draftIsReady(prompt, draft)) return null;
  if (prompt.promptKind === "choice") return "Choose one option before submitting.";
  if (prompt.promptKind === "cloze") return "Fill every blank before submitting.";
  return "Write an answer before submitting.";
}

export function selectReviewInteractionView(state: ReviewInteractionState): ReviewInteractionView {
  const prompt = state.card?.promptInstance;
  const total = Math.max(state.totalDue, state.reviewedCount + (state.card ? 1 : 0));
  const responseSubmitted = state.submittedPayload != null;
  const validation = prompt && !responseSubmitted ? validationMessage(prompt, state.draft) : null;
  const canSubmit = prompt ? !responseSubmitted && draftIsReady(prompt, state.draft) : false;
  const done = state.completed && !state.card;

  return {
    status: selectStatus(state, total),
    done,
    prompt,
    total,
    responseSubmitted,
    phase: selectPhase(state),
    validation,
    canSubmit,
    availableActions: {
      canRevealAnswer: responseSubmitted,
      canRateMemory: responseSubmitted,
      canSubmitOutcome: Boolean(state.rating || state.calibration),
      canRequestScaffold: Boolean(state.card && state.scaffoldStep < state.card.scaffold.length),
      canStartFollowUp: Boolean(state.feedbackVerdict && state.submittedPayload)
    }
  };
}

export function reviewKeyboardAction(input: {
  readonly target: EventTarget | null;
  readonly key: string;
  readonly responseSubmitted: boolean;
  readonly revealed: boolean;
  readonly rating: MemoryRating | null;
  readonly hasCard: boolean;
}): { readonly type: "reveal" } | { readonly type: "rate"; readonly rating: MemoryRating } | null {
  if (!input.hasCard) return null;
  const target = input.target as HTMLElement | null;
  if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) return null;
  if (input.responseSubmitted && !input.revealed && (input.key === " " || input.key === "Enter")) return { type: "reveal" };
  if (input.responseSubmitted && ["1", "2", "3", "4"].includes(input.key)) {
    return { type: "rate", rating: MEMORY_RATINGS[Number(input.key) - 1]! };
  }
  return null;
}

export function createFailedFeedbackScenario(input: {
  readonly jobId: string;
  readonly sessionId: string;
  readonly promptInstanceId: string;
  readonly learnerResponseId: string;
  readonly retrievalFacetId: string;
  readonly studyContextId: string;
  readonly feedbackText: string;
  readonly errorCode: string;
  readonly errorMessage: string;
}): Extract<ReviewFeedbackScenario, { readonly result: "failed" }> {
  const now = new Date().toISOString();
  return {
    result: "failed",
    deterministic: {
      kind: "not_available",
      correctness: "unjudged",
      feedbackText: input.feedbackText
    },
    job: {
      id: input.jobId,
      sessionId: input.sessionId,
      promptInstanceId: input.promptInstanceId,
      learnerResponseId: input.learnerResponseId,
      retrievalFacetId: input.retrievalFacetId,
      studyContextId: input.studyContextId,
      status: "failed",
      createdAt: now,
      updatedAt: now,
      failedAt: now,
      errorCode: input.errorCode,
      errorMessage: input.errorMessage
    }
  };
}

export function scenarioFromFailedFeedbackJob(
  job: FeedbackJob
): Extract<ReviewFeedbackScenario, { readonly result: "failed" }> {
  return {
    result: "failed",
    deterministic: {
      kind: "not_available",
      correctness: "unjudged",
      feedbackText: "Feedback model unavailable."
    },
    job
  };
}

export function summarizePayload(payload: LearnerResponsePayload): string {
  if (payload.kind === "choice") return `Option ${payload.selectedOptionId}`;
  if (payload.kind === "cloze") return `Blanks: ${payload.answers.map((answer) => answer.text || "-").join("; ")}`;
  return payload.text;
}

export function chatEventsToText(events: readonly ChatTurnEvent[]): string {
  const response = events.find((event) => event.kind === "grounded-response");

  if (response?.kind === "grounded-response") {
    return response.text;
  }

  if (events.some((event) => event.kind === "proposal")) {
    return "I prepared a proposal. It needs ratification before it can affect study memory.";
  }

  return "No grounded response was returned for this turn.";
}

export function isThreadStaleError(error: unknown): boolean {
  return error instanceof Error && /thread.*stale|no longer active/i.test(error.message);
}

function resetCardInteraction(state: ReviewInteractionState, card: ReviewCard): ReviewInteractionState {
  return {
    ...state,
    card,
    revealed: false,
    scaffoldStep: 0,
    rating: null,
    memoryOutcomeSource: null,
    outcomeOverrideOpen: false,
    promptProblemOpen: false,
    calibration: null,
    submittedOutcome: null,
    feedbackState: "idle",
    submittedPayload: null,
    learnerResponseId: null,
    feedbackJobId: null,
    feedbackVerdict: null,
    feedbackScenario: null,
    followUpThread: null,
    followUpTurns: [],
    followUpDraft: "",
    followUpSending: false,
    followUpError: null,
    teachBackAttempt: null,
    teachBackDraft: "",
    teachBackStarting: false,
    teachBackSubmitting: false,
    teachBackSummarizing: false,
    teachBackGapProposing: false,
    teachBackGapProposal: null,
    teachBackError: null,
    draft: createDraft(card.promptInstance)
  };
}

function selectStatus(state: ReviewInteractionState, total: number): ReviewInteractionStatus {
  if (state.loading) return "loading";
  if (state.loadError) return "error";
  if (total === 0 && !state.card) return "empty";
  if (state.completed && !state.card) return "complete";
  return "active";
}

function selectPhase(state: ReviewInteractionState): string {
  if (state.feedbackState === "late") return "Feedback saved";
  if (state.memoryOutcomeSource === "agent" && state.rating) return "Rating suggestion ready";
  if (state.rating || state.submittedOutcome?.kind === "memory") return "Rating selected";
  if (state.feedbackState === "pending") return "Checking answer";
  if (state.feedbackState === "failed") return "Rate from memory";
  if (state.feedbackState === "completed") return "Feedback ready";
  return "Answer first";
}

function isMemoryRating(value: unknown): value is MemoryRating {
  return typeof value === "string" && (MEMORY_RATINGS as readonly string[]).includes(value);
}

function normalizeSuggestedMemoryOutcome(verdict: FeedbackVerdict): MemoryRating | null {
  if (!isMemoryRating(verdict.suggestedMemoryOutcome)) return null;

  if (verdict.correctness === "incorrect" || verdict.correctness === "unjudgeable") {
    return verdict.suggestedMemoryOutcome === "Again" || verdict.suggestedMemoryOutcome === "Hard"
      ? verdict.suggestedMemoryOutcome
      : "Again";
  }

  if (verdict.correctness === "partial" && verdict.suggestedMemoryOutcome === "Easy") {
    return "Hard";
  }

  return verdict.suggestedMemoryOutcome;
}
