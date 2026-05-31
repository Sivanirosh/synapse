// PROTOTYPE — throwaway. Design exploration for the Synapse redesign.
// Public Reading Room language from DESIGN.md (warm graphite + single ochre lamp,
// neo-grotesque, flat tonal depth). Carries its own tokens because @synapse/ui-system
// still ships the old teal palette. Delete when a variant wins.

export const PROTOTYPE_STYLES = `
:root { color-scheme: light dark; }
* { box-sizing: border-box; }
html, body, #proto-root { margin: 0; height: 100%; }

[data-theme="light"] {
  --canvas: #f3efe7; --panel: #fbf8f2; --panel-2: #ece6da; --raised: #ffffff;
  --ink: #2a2722; --ink-muted: #6b6457; --ink-faint: #978e7d;
  --accent: #b8761f; --accent-press: #9c631a; --accent-soft: rgba(184,118,31,0.12);
  --on-accent: #fbf8f2;
  --border: #ded7c9; --border-strong: #c8bfac;
  --danger: #b8432d;
  --lift: 0 8px 30px rgba(38,30,14,0.14);
}
[data-theme="night"] {
  --canvas: #19181400; --canvas: #1a1814; --panel: #221f19; --panel-2: #2a261d; --raised: #2c2820;
  --ink: #ece6da; --ink-muted: #a59c8b; --ink-faint: #7c7464;
  --accent: #e0a33c; --accent-press: #c98e2c; --accent-soft: rgba(224,163,60,0.16);
  --on-accent: #1a1814;
  --border: #34302a; --border-strong: #443f35;
  --danger: #e5675a;
  --lift: 0 10px 34px rgba(0,0,0,0.45);
}

.pr-root {
  --font: Inter, "Helvetica Neue", Arial, system-ui, -apple-system, "Segoe UI", sans-serif;
  --r-control: 9px; --r-panel: 14px;
  --ease: cubic-bezier(0.22, 1, 0.36, 1); --dur: 200ms;
  min-height: 100%; background: var(--canvas); color: var(--ink);
  font-family: var(--font); font-size: 16px; line-height: 1.5;
  -webkit-font-smoothing: antialiased; text-rendering: optimizeLegibility;
}
.pr-num { font-variant-numeric: tabular-nums lining-nums; }

/* Type scale: hierarchy from size + weight on one grotesque */
.t-display { font-size: clamp(2rem, 5vw, 3rem); font-weight: 800; letter-spacing: -0.02em; line-height: 1.05; }
.t-headline { font-size: clamp(1.4rem, 3vw, 1.9rem); font-weight: 700; letter-spacing: -0.015em; line-height: 1.15; }
.t-title { font-size: 1.05rem; font-weight: 650; letter-spacing: -0.005em; }
.t-body { font-size: 1rem; font-weight: 420; }
.t-label { font-size: 0.74rem; font-weight: 600; letter-spacing: 0.07em; text-transform: uppercase; color: var(--ink-faint); }
.muted { color: var(--ink-muted); }
.faint { color: var(--ink-faint); }
.measure { max-width: 64ch; }

/* Buttons */
.pr-btn {
  font: inherit; font-weight: 560; border: 1px solid var(--border-strong);
  background: var(--panel); color: var(--ink); border-radius: var(--r-control);
  padding: 10px 16px; cursor: pointer; transition: background var(--dur) var(--ease), border-color var(--dur), transform var(--dur);
}
.pr-btn:hover { background: var(--panel-2); }
.pr-btn:active { transform: translateY(1px); }
.pr-btn--accent { background: var(--accent); border-color: var(--accent); color: var(--on-accent); font-weight: 650; }
.pr-btn--accent:hover { background: var(--accent-press); border-color: var(--accent-press); }
.pr-btn--ghost { background: transparent; border-color: transparent; color: var(--ink-muted); }
.pr-btn--ghost:hover { background: var(--accent-soft); color: var(--ink); }
.pr-btn--block { width: 100%; }

:where(button, a, input, textarea, [tabindex]):focus-visible {
  outline: 2px solid var(--accent); outline-offset: 2px; border-radius: var(--r-control);
}

/* Panels: flat by default, tonal layering, shadow only on lift */
.pr-panel { background: var(--panel); border: 1px solid var(--border); border-radius: var(--r-panel); }
.pr-lift { box-shadow: var(--lift); }
.hairline { height: 1px; background: var(--border); border: 0; }

/* Chips / tags */
.pr-chip { display: inline-flex; align-items: center; gap: 6px; padding: 3px 9px; border-radius: 999px;
  border: 1px solid var(--border); background: var(--panel-2); font-size: 0.78rem; font-weight: 540; color: var(--ink-muted); }
.pr-chip--accent { border-color: var(--accent); color: var(--accent); background: var(--accent-soft); }
.pr-dot { width: 7px; height: 7px; border-radius: 50%; background: var(--accent); }

/* Rating row: differentiate by VALUE (next interval) not hue (One Lamp + a11y) */
.rating-row { display: grid; grid-template-columns: repeat(2, 1fr); gap: 10px; }
@media (min-width: 560px) { .rating-row { grid-template-columns: repeat(4, 1fr); } }
.rating { display: flex; flex-direction: column; gap: 3px; align-items: flex-start;
  padding: 12px 14px; border: 1px solid var(--border-strong); background: var(--panel);
  border-radius: var(--r-control); cursor: pointer; transition: border-color var(--dur), background var(--dur), transform var(--dur); }
.rating:hover { background: var(--panel-2); }
.rating[data-selected="true"] { border-color: var(--accent); background: var(--accent-soft); }
.rating .k { font-size: 0.72rem; font-weight: 700; letter-spacing: 0.04em; }
.rating .iv { font-size: 0.78rem; color: var(--ink-muted); }
.rating .key-hint { margin-left: auto; font-size: 0.66rem; color: var(--ink-faint); border: 1px solid var(--border); border-radius: 5px; padding: 0 5px; }

/* Calibration cluster (prompt-not-memory) */
.calib-list { display: flex; flex-wrap: wrap; gap: 8px; }
.calib { font: inherit; font-size: 0.84rem; color: var(--ink-muted); background: transparent;
  border: 1px dashed var(--border-strong); border-radius: 999px; padding: 6px 12px; cursor: pointer; transition: all var(--dur); }
.calib:hover { color: var(--ink); border-color: var(--ink-faint); background: var(--panel-2); }

/* Tutor scaffold steps */
.scaffold { border-left: 0; }
.scaffold-step { padding: 12px 14px; border: 1px solid var(--border); border-radius: var(--r-control); background: var(--panel-2); }
.scaffold-step .lead { display: flex; align-items: center; gap: 8px; margin-bottom: 4px; }

/* Reveal animation (transform/opacity only) */
.reveal { animation: pr-reveal var(--dur) var(--ease) both; }
@keyframes pr-reveal { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }

/* App shell: mobile-first */
.shell { display: flex; flex-direction: column; min-height: 100vh; }
.topbar { display: flex; align-items: center; gap: 12px; padding: 14px 18px; border-bottom: 1px solid var(--border); position: sticky; top: 0; background: color-mix(in oklab, var(--canvas) 88%, transparent); backdrop-filter: blur(6px); z-index: 5; }
.brand { width: 30px; height: 30px; border-radius: 9px; background: var(--accent); color: var(--on-accent); display: grid; place-items: center; font-weight: 800; font-size: 0.82rem; }
.content { flex: 1; }
.bottom-nav { position: sticky; bottom: 0; display: flex; justify-content: space-around; gap: 4px; padding: 8px 8px calc(8px + env(safe-area-inset-bottom)); border-top: 1px solid var(--border); background: color-mix(in oklab, var(--canvas) 92%, transparent); backdrop-filter: blur(8px); }
.nav-item { flex: 1; display: flex; flex-direction: column; align-items: center; gap: 3px; padding: 6px 4px; border: 0; background: transparent; color: var(--ink-faint); font: inherit; font-size: 0.66rem; font-weight: 600; cursor: pointer; border-radius: 10px; }
.nav-item[data-active="true"] { color: var(--accent); }
.nav-item .ico { font-size: 1.05rem; line-height: 1; }
.rail { display: none; }

@media (min-width: 880px) {
  .shell { flex-direction: row; }
  .rail { display: flex; flex-direction: column; gap: 4px; width: 84px; border-right: 1px solid var(--border); padding: 16px 10px; position: sticky; top: 0; height: 100vh; }
  .rail .brand { margin: 0 auto 14px; }
  .rail .nav-item { font-size: 0.62rem; }
  .bottom-nav { display: none; }
  .topbar { position: sticky; }
}

.wrap { max-width: 1180px; margin: 0 auto; width: 100%; }
.pad { padding: 20px 18px 96px; }
@media (min-width: 880px) { .pad { padding: 32px 36px 48px; } }

/* Variant B panes */
.vb-grid { display: grid; gap: 16px; grid-template-columns: 1fr; }
@media (min-width: 980px) { .vb-grid { grid-template-columns: 240px 1fr 280px; align-items: start; } }
.vb-meta-row { display: flex; justify-content: space-between; padding: 8px 0; border-bottom: 1px solid var(--border); font-size: 0.88rem; }

/* Variant C dialogue */
.turn { display: flex; gap: 12px; padding: 4px 0; }
.turn .av { width: 28px; height: 28px; border-radius: 8px; flex: none; display: grid; place-items: center; font-size: 0.7rem; font-weight: 800; }
.turn .av.tutor { background: var(--accent-soft); color: var(--accent); }
.turn .av.you { background: var(--panel-2); color: var(--ink-muted); border: 1px solid var(--border); }
.bubble { background: var(--panel); border: 1px solid var(--border); border-radius: 14px; padding: 11px 14px; max-width: 60ch; }
.bubble.you { background: var(--panel-2); }
.composer { display: flex; gap: 8px; align-items: flex-end; border: 1px solid var(--border-strong); border-radius: var(--r-panel); padding: 8px; background: var(--panel); }
.composer textarea { flex: 1; resize: none; border: 0; background: transparent; color: var(--ink); font: inherit; padding: 6px; outline: none; }
.mic { width: 40px; height: 40px; border-radius: 10px; border: 1px solid var(--border-strong); background: var(--panel-2); cursor: pointer; font-size: 1.05rem; }

/* Variant A focus mode */
.va-stage { min-height: calc(100vh - 60px); display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 28px; padding: 24px; text-align: center; }
.va-progress { position: fixed; top: 0; left: 0; height: 3px; background: var(--accent); transition: width 380ms var(--ease); }

/* Floating prototype switcher (obviously not part of the design) */
.proto-switch { position: fixed; left: 50%; bottom: 18px; transform: translateX(-50%); z-index: 9999;
  display: flex; align-items: center; gap: 4px; padding: 6px; border-radius: 999px;
  background: #111317; color: #f4f1ea; border: 1px solid #3a3f47; box-shadow: 0 10px 30px rgba(0,0,0,0.4); font-family: Inter, system-ui, sans-serif; }
.proto-switch button { font: inherit; color: inherit; background: transparent; border: 0; cursor: pointer; border-radius: 999px; padding: 6px 10px; font-size: 0.8rem; }
.proto-switch button:hover { background: rgba(255,255,255,0.1); }
.proto-switch .seg { display: flex; background: rgba(255,255,255,0.06); border-radius: 999px; padding: 2px; }
.proto-switch .seg button[data-on="true"] { background: #e0a33c; color: #1a1814; font-weight: 700; }
.proto-switch .label { min-width: 200px; text-align: center; font-size: 0.8rem; font-weight: 600; }
.proto-switch .div { width: 1px; align-self: stretch; background: #3a3f47; margin: 2px 4px; }

@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { transition: none !important; animation: none !important; scroll-behavior: auto !important; }
}
`;

export function injectPrototypeStyles(): void {
  if (document.getElementById("prototype-styles")) return;
  const el = document.createElement("style");
  el.id = "prototype-styles";
  el.textContent = PROTOTYPE_STYLES;
  document.head.appendChild(el);
}
