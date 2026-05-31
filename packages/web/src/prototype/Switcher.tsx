// PROTOTYPE — floating variant switcher. Hidden in production builds.
import type { Screen, Theme, VariantKey } from "./Prototype";

const VARIANT_NAMES: Record<VariantKey, string> = {
  A: "Single-column focus",
  B: "Two-pane study desk",
  C: "Tutor-led dialogue"
};

export function Switcher(props: {
  readonly variant: VariantKey;
  readonly screen: Screen;
  readonly theme: Theme;
  readonly onVariant: (v: VariantKey) => void;
  readonly onScreen: (s: Screen) => void;
  readonly onTheme: (t: Theme) => void;
}) {
  const env = (import.meta as unknown as { env?: { PROD?: boolean } }).env;
  if (env?.PROD) return null;

  const order: VariantKey[] = ["A", "B", "C"];
  const idx = order.indexOf(props.variant);
  const step = (delta: number) => props.onVariant(order[(idx + delta + order.length) % order.length]);

  return (
    <div className="proto-switch" role="region" aria-label="Prototype variant switcher">
      <button onClick={() => step(-1)} aria-label="Previous variant" title="Previous (←)">◀</button>
      <span className="label">
        {props.variant} — {VARIANT_NAMES[props.variant]}
      </span>
      <button onClick={() => step(1)} aria-label="Next variant" title="Next (→)">▶</button>
      <span className="div" />
      <span className="seg" role="group" aria-label="Screen">
        <button data-on={props.screen === "home"} onClick={() => props.onScreen("home")}>Home</button>
        <button data-on={props.screen === "review"} onClick={() => props.onScreen("review")}>Review</button>
      </span>
      <span className="div" />
      <span className="seg" role="group" aria-label="Theme">
        <button data-on={props.theme === "light"} onClick={() => props.onTheme("light")}>Light</button>
        <button data-on={props.theme === "night"} onClick={() => props.onTheme("night")}>Night</button>
      </span>
    </div>
  );
}
