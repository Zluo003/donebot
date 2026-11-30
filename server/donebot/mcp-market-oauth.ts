import { createHash, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { createServer, type Server } from "node:http";
import type {
  McpOAuthManualExchangeRequest,
  McpOAuthManualExchangeResponse,
  McpOAuthProviderSlug,
  McpOAuthStartRequest,
  McpOAuthStartResponse,
  McpOAuthStatusResponse,
} from "../../shared/donebot-mcp-market.ts";
import type { EphemeralAuthTokenStore } from "./mcp-market-auth.ts";

const OAUTH_SESSION_TTL_MS = 5 * 60_000;
const MAX_SESSIONS = 16;

interface OAuthProviderSpec {
  defaultMcpUrl: string;
  allowedHosts: string[];
  defaultScope: string;
  label: string;
}

const OAUTH_PROVIDERS: Record<McpOAuthProviderSlug, OAuthProviderSpec> = {
  "libtv-studio": {
    defaultMcpUrl: "https://mcp.liblib.tv/mcp",
    allowedHosts: ["liblib.tv", "liblib.ai"],
    defaultScope: "libtv:account:read libtv:project:read libtv:project:write libtv:media:write libtv:task:write libtv:export:write",
    label: "LibTV",
  },
  "tapnow-studio": {
    defaultMcpUrl: "https://mcp.tapnow.ai/api/agent-gateway/mcp/general/mcp",
    allowedHosts: ["tapnow.ai", "tapnow.media", "tapnow.tv"],
    defaultScope: "mcp.tools.invoke mcp.tools.read tasks:read tasks:write",
    label: "TapNow",
  },
};

function isAllowedProviderUrl(rawUrl: string, allowedHosts: string[], allowLoopback = false): boolean {
  try {
    const u = new URL(rawUrl);
    const host = u.hostname.toLowerCase();
    if (allowLoopback && (host === "127.0.0.1" || host === "localhost" || host === "::1")) {
      return u.protocol === "http:" || u.protocol === "https:";
    }
    if (u.protocol !== "https:") return false;
    return allowedHosts.some((d) => host === d || host.endsWith(`.${d}`));
  } catch {
    return false;
  }
}

function escapeHtml(input: string): string {
  return input
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

function base64Url(buf: Buffer): string {
  return buf.toString("base64").replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/u, "");
}

function parseWwwAuthenticateResourceMetadata(header: string | null): string | null {
  if (!header) return null;
  const m = /resource_metadata="([^"]+)"/i.exec(header);
  return m?.[1]?.trim() || null;
}

function callbackHtmlPage(title: string, message: string, ok: boolean): string {
  const accent = ok ? "#16a34a" : "#dc2626";
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>${escapeHtml(title)}</title>
<style>body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;background:#0f172a;color:#e2e8f0;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:24px}
.card{max-width:440px;background:#1e293b;border:1px solid #334155;border-radius:16px;padding:28px;text-align:center}
.dot{width:44px;height:44px;border-radius:999px;background:${accent}22;color:${accent};display:inline-flex;align-items:center;justify-content:center;font-size:22px;font-weight:700;margin-bottom:14px}
h1{margin:0 0 8px;font-size:18px}p{margin:0;color:#94a3b8;font-size:14px;line-height:1.6}</style></head>
<body><div class="card"><div class="dot">${ok ? "✓" : "!"}</div><h1>${escapeHtml(title)}</h1><p>${escapeHtml(message)}</p></div></body></html>`;
}

interface OAuthSession {
  id: string;
  slug: McpOAuthProviderSlug;
  mcpUrl: string;
  resource?: string;
  state: string;
  codeVerifier: string;
  redirectUri: string;
  clientId: string;
  clientSecret: string;
  tokenEndpoint: string;
  tokenEndpointAuthMethod: string;
  scope: string;
  status: "waiting" | "confirmed" | "expired" | "error";
  expiresAt: number;
  tokenRef?: string;
  expiresInSeconds?: number;
  hasRefreshToken?: boolean;
  error?: string;
  exchanging: boolean;
  server?: Server;
}

export interface McpOAuthManagerOptions {
  tokenStore: EphemeralAuthTokenStore;
  fetchImpl?: typeof fetch;
  now?: () => number;
  allowLoopback?: boolean;
}

export function createMcpOAuthManager(options: McpOAuthManagerOptions) {
  const fetchImpl = options.fetchImpl ?? fetch;
  const now = options.now ?? (() => Date.now());
  const allowLoopback = Boolean(options.allowLoopback);
  const sessions = new Map<string, OAuthSession>();

  const closeServer = (sess: OAuthSession) => {
    if (sess.server) {
      try { sess.server.close(); } catch {}
      sess.server = undefined;
    }
  };

  const prune = () => {
    const ts = now();
    for (const [id, sess] of sessions.entries()) {
      if (sess.expiresAt <= ts) {
        if (sess.status === "waiting") {
          sess.status = "expired";
          sess.error = "浏览器授权会话已超时，请重新点击一键授权。";
        }
        closeServer(sess);
        if (ts - sess.expiresAt > 60_000) sessions.delete(id);
      }
    }
    while (sessions.size > MAX_SESSIONS) {
      const oldest = sessions.keys().next().value;
      if (!oldest) break;
      const old = sessions.get(oldest);
      if (old) closeServer(old);
      sessions.delete(oldest);
    }
  };

  async function fetchJson(
    url: string,
    init: RequestInit,
    signal?: AbortSignal,
  ): Promise<{ ok: boolean; status: number; json: Record<string, unknown> | null }> {
    const resp = await fetchImpl(url, {
      ...init,
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(15_000)]) : AbortSignal.timeout(15_000),
    });
    const text = await resp.text();
    let json: Record<string, unknown> | null = null;
    try {
      const parsed = JSON.parse(text);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        json = parsed as Record<string, unknown>;
      }
    } catch {}
    return { ok: resp.ok, status: resp.status, json };
  }

  async function discoverMetadata(slug: McpOAuthProviderSlug, mcpUrl: string, signal?: AbortSignal) {
    const provider = OAUTH_PROVIDERS[slug];
    const parsedMcp = new URL(mcpUrl);
    let prmUrl: string | null = null;

    try {
      const probe = await fetchImpl(mcpUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "initialize",
          params: {
            protocolVersion: "2025-06-18",
            capabilities: {},
            clientInfo: { name: "donebot-oauth-discovery", version: "1.0.0" },
          },
        }),
        signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(12_000)]) : AbortSignal.timeout(12_000),
      });
      prmUrl = parseWwwAuthenticateResourceMetadata(probe.headers.get("www-authenticate"));
    } catch {}

    const prmCandidates = [
      ...(prmUrl ? [prmUrl] : []),
      `${parsedMcp.origin}/.well-known/oauth-protected-resource${parsedMcp.pathname}`,
      `${parsedMcp.origin}/.well-known/oauth-protected-resource`,
    ];

    let authServerOrigin = parsedMcp.origin;
    let resource: string | undefined;
    let prmScopes: string[] = [];

    for (const candidate of prmCandidates) {
      if (!isAllowedProviderUrl(candidate, provider.allowedHosts, allowLoopback)) continue;
      try {
        const res = await fetchJson(candidate, { method: "GET", headers: { Accept: "application/json" } }, signal);
        if (res.ok && res.json) {
          const servers = Array.isArray(res.json.authorization_servers) ? res.json.authorization_servers : [];
          if (typeof servers[0] === "string" && servers[0].trim()) {
            authServerOrigin = servers[0].trim().replace(/\/+$/u, "");
          }
          if (typeof res.json.resource === "string" && res.json.resource.trim()) {
            resource = res.json.resource.trim();
          }
          if (Array.isArray(res.json.scopes_supported)) {
            prmScopes = res.json.scopes_supported.filter((s): s is string => typeof s === "string" && s.trim().length > 0);
          }
          break;
        }
      } catch {}
    }

    if (!isAllowedProviderUrl(authServerOrigin, provider.allowedHosts, allowLoopback)) {
      throw new Error(`${provider.label} OAuth 授权服务器域名不在官方白名单内，已拒绝连接。`);
    }

    let asMeta: Record<string, unknown> | null = null;
    for (const candidate of [
      `${authServerOrigin}/.well-known/oauth-authorization-server`,
      `${authServerOrigin}/.well-known/openid-configuration`,
    ]) {
      try {
        const res = await fetchJson(candidate, { method: "GET", headers: { Accept: "application/json" } }, signal);
        if (res.ok && res.json && typeof res.json.authorization_endpoint === "string" && typeof res.json.token_endpoint === "string") {
          asMeta = res.json;
          break;
        }
      } catch {}
    }
    if (!asMeta) {
      throw new Error(`无法读取 ${provider.label} 官方 OAuth 元数据，请检查网络后重试。`);
    }

    const authorizationEndpoint = String(asMeta.authorization_endpoint || "").trim();
    const tokenEndpoint = String(asMeta.token_endpoint || "").trim();
    const registrationEndpoint = String(asMeta.registration_endpoint || "").trim();

    if (!isAllowedProviderUrl(authorizationEndpoint, provider.allowedHosts, allowLoopback)
      || !isAllowedProviderUrl(tokenEndpoint, provider.allowedHosts, allowLoopback)
      || (registrationEndpoint && !isAllowedProviderUrl(registrationEndpoint, provider.allowedHosts, allowLoopback))) {
      throw new Error(`${provider.label} OAuth 端点域名校验失败，已阻止非官方地址跳转。`);
    }

    const authMethods = Array.isArray(asMeta.token_endpoint_auth_methods_supported)
      ? asMeta.token_endpoint_auth_methods_supported.map((v) => String(v))
      : ["none"];
    const asScopes = Array.isArray(asMeta.scopes_supported)
      ? asMeta.scopes_supported.filter((s): s is string => typeof s === "string" && s.trim().length > 0)
      : [];
    const scope = (prmScopes.length > 0 ? prmScopes : asScopes).join(" ") || provider.defaultScope;

    return { authorizationEndpoint, tokenEndpoint, registrationEndpoint, authMethods, scope, resource };
  }

  async function completeCodeExchange(
    sess: OAuthSession,
    code: string,
    signal?: AbortSignal,
  ): Promise<McpOAuthManualExchangeResponse> {
    if (sess.status === "confirmed" && sess.tokenRef) {
      return {
        ok: true,
        tokenRef: sess.tokenRef,
        ...(sess.expiresInSeconds !== undefined ? { expiresInSeconds: sess.expiresInSeconds } : {}),
        ...(sess.hasRefreshToken !== undefined ? { hasRefreshToken: sess.hasRefreshToken } : {}),
        ...(sess.scope ? { scope: sess.scope } : {}),
      };
    }
    if (sess.exchanging) throw new Error("正在换取 OAuth 令牌，请稍候片刻。");
    sess.exchanging = true;
    try {
      const form = new URLSearchParams({
        grant_type: "authorization_code",
        code,
        redirect_uri: sess.redirectUri,
        client_id: sess.clientId,
        code_verifier: sess.codeVerifier,
      });
      if (sess.resource) form.set("resource", sess.resource);

      const headers: Record<string, string> = {
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
      };
      if (sess.clientSecret) {
        if (sess.tokenEndpointAuthMethod === "client_secret_basic") {
          headers.Authorization = `Basic ${Buffer.from(`${sess.clientId}:${sess.clientSecret}`, "utf8").toString("base64")}`;
        } else {
          form.set("client_secret", sess.clientSecret);
        }
      }

      const tokenRes = await fetchJson(sess.tokenEndpoint, { method: "POST", headers, body: form.toString() }, signal);
      const data = tokenRes.json ?? {};
      const accessToken = typeof data.access_token === "string" ? data.access_token.trim() : "";
      if (!tokenRes.ok || !accessToken) {
        throw new Error(`换取访问令牌失败：${String(data.error_description || data.error || `HTTP ${tokenRes.status}`)}`);
      }

      const refreshToken = typeof data.refresh_token === "string" ? data.refresh_token.trim() : "";
      const expiresInSec = Number(data.expires_in) > 0 ? Number(data.expires_in) : 3600;
      const grantedScope = typeof data.scope === "string" && data.scope.trim() ? data.scope.trim() : sess.scope;
      const ts = now();

      const bundlePayload = JSON.stringify({
        access_token: accessToken,
        refresh_token: refreshToken,
        expires_at: ts + expiresInSec * 1000,
        client_id: sess.clientId,
        ...(sess.clientSecret ? { client_secret: sess.clientSecret } : {}),
        token_endpoint: sess.tokenEndpoint,
        token_endpoint_auth_method: sess.tokenEndpointAuthMethod,
        mcp_url: sess.mcpUrl,
        scope: grantedScope,
        updated_at: ts,
      });

      const tokenRef = options.tokenStore.issue(sess.slug, bundlePayload);
      sess.status = "confirmed";
      sess.tokenRef = tokenRef;
      sess.expiresInSeconds = expiresInSec;
      sess.hasRefreshToken = Boolean(refreshToken);
      sess.scope = grantedScope;
      sess.error = undefined;
      closeServer(sess);

      return {
        ok: true,
        tokenRef,
        expiresInSeconds: expiresInSec,
        hasRefreshToken: Boolean(refreshToken),
        scope: grantedScope,
      };
    } catch (cause) {
      sess.status = "error";
      sess.error = cause instanceof Error ? cause.message : String(cause);
      throw cause;
    } finally {
      sess.exchanging = false;
    }
  }

  async function startOAuthSession(req: McpOAuthStartRequest, signal?: AbortSignal): Promise<McpOAuthStartResponse> {
    prune();
    const provider = OAUTH_PROVIDERS[req.slug];
    if (!provider) throw new Error(`不支持的 OAuth 授权服务：${req.slug}`);

    const mcpUrl = (req.mcpUrl || "").trim() || provider.defaultMcpUrl;
    if (!isAllowedProviderUrl(mcpUrl, provider.allowedHosts, allowLoopback)) {
      throw new Error(`MCP 服务地址不属于官方 ${provider.label} 域名，已拒绝启动授权。`);
    }

    const meta = await discoverMetadata(req.slug, mcpUrl, signal);
    if (!meta.registrationEndpoint) {
      throw new Error(`${provider.label} 授权服务器未公布动态客户端注册端点（registration_endpoint）。`);
    }

    const sessionId = randomUUID();
    const state = base64Url(randomBytes(24));
    const codeVerifier = base64Url(randomBytes(32));
    const codeChallenge = base64Url(createHash("sha256").update(codeVerifier, "utf8").digest());

    let sessionRef: OAuthSession | null = null;
    const callbackServer = createServer((httpReq, httpRes) => {
      const reqUrl = new URL(httpReq.url || "/", "http://127.0.0.1");
      if (reqUrl.pathname !== "/oauth/callback") {
        httpRes.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
        httpRes.end("Not Found");
        return;
      }
      const sess = sessionRef;
      if (!sess) {
        httpRes.writeHead(410, { "Content-Type": "text/html; charset=utf-8" });
        httpRes.end(callbackHtmlPage("授权会话已失效", "请返回 DoneBot 重新发起授权。", false));
        return;
      }

      const oauthErr = reqUrl.searchParams.get("error");
      if (oauthErr) {
        const desc = reqUrl.searchParams.get("error_description") || oauthErr;
        sess.status = "error";
        sess.error = `用户取消或授权服务器拒绝：${desc}`;
        closeServer(sess);
        httpRes.writeHead(400, { "Content-Type": "text/html; charset=utf-8" });
        httpRes.end(callbackHtmlPage("未完成授权", desc, false));
        return;
      }

      const code = (reqUrl.searchParams.get("code") || "").trim();
      const returnedState = (reqUrl.searchParams.get("state") || "").trim();
      if (!code || !returnedState || !safeEqual(returnedState, sess.state)) {
        sess.status = "error";
        sess.error = "回调 state 校验失败或缺少授权码，请重新发起授权。";
        closeServer(sess);
        httpRes.writeHead(400, { "Content-Type": "text/html; charset=utf-8" });
        httpRes.end(callbackHtmlPage("授权校验失败", "回调参数不完整或 state 不匹配，请返回 DoneBot 重试。", false));
        return;
      }

      void completeCodeExchange(sess, code)
        .then(() => {
          httpRes.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
          httpRes.end(
            callbackHtmlPage(
              `${provider.label} 授权成功`,
              "加密访问令牌已自动回传至 DoneBot，现在可以关闭此浏览器标签页并回到客户端点击下一步。",
              true,
            ),
          );
        })
        .catch((err) => {
          const msg = err instanceof Error ? err.message : String(err);
          httpRes.writeHead(500, { "Content-Type": "text/html; charset=utf-8" });
          httpRes.end(callbackHtmlPage("令牌换取失败", msg, false));
        });
    });

    await new Promise<void>((resolveListen, rejectListen) => {
      callbackServer.once("error", rejectListen);
      callbackServer.listen(0, "127.0.0.1", () => {
        callbackServer.off("error", rejectListen);
        resolveListen();
      });
    });

    const addr = callbackServer.address();
    if (!addr || typeof addr === "string") {
      try { callbackServer.close(); } catch {}
      throw new Error("无法启动本机 OAuth 回调监听端口。");
    }
    const redirectUri = `http://127.0.0.1:${addr.port}/oauth/callback`;
    const preferredAuthMethod = meta.authMethods.includes("none")
      ? "none"
      : (meta.authMethods.includes("client_secret_post") ? "client_secret_post" : (meta.authMethods[0] || "none"));

    let clientId = "";
    let clientSecret = "";
    let registeredAuthMethod = preferredAuthMethod;
    try {
      const regRes = await fetchJson(
        meta.registrationEndpoint,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({
            client_name: "DoneBot MCP Client",
            redirect_uris: [redirectUri],
            grant_types: ["authorization_code", "refresh_token"],
            response_types: ["code"],
            token_endpoint_auth_method: preferredAuthMethod,
          }),
        },
        signal,
      );
      if (!regRes.ok || !regRes.json || typeof regRes.json.client_id !== "string" || !regRes.json.client_id.trim()) {
        throw new Error(`动态注册 ${provider.label} OAuth 客户端失败：${String(regRes.json?.error_description || regRes.json?.error || `HTTP ${regRes.status}`)}`);
      }
      clientId = regRes.json.client_id.trim();
      clientSecret = typeof regRes.json.client_secret === "string" ? regRes.json.client_secret.trim() : "";
      if (typeof regRes.json.token_endpoint_auth_method === "string" && regRes.json.token_endpoint_auth_method.trim()) {
        registeredAuthMethod = regRes.json.token_endpoint_auth_method.trim();
      }
    } catch (err) {
      try { callbackServer.close(); } catch {}
      throw err;
    }

    const authUrlObj = new URL(meta.authorizationEndpoint);
    authUrlObj.searchParams.set("response_type", "code");
    authUrlObj.searchParams.set("client_id", clientId);
    authUrlObj.searchParams.set("redirect_uri", redirectUri);
    authUrlObj.searchParams.set("code_challenge", codeChallenge);
    authUrlObj.searchParams.set("code_challenge_method", "S256");
    authUrlObj.searchParams.set("state", state);
    if (meta.scope) authUrlObj.searchParams.set("scope", meta.scope);
    if (meta.resource) authUrlObj.searchParams.set("resource", meta.resource);

    const expiresAt = now() + OAUTH_SESSION_TTL_MS;
    const sess: OAuthSession = {
      id: sessionId,
      slug: req.slug,
      mcpUrl,
      ...(meta.resource ? { resource: meta.resource } : {}),
      state,
      codeVerifier,
      redirectUri,
      clientId,
      clientSecret,
      tokenEndpoint: meta.tokenEndpoint,
      tokenEndpointAuthMethod: registeredAuthMethod,
      scope: meta.scope,
      status: "waiting",
      expiresAt,
      exchanging: false,
      server: callbackServer,
    };
    sessionRef = sess;
    sessions.set(sessionId, sess);

    return { sessionId, authUrl: authUrlObj.toString(), redirectUri, mcpUrl, expiresAt };
  }

  function getOAuthStatus(sessionId: string): McpOAuthStatusResponse {
    prune();
    const sess = sessions.get(sessionId);
    if (!sess) return { status: "expired", error: "授权会话不存在或已过期，请重新发起一键授权。" };
    return {
      status: sess.status,
      ...(sess.tokenRef ? { tokenRef: sess.tokenRef } : {}),
      ...(sess.expiresInSeconds !== undefined ? { expiresInSeconds: sess.expiresInSeconds } : {}),
      ...(sess.hasRefreshToken !== undefined ? { hasRefreshToken: sess.hasRefreshToken } : {}),
      ...(sess.scope ? { scope: sess.scope } : {}),
      ...(sess.error ? { error: sess.error } : {}),
    };
  }

  async function exchangeOAuthManual(
    req: McpOAuthManualExchangeRequest,
    signal?: AbortSignal,
  ): Promise<McpOAuthManualExchangeResponse> {
    prune();
    const sess = sessions.get(req.sessionId);
    if (!sess || sess.status === "expired") {
      throw new Error("授权会话已过期，请重新点击「一键浏览器授权」。");
    }
    const raw = req.callbackUrlOrCode.trim();
    let code = "";
    if (/^https?:\/\//iu.test(raw) || raw.includes("code=")) {
      const normalized = /^https?:\/\//iu.test(raw) ? raw : `http://127.0.0.1/?${raw.replace(/^\?+/u, "")}`;
      const u = new URL(normalized);
      const errParam = u.searchParams.get("error");
      if (errParam) {
        throw new Error(`回调链接显示授权被拒绝：${u.searchParams.get("error_description") || errParam}`);
      }
      const st = (u.searchParams.get("state") || "").trim();
      if (st && !safeEqual(st, sess.state)) {
        throw new Error("回调链接中的 state 与当前会话不匹配，请确认粘贴的是本次授权跳转链接。");
      }
      code = (u.searchParams.get("code") || "").trim();
    } else {
      code = raw;
    }
    if (!code) throw new Error("未在粘贴内容中识别到有效的授权码 code。");
    return completeCodeExchange(sess, code, signal);
  }

  return {
    startOAuthSession,
    getOAuthStatus,
    exchangeOAuthManual,
    dispose() {
      for (const sess of sessions.values()) closeServer(sess);
      sessions.clear();
    },
  };
}
