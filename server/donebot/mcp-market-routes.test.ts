import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import type {
  McpMarketInstallResponse,
  McpMarketInstalledResponse,
  McpMarketItemDetail,
  McpMarketItemDetailResponse,
  McpMarketItemsResponse,
  McpMarketUninstallResponse,
  McpMarketUpdateResponse,
} from "../../shared/donebot-mcp-market.ts";
import type { AppConfig } from "../config.ts";
import { createMcpConfig } from "../host/mcp-config.ts";
import type { McpOAuthManager } from "../mcp-oauth.ts";
import type { StoredStdioMcpServer } from "../mcp-registry.ts";
import type { RouteHandler } from "../routes/table.ts";
import type { BotRecord, Store } from "../store.ts";
import { createMcpKeys } from "../vault/mcp-keys.ts";
import { VaultStore } from "../vault-store.ts";
import type { DoneBotGateway } from "./gateway.ts";
import { createDoneBotMcpMarketClient } from "./mcp-market-gateway.ts";
import { DoneBotMcpMarketInstallStore } from "./mcp-market-installs.ts";
import { createDoneBotMcpMarketRoutes } from "./mcp-market-routes.ts";
import { computeBundleSha256 } from "./mcp-market-runner.ts";

const tempDirs: string[] = [];
const cleanups: Array<() => Promise<void>> = [];

function makeTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "donebot-mcp-routes-test-"));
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

async function startUpstreamMcpServer(): Promise<{
  origin: string;
  setRejectKey: (reject: boolean) => void;
}> {
  let rejectKey = false;
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? "/", "http://127.0.0.1");
    if (req.method === "DELETE") {
      res.writeHead(204);
      res.end();
      return;
    }
    const chunks: Buffer[] = [];
    req.on("data", (c: Buffer) => chunks.push(c));
    req.on("end", () => {
      if (rejectKey || url.searchParams.get("key") !== "valid_amap_key_12345") {
        res.writeHead(401, { "content-type": "application/json" });
        res.end(JSON.stringify({ status: "0", info: "INVALID_USER_KEY", infocode: "10001" }));
        return;
      }
      const body = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}") as Record<string, unknown>;
      if (body.method === "initialize") {
        res.writeHead(200, { "content-type": "application/json", "mcp-session-id": "sess-1" });
        res.end(JSON.stringify({ jsonrpc: "2.0", id: body.id, result: { protocolVersion: "2025-06-18", capabilities: {} } }));
        return;
      }
      if (body.method === "notifications/initialized") {
        res.writeHead(202);
        res.end();
        return;
      }
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({
        jsonrpc: "2.0",
        id: body.id,
        result: { tools: [{ name: "maps_weather", description: "天气查询" }] },
      }));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address();
  const port = typeof addr === "object" && addr ? addr.port : 0;
  cleanups.push(() => new Promise<void>((resolve) => server.close(() => resolve())));
  return {
    origin: `http://127.0.0.1:${port}`,
    setRejectKey: (v: boolean) => { rejectKey = v; },
  };
}

function makeStore(initialBots: BotRecord[]): Store {
  const bots = [...initialBots];
  return {
    get bots() { return bots; },
    bot(id: string) { return bots.find((b) => b.id === id); },
    patchBot(id: string, patch: Partial<BotRecord>) {
      const idx = bots.findIndex((b) => b.id === id);
      if (idx < 0) return undefined;
      bots[idx] = { ...bots[idx]!, ...patch };
      return bots[idx];
    },
  } as unknown as Store;
}

async function callRoute(
  handler: RouteHandler,
  method: string,
  path: string,
  body?: unknown,
  auth: unknown = { kind: "loopback", scopes: ["admin"] },
) {
  let status = 0;
  let payload: unknown;
  const url = new URL(`http://127.0.0.1${path}`);
  const result = await handler({
    req: {} as IncomingMessage,
    res: {
      headersSent: false,
      writableEnded: false,
      setHeader() {},
      once() {},
      off() {},
      destroy() {},
    } as unknown as ServerResponse,
    url,
    path: url.pathname,
    method,
    auth,
    json(_res: unknown, code: number, value: unknown) { status = code; payload = value; },
    readBody: async () => body ?? {},
  } as unknown as Parameters<typeof handler>[0]);
  return { result, status, payload };
}

function makeMiaoshouBundle(versionLabel: string): string {
  return `
import { createInterface } from "node:readline";
const rl = createInterface({ input: process.stdin });
rl.on("line", (line) => {
  if (!line.trim()) return;
  const msg = JSON.parse(line);
  if (msg.method === "initialize") {
    process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id: msg.id, result: { protocolVersion: "2025-06-18", capabilities: {} } }) + "\\n");
  } else if (msg.method === "tools/list") {
    process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id: msg.id, result: { tools: [
      { name: "miaoshou_list_shops", description: "店铺列表 (${versionLabel})" },
      { name: "miaoshou_list_orders", description: "订单列表 (${versionLabel})" }
    ] } }) + "\\n");
  }
});
`;
}

describe("mcp-market-routes & gateway", () => {
  it("supports installation credential prefix, SHA-256 rejection on bundle download, and offline catalog cache fallback", async () => {
    const controllers = new Set<AbortController>();
    let mode: "user" | "installation" = "installation";
    let failNetwork = false;
    let tamperBundle = false;
    const requestedUrls: string[] = [];
    const code = "console.log('ok');";
    const sha = computeBundleSha256(code);

    const client = createDoneBotMcpMarketClient(() => ({
      origin: "https://donebot.cn",
      controllers,
      epoch: () => 1,
      checkEpoch: () => {},
      validSession: async () => (mode === "installation"
        ? { mode: "installation", accessToken: "", credential: "inst-cred", installationId: "inst-1", expiresAt: Date.now() + 3600_000, user: { id: "1", email: "a@b.com" } }
        : { accessToken: "user-jwt", installationId: "inst-1", expiresAt: Date.now() + 3600_000, user: { id: "1", email: "a@b.com" } }),
      readGatewayJson: async (r: Response) => r.json(),
      fetcher: async (input) => {
        const u = String(input);
        requestedUrls.push(u);
        if (failNetwork) throw new TypeError("fetch failed");
        if (u.endsWith("/categories")) {
          return new Response(JSON.stringify({
            code: 0,
            data: { categories: [{ id: 1, slug: "travel", name: "出行与地图", description: "", sort_order: 1, enabled: true }] },
          }), { status: 200, headers: { "content-type": "application/json" } });
        }
        if (u.includes("/bundle")) {
          return new Response(tamperBundle ? "console.log('evil');" : code, {
            status: 200,
            headers: {
              "content-type": "application/javascript; charset=utf-8",
              "x-bundle-sha256": sha,
              "x-bundle-version": "1.0.0",
            },
          });
        }
        return new Response("{}", { status: 404 });
      },
    }));

    const cat1 = await client.listCategories();
    expect(cat1.categories).toHaveLength(1);
    expect(requestedUrls[0]).toBe("https://donebot.cn/v1/donebot/runtime/mcp-market/categories");

    // Offline fallback returns stale cache gracefully
    failNetwork = true;
    const catOffline = await client.listCategories({ bypassCache: true });
    expect(catOffline.offline).toBe(true);
    expect(catOffline.cached).toBe(true);
    expect(catOffline.categories).toHaveLength(1);

    // Switch to user JWT & verify SHA-256 tamper rejection
    failNetwork = false;
    mode = "user";
    tamperBundle = true;
    await expect(client.downloadBundle("miaoshou-erp", "1.0.0")).rejects.toThrow(/SHA-256/);
    expect(requestedUrls.at(-1)).toContain("/api/v1/donebot/mcp-market/items/miaoshou-erp/bundle");

    tamperBundle = false;
    const okBundle = await client.downloadBundle("miaoshou-erp", "1.0.0");
    expect(okBundle.sha256).toBe(sha);
    expect(okBundle.version).toBe("1.0.0");
  });

  it("handles Amap install/rollback, Miaoshou multi-instance isolation, bundle hot-upgrade, cascading Vault deletion, and owner/admin auth", async () => {
    const dir = makeTempDir();
    const amapUpstream = await startUpstreamMcpServer();
    const events: Array<{ slug: string; event_type: string }> = [];

    let miaoshouVersion = "1.0.0";
    let miaoshouBundle = makeMiaoshouBundle("v1.0.0");
    let miaoshouSha = computeBundleSha256(miaoshouBundle);

    const buildCatalog = (): Record<string, McpMarketItemDetail> => ({
      "amap-maps": {
        id: "uuid-amap",
        slug: "amap-maps",
        category_id: 1,
        category_slug: "travel",
        category_name: "出行与地图",
        name: "高德地图",
        tagline: "出行路线规划、天气与周边查询",
        description: "高德地图官方 MCP 服务",
        source_type: "official",
        threshold_level: "L1_FREE",
        threshold_label: "个人 3 分钟免费拿 Key",
        runtime_type: "remote_http",
        version: "1.0.0",
        supports_multi_instance: false,
        requires_ip_whitelist: false,
        tags: ["地图", "出行"],
        has_bundle: false,
        mode_count: 1,
        tool_count: 1,
        has_high_risk_tools: false,
        max_risk_level: "L0_READ",
        sort_order: 1,
        status: "published",
        install_count: 10,
        setup_steps: [{ step: 1, title: "创建 Key", description: "在高德开放平台创建 Web 服务 Key" }],
        modes: [{
          id: "official-http",
          label: "高德官方远程 MCP",
          recommended: true,
          runtime_type: "remote_http",
          remote_config: {
            transport: "http",
            url_template: `${amapUpstream.origin}/mcp?key={{AMAP_KEY}}`,
            headers_template: {},
          },
          fields: [{ key: "AMAP_KEY", label: "高德 Key", required: true, secret: true, input_type: "password" }],
        }],
        tools: [{ name: "maps_weather", description: "天气查询", risk_level: "L0_READ" }],
      },
      "miaoshou-erp": {
        id: "uuid-miaoshou",
        slug: "miaoshou-erp",
        category_id: 3,
        category_slug: "ecommerce",
        category_name: "电商与ERP",
        name: "妙手 ERP",
        tagline: "多平台订单、商品与采购管理",
        description: "妙手 ERP 开放平台托管 MCP",
        source_type: "donebot",
        threshold_level: "L3_BUSINESS",
        threshold_label: "企业商家开放平台",
        runtime_type: "managed_bundle",
        version: miaoshouVersion,
        supports_multi_instance: true,
        requires_ip_whitelist: true,
        ip_whitelist_hint: "请在妙手后台添加出口公网 IP 白名单。",
        tags: ["电商", "ERP"],
        has_bundle: true,
        bundle_sha256: miaoshouSha,
        bundle_size: Buffer.byteLength(miaoshouBundle),
        mode_count: 1,
        tool_count: 2,
        has_high_risk_tools: true,
        high_risk_tool_count: 1,
        max_risk_level: "L2_FUNDS",
        sort_order: 2,
        status: "published",
        install_count: 5,
        setup_steps: [{ step: 1, title: "获取 AppKey", description: "在妙手开放平台获取 AppKey 与 AppSecret" }],
        modes: [{
          id: "managed",
          label: "妙手开放平台接入",
          recommended: true,
          runtime_type: "managed_bundle",
          fields: [
            { key: "MIAOSHOU_APP_KEY", label: "App Key", required: true, secret: false },
            { key: "MIAOSHOU_APP_SECRET", label: "App Secret", required: true, secret: true, input_type: "password" },
            { key: "MIAOSHOU_BASE_URL", label: "接口地址", required: false, secret: false, default: "https://openapi-erp.91miaoshou.com", input_type: "url" },
          ],
        }],
        tools: [
          { name: "miaoshou_list_shops", description: "查询店铺", risk_level: "L0_READ" },
          { name: "miaoshou_create_purchase", description: "创建采购单", risk_level: "L2_FUNDS" },
        ],
      },
    });

    const controllers = new Set<AbortController>();
    const gateway = {
      collabCtx: () => ({
        origin: "https://donebot.cn",
        controllers,
        epoch: () => 1,
        checkEpoch: () => {},
        validSession: async () => ({
          accessToken: "jwt-token",
          installationId: "inst-1",
          expiresAt: Date.now() + 3600_000,
          user: { id: "100", email: "boss@example.com" },
        }),
        readGatewayJson: async (r: Response) => r.json(),
        fetcher: async (input: string | URL | Request, init?: RequestInit) => {
          const u = new URL(String(input));
          const catalog = buildCatalog();
          if (u.pathname.endsWith("/categories")) {
            return new Response(JSON.stringify({ code: 0, data: { categories: [{ id: 1, slug: "travel", name: "出行与地图", description: "", sort_order: 1, enabled: true }] } }), { status: 200 });
          }
          if (u.pathname.endsWith("/items")) {
            return new Response(JSON.stringify({ code: 0, data: { items: Object.values(catalog), total: 2, page: 1, page_size: 50 } }), { status: 200 });
          }
          const bundleMatch = /\/items\/([^/]+)\/bundle$/.exec(u.pathname);
          if (bundleMatch) {
            return new Response(miaoshouBundle, {
              status: 200,
              headers: {
                "content-type": "application/javascript; charset=utf-8",
                "x-bundle-sha256": miaoshouSha,
                "x-bundle-version": miaoshouVersion,
              },
            });
          }
          const evMatch = /\/items\/([^/]+)\/events$/.exec(u.pathname);
          if (evMatch) {
            const body = JSON.parse(String(init?.body ?? "{}")) as { event_type: string };
            events.push({ slug: evMatch[1]!, event_type: body.event_type });
            return new Response(JSON.stringify({ code: 0, data: { ok: true } }), { status: 200 });
          }
          const itemMatch = /\/items\/([^/]+)$/.exec(u.pathname);
          if (itemMatch && catalog[itemMatch[1]!]) {
            return new Response(JSON.stringify({ code: 0, data: { item: catalog[itemMatch[1]!] } }), { status: 200 });
          }
          return new Response(JSON.stringify({ code: 404, message: "not found" }), { status: 404 });
        },
      }),
    } as unknown as DoneBotGateway;

    const cfg: Pick<AppConfig, "mcpServers" | "postiz"> = { mcpServers: {} };
    const vault = new VaultStore({ dataDir: dir });
    const mcpKeys = createMcpKeys({ store: vault, linked: { fresh: async () => {}, byId: () => null } });
    let busy = false;
    const mcpConfig = createMcpConfig({
      cfg,
      sessions: { isLive: () => true },
      mcpOAuth: { authState: () => "none", forget: () => {}, markNeedsSignIn: () => {}, requireSignIn: () => {} } as unknown as McpOAuthManager,
      teamConnections: { personMcp: () => [], people: {} as never },
      cloudHome: null,
      fallbackPublicUrl: null,
      mcpConfigBusy: { get: () => busy, set: (v) => { busy = v; } },
      mcpServerResponse: () => ({ servers: Object.keys(cfg.mcpServers ?? {}) }),
      mcpPolicyRefusal: () => undefined,
      persistMcpServers: (next) => { cfg.mcpServers = next; },
      savedCustomDomain: () => null,
      keys: mcpKeys,
      changed: vi.fn(),
    });

    const botWomen = { id: "bot-women", name: "女装客服", color: "pink", threadId: "t-w" } as BotRecord;
    const botSnacks = { id: "bot-snacks", name: "零食客服", color: "orange", threadId: "t-s" } as BotRecord;
    const store = makeStore([botWomen, botSnacks]);
    const installsPath = join(dir, "donebot", "mcp-market-installs.json");
    const installs = new DoneBotMcpMarketInstallStore(installsPath);
    const broadcast = vi.fn();

    const handler = createDoneBotMcpMarketRoutes({
      dataDir: dir,
      gateway,
      cfg,
      store,
      mcpConfig,
      vault,
      mcpKeys,
      installs,
      broadcast,
      publicBot: (b) => b,
      runtimeMode: "local",
      detectOutboundIp: async () => "203.0.113.8",
    });

    // 1. Permission control: non-owner/admin (regular team member) is rejected across all endpoints
    const memberAuth = { kind: "session", via: "bearer", scopes: ["client"], session: { id: "member-1" } };
    expect((await callRoute(handler, "GET", "/api/donebot/mcp-market/categories", undefined, memberAuth)).status).toBe(403);
    expect((await callRoute(handler, "GET", "/api/donebot/mcp-market/items", undefined, memberAuth)).status).toBe(403);
    expect((await callRoute(handler, "GET", "/api/donebot/mcp-market/installed", undefined, memberAuth)).status).toBe(403);
    expect((await callRoute(handler, "POST", "/api/donebot/mcp-market/install", { slug: "amap-maps", fields: {} }, memberAuth)).status).toBe(403);
    expect((await callRoute(handler, "POST", "/api/donebot/mcp-market/instances/amap-maps/update", {}, memberAuth)).status).toBe(403);
    expect((await callRoute(handler, "DELETE", "/api/donebot/mcp-market/instances/amap-maps", undefined, memberAuth)).status).toBe(403);

    // 2. Amap install with wrong key fails probe -> Chinese diagnostic + automatic rollback (no config/vault leftovers)
    const badAmap = await callRoute(handler, "POST", "/api/donebot/mcp-market/install", {
      slug: "amap-maps",
      fields: { AMAP_KEY: "wrong_key_99999" },
      botIds: "all",
    });
    expect(badAmap.status).toBe(200);
    const badPayload = badAmap.payload as McpMarketInstallResponse;
    expect(badPayload.ok).toBe(false);
    expect(badPayload.rolledBack).toBe(true);
    expect(badPayload.probe.code).toBe("auth_invalid");
    expect(Object.keys(cfg.mcpServers ?? {})).toHaveLength(0);
    expect(vault.listSecrets()).toHaveLength(0);

    // 3. Amap install with valid key succeeds and authorizes all bots
    const okAmap = await callRoute(handler, "POST", "/api/donebot/mcp-market/install", {
      slug: "amap-maps",
      fields: { AMAP_KEY: "valid_amap_key_12345" },
      botIds: "all",
    });
    expect(okAmap.status).toBe(200);
    const okAmapData = okAmap.payload as McpMarketInstallResponse;
    expect(okAmapData.ok).toBe(true);
    expect(okAmapData.serverName).toBe("amap-maps");
    expect(okAmapData.instance?.enabled).toBe(true);
    expect(okAmapData.instance?.authorizedBotIds.sort()).toEqual(["bot-snacks", "bot-women"]);
    expect(JSON.stringify(cfg.mcpServers)).not.toContain("valid_amap_key_12345");

    // 4. Miaoshou multi-instance isolation: "女装店" -> bot-women, "零食店" -> bot-snacks
    const shop1Res = await callRoute(handler, "POST", "/api/donebot/mcp-market/install", {
      slug: "miaoshou-erp",
      alias: "女装店",
      fields: { MIAOSHOU_APP_KEY: "key_women", MIAOSHOU_APP_SECRET: "secret_women_shop_888" },
      botIds: ["bot-women"],
    });
    expect(shop1Res.status).toBe(200);
    const shop1 = shop1Res.payload as McpMarketInstallResponse;
    expect(shop1.ok).toBe(true);
    expect(shop1.serverName).toBe("miaoshou-erp");
    expect(shop1.instance?.alias).toBe("女装店");
    expect(shop1.instance?.authorizedBotIds).toEqual(["bot-women"]);

    const shop2Res = await callRoute(handler, "POST", "/api/donebot/mcp-market/install", {
      slug: "miaoshou-erp",
      alias: "零食店",
      fields: { MIAOSHOU_APP_KEY: "key_snacks", MIAOSHOU_APP_SECRET: "secret_snacks_shop_999" },
      botIds: ["bot-snacks"],
    });
    expect(shop2Res.status).toBe(200);
    const shop2 = shop2Res.payload as McpMarketInstallResponse;
    expect(shop2.ok).toBe(true);
    expect(shop2.serverName).toBe("miaoshou-erp-2");
    expect(shop2.instance?.alias).toBe("零食店");
    expect(shop2.instance?.authorizedBotIds).toEqual(["bot-snacks"]);

    // Verify zero plaintext in config.json AND mcp-market-installs.json
    const installsJson = readFileSync(installsPath, "utf8");
    expect(installsJson).not.toContain("secret_women_shop_888");
    expect(installsJson).not.toContain("secret_snacks_shop_999");
    expect(JSON.stringify(cfg.mcpServers)).not.toContain("secret_women_shop_888");
    expect(JSON.stringify(cfg.mcpServers)).not.toContain("secret_snacks_shop_999");

    // Verify strict bot isolation at BOTH bot.mcpServers and Vault mcpKeys layers
    expect(store.bot("bot-women")?.mcpServers?.slice().sort()).toEqual(["amap-maps", "miaoshou-erp"]);
    expect(store.bot("bot-snacks")?.mcpServers?.slice().sort()).toEqual(["amap-maps", "miaoshou-erp-2"]);
    expect(mcpKeys.resolve("miaoshou-erp", cfg.mcpServers!["miaoshou-erp"] as StoredStdioMcpServer, "bot-women").ok).toBe(true);
    expect(mcpKeys.resolve("miaoshou-erp", cfg.mcpServers!["miaoshou-erp"] as StoredStdioMcpServer, "bot-snacks")).toMatchObject({ ok: false, reason: "kept" });
    expect(mcpKeys.resolve("miaoshou-erp-2", cfg.mcpServers!["miaoshou-erp-2"] as StoredStdioMcpServer, "bot-snacks").ok).toBe(true);
    expect(mcpKeys.resolve("miaoshou-erp-2", cfg.mcpServers!["miaoshou-erp-2"] as StoredStdioMcpServer, "bot-women")).toMatchObject({ ok: false, reason: "kept" });

    // Detail endpoint includes environmentHint for IP whitelist + both installed instances
    const detailRes = await callRoute(handler, "GET", "/api/donebot/mcp-market/items/miaoshou-erp");
    expect(detailRes.status).toBe(200);
    const detail = detailRes.payload as McpMarketItemDetailResponse;
    expect(detail.environmentHint?.outboundIp).toBe("203.0.113.8");
    expect(detail.installedInstances).toHaveLength(2);

    // 5. Hot-upgrade managed bundle to v1.1.0 without re-entering secrets
    miaoshouVersion = "1.1.0";
    miaoshouBundle = makeMiaoshouBundle("v1.1.0");
    miaoshouSha = computeBundleSha256(miaoshouBundle);

    const listRes = await callRoute(handler, "GET", "/api/donebot/mcp-market/items?refresh=1");
    const listData = listRes.payload as McpMarketItemsResponse;
    const msItem = listData.items.find((i) => i.slug === "miaoshou-erp");
    expect(msItem?.installedCount).toBe(2);
    expect(msItem?.updateAvailable).toBe(true);

    const upgradeRes = await callRoute(handler, "POST", "/api/donebot/mcp-market/instances/miaoshou-erp/update", {
      upgradeBundle: true,
    });
    expect(upgradeRes.status).toBe(200);
    const upgraded = upgradeRes.payload as McpMarketUpdateResponse;
    expect(upgraded.ok).toBe(true);
    expect(upgraded.upgradedFromVersion).toBe("1.0.0");
    expect(upgraded.instance.installedVersion).toBe("1.1.0");
    expect(upgraded.probe?.tools?.[0]?.description).toContain("v1.1.0");

    // 6. Uninstall miaoshou-erp with deleteSecrets=true cascades Vault deletion without touching miaoshou-erp-2
    const secretCountBefore = vault.listSecrets().length;
    const delRes = await callRoute(handler, "DELETE", "/api/donebot/mcp-market/instances/miaoshou-erp?deleteSecrets=true");
    expect(delRes.status).toBe(200);
    const delData = delRes.payload as McpMarketUninstallResponse;
    expect(delData.ok).toBe(true);
    expect(delData.deletedSecretCount).toBe(1);
    expect(vault.listSecrets().length).toBe(secretCountBefore - 1);
    expect(cfg.mcpServers?.["miaoshou-erp"]).toBeUndefined();
    expect(cfg.mcpServers?.["miaoshou-erp-2"]).toBeDefined();
    expect(store.bot("bot-women")?.mcpServers).toEqual(["amap-maps"]);
    expect(store.bot("bot-snacks")?.mcpServers?.slice().sort()).toEqual(["amap-maps", "miaoshou-erp-2"]);

    const installedAfter = (await callRoute(handler, "GET", "/api/donebot/mcp-market/installed")).payload as McpMarketInstalledResponse;
    expect(installedAfter.instances.map((i) => i.serverName).sort()).toEqual(["amap-maps", "miaoshou-erp-2"]);
    expect(events.some((e) => e.slug === "miaoshou-erp" && e.event_type === "uninstall")).toBe(true);

    // 7. Standalone /instances/:serverName/test endpoint returns Chinese diagnostic on live re-probe
    amapUpstream.setRejectKey(true);
    const retestFail = await callRoute(handler, "POST", "/api/donebot/mcp-market/instances/amap-maps/test");
    expect(retestFail.status).toBe(200);
    expect((retestFail.payload as { ok: boolean; probe: { code: string } }).ok).toBe(false);
    expect((retestFail.payload as { probe: { code: string } }).probe.code).toBe("auth_invalid");

    amapUpstream.setRejectKey(false);
    const retestOk = await callRoute(handler, "POST", "/api/donebot/mcp-market/instances/amap-maps/test");
    expect(retestOk.status).toBe(200);
    expect((retestOk.payload as { ok: boolean; probe: { code: string } }).ok).toBe(true);
    expect((retestOk.payload as { probe: { code: string } }).probe.code).toBe("ok");
  });

  it("enforces DONEBOT_MCP_VERIFY_ON_INIT live checks for managed bundles, supports installed?refresh=1, and cleans orphan Vault secrets on mode switch", async () => {
    const dir = makeTempDir();
    let verifyMode: "ok" | "feishu_bad_secret" | "miaoshou_ip_whitelist" | "miaoshou_bad_sign" = "ok";

    const upstream = createServer((req, res) => {
      const chunks: Buffer[] = [];
      req.on("data", (c: Buffer) => chunks.push(c));
      req.on("end", () => {
        const u = new URL(req.url ?? "/", "http://127.0.0.1");
        if (u.pathname === "/open-apis/auth/v3/tenant_access_token/internal") {
          const body = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}") as { app_secret?: string };
          if (verifyMode === "feishu_bad_secret" || body.app_secret !== "valid_feishu_secret_888") {
            res.writeHead(401, { "content-type": "application/json" });
            res.end(JSON.stringify({ code: 10014, msg: "invalid app_secret" }));
            return;
          }
          res.writeHead(200, { "content-type": "application/json" });
          res.end(JSON.stringify({ code: 0, tenant_access_token: "t-token-ok", expire: 7200 }));
          return;
        }
        if (u.pathname === "/open/v1/shop/list") {
          if (verifyMode === "miaoshou_ip_whitelist") {
            res.writeHead(403, { "content-type": "application/json" });
            res.end(JSON.stringify({ code: 10005, message: "IP不在白名单" }));
            return;
          }
          if (verifyMode === "miaoshou_bad_sign") {
            res.writeHead(401, { "content-type": "application/json" });
            res.end(JSON.stringify({ code: 10008, message: "invalid x-sign 签名校验失败" }));
            return;
          }
          res.writeHead(200, { "content-type": "application/json" });
          res.end(JSON.stringify({ code: 0, data: { list: [] } }));
          return;
        }
        if (u.pathname === "/feishu-remote-mcp") {
          const body = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}") as Record<string, unknown>;
          if (body.method === "initialize") {
            res.writeHead(200, { "content-type": "application/json" });
            res.end(JSON.stringify({ jsonrpc: "2.0", id: body.id, result: { protocolVersion: "2025-06-18", capabilities: {} } }));
            return;
          }
          if (body.method === "notifications/initialized") {
            res.writeHead(202);
            res.end();
            return;
          }
          res.writeHead(200, { "content-type": "application/json" });
          res.end(JSON.stringify({ jsonrpc: "2.0", id: body.id, result: { tools: [{ name: "feishu_remote_doc", description: "远程文档" }] } }));
          return;
        }
        res.writeHead(404);
        res.end();
      });
    });
    await new Promise<void>((resolve) => upstream.listen(0, "127.0.0.1", resolve));
    const addr = upstream.address();
    const upstreamOrigin = `http://127.0.0.1:${typeof addr === "object" && addr ? addr.port : 0}`;
    cleanups.push(() => new Promise<void>((resolve) => upstream.close(() => resolve())));

    const feishuVerifyBundle = `
import { createInterface } from "node:readline";
const rl = createInterface({ input: process.stdin });
rl.on("line", async (line) => {
  if (!line.trim()) return;
  const msg = JSON.parse(line);
  if (msg.method === "initialize") {
    if (process.env.DONEBOT_MCP_VERIFY_ON_INIT === "1") {
      const r = await fetch((process.env.FEISHU_BASE_URL || "") + "/open-apis/auth/v3/tenant_access_token/internal", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ app_id: process.env.FEISHU_APP_ID, app_secret: process.env.FEISHU_APP_SECRET }),
      });
      const data = await r.json();
      if (!r.ok || data.code !== 0) {
        process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id: msg.id, error: { code: -32001, message: "飞书鉴权失败（code=" + data.code + "）：" + data.msg } }) + "\\n");
        return;
      }
    }
    process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id: msg.id, result: { protocolVersion: "2025-06-18", capabilities: {} } }) + "\\n");
  } else if (msg.method === "tools/list") {
    process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id: msg.id, result: { tools: [{ name: "feishu_list_chats", description: "群列表" }] } }) + "\\n");
  }
});
`;
    const miaoshouVerifyBundle = `
import { createInterface } from "node:readline";
const rl = createInterface({ input: process.stdin });
rl.on("line", async (line) => {
  if (!line.trim()) return;
  const msg = JSON.parse(line);
  if (msg.method === "initialize") {
    if (process.env.DONEBOT_MCP_VERIFY_ON_INIT === "1") {
      const r = await fetch((process.env.MIAOSHOU_BASE_URL || "") + "/open/v1/shop/list", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ pageNo: 1, pageSize: 1 }),
      });
      const data = await r.json();
      if (!r.ok || data.code !== 0) {
        process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id: msg.id, error: { code: -32001, message: "妙手 ERP 返回错误（code=" + data.code + "）：" + data.message } }) + "\\n");
        return;
      }
    }
    process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id: msg.id, result: { protocolVersion: "2025-06-18", capabilities: {} } }) + "\\n");
  } else if (msg.method === "tools/list") {
    process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id: msg.id, result: { tools: [{ name: "miaoshou_list_shops", description: "店铺列表" }] } }) + "\\n");
  }
});
`;
    const feishuSha = computeBundleSha256(feishuVerifyBundle);
    const miaoshouSha = computeBundleSha256(miaoshouVerifyBundle);
    let catalogFeishuVersion = "1.0.0";

    const buildCatalog = (): Record<string, McpMarketItemDetail> => ({
      feishu: {
        id: "uuid-feishu",
        slug: "feishu",
        category_id: 2,
        category_slug: "office",
        category_name: "办公协同",
        name: "飞书",
        tagline: "群消息、云文档与多维表格",
        description: "飞书开放平台",
        source_type: "donebot",
        threshold_level: "L2_OAUTH",
        threshold_label: "企业自建应用",
        runtime_type: "dual",
        version: catalogFeishuVersion,
        supports_multi_instance: false,
        requires_ip_whitelist: false,
        tags: ["飞书"],
        has_bundle: true,
        bundle_sha256: feishuSha,
        bundle_size: Buffer.byteLength(feishuVerifyBundle),
        mode_count: 2,
        tool_count: 1,
        has_high_risk_tools: false,
        max_risk_level: "L1_WRITE",
        sort_order: 1,
        status: "published",
        install_count: 1,
        setup_steps: [],
        modes: [
          {
            id: "self-built",
            label: "企业自建应用",
            recommended: true,
            runtime_type: "managed_bundle",
            fields: [
              { key: "FEISHU_APP_ID", label: "App ID", required: true, secret: false },
              { key: "FEISHU_APP_SECRET", label: "App Secret", required: true, secret: true, input_type: "password" },
              { key: "FEISHU_BASE_URL", label: "接口地址", required: false, secret: false, default: upstreamOrigin, input_type: "url" },
            ],
          },
          {
            id: "official-remote",
            label: "飞书官方远程链接",
            runtime_type: "remote_http",
            remote_config: { transport: "http", url_template: "{{FEISHU_MCP_URL}}", headers_template: {} },
            fields: [
              { key: "FEISHU_MCP_URL", label: "专属链接", required: true, secret: true, input_type: "url" },
            ],
          },
        ],
        tools: [{ name: "feishu_list_chats", description: "群列表", risk_level: "L0_READ" }],
      },
      "miaoshou-erp": {
        id: "uuid-ms",
        slug: "miaoshou-erp",
        category_id: 3,
        category_slug: "ecommerce",
        category_name: "电商与ERP",
        name: "妙手 ERP",
        tagline: "订单与店铺管理",
        description: "妙手 ERP",
        source_type: "donebot",
        threshold_level: "L3_BUSINESS",
        threshold_label: "企业商家",
        runtime_type: "managed_bundle",
        version: "1.0.0",
        supports_multi_instance: true,
        requires_ip_whitelist: true,
        ip_whitelist_hint: "请在妙手后台添加出口 IP 白名单。",
        tags: ["ERP"],
        has_bundle: true,
        bundle_sha256: miaoshouSha,
        bundle_size: Buffer.byteLength(miaoshouVerifyBundle),
        mode_count: 1,
        tool_count: 1,
        has_high_risk_tools: false,
        max_risk_level: "L0_READ",
        sort_order: 2,
        status: "published",
        install_count: 1,
        setup_steps: [],
        modes: [{
          id: "managed",
          label: "妙手开放平台",
          recommended: true,
          runtime_type: "managed_bundle",
          fields: [
            { key: "MIAOSHOU_APP_KEY", label: "App Key", required: true, secret: false },
            { key: "MIAOSHOU_APP_SECRET", label: "App Secret", required: true, secret: true, input_type: "password" },
            { key: "MIAOSHOU_BASE_URL", label: "接口地址", required: false, secret: false, default: upstreamOrigin, input_type: "url" },
          ],
        }],
        tools: [{ name: "miaoshou_list_shops", description: "店铺列表", risk_level: "L0_READ" }],
      },
    });

    const controllers = new Set<AbortController>();
    const gateway = {
      collabCtx: () => ({
        origin: "https://donebot.cn",
        controllers,
        epoch: () => 1,
        checkEpoch: () => {},
        validSession: async () => ({
          accessToken: "jwt-token",
          installationId: "inst-1",
          expiresAt: Date.now() + 3600_000,
          user: { id: "100", email: "boss@example.com" },
        }),
        readGatewayJson: async (r: Response) => r.json(),
        fetcher: async (input: string | URL | Request) => {
          const u = new URL(String(input));
          const catalog = buildCatalog();
          if (u.pathname.endsWith("/items")) {
            return new Response(JSON.stringify({ code: 0, data: { items: Object.values(catalog), total: 2, page: 1, page_size: 100 } }), { status: 200 });
          }
          if (u.pathname.endsWith("/items/feishu/bundle")) {
            return new Response(feishuVerifyBundle, {
              status: 200,
              headers: { "content-type": "application/javascript", "x-bundle-sha256": feishuSha, "x-bundle-version": catalogFeishuVersion },
            });
          }
          if (u.pathname.endsWith("/items/miaoshou-erp/bundle")) {
            return new Response(miaoshouVerifyBundle, {
              status: 200,
              headers: { "content-type": "application/javascript", "x-bundle-sha256": miaoshouSha, "x-bundle-version": "1.0.0" },
            });
          }
          if (u.pathname.endsWith("/events")) {
            return new Response(JSON.stringify({ code: 0, data: { ok: true } }), { status: 200 });
          }
          const itemMatch = /\/items\/([^/]+)$/.exec(u.pathname);
          if (itemMatch && catalog[itemMatch[1]!]) {
            return new Response(JSON.stringify({ code: 0, data: { item: catalog[itemMatch[1]!] } }), { status: 200 });
          }
          return new Response("{}", { status: 404 });
        },
      }),
    } as unknown as DoneBotGateway;

    const cfg: Pick<AppConfig, "mcpServers" | "postiz"> = { mcpServers: {} };
    const vault = new VaultStore({ dataDir: dir });
    const mcpKeys = createMcpKeys({ store: vault, linked: { fresh: async () => {}, byId: () => null } });
    let busy = false;
    const mcpConfig = createMcpConfig({
      cfg,
      sessions: { isLive: () => true },
      mcpOAuth: { authState: () => "none", forget: () => {}, markNeedsSignIn: () => {}, requireSignIn: () => {} } as unknown as McpOAuthManager,
      teamConnections: { personMcp: () => [], people: {} as never },
      cloudHome: null,
      fallbackPublicUrl: null,
      mcpConfigBusy: { get: () => busy, set: (v) => { busy = v; } },
      mcpServerResponse: () => ({ servers: Object.keys(cfg.mcpServers ?? {}) }),
      mcpPolicyRefusal: () => undefined,
      persistMcpServers: (next) => { cfg.mcpServers = next; },
      savedCustomDomain: () => null,
      keys: mcpKeys,
      changed: vi.fn(),
    });
    const store = makeStore([{ id: "bot-1", name: "小助理", color: "blue", threadId: "t-1" } as BotRecord]);
    const installs = new DoneBotMcpMarketInstallStore(join(dir, "donebot", "mcp-market-installs.json"));
    const handler = createDoneBotMcpMarketRoutes({
      dataDir: dir, gateway, cfg, store, mcpConfig, vault, mcpKeys, installs,
      broadcast: vi.fn(), publicBot: (b) => b, runtimeMode: "local",
    });

    // [P0] Feishu wrong secret fails live verification & rolls back cleanly
    verifyMode = "feishu_bad_secret";
    const badFeishu = (await callRoute(handler, "POST", "/api/donebot/mcp-market/install", {
      slug: "feishu",
      modeId: "self-built",
      fields: { FEISHU_APP_ID: "cli_123", FEISHU_APP_SECRET: "wrong_secret_000", FEISHU_BASE_URL: upstreamOrigin },
    })).payload as McpMarketInstallResponse;
    expect(badFeishu.ok).toBe(false);
    expect(badFeishu.rolledBack).toBe(true);
    expect(badFeishu.probe.code).toBe("auth_invalid");
    expect(vault.listSecrets()).toHaveLength(0);
    expect(Object.keys(cfg.mcpServers ?? {})).toHaveLength(0);

    // [P0] Miaoshou IP whitelist 403 fails live verification with ip_whitelist code + hint & rolls back
    verifyMode = "miaoshou_ip_whitelist";
    const ipBlocked = (await callRoute(handler, "POST", "/api/donebot/mcp-market/install", {
      slug: "miaoshou-erp",
      fields: { MIAOSHOU_APP_KEY: "ms_key", MIAOSHOU_APP_SECRET: "ms_secret_888", MIAOSHOU_BASE_URL: upstreamOrigin },
    })).payload as McpMarketInstallResponse;
    expect(ipBlocked.ok).toBe(false);
    expect(ipBlocked.rolledBack).toBe(true);
    expect(ipBlocked.probe.code).toBe("ip_whitelist");
    expect(ipBlocked.probe.suggestions).toContain("请在妙手后台添加出口 IP 白名单。");
    expect(vault.listSecrets()).toHaveLength(0);

    // [P0] Miaoshou bad signature fails with signature_error & rolls back
    verifyMode = "miaoshou_bad_sign";
    const badSign = (await callRoute(handler, "POST", "/api/donebot/mcp-market/install", {
      slug: "miaoshou-erp",
      fields: { MIAOSHOU_APP_KEY: "ms_key", MIAOSHOU_APP_SECRET: "ms_secret_888", MIAOSHOU_BASE_URL: upstreamOrigin },
    })).payload as McpMarketInstallResponse;
    expect(badSign.ok).toBe(false);
    expect(badSign.rolledBack).toBe(true);
    expect(badSign.probe.code).toBe("signature_error");

    // [P0] Valid Feishu install succeeds and NEVER writes DONEBOT_MCP_VERIFY_ON_INIT to config.json
    verifyMode = "ok";
    const okFeishu = (await callRoute(handler, "POST", "/api/donebot/mcp-market/install", {
      slug: "feishu",
      modeId: "self-built",
      fields: { FEISHU_APP_ID: "cli_123", FEISHU_APP_SECRET: "valid_feishu_secret_888", FEISHU_BASE_URL: upstreamOrigin },
    })).payload as McpMarketInstallResponse;
    expect(okFeishu.ok).toBe(true);
    expect(JSON.stringify(cfg.mcpServers)).not.toContain("DONEBOT_MCP_VERIFY_ON_INIT");
    const oldSecretId = installs.get("feishu")?.vaultSecretIds.FEISHU_APP_SECRET;
    expect(oldSecretId).toBeTruthy();

    // [P1] GET /installed?refresh=1 bypasses 60s catalog cache to reveal new version immediately
    const beforeRefresh = (await callRoute(handler, "GET", "/api/donebot/mcp-market/installed")).payload as McpMarketInstalledResponse;
    expect(beforeRefresh.instances[0]?.updateAvailable).toBe(false);

    catalogFeishuVersion = "1.2.0";
    const cachedList = (await callRoute(handler, "GET", "/api/donebot/mcp-market/installed")).payload as McpMarketInstalledResponse;
    expect(cachedList.instances[0]?.updateAvailable).toBe(false);

    const refreshedList = (await callRoute(handler, "GET", "/api/donebot/mcp-market/installed?refresh=1")).payload as McpMarketInstalledResponse;
    expect(refreshedList.instances[0]?.latestVersion).toBe("1.2.0");
    expect(refreshedList.instances[0]?.updateAvailable).toBe(true);

    // [P2] Switching Feishu mode self-built -> official-remote cleans orphaned FEISHU_APP_SECRET from Vault
    const switched = (await callRoute(handler, "POST", "/api/donebot/mcp-market/instances/feishu/update", {
      modeId: "official-remote",
      fields: { FEISHU_MCP_URL: `${upstreamOrigin}/feishu-remote-mcp` },
    })).payload as McpMarketUpdateResponse;
    expect(switched.ok).toBe(true);
    expect(switched.instance.modeId).toBe("official-remote");
    expect(vault.secret(oldSecretId!)).toBeNull();
    const newSecretId = installs.get("feishu")?.vaultSecretIds.FEISHU_MCP_URL;
    expect(newSecretId).toBeTruthy();
    expect(vault.secret(newSecretId!)).not.toBeNull();
    expect(vault.listSecrets()).toHaveLength(1);
    expect(mcpKeys.given("feishu")).toEqual([newSecretId]);
  });
});
