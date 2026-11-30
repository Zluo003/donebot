import { randomBytes, randomUUID } from "node:crypto";
import type {
  MijiaQrStartResponse,
  MijiaQrStatusResponse,
  QianchuanAdvertiserSummary,
  QianchuanOAuthExchangeResponse,
} from "../../shared/donebot-mcp-market.ts";

const TOKEN_PREFIX = "dmcp_tok_";
const TOKEN_TTL_MS = 10 * 60_000;
const MAX_TOKENS = 64;
const QR_SESSION_TTL_MS = 240_000;
const MAX_QR_SESSIONS = 16;
const MAX_QR_IMAGE_BYTES = 512 * 1024;
const XIAOMI_JSON_PREFIX = "&&&START&&&";
const MIJIA_UA = "Android-7.1.1-1.0.0-ONEPLUS A3010-136-1234567890123456 APP/xiaomi.smarthome APPV/62830";

export function isEphemeralAuthTokenRef(value: string): boolean {
  return value.startsWith(TOKEN_PREFIX) && value.length > TOKEN_PREFIX.length + 8;
}

export type EphemeralTokenScope =
  | "mijia"
  | "qianchuan"
  | "libtv-studio"
  | "tapnow-studio";

interface StoredEphemeralToken {
  value: string;
  scope: EphemeralTokenScope;
  expiresAt: number;
}

export class EphemeralAuthTokenStore {
  private readonly tokens = new Map<string, StoredEphemeralToken>();
  private readonly now: () => number;

  constructor(now: () => number = () => Date.now()) {
    this.now = now;
  }

  private prune(): void {
    const ts = this.now();
    for (const [key, entry] of this.tokens.entries()) {
      if (entry.expiresAt <= ts) this.tokens.delete(key);
    }
    while (this.tokens.size > MAX_TOKENS) {
      const oldest = this.tokens.keys().next().value;
      if (!oldest) break;
      this.tokens.delete(oldest);
    }
  }

  issue(scope: EphemeralTokenScope, value: string): string {
    this.prune();
    const ref = `${TOKEN_PREFIX}${randomUUID().replaceAll("-", "")}`;
    this.tokens.set(ref, { value, scope, expiresAt: this.now() + TOKEN_TTL_MS });
    return ref;
  }

  peek(ref: string): string | null {
    this.prune();
    const entry = this.tokens.get(ref);
    if (!entry || entry.expiresAt <= this.now()) {
      this.tokens.delete(ref);
      return null;
    }
    return entry.value;
  }

  consume(ref: string): void {
    this.tokens.delete(ref);
  }

  resolveFields(fields: Record<string, string>): {
    ok: true;
    fields: Record<string, string>;
    refsUsed: string[];
  } | { ok: false; error: string } {
    const resolved: Record<string, string> = {};
    const refsUsed: string[] = [];
    for (const [key, raw] of Object.entries(fields)) {
      const trimmed = String(raw ?? "").trim();
      if (isEphemeralAuthTokenRef(trimmed)) {
        const secret = this.peek(trimmed);
        if (!secret) {
          return { ok: false, error: "临时授权凭据已过期或已使用，请重新完成扫码 / OAuth 授权后再试。" };
        }
        resolved[key] = secret;
        refsUsed.push(trimmed);
      } else {
        resolved[key] = raw;
      }
    }
    return { ok: true, fields: resolved, refsUsed };
  }
}

export function stripXiaomiPrefix(text: string): string {
  const trimmed = text.trim();
  return trimmed.startsWith(XIAOMI_JSON_PREFIX)
    ? trimmed.slice(XIAOMI_JSON_PREFIX.length).trim()
    : trimmed;
}

export function maskUserId(userId: string): string {
  const clean = userId.trim();
  if (clean.length <= 4) return "****";
  return `${clean.slice(0, 2)}****${clean.slice(-2)}`;
}

function randomDeviceId(): string {
  const alphabet = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const bytes = randomBytes(16);
  let out = "";
  for (const b of bytes) out += alphabet[b % alphabet.length];
  return out;
}

function isAllowedXiaomiUrl(rawUrl: string, allowLoopback = false): boolean {
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== "https:" && !(allowLoopback && u.protocol === "http:")) return false;
    const host = u.hostname.toLowerCase();
    if (allowLoopback && (host === "127.0.0.1" || host === "localhost" || host === "::1")) return true;
    return host === "mi.com"
      || host.endsWith(".mi.com")
      || host === "xiaomi.com"
      || host.endsWith(".xiaomi.com");
  } catch {
    return false;
  }
}

function extractSetCookieValue(headers: Headers, cookieName: string): string {
  const getSetCookie = (headers as Headers & { getSetCookie?: () => string[] }).getSetCookie;
  const list = typeof getSetCookie === "function"
    ? getSetCookie.call(headers)
    : (headers.get("set-cookie") ? [headers.get("set-cookie")!] : []);
  const prefix = `${cookieName}=`;
  for (const entry of list) {
    const parts = entry.split(/,(?=\s*[A-Za-z0-9_.-]+=)/);
    for (const part of parts) {
      const firstSeg = part.trim().split(";")[0]?.trim() ?? "";
      if (firstSeg.startsWith(prefix)) {
        const val = firstSeg.slice(prefix.length).trim();
        if (val) return val;
      }
    }
  }
  return "";
}

interface MijiaQrSession {
  id: string;
  deviceId: string;
  status: "waiting" | "confirmed" | "expired" | "error";
  expiresAt: number;
  userIdMasked?: string;
  tokenRef?: string;
  error?: string;
  abort: AbortController;
}

export interface McpMarketAuthOptions {
  fetchImpl?: typeof fetch;
  now?: () => number;
  xiaomiAccountBaseUrl?: string;
  oceanEngineBaseUrl?: string;
  allowLoopbackRedirects?: boolean;
}

export function extractQianchuanAuthCode(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      const fromQuery = parsed.searchParams.get("auth_code")?.trim();
      if (fromQuery) return fromQuery;
      if (parsed.hash) {
        const hashParams = new URLSearchParams(parsed.hash.replace(/^#/, ""));
        const fromHash = hashParams.get("auth_code")?.trim();
        if (fromHash) return fromHash;
      }
    } catch {}
  }
  const match = /(?:^|[?&#\s])auth_code=([^&#\s]+)/i.exec(trimmed);
  if (match?.[1]) {
    try { return decodeURIComponent(match[1].trim()); } catch { return match[1].trim(); }
  }
  return trimmed;
}

export function createMcpMarketAuthManager(options: McpMarketAuthOptions = {}) {
  const fetchImpl = options.fetchImpl ?? fetch;
  const now = options.now ?? (() => Date.now());
  const xiaomiAccountBase = (options.xiaomiAccountBaseUrl ?? "https://account.xiaomi.com").replace(/\/+$/, "");
  const oceanEngineBase = (options.oceanEngineBaseUrl ?? "https://api.oceanengine.com").replace(/\/+$/, "");
  const allowLoopback = Boolean(options.allowLoopbackRedirects || options.xiaomiAccountBaseUrl);

  const tokenStore = new EphemeralAuthTokenStore(now);
  const qrSessions = new Map<string, MijiaQrSession>();

  const pruneQrSessions = () => {
    const ts = now();
    for (const [id, sess] of qrSessions.entries()) {
      if (sess.expiresAt + 120_000 <= ts) {
        sess.abort.abort();
        qrSessions.delete(id);
      } else if (sess.status === "waiting" && sess.expiresAt <= ts) {
        sess.status = "expired";
        sess.abort.abort();
      }
    }
    while (qrSessions.size > MAX_QR_SESSIONS) {
      const oldest = qrSessions.keys().next().value;
      if (!oldest) break;
      qrSessions.get(oldest)?.abort.abort();
      qrSessions.delete(oldest);
    }
  };

  async function pollMijiaLongPolling(sess: MijiaQrSession, lpUrl: string): Promise<void> {
    if (!isAllowedXiaomiUrl(lpUrl, allowLoopback)) {
      sess.status = "error";
      sess.error = "小米返回的轮询地址域名异常，已拒绝连接。";
      return;
    }
    try {
      const remaining = Math.max(5_000, sess.expiresAt - now());
      const resp = await fetchImpl(lpUrl, {
        method: "GET",
        headers: {
          "User-Agent": MIJIA_UA,
          Accept: "application/json, text/plain, */*",
        },
        signal: AbortSignal.any([sess.abort.signal, AbortSignal.timeout(remaining)]),
      });
      if (sess.abort.signal.aborted) return;
      if (!resp.ok) {
        if (resp.status === 408 || resp.status === 504) {
          sess.status = "expired";
          return;
        }
        sess.status = "error";
        sess.error = `小米扫码轮询失败（HTTP ${resp.status}），请刷新二维码重试。`;
        return;
      }
      const raw = stripXiaomiPrefix(await resp.text());
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      const code = Number(parsed.code ?? -1);
      if (code !== 0) {
        if (code === 70016 || /timeout|expired/i.test(String(parsed.desc ?? parsed.description ?? ""))) {
          sess.status = "expired";
          return;
        }
        sess.status = "error";
        sess.error = `米家扫码未完成（${String(parsed.desc ?? parsed.description ?? `code ${code}`)}），请刷新二维码重试。`;
        return;
      }

      const userId = String(parsed.userId ?? "").trim();
      const cUserId = String(parsed.cUserId ?? "").trim();
      const passToken = String(parsed.passToken ?? "").trim();
      const ssecurity = String(parsed.ssecurity ?? "").trim();
      const location = String(parsed.location ?? "").trim();
      if (!userId || !passToken || !ssecurity || !location) {
        sess.status = "error";
        sess.error = "米家扫码返回字段不完整，请重新扫码重试。";
        return;
      }
      if (!isAllowedXiaomiUrl(location, allowLoopback)) {
        sess.status = "error";
        sess.error = "米家回调鉴权地址域名异常，已中止授权。";
        return;
      }

      const stsResp = await fetchImpl(location, {
        method: "GET",
        headers: { "User-Agent": MIJIA_UA },
        redirect: "manual",
        signal: AbortSignal.any([sess.abort.signal, AbortSignal.timeout(15_000)]),
      });
      const serviceToken = extractSetCookieValue(stsResp.headers, "serviceToken");
      if (!serviceToken) {
        sess.status = "error";
        sess.error = "未能从小米鉴权服务换取 serviceToken，请刷新二维码重新扫码。";
        return;
      }

      const authBundle = JSON.stringify({
        userId,
        ...(cUserId ? { cUserId } : {}),
        passToken,
        ssecurity,
        serviceToken,
        deviceId: sess.deviceId,
        updatedAt: now(),
      });
      sess.userIdMasked = maskUserId(userId);
      sess.tokenRef = tokenStore.issue("mijia", authBundle);
      sess.status = "confirmed";
    } catch (err) {
      if (sess.abort.signal.aborted) {
        if (sess.status === "waiting" && now() >= sess.expiresAt) sess.status = "expired";
        return;
      }
      const msg = err instanceof Error ? err.message : String(err);
      if (/timeout|aborted/i.test(msg)) {
        sess.status = "expired";
      } else {
        sess.status = "error";
        sess.error = "等待米家扫码超时或网络中断，请刷新二维码重试。";
      }
    }
  }

  async function startMijiaQrSession(signal?: AbortSignal): Promise<MijiaQrStartResponse> {
    pruneQrSessions();
    const deviceId = randomDeviceId();
    const params = new URLSearchParams({
      _group: "DEFAULT",
      _qrsize: "240",
      qs: "?sid=xiaomiio&_json=true",
      bizDeviceType: "",
      callback: "https://sts.api.io.mi.com/sts",
      _hasLogo: "false",
      theme: "",
      sid: "xiaomiio",
      needTheme: "false",
      showActiveX: "false",
      serviceParam: JSON.stringify({ checkSafePhone: false, checkSafeAddress: false, lsrp_score: 0.0 }),
      _locale: "zh_CN",
      _sign: "2&V1_passport&BUcblfwZ4tX84axhVUaw8t6yi2E=",
      _dc: String(now()),
    });

    const url = `${xiaomiAccountBase}/longPolling/loginUrl?${params.toString()}`;
    const timeoutSig = AbortSignal.timeout(15_000);
    const reqSignal = signal ? AbortSignal.any([signal, timeoutSig]) : timeoutSig;
    const resp = await fetchImpl(url, {
      method: "GET",
      headers: {
        "User-Agent": MIJIA_UA,
        Accept: "application/json, text/plain, */*",
      },
      signal: reqSignal,
    });
    if (!resp.ok) {
      throw new Error(`无法获取米家登录二维码（HTTP ${resp.status}），请检查网络后重试。`);
    }
    const raw = stripXiaomiPrefix(await resp.text());
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      throw new Error("小米登录接口返回格式异常，暂时无法生成二维码。");
    }
    if (Number(parsed.code ?? -1) !== 0) {
      throw new Error(`获取米家二维码失败：${String(parsed.desc ?? parsed.description ?? parsed.code ?? "未知错误")}`);
    }

    const loginUrl = String(parsed.loginUrl ?? "").trim();
    const qrUrl = String(parsed.qr ?? "").trim();
    const lpUrl = String(parsed.lp ?? "").trim();
    const timeoutSec = Math.min(300, Math.max(60, Number(parsed.timeout ?? 240) || 240));
    if (!loginUrl || !lpUrl) {
      throw new Error("小米登录接口缺少二维码或长轮询地址，请稍后重试。");
    }

    let qrDataUrl: string | undefined;
    if (qrUrl && isAllowedXiaomiUrl(qrUrl, allowLoopback)) {
      try {
        const imgResp = await fetchImpl(qrUrl, {
          method: "GET",
          headers: { "User-Agent": MIJIA_UA },
          signal: AbortSignal.timeout(10_000),
        });
        if (imgResp.ok) {
          const buf = Buffer.from(await imgResp.arrayBuffer());
          if (buf.byteLength > 0 && buf.byteLength <= MAX_QR_IMAGE_BYTES) {
            const ctype = (imgResp.headers.get("content-type") || "image/png").split(";")[0]!.trim().toLowerCase();
            const safeMime = ["image/png", "image/jpeg", "image/webp", "image/gif"].includes(ctype) ? ctype : "image/png";
            qrDataUrl = `data:${safeMime};base64,${buf.toString("base64")}`;
          }
        }
      } catch {}
    }

    const sessionId = randomUUID();
    const expiresAt = now() + Math.min(QR_SESSION_TTL_MS, timeoutSec * 1000);
    const sess: MijiaQrSession = {
      id: sessionId,
      deviceId,
      status: "waiting",
      expiresAt,
      abort: new AbortController(),
    };
    qrSessions.set(sessionId, sess);
    void pollMijiaLongPolling(sess, lpUrl);

    return {
      sessionId,
      ...(qrDataUrl ? { qrDataUrl } : {}),
      loginUrl,
      expiresAt,
    };
  }

  function getMijiaQrStatus(sessionId: string): MijiaQrStatusResponse {
    pruneQrSessions();
    const sess = qrSessions.get(sessionId);
    if (!sess) {
      return { status: "expired", error: "扫码会话不存在或已过期，请重新生成二维码。" };
    }
    if (sess.status === "waiting" && now() >= sess.expiresAt) {
      sess.status = "expired";
      sess.abort.abort();
    }
    return {
      status: sess.status,
      ...(sess.userIdMasked ? { userIdMasked: sess.userIdMasked } : {}),
      ...(sess.tokenRef ? { tokenRef: sess.tokenRef } : {}),
      ...(sess.error ? { error: sess.error } : {}),
    };
  }

  async function exchangeQianchuanOAuth(
    input: { appId: string; appSecret: string; authCodeOrUrl: string },
    signal?: AbortSignal,
  ): Promise<QianchuanOAuthExchangeResponse> {
    const appId = input.appId.trim();
    const appSecret = input.appSecret.trim();
    const authCode = extractQianchuanAuthCode(input.authCodeOrUrl);
    if (!appId) throw new Error("请先填写巨量开放平台 App ID。");
    if (!appSecret) throw new Error("请先填写巨量开放平台 App Secret。");
    if (!authCode) throw new Error("请粘贴巨量千川授权跳转后的完整链接或 auth_code。");

    const numericAppId = /^\d+$/.test(appId) ? Number(appId) : appId;
    const timeoutSig = AbortSignal.timeout(20_000);
    const reqSignal = signal ? AbortSignal.any([signal, timeoutSig]) : timeoutSig;

    const tokenResp = await fetchImpl(`${oceanEngineBase}/open_api/oauth2/access_token/`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        app_id: numericAppId,
        secret: appSecret,
        auth_code: authCode,
      }),
      signal: reqSignal,
    });
    if (!tokenResp.ok) {
      throw new Error(`巨量千川 OAuth 换取 Token 失败（HTTP ${tokenResp.status}）。`);
    }
    const tokenJson = (await tokenResp.json()) as {
      code?: number;
      message?: string;
      data?: {
        access_token?: string;
        expires_in?: number;
        refresh_token?: string;
        refresh_token_expires_in?: number;
        advertiser_ids?: Array<string | number>;
      };
    };
    const data = tokenJson.data;
    const accessToken = data?.access_token ?? "";
    const refreshToken = data?.refresh_token ?? "";
    if (tokenJson.code !== 0 || !accessToken || !refreshToken) {
      const detail = tokenJson.message || `code ${tokenJson.code ?? "unknown"}`;
      throw new Error(`巨量千川换取 Token 失败：${detail}（请确认 auth_code 未过期且未被重复使用，App ID 与 Secret 匹配）。`);
    }

    const ts = now();
    const accessExpiresIn = Number(data?.expires_in ?? 86_400) || 86_400;
    const refreshExpiresIn = Number(data?.refresh_token_expires_in ?? 2_592_000) || 2_592_000;

    let advertisers: QianchuanAdvertiserSummary[] = Array.isArray(data?.advertiser_ids)
      ? data.advertiser_ids.map((id) => ({ advertiser_id: String(id) }))
      : [];

    try {
      const qs = new URLSearchParams({
        app_id: appId,
        secret: appSecret,
        access_token: accessToken,
      });
      const advResp = await fetchImpl(`${oceanEngineBase}/open_api/oauth2/advertiser/get/?${qs.toString()}`, {
        method: "GET",
        signal: AbortSignal.timeout(10_000),
      });
      if (advResp.ok) {
        const advJson = (await advResp.json()) as {
          code?: number;
          data?: { list?: Array<{ advertiser_id?: string | number; advertiser_name?: string; advertiser_role?: number; is_valid?: boolean }> };
        };
        if (advJson.code === 0 && Array.isArray(advJson.data?.list) && advJson.data.list.length > 0) {
          advertisers = advJson.data.list
            .filter((a) => a.advertiser_id !== undefined && a.advertiser_id !== null)
            .map((a) => ({
              advertiser_id: String(a.advertiser_id),
              ...(a.advertiser_name ? { advertiser_name: String(a.advertiser_name) } : {}),
              ...(typeof a.advertiser_role === "number" ? { advertiser_role: a.advertiser_role } : {}),
              ...(typeof a.is_valid === "boolean" ? { is_valid: a.is_valid } : {}),
            }));
        }
      }
    } catch {}

    const bundlePayload = JSON.stringify({
      access_token: accessToken,
      access_token_expires_at: ts + accessExpiresIn * 1000,
      refresh_token: refreshToken,
      refresh_token_expires_at: ts + refreshExpiresIn * 1000,
      updated_at: ts,
    });
    const tokenRef = tokenStore.issue("qianchuan", bundlePayload);

    return {
      ok: true,
      tokenRef,
      advertisers,
      accessTokenExpiresInSeconds: accessExpiresIn,
      refreshTokenExpiresInDays: Math.max(1, Math.round(refreshExpiresIn / 86_400)),
    };
  }

  return {
    tokenStore,
    startMijiaQrSession,
    getMijiaQrStatus,
    exchangeQianchuanOAuth,
    dispose() {
      for (const sess of qrSessions.values()) sess.abort.abort();
      qrSessions.clear();
    },
  };
}

export type McpMarketAuthManager = ReturnType<typeof createMcpMarketAuthManager>;
