import { createServer } from "node:http";
import { createSynapseLocalApi } from "../packages/server/src/local-api.ts";
import { ensureRuntimeStorage, resolveSynapseRuntimeConfig } from "./runtime-config.mjs";

const host = process.env.SYNAPSE_API_HOST ?? "127.0.0.1";
const port = Number(process.env.SYNAPSE_API_PORT ?? 4184);
const runtimeConfig = resolveSynapseRuntimeConfig(process.env, { cwd: process.cwd() });
ensureRuntimeStorage(runtimeConfig);
const api = createSynapseLocalApi({
  databasePath: runtimeConfig.databasePath,
  seedDemoData: runtimeConfig.demoMode,
  env: {
    ...process.env,
    SYNAPSE_DB: runtimeConfig.databasePath,
    SYNAPSE_DEMO_DATA: runtimeConfig.demoMode ? "1" : "0"
  }
});

const server = createServer(async (incoming, outgoing) => {
  try {
    const body = await readBody(incoming);
    const request = new Request(`http://${host}:${port}${incoming.url ?? "/"}`, {
      method: incoming.method,
      headers: incoming.headers,
      body: body.length > 0 ? body : undefined
    });
    const response = await api.handle(request);

    outgoing.writeHead(response.status, Object.fromEntries(response.headers.entries()));
    if (response.body) {
      const buffer = Buffer.from(await response.arrayBuffer());
      outgoing.end(buffer);
    } else {
      outgoing.end();
    }
  } catch (error) {
    outgoing.writeHead(500, { "content-type": "application/json; charset=utf-8" });
    outgoing.end(
      JSON.stringify({
        error: {
          code: "local_api_process_failed",
          message: error instanceof Error ? error.message : "Local API process failed"
        }
      })
    );
  }
});

server.listen(port, host, () => {
  console.log(`Synapse local API listening on http://${host}:${port}`);
  console.log(`Synapse data: ${runtimeConfig.databaseMode}${runtimeConfig.databasePath === ":memory:" ? "" : ` at ${runtimeConfig.databasePath}`}`);
  console.log(`Synapse demo data: ${runtimeConfig.demoMode ? "enabled" : "disabled"}`);
});

async function readBody(request) {
  const chunks = [];

  for await (const chunk of request) {
    chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk);
  }

  return Buffer.concat(chunks);
}
