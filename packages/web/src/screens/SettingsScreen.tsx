import {
  translate,
  type AppearanceMode,
  type InterfaceLocale
} from "@synapse/ui-system";
import { Icon } from "../components/Icon";
import type { IconName } from "../components/Icon";

export function SettingsScreen({
  appearancePref,
  locale,
  onSetMode,
  onSetLocale
}: {
  readonly appearancePref: AppearanceMode;
  readonly locale: InterfaceLocale;
  readonly onSetMode: (mode: AppearanceMode) => void;
  readonly onSetLocale: (locale: InterfaceLocale) => void;
}) {
  const appearanceOptions: { value: AppearanceMode; label: string; icon?: IconName }[] = [
    { value: "light", label: "Light", icon: "sun" },
    { value: "night", label: "Night", icon: "moon" },
    { value: "system", label: "System" }
  ];
  const localeOptions: { value: InterfaceLocale; label: string }[] = [
    { value: "en", label: "English" },
    { value: "fr", label: "Français" }
  ];

  return (
    <div className="stack" style={{ maxWidth: "56ch" }}>
      <div>
        <p className="t-label">{translate("settings", locale)}</p>
        <h2 className="t-headline" style={{ marginTop: 6 }}>Preferences</h2>
      </div>

      <section className="between" style={{ flexWrap: "wrap", gap: "var(--s3)" }}>
        <div>
          <p className="t-title">{translate("appearance", locale)}</p>
          <p className="faint" style={{ fontSize: "0.85rem" }}>Light by day, night by the committed graphite surface.</p>
        </div>
        <div className="seg" role="group" aria-label={translate("appearance", locale)}>
          {appearanceOptions.map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={appearancePref === option.value}
              onClick={() => onSetMode(option.value)}
            >
              {option.icon && <Icon name={option.icon} size={15} />}
              {option.label}
            </button>
          ))}
        </div>
      </section>

      <hr className="hairline" />

      <section className="between" style={{ flexWrap: "wrap", gap: "var(--s3)" }}>
        <div>
          <p className="t-title">{translate("interfaceLanguage", locale)}</p>
          <p className="faint" style={{ fontSize: "0.85rem" }}>Controls the app chrome only, separate from each context's Study language.</p>
        </div>
        <div className="seg" role="group" aria-label={translate("interfaceLanguage", locale)}>
          {localeOptions.map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={locale === option.value}
              onClick={() => onSetLocale(option.value)}
            >
              {option.label}
            </button>
          ))}
        </div>
      </section>

      <hr className="hairline" />

      <section>
        <p className="t-title">Study language</p>
        <p className="muted measure" style={{ fontSize: "0.9rem", marginTop: 4 }}>
          Study language belongs to each Study Context (the language of source material, prompts, and
          model responses), and is set when you create or edit a context. Changing the interface language
          above never touches it.
        </p>
      </section>
    </div>
  );
}
