import { createHash } from "node:crypto";
import type {
  McpMarketCategory,
  McpMarketEventType,
  McpMarketItemDetail,
  McpMarketItemSummary,
} from "../../shared/donebot-mcp-market.ts";
import { fetchWithTransientGetRetry, type CollabGatewayTransport } from "./collab-gateway.ts";
import { DoneBotGatewayError } from "./gateway.ts";

export const MAX_MCP_BUNDLE_BYTES = 2 * 1024 * 1024;
const CACHE_FRESH_MS = 60_000;
const CACHE_STALE_MS = 10 * 60_000;
const SHA256_HEX = /^[0-9a-f]{64}$/i;
const SAFE_SLUG = /^[a-z][a-z0-9_-]{0,63}$/;

interface CacheEntry<T> {
  value: T;
  fetchedAt: number;
  origin: string;
}

export interface DownloadedMcpBundle {
  code: string;
  sha256: string;
  version: string;
  bytes: number;
}

export interface GatewayMcpCategoriesResult {
  categories: McpMarketCategory[];
  cached?: boolean;
  offline?: boolean;
}

export interface GatewayMcpItemsResult {
  items: McpMarketItemSummary[];
  total: number;
  page: number;
  page_size: number;
  cached?: boolean;
  offline?: boolean;
}

function extractMcpMarketError(value: unknown, status: number, fallback: string): string {
  if (status === 429) return "请求过于频繁，请稍候几秒再试。";
  if (value && typeof value === "object") {
    const rec = value as { message?: unknown; error?: unknown };
    if (typeof rec.message === "string" && rec.message.trim()) return rec.message.trim();
    if (typeof rec.error === "string" && rec.error.trim()) return rec.error.trim();
  }
  return status === 401 ? "登录或安装凭据已失效，请重新登录 DoneBot 账号。" : fallback;
}

function isOfflineFallbackError(error: unknown): boolean {
  if (error instanceof DoneBotGatewayError) {
    return error.status === 502 || error.status === 503 || error.status === 504 || error.code.includes("network");
  }
  const msg = error instanceof Error ? error.message : String(error ?? "");
  return /fetch failed|network|timeout|econnreset|econnrefused|enotfound|etimedout|socket/i.test(msg);
}

async function resolveAuthRequest(ctx: CollabGatewayTransport): Promise<{
  epoch: number;
  prefix: string;
  headers: Record<string, string>;
}> {
  const epoch = ctx.epoch();
  const session = await ctx.validSession();
  ctx.checkEpoch(epoch);
  const isInstallation = session.mode === "installation";
  const token = isInstallation ? session.credential : session.accessToken;
  if (!token) {
    throw new DoneBotGatewayError(401, "mcp_market_login_required", "请先登录 DoneBot 账号后再访问 MCP 市场。");
  }
  const prefix = isInstallation ? "/v1/donebot/runtime/mcp-market" : "/api/v1/donebot/mcp-market";
  const headers: Record<string, string> = {
    authorization: `Bearer ${token}`,
    ...(session.installationId ? { "X-DoneBot-Installation": session.installationId } : {}),
  };
  return { epoch, prefix, headers };
}

async function mcpMarketJsonCall<T>(
  ctx: CollabGatewayTransport,
  path: string,
  method: string,
  body?: unknown,
  timeoutMs = 15_000,
): Promise<T> {
  const { epoch, prefix, headers } = await resolveAuthRequest(ctx);
  if (body !== undefined) headers["content-type"] = "application/json";
  const controller = new AbortController();
  ctx.controllers.add(controller);
  try {
    const response = await fetchWithTransientGetRetry(
      ctx.fetcher,
      `${ctx.origin}${prefix}${path}`,
      {
        method,
        redirect: "error",
        credentials: "omit",
        headers,
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      },
      controller,
      timeoutMs,
      () => ctx.checkEpoch(epoch),
    );
    const value = (await ctx.readGatewayJson(response)) as { code?: number; data?: unknown };
    ctx.checkEpoch(epoch);
    if (!response.ok || (value.code !== undefined && value.code !== 0)) {
      throw new DoneBotGatewayError(
        response.status,
        "mcp_market_request_failed",
        extractMcpMarketError(value, response.status, "MCP 市场请求失败，请稍后重试。"),
      );
    }
    return (value.code === 0 && "data" in value ? value.data : value) as T;
  } finally {
    ctx.controllers.delete(controller);
  }
}

async function readBoundedBytes(response: Response, maxBytes: number): Promise<Buffer> {
  const reader = response.body?.getReader();
  if (!reader) {
    const text = await response.text();
    const buf = Buffer.from(text, "utf8");
    if (buf.byteLength > maxBytes) {
      throw new DoneBotGatewayError(502, "bundle_too_large", "托管脚本包超过大小限制（2MB），已拒绝下载。");
    }
    return buf;
  }
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => {});
      throw new DoneBotGatewayError(502, "bundle_too_large", "托管脚本包超过大小限制（2MB），已拒绝下载。");
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}

export function createDoneBotMcpMarketClient(
  ctx: () => CollabGatewayTransport,
  options: { now?: () => number } = {},
) {
  const now = options.now ?? Date.now;
  let categoriesCache: CacheEntry<McpMarketCategory[]> | null = null;
  const itemsCache = new Map<string, CacheEntry<{ items: McpMarketItemSummary[]; total: number; page: number; page_size: number }>>();
  const detailCache = new Map<string, CacheEntry<McpMarketItemDetail>>();

  const freshEntry = <T,>(entry: CacheEntry<T> | undefined | null, origin: string): T | null =>
    entry && entry.origin === origin && now() - entry.fetchedAt < CACHE_FRESH_MS ? entry.value : null;

  const staleEntry = <T,>(entry: CacheEntry<T> | undefined | null, origin: string): T | null =>
    entry && entry.origin === origin && now() - entry.fetchedAt < CACHE_STALE_MS ? entry.value : null;

  return {
    clearCache(): void {
      categoriesCache = null;
      itemsCache.clear();
      detailCache.clear();
    },

    async listCategories(opts: { bypassCache?: boolean } = {}): Promise<GatewayMcpCategoriesResult> {
      const transport = ctx();
      if (!opts.bypassCache) {
        const hit = freshEntry(categoriesCache, transport.origin);
        if (hit) return { categories: hit, cached: true };
      }
      try {
        const data = await mcpMarketJsonCall<{ categories?: McpMarketCategory[] }>(transport, "/categories", "GET");
        const categories = Array.isArray(data?.categories) ? data.categories : [];
        categoriesCache = { value: categories, fetchedAt: now(), origin: transport.origin };
        return { categories };
      } catch (error) {
        if (isOfflineFallbackError(error)) {
          const fallback = staleEntry(categoriesCache, transport.origin);
          if (fallback) return { categories: fallback, cached: true, offline: true };
        }
        throw error;
      }
    },

    async listItems(
      params: URLSearchParams = new URLSearchParams(),
      opts: { bypassCache?: boolean } = {},
    ): Promise<GatewayMcpItemsResult> {
      const transport = ctx();
      const qs = params.toString();
      const cacheKey = qs || "__default__";
      if (!opts.bypassCache) {
        const hit = freshEntry(itemsCache.get(cacheKey), transport.origin);
        if (hit) return { ...hit, cached: true };
      }
      try {
        const data = await mcpMarketJsonCall<{
          items?: McpMarketItemSummary[];
          total?: number;
          page?: number;
          page_size?: number;
        }>(transport, `/items${qs ? `?${qs}` : ""}`, "GET");
        const normalized = {
          items: Array.isArray(data?.items) ? data.items : [],
          total: typeof data?.total === "number" ? data.total : (Array.isArray(data?.items) ? data.items.length : 0),
          page: typeof data?.page === "number" ? data.page : 1,
          page_size: typeof data?.page_size === "number" ? data.page_size : 50,
        };
        if (itemsCache.size >= 40) {
          const oldestKey = itemsCache.keys().next().value;
          if (oldestKey !== undefined) itemsCache.delete(oldestKey);
        }
        itemsCache.set(cacheKey, { value: normalized, fetchedAt: now(), origin: transport.origin });
        return normalized;
      } catch (error) {
        if (isOfflineFallbackError(error)) {
          const fallback = staleEntry(itemsCache.get(cacheKey), transport.origin);
          if (fallback) return { ...fallback, cached: true, offline: true };
        }
        throw error;
      }
    },

    async getItem(slug: string, opts: { bypassCache?: boolean } = {}): Promise<McpMarketItemDetail> {
      if (!SAFE_SLUG.test(slug)) {
        throw new DoneBotGatewayError(400, "invalid_slug", "无效的 MCP 服务标识。");
      }
      const transport = ctx();
      if (!opts.bypassCache) {
        const hit = freshEntry(detailCache.get(slug), transport.origin);
        if (hit) return hit;
      }
      try {
        const data = await mcpMarketJsonCall<{ item?: McpMarketItemDetail } | McpMarketItemDetail>(
          transport,
          `/items/${encodeURIComponent(slug)}`,
          "GET",
        );
        const item = data && typeof data === "object" && "item" in data && data.item
          ? data.item
          : (data as McpMarketItemDetail);
        if (!item || typeof item.slug !== "string") {
          throw new DoneBotGatewayError(502, "mcp_market_invalid_detail", "网关返回的 MCP 详情格式无效。");
        }
        if (detailCache.size >= 60) {
          const oldestKey = detailCache.keys().next().value;
          if (oldestKey !== undefined) detailCache.delete(oldestKey);
        }
        detailCache.set(slug, { value: item, fetchedAt: now(), origin: transport.origin });
        return item;
      } catch (error) {
        if (isOfflineFallbackError(error)) {
          const fallback = staleEntry(detailCache.get(slug), transport.origin);
          if (fallback) return fallback;
        }
        throw error;
      }
    },

    async downloadBundle(slug: string, version?: string): Promise<DownloadedMcpBundle> {
      if (!SAFE_SLUG.test(slug)) {
        throw new DoneBotGatewayError(400, "invalid_slug", "无效的 MCP 服务标识。");
      }
      const transport = ctx();
      const { epoch, prefix, headers } = await resolveAuthRequest(transport);
      headers.accept = "application/javascript, text/javascript, */*";
      const controller = new AbortController();
      transport.controllers.add(controller);
      const qs = version ? `?version=${encodeURIComponent(version)}` : "";
      try {
        const response = await fetchWithTransientGetRetry(
          transport.fetcher,
          `${transport.origin}${prefix}/items/${encodeURIComponent(slug)}/bundle${qs}`,
          { method: "GET", redirect: "error", credentials: "omit", headers },
          controller,
          30_000,
          () => transport.checkEpoch(epoch),
        );
        transport.checkEpoch(epoch);
        if (!response.ok) {
          let errBody: unknown;
          try { errBody = await transport.readGatewayJson(response); } catch {}
          throw new DoneBotGatewayError(
            response.status,
            "bundle_download_failed",
            extractMcpMarketError(errBody, response.status, "下载 MCP 托管脚本包失败，请稍后重试。"),
          );
        }
        const headerSha = (response.headers.get("x-bundle-sha256") ?? "").trim().toLowerCase();
        if (!SHA256_HEX.test(headerSha)) {
          await response.body?.cancel().catch(() => {});
          throw new DoneBotGatewayError(
            502,
            "bundle_sha256_missing",
            "网关未返回有效的脚本包校验摘要（X-Bundle-Sha256），已拒绝写入本地。",
          );
        }
        const bytes = await readBoundedBytes(response, MAX_MCP_BUNDLE_BYTES);
        transport.checkEpoch(epoch);
        if (bytes.byteLength === 0) {
          throw new DoneBotGatewayError(502, "bundle_empty", "下载的托管脚本包为空，已拒绝写入本地。");
        }
        const actualSha = createHash("sha256").update(bytes).digest("hex");
        if (actualSha !== headerSha) {
          throw new DoneBotGatewayError(
            502,
            "bundle_sha256_mismatch",
            "托管脚本包 SHA-256 完整性校验未通过，可能已被篡改或传输损坏，已拒绝落盘。",
          );
        }
        const resolvedVersion = (response.headers.get("x-bundle-version") ?? version ?? "").trim() || "1.0.0";
        return {
          code: bytes.toString("utf8"),
          sha256: actualSha,
          version: resolvedVersion,
          bytes: bytes.byteLength,
        };
      } finally {
        transport.controllers.delete(controller);
      }
    },

    async reportEvent(
      slug: string,
      payload: { event_type: McpMarketEventType; version?: string; error_code?: string },
    ): Promise<{ ok: boolean }> {
      if (!SAFE_SLUG.test(slug)) return { ok: false };
      try {
        return await mcpMarketJsonCall<{ ok: boolean }>(
          ctx(),
          `/items/${encodeURIComponent(slug)}/events`,
          "POST",
          payload,
          8_000,
        );
      } catch {
        return { ok: false };
      }
    },
  };
}

export type DoneBotMcpMarketClient = ReturnType<typeof createDoneBotMcpMarketClient>;
