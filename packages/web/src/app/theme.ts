// Appearance + locale wiring. Single source of truth is @synapse/ui-system:
// these hooks read its preference stores and paint its tokens onto the document
// as --syn-* CSS variables. System mode follows prefers-color-scheme live.
import { useCallback, useEffect, useState } from "react";
import {
  createAppearancePreferenceStore,
  createInterfaceLocalePreferenceStore,
  getAppearanceTokens,
  interfaceTextDirection,
  resolveAppearanceMode,
  type AppearanceMode,
  type AppearanceTokens,
  type InterfaceLocale,
  type ResolvedAppearanceMode
} from "@synapse/ui-system";

const storage =
  typeof window !== "undefined"
    ? window.localStorage
    : { getItem: () => null, setItem: () => undefined };

function applyTokens(tokens: AppearanceTokens): void {
  if (typeof document === "undefined") return;
  const c = tokens.color;
  const vars: Record<string, string> = {
    "--syn-canvas": c.surfaceCanvas,
    "--syn-panel": c.surfacePanel,
    "--syn-raised": c.surfaceRaised,
    "--syn-sunken": c.surfaceSunken,
    "--syn-ink": c.textPrimary,
    "--syn-muted": c.textMuted,
    "--syn-faint": c.textFaint,
    "--syn-accent": c.accent,
    "--syn-accent-press": c.accentPress,
    "--syn-accent-soft": c.accentSoft,
    "--syn-on-accent": c.onAccent,
    "--syn-border": c.borderSubtle,
    "--syn-border-strong": c.borderStrong,
    "--syn-danger": c.danger,
    "--syn-focus": c.focus,
    "--syn-font": tokens.typography.fontFamily,
    "--syn-r-control": tokens.radius.control,
    "--syn-r-panel": tokens.radius.panel
  };
  const root = document.documentElement;
  for (const [key, value] of Object.entries(vars)) root.style.setProperty(key, value);
  root.dataset.appearanceMode = tokens.mode;
  root.style.colorScheme = tokens.mode === "night" ? "dark" : "light";
}

function prefersDark(): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function"
    ? window.matchMedia("(prefers-color-scheme: dark)").matches
    : false;
}

export function useAppearance() {
  const [mode, setModeState] = useState<AppearanceMode>(() => createAppearancePreferenceStore(storage).get().mode);
  const [systemDark, setSystemDark] = useState<boolean>(prefersDark);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => setSystemDark(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const resolved: ResolvedAppearanceMode = resolveAppearanceMode(mode, { prefersDark: systemDark });

  useEffect(() => {
    applyTokens(getAppearanceTokens(mode, { prefersDark: systemDark }));
  }, [mode, systemDark]);

  const setMode = useCallback((next: AppearanceMode) => {
    createAppearancePreferenceStore(storage).set({ mode: next });
    setModeState(next);
  }, []);

  return { mode, resolved, setMode };
}

export function useLocale() {
  const [locale, setLocaleState] = useState<InterfaceLocale>(
    () => createInterfaceLocalePreferenceStore(storage).get().interfaceLocale
  );

  useEffect(() => {
    if (typeof document === "undefined") return;
    document.documentElement.lang = locale;
    document.documentElement.dir = interfaceTextDirection(locale);
    document.documentElement.dataset.interfaceLocale = locale;
  }, [locale]);

  const setLocale = useCallback((next: InterfaceLocale) => {
    createInterfaceLocalePreferenceStore(storage).set({ interfaceLocale: next });
    setLocaleState(next);
  }, []);

  return { locale, setLocale };
}
