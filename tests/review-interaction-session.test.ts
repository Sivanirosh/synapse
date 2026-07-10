import { describe, expect, it } from "vitest";
import {
  createDraft,
  createInitialReviewInteractionState,
  draftIsReady,
  draftToPayload,
  reviewInteractionReducer,
  reviewKeyboardAction,
  selectReviewInteractionView,
  validationMessage,
  type ResponseDraft
} from "../packages/web/src/review/ReviewInteractionSession";
import { fixtureDataClient as dataClient } from "../packages/web/src/data/fixtures";

describe("ReviewInteractionSession", () => {
  const queue = dataClient.getReviewQueue("ctx-bayes");
  const recallCard = queue.find((card) => card.promptInstance.promptKind === "recall")!;
  const clozeCard = queue.find((card) => card.promptInstance.promptKind === "cloze")!;
  const choiceCard = queue.find((card) => card.promptInstance.promptKind === "choice")!;
  const completedVerdict = queue.find((card) => card.feedbackScenario.result === "completed")!.feedbackScenario;

  it("validates answer drafts and converts them to learner response payloads", () => {
    const recallPrompt = recallCard.promptInstance;
    const emptyRecall = createDraft(recallPrompt);
    const readyRecall: ResponseDraft = { kind: "text", text: "posterior is likelihood times prior" };

    expect(draftIsReady(recallPrompt, emptyRecall)).toBe(false);
    expect(validationMessage(recallPrompt, emptyRecall)).toBe("Write an answer before submitting.");
    expect(draftToPayload(recallPrompt, readyRecall)).toEqual({
      kind: "text",
      text: "posterior is likelihood times prior"
    });

    const clozePrompt = clozeCard.promptInstance;
    const clozeDraft = createDraft(clozePrompt);
    expect(draftIsReady(clozePrompt, clozeDraft)).toBe(false);
    const completedCloze: ResponseDraft = {
      kind: "cloze",
      answers: Object.fromEntries(clozePrompt.cloze.spans.map((span) => [span.id, span.answer]))
    };
    expect(draftIsReady(clozePrompt, completedCloze)).toBe(true);
    expect(draftToPayload(clozePrompt, completedCloze)).toEqual({
      kind: "cloze",
      answers: clozePrompt.cloze.spans.map((span) => ({ spanId: span.id, text: span.answer }))
    });

    const choicePrompt = choiceCard.promptInstance;
    const choiceDraft = createDraft(choicePrompt);
    expect(validationMessage(choicePrompt, choiceDraft)).toBe("Choose one option before submitting.");
    expect(draftToPayload(choicePrompt, { kind: "choice", selectedOptionId: choicePrompt.choices[0]!.id })).toEqual({
      kind: "choice",
      selectedOptionId: choicePrompt.choices[0]!.id
    });
  });

  it("preserves submitted memory outcome when feedback arrives late", () => {
    if (completedVerdict.result !== "completed") throw new Error("fixture must include completed feedback");

    let state = createInitialReviewInteractionState("ctx-bayes");
    state = reviewInteractionReducer(state, {
      type: "loadSucceeded",
      contextName: "Bayes revision",
      sessionId: "session-review",
      card: recallCard,
      totalDue: queue.length
    });

    state = reviewInteractionReducer(state, {
      type: "draftChanged",
      draft: { kind: "text", text: "posterior is likelihood times prior" }
    });
    expect(selectReviewInteractionView(state).canSubmit).toBe(true);

    const payload = draftToPayload(recallCard.promptInstance, state.draft);
    state = reviewInteractionReducer(state, { type: "responseSubmitted", payload });
    state = reviewInteractionReducer(state, {
      type: "feedbackJobStarted",
      learnerResponseId: "learner-response-1",
      feedbackJobId: completedVerdict.verdict.jobId
    });
    state = reviewInteractionReducer(state, { type: "ratingSelected", rating: "Good" });
    state = reviewInteractionReducer(state, {
      type: "outcomeSubmitted",
      outcome: { kind: "memory", rating: "Good" }
    });
    state = reviewInteractionReducer(state, { type: "feedbackCompleted", verdict: completedVerdict.verdict });

    expect(state.feedbackState).toBe("late");
    expect(state.feedbackScenario?.result).toBe("late");
    expect(state.submittedOutcome).toEqual({ kind: "memory", rating: "Good" });
    expect(state.rating).toBe("Good");
    expect(state.submittedPayload).toEqual(payload);
    expect(selectReviewInteractionView(state)).toMatchObject({
      phase: "Feedback saved",
      availableActions: {
        canStartFollowUp: true
      }
    });
  });

  it("preselects the agent memory outcome while keeping learner override explicit", () => {
    if (completedVerdict.result !== "completed") throw new Error("fixture must include completed feedback");

    let state = createInitialReviewInteractionState("ctx-bayes");
    state = reviewInteractionReducer(state, {
      type: "loadSucceeded",
      contextName: "Bayes revision",
      sessionId: "session-review",
      card: recallCard,
      totalDue: queue.length
    });
    state = reviewInteractionReducer(state, {
      type: "responseSubmitted",
      payload: { kind: "text", text: "posterior is likelihood times prior" }
    });
    state = reviewInteractionReducer(state, { type: "feedbackCompleted", verdict: completedVerdict.verdict });

    expect(state.rating).toBe(completedVerdict.verdict.suggestedMemoryOutcome);
    expect(state.memoryOutcomeSource).toBe("agent");
    expect(state.outcomeOverrideOpen).toBe(false);
    expect(state.promptProblemOpen).toBe(false);
    expect(selectReviewInteractionView(state).phase).toBe("Rating suggestion ready");

    state = reviewInteractionReducer(state, { type: "outcomeOverrideToggled", open: true });
    state = reviewInteractionReducer(state, { type: "promptProblemToggled", open: true });
    expect(state.promptProblemOpen).toBe(true);

    state = reviewInteractionReducer(state, { type: "ratingSelected", rating: "Hard" });

    expect(state.rating).toBe("Hard");
    expect(state.memoryOutcomeSource).toBe("learner");
    expect(state.outcomeOverrideOpen).toBe(true);

    state = reviewInteractionReducer(state, { type: "calibrationSelected", calibration: "Bad prompt" });

    expect(state.rating).toBeNull();
    expect(state.memoryOutcomeSource).toBeNull();
    expect(state.calibration).toBe("Bad prompt");
    expect(state.promptProblemOpen).toBe(true);
  });

  it("allows review follow-up chat for cloze and choice responses", () => {
    if (completedVerdict.result !== "completed") throw new Error("fixture must include completed feedback");

    for (const card of [clozeCard, choiceCard]) {
      let state = createInitialReviewInteractionState("ctx-bayes");
      state = reviewInteractionReducer(state, {
        type: "loadSucceeded",
        contextName: "Bayes revision",
        sessionId: "session-review",
        card,
        totalDue: queue.length
      });

      const draft = createDraft(card.promptInstance);
      const payload =
        card.promptInstance.promptKind === "choice"
          ? draftToPayload(card.promptInstance, {
              kind: "choice",
              selectedOptionId: card.promptInstance.choices[0]!.id
            })
          : draftToPayload(card.promptInstance, {
              kind: "cloze",
              answers: Object.fromEntries(card.promptInstance.cloze.spans.map((span) => [span.id, span.answer]))
            });

      state = reviewInteractionReducer(state, { type: "responseSubmitted", payload });
      state = reviewInteractionReducer(state, { type: "feedbackCompleted", verdict: completedVerdict.verdict });

      expect(selectReviewInteractionView(state).availableActions.canStartFollowUp).toBe(true);
    }
  });

  it("does not trust positive agent memory outcomes for incorrect verdicts", () => {
    if (completedVerdict.result !== "completed") throw new Error("fixture must include completed feedback");

    let state = createInitialReviewInteractionState("ctx-bayes");
    state = reviewInteractionReducer(state, {
      type: "loadSucceeded",
      contextName: "Bayes revision",
      sessionId: "session-review",
      card: recallCard,
      totalDue: queue.length
    });
    state = reviewInteractionReducer(state, {
      type: "responseSubmitted",
      payload: { kind: "text", text: "sdfa" }
    });
    state = reviewInteractionReducer(state, {
      type: "feedbackCompleted",
      verdict: {
        ...completedVerdict.verdict,
        correctness: "incorrect",
        suggestedMemoryOutcome: "Good"
      }
    });

    expect(state.rating).toBe("Again");
    expect(state.memoryOutcomeSource).toBe("agent");
  });

  it("maps review keyboard shortcuts without stealing input focus", () => {
    expect(
      reviewKeyboardAction({
        target: { tagName: "TEXTAREA", isContentEditable: false } as EventTarget,
        key: "Enter",
        responseSubmitted: true,
        revealed: false,
        rating: null,
        hasCard: true
      })
    ).toBeNull();

    expect(
      reviewKeyboardAction({
        target: null,
        key: "Enter",
        responseSubmitted: true,
        revealed: false,
        rating: null,
        hasCard: true
      })
    ).toEqual({ type: "reveal" });

    expect(
      reviewKeyboardAction({
        target: null,
        key: "4",
        responseSubmitted: true,
        revealed: true,
        rating: "Good",
        hasCard: true
      })
    ).toEqual({ type: "rate", rating: "Easy" });
  });
});
