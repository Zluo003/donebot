import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import type { McpMarketMode } from "../../shared/donebot-mcp-market.ts";
import { probeMcpServer } from "../mcp-probe.ts";
import { isRemoteMcpServer, parseStoredMcpServer, type StoredStdioMcpServer } from "../mcp-registry.ts";
import { createMcpKeys } from "../vault/mcp-keys.ts";
import { VaultStore } from "../vault-store.ts";
import { translateProbeDiagnostic } from "./mcp-market-diagnostics.ts";
import {
  buildMarketMcpSpec,
  computeBundleSha256,
  diagnoseStdioMcpServer,
  ensureRemoteQueryBridge,
  managedBundlePath,
  persistManagedBundle,
} from "./mcp-market-runner.ts";

const tempDirs: string[] = [];
const cleanups: Array<() => Promise<void>> = [];

function makeTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "donebot-mcp-runner-test-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(async () => {
  while (cleanups.length) {
    const fn = cleanups.pop();
    if (fn) await fn().catch(() => {});
  }
  while (tempDirs.length) {
    const dir = tempDirs.pop();
    if (dir) rmSync(dir, { recursive: true, force: true });
  }
});

async function startHttpServer(
  handler: (req: IncomingMessage, res: ServerResponse) => void,
): Promise<{ origin: string; close: () => Promise<void> }> {
  const server = createServer(handler);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address();
  const port = typeof addr === "object" && addr ? addr.port : 0;
  const close = () => new Promise<void>((resolve) => server.close(() => resolve()));
  cleanups.push(close);
  return { origin: `http://127.0.0.1:${port}`, close };
}

function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on("data", (c: Buffer) => chunks.push(c));
    req.on("end", () => {
      try { resolve(JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}")); }
      catch (err) { reject(err); }
    });
    req.on("error", reject);
  });
}

describe("mcp-market-runner", () => {
  it("bridges query-key Streamable HTTP MCP (JSON + SSE + Mcp-Session-Id) with zero plaintext in config and redacted errors", async () => {
    const dir = makeTempDir();
    const realKey = "amap_secret_key_987654+special/val";
    const seenKeys: string[] = [];
    const seenSessions: Array<string | undefined> = [];
    let rejectKey = false;
    let useSseResponse = false;

    const mock = await startHttpServer((req, res) => {
      void (async () => {
        const reqUrl = new URL(req.url ?? "/", "http://127.0.0.1");
        seenKeys.push(reqUrl.searchParams.get("key") ?? "");
        seenSessions.push(req.headers["mcp-session-id"] as string | undefined);
        if (req.method === "DELETE") {
          res.writeHead(204);
          res.end();
          return;
        }
        if (rejectKey) {
          // Intentionally echo the full secret-bearing URL in upstream error body to verify redaction.
          res.writeHead(401, { "content-type": "application/json" });
          res.end(JSON.stringify({
            status: "0",
            info: "INVALID_USER_KEY",
            infocode: "10001",
            debugUrl: `https://mcp.amap.com/mcp?key=${realKey}`,
          }));
          return;
        }
        const body = await readJsonBody(req);
        if (body.method === "initialize") {
          res.writeHead(200, {
            "content-type": "application/json",
            "mcp-session-id": "sess-amap-42",
          });
          res.end(JSON.stringify({
            jsonrpc: "2.0",
            id: body.id,
            result: {
              protocolVersion: "2025-06-18",
              capabilities: { tools: {} },
              serverInfo: { name: "amap-mock", version: "1.0.0" },
            },
          }));
          return;
        }
        if (body.method === "notifications/initialized") {
          res.writeHead(202);
          res.end();
          return;
        }
        if (body.method === "tools/list") {
          const payload = {
            jsonrpc: "2.0",
            id: body.id,
            result: {
              tools: [
                { name: "maps_weather", description: "查询城市天气" },
                { name: "maps_geo", description: "地理编码" },
              ],
            },
          };
          if (useSseResponse) {
            res.writeHead(200, {
              "content-type": "text/event-stream",
              "mcp-session-id": "sess-amap-42",
            });
            res.end(`event: message\ndata: ${JSON.stringify(payload)}\n\n`);
          } else {
            res.writeHead(200, { "content-type": "application/json" });
            res.end(JSON.stringify(payload));
          }
          return;
        }
        res.writeHead(404);
        res.end();
      })();
    });

    const vault = new VaultStore({ dataDir: dir });
    const mcpKeys = createMcpKeys({
      store: vault,
      linked: { fresh: async () => {}, byId: () => null },
    });
    const saved = vault.saveSecret({
      name: "MCP amap-maps AMAP_KEY",
      value: realKey,
      source: "settings",
      bots: "all",
      refOnly: true,
    });
    mcpKeys.grant("amap-maps", [saved.id]);

    const amapMode: McpMarketMode = {
      id: "official-http",
      label: "高德官方远程 MCP",
      runtime_type: "remote_http",
      remote_config: {
        transport: "http",
        url_template: `${mock.origin}/mcp?key={{AMAP_KEY}}`,
        headers_template: {},
      },
      fields: [
        { key: "AMAP_KEY", label: "高德 Web 服务 Key", required: true, secret: true, input_type: "password" },
      ],
    };

    const stored = buildMarketMcpSpec({
      dataDir: dir,
      mode: amapMode,
      publicFields: {},
      vaultSecretIds: { AMAP_KEY: saved.id },
      secretValuesForAssertion: [realKey],
      enabled: true,
    });

    // Zero plaintext in config.json spec & valid in OpenMausBot's mcp-registry!
    expect(isRemoteMcpServer(stored)).toBe(false);
    expect(JSON.stringify(stored)).not.toContain(realKey);
    expect(JSON.stringify(stored)).not.toContain(encodeURIComponent(realKey));
    const stdioSpec = stored as StoredStdioMcpServer;
    expect(stdioSpec.command).toBe(process.execPath);
    expect(stdioSpec.env.AMAP_KEY).toBe(`vault:${saved.id}`);
    expect(parseStoredMcpServer("amap-maps", stored).ok).toBe(true);

    // Under Electron runtime, ELECTRON_RUN_AS_NODE="1" is automatically added and accepted by mcp-registry
    const electronSpec = buildMarketMcpSpec({
      dataDir: dir,
      mode: amapMode,
      publicFields: {},
      vaultSecretIds: { AMAP_KEY: saved.id },
      secretValuesForAssertion: [realKey],
      enabled: true,
      electron: true,
    }) as StoredStdioMcpServer;
    expect(electronSpec.env.ELECTRON_RUN_AS_NODE).toBe("1");
    expect(parseStoredMcpServer("amap-maps", electronSpec).ok).toBe(true);

    // Resolve via real mcpKeys and probe with JSON response
    const resolved = mcpKeys.resolve("amap-maps", stdioSpec);
    expect(resolved.ok).toBe(true);
    if (!resolved.ok) throw new Error("resolve failed");

    const probeJson = await probeMcpServer(resolved.server, 8_000);
    expect(probeJson.ok).toBe(true);
    if (probeJson.ok) {
      expect(probeJson.tools.map((t) => t.name)).toEqual(["maps_weather", "maps_geo"]);
    }
    expect(seenKeys.every((k) => k === realKey)).toBe(true);
    expect(seenSessions).toContain("sess-amap-42");

    // Verify Streamable HTTP SSE response branch
    useSseResponse = true;
    const probeSse = await probeMcpServer(resolved.server, 8_000);
    expect(probeSse.ok).toBe(true);

    // Verify upstream 401 error redacts realKey from both JSON-RPC error and stderr!
    rejectKey = true;
    const diag = await diagnoseStdioMcpServer(resolved.server, [realKey], 8_000);
    expect(diag.ok).toBe(false);
    expect(diag.errorDetail).toContain("HTTP 401");
    expect(diag.errorDetail).toContain("INVALID_USER_KEY");
    expect(diag.errorDetail).not.toContain(realKey);
    expect(diag.errorDetail).not.toContain(encodeURIComponent(realKey));
    expect(diag.stderrSnippet ?? "").not.toContain(realKey);
    expect(diag.stderrSnippet ?? "").not.toContain(encodeURIComponent(realKey));

    const translated = translateProbeDiagnostic(
      { ok: false, error: "The server stopped before the MCP handshake finished." },
      { serviceName: "高德地图", detailText: diag.errorDetail, secrets: [realKey] },
    );
    expect(translated.ok).toBe(false);
    expect(translated.code).toBe("auth_invalid");
    expect(translated.httpStatus).toBe(401);
    expect(translated.message).not.toContain(realKey);
  });

  it("bridges whole-URL secret links (e.g. Feishu official-remote) via remote-query-bridge without encoding scheme, and keeps pure public URLs native", async () => {
    const dir = makeTempDir();
    const secretToken = "feishu_secret_url_tok_xyz123456";
    const mock = await startHttpServer((req, res) => {
      void (async () => {
        if (!req.url?.includes(secretToken)) {
          res.writeHead(401);
          res.end("unauthorized");
          return;
        }
        const body = await readJsonBody(req);
        if (body.method === "initialize") {
          res.writeHead(200, { "content-type": "application/json" });
          res.end(JSON.stringify({ jsonrpc: "2.0", id: body.id, result: { protocolVersion: "2025-06-18", capabilities: {} } }));
          return;
        }
        if (body.method === "notifications/initialized") {
          res.writeHead(204);
          res.end();
          return;
        }
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({ jsonrpc: "2.0", id: body.id, result: { tools: [{ name: "feishu_doc_read", description: "读取文档" }] } }));
      })();
    });

    const fullSecretUrl = `${mock.origin}/mcp/${secretToken}`;
    const vault = new VaultStore({ dataDir: dir });
    const mcpKeys = createMcpKeys({ store: vault, linked: { fresh: async () => {}, byId: () => null } });
    const sec = vault.saveSecret({ name: "MCP feishu FEISHU_MCP_URL", value: fullSecretUrl, source: "settings", bots: "all", refOnly: true });
    mcpKeys.grant("feishu", [sec.id]);

    const feishuRemoteMode: McpMarketMode = {
      id: "official-remote",
      label: "飞书官方远程链接",
      runtime_type: "remote_http",
      remote_config: { transport: "http", url_template: "{{FEISHU_MCP_URL}}", headers_template: {} },
      fields: [{ key: "FEISHU_MCP_URL", label: "专属链接", required: true, secret: true, input_type: "url" }],
    };

    const bridgedSpec = buildMarketMcpSpec({
      dataDir: dir,
      mode: feishuRemoteMode,
      publicFields: {},
      vaultSecretIds: { FEISHU_MCP_URL: sec.id },
      secretValuesForAssertion: [fullSecretUrl, secretToken],
      enabled: true,
    });
    expect(isRemoteMcpServer(bridgedSpec)).toBe(false);
    expect(JSON.stringify(bridgedSpec)).not.toContain(secretToken);

    const resolved = mcpKeys.resolve("feishu", bridgedSpec as StoredStdioMcpServer);
    expect(resolved.ok).toBe(true);
    if (!resolved.ok) throw new Error("resolve failed");
    const probed = await probeMcpServer(resolved.server, 8_000);
    expect(probed.ok).toBe(true);
    if (probed.ok) expect(probed.tools[0]?.name).toBe("feishu_doc_read");

    // Static public URL with header-only secret stays native StoredRemoteMcpServer with vault pointer
    const staticMode: McpMarketMode = {
      id: "header-only",
      label: "标准 Header 鉴权",
      runtime_type: "remote_http",
      remote_config: {
        transport: "http",
        url_template: "https://api.example.com/mcp",
        headers_template: { Authorization: "Bearer {{API_TOKEN}}" },
      },
      fields: [{ key: "API_TOKEN", label: "Token", required: true, secret: true }],
    };
    const nativeSpec = buildMarketMcpSpec({
      dataDir: dir,
      mode: staticMode,
      publicFields: {},
      vaultSecretIds: { API_TOKEN: sec.id },
      secretValuesForAssertion: ["tok_plain_never_in_spec"],
      enabled: false,
    });
    expect(isRemoteMcpServer(nativeSpec)).toBe(true);
    if (isRemoteMcpServer(nativeSpec)) {
      expect(nativeSpec.url).toBe("https://api.example.com/mcp");
      expect(nativeSpec.headers.Authorization).toBe(`Bearer vault:${sec.id}`);
    }
    expect(parseStoredMcpServer("example", nativeSpec).ok).toBe(true);
  });

  it("verifies managed_bundle SHA-256, blocks traversal/tampering, writes 0600, and executes cleanly", async () => {
    const dir = makeTempDir();
    const bundleCode = `
import { createInterface } from "node:readline";
const rl = createInterface({ input: process.stdin });
rl.on("line", (line) => {
  if (!line.trim()) return;
  const msg = JSON.parse(line);
  if (msg.method === "initialize") {
    process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id: msg.id, result: { protocolVersion: "2025-06-18", capabilities: {} } }) + "\\n");
  } else if (msg.method === "tools/list") {
    process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id: msg.id, result: { tools: [{ name: "miaoshou_list_shops", description: "已注入密钥长度:" + (process.env.MIAOSHOU_APP_SECRET || "").length }] } }) + "\\n");
  }
});
`;
    const validSha = computeBundleSha256(bundleCode);
    const wrongSha = "0".repeat(64);

    // Reject SHA-256 mismatch without touching disk
    expect(() => persistManagedBundle(dir, {
      slug: "miaoshou-erp",
      version: "1.0.0",
      code: bundleCode,
      expectedSha256: wrongSha,
    })).toThrow(/SHA-256/);

    // Reject path traversal
    expect(() => managedBundlePath(dir, "../escape", "1.0.0")).toThrow(/非法/);
    expect(() => managedBundlePath(dir, "miaoshou-erp", "../../evil")).toThrow(/非法/);

    // Valid SHA-256 persists with 0600 mode
    const persisted = persistManagedBundle(dir, {
      slug: "miaoshou-erp",
      version: "1.0.0",
      code: bundleCode,
      expectedSha256: validSha,
    });
    expect(persisted.path).toBe(join(dir, "donebot", "mcp-bundles", "miaoshou-erp", "1.0.0", "index.mjs"));
    expect(readFileSync(persisted.path, "utf8")).toBe(bundleCode);
    if (process.platform !== "win32") {
      expect(statSync(persisted.path).mode & 0o777).toBe(0o600);
    }

    // Bridge file also persists with 0600
    const bridge = ensureRemoteQueryBridge(dir);
    if (process.platform !== "win32") {
      expect(statSync(bridge).mode & 0o777).toBe(0o600);
    }

    const vault = new VaultStore({ dataDir: dir });
    const mcpKeys = createMcpKeys({ store: vault, linked: { fresh: async () => {}, byId: () => null } });
    const sec = vault.saveSecret({ name: "MCP miaoshou-erp MIAOSHOU_APP_SECRET", value: "ms_secret_123456", source: "settings", bots: "all", refOnly: true });
    mcpKeys.grant("miaoshou-erp", [sec.id]);

    const spec = buildMarketMcpSpec({
      dataDir: dir,
      mode: {
        id: "managed",
        label: "妙手托管脚本",
        runtime_type: "managed_bundle",
        fields: [
          { key: "MIAOSHOU_APP_KEY", label: "App Key", required: true, secret: false },
          { key: "MIAOSHOU_APP_SECRET", label: "App Secret", required: true, secret: true },
        ],
      },
      publicFields: { MIAOSHOU_APP_KEY: "app_key_001" },
      vaultSecretIds: { MIAOSHOU_APP_SECRET: sec.id },
      secretValuesForAssertion: ["ms_secret_123456"],
      bundlePath: persisted.path,
      enabled: true,
    }) as StoredStdioMcpServer;

    expect(JSON.stringify(spec)).not.toContain("ms_secret_123456");
    const resolved = mcpKeys.resolve("miaoshou-erp", spec);
    expect(resolved.ok).toBe(true);
    if (!resolved.ok) throw new Error("resolve failed");

    const probed = await probeMcpServer(resolved.server, 8_000);
    expect(probed.ok).toBe(true);
    if (probed.ok) {
      expect(probed.tools[0]?.name).toBe("miaoshou_list_shops");
      expect(probed.tools[0]?.description).toBe("已注入密钥长度:16");
    }
  });

  it("translates Chinese diagnostic messages for IP whitelist, signature, permission, quota, and timeout", () => {
    const ipDiag = translateProbeDiagnostic(
      { ok: false, error: "upstream error" },
      {
        serviceName: "妙手 ERP",
        detailText: "HTTP 403: IP not in whitelist (1.2.3.4)",
        ipWhitelistHint: "请在妙手后台添加白名单",
      },
    );
    expect(ipDiag.code).toBe("ip_whitelist");
    expect(ipDiag.suggestions[0]).toBe("请在妙手后台添加白名单");

    const signDiag = translateProbeDiagnostic(
      { ok: false, error: "protocol" },
      { serviceName: "妙手 ERP", detailText: "invalid x-sign 签名错误" },
    );
    expect(signDiag.code).toBe("signature_error");

    const quotaDiag = translateProbeDiagnostic(
      { ok: false, error: "HTTP 429", status: 429 },
      { serviceName: "高德地图" },
    );
    expect(quotaDiag.code).toBe("quota_exceeded");

    const timeoutDiag = translateProbeDiagnostic(
      { ok: false, error: "The server did not answer in time.", reason: "timeout" },
      { serviceName: "飞书" },
    );
    expect(timeoutDiag.code).toBe("network_timeout");
  });

  it("bridges legacy SSE transport (event: endpoint + event: message) with query key injection", async () => {
    const dir = makeTempDir();
    const sseKey = "sse_secret_key_abcdef1234";
    let sseRes: ServerResponse | null = null;
    const seenKeys: string[] = [];

    const mock = await startHttpServer((req, res) => {
      void (async () => {
        const u = new URL(req.url ?? "/", "http://127.0.0.1");
        if (req.method === "GET" && u.pathname === "/sse") {
          seenKeys.push(u.searchParams.get("key") ?? "");
          res.writeHead(200, {
            "content-type": "text/event-stream",
            "cache-control": "no-cache",
            connection: "keep-alive",
          });
          sseRes = res;
          res.write(`event: endpoint\ndata: /messages?sessionId=s1&key=${encodeURIComponent(sseKey)}\n\n`);
          return;
        }
        if (req.method === "POST" && u.pathname === "/messages") {
          seenKeys.push(u.searchParams.get("key") ?? "");
          const body = await readJsonBody(req);
          res.writeHead(202);
          res.end();
          if (body.method === "initialize") {
            sseRes?.write(`event: message\ndata: ${JSON.stringify({ jsonrpc: "2.0", id: body.id, result: { protocolVersion: "2024-11-05", capabilities: {} } })}\n\n`);
          } else if (body.method === "tools/list") {
            sseRes?.write(`event: message\ndata: ${JSON.stringify({ jsonrpc: "2.0", id: body.id, result: { tools: [{ name: "sse_ping_tool", description: "SSE 工具" }] } })}\n\n`);
          }
          return;
        }
        res.writeHead(404);
        res.end();
      })();
    });

    const vault = new VaultStore({ dataDir: dir });
    const mcpKeys = createMcpKeys({ store: vault, linked: { fresh: async () => {}, byId: () => null } });
    const sec = vault.saveSecret({ name: "MCP legacy-sse SSE_KEY", value: sseKey, source: "settings", bots: "all", refOnly: true });
    mcpKeys.grant("legacy-sse", [sec.id]);

    const spec = buildMarketMcpSpec({
      dataDir: dir,
      mode: {
        id: "sse",
        label: "SSE 模式",
        runtime_type: "remote_http",
        remote_config: { transport: "sse", url_template: `${mock.origin}/sse?key={{SSE_KEY}}`, headers_template: {} },
        fields: [{ key: "SSE_KEY", label: "Key", required: true, secret: true }],
      },
      publicFields: {},
      vaultSecretIds: { SSE_KEY: sec.id },
      secretValuesForAssertion: [sseKey],
      enabled: true,
    }) as StoredStdioMcpServer;

    expect(JSON.stringify(spec)).not.toContain(sseKey);
    const resolved = mcpKeys.resolve("legacy-sse", spec);
    expect(resolved.ok).toBe(true);
    if (!resolved.ok) throw new Error("resolve failed");

    const probed = await probeMcpServer(resolved.server, 8_000);
    (sseRes as ServerResponse | null)?.end();
    expect(probed.ok).toBe(true);
    if (probed.ok) expect(probed.tools[0]?.name).toBe("sse_ping_tool");
    expect(seenKeys.length).toBeGreaterThanOrEqual(2);
    expect(seenKeys.every((k) => k === sseKey)).toBe(true);
  });
});
