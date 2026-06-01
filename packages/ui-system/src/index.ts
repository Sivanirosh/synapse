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

export type InterfaceLocale = "en" | "fr";

export type InterfaceLocalePreference = {
  readonly interfaceLocale: InterfaceLocale;
};

export type TranslationKey =
  | "emptyStudyContext"
  | "localFirstWorkspace"
  | "navHome"
  | "navAuthoring"
  | "navReview"
  | "navInsights"
  | "navChat"
  | "navLibrary"
  | "navDecks"
  | "settings"
  | "studyNow"
  | "dueNow"
  | "appearance"
  | "interfaceLanguage";

const APPEARANCE_STORAGE_KEY = "synapse.appearance";
const INTERFACE_LOCALE_STORAGE_KEY = "synapse.interfaceLocale";

// Public Reading Room (DESIGN.md): committed warm-graphite surface, single warm
// ochre accent, neo-grotesque type, flat tonal depth. Light = warm paper by day,
// Night = warm slate by night. Never #000/#fff; every neutral tinted warm.
const FONT_STACK =
  "Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Helvetica Neue', Arial, sans-serif";

const tokenSets: Record<ResolvedAppearanceMode, AppearanceTokens> = {
  light: {
    mode: "light",
    color: {
      surfaceCanvas: "#f3efe7",
      surfacePanel: "#fbf8f2",
      surfaceRaised: "#fdfbf6",
      surfaceSunken: "#ece6da",
      textPrimary: "#2a2722",
      textMuted: "#6b6457",
      textFaint: "#978e7d",
      accent: "#b8761f",
      accentPress: "#9c631a",
      accentSoft: "rgba(184, 118, 31, 0.12)",
      onAccent: "#fbf8f2",
      borderSubtle: "#ded7c9",
      borderStrong: "#c8bfac",
      danger: "#b8432d",
      focus: "#b8761f"
    },
    spacing: { page: "32px", stack: "16px" },
    radius: { control: "9px", panel: "14px" },
    typography: { fontFamily: FONT_STACK }
  },
  night: {
    mode: "night",
    color: {
      surfaceCanvas: "#1a1814",
      surfacePanel: "#221f19",
      surfaceRaised: "#2c2820",
      surfaceSunken: "#14120f",
      textPrimary: "#ece6da",
      textMuted: "#a59c8b",
      textFaint: "#7c7464",
      accent: "#e0a33c",
      accentPress: "#c98e2c",
      accentSoft: "rgba(224, 163, 60, 0.16)",
      onAccent: "#1a1814",
      borderSubtle: "#34302a",
      borderStrong: "#443f35",
      danger: "#e5675a",
      focus: "#e0a33c"
    },
    spacing: { page: "32px", stack: "16px" },
    radius: { control: "9px", panel: "14px" },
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
    localFirstWorkspace: "Local-first learning workspace",
    navHome: "Home",
    navAuthoring: "Authoring",
    navReview: "Review",
    navInsights: "Insights",
    navChat: "Chat",
    navLibrary: "Library",
    navDecks: "Decks",
    settings: "Settings",
    studyNow: "Study now",
    dueNow: "due now",
    appearance: "Appearance",
    interfaceLanguage: "Interface language"
  },
  fr: {
    emptyStudyContext: "Aucun contexte d'etude selectionne.",
    localFirstWorkspace: "Espace d'apprentissage local",
    navHome: "Accueil",
    navAuthoring: "Creation",
    navReview: "Reviser",
    navInsights: "Analyses",
    navChat: "Discuter",
    navLibrary: "Bibliotheque",
    navDecks: "Decks",
    settings: "Parametres",
    studyNow: "Etudier",
    dueNow: "a reviser",
    appearance: "Apparence",
    interfaceLanguage: "Langue de l'interface"
  }
};
