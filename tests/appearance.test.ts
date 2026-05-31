import { describe, expect, it } from "vitest";
import {
  createAppearancePreferenceStore,
  getAppearanceTokens,
  resolveAppearanceMode
} from "@synapse/ui-system";
import { App } from "../packages/web/src/App";

function createMemoryStorage(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial));

  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value)
  };
}

describe("Appearance UI system", () => {
  it("exposes semantic tokens for light and night modes", () => {
    expect(getAppearanceTokens("light")).toMatchObject({
      mode: "light",
      color: {
        surfaceCanvas: expect.any(String),
        surfacePanel: expect.any(String),
        textPrimary: expect.any(String),
        accent: expect.any(String),
        borderSubtle: expect.any(String)
      },
      spacing: {
        page: expect.any(String)
      },
      typography: {
        fontFamily: expect.any(String)
      }
    });
    expect(getAppearanceTokens("night")).toMatchObject({
      mode: "night",
      color: {
        surfaceCanvas: expect.any(String),
        textPrimary: expect.any(String)
      }
    });
    expect(getAppearanceTokens("light").color.surfaceCanvas).not.toBe(getAppearanceTokens("night").color.surfaceCanvas);
  });

  it("represents light, night, and system preference modes", () => {
    expect(resolveAppearanceMode("light", { prefersDark: true })).toBe("light");
    expect(resolveAppearanceMode("night", { prefersDark: false })).toBe("night");
    expect(resolveAppearanceMode("system", { prefersDark: true })).toBe("night");
    expect(resolveAppearanceMode("system", { prefersDark: false })).toBe("light");
  });

  it("persists and reloads Appearance mode", () => {
    const storage = createMemoryStorage();
    const store = createAppearancePreferenceStore(storage);

    expect(store.get()).toEqual({ mode: "system" });
    store.set({ mode: "night" });

    expect(createAppearancePreferenceStore(storage).get()).toEqual({ mode: "night" });
  });

  it("renders the shell with semantic tokens from UI-system", () => {
    const element = App({ appearanceMode: "night" });
    const tokens = getAppearanceTokens("night");

    expect(element.props["data-appearance-mode"]).toBe("night");
    expect(element.props.style.background).toBe(tokens.color.surfaceCanvas);
    expect(element.props.style.color).toBe(tokens.color.textPrimary);
  });
});
