import type { ReactNode } from "react";
import type { LocalModelHealthStatus } from "@synapse/contracts";
import type { InterfaceFormatter, InterfaceLocale, ResolvedAppearanceMode } from "@synapse/ui-system";
import { publicAssetPath } from "../app/assets";
import { NAV, type Screen } from "../app/nav";
import { useInterfaceText } from "../app/locale";
import { Icon } from "./Icon";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

export type ShellProps = {
  readonly screen: Screen;
  readonly onNavigate: (screen: Screen) => void;
  readonly locale: InterfaceLocale;
  readonly resolvedMode: ResolvedAppearanceMode;
  readonly onToggleMode: () => void;
  readonly contextName: string;
  readonly due: number;
  readonly localModel?: LocalModelHealthStatus | null;
  readonly localModelChecking?: boolean;
  readonly children: ReactNode;
};

export function Shell(props: ShellProps) {
  const text = useInterfaceText();
  const logoSrc = publicAssetPath("logo.jpg");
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
          {text.message(entry.labelKey)}
        </button>
      );
    });

  return (
    <div className="shell">
      <nav className="rail" aria-label={text.message("nav.primary")}>
        <img className="rail-brand" src={logoSrc} alt="" aria-hidden="true" />
        {navButtons("rail")}
      </nav>

      <div className="content">
        <header className="topbar">
          <img className="topbar-brand" src={logoSrc} alt="" aria-hidden="true" />
          <h1 className="sr-only">{text.message("common.synapse")}</h1>
          <span
            className="chip model-chip"
            aria-label={text.message("model.localStatusLabel")}
            title={props.localModel?.errorMessage ?? props.localModel?.responseText ?? undefined}
          >
            <span className={`model-dot model-dot--${modelDotState(props.localModel, props.localModelChecking)}`} aria-hidden="true" />
            {formatLocalModelStatus(props.localModel, props.localModelChecking, text)}
          </span>
          <div className="row" style={{ marginLeft: "auto", gap: "var(--s2)" }}>
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  aria-label={props.resolvedMode === "night" ? text.message("appearance.switchToLight") : text.message("appearance.switchToNight")}
                  onClick={props.onToggleMode}
                >
                  <Icon name={props.resolvedMode === "night" ? "sun" : "moon"} size={18} />
                </button>
              </TooltipTrigger>
              <TooltipContent>{props.resolvedMode === "night" ? text.message("appearance.switchToLight") : text.message("appearance.switchToNight")}</TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  aria-current={props.screen === "settings" ? "page" : undefined}
                  aria-label={text.message("nav.settings")}
                  onClick={() => props.onNavigate("settings")}
                >
                  <Icon name="settings" size={18} />
                </button>
              </TooltipTrigger>
              <TooltipContent>{text.message("nav.settings")}</TooltipContent>
            </Tooltip>
          </div>
        </header>

        {/* Keyed by screen so the .page entrance animation replays on every
            tab change (styles.css: page-enter), giving each surface a living feel. */}
        <main key={props.screen} className={`page page--${props.screen}`}>{props.children}</main>
      </div>

      <nav className="bottom-nav" aria-label={text.message("nav.primary")}>
        {navButtons("bar")}
      </nav>
    </div>
  );
}

function formatLocalModelStatus(
  model: LocalModelHealthStatus | null | undefined,
  checking: boolean | undefined,
  text: InterfaceFormatter
): string {
  if (checking && !model) return text.message("model.statusChecking");
  if (model?.status === "available") return text.message("model.statusLive", { model: model.model ?? "configured" });
  if (model?.status === "unavailable") return text.message("model.statusOffline");
  return text.message("model.statusUnknown");
}

// Status is a quiet dot, not the ochre lamp: ochre is reserved for the primary
// action. The text label carries the meaning, so the colour is never load-bearing.
function modelDotState(model: LocalModelHealthStatus | null | undefined, checking: boolean | undefined): "live" | "offline" | "checking" | "unknown" {
  if (model?.status === "available") return "live";
  if (model?.status === "unavailable") return "offline";
  if (checking && !model) return "checking";
  return "unknown";
}
