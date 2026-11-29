import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowUpCircle,
  Blocks,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Loader2,
  PlugZap,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Wrench,
  X,
} from "lucide-react";
import type {
  McpMarketCatalogItemSummary,
  McpMarketCategory,
  McpMarketInstalledInstance,
  McpMarketItemDetailResponse,
  McpMarketThresholdLevel,
} from "../../shared/donebot-mcp-market";
import { useCaptionChrome } from "@/components/DesktopCapabilities";
import { McpServersPanel } from "@/components/McpServersPanel";
import { cn } from "@/lib/cn";
import {
  mcpMarketApi,
  sourceBadgeMeta,
  thresholdBadgeMeta,
} from "./mcp-market-api";
import { McpMarketConnectModal } from "./McpMarketConnectModal";
import { McpMarketDetailModal } from "./McpMarketDetailModal";
import { McpMarketIcon } from "./McpMarketIcon";
import { McpMarketInstalledTab } from "./McpMarketInstalledTab";
import "./mcp-market.css";

type McpMarketTab = "catalog" | "installed" | "custom";
type ThresholdFilter = "all" | McpMarketThresholdLevel;

export const MCP_MARKET_PAGE_SIZE = 12;

const THRESHOLD_OPTIONS: ReadonlyArray<{ key: ThresholdFilter; label: string }> = [
  { key: "all", label: "全部门槛" },
  { key: "L1_FREE", label: "个人免费" },
  { key: "L2_OAUTH", label: "扫码授权" },
  { key: "L3_BUSINESS", label: "商家企业" },
];

export function McpMarketPage() {
  const { dragProps } = useCaptionChrome();
  const baseId = useId();
  const scrollRef = useRef<HTMLDivElement>(null);
  const catalogReqRef = useRef(0);
  const tabRefs = useRef<Record<McpMarketTab, HTMLButtonElement | null>>({
    catalog: null,
    installed: null,
    custom: null,
  });

  const [tab, setTab] = useState<McpMarketTab>("catalog");
  const [categories, setCategories] = useState<McpMarketCategory[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>("");
  const [thresholdFilter, setThresholdFilter] = useState<ThresholdFilter>("all");
  const [searchInput, setSearchInput] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);

  const [items, setItems] = useState<McpMarketCatalogItemSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [catalogOffline, setCatalogOffline] = useState(false);
  const [catalogLoading, setCatalogLoading] = useState(true);

  const [installed, setInstalled] = useState<McpMarketInstalledInstance[]>([]);
  const [installedOffline, setInstalledOffline] = useState(false);
  const [installedLoading, setInstalledLoading] = useState(false);

  const [error, setError] = useState("");
  const [toast, setToast] = useState("");

  const [detailSlug, setDetailSlug] = useState<string | null>(null);
  const [connectTarget, setConnectTarget] = useState<{
    slug: string;
    initialDetail?: McpMarketItemDetailResponse | null;
    editingInstance?: McpMarketInstalledInstance | null;
  } | null>(null);

  const totalPages = Math.max(1, Math.ceil(total / MCP_MARKET_PAGE_SIZE));
  const upgradeCount = useMemo(
    () => installed.filter((inst) => inst.updateAvailable).length,
    [installed],
  );

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((current) => (current === msg ? "" : current)), 4500);
  }, []);

  const loadCategories = useCallback(async (refresh = false) => {
    try {
      const res = await mcpMarketApi.listCategories(refresh ? { refresh: true } : undefined);
      setCategories((res.categories ?? []).filter((cat) => cat.enabled));
    } catch {
      // Handled when loading catalog items
    }
  }, []);

  const loadCatalog = useCallback(async (refresh = false) => {
    const reqId = ++catalogReqRef.current;
    setCatalogLoading(true);
    setError("");
    try {
      const res = await mcpMarketApi.listItems({
        category: selectedCategory || undefined,
        threshold: thresholdFilter === "all" ? undefined : thresholdFilter,
        q: query || undefined,
        page,
        page_size: MCP_MARKET_PAGE_SIZE,
        ...(refresh ? { refresh: true } : {}),
      });
      if (reqId !== catalogReqRef.current) return;
      const list = res.items ?? [];
      const nextTotal = typeof res.total === "number" && res.total >= 0 ? res.total : list.length;
      const maxPage = Math.max(1, Math.ceil(nextTotal / MCP_MARKET_PAGE_SIZE));
      if (page > maxPage) {
        setTotal(nextTotal);
        setPage(maxPage);
        return;
      }
      setItems(list);
      setTotal(nextTotal);
      setCatalogOffline(Boolean(res.offline));
    } catch (cause) {
      if (reqId !== catalogReqRef.current) return;
      setError(cause instanceof Error ? cause.message : "加载 MCP 市场失败，请稍后重试。");
    } finally {
      if (reqId === catalogReqRef.current) setCatalogLoading(false);
    }
  }, [selectedCategory, thresholdFilter, query, page]);

  const loadInstalled = useCallback(async (refresh = false) => {
    setInstalledLoading(true);
    setError("");
    try {
      const res = await mcpMarketApi.listInstalled(refresh ? { refresh: true } : undefined);
      setInstalled(res.instances ?? []);
      setInstalledOffline(Boolean(res.catalogOffline));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "加载已连接 MCP 实例失败。");
    } finally {
      setInstalledLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCategories();
    void loadInstalled();
  }, [loadCategories, loadInstalled]);

  useEffect(() => {
    if (tab === "catalog") void loadCatalog();
    else if (tab === "installed") void loadInstalled();
  }, [tab, loadCatalog, loadInstalled]);

  const refreshAll = useCallback(async (refresh = false) => {
    await Promise.all([loadCategories(refresh), loadCatalog(refresh), loadInstalled(refresh)]);
  }, [loadCategories, loadCatalog, loadInstalled]);

  const handleRefreshClick = () => {
    if (tab === "catalog") {
      void loadCategories(true);
      void loadCatalog(true);
      void loadInstalled(true);
    } else if (tab === "installed") {
      void loadInstalled(true);
    }
  };

  const tabOrder: McpMarketTab[] = ["catalog", "installed", "custom"];
  const handleTabKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, current: McpMarketTab) => {
    const idx = tabOrder.indexOf(current);
    let nextIdx = -1;
    if (event.key === "ArrowRight") nextIdx = (idx + 1) % tabOrder.length;
    else if (event.key === "ArrowLeft") nextIdx = (idx - 1 + tabOrder.length) % tabOrder.length;
    else if (event.key === "Home") nextIdx = 0;
    else if (event.key === "End") nextIdx = tabOrder.length - 1;
    if (nextIdx >= 0) {
      event.preventDefault();
      const target = tabOrder[nextIdx]!;
      setTab(target);
      tabRefs.current[target]?.focus();
    }
  };

  const openConnectForItem = (item: McpMarketCatalogItemSummary) => {
    if (!item.supports_multi_instance && item.installedCount > 0) {
      const existing = installed.find((inst) => inst.slug === item.slug);
      if (existing) {
        setConnectTarget({ slug: item.slug, editingInstance: existing });
        return;
      }
    }
    setConnectTarget({ slug: item.slug });
  };

  const goToPage = (nextPage: number) => {
    const clamped = Math.max(1, Math.min(totalPages, nextPage));
    if (clamped === page || catalogLoading) return;
    setPage(clamped);
    scrollRef.current?.scrollTo?.({ top: 0 });
  };

  const tabsMeta: ReadonlyArray<{
    key: McpMarketTab;
    label: string;
    icon: React.ReactNode;
    badge?: number;
    hasUpdate?: boolean;
  }> = [
    { key: "catalog", label: "连接市场", icon: <Blocks size={14} aria-hidden="true" /> },
    {
      key: "installed",
      label: "已连接",
      icon: <PlugZap size={14} aria-hidden="true" />,
      badge: installed.length,
      hasUpdate: upgradeCount > 0,
    },
    { key: "custom", label: "自定义 MCP", icon: <SlidersHorizontal size={14} aria-hidden="true" /> },
  ];

  const isLoadingNow = tab === "catalog" ? catalogLoading : tab === "installed" ? installedLoading : false;

  return (
    <main data-mcp-market="" className="flex min-w-0 flex-1 flex-col bg-app text-ink">
      <header
        {...dragProps}
        className="flex h-[54px] shrink-0 items-center justify-between border-b border-hairline px-6"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <Blocks size={18} className="shrink-0 text-accent" aria-hidden="true" />
          <h1 className="truncate text-[16px] font-semibold">MCP 市场</h1>
          <span className="hidden truncate text-[12px] text-ink-secondary sm:inline">
            精选国内常用服务 · 3 步填好凭据，让 Bot 直接接管外部工具
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleRefreshClick}
            className="rounded-xl border border-hairline p-1.5 text-ink-secondary transition-colors hover:bg-raised hover:text-ink"
            aria-label="刷新 MCP 市场"
          >
            <RefreshCw size={14} className={isLoadingNow ? "animate-spin" : ""} aria-hidden="true" />
          </button>
        </div>
      </header>

      <div className="flex items-center justify-between border-b border-hairline px-6">
        <div
          role="tablist"
          aria-label="MCP 市场视图"
          className="flex items-center gap-1 overflow-x-auto"
        >
          {tabsMeta.map((entry) => {
            const selected = tab === entry.key;
            return (
              <button
                key={entry.key}
                ref={(node) => {
                  tabRefs.current[entry.key] = node;
                }}
                id={`${baseId}-tab-${entry.key}`}
                type="button"
                role="tab"
                aria-selected={selected}
                tabIndex={selected ? 0 : -1}
                onClick={() => setTab(entry.key)}
                onKeyDown={(e) => handleTabKeyDown(e, entry.key)}
                className={cn(
                  "mcp-market-tab inline-flex shrink-0 items-center gap-1.5 px-3.5 py-3 text-[13px] font-medium transition-colors",
                  selected ? "text-ink" : "text-ink-secondary hover:text-ink",
                )}
              >
                {entry.icon}
                <span>{entry.label}</span>
                {typeof entry.badge === "number" && entry.badge > 0 && (
                  <span
                    className={cn(
                      "inline-flex min-w-5 items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums",
                      selected ? "bg-accent/15 text-accent-text" : "bg-raised text-ink-secondary",
                    )}
                  >
                    {entry.badge}
                  </span>
                )}
                {entry.hasUpdate && (
                  <span
                    title={`有 ${upgradeCount} 个连接可热更新`}
                    className="size-2 rounded-full bg-accent"
                    aria-label="有可用热更新"
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div ref={scrollRef} className="flex-1 overflow-y-auto px-6 py-5">
        <div className="mx-auto max-w-5xl space-y-4">
          {toast && (
            <div
              role="status"
              className="flex items-center gap-2 rounded-xl bg-emerald-500/12 px-4 py-2.5 text-[13px] text-emerald-600 dark:text-emerald-400"
            >
              <CheckCircle2 size={15} className="shrink-0" aria-hidden="true" />
              <span>{toast}</span>
            </div>
          )}

          {error && tab !== "custom" && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl bg-danger/10 px-4 py-3 text-[13px] text-danger"
            >
              <AlertCircle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {tab === "catalog" && (
            <div
              role="tabpanel"
              aria-labelledby={`${baseId}-tab-catalog`}
              className="space-y-4"
            >
              {/* Vault security highlight strip */}
              <div
                data-vault-notice=""
                className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-500/25 bg-emerald-500/7 px-4 py-2.5 text-[12px]"
              >
                <div className="flex items-center gap-2 text-ink">
                  <ShieldCheck size={16} className="shrink-0 text-emerald-500" aria-hidden="true" />
                  <span>
                    <strong className="font-semibold">安全保障：</strong>
                    所有密钥加密存于本地 / 专属云保险箱，绝不经过公共网关与模型上下文。
                  </span>
                </div>
                {upgradeCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setTab("installed")}
                    className="inline-flex items-center gap-1 rounded-full bg-accent/15 px-2.5 py-1 text-[11px] font-medium text-accent-text hover:bg-accent/25"
                  >
                    <ArrowUpCircle size={12} aria-hidden="true" />
                    {upgradeCount} 个已连接服务可热更新
                  </button>
                )}
              </div>

              {catalogOffline && (
                <div
                  role="status"
                  className="flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/8 px-3.5 py-2.5 text-[12px] text-amber-700 dark:text-amber-300"
                >
                  <AlertTriangle size={14} className="shrink-0" aria-hidden="true" />
                  <span>当前处于离线缓存模式，展示最近同步的目录数据。</span>
                </div>
              )}

              {/* Search + Threshold + Categories */}
              <div role="search" aria-label="筛选 MCP 服务" className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      setQuery(searchInput.trim());
                      setPage(1);
                    }}
                    className="relative flex-1 min-w-[220px] max-w-sm"
                  >
                    <Search
                      size={14}
                      aria-hidden="true"
                      className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-secondary"
                    />
                    <input
                      type="search"
                      aria-label="搜索 MCP 服务"
                      value={searchInput}
                      onChange={(e) => {
                        const val = e.target.value;
                        setSearchInput(val);
                        if (!val.trim()) {
                          setQuery("");
                          setPage(1);
                        }
                      }}
                      placeholder="搜索高德、飞书、妙手 ERP 或使用场景…"
                      className="w-full rounded-xl border border-hairline bg-card py-1.5 pl-8 pr-8 text-[13px] text-ink placeholder:text-ink-tertiary outline-none focus:border-accent"
                    />
                    {searchInput && (
                      <button
                        type="button"
                        aria-label="清空搜索"
                        onClick={() => {
                          setSearchInput("");
                          setQuery("");
                          setPage(1);
                        }}
                        className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-0.5 text-ink-tertiary hover:bg-raised hover:text-ink"
                      >
                        <X size={13} aria-hidden="true" />
                      </button>
                    )}
                  </form>

                  <div
                    role="group"
                    aria-label="接入门槛筛选"
                    className="inline-flex flex-wrap items-center rounded-xl bg-card p-0.5 ring-[0.5px] ring-hairline/70"
                  >
                    {THRESHOLD_OPTIONS.map((opt) => (
                      <button
                        key={opt.key}
                        type="button"
                        aria-pressed={thresholdFilter === opt.key}
                        onClick={() => {
                          setThresholdFilter(opt.key);
                          setPage(1);
                        }}
                        className={cn(
                          "rounded-lg px-2.5 py-1 text-[12px] font-medium transition-colors",
                          thresholdFilter === opt.key
                            ? "bg-raised text-ink shadow-xs"
                            : "text-ink-secondary hover:text-ink",
                        )}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="服务分类">
                  <button
                    type="button"
                    aria-pressed={selectedCategory === ""}
                    onClick={() => {
                      setSelectedCategory("");
                      setPage(1);
                    }}
                    className={cn(
                      "rounded-full px-3 py-1 text-[12px] font-medium transition-colors",
                      selectedCategory === ""
                        ? "bg-accent text-white"
                        : "bg-card text-ink-secondary hover:bg-raised hover:text-ink",
                    )}
                  >
                    全部
                  </button>
                  {categories.map((cat) => {
                    const active = selectedCategory === cat.slug;
                    return (
                      <button
                        key={cat.slug}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          setSelectedCategory(cat.slug);
                          setPage(1);
                        }}
                        className={cn(
                          "rounded-full px-3 py-1 text-[12px] font-medium transition-colors",
                          active
                            ? "bg-accent text-white"
                            : "bg-card text-ink-secondary hover:bg-raised hover:text-ink",
                        )}
                      >
                        {cat.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Catalog Grid */}
              {catalogLoading && items.length === 0 ? (
                <div className="flex items-center justify-center gap-2 py-16 text-[13px] text-ink-secondary">
                  <Loader2 size={16} className="animate-spin" aria-hidden="true" />
                  正在加载 MCP 市场服务…
                </div>
              ) : items.length === 0 ? (
                <div className="rounded-2xl border border-hairline bg-card px-6 py-14 text-center space-y-3">
                  <div className="text-[15px] font-medium text-ink">没有找到匹配的 MCP 服务</div>
                  <p className="text-[13px] text-ink-secondary">
                    可以切换分类或门槛筛选，也可以前往「自定义 MCP」手动接入任意标准 MCP 服务。
                  </p>
                  <div className="flex items-center justify-center gap-2">
                    {(selectedCategory || thresholdFilter !== "all" || query) && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedCategory("");
                          setThresholdFilter("all");
                          setSearchInput("");
                          setQuery("");
                          setPage(1);
                        }}
                        className="rounded-xl border border-hairline px-3.5 py-1.5 text-[13px] text-ink hover:bg-raised"
                      >
                        重置筛选条件
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setTab("custom")}
                      className="rounded-xl bg-accent px-4 py-1.5 text-[13px] font-medium text-white hover:opacity-90"
                    >
                      去自定义 MCP
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div
                    className={cn(
                      "grid grid-cols-1 gap-3.5 transition-opacity md:grid-cols-2 lg:grid-cols-3",
                      catalogLoading && "pointer-events-none opacity-60",
                    )}
                  >
                    {items.map((item) => {
                      const source = sourceBadgeMeta(item.source_type);
                      const threshold = thresholdBadgeMeta(item.threshold_level, item.threshold_label);
                      const isConnected = item.installedCount > 0;
                      const primaryLabel = isConnected
                        ? item.supports_multi_instance
                          ? "添加账号"
                          : "管理连接"
                        : "立即连接";

                      return (
                        <article
                          key={item.slug}
                          data-mcp-card={item.slug}
                          className="flex flex-col justify-between rounded-2xl border border-hairline/75 bg-card p-4 transition-colors hover:border-accent/45"
                        >
                          <div className="space-y-3">
                            <div className="flex items-start gap-3">
                              <McpMarketIcon
                                iconKey={item.icon_key}
                                iconUrl={item.icon_url}
                                slug={item.slug}
                                name={item.name}
                                size={42}
                              />
                              <div className="min-w-0 flex-1 space-y-1">
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => setDetailSlug(item.slug)}
                                    className="truncate text-left text-[15px] font-semibold text-ink hover:text-accent"
                                  >
                                    {item.name}
                                  </button>
                                  <span
                                    className={cn(
                                      "shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-medium",
                                      source.className,
                                    )}
                                  >
                                    {source.label}
                                  </span>
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span
                                    className={cn(
                                      "rounded-md px-1.5 py-0.5 text-[11px] font-medium",
                                      threshold.className,
                                    )}
                                  >
                                    {threshold.label}
                                  </span>
                                </div>
                              </div>
                            </div>

                            <p className="line-clamp-2 text-[13px] leading-relaxed text-ink-secondary">
                              {item.tagline}
                            </p>

                            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-[12px] tabular-nums text-ink-tertiary">
                              <span className="inline-flex items-center gap-1 text-ink-secondary">
                                <Wrench size={12} className="text-accent" aria-hidden="true" />
                                {item.tool_count} 个工具
                              </span>
                              {(item.has_high_risk_tools || item.max_risk_level === "L2_FUNDS") && (
                                <span
                                  title={
                                    item.max_risk_level === "L2_FUNDS"
                                      ? "含涉及资金/交易的高风险操作，连接时需确认授权范围"
                                      : "含写入外部数据的操作"
                                  }
                                  className={cn(
                                    "inline-flex items-center gap-0.5 font-medium",
                                    item.max_risk_level === "L2_FUNDS"
                                      ? "text-danger"
                                      : "text-amber-600 dark:text-amber-400",
                                  )}
                                >
                                  <ShieldAlert size={12} aria-hidden="true" />
                                  {item.max_risk_level === "L2_FUNDS" ? "含资金操作" : "含写入"}
                                </span>
                              )}
                              {item.requires_ip_whitelist && (
                                <span
                                  title="需在服务商控制台添加出口 IP 白名单"
                                  className="text-amber-600 dark:text-amber-400"
                                >
                                  需 IP 白名单
                                </span>
                              )}
                              {isConnected && (
                                <span
                                  className={cn(
                                    "inline-flex items-center gap-1 font-medium",
                                    item.updateAvailable
                                      ? "text-accent-text"
                                      : "text-emerald-600 dark:text-emerald-400",
                                  )}
                                >
                                  <CheckCircle2 size={12} aria-hidden="true" />
                                  {item.installedCount > 1
                                    ? `已连 ${item.installedCount} 个账号`
                                    : item.updateAvailable
                                      ? "已连接 · 可热更新"
                                      : "已连接"}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="mt-4 flex items-center justify-between gap-2 border-t border-hairline/55 pt-3">
                            <button
                              type="button"
                              onClick={() => setDetailSlug(item.slug)}
                              className="inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[13px] text-ink-secondary transition-colors hover:bg-raised hover:text-ink"
                            >
                              <BookOpen size={13} aria-hidden="true" />
                              查看教程
                            </button>
                            <button
                              type="button"
                              onClick={() => openConnectForItem(item)}
                              className={cn(
                                "inline-flex items-center gap-1 rounded-xl px-3.5 py-1.5 text-[13px] font-medium transition-colors",
                                isConnected && !item.supports_multi_instance
                                  ? "bg-accent/12 text-accent-text hover:bg-accent/22"
                                  : "bg-accent text-white hover:opacity-90",
                              )}
                            >
                              <PlugZap size={13} aria-hidden="true" />
                              {primaryLabel}
                            </button>
                          </div>
                        </article>
                      );
                    })}
                  </div>

                  {totalPages > 1 && (
                    <nav
                      aria-label="MCP 市场分页"
                      className="flex flex-wrap items-center justify-between gap-3 border-t border-hairline/70 pt-4"
                    >
                      <div className="text-[12px] tabular-nums text-ink-secondary">
                        共 {total} 个服务 · 第 {page} / {totalPages} 页
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={page <= 1 || catalogLoading}
                          onClick={() => goToPage(page - 1)}
                          className="inline-flex min-h-8 items-center gap-1 rounded-xl border border-hairline bg-card px-2.5 text-[12px] text-ink-secondary hover:bg-raised hover:text-ink disabled:cursor-not-allowed disabled:opacity-45"
                        >
                          <ChevronLeft size={14} aria-hidden="true" />
                          上一页
                        </button>
                        <button
                          type="button"
                          disabled={page >= totalPages || catalogLoading}
                          onClick={() => goToPage(page + 1)}
                          className="inline-flex min-h-8 items-center gap-1 rounded-xl border border-hairline bg-card px-2.5 text-[12px] text-ink-secondary hover:bg-raised hover:text-ink disabled:cursor-not-allowed disabled:opacity-45"
                        >
                          下一页
                          <ChevronRight size={14} aria-hidden="true" />
                        </button>
                      </div>
                    </nav>
                  )}
                </>
              )}
            </div>
          )}

          {tab === "installed" && (
            <div role="tabpanel" aria-labelledby={`${baseId}-tab-installed`}>
              <McpMarketInstalledTab
                instances={installed}
                loading={installedLoading}
                catalogOffline={installedOffline}
                onReload={refreshAll}
                onManage={(inst) => setConnectTarget({ slug: inst.slug, editingInstance: inst })}
                onBrowseCatalog={() => setTab("catalog")}
                onToast={showToast}
                onError={setError}
              />
            </div>
          )}

          {tab === "custom" && (
            <div
              role="tabpanel"
              aria-labelledby={`${baseId}-tab-custom`}
              className="rounded-2xl border border-hairline/70 bg-card/50 p-5"
            >
              <McpServersPanel embedded />
            </div>
          )}
        </div>
      </div>

      {detailSlug && (
        <McpMarketDetailModal
          slug={detailSlug}
          onClose={() => setDetailSlug(null)}
          onStartConnect={(detail) => {
            setDetailSlug(null);
            const existingSingle = !detail.item.supports_multi_instance
              ? (detail.installedInstances[0] ?? null)
              : null;
            setConnectTarget({
              slug: detail.item.slug,
              initialDetail: detail,
              editingInstance: existingSingle,
            });
          }}
          onManageInstance={(instance, detail) => {
            setDetailSlug(null);
            setConnectTarget({
              slug: detail.item.slug,
              initialDetail: detail,
              editingInstance: instance,
            });
          }}
        />
      )}

      {connectTarget && (
        <McpMarketConnectModal
          slug={connectTarget.slug}
          initialDetail={connectTarget.initialDetail}
          editingInstance={connectTarget.editingInstance}
          onClose={() => setConnectTarget(null)}
          onChanged={() => {
            void loadCatalog();
            void loadInstalled();
          }}
          onCompleted={(inst) => {
            void refreshAll();
            showToast(`「${inst.alias ? `${inst.name} · ${inst.alias}` : inst.name}」已配置完成并启用`);
          }}
          onGoInstalled={() => {
            setConnectTarget(null);
            setTab("installed");
            void refreshAll();
          }}
        />
      )}
    </main>
  );
}
