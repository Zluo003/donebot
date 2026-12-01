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
import { dtMcpMarket } from "./i18n/mcp-market";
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
            {dtMcpMarket("installed.uninstallTitle", { name: displayName })}
          </h1>
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            aria-label={dtMcpMarket("common.close")}
            className="rounded-lg p-1.5 text-ink-secondary hover:bg-raised hover:text-ink disabled:opacity-40"
          >
            <X size={15} aria-hidden="true" />
          </button>
        </header>

        <div className="space-y-3.5 px-5 py-4 text-[13px]">
          <p className="leading-relaxed text-ink-secondary">
            {dtMcpMarket("installed.uninstallBody")}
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
              <div className="font-medium text-ink">{dtMcpMarket("installed.deleteSecretsLabel")}</div>
              <p className="text-[12px] leading-relaxed text-ink-secondary">
                {instance.secretKeys.length > 0
                  ? dtMcpMarket("installed.deleteSecretsList", {
                      count: instance.secretKeys.length,
                      keys: instance.secretKeys.join(dtMcpMarket("common.listSeparator")),
                    })
                  : dtMcpMarket("installed.deleteSecretsFallback")}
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
            {dtMcpMarket("common.cancel")}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => onConfirm(deleteSecrets)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-danger px-4 py-1.5 text-[13px] font-medium text-white hover:opacity-90 disabled:opacity-50"
          >
            {busy ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : <Trash2 size={14} aria-hidden="true" />}
            {dtMcpMarket("installed.confirmUninstall")}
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
        const name = formatInstanceDisplayName(inst.name, inst.alias);
        onToast(
          typeof count === "number"
            ? dtMcpMarket("installed.toastTestOkWithCount", { name, count })
            : dtMcpMarket("installed.toastTestOk", { name }),
        );
      }
      await onReload();
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : dtMcpMarket("installed.testError"));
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
      const name = formatInstanceDisplayName(inst.name, inst.alias);
      onToast(
        dtMcpMarket(res.ok ? "installed.toastUpgradeOk" : "installed.toastUpgradeWarn", {
          name,
          version: nextVersion,
        }),
      );
      await onReload();
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : dtMcpMarket("installed.upgradeError"));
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
        dtMcpMarket(inst.enabled ? "installed.toastPaused" : "installed.toastEnabled", {
          name: formatInstanceDisplayName(inst.name, inst.alias),
        }),
      );
      await onReload();
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : dtMcpMarket("installed.toggleError"));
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
        deleteSecrets && res.deletedSecretCount > 0
          ? dtMcpMarket("installed.toastUninstalledWithSecrets", {
              name: displayName,
              count: res.deletedSecretCount,
            })
          : dtMcpMarket("installed.toastUninstalled", { name: displayName }),
      );
      await onReload();
    } catch (cause) {
      setUninstallError(cause instanceof Error ? cause.message : dtMcpMarket("installed.uninstallError"));
    } finally {
      setBusyKey(null);
    }
  };

  if (loading && instances.length === 0) {
    return (
      <div className="flex items-center justify-center gap-2 py-16 text-[13px] text-ink-secondary">
        <Loader2 size={16} className="animate-spin" aria-hidden="true" />
        {dtMcpMarket("installed.loading")}
      </div>
    );
  }

  if (instances.length === 0) {
    return (
      <div className="rounded-2xl border border-hairline bg-card px-6 py-14 text-center space-y-3">
        <div className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-raised text-ink-secondary">
          <Store size={22} aria-hidden="true" />
        </div>
        <div className="text-[15px] font-medium text-ink">{dtMcpMarket("installed.emptyTitle")}</div>
        <p className="mx-auto max-w-md text-[13px] text-ink-secondary">
          {dtMcpMarket("installed.emptyBody")}
        </p>
        <button
          type="button"
          onClick={onBrowseCatalog}
          className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-[13px] font-medium text-white hover:opacity-90"
        >
          {dtMcpMarket("installed.browseCatalog")}
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-3.5" data-mcp-installed-list="">
      {catalogOffline && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-warning/30 bg-warning/10 px-3.5 py-2.5 text-[12px] text-warning"
        >
          <AlertTriangle size={14} className="shrink-0" aria-hidden="true" />
          <span>{dtMcpMarket("installed.offlineNotice")}</span>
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
                        {dtMcpMarket("installed.hotUpgradeCta", { version: inst.latestVersion })}
                      </button>
                    )}
                    {inst.hasHighRiskTools && (
                      <span
                        title={dtMcpMarket("installed.highRiskTitle")}
                        className="inline-flex items-center gap-0.5 rounded-full bg-danger/12 px-2 py-0.5 text-[11px] font-medium text-danger"
                      >
                        <ShieldAlert size={11} aria-hidden="true" />
                        {dtMcpMarket("risk.funds")}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-ink-secondary">
                    <span>{dtMcpMarket("installed.idPrefix")}<code className="font-mono text-[11px] text-ink-tertiary">{inst.serverName}</code></span>
                    {inst.modeLabel && <span>{dtMcpMarket("installed.modeLabel", { label: inst.modeLabel })}</span>}
                    {inst.secretKeys.length > 0 && (
                      <span className="inline-flex items-center gap-1 text-success">
                        <ShieldCheck size={12} aria-hidden="true" />
                        {dtMcpMarket("installed.vaultSecretsCount", { count: inst.secretKeys.length })}
                      </span>
                    )}
                    {probe?.probedAt && (
                      <span className="text-ink-tertiary">
                        {dtMcpMarket("installed.lastChecked", { time: formatProbeTime(probe.probedAt) })}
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
                  {dtMcpMarket("installed.actionTest")}
                </button>
                <button
                  type="button"
                  disabled={busyKey !== null}
                  onClick={() => onManage(inst)}
                  className="inline-flex items-center gap-1 rounded-xl border border-accent/40 bg-accent/10 px-3 py-1.5 text-[12px] font-medium text-accent-text hover:bg-accent/18 disabled:opacity-45"
                >
                  <Settings2 size={13} aria-hidden="true" />
                  {dtMcpMarket("installed.actionManage")}
                </button>
                <button
                  type="button"
                  disabled={busyKey !== null}
                  onClick={() => void handleToggleEnabled(inst)}
                  aria-label={dtMcpMarket(inst.enabled ? "installed.disableAria" : "installed.enableAria", { name: displayName })}
                  title={dtMcpMarket(inst.enabled ? "installed.pauseTitle" : "installed.enableTitle")}
                  className="inline-flex items-center gap-1 rounded-xl border border-hairline px-2.5 py-1.5 text-[12px] text-ink-secondary hover:bg-raised hover:text-ink disabled:opacity-45"
                >
                  {busyKey === `toggle:${inst.serverName}` ? (
                    <Loader2 size={13} className="animate-spin" aria-hidden="true" />
                  ) : (
                    <Power size={13} aria-hidden="true" />
                  )}
                  {dtMcpMarket(inst.enabled ? "installed.actionDisable" : "installed.actionEnable")}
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
                  {dtMcpMarket("installed.actionUninstall")}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 border-t border-hairline/55 pt-3 text-[12px]">
              <span className="shrink-0 text-ink-tertiary">{dtMcpMarket("installed.authorizedBotsLabel")}</span>
              {inst.botScope === "all" ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-raised px-2.5 py-0.5 font-medium text-ink">
                  <Users size={12} className="text-accent" aria-hidden="true" />
                  {dtMcpMarket("installed.allBotsAvailable")}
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
                      {dtMcpMarket("installed.moreBots", { count: authorizedBots.length - 6 })}
                    </span>
                  )}
                </div>
              ) : inst.authorizedBotIds.length > 0 ? (
                <span className="text-ink-secondary">
                  {dtMcpMarket("installed.assignedBotsCount", { count: inst.authorizedBotIds.length })}
                </span>
              ) : (
                <span className="text-warning">
                  {dtMcpMarket("installed.noBotsAuthorized")}
                </span>
              )}
            </div>

            {probe && (!probe.ok || probes[inst.serverName]) && (
              <div
                role={probe.ok ? "status" : "alert"}
                className={cn(
                  "rounded-xl border px-3.5 py-2.5 text-[12px] space-y-1",
                  probe.ok
                    ? "border-success/30 bg-success/10 text-success"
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
                      {dtMcpMarket("installed.toolsAvailableInline", {
                        count: probe.toolCount ?? probe.tools?.length ?? 0,
                      })}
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
                {dtMcpMarket("common.processing")}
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
