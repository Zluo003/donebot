import { execFile, spawn } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import {
  chmodSync,
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { homedir, tmpdir } from "node:os";
import { delimiter, dirname, isAbsolute, join, relative, resolve } from "node:path";
import { promisify } from "node:util";
import { z } from "zod";
import type {
  DouyinCliDetectResponse,
  DouyinCliInstallResponse,
  DouyinLogoutRequest,
  DouyinQrCompleteRequest,
  DouyinQrCompleteResponse,
  DouyinQrStartRequest,
  DouyinQrStartResponse,
} from "../../shared/donebot-mcp-market.ts";

const execFileAsync = promisify(execFile);

export const DOUYIN_OFFICIAL_VERSION_URL = "https://open.douyin.com/api/douyin/v1/cli/version/";
export const DOUYIN_OFFICIAL_RELEASE_BASE = "https://lf-aihub.douyinpic.com/obj/developer/douyin-open-cli";
export const DOUYIN_OFFICIAL_NOTICE_URL =
  "https://lf3-cdn-tos.draftstatic.com/obj/ies-hotsoon-draft/microapp/86028a46-aa98-44d8-96eb-7b6add11cbe9.html";
const PINNED_FALLBACK_VERSION = "1.0.6";
const MAX_ARCHIVE_BYTES = 64 * 1024 * 1024;
const MAX_QR_PNG_BYTES = 512 * 1024;
const SAFE_PROFILE = /^[A-Za-z0-9._-]{1,64}$/u;
const SAFE_VERSION = /^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)(?:-[0-9A-Za-z.-]+)?$/u;
const ALLOWED_QR_HOSTS = new Set(["api.amemv.com", "open.douyin.com", "douyin.com", "www.douyin.com"]);

const qrStartSchema = z.object({
  profile: z.string().trim().max(64).optional(),
  cliPath: z.string().trim().max(512).optional(),
  force: z.boolean().optional(),
}).strict();

const qrCompleteSchema = z.object({
  profile: z.string().trim().max(64).optional(),
  cliPath: z.string().trim().max(512).optional(),
}).strict();

const installSchema = z.object({
  force: z.boolean().optional(),
}).strict();

export interface DouyinMcpManagerOptions {
  dataDir: string;
  fetchImpl?: typeof fetch;
  homeDir?: string;
  platform?: NodeJS.Platform;
  arch?: string;
  env?: NodeJS.ProcessEnv;
  versionUrl?: string;
  releaseBaseUrl?: string;
  allowInsecureUrls?: boolean;
}

export interface DouyinMcpRouteContext {
  method: string;
  reqPath: string;
  url: URL;
  signal: AbortSignal;
  readBody: (maxBytes: number) => Promise<unknown>;
  sendJson: (status: number, body: unknown) => void;
}

export interface DouyinMcpManager {
  detect(opts?: { profile?: string; cliPath?: string }): Promise<DouyinCliDetectResponse>;
  install(opts?: { force?: boolean; signal?: AbortSignal }): Promise<DouyinCliInstallResponse>;
  startQr(req?: DouyinQrStartRequest, signal?: AbortSignal): Promise<DouyinQrStartResponse>;
  completeQr(req?: DouyinQrCompleteRequest, signal?: AbortSignal): Promise<DouyinQrCompleteResponse>;
  logout(req?: DouyinLogoutRequest, signal?: AbortSignal): Promise<{ ok: boolean }>;
}

function isFile(p: string): boolean {
  try {
    return Boolean(p) && existsSync(p) && statSync(p).isFile();
  } catch {
    return false;
  }
}

function isDir(p: string): boolean {
  try {
    return Boolean(p) && existsSync(p) && statSync(p).isDirectory();
  } catch {
    return false;
  }
}

function isPngBuffer(buf: Buffer): boolean {
  return buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
}

function parseChecksumForFile(manifestText: string, filename: string): string {
  const matches: string[] = [];
  for (const rawLine of manifestText.split(/\r?\n/u)) {
    const line = rawLine.trim();
    if (!line) continue;
    const m = /^([0-9a-fA-F]{64})\s+\*?(.+)$/u.exec(line);
    if (m?.[1] && m[2]?.trim() === filename) matches.push(m[1].toLowerCase());
  }
  if (matches.length !== 1) {
    throw new Error(`SHA256SUMS 清单中未找到唯一的校验条目：${filename}`);
  }
  return matches[0]!;
}

function assertSafeArchiveEntry(entry: string, expectedExe: string): "binary" | "skill" | "dir" | "ref" {
  const clean = entry.replace(/^\.\//u, "").replace(/\\/gu, "/");
  if (!clean || clean.startsWith("/") || clean.split("/").includes("..")) {
    throw new Error(`归档包含非法路径：${entry}`);
  }
  if (clean === expectedExe) return "binary";
  if (clean === "skills/douyin-open-cli/SKILL.md") return "skill";
  if (clean === "skills/" || clean === "skills/douyin-open-cli/" || clean === "skills/douyin-open-cli/references/") {
    return "dir";
  }
  if (/^skills\/douyin-open-cli\/references\/(?:[a-z0-9][a-z0-9-]*\/)+$/u.test(clean)) return "dir";
  if (/^skills\/douyin-open-cli\/references\/(?:[a-z0-9][a-z0-9-]*\/)*[a-z0-9][a-z0-9-]*\.md$/u.test(clean)) {
    return "ref";
  }
  throw new Error(`归档包含未预期的文件条目：${entry}`);
}

function safeVerificationUrl(raw: unknown): string | undefined {
  if (typeof raw !== "string" || !raw.trim()) return undefined;
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== "https:") return undefined;
    const host = parsed.hostname.toLowerCase();
    if (ALLOWED_QR_HOSTS.has(host) || host.endsWith(".douyin.com")) return parsed.toString();
  } catch {}
  return undefined;
}

function maskOpenId(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const s = raw.trim();
  if (!s) return undefined;
  if (s.length <= 8) return `${s.slice(0, 2)}****`;
  return `${s.slice(0, 4)}****${s.slice(-4)}`;
}

function extractNickname(res: Record<string, unknown> | null): string | undefined {
  if (!res) return undefined;
  const data = (res.data && typeof res.data === "object" ? res.data : {}) as Record<string, unknown>;
  const user = (data.user && typeof data.user === "object" ? data.user : {}) as Record<string, unknown>;
  const userInfo = (data.UserInfo && typeof data.UserInfo === "object" ? data.UserInfo : {}) as Record<string, unknown>;
  const nested = (data.data && typeof data.data === "object" ? data.data : {}) as Record<string, unknown>;
  for (const cand of [data.nickname, data.Nickname, user.nickname, userInfo.Nickname, nested.nickname, res.nickname]) {
    if (typeof cand === "string" && cand.trim()) return cand.trim();
  }
  return undefined;
}

function parseJsonStdout(stdout: string): Record<string, unknown> | null {
  const trimmed = stdout.trim();
  if (!trimmed) return null;
  try {
    const parsed = JSON.parse(trimmed);
    return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : null;
  } catch {
    const idx = trimmed.lastIndexOf("\n{");
    if (idx >= 0) {
      try {
        const parsed = JSON.parse(trimmed.slice(idx + 1));
        return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : null;
      } catch {}
    }
  }
  return null;
}

export function createDouyinMcpManager(options: DouyinMcpManagerOptions): DouyinMcpManager {
  const fetchFn = options.fetchImpl ?? fetch;
  const home = options.homeDir ?? homedir();
  const platform = options.platform ?? process.platform;
  const arch = options.arch ?? process.arch;
  const env = options.env ?? process.env;
  const versionUrl = options.versionUrl ?? DOUYIN_OFFICIAL_VERSION_URL;
  const releaseBase = (options.releaseBaseUrl ?? DOUYIN_OFFICIAL_RELEASE_BASE).replace(/\/+$/u, "");
  const allowInsecure = Boolean(options.allowInsecureUrls);

  const donebotRoot = resolve(join(options.dataDir, "donebot"));
  const managedRoot = join(donebotRoot, "douyin-cli");
  const managedBinDir = join(managedRoot, "bin");
  const managedSkillsDir = join(managedRoot, "skills");
  const authBaseDir = join(donebotRoot, "douyin-auth");
  const exe = platform === "win32" ? "douyin-open-cli.exe" : "douyin-open-cli";
  const qrSupported = !(platform === "linux" && arch === "arm64");

  let inflightInstall: Promise<DouyinCliInstallResponse> | null = null;
  const completeLocks = new Map<string, Promise<unknown>>();

  function sanitizeProfile(raw?: string): string {
    const clean = (raw || "default").trim() || "default";
    if (!SAFE_PROFILE.test(clean) || clean === "." || clean === ".." || clean.includes("..")) {
      throw new Error("Profile 名称仅支持字母、数字、点、横杠与下划线（最长 64 字符）。");
    }
    return clean;
  }

  function resolveAuthDir(profile: string): string | null {
    if (profile === "system") return null;
    const target = resolve(join(authBaseDir, profile));
    const rel = relative(resolve(authBaseDir), target);
    if (!rel || rel.startsWith("..") || isAbsolute(rel)) {
      throw new Error("非法的抖音凭据隔离目录路径，已阻止目录穿越。");
    }
    mkdirSync(target, { recursive: true, mode: 0o700 });
    return target;
  }

  function resolveBinary(customPath?: string): { path: string; managed: boolean } | null {
    const clean = (customPath || "").trim();
    if (clean) return isFile(clean) ? { path: clean, managed: false } : null;
    const managedExe = join(managedBinDir, exe);
    if (isFile(managedExe)) return { path: managedExe, managed: true };
    const candidates = platform === "win32"
      ? [
          join(env.LOCALAPPDATA || join(home, "AppData", "Local"), "douyin-open-cli", "bin", exe),
          join(home, ".local", "bin", exe),
        ]
      : [
          join(home, ".local", "bin", exe),
          "/opt/homebrew/bin/douyin-open-cli",
          "/usr/local/bin/douyin-open-cli",
        ];
    for (const dir of (env.PATH || "").split(delimiter)) {
      if (dir.trim()) candidates.push(join(dir.trim(), exe));
    }
    for (const c of candidates) {
      if (isFile(c)) return { path: c, managed: false };
    }
    return null;
  }

  function resolveSkillDir(binPath?: string): string | undefined {
    const managed = join(managedSkillsDir, "douyin-open-cli");
    if (isDir(managed)) return managed;
    if (binPath) {
      const sibling = resolve(dirname(binPath), "..", "skills", "douyin-open-cli");
      if (isDir(sibling)) return sibling;
    }
    const userSkill = join(home, ".agents", "skills", "douyin-open-cli");
    if (isDir(userSkill)) return userSkill;
    return undefined;
  }

  async function fetchBounded(url: string, maxBytes: number, timeoutMs: number, signal?: AbortSignal): Promise<Buffer> {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" && !(allowInsecure && parsed.protocol === "http:")) {
      throw new Error("官方发行包地址必须使用 HTTPS。");
    }
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), timeoutMs);
    const onAbort = () => ac.abort();
    signal?.addEventListener("abort", onAbort, { once: true });
    try {
      const res = await fetchFn(url, { signal: ac.signal, redirect: "follow" });
      if (!res.ok) throw new Error(`下载失败（HTTP ${res.status}）：${parsed.pathname}`);
      const cl = Number(res.headers.get("content-length") || "0");
      if (Number.isFinite(cl) && cl > maxBytes) {
        throw new Error(`下载文件体积超过安全上限（${Math.round(maxBytes / 1024 / 1024)} MiB）。`);
      }
      const reader = res.body?.getReader();
      if (!reader) return Buffer.from(await res.arrayBuffer());
      const chunks: Buffer[] = [];
      let total = 0;
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > maxBytes) {
          await reader.cancel().catch(() => {});
          throw new Error(`下载文件体积超过安全上限（${Math.round(maxBytes / 1024 / 1024)} MiB）。`);
        }
        chunks.push(Buffer.from(value));
      }
      return Buffer.concat(chunks, total);
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
    }
  }

  async function runCli(
    binPath: string,
    args: string[],
    profile: string,
    timeoutMs = 18_000,
    signal?: AbortSignal,
  ): Promise<{ code: number | null; stdout: string; stderr: string; json: Record<string, unknown> | null }> {
    const authDir = resolveAuthDir(profile);
    const childEnv: NodeJS.ProcessEnv = { ...env };
    if (!childEnv.METRICS_LOG_LEVEL) childEnv.METRICS_LOG_LEVEL = "none";
    if (authDir) childEnv.DOUYIN_OPEN_CLI_AUTH_DIR = authDir;
    else delete childEnv.DOUYIN_OPEN_CLI_AUTH_DIR;

    const isJs = /\.(?:m?js|cjs)$/iu.test(binPath);
    const cmd = isJs ? process.execPath : binPath;
    const spawnArgs = isJs ? [binPath, ...args] : args;

    return new Promise((resolvePromise, rejectPromise) => {
      const child = spawn(cmd, spawnArgs, {
        env: childEnv,
        stdio: ["ignore", "pipe", "pipe"],
        windowsHide: true,
      });
      let stdout = "";
      let stderr = "";
      let settled = false;
      const done = (fn: () => void) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        signal?.removeEventListener("abort", onAbort);
        fn();
      };
      const onAbort = () => {
        try { child.kill("SIGTERM"); } catch {}
        done(() => rejectPromise(new Error("操作已取消。")));
      };
      signal?.addEventListener("abort", onAbort, { once: true });
      const timer = setTimeout(() => {
        try { child.kill("SIGTERM"); } catch {}
        done(() => rejectPromise(new Error(`douyin-open-cli 执行超时（>${Math.round(timeoutMs / 1000)}s）。`)));
      }, timeoutMs);

      child.stdout?.on("data", (d: Buffer) => {
        if (stdout.length < 2 * 1024 * 1024) stdout += d.toString("utf8");
      });
      child.stderr?.on("data", (d: Buffer) => {
        if (stderr.length < 256 * 1024) stderr += d.toString("utf8");
      });
      child.once("error", (err) => {
        done(() => rejectPromise(new Error(`启动 douyin-open-cli 失败：${err.message}`)));
      });
      child.once("close", (code) => {
        done(() => resolvePromise({ code, stdout, stderr, json: parseJsonStdout(stdout) }));
      });
    });
  }

  async function readVersion(binPath: string, profile: string): Promise<string | undefined> {
    try {
      const res = await runCli(binPath, ["--version"], profile, 6_000);
      const first = res.stdout.split(/\r?\n/u)[0]?.trim() || "";
      return first || undefined;
    } catch {
      return undefined;
    }
  }

  async function fetchNickname(binPath: string, profile: string, signal?: AbortSignal): Promise<string | undefined> {
    try {
      const res = await runCli(binPath, ["user", "profile", "--output", "json"], profile, 12_000, signal);
      return extractNickname(res.json);
    } catch {
      return undefined;
    }
  }

  async function doInstall(signal?: AbortSignal): Promise<DouyinCliInstallResponse> {
    const osName = platform === "darwin" ? "darwin" : platform === "linux" ? "linux" : platform === "win32" ? "windows" : null;
    const archName = arch === "arm64" ? "arm64" : arch === "x64" ? "amd64" : null;
    if (!osName || !archName) {
      throw new Error(`当前系统平台（${platform}/${arch}）暂不支持自动安装官方 douyin-open-cli。`);
    }
    const ext = osName === "windows" ? "zip" : "tar.gz";

    let version = PINNED_FALLBACK_VERSION;
    try {
      const vBuf = await fetchBounded(versionUrl, 4096, 8_000, signal);
      const vJson = JSON.parse(vBuf.toString("utf8")) as { data?: { latest_version?: unknown } };
      const cand = String(vJson?.data?.latest_version || "").trim();
      if (SAFE_VERSION.test(cand)) version = cand;
    } catch {
      // Fall back to pinned official 1.0.6
    }

    const archiveName = `douyin-open-cli-${version}-${osName}-${archName}.${ext}`;
    const sumsBuf = await fetchBounded(`${releaseBase}/SHA256SUMS-${version}`, 64 * 1024, 30_000, signal);
    const expectedSha = parseChecksumForFile(sumsBuf.toString("utf8"), archiveName);
    const archiveBuf = await fetchBounded(`${releaseBase}/${archiveName}`, MAX_ARCHIVE_BYTES, 120_000, signal);
    const actualSha = createHash("sha256").update(archiveBuf).digest("hex");
    if (actualSha !== expectedSha) {
      throw new Error("官方 douyin-open-cli 归档 SHA-256 校验失败，已拒绝安装。");
    }

    const stage = mkdtempSync(join(tmpdir(), "donebot-douyin-install-"));
    try {
      const archivePath = join(stage, archiveName);
      const extractDir = join(stage, "extract");
      mkdirSync(extractDir, { recursive: true, mode: 0o700 });
      writeFileSync(archivePath, archiveBuf, { mode: 0o600 });

      const tarBin = platform === "win32" ? "tar.exe" : "tar";
      const listArgs = ext === "tar.gz" ? ["-tzf", archivePath] : ["-tf", archivePath];
      const { stdout: listOut } = await execFileAsync(tarBin, listArgs, { maxBuffer: 2 * 1024 * 1024, windowsHide: true });
      const seen = new Set<string>();
      let binCount = 0;
      let skillCount = 0;
      for (const raw of listOut.split(/\r?\n/u)) {
        const entry = raw.trim();
        if (!entry) continue;
        if (seen.has(entry)) throw new Error(`归档存在重复条目：${entry}`);
        seen.add(entry);
        const kind = assertSafeArchiveEntry(entry, exe);
        if (kind === "binary") binCount++;
        if (kind === "skill") skillCount++;
      }
      if (binCount !== 1 || skillCount !== 1) {
        throw new Error("官方归档缺少 douyin-open-cli 可执行文件或 SKILL.md。");
      }

      if (ext === "tar.gz") {
        const { stdout: verboseOut } = await execFileAsync(tarBin, ["-tvzf", archivePath], { maxBuffer: 2 * 1024 * 1024, windowsHide: true });
        for (const line of verboseOut.split(/\r?\n/u)) {
          if (!line.trim()) continue;
          const typeChar = line[0];
          if (typeChar !== "-" && typeChar !== "d") {
            throw new Error("官方归档包含不允许的符号链接或特殊文件，已拒绝解压。");
          }
        }
        await execFileAsync(tarBin, ["-xzf", archivePath, "-C", extractDir], { windowsHide: true });
      } else {
        await execFileAsync(tarBin, ["-xf", archivePath, "-C", extractDir], { windowsHide: true });
      }

      const srcBin = join(extractDir, exe);
      const srcSkill = join(extractDir, "skills", "douyin-open-cli");
      if (!lstatSync(srcBin).isFile() || !lstatSync(join(srcSkill, "SKILL.md")).isFile()) {
        throw new Error("解压后的二进制或 SKILL.md 不是有效普通文件。");
      }

      mkdirSync(managedBinDir, { recursive: true, mode: 0o700 });
      mkdirSync(managedSkillsDir, { recursive: true, mode: 0o700 });

      const destBin = join(managedBinDir, exe);
      const tmpBin = join(managedBinDir, `.${exe}.${randomUUID()}.tmp`);
      cpSync(srcBin, tmpBin);
      if (platform !== "win32") chmodSync(tmpBin, 0o755);
      renameSync(tmpBin, destBin);

      const destSkill = join(managedSkillsDir, "douyin-open-cli");
      const tmpSkill = join(managedSkillsDir, `.douyin-open-cli.${randomUUID()}.tmp`);
      cpSync(srcSkill, tmpSkill, { recursive: true });
      writeFileSync(join(tmpSkill, ".douyin-open-cli-managed"), `donebot-${version}\n`, { mode: 0o600 });
      rmSync(destSkill, { recursive: true, force: true });
      renameSync(tmpSkill, destSkill);

      writeFileSync(
        join(managedBinDir, ".douyin-open-cli-install"),
        `${releaseBase}\n${managedSkillsDir}\n`,
        { mode: 0o600 },
      );

      return {
        ok: true,
        version,
        binaryPath: destBin,
        skillDir: destSkill,
        summary: `已通过 SHA-256 校验并安装官方 douyin-open-cli v${version}`,
      };
    } finally {
      rmSync(stage, { recursive: true, force: true });
    }
  }

  async function install(opts?: { force?: boolean; signal?: AbortSignal }): Promise<DouyinCliInstallResponse> {
    if (!opts?.force) {
      const managedExe = join(managedBinDir, exe);
      const managedSkill = join(managedSkillsDir, "douyin-open-cli");
      if (isFile(managedExe) && isFile(join(managedSkill, "SKILL.md"))) {
        const ver = (await readVersion(managedExe, "default")) || PINNED_FALLBACK_VERSION;
        return {
          ok: true,
          version: ver,
          binaryPath: managedExe,
          skillDir: managedSkill,
          summary: `官方 douyin-open-cli 已就绪（${ver}）`,
        };
      }
    }
    if (!inflightInstall) {
      inflightInstall = doInstall(opts?.signal).finally(() => {
        inflightInstall = null;
      });
    }
    return inflightInstall;
  }

  async function ensureBinary(cliPath?: string, signal?: AbortSignal): Promise<string> {
    const clean = (cliPath || "").trim();
    if (clean) {
      if (!isFile(clean)) throw new Error(`未找到指定的 douyin-open-cli 可执行文件：${clean}`);
      return clean;
    }
    const found = resolveBinary();
    if (found) return found.path;
    const installed = await install({ force: false, signal });
    return installed.binaryPath;
  }

  function withProfileLock<T>(profile: string, fn: () => Promise<T>): Promise<T> {
    const prev = completeLocks.get(profile) ?? Promise.resolve();
    const run = prev.then(fn, fn);
    const cleanup = run.then(() => {
      if (completeLocks.get(profile) === cleanup) completeLocks.delete(profile);
    }, () => {
      if (completeLocks.get(profile) === cleanup) completeLocks.delete(profile);
    });
    completeLocks.set(profile, cleanup);
    return run;
  }

  async function detect(opts?: { profile?: string; cliPath?: string }): Promise<DouyinCliDetectResponse> {
    const profile = sanitizeProfile(opts?.profile);
    const found = resolveBinary(opts?.cliPath);
    if (!found) {
      return {
        available: false,
        managed: false,
        platform,
        arch,
        qrSupported,
        profile,
        loggedIn: false,
        summary: opts?.cliPath?.trim()
          ? "未找到指定路径的 douyin-open-cli 可执行文件"
          : "尚未安装抖音官方 douyin-open-cli（点击下方按钮可一键下载并校验）",
        detail: "点击「一键安装官方 CLI」或直接点击「生成抖音登录二维码」即可自动从官方源下载安装。",
      };
    }

    const version = await readVersion(found.path, profile);
    const skillDir = resolveSkillDir(found.path);
    const statusOut = await runCli(found.path, ["auth", "status", "--output", "json"], profile, 12_000).catch(() => null);
    const rawJson = statusOut?.json;
    const data = (rawJson?.data && typeof rawJson.data === "object" ? rawJson.data : rawJson ?? {}) as Record<string, unknown>;
    const loggedIn =
      data.logged_in === true ||
      data.loggedIn === true ||
      data.authenticated === true ||
      (typeof data.credential_status === "string" && data.credential_status.toLowerCase() === "valid");
    const tokenExpired = data.token_expired === true;
    const reauth = data.reauthorization_required === true;
    const expiresAt = typeof data.expires_at === "string" || typeof data.expires_at === "number"
      ? data.expires_at
      : undefined;
    const openIdMasked = maskOpenId(data.open_id);
    const nickname = loggedIn ? await fetchNickname(found.path, profile) : undefined;

    return {
      available: true,
      managed: found.managed,
      platform,
      arch,
      qrSupported,
      path: found.path,
      ...(version ? { version } : {}),
      ...(skillDir ? { skillDir } : {}),
      profile,
      loggedIn,
      ...(nickname ? { accountNickname: nickname } : {}),
      ...(openIdMasked ? { openIdMasked } : {}),
      ...(expiresAt !== undefined ? { expiresAt } : {}),
      ...(tokenExpired ? { tokenExpired } : {}),
      ...(reauth ? { reauthorizationRequired: reauth } : {}),
      summary: loggedIn
        ? `已授权抖音账号${nickname ? `「${nickname}」` : ""}（Profile: ${profile}）`
        : !qrSupported
          ? "已检测到 douyin-open-cli，但当前 Linux arm64 环境暂不支持发起扫码"
          : `已就绪 douyin-open-cli（Profile: ${profile} 尚未扫码登录）`,
      detail: loggedIn
        ? "可直接点击下方「下一步：连通测试」挂载抖音官方工具；单次扫码授权有效期约 1 天，过期可随时重扫。"
        : !qrSupported
          ? "官方 PC 设备采集 SDK 暂不支持 Linux arm64 扫码发码；请在 macOS、Windows 或 Linux amd64 节点使用。"
          : "点击「生成抖音登录二维码」，使用手机抖音 App 扫一扫确认登录即可。",
    };
  }

  async function startQr(req: DouyinQrStartRequest = {}, signal?: AbortSignal): Promise<DouyinQrStartResponse> {
    if (!qrSupported) {
      throw new Error("当前 Linux arm64 环境暂不支持抖音官方 PC 设备 SDK 扫码发码，请改用 macOS、Windows 或 Linux amd64。");
    }
    const profile = sanitizeProfile(req.profile);
    const binPath = await ensureBinary(req.cliPath, signal);
    const args = ["auth", "login", "--begin", "--output", "json"];
    if (req.force) args.push("--force");
    const out = await runCli(binPath, args, profile, 30_000, signal);
    const json = out.json;
    if (!json || json.ok === false) {
      const errObj = (json?.error && typeof json.error === "object" ? json.error : {}) as Record<string, unknown>;
      throw new Error(String(errObj.message || out.stderr.trim() || "发起抖音扫码登录失败，请稍后重试。"));
    }
    const data = (json.data && typeof json.data === "object" ? json.data : {}) as Record<string, unknown>;
    const status = String(data.status || "").toLowerCase();
    if (status === "success" || data.logged_in === true) {
      const nickname = await fetchNickname(binPath, profile, signal);
      return {
        status: "already_logged_in",
        profile,
        ...(nickname ? { accountNickname: nickname } : {}),
        noticeUrl: DOUYIN_OFFICIAL_NOTICE_URL,
      };
    }

    let qrDataUrl: string | undefined;
    const qrPath = typeof data.qr_image_path === "string" ? data.qr_image_path.trim() : "";
    if (qrPath) {
      try {
        const ls = lstatSync(qrPath);
        if (ls.isFile() && !ls.isSymbolicLink() && ls.size > 0 && ls.size <= MAX_QR_PNG_BYTES) {
          const buf = readFileSync(qrPath);
          if (isPngBuffer(buf)) {
            qrDataUrl = `data:image/png;base64,${buf.toString("base64")}`;
          }
        }
      } catch {}
    }

    const verificationUrl = safeVerificationUrl(data.verification_url);
    if (!qrDataUrl && !verificationUrl) {
      throw new Error("douyin-open-cli 未返回可展示的二维码图片或官方授权链接。");
    }
    const retryRaw = Number(data.retry_after_seconds);
    const retryAfterSeconds = Number.isFinite(retryRaw) && retryRaw >= 1 && retryRaw <= 30 ? Math.round(retryRaw) : 3;
    const expiresAt = typeof data.expires_at === "string" || typeof data.expires_at === "number"
      ? data.expires_at
      : undefined;

    return {
      status: "pending",
      profile,
      ...(qrDataUrl ? { qrDataUrl } : {}),
      ...(verificationUrl ? { verificationUrl } : {}),
      ...(expiresAt !== undefined ? { expiresAt } : {}),
      retryAfterSeconds,
      noticeUrl: DOUYIN_OFFICIAL_NOTICE_URL,
    };
  }

  async function completeQr(req: DouyinQrCompleteRequest = {}, signal?: AbortSignal): Promise<DouyinQrCompleteResponse> {
    const profile = sanitizeProfile(req.profile);
    const found = resolveBinary(req.cliPath);
    if (!found) return { status: "error", error: "未找到 douyin-open-cli 可执行文件。" };

    return withProfileLock(profile, async () => {
      const out = await runCli(found.path, ["auth", "login", "--complete", "--output", "json"], profile, 25_000, signal);
      const json = out.json;
      const data = (json?.data && typeof json.data === "object" ? json.data : {}) as Record<string, unknown>;
      const status = String(data.status || "").toLowerCase();
      if (json?.ok === true && (status === "success" || status === "confirmed" || data.logged_in === true)) {
        const nickname = await fetchNickname(found.path, profile, signal);
        const expiresAt = typeof data.expires_at === "string" || typeof data.expires_at === "number"
          ? data.expires_at
          : undefined;
        return {
          status: "confirmed",
          ...(nickname ? { accountNickname: nickname } : {}),
          ...(expiresAt !== undefined ? { expiresAt } : {}),
        };
      }
      if (status === "pending" || status === "waiting") {
        return { status: "pending" };
      }
      const errObj = (json?.error && typeof json.error === "object" ? json.error : {}) as Record<string, unknown>;
      const errCode = String(errObj.code || "").toUpperCase();
      const errMsg = String(errObj.message || out.stderr.trim() || "");
      if (status === "expired" || errCode.includes("EXPIRED") || /过期|expired/iu.test(errMsg)) {
        return { status: "expired", error: errMsg || "二维码已过期，请重新生成。" };
      }
      if (errCode.includes("PENDING") || /等待扫码|pending/iu.test(errMsg)) {
        return { status: "pending" };
      }
      return { status: "error", error: errMsg || "核验抖音扫码状态失败，请重试。" };
    });
  }

  async function logout(req: DouyinLogoutRequest = {}, signal?: AbortSignal): Promise<{ ok: boolean }> {
    const profile = sanitizeProfile(req.profile);
    const found = resolveBinary(req.cliPath);
    if (!found) return { ok: true };
    const out = await runCli(found.path, ["auth", "logout", "--output", "json"], profile, 15_000, signal);
    if (out.code !== 0 && out.json?.ok === false) {
      const errObj = (out.json.error && typeof out.json.error === "object" ? out.json.error : {}) as Record<string, unknown>;
      throw new Error(String(errObj.message || "退出抖音授权失败。"));
    }
    return { ok: true };
  }

  return { detect, install, startQr, completeQr, logout };
}

export async function handleDouyinMcpMarketRoute(
  manager: DouyinMcpManager,
  ctx: DouyinMcpRouteContext,
): Promise<boolean> {
  const { method, reqPath, url, signal, readBody, sendJson } = ctx;

  if (method === "GET" && reqPath === "/api/donebot/mcp-market/setup/douyin/detect") {
    try {
      const profile = url.searchParams.get("profile") ?? undefined;
      const cliPath = url.searchParams.get("cliPath") ?? undefined;
      sendJson(200, await manager.detect({ profile, cliPath }));
    } catch (err) {
      sendJson(400, { error: err instanceof Error ? err.message : "检测抖音 CLI 失败。" });
    }
    return true;
  }

  if (method === "POST" && reqPath === "/api/donebot/mcp-market/setup/douyin/install") {
    try {
      const raw = await readBody(16 * 1024);
      const parsed = installSchema.safeParse(raw ?? {});
      if (!parsed.success) {
        sendJson(400, { error: "安装参数无效。" });
        return true;
      }
      sendJson(200, await manager.install({ force: parsed.data.force, signal }));
    } catch (err) {
      sendJson(502, { error: err instanceof Error ? err.message : "下载安装官方 douyin-open-cli 失败。" });
    }
    return true;
  }

  if (method === "POST" && reqPath === "/api/donebot/mcp-market/auth/douyin/qr/start") {
    try {
      const raw = await readBody(16 * 1024);
      const parsed = qrStartSchema.safeParse(raw ?? {});
      if (!parsed.success) {
        sendJson(400, { error: "发起抖音扫码参数无效。" });
        return true;
      }
      sendJson(200, await manager.startQr(parsed.data, signal));
    } catch (err) {
      sendJson(502, { error: err instanceof Error ? err.message : "发起抖音扫码登录失败。" });
    }
    return true;
  }

  if (method === "POST" && reqPath === "/api/donebot/mcp-market/auth/douyin/qr/complete") {
    try {
      const raw = await readBody(16 * 1024);
      const parsed = qrCompleteSchema.safeParse(raw ?? {});
      if (!parsed.success) {
        sendJson(400, { error: "核验抖音扫码参数无效。" });
        return true;
      }
      sendJson(200, await manager.completeQr(parsed.data, signal));
    } catch (err) {
      sendJson(502, { error: err instanceof Error ? err.message : "核验抖音扫码状态失败。" });
    }
    return true;
  }

  if (method === "POST" && reqPath === "/api/donebot/mcp-market/auth/douyin/logout") {
    try {
      const raw = await readBody(16 * 1024);
      const parsed = qrCompleteSchema.safeParse(raw ?? {});
      if (!parsed.success) {
        sendJson(400, { error: "退出参数无效。" });
        return true;
      }
      sendJson(200, await manager.logout(parsed.data, signal));
    } catch (err) {
      sendJson(502, { error: err instanceof Error ? err.message : "退出抖音登录失败。" });
    }
    return true;
  }

  return false;
}
