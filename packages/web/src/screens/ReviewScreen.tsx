import { useEffect, useState } from "react";
import {
  CALIBRATION_REASONS,
  MEMORY_RATINGS,
  MOVE_LABEL,
  type CalibrationReason,
  type MemoryRating
} from "../data/model";
import { dataClient } from "../data/fixtures";
import { Icon } from "../components/Icon";

export function ReviewScreen({
  contextId,
  onExit
}: {
  readonly contextId: string;
  readonly onExit: () => void;
}) {
  const queue = dataClient.getReviewQueue(contextId);
  const context = dataClient.getContext(contextId);
  const total = queue.length;

  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [scaffoldStep, setScaffoldStep] = useState(0);
  const [rating, setRating] = useState<MemoryRating | null>(null);
  const [calibration, setCalibration] = useState<CalibrationReason | null>(null);
  const [reviewedCount, setReviewedCount] = useState(0);

  const done = index >= total;
  const card = done ? undefined : queue[index];
  const phase = !revealed ? "Prompt shown" : rating ? "Outcome selected" : "Rating pending";

  useEffect(() => {
    if (!card) return undefined;
    function onKey(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) return;
      if (!revealed && (event.key === " " || event.key === "Enter")) {
        event.preventDefault();
        setRevealed(true);
      } else if (revealed && !rating && ["1", "2", "3", "4"].includes(event.key)) {
        setRating(MEMORY_RATINGS[Number(event.key) - 1]);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [revealed, rating, card]);

  function advance(countsAsReview: boolean) {
    if (countsAsReview) setReviewedCount((c) => c + 1);
    setRevealed(false);
    setScaffoldStep(0);
    setRating(null);
    setCalibration(null);
    setIndex((i) => i + 1);
  }

  if (total === 0) {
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

  return (
    <div className="review-page">
      <div className="va-progress" style={{ width: `${(index / total) * 100}%` }} aria-hidden="true" />
      <div className="review-session-bar between">
        <button type="button" className="btn btn--ghost btn--sm" onClick={onExit}>
          <Icon name="close" size={16} /> Exit session
        </button>
        <div className="row" style={{ gap: "var(--s2)", justifyContent: "flex-end", flexWrap: "wrap" }}>
          <span className="chip review-phase">{phase}</span>
          <span className="faint num">{index + 1} / {total} · {context?.name}</span>
        </div>
      </div>

      <div className="vb-grid">
        {/* Center: the prompt and the outcome */}
        <section className="rev-center stack" style={{ gap: "var(--s4)" }}>
          <div className="panel panel--raised lift review-card">
            <div className="review-card__top">
              <p className="t-label">{reviewCard.concept}</p>
              <span className="chip">Retrieval</span>
            </div>
            <h2 className="t-headline measure review-prompt">{reviewCard.promptText}</h2>
            {!revealed ? (
              <button type="button" className="btn btn--accent review-primary-action" onClick={() => setRevealed(true)}>
                Reveal answer
              </button>
            ) : (
              <div className="reveal" style={{ marginTop: "var(--s4)" }}>
                <p className="t-label">Answer</p>
                <p className="t-body measure" style={{ fontSize: "1.12rem", marginTop: 6 }}>{reviewCard.expectedRecall}</p>
              </div>
            )}
          </div>

          {revealed && (
            <div className="reveal stack" style={{ gap: "var(--s4)" }}>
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

              <div>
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
                <div className="between reveal" style={{ flexWrap: "wrap", gap: "var(--s3)" }}>
                  <span className="chip chip--accent">
                    {rating
                      ? `Memory: ${rating} · next in ${reviewCard.intervals[rating]} (FSRS)`
                      : `Calibration: ${calibration} · schedule unchanged`}
                  </span>
                  <button type="button" className="btn btn--accent" onClick={() => advance(Boolean(rating))}>
                    {index + 1 >= total ? "Finish session" : "Next card"} <Icon name="arrow-right" size={16} />
                  </button>
                </div>
              )}
            </div>
          )}
        </section>

        {/* Right: tutor scaffold + provenance */}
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

        {/* Left: session + live FSRS state */}
        <aside className="rev-left stack" style={{ gap: "var(--s4)" }}>
          <div className="session-card">
            <p className="t-label">Session</p>
            <p className="t-title num" style={{ marginTop: 4 }}>{index + 1} / {total}</p>
            <p className="faint num" style={{ fontSize: "0.82rem" }}>{reviewedCount} reviewed</p>
            <div className="session-dots" aria-label={`${index + 1} of ${total} cards`}>
              {queue.map((queuedCard, queueIndex) => (
                <span
                  key={queuedCard.facetId}
                  className="session-dot"
                  data-state={queueIndex < index ? "done" : queueIndex === index ? "current" : "upcoming"}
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
                ["Stability", reviewCard.fsrs.stability != null ? `${reviewCard.fsrs.stability}d` : "—"],
                ["Difficulty", reviewCard.fsrs.difficulty != null ? String(reviewCard.fsrs.difficulty) : "—"]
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
