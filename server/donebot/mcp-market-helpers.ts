import type {
  McpMarketEnvironmentHint,
  McpMarketInstalledBrief,
  McpMarketInstalledInstance,
  McpMarketInstanceHealth,
  McpMarketItemDetail,
  McpMarketItemSummary,
  McpMarketMode,
  McpMarketModeRuntimeType,
  McpMarketProbeDiagnostic,
} from "../../shared/donebot-mcp-market.ts";
import { loginUsableBy, type LoginBots } from "../../shared/logins.ts";
import { SECRET_VALUE_MAX_BYTES, VAULT_SECRET_NAME_MAX } from "../../shared/vault.ts";
import type { AppConfig } from "../config.ts";
import type { McpConfig } from "../host/mcp-config.ts";
import type { McpProbeResult } from "../mcp-probe.ts";
import { isRemoteMcpServer, MAX_MCP_SERVERS, parseStoredMcpServer } from "../mcp-registry.ts";
import type { BotRecord, Store } from "../store.ts";
import type { McpKeys } from "../vault/mcp-keys.ts";
import type { VaultStore } from "../vault-store.ts";
import { translateProbeDiagnostic } from "./mcp-market-diagnostics.ts";
import type { McpMarketInstallRecord } from "./mcp-market-installs.ts";
import { diagnoseStdioMcpServer } from "./mcp-market-runner.ts";

export interface McpMarketEnvDeps {
  runtimeMode?: "local" | "cloud" | "team_cloud";
  detectOutboundIp?: () => Promise<string | undefined>;
}

export interface McpMarketBotAuthDeps {
  store: Store;
  cfg: Pick<AppConfig, "mcpServers">;
  vault: VaultStore;
  broadcast(frame: unknown): void;
  publicBot(bot: BotRecord): unknown;
}

export interface McpMarketProbeDeps {
  cfg: Pick<AppConfig, "mcpServers">;
  mcpConfig: McpConfig;
  mcpKeys: McpKeys;
  vault: VaultStore;
}

function resolveRuntimeMode(explicit?: "local" | "cloud" | "team_cloud"): "local" | "cloud" | "team_cloud" {
  if (explicit) return explicit;
  if (process.env.DONEBOT_TEAM_RUNTIME === "1") return "team_cloud";
  if (process.env.DONEBOT_CLOUD_CREDENTIAL_FILE || process.env.DONEBOT_CLOUD_HOME) return "cloud";
  return "local";
}

export async function buildEnvironmentHint(deps: McpMarketEnvDeps): Promise<McpMarketEnvironmentHint> {
  const runtimeMode = resolveRuntimeMode(deps.runtimeMode);
  let outboundIp = (process.env.DONEBOT_CLOUD_EGRESS_IP || process.env.CLOUD_EGRESS_IP || "").trim() || undefined;
  if (!outboundIp && deps.detectOutboundIp) {
    try {
      const detected = await deps.detectOutboundIp();
      if (detected && detected.trim()) outboundIp = detected.trim();
    } catch {}
  }
  const ipHint = runtimeMode === "local"
    ? "当前运行在本机电脑，请求将通过本机当前公网 IP 发出。如服务商开启了 IP 白名单，请将本机公网出口 IP 添加到服务商开放平台后台。"
    : "当前运行在 DoneBot Cloud 云端节点，请求将通过云端节点出口 IP 发出。请在服务商开放平台后台白名单中添加云节点出口 IP。";
  return {
    runtimeMode,
    ...(outboundIp ? { outboundIp } : {}),
    ipHint,
  };
}

export function vaultSecretLabel(serverName: string, fieldKey: string): string {
  return `MCP ${serverName} ${fieldKey}`.slice(0, VAULT_SECRET_NAME_MAX);
}

export function visibleBots(store: Store): BotRecord[] {
  return store.bots.filter((bot) => !bot.hidden);
}

export function parseRequestedBotIds(
  raw: "all" | string[] | undefined,
  store: Store,
): { ok: true; bots: LoginBots } | { ok: false; error: string } {
  if (raw === undefined || raw === "all") return { ok: true, bots: "all" };
  const validIds = new Set(visibleBots(store).map((b) => b.id));
  const unique = [...new Set(raw)];
  for (const id of unique) {
    if (!validIds.has(id)) return { ok: false, error: `所选 Bot（${id}）不存在或已隐藏。` };
  }
  return { ok: true, bots: unique };
}

export function authorizedBotsForInstance(
  record: McpMarketInstallRecord,
  store: Store,
  vault: VaultStore,
): { botScope: "all" | "selected"; authorizedBotIds: string[] } {
  const bots = visibleBots(store);
  const secretIds = Object.values(record.vaultSecretIds);
  const secrets = secretIds.map((id) => vault.secret(id)).filter((s): s is NonNullable<typeof s> => Boolean(s));
  const authorizedBotIds: string[] = [];
  for (const bot of bots) {
    const serverAllowed = !bot.mcpServers || bot.mcpServers.includes(record.serverName);
    if (!serverAllowed) continue;
    if (secrets.length > 0 && !secrets.every((sec) => loginUsableBy(sec, bot.id))) continue;
    authorizedBotIds.push(bot.id);
  }
  const secretsAll = secrets.length === 0 ? record.botScope === "all" : secrets.every((sec) => sec.bots === "all");
  const allVisibleAuthorized = bots.length === 0 ? record.botScope === "all" : authorizedBotIds.length === bots.length;
  return {
    botScope: secretsAll && allVisibleAuthorized ? "all" : "selected",
    authorizedBotIds,
  };
}

export function applyBotAuthorizations(
  deps: Pick<McpMarketBotAuthDeps, "store" | "cfg" | "broadcast" | "publicBot">,
  serverName: string,
  targetBots: LoginBots,
): void {
  const bots = visibleBots(deps.store);
  const allServerNames = Object.keys(deps.cfg.mcpServers ?? {});
  const allowedSet = targetBots === "all" ? null : new Set(targetBots);

  for (const bot of bots) {
    const shouldHave = allowedSet === null || allowedSet.has(bot.id);
    if (shouldHave) {
      if (Array.isArray(bot.mcpServers) && !bot.mcpServers.includes(serverName)) {
        if (bot.mcpServers.length < MAX_MCP_SERVERS) {
          deps.store.patchBot(bot.id, { mcpServers: [...bot.mcpServers, serverName] });
          const updated = deps.store.bot(bot.id);
          if (updated) deps.broadcast({ kind: "bot", bot: deps.publicBot(updated) });
        }
      }
      continue;
    }
    if (bot.mcpServers === undefined) {
      const nextList = allServerNames.filter((name) => name !== serverName).slice(0, MAX_MCP_SERVERS);
      deps.store.patchBot(bot.id, { mcpServers: nextList });
      const updated = deps.store.bot(bot.id);
      if (updated) deps.broadcast({ kind: "bot", bot: deps.publicBot(updated) });
    } else if (bot.mcpServers.includes(serverName)) {
      deps.store.patchBot(bot.id, { mcpServers: bot.mcpServers.filter((name) => name !== serverName) });
      const updated = deps.store.bot(bot.id);
      if (updated) deps.broadcast({ kind: "bot", bot: deps.publicBot(updated) });
    }
  }
}

export function removeServerFromAllBots(
  deps: Pick<McpMarketBotAuthDeps, "store" | "broadcast" | "publicBot">,
  serverName: string,
): void {
  for (const bot of deps.store.bots) {
    if (!Array.isArray(bot.mcpServers) || !bot.mcpServers.includes(serverName)) continue;
    deps.store.patchBot(bot.id, { mcpServers: bot.mcpServers.filter((name) => name !== serverName) });
    const updated = deps.store.bot(bot.id);
    if (updated) deps.broadcast({ kind: "bot", bot: deps.publicBot(updated) });
  }
}

function computeInstanceHealth(
  enabled: boolean,
  missingInConfig: boolean,
  lastProbe?: McpMarketProbeDiagnostic,
): McpMarketInstanceHealth {
  if (missingInConfig) return "error";
  if (!enabled) return "disabled";
  if (!lastProbe) return "unknown";
  return lastProbe.ok ? "healthy" : "error";
}

function computeUpdateAvailable(record: McpMarketInstallRecord, catalogItem?: McpMarketItemSummary): boolean {
  if (!catalogItem) return false;
  if (catalogItem.version && catalogItem.version !== record.installedVersion) return true;
  if (
    record.runtimeType === "managed_bundle"
    && catalogItem.bundle_sha256
    && record.bundleSha256
    && catalogItem.bundle_sha256.toLowerCase() !== record.bundleSha256.toLowerCase()
  ) {
    return true;
  }
  return false;
}

export function buildPublicInstance(
  record: McpMarketInstallRecord,
  deps: Pick<McpMarketBotAuthDeps, "cfg" | "store" | "vault">,
  catalogItem?: McpMarketItemSummary,
): McpMarketInstalledInstance {
  const rawServer = deps.cfg.mcpServers?.[record.serverName];
  const parsed = rawServer === undefined ? null : parseStoredMcpServer(record.serverName, rawServer);
  const missingInConfig = !parsed?.ok;
  const enabled = parsed?.ok ? parsed.server.enabled : false;
  const { botScope, authorizedBotIds } = authorizedBotsForInstance(record, deps.store, deps.vault);
  const updateAvailable = computeUpdateAvailable(record, catalogItem);
  const health = computeInstanceHealth(enabled, missingInConfig, record.lastProbe);
  return {
    serverName: record.serverName,
    slug: record.slug,
    name: catalogItem?.name ?? record.name,
    ...(record.alias ? { alias: record.alias } : {}),
    ...(catalogItem?.icon_key ?? record.iconKey ? { iconKey: catalogItem?.icon_key ?? record.iconKey } : {}),
    ...(catalogItem?.icon_url ?? record.iconUrl ? { iconUrl: catalogItem?.icon_url ?? record.iconUrl } : {}),
    modeId: record.modeId,
    ...(record.modeLabel ? { modeLabel: record.modeLabel } : {}),
    runtimeType: record.runtimeType,
    installedVersion: record.installedVersion,
    ...(catalogItem?.version ? { latestVersion: catalogItem.version } : {}),
    updateAvailable,
    ...(record.bundleSha256 ? { bundleSha256: record.bundleSha256 } : {}),
    enabled,
    ...(missingInConfig ? { missingInConfig: true } : {}),
    secretKeys: Object.keys(record.vaultSecretIds),
    publicFields: { ...record.fieldKeys },
    botScope,
    authorizedBotIds,
    health,
    ...(catalogItem?.supports_multi_instance ?? record.supportsMultiInstance !== undefined
      ? { supportsMultiInstance: catalogItem?.supports_multi_instance ?? record.supportsMultiInstance }
      : {}),
    ...(catalogItem?.requires_ip_whitelist ?? record.requiresIpWhitelist !== undefined
      ? { requiresIpWhitelist: catalogItem?.requires_ip_whitelist ?? record.requiresIpWhitelist }
      : {}),
    ...(catalogItem?.has_high_risk_tools ?? record.hasHighRiskTools !== undefined
      ? { hasHighRiskTools: catalogItem?.has_high_risk_tools ?? record.hasHighRiskTools }
      : {}),
    installedAt: record.installedAt,
    updatedAt: record.updatedAt,
    ...(record.lastProbe ? { lastProbe: record.lastProbe } : {}),
  };
}

export function toInstalledBrief(instance: McpMarketInstalledInstance): McpMarketInstalledBrief {
  return {
    serverName: instance.serverName,
    ...(instance.alias ? { alias: instance.alias } : {}),
    modeId: instance.modeId,
    installedVersion: instance.installedVersion,
    enabled: instance.enabled,
    updateAvailable: instance.updateAvailable,
    health: instance.health,
    authorizedBotIds: instance.authorizedBotIds,
  };
}

export function pickMode(item: McpMarketItemDetail, modeId?: string): McpMarketMode | null {
  if (!Array.isArray(item.modes) || item.modes.length === 0) return null;
  if (modeId) return item.modes.find((m) => m.id === modeId) ?? null;
  return item.modes.find((m) => m.recommended) ?? item.modes[0] ?? null;
}

export function validateAndSplitFields(
  mode: McpMarketMode,
  rawFields: Record<string, string>,
  existing?: { vaultSecretIds: Record<string, string>; fieldKeys: Record<string, string>; vault: VaultStore },
): {
  ok: true;
  publicFields: Record<string, string>;
  newSecrets: Record<string, string>;
  keptSecretIds: Record<string, string>;
} | { ok: false; error: string } {
  const publicFields: Record<string, string> = {};
  const newSecrets: Record<string, string> = {};
  const keptSecretIds: Record<string, string> = {};

  for (const field of mode.fields) {
    const hasIncoming = Object.hasOwn(rawFields, field.key);
    const incoming = hasIncoming ? String(rawFields[field.key] ?? "").trim() : "";

    if (incoming && Buffer.byteLength(incoming, "utf8") > SECRET_VALUE_MAX_BYTES) {
      return { ok: false, error: `字段「${field.label}」内容过长（最多 ${SECRET_VALUE_MAX_BYTES} 字节）。` };
    }

    if (incoming && field.input_type === "url") {
      try {
        const parsed = new URL(incoming);
        if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
          return { ok: false, error: `字段「${field.label}」必须为 http:// 或 https:// 开头的有效网址。` };
        }
      } catch {
        return { ok: false, error: `字段「${field.label}」不是有效的网址格式，请核对后重试。` };
      }
    }

    if (field.secret) {
      if (incoming) {
        newSecrets[field.key] = incoming;
      } else if (existing?.vaultSecretIds[field.key] && existing.vault.secret(existing.vaultSecretIds[field.key]!)) {
        keptSecretIds[field.key] = existing.vaultSecretIds[field.key]!;
      } else if (field.required) {
        return { ok: false, error: `请填写必填凭据「${field.label}」。` };
      }
    } else {
      const value = hasIncoming
        ? incoming
        : (existing?.fieldKeys[field.key] ?? field.default ?? "").trim();
      if (!value && field.required) {
        return { ok: false, error: `请填写必填字段「${field.label}」。` };
      }
      if (value) {
        if (field.input_type === "url") {
          try {
            const parsed = new URL(value);
            if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
              return { ok: false, error: `字段「${field.label}」必须为 http:// 或 https:// 开头的有效网址。` };
            }
          } catch {
            return { ok: false, error: `字段「${field.label}」不是有效的网址格式，请核对后重试。` };
          }
        }
        publicFields[field.key] = value;
      }
    }
  }

  return { ok: true, publicFields, newSecrets, keptSecretIds };
}

export async function runProbeWithDiagnostics(
  deps: McpMarketProbeDeps,
  serverName: string,
  meta: {
    serviceName: string;
    runtimeType?: McpMarketModeRuntimeType;
    ipWhitelistHint?: string;
    requiresIpWhitelist?: boolean;
    vaultSecretIds: Record<string, string>;
  },
  signal: AbortSignal,
): Promise<{ status: number; error?: string; probe?: McpMarketProbeDiagnostic }> {
  const testRes = await deps.mcpConfig.test(serverName, { signal, person: () => null });
  if (!("body" in testRes)) {
    return { status: testRes.status, error: testRes.error };
  }
  const rawProbe = testRes.body as unknown as McpProbeResult;
  const secrets = Object.values(meta.vaultSecretIds)
    .map((id) => deps.vault.secret(id)?.value)
    .filter((v): v is string => Boolean(v));

  let detailText: string | undefined;
  let effectiveProbe: McpProbeResult = rawProbe;
  const rawStored = deps.cfg.mcpServers?.[serverName];
  const parsed = rawStored ? parseStoredMcpServer(serverName, rawStored) : null;

  if (!rawProbe.ok && rawProbe.reason !== "keys") {
    if (parsed?.ok && !isRemoteMcpServer(parsed.server)) {
      const resolved = deps.mcpKeys.resolve(serverName, parsed.server);
      if (resolved.ok) {
        const diag = await diagnoseStdioMcpServer(resolved.server, secrets, 8_000, signal);
        detailText = [diag.errorDetail, diag.stderrSnippet].filter(Boolean).join(" | ") || undefined;
      }
    }
  } else if (rawProbe.ok && parsed?.ok && !isRemoteMcpServer(parsed.server)) {
    const isManagedBundle = meta.runtimeType === "managed_bundle";
    const needsElectronCleanTools =
      parsed.server.env.ELECTRON_RUN_AS_NODE === "1"
      && rawProbe.tools.some((t) => t.name.includes("[redacted]") || Boolean(t.description?.includes("[redacted]")));

    if (isManagedBundle || needsElectronCleanTools) {
      const resolved = deps.mcpKeys.resolve(serverName, parsed.server);
      if (!resolved.ok) {
        effectiveProbe = { ok: false, reason: "keys", error: resolved.why };
      } else {
        // 托管脚本包在安装/测连时注入临时 DONEBOT_MCP_VERIFY_ON_INIT=1（仅内存传给子进程，不写入 config.json），
        // 强制联网校验凭据、签名与 IP 白名单，杜绝静态 tools/list 假阳性。
        const verifyEnv = isManagedBundle ? { DONEBOT_MCP_VERIFY_ON_INIT: "1" } : undefined;
        const diag = await diagnoseStdioMcpServer(
          resolved.server,
          secrets,
          isManagedBundle ? 15_000 : 8_000,
          signal,
          verifyEnv,
        );
        if (!diag.ok) {
          detailText = [diag.errorDetail, diag.stderrSnippet].filter(Boolean).join(" | ") || undefined;
          effectiveProbe = {
            ok: false,
            error: diag.errorDetail || diag.stderrSnippet || "Live credential verification failed.",
          };
        } else if (diag.tools) {
          effectiveProbe = { ...rawProbe, tools: diag.tools };
        }
      }
    }
  }

  const probe = translateProbeDiagnostic(effectiveProbe, {
    serviceName: meta.serviceName,
    ipWhitelistHint: meta.ipWhitelistHint,
    requiresIpWhitelist: meta.requiresIpWhitelist,
    detailText,
    secrets,
  });
  return { status: 200, probe };
}
