import { existsSync, mkdtempSync, rmSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import type {
  McpMarketInstallResponse,
  McpMarketItemDetail,
  MijiaQrStartResponse,
  MijiaQrStatusResponse,
  QianchuanOAuthExchangeResponse,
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
import {
  createMcpMarketAuthManager,
  EphemeralAuthTokenStore,
  extractQianchuanAuthCode,
  isEphemeralAuthTokenRef,
  maskUserId,
  stripXiaomiPrefix,
} from "./mcp-market-auth.ts";
import { DoneBotMcpMarketInstallStore } from "./mcp-market-installs.ts";
import { createDoneBotMcpMarketRoutes } from "./mcp-market-routes.ts";
import { computeBundleSha256, MCP_STATE_FILE_ENV, MCP_STATE_KEY_ENV } from "./mcp-market-runner.ts";

const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "donebot-mcp-auth-test-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length) {
    const dir = tempDirs.pop();
    if (dir) rmSync(dir, { recursive: true, force: true });
  }
});

function makeResponse(body: string | Uint8Array, init: { status?: number; headers?: Record<string, string> } = {}): Response {
  return new Response(body, {
    status: init.status ?? 200,
    headers: init.headers,
  });
}

async function waitFor(predicate: () => boolean, timeoutMs = 2000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (predicate()) return;
    await new Promise((r) => setTimeout(r, 15));
  }
  throw new Error("condition not met within timeout");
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
  await handler({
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
  return { status, payload };
}

describe("mcp-market-auth helpers & ephemeral store", () => {
  it("extracts qianchuan auth_code from full URL, hash URL, query snippet, and raw code", () => {
    expect(extractQianchuanAuthCode("https://donebot.cn/oauth/callback?state=donebot&auth_code=abc_123_xyz")).toBe("abc_123_xyz");
    expect(extractQianchuanAuthCode("https://example.com/#/cb#auth_code=hash_code_99&foo=1")).toBe("hash_code_99");
    expect(extractQianchuanAuthCode("auth_code=bare_777&state=1")).toBe("bare_777");
    expect(extractQianchuanAuthCode("  raw_code_only  ")).toBe("raw_code_only");
    expect(stripXiaomiPrefix("&&&START&&&{\"code\":0}")).toBe("{\"code\":0}");
    expect(maskUserId("1234567890")).toBe("12****90");
    expect(maskUserId("1234")).toBe("****");
  });

  it("issues, resolves, consumes, and expires ephemeral token refs", () => {
    let clock = 10_000;
    const store = new EphemeralAuthTokenStore(() => clock);
    const ref = store.issue("mijia", "{\"secret\":\"val\"}");
    expect(isEphemeralAuthTokenRef(ref)).toBe(true);

    const resolved = store.resolveFields({ MIJIA_AUTH_JSON: ref, MIJIA_REGION: "cn" });
    expect(resolved.ok).toBe(true);
    if (resolved.ok) {
      expect(resolved.fields.MIJIA_AUTH_JSON).toBe("{\"secret\":\"val\"}");
      expect(resolved.fields.MIJIA_REGION).toBe("cn");
      expect(resolved.refsUsed).toEqual([ref]);
    }

    store.consume(ref);
    const afterConsume = store.resolveFields({ MIJIA_AUTH_JSON: ref });
    expect(afterConsume.ok).toBe(false);

    const ref2 = store.issue("qianchuan", "token_bundle_2");
    clock += 11 * 60_000;
    expect(store.peek(ref2)).toBeNull();
  });
});

describe("createMcpMarketAuthManager", () => {
  it("completes Mijia QR start -> background long-polling -> serviceToken extraction -> ephemeral tokenRef", async () => {
    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes("/longPolling/loginUrl")) {
        return makeResponse(
          "&&&START&&&" + JSON.stringify({
            code: 0,
            loginUrl: "https://account.xiaomi.com/login/qr-page",
            qr: "https://account.xiaomi.com/qr/test.png",
            lp: "https://lp.account.xiaomi.com/lp?id=1",
            timeout: 180,
          }),
        );
      }
      if (url === "https://account.xiaomi.com/qr/test.png") {
        return makeResponse(new Uint8Array([137, 80, 78, 71]), { headers: { "content-type": "image/png" } });
      }
      if (url.startsWith("https://lp.account.xiaomi.com/lp")) {
        return makeResponse(
          "&&&START&&&" + JSON.stringify({
            code: 0,
            userId: "9876543210",
            cUserId: "c_user_987",
            passToken: "V1:secret_pass_token",
            ssecurity: "c3NlY3VyaXR5X3Rlc3Q=",
            location: "https://sts.api.io.mi.com/sts?ticket=abc",
          }),
        );
      }
      if (url.startsWith("https://sts.api.io.mi.com/sts")) {
        return makeResponse("ok", {
          headers: { "set-cookie": "serviceToken=svc_tok_real_123; Path=/; HttpOnly" },
        });
      }
      throw new Error(`unexpected fetch: ${url}`);
    };

    const mgr = createMcpMarketAuthManager({ fetchImpl: mockFetch });
    const started = await mgr.startMijiaQrSession();
    expect(started.sessionId).toBeTruthy();
    expect(started.qrDataUrl).toMatch(/^data:image\/png;base64,/);
    expect(started.loginUrl).toBe("https://account.xiaomi.com/login/qr-page");

    let st: MijiaQrStatusResponse = mgr.getMijiaQrStatus(started.sessionId);
    await waitFor(() => {
      st = mgr.getMijiaQrStatus(started.sessionId);
      return st.status === "confirmed";
    });
    expect(st.status).toBe("confirmed");
    expect(st.userIdMasked).toBe("98****10");
    expect(st.tokenRef && isEphemeralAuthTokenRef(st.tokenRef)).toBe(true);

    const raw = mgr.tokenStore.peek(st.tokenRef!);
    expect(raw).toBeTruthy();
    const parsed = JSON.parse(raw!) as Record<string, string>;
    expect(parsed.userId).toBe("9876543210");
    expect(parsed.passToken).toBe("V1:secret_pass_token");
    expect(parsed.serviceToken).toBe("svc_tok_real_123");
    mgr.dispose();
  });

  it("blocks untrusted non-Xiaomi redirect locations returned by long-polling", async () => {
    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes("/longPolling/loginUrl")) {
        return makeResponse(
          "&&&START&&&" + JSON.stringify({
            code: 0,
            loginUrl: "https://account.xiaomi.com/login",
            lp: "https://lp.account.xiaomi.com/lp?id=2",
          }),
        );
      }
      if (url.startsWith("https://lp.account.xiaomi.com/lp")) {
        return makeResponse(
          "&&&START&&&" + JSON.stringify({
            code: 0,
            userId: "123456",
            passToken: "p",
            ssecurity: "s",
            location: "https://evil.example.com/steal",
          }),
        );
      }
      throw new Error(`must not fetch untrusted url: ${url}`);
    };

    const mgr = createMcpMarketAuthManager({ fetchImpl: mockFetch });
    const started = await mgr.startMijiaQrSession();
    let st: MijiaQrStatusResponse = mgr.getMijiaQrStatus(started.sessionId);
    await waitFor(() => {
      st = mgr.getMijiaQrStatus(started.sessionId);
      return st.status === "error";
    });
    expect(st.status).toBe("error");
    expect(st.error).toContain("域名异常");
    mgr.dispose();
  });

  it("exchanges Qianchuan OAuth auth_code, enriches advertiser list, and issues ephemeral tokenRef", async () => {
    const mockFetch: typeof fetch = async (input, init) => {
      const url = String(input);
      if (url.endsWith("/open_api/oauth2/access_token/")) {
        const body = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
        expect(body.app_id).toBe(1800001234);
        expect(body.secret).toBe("qc_app_secret_99");
        expect(body.auth_code).toBe("code_from_cb_55");
        return makeResponse(JSON.stringify({
          code: 0,
          data: {
            access_token: "acc_tok_qc_1",
            expires_in: 86400,
            refresh_token: "ref_tok_qc_1",
            refresh_token_expires_in: 2592000,
            advertiser_ids: [1760001],
          },
        }));
      }
      if (url.includes("/open_api/oauth2/advertiser/get/")) {
        return makeResponse(JSON.stringify({
          code: 0,
          data: {
            list: [
              { advertiser_id: 1760001, advertiser_name: "抖音官方旗舰店", is_valid: true },
              { advertiser_id: 1760002, advertiser_name: "直播间二店", is_valid: true },
            ],
          },
        }));
      }
      throw new Error(`unexpected fetch: ${url}`);
    };

    const mgr = createMcpMarketAuthManager({ fetchImpl: mockFetch });
    const res = await mgr.exchangeQianchuanOAuth({
      appId: "1800001234",
      appSecret: "qc_app_secret_99",
      authCodeOrUrl: "https://donebot.cn/oauth/callback?state=donebot&auth_code=code_from_cb_55",
    });
    expect(res.ok).toBe(true);
    expect(isEphemeralAuthTokenRef(res.tokenRef)).toBe(true);
    expect(res.advertisers).toHaveLength(2);
    expect(res.advertisers[0]!.advertiser_name).toBe("抖音官方旗舰店");
    expect(res.refreshTokenExpiresInDays).toBe(30);

    const bundle = JSON.parse(mgr.tokenStore.peek(res.tokenRef)!) as Record<string, unknown>;
    expect(bundle.access_token).toBe("acc_tok_qc_1");
    expect(bundle.refresh_token).toBe("ref_tok_qc_1");
  });
});

describe("MCP market routes stateful auth & encrypted state file lifecycle", () => {
  it("redeems ephemeral QR tokenRef, injects MCP_STATE_FILE/MCP_STATE_KEY into vault, and cleans up state file on uninstall", async () => {
    const dataDir = makeTempDir();
    const cfg: Pick<AppConfig, "mcpServers" | "postiz"> = { mcpServers: {} };
    const vault = new VaultStore({ dataDir });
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
    const installs = new DoneBotMcpMarketInstallStore(join(dataDir, "donebot", "mcp-market-installs.json"));

    const bundleCode = `
import { writeFileSync } from "node:fs";
import { createInterface } from "node:readline";
const rl = createInterface({ input: process.stdin });
rl.on("line", (line) => {
  if (!line.trim()) return;
  const msg = JSON.parse(line);
  if (msg.method === "initialize") {
    if (!process.env.MIJIA_AUTH_JSON || !process.env.MCP_STATE_FILE || !process.env.MCP_STATE_KEY) {
      process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id: msg.id, error: { code: -32001, message: "missing state env" } }) + "\\n");
      return;
    }
    writeFileSync(process.env.MCP_STATE_FILE, '{"v":1,"stub":true}', "utf8");
    process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id: msg.id, result: { protocolVersion: "2025-06-18", capabilities: {} } }) + "\\n");
  } else if (msg.method === "tools/list") {
    process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id: msg.id, result: { tools: [{ name: "mijia_list_devices", description: "列出设备" }] } }) + "\\n");
  }
});
`;
    const bundleSha = computeBundleSha256(bundleCode);

    const mijiaItem: McpMarketItemDetail = {
      id: "id-mijia",
      slug: "mijia-smart-home",
      category_id: 4,
      category_slug: "life",
      category_name: "生活服务",
      name: "米家智能家居",
      tagline: "米家扫码直连",
      description: "",
      icon_key: "mijia",
      source_type: "donebot",
      threshold_level: "L2_OAUTH",
      threshold_label: "米家 App 扫码授权",
      runtime_type: "managed_bundle",
      version: "1.0.0",
      supports_multi_instance: true,
      requires_ip_whitelist: false,
      tags: ["米家"],
      has_bundle: true,
      bundle_sha256: bundleSha,
      mode_count: 1,
      tool_count: 1,
      has_high_risk_tools: false,
      max_risk_level: "L1_WRITE",
      sort_order: 450,
      status: "published",
      install_count: 0,
      setup_steps: [],
      modes: [
        {
          id: "mijia-qr-cloud",
          label: "米家扫码直连",
          recommended: true,
          runtime_type: "managed_bundle",
          fields: [
            { key: "MIJIA_AUTH_JSON", label: "米家凭据", required: true, secret: true, input_type: "password" },
            { key: "MIJIA_REGION", label: "区域", required: false, secret: false, default: "cn" },
          ],
        },
      ],
      tools: [{ name: "mijia_list_devices", description: "列出设备", risk_level: "L0_READ" }],
    };

    // Stub gateway fetch via global fetch override for market API only, and pass dedicated authManager mock
    const authManager = createMcpMarketAuthManager({
      fetchImpl: async (input) => {
        const url = String(input);
        if (url.includes("/longPolling/loginUrl")) {
          return makeResponse("&&&START&&&" + JSON.stringify({
            code: 0,
            loginUrl: "https://account.xiaomi.com/qr",
            lp: "https://lp.account.xiaomi.com/lp?x=1",
          }));
        }
        if (url.includes("lp.account.xiaomi.com")) {
          return makeResponse("&&&START&&&" + JSON.stringify({
            code: 0,
            userId: "55667788",
            passToken: "pt_secret_xyz",
            ssecurity: "c3NlY3VyaXR5",
            location: "https://sts.api.io.mi.com/sts?t=1",
          }));
        }
        if (url.includes("sts.api.io.mi.com")) {
          return makeResponse("ok", { headers: { "set-cookie": "serviceToken=st_secret_xyz; Path=/" } });
        }
        if (url.includes("/open_api/oauth2/access_token/")) {
          return makeResponse(JSON.stringify({
            code: 0,
            data: { access_token: "qc_a", expires_in: 86400, refresh_token: "qc_r", refresh_token_expires_in: 2592000 },
          }));
        }
        if (url.includes("/open_api/oauth2/advertiser/get/")) {
          return makeResponse(JSON.stringify({ code: 0, data: { list: [] } }));
        }
        return makeResponse("{}", { status: 404 });
      },
    });

    const controllers = new Set<AbortController>();
    const gateway = {
      collabCtx: () => ({
        origin: "https://gateway.local",
        controllers,
        epoch: () => 1,
        checkEpoch: () => {},
        validSession: async () => ({
          accessToken: "user-jwt",
          installationId: "inst-1",
          expiresAt: Date.now() + 3600_000,
          user: { id: "1", email: "a@b.com" },
        }),
        readGatewayJson: async (r: Response) => r.json(),
        fetcher: async (input: string | URL) => {
          const url = String(input);
          if (url.endsWith("/items/mijia-smart-home")) {
            return makeResponse(JSON.stringify({ code: 0, data: { item: mijiaItem } }));
          }
          if (url.includes("/items/mijia-smart-home/bundle")) {
            return makeResponse(bundleCode, {
              headers: { "x-bundle-sha256": bundleSha, "x-bundle-version": "1.0.0" },
            });
          }
          if (url.endsWith("/events")) {
            return makeResponse(JSON.stringify({ code: 0, data: { ok: true } }));
          }
          return makeResponse(JSON.stringify({ code: 0, data: { items: [mijiaItem], total: 1, page: 1, page_size: 100 } }));
        },
      }),
    } as unknown as DoneBotGateway;

    try {
      const handler = createDoneBotMcpMarketRoutes({
        dataDir,
        gateway,
        cfg,
        store: { bots: [] as BotRecord[], bot: () => undefined, patchBot: () => undefined } as unknown as Store,
        mcpConfig,
        vault,
        mcpKeys,
        installs,
        broadcast: () => {},
        publicBot: (b) => b,
        authManager,
      });

      // 1. Start QR & wait until confirmed
      const qrStart = await callRoute(handler, "POST", "/api/donebot/mcp-market/auth/mijia/qr/start", {});
      expect(qrStart.status).toBe(200);
      const started = qrStart.payload as MijiaQrStartResponse;

      let statusPayload: MijiaQrStatusResponse | undefined;
      await waitFor(() => {
        statusPayload = authManager.getMijiaQrStatus(started.sessionId);
        return statusPayload.status === "confirmed";
      });
      const qrPoll = await callRoute(
        handler,
        "GET",
        `/api/donebot/mcp-market/auth/mijia/qr/status?sessionId=${encodeURIComponent(started.sessionId)}`,
      );
      expect(qrPoll.status).toBe(200);
      const tokenRef = (qrPoll.payload as MijiaQrStatusResponse).tokenRef!;
      expect(isEphemeralAuthTokenRef(tokenRef)).toBe(true);

      // 2. Install using ephemeral tokenRef
      const inst = await callRoute(handler, "POST", "/api/donebot/mcp-market/install", {
        slug: "mijia-smart-home",
        modeId: "mijia-qr-cloud",
        fields: { MIJIA_AUTH_JSON: tokenRef, MIJIA_REGION: "cn" },
        botIds: [],
        enableOnSuccess: true,
      });
      expect(inst.status).toBe(200);
      const instRes = inst.payload as McpMarketInstallResponse;
      expect(instRes.ok).toBe(true);
      expect(instRes.serverName).toBe("mijia-smart-home");

      // Token ref must have been consumed (cannot be replayed)
      expect(authManager.tokenStore.peek(tokenRef)).toBeNull();

      // Verify config has ZERO plaintext secrets and DOES have MCP_STATE_FILE + vault pointer for MCP_STATE_KEY
      const cfgRaw = JSON.stringify(cfg.mcpServers ?? {});
      expect(cfgRaw).not.toContain("pt_secret_xyz");
      expect(cfgRaw).not.toContain("st_secret_xyz");
      const spec = cfg.mcpServers?.["mijia-smart-home"] as StoredStdioMcpServer;
      const stateFile = spec.env?.[MCP_STATE_FILE_ENV];
      const stateKeyRef = spec.env?.[MCP_STATE_KEY_ENV];
      expect(stateFile).toBeTruthy();
      expect(stateKeyRef).toMatch(/^vault:/);
      expect(existsSync(stateFile!)).toBe(true);

      // Verify Qianchuan exchange route works
      const qcEx = await callRoute(handler, "POST", "/api/donebot/mcp-market/auth/qianchuan/exchange", {
        appId: "1800001",
        appSecret: "sec_qc_1",
        authCodeOrUrl: "https://donebot.cn/cb?auth_code=test_code",
      });
      expect(qcEx.status).toBe(200);
      expect((qcEx.payload as QianchuanOAuthExchangeResponse).ok).toBe(true);

      // 3. Uninstall removes encrypted runtime state file
      const uninst = await callRoute(handler, "DELETE", "/api/donebot/mcp-market/instances/mijia-smart-home?deleteSecrets=true");
      expect(uninst.status).toBe(200);
      expect(existsSync(stateFile!)).toBe(false);
    } finally {
      authManager.dispose();
    }
  });
});
