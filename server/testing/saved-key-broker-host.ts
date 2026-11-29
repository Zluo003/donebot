// A stand-in for a Cloud home's start, run as its own process by broker-headers.test.ts: the credential broker opens, a
// health route answers, and every enabled URL MCP server in config.json, read as it is saved on disk, is checked through
// the broker (the request a bad saved key crashed the home with). It prints its addresses as one JSON line, then serves
// until killed: POST /check runs the start check again.
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";

import { openCredentialBroker } from "../bot-box/broker.ts";
import { brokeredServer } from "../bot-box/broker-probe.ts";
import type { AppConfig } from "../config.ts";
import { probeMcpServer } from "../mcp-probe.ts";
import { isRemoteMcpServer, parseStoredMcpServer, type StoredRemoteMcpServer } from "../mcp-registry.ts";

const dataDir = process.argv[2]!;
const cfg = JSON.parse(readFileSync(join(dataDir, "config.json"), "utf8")) as AppConfig;
const credentials = await openCredentialBroker({ socketPath: join(dataDir, "broker.sock") });
const path = { broker: { port: 18080, mintForThread: credentials.mintForThread, revokeThread: credentials.revokeThread }, socketPath: credentials.socketPath };

function enabledUrlServers(config: AppConfig): Record<string, StoredRemoteMcpServer> {
  const out: Record<string, StoredRemoteMcpServer> = {};
  for (const [name, raw] of Object.entries(config.mcpServers ?? {})) {
    const parsed = parseStoredMcpServer(name, raw);
    if (parsed.ok && isRemoteMcpServer(parsed.server) && parsed.server.enabled) out[name] = parsed.server;
  }
  return out;
}

async function startCheck(): Promise<Record<string, boolean>> {
  const answers: Record<string, boolean> = {};
  for (const [name, server] of Object.entries(enabledUrlServers(cfg))) {
    const brokered = brokeredServer(path, name, server);
    try {
      answers[name] = (await probeMcpServer(server, 10_000, undefined, { via: { url: brokered.url, fetch: brokered.fetch } })).ok;
    } finally {
      await brokered.done();
    }
  }
  return answers;
}

const first = startCheck();
const health = createServer((req, res) => {
  if (req.url === "/health") { res.writeHead(200, { "content-type": "text/plain" }).end("ok"); return; }
  if (req.url === "/check" && req.method === "POST") {
    void startCheck().then((answers) => res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(answers)));
    return;
  }
  res.writeHead(404).end();
});
health.listen(0, "127.0.0.1", () => {
  void first.then((answers) => console.log(JSON.stringify({ port: (health.address() as { port: number }).port, answers })));
});
