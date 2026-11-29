import { useId, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowUpCircle,
  CheckCircle2,
  FlaskConical,
  Loader2,
  Power,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  Store,
  Trash2,
  Users,
  X,
} from "lucide-react";
import type {
  McpMarketInstalledInstance,
  McpMarketProbeDiagnostic,
} from "../../shared/donebot-mcp-market";
import { BotAvatar } from "@/components/Avatar";
import { cn } from "@/lib/cn";
import { useStore } from "@/state/store";
import {
  formatInstanceDisplayName,
  formatProbeTime,
  healthBadgeMeta,
  mcpMarketApi,
} from "./mcp-market-api";
import { useNativeModalDialog } from "./mcp-market-dialog";
import { McpMarketIcon } from "./McpMarketIcon";
import "./mcp-market.css";

function UninstallDialog({
  instance,
  busy,
  error,
  onCancel,
  onConfirm,
}: {
  instance: McpMarketInstalledInstance;
  busy: boolean;
  error: string;
  onCancel: () => void;
  onConfirm: (deleteSecrets: boolean) => void;
}) {
  const titleId = useId();
  const [deleteSecrets, setDeleteSecrets] = useState(true);
  const { dialogRef, closedByProps } = useNativeModalDialog({
    open: true,
    busy,
    onClose: onCancel,
  });
  const displayName = formatInstanceDisplayName(instance.name, instance.alias);

  return (
    <dialog
      ref={dialogRef}
      {...closedByProps}
      aria-labelledby={titleId}
      data-mcp-uninstall-dialog=""
      className="mcp-market-dialog w-[calc(100vw-2rem)] max-w-md"
    >
      <div className="flex w-full flex-col overflow-hidden rounded-2xl border border-hairline bg-panel text-ink shadow-2xl">
        <header className="flex items-center justify-between border-b border-hairline px-5 py-3.5">
          <h1 id={titleId} className="text-[15px] font-semibold text-ink">
            卸载「{displayName}」
          </h1>
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            aria-label="关闭"
            className="rounded-lg p-1.5 text-ink-secondary hover:bg-raised hover:text-ink disabled:opacity-40"
          >
            <X size={15} aria-hidden="true" />
          </button>
        </header>

        <div className="space-y-3.5 px-5 py-4 text-[13px]">
          <p className="leading-relaxed text-ink-secondary">
            卸载后，所有已授权的 Bot 将立即失去该连接的能力，但不会影响你的历史聊天记录。
          </p>

          <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-hairline bg-card px-3.5 py-3">
            <input
              type="checkbox"
              checked={deleteSecrets}
              disabled={busy}
              onChange={(e) => setDeleteSecrets(e.target.checked)}
              className="mt-0.5 accent-[var(--color-danger)]"
            />
            <div className="min-w-0 space-y-0.5">
              <div className="font-medium text-ink">同时从保险箱销毁密钥</div>
              <p className="text-[12px] leading-relaxed text-ink-secondary">
                {instance.secretKeys.length > 0
                  ? `将同步永久删除本连接保存在保险箱中的 ${instance.secretKeys.length} 项加密密钥（${instance.secretKeys.join("、")}）。`
                  : "如存在关联的保险箱密钥，卸载时一并清理销毁。"}
              </p>
            </div>
          </label>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl bg-danger/10 px-3 py-2 text-[12px] text-danger"
            >
              <AlertCircle size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}
        </div>

        <footer className="flex items-center justify-end gap-2 border-t border-hairline px-5 py-3">
          <button
            type="button"
            autoFocus
            disabled={busy}
            onClick={onCancel}
            className="rounded-xl border border-hairline px-3.5 py-1.5 text-[13px] text-ink-secondary hover:bg-raised hover:text-ink disabled:opacity-40"
          >
            取消
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => onConfirm(deleteSecrets)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-danger px-4 py-1.5 text-[13px] font-medium text-white hover:opacity-90 disabled:opacity-50"
          >
            {busy ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : <Trash2 size={14} aria-hidden="true" />}
            确认卸载
          </button>
        </footer>
      </div>
    </dialog>
  );
}

export function McpMarketInstalledTab({
  instances,
  loading,
  catalogOffline,
  onReload,
  onManage,
  onBrowseCatalog,
  onToast,
  onError,
}: {
  instances: McpMarketInstalledInstance[];
  loading: boolean;
  catalogOffline?: boolean;
  onReload: () => Promise<void>;
  onManage: (instance: McpMarketInstalledInstance) => void;
  onBrowseCatalog: () => void;
  onToast: (message: string) => void;
  onError: (message: string) => void;
}) {
  const { state } = useStore();
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [probes, setProbes] = useState<Record<string, McpMarketProbeDiagnostic>>({});
  const [uninstalling, setUninstalling] = useState<McpMarketInstalledInstance | null>(null);
  const [uninstallError, setUninstallError] = useState("");

  const botMap = new Map((state.bots ?? []).map((b) => [b.id, b]));

  const handleTest = async (inst: McpMarketInstalledInstance) => {
    setBusyKey(`test:${inst.serverName}`);
    onError("");
    try {
      const res = await mcpMarketApi.test(inst.serverName);
      setProbes((prev) => ({ ...prev, [inst.serverName]: res.probe }));
      if (res.ok) {
        const count = res.probe.toolCount ?? res.probe.tools?.length;
        onToast(
          `「${formatInstanceDisplayName(inst.name, inst.alias)}」连通正常${typeof count === "number" ? `（发现 ${count} 个工具）` : ""}`,
        );
      }
      await onReload();
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : "测试连通失败，请稍后重试。");
    } finally {
      setBusyKey(null);
    }
  };

  const handleHotUpgrade = async (inst: McpMarketInstalledInstance) => {
    setBusyKey(`upgrade:${inst.serverName}`);
    onError("");
    try {
      const res = await mcpMarketApi.update(inst.serverName, {
        upgradeBundle: true,
        retest: true,
      });
      if (res.probe) {
        setProbes((prev) => ({ ...prev, [inst.serverName]: res.probe! }));
      }
      const nextVersion = res.instance.installedVersion;
      onToast(
        `「${formatInstanceDisplayName(inst.name, inst.alias)}」已热更新至 v${nextVersion}${res.ok ? "并探测通过" : "，但连通探测需要检查"}`,
      );
      await onReload();
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : "热更新失败，请稍后重试。");
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggleEnabled = async (inst: McpMarketInstalledInstance) => {
    setBusyKey(`toggle:${inst.serverName}`);
    onError("");
    try {
      await mcpMarketApi.update(inst.serverName, {
        enabled: !inst.enabled,
        retest: false,
      });
      onToast(
        `已${inst.enabled ? "暂停" : "启用"}「${formatInstanceDisplayName(inst.name, inst.alias)}」`,
      );
      await onReload();
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : "切换状态失败，请稍后重试。");
    } finally {
      setBusyKey(null);
    }
  };

  const handleConfirmUninstall = async (deleteSecrets: boolean) => {
    if (!uninstalling) return;
    setBusyKey(`delete:${uninstalling.serverName}`);
    setUninstallError("");
    try {
      const res = await mcpMarketApi.uninstall(uninstalling.serverName, deleteSecrets);
      const displayName = formatInstanceDisplayName(uninstalling.name, uninstalling.alias);
      setUninstalling(null);
      onToast(
        `已卸载「${displayName}」${deleteSecrets && res.deletedSecretCount > 0 ? `，并从保险箱销毁 ${res.deletedSecretCount} 项密钥` : ""}`,
      );
      await onReload();
    } catch (cause) {
      setUninstallError(cause instanceof Error ? cause.message : "卸载失败，请稍后重试。");
    } finally {
      setBusyKey(null);
    }
  };

  if (loading && instances.length === 0) {
    return (
      <div className="flex items-center justify-center gap-2 py-16 text-[13px] text-ink-secondary">
        <Loader2 size={16} className="animate-spin" aria-hidden="true" />
        正在加载已连接的 MCP 实例…
      </div>
    );
  }

  if (instances.length === 0) {
    return (
      <div className="rounded-2xl border border-hairline bg-card px-6 py-14 text-center space-y-3">
        <div className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-raised text-ink-secondary">
          <Store size={22} aria-hidden="true" />
        </div>
        <div className="text-[15px] font-medium text-ink">还没有通过市场连接的 MCP 服务</div>
        <p className="mx-auto max-w-md text-[13px] text-ink-secondary">
          去「连接市场」挑一个常用服务（如高德地图、飞书、妙手 ERP），3 步填好凭据就能让 Bot 立刻干活。
        </p>
        <button
          type="button"
          onClick={onBrowseCatalog}
          className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-[13px] font-medium text-white hover:opacity-90"
        >
          去连接市场看看
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-3.5" data-mcp-installed-list="">
      {catalogOffline && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/8 px-3.5 py-2.5 text-[12px] text-amber-700 dark:text-amber-300"
        >
          <AlertTriangle size={14} className="shrink-0" aria-hidden="true" />
          <span>当前暂时无法连接市场目录，仅展示本机已安装实例状态（暂无法检测云端新版本）。</span>
        </div>
      )}

      {instances.map((inst) => {
        const displayName = formatInstanceDisplayName(inst.name, inst.alias);
        const health = healthBadgeMeta(inst.health, inst.enabled);
        const probe = probes[inst.serverName] ?? inst.lastProbe;
        const rowBusy = busyKey !== null && busyKey.endsWith(`:${inst.serverName}`);
        const authorizedBots = inst.authorizedBotIds
          .map((id) => botMap.get(id))
          .filter((b): b is NonNullable<typeof b> => Boolean(b));

        return (
          <article
            key={inst.serverName}
            data-mcp-instance={inst.serverName}
            className="rounded-2xl border border-hairline/80 bg-card p-4 space-y-3.5 transition-colors hover:border-hairline"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex min-w-0 items-start gap-3">
                <McpMarketIcon
                  iconKey={inst.iconKey}
                  iconUrl={inst.iconUrl}
                  slug={inst.slug}
                  name={inst.name}
                  size={42}
                />
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="truncate text-[15px] font-semibold text-ink">{displayName}</h3>
                    <span
                      data-instance-health={inst.health}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium",
                        health.badgeClass,
                      )}
                    >
                      <span className={cn("size-1.5 rounded-full", health.dotClass)} aria-hidden="true" />
                      {health.label}
                    </span>
                    <span className="rounded-full bg-raised px-2 py-0.5 font-mono text-[11px] text-ink-secondary">
                      v{inst.installedVersion}
                    </span>
                    {inst.updateAvailable && inst.latestVersion && (
                      <button
                        type="button"
                        disabled={busyKey !== null}
                        onClick={() => void handleHotUpgrade(inst)}
                        className="inline-flex items-center gap-1 rounded-full bg-accent px-2.5 py-0.5 text-[11px] font-medium text-white shadow-xs hover:opacity-90 disabled:opacity-50"
                      >
                        {busyKey === `upgrade:${inst.serverName}` ? (
                          <Loader2 size={11} className="animate-spin" aria-hidden="true" />
                        ) : (
                          <ArrowUpCircle size={12} aria-hidden="true" />
                        )}
                        热更新至 v{inst.latestVersion}
                      </button>
                    )}
                    {inst.hasHighRiskTools && (
                      <span
                        title="包含涉及资金/交易的高风险工具"
                        className="inline-flex items-center gap-0.5 rounded-full bg-danger/12 px-2 py-0.5 text-[11px] font-medium text-danger"
                      >
                        <ShieldAlert size={11} aria-hidden="true" />
                        涉及资金
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-ink-secondary">
                    <span>标识：<code className="font-mono text-[11px] text-ink-tertiary">{inst.serverName}</code></span>
                    {inst.modeLabel && <span>模式：{inst.modeLabel}</span>}
                    {inst.secretKeys.length > 0 && (
                      <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                        <ShieldCheck size={12} aria-hidden="true" />
                        保险箱已加密 {inst.secretKeys.length} 项密钥
                      </span>
                    )}
                    {probe?.probedAt && (
                      <span className="text-ink-tertiary">
                        上次探测：{formatProbeTime(probe.probedAt)}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={busyKey !== null}
                  onClick={() => void handleTest(inst)}
                  className="inline-flex items-center gap-1 rounded-xl border border-hairline bg-app/60 px-3 py-1.5 text-[12px] font-medium text-ink hover:bg-raised disabled:opacity-45"
                >
                  {busyKey === `test:${inst.serverName}` ? (
                    <Loader2 size={13} className="animate-spin" aria-hidden="true" />
                  ) : (
                    <FlaskConical size={13} aria-hidden="true" />
                  )}
                  测试连通
                </button>
                <button
                  type="button"
                  disabled={busyKey !== null}
                  onClick={() => onManage(inst)}
                  className="inline-flex items-center gap-1 rounded-xl border border-accent/40 bg-accent/10 px-3 py-1.5 text-[12px] font-medium text-accent-text hover:bg-accent/18 disabled:opacity-45"
                >
                  <Settings2 size={13} aria-hidden="true" />
                  管理凭据与 Bot 授权
                </button>
                <button
                  type="button"
                  disabled={busyKey !== null}
                  onClick={() => void handleToggleEnabled(inst)}
                  aria-label={inst.enabled ? `停用 ${displayName}` : `启用 ${displayName}`}
                  title={inst.enabled ? "暂停该连接" : "重新启用该连接"}
                  className="inline-flex items-center gap-1 rounded-xl border border-hairline px-2.5 py-1.5 text-[12px] text-ink-secondary hover:bg-raised hover:text-ink disabled:opacity-45"
                >
                  {busyKey === `toggle:${inst.serverName}` ? (
                    <Loader2 size={13} className="animate-spin" aria-hidden="true" />
                  ) : (
                    <Power size={13} aria-hidden="true" />
                  )}
                  {inst.enabled ? "停用" : "启用"}
                </button>
                <button
                  type="button"
                  disabled={busyKey !== null}
                  onClick={() => {
                    setUninstallError("");
                    setUninstalling(inst);
                  }}
                  className="inline-flex items-center gap-1 rounded-xl border border-hairline px-2.5 py-1.5 text-[12px] text-ink-secondary hover:border-danger/40 hover:bg-danger/10 hover:text-danger disabled:opacity-45"
                >
                  <Trash2 size={13} aria-hidden="true" />
                  卸载
                </button>
              </div>
            </div>

            {/* Authorized bots strip */}
            <div className="flex flex-wrap items-center gap-2 border-t border-hairline/55 pt-3 text-[12px]">
              <span className="shrink-0 text-ink-tertiary">已授权 Bot：</span>
              {inst.botScope === "all" ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-raised px-2.5 py-0.5 font-medium text-ink">
                  <Users size={12} className="text-accent" aria-hidden="true" />
                  全部 Bot 可用
                </span>
              ) : authorizedBots.length > 0 ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  {authorizedBots.slice(0, 6).map((bot) => (
                    <span
                      key={bot.id}
                      className="inline-flex items-center gap-1.5 rounded-full border border-hairline/70 bg-app/70 py-0.5 pl-1 pr-2.5 text-[12px] text-ink"
                    >
                      <BotAvatar bot={bot} size={18} />
                      <span className="max-w-[120px] truncate">{bot.name}</span>
                    </span>
                  ))}
                  {authorizedBots.length > 6 && (
                    <span className="rounded-full bg-raised px-2 py-0.5 text-[11px] text-ink-secondary">
                      +{authorizedBots.length - 6} 位
                    </span>
                  )}
                </div>
              ) : inst.authorizedBotIds.length > 0 ? (
                <span className="text-ink-secondary">
                  已绑定 {inst.authorizedBotIds.length} 位 Bot
                </span>
              ) : (
                <span className="text-amber-600 dark:text-amber-400">
                  暂未授权给任何 Bot（点击「管理凭据与 Bot 授权」完成绑定）
                </span>
              )}
            </div>

            {/* Inline diagnostic box */}
            {probe && (!probe.ok || probes[inst.serverName]) && (
              <div
                role={probe.ok ? "status" : "alert"}
                className={cn(
                  "rounded-xl border px-3.5 py-2.5 text-[12px] space-y-1",
                  probe.ok
                    ? "border-emerald-500/30 bg-emerald-500/8 text-emerald-700 dark:text-emerald-300"
                    : "border-danger/30 bg-danger/8 text-danger",
                )}
              >
                <div className="flex items-center gap-1.5 font-medium">
                  {probe.ok ? (
                    <CheckCircle2 size={14} aria-hidden="true" />
                  ) : (
                    <AlertTriangle size={14} aria-hidden="true" />
                  )}
                  <span>{probe.title}</span>
                  {probe.ok && typeof (probe.toolCount ?? probe.tools?.length) === "number" && (
                    <span className="ml-1 font-normal opacity-90">
                      · 可用工具 {probe.toolCount ?? probe.tools?.length} 个
                    </span>
                  )}
                </div>
                <p className="text-ink-secondary">{probe.message}</p>
                {!probe.ok && probe.suggestions.length > 0 && (
                  <ul className="list-disc pl-4 text-ink-secondary">
                    {probe.suggestions.map((s, idx) => (
                      <li key={idx}>{s}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {rowBusy && (
              <div className="sr-only" role="status">
                正在处理中…
              </div>
            )}
          </article>
        );
      })}

      {uninstalling && (
        <UninstallDialog
          instance={uninstalling}
          busy={busyKey === `delete:${uninstalling.serverName}`}
          error={uninstallError}
          onCancel={() => setUninstalling(null)}
          onConfirm={(deleteSecrets) => void handleConfirmUninstall(deleteSecrets)}
        />
      )}
    </div>
  );
}
