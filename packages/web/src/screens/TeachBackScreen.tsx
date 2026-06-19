import { useEffect, useMemo, useState } from "react";
import type { ReviewCardListResponse, ReviewCardSummary, TeachBackAttempt, TeachBackGapCandidateResult } from "@synapse/contracts";
import { useInterfaceText } from "../app/locale";
import { Icon } from "../components/Icon";
import { EmptyState, LoadingState, RecoveryNotice } from "../components/UxState";
import { dataClient } from "../data/client";
import { classifyRecovery, errorMessage } from "../data/recovery";
import { TeachBackPracticePanel } from "../teach-back/TeachBackPracticePanel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export function TeachBackScreen({
  studyContextId,
  currentDeckName
}: {
  readonly studyContextId: string;
  readonly currentDeckName: string;
}) {
  const text = useInterfaceText();
  const [response, setResponse] = useState<ReviewCardListResponse | null>(null);
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [attempt, setAttempt] = useState<TeachBackAttempt | null>(null);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [attemptLoading, setAttemptLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [summarizing, setSummarizing] = useState(false);
  const [gapProposing, setGapProposing] = useState(false);
  const [gapProposal, setGapProposal] = useState<TeachBackGapCandidateResult | null>(null);

  const cards = response?.cards ?? [];
  const selectedCard = useMemo(() => {
    return cards.find((card) => card.id === selectedCardId) ?? cards[0];
  }, [cards, selectedCardId]);

  useEffect(() => {
    if (!studyContextId) return undefined;
    let cancelled = false;
    setLoading(true);
    setError(null);
    setAttempt(null);
    setDraft("");
    setGapProposal(null);

    void Promise.resolve(dataClient.listDeckReviewCards(studyContextId, { due: "all", sort: "due" }))
      .then((nextResponse) => {
        if (cancelled) return;
        setResponse(nextResponse);
        setSelectedCardId((current) => {
          if (current && nextResponse.cards.some((card) => card.id === current)) return current;
          return nextResponse.cards[0]?.id ?? null;
        });
      })
      .catch((caught) => {
        if (cancelled) return;
        setError(errorMessage(caught, text.message("teachBack.errorLoadCards")));
        setResponse(null);
        setSelectedCardId(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [studyContextId]);

  useEffect(() => {
    if (!selectedCard?.id) {
      setAttempt(null);
      setDraft("");
      setGapProposal(null);
      return undefined;
    }

    let cancelled = false;
    setAttemptLoading(true);
    setAttempt(null);
    setDraft("");
    setGapProposal(null);
    setError(null);

    void Promise.resolve(dataClient.getLatestTeachBackAttempt(selectedCard.id))
      .then((latest) => {
        if (!cancelled) setAttempt(latest ?? null);
      })
      .catch((caught) => {
        if (!cancelled) setError(errorMessage(caught, text.message("teachBack.errorLoadAttempt")));
      })
      .finally(() => {
        if (!cancelled) setAttemptLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedCard?.id]);

  async function startAttempt() {
    if (!selectedCard || starting) return;
    setStarting(true);
    setError(null);
    setGapProposal(null);
    try {
      const nextAttempt = await dataClient.startTeachBackAttempt(selectedCard.id);
      setAttempt(nextAttempt);
    } catch (caught) {
      setError(errorMessage(caught, text.message("teachBack.errorStart")));
    } finally {
      setStarting(false);
    }
  }

  async function submitExplanation() {
    const explanation = draft.trim();
    if (!attempt || !explanation || submitting || attempt.status === "turn_cap_reached" || attempt.status === "completed") return;
    setSubmitting(true);
    setError(null);
    try {
      const result = await dataClient.submitTeachBackExplanation(attempt.id, explanation);
      setAttempt(result.attempt);
      setDraft("");
    } catch (caught) {
      setError(errorMessage(caught, text.message("teachBack.errorSubmit")));
    } finally {
      setSubmitting(false);
    }
  }

  async function completeAttempt() {
    if (!attempt || attempt.summary || summarizing) return;
    setSummarizing(true);
    setError(null);
    try {
      const result = await dataClient.completeTeachBackAttempt(attempt.id);
      setAttempt(result.attempt);
    } catch (caught) {
      setError(errorMessage(caught, text.message("teachBack.errorSummary")));
    } finally {
      setSummarizing(false);
    }
  }

  async function proposeGap() {
    if (!attempt?.summary || gapProposal || gapProposing) return;
    setGapProposing(true);
    setError(null);
    try {
      setGapProposal(await dataClient.proposeTeachBackGapCandidate(attempt.id));
    } catch (caught) {
      setError(errorMessage(caught, text.message("teachBack.errorGap")));
    } finally {
      setGapProposing(false);
    }
  }

  if (loading) {
    return <LoadingState title={text.message("teachBack.loadingTitle")} body={text.message("teachBack.loadingBody")} />;
  }

  if (error && !response) {
    return (
      <RecoveryNotice
        kind={classifyRecovery({ message: error, area: "dashboard" })}
        detail={error}
        onRetry={() => window.location.reload()}
      />
    );
  }

  if (!response || cards.length === 0) {
    return (
      <EmptyState
        title={text.message("teachBack.emptyTitle")}
        body={text.message("teachBack.emptyBody")}
      />
    );
  }

  return (
    <div className="teach-back-page mx-auto flex w-full max-w-[1120px] flex-col gap-6">
      <header className="rounded-2xl border bg-card p-6 shadow-sm sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="eyebrow">{text.message("teachBack.eyebrow")}</p>
            <h2 className="mt-2 text-3xl font-semibold tracking-tight">{text.message("teachBack.title")}</h2>
            <p className="mt-2 max-w-[62ch] text-sm text-muted-foreground">{text.message("teachBack.body")}</p>
          </div>
          <Badge variant="outline" className="gap-1.5">
            <Icon name="library" size={13} /> {currentDeckName}
          </Badge>
        </div>
      </header>

      <div className="grid gap-5 lg:grid-cols-[320px_minmax(0,1fr)]">
        <aside className="rounded-2xl border bg-card p-4 shadow-sm" aria-label={text.message("teachBack.cardsLabel")}>
          <div className="mb-3 flex items-center justify-between gap-2">
            <p className="review-note-k">{text.message("teachBack.cardsTitle")}</p>
            <Badge variant="secondary">{text.message("common.card", { count: cards.length })}</Badge>
          </div>
          <div className="flex flex-col gap-2">
            {cards.map((card) => (
              <TeachBackCardButton
                key={card.id}
                card={card}
                active={selectedCard?.id === card.id}
                onSelect={() => setSelectedCardId(card.id)}
              />
            ))}
          </div>
        </aside>

        <section className="rounded-2xl border bg-card p-4 shadow-sm sm:p-5">
          {selectedCard && (
            <div className="mb-4 rounded-xl border bg-background/60 p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="review-note-k">{text.message("teachBack.selectedCard")}</p>
                  <h3 className="mt-1 text-xl font-semibold tracking-tight">{selectedCard.conceptLabel}</h3>
                </div>
                <Badge variant="outline">{selectedCard.primaryPromptFormat}</Badge>
              </div>
              <p className="mt-3 text-sm text-muted-foreground">{text.message("teachBack.answerHidden")}</p>
            </div>
          )}
          {attemptLoading ? (
            <LoadingState title={text.message("teachBack.loadingAttemptTitle")} body={text.message("teachBack.loadingAttemptBody")} />
          ) : (
            <TeachBackPracticePanel
              attempt={attempt}
              draft={draft}
              starting={starting}
              submitting={submitting}
              summarizing={summarizing}
              gapProposing={gapProposing}
              gapProposal={gapProposal}
              error={error}
              onStart={() => void startAttempt()}
              onDraftChange={setDraft}
              onSubmit={() => void submitExplanation()}
              onComplete={() => void completeAttempt()}
              onProposeGap={() => void proposeGap()}
            />
          )}
        </section>
      </div>
    </div>
  );
}

function TeachBackCardButton({
  card,
  active,
  onSelect
}: {
  readonly card: ReviewCardSummary;
  readonly active: boolean;
  readonly onSelect: () => void;
}) {
  return (
    <button
      type="button"
      className={`rounded-xl border p-3 text-left transition hover:border-foreground/30 ${active ? "border-foreground bg-background" : "border-border bg-background/50"}`}
      aria-pressed={active}
      onClick={onSelect}
    >
      <span className="block text-sm font-semibold">{card.conceptLabel}</span>
      <span className="mt-1 block text-xs text-muted-foreground">{card.primaryPromptFormat} · {card.scheduler.state}</span>
    </button>
  );
}
