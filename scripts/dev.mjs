import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { createServer as createNetServer } from "node:net";
import { createInterface } from "node:readline";
import { ensureRuntimeStorage, resolveSynapseRuntimeConfig } from "./runtime-config.mjs";

const args = new Set(process.argv.slice(2));

if (args.has("--help") || args.has("-h")) {
  console.log(`Synapse dev launcher

Usage:
  pnpm dev
  pnpm dev:deterministic

Environment:
  SYNAPSE_API_HOST          API host, default 127.0.0.1
  SYNAPSE_API_PORT          API port, default 4184
  SYNAPSE_WEB_HOST          Web host, default 127.0.0.1
  SYNAPSE_WEB_PORT          Web port, default 4173
  SYNAPSE_MODEL_RUNTIME     ollama | llama.cpp | deterministic, default ollama
  SYNAPSE_MODEL_BASE_URL    Model runtime URL, default http://127.0.0.1:11434 for Ollama
  SYNAPSE_MODEL             Model name, default gemma4:e4b for Ollama
  SYNAPSE_DB                SQLite database path, default .synapse/study.sqlite
  SYNAPSE_DEMO_DATA         1 to seed the sample Bayes workspace, default 0
`);
  process.exit(0);
}

const fileEnv = {
  ...readDotEnv(".env"),
  ...readDotEnv(".env.local")
};
const baseEnv = {
  ...fileEnv,
  ...process.env
};

const deterministic = args.has("--deterministic");
const modelRuntime = deterministic ? "deterministic" : baseEnv.SYNAPSE_MODEL_RUNTIME ?? "ollama";
const apiHost = loopbackHost(baseEnv.SYNAPSE_API_HOST);
const webHost = loopbackHost(baseEnv.SYNAPSE_WEB_HOST);
const apiPort = await resolvePort({
  label: "API",
  envName: "SYNAPSE_API_PORT",
  host: apiHost,
  requested: Number(baseEnv.SYNAPSE_API_PORT ?? 4184),
  explicit: hasConfiguredValue(baseEnv, "SYNAPSE_API_PORT")
});
const webPort = await resolvePort({
  label: "Web",
  envName: "SYNAPSE_WEB_PORT",
  host: webHost,
  requested: Number(baseEnv.SYNAPSE_WEB_PORT ?? 4173),
  explicit: hasConfiguredValue(baseEnv, "SYNAPSE_WEB_PORT")
});
function loopbackHost(value) {
  if (value && value !== "localhost" && value !== "127.0.0.1") throw new Error("Synapse requires a loopback host");
  return "127.0.0.1";
}
const modelBaseUrl = baseEnv.SYNAPSE_MODEL_BASE_URL ?? defaultModelBaseUrl(modelRuntime);
const modelName = baseEnv.SYNAPSE_MODEL ?? defaultModelName(modelRuntime);
const runtimeConfig = resolveSynapseRuntimeConfig(baseEnv, { cwd: process.cwd() });
ensureRuntimeStorage(runtimeConfig);

const apiEnv = {
  ...baseEnv,
  SYNAPSE_API_HOST: apiHost,
  SYNAPSE_API_PORT: String(apiPort),
  SYNAPSE_WEB_HOST: webHost,
  SYNAPSE_WEB_PORT: String(webPort),
  SYNAPSE_DB: runtimeConfig.databasePath,
  SYNAPSE_DEMO_DATA: runtimeConfig.demoMode ? "1" : "0",
  SYNAPSE_MODEL_RUNTIME: modelRuntime,
  SYNAPSE_MODEL_BASE_URL: modelBaseUrl,
  SYNAPSE_MODEL: modelName,
  SYNAPSE_MODEL_TEMPERATURE: baseEnv.SYNAPSE_MODEL_TEMPERATURE ?? "0",
  SYNAPSE_MODEL_TIMEOUT_MS: baseEnv.SYNAPSE_MODEL_TIMEOUT_MS ?? "120000"
};

const webEnv = {
  ...baseEnv,
  VITE_SYNAPSE_DATA_SOURCE: "http",
  VITE_SYNAPSE_API_BASE_URL: `http://${apiHost}:${apiPort}/api`
};

console.log(`Synapse dev`);
console.log(`  Web:   http://${webHost}:${webPort}`);
console.log(`  API:   http://${apiHost}:${apiPort}/api`);
console.log(`  Data:  ${runtimeConfig.databaseMode}${runtimeConfig.databasePath === ":memory:" ? "" : ` at ${runtimeConfig.databasePath}`}`);
console.log(`  Demo:  ${runtimeConfig.demoMode ? "enabled" : "disabled"}`);
const modelDescription = modelRuntime === "deterministic" ? modelRuntime : `${modelRuntime} ${modelName}`;
console.log(`  Model: ${modelDescription}`);

if (modelRuntime === "ollama" && baseEnv.SYNAPSE_MODEL_SOURCE !== "api" && /^http:\/\/(127\.0\.0\.1|localhost):\d+\/?$/.test(modelBaseUrl)) {
  await warnIfOllamaUnavailable(modelBaseUrl);
}

const pnpm = process.platform === "win32" ? "pnpm.cmd" : "pnpm";
const children = [
  startProcess("api", "cargo", ["run", "--locked"], apiEnv),
  startProcess("web", pnpm, ["--filter", "@synapse/web", "exec", "vite", "--host", webHost, "--port", String(webPort), "--strictPort"], webEnv)
];

let stopping = false;

for (const child of children) {
  child.once("exit", (code, signal) => {
    if (stopping) return;
    stopping = true;
    const reason = signal ? `signal ${signal}` : `code ${code ?? 0}`;
    console.error(`\n${child.synapseName} exited with ${reason}. Stopping Synapse dev.`);
    stopChildren();
    process.exitCode = code && code > 0 ? code : 1;
  });
}

process.once("SIGINT", () => {
  stopping = true;
  stopChildren();
});

process.once("SIGTERM", () => {
  stopping = true;
  stopChildren();
});

function startProcess(name, command, commandArgs, env) {
  const child = spawn(command, commandArgs, {
    cwd: process.cwd(),
    env,
    stdio: ["ignore", "pipe", "pipe"]
  });
  child.synapseName = name;

  prefixStream(child.stdout, name, process.stdout);
  prefixStream(child.stderr, name, process.stderr);

  child.once("error", (error) => {
    if (stopping) return;
    stopping = true;
    console.error(`Failed to start ${name}: ${error.message}`);
    stopChildren();
    process.exitCode = 1;
  });

  return child;
}

function stopChildren() {
  for (const child of children) {
    if (!child.killed) child.kill("SIGTERM");
  }
}

function prefixStream(stream, name, output) {
  const reader = createInterface({ input: stream });
  reader.on("line", (line) => output.write(`[${name}] ${line}\n`));
}

async function warnIfOllamaUnavailable(baseUrl) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 1500);

  try {
    const response = await fetch(`${baseUrl.replace(/\/+$/, "")}/api/tags`, {
      signal: controller.signal
    });
    if (!response.ok) {
      console.warn(`  Warning: Ollama responded with HTTP ${response.status}. Start or fix Ollama if model features appear offline.`);
    }
  } catch {
    console.warn(`  Warning: Ollama is not reachable at ${baseUrl}. Run "ollama serve" or use "pnpm dev:deterministic".`);
  } finally {
    clearTimeout(timeout);
  }
}

async function resolvePort({ label, envName, host, requested, explicit }) {
  if (!Number.isInteger(requested) || requested <= 0 || requested > 65535) {
    throw new Error(`${envName} must be a valid TCP port`);
  }

  if (await isPortAvailable(host, requested)) {
    return requested;
  }

  if (explicit) {
    throw new Error(`${label} port ${requested} is already in use. Stop the existing process or choose another port with ${envName}.`);
  }

  const available = await findAvailablePort(host, requested + 1);
  console.warn(`  Warning: ${label} port ${requested} is already in use. Using ${available} instead.`);
  return available;
}

async function findAvailablePort(host, startPort) {
  for (let port = startPort; port <= startPort + 50 && port <= 65535; port += 1) {
    if (await isPortAvailable(host, port)) return port;
  }

  throw new Error(`No free port found near ${startPort}`);
}

async function isPortAvailable(host, port) {
  return new Promise((resolve) => {
    const server = createNetServer();

    server.once("error", () => resolve(false));
    server.once("listening", () => {
      server.close(() => resolve(true));
    });
    server.listen({ host, port });
  });
}

function hasConfiguredValue(env, name) {
  return Object.prototype.hasOwnProperty.call(env, name) && env[name] !== undefined && env[name] !== "";
}

function defaultModelBaseUrl(runtime) {
  if (runtime === "ollama") return "http://127.0.0.1:11434";
  if (runtime === "llama.cpp") return "http://127.0.0.1:8081";
  return "memory://deterministic";
}

function defaultModelName(runtime) {
  if (runtime === "ollama") return "gemma4:e4b";
  if (runtime === "deterministic") return "deterministic-local";
  return "local-model";
}

function readDotEnv(path) {
  if (!existsSync(path)) return {};

  const values = {};
  for (const rawLine of readFileSync(path, "utf8").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;

    const match = /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)=(.*)$/.exec(line);
    if (!match) continue;

    values[match[1]] = unquoteEnvValue(match[2].trim());
  }

  return values;
}

function unquoteEnvValue(value) {
  if (
    (value.startsWith("\"") && value.endsWith("\"")) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    return value.slice(1, -1);
  }

  return value;
}
