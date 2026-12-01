import { useEffect, useId, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  BookOpen,
  Check,
  Copy,
  ExternalLink,
  KeyRound,
  Loader2,
  PlugZap,
  ShieldCheck,
  Wrench,
  X,
} from "lucide-react";
import type {
  McpMarketInstalledInstance,
  McpMarketItemDetailResponse,
} from "../../shared/donebot-mcp-market";
import { openExternalLink } from "@/lib/app-links";
import { cn } from "@/lib/cn";
import {
  formatInstanceDisplayName,
  healthBadgeMeta,
  mcpMarketApi,
  riskBadgeMeta,
  runtimeModeLabel,
  sourceBadgeMeta,
  thresholdBadgeMeta,
} from "./mcp-market-api";
import { dtMcpMarket } from "./i18n/mcp-market";
import { useNativeModalDialog } from "./mcp-market-dialog";
import { McpMarketIcon } from "./McpMarketIcon";
import "./mcp-market.css";

export function McpMarketDetailModal({
  slug,
  onClose,
  onStartConnect,
  onManageInstance,
}: {
  slug: string;
  onClose: () => void;
  onStartConnect: (detail: McpMarketItemDetailResponse) => void;
  onManageInstance?: (
    instance: McpMarketInstalledInstance,
    detail: McpMarketItemDetailResponse,
  ) => void;
}) {
  const titleId = useId();
  const [detail, setDetail] = useState<McpMarketItemDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [copiedIp, setCopiedIp] = useState(false);

  const { dialogRef, closedByProps } = useNativeModalDialog({
    open: true,
    busy: false,
    onClose,
  });

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError("");
    mcpMarketApi
      .getItem(slug)
      .then((res) => {
        if (alive) setDetail(res);
      })
      .catch((cause) => {
        if (alive) {
          setError(cause instanceof Error ? cause.message : dtMcpMarket("detail.loadError"));
        }
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [slug]);

  const item = detail?.item;
  const installedInstances = detail?.installedInstances ?? [];
  const envHint = detail?.environmentHint;

  const copyOutboundIp = async (ip: string) => {
    try {
      await navigator.clipboard?.writeText(ip);
      setCopiedIp(true);
      setTimeout(() => setCopiedIp(false), 2000);
    } catch {
      // Clipboard unavailable in restricted context
    }
  };

  return (
    <dialog
      ref={dialogRef}
      {...closedByProps}
      aria-labelledby={titleId}
      data-mcp-market-detail=""
      className="mcp-market-dialog w-[calc(100vw-2rem)] max-w-2xl"
    >
      <div className="flex max-h-[88dvh] w-full flex-col overflow-hidden rounded-2xl border border-hairline bg-panel text-ink shadow-2xl">
        <header className="flex items-start justify-between gap-3 border-b border-hairline px-5 py-4">
          <div className="flex min-w-0 items-center gap-3">
            <McpMarketIcon
              iconKey={item?.icon_key}
              iconUrl={item?.icon_url}
              slug={item?.slug ?? slug}
              name={item?.name ?? slug}
              size={44}
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 id={titleId} className="truncate text-[16px] font-semibold text-ink">
                  {item?.name || dtMcpMarket("detail.fallbackTitle")}
                </h1>
                {item && (
                  <span
                    className={cn(
                      "rounded-full px-2 py-0.5 text-[11px] font-medium",
                      sourceBadgeMeta(item.source_type).className,
                    )}
                  >
                    {sourceBadgeMeta(item.source_type).label}
                  </span>
                )}
                {item && (
                  <span
                    className={cn(
                      "rounded-full px-2 py-0.5 text-[11px] font-medium",
                      thresholdBadgeMeta(item.threshold_level, item.threshold_label).className,
                    )}
                  >
                    {thresholdBadgeMeta(item.threshold_level, item.threshold_label).label}
                  </span>
                )}
              </div>
              {item && (
                <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] text-ink-secondary">
                  {item.category_name && <span>{item.category_name}</span>}
                  <span>· v{item.version}</span>
                  <span>{dtMcpMarket("detail.metaTools", { count: item.tools.length || item.tool_count })}</span>
                  <span>{dtMcpMarket("detail.metaInstalls", { count: item.install_count })}</span>
                  {item.supports_multi_instance && (
                    <span className="text-accent-text">{dtMcpMarket("detail.metaMultiAccount")}</span>
                  )}
                </div>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={dtMcpMarket("common.close")}
            className="rounded-lg p-1.5 text-ink-secondary transition-colors hover:bg-raised hover:text-ink"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </header>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-16 text-[13px] text-ink-secondary">
              <Loader2 size={16} className="animate-spin" aria-hidden="true" />
              {dtMcpMarket("detail.loading")}
            </div>
          ) : error && !item ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl bg-danger/10 p-4 text-[13px] text-danger"
            >
              <AlertCircle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          ) : item && detail ? (
            <>
              <div className="space-y-2">
                <p className="text-[14px] font-medium text-ink">{item.tagline}</p>
                {item.description && (
                  <p className="whitespace-pre-wrap text-[13px] leading-relaxed text-ink-secondary">
                    {item.description}
                  </p>
                )}
                {item.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {item.tags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-full bg-raised px-2.5 py-0.5 text-[11px] text-ink-secondary"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {installedInstances.length > 0 && (
                <section className="rounded-xl border border-success/25 bg-success/8 p-3.5 space-y-2">
                  <div className="text-[12px] font-medium text-ink">
                    {dtMcpMarket("detail.connectedInstances", { count: installedInstances.length })}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {installedInstances.map((inst) => {
                      const health = healthBadgeMeta(inst.health, inst.enabled);
                      return (
                        <div
                          key={inst.serverName}
                          className="inline-flex items-center gap-2 rounded-lg border border-hairline bg-card px-2.5 py-1.5 text-[12px]"
                        >
                          <span className={cn("size-2 rounded-full", health.dotClass)} aria-hidden="true" />
                          <span className="font-medium text-ink">
                            {formatInstanceDisplayName(inst.name, inst.alias)}
                          </span>
                          <span className="text-ink-tertiary">v{inst.installedVersion}</span>
                          {onManageInstance && (
                            <button
                              type="button"
                              onClick={() => onManageInstance(inst, detail)}
                              className="text-accent-text hover:underline"
                            >
                              {dtMcpMarket("common.manage")}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              <section
                aria-labelledby="mcp-detail-tools-heading"
                className="rounded-2xl border border-hairline bg-card p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2
                    id="mcp-detail-tools-heading"
                    className="flex items-center gap-1.5 text-[14px] font-semibold text-ink"
                  >
                    <Wrench size={15} className="text-accent" aria-hidden="true" />
                    {dtMcpMarket("detail.toolsHeading", { count: item.tools.length || item.tool_count })}
                  </h2>
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-ink-tertiary">
                    <span className="inline-flex items-center gap-1">
                      <span className="size-2 rounded-full bg-success" aria-hidden="true" />
                      {dtMcpMarket("risk.read")}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="size-2 rounded-full bg-warning" aria-hidden="true" />
                      {dtMcpMarket("risk.write")}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="size-2 rounded-full bg-danger" aria-hidden="true" />
                      {dtMcpMarket("risk.funds")}
                    </span>
                  </div>
                </div>

                {item.tools.length === 0 ? (
                  <p className="text-[12px] text-ink-secondary">
                    {dtMcpMarket("detail.toolsAutoFetch")}
                  </p>
                ) : (
                  <ul className="divide-y divide-hairline/70 overflow-hidden rounded-xl border border-hairline/70 bg-app/50">
                    {item.tools.map((tool) => {
                      const risk = riskBadgeMeta(tool.risk_level);
                      const tooltip = tool.risk_note
                        ? dtMcpMarket("risk.tooltipWithNote", { tooltip: risk.tooltip, note: tool.risk_note })
                        : risk.tooltip;
                      return (
                        <li key={tool.name} className="px-3.5 py-2.5 space-y-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex min-w-0 flex-wrap items-center gap-2">
                              <span className="text-[13px] font-medium text-ink">
                                {tool.title || tool.name}
                              </span>
                              <code className="rounded bg-raised px-1.5 py-0.5 font-mono text-[11px] text-ink-tertiary">
                                {tool.name}
                              </code>
                            </div>
                            <span
                              title={tooltip}
                              className={cn(
                                "inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium",
                                risk.badgeClass,
                              )}
                            >
                              <span className={cn("size-1.5 rounded-full", risk.dotClass)} aria-hidden="true" />
                              {risk.label}
                            </span>
                          </div>
                          <p className="text-[12px] leading-relaxed text-ink-secondary">
                            {tool.description}
                          </p>
                          {tool.risk_note && (
                            <p className="text-[11px] text-warning">
                              {dtMcpMarket("detail.riskNote", { note: tool.risk_note })}
                            </p>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>

              <section
                aria-labelledby="mcp-detail-guide-heading"
                className="rounded-2xl border border-hairline bg-card p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2
                    id="mcp-detail-guide-heading"
                    className="flex items-center gap-1.5 text-[14px] font-semibold text-ink"
                  >
                    <KeyRound size={15} className="text-accent" aria-hidden="true" />
                    {dtMcpMarket("detail.guideHeading")}
                  </h2>
                  {item.console_url && (
                    <button
                      type="button"
                      onClick={() => void openExternalLink(item.console_url!)}
                      className="inline-flex items-center gap-1 rounded-lg bg-accent/12 px-2.5 py-1 text-[12px] font-medium text-accent-text hover:bg-accent/20"
                    >
                      {dtMcpMarket("common.goConsole")}
                      <ExternalLink size={12} aria-hidden="true" />
                    </button>
                  )}
                </div>

                {item.requires_ip_whitelist && (
                  <div
                    role="note"
                    data-ip-whitelist-box=""
                    className="rounded-xl border border-warning/35 bg-warning/10 p-3.5 space-y-2"
                  >
                    <div className="flex items-start gap-2 text-[13px] font-medium text-warning">
                      <AlertTriangle size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
                      <span>{dtMcpMarket("detail.ipWhitelistHeading")}</span>
                    </div>
                    {item.ip_whitelist_hint && (
                      <p className="text-[12px] leading-relaxed text-ink-secondary">
                        {item.ip_whitelist_hint}
                      </p>
                    )}
                    {envHint && (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-app/75 px-3 py-2 text-[12px]">
                        <div className="min-w-0 space-y-0.5">
                          <div className="font-medium text-ink">
                            {dtMcpMarket("detail.currentRuntime", { mode: runtimeModeLabel(envHint.runtimeMode) })}
                            {envHint.outboundIp && (
                              <code className="ml-2 rounded bg-raised px-1.5 py-0.5 font-mono text-[12px] text-accent-text">
                                {envHint.outboundIp}
                              </code>
                            )}
                          </div>
                          <div className="text-ink-secondary">{envHint.ipHint}</div>
                        </div>
                        {envHint.outboundIp && (
                          <button
                            type="button"
                            onClick={() => void copyOutboundIp(envHint.outboundIp!)}
                            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-hairline bg-card px-2.5 py-1 text-[12px] text-ink hover:bg-raised"
                          >
                            {copiedIp ? <Check size={12} className="text-success" /> : <Copy size={12} />}
                            {copiedIp ? dtMcpMarket("common.copied") : dtMcpMarket("common.copyIp")}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {item.setup_steps.length === 0 ? (
                  <p className="text-[12px] text-ink-secondary">
                    {dtMcpMarket("detail.noStepsHint")}
                  </p>
                ) : (
                  <ol className="space-y-2.5">
                    {item.setup_steps.map((step, index) => (
                      <li
                        key={`${step.step}-${index}`}
                        className="flex items-start gap-3 rounded-xl border border-hairline/70 bg-app/55 p-3"
                      >
                        <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-accent/14 text-[12px] font-semibold tabular-nums text-accent-text">
                          {step.step || index + 1}
                        </span>
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="text-[13px] font-medium text-ink">{step.title}</div>
                          <p className="whitespace-pre-wrap text-[12px] leading-relaxed text-ink-secondary">
                            {step.description}
                          </p>
                          {step.tip && (
                            <p className="rounded-lg bg-raised/70 px-2.5 py-1.5 text-[11px] text-ink-secondary">
                              {dtMcpMarket("detail.stepTip", { tip: step.tip })}
                            </p>
                          )}
                          {step.link_url && (
                            <button
                              type="button"
                              onClick={() => void openExternalLink(step.link_url!)}
                              className="inline-flex items-center gap-1 pt-0.5 text-[12px] font-medium text-accent-text hover:underline"
                            >
                              {step.link_label || dtMcpMarket("detail.openOfficialPage")}
                              <ExternalLink size={11} aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </li>
                    ))}
                  </ol>
                )}
              </section>
            </>
          ) : null}
        </div>

        {item && detail && (
          <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-hairline px-5 py-3.5">
            <div className="flex flex-wrap items-center gap-3 text-[12px] text-ink-secondary">
              <span className="inline-flex items-center gap-1 text-success">
                <ShieldCheck size={14} aria-hidden="true" />
                {dtMcpMarket("detail.vaultBadge")}
              </span>
              {item.docs_url && (
                <button
                  type="button"
                  onClick={() => void openExternalLink(item.docs_url!)}
                  className="inline-flex items-center gap-1 text-ink-secondary hover:text-ink hover:underline"
                >
                  <BookOpen size={13} aria-hidden="true" />
                  {dtMcpMarket("detail.officialDocs")}
                </button>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-hairline px-3.5 py-2 text-[13px] text-ink-secondary hover:bg-raised hover:text-ink"
              >
                {dtMcpMarket("common.close")}
              </button>
              <button
                type="button"
                autoFocus
                onClick={() => onStartConnect(detail)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-[13px] font-medium text-white hover:opacity-90"
              >
                <PlugZap size={14} aria-hidden="true" />
                {item.supports_multi_instance && installedInstances.length > 0
                  ? dtMcpMarket("detail.ctaAddAccount")
                  : !item.supports_multi_instance && installedInstances.length > 0
                    ? dtMcpMarket("detail.ctaManage")
                    : dtMcpMarket("detail.ctaStart")}
              </button>
            </div>
          </footer>
        )}
      </div>
    </dialog>
  );
}
