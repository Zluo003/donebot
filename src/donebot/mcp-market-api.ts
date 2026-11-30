import type {
  BlenderInstallAddonResponse,
  CreativeLocalSlug,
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
import { api } from "@/state/api";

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
};

export function sourceBadgeMeta(source: McpMarketSourceType): {
  label: string;
  className: string;
} {
  if (source === "official") {
    return {
      label: "平台官方",
      className: "bg-accent/12 text-accent-text ring-1 ring-inset ring-accent/25",
    };
  }
  return {
    label: "DoneBot 精选",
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
        label: customLabel?.trim() || "个人 3 分钟免费拿 Key",
        shortLabel: "个人免费",
        className: "bg-success/12 text-success",
        textClass: "text-success",
      };
    case "L2_OAUTH":
      return {
        label: customLabel?.trim() || "扫码 / 应用授权",
        shortLabel: "扫码授权",
        className: "bg-accent/12 text-accent-text",
        textClass: "text-accent-text",
      };
    case "L3_BUSINESS":
      return {
        label: customLabel?.trim() || "需商家 / 企业账号",
        shortLabel: "商家企业",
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
        label: "只读",
        dotClass: "bg-success",
        badgeClass: "bg-success/12 text-success",
        tooltip: "仅查询与读取信息，不会修改外部数据或产生资金变动",
      };
    case "L1_WRITE":
      return {
        label: "写入",
        dotClass: "bg-warning",
        badgeClass: "bg-warning/12 text-warning",
        tooltip: "会创建或修改外部数据（如发消息、改表格、更新商品或库存）",
      };
    case "L2_FUNDS":
      return {
        label: "涉及资金",
        dotClass: "bg-danger",
        badgeClass: "bg-danger/12 text-danger",
        tooltip: "可能涉及订单、采购、扣款或交易资金变动，建议仅授权给指定 Bot 并开启执行确认",
      };
  }
}

export function healthBadgeMeta(
  health: McpMarketInstanceHealth,
  enabled: boolean,
): { label: string; dotClass: string; badgeClass: string } {
  if (!enabled || health === "disabled") {
    return {
      label: "已关闭",
      dotClass: "bg-ink-tertiary",
      badgeClass: "bg-raised text-ink-secondary",
    };
  }
  switch (health) {
    case "healthy":
      return {
        label: "已连通",
        dotClass: "bg-success",
        badgeClass: "bg-success/12 text-success",
      };
    case "error":
      return {
        label: "需检查",
        dotClass: "bg-danger",
        badgeClass: "bg-danger/12 text-danger",
      };
    default:
      return {
        label: "待检测",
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
      return "DoneBot 专属云";
    case "team_cloud":
      return "团队专属云";
    default:
      return "当前电脑";
  }
}

export function formatProbeTime(ts?: number): string {
  if (!ts || !Number.isFinite(ts)) return "";
  try {
    return new Intl.DateTimeFormat("zh-CN", {
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(ts));
  } catch {
    return "";
  }
}
