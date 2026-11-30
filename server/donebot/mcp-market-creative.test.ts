import { createHash } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { createServer as createNetServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { EphemeralAuthTokenStore } from "./mcp-market-auth.ts";
import { createCreativeMcpManager, handleCreativeMcpMarketRoute } from "./mcp-market-creative.ts";
import { DONEBOT_BLENDER_ADDON_FILENAME } from "./mcp-market-blender-addon.ts";
import { needsEncryptedRuntimeState } from "./mcp-market-runner.ts";

function makeTempDir(prefix: string): string {
  const dir = join(tmpdir(), `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
  mkdirSync(dir, { recursive: true });
  return dir;
}

describe("creative MCP market manager", () => {
  const cleanups: Array<() => Promise<void> | void> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      const fn = cleanups.pop();
      try { await fn?.(); } catch {}
    }
  });

  it("enables encrypted runtime state for libtv-studio and tapnow-studio", () => {
    expect(needsEncryptedRuntimeState("libtv-studio")).toBe(true);
    expect(needsEncryptedRuntimeState("tapnow-studio")).toBe(true);
    expect(needsEncryptedRuntimeState("dreamina-canvas")).toBe(false);
    expect(needsEncryptedRuntimeState("jianying-draft")).toBe(false);
  });

  it("completes LibTV OAuth 2.1 + PKCE + DCR via loopback callback and TapNow via manual URL exchange", async () => {
    let lastRegisteredRedirect = "";
    let lastCodeChallenge = "";

    const mockOAuth = createServer((req, res) => {
      const base = `http://127.0.0.1:${(mockOAuth.address() as { port: number }).port}`;
      const u = new URL(req.url || "/", base);

      if (u.pathname === "/mcp") {
        res.writeHead(401, {
          "WWW-Authenticate": `Bearer resource_metadata="${base}/.well-known/oauth-protected-resource/mcp"`,
        });
        res.end("Unauthorized");
        return;
      }

      if (u.pathname === "/.well-known/oauth-protected-resource/mcp") {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({
          resource: `${base}/mcp`,
          authorization_servers: [base],
          scopes_supported: ["libtv:project:read", "libtv:media:write"],
        }));
        return;
      }

      if (u.pathname === "/.well-known/oauth-authorization-server") {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({
          issuer: base,
          authorization_endpoint: `${base}/authorize`,
          token_endpoint: `${base}/token`,
          registration_endpoint: `${base}/register`,
          token_endpoint_auth_methods_supported: ["none"],
          code_challenge_methods_supported: ["S256"],
        }));
        return;
      }

      if (u.pathname === "/register" && req.method === "POST") {
        let raw = "";
        req.on("data", (c) => { raw += c; });
        req.on("end", () => {
          const body = JSON.parse(raw) as { redirect_uris?: string[] };
          lastRegisteredRedirect = body.redirect_uris?.[0] ?? "";
          res.writeHead(201, { "Content-Type": "application/json" });
          res.end(JSON.stringify({
            client_id: "dcr_client_001",
            token_endpoint_auth_method: "none",
          }));
        });
        return;
      }

      if (u.pathname === "/token" && req.method === "POST") {
        let raw = "";
        req.on("data", (c) => { raw += c; });
        req.on("end", () => {
          const form = new URLSearchParams(raw);
          const verifier = form.get("code_verifier") || "";
          const computed = createHash("sha256").update(verifier, "utf8").digest("base64")
            .replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/u, "");
          if (computed !== lastCodeChallenge) {
            res.writeHead(400, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ error: "invalid_grant", error_description: "PKCE mismatch" }));
            return;
          }
          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(JSON.stringify({
            access_token: "at_live_12345",
            refresh_token: "rt_live_67890",
            expires_in: 7200,
            token_type: "Bearer",
            scope: "libtv:project:read libtv:media:write",
          }));
        });
        return;
      }

      res.writeHead(404);
      res.end("not found");
    });

    await new Promise<void>((resolve) => mockOAuth.listen(0, "127.0.0.1", () => resolve()));
    cleanups.push(() => new Promise<void>((r) => mockOAuth.close(() => r())));

    const mockPort = (mockOAuth.address() as { port: number }).port;
    const mcpUrl = `http://127.0.0.1:${mockPort}/mcp`;

    const dataDir = makeTempDir("donebot-oauth-test");
    cleanups.push(() => rmSync(dataDir, { recursive: true, force: true }));

    const tokenStore = new EphemeralAuthTokenStore();
    const mgr = createCreativeMcpManager({ dataDir, tokenStore, allowLoopback: true });
    cleanups.push(() => mgr.dispose());

    // 1. Automatic loopback callback flow (LibTV)
    const started = await mgr.startOAuthSession({ slug: "libtv-studio", mcpUrl });
    expect(started.redirectUri).toBe(lastRegisteredRedirect);
    const authUrlObj = new URL(started.authUrl);
    expect(authUrlObj.searchParams.get("code_challenge_method")).toBe("S256");
    lastCodeChallenge = authUrlObj.searchParams.get("code_challenge") || "";
    const state = authUrlObj.searchParams.get("state") || "";

    const cbRes = await fetch(`${started.redirectUri}?code=authcode_111&state=${encodeURIComponent(state)}`);
    expect(cbRes.status).toBe(200);
    expect(await cbRes.text()).toContain("LibTV 授权成功");

    const status = mgr.getOAuthStatus(started.sessionId);
    expect(status.status).toBe("confirmed");
    expect(status.tokenRef).toMatch(/^dmcp_tok_/);
    expect(status.hasRefreshToken).toBe(true);

    const resolved = tokenStore.resolveFields({ LIBTV_OAUTH_BUNDLE: status.tokenRef! });
    expect(resolved.ok).toBe(true);
    if (resolved.ok) {
      const bundle = JSON.parse(resolved.fields.LIBTV_OAUTH_BUNDLE!) as Record<string, unknown>;
      expect(bundle.access_token).toBe("at_live_12345");
      expect(bundle.refresh_token).toBe("rt_live_67890");
      expect(bundle.client_id).toBe("dcr_client_001");
      expect(bundle.token_endpoint).toBe(`http://127.0.0.1:${mockPort}/token`);
    }

    // 2. Manual callback URL paste fallback (TapNow / Cloud workspace)
    const tapStarted = await mgr.startOAuthSession({ slug: "tapnow-studio", mcpUrl });
    const tapAuthUrl = new URL(tapStarted.authUrl);
    lastCodeChallenge = tapAuthUrl.searchParams.get("code_challenge") || "";
    const tapState = tapAuthUrl.searchParams.get("state") || "";

    await expect(
      mgr.exchangeOAuthManual({
        sessionId: tapStarted.sessionId,
        callbackUrlOrCode: `http://127.0.0.1:9999/oauth/callback?code=code_222&state=wrong_state`,
      }),
    ).rejects.toThrow("state");

    const manual = await mgr.exchangeOAuthManual({
      sessionId: tapStarted.sessionId,
      callbackUrlOrCode: `${tapStarted.redirectUri}?code=code_222&state=${encodeURIComponent(tapState)}`,
    });
    expect(manual.ok).toBe(true);
    expect(manual.tokenRef).toMatch(/^dmcp_tok_/);

    // 3. Reject non-official domains when allowLoopback is false
    const strictMgr = createCreativeMcpManager({ dataDir, tokenStore, allowLoopback: false });
    cleanups.push(() => strictMgr.dispose());
    await expect(
      strictMgr.startOAuthSession({ slug: "libtv-studio", mcpUrl: "https://evil.example.com/mcp" }),
    ).rejects.toThrow("官方 LibTV 域名");
  });

  it("detects Dreamina CLI, runs device login flow, and detects/installs Blender, DaVinci, and Jianying", async () => {
    const root = makeTempDir("donebot-creative-local");
    cleanups.push(() => rmSync(root, { recursive: true, force: true }));
    const homeDir = join(root, "home");
    const dataDir = join(root, "data");
    mkdirSync(homeDir, { recursive: true });
    mkdirSync(dataDir, { recursive: true });

    // Fake dreamina-canvas CLI
    const fakeBinDir = join(homeDir, ".local", "bin");
    mkdirSync(fakeBinDir, { recursive: true });
    const fakeCli = join(fakeBinDir, "dreamina-canvas");
    writeFileSync(
      fakeCli,
      `#!/usr/bin/env node
const args = process.argv.slice(2);
if (args[0] === "--version") { console.log("dreamina-canvas 1.1.1 (test)"); process.exit(0); }
if (args[0] === "auth" && args[1] === "status") {
  console.log(JSON.stringify({ ok: true, data: { loggedIn: false, profile: "default", region: "cn" } }));
  process.exit(0);
}
if (args[0] === "auth" && args[1] === "login") {
  console.log(JSON.stringify({ ok: true, data: { status: "pending", challenge: { deviceCode: "dc_99", userCode: "ABCD-1234", verificationUriComplete: "https://jimeng.jianying.com/login?code=dc_99" } } }));
  process.exit(0);
}
if (args[0] === "auth" && args[1] === "wait") {
  console.log(JSON.stringify({ ok: true, data: { loggedIn: true } }));
  process.exit(0);
}
`,
      "utf8",
    );
    chmodSync(fakeCli, 0o755);

    // Fake Blender 5.2 config dir + live TCP listener
    const blender52 = join(homeDir, "Library", "Application Support", "Blender", "5.2", "scripts", "addons");
    mkdirSync(blender52, { recursive: true });
    writeFileSync(join(blender52, "blender_mcp.py"), "# existing community addon\n", "utf8");

    const tcpSrv = createNetServer((sock) => sock.end());
    await new Promise<void>((resolve) => tcpSrv.listen(0, "127.0.0.1", () => resolve()));
    cleanups.push(() => new Promise<void>((r) => tcpSrv.close(() => r())));
    const tcpPort = (tcpSrv.address() as { port: number }).port;

    // Fake Jianying draft dir + fake ResolveMCP binary
    const jyDir = join(homeDir, "Movies", "JianyingPro", "User Data", "Projects", "com.lveditor.draft");
    mkdirSync(join(jyDir, "demo-draft"), { recursive: true });
    const fakeResolve = join(root, "ResolveMCP");
    writeFileSync(fakeResolve, "#!/bin/sh\n", "utf8");
    chmodSync(fakeResolve, 0o755);

    const tokenStore = new EphemeralAuthTokenStore();
    const mgr = createCreativeMcpManager({
      dataDir,
      tokenStore,
      homeDir,
      platform: "darwin",
      env: { PATH: fakeBinDir },
    });
    cleanups.push(() => mgr.dispose());

    // Dreamina detect + login
    const dDetect = await mgr.detectLocalCreative("dreamina-canvas", { profile: "default", region: "cn" });
    expect(dDetect.available).toBe(true);
    expect(dDetect.loggedIn).toBe(false);
    expect(dDetect.version).toContain("1.1.1");

    const dLogin = await mgr.startDreaminaLogin({ profile: "default", region: "cn" });
    expect(dLogin.loginUrl).toBe("https://jimeng.jianying.com/login?code=dc_99");
    expect(dLogin.userCode).toBe("ABCD-1234");
    await new Promise((r) => setTimeout(r, 250));
    expect(mgr.getDreaminaLoginStatus(dLogin.sessionId).status).toBe("confirmed");

    // Blender detect + 1-click addon install
    const bDetect = await mgr.detectLocalCreative("blender-3d", { host: "127.0.0.1", port: tcpPort });
    expect(bDetect.available).toBe(true);
    expect(bDetect.portOpen).toBe(true);
    expect(bDetect.addonInstalled).toBe(true);
    expect(bDetect.detectedVersions).toEqual(["5.2"]);

    const installed = mgr.installBlenderAddon();
    expect(installed.ok).toBe(true);
    expect(installed.installedPaths).toContain(join(blender52, DONEBOT_BLENDER_ADDON_FILENAME));
    expect(existsSync(join(blender52, DONEBOT_BLENDER_ADDON_FILENAME))).toBe(true);
    expect(readFileSync(join(blender52, DONEBOT_BLENDER_ADDON_FILENAME), "utf8")).toContain("DoneBot Blender MCP");

    // Jianying & DaVinci detect
    const jDetect = await mgr.detectLocalCreative("jianying-draft");
    expect(jDetect.available).toBe(true);
    expect(jDetect.extra?.draftCount).toBe(1);

    const rDetect = await mgr.detectLocalCreative("davinci-resolve", { resolvePath: fakeResolve });
    expect(rDetect.available).toBe(true);
    expect(rDetect.path).toBe(fakeResolve);

    // Route dispatcher smoke test
    let sentStatus = 0;
    let sentBody: unknown = null;
    const handled = await handleCreativeMcpMarketRoute(mgr, {
      method: "GET",
      reqPath: "/api/donebot/mcp-market/setup/creative/detect",
      url: new URL("http://localhost/api/donebot/mcp-market/setup/creative/detect?slug=jianying-draft"),
      signal: new AbortController().signal,
      readBody: async () => ({}),
      sendJson: (status, body) => { sentStatus = status; sentBody = body; },
    });
    expect(handled).toBe(true);
    expect(sentStatus).toBe(200);
    expect((sentBody as { available?: boolean }).available).toBe(true);
  });
});
