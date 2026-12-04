import type {
  BlenderInstallAddonResponse,
  CreativeLocalSlug,
  DouyinCliDetectResponse,
  DouyinCliInstallResponse,
  DouyinLogoutRequest,
  DouyinQrCompleteRequest,
  DouyinQrCompleteResponse,
  DouyinQrStartRequest,
  DouyinQrStartResponse,
  DreaminaLoginStartRequest,
  DreaminaLoginStartResponse,
  DreaminaLoginStatusResponse,
  LocalCreativeDetectResponse,
  McpMarketCategoriesResponse,
  McpMarketInstallRequest,
  McpMarketInstallResponse,
  McpMarketInstalledResponse,
  McpMarketInstanceHealth,
  McpMarketItemDetailResponse,
  McpMarketItemsResponse,
  McpMarketSourceType,
  McpMarketTestResponse,
  McpMarketThresholdLevel,
  McpMarketToolRiskLevel,
  McpMarketUninstallResponse,
  McpMarketUpdateRequest,
  McpMarketUpdateResponse,
  McpOAuthManualExchangeRequest,
  McpOAuthManualExchangeResponse,
  McpOAuthStartRequest,
  McpOAuthStartResponse,
  McpOAuthStatusResponse,
  MijiaQrStartResponse,
  MijiaQrStatusResponse,
  QianchuanOAuthExchangeRequest,
  QianchuanOAuthExchangeResponse,
} from "../../shared/donebot-mcp-market";
import { intlLocale } from "@/lib/i18n";
import { api } from "@/state/api";
import { dtMcpMarket } from "./i18n/mcp-market";

export interface McpMarketListQuery {
  category?: string | number;
  threshold?: McpMarketThresholdLevel;
  source?: McpMarketSourceType;
  q?: string;
  page?: number;
  page_size?: number;
  refresh?: boolean;
}

export const mcpMarketApi = {
  listCategories(opts?: { refresh?: boolean }): Promise<McpMarketCategoriesResponse> {
    const suffix = opts?.refresh ? "?refresh=1" : "";
    return api<McpMarketCategoriesResponse>(`/api/donebot/mcp-market/categories${suffix}`);
  },

  listItems(params: McpMarketListQuery = {}): Promise<McpMarketItemsResponse> {
    const qs = new URLSearchParams();
    if (params.category !== undefined && params.category !== "" && params.category !== 0) {
      qs.set("category", String(params.category));
    }
    if (params.threshold) qs.set("threshold", params.threshold);
    if (params.source) qs.set("source", params.source);
    if (params.q?.trim()) qs.set("q", params.q.trim());
    if (params.page) qs.set("page", String(params.page));
    if (params.page_size) qs.set("page_size", String(params.page_size));
    if (params.refresh) qs.set("refresh", "1");
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return api<McpMarketItemsResponse>(`/api/donebot/mcp-market/items${suffix}`);
  },

  getItem(slug: string): Promise<McpMarketItemDetailResponse> {
    return api<McpMarketItemDetailResponse>(
      `/api/donebot/mcp-market/items/${encodeURIComponent(slug)}`,
    );
  },

  listInstalled(opts?: { refresh?: boolean }): Promise<McpMarketInstalledResponse> {
    const suffix = opts?.refresh ? "?refresh=1" : "";
    return api<McpMarketInstalledResponse>(`/api/donebot/mcp-market/installed${suffix}`);
  },

  install(payload: McpMarketInstallRequest): Promise<McpMarketInstallResponse> {
    return api<McpMarketInstallResponse>("/api/donebot/mcp-market/install", {
      method: "POST",
      body: JSON.stringify(payload),
      timeoutMs: 45_000,
    });
  },

  update(serverName: string, payload: McpMarketUpdateRequest): Promise<McpMarketUpdateResponse> {
    return api<McpMarketUpdateResponse>(
      `/api/donebot/mcp-market/instances/${encodeURIComponent(serverName)}/update`,
      {
        method: "POST",
        body: JSON.stringify(payload),
        timeoutMs: 45_000,
      },
    );
  },

  test(serverName: string): Promise<McpMarketTestResponse> {
    return api<McpMarketTestResponse>(
      `/api/donebot/mcp-market/instances/${encodeURIComponent(serverName)}/test`,
      {
        method: "POST",
        body: JSON.stringify({}),
        timeoutMs: 45_000,
      },
    );
  },

  uninstall(serverName: string, deleteSecrets = true): Promise<McpMarketUninstallResponse> {
    return api<McpMarketUninstallResponse>(
      `/api/donebot/mcp-market/instances/${encodeURIComponent(serverName)}?deleteSecrets=${deleteSecrets ? "true" : "false"}`,
      {
        method: "DELETE",
        timeoutMs: 25_000,
      },
    );
  },

  startMijiaQr(): Promise<MijiaQrStartResponse> {
    return api<MijiaQrStartResponse>("/api/donebot/mcp-market/auth/mijia/qr/start", {
      method: "POST",
      body: JSON.stringify({}),
      timeoutMs: 20_000,
    });
  },

  pollMijiaQrStatus(sessionId: string): Promise<MijiaQrStatusResponse> {
    return api<MijiaQrStatusResponse>(
      `/api/donebot/mcp-market/auth/mijia/qr/status?sessionId=${encodeURIComponent(sessionId)}`,
      { timeoutMs: 12_000 },
    );
  },

  exchangeQianchuanOAuth(
    payload: QianchuanOAuthExchangeRequest,
  ): Promise<QianchuanOAuthExchangeResponse> {
    return api<QianchuanOAuthExchangeResponse>("/api/donebot/mcp-market/auth/qianchuan/exchange", {
      method: "POST",
      body: JSON.stringify(payload),
      timeoutMs: 25_000,
    });
  },

  startMcpOAuth(payload: McpOAuthStartRequest): Promise<McpOAuthStartResponse> {
    return api<McpOAuthStartResponse>("/api/donebot/mcp-market/auth/oauth/start", {
      method: "POST",
      body: JSON.stringify(payload),
      timeoutMs: 25_000,
    });
  },

  pollMcpOAuthStatus(sessionId: string): Promise<McpOAuthStatusResponse> {
    return api<McpOAuthStatusResponse>(
      `/api/donebot/mcp-market/auth/oauth/status?sessionId=${encodeURIComponent(sessionId)}`,
      { timeoutMs: 12_000 },
    );
  },

  exchangeMcpOAuthManual(
    payload: McpOAuthManualExchangeRequest,
  ): Promise<McpOAuthManualExchangeResponse> {
    return api<McpOAuthManualExchangeResponse>("/api/donebot/mcp-market/auth/oauth/exchange", {
      method: "POST",
      body: JSON.stringify(payload),
      timeoutMs: 25_000,
    });
  },

  detectLocalCreative(
    slug: CreativeLocalSlug,
    params: Record<string, string | undefined> = {},
  ): Promise<LocalCreativeDetectResponse> {
    const qs = new URLSearchParams({ slug });
    for (const [key, val] of Object.entries(params)) {
      if (val && val.trim()) qs.set(key, val.trim());
    }
    return api<LocalCreativeDetectResponse>(
      `/api/donebot/mcp-market/setup/creative/detect?${qs.toString()}`,
      { timeoutMs: 15_000 },
    );
  },

  startDreaminaLogin(payload: DreaminaLoginStartRequest = {}): Promise<DreaminaLoginStartResponse> {
    return api<DreaminaLoginStartResponse>("/api/donebot/mcp-market/auth/dreamina/login/start", {
      method: "POST",
      body: JSON.stringify(payload),
      timeoutMs: 25_000,
    });
  },

  pollDreaminaLoginStatus(sessionId: string): Promise<DreaminaLoginStatusResponse> {
    return api<DreaminaLoginStatusResponse>(
      `/api/donebot/mcp-market/auth/dreamina/login/status?sessionId=${encodeURIComponent(sessionId)}`,
      { timeoutMs: 12_000 },
    );
  },

  installBlenderAddon(): Promise<BlenderInstallAddonResponse> {
    return api<BlenderInstallAddonResponse>("/api/donebot/mcp-market/setup/blender/install-addon", {
      method: "POST",
      body: JSON.stringify({}),
      timeoutMs: 15_000,
    });
  },

  detectDouyinCli(opts?: { profile?: string; cliPath?: string }): Promise<DouyinCliDetectResponse> {
    const qs = new URLSearchParams();
    if (opts?.profile?.trim()) qs.set("profile", opts.profile.trim());
    if (opts?.cliPath?.trim()) qs.set("cliPath", opts.cliPath.trim());
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return api<DouyinCliDetectResponse>(`/api/donebot/mcp-market/setup/douyin/detect${suffix}`, {
      timeoutMs: 20_000,
    });
  },

  installDouyinCli(force = false): Promise<DouyinCliInstallResponse> {
    return api<DouyinCliInstallResponse>("/api/donebot/mcp-market/setup/douyin/install", {
      method: "POST",
      body: JSON.stringify({ force }),
      timeoutMs: 150_000,
    });
  },

  startDouyinQr(payload: DouyinQrStartRequest = {}): Promise<DouyinQrStartResponse> {
    return api<DouyinQrStartResponse>("/api/donebot/mcp-market/auth/douyin/qr/start", {
      method: "POST",
      body: JSON.stringify(payload),
      timeoutMs: 150_000,
    });
  },

  completeDouyinQr(payload: DouyinQrCompleteRequest = {}): Promise<DouyinQrCompleteResponse> {
    return api<DouyinQrCompleteResponse>("/api/donebot/mcp-market/auth/douyin/qr/complete", {
      method: "POST",
      body: JSON.stringify(payload),
      timeoutMs: 30_000,
    });
  },

  logoutDouyinCli(payload: DouyinLogoutRequest = {}): Promise<{ ok: boolean }> {
    return api<{ ok: boolean }>("/api/donebot/mcp-market/auth/douyin/logout", {
      method: "POST",
      body: JSON.stringify(payload),
      timeoutMs: 20_000,
    });
  },
};

export function sourceBadgeMeta(source: McpMarketSourceType): {
  label: string;
  className: string;
} {
  if (source === "official") {
    return {
      label: dtMcpMarket("source.official"),
      className: "bg-accent/12 text-accent-text ring-1 ring-inset ring-accent/25",
    };
  }
  return {
    label: dtMcpMarket("source.curated"),
    className: "bg-raised text-ink-secondary ring-1 ring-inset ring-hairline/70",
  };
}

export function thresholdBadgeMeta(
  level: McpMarketThresholdLevel,
  customLabel?: string,
): { label: string; shortLabel: string; className: string; textClass: string } {
  switch (level) {
    case "L1_FREE":
      return {
        label: customLabel?.trim() || dtMcpMarket("threshold.l1Free"),
        shortLabel: dtMcpMarket("threshold.l1FreeShort"),
        className: "bg-success/12 text-success",
        textClass: "text-success",
      };
    case "L2_OAUTH":
      return {
        label: customLabel?.trim() || dtMcpMarket("threshold.l2Oauth"),
        shortLabel: dtMcpMarket("threshold.l2OauthShort"),
        className: "bg-accent/12 text-accent-text",
        textClass: "text-accent-text",
      };
    case "L3_BUSINESS":
      return {
        label: customLabel?.trim() || dtMcpMarket("threshold.l3Business"),
        shortLabel: dtMcpMarket("threshold.l3BusinessShort"),
        className: "bg-warning/12 text-warning",
        textClass: "text-warning",
      };
  }
}

export function riskBadgeMeta(level: McpMarketToolRiskLevel): {
  label: string;
  dotClass: string;
  badgeClass: string;
  tooltip: string;
} {
  switch (level) {
    case "L0_READ":
      return {
        label: dtMcpMarket("risk.read"),
        dotClass: "bg-success",
        badgeClass: "bg-success/12 text-success",
        tooltip: dtMcpMarket("risk.readTooltip"),
      };
    case "L1_WRITE":
      return {
        label: dtMcpMarket("risk.write"),
        dotClass: "bg-warning",
        badgeClass: "bg-warning/12 text-warning",
        tooltip: dtMcpMarket("risk.writeTooltip"),
      };
    case "L2_FUNDS":
      return {
        label: dtMcpMarket("risk.funds"),
        dotClass: "bg-danger",
        badgeClass: "bg-danger/12 text-danger",
        tooltip: dtMcpMarket("risk.fundsTooltip"),
      };
  }
}

export function healthBadgeMeta(
  health: McpMarketInstanceHealth,
  enabled: boolean,
): { label: string; dotClass: string; badgeClass: string } {
  if (!enabled || health === "disabled") {
    return {
      label: dtMcpMarket("health.disabled"),
      dotClass: "bg-ink-tertiary",
      badgeClass: "bg-raised text-ink-secondary",
    };
  }
  switch (health) {
    case "healthy":
      return {
        label: dtMcpMarket("health.healthy"),
        dotClass: "bg-success",
        badgeClass: "bg-success/12 text-success",
      };
    case "error":
      return {
        label: dtMcpMarket("health.error"),
        dotClass: "bg-danger",
        badgeClass: "bg-danger/12 text-danger",
      };
    default:
      return {
        label: dtMcpMarket("health.pending"),
        dotClass: "bg-warning",
        badgeClass: "bg-warning/12 text-warning",
      };
  }
}

export function formatInstanceDisplayName(name: string, alias?: string): string {
  const trimmed = alias?.trim();
  return trimmed ? `${name} · ${trimmed}` : name;
}

export function runtimeModeLabel(mode: "local" | "cloud" | "team_cloud"): string {
  switch (mode) {
    case "cloud":
      return dtMcpMarket("runtime.cloud");
    case "team_cloud":
      return dtMcpMarket("runtime.teamCloud");
    default:
      return dtMcpMarket("runtime.local");
  }
}

export function formatProbeTime(ts?: number): string {
  if (!ts || !Number.isFinite(ts)) return "";
  try {
    return new Intl.DateTimeFormat(intlLocale(), {
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(ts));
  } catch {
    return "";
  }
}
