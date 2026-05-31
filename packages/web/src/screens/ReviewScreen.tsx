import { useEffect, useMemo, useState, type FormEvent } from "react";
import type { FeedbackVerdict, LearnerResponsePayload, PromptInstance } from "@synapse/contracts";
import {
  CALIBRATION_REASONS,
  MEMORY_RATINGS,
  MOVE_LABEL,
  type CalibrationReason,
  type MemoryRating,
  type ReviewCard,
  type ReviewFeedbackScenario,
  type ReviewFollowUpLaunch
} from "../data/model";
import { dataClient } from "../data/client";
import { Icon } from "../components/Icon";

type FeedbackDisplayState = "idle" | "pending" | ReviewFeedbackScenario["result"];

type ResponseDraft =
  | { readonly kind: "text"; readonly text: string }
  | { readonly kind: "choice"; readonly selectedOptionId: string | null }
  | { readonly kind: "cloze"; readonly answers: Record<string, string> };

function createDraft(prompt: PromptInstance | undefined): ResponseDraft {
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

function draftIsReady(prompt: PromptInstance, draft: ResponseDraft): boolean {
  if (prompt.promptKind === "choice") return draft.kind === "choice" && draft.selectedOptionId != null;
  if (prompt.promptKind === "cloze") {
    return draft.kind === "cloze" && prompt.cloze.spans.every((span) => draft.answers[span.id]?.trim());
  }
  return draft.kind === "text" && draft.text.trim().length > 0;
}

function draftToPayload(prompt: PromptInstance, draft: ResponseDraft): LearnerResponsePayload {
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

function validationMessage(prompt: PromptInstance, draft: ResponseDraft): string | null {
  if (draftIsReady(prompt, draft)) return null;
  if (prompt.promptKind === "choice") return "Choose one option before submitting.";
  if (prompt.promptKind === "cloze") return "Fill every blank before submitting.";
  return "Write an answer before submitting.";
}

export function ReviewScreen({
  contextId,
  onExit,
  onOpenReviewChat
}: {
  readonly contextId: string;
  readonly onExit: () => void;
  readonly onOpenReviewChat?: (input: ReviewFollowUpLaunch) => void;
}) {
  const [contextName, setContextName] = useState("Study Context");
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [card, setCard] = useState<ReviewCard | undefined>();
  const [totalDue, setTotalDue] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [completed, setCompleted] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [scaffoldStep, setScaffoldStep] = useState(0);
  const [rating, setRating] = useState<MemoryRating | null>(null);
  const [calibration, setCalibration] = useState<CalibrationReason | null>(null);
  const [reviewedCount, setReviewedCount] = useState(0);
  const [feedbackState, setFeedbackState] = useState<FeedbackDisplayState>("idle");
  const [submittedPayload, setSubmittedPayload] = useState<LearnerResponsePayload | null>(null);
  const [draft, setDraft] = useState<ResponseDraft>(() => createDraft(undefined));
  const [learnerResponseId, setLearnerResponseId] = useState<string | null>(null);
  const [feedbackJobId, setFeedbackJobId] = useState<string | null>(null);
  const [feedbackVerdict, setFeedbackVerdict] = useState<FeedbackVerdict | null>(null);
  const [feedbackScenario, setFeedbackScenario] = useState<ReviewFeedbackScenario | null>(null);

  const done = completed && !card;
  const prompt = card?.promptInstance;
  const total = Math.max(totalDue, reviewedCount + (card ? 1 : 0));
  const responseSubmitted = submittedPayload != null;
  const phase = rating
    ? "Outcome selected"
    : feedbackState === "pending"
      ? "Feedback pending"
      : feedbackState === "failed"
        ? "Manual rating available"
        : feedbackState === "completed"
          ? "Feedback verdict ready"
          : feedbackState === "late"
            ? "Late feedback saved"
            : "Prompt shown";

  const validation = prompt && !responseSubmitted ? validationMessage(prompt, draft) : null;
  const canSubmit = prompt ? !responseSubmitted && draftIsReady(prompt, draft) : false;

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setCompleted(false);
      setLoadError(null);
      try {
        const context = await dataClient.getContext(contextId);
        if (!cancelled && context) setContextName(context.name);
        const next = await dataClient.startReviewSession(contextId);
        if (cancelled) return;
        setSessionId(next.session.id);
        setCard(next.card);
        setTotalDue(next.dueTotal);
        setDraft(createDraft(next.card.promptInstance));
      } catch (caught) {
        if (!cancelled) {
          const message = caught instanceof Error ? caught.message : "Review session failed to start";
          if (/No due|no_due/i.test(message)) {
            setCard(undefined);
            setTotalDue(0);
          } else {
            setLoadError(message);
          }
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [contextId]);

  useEffect(() => {
    setRevealed(false);
    setScaffoldStep(0);
    setRating(null);
    setCalibration(null);
    setFeedbackState("idle");
    setSubmittedPayload(null);
    setLearnerResponseId(null);
    setFeedbackJobId(null);
    setFeedbackVerdict(null);
    setFeedbackScenario(null);
    setDraft(createDraft(card?.promptInstance));
  }, [card?.facetId]);

  useEffect(() => {
    const activeFeedbackJobId = feedbackJobId ?? "";
    if (!activeFeedbackJobId || feedbackState !== "pending") return undefined;
    let cancelled = false;
    let attempts = 0;

    async function poll() {
      attempts += 1;
      try {
        const snapshot = await dataClient.getFeedbackJob(activeFeedbackJobId);
        if (cancelled) return;
        if (snapshot.feedbackJob.status === "completed" && snapshot.verdict) {
          setFeedbackVerdict(snapshot.verdict);
          setFeedbackScenario({
            result: "completed",
            deterministic: {
              kind: "not_available",
              correctness: "unjudged",
              feedbackText: "LLM verdict recorded."
            },
            verdict: snapshot.verdict
          });
          setFeedbackState("completed");
          return;
        }
        if (snapshot.feedbackJob.status === "failed") {
          setFeedbackScenario({
            result: "failed",
            deterministic: {
              kind: "not_available",
              correctness: "unjudged",
              feedbackText: "Feedback model unavailable."
            },
            job: snapshot.feedbackJob
          });
          setFeedbackState("failed");
          return;
        }
      } catch (caught) {
        if (cancelled) return;
        setFeedbackScenario({
          result: "failed",
          deterministic: {
            kind: "not_available",
            correctness: "unjudged",
            feedbackText: "Feedback polling failed."
          },
          job: {
            id: activeFeedbackJobId,
            sessionId: sessionId ?? "",
            promptInstanceId: prompt?.id ?? "",
            learnerResponseId: learnerResponseId ?? "",
            retrievalFacetId: card?.facetId ?? "",
            studyContextId: contextId,
            status: "failed",
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            failedAt: new Date().toISOString(),
            errorCode: "feedback_poll_failed",
            errorMessage: caught instanceof Error ? caught.message : "Feedback polling failed"
          }
        });
        setFeedbackState("failed");
        return;
      }

      if (!cancelled && attempts < 20) {
        window.setTimeout(() => void poll(), 180);
      }
    }

    const timeout = window.setTimeout(() => void poll(), 180);
    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
    };
  }, [card?.facetId, contextId, feedbackJobId, feedbackState, learnerResponseId, prompt?.id, sessionId]);

  useEffect(() => {
    if (!card) return undefined;
    function onKey(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) return;
      if (responseSubmitted && !revealed && (event.key === " " || event.key === "Enter")) {
        event.preventDefault();
        setRevealed(true);
      } else if (responseSubmitted && !rating && ["1", "2", "3", "4"].includes(event.key)) {
        setRating(MEMORY_RATINGS[Number(event.key) - 1]);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [revealed, rating, card, responseSubmitted]);

  async function submitResponse(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!prompt || !sessionId || !draftIsReady(prompt, draft)) return;
    const payload = draftToPayload(prompt, draft);
    setSubmittedPayload(payload);
    setFeedbackState("pending");
    try {
      const response = await dataClient.submitLearnerResponse(sessionId, prompt.id, payload);
      setLearnerResponseId(response.id);
      const job = await dataClient.startFeedbackJob(sessionId, response.id);
      setFeedbackJobId(job.id);
    } catch (caught) {
      setFeedbackScenario({
        result: "failed",
        deterministic: {
          kind: "not_available",
          correctness: "unjudged",
          feedbackText: "Feedback could not start."
        },
        job: {
          id: "feedback_start_failed",
          sessionId,
          promptInstanceId: prompt.id,
          learnerResponseId: "missing",
          retrievalFacetId: card?.facetId ?? "",
          studyContextId: contextId,
          status: "failed",
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          failedAt: new Date().toISOString(),
          errorCode: "feedback_start_failed",
          errorMessage: caught instanceof Error ? caught.message : "Feedback could not start"
        }
      });
      setFeedbackState("failed");
    }
  }

  async function advance(countsAsReview: boolean) {
    if (!sessionId || !prompt) return;
    try {
      if (rating) {
        await dataClient.submitMemoryOutcome(sessionId, prompt.id, rating);
      } else if (calibration) {
        await dataClient.submitCalibrationOutcome(sessionId, prompt.id, calibration);
      }
      if (countsAsReview) setReviewedCount((c) => c + 1);
      const next = await dataClient.startReviewSession(contextId);
      setSessionId(next.session.id);
      setCard(next.card);
      setTotalDue(next.dueTotal);
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "Review session could not continue";
      if (/No due|no_due/i.test(message)) {
        setCard(undefined);
        setCompleted(true);
      } else {
        setLoadError(message);
      }
    }
  }

  function openReviewChat() {
    onOpenReviewChat?.({
      studyContextId: contextId,
      sessionId: sessionId ?? "",
      feedbackVerdictId: feedbackVerdict?.id,
      learnerResponsePayload: submittedPayload ?? undefined
    });
  }

  if (loading) {
    return <div className="panel loading-panel">Starting Review session...</div>;
  }

  if (loadError) {
    return (
      <div className="panel error-panel" role="alert" style={{ padding: "var(--s7)", textAlign: "center" }}>
        <h2 className="t-headline">Review unavailable</h2>
        <p className="muted measure" style={{ margin: "10px auto 0" }}>{loadError}</p>
        <button type="button" className="btn btn--accent" style={{ marginTop: "var(--s4)" }} onClick={onExit}>
          Back to Home
        </button>
      </div>
    );
  }

  if (total === 0 && !card) {
    return (
      <div className="panel" style={{ padding: "var(--s7)", textAlign: "center" }}>
        <h2 className="t-headline">Nothing due here</h2>
        <p className="muted measure" style={{ margin: "10px auto 0" }}>
          This context has no cards scheduled right now. Pick another context, or come back when something is due.
        </p>
        <button type="button" className="btn btn--accent" style={{ marginTop: "var(--s4)" }} onClick={onExit}>
          Back to Home
        </button>
      </div>
    );
  }

  if (done) {
    return (
      <div className="panel panel--raised lift" style={{ padding: "var(--s7)", textAlign: "center" }}>
        <span className="chip chip--accent"><Icon name="check" size={14} /> Session complete</span>
        <h2 className="t-headline" style={{ marginTop: "var(--s3)" }}>
          <span className="num">{reviewedCount}</span> {reviewedCount === 1 ? "card" : "cards"} reviewed
        </h2>
        <p className="muted measure" style={{ margin: "10px auto 0" }}>
          Your schedule updates with every memory outcome. Statistics and your Open Learner Model refresh on the next sync.
        </p>
        <button type="button" className="btn btn--accent" style={{ marginTop: "var(--s4)" }} onClick={onExit}>
          Back to Home
        </button>
      </div>
    );
  }

  const reviewCard = card!;
  const reviewPrompt = reviewCard.promptInstance;

  return (
    <div className="review-page">
      <div className="va-progress" style={{ width: `${(reviewedCount / total) * 100}%` }} aria-hidden="true" />
      <div className="review-session-bar between">
        <button type="button" className="btn btn--ghost btn--sm" onClick={onExit}>
          <Icon name="close" size={16} /> Exit session
        </button>
        <div className="row" style={{ gap: "var(--s2)", justifyContent: "flex-end", flexWrap: "wrap" }}>
          <button type="button" className="btn btn--ghost btn--sm review-chat-affordance" onClick={openReviewChat}>
            <Icon name="chat" size={15} /> Chat follow-up
          </button>
          <span className="chip review-phase">{phase}</span>
          <span className="faint num">{reviewedCount + 1} / {total} · {contextName}</span>
        </div>
      </div>

      <div className="vb-grid">
        <section className="rev-center stack" style={{ gap: "var(--s4)" }}>
          <form className="panel panel--raised lift review-card" onSubmit={submitResponse}>
            <div className="review-card__top">
              <p className="t-label">{reviewCard.concept}</p>
              <span className="chip">{promptKindLabel(reviewPrompt)}</span>
            </div>
            <h2 className="t-headline measure review-prompt">{reviewPrompt.promptText}</h2>
            <PromptResponseControl
              draft={draft}
              prompt={reviewPrompt}
              disabled={responseSubmitted}
              onDraftChange={setDraft}
            />
            <div className="review-action-row">
              <button type="submit" className="btn btn--accent review-primary-action" disabled={!canSubmit}>
                Submit answer
              </button>
              {validation && <p className="faint review-validation" role="status">{validation}</p>}
              {responseSubmitted && <span className="chip chip--accent">Learner response submitted</span>}
            </div>
          </form>

          {responseSubmitted && (
            <div className="review-flow stack" style={{ gap: "var(--s4)" }}>
              <FeedbackPanel
                scenario={feedbackScenario ?? reviewCard.feedbackScenario}
                state={feedbackState}
                submittedPayload={submittedPayload}
              />

              <div className="panel answer-panel">
                <div className="between" style={{ gap: "var(--s3)", alignItems: "flex-start" }}>
                  <div>
                    <p className="t-label">Expected answer</p>
                    {revealed ? (
                      <div className="reveal">
                        <p className="t-body measure answer-text">{reviewPrompt.answerKey.expected}</p>
                        {reviewPrompt.answerKey.acceptedVariants?.length ? (
                          <p className="faint answer-variants">
                            Also accepted: {reviewPrompt.answerKey.acceptedVariants.join("; ")}
                          </p>
                        ) : null}
                      </div>
                    ) : (
                      <p className="muted answer-text">Hidden until you choose to compare your response.</p>
                    )}
                  </div>
                  <button type="button" className="btn btn--sm" onClick={() => setRevealed((value) => !value)}>
                    {revealed ? "Hide answer" : "Reveal answer"}
                  </button>
                </div>
              </div>

              <div className="outcome-panel">
                <div>
                  <p className="t-label" style={{ marginBottom: "var(--s2)" }}>Memory outcome</p>
                  <div className="rating-row">
                    {MEMORY_RATINGS.map((r, i) => (
                      <button
                        key={r}
                        type="button"
                        className="rating"
                        aria-pressed={rating === r}
                        aria-label={`${r}, next review in ${reviewCard.intervals[r]}`}
                        onClick={() => setRating(r)}
                      >
                        <span className="k">{r}<span className="hint">{i + 1}</span></span>
                        <span className="iv num">{reviewCard.intervals[r]}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="calibration-block">
                  <p className="t-label" style={{ marginBottom: 4 }}>Prompt problem?</p>
                  <p className="faint" style={{ fontSize: "0.82rem", marginBottom: "var(--s2)" }}>
                    These record a calibration outcome and never change your memory schedule.
                  </p>
                  <div className="calib-list">
                    {CALIBRATION_REASONS.map((reason) => (
                      <button
                        key={reason}
                        type="button"
                        className="calib"
                        aria-pressed={calibration === reason}
                        onClick={() => setCalibration(reason)}
                      >
                        {reason}
                      </button>
                    ))}
                  </div>
                </div>

                {(rating || calibration) && (
                  <div className="between reveal outcome-submit" style={{ flexWrap: "wrap", gap: "var(--s3)" }}>
                    <span className="chip chip--accent">
                      {rating
                        ? `Memory: ${rating} · next in ${reviewCard.intervals[rating]} (FSRS)`
                        : `Calibration: ${calibration} · schedule unchanged`}
                    </span>
                    <button type="button" className="btn btn--accent" onClick={() => void advance(Boolean(rating))}>
                      {reviewedCount + 1 >= total ? "Finish session" : "Next card"} <Icon name="arrow-right" size={16} />
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </section>

        <aside className="rev-right stack" style={{ gap: "var(--s4)" }}>
          <div className="panel support-panel" style={{ padding: "var(--s4)" }}>
            <p className="t-label" style={{ marginBottom: "var(--s3)" }}>Tutor</p>
            {scaffoldStep === 0 ? (
              <p className="muted" style={{ fontSize: "0.9rem", marginBottom: "var(--s3)" }}>
                Try to recall first. I will scaffold the path before giving the final answer.
              </p>
            ) : (
              <div>
                {reviewCard.scaffold.slice(0, scaffoldStep).map((step) => (
                  <div key={step.move} className="scaffold-step">
                    <span className="scaffold-lead">
                      <span className="dot" aria-hidden="true" />
                      <span className="t-label" style={{ color: "var(--syn-accent)" }}>{MOVE_LABEL[step.move]}</span>
                    </span>
                    <p className="t-body" style={{ fontSize: "0.92rem" }}>{step.text}</p>
                  </div>
                ))}
              </div>
            )}
            {scaffoldStep < reviewCard.scaffold.length && (
              <button type="button" className="btn btn--block" style={{ marginTop: "var(--s3)" }} onClick={() => setScaffoldStep((s) => s + 1)}>
                {scaffoldStep === 0
                  ? "Get a hint"
                  : scaffoldStep >= reviewCard.scaffold.length - 1
                    ? "Reveal worked answer"
                    : "Go one step deeper"}
              </button>
            )}
          </div>

          <div className="panel support-panel" style={{ padding: "var(--s4)" }}>
            <p className="t-label" style={{ marginBottom: "var(--s2)" }}>Source</p>
            <span className={`chip ${reviewCard.classification === "Authority Set" ? "chip--accent" : ""}`}>
              <Icon name="source" size={14} /> {reviewCard.classification}
            </span>
            <p className="muted" style={{ fontSize: "0.86rem", marginTop: "var(--s2)" }}>{reviewCard.source}</p>
          </div>
        </aside>

        <aside className="rev-left stack" style={{ gap: "var(--s4)" }}>
          <div className="session-card">
            <p className="t-label">Session</p>
            <p className="t-title num" style={{ marginTop: 4 }}>{reviewedCount + 1} / {total}</p>
            <p className="faint num" style={{ fontSize: "0.82rem" }}>{reviewedCount} reviewed</p>
            <div className="session-dots" aria-label={`${reviewedCount + 1} of ${total} cards`}>
              {Array.from({ length: total }).map((_, queueIndex) => (
                <span
                  key={queueIndex}
                  className="session-dot"
                  data-state={queueIndex < reviewedCount ? "done" : queueIndex === reviewedCount ? "current" : "upcoming"}
                />
              ))}
            </div>
          </div>
          <div className="panel" style={{ padding: "var(--s4)" }}>
            <p className="t-label" style={{ marginBottom: "var(--s2)" }}>Memory state · FSRS</p>
            {(
              [
                ["State", reviewCard.fsrs.state],
                ["Due", reviewCard.fsrs.due],
                ["Reps", reviewCard.fsrs.reps],
                ["Lapses", reviewCard.fsrs.lapses],
                ["Stability", reviewCard.fsrs.stability != null ? `${reviewCard.fsrs.stability}d` : "-"],
                ["Difficulty", reviewCard.fsrs.difficulty != null ? String(reviewCard.fsrs.difficulty) : "-"]
              ] as const
            ).map(([k, v]) => (
              <div key={k} className="meta-row">
                <span className="muted" style={{ fontSize: "0.85rem" }}>{k}</span>
                <span className="num" style={{ fontSize: "0.85rem" }}>{v}</span>
              </div>
            ))}
            <p className="faint" style={{ fontSize: "0.74rem", marginTop: "var(--s2)" }}>What this card measures, made visible.</p>
          </div>
        </aside>
      </div>
    </div>
  );
}

function promptKindLabel(prompt: PromptInstance): string {
  if (prompt.promptKind === "choice") return "Choice";
  if (prompt.promptKind === "cloze") return "Cloze";
  return "Recall";
}

function PromptResponseControl({
  prompt,
  draft,
  disabled,
  onDraftChange
}: {
  readonly prompt: PromptInstance;
  readonly draft: ResponseDraft;
  readonly disabled: boolean;
  readonly onDraftChange: (draft: ResponseDraft) => void;
}) {
  if (prompt.promptKind === "choice") {
    const selected = draft.kind === "choice" ? draft.selectedOptionId : null;
    return (
      <div className="choice-list" role="radiogroup" aria-label="Choose an answer">
        {prompt.choices.map((choice) => (
          <button
            key={choice.id}
            type="button"
            className="choice-option"
            aria-pressed={selected === choice.id}
            disabled={disabled}
            onClick={() => onDraftChange({ kind: "choice", selectedOptionId: choice.id })}
          >
            <span className="choice-mark" aria-hidden="true" />
            <span>{choice.text}</span>
          </button>
        ))}
      </div>
    );
  }

  if (prompt.promptKind === "cloze") {
    return (
      <div className="cloze-editor">
        <ClozeText prompt={prompt} draft={draft} disabled={disabled} onDraftChange={onDraftChange} />
      </div>
    );
  }

  return (
    <label className="answer-input">
      <span className="t-label">Learner response</span>
      <textarea
        aria-label="Write your answer"
        disabled={disabled}
        placeholder="Write the answer before revealing it."
        rows={5}
        value={draft.kind === "text" ? draft.text : ""}
        onChange={(event) => onDraftChange({ kind: "text", text: event.target.value })}
      />
    </label>
  );
}

function ClozeText({
  prompt,
  draft,
  disabled,
  onDraftChange
}: {
  readonly prompt: Extract<PromptInstance, { readonly promptKind: "cloze" }>;
  readonly draft: ResponseDraft;
  readonly disabled: boolean;
  readonly onDraftChange: (draft: ResponseDraft) => void;
}) {
  const spans = useMemo(() => [...prompt.cloze.spans].sort((a, b) => a.start - b.start), [prompt.cloze.spans]);
  const answers = draft.kind === "cloze" ? draft.answers : {};
  let cursor = 0;

  return (
    <p className="cloze-text" aria-label="Fill in the blanks">
      {spans.map((span, index) => {
        const before = prompt.cloze.text.slice(cursor, span.start);
        cursor = span.end;
        return (
          <span key={span.id}>
            {before}
            <input
              aria-label={`Blank ${index + 1}`}
              disabled={disabled}
              value={answers[span.id] ?? ""}
              onChange={(event) =>
                onDraftChange({
                  kind: "cloze",
                  answers: { ...answers, [span.id]: event.target.value }
                })
              }
            />
          </span>
        );
      })}
      {prompt.cloze.text.slice(cursor)}
    </p>
  );
}

function FeedbackPanel({
  scenario,
  state,
  submittedPayload
}: {
  readonly scenario: ReviewFeedbackScenario;
  readonly state: FeedbackDisplayState;
  readonly submittedPayload: LearnerResponsePayload | null;
}) {
  const submittedSummary = submittedPayload ? summarizePayload(submittedPayload) : "No response submitted.";

  if (state === "idle") return null;

  return (
    <div className={`panel feedback-panel feedback-panel--${state}`} aria-live="polite">
      <div className="feedback-panel__top">
        <p className="t-label">Feedback</p>
        <span className="chip">{state === "pending" ? "Running" : stateLabel(state)}</span>
      </div>
      <p className="faint feedback-response">{submittedSummary}</p>
      {state === "pending" && (
        <div className="feedback-copy">
          <h3 className="t-title">Feedback pending</h3>
          <p className="muted">The local model is checking your response. Manual rating stays available if it is slow.</p>
        </div>
      )}
      {state === "failed" && scenario.result === "failed" && (
        <div className="feedback-copy">
          <h3 className="t-title">Feedback unavailable</h3>
          <p className="muted">{scenario.job.errorMessage ?? "The model could not produce a verdict."}</p>
          <span className="chip chip--accent">Manual rating available</span>
        </div>
      )}
      {state === "completed" && scenario.result === "completed" && (
        <VerdictBlock title="Feedback verdict" verdict={scenario.verdict} />
      )}
      {state === "late" && scenario.result === "late" && (
        <VerdictBlock title="Late feedback saved" verdict={scenario.verdict} late />
      )}
    </div>
  );
}

function VerdictBlock({
  title,
  verdict,
  late = false
}: {
  readonly title: string;
  readonly verdict: FeedbackVerdict;
  readonly late?: boolean;
}) {
  return (
    <div className="feedback-copy">
      <h3 className="t-title">{title}</h3>
      <p className="muted">{verdict.feedbackText}</p>
      {late && <p className="faint">The verdict arrived after manual rating and was stored as learning evidence.</p>}
      <div className="feedback-tags">
        <span className="chip">Correctness: {verdict.correctness}</span>
        {verdict.suggestedMemoryOutcome && <span className="chip chip--accent">Suggested: {verdict.suggestedMemoryOutcome}</span>}
      </div>
      {verdict.missingPieces.length > 0 && (
        <p className="faint">Missing: {verdict.missingPieces.join("; ")}</p>
      )}
    </div>
  );
}

function stateLabel(state: Exclude<FeedbackDisplayState, "idle">): string {
  if (state === "failed") return "Failed";
  if (state === "completed") return "Completed";
  if (state === "late") return "Late";
  return "Running";
}

function summarizePayload(payload: LearnerResponsePayload): string {
  if (payload.kind === "choice") return `Submitted option: ${payload.selectedOptionId}`;
  if (payload.kind === "cloze") return `Submitted blanks: ${payload.answers.map((answer) => answer.text || "-").join("; ")}`;
  return `Submitted answer: ${payload.text}`;
}
