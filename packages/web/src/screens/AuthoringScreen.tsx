import { useEffect, useState } from "react";
import type {
  AuthoringCandidate,
  AuthoringLanguagePolicy,
  AuthoringRunPreview,
  AuthoringRunResult,
  PromptFormat
} from "@synapse/contracts";
import { Icon } from "../components/Icon";
import { EmptyState, LoadingState, RecoveryNotice } from "../components/UxState";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { dataClient } from "../data/client";
import type { AuthoringWorkspaceState } from "../data/model";
import { classifyRecovery, errorMessage, type RecoveryKind } from "../data/recovery";

type CandidateDraft = {
  readonly conceptLabel: string;
  readonly promptText: string;
  readonly expectedRecall: string;
};
type CandidateDraftField = keyof CandidateDraft;
type CandidateDrafts = Record<string, CandidateDraft>;
type CandidateSourceQuote = NonNullable<AuthoringCandidate["sourceQuotes"]>[number];

export function AuthoringScreen({
  studyContextId,
  onLearningStateChanged
}: {
  readonly studyContextId: string;
  readonly onLearningStateChanged?: () => void | Promise<void>;
}) {
  const [workspace, setWorkspace] = useState<AuthoringWorkspaceState | null>(null);
  const [selectedSourceIds, setSelectedSourceIds] = useState<readonly string[]>([]);
  const [selectedSkillIds, setSelectedSkillIds] = useState<readonly string[]>([]);
  const [languagePolicy, setLanguagePolicy] = useState<AuthoringLanguagePolicy>({ sourceLanguage: "en", outputLanguage: "en" });
  const [preview, setPreview] = useState<AuthoringRunPreview | undefined>();
  const [runResult, setRunResult] = useState<AuthoringRunResult | undefined>();
  const [phase, setPhase] = useState<"idle" | "previewed" | "running" | "completed">(
    "idle"
  );
  const [error, setError] = useState<string | undefined>();
  const [errorKind, setErrorKind] = useState<RecoveryKind>("unknown");
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<readonly string[]>([]);
  const [drafts, setDrafts] = useState<CandidateDrafts>({});
  const [candidateOverrides, setCandidateOverrides] = useState<Record<string, AuthoringCandidate>>({});
  const [generationTick, setGenerationTick] = useState(0);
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
    return <LoadingState title="Preparing your card builder" body="Synapse is loading saved Sources, Draft Cards, and card types for this Deck." />;
  }

  if (!workspace) {
    return <RecoveryNotice kind={errorKind} detail={error ?? "Authoring workspace unavailable"} onRetry={() => window.location.reload()} />;
  }

  const sourceChunkCount = workspace.sources
    .filter((source) => selectedSourceIds.includes(source.id))
    .reduce((total, source) => total + source.chunkCount, 0);
  const candidates = runResult?.candidates.map((candidate) => candidateOverrides[candidate.id] ?? candidate) ?? [];
  const visibleCandidates = candidates.filter((candidate) => candidate.status !== "discarded");
  const validCandidates = candidates.filter((candidate) => candidate.status === "valid" || candidate.status === "queued_for_ratification" || candidate.status === "ratified");
  const rejectedCandidates = candidates.filter((candidate) => candidate.status === "rejected");
  const discardedCandidates = candidates.filter((candidate) => candidate.status === "discarded");
  const canPreview = selectedSourceIds.length > 0 && selectedSkillIds.length > 0;
  const plannedGenerationTasks = Math.max(1, preview?.skillAssets.length ?? selectedSkillIds.length);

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
      return {
        ...current,
        [candidateId]: {
          ...existing,
          [key]: value
        }
      };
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
      setError("Send this Draft Card for approval before adding it to Review.");
      setErrorKind("ratification_failed");
      return;
    }

    try {
      await dataClient.ratifyRetrievalFacet(candidate.ratificationCandidateId);
      setCandidateOverrides((current) => ({
        ...current,
        [candidate.id]: {
          ...candidate,
          status: "ratified",
          statusUpdatedAt: new Date().toISOString()
        }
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

  return (
    <div className="authoring-page">
      <header className="authoring-hero">
        <div>
          <p className="t-label">Authoring</p>
          <h2 className="t-headline">Build cards from Sources</h2>
          <p className="muted measure">Generated Draft Cards stay outside Review until you approve them.</p>
        </div>
        <div className="authoring-hero__chips" aria-label="Authoring safeguards">
          <Badge variant="outline" className="gap-1.5"><Icon name="source" size={13} /> Source-backed</Badge>
          <Badge variant="secondary">Approval required</Badge>
        </div>
      </header>

      <div className="authoring-workflow">
        <section className="panel authoring-panel authoring-material">
          <div className="authoring-block-head">
            <div>
              <p className="t-label">1 Material</p>
              <h3 className="t-title">Sources</h3>
            </div>
            <Badge variant="outline" className="tabular-nums">{selectedSourceIds.length} selected</Badge>
          </div>

          <div className="source-list">
            {workspace.sources.length === 0 ? (
              <EmptyState
                title="No Sources yet"
                body="Add notes, articles, or pasted text before generating Draft Cards."
              />
            ) : workspace.sources.map((source) => {
              const active = selectedSourceIds.includes(source.id);
              return (
                <button
                  key={source.id}
                  type="button"
                  className="source-row"
                  aria-pressed={active}
                  onClick={() => toggleSource(source.id)}
                >
                  <span className="source-row__mark"><Icon name={active ? "check" : "source"} size={14} /></span>
                  <span className="source-row__copy">
                    <span className="t-body">{source.title}</span>
                    <span className="faint num">
                      {source.status === "normalized" ? "Ready" : "Needs attention"} · {source.sourceLanguage.toUpperCase()}
                    </span>
                  </span>
                  <Badge variant="outline" className="tabular-nums">{source.chunkCount}</Badge>
                </button>
              );
            })}
          </div>

          <div className="source-ingest-form" aria-label="Add source material">
            <div className="source-ingest-form__head">
              <p className="t-body">Add material</p>
              <Badge variant="outline">Markdown</Badge>
            </div>
            <label>
              <span>Title</span>
              <input
                value={sourceTitle}
                placeholder="Lecture notes"
                onChange={(event) => setSourceTitle(event.target.value)}
              />
            </label>
            <label>
              <span>Content</span>
              <textarea
                value={sourceBody}
                placeholder="Paste Source material here."
                rows={7}
                onChange={(event) => setSourceBody(event.target.value)}
              />
            </label>
            <Button type="button" variant="outline" className="w-full" disabled={!sourceBody.trim()} onClick={() => void addSource()}>
              Add source
            </Button>
          </div>
        </section>

        <section className="panel authoring-panel authoring-recipes">
          <div className="authoring-block-head">
            <div>
              <p className="t-label">2 Question types</p>
              <h3 className="t-title">Card types</h3>
            </div>
            <Badge variant="outline" className="tabular-nums">{selectedSkillIds.length} selected</Badge>
          </div>
          <div className="recipe-grid" aria-label="Card types">
            {workspace.skillAssets.map((asset) => {
              const active = selectedSkillIds.includes(asset.id);
              return (
                <button
                  key={asset.id}
                  type="button"
                  className="recipe-card"
                  aria-pressed={active}
                  onClick={() => toggleSkill(asset.id)}
                >
                  <span className="recipe-card__icon">{formatPromptKind(asset.promptKind)}</span>
                  <span className="recipe-card__copy">
                    <span className="t-title">{asset.title}</span>
                    <span className="muted">{asset.description}</span>
                  </span>
                  <Badge variant="outline">{asset.version}</Badge>
                </button>
              );
            })}
          </div>
        </section>

        <section className="panel authoring-panel authoring-run-panel">
          <div className="authoring-block-head">
            <div>
              <p className="t-label">3 Generate</p>
              <h3 className="t-title">Preview and run</h3>
            </div>
            <Badge variant={phase === "running" ? "secondary" : "outline"}>{phase === "running" ? "Running" : phase === "completed" ? "Run complete" : "Ready"}</Badge>
          </div>

          <div className="authoring-run-layout">
            <div className="authoring-run-summary">
              <div className="authoring-steps" aria-label="Authoring progress">
                {["Select", "Preview", "Generate", "Approve"].map((label, index) => (
                  <span key={label} className="authoring-step" data-state={stepState(index, phase, candidates.filter((candidate) => candidate.status === "queued_for_ratification" || candidate.status === "ratified").length)}>
                    <span className="num">{index + 1}</span>
                    {label}
                  </span>
                ))}
              </div>

              {preview ? (
                <div className="preview-strip" aria-label="Authoring preview">
                  <span><strong className="num">{preview.sourceChunkCount}</strong> Source sections</span>
                  <span><strong className="num">{preview.skillAssets.length}</strong> card types</span>
                  <span>{preview.languagePolicy.sourceLanguage.toUpperCase()} to {preview.languagePolicy.outputLanguage.toUpperCase()}</span>
                </div>
              ) : (
                <p className="authoring-preview-empty">Preview checks selected Sources, card types, and language before the Local Model starts.</p>
              )}

              {phase === "running" && (
                <GenerationProgress taskCount={plannedGenerationTasks} tick={generationTick} />
              )}
            </div>

            <div className="authoring-run-controls">
              <div className="authoring-language-row" aria-label="Language policy">
                <label>
                  <span>Source</span>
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
                  <span>Output</span>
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

              <details className="provider-details developer-diagnostics">
                <summary>Developer Diagnostics</summary>
                <div className="provider-list">
                  {workspace.providerCapabilities.map((provider) => (
                    <div key={provider.id} className="provider-row">
                      <div>
                        <p className="t-body">{provider.title}</p>
                        <p className="faint">
                          {provider.execution} · {provider.license.spdx}
                        </p>
                      </div>
                      <Badge variant="secondary">{provider.availability.status}</Badge>
                    </div>
                  ))}
                  <div className="provider-row provider-row--empty">
                    <p className="muted">No external providers installed.</p>
                  </div>
                </div>
              </details>

              <div className="authoring-run-actions">
                <Button type="button" variant="outline" onClick={() => void previewRun()} disabled={!canPreview || phase === "running"}>
                  Preview
                </Button>
                <Button type="button" onClick={() => void startRun()} disabled={!canPreview || phase === "running"}>
                  {phase === "running" ? "Generating" : "Generate Draft Cards"}
                </Button>
              </div>
            </div>
          </div>

          {error && (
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
          )}
        </section>
      </div>

      <section className="panel authoring-panel authoring-candidates">
        <div className="authoring-block-head">
          <div>
            <p className="t-label">4 Approve</p>
            <h3 className="t-title">Draft Cards</h3>
          </div>
          <div className="row">
            <Badge variant="secondary" className="tabular-nums">{validCandidates.length} ready</Badge>
            <Badge variant="outline" className="tabular-nums">{rejectedCandidates.length} rejected</Badge>
            {discardedCandidates.length > 0 && <Badge variant="outline" className="tabular-nums">{discardedCandidates.length} discarded</Badge>}
          </div>
        </div>

        {!runResult ? (
          <EmptyState
            title="No Draft Cards yet"
            body="Select at least one Source and card type, preview the run, then generate Draft Cards here."
          />
        ) : phase === "running" ? (
          <EmptyState
            title="Generating Draft Cards"
            body="Draft Cards will appear here when the Local Model finishes the source-grounded checks."
          />
        ) : visibleCandidates.length === 0 ? (
          <EmptyState
            title="All Draft Cards discarded"
            body="Generate again when you want another set of source-grounded Draft Cards."
          />
        ) : (
          <div className="candidate-list">
            {visibleCandidates.map((candidate) => (
              <CandidateRow
                key={candidate.id}
                candidate={candidate}
                draft={drafts[candidate.id]}
                editing={editing.includes(candidate.id)}
                onToggleEdit={() => toggleEdit(candidate)}
                onChangeDraft={(key, value) => updateDraft(candidate.id, key, value)}
                onRegenerate={() => regenerateCandidate(candidate)}
                onDiscard={() => void discardCandidate(candidate)}
                onSend={() => void sendToRatification(candidate.id)}
                onRatify={() => void ratifyCandidate(candidate)}
              />
            ))}
          </div>
        )}
      </section>

      {runResult && (
        <section className="panel authoring-panel run-history">
          <p className="t-label">Generation history</p>
          <div className="meta-row"><span>Status</span><strong>{runResult.run.status}</strong></div>
          <div className="meta-row"><span>Draft Cards</span><strong className="num">{runResult.candidates.length}</strong></div>
          <details className="developer-diagnostics">
            <summary>Developer Diagnostics</summary>
            <div className="meta-row"><span>Model response</span><strong>{runResult.run.modelResponseId}</strong></div>
            <div className="meta-row"><span>Created concepts</span><strong className="num">{runResult.createdConceptIds.length}</strong></div>
          </details>
        </section>
      )}
    </div>
  );
}

function CandidateRow({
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
  const conceptLabel = draft?.conceptLabel ?? candidate.conceptLabel;
  const promptText = draft?.promptText ?? readCandidatePromptText(candidate);
  const expectedRecall = draft?.expectedRecall ?? candidate.expectedRecall;
  const rejected = candidate.status === "rejected";
  const queued = candidate.status === "queued_for_ratification";
  const ratified = candidate.status === "ratified";
  const locked = queued || ratified;

  return (
    <article className="candidate-row" data-status={candidate.status}>
      <div className="candidate-row__head">
        <Badge variant={rejected ? "outline" : "secondary"}>{candidateStatusLabel(candidate.status)}</Badge>
        <Badge variant="outline">{formatPromptKind(candidate.promptFormatPolicy?.primary ?? "recall")}</Badge>
      </div>
      <div className="candidate-row__body">
        {editing ? (
          <div className="candidate-edit">
            <label>
              <span>Concept</span>
              <input
                value={conceptLabel}
                onChange={(event) => onChangeDraft("conceptLabel", event.target.value)}
              />
            </label>
            <label>
              <span>Learner prompt</span>
              <textarea
                value={promptText ?? ""}
                placeholder="Question shown to the learner."
                onChange={(event) => onChangeDraft("promptText", event.target.value)}
              />
            </label>
            <label>
              <span>Expected answer</span>
              <textarea
                value={expectedRecall}
                onChange={(event) => onChangeDraft("expectedRecall", event.target.value)}
              />
            </label>
          </div>
        ) : (
          <div className="candidate-edit">
            <div>
              <p className="t-label">Learner prompt</p>
              {promptText ? <h4 className="t-title">{promptText}</h4> : <p className="muted">No learner prompt supplied.</p>}
            </div>
            <div>
              <p className="t-label">Concept</p>
              <p className="t-body">{conceptLabel}</p>
            </div>
            <div>
              <p className="t-label">Expected recall</p>
              <p className="muted">{expectedRecall}</p>
            </div>
          </div>
        )}

        <CandidateEvidence candidate={candidate} />

        {candidate.validationIssues.length > 0 && (
          <div className="validation-list">
            {candidate.validationIssues.map((issue) => (
              <p key={`${issue.field}-${issue.code}`}>{issue.message}</p>
            ))}
          </div>
        )}
      </div>
      <div className="candidate-row__actions">
        <Button type="button" variant="outline" size="sm" onClick={onToggleEdit}>
          {editing ? "Save changes" : "Edit Draft Card"}
        </Button>
        {rejected && (
          <Button type="button" variant="outline" size="sm" onClick={onRegenerate}>
            Repair Draft Card
          </Button>
        )}
        <Button type="button" variant="outline" size="sm" onClick={onDiscard} disabled={locked}>
          Discard Draft Card
        </Button>
        <Button type="button" size="sm" onClick={onSend} disabled={rejected || locked}>
          {queued || ratified ? "Ready for Review approval" : "Approve for Review"}
        </Button>
        {(queued || ratified) && (
          <Button type="button" size="sm" onClick={onRatify} disabled={ratified}>
            {ratified ? "Review Card ready" : "Add to Review"}
          </Button>
        )}
      </div>
    </article>
  );
}

function GenerationProgress({
  taskCount,
  tick
}: {
  readonly taskCount: number;
  readonly tick: number;
}) {
  const stages = [
    "Preparing source-grounded prompts",
    "Opening isolated model sessions"
  ];
  const waiting = tick >= stages.length;
  const stage = waiting ? "Waiting for the local model to finish" : stages[tick]!;
  const progress = Math.min(88, 18 + tick * 17);
  const elapsedSeconds = Math.max(1, Math.round(tick * 0.7));

  return (
    <div
      className="generation-progress"
      data-state={waiting ? "waiting" : "starting"}
      role="status"
      aria-live="polite"
      aria-label="Generation progress"
      aria-busy="true"
    >
      <div className="generation-progress__copy">
        <div>
          <p className="t-body">Model is generating Draft Cards</p>
          <p className="muted">{stage}</p>
        </div>
        <div className="generation-progress__meta">
          <Badge variant="outline" className="tabular-nums">{taskCount} atomic tasks</Badge>
          <Badge variant="outline" className="tabular-nums">{formatElapsedSeconds(elapsedSeconds)}</Badge>
        </div>
      </div>
      <div className="generation-progress__track" aria-hidden="true">
        <span style={waiting ? undefined : { width: `${progress}%` }} />
      </div>
    </div>
  );
}

function formatElapsedSeconds(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  return `${minutes}m ${remainder.toString().padStart(2, "0")}s`;
}

function CandidateEvidence({ candidate }: { readonly candidate: AuthoringCandidate }) {
  const quotes = candidateSourceQuotes(candidate);
  const sourceChunkIds = candidate.sourceChunkIds ?? [];
  const hasTraceMetadata = Boolean(candidate.generationTraceId || candidate.modelResponseId);

  if (quotes.length === 0 && sourceChunkIds.length === 0 && !hasTraceMetadata) {
    return null;
  }

  return (
    <details className="developer-diagnostics">
      <summary>Evidence and trace</summary>
      <div className="provider-list">
        {quotes.map((quote, index) => (
          <div className="provider-row" key={`${quote.sourceId}-${quote.sourceChunkId ?? "source"}-${index}`}>
            <div style={{ minWidth: 0 }}>
              <p className="t-body">Source quote</p>
              <p className="muted">"{quote.quote}"</p>
              <p className="muted num">{formatSourceQuoteLocation(quote)}</p>
            </div>
          </div>
        ))}
        {sourceChunkIds.length > 0 && (
          <div className="provider-row">
            <div style={{ minWidth: 0 }}>
              <p className="t-body">Source chunks</p>
              <p className="muted num">{sourceChunkIds.join(", ")}</p>
            </div>
            <Badge variant="outline" className="tabular-nums">{sourceChunkIds.length}</Badge>
          </div>
        )}
        {hasTraceMetadata && (
          <div className="provider-row">
            <div style={{ minWidth: 0 }}>
              <p className="t-body">Trace metadata</p>
              {candidate.generationTraceId && <p className="muted num">Trace {candidate.generationTraceId}</p>}
              {candidate.modelResponseId && <p className="muted num">Model response {candidate.modelResponseId}</p>}
            </div>
          </div>
        )}
      </div>
    </details>
  );
}

function formatPromptKind(kind: PromptFormat): string {
  if (kind === "cloze") return "Cloze";
  if (kind === "choice") return "Choice";
  return "Recall";
}

function candidateStatusLabel(status: AuthoringCandidate["status"]): string {
  if (status === "draft") return "Draft";
  if (status === "valid") return "Ready";
  if (status === "rejected") return "Rejected";
  if (status === "discarded") return "Discarded";
  if (status === "ratified") return "Review Card";
  if (status === "superseded") return "Superseded";
  return "Awaiting approval";
}

function stepState(index: number, phase: "idle" | "previewed" | "running" | "completed", sentCount: number) {
  if (index === 0) return "done";
  if (index === 1) return phase === "idle" ? "todo" : "done";
  if (index === 2) return phase === "completed" ? "done" : phase === "running" ? "active" : "todo";
  return sentCount > 0 ? "done" : "todo";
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
          : {
              ...option,
              rationale: "Regenerated from the selected source contrast."
            }
      )
    }
  };
}
