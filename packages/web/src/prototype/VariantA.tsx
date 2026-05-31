// PROTOTYPE — Variant A: "Single-column focus" (the disappearing page).
// Maximal "interface disappears during study": no chrome in review, one column,
// the prompt sits like a line in a book, ochre is the single reveal lamp.
import { useEffect, useRef, useState } from "react";
import type { Screen } from "./Prototype";
import { CALIBRATION, CONTEXTS, RATINGS, RECENT, SCAFFOLD, SESSION } from "./data";

export function VariantA({ screen }: { readonly screen: Screen }) {
  return screen === "home" ? <HomeA /> : <ReviewA />;
}

function HomeA() {
  return (
    <div className="content">
      <header className="topbar">
        <span className="brand">Sy</span>
        <strong className="t-title">Synapse</strong>
        <button className="pr-btn pr-btn--ghost" style={{ marginLeft: "auto" }}>Settings</button>
      </header>
      <div className="wrap pad" style={{ maxWidth: 560 }}>
        <p className="t-label">Good evening</p>
        <h1 className="t-display" style={{ margin: "4px 0 24px" }}>12 cards are ready.</h1>
        <button className="pr-btn pr-btn--accent pr-btn--block" style={{ padding: "16px", fontSize: "1.05rem" }}>
          Study now
        </button>
        <p className="faint" style={{ textAlign: "center", marginTop: 10, fontSize: "0.85rem" }}>
          About 6 minutes · Bayes revision
        </p>

        <hr className="hairline" style={{ margin: "32px 0 16px" }} />
        <p className="t-label" style={{ marginBottom: 8 }}>Your study contexts</p>
        {CONTEXTS.map((c) => (
          <button
            key={c.name}
            className="pr-btn pr-btn--ghost"
            style={{ display: "flex", width: "100%", justifyContent: "space-between", padding: "12px 8px", borderBottom: "1px solid var(--border)", borderRadius: 0 }}
          >
            <span className="t-body" style={{ fontWeight: 560 }}>{c.name}</span>
            <span className="muted pr-num" style={{ fontSize: "0.85rem" }}>
              {c.due > 0 ? `${c.due} due` : "clear"}
            </span>
          </button>
        ))}
        <p className="faint" style={{ marginTop: 20, fontSize: "0.82rem" }}>{RECENT.join(" · ")}</p>
      </div>
    </div>
  );
}

function ReviewA() {
  const [revealed, setRevealed] = useState(false);
  const [step, setStep] = useState(0); // scaffold steps shown
  const [calib, setCalib] = useState(false);
  const [rated, setRated] = useState<string | null>(null);
  const revealRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    revealRef.current?.focus();
  }, []);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const t = e.target as HTMLElement;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      if (!revealed && (e.key === " " || e.key === "Enter")) {
        e.preventDefault();
        setRevealed(true);
      } else if (revealed && ["1", "2", "3", "4"].includes(e.key)) {
        setRated(RATINGS[Number(e.key) - 1].key);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [revealed]);

  return (
    <div className="content">
      <div className="va-progress" style={{ width: `${(SESSION.position / SESSION.total) * 100}%` }} />
      <div style={{ display: "flex", justifyContent: "space-between", padding: "14px 18px", fontSize: "0.8rem" }}>
        <button className="pr-btn pr-btn--ghost" style={{ padding: "4px 8px" }}>✕ Exit</button>
        <span className="faint pr-num">{SESSION.position} / {SESSION.total} · {SESSION.contextName}</span>
      </div>

      <div className="va-stage">
        <p className="t-label">{SESSION.facet.concept}</p>
        <h1 className="t-headline measure">{SESSION.facet.promptText}</h1>

        {!revealed ? (
          <>
            <button ref={revealRef} className="pr-btn pr-btn--accent" style={{ padding: "14px 40px", fontSize: "1.05rem" }} onClick={() => setRevealed(true)}>
              Reveal
            </button>
            <p className="faint" style={{ fontSize: "0.78rem" }}>Press space, or try to recall it first.</p>
            <NudgeA step={step} setStep={setStep} compact />
          </>
        ) : (
          <div className="reveal" style={{ display: "flex", flexDirection: "column", gap: 24, alignItems: "center", width: "100%", maxWidth: 560 }}>
            <p className="t-body measure" style={{ fontSize: "1.15rem" }}>{SESSION.facet.expectedRecall}</p>
            <div style={{ width: "100%" }}>
              <p className="t-label" style={{ marginBottom: 8 }}>How well did you recall it?</p>
              <div className="rating-row">
                {RATINGS.map((r) => (
                  <button key={r.key} className="rating" data-selected={rated === r.key} onClick={() => setRated(r.key)}>
                    <span className="k">{r.key}</span>
                    <span className="iv pr-num">{r.interval}</span>
                  </button>
                ))}
              </div>
            </div>
            <div style={{ display: "flex", gap: 16, fontSize: "0.82rem" }}>
              <button className="pr-btn pr-btn--ghost" onClick={() => setStep((s) => Math.max(s, 1))}>Need a nudge?</button>
              <button className="pr-btn pr-btn--ghost" onClick={() => setCalib((c) => !c)}>Something off?</button>
            </div>
            <NudgeA step={step} setStep={setStep} />
            {calib && (
              <div className="reveal" style={{ width: "100%" }}>
                <p className="faint" style={{ fontSize: "0.78rem", marginBottom: 8 }}>This won't affect your memory schedule.</p>
                <div className="calib-list" style={{ justifyContent: "center" }}>
                  {CALIBRATION.map((c) => <button key={c} className="calib">{c}</button>)}
                </div>
              </div>
            )}
            {rated && <p className="pr-chip pr-chip--accent reveal">Next review in {RATINGS.find((r) => r.key === rated)!.interval} · FSRS</p>}
          </div>
        )}
      </div>
    </div>
  );
}

function NudgeA({ step, setStep, compact }: { step: number; setStep: (fn: (s: number) => number) => void; compact?: boolean }) {
  if (step === 0) {
    return compact ? (
      <button className="pr-btn pr-btn--ghost" style={{ fontSize: "0.82rem" }} onClick={() => setStep((s) => Math.max(s, 1))}>
        Stuck? Ask for a hint
      </button>
    ) : null;
  }
  return (
    <div className="reveal" style={{ display: "flex", flexDirection: "column", gap: 8, width: "100%", maxWidth: 560 }}>
      {SCAFFOLD.slice(0, step).map((s) => (
        <div key={s.move} className="scaffold-step" style={{ textAlign: "left" }}>
          <span className="lead"><span className="pr-dot" /><span className="t-label" style={{ color: "var(--accent)" }}>{s.move.replace(/_/g, " ")}</span></span>
          <p className="t-body" style={{ margin: 0 }}>{s.text}</p>
        </div>
      ))}
      {step < SCAFFOLD.length && (
        <button className="pr-btn pr-btn--ghost" style={{ alignSelf: "flex-start", fontSize: "0.82rem" }} onClick={() => setStep((s) => s + 1)}>
          Still stuck? Go deeper
        </button>
      )}
    </div>
  );
}
