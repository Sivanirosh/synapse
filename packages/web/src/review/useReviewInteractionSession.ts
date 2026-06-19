import { useCallback, useEffect, useMemo, useReducer, useState } from "react";
import { dataClient as defaultDataClient, type DataClient } from "../data/client";
import type { CalibrationReason, MemoryRating } from "../data/model";
import {
  chatEventsToText,
  createFailedFeedbackScenario,
  draftIsReady,
  draftToPayload,
  isThreadStaleError,
  reviewInteractionReducer,
  reviewKeyboardAction,
  scenarioFromFailedFeedbackJob,
  selectReviewInteractionView,
  createInitialReviewInteractionState,
  type ResponseDraft,
  type ReviewInteractionState,
  type ReviewInteractionView
} from "./ReviewInteractionSession";

const FEEDBACK_POLL_DELAY_MS = 350;
const FEEDBACK_INITIAL_POLL_DELAY_MS = 180;
const FEEDBACK_MAX_POLL_ATTEMPTS = 80;

// While the local feedback model is running ("pending"), the manual evaluation
// stays hidden. After this wait it unlocks as a fallback, both in the UI and for
// the 1-4 keyboard shortcuts.
const FEEDBACK_MANUAL_WAIT_MS = 12000;

export type ReviewInteractionCommands = {
  readonly setDraft: (draft: ResponseDraft) => void;
  readonly submitResponse: () => Promise<void>;
  readonly toggleReveal: () => void;
  readonly toggleOutcomeOverride: () => void;
  readonly togglePromptProblem: () => void;
  readonly setRating: (rating: MemoryRating) => void;
  readonly setCalibration: (calibration: CalibrationReason) => void;
  readonly advance: () => Promise<void>;
  readonly advanceScaffold: () => void;
  readonly setFollowUpDraft: (draft: string) => void;
  readonly sendReviewFollowUp: (message: string) => Promise<void>;
  readonly startTeachBack: () => Promise<void>;
  readonly setTeachBackDraft: (draft: string) => void;
  readonly submitTeachBackExplanation: () => Promise<void>;
  readonly completeTeachBackAttempt: () => Promise<void>;
  readonly proposeTeachBackGapCandidate: () => Promise<void>;
};

export type ReviewInteractionSession = {
  readonly state: ReviewInteractionState;
  readonly view: ReviewInteractionView;
  readonly commands: ReviewInteractionCommands;
  readonly manualUnlocked: boolean;
};

export function useReviewInteractionSession({
  contextId,
  client = defaultDataClient
}: {
  readonly contextId: string;
  readonly client?: DataClient;
}): ReviewInteractionSession {
  const [state, dispatch] = useReducer(
    reviewInteractionReducer,
    contextId,
    createInitialReviewInteractionState
  );
  const view = useMemo(() => selectReviewInteractionView(state), [state]);

  // The model runs while feedback is "pending". Hold the manual evaluation back
  // until the verdict resolves or this wait elapses, then unlock it as a fallback.
  const [manualUnlocked, setManualUnlocked] = useState(false);
  useEffect(() => {
    if (state.feedbackState !== "pending") {
      setManualUnlocked(false);
      return;
    }
    setManualUnlocked(false);
    const timer = window.setTimeout(() => setManualUnlocked(true), FEEDBACK_MANUAL_WAIT_MS);
    return () => window.clearTimeout(timer);
  }, [state.feedbackState]);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      dispatch({ type: "loadStarted", contextId });
      try {
        const context = await client.getContext(contextId);
        const next = await client.startReviewSession(contextId);
        if (cancelled) return;
        dispatch({
          type: "loadSucceeded",
          contextName: context?.name,
          sessionId: next.session.id,
          card: next.card,
          totalDue: next.dueTotal
        });
      } catch (caught) {
        if (cancelled) return;
        const message = caught instanceof Error ? caught.message : "Review session failed to start";
        if (/No due|no_due/i.test(message)) {
          const context = await Promise.resolve(client.getContext(contextId)).catch(() => undefined);
          if (!cancelled) dispatch({ type: "loadEmpty", contextName: context?.name });
        } else {
          dispatch({ type: "loadFailed", message });
        }
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [client, contextId]);

  useEffect(() => {
    const reviewCardId = state.card?.facetId;
    if (!reviewCardId || state.teachBackAttempt) return undefined;
    const activeReviewCardId = reviewCardId;
    let cancelled = false;

    async function loadTeachBackAttempt() {
      try {
        const attempt = await client.getLatestTeachBackAttempt(activeReviewCardId);
        if (!cancelled && attempt) dispatch({ type: "teachBackRestored", attempt });
      } catch {
        // Teach-back restore is opportunistic view state; review can continue without it.
      }
    }

    void loadTeachBackAttempt();
    return () => {
      cancelled = true;
    };
  }, [client, state.card?.facetId, state.teachBackAttempt]);

  useEffect(() => {
    if (!state.feedbackJobId || state.feedbackState !== "pending") return undefined;

    let cancelled = false;
    let attempts = 0;
    const feedbackJobId = state.feedbackJobId;
    const sessionId = state.sessionId ?? "";
    const promptInstanceId = state.card?.promptInstance.id ?? "";
    const learnerResponseId = state.learnerResponseId ?? "";
    const retrievalFacetId = state.card?.facetId ?? "";

    async function poll() {
      attempts += 1;
      try {
        const snapshot = await client.getFeedbackJob(feedbackJobId);
        if (cancelled) return;
        if (snapshot.feedbackJob.status === "completed" && snapshot.verdict) {
          dispatch({ type: "feedbackCompleted", verdict: snapshot.verdict });
          return;
        }
        if (snapshot.feedbackJob.status === "failed") {
          dispatch({ type: "feedbackFailed", scenario: scenarioFromFailedFeedbackJob(snapshot.feedbackJob) });
          return;
        }
      } catch (caught) {
        if (cancelled) return;
        dispatch({
          type: "feedbackFailed",
          scenario: createFailedFeedbackScenario({
            jobId: feedbackJobId,
            sessionId,
            promptInstanceId,
            learnerResponseId,
            retrievalFacetId,
            studyContextId: contextId,
            feedbackText: "Feedback polling failed.",
            errorCode: "feedback_poll_failed",
            errorMessage: caught instanceof Error ? caught.message : "Feedback polling failed"
          })
        });
        return;
      }

      if (!cancelled && attempts < FEEDBACK_MAX_POLL_ATTEMPTS) {
        window.setTimeout(() => void poll(), FEEDBACK_POLL_DELAY_MS);
        return;
      }

      if (!cancelled) {
        dispatch({
          type: "feedbackFailed",
          scenario: createFailedFeedbackScenario({
            jobId: feedbackJobId,
            sessionId,
            promptInstanceId,
            learnerResponseId,
            retrievalFacetId,
            studyContextId: contextId,
            feedbackText: "Feedback did not finish in time.",
            errorCode: "feedback_job_stale",
            errorMessage: "Feedback did not finish within the local timeout. Manual rating remains available."
          })
        });
      }
    }

    const timeout = window.setTimeout(() => void poll(), FEEDBACK_INITIAL_POLL_DELAY_MS);
    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
    };
  }, [
    client,
    contextId,
    state.card?.facetId,
    state.card?.promptInstance.id,
    state.feedbackJobId,
    state.feedbackState,
    state.learnerResponseId,
    state.sessionId
  ]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const action = reviewKeyboardAction({
        target: event.target,
        key: event.key,
        responseSubmitted: view.responseSubmitted,
        revealed: state.revealed,
        rating: state.rating,
        hasCard: Boolean(state.card)
      });

      if (!action) return;
      if (action.type === "rate" && state.feedbackState === "pending" && !manualUnlocked) {
        // Hold the manual rating back while the model is still running.
        return;
      }
      event.preventDefault();
      if (action.type === "reveal") {
        dispatch({ type: "revealedChanged", revealed: true });
      } else {
        dispatch({ type: "ratingSelected", rating: action.rating });
      }
    }

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [state.card, state.rating, state.revealed, state.feedbackState, manualUnlocked, view.responseSubmitted]);

  const setDraft = useCallback((draft: ResponseDraft) => {
    dispatch({ type: "draftChanged", draft });
  }, []);

  const submitResponse = useCallback(async () => {
    const prompt = state.card?.promptInstance;
    if (!prompt || !state.sessionId || !draftIsReady(prompt, state.draft)) return;

    const payload = draftToPayload(prompt, state.draft);
    dispatch({ type: "responseSubmitted", payload });

    let learnerResponseId = "missing";
    try {
      const response = await client.submitLearnerResponse(state.sessionId, prompt.id, payload);
      learnerResponseId = response.id;
      const job = await client.startFeedbackJob(state.sessionId, response.id);
      dispatch({ type: "feedbackJobStarted", learnerResponseId: response.id, feedbackJobId: job.id });
    } catch (caught) {
      dispatch({
        type: "feedbackFailed",
        scenario: createFailedFeedbackScenario({
          jobId: "feedback_start_failed",
          sessionId: state.sessionId,
          promptInstanceId: prompt.id,
          learnerResponseId,
          retrievalFacetId: state.card?.facetId ?? "",
          studyContextId: contextId,
          feedbackText: "Feedback could not start.",
          errorCode: "feedback_start_failed",
          errorMessage: caught instanceof Error ? caught.message : "Feedback could not start"
        })
      });
    }
  }, [client, contextId, state.card, state.draft, state.sessionId]);

  const toggleReveal = useCallback(() => {
    dispatch({ type: "revealedChanged", revealed: !state.revealed });
  }, [state.revealed]);

  const toggleOutcomeOverride = useCallback(() => {
    dispatch({ type: "outcomeOverrideToggled", open: !state.outcomeOverrideOpen });
  }, [state.outcomeOverrideOpen]);

  const togglePromptProblem = useCallback(() => {
    dispatch({ type: "promptProblemToggled", open: !state.promptProblemOpen });
  }, [state.promptProblemOpen]);

  const setRating = useCallback((rating: MemoryRating) => {
    dispatch({ type: "ratingSelected", rating });
  }, []);

  const setCalibration = useCallback((calibration: CalibrationReason) => {
    dispatch({ type: "calibrationSelected", calibration });
  }, []);

  const advance = useCallback(async () => {
    const prompt = state.card?.promptInstance;
    if (!state.sessionId || !prompt) return;

    try {
      if (state.rating) {
        await client.submitMemoryOutcome(state.sessionId, prompt.id, state.rating);
        dispatch({ type: "outcomeSubmitted", outcome: { kind: "memory", rating: state.rating } });
        dispatch({ type: "reviewCounted" });
      } else if (state.calibration) {
        await client.submitCalibrationOutcome(state.sessionId, prompt.id, state.calibration);
        dispatch({ type: "outcomeSubmitted", outcome: { kind: "calibration", calibration: state.calibration } });
      }

      const next = await client.startReviewSession(contextId);
      dispatch({
        type: "advanceLoadedNext",
        sessionId: next.session.id,
        card: next.card,
        totalDue: next.dueTotal
      });
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "Review session could not continue";
      if (/No due|no_due/i.test(message)) {
        dispatch({ type: "advanceCompleted" });
      } else {
        dispatch({ type: "advanceFailed", message });
      }
    }
  }, [client, contextId, state.calibration, state.card?.promptInstance, state.rating, state.sessionId]);

  const advanceScaffold = useCallback(() => {
    dispatch({ type: "scaffoldAdvanced" });
  }, []);

  const setFollowUpDraft = useCallback((draft: string) => {
    dispatch({ type: "followUpDraftChanged", draft });
  }, []);

  const startTeachBack = useCallback(async () => {
    const reviewCardId = state.card?.facetId;
    if (!reviewCardId || state.teachBackStarting || state.teachBackAttempt) return;

    dispatch({ type: "teachBackStarting" });
    try {
      const attempt = await client.startTeachBackAttempt(reviewCardId);
      dispatch({ type: "teachBackStarted", attempt });
    } catch (caught) {
      dispatch({ type: "teachBackFailed", message: caught instanceof Error ? caught.message : "Teach-back could not start." });
    }
  }, [client, state.card?.facetId, state.teachBackAttempt, state.teachBackStarting]);

  const setTeachBackDraft = useCallback((draft: string) => {
    dispatch({ type: "teachBackDraftChanged", draft });
  }, []);

  const submitTeachBackExplanation = useCallback(async () => {
    const attempt = state.teachBackAttempt;
    const explanation = state.teachBackDraft.trim();
    if (!attempt || attempt.status === "turn_cap_reached" || attempt.status === "completed" || !explanation || state.teachBackSubmitting) return;

    dispatch({ type: "teachBackSubmitting" });
    try {
      const result = await client.submitTeachBackExplanation(attempt.id, explanation);
      dispatch({ type: "teachBackSubmitted", attempt: result.attempt });
    } catch (caught) {
      dispatch({ type: "teachBackFailed", message: caught instanceof Error ? caught.message : "Teach-back explanation could not be submitted." });
    }
  }, [client, state.teachBackAttempt, state.teachBackDraft, state.teachBackSubmitting]);

  const completeTeachBackAttempt = useCallback(async () => {
    const attempt = state.teachBackAttempt;
    if (!attempt || attempt.summary || state.teachBackSummarizing) return;

    dispatch({ type: "teachBackSummarizing" });
    try {
      const result = await client.completeTeachBackAttempt(attempt.id);
      dispatch({ type: "teachBackSummarized", attempt: result.attempt });
    } catch (caught) {
      dispatch({ type: "teachBackFailed", message: caught instanceof Error ? caught.message : "Teach-back summary could not be created." });
    }
  }, [client, state.teachBackAttempt, state.teachBackSummarizing]);

  const proposeTeachBackGapCandidate = useCallback(async () => {
    const attempt = state.teachBackAttempt;
    if (!attempt?.summary || state.teachBackGapProposal || state.teachBackGapProposing) return;

    dispatch({ type: "teachBackGapProposing" });
    try {
      const proposal = await client.proposeTeachBackGapCandidate(attempt.id);
      dispatch({ type: "teachBackGapProposed", proposal });
    } catch (caught) {
      dispatch({ type: "teachBackFailed", message: caught instanceof Error ? caught.message : "Teach-back gap proposal could not be created." });
    }
  }, [client, state.teachBackAttempt, state.teachBackGapProposal, state.teachBackGapProposing]);

  const startFreshReviewFollowUpThread = useCallback(async () => {
    if (!state.sessionId || !state.feedbackVerdict || !state.submittedPayload) {
      throw new Error("Feedback verdict required before follow-up.");
    }

    const result = await client.startReviewFollowUpThread({
      studyContextId: contextId,
      sessionId: state.sessionId,
      feedbackVerdictId: state.feedbackVerdict.id,
      learnerResponsePayload: state.submittedPayload
    });

    if (!result.ok) {
      throw new Error(result.notice);
    }

    dispatch({ type: "followUpThreadReady", thread: result.thread });
    return result.thread;
  }, [client, contextId, state.feedbackVerdict, state.sessionId, state.submittedPayload]);

  const sendReviewFollowUp = useCallback(async (message: string) => {
    const text = message.trim();
    if (!text || state.followUpSending) return;

    dispatch({ type: "followUpSendingStarted", text, turnId: `learner_${Date.now()}` });

    try {
      let thread = state.followUpThread ?? await startFreshReviewFollowUpThread();
      let response: Awaited<ReturnType<DataClient["sendChatDockTurn"]>>;

      try {
        response = await client.sendChatDockTurn(thread, text);
      } catch (caught) {
        if (!isThreadStaleError(caught)) throw caught;
        dispatch({ type: "followUpThreadCleared" });
        thread = await startFreshReviewFollowUpThread();
        response = await client.sendChatDockTurn(thread, text);
      }

      dispatch({
        type: "followUpAssistantTurnAdded",
        turnId: `${response.checkpointId}_assistant`,
        text: chatEventsToText(response.events),
        events: response.events
      });
    } catch (caught) {
      dispatch({ type: "followUpFailed", message: caught instanceof Error ? caught.message : "Follow-up failed." });
    } finally {
      dispatch({ type: "followUpSendingFinished" });
    }
  }, [client, startFreshReviewFollowUpThread, state.followUpSending, state.followUpThread]);

  const commands = useMemo<ReviewInteractionCommands>(() => ({
    setDraft,
    submitResponse,
    toggleReveal,
    toggleOutcomeOverride,
    togglePromptProblem,
    setRating,
    setCalibration,
    advance,
    advanceScaffold,
    setFollowUpDraft,
    sendReviewFollowUp,
    startTeachBack,
    setTeachBackDraft,
    submitTeachBackExplanation,
    completeTeachBackAttempt,
    proposeTeachBackGapCandidate
  }), [
    advance,
    advanceScaffold,
    sendReviewFollowUp,
    setCalibration,
    setDraft,
    setFollowUpDraft,
    setRating,
    setTeachBackDraft,
    startTeachBack,
    submitResponse,
    submitTeachBackExplanation,
    completeTeachBackAttempt,
    proposeTeachBackGapCandidate,
    toggleOutcomeOverride,
    togglePromptProblem,
    toggleReveal
  ]);

  return { state, view, commands, manualUnlocked };
}
