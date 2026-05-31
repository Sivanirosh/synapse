import { useState } from "react";
import type { ChatSurfaceSnapshot, MvpWorkflowSnapshot, VoiceSurfaceSnapshot } from "@synapse/contracts";
import {
  getAppearanceTokens,
  translate,
  type AppearanceMode,
  type AppearanceTokens,
  type InterfaceLocale
} from "@synapse/ui-system";

export type AppProps = {
  readonly appearanceMode?: AppearanceMode;
  readonly interfaceLocale?: InterfaceLocale;
  readonly chatSurface?: ChatSurfaceSnapshot;
  readonly voiceSurface?: VoiceSurfaceSnapshot;
  readonly mvpWorkflow?: MvpWorkflowSnapshot;
};

const defaultChatSurface: ChatSurfaceSnapshot = {
  groundedAnswer: "Grounded answer",
  proposalTitle: "Proposal draft",
  approvalTitle: "Approval required",
  tutorTurn: "Scaffolded tutor turn"
};

const defaultVoiceSurface: VoiceSurfaceSnapshot = {
  states: [
    { label: "Listening", state: "listening" },
    { label: "Transcript ready", state: "transcript-ready" },
    { label: "Permission denied", state: "permission-denied" },
    { label: "Device unavailable", state: "device-unavailable" }
  ]
};

const defaultMvpWorkflow: MvpWorkflowSnapshot = {
  studyContext: {
    id: "ctx-preview",
    name: "MVP Personal Study",
    mode: "personal",
    studyLanguage: "en"
  },
  source: {
    id: "source-preview",
    status: "normalized",
    contentType: "text/markdown",
    chunkCount: 1
  },
  ratification: {
    candidateId: "candidate-preview",
    retrievalFacetId: "facet-preview",
    status: "ratified",
    pendingVisible: true,
    declinedVisible: true
  },
  review: {
    tutorMove: "hint",
    directAnswerWithheld: true,
    calibrationOutcome: "Bad prompt",
    memoryRating: "Good"
  },
  scheduler: {
    adapter: "fsrs",
    reps: 1,
    rating: "Good",
    due: "2026-01-03T08:34:00.000Z"
  },
  statistics: {
    reviewVolume: 1,
    calibrationRate: 0.5,
    openLearnerModelConcepts: 1
  },
  edgeStates: {
    provenanceIneligible: true,
    ratificationPending: true,
    ratificationDeclined: true
  },
  reconciliation: {
    optimisticState: "Memory outcome submitted",
    authoritativeState: "Backend Statistics and Open Learner Model updated"
  }
};

export function App({
  appearanceMode = "system",
  interfaceLocale = "en",
  chatSurface = defaultChatSurface,
  voiceSurface = defaultVoiceSurface,
  mvpWorkflow = defaultMvpWorkflow
}: AppProps = {}) {
  const appearanceTokens = getAppearanceTokens(appearanceMode);

  return (
    <main
      data-appearance-mode={appearanceTokens.mode}
      style={{
        minHeight: "100vh",
        background: appearanceTokens.color.surfaceCanvas,
        color: appearanceTokens.color.textPrimary,
        fontFamily: appearanceTokens.typography.fontFamily,
        padding: appearanceTokens.spacing.page
      }}
    >
      <section aria-labelledby="synapse-title" style={{ marginBottom: "40px" }}>
        <p style={{ color: appearanceTokens.color.accent, margin: 0 }}>
          {translate("localFirstWorkspace", interfaceLocale)}
        </p>
        <h1 id="synapse-title">Synapse</h1>
        <p>{translate("emptyStudyContext", interfaceLocale)}</p>
      </section>
      <section
        aria-labelledby="chat-title"
        style={{
          borderTop: `1px solid ${appearanceTokens.color.borderSubtle}`,
          display: "grid",
          gap: appearanceTokens.spacing.stack,
          gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
          paddingTop: "24px"
        }}
      >
        <div>
          <h2 id="chat-title" style={{ marginTop: 0 }}>
            Chat
          </h2>
          <label htmlFor="chat-turn" style={{ color: appearanceTokens.color.textMuted, display: "block" }}>
            Ask Synapse
          </label>
          <textarea
            id="chat-turn"
            rows={4}
            style={{
              background: appearanceTokens.color.surfacePanel,
              border: `1px solid ${appearanceTokens.color.borderSubtle}`,
              borderRadius: appearanceTokens.radius.control,
              boxSizing: "border-box",
              color: appearanceTokens.color.textPrimary,
              font: "inherit",
              marginTop: "8px",
              padding: "12px",
              resize: "vertical",
              width: "100%"
            }}
          />
          <button
            type="button"
            style={{
              background: appearanceTokens.color.accent,
              border: 0,
              borderRadius: appearanceTokens.radius.control,
              color: appearanceTokens.mode === "night" ? "#111315" : "#ffffff",
              cursor: "default",
              font: "inherit",
              marginTop: "12px",
              padding: "10px 14px"
            }}
          >
            Send
          </button>
        </div>
        <ol
          aria-label="Chat workflow states"
          style={{
            display: "grid",
            gap: "10px",
            listStyle: "none",
            margin: 0,
            padding: 0
          }}
        >
          {[
            chatSurface.groundedAnswer,
            chatSurface.proposalTitle,
            chatSurface.approvalTitle,
            chatSurface.tutorTurn
          ].map((label) => (
            <li
              key={label}
              style={{
                background: appearanceTokens.color.surfacePanel,
                border: `1px solid ${appearanceTokens.color.borderSubtle}`,
                borderRadius: appearanceTokens.radius.panel,
                color: appearanceTokens.color.textPrimary,
                minHeight: "48px",
                padding: "12px"
              }}
            >
              {label}
            </li>
          ))}
        </ol>
      </section>
      <section
        aria-labelledby="voice-title"
        style={{
          borderTop: `1px solid ${appearanceTokens.color.borderSubtle}`,
          marginTop: "32px",
          paddingTop: "24px"
        }}
      >
        <h2 id="voice-title" style={{ marginTop: 0 }}>
          Voice
        </h2>
        <ul
          aria-label="Voice pipeline states"
          style={{
            display: "grid",
            gap: "10px",
            gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
            listStyle: "none",
            margin: 0,
            padding: 0
          }}
        >
          {voiceSurface.states.map((item) => (
            <li
              key={item.state}
              style={{
                border: `1px solid ${appearanceTokens.color.borderSubtle}`,
                borderRadius: appearanceTokens.radius.panel,
                color: appearanceTokens.color.textPrimary,
                padding: "10px 12px"
              }}
            >
              {item.label}
            </li>
          ))}
        </ul>
      </section>
      <MvpWorkflowPanel appearanceTokens={appearanceTokens} mvpWorkflow={mvpWorkflow} />
    </main>
  );
}

function MvpWorkflowPanel({
  appearanceTokens,
  mvpWorkflow
}: {
  readonly appearanceTokens: AppearanceTokens;
  readonly mvpWorkflow: MvpWorkflowSnapshot;
}) {
  const [mvpStep, setMvpStep] = useState(0);
  const mvpStates = [
    "Empty state",
    "Loading state",
    "Error state",
    ...(mvpStep >= 1 ? ["Personal Study Context created"] : []),
    ...(mvpStep >= 2 ? ["Source normalized"] : []),
    ...(mvpStep >= 3
      ? [
          "Ratification accepted",
          ...(mvpWorkflow.edgeStates.ratificationPending ? ["Ratification pending"] : []),
          ...(mvpWorkflow.edgeStates.ratificationDeclined ? ["Ratification declined"] : [])
        ]
      : []),
    ...(mvpStep >= 4
      ? [
          "Scaffolded tutor turn",
          ...(mvpWorkflow.review.directAnswerWithheld ? ["Direct answer withheld"] : [])
        ]
      : []),
    ...(mvpStep >= 5 ? ["Calibration recorded"] : []),
    ...(mvpStep >= 6
      ? [
          `Memory outcome ${mvpWorkflow.review.memoryRating}`,
          `${mvpWorkflow.scheduler.adapter.toUpperCase()} reps ${mvpWorkflow.scheduler.reps}`,
          "Statistics updated",
          "Open Learner Model updated",
          "Backend confirmed",
          ...(mvpWorkflow.edgeStates.provenanceIneligible ? ["Provenance ineligible"] : [])
        ]
      : [])
  ];
  const advanceMvp = (step: number) => setMvpStep((current) => Math.max(current, step));

  return (
    <section
      aria-labelledby="mvp-title"
      style={{
        borderTop: `1px solid ${appearanceTokens.color.borderSubtle}`,
        marginTop: "32px",
        paddingTop: "24px"
      }}
    >
      <h2 id="mvp-title" style={{ marginTop: 0 }}>
        MVP workflow
      </h2>
      <div
        aria-label="MVP workflow actions"
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: "8px",
          marginBottom: "14px"
        }}
      >
        {[
          ["Create Study Context", 1],
          ["Add source", 2],
          ["Accept Retrieval Facet", 3],
          ["Ask scaffolded help", 4],
          ["Record Calibration", 5],
          ["Record Memory", 6]
        ].map(([label, step]) => (
          <button
            key={label}
            type="button"
            onClick={() => advanceMvp(Number(step))}
            style={{
              background: appearanceTokens.color.surfacePanel,
              border: `1px solid ${appearanceTokens.color.borderSubtle}`,
              borderRadius: appearanceTokens.radius.control,
              color: appearanceTokens.color.textPrimary,
              cursor: "pointer",
              font: "inherit",
              padding: "9px 12px"
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <ul
        aria-label="MVP workflow states"
        style={{
          display: "grid",
          gap: "8px",
          gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
          listStyle: "none",
          margin: 0,
          padding: 0
        }}
      >
        {mvpStates.map((state) => (
          <li
            key={state}
            style={{
              border: `1px solid ${appearanceTokens.color.borderSubtle}`,
              borderRadius: appearanceTokens.radius.panel,
              padding: "10px 12px"
            }}
          >
            {state}
          </li>
        ))}
      </ul>
    </section>
  );
}
