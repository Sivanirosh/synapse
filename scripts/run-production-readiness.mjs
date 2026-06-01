import { spawn } from "node:child_process";
import { createServer } from "node:net";

const ports = await reservePorts(3);
const env = {
  ...process.env,
  SYNAPSE_PRODUCTION_GATE_API_PORT: String(ports[0]),
  SYNAPSE_PRODUCTION_GATE_WEB_PORT: String(ports[1]),
  SYNAPSE_PRODUCTION_GATE_MODEL_PORT: String(ports[2])
};

const child = spawn("pnpm", ["exec", "playwright", "test", "-c", "playwright.production.config.ts"], {
  cwd: process.cwd(),
  env,
  stdio: "inherit"
});

child.on("exit", (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }

  process.exit(code ?? 1);
});

async function reservePorts(count) {
  const ports = [];

  for (let index = 0; index < count; index += 1) {
    ports.push(await reservePort());
  }

  return ports;
}

function reservePort() {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      if (!address || typeof address === "string") {
        server.close(() => reject(new Error("Could not reserve a TCP port")));
        return;
      }

      const port = address.port;
      server.close((error) => {
        if (error) reject(error);
        else resolve(port);
      });
    });
  });
}
