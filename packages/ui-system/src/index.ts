export const uiSystemPackage = {
  name: "@synapse/ui-system",
  owns: "Learning experience primitives"
} as const;

export * from "./locale";

export type AppearanceMode = "light" | "night" | "system";
export type ResolvedAppearanceMode = "light" | "night";

export type AppearancePreference = {
  readonly mode: AppearanceMode;
};

export type AppearanceEnvironment = {
  readonly prefersDark?: boolean;
};

export type AppearanceTokens = {
  readonly mode: ResolvedAppearanceMode;
  readonly color: {
    readonly surfaceCanvas: string;
    readonly surfacePanel: string;
    readonly surfaceRaised: string;
    readonly surfaceSunken: string;
    readonly textPrimary: string;
    readonly textMuted: string;
    readonly textFaint: string;
    readonly accent: string;
    readonly accentPress: string;
    readonly accentSoft: string;
    readonly onAccent: string;
    readonly borderSubtle: string;
    readonly borderStrong: string;
    readonly danger: string;
    readonly focus: string;
  };
  readonly spacing: {
    readonly page: string;
    readonly stack: string;
  };
  readonly radius: {
    readonly control: string;
    readonly panel: string;
  };
  readonly typography: {
    readonly fontFamily: string;
  };
};

export type AppearancePreferenceStorage = {
  readonly getItem: (key: string) => string | null;
  readonly setItem: (key: string, value: string) => void;
};

const APPEARANCE_STORAGE_KEY = "synapse.appearance";

// Appearance palette (2026 refresh): paired OKLCH light/night surfaces share
// the same graphite hue so mode changes read as a lighting shift, not an
// inversion. The accent is reserved for the primary action, current selection,
// and focus only.
const FONT_STACK =
  "Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Helvetica Neue', Arial, sans-serif";

const tokenSets: Record<ResolvedAppearanceMode, AppearanceTokens> = {
  light: {
    mode: "light",
    color: {
      surfaceCanvas: "oklch(0.972 0.0025 264)",
      surfacePanel: "oklch(0.995 0.0012 264)",
      surfaceRaised: "oklch(0.999 0.0008 264)",
      surfaceSunken: "oklch(0.955 0.0035 264)",
      textPrimary: "oklch(0.215 0.012 264)",
      textMuted: "oklch(0.505 0.012 264)",
      textFaint: "oklch(0.635 0.010 264)",
      accent: "oklch(0.235 0.013 264)",
      accentPress: "oklch(0.165 0.011 264)",
      accentSoft: "oklch(0.55 0.165 264 / 0.10)",
      onAccent: "oklch(0.985 0.0015 264)",
      borderSubtle: "oklch(0.916 0.004 264)",
      borderStrong: "oklch(0.868 0.006 264)",
      danger: "oklch(0.575 0.205 27)",
      focus: "oklch(0.55 0.165 264)"
    },
    spacing: { page: "32px", stack: "16px" },
    radius: { control: "10px", panel: "14px" },
    typography: { fontFamily: FONT_STACK }
  },
  night: {
    mode: "night",
    color: {
      surfaceCanvas: "oklch(0.155 0.008 264)",
      surfacePanel: "oklch(0.205 0.009 264)",
      surfaceRaised: "oklch(0.235 0.010 264)",
      surfaceSunken: "oklch(0.165 0.008 264)",
      textPrimary: "oklch(0.955 0.004 264)",
      textMuted: "oklch(0.715 0.012 264)",
      textFaint: "oklch(0.565 0.012 264)",
      accent: "oklch(0.965 0.003 264)",
      accentPress: "oklch(0.88 0.005 264)",
      accentSoft: "oklch(0.55 0.165 264 / 0.16)",
      onAccent: "oklch(0.185 0.009 264)",
      borderSubtle: "oklch(0.305 0.010 264)",
      borderStrong: "oklch(0.385 0.012 264)",
      danger: "oklch(0.685 0.18 27)",
      focus: "oklch(0.55 0.165 264)"
    },
    spacing: { page: "32px", stack: "16px" },
    radius: { control: "10px", panel: "14px" },
    typography: { fontFamily: FONT_STACK }
  }
};

export function resolveAppearanceMode(
  mode: AppearanceMode,
  environment: AppearanceEnvironment = {}
): ResolvedAppearanceMode {
  if (mode === "system") {
    return environment.prefersDark ? "night" : "light";
  }

  return mode;
}

export function getAppearanceTokens(
  mode: AppearanceMode,
  environment: AppearanceEnvironment = {}
): AppearanceTokens {
  return tokenSets[resolveAppearanceMode(mode, environment)];
}

export function createAppearancePreferenceStore(storage: AppearancePreferenceStorage) {
  return {
    get(): AppearancePreference {
      const raw = storage.getItem(APPEARANCE_STORAGE_KEY);

      if (raw === "light" || raw === "night" || raw === "system") {
        return { mode: raw };
      }

      return { mode: "system" };
    },
    set(preference: AppearancePreference) {
      assertAppearanceMode(preference.mode);
      storage.setItem(APPEARANCE_STORAGE_KEY, preference.mode);
    }
  };
}

function assertAppearanceMode(mode: string): asserts mode is AppearanceMode {
  if (mode !== "light" && mode !== "night" && mode !== "system") {
    throw new Error("Unsupported Appearance mode");
  }
}
