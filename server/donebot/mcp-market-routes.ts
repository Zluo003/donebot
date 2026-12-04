import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { z } from "zod";
import type {
  McpMarketCatalogItemSummary,
  McpMarketInstallResponse,
  McpMarketItemDetail,
  McpMarketItemSummary,
  McpMarketProbeDiagnostic,
  McpMarketTestResponse,
  McpMarketUninstallResponse,
  McpMarketUpdateResponse,
} from "../../shared/donebot-mcp-market.ts";
import type { LoginBots } from "../../shared/logins.ts";
import { SECRET_VALUE_MAX_BYTES } from "../../shared/vault.ts";
import type { AppConfig } from "../config.ts";
import type { McpConfig } from "../host/mcp-config.ts";
import { parseStoredMcpServer, type StoredMcpServer } from "../mcp-registry.ts";
import { ownerOrAdmin } from "../request-auth.ts";
import { PASS, type RouteHandler } from "../routes/table.ts";
import type { BotRecord, Store } from "../store.ts";
import type { McpKeys } from "../vault/mcp-keys.ts";
import type { VaultStore } from "../vault-store.ts";
import { DoneBotGatewayError, type DoneBotGateway } from "./gateway.ts";
import { createDoneBotMcpMarketClient } from "./mcp-market-gateway.ts";
import {
  applyBotAuthorizations,
  authorizedBotsForInstance,
  buildEnvironmentHint,
  buildPublicInstance,
  parseRequestedBotIds,
  pickMode,
  removeServerFromAllBots,
  runProbeWithDiagnostics,
  toInstalledBrief,
  validateAndSplitFields,
  vaultSecretLabel,
} from "./mcp-market-helpers.ts";
import {
  allocateMcpMarketServerName,
  type DoneBotMcpMarketInstallStore,
  type McpMarketInstallRecord,
} from "./mcp-market-installs.ts";
import {
  buildMarketMcpSpec,
  managedBundlePath,
  managedStateFilePath,
  MCP_STATE_KEY_ENV,
  needsEncryptedRuntimeState,
  persistManagedBundle,
  removeManagedStateFiles,
} from "./mcp-market-runner.ts";
import {
  createMcpMarketAuthManager,
  type McpMarketAuthManager,
} from "./mcp-market-auth.ts";
import {
  createCreativeMcpManager,
  handleCreativeMcpMarketRoute,
  type CreativeMcpManager,
} from "./mcp-market-creative.ts";
import {
  createDouyinMcpManager,
  handleDouyinMcpMarketRoute,
  type DouyinMcpManager,
} from "./mcp-market-douyin.ts";

const SAFE_SLUG = /^[a-z][a-z0-9_-]{0,63}$/;
const SAFE_SERVER_NAME = /^[a-z][a-z0-9_-]{0,31}$/;

const botIdsSchema = z.union([
  z.literal("all"),
  z.array(z.string().trim().min(1).max(128)).max(200),
]);

const installSchema = z.object({
  slug: z.string().trim().regex(SAFE_SLUG),
  modeId: z.string().trim().min(1).max(64).optional(),
  alias: z.string().trim().max(60).optional(),
  fields: z.record(z.string(), z.string().max(SECRET_VALUE_MAX_BYTES * 2)).default({}),
  botIds: botIdsSchema.optional(),
  rollbackOnFail: z.boolean().optional(),
  enableOnSuccess: z.boolean().optional(),
  acknowledgeHighRisk: z.boolean().optional(),
}).strict();

const updateSchema = z.object({
  alias: z.string().trim().max(60).optional(),
  modeId: z.string().trim().min(1).max(64).optional(),
  fields: z.record(z.string(), z.string().max(SECRET_VALUE_MAX_BYTES * 2)).optional(),
  upgradeBundle: z.boolean().optional(),
  botIds: botIdsSchema.optional(),
  enabled: z.boolean().optional(),
  retest: z.boolean().optional(),
  acknowledgeHighRisk: z.boolean().optional(),
}).strict();

const qianchuanExchangeSchema = z.object({
  appId: z.string().trim().min(1).max(64),
  appSecret: z.string().trim().max(256).optional(),
  serverName: z.string().trim().regex(SAFE_SERVER_NAME).optional(),
  authCodeOrUrl: z.string().trim().min(1).max(2048),
}).strict();

export interface DoneBotMcpMarketRouteDeps {
  dataDir: string;
  gateway: DoneBotGateway;
  cfg: Pick<AppConfig, "mcpServers">;
  store: Store;
  mcpConfig: McpConfig;
  vault: VaultStore;
  mcpKeys: McpKeys;
  installs: DoneBotMcpMarketInstallStore;
  broadcast(frame: unknown): void;
  publicBot(bot: BotRecord): unknown;
  runtimeMode?: "local" | "cloud" | "team_cloud";
  detectOutboundIp?: () => Promise<string | undefined>;
  execPath?: string;
  authManager?: McpMarketAuthManager;
  creativeManager?: CreativeMcpManager;
  douyinManager?: DouyinMcpManager;
}

export function createDoneBotMcpMarketRoutes(deps: DoneBotMcpMarketRouteDeps): RouteHandler {
  const client = createDoneBotMcpMarketClient(() => deps.gateway.collabCtx());
  const authManager = deps.authManager ?? createMcpMarketAuthManager();
  const creativeManager = deps.creativeManager ?? createCreativeMcpManager({
    dataDir: deps.dataDir,
    tokenStore: authManager.tokenStore,
  });
  const douyinManager = deps.douyinManager ?? createDouyinMcpManager({
    dataDir: deps.dataDir,
  });

  const fetchCatalogMapBestEffort = async (bypassCache = false): Promise<{ map: Map<string, McpMarketItemSummary>; offline: boolean }> => {
    try {
      const params = new URLSearchParams({ page: "1", page_size: "100" });
      const res = await client.listItems(params, { bypassCache });
      return {
        map: new Map(res.items.map((item) => [item.slug, item])),
        offline: Boolean(res.offline),
      };
    } catch {
      return { map: new Map(), offline: true };
    }
  };

  return async ({ req, res, url, path: reqPath, method, auth, json, readBody }) => {
    if (!reqPath.startsWith("/api/donebot/mcp-market/")) return PASS;
    if (!ownerOrAdmin(auth)) {
      return json(res, 403, { error: "仅工作空间管理员可管理 MCP 市场与连接凭据。" });
    }
    res.setHeader("Cache-Control", "no-store");

    const reqAbort = new AbortController();
    const onClose = () => { if (!res.writableEnded) reqAbort.abort(); };
    res.once("close", onClose);

    try {
      if (method === "GET" && reqPath === "/api/donebot/mcp-market/categories") {
        const bypassCache = url.searchParams.get("refresh") === "1";
        return json(res, 200, await client.listCategories({ bypassCache }));
      }

      if (method === "POST" && reqPath === "/api/donebot/mcp-market/auth/mijia/qr/start") {
        const started = await authManager.startMijiaQrSession(reqAbort.signal);
        return json(res, 200, started);
      }

      if (method === "GET" && reqPath === "/api/donebot/mcp-market/auth/mijia/qr/status") {
        const sessionId = (url.searchParams.get("sessionId") ?? "").trim();
        if (!sessionId) return json(res, 400, { error: "缺少扫码会话标识 sessionId。" });
        return json(res, 200, authManager.getMijiaQrStatus(sessionId));
      }

      if (method === "POST" && reqPath === "/api/donebot/mcp-market/auth/qianchuan/exchange") {
        const body = await readBody(req, 64 * 1024);
        const parsed = qianchuanExchangeSchema.safeParse(body);
        if (!parsed.success) {
          return json(res, 400, { error: "换取千川 Token 参数无效，请核对 App ID 与授权链接。" });
        }
        let appSecret = parsed.data.appSecret ?? "";
        if (!appSecret && parsed.data.serverName) {
          const existing = deps.installs.get(parsed.data.serverName);
          const secId = existing?.vaultSecretIds.QIANCHUAN_APP_SECRET;
          if (secId) appSecret = deps.vault.secret(secId)?.value ?? "";
        }
        if (!appSecret) {
          return json(res, 400, { error: "请先填写巨量开放平台 App Secret。" });
        }
        const exchanged = await authManager.exchangeQianchuanOAuth(
          { appId: parsed.data.appId, appSecret, authCodeOrUrl: parsed.data.authCodeOrUrl },
          reqAbort.signal,
        );
        return json(res, 200, exchanged);
      }

      const creativeHandled = await handleCreativeMcpMarketRoute(creativeManager, {
        method,
        reqPath,
        url,
        signal: reqAbort.signal,
        readBody: (maxBytes) => readBody(req, maxBytes),
        sendJson: (status, body) => { json(res, status, body); },
      });
      if (creativeHandled) return;

      const douyinHandled = await handleDouyinMcpMarketRoute(douyinManager, {
        method,
        reqPath,
        url,
        signal: reqAbort.signal,
        readBody: (maxBytes) => readBody(req, maxBytes),
        sendJson: (status, body) => { json(res, status, body); },
      });
      if (douyinHandled) return;

      if (method === "GET" && reqPath === "/api/donebot/mcp-market/items") {
        const params = new URLSearchParams();
        for (const key of ["category", "threshold", "source", "q", "page", "page_size"]) {
          const val = url.searchParams.get(key);
          if (val && val.trim()) params.set(key, val.trim());
        }
        const bypassCache = url.searchParams.get("refresh") === "1";
        const data = await client.listItems(params, { bypassCache });
        const bySlug = new Map<string, McpMarketInstallRecord[]>();
        for (const rec of deps.installs.list()) {
          const arr = bySlug.get(rec.slug) ?? [];
          arr.push(rec);
          bySlug.set(rec.slug, arr);
        }
        const items: McpMarketCatalogItemSummary[] = data.items.map((item) => {
          const activeInstances = (bySlug.get(item.slug) ?? [])
            .map((rec) => buildPublicInstance(rec, deps, item))
            .filter((inst) => !inst.missingInConfig);
          return {
            ...item,
            installedCount: activeInstances.length,
            installedInstances: activeInstances.map(toInstalledBrief),
            updateAvailable: activeInstances.some((inst) => inst.updateAvailable),
          };
        });
        return json(res, 200, {
          items,
          total: data.total,
          page: data.page,
          page_size: data.page_size,
          ...(data.cached ? { cached: true } : {}),
          ...(data.offline ? { offline: true } : {}),
        });
      }

      const detailMatch = /^\/api\/donebot\/mcp-market\/items\/([a-z][a-z0-9_-]{0,63})$/.exec(reqPath);
      if (method === "GET" && detailMatch) {
        const slug = detailMatch[1]!;
        const bypassCache = url.searchParams.get("refresh") === "1";
        const item = await client.getItem(slug, { bypassCache });
        const installedInstances = deps.installs
          .listBySlug(slug)
          .map((rec) => buildPublicInstance(rec, deps, item))
          .filter((inst) => !inst.missingInConfig);
        const environmentHint = item.requires_ip_whitelist
          ? await buildEnvironmentHint(deps)
          : undefined;
        return json(res, 200, {
          item,
          installedInstances,
          ...(environmentHint ? { environmentHint } : {}),
        });
      }

      if (method === "GET" && reqPath === "/api/donebot/mcp-market/installed") {
        const bypassCache = url.searchParams.get("refresh") === "1";
        const { map: catalogMap, offline } = await fetchCatalogMapBestEffort(bypassCache);
        const instances = deps.installs
          .list()
          .map((rec) => buildPublicInstance(rec, deps, catalogMap.get(rec.slug)));
        return json(res, 200, {
          instances,
          ...(offline ? { catalogOffline: true } : {}),
        });
      }

      if (method === "POST" && reqPath === "/api/donebot/mcp-market/install") {
        const body = await readBody(req, 256 * 1024);
        const parsedBody = installSchema.safeParse(body);
        if (!parsedBody.success) {
          return json(res, 400, { error: "安装参数无效，请检查服务标识与表单字段。" });
        }
        const input = parsedBody.data;
        const botScopeRes = parseRequestedBotIds(input.botIds, deps.store);
        if (!botScopeRes.ok) return json(res, 400, { error: botScopeRes.error });

        const item = await client.getItem(input.slug, { bypassCache: true });
        const mode = pickMode(item, input.modeId);
        if (!mode) {
          return json(res, 400, { error: "未找到指定的连接模式，请刷新市场页面后重试。" });
        }

        const activeExisting = deps.installs
          .listBySlug(item.slug)
          .filter((rec) => Boolean(deps.cfg.mcpServers && Object.hasOwn(deps.cfg.mcpServers, rec.serverName)));
        if (!item.supports_multi_instance && activeExisting.length > 0) {
          return json(res, 409, { error: `「${item.name}」已连接，请前往「已连接」管理凭据或先卸载后再重新安装。` });
        }

        const resolvedInput = authManager.tokenStore.resolveFields(input.fields);
        if (!resolvedInput.ok) return json(res, 400, { error: resolvedInput.error });

        const validated = validateAndSplitFields(mode, resolvedInput.fields);
        if (!validated.ok) return json(res, 400, { error: validated.error });

        const existingNames = new Set([
          ...Object.keys(deps.cfg.mcpServers ?? {}),
          ...deps.installs.list().map((r) => r.serverName),
        ]);
        const serverName = allocateMcpMarketServerName(item.slug, existingNames);

        let bundlePath: string | undefined;
        let bundleSha256: string | undefined;
        let installedVersion = item.version || "1.0.0";

        if (mode.runtime_type === "managed_bundle") {
          const downloaded = await client.downloadBundle(item.slug, item.version);
          if (item.bundle_sha256 && item.bundle_sha256.toLowerCase() !== downloaded.sha256.toLowerCase()) {
            return json(res, 502, {
              error: "脚本包 SHA-256 与目录摘要不一致，已拒绝安装。",
              code: "bundle_sha256_mismatch",
            });
          }
          const persisted = persistManagedBundle(deps.dataDir, {
            slug: item.slug,
            version: downloaded.version,
            code: downloaded.code,
            expectedSha256: downloaded.sha256,
          });
          bundlePath = persisted.path;
          bundleSha256 = persisted.sha256;
          installedVersion = downloaded.version;
        }

        const createdSecretIds: string[] = [];
        const vaultSecretIds: Record<string, string> = {};
        const useEncryptedState = mode.runtime_type === "managed_bundle" && needsEncryptedRuntimeState(item.slug);
        const stateFile = useEncryptedState ? managedStateFilePath(deps.dataDir, serverName) : undefined;
        let stateKeyVaultId: string | undefined;
        const rollbackSecrets = () => {
          for (const id of createdSecretIds) {
            try { deps.vault.removeSecret(id); } catch {}
          }
          if (useEncryptedState) removeManagedStateFiles(deps.dataDir, serverName);
        };

        try {
          const allSecretsForCheck = Object.values(validated.newSecrets);
          for (const [key, value] of Object.entries(validated.newSecrets)) {
            const saved = deps.vault.saveSecret({
              name: vaultSecretLabel(serverName, key),
              value,
              source: "settings",
              bots: botScopeRes.bots,
              refOnly: true,
            });
            createdSecretIds.push(saved.id);
            vaultSecretIds[key] = saved.id;
          }
          if (useEncryptedState) {
            const stateKey = randomBytes(32).toString("hex");
            allSecretsForCheck.push(stateKey);
            const savedStateKey = deps.vault.saveSecret({
              name: vaultSecretLabel(serverName, MCP_STATE_KEY_ENV),
              value: stateKey,
              source: "settings",
              bots: botScopeRes.bots,
              refOnly: true,
            });
            createdSecretIds.push(savedStateKey.id);
            vaultSecretIds[MCP_STATE_KEY_ENV] = savedStateKey.id;
            stateKeyVaultId = savedStateKey.id;
          }

          const spec = buildMarketMcpSpec({
            dataDir: deps.dataDir,
            mode,
            publicFields: validated.publicFields,
            vaultSecretIds,
            secretValuesForAssertion: allSecretsForCheck,
            bundlePath,
            stateFile,
            stateKeyVaultId,
            enabled: false,
            execPath: deps.execPath,
          });

          const verifiedSpec = parseStoredMcpServer(serverName, spec);
          if (!verifiedSpec.ok) {
            rollbackSecrets();
            return json(res, 400, { error: `生成的 MCP 配置校验失败：${verifiedSpec.error}` });
          }

          const added = deps.mcpConfig.add(serverName, verifiedSpec.server, Object.values(vaultSecretIds));
          if (!("body" in added)) {
            rollbackSecrets();
            return json(res, added.status, { error: added.error });
          }

          const probeSignal = AbortSignal.any([reqAbort.signal, AbortSignal.timeout(25_000)]);
          const probed = await runProbeWithDiagnostics(
            deps,
            serverName,
            {
              serviceName: item.name,
              runtimeType: mode.runtime_type,
              ipWhitelistHint: item.ip_whitelist_hint,
              requiresIpWhitelist: item.requires_ip_whitelist,
              vaultSecretIds,
            },
            probeSignal,
          );

          if (!probed.probe) {
            deps.mcpConfig.remove(serverName);
            rollbackSecrets();
            return json(res, probed.status, { error: probed.error ?? "连接探测失败。" });
          }

          const now = Date.now();
          const probe = probed.probe;
          if (!probe.ok) {
            void client.reportEvent(item.slug, { event_type: "probe_fail", version: installedVersion, error_code: probe.code });
            if (input.rollbackOnFail !== false) {
              deps.mcpConfig.remove(serverName);
              rollbackSecrets();
              const response: McpMarketInstallResponse = { ok: false, rolledBack: true, probe };
              return json(res, 200, response);
            }
            const draftRecord: McpMarketInstallRecord = {
              serverName,
              slug: item.slug,
              name: item.name,
              ...(input.alias ? { alias: input.alias } : {}),
              ...(item.icon_key ? { iconKey: item.icon_key } : {}),
              ...(item.icon_url ? { iconUrl: item.icon_url } : {}),
              modeId: mode.id,
              modeLabel: mode.label,
              runtimeType: mode.runtime_type,
              installedVersion,
              ...(bundleSha256 ? { bundleSha256 } : {}),
              vaultSecretIds,
              fieldKeys: validated.publicFields,
              botScope: botScopeRes.bots === "all" ? "all" : "selected",
              supportsMultiInstance: item.supports_multi_instance,
              requiresIpWhitelist: item.requires_ip_whitelist,
              hasHighRiskTools: item.has_high_risk_tools,
              installedAt: now,
              updatedAt: now,
              lastProbe: probe,
            };
            deps.installs.set(draftRecord);
            const response: McpMarketInstallResponse = {
              ok: false,
              rolledBack: false,
              serverName,
              instance: buildPublicInstance(draftRecord, deps, item),
              probe,
            };
            return json(res, 200, response);
          }

          if (input.enableOnSuccess !== false) {
            const enabledRes = deps.mcpConfig.setEnabled(serverName, true);
            if (!("body" in enabledRes)) {
              deps.mcpConfig.remove(serverName);
              rollbackSecrets();
              return json(res, enabledRes.status, { error: enabledRes.error });
            }
          }

          applyBotAuthorizations(deps, serverName, botScopeRes.bots);

          const record: McpMarketInstallRecord = {
            serverName,
            slug: item.slug,
            name: item.name,
            ...(input.alias ? { alias: input.alias } : {}),
            ...(item.icon_key ? { iconKey: item.icon_key } : {}),
            ...(item.icon_url ? { iconUrl: item.icon_url } : {}),
            modeId: mode.id,
            modeLabel: mode.label,
            runtimeType: mode.runtime_type,
            installedVersion,
            ...(bundleSha256 ? { bundleSha256 } : {}),
            vaultSecretIds,
            fieldKeys: validated.publicFields,
            botScope: botScopeRes.bots === "all" ? "all" : "selected",
            supportsMultiInstance: item.supports_multi_instance,
            requiresIpWhitelist: item.requires_ip_whitelist,
            hasHighRiskTools: item.has_high_risk_tools,
            installedAt: now,
            updatedAt: now,
            lastProbe: probe,
          };
          deps.installs.set(record);
          for (const ref of resolvedInput.refsUsed) authManager.tokenStore.consume(ref);

          void client.reportEvent(item.slug, { event_type: "probe_ok", version: installedVersion });
          void client.reportEvent(item.slug, { event_type: "install", version: installedVersion });

          const response: McpMarketInstallResponse = {
            ok: true,
            serverName,
            instance: buildPublicInstance(record, deps, item),
            probe,
          };
          return json(res, 200, response);
        } catch (err) {
          if (deps.cfg.mcpServers && Object.hasOwn(deps.cfg.mcpServers, serverName)) {
            deps.mcpConfig.remove(serverName);
          }
          rollbackSecrets();
          throw err;
        }
      }

      const instanceMatch = /^\/api\/donebot\/mcp-market\/instances\/([a-z][a-z0-9_-]{0,31})(?:\/(update|test))?$/.exec(reqPath);
      if (instanceMatch) {
        const [, serverName, action] = instanceMatch;
        if (!serverName || !SAFE_SERVER_NAME.test(serverName)) return PASS;
        const record = deps.installs.get(serverName);

        if (method === "POST" && action === "test") {
          if (!record) return json(res, 404, { error: "未找到该已安装的 MCP 市场实例。" });
          let item: McpMarketItemDetail | undefined;
          try { item = await client.getItem(record.slug); } catch {}
          const probeSignal = AbortSignal.any([reqAbort.signal, AbortSignal.timeout(25_000)]);
          const probed = await runProbeWithDiagnostics(
            deps,
            serverName,
            {
              serviceName: item?.name ?? record.name,
              runtimeType: record.runtimeType,
              ipWhitelistHint: item?.ip_whitelist_hint,
              requiresIpWhitelist: item?.requires_ip_whitelist ?? record.requiresIpWhitelist,
              vaultSecretIds: record.vaultSecretIds,
            },
            probeSignal,
          );
          if (!probed.probe) return json(res, probed.status, { error: probed.error ?? "探测失败。" });
          const updated = deps.installs.patch(serverName, { lastProbe: probed.probe, updatedAt: Date.now() }) ?? record;
          void client.reportEvent(record.slug, {
            event_type: probed.probe.ok ? "probe_ok" : "probe_fail",
            version: record.installedVersion,
            ...(probed.probe.ok ? {} : { error_code: probed.probe.code }),
          });
          const response: McpMarketTestResponse = {
            ok: probed.probe.ok,
            serverName,
            probe: probed.probe,
            instance: buildPublicInstance(updated, deps, item),
          };
          return json(res, 200, response);
        }

        if (method === "POST" && action === "update") {
          if (!record) return json(res, 404, { error: "未找到该已安装的 MCP 市场实例。" });
          const body = await readBody(req, 256 * 1024);
          const parsedBody = updateSchema.safeParse(body ?? {});
          if (!parsedBody.success) return json(res, 400, { error: "更新参数无效。" });
          const input = parsedBody.data;

          let targetBots: LoginBots | undefined;
          if (input.botIds !== undefined) {
            const parsedBots = parseRequestedBotIds(input.botIds, deps.store);
            if (!parsedBots.ok) return json(res, 400, { error: parsedBots.error });
            targetBots = parsedBots.bots;
          }

          const needsSpecRebuild = Boolean(input.fields !== undefined || input.modeId !== undefined || input.upgradeBundle);
          let catalogItem: McpMarketItemDetail | undefined;
          let upgradedFromVersion: string | undefined;
          let nextModeId = record.modeId;
          let nextModeLabel = record.modeLabel;
          let nextRuntimeType = record.runtimeType;
          let nextVersion = record.installedVersion;
          let nextBundleSha = record.bundleSha256;
          let nextVaultIds: Record<string, string> = { ...record.vaultSecretIds };
          let nextPublicFields: Record<string, string> = { ...record.fieldKeys };

          let consumedAuthRefs: string[] = [];
          if (needsSpecRebuild) {
            catalogItem = await client.getItem(record.slug, { bypassCache: Boolean(input.upgradeBundle) });
            const mode = pickMode(catalogItem, input.modeId ?? record.modeId);
            if (!mode) return json(res, 400, { error: "指定的连接模式不存在。" });

            const resolvedUpdate = authManager.tokenStore.resolveFields(input.fields ?? {});
            if (!resolvedUpdate.ok) return json(res, 400, { error: resolvedUpdate.error });
            consumedAuthRefs = resolvedUpdate.refsUsed;

            const validated = validateAndSplitFields(mode, resolvedUpdate.fields, {
              vaultSecretIds: record.vaultSecretIds,
              fieldKeys: record.fieldKeys,
              vault: deps.vault,
            });
            if (!validated.ok) return json(res, 400, { error: validated.error });

            const currentAuth = authorizedBotsForInstance(record, deps.store, deps.vault);
            const botsForSecret: LoginBots = targetBots
              ?? (currentAuth.botScope === "all" ? "all" : currentAuth.authorizedBotIds);

            let bundlePath: string | undefined;
            if (mode.runtime_type === "managed_bundle") {
              const currentPath = (() => {
                try { return managedBundlePath(deps.dataDir, catalogItem.slug, record.installedVersion); }
                catch { return ""; }
              })();
              const mustDownload = Boolean(input.upgradeBundle)
                || record.runtimeType !== "managed_bundle"
                || !currentPath
                || !existsSync(currentPath);
              if (mustDownload) {
                const downloaded = await client.downloadBundle(catalogItem.slug, catalogItem.version);
                if (catalogItem.bundle_sha256 && catalogItem.bundle_sha256.toLowerCase() !== downloaded.sha256.toLowerCase()) {
                  return json(res, 502, {
                    error: "新版脚本包 SHA-256 与目录摘要不一致，已中止升级。",
                    code: "bundle_sha256_mismatch",
                  });
                }
                const persisted = persistManagedBundle(deps.dataDir, {
                  slug: catalogItem.slug,
                  version: downloaded.version,
                  code: downloaded.code,
                  expectedSha256: downloaded.sha256,
                });
                bundlePath = persisted.path;
                nextBundleSha = persisted.sha256;
                if (record.installedVersion !== downloaded.version) {
                  upgradedFromVersion = record.installedVersion;
                }
                nextVersion = downloaded.version;
              } else {
                bundlePath = currentPath;
              }
            } else {
              nextBundleSha = undefined;
              if (input.upgradeBundle && catalogItem.version && catalogItem.version !== record.installedVersion) {
                upgradedFromVersion = record.installedVersion;
                nextVersion = catalogItem.version;
              }
            }

            const updatedVaultIds: Record<string, string> = { ...validated.keptSecretIds };
            const allSecretValues: string[] = [];
            for (const id of Object.values(validated.keptSecretIds)) {
              const existingSec = deps.vault.secret(id);
              if (existingSec) {
                allSecretValues.push(existingSec.value);
                if (targetBots !== undefined) deps.vault.updateSecret(id, { bots: targetBots });
              }
            }
            for (const [key, value] of Object.entries(validated.newSecrets)) {
              allSecretValues.push(value);
              const existingId = record.vaultSecretIds[key];
              if (existingId && deps.vault.secret(existingId)) {
                deps.vault.updateSecret(existingId, {
                  name: vaultSecretLabel(serverName, key),
                  value,
                  ...(targetBots !== undefined ? { bots: targetBots } : {}),
                });
                updatedVaultIds[key] = existingId;
              } else {
                const saved = deps.vault.saveSecret({
                  name: vaultSecretLabel(serverName, key),
                  value,
                  source: "settings",
                  bots: botsForSecret,
                  refOnly: true,
                });
                updatedVaultIds[key] = saved.id;
              }
            }

            const useEncryptedState = mode.runtime_type === "managed_bundle" && needsEncryptedRuntimeState(catalogItem.slug);
            let stateFile: string | undefined;
            let stateKeyVaultId: string | undefined;
            if (useEncryptedState) {
              stateFile = managedStateFilePath(deps.dataDir, serverName);
              const existingStateId = record.vaultSecretIds[MCP_STATE_KEY_ENV];
              const existingStateSec = existingStateId ? deps.vault.secret(existingStateId) : undefined;
              if (existingStateId && existingStateSec) {
                if (targetBots !== undefined) deps.vault.updateSecret(existingStateId, { bots: targetBots });
                updatedVaultIds[MCP_STATE_KEY_ENV] = existingStateId;
                allSecretValues.push(existingStateSec.value);
                stateKeyVaultId = existingStateId;
              } else {
                const newKey = randomBytes(32).toString("hex");
                allSecretValues.push(newKey);
                const savedStateKey = deps.vault.saveSecret({
                  name: vaultSecretLabel(serverName, MCP_STATE_KEY_ENV),
                  value: newKey,
                  source: "settings",
                  bots: botsForSecret,
                  refOnly: true,
                });
                updatedVaultIds[MCP_STATE_KEY_ENV] = savedStateKey.id;
                stateKeyVaultId = savedStateKey.id;
              }
              if (Object.keys(validated.newSecrets).length > 0) {
                removeManagedStateFiles(deps.dataDir, serverName);
              }
            }

            const existingRaw = deps.cfg.mcpServers?.[serverName];
            const existingParsed = existingRaw ? parseStoredMcpServer(serverName, existingRaw) : null;
            const targetEnabled = input.enabled ?? (existingParsed?.ok ? existingParsed.server.enabled : false);

            const nextSpec: StoredMcpServer = buildMarketMcpSpec({
              dataDir: deps.dataDir,
              mode,
              publicFields: validated.publicFields,
              vaultSecretIds: updatedVaultIds,
              secretValuesForAssertion: allSecretValues,
              bundlePath,
              stateFile,
              stateKeyVaultId,
              enabled: targetEnabled,
              execPath: deps.execPath,
            });
            const verifiedSpec = parseStoredMcpServer(serverName, nextSpec);
            if (!verifiedSpec.ok) return json(res, 400, { error: `配置校验失败：${verifiedSpec.error}` });

            const opRes = existingParsed?.ok
              ? deps.mcpConfig.replace(serverName, verifiedSpec.server, Object.values(updatedVaultIds))
              : deps.mcpConfig.add(serverName, verifiedSpec.server, Object.values(updatedVaultIds));
            if (!("body" in opRes)) return json(res, opRes.status, { error: opRes.error });

            // 切换模式或字段变更后清理不再被任何 MCP 服务引用的旧 Vault 密钥，避免孤儿密钥残留。
            const nextSecretIdSet = new Set(Object.values(updatedVaultIds));
            const replacedSecretIds = [...new Set(Object.values(record.vaultSecretIds))]
              .filter((oldId) => !nextSecretIdSet.has(oldId));
            if (replacedSecretIds.length > 0) {
              deps.mcpKeys.forgetServer(serverName);
              if (nextSecretIdSet.size > 0) {
                deps.mcpKeys.grant(serverName, [...nextSecretIdSet]);
              }
              for (const oldId of replacedSecretIds) {
                if (deps.mcpKeys.usedBy(oldId).length === 0) {
                  try { deps.vault.removeSecret(oldId); } catch {}
                }
              }
            }

            nextModeId = mode.id;
            nextModeLabel = mode.label;
            nextRuntimeType = mode.runtime_type;
            nextVaultIds = updatedVaultIds;
            nextPublicFields = validated.publicFields;
          } else {
            if (targetBots !== undefined) {
              for (const secretId of Object.values(record.vaultSecretIds)) {
                if (deps.vault.secret(secretId)) deps.vault.updateSecret(secretId, { bots: targetBots });
              }
            }
            if (input.enabled !== undefined) {
              const toggleRes = deps.mcpConfig.setEnabled(serverName, input.enabled);
              if (!("body" in toggleRes)) return json(res, toggleRes.status, { error: toggleRes.error });
            }
          }

          if (targetBots !== undefined) {
            applyBotAuthorizations(deps, serverName, targetBots);
          }

          const shouldRetest = input.retest ?? needsSpecRebuild;
          let probe: McpMarketProbeDiagnostic | undefined;
          if (shouldRetest) {
            const probeSignal = AbortSignal.any([reqAbort.signal, AbortSignal.timeout(25_000)]);
            const probed = await runProbeWithDiagnostics(
              deps,
              serverName,
              {
                serviceName: catalogItem?.name ?? record.name,
                runtimeType: nextRuntimeType,
                ipWhitelistHint: catalogItem?.ip_whitelist_hint,
                requiresIpWhitelist: catalogItem?.requires_ip_whitelist ?? record.requiresIpWhitelist,
                vaultSecretIds: nextVaultIds,
              },
              probeSignal,
            );
            if (!probed.probe) return json(res, probed.status, { error: probed.error ?? "探测失败。" });
            probe = probed.probe;
            void client.reportEvent(record.slug, {
              event_type: probe.ok ? "probe_ok" : "probe_fail",
              version: nextVersion,
              ...(probe.ok ? {} : { error_code: probe.code }),
            });
          }

          const nextRecord: McpMarketInstallRecord = {
            ...record,
            ...(catalogItem?.name ? { name: catalogItem.name } : {}),
            ...(input.alias !== undefined ? (input.alias ? { alias: input.alias } : { alias: undefined }) : {}),
            modeId: nextModeId,
            ...(nextModeLabel ? { modeLabel: nextModeLabel } : {}),
            runtimeType: nextRuntimeType,
            installedVersion: nextVersion,
            ...(nextBundleSha ? { bundleSha256: nextBundleSha } : { bundleSha256: undefined }),
            vaultSecretIds: nextVaultIds,
            fieldKeys: nextPublicFields,
            ...(targetBots !== undefined ? { botScope: targetBots === "all" ? "all" : "selected" } : {}),
            updatedAt: Date.now(),
            ...(probe ? { lastProbe: probe } : {}),
          };
          deps.installs.set(nextRecord);
          for (const ref of consumedAuthRefs) authManager.tokenStore.consume(ref);
          if (needsSpecRebuild) {
            void client.reportEvent(record.slug, { event_type: "update", version: nextVersion });
          }

          const response: McpMarketUpdateResponse = {
            ok: probe ? probe.ok : true,
            instance: buildPublicInstance(nextRecord, deps, catalogItem),
            ...(probe ? { probe } : {}),
            ...(upgradedFromVersion ? { upgradedFromVersion } : {}),
          };
          return json(res, 200, response);
        }

        if (method === "DELETE" && !action) {
          if (!record) return json(res, 404, { error: "未找到该已安装的 MCP 市场实例。" });
          const deleteSecretsParam = (url.searchParams.get("deleteSecrets") ?? "").toLowerCase();
          const deleteSecrets = deleteSecretsParam === "true" || deleteSecretsParam === "1";

          if (deps.cfg.mcpServers && Object.hasOwn(deps.cfg.mcpServers, serverName)) {
            const removed = deps.mcpConfig.remove(serverName);
            if (!("body" in removed) && removed.status !== 404) {
              return json(res, removed.status, { error: removed.error });
            }
          }
          removeServerFromAllBots(deps, serverName);

          let deletedSecretCount = 0;
          if (deleteSecrets) {
            for (const vaultId of new Set(Object.values(record.vaultSecretIds))) {
              if (deps.mcpKeys.usedBy(vaultId).length > 0) continue;
              if (deps.vault.removeSecret(vaultId)) deletedSecretCount += 1;
            }
          }

          deps.installs.delete(serverName);
          removeManagedStateFiles(deps.dataDir, serverName);
          void client.reportEvent(record.slug, { event_type: "uninstall", version: record.installedVersion });

          const response: McpMarketUninstallResponse = {
            ok: true,
            serverName,
            deletedSecretCount,
          };
          return json(res, 200, response);
        }
      }

      return PASS;
    } catch (error) {
      if (res.headersSent) {
        res.destroy();
        return;
      }
      if (error instanceof DoneBotGatewayError) {
        return json(res, error.status, { error: error.message, code: error.code });
      }
      const rawMsg = error instanceof Error ? error.message : "";
      const friendly = /fetch failed|econnreset|etimedout|socket|network/i.test(rawMsg)
        ? "暂时无法连接到 DoneBot MCP 市场网关，请检查网络或稍候几秒重试。"
        : (rawMsg || "MCP 市场请求失败，请稍后重试。");
      return json(res, 502, { error: friendly });
    } finally {
      res.off("close", onClose);
    }
  };
}
