import type { ReactNode } from "react";
import type { LocalModelHealthStatus } from "@synapse/contracts";
import { translate, type InterfaceLocale, type ResolvedAppearanceMode } from "@synapse/ui-system";
import { NAV, type Screen } from "../app/nav";
import { Icon } from "./Icon";

export type ShellProps = {
  readonly screen: Screen;
  readonly onNavigate: (screen: Screen) => void;
  readonly locale: InterfaceLocale;
  readonly resolvedMode: ResolvedAppearanceMode;
  readonly onToggleMode: () => void;
  readonly onOpenChatDock: () => void;
  readonly contextName: string;
  readonly due: number;
  readonly localModel?: LocalModelHealthStatus | null;
  readonly localModelChecking?: boolean;
  readonly children: ReactNode;
};

export function Shell(props: ShellProps) {
  const navButtons = (variant: "rail" | "bar") =>
    NAV.map((entry) => {
      const active = props.screen === entry.screen;
      return (
        <button
          key={entry.screen}
          type="button"
          className="nav-item"
          aria-current={active ? "page" : undefined}
          onClick={() => props.onNavigate(entry.screen)}
        >
          <Icon name={entry.icon} size={variant === "rail" ? 22 : 20} />
          {translate(entry.labelKey, props.locale)}
        </button>
      );
    });

  return (
    <div className="shell">
      <nav className="rail" aria-label="Primary">
        <span className="rail-brand" aria-hidden="true">Sy</span>
        {navButtons("rail")}
      </nav>

      <div className="content">
        <header className="topbar">
          <span className="topbar-brand" aria-hidden="true">Sy</span>
          <h1 className="t-title" style={{ fontWeight: 720 }}>Synapse</h1>
          <span className="chip" aria-label={`Active context ${props.contextName}`}>{props.contextName}</span>
          {props.due > 0 && (
            <span className="chip chip--accent num">{props.due} {translate("dueNow", props.locale)}</span>
          )}
          <span
            className={`chip ${props.localModel?.status === "available" ? "chip--accent" : ""}`}
            aria-label="Local model status"
            title={props.localModel?.errorMessage ?? props.localModel?.responseText ?? undefined}
          >
            {formatLocalModelStatus(props.localModel, props.localModelChecking)}
          </span>
          <div className="row" style={{ marginLeft: "auto", gap: "var(--s2)" }}>
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              aria-label="Open chat dock"
              onClick={props.onOpenChatDock}
            >
              <Icon name="chat" size={18} />
            </button>
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              aria-label={props.resolvedMode === "night" ? "Switch to light appearance" : "Switch to night appearance"}
              onClick={props.onToggleMode}
            >
              <Icon name={props.resolvedMode === "night" ? "sun" : "moon"} size={18} />
            </button>
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              aria-current={props.screen === "settings" ? "page" : undefined}
              aria-label={translate("settings", props.locale)}
              onClick={() => props.onNavigate("settings")}
            >
              <Icon name="settings" size={18} />
            </button>
          </div>
        </header>

        <main className={`page page--${props.screen}`}>{props.children}</main>
      </div>

      <nav className="bottom-nav" aria-label="Primary">
        {navButtons("bar")}
      </nav>
    </div>
  );
}

function formatLocalModelStatus(model: LocalModelHealthStatus | null | undefined, checking: boolean | undefined): string {
  if (checking && !model) return "Local model checking";
  if (model?.status === "available") return `Local model live · ${model.model ?? "configured"}`;
  if (model?.status === "unavailable") return "Local model offline";
  return "Local model unknown";
}
