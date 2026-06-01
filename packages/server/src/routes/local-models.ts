import { createHash } from "node:crypto";
import { once } from "node:events";
import {
  readdirSync,
  createWriteStream,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  unlinkSync,
  writeFileSync
} from "node:fs";
import { spawn } from "node:child_process";
import { basename, extname, join, resolve } from "node:path";
import type {
  DeleteLocalModelRequest,
  DeleteLocalModelResult,
  LocalModelLibrary,
  LocalModelLibraryErrorCode,
  LocalModelProfile,
  OpenLocalModelFolderResult,
  ScanLocalModelLibraryResult
} from "@synapse/contracts";

const REGISTRY_FILE = "local-models.json";
const MAX_MODEL_FILE_BYTES = 256 * 1024 * 1024 * 1024;

type LocalModelRegistryFile = {
  readonly format: "synapse.local-models";
  readonly schemaVersion: 1;
  readonly selectedModelId?: string;
  readonly models: readonly Omit<LocalModelProfile, "selected">[];
};

export class LocalModelLibraryRouteError extends Error {
  constructor(
    readonly code: LocalModelLibraryErrorCode,
    message: string,
    readonly status: number
  ) {
    super(message);
    this.name = "LocalModelLibraryRouteError";
  }
}

export function getLocalModelLibraryRoute(request: {
  readonly modelDirectory: string;
}): {
  readonly status: 200;
  readonly body: {
    readonly localModels: LocalModelLibrary;
  };
} {
  return {
    status: 200,
    body: {
      localModels: readLocalModelLibrary(request.modelDirectory)
    }
  };
}

export function scanLocalModelLibraryRoute(request: {
  readonly modelDirectory: string;
  readonly now: string;
  readonly modelConnection: DeleteLocalModelResult["modelConnection"];
}): {
  readonly status: 200;
  readonly body: ScanLocalModelLibraryResult & {
    readonly selectedProfile?: LocalModelProfile;
  };
} {
  const modelDirectory = ensureModelDirectory(request.modelDirectory);
  const registry = readLocalModelRegistry(modelDirectory);
  const existingKeys = new Set(registry.models.flatMap((model) => [model.modelId, model.filename]));
  const discovered = readdirSync(modelDirectory, { withFileTypes: true })
    .filter((entry) => entry.isFile() && extname(entry.name).toLocaleLowerCase() === ".gguf")
    .map((entry) => entry.name)
    .sort();
  const additions: Omit<LocalModelProfile, "selected">[] = [];
  const usedModelIds = new Set(registry.models.map((model) => model.modelId));

  for (const filename of discovered) {
    const displayName = filename.slice(0, -extname(filename).length);
    const baseModelId = modelIdFromDisplayName(displayName);
    if (existingKeys.has(filename)) continue;

    const path = join(modelDirectory, filename);
    const stats = statSync(path);
    const modelId = uniqueModelId(baseModelId, usedModelIds);
    usedModelIds.add(modelId);
    additions.push({
      modelId,
      displayName,
      runtime: "llama.cpp",
      filename,
      path,
      sizeBytes: stats.size,
      importedAt: request.now
    });
  }

  const currentSelectedPresent = registry.selectedModelId
    ? registry.models.find((model) => model.modelId === registry.selectedModelId && existsSync(model.path))
    : undefined;
  const firstExistingPresent = registry.models.find((model) => existsSync(model.path));
  const selectedModelId =
    currentSelectedPresent?.modelId ??
    additions[0]?.modelId ??
    firstExistingPresent?.modelId;
  const nextRegistry: LocalModelRegistryFile = {
    format: "synapse.local-models",
    schemaVersion: 1,
    ...(selectedModelId ? { selectedModelId } : {}),
    models: [...registry.models, ...additions]
  };

  writeLocalModelRegistry(modelDirectory, nextRegistry);

  const localModels = readLocalModelLibrary(modelDirectory);
  const selectedProfile = selectedModelId
    ? localModels.models.find((model) => model.modelId === selectedModelId && model.filePresent !== false)
    : undefined;
  const missingCount = localModels.models.filter((model) => model.filePresent === false).length;

  return {
    status: 200,
    body: {
      localModels,
      modelConnection: request.modelConnection,
      registeredCount: additions.length,
      missingCount,
      ...(selectedProfile ? { selectedProfile } : {})
    }
  };
}

export async function importLocalModelRoute(request: {
  readonly modelDirectory: string;
  readonly formData: FormData;
  readonly now: string;
}): Promise<{
  readonly status: 201;
  readonly body: {
    readonly localModels: LocalModelLibrary;
    readonly selectedProfile: LocalModelProfile;
  };
}> {
  const file = readModelFile(request.formData.get("file"));
  const importedAt = readImportedAt(request.formData.get("importedAt")) ?? request.now;
  const filename = sanitizeModelFilename(file.name);
  const displayName = filename.slice(0, -extname(filename).length);
  const modelId = modelIdFromDisplayName(displayName);
  const modelDirectory = ensureModelDirectory(request.modelDirectory);
  const destination = join(modelDirectory, filename);

  if (existsSync(destination)) {
    throw new LocalModelLibraryRouteError(
      "model_duplicate",
      "A local model file with that name already exists in the Synapse model folder.",
      409
    );
  }

  const existing = readLocalModelRegistry(modelDirectory);
  if (existing.models.some((model) => model.modelId === modelId || model.filename === filename)) {
    throw new LocalModelLibraryRouteError(
      "model_duplicate",
      "A local model profile with that name is already registered.",
      409
    );
  }

  const written = await writeModelFile(file, destination);
  const profile: Omit<LocalModelProfile, "selected"> = {
    modelId,
    displayName,
    runtime: "llama.cpp",
    filename,
    path: destination,
    sizeBytes: written.sizeBytes,
    sha256: written.sha256,
    importedAt
  };
  const nextRegistry: LocalModelRegistryFile = {
    format: "synapse.local-models",
    schemaVersion: 1,
    selectedModelId: modelId,
    models: [...existing.models, profile]
  };

  writeLocalModelRegistry(modelDirectory, nextRegistry);

  const localModels = readLocalModelLibrary(modelDirectory);
  const selectedProfile = localModels.models.find((model) => model.modelId === modelId);
  if (!selectedProfile) {
    throw new LocalModelLibraryRouteError(
      "model_storage_unavailable",
      "The imported model could not be read back from the local model registry.",
      500
    );
  }

  return {
    status: 201,
    body: {
      localModels,
      selectedProfile
    }
  };
}

export function deleteLocalModelRoute(request: {
  readonly modelDirectory: string;
  readonly modelId: string;
  readonly body: DeleteLocalModelRequest;
  readonly modelConnection: DeleteLocalModelResult["modelConnection"];
  readonly isRuntimeUsingModel?: (modelId: string) => boolean;
}): {
  readonly status: 200;
  readonly body: DeleteLocalModelResult;
} {
  const modelDirectory = ensureModelDirectory(request.modelDirectory);
  const registry = readLocalModelRegistry(modelDirectory);
  const existing = registry.models.find((model) => model.modelId === request.modelId);
  if (!existing) {
    throw new LocalModelLibraryRouteError("model_not_found", "The local model profile was not found.", 404);
  }
  if (request.isRuntimeUsingModel?.(existing.modelId)) {
    throw new LocalModelLibraryRouteError(
      "model_in_use",
      "Stop the local model runtime before removing this model.",
      409
    );
  }
  if (request.body.deleteFile && request.body.confirmation !== "DELETE LOCAL MODEL FILE") {
    throw new LocalModelLibraryRouteError(
      "model_delete_confirmation_required",
      "Type DELETE LOCAL MODEL FILE to remove the copied GGUF file.",
      400
    );
  }

  if (request.body.deleteFile && existsSync(existing.path)) {
    try {
      unlinkSync(existing.path);
    } catch (error) {
      throw mapFilesystemError(error, "The local model file could not be deleted.");
    }
  }

  const remaining = registry.models.filter((model) => model.modelId !== existing.modelId);
  const selectedModelId = registry.selectedModelId === existing.modelId ? undefined : registry.selectedModelId;
  writeLocalModelRegistry(modelDirectory, {
    format: "synapse.local-models",
    schemaVersion: 1,
    ...(selectedModelId ? { selectedModelId } : {}),
    models: remaining
  });

  return {
    status: 200,
    body: {
      localModels: readLocalModelLibrary(modelDirectory),
      modelConnection: request.modelConnection
    }
  };
}

export function openLocalModelFolderRoute(request: {
  readonly modelDirectory: string;
  readonly opener?: (modelDirectory: string) => boolean;
}): {
  readonly status: 200;
  readonly body: OpenLocalModelFolderResult;
} {
  const modelDirectory = ensureModelDirectory(request.modelDirectory);
  const opened = request.opener ? request.opener(modelDirectory) : openFolderWithPlatform(modelDirectory);
  if (!opened) {
    throw new LocalModelLibraryRouteError(
      "open_folder_unsupported",
      "Opening the model folder is not supported in this runtime.",
      501
    );
  }
  return {
    status: 200,
    body: {
      opened,
      modelDirectory
    }
  };
}

export function selectLocalModelRoute(request: {
  readonly modelDirectory: string;
  readonly modelId: string;
}): {
  readonly status: 200;
  readonly body: {
    readonly localModels: LocalModelLibrary;
    readonly selectedProfile: LocalModelProfile;
  };
} {
  const modelDirectory = ensureModelDirectory(request.modelDirectory);
  const registry = readLocalModelRegistry(modelDirectory);
  const existing = registry.models.find((model) => model.modelId === request.modelId);

  if (!existing || !existsSync(existing.path)) {
    throw new LocalModelLibraryRouteError(
      "model_not_found",
      "The selected local model no longer exists in the Synapse model folder.",
      404
    );
  }

  writeLocalModelRegistry(modelDirectory, {
    ...registry,
    selectedModelId: existing.modelId
  });

  const localModels = readLocalModelLibrary(modelDirectory);
  const selectedProfile = localModels.models.find((model) => model.modelId === existing.modelId);
  if (!selectedProfile) {
    throw new LocalModelLibraryRouteError(
      "model_storage_unavailable",
      "The selected model could not be read back from the local model registry.",
      500
    );
  }

  return {
    status: 200,
    body: {
      localModels,
      selectedProfile
    }
  };
}

export function readLocalModelLibrary(modelDirectoryInput: string): LocalModelLibrary {
  const modelDirectory = ensureModelDirectory(modelDirectoryInput);
  const registry = readLocalModelRegistry(modelDirectory);
  const selectedModelId = registry.selectedModelId;
  const models = registry.models.map((model) => ({
    ...model,
    selected: selectedModelId === model.modelId,
    filePresent: existsSync(model.path)
  }));

  return {
    modelDirectory,
    ...(selectedModelId ? { selectedModelId } : {}),
    models
  };
}

function readLocalModelRegistry(modelDirectory: string): LocalModelRegistryFile {
  const registryPath = join(modelDirectory, REGISTRY_FILE);
  if (!existsSync(registryPath)) {
    return {
      format: "synapse.local-models",
      schemaVersion: 1,
      models: []
    };
  }

  try {
    const parsed = JSON.parse(readFileSync(registryPath, "utf8")) as Partial<LocalModelRegistryFile>;
    const models = Array.isArray(parsed.models)
      ? parsed.models.flatMap((model) => normalizeStoredProfile(model, modelDirectory))
      : [];
    const selectedModelId =
      typeof parsed.selectedModelId === "string" && models.some((model) => model.modelId === parsed.selectedModelId)
        ? parsed.selectedModelId
        : undefined;

    return {
      format: "synapse.local-models",
      schemaVersion: 1,
      ...(selectedModelId ? { selectedModelId } : {}),
      models
    };
  } catch {
    throw new LocalModelLibraryRouteError(
      "model_storage_unavailable",
      "The local model registry could not be read.",
      500
    );
  }
}

function writeLocalModelRegistry(modelDirectory: string, registry: LocalModelRegistryFile): void {
  const registryPath = join(modelDirectory, REGISTRY_FILE);
  const temporaryPath = `${registryPath}.tmp`;

  try {
    writeFileSync(temporaryPath, `${JSON.stringify(registry, null, 2)}\n`, { encoding: "utf8" });
    renameSync(temporaryPath, registryPath);
  } catch (error) {
    rmSync(temporaryPath, { force: true });
    throw mapFilesystemError(error, "The local model registry could not be written.");
  }
}

function normalizeStoredProfile(
  value: unknown,
  modelDirectory: string
): Omit<LocalModelProfile, "selected">[] {
  if (!value || typeof value !== "object" || Array.isArray(value)) return [];
  const profile = value as Partial<LocalModelProfile>;
  if (
    typeof profile.modelId !== "string" ||
    typeof profile.displayName !== "string" ||
    profile.runtime !== "llama.cpp" ||
    typeof profile.filename !== "string" ||
    typeof profile.path !== "string" ||
    typeof profile.sizeBytes !== "number" ||
    typeof profile.importedAt !== "string"
  ) {
    return [];
  }

  const resolvedPath = resolve(profile.path);
  if (!isInsideDirectory(modelDirectory, resolvedPath) || extname(profile.filename).toLocaleLowerCase() !== ".gguf") {
    return [];
  }

  return [
    {
      modelId: profile.modelId,
      displayName: profile.displayName,
      runtime: "llama.cpp",
      filename: profile.filename,
      path: resolvedPath,
      sizeBytes: profile.sizeBytes,
      ...(typeof profile.sha256 === "string" ? { sha256: profile.sha256 } : {}),
      importedAt: profile.importedAt
    }
  ];
}

async function writeModelFile(file: File, destination: string): Promise<{
  readonly sizeBytes: number;
  readonly sha256: string;
}> {
  const temporaryPath = `${destination}.tmp-${Date.now()}`;
  const hash = createHash("sha256");
  const output = createWriteStream(temporaryPath, { flags: "wx" });
  let sizeBytes = 0;

  try {
    for await (const chunk of file.stream() as AsyncIterable<Uint8Array>) {
      const buffer = Buffer.from(chunk);
      sizeBytes += buffer.byteLength;
      if (sizeBytes > MAX_MODEL_FILE_BYTES) {
        throw new LocalModelLibraryRouteError(
          "model_file_too_large",
          "The selected GGUF file is too large for this Synapse build.",
          413
        );
      }
      hash.update(buffer);
      if (!output.write(buffer)) {
        await once(output, "drain");
      }
    }
    await new Promise<void>((resolvePromise, reject) => {
      output.end((error?: Error | null) => {
        if (error) reject(error);
        else resolvePromise();
      });
    });

    if (sizeBytes === 0) {
      throw new LocalModelLibraryRouteError("invalid_model_file", "The selected GGUF file is empty.", 400);
    }

    renameSync(temporaryPath, destination);
    return {
      sizeBytes,
      sha256: hash.digest("hex")
    };
  } catch (error) {
    output.destroy();
    rmSync(temporaryPath, { force: true });
    if (error instanceof LocalModelLibraryRouteError) throw error;
    throw mapFilesystemError(error, "The selected GGUF file could not be imported.");
  }
}

function readModelFile(value: FormDataEntryValue | null): File {
  if (!value || typeof value === "string" || typeof (value as File).name !== "string") {
    throw new LocalModelLibraryRouteError("invalid_model_file", "Choose one GGUF model file to import.", 400);
  }

  const file = value as File;
  if (file.size <= 0) {
    throw new LocalModelLibraryRouteError("invalid_model_file", "The selected GGUF file is empty.", 400);
  }
  if (file.size > MAX_MODEL_FILE_BYTES) {
    throw new LocalModelLibraryRouteError(
      "model_file_too_large",
      "The selected GGUF file is too large for this Synapse build.",
      413
    );
  }
  if (extname(file.name).toLocaleLowerCase() !== ".gguf") {
    throw new LocalModelLibraryRouteError("invalid_model_file", "Local Model Library imports require a .gguf file.", 400);
  }

  return file;
}

function readImportedAt(value: FormDataEntryValue | null): string | undefined {
  if (typeof value !== "string" || value.trim().length === 0) return undefined;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed.toISOString();
}

function ensureModelDirectory(input: string): string {
  const modelDirectory = resolve(input);
  try {
    mkdirSync(modelDirectory, { recursive: true });
  } catch (error) {
    throw mapFilesystemError(error, "The Synapse model folder could not be created.");
  }
  return modelDirectory;
}

function uniqueModelId(baseModelId: string, usedModelIds: Set<string>): string {
  if (!usedModelIds.has(baseModelId)) return baseModelId;
  for (let suffix = 2; suffix < 10_000; suffix += 1) {
    const candidate = `${baseModelId}-${suffix}`;
    if (!usedModelIds.has(candidate)) return candidate;
  }
  return `${baseModelId}-${Date.now()}`;
}

function openFolderWithPlatform(modelDirectory: string): boolean {
  if (process.platform !== "linux") return false;
  try {
    const child = spawn("xdg-open", [modelDirectory], {
      detached: true,
      stdio: "ignore"
    });
    child.unref();
    return true;
  } catch {
    return false;
  }
}

function sanitizeModelFilename(input: string): string {
  const base = basename(input).replace(/[/\\]/g, "");
  const withoutExtension = base.slice(0, -extname(base).length);
  const normalizedName = withoutExtension
    .trim()
    .replace(/[^A-Za-z0-9._ -]/g, "_")
    .replace(/\s+/g, " ")
    .slice(0, 180);
  const safeName = normalizedName.length > 0 ? normalizedName : "local-model";
  return `${safeName}.gguf`;
}

function modelIdFromDisplayName(displayName: string): string {
  const normalized = displayName
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return normalized || "local-model";
}

function isInsideDirectory(directory: string, value: string): boolean {
  const normalizedDirectory = resolve(directory);
  const normalizedValue = resolve(value);
  return normalizedValue === normalizedDirectory || normalizedValue.startsWith(`${normalizedDirectory}/`);
}

function mapFilesystemError(error: unknown, fallbackMessage: string): LocalModelLibraryRouteError {
  const code = typeof error === "object" && error ? (error as { readonly code?: unknown }).code : undefined;
  if (code === "EACCES" || code === "EPERM") {
    return new LocalModelLibraryRouteError(
      "permission_denied",
      error instanceof Error ? error.message : "Filesystem permission denied.",
      403
    );
  }
  if (code === "ENOSPC") {
    return new LocalModelLibraryRouteError("insufficient_storage", "There is not enough disk space to import this model.", 507);
  }
  return new LocalModelLibraryRouteError(
    "model_storage_unavailable",
    error instanceof Error ? error.message : fallbackMessage,
    500
  );
}
