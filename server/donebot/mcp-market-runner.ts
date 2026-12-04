import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import type { McpMarketMode } from "../../shared/donebot-mcp-market.ts";
import { writeFileAtomic } from "../atomic.ts";
import { createLineSplitter } from "../mcp-bridge.ts";
import { probeEnvironment, type McpProbeTool } from "../mcp-probe.ts";
import {
  isReservedMcpEnvEntry,
  type StoredMcpServer,
  type StoredRemoteMcpServer,
  type StoredStdioMcpServer,
} from "../mcp-registry.ts";
import { killCliTree, spawnCli } from "../procs.ts";
import { vaultPointer } from "../vault/mcp-keys.ts";
import { REMOTE_QUERY_BRIDGE_SOURCE } from "./mcp-market-bridge-source.ts";
import { scrubSecretsFromText } from "./mcp-market-diagnostics.ts";
import { MAX_MCP_BUNDLE_BYTES } from "./mcp-market-gateway.ts";

export { REMOTE_QUERY_BRIDGE_SOURCE } from "./mcp-market-bridge-source.ts";

const SAFE_SLUG = /^[a-z][a-z0-9_-]{0,63}$/;
const SAFE_VERSION = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const SHA256_HEX = /^[0-9a-f]{64}$/i;
const ENV_NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;
const TEMPLATE_PLACEHOLDER = /\{\{([A-Za-z_][A-Za-z0-9_]*)\}\}/gu;

/**
 * 通用远程 MCP 桥接器 env 键名。
 * 不使用 DONEBOT_ 前缀：原版 mcp-registry.ts 与 bot-box/env.ts 保留所有 DONEBOT_* 变量，
 * 而 MCP_* 前缀在两者中均受原生放行，无需修改原版核心文件。
 */
export const BRIDGE_URL_TEMPLATE_ENV = "MCP_BRIDGE_URL_TEMPLATE";
export const BRIDGE_TRANSPORT_ENV = "MCP_BRIDGE_TRANSPORT";
export const BRIDGE_HEADERS_JSON_ENV = "MCP_BRIDGE_HEADERS_JSON";
export const MCP_STATE_FILE_ENV = "MCP_STATE_FILE";
export const MCP_STATE_KEY_ENV = "MCP_STATE_KEY";

const STATEFUL_MANAGED_SLUGS = new Set([
  "qianchuan-ads",
  "mijia-smart-home",
  "libtv-studio",
  "tapnow-studio",
]);

export function needsEncryptedRuntimeState(slug: string): boolean {
  return STATEFUL_MANAGED_SLUGS.has(slug.trim().toLowerCase());
}

function assertUnderStateRoot(dataDir: string, targetPath: string): string {
  const root = resolve(join(dataDir, "donebot", "mcp-state"));
  const full = resolve(targetPath);
  const rel = relative(root, full);
  if (!rel || rel.startsWith("..") || isAbsolute(rel)) {
    throw new Error("非法的 MCP 状态文件路径，已阻止目录穿越。");
  }
  return full;
}

export function managedStateFilePath(dataDir: string, serverName: string): string {
  if (!SAFE_SLUG.test(serverName)) {
    throw new Error(`非法的 MCP 实例名：${serverName}`);
  }
  const target = assertUnderStateRoot(dataDir, join(dataDir, "donebot", "mcp-state", `${serverName}.enc`));
  mkdirSync(dirname(target), { recursive: true, mode: 0o700 });
  return target;
}

export function removeManagedStateFiles(dataDir: string, serverName: string): void {
  if (!SAFE_SLUG.test(serverName)) return;
  try {
    const encPath = assertUnderStateRoot(dataDir, join(dataDir, "donebot", "mcp-state", `${serverName}.enc`));
    rmSync(encPath, { force: true });
    rmSync(`${encPath}.lock`, { force: true });
    rmSync(`${encPath}.tmp`, { force: true });
  } catch {}
}

export function computeBundleSha256(content: string | Buffer): string {
  return createHash("sha256").update(content).digest("hex");
}

function assertUnderBundlesRoot(dataDir: string, targetPath: string): string {
  const root = resolve(join(dataDir, "donebot", "mcp-bundles"));
  const full = resolve(targetPath);
  const rel = relative(root, full);
  if (!rel || rel.startsWith("..") || isAbsolute(rel)) {
    throw new Error("非法的 MCP 脚本包路径，已阻止目录穿越。");
  }
  return full;
}

export function managedBundlePath(dataDir: string, slug: string, version: string): string {
  if (!SAFE_SLUG.test(slug)) {
    throw new Error(`非法的 MCP 服务标识：${slug}`);
  }
  if (!SAFE_VERSION.test(version) || version.includes("..")) {
    throw new Error(`非法的 MCP 脚本包版本号：${version}`);
  }
  return assertUnderBundlesRoot(dataDir, join(dataDir, "donebot", "mcp-bundles", slug, version, "index.mjs"));
}

export function remoteQueryBridgePath(dataDir: string): string {
  return assertUnderBundlesRoot(dataDir, join(dataDir, "donebot", "mcp-bundles", "_builtin", "remote-query-bridge.mjs"));
}

export function persistManagedBundle(
  dataDir: string,
  input: { slug: string; version: string; code: string; expectedSha256: string },
): { path: string; sha256: string; bytes: number } {
  const expected = input.expectedSha256.trim().toLowerCase();
  if (!SHA256_HEX.test(expected)) {
    throw new Error("脚本包 SHA-256 摘要格式无效，已拒绝落盘。");
  }
  const buf = Buffer.from(input.code, "utf8");
  if (buf.byteLength === 0) {
    throw new Error("脚本包内容为空，已拒绝落盘。");
  }
  if (buf.byteLength > MAX_MCP_BUNDLE_BYTES) {
    throw new Error("脚本包体积超过 2MB 上限，已拒绝落盘。");
  }
  const actual = computeBundleSha256(buf);
  if (actual !== expected) {
    throw new Error("脚本包 SHA-256 完整性校验失败，已拒绝落盘。");
  }
  const target = managedBundlePath(dataDir, input.slug, input.version);
  mkdirSync(dirname(target), { recursive: true, mode: 0o700 });
  writeFileAtomic(target, buf, { mode: 0o600 });
  return { path: target, sha256: actual, bytes: buf.byteLength };
}

const BRIDGE_SOURCE_SHA256 = computeBundleSha256(REMOTE_QUERY_BRIDGE_SOURCE);

export function ensureRemoteQueryBridge(dataDir: string): string {
  const target = remoteQueryBridgePath(dataDir);
  if (existsSync(target)) {
    try {
      const current = readFileSync(target, "utf8");
      if (computeBundleSha256(current) === BRIDGE_SOURCE_SHA256) return target;
    } catch {}
  }
  mkdirSync(dirname(target), { recursive: true, mode: 0o700 });
  writeFileAtomic(target, REMOTE_QUERY_BRIDGE_SOURCE, { mode: 0o600 });
  return target;
}

export function extractTemplateVariables(template: string): string[] {
  const vars: string[] = [];
  for (const match of template.matchAll(TEMPLATE_PLACEHOLDER)) {
    const name = match[1];
    if (name && !vars.includes(name)) vars.push(name);
  }
  return vars;
}

export interface BuildMarketMcpSpecInput {
  dataDir: string;
  mode: McpMarketMode;
  publicFields: Record<string, string>;
  vaultSecretIds: Record<string, string>;
  /** 仅用于最终安全断言，确保绝不泄露到 config.json；绝不写入 spec。 */
  secretValuesForAssertion?: readonly string[];
  bundlePath?: string;
  stateFile?: string;
  stateKeyVaultId?: string;
  enabled?: boolean;
  execPath?: string;
  /** 显式覆盖 Electron 环境检测（默认按 process.versions.electron 自动判断） */
  electron?: boolean;
}

export function isElectronRuntime(): boolean {
  return Boolean(process.versions && "electron" in process.versions);
}

function nodeLaunchEnv(electron?: boolean): Record<string, string> {
  return (electron ?? isElectronRuntime()) ? { ELECTRON_RUN_AS_NODE: "1" } : {};
}

function assertValidEnvKey(key: string): void {
  if (!ENV_NAME.test(key) || isReservedMcpEnvEntry(key, "placeholder")) {
    throw new Error(`MCP 字段名 "${key}" 不符合环境变量规范或使用了保留前缀。`);
  }
}

function assertZeroPlaintextSecrets(spec: StoredMcpServer, secrets: readonly string[]): void {
  const serialized = JSON.stringify(spec);
  for (const secret of secrets) {
    const trimmed = secret.trim();
    if (trimmed.length < 4) continue;
    if (serialized.includes(trimmed)) {
      throw new Error("安全校验失败：检测到明文密钥即将写入 MCP 配置，已中止保存。");
    }
    try {
      const encoded = encodeURIComponent(trimmed);
      if (encoded.length >= 4 && serialized.includes(encoded)) {
        throw new Error("安全校验失败：检测到编码后的明文密钥即将写入 MCP 配置，已中止保存。");
      }
    } catch (err) {
      if (err instanceof Error && err.message.startsWith("安全校验失败")) throw err;
    }
  }
}

export function buildMarketMcpSpec(input: BuildMarketMcpSpecInput): StoredMcpServer {
  const execPath = input.execPath ?? process.execPath;
  const enabled = input.enabled ?? false;
  const secretsForCheck = input.secretValuesForAssertion ?? [];

  if (input.mode.runtime_type === "managed_bundle") {
    if (!input.bundlePath) {
      throw new Error("托管脚本模式缺少本地脚本路径。");
    }
    const env: Record<string, string> = { ...nodeLaunchEnv(input.electron) };
    for (const field of input.mode.fields) {
      assertValidEnvKey(field.key);
      if (field.secret) {
        const vaultId = input.vaultSecretIds[field.key];
        if (vaultId) env[field.key] = vaultPointer(vaultId);
      } else {
        const val = input.publicFields[field.key] ?? field.default ?? "";
        if (val.trim()) env[field.key] = val.trim();
      }
    }
    if (input.stateFile && input.stateKeyVaultId) {
      env[MCP_STATE_FILE_ENV] = input.stateFile;
      env[MCP_STATE_KEY_ENV] = vaultPointer(input.stateKeyVaultId);
    }
    const normalizedBundle = input.bundlePath.replaceAll("\\", "/");
    const isDouyinOpen = normalizedBundle.includes("/mcp-bundles/douyin-open/");
    const spec: StoredStdioMcpServer = {
      command: execPath,
      args: [input.bundlePath],
      env,
      enabled,
      ...(isDouyinOpen ? { resultBudget: 24_000 } : {}),
    };
    assertZeroPlaintextSecrets(spec, secretsForCheck);
    return spec;
  }

  const remote = input.mode.remote_config;
  if (!remote || !remote.url_template) {
    throw new Error("远程 MCP 模式缺少 remote_config.url_template 配置。");
  }
  const urlVars = extractTemplateVariables(remote.url_template);
  const fieldByKey = new Map(input.mode.fields.map((f) => [f.key, f]));

  if (urlVars.length > 0) {
    const bridgePath = ensureRemoteQueryBridge(input.dataDir);
    const headersTemplate = remote.headers_template ?? {};
    const env: Record<string, string> = {
      ...nodeLaunchEnv(input.electron),
      [BRIDGE_URL_TEMPLATE_ENV]: remote.url_template,
      ...(Object.keys(headersTemplate).length > 0 ? { [BRIDGE_HEADERS_JSON_ENV]: JSON.stringify(headersTemplate) } : {}),
    };
    for (const field of input.mode.fields) {
      assertValidEnvKey(field.key);
      if (field.secret) {
        const vaultId = input.vaultSecretIds[field.key];
        if (vaultId) env[field.key] = vaultPointer(vaultId);
      } else {
        const val = input.publicFields[field.key] ?? field.default ?? "";
        if (val.trim()) env[field.key] = val.trim();
      }
    }
    const spec: StoredStdioMcpServer = {
      command: execPath,
      args: remote.transport === "sse" ? [bridgePath, "--transport=sse"] : [bridgePath],
      env,
      enabled,
    };
    assertZeroPlaintextSecrets(spec, secretsForCheck);
    return spec;
  }

  // 无 URL 变量且 URL 为公开固定地址：使用原生 RemoteMcpSpec，Header 敏感字段通过 vault:<id> 注入。
  const headers: Record<string, string> = {};
  for (const [headerName, tpl] of Object.entries(remote.headers_template ?? {})) {
    let missingOptional = false;
    const expanded = tpl.replace(TEMPLATE_PLACEHOLDER, (_all, key: string) => {
      const field = fieldByKey.get(key);
      if (field?.secret) {
        const vaultId = input.vaultSecretIds[key];
        if (!vaultId) {
          missingOptional = true;
          return "";
        }
        return vaultPointer(vaultId);
      }
      const val = (input.publicFields[key] ?? field?.default ?? "").trim();
      if (!val) {
        missingOptional = true;
        return "";
      }
      return val;
    });
    if (missingOptional && (!expanded.trim() || /^Bearer\s*$/i.test(expanded.trim()))) continue;
    headers[headerName] = expanded;
  }

  const spec: StoredRemoteMcpServer = {
    type: remote.transport === "sse" ? "sse" : "http",
    url: remote.url_template.trim(),
    headers,
    enabled,
  };
  assertZeroPlaintextSecrets(spec, secretsForCheck);
  return spec;
}

export interface StdioDiagnosticResult {
  ok: boolean;
  errorDetail?: string;
  stderrSnippet?: string;
  tools?: McpProbeTool[];
}

const DIAG_INITIALIZE = {
  protocolVersion: "2025-06-18",
  capabilities: {},
  clientInfo: { name: "DoneBot", version: "market-diagnostic" },
};

/**
 * 用于 stdio 服务探测诊断（失败时提取已脱敏的 JSON-RPC error / stderr，或向托管脚本包注入临时
 * extraEnv 如 DONEBOT_MCP_VERIFY_ON_INIT="1" 执行实时鉴权与 IP 白名单校验，绝不落盘到 config.json）。
 */
export function diagnoseStdioMcpServer(
  server: StoredStdioMcpServer,
  secrets: readonly string[],
  timeoutMs = 8_000,
  signal?: AbortSignal,
  extraEnv?: Record<string, string>,
): Promise<StdioDiagnosticResult> {
  return new Promise((resolvePromise) => {
    if (signal?.aborted) {
      resolvePromise({ ok: false, errorDetail: "cancelled" });
      return;
    }
    let child: ReturnType<typeof spawnCli>;
    try {
      const baseEnv = probeEnvironment(server);
      const env = extraEnv ? { ...baseEnv, ...extraEnv } : baseEnv;
      child = spawnCli(server.command, server.args, {
        cwd: process.cwd(),
        env,
        stdio: ["pipe", "pipe", "pipe"],
      });
    } catch (err) {
      resolvePromise({
        ok: false,
        errorDetail: scrubSecretsFromText(err instanceof Error ? err.message : "spawn failed", secrets),
      });
      return;
    }

    let settled = false;
    let initialized = false;
    let stderrBuf = "";
    const STDERR_CAP = 4_096;
    const finish = (result: StdioDiagnosticResult) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
      killCliTree(child);
      const safeStderr = scrubSecretsFromText(stderrBuf, secrets).slice(0, 500);
      resolvePromise({
        ...result,
        ...(result.errorDetail ? { errorDetail: scrubSecretsFromText(result.errorDetail, secrets).slice(0, 500) } : {}),
        ...(safeStderr ? { stderrSnippet: safeStderr } : {}),
      });
    };
    const onAbort = () => finish({ ok: false, errorDetail: "cancelled" });
    const write = (frame: unknown) => {
      try {
        child.stdin.write(`${JSON.stringify(frame)}\n`);
      } catch {
        finish({ ok: false, errorDetail: "server closed before handshake" });
      }
    };

    const splitter = createLineSplitter((line) => {
      if (settled || !line.trim()) return;
      let frame: unknown;
      try { frame = JSON.parse(line); } catch { return; }
      if (!frame || typeof frame !== "object") return;
      const value = frame as Record<string, unknown>;
      if ((value.id === 1 || value.id === 2) && value.error && typeof value.error === "object") {
        const msg = (value.error as { message?: unknown }).message;
        finish({
          ok: false,
          errorDetail: typeof msg === "string" && msg.trim() ? msg.trim() : "MCP JSON-RPC error",
        });
        return;
      }
      if (value.id === 1 && value.result && !initialized) {
        initialized = true;
        write({ jsonrpc: "2.0", method: "notifications/initialized" });
        write({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} });
        return;
      }
      if (value.id === 2) {
        const res = value.result as { tools?: unknown } | undefined;
        if (Array.isArray(res?.tools)) {
          const tools: McpProbeTool[] = res.tools
            .filter((t): t is Record<string, unknown> => Boolean(t && typeof t === "object" && typeof (t as { name?: unknown }).name === "string"))
            .slice(0, 100)
            .map((t) => ({
              name: scrubSecretsFromText(String(t.name), secrets).slice(0, 200),
              ...(typeof t.description === "string"
                ? { description: scrubSecretsFromText(t.description, secrets).slice(0, 500) }
                : {}),
            }));
          finish({ ok: true, tools });
        } else {
          finish({ ok: false, errorDetail: "invalid tools/list response" });
        }
      }
    });

    const timer = setTimeout(() => finish({ ok: false, errorDetail: "timeout" }), timeoutMs);
    signal?.addEventListener("abort", onAbort, { once: true });
    child.stdout.on("data", (chunk: Buffer) => splitter.push(chunk));
    child.stderr.on("data", (chunk: Buffer) => {
      if (stderrBuf.length < STDERR_CAP) {
        stderrBuf += chunk.toString("utf8").slice(0, STDERR_CAP - stderrBuf.length);
      }
    });
    child.once("error", (err) => finish({ ok: false, errorDetail: err.message || "spawn failed" }));
    child.once("close", () => finish({ ok: false, errorDetail: stderrBuf.trim() || "server closed before handshake" }));

    write({ jsonrpc: "2.0", id: 1, method: "initialize", params: DIAG_INITIALIZE });
  });
}
