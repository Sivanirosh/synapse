import { Fragment, useEffect, useState } from "react";
import type {
  AuthoringCandidate,
  AuthoringLanguagePolicy,
  AuthoringRunPreview,
  AuthoringRunResult,
  PromptFormat
} from "@synapse/contracts";
import { useInterfaceText } from "../app/locale";
import { EmptyState, LoadingState, RecoveryNotice } from "../components/UxState";
import { dataClient } from "../data/client";
import type { AuthoringWorkspaceState } from "../data/model";
import { classifyRecovery, errorMessage, type RecoveryKind } from "../data/recovery";
import { DeckCreateForm, type CreateDeckHandler } from "./DeckCreateForm";

type CandidateDraft = {
  readonly conceptLabel: string;
  readonly promptText: string;
  readonly expectedRecall: string;
};
type CandidateDraftField = keyof CandidateDraft;
type CandidateDrafts = Record<string, CandidateDraft>;
type CandidateSourceQuote = NonNullable<AuthoringCandidate["sourceQuotes"]>[number];
type AuthoringState = "configure" | "generating" | "review";
type StepState = "done" | "active" | "todo";

export function AuthoringScreen({
  studyContextId,
  currentDeckName,
  onCreateDeck,
  onLearningStateChanged
}: {
  readonly studyContextId: string;
  readonly currentDeckName: string;
  readonly onCreateDeck: CreateDeckHandler;
  readonly onLearningStateChanged?: () => void | Promise<void>;
}) {
  const text = useInterfaceText();
  const [workspace, setWorkspace] = useState<AuthoringWorkspaceState | null>(null);
  const [selectedSourceIds, setSelectedSourceIds] = useState<readonly string[]>([]);
  const [selectedSkillIds, setSelectedSkillIds] = useState<readonly string[]>([]);
  const [languagePolicy, setLanguagePolicy] = useState<AuthoringLanguagePolicy>({ sourceLanguage: "en", outputLanguage: "en" });
  const [preview, setPreview] = useState<AuthoringRunPreview | undefined>();
  const [runResult, setRunResult] = useState<AuthoringRunResult | undefined>();
  const [phase, setPhase] = useState<"idle" | "previewed" | "running" | "completed">("idle");
  const [error, setError] = useState<string | undefined>();
  const [errorKind, setErrorKind] = useState<RecoveryKind>("unknown");
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<readonly string[]>([]);
  const [drafts, setDrafts] = useState<CandidateDrafts>({});
  const [candidateOverrides, setCandidateOverrides] = useState<Record<string, AuthoringCandidate>>({});
  const [generationTick, setGenerationTick] = useState(0);
  const [ingestOpen, setIngestOpen] = useState(true);
  const [sourceTitle, setSourceTitle] = useState("");
  const [sourceBody, setSourceBody] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function loadWorkspace() {
      setLoading(true);
      try {
        const nextWorkspace = await dataClient.getAuthoringWorkspace(studyContextId);
        if (cancelled) return;
        setWorkspace(nextWorkspace);
        setSelectedSourceIds(nextWorkspace.sources[0] ? [nextWorkspace.sources[0].id] : []);
        setSelectedSkillIds(nextWorkspace.skillAssets.map((asset) => asset.id));
        setLanguagePolicy(nextWorkspace.defaultLanguagePolicy);
        setPreview(nextWorkspace.latestPreview);
        setRunResult(nextWorkspace.latestRun);
        setPhase(nextWorkspace.latestRun?.run.status === "previewed" ? "previewed" : nextWorkspace.latestRun ? "completed" : "idle");
        setError(undefined);
      } catch (caught) {
        if (!cancelled) {
          const message = errorMessage(caught, "Authoring workspace failed to load");
          setError(message);
          setErrorKind(classifyRecovery({ area: "authoring", message }));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadWorkspace();
    return () => {
      cancelled = true;
    };
  }, [studyContextId]);

  useEffect(() => {
    if (phase !== "running") {
      setGenerationTick(0);
      return;
    }

    const interval = window.setInterval(() => {
      setGenerationTick((current) => current + 1);
    }, 700);

    return () => window.clearInterval(interval);
  }, [phase]);

  if (loading && !workspace) {
    return <LoadingState title={text.message("authoring.preparingTitle")} body={text.message("authoring.preparingBody")} />;
  }

  if (!workspace) {
    return <RecoveryNotice kind={errorKind} detail={error ?? "Authoring workspace unavailable"} onRetry={() => window.location.reload()} />;
  }

  const sourceChunkCount = workspace.sources
    .filter((source) => selectedSourceIds.includes(source.id))
    .reduce((total, source) => total + source.chunkCount, 0);
  const candidates = runResult?.candidates.map((candidate) => candidateOverrides[candidate.id] ?? candidate) ?? [];
  const visibleCandidates = candidates.filter((candidate) => candidate.status !== "discarded");
  const canPreview = selectedSourceIds.length > 0 && selectedSkillIds.length > 0;

  const authoringState: AuthoringState = phase === "running" ? "generating" : runResult ? "review" : "configure";
  const counts = {
    ready: candidates.filter((c) => c.status === "valid" || c.status === "draft").length,
    rejected: candidates.filter((c) => c.status === "rejected").length,
    discarded: candidates.filter((c) => c.status === "discarded").length,
    inReview: candidates.filter((c) => c.status === "queued_for_ratification").length,
    approved: candidates.filter((c) => c.status === "ratified").length
  };
  const estDraftCards = Math.max(1, Math.round((sourceChunkCount * Math.max(1, selectedSkillIds.length)) / 2));
  const previewSections = preview?.sourceChunkCount ?? sourceChunkCount;
  const previewTypes = preview?.skillAssets.length ?? selectedSkillIds.length;
  const stepStates = pipelineStates({
    state: authoringState,
    hasSources: selectedSourceIds.length > 0,
    hasTypes: selectedSkillIds.length > 0,
    canPreview,
    approved: counts.approved
  });
  const stepLabels = [
    text.message("authoring.material"),
    text.message("authoring.cardTypes"),
    text.message("authoring.generate"),
    text.message("authoring.approve")
  ];
  const provider = workspace.providerCapabilities[0];

  function toggleSource(sourceId: string) {
    setSelectedSourceIds((current) =>
      current.includes(sourceId) ? current.filter((id) => id !== sourceId) : [...current, sourceId]
    );
  }

  function toggleSkill(skillId: string) {
    setSelectedSkillIds((current) =>
      current.includes(skillId) ? current.filter((id) => id !== skillId) : [...current, skillId]
    );
  }

  async function addSource() {
    if (!sourceBody.trim()) return;
    try {
      setError(undefined);
      const source = await dataClient.addSourceToInbox(studyContextId, {
        title: sourceTitle.trim() || "Pasted source",
        body: sourceBody,
        contentType: "text/markdown"
      });
      const nextWorkspace = await dataClient.getAuthoringWorkspace(studyContextId);
      setWorkspace(nextWorkspace);
      setSelectedSourceIds((current) => (current.includes(source.id) ? current : [...current, source.id]));
      setSourceTitle("");
      setSourceBody("");
    } catch (caught) {
      const message = errorMessage(caught, "Source could not be added");
      setError(message);
      setErrorKind(classifyRecovery({ area: "source", message }));
    }
  }

  async function previewRun() {
    try {
      setError(undefined);
      const nextPreview = await dataClient.previewAuthoringRun(studyContextId, {
        sourceIds: selectedSourceIds,
        skillAssetIds: selectedSkillIds,
        languagePolicy
      });
      setPreview(nextPreview);
      setPhase("previewed");
    } catch (caught) {
      const message = errorMessage(caught, "Draft Card preview failed");
      setError(message);
      setErrorKind(classifyRecovery({ area: "authoring", message }));
    }
  }

  async function startRun() {
    try {
      setError(undefined);
      setPhase("running");
      setRunResult(undefined);
      setCandidateOverrides({});
      setDrafts({});
      setEditing([]);
      const result = await dataClient.startAuthoringRun(studyContextId, {
        sourceIds: selectedSourceIds,
        skillAssetIds: selectedSkillIds,
        languagePolicy,
        requestedAt: "2026-05-31T12:30:00.000Z",
        model: "local-authoring"
      });
      setRunResult(result);
      setCandidateOverrides({});
      setPreview({
        studyContextId,
        sourceIds: result.run.sourceIds,
        languagePolicy: result.run.languagePolicy,
        skillAssets: workspace!.skillAssets.filter((asset) =>
          result.run.skillAssetRefs.some((ref) => ref.id === asset.id)
        ),
        sourceChunkCount
      });
      setPhase("completed");
    } catch (caught) {
      const message = errorMessage(caught, "Draft Cards were not generated");
      setError(message);
      setErrorKind(classifyRecovery({ area: "authoring", message }));
      setPhase(preview ? "previewed" : "idle");
    }
  }

  async function testLocalModel() {
    try {
      const localModel = await dataClient.checkLocalModel();
      if (localModel.status === "available") {
        setError(undefined);
        setErrorKind("unknown");
        return;
      }

      setError(localModel.errorMessage ?? "The Local Model is still unavailable.");
      setErrorKind("model_unavailable");
    } catch (caught) {
      const message = errorMessage(caught, "Local Model health check failed");
      setError(message);
      setErrorKind(classifyRecovery({ area: "authoring", message }));
    }
  }

  function toggleEdit(candidate: AuthoringCandidate) {
    setDrafts((current) => ({
      ...current,
      [candidate.id]: current[candidate.id] ?? {
        conceptLabel: candidate.conceptLabel,
        promptText: readCandidatePromptText(candidate) ?? "",
        expectedRecall: candidate.expectedRecall
      }
    }));
    setEditing((current) =>
      current.includes(candidate.id) ? current.filter((id) => id !== candidate.id) : [...current, candidate.id]
    );
  }

  function updateDraft(candidateId: string, key: CandidateDraftField, value: string) {
    setDrafts((current) => {
      const existing = current[candidateId];
      if (!existing) return current;
      return { ...current, [candidateId]: { ...existing, [key]: value } };
    });
  }

  async function sendToRatification(candidateId: string) {
    try {
      const candidate = await dataClient.sendAuthoringCandidateToRatification(candidateId);
      setCandidateOverrides((current) => ({ ...current, [candidate.id]: candidate }));
    } catch (caught) {
      const message = errorMessage(caught, "Draft Card could not be sent for approval");
      setError(message);
      setErrorKind(classifyRecovery({ area: "ratification", message }));
    }
  }

  async function discardCandidate(candidate: AuthoringCandidate) {
    try {
      const discarded = await dataClient.discardAuthoringCandidate(candidate.id);
      setCandidateOverrides((current) => ({ ...current, [discarded.id]: discarded }));
      setEditing((current) => current.filter((id) => id !== discarded.id));
      setDrafts((current) => {
        const next = { ...current };
        delete next[discarded.id];
        return next;
      });
    } catch (caught) {
      const message = errorMessage(caught, "Draft Card could not be discarded");
      setError(message);
      setErrorKind(classifyRecovery({ area: "authoring", message }));
    }
  }

  async function ratifyCandidate(candidate: AuthoringCandidate) {
    if (!candidate.ratificationCandidateId) {
      setError(text.message("authoring.sendApprovalFirst"));
      setErrorKind("ratification_failed");
      return;
    }

    try {
      await dataClient.ratifyRetrievalFacet(candidate.ratificationCandidateId);
      setCandidateOverrides((current) => ({
        ...current,
        [candidate.id]: { ...candidate, status: "ratified", statusUpdatedAt: new Date().toISOString() }
      }));
      await onLearningStateChanged?.();
    } catch (caught) {
      const message = errorMessage(caught, "Draft Card could not be approved for review");
      setError(message);
      setErrorKind(classifyRecovery({ area: "ratification", message }));
    }
  }

  function regenerateCandidate(candidate: AuthoringCandidate) {
    const draft = drafts[candidate.id];
    setCandidateOverrides((current) => ({
      ...current,
      [candidate.id]: {
        ...candidate,
        status: "valid",
        statusUpdatedAt: new Date().toISOString(),
        conceptLabel: draft?.conceptLabel ?? candidate.conceptLabel,
        promptText: draft?.promptText.trim() ? draft.promptText : candidate.promptText,
        expectedRecall: draft?.expectedRecall ?? candidate.expectedRecall,
        ratificationCandidateId: undefined,
        validationIssues: [],
        promptFormatPolicy: addMissingChoiceRationales(candidate.promptFormatPolicy)
      }
    }));
    setEditing((current) => current.filter((id) => id !== candidate.id));
  }

  const recovery = error ? (
    <RecoveryNotice
      kind={errorKind}
      detail={error}
      compact
      onRetry={
        errorKind === "model_unavailable"
          ? () => void testLocalModel()
          : errorKind === "generation_failed"
            ? () => void (phase === "previewed" || preview ? startRun() : previewRun())
            : undefined
      }
    />
  ) : null;

  return (
    <div className="authoring-app authoring-page" data-authoring-state={authoringState}>
      <div className="authoring-surface">
        <header className="authoring-header authoring-hero">
          <div className="authoring-header__copy">
            <p className="t-label">
              <AuthoringMark active={canPreview} />
              {text.message("authoring.authoring")} · {currentDeckName}
            </p>
            <h1 className="t-headline">{text.message("authoring.buildCards")}</h1>
            <p className="muted">{text.message("authoring.generatedOutsideReview")}</p>
          </div>
          <div className="authoring-header__meta">
            <div className="authoring-header__chips" aria-label={text.message("authoring.safeguards")}>
              <span className="chip chip--accent">{text.message("authoring.sourceBacked")}</span>
              <span className="chip">{text.message("authoring.approvalRequired")}</span>
              <span className="chip num">
                {text.message("authoring.sourceSections", { count: sourceChunkCount })} ·{" "}
                {languagePolicy.sourceLanguage.toUpperCase()} → {languagePolicy.outputLanguage.toUpperCase()}
              </span>
            </div>
            <DeckCreateForm
              className="authoring-header__create authoring-deck-create"
              idPrefix="authoring"
              onCreateDeck={onCreateDeck}
              labelClassName="authoring-header__create-label"
              buttonClassName="btn btn--outline btn--sm"
            />
          </div>
        </header>

        <nav className="pipeline" aria-label={text.message("authoring.progressLabel")}>
          {stepLabels.map((label, i) => (
            <Fragment key={label}>
              {i > 0 && <span className="pipeline__connector" data-state={stepStates[i] !== "todo" ? "done" : ""} />}
              <span className="pipeline__step" data-state={stepStates[i] === "todo" ? "" : stepStates[i]}>
                <span className="dot" />
                {label}
              </span>
            </Fragment>
          ))}
        </nav>

        <div className="authoring-body">
          {/* Sources rail */}
          <section className="source-rail" data-ingest-open={ingestOpen ? "true" : "false"}>
            <div className="source-rail__head">
              <p className="t-label">{text.message("authoring.material")}</p>
              <h2 className="t-title">{text.message("authoring.sources")}</h2>
              <p className="faint">
                {text.message("authoring.selected", { count: selectedSourceIds.length })} ·{" "}
                {text.message("authoring.sourceSections", { count: sourceChunkCount })}
              </p>
            </div>
            <div className="source-rail__list" role="list">
              {workspace.sources.length === 0 ? (
                <p className="faint source-rail__empty">{text.message("authoring.noSourcesBody")}</p>
              ) : (
                workspace.sources.map((source) => {
                  const active = selectedSourceIds.includes(source.id);
                  return (
                    <button
                      key={source.id}
                      type="button"
                      className="source-item"
                      role="listitem"
                      aria-pressed={active}
                      onClick={() => toggleSource(source.id)}
                    >
                      <span className="source-item__mark" aria-hidden="true">{active ? "✓" : "·"}</span>
                      <span className="source-item__copy">
                        <span className="source-item__title">{source.title}</span>
                        <span className="faint">
                          {source.status === "normalized" ? text.message("authoring.ready") : text.message("authoring.needsAttention")} ·{" "}
                          {source.sourceLanguage.toUpperCase()}
                        </span>
                      </span>
                      <span className="chip num">{source.chunkCount}</span>
                    </button>
                  );
                })
              )}
            </div>
            <div className="source-rail__ingest">
              <button type="button" className="ingest-toggle" onClick={() => setIngestOpen((open) => !open)} aria-expanded={ingestOpen}>
                <span>{text.message("authoring.addMaterial")}</span>
                <span className="faint">{text.message("authoring.markdown")}</span>
              </button>
              <div className="ingest-form">
                <div className="ingest-form__inner">
                  <label>
                    {text.message("authoring.title")}
                    <input
                      value={sourceTitle}
                      placeholder={text.message("authoring.lecturePlaceholder")}
                      onChange={(event) => setSourceTitle(event.target.value)}
                    />
                  </label>
                  <label>
                    {text.message("authoring.content")}
                    <textarea
                      value={sourceBody}
                      placeholder={text.message("authoring.pasteSourcePlaceholder")}
                      onChange={(event) => setSourceBody(event.target.value)}
                    />
                  </label>
                  <button type="button" className="btn btn--outline btn--sm" disabled={!sourceBody.trim()} onClick={() => void addSource()}>
                    {text.message("authoring.addSource")}
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* Draft-card canvas */}
          <section className="draft-canvas">
            {authoringState === "configure" && (
              <div className="canvas-placeholder">
                <PlaceholderGlyph pattern="configure" />
                <h2 className="t-title">{text.message("authoring.configureTitle")}</h2>
                <p className="muted">{text.message("authoring.configureBody")}</p>
              </div>
            )}

            {authoringState === "generating" && (
              <div className="canvas-placeholder">
                <PlaceholderGlyph pattern="generating" />
                <h2 className="t-title">{text.message("authoring.generatingDraftCardsTitle")}</h2>
                <p className="muted">{text.message("authoring.generatingDetail", { types: previewTypes, sections: previewSections })}</p>
              </div>
            )}

            {authoringState === "review" && (
              <>
                <div className="draft-canvas__head">
                  <div className="draft-canvas__headcopy">
                    <h2 className="t-label">{text.message("authoring.draftCards")}</h2>
                    <p className="t-title">{text.message("authoring.draftCardsGenerated", { count: visibleCandidates.length })}</p>
                  </div>
                  <div className="draft-canvas__stats">
                    <span className="chip chip--positive num">{text.message("authoring.validReady", { count: counts.ready })}</span>
                    <span className="chip num">{text.message("authoring.rejected", { count: counts.rejected })}</span>
                    <span className="chip num">{text.message("authoring.discarded", { count: counts.discarded })}</span>
                    <span className="chip num">{text.message("authoring.inReviewCount", { count: counts.inReview })}</span>
                    <span className="chip num">{text.message("authoring.approvedCount", { count: counts.approved })}</span>
                  </div>
                </div>
                {visibleCandidates.length === 0 ? (
                  <EmptyState
                    title={text.message("authoring.allDraftCardsDiscarded")}
                    body={text.message("authoring.generateAgainBody")}
                  />
                ) : (
                  <div className="draft-canvas__list" key={runResult?.run.id ?? "draft-list"}>
                    {visibleCandidates.map((candidate) => (
                      <DraftCard
                        key={candidate.id}
                        candidate={candidate}
                        draft={drafts[candidate.id]}
                        editing={editing.includes(candidate.id)}
                        onToggleEdit={() => toggleEdit(candidate)}
                        onChangeDraft={(field, value) => updateDraft(candidate.id, field, value)}
                        onRegenerate={() => regenerateCandidate(candidate)}
                        onDiscard={() => void discardCandidate(candidate)}
                        onSend={() => void sendToRatification(candidate.id)}
                        onRatify={() => void ratifyCandidate(candidate)}
                      />
                    ))}
                  </div>
                )}
              </>
            )}
          </section>

          {/* Generation inspector */}
          <aside className="gen-inspector">
            <div className="gen-inspector__head">
              <p className="t-label">{text.message("authoring.generate")}</p>
              <h2 className="t-title">{text.message("authoring.runSettings")}</h2>
            </div>
            <div className="gen-inspector__body">
              {recovery}

              <div className="inspector-block">
                <span className="inspector-block__label">{text.message("authoring.cardTypes")}</span>
                <div className="type-chips" role="group" aria-label={text.message("authoring.cardTypes")}>
                  {workspace.skillAssets.map((asset) => (
                    <button
                      key={asset.id}
                      type="button"
                      className="type-chip"
                      aria-pressed={selectedSkillIds.includes(asset.id)}
                      onClick={() => toggleSkill(asset.id)}
                    >
                      <span className="type-chip__dot" />
                      <span>{formatPromptKind(asset.promptKind)}</span>
                      <span className="sr-only"> {asset.title.replace(formatPromptKind(asset.promptKind), "").trim()}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="inspector-block">
                <span className="inspector-block__label">{text.message("authoring.preview")}</span>
                <div className="preview-summary" aria-label={text.message("authoring.previewLabel")}>
                  <div className="preview-summary__row">
                    <span>{text.message("authoring.sourceSectionsLabel")}</span>
                    <strong className="num">{previewSections}</strong>
                  </div>
                  <div className="preview-summary__row">
                    <span>{text.message("authoring.cardTypes")}</span>
                    <strong className="num">{previewTypes}</strong>
                  </div>
                  <div className="preview-summary__row">
                    <span>{text.message("authoring.language")}</span>
                    <strong>{languagePolicy.sourceLanguage.toUpperCase()} → {languagePolicy.outputLanguage.toUpperCase()}</strong>
                  </div>
                  <div className="preview-summary__row">
                    <span>{text.message("authoring.estDraftCards")}</span>
                    <strong className="num">~{estDraftCards}</strong>
                  </div>
                </div>
              </div>

              <div className="inspector-block">
                <span className="inspector-block__label">{text.message("authoring.languagePolicy")}</span>
                <div className="lang-row">
                  <label>
                    {text.message("authoring.source")}
                    <select
                      value={languagePolicy.sourceLanguage}
                      onChange={(event) => setLanguagePolicy((current) => ({ ...current, sourceLanguage: event.target.value }))}
                    >
                      <option value="en">EN</option>
                      <option value="fr">FR</option>
                      <option value="de">DE</option>
                    </select>
                  </label>
                  <label>
                    {text.message("authoring.output")}
                    <select
                      value={languagePolicy.outputLanguage}
                      onChange={(event) => setLanguagePolicy((current) => ({ ...current, outputLanguage: event.target.value }))}
                    >
                      <option value="en">EN</option>
                      <option value="fr">FR</option>
                      <option value="de">DE</option>
                    </select>
                  </label>
                </div>
              </div>

              {authoringState === "generating" && <InspectorProgress tick={generationTick} taskCount={previewTypes} />}

              {runResult && (
                <div className="inspector-block">
                  <span className="inspector-block__label">{text.message("authoring.history")}</span>
                  <div className="preview-summary">
                    <div className="preview-summary__row">
                      <span>{text.message("authoring.status")}</span>
                      <strong>{text.message("authoring.runComplete")}</strong>
                    </div>
                    <div className="preview-summary__row">
                      <span>{text.message("authoring.draftCards")}</span>
                      <strong className="num">{candidates.length}</strong>
                    </div>
                  </div>
                </div>
              )}

              <details className="diag">
                <summary>{text.message("common.developerDiagnostics")}</summary>
                <div className="diag__body">
                  {provider && (
                    <>
                      <div><span>{text.message("authoring.provider")}:</span> {provider.title}</div>
                      <div><span>ID:</span> {provider.id}</div>
                      <div><span>{text.message("authoring.execution")}:</span> {provider.execution}</div>
                      <div><span>{text.message("authoring.status")}:</span> {provider.availability.status}</div>
                    </>
                  )}
                  <div><span>{text.message("authoring.trace")}:</span> {runResult?.run.generationTraceId ?? runResult?.run.id ?? "—"}</div>
                </div>
              </details>
            </div>
            <div className="gen-inspector__foot">
              <button type="button" className="btn btn--outline" onClick={() => void previewRun()} disabled={!canPreview || phase === "running"}>
                {text.message("authoring.previewRun")}
              </button>
              <button type="button" className="btn btn--primary" onClick={() => void startRun()} disabled={!canPreview || phase === "running"}>
                {phase === "running" ? text.message("authoring.generating") : text.message("authoring.generateDraftCards")}
              </button>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}

export function AuthoringDeckStartScreen({ onCreateDeck }: { readonly onCreateDeck: CreateDeckHandler }) {
  const text = useInterfaceText();
  return (
    <div className="authoring-app authoring-page" data-authoring-state="configure">
      <div className="authoring-surface">
        <header className="authoring-header authoring-hero">
          <div className="authoring-header__copy">
            <p className="t-label">
              <AuthoringMark active={false} />
              {text.message("authoring.authoring")}
            </p>
            <h1 className="t-headline">{text.message("authoring.buildCards")}</h1>
            <p className="muted">{text.message("home.firstDeckBody")}</p>
          </div>
        </header>
        <div className="authoring-empty-body">
          <div className="authoring-empty-body__inner">
            <EmptyState
              title={text.message("decks.noDecksTitle")}
              body={text.message("home.firstDeckBody")}
              action={(
                <DeckCreateForm
                  className="deck-create deck-create--empty"
                  idPrefix="authoring-empty"
                  onCreateDeck={onCreateDeck}
                  autoFocus
                />
              )}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

function DraftCard({
  candidate,
  draft,
  editing,
  onToggleEdit,
  onChangeDraft,
  onRegenerate,
  onDiscard,
  onSend,
  onRatify
}: {
  readonly candidate: AuthoringCandidate;
  readonly draft: CandidateDraft | undefined;
  readonly editing: boolean;
  readonly onToggleEdit: () => void;
  readonly onChangeDraft: (key: CandidateDraftField, value: string) => void;
  readonly onRegenerate: () => void;
  readonly onDiscard: () => void;
  readonly onSend: () => void;
  readonly onRatify: () => void;
}) {
  const text = useInterfaceText();
  const [flashing, setFlashing] = useState(false);
  const status = cardStatus(candidate.status);
  const kind = candidate.promptFormatPolicy?.primary ?? "recall";
  const promptText = draft?.promptText ?? readCandidatePromptText(candidate);
  const expectedRecall = draft?.expectedRecall ?? candidate.expectedRecall;
  const choiceOptions = candidate.promptFormatPolicy?.choice?.options ?? [];
  const quote = candidateSourceQuotes(candidate)[0];
  const locked = status === "queued" || status === "ratified";

  function primary(action: () => void) {
    if (status !== "ratified") {
      setFlashing(false);
      requestAnimationFrame(() => setFlashing(true));
    }
    action();
  }

  return (
    <article
      className={`draft-card${flashing ? " is-approved-flash" : ""}`}
      data-status={status}
      data-editing={editing ? "true" : "false"}
      onAnimationEnd={() => setFlashing(false)}
    >
      <div className="draft-card__accent" />
      <div className="draft-card__body">
        <div className="draft-card__top">
          <div className="draft-card__meta">
            <span className="format-glyph" aria-hidden="true">{formatGlyph(kind)}</span>
            <span className="chip">{formatPromptKind(kind)}</span>
            {status === "ratified" ? (
              <span className="chip chip--positive">{text.message("authoring.reviewCard")}</span>
            ) : (
              <span className="chip">{statusLabel(status, text)}</span>
            )}
          </div>
        </div>
        <h3 className="draft-card__concept">{candidate.conceptLabel}</h3>

        {editing ? (
          <div className="draft-card__edit">
            <label>
              {text.message("authoring.learnerPrompt")}
              <input
                value={promptText ?? ""}
                placeholder={text.message("authoring.promptPlaceholder")}
                onChange={(event) => onChangeDraft("promptText", event.target.value)}
              />
            </label>
            <label>
              {text.message("authoring.expectedAnswer")}
              <textarea value={expectedRecall} onChange={(event) => onChangeDraft("expectedRecall", event.target.value)} />
            </label>
          </div>
        ) : (
          <div className="draft-card__display">
            {promptText ? (
              <p className="draft-card__question">{promptText}</p>
            ) : (
              <p className="muted">{text.message("authoring.noLearnerPrompt")}</p>
            )}

            {kind === "choice" && choiceOptions.length > 0 ? (
              <div className="choice-options">
                {choiceOptions.map((option) => (
                  <div key={option.id} className={`choice-option${option.isCorrect ? " is-correct" : ""}`}>
                    <span className="choice-option__mark" />
                    {option.text}
                  </div>
                ))}
              </div>
            ) : (
              <div className="draft-card__answer">
                <div className="draft-card__answer-label">
                  {kind === "cloze" ? text.message("authoring.hiddenTerm") : text.message("authoring.expectedRecall")}
                </div>
                <p className="draft-card__answer-text">{expectedRecall}</p>
              </div>
            )}

            {quote && (
              <div className="draft-card__evidence">
                <p className="evidence-quote">{quote.quote}</p>
                <span className="evidence-loc num">{formatSourceQuoteLocation(quote)}</span>
              </div>
            )}
          </div>
        )}

        {candidate.validationIssues.length > 0 && (
          <div className="draft-card__issues">
            {candidate.validationIssues.map((issue) => (
              <p key={`${issue.field}-${issue.code}`}>{issue.message}</p>
            ))}
          </div>
        )}

        <div className="draft-card__actions">
          {status === "ratified" ? (
            <button type="button" className="btn btn--primary btn--sm" disabled>
              {text.message("authoring.reviewCardReady")}
            </button>
          ) : status === "queued" ? (
            <>
              <button type="button" className="btn btn--outline btn--sm" disabled>
                {text.message("authoring.readyForReviewApproval")}
              </button>
              <button type="button" className="btn btn--primary btn--sm" onClick={() => primary(onRatify)}>
                {text.message("authoring.addToReview")}
              </button>
              <button type="button" className="btn btn--ghost btn--sm" onClick={onDiscard} disabled={locked}>
                {text.message("authoring.discardDraftCard")}
              </button>
            </>
          ) : status === "rejected" ? (
            <>
              <button type="button" className="btn btn--outline btn--sm" onClick={onRegenerate}>
                {text.message("authoring.repairDraftCard")}
              </button>
              <button type="button" className="btn btn--outline btn--sm" onClick={onToggleEdit}>
                {editing ? text.message("authoring.saveChanges") : text.message("authoring.editDraftCard")}
              </button>
              <button type="button" className="btn btn--ghost btn--sm" onClick={onDiscard}>
                {text.message("authoring.discardDraftCard")}
              </button>
            </>
          ) : (
            <>
              <button type="button" className="btn btn--primary btn--sm" onClick={() => primary(onSend)}>
                {text.message("authoring.approveForReview")}
              </button>
              <button type="button" className="btn btn--outline btn--sm" onClick={onToggleEdit}>
                {editing ? text.message("authoring.saveChanges") : text.message("authoring.editDraftCard")}
              </button>
              <button type="button" className="btn btn--ghost btn--sm" onClick={onDiscard}>
                {text.message("authoring.discardDraftCard")}
              </button>
            </>
          )}
        </div>
      </div>
    </article>
  );
}

function InspectorProgress({ tick, taskCount }: { readonly tick: number; readonly taskCount: number }) {
  const text = useInterfaceText();
  const stages = [text.message("authoring.startingStage1"), text.message("authoring.startingStage2")];
  const stage = tick >= stages.length ? text.message("authoring.waitingForModel") : stages[tick]!;
  return (
    <div className="gen-progress" role="status" aria-live="polite" aria-label={text.message("authoring.generationProgress")} aria-busy="true">
      <p className="t-body">{text.message("authoring.modelGenerating")}</p>
      <p className="faint">{text.message("authoring.atomicTasks", { count: taskCount })}</p>
      <p className="faint">{stage}</p>
      <div className="gen-progress__track" aria-hidden="true">
        <span />
      </div>
    </div>
  );
}

function AuthoringMark({ active }: { readonly active: boolean }) {
  // 2×3 tick: one lit cell plus a stair, mirroring the mock's authoring-mark.
  const cells = active ? ["is-on", "", "", "is-spacer", "is-spacer", ""] : ["", "", "", "is-spacer", "is-spacer", ""];
  return (
    <span className="authoring-mark" aria-hidden="true">
      {cells.map((cls, i) => (
        <span key={i} className={`authoring-mark__cell${cls ? ` ${cls}` : ""}`} />
      ))}
    </span>
  );
}

function PlaceholderGlyph({ pattern }: { readonly pattern: "configure" | "generating" }) {
  const on =
    pattern === "configure"
      ? [true, false, true, false, true, false, true, false, true]
      : [true, true, false, true, false, true, false, true, true];
  return (
    <div className="placeholder-glyph" aria-hidden="true">
      {on.map((lit, i) => (
        <span key={i} className={lit ? "is-on" : undefined} />
      ))}
    </div>
  );
}

function pipelineStates({
  state,
  hasSources,
  hasTypes,
  canPreview,
  approved
}: {
  readonly state: AuthoringState;
  readonly hasSources: boolean;
  readonly hasTypes: boolean;
  readonly canPreview: boolean;
  readonly approved: number;
}): readonly StepState[] {
  if (state === "generating") return ["done", "done", "active", "todo"];
  if (state === "review") return ["done", "done", "done", approved > 0 ? "done" : "active"];
  return [
    hasSources ? "done" : "active",
    hasTypes ? "done" : hasSources ? "active" : "todo",
    canPreview ? "active" : "todo",
    "todo"
  ];
}

function cardStatus(status: AuthoringCandidate["status"]): "valid" | "rejected" | "queued" | "ratified" {
  if (status === "rejected") return "rejected";
  if (status === "queued_for_ratification") return "queued";
  if (status === "ratified") return "ratified";
  return "valid";
}

function statusLabel(status: "valid" | "rejected" | "queued" | "ratified", text: ReturnType<typeof useInterfaceText>): string {
  if (status === "rejected") return text.message("authoring.rejectedStatus");
  if (status === "queued") return text.message("authoring.awaitingApproval");
  return text.message("authoring.ready");
}

function formatPromptKind(kind: PromptFormat): string {
  if (kind === "cloze") return "Cloze";
  if (kind === "choice") return "Choice";
  return "Recall";
}

function formatGlyph(kind: PromptFormat): string {
  if (kind === "cloze") return "CLZ";
  if (kind === "choice") return "CHC";
  return "RCL";
}

function readCandidatePromptText(candidate: AuthoringCandidate): string | undefined {
  const direct = candidate.promptText?.trim();
  if (direct) return direct;

  const recallPrompt = candidate.promptFormatPolicy?.recall?.promptText?.trim();
  return recallPrompt || undefined;
}

function candidateSourceQuotes(candidate: AuthoringCandidate): readonly CandidateSourceQuote[] {
  if (candidate.sourceQuotes && candidate.sourceQuotes.length > 0) {
    return candidate.sourceQuotes;
  }

  return candidate.answerKey?.sourceQuotes ?? [];
}

function formatSourceQuoteLocation(quote: CandidateSourceQuote): string {
  const parts = [quote.sourceId];
  if (quote.sourceChunkId) parts.push(quote.sourceChunkId);
  if (quote.startOffset !== undefined && quote.endOffset !== undefined) {
    parts.push(`${quote.startOffset}-${quote.endOffset}`);
  }
  return parts.join(" · ");
}

function addMissingChoiceRationales(policy: AuthoringCandidate["promptFormatPolicy"]) {
  if (!policy?.choice) return policy;

  return {
    ...policy,
    choice: {
      options: policy.choice.options.map((option) =>
        option.isCorrect || option.rationale
          ? option
          : { ...option, rationale: "Regenerated from the selected source contrast." }
      )
    }
  };
}
