import type { IconName } from "../components/Icon";
import type { TranslationKey } from "@synapse/ui-system";

export type Screen = "home" | "decks" | "authoring" | "review" | "insights" | "chat" | "settings";

export type NavEntry = {
  readonly screen: Screen;
  readonly icon: IconName;
  readonly labelKey: TranslationKey;
};

// Primary destinations (rail + bottom bar). Settings is reached from the topbar.
// Deferred surfaces (Exam, Graph, Wiki, Language) stay out per the roadmap.
export const NAV: readonly NavEntry[] = [
  { screen: "home", icon: "home", labelKey: "navHome" },
  { screen: "decks", icon: "library", labelKey: "navDecks" },
  { screen: "authoring", icon: "source", labelKey: "navAuthoring" },
  { screen: "review", icon: "review", labelKey: "navReview" },
  { screen: "insights", icon: "insights", labelKey: "navInsights" },
  { screen: "chat", icon: "chat", labelKey: "navChat" }
];
