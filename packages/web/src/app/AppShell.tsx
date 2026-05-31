import { useMemo, useState } from "react";
import type { AppearanceMode, InterfaceLocale, ResolvedAppearanceMode } from "@synapse/ui-system";
import { Shell } from "../components/Shell";
import { dataClient } from "../data/fixtures";
import { HomeScreen } from "../screens/HomeScreen";
import { ReviewScreen } from "../screens/ReviewScreen";
import { ChatScreen, InsightsScreen } from "../screens/PlaceholderScreens";
import { SettingsScreen } from "../screens/SettingsScreen";
import type { Screen } from "./nav";

export type AppShellProps = {
  readonly resolvedMode: ResolvedAppearanceMode;
  readonly appearancePref: AppearanceMode;
  readonly locale: InterfaceLocale;
  readonly onSetMode: (mode: AppearanceMode) => void;
  readonly onSetLocale: (locale: InterfaceLocale) => void;
};

export function AppShell(props: AppShellProps) {
  const dashboard = useMemo(() => dataClient.getDashboard(), []);
  const [screen, setScreen] = useState<Screen>("home");
  const [reviewContextId, setReviewContextId] = useState(dashboard.primaryContextId);
  const activeContext = dataClient.getContext(reviewContextId) ?? dashboard.contexts[0];

  function startReview(contextId: string) {
    setReviewContextId(contextId);
    setScreen("review");
  }

  return (
    <Shell
      screen={screen}
      onNavigate={setScreen}
      locale={props.locale}
      resolvedMode={props.resolvedMode}
      onToggleMode={() => props.onSetMode(props.resolvedMode === "night" ? "light" : "night")}
      contextName={activeContext.name}
      due={dashboard.dueTotal}
    >
      {screen === "home" && <HomeScreen locale={props.locale} onStartReview={startReview} />}
      {screen === "review" && <ReviewScreen contextId={reviewContextId} onExit={() => setScreen("home")} />}
      {screen === "insights" && <InsightsScreen />}
      {screen === "chat" && <ChatScreen />}
      {screen === "settings" && (
        <SettingsScreen
          appearancePref={props.appearancePref}
          locale={props.locale}
          onSetMode={props.onSetMode}
          onSetLocale={props.onSetLocale}
        />
      )}
    </Shell>
  );
}
