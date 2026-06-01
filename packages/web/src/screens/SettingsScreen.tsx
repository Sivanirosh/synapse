import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import type {
  DeleteLocalModelRequest,
  HealthStatus,
  ImportLocalModelOptions,
  ImportLocalModelResult,
  LocalModelLibrary,
  LocalModelHealthStatus,
  LocalModelRuntimeStatus,
  ModelConnectionConfig,
  ModelConnectionSource,
  StartLocalModelRuntimeRequest,
  StorageBackupResult,
  StorageInfo,
  StorageResetRequest,
  StorageRestoreRequest,
  UpdateModelConnectionRequest
} from "@synapse/contracts";
import {
  translate,
  type AppearanceMode,
  type InterfaceLocale
} from "@synapse/ui-system";
import { ChevronDown } from "lucide-react";
import { Icon } from "../components/Icon";
import { RecoveryNotice } from "../components/UxState";
import type { IconName } from "../components/Icon";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/lib/utils";

export function SettingsScreen({
  appearancePref,
  locale,
  onSetMode,
  onSetLocale,
  modelConnection,
  runtimeHealth,
  storageInfo,
  storageBusy,
  storageError,
  lastBackup,
  localModels,
  localModelLibraryBusy,
  localModelLibraryError,
  localModelRuntime,
  localModelRuntimeBusy,
  localModelRuntimeError,
  localModel,
  modelChecking,
  modelSaving,
  modelError,
  onSaveModelConnection,
  onCheckModel,
  onImportLocalModel,
  onScanLocalModels,
  onSelectLocalModel,
  onDeleteLocalModel,
  onOpenLocalModelFolder,
  onStartLocalModelRuntime,
  onStopLocalModelRuntime,
  onCheckLocalModelRuntime,
  onCreateBackup,
  onRestoreBackup,
  onResetStorage
}: {
  readonly appearancePref: AppearanceMode;
  readonly locale: InterfaceLocale;
  readonly onSetMode: (mode: AppearanceMode) => void;
  readonly onSetLocale: (locale: InterfaceLocale) => void;
  readonly modelConnection: ModelConnectionConfig | null;
  readonly runtimeHealth: HealthStatus | null;
  readonly storageInfo: StorageInfo | null;
  readonly storageBusy: boolean;
  readonly storageError: string | null;
  readonly lastBackup: StorageBackupResult | null;
  readonly localModels: LocalModelLibrary | null;
  readonly localModelLibraryBusy: boolean;
  readonly localModelLibraryError: string | null;
  readonly localModelRuntime: LocalModelRuntimeStatus | null;
  readonly localModelRuntimeBusy: boolean;
  readonly localModelRuntimeError: string | null;
  readonly localModel: LocalModelHealthStatus | null;
  readonly modelChecking: boolean;
  readonly modelSaving: boolean;
  readonly modelError: string | null;
  readonly onSaveModelConnection: (input: UpdateModelConnectionRequest) => void | Promise<void>;
  readonly onCheckModel: () => void | Promise<void>;
  readonly onImportLocalModel: (file: File, options?: ImportLocalModelOptions) => void | Promise<ImportLocalModelResult | undefined>;
  readonly onScanLocalModels: () => void | Promise<ImportLocalModelResult | undefined>;
  readonly onSelectLocalModel: (modelId: string) => void | Promise<ImportLocalModelResult | undefined>;
  readonly onDeleteLocalModel: (modelId: string, input: DeleteLocalModelRequest) => void | Promise<ImportLocalModelResult | undefined>;
  readonly onOpenLocalModelFolder: () => void | Promise<void>;
  readonly onStartLocalModelRuntime: (input?: StartLocalModelRuntimeRequest) => void | Promise<void>;
  readonly onStopLocalModelRuntime: () => void | Promise<void>;
  readonly onCheckLocalModelRuntime: () => void | Promise<void>;
  readonly onCreateBackup: () => void | Promise<void>;
  readonly onRestoreBackup: (input: StorageRestoreRequest) => void | Promise<void>;
  readonly onResetStorage: (input: StorageResetRequest) => void | Promise<void>;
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
  const [restoreDirectory, setRestoreDirectory] = useState("");
  const [overwriteRestore, setOverwriteRestore] = useState(false);
  const [resetMode, setResetMode] = useState<"demo" | "all">("all");
  const [resetConfirmation, setResetConfirmation] = useState("");
  const [runtimePort, setRuntimePort] = useState("8081");
  const [runtimeContextSize, setRuntimeContextSize] = useState("8192");
  const [modelConfirm, setModelConfirm] = useState<{ readonly modelId: string; readonly displayName: string; readonly deleteFile: boolean } | null>(null);

  useEffect(() => {
    if (!modelConnection) return;
    setSource(modelConnection.source);
    setRuntime(modelConnection.runtime === "ollama" ? "ollama" : "llama.cpp");
    setProviderName(modelConnection.providerName);
    setBaseUrl(modelConnection.baseUrl);
    setModel(modelConnection.model);
    setApiKey("");
  }, [modelConnection]);

  useEffect(() => {
    if (lastBackup) setRestoreDirectory(lastBackup.directory);
  }, [lastBackup]);

  useEffect(() => {
    if (localModelRuntime?.port) setRuntimePort(String(localModelRuntime.port));
  }, [localModelRuntime?.port]);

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

  function importLocalModel(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    if (!file) return;
    void onImportLocalModel(file, { importedAt: new Date().toISOString() });
    event.currentTarget.value = "";
  }

  function startManagedRuntime() {
    const port = Number.parseInt(runtimePort, 10);
    const contextSize = Number.parseInt(runtimeContextSize, 10);
    void onStartLocalModelRuntime({
      ...(Number.isInteger(port) ? { port } : {}),
      ...(Number.isInteger(contextSize) ? { contextSize } : {})
    });
  }

  function runModelConfirm() {
    if (!modelConfirm) return;
    const { modelId, deleteFile } = modelConfirm;
    setModelConfirm(null);
    void onDeleteLocalModel(
      modelId,
      deleteFile ? { deleteFile: true, confirmation: "DELETE LOCAL MODEL FILE" } : { deleteFile: false }
    );
  }

  function submitRestore(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void onRestoreBackup({
      backupDirectory: restoreDirectory,
      overwrite: overwriteRestore,
      ...(overwriteRestore ? { confirmation: "RESTORE" as const } : {})
    });
  }

  function submitReset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void onResetStorage({
      mode: resetMode,
      confirmation: resetConfirmation as StorageResetRequest["confirmation"]
    });
  }

  const storageHealth = storageInfo?.health;
  const resetPhrase = resetMode === "demo" ? "RESET DEMO DATA" : "RESET ALL LOCAL DATA";
  const selectedLocalProfile = localModels?.models.find((profile) => profile.selected);
  const hasUsableLocalModel = Boolean(selectedLocalProfile && selectedLocalProfile.filePresent !== false);

  return (
    <div className="mx-auto flex max-w-[760px] flex-col gap-6">
      <header className="flex flex-col gap-1">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{translate("settings", locale)}</p>
        <h2 className="text-2xl font-bold tracking-tight text-foreground">Preferences</h2>
      </header>

      <Card>
        <CardContent className="flex flex-col gap-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <p className="text-sm font-semibold text-foreground">{translate("appearance", locale)}</p>
              <p className="text-sm text-muted-foreground">Light by day, night by the committed graphite surface.</p>
            </div>
            <ToggleGroup
              type="single"
              variant="outline"
              value={appearancePref}
              onValueChange={(value) => value && onSetMode(value as AppearanceMode)}
              aria-label={translate("appearance", locale)}
            >
              {appearanceOptions.map((option) => (
                <ToggleGroupItem key={option.value} value={option.value} aria-label={option.label}>
                  {option.icon && <Icon name={option.icon} size={15} />}
                  {option.label}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>

          <Separator />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <p className="text-sm font-semibold text-foreground">{translate("interfaceLanguage", locale)}</p>
              <p className="text-sm text-muted-foreground">Controls the app chrome only, separate from each context's Study language.</p>
            </div>
            <ToggleGroup
              type="single"
              variant="outline"
              value={locale}
              onValueChange={(value) => value && onSetLocale(value as InterfaceLocale)}
              aria-label={translate("interfaceLanguage", locale)}
            >
              {localeOptions.map((option) => (
                <ToggleGroupItem key={option.value} value={option.value} aria-label={option.label}>
                  {option.label}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>
        </CardContent>
      </Card>

      <details className="group rounded-xl border bg-card text-card-foreground shadow-sm">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-6 py-4 text-sm font-semibold text-foreground">
          Developer Diagnostics
          <ChevronDown className="size-4 text-muted-foreground transition-transform group-open:rotate-180" />
        </summary>
        <div className="flex flex-col gap-4 px-6 pb-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <p className="text-sm font-semibold text-foreground">Runtime</p>
              <p className="text-sm text-muted-foreground">
                Shows whether this session is using durable local storage, demo data, or a test runtime.
              </p>
            </div>
            <Badge variant={runtimeHealth?.runtime?.databaseMode === "persistent" ? "secondary" : "outline"}>
              {formatRuntimeMode(runtimeHealth)}
            </Badge>
          </div>
          <dl className="grid gap-3 sm:grid-cols-2">
            <DiagnosticItem label="Storage" value={storageHealth?.databasePath ?? runtimeHealth?.runtime?.databasePath ?? "Not reported"} />
            <DiagnosticItem label="Data folder" value={storageHealth?.dataDirectory ?? "Not reported"} />
            <DiagnosticItem label="Demo data" value={runtimeHealth?.runtime?.demoMode ? "Enabled" : "Disabled"} />
            <DiagnosticItem label="Health" value={formatStorageHealth(storageInfo)} />
          </dl>
        </div>
      </details>

      <Card>
        <CardHeader>
          <CardTitle>Local data</CardTitle>
          <CardDescription>Backups are SQLite snapshots with a JSON manifest and hash check.</CardDescription>
          <div className="col-start-2 row-span-2 row-start-1 self-start justify-self-end">
            <Badge variant={storageHealth?.dataPresent ? "secondary" : "outline"}>
              {storageHealth?.dataPresent ? "Data present" : "Empty"}
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          {storageError && <p className="text-sm text-destructive" role="alert">{storageError}</p>}
          {storageHealth?.errorMessage && !storageError && (
            <p className="max-w-prose text-sm text-muted-foreground">{storageHealth.errorMessage}</p>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="button"
              onClick={() => void onCreateBackup()}
              disabled={storageBusy || storageHealth?.status !== "ok"}
            >
              Create backup
            </Button>
            <span className="text-sm break-words text-muted-foreground">
              {lastBackup ? `Manifest: ${lastBackup.manifestPath}` : `Default folder: ${storageHealth?.defaultBackupDirectory ?? "Not available"}`}
            </span>
          </div>

          <form className="flex flex-col gap-4" onSubmit={submitRestore}>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="restore-directory">Backup folder</Label>
                <Input
                  id="restore-directory"
                  value={restoreDirectory}
                  onChange={(event) => setRestoreDirectory(event.currentTarget.value)}
                  placeholder={lastBackup?.directory ?? storageHealth?.defaultBackupDirectory ?? "/path/to/backup"}
                />
              </div>
              <div className="flex items-center gap-3 sm:pt-7">
                <Switch
                  id="overwrite-restore"
                  checked={overwriteRestore}
                  onCheckedChange={(checked) => setOverwriteRestore(checked === true)}
                />
                <Label htmlFor="overwrite-restore" className="text-sm font-normal text-muted-foreground">
                  Confirm overwrite if this runtime is not empty
                </Label>
              </div>
            </div>
            <Button variant="outline" type="submit" className="self-start" disabled={storageBusy || restoreDirectory.trim().length === 0}>
              Restore backup
            </Button>
          </form>

          <form className="flex flex-col gap-4" onSubmit={submitReset}>
            <ToggleGroup
              type="single"
              variant="outline"
              value={resetMode}
              onValueChange={(value) => {
                if (!value) return;
                setResetMode(value as "demo" | "all");
                setResetConfirmation("");
              }}
              aria-label="Reset scope"
            >
              <ToggleGroupItem value="demo">Demo data</ToggleGroupItem>
              <ToggleGroupItem value="all">All local data</ToggleGroupItem>
            </ToggleGroup>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="reset-confirmation">Confirmation</Label>
                <Input
                  id="reset-confirmation"
                  value={resetConfirmation}
                  onChange={(event) => setResetConfirmation(event.currentTarget.value)}
                  placeholder={resetPhrase}
                />
              </div>
            </div>
            <Button variant="destructive" type="submit" className="self-start" disabled={storageBusy || resetConfirmation !== resetPhrase}>
              Reset storage
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Local Model</CardTitle>
          <CardDescription>
            Used for Draft Card generation, answer feedback, and Study chat. Reviewing still works when it is offline.
          </CardDescription>
          <div className="col-start-2 row-span-2 row-start-1 self-start justify-self-end">
            <Badge variant={localModel?.status === "available" ? "secondary" : "outline"}>
              {formatModelStatus(localModel, modelChecking)}
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="space-y-1">
              <p className="text-sm font-semibold text-foreground">Model library</p>
              <p className="text-sm break-words text-muted-foreground">
                {localModels?.modelDirectory ?? "Loading local model folder"}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label className={cn(buttonVariants({ variant: "default" }), "cursor-pointer", localModelLibraryBusy && "pointer-events-none opacity-50")}>
                Add GGUF Model
                <input
                  type="file"
                  accept=".gguf"
                  onChange={importLocalModel}
                  disabled={localModelLibraryBusy}
                  className="hidden"
                />
              </label>
              <Button variant="outline" type="button" onClick={() => void onScanLocalModels()} disabled={localModelLibraryBusy}>
                Scan folder
              </Button>
              <Button variant="outline" type="button" onClick={() => void onOpenLocalModelFolder()} disabled={localModelLibraryBusy}>
                Open folder
              </Button>
            </div>
          </div>

          {localModelLibraryError && <p className="text-sm text-destructive" role="alert">{localModelLibraryError}</p>}

          <div className="flex flex-col gap-3 rounded-lg border bg-muted/40 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-1">
                <p className="text-sm font-semibold text-foreground">llama.cpp runtime</p>
                <p className="text-xs break-words text-muted-foreground">
                  {localModelRuntime?.baseUrl ?? "http://127.0.0.1:8081"}
                </p>
              </div>
              <Badge variant={localModelRuntime?.status === "running" ? "secondary" : "outline"}>
                {formatRuntimeStatus(localModelRuntime)}
              </Badge>
            </div>
            {localModelRuntimeError && <p className="text-sm text-destructive" role="alert">{localModelRuntimeError}</p>}
            <div className="flex flex-wrap items-end gap-3">
              <div className="flex w-24 flex-col gap-1.5">
                <Label htmlFor="runtime-port">Port</Label>
                <Input
                  id="runtime-port"
                  value={runtimePort}
                  onChange={(event) => setRuntimePort(event.currentTarget.value)}
                  inputMode="numeric"
                  placeholder="8081"
                />
              </div>
              <div className="flex w-24 flex-col gap-1.5">
                <Label htmlFor="runtime-context">Context</Label>
                <Input
                  id="runtime-context"
                  value={runtimeContextSize}
                  onChange={(event) => setRuntimeContextSize(event.currentTarget.value)}
                  inputMode="numeric"
                  placeholder="8192"
                />
              </div>
              <Button type="button" onClick={startManagedRuntime} disabled={localModelRuntimeBusy || !hasUsableLocalModel}>
                Start
              </Button>
              <Button variant="outline" type="button" onClick={() => void onStopLocalModelRuntime()} disabled={localModelRuntimeBusy || localModelRuntime?.status !== "running"}>
                Stop
              </Button>
              <Button variant="outline" type="button" onClick={() => void onCheckLocalModelRuntime()} disabled={localModelRuntimeBusy}>
                Test
              </Button>
            </div>
          </div>

          {localModels && localModels.models.length === 0 && (
            <p className="max-w-prose text-sm text-muted-foreground">No GGUF models are registered yet.</p>
          )}

          {localModels && localModels.models.length > 0 && (
            <div className="flex flex-col gap-2" aria-label="Imported GGUF models">
              {localModels.models.map((profile) => (
                <div
                  key={profile.modelId}
                  className={cn(
                    "flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3",
                    profile.filePresent === false && "opacity-70"
                  )}
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold text-foreground">{profile.displayName}</p>
                      {profile.selected && <Badge variant="secondary">Selected</Badge>}
                      {profile.filePresent === false && <Badge variant="outline">Missing file</Badge>}
                    </div>
                    <p className="text-xs break-words text-muted-foreground">
                      {formatBytes(profile.sizeBytes)} · {profile.filename}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      type="button"
                      disabled={profile.selected || profile.filePresent === false || localModelLibraryBusy}
                      onClick={() => void onSelectLocalModel(profile.modelId)}
                    >
                      Use
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      type="button"
                      disabled={localModelLibraryBusy}
                      onClick={() => setModelConfirm({ modelId: profile.modelId, displayName: profile.displayName, deleteFile: false })}
                    >
                      Remove
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      type="button"
                      disabled={localModelLibraryBusy || profile.filePresent === false}
                      onClick={() => setModelConfirm({ modelId: profile.modelId, displayName: profile.displayName, deleteFile: true })}
                    >
                      Delete file
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <details className="group rounded-lg border bg-muted/40">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-2 p-4 text-sm font-semibold text-foreground">
              Advanced Provider Settings
              <ChevronDown className="size-4 text-muted-foreground transition-transform group-open:rotate-180" />
            </summary>
            <form className="flex flex-col gap-4 px-4 pb-4" onSubmit={submitModelConnection}>
              <ToggleGroup
                type="single"
                variant="outline"
                value={source}
                onValueChange={(value) => value && selectSource(value as ModelConnectionSource)}
                aria-label="Model source"
              >
                <ToggleGroupItem value="local">Local</ToggleGroupItem>
                <ToggleGroupItem value="api">API</ToggleGroupItem>
              </ToggleGroup>

              {source === "local" && (
                <ToggleGroup
                  type="single"
                  variant="outline"
                  value={runtime}
                  onValueChange={(value) => value && selectRuntime(value as "ollama" | "llama.cpp")}
                  aria-label="Local model runtime"
                >
                  <ToggleGroupItem value="ollama">Ollama</ToggleGroupItem>
                  <ToggleGroupItem value="llama.cpp">llama.cpp</ToggleGroupItem>
                </ToggleGroup>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="provider-name">Provider</Label>
                  <Input
                    id="provider-name"
                    value={providerName}
                    onChange={(event) => setProviderName(event.currentTarget.value)}
                    placeholder={source === "api" ? "openai-compatible" : runtime}
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="base-url">Base URL</Label>
                  <Input
                    id="base-url"
                    value={baseUrl}
                    onChange={(event) => setBaseUrl(event.currentTarget.value)}
                    placeholder={source === "api" ? "https://api.openai.com/v1" : "http://127.0.0.1:11434"}
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="model-name">Model</Label>
                  <Input
                    id="model-name"
                    value={model}
                    onChange={(event) => setModel(event.currentTarget.value)}
                    placeholder={source === "api" ? "gpt-4.1-mini" : "gemma4:e4b"}
                    required
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="api-key">API key</Label>
                  <Input
                    id="api-key"
                    value={apiKey}
                    onChange={(event) => setApiKey(event.currentTarget.value)}
                    type="password"
                    placeholder={modelConnection?.apiKeyConfigured ? "Configured" : source === "api" ? "Required by most API providers" : "Optional"}
                  />
                </div>
              </div>

              {modelError && <RecoveryNotice kind="model_unavailable" detail={modelError} compact onRetry={() => void onCheckModel()} />}
              {localModel?.status === "unavailable" && !modelError && (
                <RecoveryNotice kind="model_unavailable" detail={localModel.errorMessage} compact onRetry={() => void onCheckModel()} />
              )}

              <div className="flex flex-wrap items-center gap-3">
                <Button type="submit" disabled={modelSaving || model.length === 0 || baseUrl.length === 0}>
                  Save model
                </Button>
                <Button variant="outline" type="button" onClick={() => void onCheckModel()} disabled={modelChecking}>
                  Test connection
                </Button>
              </div>
            </form>
          </details>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Study language</CardTitle>
          <CardDescription>
            Study language belongs to each Deck (the language of Source material, Review Cards, and
            Local Model responses), and is set when you create or edit a Deck. Changing the interface language
            above never touches it.
          </CardDescription>
        </CardHeader>
      </Card>

      <AlertDialog open={modelConfirm !== null} onOpenChange={(open) => { if (!open) setModelConfirm(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {modelConfirm?.deleteFile
                ? `Delete "${modelConfirm.displayName}" from disk?`
                : `Remove "${modelConfirm?.displayName}" from Synapse?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {modelConfirm?.deleteFile
                ? "This permanently deletes the copied GGUF file from the model folder. This cannot be undone."
                : "The model is unregistered from Synapse. The GGUF file stays in the model folder."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant={modelConfirm?.deleteFile ? "destructive" : "default"}
              onClick={runModelConfirm}
            >
              {modelConfirm?.deleteFile ? "Delete file" : "Remove"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function DiagnosticItem({ label, value }: { readonly label: string; readonly value: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{label}</dt>
      <dd className="text-sm break-words text-foreground">{value}</dd>
    </div>
  );
}

function formatModelStatus(model: LocalModelHealthStatus | null, checking: boolean): string {
  if (checking && !model) return "Checking";
  if (model?.status === "available") return `Live · ${model.model ?? "configured"}`;
  if (model?.status === "unavailable") return "Unavailable";
  return "Unknown";
}

function formatRuntimeStatus(runtime: LocalModelRuntimeStatus | null): string {
  if (!runtime) return "Unknown";
  if (runtime.status === "running") return `Running · ${runtime.port}`;
  if (runtime.status === "starting") return "Starting";
  if (runtime.status === "error") return "Needs attention";
  return "Stopped";
}

function formatRuntimeMode(health: HealthStatus | null): string {
  const mode = health?.runtime?.databaseMode;
  if (mode === "persistent") return "Persistent";
  if (mode === "memory-test") return "Memory test";
  if (mode === "injected") return "Injected";
  return "Unknown";
}

function formatStorageHealth(storage: StorageInfo | null): string {
  if (!storage) return "Unknown";
  if (storage.health.status === "ok") {
    const size = storage.health.databaseSizeBytes === undefined ? "" : ` · ${formatBytes(storage.health.databaseSizeBytes)}`;
    return `OK${size}`;
  }
  if (storage.health.status === "unavailable") return "Unavailable";
  return "Needs attention";
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kib = bytes / 1024;
  if (kib < 1024) return `${kib.toFixed(1)} KiB`;
  return `${(kib / 1024).toFixed(1)} MiB`;
}
