import { getAppearanceTokens, translate, type AppearanceMode, type InterfaceLocale } from "@synapse/ui-system";

export type AppProps = {
  readonly appearanceMode?: AppearanceMode;
  readonly interfaceLocale?: InterfaceLocale;
};

export function App({ appearanceMode = "system", interfaceLocale = "en" }: AppProps = {}) {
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
      <section aria-labelledby="synapse-title">
        <p style={{ color: appearanceTokens.color.accent, margin: 0 }}>
          {translate("localFirstWorkspace", interfaceLocale)}
        </p>
        <h1 id="synapse-title">Synapse</h1>
        <p>{translate("emptyStudyContext", interfaceLocale)}</p>
      </section>
    </main>
  );
}
