import { appearanceTokens } from "@synapse/ui-system";

export function App() {
  return (
    <main
      style={{
        minHeight: "100vh",
        background: appearanceTokens.colorBackground,
        color: appearanceTokens.colorText,
        fontFamily:
          "Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
        padding: "32px"
      }}
    >
      <section aria-labelledby="synapse-title">
        <p style={{ color: appearanceTokens.colorAccent, margin: 0 }}>
          Local-first learning workspace
        </p>
        <h1 id="synapse-title">Synapse</h1>
        <p>No Study Context selected.</p>
      </section>
    </main>
  );
}
