export const uiSystemPackage = {
  name: "@synapse/ui-system",
  owns: "Learning experience primitives"
} as const;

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
    readonly textPrimary: string;
    readonly textMuted: string;
    readonly accent: string;
    readonly borderSubtle: string;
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

export type InterfaceLocale = "en" | "fr";

export type InterfaceLocalePreference = {
  readonly interfaceLocale: InterfaceLocale;
};

export type TranslationKey = "emptyStudyContext" | "localFirstWorkspace";

const APPEARANCE_STORAGE_KEY = "synapse.appearance";
const INTERFACE_LOCALE_STORAGE_KEY = "synapse.interfaceLocale";

const tokenSets: Record<ResolvedAppearanceMode, AppearanceTokens> = {
  light: {
    mode: "light",
    color: {
      surfaceCanvas: "#f7f4ef",
      surfacePanel: "#ffffff",
      textPrimary: "#1f2937",
      textMuted: "#5b6472",
      accent: "#0f766e",
      borderSubtle: "#d8d3c8"
    },
    spacing: {
      page: "32px",
      stack: "16px"
    },
    radius: {
      control: "6px",
      panel: "8px"
    },
    typography: {
      fontFamily: "Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
    }
  },
  night: {
    mode: "night",
    color: {
      surfaceCanvas: "#111315",
      surfacePanel: "#1a1d21",
      textPrimary: "#f4f1ea",
      textMuted: "#a7adb7",
      accent: "#7dd3c7",
      borderSubtle: "#30343a"
    },
    spacing: {
      page: "32px",
      stack: "16px"
    },
    radius: {
      control: "6px",
      panel: "8px"
    },
    typography: {
      fontFamily: "Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
    }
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

export function createInterfaceLocalePreferenceStore(storage: AppearancePreferenceStorage) {
  return {
    get(): InterfaceLocalePreference {
      const raw = storage.getItem(INTERFACE_LOCALE_STORAGE_KEY);

      if (raw === "en" || raw === "fr") {
        return { interfaceLocale: raw };
      }

      return { interfaceLocale: "en" };
    },
    set(preference: InterfaceLocalePreference) {
      assertInterfaceLocale(preference.interfaceLocale);
      storage.setItem(INTERFACE_LOCALE_STORAGE_KEY, preference.interfaceLocale);
    }
  };
}

export function formatInterfaceDate(value: string | Date, interfaceLocale: InterfaceLocale): string {
  assertInterfaceLocale(interfaceLocale);

  return new Intl.DateTimeFormat(interfaceLocale, {
    dateStyle: "medium",
    timeZone: "UTC"
  }).format(new Date(value));
}

export function translate(key: TranslationKey, interfaceLocale: InterfaceLocale): string {
  assertInterfaceLocale(interfaceLocale);
  return translations[interfaceLocale][key];
}

function assertAppearanceMode(mode: string): asserts mode is AppearanceMode {
  if (mode !== "light" && mode !== "night" && mode !== "system") {
    throw new Error("Unsupported Appearance mode");
  }
}

function assertInterfaceLocale(locale: string): asserts locale is InterfaceLocale {
  if (locale !== "en" && locale !== "fr") {
    throw new Error("Unsupported Interface locale");
  }
}

const translations: Record<InterfaceLocale, Record<TranslationKey, string>> = {
  en: {
    emptyStudyContext: "No Study Context selected.",
    localFirstWorkspace: "Local-first learning workspace"
  },
  fr: {
    emptyStudyContext: "Aucun contexte d'etude selectionne.",
    localFirstWorkspace: "Espace d'apprentissage local"
  }
};
