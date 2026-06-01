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

// Palette (DESIGN.md, 2026 refresh): one disciplined indigo lamp, hairline depth,
// high contrast, near-neutral surfaces. Light reads like Notion / Stripe —
// clean, calm, professional for non-technical users. Night reads like
// Vercel / Linear — cool near-black graphite, crisp, technical. The accent is
// reserved for the primary action, the current selection, and focus only.
const FONT_STACK =
  "Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Helvetica Neue', Arial, sans-serif";

const tokenSets: Record<ResolvedAppearanceMode, AppearanceTokens> = {
  light: {
    mode: "light",
    color: {
      surfaceCanvas: "#f7f7f8",
      surfacePanel: "#ffffff",
      surfaceRaised: "#ffffff",
      surfaceSunken: "#eeeef1",
      textPrimary: "#1a1b1f",
      textMuted: "#5b5d67",
      textFaint: "#8a8c97",
      accent: "#5b5bd6",
      accentPress: "#4b49c4",
      accentSoft: "rgba(91, 91, 214, 0.10)",
      onAccent: "#ffffff",
      borderSubtle: "#e7e7ec",
      borderStrong: "#d6d7de",
      danger: "#d92d20",
      focus: "#5b5bd6"
    },
    spacing: { page: "32px", stack: "16px" },
    radius: { control: "10px", panel: "14px" },
    typography: { fontFamily: FONT_STACK }
  },
  night: {
    mode: "night",
    color: {
      surfaceCanvas: "#0b0b0e",
      surfacePanel: "#131318",
      surfaceRaised: "#1a1a20",
      surfaceSunken: "#08080a",
      textPrimary: "#f4f4f7",
      textMuted: "#9e9fab",
      textFaint: "#6b6c78",
      accent: "#6e66e0",
      accentPress: "#5d55d4",
      accentSoft: "rgba(124, 119, 232, 0.18)",
      onAccent: "#ffffff",
      borderSubtle: "#23232a",
      borderStrong: "#313139",
      danger: "#f26b5e",
      focus: "#7c77e8"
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
