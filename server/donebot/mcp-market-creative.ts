import { execFile, spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, statSync } from "node:fs";
import { createConnection } from "node:net";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { z } from "zod";
import type {
  BlenderInstallAddonResponse,
  CreativeLocalSlug,
  DreaminaLoginStartRequest,
  DreaminaLoginStartResponse,
  DreaminaLoginStatusResponse,
  LocalCreativeDetectResponse,
} from "../../shared/donebot-mcp-market.ts";
import { writeFileAtomic } from "../atomic.ts";
import type { EphemeralAuthTokenStore } from "./mcp-market-auth.ts";
import {
  DONEBOT_BLENDER_ADDON_FILENAME,
  DONEBOT_BLENDER_ADDON_SOURCE,
} from "./mcp-market-blender-addon.ts";
import { createMcpOAuthManager } from "./mcp-market-oauth.ts";

const execFileAsync = promisify(execFile);

const DREAMINA_SESSION_TTL_MS = 3 * 60_000;
const MAX_SESSIONS = 16;
const SAFE_PROFILE = /^[A-Za-z0-9._-]{1,64}$/;
const SAFE_REGION = /^[a-z]{2,16}$/;

interface DreaminaLoginSession {
  id: string;
  status: "waiting" | "confirmed" | "expired" | "error";
  expiresAt: number;
  accountSummary?: string;
  error?: string;
  abort: AbortController;
}

export interface CreativeMcpManagerOptions {
  dataDir: string;
  tokenStore: EphemeralAuthTokenStore;
  fetchImpl?: typeof fetch;
  now?: () => number;
  allowLoopback?: boolean;
  homeDir?: string;
  platform?: NodeJS.Platform;
  env?: NodeJS.ProcessEnv;
}

export function createCreativeMcpManager(options: CreativeMcpManagerOptions) {
  const now = options.now ?? (() => Date.now());
  const home = options.homeDir ?? homedir();
  const platform = options.platform ?? process.platform;
  const env = options.env ?? process.env;

  const oauth = createMcpOAuthManager({
    tokenStore: options.tokenStore,
    fetchImpl: options.fetchImpl,
    now,
    allowLoopback: options.allowLoopback,
  });
  const dreaminaSessions = new Map<string, DreaminaLoginSession>();

  const pruneDreamina = () => {
    const ts = now();
    for (const [id, sess] of dreaminaSessions.entries()) {
      if (sess.expiresAt <= ts) {
        if (sess.status === "waiting") {
          sess.status = "expired";
          sess.error = "即梦登录等待已超时，请重新点击启动登录。";
        }
        sess.abort.abort();
        if (ts - sess.expiresAt > 60_000) dreaminaSessions.delete(id);
      }
    }
    while (dreaminaSessions.size > MAX_SESSIONS) {
      const oldest = dreaminaSessions.keys().next().value;
      if (!oldest) break;
      dreaminaSessions.get(oldest)?.abort.abort();
      dreaminaSessions.delete(oldest);
    }
  };

  function resolveDreaminaCliPath(customPath?: string): string | null {
    const clean = (customPath || "").trim();
    if (clean) {
      try {
        if (existsSync(clean) && statSync(clean).isFile()) return clean;
      } catch {}
      return null;
    }
    const exe = platform === "win32" ? "dreamina-canvas.exe" : "dreamina-canvas";
    const candidates = platform === "win32"
      ? [
          env.LOCALAPPDATA ? join(env.LOCALAPPDATA, "dreamina-canvas", exe) : "",
          join(home, ".local", "bin", exe),
          join(home, "AppData", "Local", "Programs", "dreamina-canvas", exe),
        ]
      : [
          join(home, ".local", "bin", exe),
          `/opt/homebrew/bin/${exe}`,
          `/usr/local/bin/${exe}`,
        ];
    for (const c of candidates) {
      if (!c) continue;
      try {
        if (existsSync(c) && statSync(c).isFile()) return c;
      } catch {}
    }
    const sep = platform === "win32" ? ";" : ":";
    for (const dir of (env.PATH || "").split(sep)) {
      if (!dir.trim()) continue;
      const full = join(dir.trim(), exe);
      try {
        if (existsSync(full) && statSync(full).isFile()) return full;
      } catch {}
    }
    return null;
  }

  async function runDreaminaJson(cliPath: string, args: string[], timeoutMs = 15_000): Promise<Record<string, unknown> | null> {
    try {
      const { stdout } = await execFileAsync(cliPath, [...args, "--format", "json", "--non-interactive"], {
        timeout: timeoutMs,
        maxBuffer: 2 * 1024 * 1024,
        windowsHide: true,
      });
      const parsed = JSON.parse(stdout.trim());
      return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : null;
    } catch (err) {
      const stdout = (err as { stdout?: string })?.stdout;
      if (typeof stdout === "string" && stdout.trim().startsWith("{")) {
        try { return JSON.parse(stdout.trim()) as Record<string, unknown>; } catch {}
      }
      return null;
    }
  }

  function sanitizeProfileRegion(profile?: string, region?: string) {
    const p = (profile || "default").trim() || "default";
    const r = (region || "cn").trim() || "cn";
    if (!SAFE_PROFILE.test(p)) throw new Error("Profile 名称仅支持字母、数字、点、横杠与下划线。");
    if (!SAFE_REGION.test(r)) throw new Error("区域代码格式无效（如 cn）。");
    return { profile: p, region: r };
  }

  async function detectDreaminaCli(opts?: { cliPath?: string; profile?: string; region?: string }): Promise<LocalCreativeDetectResponse> {
    const cliPath = resolveDreaminaCliPath(opts?.cliPath);
    if (!cliPath) {
      return {
        slug: "dreamina-canvas",
        platform,
        available: false,
        loggedIn: false,
        summary: "未在本机检测到即梦官方 dreamina-canvas CLI",
        detail: "请先安装官方 dreamina-canvas CLI 至 ~/.local/bin/dreamina-canvas 或系统 PATH，或在下方手动指定路径。",
      };
    }

    let version = "";
    try {
      const { stdout } = await execFileAsync(cliPath, ["--version"], { timeout: 6_000, windowsHide: true });
      version = stdout.split(/\r?\n/u)[0]?.trim() || "";
    } catch {}

    const { profile, region } = sanitizeProfileRegion(opts?.profile, opts?.region);
    const statusRes = await runDreaminaJson(cliPath, ["auth", "status", "--profile", profile, "--region", region], 10_000);
    const statusData = (statusRes?.data ?? {}) as Record<string, unknown>;
    const loggedIn = Boolean(statusRes?.ok && statusData.loggedIn);
    let accountSummary = "";
    if (loggedIn) {
      const accRes = await runDreaminaJson(cliPath, ["auth", "account", "--profile", profile, "--region", region], 10_000);
      const accData = (accRes?.data ?? {}) as Record<string, unknown>;
      const nick = String(accData.nickname || accData.name || accData.displayName || accData.userName || "").trim();
      const uid = String(accData.uid || accData.userId || accData.accountId || "").trim();
      accountSummary = nick || (uid ? `UID ${uid.slice(0, 4)}****` : `profile=${profile}`);
    }

    return {
      slug: "dreamina-canvas",
      platform,
      available: true,
      path: cliPath,
      ...(version ? { version } : {}),
      loggedIn,
      ...(accountSummary ? { accountSummary } : {}),
      summary: loggedIn
        ? `已检测到即梦官方 CLI 并处于已登录状态${accountSummary ? `（${accountSummary}）` : ""}`
        : `已检测到即梦官方 CLI（profile: ${profile} 尚未登录）`,
      detail: loggedIn
        ? "可直接点击下方「下一步：连通测试」挂载即梦画布工具。"
        : "点击「启动即梦官方登录」在浏览器扫码或登录授权即可，登录态仅保存在官方 CLI 本地隔离目录。",
    };
  }

  async function startDreaminaLogin(req: DreaminaLoginStartRequest = {}): Promise<DreaminaLoginStartResponse> {
    pruneDreamina();
    const cliPath = resolveDreaminaCliPath(req.cliPath);
    if (!cliPath) throw new Error("未找到即梦官方 dreamina-canvas CLI，请先安装或填写正确路径。");

    const { profile, region } = sanitizeProfileRegion(req.profile, req.region);
    const args = ["auth", "login", "--profile", profile, "--region", region];
    if (req.force) args.push("--force");

    const loginRes = await runDreaminaJson(cliPath, args, 20_000);
    if (!loginRes || !loginRes.ok) {
      const errObj = (loginRes?.error ?? {}) as Record<string, unknown>;
      throw new Error(`启动即梦官方登录失败：${String(errObj.message || "CLI 返回异常")}`);
    }
    const data = (loginRes.data ?? {}) as Record<string, unknown>;
    const stateObj = (data.state ?? {}) as Record<string, unknown>;
    const challenge = (data.challenge ?? {}) as Record<string, unknown>;

    const sessionId = randomUUID();
    const expiresAt = now() + DREAMINA_SESSION_TTL_MS;
    if (stateObj.loggedIn && !req.force) {
      return { sessionId, alreadyLoggedIn: true, accountSummary: `profile=${profile}`, expiresAt };
    }

    const loginUrl = String(challenge.verificationUriComplete || challenge.verificationUri || "").trim();
    const deviceCode = String(challenge.deviceCode || "").trim();
    const userCode = String(challenge.userCode || "").trim();
    if (!loginUrl) throw new Error("即梦 CLI 未返回有效的浏览器授权链接，请尝试升级 dreamina-canvas。");

    const abort = new AbortController();
    const sess: DreaminaLoginSession = { id: sessionId, status: "waiting", expiresAt, abort };
    dreaminaSessions.set(sessionId, sess);

    const waitArgs = ["auth", "wait", "--profile", profile, "--region", region, "--timeout", "3m", "--format", "json", "--non-interactive"];
    if (deviceCode) waitArgs.push("--device-code", deviceCode);

    const child = spawn(cliPath, waitArgs, { stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
    let stdout = "";
    let stderr = "";
    child.stdout?.on("data", (chunk: Buffer) => { stdout += chunk.toString("utf8"); });
    child.stderr?.on("data", (chunk: Buffer) => { stderr += chunk.toString("utf8"); });
    abort.signal.addEventListener("abort", () => { try { child.kill("SIGTERM"); } catch {} }, { once: true });

    child.on("close", (code) => {
      if (sess.status !== "waiting") return;
      if (code === 0) {
        sess.status = "confirmed";
        sess.accountSummary = `profile=${profile}`;
        return;
      }
      try {
        const parsed = JSON.parse(stdout.trim()) as { ok?: boolean; error?: { message?: string } };
        if (parsed.ok) {
          sess.status = "confirmed";
          sess.accountSummary = `profile=${profile}`;
          return;
        }
        sess.status = "error";
        sess.error = parsed.error?.message || stderr.trim() || `登录等待退出（code ${code}）`;
      } catch {
        sess.status = "error";
        sess.error = stderr.trim() || "即梦登录未完成或已超时，请重新尝试。";
      }
    });
    child.on("error", (err) => {
      if (sess.status !== "waiting") return;
      sess.status = "error";
      sess.error = err.message;
    });

    return { sessionId, loginUrl, ...(userCode ? { userCode } : {}), expiresAt };
  }

  function getDreaminaLoginStatus(sessionId: string): DreaminaLoginStatusResponse {
    pruneDreamina();
    const sess = dreaminaSessions.get(sessionId);
    if (!sess) return { status: "expired", error: "登录会话已过期，请重新点击启动登录。" };
    return {
      status: sess.status,
      ...(sess.accountSummary ? { accountSummary: sess.accountSummary } : {}),
      ...(sess.error ? { error: sess.error } : {}),
    };
  }

  function blenderConfigBaseDir(): string {
    if (platform === "darwin") return join(home, "Library", "Application Support", "Blender");
    if (platform === "win32") return join(env.APPDATA || join(home, "AppData", "Roaming"), "Blender Foundation", "Blender");
    return join(home, ".config", "blender");
  }

  function listBlenderVersionDirs() {
    const base = blenderConfigBaseDir();
    if (!existsSync(base)) return [];
    const results: Array<{ version: string; addonDir: string; addonPath: string; compatAddonPath: string }> = [];
    try {
      for (const entry of readdirSync(base)) {
        if (!/^\d+\.\d+/u.test(entry)) continue;
        const dir = join(base, entry);
        try { if (!statSync(dir).isDirectory()) continue; } catch { continue; }
        const addonDir = join(dir, "scripts", "addons");
        results.push({
          version: entry,
          addonDir,
          addonPath: join(addonDir, DONEBOT_BLENDER_ADDON_FILENAME),
          compatAddonPath: join(addonDir, "blender_mcp.py"),
        });
      }
    } catch {}
    results.sort((a, b) => b.version.localeCompare(a.version, undefined, { numeric: true }));
    return results;
  }

  async function probeTcpPort(host: string, port: number): Promise<boolean> {
    return new Promise((resolveProbe) => {
      const sock = createConnection({ host, port });
      const done = (ok: boolean) => { try { sock.destroy(); } catch {} resolveProbe(ok); };
      sock.setTimeout(800);
      sock.once("connect", () => done(true));
      sock.once("timeout", () => done(false));
      sock.once("error", () => done(false));
    });
  }

  async function detectBlender(opts?: { host?: string; port?: number }): Promise<LocalCreativeDetectResponse> {
    const host = (opts?.host || "127.0.0.1").trim() || "127.0.0.1";
    const port = Number(opts?.port) > 0 && Number(opts?.port) <= 65535 ? Number(opts?.port) : 9876;
    const versions = listBlenderVersionDirs();
    const hasDoneBotAddon = versions.some((v) => existsSync(v.addonPath));
    const hasCompatAddon = versions.some((v) => existsSync(v.compatAddonPath));
    const addonInstalled = hasDoneBotAddon || hasCompatAddon;
    const portOpen = (host === "127.0.0.1" || host === "localhost") ? await probeTcpPort(host, port) : false;
    const appExists = platform === "darwin" ? existsSync("/Applications/Blender.app") : versions.length > 0;
    const addonLabel = hasDoneBotAddon ? "DoneBot Blender MCP 插件" : "兼容的 blender_mcp 插件";

    return {
      slug: "blender-3d",
      platform,
      available: portOpen || addonInstalled || versions.length > 0 || appExists,
      portOpen,
      addonInstalled,
      detectedVersions: versions.map((v) => v.version),
      ...(versions[0] ? { path: versions[0].addonDir, version: versions[0].version } : {}),
      summary: portOpen
        ? `Blender MCP 服务正在 ${host}:${port} 运行，可直接连通测试`
        : addonInstalled
          ? `已检测到本机 Blender ${versions.map((v) => v.version).join(", ")}（已装 ${addonLabel}），端口 ${port} 尚未启动`
          : versions.length > 0
            ? `已检测到本机 Blender ${versions.map((v) => v.version).join(", ")}，可一键安装插件`
            : "暂未检测到已初始化的 Blender 配置目录（可一键导出插件文件手工安装）",
      detail: portOpen
        ? "直接点击下方「下一步：连通测试」读取当前 3D 场景信息。"
        : hasCompatAddon && !hasDoneBotAddon
          ? "你已安装社区 blender_mcp.py，直接在 Blender 3D 视图 N 面板点击 Connect / Start Server 即可直接兼容连通；也可点击上方按钮额外安装 DoneBot 轻量插件。"
          : "安装后在 Blender「编辑 → 偏好设置 → 插件」勾选 DoneBot Blender MCP，并在 3D 视图 N 面板点击启动服务。",
    };
  }

  function installBlenderAddon(): BlenderInstallAddonResponse {
    const versions = listBlenderVersionDirs();
    const installedPaths: string[] = [];
    for (const v of versions) {
      mkdirSync(v.addonDir, { recursive: true });
      writeFileAtomic(v.addonPath, DONEBOT_BLENDER_ADDON_SOURCE);
      installedPaths.push(v.addonPath);
    }
    const fallbackDir = join(resolve(options.dataDir), "donebot", "blender-addon");
    const fallbackPath = join(fallbackDir, DONEBOT_BLENDER_ADDON_FILENAME);
    mkdirSync(fallbackDir, { recursive: true });
    writeFileAtomic(fallbackPath, DONEBOT_BLENDER_ADDON_SOURCE);

    return {
      ok: true,
      installedPaths,
      fallbackPath,
      detectedVersions: versions.map((v) => v.version),
      addonFilename: DONEBOT_BLENDER_ADDON_FILENAME,
      note: installedPaths.length > 0
        ? `已将插件写入 Blender ${versions.map((v) => v.version).join(" / ")} 插件目录。请重启或刷新 Blender → 偏好设置 → 插件，勾选「DoneBot Blender MCP」，然后在 3D 视图按 N 键启动服务。`
        : `未找到现有 Blender 版本目录，已将插件导出到 ${fallbackPath}。请在 Blender「编辑 → 偏好设置 → 插件 → 从磁盘安装」选择该文件。`,
    };
  }

  function detectDaVinciResolve(customPath?: string): LocalCreativeDetectResponse {
    const candidates: string[] = [];
    if (customPath?.trim()) candidates.push(customPath.trim());
    if (platform === "darwin") {
      candidates.push("/Applications/DaVinci Resolve/DaVinci Resolve.app/Contents/Applications/ResolveMCP");
    } else if (platform === "win32") {
      candidates.push(
        "C:\\Program Files\\Blackmagic Design\\DaVinci Resolve\\ResolveMCP.exe",
        join(env.PROGRAMFILES || "C:\\Program Files", "Blackmagic Design", "DaVinci Resolve", "ResolveMCP.exe"),
      );
    } else {
      candidates.push("/opt/resolve/bin/ResolveMCP", "/opt/resolve/ResolveMCP");
    }
    for (const p of candidates) {
      try {
        if (existsSync(p) && statSync(p).isFile()) {
          return {
            slug: "davinci-resolve",
            platform,
            available: true,
            path: p,
            summary: "已检测到 DaVinci Resolve Studio 21.1+ 官方原生 ResolveMCP",
            detail: "底层已默认禁止高危系统权限工具 run_script_unsafe，仅暴露沙盒 run_script 及全部官方调色/剪辑/LUT 工具。",
          };
        }
      } catch {}
    }

    const appPresent = platform === "darwin"
      ? existsSync("/Applications/DaVinci Resolve/DaVinci Resolve.app")
      : (platform === "win32" && existsSync("C:\\Program Files\\Blackmagic Design\\DaVinci Resolve\\Resolve.exe"));

    return {
      slug: "davinci-resolve",
      platform,
      available: false,
      summary: appPresent
        ? "检测到 DaVinci Resolve，但未找到官方 ResolveMCP（可能为免费版或低于 21.1）"
        : "未在默认路径检测到 DaVinci Resolve Studio 21.1+",
      detail: "官方原生 ResolveMCP 仅内置于付费版 DaVinci Resolve Studio 21.1+；如安装在自定义磁盘，请在下方填写完整路径。",
    };
  }

  function detectJianyingDraft(customRoot?: string, edition?: string): LocalCreativeDetectResponse {
    const ed = (edition || "auto").trim().toLowerCase();
    const candidates: Array<{ label: string; path: string }> = [];
    if (customRoot?.trim()) candidates.push({ label: "自定义草稿目录", path: customRoot.trim() });

    const jyList = platform === "darwin"
      ? [
          { label: "剪映专业版", path: join(home, "Movies", "JianyingPro", "User Data", "Projects", "com.lveditor.draft") },
          { label: "剪映专业版（沙盒）", path: join(home, "Library", "Containers", "com.lemon.lvpro", "Data", "Movies", "JianyingPro", "User Data", "Projects", "com.lveditor.draft") },
        ]
      : [
          { label: "剪映专业版", path: join(env.LOCALAPPDATA || join(home, "AppData", "Local"), "JianyingPro", "User Data", "Projects", "com.lveditor.draft") },
        ];
    const ccList = platform === "darwin"
      ? [{ label: "CapCut", path: join(home, "Movies", "CapCut", "User Data", "Projects", "com.lveditor.draft") }]
      : [{ label: "CapCut", path: join(env.LOCALAPPDATA || join(home, "AppData", "Local"), "CapCut", "User Data", "Projects", "com.lveditor.draft") }];

    candidates.push(...(ed === "capcut" ? [...ccList, ...jyList] : [...jyList, ...ccList]));
    for (const c of candidates) {
      try {
        if (existsSync(c.path) && statSync(c.path).isDirectory()) {
          const count = readdirSync(c.path).filter((name) => !name.startsWith(".")).length;
          return {
            slug: "jianying-draft",
            platform,
            available: true,
            path: c.path,
            summary: `已自动定位本机 ${c.label} 草稿目录（现有 ${count} 个条目）`,
            detail: "零 Python 依赖即可自动组装视频/配音/BGM/SRT 字幕草稿，打开剪映刷新草稿箱即可直接预览导出。",
            extra: { draftCount: count },
          };
        }
      } catch {}
    }

    return {
      slug: "jianying-draft",
      platform,
      available: false,
      summary: "暂未探测到本机剪映专业版 / CapCut 草稿目录",
      detail: "请先安装并打开一次剪映专业版以初始化草稿箱，或在下方手动填写草稿根目录路径。",
    };
  }

  async function detectLocalCreative(
    slug: CreativeLocalSlug,
    query: { cliPath?: string; profile?: string; region?: string; resolvePath?: string; draftRoot?: string; edition?: string; host?: string; port?: number } = {},
  ): Promise<LocalCreativeDetectResponse> {
    switch (slug) {
      case "dreamina-canvas":
        return detectDreaminaCli({ cliPath: query.cliPath, profile: query.profile, region: query.region });
      case "davinci-resolve":
        return detectDaVinciResolve(query.resolvePath);
      case "jianying-draft":
        return detectJianyingDraft(query.draftRoot, query.edition);
      case "blender-3d":
        return detectBlender({ host: query.host, port: query.port });
    }
  }

  return {
    startOAuthSession: oauth.startOAuthSession,
    getOAuthStatus: oauth.getOAuthStatus,
    exchangeOAuthManual: oauth.exchangeOAuthManual,
    detectLocalCreative,
    startDreaminaLogin,
    getDreaminaLoginStatus,
    installBlenderAddon,
    dispose() {
      oauth.dispose();
      for (const sess of dreaminaSessions.values()) sess.abort.abort();
      dreaminaSessions.clear();
    },
  };
}

export type CreativeMcpManager = ReturnType<typeof createCreativeMcpManager>;

const oauthStartSchema = z.object({
  slug: z.enum(["libtv-studio", "tapnow-studio"]),
  mcpUrl: z.string().trim().max(512).optional(),
}).strict();

const oauthExchangeSchema = z.object({
  sessionId: z.string().trim().min(1).max(128),
  callbackUrlOrCode: z.string().trim().min(1).max(4096),
}).strict();

const dreaminaLoginStartSchema = z.object({
  profile: z.string().trim().max(64).optional(),
  region: z.string().trim().max(16).optional(),
  cliPath: z.string().trim().max(512).optional(),
  force: z.boolean().optional(),
}).strict();

const CREATIVE_LOCAL_SLUGS = new Set<CreativeLocalSlug>([
  "dreamina-canvas",
  "jianying-draft",
  "davinci-resolve",
  "blender-3d",
]);

export async function handleCreativeMcpMarketRoute(
  manager: CreativeMcpManager,
  ctx: {
    method: string;
    reqPath: string;
    url: URL;
    signal: AbortSignal;
    readBody: (maxBytes: number) => Promise<unknown>;
    sendJson: (status: number, body: unknown) => void;
  },
): Promise<boolean> {
  const { method, reqPath, url, signal, readBody, sendJson } = ctx;
  const isCreativeRoute =
    reqPath === "/api/donebot/mcp-market/auth/oauth/start"
    || reqPath === "/api/donebot/mcp-market/auth/oauth/status"
    || reqPath === "/api/donebot/mcp-market/auth/oauth/exchange"
    || reqPath === "/api/donebot/mcp-market/setup/creative/detect"
    || reqPath === "/api/donebot/mcp-market/auth/dreamina/login/start"
    || reqPath === "/api/donebot/mcp-market/auth/dreamina/login/status"
    || reqPath === "/api/donebot/mcp-market/setup/blender/install-addon";
  if (!isCreativeRoute) return false;

  try {
    if (method === "POST" && reqPath === "/api/donebot/mcp-market/auth/oauth/start") {
      const parsed = oauthStartSchema.safeParse(await readBody(16 * 1024));
      if (!parsed.success) { sendJson(400, { error: "发起 OAuth 2.1 授权参数无效。" }); return true; }
      sendJson(200, await manager.startOAuthSession(parsed.data, signal));
      return true;
    }

    if (method === "GET" && reqPath === "/api/donebot/mcp-market/auth/oauth/status") {
      const sessionId = (url.searchParams.get("sessionId") ?? "").trim();
      if (!sessionId) { sendJson(400, { error: "缺少授权会话标识 sessionId。" }); return true; }
      sendJson(200, manager.getOAuthStatus(sessionId));
      return true;
    }

    if (method === "POST" && reqPath === "/api/donebot/mcp-market/auth/oauth/exchange") {
      const parsed = oauthExchangeSchema.safeParse(await readBody(32 * 1024));
      if (!parsed.success) { sendJson(400, { error: "手动换取 OAuth 凭据参数无效。" }); return true; }
      sendJson(200, await manager.exchangeOAuthManual(parsed.data, signal));
      return true;
    }

    if (method === "GET" && reqPath === "/api/donebot/mcp-market/setup/creative/detect") {
      const slug = (url.searchParams.get("slug") ?? "").trim() as CreativeLocalSlug;
      if (!CREATIVE_LOCAL_SLUGS.has(slug)) { sendJson(400, { error: "不支持的本地创意工具标识。" }); return true; }
      const portRaw = url.searchParams.get("port");
      const result = await manager.detectLocalCreative(slug, {
        cliPath: url.searchParams.get("cliPath") ?? undefined,
        profile: url.searchParams.get("profile") ?? undefined,
        region: url.searchParams.get("region") ?? undefined,
        resolvePath: url.searchParams.get("resolvePath") ?? undefined,
        draftRoot: url.searchParams.get("draftRoot") ?? undefined,
        edition: url.searchParams.get("edition") ?? undefined,
        host: url.searchParams.get("host") ?? undefined,
        ...(portRaw ? { port: Number(portRaw) } : {}),
      });
      sendJson(200, result);
      return true;
    }

    if (method === "POST" && reqPath === "/api/donebot/mcp-market/auth/dreamina/login/start") {
      const parsed = dreaminaLoginStartSchema.safeParse((await readBody(16 * 1024)) ?? {});
      if (!parsed.success) { sendJson(400, { error: "即梦登录参数无效。" }); return true; }
      sendJson(200, await manager.startDreaminaLogin(parsed.data));
      return true;
    }

    if (method === "GET" && reqPath === "/api/donebot/mcp-market/auth/dreamina/login/status") {
      const sessionId = (url.searchParams.get("sessionId") ?? "").trim();
      if (!sessionId) { sendJson(400, { error: "缺少即梦登录会话标识 sessionId。" }); return true; }
      sendJson(200, manager.getDreaminaLoginStatus(sessionId));
      return true;
    }

    if (method === "POST" && reqPath === "/api/donebot/mcp-market/setup/blender/install-addon") {
      sendJson(200, manager.installBlenderAddon());
      return true;
    }

    return false;
  } catch (err) {
    sendJson(400, { error: err instanceof Error ? err.message : "创意工具授权或探测失败，请重试。" });
    return true;
  }
}
