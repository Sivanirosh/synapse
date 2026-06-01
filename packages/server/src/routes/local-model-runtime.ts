import { accessSync, constants, existsSync } from "node:fs";
import { delimiter, isAbsolute, join } from "node:path";
import { spawn, type ChildProcess } from "node:child_process";
import { createServer } from "node:net";
import type {
  LocalModelProfile,
  LocalModelRuntimeErrorCode,
  LocalModelRuntimeStatus,
  StartLocalModelRuntimeRequest
} from "@synapse/contracts";

const DEFAULT_LLAMA_CPP_BASE_URL = "http://127.0.0.1:8081";
const DEFAULT_LLAMA_CPP_PORT = 8081;
const DEFAULT_CONTEXT_SIZE = 8192;
const STDERR_LIMIT = 2000;

export class LocalModelRuntimeRouteError extends Error {
  constructor(
    readonly code: LocalModelRuntimeErrorCode,
    message: string,
    readonly status: number
  ) {
    super(message);
    this.name = "LocalModelRuntimeRouteError";
  }
}

export type LlamaProcessHandle = {
  readonly pid?: number;
  readonly stop: () => void;
  readonly stderr?: () => string;
  readonly onExit?: (callback: (code: number | null, signal: NodeJS.Signals | null) => void) => void;
};

export type LlamaProcessSpawner = (input: {
  readonly executable: string;
  readonly args: readonly string[];
}) => LlamaProcessHandle;

export type LocalModelRuntimeController = {
  readonly status: () => LocalModelRuntimeStatus;
  readonly isUsingModel: (modelId: string) => boolean;
  readonly start: (input: {
    readonly profile?: LocalModelProfile;
    readonly body?: StartLocalModelRuntimeRequest;
  }) => Promise<LocalModelRuntimeStatus>;
  readonly stop: () => Promise<LocalModelRuntimeStatus>;
  readonly restart: (input: {
    readonly profile?: LocalModelProfile;
    readonly body?: StartLocalModelRuntimeRequest;
  }) => Promise<LocalModelRuntimeStatus>;
  readonly check: () => Promise<LocalModelRuntimeStatus>;
};

export function createLocalModelRuntimeController(options: {
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly now: () => string;
  readonly spawner?: LlamaProcessSpawner;
  readonly healthFetch?: typeof fetch;
}): LocalModelRuntimeController {
  let status: LocalModelRuntimeStatus = stoppedStatus(options.now(), DEFAULT_LLAMA_CPP_PORT);
  let processHandle: LlamaProcessHandle | undefined;

  const spawner = options.spawner ?? spawnLlamaServer;
  const healthFetch = options.healthFetch ?? fetch;

  return {
    status: () => status,
    isUsingModel: (modelId: string) => status.managed && status.modelId === modelId && (status.status === "running" || status.status === "starting"),
    async start(input) {
      const profile = input.profile;
      if (!profile) {
        throw new LocalModelRuntimeRouteError("model_not_selected", "Select a local GGUF model before starting llama.cpp.", 409);
      }
      if (!existsSync(profile.path)) {
        throw new LocalModelRuntimeRouteError("model_file_missing", "The selected GGUF file is missing.", 404);
      }

      const port = normalizePort(input.body?.port) ?? DEFAULT_LLAMA_CPP_PORT;
      const contextSize = normalizeContextSize(input.body?.contextSize) ?? DEFAULT_CONTEXT_SIZE;
      const baseUrl = `http://127.0.0.1:${port}`;

      if (processHandle && status.status === "running" && status.modelId === profile.modelId && status.port === port) {
        return status;
      }
      if (processHandle) {
        processHandle.stop();
        processHandle = undefined;
      }

      await assertPortAvailable(port);
      const executable = resolveLlamaServerExecutable(options.env);
      const args = [
        "-m",
        profile.path,
        "--host",
        "127.0.0.1",
        "--port",
        String(port),
        "--alias",
        profile.modelId,
        "--ctx-size",
        String(contextSize)
      ];
      const handle = spawner({ executable, args });
      processHandle = handle;
      status = {
        status: "running",
        managed: true,
        runtime: "llama.cpp",
        modelId: profile.modelId,
        modelPath: profile.path,
        baseUrl,
        port,
        pid: handle.pid,
        checkedAt: options.now()
      };
      handle.onExit?.((code, signal) => {
        if (processHandle !== handle) return;
        const detail = handle.stderr?.().trim();
        status = {
          ...status,
          status: code === 0 || signal === "SIGTERM" ? "stopped" : "error",
          checkedAt: options.now(),
          ...(code === 0 || signal === "SIGTERM"
            ? {}
            : {
                errorCode: "llama_server_start_failed",
                errorMessage: detail
                  ? `llama-server exited with code ${code ?? "unknown"}: ${detail}`
                  : `llama-server exited with code ${code ?? "unknown"}`
              })
        };
        processHandle = undefined;
      });

      return status;
    },
    async stop() {
      processHandle?.stop();
      processHandle = undefined;
      status = {
        ...status,
        status: "stopped",
        checkedAt: options.now()
      };
      return status;
    },
    async restart(input) {
      await this.stop();
      return this.start(input);
    },
    async check() {
      if (status.status !== "running") {
        return {
          ...status,
          checkedAt: options.now()
        };
      }

      const startedAt = Date.now();
      try {
        const response = await healthFetch(`${status.baseUrl}/health`, {
          signal: AbortSignal.timeout(5_000)
        });
        if (!response.ok) {
          throw new Error(`llama.cpp health check failed with HTTP ${response.status}`);
        }
        status = {
          ...status,
          status: "running",
          checkedAt: options.now(),
          latencyMs: Date.now() - startedAt,
          errorCode: undefined,
          errorMessage: undefined
        };
        return status;
      } catch (error) {
        status = {
          ...status,
          status: "error",
          checkedAt: options.now(),
          latencyMs: Date.now() - startedAt,
          errorCode: "model_unavailable",
          errorMessage: error instanceof Error ? error.message : "llama.cpp did not respond to the health check."
        };
        return status;
      }
    }
  };
}

export function createFakeLocalModelRuntimeController(now: () => string = () => new Date().toISOString()): LocalModelRuntimeController {
  let current = stoppedStatus(now(), DEFAULT_LLAMA_CPP_PORT);

  return {
    status: () => current,
    isUsingModel: (modelId) => current.modelId === modelId && (current.status === "running" || current.status === "starting"),
    async start(input) {
      if (!input.profile) {
        throw new LocalModelRuntimeRouteError("model_not_selected", "Select a local GGUF model before starting llama.cpp.", 409);
      }
      const port = normalizePort(input.body?.port) ?? DEFAULT_LLAMA_CPP_PORT;
      current = {
        status: "running",
        managed: true,
        runtime: "llama.cpp",
        modelId: input.profile.modelId,
        modelPath: input.profile.path,
        baseUrl: `http://127.0.0.1:${port}`,
        port,
        pid: 4242,
        checkedAt: now()
      };
      return current;
    },
    async stop() {
      current = {
        ...current,
        status: "stopped",
        checkedAt: now()
      };
      return current;
    },
    async restart(input) {
      await this.stop();
      return this.start(input);
    },
    async check() {
      return {
        ...current,
        checkedAt: now(),
        latencyMs: current.status === "running" ? 1 : undefined
      };
    }
  };
}

function stoppedStatus(checkedAt: string, port: number): LocalModelRuntimeStatus {
  return {
    status: "stopped",
    managed: false,
    runtime: "llama.cpp",
    baseUrl: DEFAULT_LLAMA_CPP_BASE_URL,
    port,
    checkedAt
  };
}

function spawnLlamaServer(input: {
  readonly executable: string;
  readonly args: readonly string[];
}): LlamaProcessHandle {
  let stderr = "";
  const child: ChildProcess = spawn(input.executable, [...input.args], {
    shell: false,
    stdio: ["ignore", "ignore", "pipe"]
  });
  child.stderr?.on("data", (chunk: Buffer) => {
    stderr = `${stderr}${chunk.toString("utf8")}`.slice(-STDERR_LIMIT);
  });
  child.on("error", (error) => {
    stderr = `${stderr}\n${error.message}`.slice(-STDERR_LIMIT);
  });

  return {
    pid: child.pid,
    stop: () => child.kill("SIGTERM"),
    stderr: () => stderr,
    onExit: (callback) => child.once("exit", callback)
  };
}

function resolveLlamaServerExecutable(env: Readonly<Record<string, string | undefined>>): string {
  const configured = env.SYNAPSE_LLAMA_SERVER_BIN?.trim();
  if (configured) {
    assertExecutable(configured);
    return configured;
  }

  const path = env.PATH ?? process.env.PATH ?? "";
  for (const entry of path.split(delimiter)) {
    const candidate = join(entry, "llama-server");
    if (existsSync(candidate)) {
      assertExecutable(candidate);
      return candidate;
    }
  }

  throw new LocalModelRuntimeRouteError(
    "llama_server_missing",
    "llama-server was not found. Install llama.cpp or set SYNAPSE_LLAMA_SERVER_BIN.",
    503
  );
}

function assertExecutable(path: string): void {
  if (!isAbsolute(path) && path.includes("/")) {
    throw new LocalModelRuntimeRouteError(
      "llama_server_missing",
      "SYNAPSE_LLAMA_SERVER_BIN must be an absolute executable path.",
      503
    );
  }
  try {
    accessSync(path, constants.X_OK);
  } catch (error) {
    const code = typeof error === "object" && error ? (error as { readonly code?: unknown }).code : undefined;
    if (code === "EACCES" || code === "EPERM") {
      throw new LocalModelRuntimeRouteError(
        "permission_denied",
        "The configured llama-server executable is not executable.",
        403
      );
    }
    throw new LocalModelRuntimeRouteError(
      "llama_server_missing",
      "llama-server was not found. Install llama.cpp or set SYNAPSE_LLAMA_SERVER_BIN.",
      503
    );
  }
}

async function assertPortAvailable(port: number): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const server = createServer();
    server.once("error", (error: NodeJS.ErrnoException) => {
      if (error.code === "EADDRINUSE") {
        reject(new LocalModelRuntimeRouteError("port_in_use", `Port ${port} is already in use.`, 409));
        return;
      }
      reject(new LocalModelRuntimeRouteError("llama_server_start_failed", error.message, 500));
    });
    server.once("listening", () => {
      server.close(() => resolve());
    });
    server.listen(port, "127.0.0.1");
  });
}

function normalizePort(value: number | undefined): number | undefined {
  if (value === undefined) return undefined;
  return Number.isInteger(value) && value >= 1024 && value <= 65535 ? value : undefined;
}

function normalizeContextSize(value: number | undefined): number | undefined {
  if (value === undefined) return undefined;
  return Number.isInteger(value) && value >= 512 && value <= 262_144 ? value : undefined;
}
