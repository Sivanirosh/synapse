import {
  getAppearanceTokens,
  type AppearanceMode,
  type InterfaceLocale,
  type ResolvedAppearanceMode
} from "@synapse/ui-system";
import { AppShell } from "./app/AppShell";
import { InterfaceLocaleProvider } from "./app/locale";
import { useAppearance, useLocale } from "./app/theme";

export type AppProps = {
  readonly appearanceMode?: ResolvedAppearanceMode;
  readonly appearancePref?: AppearanceMode;
  readonly interfaceLocale?: InterfaceLocale;
  readonly onSetMode?: (mode: AppearanceMode) => void;
  readonly onSetLocale?: (locale: InterfaceLocale) => void;
};

// Pure, hook-free root. The appearance test calls App({ appearanceMode }) directly
// and inspects the returned element's data-appearance-mode and token-driven style,
// so this function must not use hooks and must keep that contract.
export function App({
  appearanceMode = "light",
  appearancePref = "system",
  interfaceLocale = "en",
  onSetMode,
  onSetLocale
}: AppProps = {}) {
  const tokens = getAppearanceTokens(appearanceMode);

  return (
    <div
      className="syn-root"
      data-appearance-mode={tokens.mode}
      data-interface-locale={interfaceLocale}
      style={{
        background: tokens.color.surfaceCanvas,
        color: tokens.color.textPrimary,
        minHeight: "100vh",
        fontFamily: tokens.typography.fontFamily
      }}
    >
      <InterfaceLocaleProvider locale={interfaceLocale}>
        <AppShell
          resolvedMode={tokens.mode}
          appearancePref={appearancePref}
          locale={interfaceLocale}
          onSetMode={onSetMode ?? (() => undefined)}
          onSetLocale={onSetLocale ?? (() => undefined)}
        />
      </InterfaceLocaleProvider>
    </div>
  );
}

// Hooked entry used by main.tsx: resolves live Appearance + Interface locale,
// paints tokens onto the document, and feeds the pure App.
export function MountedApp() {
  const { mode, resolved, setMode } = useAppearance();
  const { locale, setLocale } = useLocale();

  return (
    <App
      appearanceMode={resolved}
      appearancePref={mode}
      interfaceLocale={locale}
      onSetMode={setMode}
      onSetLocale={setLocale}
    />
  );
}
