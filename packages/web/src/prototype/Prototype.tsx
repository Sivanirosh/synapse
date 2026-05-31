// PROTOTYPE — throwaway. Three structurally different takes on the Synapse
// Review loop (the heart) + Home, switchable via ?variant= / ?screen= / ?theme=.
// All share the Public Reading Room language (DESIGN.md); they disagree about
// STRUCTURE, not colour. Delete once a direction wins (see NOTES.md).
import { useEffect, useState } from "react";
import { injectPrototypeStyles } from "./styles";
import { Switcher } from "./Switcher";
import { VariantA } from "./VariantA";
import { VariantB } from "./VariantB";
import { VariantC } from "./VariantC";

export type VariantKey = "A" | "B" | "C";
export type Screen = "home" | "review";
export type Theme = "light" | "night";

function readParam<T extends string>(key: string, allowed: readonly T[], fallback: T): T {
  const raw = new URLSearchParams(window.location.search).get(key);
  return allowed.includes(raw as T) ? (raw as T) : fallback;
}

export function Prototype() {
  injectPrototypeStyles();
  const [variant, setVariant] = useState<VariantKey>(() => readParam("variant", ["A", "B", "C"], "A"));
  const [screen, setScreen] = useState<Screen>(() => readParam("screen", ["home", "review"], "review"));
  const [theme, setTheme] = useState<Theme>(() => readParam("theme", ["light", "night"], "night"));

  // Keep the URL in sync so a variant is shareable and reload-stable.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    params.set("variant", variant);
    params.set("screen", screen);
    params.set("theme", theme);
    window.history.replaceState(null, "", `${window.location.pathname}?${params}`);
  }, [variant, screen, theme]);

  // ← / → cycle variants, unless typing.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      const order: VariantKey[] = ["A", "B", "C"];
      const i = order.indexOf(variant);
      setVariant(order[(i + (e.key === "ArrowRight" ? 1 : -1) + order.length) % order.length]);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [variant]);

  return (
    <div className="pr-root" data-theme={theme}>
      {variant === "A" && <VariantA screen={screen} />}
      {variant === "B" && <VariantB screen={screen} />}
      {variant === "C" && <VariantC screen={screen} />}
      <Switcher
        variant={variant}
        screen={screen}
        theme={theme}
        onVariant={setVariant}
        onScreen={setScreen}
        onTheme={setTheme}
      />
    </div>
  );
}
