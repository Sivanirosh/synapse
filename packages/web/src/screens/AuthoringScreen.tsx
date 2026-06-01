import { useEffect, useState } from "react";
import type {
  AuthoringCandidate,
  AuthoringLanguagePolicy,
  AuthoringRunPreview,
  AuthoringRunResult,
  PromptFormat
} from "@synapse/contracts";
import { Icon } from "../components/Icon";
import { dataClient } from "../data/client";
import type { AuthoringWorkspaceState } from "../data/model";

type CandidateDrafts = Record<string, { readonly conceptLabel: string; readonly expectedRecall: string }>;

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
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<readonly string[]>([]);
  const [sentToRatification, setSentToRatification] = useState<readonly string[]>([]);
  const [ratifiedCandidates, setRatifiedCandidates] = useState<readonly string[]>([]);
  const [drafts, setDrafts] = useState<CandidateDrafts>({});
  const [candidateOverrides, setCandidateOverrides] = useState<Record<string, AuthoringCandidate>>({});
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
        setPhase(nextWorkspace.latestRun ? "completed" : "idle");
        setError(undefined);
      } catch (caught) {
        if (!cancelled) setError(caught instanceof Error ? caught.message : "Authoring workspace failed to load");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadWorkspace();
    return () => {
      cancelled = true;
    };
  }, [studyContextId]);

  if (loading && !workspace) {
    return <div className="panel loading-panel">Loading Authoring workspace...</div>;
  }

  if (!workspace) {
    return <div className="panel error-panel" role="alert">{error ?? "Authoring workspace unavailable"}</div>;
  }

  const sourceChunkCount = workspace.sources
    .filter((source) => selectedSourceIds.includes(source.id))
    .reduce((total, source) => total + source.chunkCount, 0);
  const candidates = runResult?.candidates.map((candidate) => candidateOverrides[candidate.id] ?? candidate) ?? [];
  const validCandidates = candidates.filter((candidate) => candidate.status === "queued_for_ratification");
  const rejectedCandidates = candidates.filter((candidate) => candidate.status === "rejected");
  const canPreview = selectedSourceIds.length > 0 && selectedSkillIds.length > 0;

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
      setError(caught instanceof Error ? caught.message : "Source ingestion failed");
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
      setError(caught instanceof Error ? caught.message : "Authoring preview failed");
    }
  }

  async function startRun() {
    try {
      setError(undefined);
      setPhase("running");
      const result = await dataClient.startAuthoringRun(studyContextId, {
        sourceIds: selectedSourceIds,
        skillAssetIds: selectedSkillIds,
        languagePolicy,
        requestedAt: "2026-05-31T12:30:00.000Z",
        model: "local-authoring"
      });
      setRunResult(result);
      setCandidateOverrides({});
      setSentToRatification([]);
      setRatifiedCandidates([]);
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
      setError(caught instanceof Error ? caught.message : "Authoring run failed");
      setPhase(preview ? "previewed" : "idle");
    }
  }

  function toggleEdit(candidate: AuthoringCandidate) {
    setDrafts((current) => ({
      ...current,
      [candidate.id]: current[candidate.id] ?? {
        conceptLabel: candidate.conceptLabel,
        expectedRecall: candidate.expectedRecall
      }
    }));
    setEditing((current) =>
      current.includes(candidate.id) ? current.filter((id) => id !== candidate.id) : [...current, candidate.id]
    );
  }

  function updateDraft(candidateId: string, key: "conceptLabel" | "expectedRecall", value: string) {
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
      await dataClient.sendAuthoringCandidateToRatification(candidateId);
      setSentToRatification((current) => (current.includes(candidateId) ? current : [...current, candidateId]));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Ratification handoff failed");
    }
  }

  async function ratifyCandidate(candidate: AuthoringCandidate) {
    if (!candidate.ratificationCandidateId) {
      setError("Candidate must be sent to Ratification before it can be ratified");
      return;
    }

    try {
      await dataClient.ratifyRetrievalFacet(candidate.ratificationCandidateId);
      setSentToRatification((current) => (current.includes(candidate.id) ? current : [...current, candidate.id]));
      setRatifiedCandidates((current) => (current.includes(candidate.id) ? current : [...current, candidate.id]));
      await onLearningStateChanged?.();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Flashcard Ratification failed");
    }
  }

  function regenerateCandidate(candidate: AuthoringCandidate) {
    const draft = drafts[candidate.id];
    setCandidateOverrides((current) => ({
      ...current,
      [candidate.id]: {
        ...candidate,
        status: "queued_for_ratification",
        conceptLabel: draft?.conceptLabel ?? candidate.conceptLabel,
        expectedRecall: draft?.expectedRecall ?? candidate.expectedRecall,
        ratificationCandidateId: `${candidate.id}-regenerated`,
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
          <h2 className="t-headline">Build prompts from source</h2>
          <p className="muted measure">Generated cards stay outside review until you ratify them.</p>
        </div>
        <div className="authoring-hero__chips" aria-label="Authoring safeguards">
          <span className="chip"><Icon name="source" size={14} /> Native recipes</span>
          <span className="chip">Scheduler writes <span className="num">0</span></span>
          <span className="chip chip--accent">Ratification required</span>
        </div>
      </header>

      <div className="authoring-workflow">
        <section className="panel authoring-panel authoring-material">
          <div className="authoring-block-head">
            <div>
              <p className="t-label">1 Material</p>
              <h3 className="t-title">Source material</h3>
            </div>
            <span className="chip num">{sourceChunkCount} chunks</span>
          </div>

          <div className="source-list">
            {workspace.sources.map((source) => {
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
                      {source.status} · {source.contentType} · {source.sourceLanguage.toUpperCase()}
                    </span>
                  </span>
                  <span className="chip num">{source.chunkCount}</span>
                </button>
              );
            })}
          </div>

          <div className="source-ingest-form" aria-label="Add source material">
            <div className="source-ingest-form__head">
              <p className="t-body">Add material</p>
              <span className="chip">Markdown</span>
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
                placeholder="Paste source material here. It will be normalized into the Source Inbox."
                rows={7}
                onChange={(event) => setSourceBody(event.target.value)}
              />
            </label>
            <button type="button" className="btn btn--block" disabled={!sourceBody.trim()} onClick={() => void addSource()}>
              Add source
            </button>
          </div>
        </section>

        <section className="panel authoring-panel authoring-recipes">
          <div className="authoring-block-head">
            <div>
              <p className="t-label">2 Question types</p>
              <h3 className="t-title">Generation skills</h3>
            </div>
            <span className="chip num">{selectedSkillIds.length} selected</span>
          </div>
          <div className="recipe-grid" aria-label="Question generation skills">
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
                  <span className="chip">{asset.version}</span>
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
            <span className="chip">{phase === "running" ? "Running" : phase === "completed" ? "Run complete" : "Ready"}</span>
          </div>

          <div className="authoring-run-layout">
            <div className="authoring-run-summary">
              <div className="authoring-steps" aria-label="Authoring progress">
                {["Select", "Preview", "Run", "Ratify"].map((label, index) => (
                  <span key={label} className="authoring-step" data-state={stepState(index, phase, sentToRatification.length)}>
                    <span className="num">{index + 1}</span>
                    {label}
                  </span>
                ))}
              </div>

              {preview ? (
                <div className="preview-strip" aria-label="Authoring preview">
                  <span><strong className="num">{preview.sourceChunkCount}</strong> eligible chunks</span>
                  <span><strong className="num">{preview.skillAssets.length}</strong> skills</span>
                  <span>{preview.languagePolicy.sourceLanguage.toUpperCase()} to {preview.languagePolicy.outputLanguage.toUpperCase()}</span>
                </div>
              ) : (
                <p className="authoring-preview-empty">Preview shows chunks, selected skills, and language before model work begins.</p>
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

              <details className="provider-details">
                <summary>Provider boundary</summary>
                <div className="provider-list">
                  {workspace.providerCapabilities.map((provider) => (
                    <div key={provider.id} className="provider-row">
                      <div>
                        <p className="t-body">{provider.title}</p>
                        <p className="faint">
                          {provider.execution} · {provider.license.spdx}
                        </p>
                      </div>
                      <span className="chip chip--accent">{provider.availability.status}</span>
                    </div>
                  ))}
                  <div className="provider-row provider-row--empty">
                    <p className="muted">No external providers installed.</p>
                  </div>
                </div>
              </details>

              <div className="authoring-run-actions">
                <button type="button" className="btn" onClick={() => void previewRun()} disabled={!canPreview}>
                  Preview
                </button>
                <button type="button" className="btn btn--accent" onClick={() => void startRun()} disabled={!canPreview || phase === "running"}>
                  {phase === "running" ? "Running" : "Generate candidates"}
                </button>
              </div>
            </div>
          </div>

          {error && <p className="authoring-error" role="alert">{error}</p>}
        </section>
      </div>

      <section className="panel authoring-panel authoring-candidates">
        <div className="authoring-block-head">
          <div>
            <p className="t-label">4 Ratify</p>
            <h3 className="t-title">Candidate queue</h3>
          </div>
          <div className="row">
            <span className="chip num">{validCandidates.length} ready</span>
            <span className="chip num">{rejectedCandidates.length} rejected</span>
          </div>
        </div>

        {!runResult ? (
          <div className="empty-authoring">
            <p className="t-body">Run authoring to review candidate prompts here.</p>
          </div>
        ) : (
          <div className="candidate-list">
            {candidates.map((candidate) => (
              <CandidateRow
                key={candidate.id}
                candidate={candidate}
                draft={drafts[candidate.id]}
                editing={editing.includes(candidate.id)}
                sent={sentToRatification.includes(candidate.id)}
                ratified={ratifiedCandidates.includes(candidate.id)}
                onToggleEdit={() => toggleEdit(candidate)}
                onChangeDraft={(key, value) => updateDraft(candidate.id, key, value)}
                onRegenerate={() => regenerateCandidate(candidate)}
                onSend={() => void sendToRatification(candidate.id)}
                onRatify={() => void ratifyCandidate(candidate)}
              />
            ))}
          </div>
        )}
      </section>

      {runResult && (
        <section className="panel authoring-panel run-history">
          <p className="t-label">Run history</p>
          <div className="meta-row"><span>Status</span><strong>{runResult.run.status}</strong></div>
          <div className="meta-row"><span>Model response</span><strong>{runResult.run.modelResponseId}</strong></div>
          <div className="meta-row"><span>Created concepts</span><strong className="num">{runResult.createdConceptIds.length}</strong></div>
        </section>
      )}
    </div>
  );
}

function CandidateRow({
  candidate,
  draft,
  editing,
  sent,
  ratified,
  onToggleEdit,
  onChangeDraft,
  onRegenerate,
  onSend,
  onRatify
}: {
  readonly candidate: AuthoringCandidate;
  readonly draft: { readonly conceptLabel: string; readonly expectedRecall: string } | undefined;
  readonly editing: boolean;
  readonly sent: boolean;
  readonly ratified: boolean;
  readonly onToggleEdit: () => void;
  readonly onChangeDraft: (key: "conceptLabel" | "expectedRecall", value: string) => void;
  readonly onRegenerate: () => void;
  readonly onSend: () => void;
  readonly onRatify: () => void;
}) {
  const display = draft ?? candidate;
  const rejected = candidate.status === "rejected";

  return (
    <article className="candidate-row" data-status={candidate.status}>
      <div className="candidate-row__head">
        <span className={`chip ${rejected ? "" : "chip--accent"}`}>{candidateStatusLabel(candidate.status, sent)}</span>
        <span className="chip">{formatPromptKind(candidate.promptFormatPolicy?.primary ?? "recall")}</span>
      </div>
      <div className="candidate-row__body">
        {editing ? (
          <div className="candidate-edit">
            <label>
              <span>Concept</span>
              <input
                value={display.conceptLabel}
                onChange={(event) => onChangeDraft("conceptLabel", event.target.value)}
              />
            </label>
            <label>
              <span>Expected answer</span>
              <textarea
                value={display.expectedRecall}
                onChange={(event) => onChangeDraft("expectedRecall", event.target.value)}
              />
            </label>
          </div>
        ) : (
          <div>
            <h4 className="t-title">{display.conceptLabel}</h4>
            <p className="muted">{display.expectedRecall}</p>
          </div>
        )}

        {candidate.validationIssues.length > 0 && (
          <div className="validation-list">
            {candidate.validationIssues.map((issue) => (
              <p key={`${issue.field}-${issue.code}`}>{issue.message}</p>
            ))}
          </div>
        )}
      </div>
      <div className="candidate-row__actions">
        <button type="button" className="btn btn--sm" onClick={onToggleEdit}>
          {editing ? "Save changes" : "Edit candidate"}
        </button>
        {rejected && (
          <button type="button" className="btn btn--sm" onClick={onRegenerate}>
            Regenerate candidate
          </button>
        )}
        <button type="button" className="btn btn--sm btn--accent" onClick={onSend} disabled={rejected || sent}>
          {sent ? "In Ratification queue" : "Send to Ratification"}
        </button>
        {sent && (
          <button type="button" className="btn btn--sm btn--accent" onClick={onRatify} disabled={ratified}>
            {ratified ? "Ratified" : "Ratify card"}
          </button>
        )}
      </div>
    </article>
  );
}

function formatPromptKind(kind: PromptFormat): string {
  if (kind === "cloze") return "Cloze";
  if (kind === "choice") return "Choice";
  return "Recall";
}

function candidateStatusLabel(status: AuthoringCandidate["status"], sent: boolean): string {
  if (status === "rejected") return "Rejected";
  return sent ? "In Ratification queue" : "Ready";
}

function stepState(index: number, phase: "idle" | "previewed" | "running" | "completed", sentCount: number) {
  if (index === 0) return "done";
  if (index === 1) return phase === "idle" ? "todo" : "done";
  if (index === 2) return phase === "completed" ? "done" : phase === "running" ? "active" : "todo";
  return sentCount > 0 ? "done" : "todo";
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
