import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname } from "node:path";
import { z } from "zod";
import type {
  McpMarketModeRuntimeType,
  McpMarketProbeDiagnostic,
} from "../../shared/donebot-mcp-market.ts";
import { importedMcpServerName } from "../../shared/mcp-name.ts";
import { writeFileAtomic } from "../atomic.ts";
import { mcpServerNameError } from "../mcp-registry.ts";

/** 仅保存非敏感元数据与 Vault 引用 ID，绝不存储任何 secret=true 字段的明文值。 */
export interface McpMarketInstallRecord {
  serverName: string;
  slug: string;
  name: string;
  alias?: string;
  iconKey?: string;
  iconUrl?: string;
  modeId: string;
  modeLabel?: string;
  runtimeType: McpMarketModeRuntimeType;
  installedVersion: string;
  bundleSha256?: string;
  /** 字段 key -> Vault secret UUID */
  vaultSecretIds: Record<string, string>;
  /** 仅保存非密文字段值（secret=false），严禁写入任何敏感字段值 */
  fieldKeys: Record<string, string>;
  botScope: "all" | "selected";
  supportsMultiInstance?: boolean;
  requiresIpWhitelist?: boolean;
  hasHighRiskTools?: boolean;
  installedAt: number;
  updatedAt: number;
  lastProbe?: McpMarketProbeDiagnostic;
}

const probeToolSchema = z.object({
  name: z.string().min(1).max(200),
  description: z.string().max(500).optional(),
});

const probeSchema = z.object({
  ok: z.boolean(),
  code: z.enum([
    "ok",
    "auth_invalid",
    "signature_error",
    "ip_whitelist",
    "permission_denied",
    "quota_exceeded",
    "network_timeout",
    "network_unreachable",
    "bundle_verify_failed",
    "missing_vault_key",
    "protocol_error",
    "spawn_failed",
    "unknown",
  ]),
  title: z.string().max(120),
  message: z.string().max(1000),
  suggestions: z.array(z.string().max(300)).max(10),
  tools: z.array(probeToolSchema).max(100).optional(),
  toolCount: z.number().int().nonnegative().optional(),
  httpStatus: z.number().int().optional(),
  probedAt: z.number().finite(),
});

const recordSchema = z.object({
  serverName: z.string().min(1).max(32),
  slug: z.string().min(1).max(64),
  name: z.string().min(1).max(120),
  alias: z.string().max(60).optional(),
  iconKey: z.string().max(80).optional(),
  iconUrl: z.string().max(512).optional(),
  modeId: z.string().min(1).max(64),
  modeLabel: z.string().max(120).optional(),
  runtimeType: z.enum(["remote_http", "managed_bundle"]),
  installedVersion: z.string().min(1).max(64),
  bundleSha256: z.string().max(128).optional(),
  vaultSecretIds: z.record(z.string(), z.string().min(1).max(128)),
  fieldKeys: z.record(z.string(), z.string().max(4096)),
  botScope: z.enum(["all", "selected"]).default("all"),
  supportsMultiInstance: z.boolean().optional(),
  requiresIpWhitelist: z.boolean().optional(),
  hasHighRiskTools: z.boolean().optional(),
  installedAt: z.number().finite(),
  updatedAt: z.number().finite(),
  lastProbe: probeSchema.optional(),
});

const fileSchema = z.object({
  version: z.literal(1),
  records: z.record(z.string(), recordSchema),
});

export function allocateMcpMarketServerName(slug: string, existingNames: ReadonlySet<string>): string {
  const base = importedMcpServerName(slug) || "mcp-market";
  if (!existingNames.has(base) && mcpServerNameError(base) === null) return base;
  for (let n = 2; n <= 99; n += 1) {
    const suffix = `-${n}`;
    const trimmed = base.slice(0, 32 - suffix.length).replace(/[-_]+$/u, "") || "mcp";
    const candidate = `${trimmed}${suffix}`;
    if (!existingNames.has(candidate) && mcpServerNameError(candidate) === null) return candidate;
  }
  throw new Error("该 MCP 服务的实例数量已达上限（99 个）。");
}

export class DoneBotMcpMarketInstallStore {
  private readonly filePath: string;
  private records = new Map<string, McpMarketInstallRecord>();
  private loaded = false;

  constructor(filePath: string) {
    this.filePath = filePath;
  }

  private ensureLoaded(): void {
    if (this.loaded) return;
    this.loaded = true;
    try {
      if (!existsSync(this.filePath)) return;
      const raw = JSON.parse(readFileSync(this.filePath, "utf8")) as unknown;
      const parsed = fileSchema.safeParse(raw);
      if (!parsed.success) return;
      for (const [serverName, rec] of Object.entries(parsed.data.records)) {
        this.records.set(serverName, rec);
      }
    } catch {
      // Corrupt metadata degrades safely to empty map without blocking startup.
    }
  }

  private persist(): void {
    mkdirSync(dirname(this.filePath), { recursive: true, mode: 0o700 });
    const payload = {
      version: 1 as const,
      records: Object.fromEntries(this.records.entries()),
    };
    writeFileAtomic(this.filePath, JSON.stringify(payload, null, 2), { mode: 0o600 });
  }

  list(): McpMarketInstallRecord[] {
    this.ensureLoaded();
    return [...this.records.values()].sort((a, b) => b.installedAt - a.installedAt);
  }

  get(serverName: string): McpMarketInstallRecord | undefined {
    const key = serverName.trim();
    if (!key) return undefined;
    this.ensureLoaded();
    return this.records.get(key);
  }

  listBySlug(slug: string): McpMarketInstallRecord[] {
    this.ensureLoaded();
    return [...this.records.values()]
      .filter((rec) => rec.slug === slug)
      .sort((a, b) => a.installedAt - b.installedAt);
  }

  set(record: McpMarketInstallRecord): void {
    this.ensureLoaded();
    this.records.set(record.serverName, record);
    this.persist();
  }

  patch(serverName: string, update: Partial<Omit<McpMarketInstallRecord, "serverName">>): McpMarketInstallRecord | undefined {
    this.ensureLoaded();
    const current = this.records.get(serverName);
    if (!current) return undefined;
    const next: McpMarketInstallRecord = { ...current, ...update, serverName };
    this.records.set(serverName, next);
    this.persist();
    return next;
  }

  delete(serverName: string): boolean {
    this.ensureLoaded();
    if (!this.records.delete(serverName)) return false;
    this.persist();
    return true;
  }
}
