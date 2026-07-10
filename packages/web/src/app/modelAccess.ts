import {
  DEEPSEEK_MODEL_BASE_URL,
  DEEPSEEK_MODEL_NAME,
  DEEPSEEK_MODEL_PROVIDER_NAME,
  OPENAI_CODEX_MODEL_BASE_URL,
  OPENAI_CODEX_MODEL_NAME,
  OPENAI_CODEX_MODEL_PROVIDER_NAME,
  type LocalModelHealthStatus,
  type LocalModelLibrary,
  type LocalModelRuntimeStatus,
  type ModelConnectionConfig,
  type UpdateModelConnectionRequest
} from "@synapse/contracts";

export type ApiModelProviderId = "deepseek" | "openai-codex";

export type ApiModelProviderOption = {
  readonly id: ApiModelProviderId;
  readonly label: string;
  readonly providerName: string;
  readonly baseUrl: string;
  readonly model: string;
};

export type ModelAccessStatus = "checking" | "connected" | "local_stopped" | "not_configured" | "needs_attention";

export type ModelAccessSnapshot = {
  readonly status: ModelAccessStatus;
  readonly profileKind: "api" | "local" | "manual" | "none";
  readonly activeLabel: string;
  readonly providerId?: ApiModelProviderId;
};

export const API_MODEL_PROVIDER_OPTIONS: readonly ApiModelProviderOption[] = [
  {
    id: "deepseek",
    label: "DeepSeek",
    providerName: DEEPSEEK_MODEL_PROVIDER_NAME,
    baseUrl: DEEPSEEK_MODEL_BASE_URL,
    model: DEEPSEEK_MODEL_NAME
  },
  {
    id: "openai-codex",
    label: "OpenAI Codex",
    providerName: OPENAI_CODEX_MODEL_PROVIDER_NAME,
    baseUrl: OPENAI_CODEX_MODEL_BASE_URL,
    model: OPENAI_CODEX_MODEL_NAME
  }
];

export function getApiProviderOption(providerId: ApiModelProviderId): ApiModelProviderOption {
  return API_MODEL_PROVIDER_OPTIONS.find((option) => option.id === providerId) ?? API_MODEL_PROVIDER_OPTIONS[0]!;
}

export function getApiProviderIdForConnection(connection: ModelConnectionConfig | null): ApiModelProviderId {
  return identifyApiProvider(connection) ?? "deepseek";
}

export function identifyApiProvider(connection: ModelConnectionConfig | null): ApiModelProviderId | undefined {
  if (!connection || connection.source !== "api") return undefined;
  if (
    connection.providerName === OPENAI_CODEX_MODEL_PROVIDER_NAME ||
    connection.model === OPENAI_CODEX_MODEL_NAME ||
    normalizeUrl(connection.baseUrl) === normalizeUrl(OPENAI_CODEX_MODEL_BASE_URL)
  ) {
    return "openai-codex";
  }
  if (
    connection.providerName === DEEPSEEK_MODEL_PROVIDER_NAME ||
    connection.model === DEEPSEEK_MODEL_NAME ||
    normalizeUrl(connection.baseUrl) === normalizeUrl(DEEPSEEK_MODEL_BASE_URL)
  ) {
    return "deepseek";
  }
  return undefined;
}

export function createApiProviderModelConnectionInput(
  providerId: ApiModelProviderId,
  apiKey: string
): UpdateModelConnectionRequest {
  const provider = getApiProviderOption(providerId);
  return {
    source: "api",
    runtime: "openai-compatible",
    providerName: provider.providerName,
    baseUrl: provider.baseUrl,
    model: provider.model,
    apiKey: apiKey.trim()
  };
}

export function createModelAccessSnapshot(input: {
  readonly modelConnection: ModelConnectionConfig | null;
  readonly localModel: LocalModelHealthStatus | null;
  readonly localModelRuntime: LocalModelRuntimeStatus | null;
  readonly localModels: LocalModelLibrary | null;
  readonly checking: boolean;
}): ModelAccessSnapshot {
  if (input.checking) {
    return {
      status: "checking",
      profileKind: input.modelConnection?.source === "api" ? "api" : "local",
      activeLabel: readActiveLabel(input)
    };
  }

  const connection = input.modelConnection;
  if (!connection) {
    return {
      status: "not_configured",
      profileKind: "none",
      activeLabel: ""
    };
  }

  if (connection.source === "api") {
    const providerId = identifyApiProvider(connection);
    const knownProvider = providerId ? getApiProviderOption(providerId) : undefined;
    return {
      status: connection.apiKeyConfigured ? "connected" : "needs_attention",
      profileKind: knownProvider ? "api" : "manual",
      activeLabel: knownProvider?.label ?? connection.providerName,
      ...(providerId ? { providerId } : {})
    };
  }

  const selectedProfile = input.localModels?.models.find((profile) => profile.selected);
  if (selectedProfile?.filePresent === false) {
    return {
      status: "needs_attention",
      profileKind: "local",
      activeLabel: selectedProfile.displayName
    };
  }

  if (input.localModel?.status === "available" || input.localModelRuntime?.status === "running") {
    return {
      status: "connected",
      profileKind: "local",
      activeLabel: selectedProfile?.displayName ?? input.localModel?.model ?? connection.model
    };
  }

  if (selectedProfile) {
    return {
      status: "local_stopped",
      profileKind: "local",
      activeLabel: selectedProfile.displayName
    };
  }

  return {
    status: "not_configured",
    profileKind: "none",
    activeLabel: ""
  };
}

function readActiveLabel(input: {
  readonly modelConnection: ModelConnectionConfig | null;
  readonly localModel: LocalModelHealthStatus | null;
  readonly localModels: LocalModelLibrary | null;
}): string {
  const connection = input.modelConnection;
  if (!connection) return "";
  if (connection.source === "api") {
    const providerId = identifyApiProvider(connection);
    return providerId ? getApiProviderOption(providerId).label : connection.providerName;
  }
  return input.localModels?.models.find((profile) => profile.selected)?.displayName ?? input.localModel?.model ?? connection.model;
}

function normalizeUrl(value: string): string {
  return value.replace(/\/+$/, "");
}
