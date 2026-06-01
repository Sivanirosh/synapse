import { mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const TRUE_VALUES = new Set(["1", "true", "yes", "on"]);
const FALSE_VALUES = new Set(["0", "false", "no", "off", ""]);

export function resolveSynapseRuntimeConfig(env = process.env, options = {}) {
  const cwd = options.cwd ?? process.cwd();
  const databasePath = env.SYNAPSE_DB && env.SYNAPSE_DB.trim().length > 0
    ? env.SYNAPSE_DB
    : defaultDatabasePath(cwd);
  const databaseMode = databasePath === ":memory:" ? "memory-test" : "persistent";
  const demoMode = parseBoolean(env.SYNAPSE_DEMO_DATA ?? env.SYNAPSE_SEED_DEMO_DATA ?? env.SYNAPSE_SEED_DEMO) ?? false;

  return {
    databasePath,
    databaseMode,
    demoMode
  };
}

export function ensureRuntimeStorage(config) {
  if (config.databasePath === ":memory:") return;
  mkdirSync(dirname(resolve(config.databasePath)), { recursive: true });
}

function defaultDatabasePath(cwd) {
  return join(cwd, ".synapse", "synapse.sqlite");
}

function parseBoolean(value) {
  if (value === undefined) return undefined;
  const normalized = String(value).trim().toLowerCase();
  if (TRUE_VALUES.has(normalized)) return true;
  if (FALSE_VALUES.has(normalized)) return false;
  throw new Error(`Invalid boolean value: ${value}`);
}

