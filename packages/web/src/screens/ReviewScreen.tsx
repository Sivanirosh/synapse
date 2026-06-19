import { useMemo, type CSSProperties, type FormEvent } from "react";
import type { ChatTurnEvent, FeedbackVerdict, PromptInstance, TeachBackAttempt } from "@synapse/contracts";
import { useInterfaceText } from "../app/locale";
import { classifyCell, type CellFill } from "./insightsUtils";
import {
  CALIBRATION_REASONS,
  MEMORY_RATINGS,
  MOVE_LABEL,
  type CalibrationReason,
  type MemoryRating,
  type ReviewCard,
  type ReviewFeedbackScenario,
  type ScaffoldTurn
} from "../data/model";
import { Icon } from "../components/Icon";
import { InlineMessageText } from "../components/InlineMessageText";
import { AgentReadStrip } from "../components/AgentWaitingIndicator";
import { EmptyState, LoadingState, RecoveryNotice } from "../components/UxState";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { classifyRecovery } from "../data/recovery";
import {
  summarizePayload,
  type FeedbackDisplayState,
  type ResponseDraft
} from "../review/ReviewInteractionSession";
import { COMPLETE_CHECK_GLYPH, generateGeometricBurst, type GeometricBurstCluster } from "../review/reviewCelebration";
import { useReviewInteractionSession } from "../review/useReviewInteractionSession";

const REVIEW_FOLLOW_UP_SUGGESTIONS = [
  "Why was this missing?",
  "Give me a better memory cue",
  "Explain the gap simply"
] as const;

function sessionProgressCells(reviewed: number, total: number, cells = 5): readonly CellFill[] {
  const pct = total > 0 ? Math.round((reviewed / total) * 100) : 0;
  return Array.from({ length: cells }, (_, i) => classifyCell(i + 1, pct, cells));
}

function PixelStrip({
  base,
  extra,
  cells
}: {
  readonly base: string;
  readonly extra?: string;
  readonly cells: readonly CellFill[];
}) {
  return (
    <span className={extra ? `${base} ${extra}` : base} aria-hidden>
      {cells.map((cell, i) => (
        <span
          key={i}
          className={[
            `${base}__cell`,
            cell.state === "full" ? "is-filled" : "",
            cell.state === "partial" ? "is-partial" : ""
          ]
            .filter(Boolean)
            .join(" ")}
          style={cell.state === "partial" ? ({ "--pixel-fill-frac": String(cell.fraction) } as CSSProperties) : undefined}
        />
      ))}
    </span>
  );
}

function GeoMarkTick() {
  return (
    <div className="geo-mark geo-mark--tick" aria-hidden>
      <span className="geo-mark__cell is-on" />
      <span className="geo-mark__cell is-arm" />
      <span className="geo-mark__cell is-arm" />
      <span className="geo-mark__cell" />
      <span className="geo-mark__cell" />
      <span className="geo-mark__cell is-arm" />
    </div>
  );
}

function GeoMarkCorner({ variant = "default" }: { readonly variant?: "default" | "source" }) {
  const cells =
    variant === "source"
      ? (["is-arm", "is-on", "", ""] as const)
      : (["is-on", "is-arm", "", "is-arm"] as const);
  return (
    <div className="geo-mark geo-mark--corner" aria-hidden>
      {cells.map((state, i) => (
        <span key={i} className={["geo-mark__cell", state].filter(Boolean).join(" ")} />
      ))}
    </div>
  );
}

function ReviewCompleteMark() {
  return (
    <div
      className="review-complete__mark"
      style={{
        gridTemplateColumns: `repeat(${COMPLETE_CHECK_GLYPH.cols}, 8px)`,
        gridTemplateRows: `repeat(${COMPLETE_CHECK_GLYPH.rows}, 8px)`
      }}
      aria-hidden
    >
      {COMPLETE_CHECK_GLYPH.cells.map((cell) => (
        <span
          key={`${cell.r}-${cell.c}`}
          className="review-complete__mark-cell is-on"
          style={{
            gridRow: cell.r + 1,
            gridColumn: cell.c + 1,
            "--stroke-i": cell.order
          } as CSSProperties}
        />
      ))}
    </div>
  );
}

function ReviewCompleteGeometry({ clusters }: { readonly clusters: readonly GeometricBurstCluster[] }) {
  return (
    <div className="review-geo-burst" aria-hidden>
      {clusters.map((cluster, i) => (
        <span
          key={i}
          className="review-geo-burst__cluster"
          style={{
            "--tx": `${cluster.tx}px`,
            "--ty": `${cluster.ty}px`,
            "--rot": `${cluster.rot}deg`,
            "--cols": cluster.cols,
            "--rows": cluster.rows,
            "--delay": `${cluster.delay}ms`,
            "--dur": `${cluster.dur}ms`
          } as CSSProperties}
        >
          {cluster.cells.map((state, j) => (
            <span
              key={j}
              className={[
                "review-geo-burst__cell",
                state === "on" ? "is-on" : "",
                state === "arm" ? "is-arm" : ""
              ]
                .filter(Boolean)
                .join(" ")}
            />
          ))}
        </span>
      ))}
    </div>
  );
}

export function ReviewScreen({
  contextId,
  onExit
}: {
  readonly contextId: string;
  readonly onExit: () => void;
}) {
  const text = useInterfaceText();
  const { state, view, commands, manualUnlocked } = useReviewInteractionSession({ contextId });
  const {
    contextName,
    card,
    scaffoldStep,
    rating,
    memoryOutcomeSource,
    outcomeOverrideOpen,
    promptProblemOpen,
    calibration,
    reviewedCount,
    feedbackState,
    submittedPayload,
    draft,
    feedbackVerdict,
    feedbackScenario,
    followUpTurns,
    followUpDraft,
    followUpSending,
    followUpError
  } = state;
  const { status, done, total, responseSubmitted, phase, validation, canSubmit, availableActions } = view;
  const geoBurst = useMemo(() => generateGeometricBurst(22, reviewedCount), [reviewedCount]);

  function submitResponse(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void commands.submitResponse();
  }

  function submitTeachBack(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void commands.submitTeachBackExplanation();
  }

  if (status === "loading") {
    return <LoadingState title={text.message("review.loadingTitle")} body={text.message("review.loadingBody")} />;
  }

  if (status === "error") {
    return (
      <RecoveryNotice
        kind={classifyRecovery({ area: "dashboard", message: state.loadError })}
        detail={state.loadError}
        onRetry={() => window.location.reload()}
      />
    );
  }

  if (status === "empty") {
    return (
      <EmptyState
        title={text.message("review.nothingDueTitle")}
        body={text.message("review.nothingDueBody")}
        action={<Button type="button" onClick={onExit}>{text.message("common.backToHome")}</Button>}
      />
    );
  }

  if (done) {
    return (
      <div className="review-complete-stage">
        <div className="review-complete-wrap">
        <div className="review-complete-glow" aria-hidden />
        <article className="review-complete is-ready">
          <div className="review-complete__mark-wrap">
            <ReviewCompleteGeometry clusters={geoBurst} />
            <ReviewCompleteMark />
          </div>
          <Badge variant="secondary" className="review-complete-enter gap-1.5" style={{ "--enter-i": 0 } as CSSProperties}>
            <Icon name="check" size={13} /> {text.message("review.sessionComplete")}
          </Badge>
          <h2 className="review-complete-enter review-complete__title num" style={{ "--enter-i": 1 } as CSSProperties}>
            {reviewedCount} {text.message("common.card", { count: reviewedCount })} reviewed
          </h2>
          <p className="review-complete-enter review-complete__body" style={{ "--enter-i": 2 } as CSSProperties}>
            Your schedule updates after each rating. Insights refresh on the next sync.
          </p>
          <Button type="button" className="review-complete-enter review-complete__cta" style={{ "--enter-i": 3 } as CSSProperties} onClick={onExit}>
            {text.message("common.backToHome")}
          </Button>
        </article>
        </div>
      </div>
    );
  }

  const reviewCard = card!;
  const reviewPrompt = reviewCard.promptInstance;
  const canStartFollowUp = availableActions.canStartFollowUp;
  // Manual evaluation is hidden while the model runs, and unlocked once the
  // verdict lands (completed/failed/late) or the max wait passes.
  const showOutcome = feedbackState !== "pending" || manualUnlocked;

  return (
    <div className="review-page">
      <div className="va-progress" style={{ width: `${(reviewedCount / total) * 100}%` }} aria-hidden="true" />

      <div className="review-session-bar between">
        <Button type="button" variant="ghost" size="sm" className="gap-1.5" onClick={onExit}>
          <Icon name="close" size={16} /> {text.message("review.exitSession")}
        </Button>
        <div className="review-session-bar__meta">
          <Badge variant="outline" className="review-phase">{phase}</Badge>
          <span className="faint num review-session-count">
            <PixelStrip
              base="pixel-strip"
              extra="pixel-strip--session"
              cells={sessionProgressCells(reviewedCount, total)}
            />
            {reviewedCount + 1} / {total} · {contextName}
          </span>
        </div>
      </div>

      <div className="review-desk">
        <header className="review-ask">
          <GeoMarkTick />
          <p className="review-eyebrow">{reviewCard.concept}</p>
          <h1 className="review-question">{reviewPrompt.promptText}</h1>
        </header>

        <div className="review-body">
          <section className="review-conv">
            {!responseSubmitted ? (
              <>
                <TeachBackPanel
                  attempt={state.teachBackAttempt}
                  draft={state.teachBackDraft}
                  starting={state.teachBackStarting}
                  submitting={state.teachBackSubmitting}
                  summarizing={state.teachBackSummarizing}
                  gapProposing={state.teachBackGapProposing}
                  gapProposal={state.teachBackGapProposal}
                  error={state.teachBackError}
                  onStart={() => void commands.startTeachBack()}
                  onDraftChange={commands.setTeachBackDraft}
                  onSubmit={submitTeachBack}
                  onComplete={() => void commands.completeTeachBackAttempt()}
                  onProposeGap={() => void commands.proposeTeachBackGapCandidate()}
                />
                <form className="review-answer" onSubmit={submitResponse}>
                  <PromptResponseControl
                    draft={draft}
                    prompt={reviewPrompt}
                    disabled={responseSubmitted}
                    onDraftChange={commands.setDraft}
                  />
                  <div className="review-action-row">
                    <Button type="submit" className="gap-1.5" disabled={!canSubmit}>
                      {text.message("review.submitAnswer")} <Icon name="arrow-right" size={16} />
                    </Button>
                    {validation && <p className="faint review-validation" role="status">{validation}</p>}
                  </div>
                </form>
              </>
            ) : (
              <>
                <div className="review-thread" role="log" aria-live="polite">
                  <article className="review-msg review-msg--me">
                    <div className="review-bubble">
                      {submittedPayload ? summarizePayload(submittedPayload) : text.message("review.answerSubmittedNone")}
                    </div>
                  </article>

                  <FeedbackMessage
                    scenario={feedbackScenario ?? reviewCard.feedbackScenario}
                    state={feedbackState}
                    waitElapsed={manualUnlocked}
                  />

                  {canStartFollowUp && followUpTurns.length === 0 && (
                    <article className="review-msg review-msg--sy">
                      <span className="review-avatar" aria-hidden="true">Sy</span>
                      <div className="review-bubble review-bubble--sy">
                        <p className="chat-meta">{text.message("review.groundedTutor")}</p>
                        <p>
                          {text.message("review.tutorIntro")}
                        </p>
                      </div>
                    </article>
                  )}

                  {followUpTurns.map((turn) => (
                    <article
                      key={turn.id}
                      className={`review-msg review-msg--${turn.role === "learner" ? "me" : "sy"}`}
                    >
                      {turn.role === "assistant" && <span className="review-avatar" aria-hidden="true">Sy</span>}
                      <div className={`review-bubble ${turn.role === "assistant" ? "review-bubble--sy" : ""}`}>
                        <InlineMessageText text={turn.text} />
                        {turn.events && <ChatEventChips events={turn.events} />}
                      </div>
                    </article>
                  ))}

                  {followUpSending && <FollowUpWaitingMessage />}
                </div>

                {canStartFollowUp && (
                  <FollowUpComposer
                    turnsEmpty={followUpTurns.length === 0}
                    draft={followUpDraft}
                    sending={followUpSending}
                    error={followUpError}
                    onDraftChange={commands.setFollowUpDraft}
                    onSend={(message) => void commands.sendReviewFollowUp(message)}
                  />
                )}

                {showOutcome && (
                  <MemoryOutcomeDock
                    card={reviewCard}
                    rating={rating}
                    memoryOutcomeSource={memoryOutcomeSource}
                    calibration={calibration}
                    overrideOpen={outcomeOverrideOpen}
                    promptProblemOpen={promptProblemOpen}
                    reviewedCount={reviewedCount}
                    total={total}
                    onToggleOverride={commands.toggleOutcomeOverride}
                    onTogglePromptProblem={commands.togglePromptProblem}
                    onSetRating={commands.setRating}
                    onSetCalibration={commands.setCalibration}
                    onAdvance={() => void commands.advance()}
                  />
                )}
              </>
            )}
          </section>

          <aside className="review-margin" aria-label={text.message("review.cardContext")}>
            <ScaffoldNote
              card={reviewCard}
              scaffoldStep={scaffoldStep}
              onAdvanceScaffold={commands.advanceScaffold}
            />

            {feedbackVerdict && (
              <div className="review-note">
                <span className="review-note-k">{text.message("review.verdict")}</span>
                <span className={`review-verdict review-verdict--${feedbackVerdict.correctness}`}>
                  {formatCorrectness(feedbackVerdict.correctness)}
                </span>
                {feedbackVerdict.suggestedMemoryOutcome && (
                  <p className="review-note-sub">Suggested: {feedbackVerdict.suggestedMemoryOutcome}</p>
                )}
              </div>
            )}

            <div className="review-note review-note--anchored">
              <GeoMarkCorner variant="source" />
              <span className="review-note-k">{text.message("common.source")}</span>
              <Badge variant={reviewCard.classification === "Authority Set" ? "secondary" : "outline"} className="w-fit gap-1.5">
                <Icon name="source" size={13} /> {reviewCard.classification}
              </Badge>
              <p className="review-note-sub">{reviewCard.source}</p>
            </div>

            <details className="review-note developer-diagnostics">
              <summary>{text.message("common.developerDiagnostics")}</summary>
              <div className="review-statline"><span>{text.message("review.schedulerState")}</span><span className="num">{reviewCard.fsrs.state}</span></div>
              <div className="review-statline"><span>{text.message("decks.due")}</span><span className="num">{reviewCard.fsrs.due}</span></div>
              <div className="review-statline">
                <span>{text.message("review.stability")}</span>
                <span className="num">{reviewCard.fsrs.stability != null ? `${reviewCard.fsrs.stability}d` : "-"}</span>
              </div>
              <div className="review-statline"><span>{text.message("review.session")}</span><span className="num">{reviewedCount + 1} / {total}</span></div>
            </details>
          </aside>
        </div>
      </div>
    </div>
  );
}

function ScaffoldNote({
  card,
  scaffoldStep,
  onAdvanceScaffold
}: {
  readonly card: ReviewCard;
  readonly scaffoldStep: number;
  readonly onAdvanceScaffold: () => void;
}) {
  const text = useInterfaceText();
  const steps = card.scaffold.filter(isStudyScaffoldMove);

  return (
    <div className="review-note review-note--anchored review-tutor">
      <GeoMarkCorner />
      <span className="review-note-k">{text.message("review.tutor")}</span>
      {scaffoldStep === 0 ? (
        <p className="review-note-sub">
          {text.message("review.scaffoldHint")}
        </p>
      ) : (
        <div className="review-scaffold">
          {steps.slice(0, scaffoldStep).map((step) => (
            <div key={step.move} className="review-scaffold-step">
              <span className="review-scaffold-lead">
                <span className="dot" aria-hidden="true" />
                <span className="review-note-k review-scaffold-move">{MOVE_LABEL[step.move]}</span>
              </span>
              <p className="review-note-sub">{step.text}</p>
            </div>
          ))}
        </div>
      )}
      {scaffoldStep < steps.length && (
        <Button type="button" variant="outline" size="sm" className="w-full" onClick={onAdvanceScaffold}>
          {scaffoldStep === 0 ? text.message("review.getHint") : text.message("review.deeperHint")}
        </Button>
      )}
    </div>
  );
}

function MemoryOutcomeDock({
  card,
  rating,
  memoryOutcomeSource,
  calibration,
  overrideOpen,
  promptProblemOpen,
  reviewedCount,
  total,
  onToggleOverride,
  onTogglePromptProblem,
  onSetRating,
  onSetCalibration,
  onAdvance
}: {
  readonly card: ReviewCard;
  readonly rating: MemoryRating | null;
  readonly memoryOutcomeSource: "agent" | "learner" | null;
  readonly calibration: CalibrationReason | null;
  readonly overrideOpen: boolean;
  readonly promptProblemOpen: boolean;
  readonly reviewedCount: number;
  readonly total: number;
  readonly onToggleOverride: () => void;
  readonly onTogglePromptProblem: () => void;
  readonly onSetRating: (rating: MemoryRating) => void;
  readonly onSetCalibration: (calibration: CalibrationReason) => void;
  readonly onAdvance: () => void;
}) {
  const text = useInterfaceText();
  const agentCall = memoryOutcomeSource === "agent" && rating ? rating : null;
  const showOverrideControls = overrideOpen || !agentCall;
  const nextLabel = reviewedCount + 1 >= total ? text.message("review.finishSession") : text.message("review.nextCard");
  const submitLabel = agentCall ? `Accept ${agentCall}` : nextLabel;

  return (
    <div className="review-outcome" aria-label={text.message("review.howRemembered")}>
      <div className="review-outcome__head">
        <div>
          <span className="review-note-k">{text.message("review.howRemembered")}</span>
          {agentCall ? (
            <p className="review-outcome__call">{text.message("review.suggestedRating")} <b>{agentCall}</b> · next in {card.intervals[agentCall]}</p>
          ) : rating ? (
            <p className="review-outcome__call">{text.message("review.yourRating")} <b>{rating}</b> · next in {card.intervals[rating]}</p>
          ) : calibration ? (
            <p className="review-outcome__call">Prompt feedback: {calibration} · schedule unchanged</p>
          ) : (
            <p className="muted review-outcome__hint">{text.message("review.manualRatingHint")}</p>
          )}
        </div>
        {agentCall && (
          <Button type="button" variant="outline" size="sm" aria-expanded={overrideOpen} onClick={onToggleOverride}>
            {overrideOpen ? "Hide override" : "Override"}
          </Button>
        )}
      </div>

      {showOverrideControls && (
        <div className="review-outcome__controls">
          <div className="review-rate-grid" role="group" aria-label={text.message("review.memoryRating")}>
            {MEMORY_RATINGS.map((r, i) => (
              <button
                key={r}
                type="button"
                className={`review-rate ${rating === r ? "review-rate--on" : ""}`}
                aria-pressed={rating === r}
                aria-label={`${r}, next review in ${card.intervals[r]}`}
                onClick={() => onSetRating(r)}
              >
                <b>{r}<span className="review-rate__hint">{i + 1}</span></b>
                <span className="num review-rate__iv">{card.intervals[r]}</span>
              </button>
            ))}
          </div>

          <div className="review-flag-row">
            <button
              type="button"
              className="review-flag"
              aria-expanded={promptProblemOpen}
              onClick={onTogglePromptProblem}
            >
              <Icon name={promptProblemOpen ? "close" : "flag"} size={14} />
              {promptProblemOpen ? text.message("review.promptProblemHide") : text.message("review.promptProblem")}
            </button>
            {promptProblemOpen && (
              <div className="review-calib">
                <p className="faint">{text.message("review.calibrationNoSchedule")}</p>
                <div className="review-calib-list">
                  {CALIBRATION_REASONS.map((reason) => (
                    <button
                      key={reason}
                      type="button"
                      className={`review-calib-chip ${calibration === reason ? "review-calib-chip--on" : ""}`}
                      aria-pressed={calibration === reason}
                      onClick={() => onSetCalibration(reason)}
                    >
                      {reason}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {(rating || calibration) && (
        <div className="review-outcome__submit">
          <span className="faint num">
            {rating
                ? `${rating} · next in ${card.intervals[rating]}`
              : `${calibration} · schedule unchanged`}
          </span>
          <Button type="button" className="gap-1.5" onClick={onAdvance}>
            {submitLabel} <Icon name="arrow-right" size={16} />
          </Button>
        </div>
      )}
    </div>
  );
}

function TeachBackPanel({
  attempt,
  draft,
  starting,
  submitting,
  summarizing,
  gapProposing,
  gapProposal,
  error,
  onStart,
  onDraftChange,
  onSubmit,
  onComplete,
  onProposeGap
}: {
  readonly attempt: TeachBackAttempt | null;
  readonly draft: string;
  readonly starting: boolean;
  readonly submitting: boolean;
  readonly summarizing: boolean;
  readonly gapProposing: boolean;
  readonly gapProposal: { readonly candidate: { readonly id: string; readonly expectedRecall: string }; readonly reason: string } | null;
  readonly error: string | null;
  readonly onStart: () => void;
  readonly onDraftChange: (draft: string) => void;
  readonly onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  readonly onComplete: () => void;
  readonly onProposeGap: () => void;
}) {
  const text = useInterfaceText();
  const canRespond = attempt && attempt.status !== "turn_cap_reached" && attempt.status !== "completed" && attempt.turns.at(-1)?.role !== "learner";
  const canComplete = attempt && !attempt.summary && attempt.status === "turn_cap_reached";
  const canProposeGap = attempt?.summary && attempt.summary.missingPieces.length > 0 && !gapProposal;
  return (
    <section className="review-teach-back" aria-label={text.message("review.teachBackMode")}>
      {!attempt ? (
        <div className="review-bubble review-bubble--sy">
          <p className="chat-meta">{text.message("review.teachBackMode")}</p>
          <p>{text.message("review.teachBackIntro")}</p>
          <Button type="button" variant="outline" className="gap-1.5" onClick={onStart} disabled={starting}>
            <Icon name="chat" size={15} /> {starting ? text.message("review.teachBackStarting") : text.message("review.teachBackStart")}
          </Button>
        </div>
      ) : (
        <div className="review-thread" role="log" aria-live="polite">
          <article className="review-msg review-msg--sy">
            <span className="review-avatar" aria-hidden="true">Sy</span>
            <div className="review-bubble review-bubble--sy">
              <p className="chat-meta">{text.message("review.teachBackMode")}</p>
              <p>{attempt.prompt}</p>
            </div>
          </article>
          {attempt.turns.map((turn) => (
            <article
              key={turn.id}
              className={`review-msg review-msg--${turn.role === "learner" ? "me" : "sy"}`}
            >
              {turn.role === "assistant" && <span className="review-avatar" aria-hidden="true">Sy</span>}
              <div className={`review-bubble ${turn.role === "assistant" ? "review-bubble--sy" : ""}`}>
                <InlineMessageText text={turn.text} />
              </div>
            </article>
          ))}
          {canRespond && (
            <form className="review-follow-up" onSubmit={onSubmit}>
              <label className="sr-only" htmlFor="teach-back-explanation">{text.message("review.teachBackExplanation")}</label>
              <textarea
                id="teach-back-explanation"
                aria-label={text.message("review.teachBackExplanation")}
                value={draft}
                onChange={(event) => onDraftChange(event.target.value)}
                placeholder={text.message("review.teachBackPlaceholder")}
                disabled={submitting}
              />
              <Button type="submit" disabled={!draft.trim() || submitting}>
                {submitting ? text.message("review.teachBackSending") : text.message("review.teachBackSend")}
              </Button>
            </form>
          )}
          {attempt.status === "turn_cap_reached" && (
            <article className="review-msg review-msg--sy">
              <span className="review-avatar" aria-hidden="true">Sy</span>
              <div className="review-bubble review-bubble--sy">
                <p>{text.message("review.teachBackCapReached")}</p>
                {canComplete && (
                  <Button type="button" variant="outline" onClick={onComplete} disabled={summarizing}>
                    {summarizing ? text.message("review.teachBackSummarizing") : text.message("review.teachBackSummaryRequest")}
                  </Button>
                )}
              </div>
            </article>
          )}
          {attempt.summary && (
            <article className="review-msg review-msg--sy review-msg--summary">
              <span className="review-avatar" aria-hidden="true">Sy</span>
              <div className="review-bubble review-bubble--sy">
                <p className="chat-meta">{text.message("review.teachBackSummaryTitle")}</p>
                <InlineMessageText text={attempt.summary.summaryText} />
                <dl className="review-teach-back-summary">
                  <dt>{text.message("review.teachBackExplainedWell")}</dt>
                  <dd>{attempt.summary.explainedWell.join(" · ")}</dd>
                  <dt>{text.message("review.teachBackMissingPieces")}</dt>
                  <dd>{attempt.summary.missingPieces.length > 0 ? attempt.summary.missingPieces.join(" · ") : text.message("review.teachBackNoMissingPieces")}</dd>
                  {attempt.summary.suggestedMemoryOutcome && (
                    <>
                      <dt>{text.message("review.teachBackSuggestedOutcome")}</dt>
                      <dd>{text.message("review.teachBackSuggestedOutcomeValue", { rating: attempt.summary.suggestedMemoryOutcome })}</dd>
                    </>
                  )}
                </dl>
                {canProposeGap && (
                  <Button type="button" variant="outline" onClick={onProposeGap} disabled={gapProposing}>
                    {gapProposing ? text.message("review.teachBackGapProposing") : text.message("review.teachBackGapPropose")}
                  </Button>
                )}
                {gapProposal && (
                  <p className="review-validation" role="status">
                    {text.message("review.teachBackGapProposed", { expectedRecall: gapProposal.candidate.expectedRecall })}
                  </p>
                )}
              </div>
            </article>
          )}
        </div>
      )}
      {error && <p className="review-validation" role="alert">{error}</p>}
    </section>
  );
}

function FeedbackMessage({
  scenario,
  state,
  waitElapsed
}: {
  readonly scenario: ReviewFeedbackScenario;
  readonly state: FeedbackDisplayState;
  readonly waitElapsed: boolean;
}) {
  const text = useInterfaceText();
  if (state === "idle") return null;

  const pending = state === "pending";

  return (
    <article className={`review-msg review-msg--sy ${pending ? "review-msg--waiting" : ""}`}>
      <span className="review-avatar" aria-hidden="true">Sy</span>
      <div className="review-bubble review-bubble--sy">
        <p className="chat-meta">{text.message("review.groundedTutor")}</p>
        {pending && (
          <div className="review-waiting" role="status" aria-live="polite">
            <p className="review-waiting__text">
              {waitElapsed
                ? "Still reading the source. Rate it from memory whenever you like, the verdict is saved when it lands."
                : text.message("review.readingAnswer")}
            </p>
            <AgentReadStrip />
          </div>
        )}
        {state === "failed" && scenario.result === "failed" && (
          <>
            <RecoveryNotice
              kind="feedback_failed"
              detail={scenario.job.errorMessage ?? "The Local Model was unavailable."}
              compact
            />
          </>
        )}
        {state === "completed" && scenario.result === "completed" && <VerdictBody verdict={scenario.verdict} />}
        {state === "late" && scenario.result === "late" && <VerdictBody verdict={scenario.verdict} late />}
      </div>
    </article>
  );
}

function FollowUpWaitingMessage() {
  const text = useInterfaceText();

  return (
    <article className="review-msg review-msg--sy review-msg--waiting">
      <span className="review-avatar" aria-hidden="true">Sy</span>
      <div className="review-bubble review-bubble--sy">
        <p className="chat-meta">{text.message("review.groundedTutor")}</p>
        <div className="review-waiting" role="status" aria-live="polite">
          <p className="review-waiting__text">{text.message("review.readingFollowUp")}</p>
          <AgentReadStrip />
        </div>
      </div>
    </article>
  );
}

function VerdictBody({ verdict, late = false }: { readonly verdict: FeedbackVerdict; readonly late?: boolean }) {
  const text = useInterfaceText();
  return (
    <div className="review-verdict-body">
      <p>{verdict.feedbackText}</p>
      {verdict.missingPieces.length > 0 && (
        <div className="review-verdict-section">
          <p className="review-sublabel">{text.message("review.stillMissing")}</p>
          <ul className="review-missing">
            {verdict.missingPieces.map((piece) => <li key={piece}>{piece}</li>)}
          </ul>
        </div>
      )}
      {verdict.misconceptionTags.length > 0 && (
        <div className="review-verdict-section">
          <p className="review-sublabel">{text.message("review.misconceptions")}</p>
          <div className="review-tags">
            {verdict.misconceptionTags.map((tag) => <Badge key={tag} variant="outline">{tag}</Badge>)}
          </div>
        </div>
      )}
      <div className="review-tags review-evidence">
        <Badge variant="secondary">{text.message("review.feedbackSaved")}</Badge>
        <details className="developer-diagnostics developer-diagnostics--inline">
          <summary>{text.message("common.developerDiagnostics")}</summary>
          <Badge variant="outline">Model: {verdict.model.model}</Badge>
          {verdict.sourceAnchorIds.length > 0 && <Badge variant="outline">{verdict.sourceAnchorIds.length} source anchors</Badge>}
        </details>
      </div>
      {late && <p className="faint">{text.message("review.feedbackLateSaved")}</p>}
    </div>
  );
}

function FollowUpComposer({
  turnsEmpty,
  draft,
  sending,
  error,
  onDraftChange,
  onSend
}: {
  readonly turnsEmpty: boolean;
  readonly draft: string;
  readonly sending: boolean;
  readonly error: string | null;
  readonly onDraftChange: (value: string) => void;
  readonly onSend: (message: string) => void;
}) {
  const text = useInterfaceText();
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSend(draft);
  }

  return (
    <div className="review-followup">
      {turnsEmpty && (
        <div className="review-suggest" aria-label={text.message("review.suggestedFollowUps")}>
          {REVIEW_FOLLOW_UP_SUGGESTIONS.map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              className="review-suggestion"
              disabled={sending}
              onClick={() => onSend(suggestion)}
            >
              {suggestion}
            </button>
          ))}
        </div>
      )}
      {error && <p className="review-error" role="alert">{error}</p>}
      <form className="review-composer" onSubmit={submit}>
        <textarea
          aria-label={text.message("review.followUpLabel")}
          placeholder={text.message("review.followUpPlaceholder")}
          rows={2}
          value={draft}
          disabled={sending}
          onChange={(event) => onDraftChange(event.target.value)}
        />
        <button type="submit" className="review-send" disabled={!draft.trim() || sending} aria-label={text.message("chat.send")}>
          <Icon name="arrow-right" size={16} />
        </button>
      </form>
    </div>
  );
}

function ChatEventChips({ events }: { readonly events: readonly ChatTurnEvent[] }) {
  const labels = events.flatMap((event) => chatEventLabels(event));

  if (!labels.length) return null;

  return (
    <div className="review-tags review-turn-events">
      {labels.map((label, index) => <Badge key={`${label}_${index}`} variant="outline">{label}</Badge>)}
    </div>
  );
}

function isStudyScaffoldMove(step: ScaffoldTurn): boolean {
  return step.move === "hint" || step.move === "socratic_question";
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
  const text = useInterfaceText();
  if (prompt.promptKind === "choice") {
    const selected = draft.kind === "choice" ? draft.selectedOptionId : null;
    return (
      <div className="choice-list" role="radiogroup" aria-label={text.message("review.chooseAnswer")}>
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
      <span className="review-note-k">{text.message("review.writeAnswer")}</span>
      <textarea
        aria-label={text.message("review.writeAnswer")}
        disabled={disabled}
        placeholder={text.message("review.answerPlaceholder")}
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
  const text = useInterfaceText();
  const spans = useMemo(() => [...prompt.cloze.spans].sort((a, b) => a.start - b.start), [prompt.cloze.spans]);
  const answers = draft.kind === "cloze" ? draft.answers : {};
  let cursor = 0;

  return (
    <p className="cloze-text" aria-label={text.message("review.fillBlanks")}>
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

function formatCorrectness(correctness: FeedbackVerdict["correctness"]): string {
  if (correctness === "unjudgeable") return "Unjudgeable";
  return correctness[0]!.toUpperCase() + correctness.slice(1);
}

function chatEventLabels(event: ChatTurnEvent): readonly string[] {
  if (event.kind === "tool-result") return [event.toolName === "sourceContext.read" ? "Read Sources" : "Checked study data"];
  if (event.kind === "proposal") return ["Draft Card idea", "Approval required"];
  if (event.kind === "approval-request") return ["Approval required"];
  if (event.kind === "tutor-turn") return ["Tutor move"];
  return [];
}
