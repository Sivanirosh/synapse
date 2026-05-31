// PROTOTYPE — Variant C: "Tutor-led dialogue" (conversational, mic-forward).
// Review IS a structured conversation. Guards against the "AI chatbot wrapper"
// anti-reference by making pedagogy explicit: every tutor turn is a labelled
// scaffold, memory + calibration are first-class, FSRS feedback is shown.
import { useState } from "react";
import type { ReactNode } from "react";
import type { Screen } from "./Prototype";
import { CALIBRATION, CONTEXTS, RATINGS, SCAFFOLD, SESSION } from "./data";

const NAV = ["Home", "Library", "Review", "Insights", "Chat"];

function ShellC({ screen, children }: { screen: Screen; children: ReactNode }) {
  return (
    <div className="shell">
      <div className="content">
        <header className="topbar">
          <span className="brand">Sy</span>
          <strong className="t-title">{SESSION.facet.concept}</strong>
          <span className="pr-chip pr-chip--accent" style={{ marginLeft: "auto" }}>{SESSION.facet.classification}</span>
        </header>
        <div className="wrap pad" style={{ maxWidth: 760 }}>{children}</div>
      </div>
      <nav className="bottom-nav" aria-label="Primary">
        {NAV.map((n) => (
          <button key={n} className="nav-item" data-active={n === "Review" ? screen === "review" : screen === "home" && n === "Home"}>
            <span className="ico">{n === "Review" ? "◉" : n === "Home" ? "◇" : n === "Chat" ? "✎" : n === "Insights" ? "▦" : "▤"}</span>{n}
          </button>
        ))}
      </nav>
    </div>
  );
}

export function VariantC({ screen }: { readonly screen: Screen }) {
  return <ShellC screen={screen}>{screen === "home" ? <HomeC /> : <ReviewC />}</ShellC>;
}

function HomeC() {
  return (
    <div style={{ display: "grid", gap: 20 }}>
      <h1 className="t-headline" style={{ marginTop: 8 }}>What shall we study?</h1>
      <button className="pr-btn pr-btn--accent" style={{ padding: 16, fontSize: "1.05rem", textAlign: "left" }}>
        Resume Bayes revision · 12 due →
      </button>
      <div>
        <p className="t-label" style={{ marginBottom: 8 }}>Or pick a context</p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          {CONTEXTS.map((c) => (
            <button key={c.name} className="pr-chip" style={{ cursor: "pointer", padding: "8px 14px" }}>
              {c.name}{c.due > 0 ? ` · ${c.due}` : ""}
            </button>
          ))}
        </div>
      </div>
      <div className="pr-panel" style={{ padding: 16 }}>
        <p className="t-label" style={{ marginBottom: 10 }}>Last session</p>
        <div className="turn"><span className="av tutor">Sy</span><div className="bubble">Nice work, your retention on conditional probability is up to 86%. Want to keep going?</div></div>
      </div>
      <div className="composer">
        <textarea rows={1} placeholder="Ask anything, or say what you want to drill…" />
        <button className="mic" aria-label="Speak">🎙</button>
      </div>
    </div>
  );
}

function ReviewC() {
  const [step, setStep] = useState(0);
  const [checked, setChecked] = useState(false);
  const [rated, setRated] = useState<string | null>(null);

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <div style={{ display: "grid", gap: 14, paddingBottom: 8 }}>
        <Turn who="tutor">
          <p style={{ margin: 0 }}>Let's check one thing from <strong>{SESSION.facet.concept}</strong>.</p>
          <p style={{ margin: "8px 0 0", fontWeight: 560 }}>{SESSION.facet.promptText}</p>
        </Turn>

        {SCAFFOLD.slice(0, step).map((s) => (
          <Turn key={s.move} who="tutor" label={s.move.replace(/_/g, " ")}>
            <p style={{ margin: 0 }}>{s.text}</p>
          </Turn>
        ))}

        {checked && (
          <>
            <Turn who="you"><p style={{ margin: 0 }}>It's the likelihood times the prior, divided by the evidence.</p></Turn>
            <Turn who="tutor" label="feedback">
              <p style={{ margin: 0 }}>Exactly the shape. Since the evidence term only rescales, we usually write it as a proportion: <strong>{SESSION.facet.expectedRecall}</strong></p>
            </Turn>
          </>
        )}
      </div>

      {/* composer + actions */}
      {!checked ? (
        <>
          <div className="composer">
            <textarea rows={2} placeholder="Type your answer, or hold the mic…" />
            <button className="mic" aria-label="Speak your answer">🎙</button>
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <button className="pr-btn pr-btn--accent" onClick={() => setChecked(true)}>Check my answer</button>
            <button className="pr-btn" onClick={() => setStep((s) => Math.min(s + 1, SCAFFOLD.length))}>
              {step === 0 ? "I'm stuck, give a hint" : step < SCAFFOLD.length ? "Go deeper" : "Answer shown"}
            </button>
          </div>
        </>
      ) : (
        <div className="reveal pr-panel" style={{ padding: 16, display: "grid", gap: 14 }}>
          <div>
            <p className="t-label" style={{ marginBottom: 8 }}>How did that land?</p>
            <div className="rating-row">
              {RATINGS.map((r) => (
                <button key={r.key} className="rating" data-selected={rated === r.key} onClick={() => setRated(r.key)}>
                  <span className="k">{r.key}</span><span className="iv pr-num">{r.interval}</span>
                </button>
              ))}
            </div>
          </div>
          <div>
            <p className="t-label" style={{ marginBottom: 8 }}>Was the prompt itself off?</p>
            <div className="calib-list">{CALIBRATION.map((c) => <button key={c} className="calib">{c}</button>)}</div>
          </div>
          {rated && (
            <Turn who="tutor">
              <p style={{ margin: 0 }}>Logged as <strong>{rated}</strong>. I'll bring this back in {RATINGS.find((r) => r.key === rated)!.interval} <span className="faint">(FSRS)</span>. Next card?</p>
            </Turn>
          )}
        </div>
      )}
    </div>
  );
}

function Turn({ who, label, children }: { who: "tutor" | "you"; label?: string; children: React.ReactNode }) {
  return (
    <div className="turn">
      <span className={`av ${who}`}>{who === "tutor" ? "Sy" : "You"}</span>
      <div className={`bubble ${who}`}>
        {label && <span className="t-label" style={{ display: "block", marginBottom: 6, color: who === "tutor" ? "var(--accent)" : undefined }}>{label}</span>}
        {children}
      </div>
    </div>
  );
}
