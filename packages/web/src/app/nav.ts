import type { IconName } from "../components/Icon";
import type { InterfaceMessageKey } from "@synapse/ui-system";

export type Screen = "home" | "decks" | "authoring" | "review" | "teach-back" | "insights" | "chat" | "settings";

export type NavEntry = {
  readonly screen: Screen;
  readonly icon: IconName;
  readonly labelKey: InterfaceMessageKey;
};

// Primary destinations (rail + bottom bar). Settings is reached from the topbar.
// Deferred surfaces (Exam, Graph, Wiki, Language) stay out per the roadmap.
export const NAV: readonly NavEntry[] = [
  { screen: "home", icon: "home", labelKey: "nav.home" },
  { screen: "decks", icon: "library", labelKey: "nav.decks" },
  { screen: "authoring", icon: "source", labelKey: "nav.authoring" },
  { screen: "review", icon: "review", labelKey: "nav.review" },
  { screen: "teach-back", icon: "chat", labelKey: "nav.teachBack" },
  { screen: "insights", icon: "insights", labelKey: "nav.insights" },
  { screen: "chat", icon: "chat", labelKey: "nav.chat" }
];
