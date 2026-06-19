import { type FormEvent } from "react";
import type { TeachBackAttempt, TeachBackGapCandidateResult } from "@synapse/contracts";
import { useInterfaceText } from "../app/locale";
import { Icon } from "../components/Icon";
import { InlineMessageText } from "../components/InlineMessageText";
import { Button } from "@/components/ui/button";

export type TeachBackPracticePanelProps = {
  readonly attempt: TeachBackAttempt | null;
  readonly draft: string;
  readonly starting: boolean;
  readonly submitting: boolean;
  readonly summarizing: boolean;
  readonly gapProposing: boolean;
  readonly gapProposal: TeachBackGapCandidateResult | null;
  readonly error: string | null;
  readonly onStart: () => void;
  readonly onDraftChange: (draft: string) => void;
  readonly onSubmit: () => void;
  readonly onComplete: () => void;
  readonly onProposeGap: () => void;
};

export function TeachBackPracticePanel({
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
}: TeachBackPracticePanelProps) {
  const text = useInterfaceText();
  const canRespond = attempt && attempt.status !== "turn_cap_reached" && attempt.status !== "completed" && attempt.turns.at(-1)?.role !== "learner";
  const canComplete = attempt && !attempt.summary && attempt.status === "turn_cap_reached";
  const canProposeGap = attempt?.summary && attempt.summary.missingPieces.length > 0 && !gapProposal;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSubmit();
  }

  return (
    <section className="review-teach-back" aria-label={text.message("teachBack.practiceLabel")}>
      {!attempt ? (
        <div className="review-bubble review-bubble--sy">
          <p className="chat-meta">{text.message("teachBack.mode")}</p>
          <p>{text.message("teachBack.intro")}</p>
          <Button type="button" variant="outline" className="gap-1.5" onClick={onStart} disabled={starting}>
            <Icon name="chat" size={15} /> {starting ? text.message("teachBack.starting") : text.message("teachBack.start")}
          </Button>
        </div>
      ) : (
        <div className="review-thread" role="log" aria-live="polite">
          <article className="review-msg review-msg--sy">
            <span className="review-avatar" aria-hidden="true">Sy</span>
            <div className="review-bubble review-bubble--sy">
              <p className="chat-meta">{text.message("teachBack.mode")}</p>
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
            <form className="review-follow-up" onSubmit={submit}>
              <label className="sr-only" htmlFor="teach-back-explanation">{text.message("teachBack.explanation")}</label>
              <textarea
                id="teach-back-explanation"
                aria-label={text.message("teachBack.explanation")}
                value={draft}
                onChange={(event) => onDraftChange(event.target.value)}
                placeholder={text.message("teachBack.placeholder")}
                disabled={submitting}
              />
              <Button type="submit" disabled={!draft.trim() || submitting}>
                {submitting ? text.message("teachBack.sending") : text.message("teachBack.send")}
              </Button>
            </form>
          )}
          {attempt.status === "turn_cap_reached" && (
            <article className="review-msg review-msg--sy">
              <span className="review-avatar" aria-hidden="true">Sy</span>
              <div className="review-bubble review-bubble--sy">
                <p>{text.message("teachBack.capReached")}</p>
                {canComplete && (
                  <Button type="button" variant="outline" onClick={onComplete} disabled={summarizing}>
                    {summarizing ? text.message("teachBack.summarizing") : text.message("teachBack.summaryRequest")}
                  </Button>
                )}
              </div>
            </article>
          )}
          {attempt.summary && (
            <article className="review-msg review-msg--sy review-msg--summary">
              <span className="review-avatar" aria-hidden="true">Sy</span>
              <div className="review-bubble review-bubble--sy">
                <p className="chat-meta">{text.message("teachBack.summaryTitle")}</p>
                <InlineMessageText text={attempt.summary.summaryText} />
                <dl className="review-teach-back-summary">
                  <dt>{text.message("teachBack.explainedWell")}</dt>
                  <dd>{attempt.summary.explainedWell.join(" · ")}</dd>
                  <dt>{text.message("teachBack.missingPieces")}</dt>
                  <dd>{attempt.summary.missingPieces.length > 0 ? attempt.summary.missingPieces.join(" · ") : text.message("teachBack.noMissingPieces")}</dd>
                  {attempt.summary.suggestedMemoryOutcome && (
                    <>
                      <dt>{text.message("teachBack.suggestedOutcome")}</dt>
                      <dd>{text.message("teachBack.suggestedOutcomeValue", { rating: attempt.summary.suggestedMemoryOutcome })}</dd>
                    </>
                  )}
                </dl>
                {canProposeGap && (
                  <Button type="button" variant="outline" onClick={onProposeGap} disabled={gapProposing}>
                    {gapProposing ? text.message("teachBack.gapProposing") : text.message("teachBack.gapPropose")}
                  </Button>
                )}
                {gapProposal && (
                  <p className="review-validation" role="status">
                    {text.message("teachBack.gapProposed", { expectedRecall: gapProposal.candidate.expectedRecall })}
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
