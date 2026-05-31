import { useEffect, useState, type FormEvent } from "react";
import type {
  LocalModelHealthStatus,
  ModelConnectionConfig,
  ModelConnectionSource,
  UpdateModelConnectionRequest
} from "@synapse/contracts";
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
  onSetLocale,
  modelConnection,
  localModel,
  modelChecking,
  modelSaving,
  modelError,
  onSaveModelConnection,
  onCheckModel
}: {
  readonly appearancePref: AppearanceMode;
  readonly locale: InterfaceLocale;
  readonly onSetMode: (mode: AppearanceMode) => void;
  readonly onSetLocale: (locale: InterfaceLocale) => void;
  readonly modelConnection: ModelConnectionConfig | null;
  readonly localModel: LocalModelHealthStatus | null;
  readonly modelChecking: boolean;
  readonly modelSaving: boolean;
  readonly modelError: string | null;
  readonly onSaveModelConnection: (input: UpdateModelConnectionRequest) => void | Promise<void>;
  readonly onCheckModel: () => void | Promise<void>;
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
  const [source, setSource] = useState<ModelConnectionSource>("local");
  const [runtime, setRuntime] = useState<"ollama" | "llama.cpp">("ollama");
  const [providerName, setProviderName] = useState("ollama");
  const [baseUrl, setBaseUrl] = useState("http://127.0.0.1:11434");
  const [model, setModel] = useState("");
  const [apiKey, setApiKey] = useState("");

  useEffect(() => {
    if (!modelConnection) return;
    setSource(modelConnection.source);
    setRuntime(modelConnection.runtime === "ollama" ? "ollama" : "llama.cpp");
    setProviderName(modelConnection.providerName);
    setBaseUrl(modelConnection.baseUrl);
    setModel(modelConnection.model);
    setApiKey("");
  }, [modelConnection]);

  function selectSource(nextSource: ModelConnectionSource) {
    setSource(nextSource);
    if (nextSource === "api") {
      setRuntime("llama.cpp");
      setProviderName("openai-compatible");
      setBaseUrl("https://api.openai.com/v1");
      return;
    }

    setRuntime("ollama");
    setProviderName("ollama");
    setBaseUrl("http://127.0.0.1:11434");
  }

  function selectRuntime(nextRuntime: "ollama" | "llama.cpp") {
    setRuntime(nextRuntime);
    setProviderName(nextRuntime);
    setBaseUrl(nextRuntime === "ollama" ? "http://127.0.0.1:11434" : "http://127.0.0.1:8081");
  }

  function submitModelConnection(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void onSaveModelConnection({
      source,
      runtime: source === "api" ? "openai-compatible" : runtime,
      providerName,
      baseUrl,
      model,
      ...(apiKey.length > 0 ? { apiKey } : {})
    });
  }

  return (
    <div className="stack settings-page">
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

      <section className="settings-model">
        <div className="between" style={{ flexWrap: "wrap", gap: "var(--s3)" }}>
          <div>
            <p className="t-title">Model connection</p>
            <p className="faint" style={{ fontSize: "0.85rem" }}>
              Choose the provider and model used by feedback, authoring, and chat.
            </p>
          </div>
          <span className={`chip ${localModel?.status === "available" ? "chip--accent" : ""}`}>
            {formatModelStatus(localModel, modelChecking)}
          </span>
        </div>

        <form className="model-form" onSubmit={submitModelConnection}>
          <div className="seg" role="group" aria-label="Model source">
            <button type="button" aria-pressed={source === "local"} onClick={() => selectSource("local")}>
              Local
            </button>
            <button type="button" aria-pressed={source === "api"} onClick={() => selectSource("api")}>
              API
            </button>
          </div>

          {source === "local" && (
            <div className="seg" role="group" aria-label="Local model runtime">
              <button type="button" aria-pressed={runtime === "ollama"} onClick={() => selectRuntime("ollama")}>
                Ollama
              </button>
              <button type="button" aria-pressed={runtime === "llama.cpp"} onClick={() => selectRuntime("llama.cpp")}>
                llama.cpp
              </button>
            </div>
          )}

          <div className="model-form-grid">
            <label>
              <span>Provider</span>
              <input
                value={providerName}
                onChange={(event) => setProviderName(event.currentTarget.value)}
                placeholder={source === "api" ? "openai-compatible" : runtime}
              />
            </label>
            <label>
              <span>Base URL</span>
              <input
                value={baseUrl}
                onChange={(event) => setBaseUrl(event.currentTarget.value)}
                placeholder={source === "api" ? "https://api.openai.com/v1" : "http://127.0.0.1:11434"}
              />
            </label>
            <label>
              <span>Model</span>
              <input
                value={model}
                onChange={(event) => setModel(event.currentTarget.value)}
                placeholder={source === "api" ? "gpt-4.1-mini" : "gemma4:e4b"}
                required
              />
            </label>
            <label>
              <span>API key</span>
              <input
                value={apiKey}
                onChange={(event) => setApiKey(event.currentTarget.value)}
                type="password"
                placeholder={modelConnection?.apiKeyConfigured ? "Configured" : source === "api" ? "Required by most API providers" : "Optional"}
              />
            </label>
          </div>

          {modelError && <p className="authoring-error" role="alert">{modelError}</p>}
          {localModel?.errorMessage && !modelError && <p className="muted measure" style={{ fontSize: "0.86rem" }}>{localModel.errorMessage}</p>}

          <div className="row" style={{ flexWrap: "wrap" }}>
            <button className="btn btn--accent" type="submit" disabled={modelSaving || model.length === 0 || baseUrl.length === 0}>
              Save model
            </button>
            <button className="btn" type="button" onClick={() => void onCheckModel()} disabled={modelChecking}>
              Test connection
            </button>
          </div>
        </form>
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

function formatModelStatus(model: LocalModelHealthStatus | null, checking: boolean): string {
  if (checking && !model) return "Checking";
  if (model?.status === "available") return `Live · ${model.model ?? "configured"}`;
  if (model?.status === "unavailable") return "Unavailable";
  return "Unknown";
}
