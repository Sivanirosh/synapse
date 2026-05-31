import { fixtureDataClient } from "./fixtures";
import { createHttpDataClient } from "./http";
import type { DataClient } from "./types";

const env = (import.meta as unknown as { readonly env?: Record<string, string | undefined> }).env;
const configuredBaseUrl =
  env?.VITE_SYNAPSE_API_BASE_URL ??
  (env?.VITE_SYNAPSE_DATA_SOURCE === "http" ? "http://127.0.0.1:4184/api" : undefined);

export const dataClient: DataClient = configuredBaseUrl
  ? createHttpDataClient(configuredBaseUrl)
  : fixtureDataClient;

export type { DataClient } from "./types";
