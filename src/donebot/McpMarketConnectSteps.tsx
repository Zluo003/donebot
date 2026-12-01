import type { RefObject } from "react";
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  ShieldAlert,
  Store,
  Users,
} from "lucide-react";
import type {
  McpMarketEnvironmentHint,
  McpMarketInstalledInstance,
  McpMarketItemDetail,
  McpMarketProbeDiagnostic,
  McpMarketTool,
} from "../../shared/donebot-mcp-market";
import { BotAvatar } from "@/components/Avatar";
import { cn } from "@/lib/cn";
import type { Bot } from "@/state/store";
import { dtMcpMarket } from "./i18n/mcp-market";
import { dtMcpMarketConnect } from "./i18n/mcp-market-connect";
import { formatInstanceDisplayName } from "./mcp-market-api";

export function McpConnectProbeStep({
  item,
  headingRef,
  probing,
  probeError,
  probeResult,
  rolledBack,
  envHint,
  copiedIp,
  onCopyIp,
}: {
  item: McpMarketItemDetail;
  headingRef: RefObject<HTMLHeadingElement | null>;
  probing: boolean;
  probeError: string;
  probeResult: McpMarketProbeDiagnostic | null;
  rolledBack: boolean;
  envHint?: McpMarketEnvironmentHint;
  copiedIp: boolean;
  onCopyIp: (ip: string) => void;
}) {
  return (
    <div className="space-y-4">
      <h2
        ref={headingRef}
        tabIndex={-1}
        className="text-[14px] font-semibold text-ink outline-none"
      >
        {dtMcpMarketConnect("steps.probeHeading")}
      </h2>

      {probing ? (
        <div
          role="status"
          className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-hairline bg-card px-6 py-12 text-center"
        >
          <Loader2 size={28} className="animate-spin text-accent" aria-hidden="true" />
          <div className="text-[14px] font-medium text-ink">
            {dtMcpMarketConnect("steps.probingTitle", { name: item.name })}
          </div>
          <p className="max-w-sm text-[12px] text-ink-secondary">
            {dtMcpMarketConnect("steps.probingHint")}
          </p>
        </div>
      ) : probeError ? (
        <div
          role="alert"
          className="rounded-2xl border border-danger/35 bg-danger/8 p-4 space-y-2.5"
        >
          <div className="flex items-center gap-2 text-[14px] font-semibold text-danger">
            <AlertCircle size={17} aria-hidden="true" />
            {dtMcpMarketConnect("steps.probeErrorHeading")}
          </div>
          <p className="text-[13px] text-ink">{probeError}</p>
          <p className="text-[12px] text-ink-secondary">
            {dtMcpMarketConnect("steps.probeErrorHint")}
          </p>
        </div>
      ) : probeResult?.ok ? (
        <div
          role="status"
          className="rounded-2xl border border-success/35 bg-success/8 p-4 space-y-3"
        >
          <div className="flex items-start gap-2.5">
            <CheckCircle2 size={20} className="mt-0.5 shrink-0 text-success" aria-hidden="true" />
            <div className="min-w-0 flex-1 space-y-1">
              <div className="text-[15px] font-semibold text-ink">
                {probeResult.title || dtMcpMarketConnect("connect.probeOkTitle")}
              </div>
              <p className="text-[13px] leading-relaxed text-ink-secondary">
                {probeResult.message}
              </p>
            </div>
            {typeof (probeResult.toolCount ?? probeResult.tools?.length) === "number" && (
              <span className="shrink-0 rounded-full bg-success/14 px-2.5 py-1 text-[12px] font-medium tabular-nums text-success">
                {dtMcpMarketConnect("steps.toolsFound", { count: probeResult.toolCount ?? probeResult.tools?.length ?? 0 })}
              </span>
            )}
          </div>

          {probeResult.tools && probeResult.tools.length > 0 && (
            <details className="rounded-xl border border-hairline/70 bg-card/80 px-3 py-2 text-[12px]">
              <summary className="cursor-pointer font-medium text-ink">
                {dtMcpMarketConnect("steps.toolsDiscoveredSummary", { count: probeResult.tools.length })}
              </summary>
              <ul className="mt-2 max-h-40 space-y-1.5 overflow-y-auto border-t border-hairline/60 pt-2">
                {probeResult.tools.map((tool) => (
                  <li key={tool.name} className="flex flex-col">
                    <code className="font-mono text-[11px] font-medium text-ink">
                      {tool.name}
                    </code>
                    {tool.description && (
                      <span className="text-[11px] text-ink-secondary">
                        {tool.description}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      ) : probeResult ? (
        <div
          role="alert"
          className="rounded-2xl border border-danger/35 bg-danger/8 p-4 space-y-3"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle size={20} className="mt-0.5 shrink-0 text-danger" aria-hidden="true" />
            <div className="min-w-0 flex-1 space-y-1">
              <div className="text-[15px] font-semibold text-danger">
                {probeResult.title || dtMcpMarketConnect("connect.probeFailTitle")}
              </div>
              <p className="text-[13px] leading-relaxed text-ink">
                {probeResult.message}
              </p>
            </div>
          </div>

          {probeResult.suggestions.length > 0 && (
            <div className="rounded-xl border border-hairline/70 bg-card/90 p-3 space-y-1.5">
              <div className="text-[12px] font-semibold text-ink">{dtMcpMarketConnect("steps.troubleshooting")}</div>
              <ul className="list-disc space-y-1 pl-4 text-[12px] leading-relaxed text-ink-secondary">
                {probeResult.suggestions.map((tip, idx) => (
                  <li key={idx}>{tip}</li>
                ))}
              </ul>
            </div>
          )}

          {probeResult.code === "ip_whitelist" && envHint?.outboundIp && (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-warning/35 bg-warning/10 px-3 py-2 text-[12px]">
              <span>
                {dtMcpMarketConnect("steps.outboundIpLabel")}
                <code className="ml-1 rounded bg-raised px-1.5 py-0.5 font-mono text-ink">
                  {envHint.outboundIp}
                </code>
              </span>
              <button
                type="button"
                onClick={() => onCopyIp(envHint.outboundIp!)}
                className="inline-flex items-center gap-1 rounded-lg border border-hairline bg-card px-2 py-1 text-[11px] text-ink hover:bg-raised"
              >
                {copiedIp ? <Check size={11} className="text-success" /> : <Copy size={11} />}
                {copiedIp ? dtMcpMarket("common.copied") : dtMcpMarket("common.copyIp")}
              </button>
            </div>
          )}

          {rolledBack && (
            <p className="text-[11px] text-ink-secondary">
              {dtMcpMarketConnect("steps.rolledBackHint")}
            </p>
          )}
        </div>
      ) : null}
    </div>
  );
}

export function McpConnectAuthorizeStep({
  item,
  alias,
  headingRef,
  botScope,
  selectedBotIds,
  visibleBots,
  hasFundsRisk,
  fundsTools,
  riskAck,
  authError,
  onScopeChange,
  onToggleBot,
  onSelectAllBots,
  onRiskAckChange,
  onSubmit,
}: {
  item: McpMarketItemDetail;
  alias: string;
  headingRef: RefObject<HTMLHeadingElement | null>;
  botScope: "all" | "selected";
  selectedBotIds: string[];
  visibleBots: Bot[];
  hasFundsRisk: boolean;
  fundsTools: McpMarketTool[];
  riskAck: boolean;
  authError: string;
  onScopeChange: (scope: "all" | "selected") => void;
  onToggleBot: (botId: string) => void;
  onSelectAllBots: () => void;
  onRiskAckChange: (checked: boolean) => void;
  onSubmit: (event: React.FormEvent) => void;
}) {
  return (
    <form
      id="mcp-connect-step3-form"
      onSubmit={onSubmit}
      className="space-y-4"
    >
      <h2
        ref={headingRef}
        tabIndex={-1}
        className="text-[14px] font-semibold text-ink outline-none"
      >
        {dtMcpMarketConnect("steps.authorizeHeading")}
      </h2>

      {item.supports_multi_instance && (
        <div
          role="note"
          data-multi-instance-hint=""
          className="flex items-start gap-2 rounded-xl border border-warning/35 bg-warning/10 px-3.5 py-2.5 text-[12px] leading-relaxed text-warning"
        >
          <Store size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span>
            <strong>{dtMcpMarketConnect("steps.multiStoreTitle")}</strong>
            {dtMcpMarketConnect("steps.multiStoreBody", { name: formatInstanceDisplayName(item.name, alias) })}
          </span>
        </div>
      )}

      <fieldset className="space-y-2">
        <legend className="text-[12px] font-medium text-ink-secondary">{dtMcpMarketConnect("steps.scopeLegend")}</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          <label
            className={cn(
              "flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 transition-colors",
              botScope === "selected"
                ? "border-accent bg-accent/8"
                : "border-hairline bg-card hover:bg-raised/60",
            )}
          >
            <input
              type="radio"
              name="mcp-bot-scope"
              value="selected"
              checked={botScope === "selected"}
              onChange={() => onScopeChange("selected")}
              className="mt-0.5 accent-[var(--color-accent)]"
            />
            <div className="min-w-0 space-y-0.5">
              <div className="flex items-center gap-1.5 text-[13px] font-medium text-ink">
                {dtMcpMarketConnect("steps.scopeSelectedTitle")}
                {item.supports_multi_instance && (
                  <span className="rounded bg-success/14 px-1.5 py-0.5 text-[10px] font-medium text-success">
                    {dtMcpMarket("common.recommended")}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-ink-secondary">
                {dtMcpMarketConnect("steps.scopeSelectedDesc")}
              </p>
            </div>
          </label>

          <label
            className={cn(
              "flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 transition-colors",
              botScope === "all"
                ? "border-accent bg-accent/8"
                : "border-hairline bg-card hover:bg-raised/60",
            )}
          >
            <input
              type="radio"
              name="mcp-bot-scope"
              value="all"
              checked={botScope === "all"}
              onChange={() => onScopeChange("all")}
              className="mt-0.5 accent-[var(--color-accent)]"
            />
            <div className="min-w-0 space-y-0.5">
              <div className="flex items-center gap-1.5 text-[13px] font-medium text-ink">
                <Users size={13} className="text-accent" aria-hidden="true" />
                {dtMcpMarketConnect("steps.scopeAllTitle")}
              </div>
              <p className="text-[11px] text-ink-secondary">
                {dtMcpMarketConnect("steps.scopeAllDesc")}
              </p>
            </div>
          </label>
        </div>
      </fieldset>

      {botScope === "selected" && (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-[12px]">
            <span className="font-medium text-ink-secondary">
              {dtMcpMarketConnect("steps.selectedBotsCount", { count: selectedBotIds.length })}
            </span>
            {visibleBots.length > 0 && (
              <button
                type="button"
                onClick={onSelectAllBots}
                className="text-accent-text hover:underline"
              >
                {selectedBotIds.length === visibleBots.length
                  ? dtMcpMarketConnect("steps.clearSelection")
                  : dtMcpMarketConnect("steps.selectAll")}
              </button>
            )}
          </div>

          {visibleBots.length === 0 ? (
            <div className="rounded-xl border border-dashed border-hairline bg-card/60 px-4 py-6 text-center text-[12px] text-ink-secondary">
              {dtMcpMarketConnect("steps.noBotsAvailable")}
            </div>
          ) : (
            <div className="grid max-h-52 gap-2 overflow-y-auto sm:grid-cols-2">
              {visibleBots.map((bot) => {
                const checked = selectedBotIds.includes(bot.id);
                return (
                  <label
                    key={bot.id}
                    className={cn(
                      "flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2.5 transition-colors",
                      checked
                        ? "border-accent bg-accent/10"
                        : "border-hairline bg-card hover:bg-raised/60",
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => onToggleBot(bot.id)}
                      className="accent-[var(--color-accent)]"
                    />
                    <BotAvatar bot={bot} size={28} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[13px] font-medium text-ink">
                        {bot.name}
                      </div>
                      {bot.title && (
                        <div className="truncate text-[11px] text-ink-tertiary">
                          {bot.title}
                        </div>
                      )}
                    </div>
                  </label>
                );
              })}
            </div>
          )}
        </div>
      )}

      {hasFundsRisk && (
        <div
          data-high-risk-notice=""
          className="rounded-2xl border border-danger/40 bg-danger/8 p-3.5 space-y-2.5"
        >
          <div className="flex items-start gap-2 text-[13px] font-semibold text-danger">
            <ShieldAlert size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
            <span>{dtMcpMarketConnect("steps.fundsNoticeTitle")}</span>
          </div>
          <p className="text-[12px] leading-relaxed text-ink-secondary">
            {fundsTools.length > 0
              ? dtMcpMarketConnect("steps.fundsNoticeBodyWithTools", {
                  tools: fundsTools
                    .slice(0, 3)
                    .map((t) => t.title || t.name)
                    .join(dtMcpMarket("common.listSeparator")),
                })
              : dtMcpMarketConnect("steps.fundsNoticeBody")}
          </p>
          <label className="flex cursor-pointer items-start gap-2 rounded-xl border border-danger/25 bg-card/85 px-3 py-2 text-[12px] font-medium text-ink">
            <input
              type="checkbox"
              checked={riskAck}
              onChange={(e) => onRiskAckChange(e.target.checked)}
              className="mt-0.5 accent-[var(--color-danger)]"
            />
            <span>{dtMcpMarketConnect("steps.fundsAckLabel")}</span>
          </label>
        </div>
      )}

      {authError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl bg-danger/10 px-3.5 py-2.5 text-[12px] text-danger"
        >
          <AlertCircle size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span>{authError}</span>
        </div>
      )}
    </form>
  );
}

export function McpConnectDoneStep({
  item,
  alias,
  headingRef,
  stagedInstance,
  selectedBotCount,
  probeResult,
}: {
  item: McpMarketItemDetail;
  alias: string;
  headingRef: RefObject<HTMLHeadingElement | null>;
  stagedInstance: McpMarketInstalledInstance | null;
  selectedBotCount: number;
  probeResult: McpMarketProbeDiagnostic | null;
}) {
  return (
    <div className="flex flex-col items-center space-y-4 py-6 text-center">
      <div className="flex size-14 items-center justify-center rounded-2xl bg-success/14 text-success">
        <CheckCircle2 size={30} aria-hidden="true" />
      </div>
      <div className="space-y-1">
        <h2
          ref={headingRef}
          tabIndex={-1}
          className="text-[17px] font-semibold text-ink outline-none"
        >
          {dtMcpMarketConnect("steps.doneTitle", {
            name: formatInstanceDisplayName(item.name, stagedInstance?.alias ?? alias),
          })}
        </h2>
        <p className="text-[13px] text-ink-secondary">
          {stagedInstance?.botScope === "all"
            ? dtMcpMarketConnect("steps.doneAllBots")
            : dtMcpMarketConnect("steps.doneSelectedBots", {
                count: stagedInstance?.authorizedBotIds.length ?? selectedBotCount,
              })}
        </p>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2 text-[12px] text-ink-secondary">
        <span className="rounded-full bg-raised px-3 py-1">
          {dtMcpMarketConnect("steps.doneVersion", { version: stagedInstance?.installedVersion ?? item.version })}
        </span>
        {typeof (probeResult?.toolCount ?? probeResult?.tools?.length) === "number" && (
          <span className="rounded-full bg-success/12 px-3 py-1 text-success">
            {dtMcpMarketConnect("steps.doneToolsReady", {
              count: probeResult?.toolCount ?? probeResult?.tools?.length ?? 0,
            })}
          </span>
        )}
      </div>
    </div>
  );
}
