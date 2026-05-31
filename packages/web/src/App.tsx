import { getAppearanceTokens, type AppearanceMode } from "@synapse/ui-system";

export type AppProps = {
  readonly appearanceMode?: AppearanceMode;
};

export function App({ appearanceMode = "system" }: AppProps = {}) {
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
          Local-first learning workspace
        </p>
        <h1 id="synapse-title">Synapse</h1>
        <p>No Study Context selected.</p>
      </section>
    </main>
  );
}
