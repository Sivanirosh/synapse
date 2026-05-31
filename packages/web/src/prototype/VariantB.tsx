// PROTOTYPE — Variant B: "Two-pane study desk" (the instrument).
// Review as an instrument with visible state: FSRS metadata + source provenance
// flank the prompt; tutor lives in a persistent right rail. Desktop-forward,
// collapses to single column on mobile. "Precise & expert" energy.
import { useState } from "react";
import type { ReactNode } from "react";
import type { Screen } from "./Prototype";
import { CALIBRATION, CONTEXTS, RATINGS, RECENT, SCAFFOLD, SESSION, pct } from "./data";

const NAV = [
  { ico: "◇", label: "Home", screen: "home" },
  { ico: "▤", label: "Library", screen: "home" },
  { ico: "◉", label: "Review", screen: "review" },
  { ico: "▦", label: "Insights", screen: "home" },
  { ico: "✎", label: "Chat", screen: "home" }
] as const;

function ShellB({ screen, children }: { screen: Screen; children: ReactNode }) {
  return (
    <div className="shell">
      <nav className="rail" aria-label="Primary">
        <span className="brand">Sy</span>
        {NAV.map((n) => (
          <button key={n.label} className="nav-item" data-active={n.screen === screen && (n.label === "Home" ? screen === "home" : n.label === "Review")}>
            <span className="ico">{n.ico}</span>{n.label}
          </button>
        ))}
      </nav>
      <div className="content">
        <header className="topbar">
          <strong className="t-title">{SESSION.contextName}</strong>
          <span className="pr-chip">{SESSION.studyLanguage}</span>
          <span className="pr-chip pr-num" style={{ marginLeft: "auto" }}>{CONTEXTS[0].due} due</span>
        </header>
        <div className="wrap pad">{children}</div>
      </div>
      <nav className="bottom-nav" aria-label="Primary">
        {NAV.map((n) => (
          <button key={n.label} className="nav-item" data-active={n.label === "Review" ? screen === "review" : screen === "home" && n.label === "Home"}>
            <span className="ico">{n.ico}</span>{n.label}
          </button>
        ))}
      </nav>
    </div>
  );
}

export function VariantB({ screen }: { readonly screen: Screen }) {
  return <ShellB screen={screen}>{screen === "home" ? <HomeB /> : <ReviewB />}</ShellB>;
}

function HomeB() {
  const stats = [
    { k: "Due now", v: "12" },
    { k: "Retention", v: "86%" },
    { k: "Calibration", v: "8%" },
    { k: "Reviewed (7d)", v: "143" }
  ];
  return (
    <div style={{ display: "grid", gap: 24 }}>
      <h1 className="t-headline">Study desk</h1>
      <div style={{ display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))" }}>
        {stats.map((s) => (
          <div key={s.k} className="pr-panel" style={{ padding: "14px 16px" }}>
            <div className="t-label" style={{ marginBottom: 6 }}>{s.k}</div>
            <div className="t-title pr-num" style={{ fontSize: "1.5rem" }}>{s.v}</div>
          </div>
        ))}
      </div>

      <div>
        <p className="t-label" style={{ marginBottom: 8 }}>Contexts</p>
        <div className="pr-panel">
          {CONTEXTS.map((c, i) => (
            <div key={c.name} className="vb-meta-row" style={{ padding: "14px 16px", borderBottom: i < CONTEXTS.length - 1 ? "1px solid var(--border)" : "0" }}>
              <div>
                <div style={{ fontWeight: 560 }}>{c.name}</div>
                <div className="faint pr-num" style={{ fontSize: "0.8rem" }}>{c.facets} facets · {pct(c.retention)} retention</div>
              </div>
              <button className="pr-btn pr-btn--accent" disabled={c.due === 0} style={{ opacity: c.due === 0 ? 0.5 : 1 }}>
                {c.due > 0 ? `Review ${c.due}` : "Clear"}
              </button>
            </div>
          ))}
        </div>
      </div>

      <div>
        <p className="t-label" style={{ marginBottom: 8 }}>Recent</p>
        {RECENT.map((r) => <p key={r} className="muted" style={{ margin: "4px 0", fontSize: "0.9rem" }}>· {r}</p>)}
      </div>
    </div>
  );
}

function ReviewB() {
  const [revealed, setRevealed] = useState(false);
  const [step, setStep] = useState(1);
  const [rated, setRated] = useState<string | null>(null);
  const f = SESSION.facet;

  return (
    <div className="vb-grid">
      {/* left: session + FSRS instrument state */}
      <aside style={{ display: "grid", gap: 16, alignContent: "start" }}>
        <div>
          <p className="t-label">Session</p>
          <p className="t-title pr-num">{SESSION.position} / {SESSION.total}</p>
        </div>
        <div className="pr-panel" style={{ padding: 14 }}>
          <p className="t-label" style={{ marginBottom: 8 }}>Memory state · FSRS</p>
          {[
            ["State", f.fsrs.state],
            ["Reps", String(f.fsrs.reps)],
            ["Lapses", String(f.fsrs.lapses)],
            ["Stability", `${f.fsrs.stability}d`],
            ["Difficulty", String(f.fsrs.difficulty)]
          ].map(([k, v]) => (
            <div key={k} className="vb-meta-row" style={{ padding: "6px 0", borderBottom: "1px solid var(--border)" }}>
              <span className="muted" style={{ fontSize: "0.85rem" }}>{k}</span>
              <span className="pr-num" style={{ fontSize: "0.85rem" }}>{v}</span>
            </div>
          ))}
          <p className="faint" style={{ fontSize: "0.74rem", marginTop: 8 }}>What this measures, made visible.</p>
        </div>
      </aside>

      {/* center: the prompt */}
      <section style={{ display: "grid", gap: 20, alignContent: "start" }}>
        <div className="pr-panel pr-lift" style={{ padding: "28px 26px" }}>
          <p className="t-label">{f.concept}</p>
          <h1 className="t-headline measure" style={{ margin: "8px 0 20px" }}>{f.promptText}</h1>
          {!revealed ? (
            <button className="pr-btn pr-btn--accent" onClick={() => setRevealed(true)}>Reveal answer</button>
          ) : (
            <p className="t-body reveal" style={{ fontSize: "1.1rem" }}>{f.expectedRecall}</p>
          )}
        </div>

        {revealed && (
          <div className="reveal" style={{ display: "grid", gap: 16 }}>
            <div>
              <p className="t-label" style={{ marginBottom: 8 }}>Memory outcome</p>
              <div className="rating-row">
                {RATINGS.map((r) => (
                  <button key={r.key} className="rating" data-selected={rated === r.key} onClick={() => setRated(r.key)}>
                    <span style={{ display: "flex", width: "100%" }}><span className="k">{r.key}</span><span className="key-hint">{r.hint}</span></span>
                    <span className="iv pr-num">{r.interval}</span>
                  </button>
                ))}
              </div>
            </div>
            <div>
              <p className="t-label" style={{ marginBottom: 8 }}>Prompt problem? <span className="faint" style={{ textTransform: "none", letterSpacing: 0, fontWeight: 400 }}>(records calibration, never penalizes memory)</span></p>
              <div className="calib-list">
                {CALIBRATION.map((c) => <button key={c} className="calib">{c}</button>)}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* right: tutor + provenance */}
      <aside style={{ display: "grid", gap: 16, alignContent: "start" }}>
        <div className="pr-panel" style={{ padding: 14 }}>
          <p className="t-label" style={{ marginBottom: 10 }}>Tutor</p>
          <div style={{ display: "grid", gap: 8 }}>
            {SCAFFOLD.slice(0, step).map((s) => (
              <div key={s.move} className="scaffold-step">
                <span className="lead"><span className="pr-dot" /><span className="t-label" style={{ color: "var(--accent)" }}>{s.move.replace(/_/g, " ")}</span></span>
                <p className="t-body" style={{ margin: 0, fontSize: "0.92rem" }}>{s.text}</p>
              </div>
            ))}
          </div>
          {step < SCAFFOLD.length && (
            <button className="pr-btn pr-btn--block" style={{ marginTop: 10 }} onClick={() => setStep((s) => s + 1)}>
              {step === SCAFFOLD.length - 1 ? "Reveal worked answer" : "Go one step deeper"}
            </button>
          )}
        </div>
        <div className="pr-panel" style={{ padding: 14 }}>
          <p className="t-label" style={{ marginBottom: 8 }}>Source</p>
          <span className="pr-chip pr-chip--accent">{f.classification}</span>
          <p className="muted" style={{ fontSize: "0.85rem", marginTop: 8 }}>{f.source}</p>
        </div>
      </aside>
    </div>
  );
}
