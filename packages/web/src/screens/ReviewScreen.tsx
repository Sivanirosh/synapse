import { useMemo, type FormEvent } from "react";
import type { ChatTurnEvent, FeedbackVerdict, PromptInstance } from "@synapse/contracts";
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
import { EmptyState, LoadingState, RecoveryNotice } from "../components/UxState";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { classifyRecovery } from "../data/recovery";
import {
  isOpenResponsePayload,
  summarizePayload,
  type FeedbackDisplayState,
  type ResponseDraft
} from "../review/ReviewInteractionSession";
import { useReviewInteractionSession } from "../review/useReviewInteractionSession";

const REVIEW_FOLLOW_UP_SUGGESTIONS = [
  "Why was this missing?",
  "Give me a better memory cue",
  "Explain the gap simply"
] as const;

export function ReviewScreen({
  contextId,
  onExit
}: {
  readonly contextId: string;
  readonly onExit: () => void;
}) {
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
  const { status, done, total, responseSubmitted, phase, validation, canSubmit } = view;

  function submitResponse(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void commands.submitResponse();
  }

  if (status === "loading") {
    return <LoadingState title="Finding your next Review Card" body="Synapse is checking what is Due in this Deck." />;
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
        title="Nothing Due here"
        body="This Deck has no Review Cards ready right now. Add Source material, or come back when the next review opens."
        action={<Button type="button" onClick={onExit}>Back to Home</Button>}
      />
    );
  }

  if (done) {
    return (
      <div className="mx-auto mt-12 w-full max-w-[480px]">
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
            <Badge variant="secondary" className="gap-1.5"><Icon name="check" size={13} /> Session complete</Badge>
            <h2 className="text-2xl font-semibold tracking-tight text-foreground">
              <span className="tabular-nums">{reviewedCount}</span> {reviewedCount === 1 ? "card" : "cards"} reviewed
            </h2>
            <p className="max-w-prose text-muted-foreground">
              Your schedule updates after each memory rating. Insights refresh on the next sync.
            </p>
            <Button type="button" className="mt-2" onClick={onExit}>Back to Home</Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const reviewCard = card!;
  const reviewPrompt = reviewCard.promptInstance;
  const canStartFollowUp = Boolean(
    feedbackVerdict && submittedPayload && isOpenResponsePayload(submittedPayload)
  );
  // Manual evaluation is hidden while the model runs, and unlocked once the
  // verdict lands (completed/failed/late) or the max wait passes.
  const showOutcome = feedbackState !== "pending" || manualUnlocked;

  return (
    <div className="review-page">
      <div className="va-progress" style={{ width: `${(reviewedCount / total) * 100}%` }} aria-hidden="true" />

      <div className="review-session-bar between">
        <Button type="button" variant="ghost" size="sm" className="gap-1.5" onClick={onExit}>
          <Icon name="close" size={16} /> Exit session
        </Button>
        <div className="row" style={{ gap: "var(--s2)", justifyContent: "flex-end", flexWrap: "wrap" }}>
          <Badge variant="outline" className="review-phase">{phase}</Badge>
          <span className="faint num" style={{ fontSize: "0.84rem" }}>{reviewedCount + 1} / {total} · {contextName}</span>
        </div>
      </div>

      <div className="review-desk">
        <header className="review-ask">
          <p className="review-eyebrow">{reviewCard.concept} · {promptKindLabel(reviewPrompt)}</p>
          <h1 className="review-question">{reviewPrompt.promptText}</h1>
        </header>

        <div className="review-body">
          <section className="review-conv">
            {!responseSubmitted ? (
              <form className="review-answer" onSubmit={submitResponse}>
                <PromptResponseControl
                  draft={draft}
                  prompt={reviewPrompt}
                  disabled={responseSubmitted}
                  onDraftChange={commands.setDraft}
                />
                <div className="review-action-row">
                  <Button type="submit" className="gap-1.5" disabled={!canSubmit}>
                    Submit answer <Icon name="arrow-right" size={16} />
                  </Button>
                  {validation && <p className="faint review-validation" role="status">{validation}</p>}
                </div>
              </form>
            ) : (
              <>
                <div className="review-thread" role="log" aria-live="polite">
                  <article className="review-msg review-msg--me">
                    <div className="review-bubble">
                      {submittedPayload ? summarizePayload(submittedPayload) : "No response submitted."}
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
                        <p className="chat-meta">Grounded tutor</p>
                        <p>
                          I work from your answer, the verdict, and the source context. Ask for a cue,
                          a plain explanation, or a Draft Card idea you can approve later.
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

          <aside className="review-margin" aria-label="Card context">
            <ScaffoldNote
              card={reviewCard}
              scaffoldStep={scaffoldStep}
              onAdvanceScaffold={commands.advanceScaffold}
            />

            {feedbackVerdict && (
              <div className="review-note">
                <span className="review-note-k">Verdict</span>
                <span className={`review-verdict review-verdict--${feedbackVerdict.correctness}`}>
                  {formatCorrectness(feedbackVerdict.correctness)}
                </span>
                {feedbackVerdict.suggestedMemoryOutcome && (
                  <p className="review-note-sub">Suggested: {feedbackVerdict.suggestedMemoryOutcome}</p>
                )}
              </div>
            )}

            <div className="review-note">
              <span className="review-note-k">Source</span>
              <Badge variant={reviewCard.classification === "Authority Set" ? "secondary" : "outline"} className="w-fit gap-1.5">
                <Icon name="source" size={13} /> {reviewCard.classification}
              </Badge>
              <p className="review-note-sub">{reviewCard.source}</p>
            </div>

            <details className="review-note developer-diagnostics">
              <summary>Developer Diagnostics</summary>
              <div className="review-statline"><span>Scheduler state</span><span className="num">{reviewCard.fsrs.state}</span></div>
              <div className="review-statline"><span>Due</span><span className="num">{reviewCard.fsrs.due}</span></div>
              <div className="review-statline">
                <span>Stability</span>
                <span className="num">{reviewCard.fsrs.stability != null ? `${reviewCard.fsrs.stability}d` : "-"}</span>
              </div>
              <div className="review-statline"><span>Session</span><span className="num">{reviewedCount + 1} / {total}</span></div>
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
  const steps = card.scaffold.filter(isStudyScaffoldMove);

  return (
    <div className="review-note review-tutor">
      <span className="review-note-k">Tutor</span>
      {scaffoldStep === 0 ? (
        <p className="review-note-sub">
          Try to recall first. Hints scaffold the path without changing your memory rating.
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
          {scaffoldStep === 0 ? "Get a hint" : "Go one step deeper"}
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
  const agentCall = memoryOutcomeSource === "agent" && rating ? rating : null;
  const showOverrideControls = overrideOpen || !agentCall;
  const nextLabel = reviewedCount + 1 >= total ? "Finish session" : "Next card";
  const submitLabel = agentCall ? `Accept ${agentCall}` : nextLabel;

  return (
    <div className="review-outcome" aria-label="Memory rating">
      <div className="review-outcome__head">
        <div>
          <span className="review-note-k">Memory rating</span>
          {agentCall ? (
            <p className="review-outcome__call">Suggested rating: <b>{agentCall}</b> · next in {card.intervals[agentCall]}</p>
          ) : rating ? (
            <p className="review-outcome__call">Your rating: <b>{rating}</b> · next in {card.intervals[rating]}</p>
          ) : calibration ? (
            <p className="review-outcome__call">Prompt feedback: {calibration} · schedule unchanged</p>
          ) : (
            <p className="muted review-outcome__hint">Rate from memory, or flag a problem with this Review Card.</p>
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
          <div className="review-rate-grid" role="group" aria-label="Rate from memory">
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
              {promptProblemOpen ? "Hide prompt problem" : "Prompt problem?"}
            </button>
            {promptProblemOpen && (
              <div className="review-calib">
                <p className="faint">These record a calibration outcome and never change your schedule.</p>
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

function FeedbackMessage({
  scenario,
  state,
  waitElapsed
}: {
  readonly scenario: ReviewFeedbackScenario;
  readonly state: FeedbackDisplayState;
  readonly waitElapsed: boolean;
}) {
  if (state === "idle") return null;

  const pending = state === "pending";

  return (
    <article className={`review-msg review-msg--sy ${pending ? "review-msg--waiting" : ""}`}>
      <span className="review-avatar" aria-hidden="true">Sy</span>
      <div className="review-bubble review-bubble--sy">
        <p className="chat-meta">Grounded tutor</p>
        {pending && (
          <div className="review-waiting" role="status" aria-live="polite">
            <div className="review-waiting__line">
              <span className="review-waiting__text">
                {waitElapsed
                  ? "Still reading the source. Rate it from memory whenever you like, the verdict is saved when it lands."
                  : "Reading your answer against the source"}
              </span>
              {!waitElapsed && (
                <span className="review-dots" aria-hidden="true"><span /><span /><span /></span>
              )}
            </div>
            <div className="review-progress" aria-hidden="true"><span className="review-progress__bar" /></div>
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

function VerdictBody({ verdict, late = false }: { readonly verdict: FeedbackVerdict; readonly late?: boolean }) {
  return (
    <div className="review-verdict-body">
      <p>{verdict.feedbackText}</p>
      {verdict.missingPieces.length > 0 && (
        <div className="review-verdict-section">
          <p className="review-sublabel">Still missing</p>
          <ul className="review-missing">
            {verdict.missingPieces.map((piece) => <li key={piece}>{piece}</li>)}
          </ul>
        </div>
      )}
      {verdict.misconceptionTags.length > 0 && (
        <div className="review-verdict-section">
          <p className="review-sublabel">Misconceptions</p>
          <div className="review-tags">
            {verdict.misconceptionTags.map((tag) => <Badge key={tag} variant="outline">{tag}</Badge>)}
          </div>
        </div>
      )}
      <div className="review-tags review-evidence">
        <Badge variant="secondary">Feedback saved</Badge>
        <details className="developer-diagnostics developer-diagnostics--inline">
          <summary>Developer Diagnostics</summary>
          <Badge variant="outline">Model: {verdict.model.model}</Badge>
          {verdict.sourceAnchorIds.length > 0 && <Badge variant="outline">{verdict.sourceAnchorIds.length} source anchors</Badge>}
        </details>
      </div>
      {late && <p className="faint">This feedback arrived after your memory rating and was saved.</p>}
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
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSend(draft);
  }

  return (
    <div className="review-followup">
      {turnsEmpty && (
        <div className="review-suggest" aria-label="Suggested follow-up questions">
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
          aria-label="Review feedback message"
          placeholder="Ask the tutor a follow-up..."
          rows={2}
          value={draft}
          disabled={sending}
          onChange={(event) => onDraftChange(event.target.value)}
        />
        <button type="submit" className="review-send" disabled={!draft.trim() || sending} aria-label="Send">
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

function promptKindLabel(prompt: PromptInstance): string {
  if (prompt.promptKind === "choice") return "Choice";
  if (prompt.promptKind === "cloze") return "Cloze";
  return "Recall";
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
      <span className="review-note-k">Your answer</span>
      <textarea
        aria-label="Write your answer"
        disabled={disabled}
        placeholder="Write the answer from memory before checking it."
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
