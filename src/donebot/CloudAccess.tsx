import { useCallback, useEffect, useId, useRef, useState } from "react";
import { AlertCircle, ArrowUpRight, CheckCircle2, Cloud, Coins, Loader2, RefreshCw } from "lucide-react";
import { api } from "@/state/api";
import { SettingsGroup, SIMPLE_CARD, Switch } from "@/components/SettingsPrimitives";
import { cn } from "@/lib/cn";
import { activeLocale } from "@/lib/i18n";
import { randomUuid } from "@/lib/random-uuid";
import type { DoneBotCloudAction, DoneBotCloudMutation, DoneBotCloudMutationResult, DoneBotCloudSnapshot } from "../../shared/donebot-cloud";
import { DoneBotBotLink } from "./BotLink";
import { formatRmbBalance, formatRmbBalanceFull, formatRmbPlanPrice } from "./currency";
import { dtSettings, type SettingsMessageKey } from "./i18n/settings";

const button = "ui-button inline-flex items-center justify-center gap-1.5 disabled:cursor-not-allowed disabled:opacity-50";
const problem = (cause: unknown) => cause instanceof Error ? cause.message : dtSettings("cloud.requestFailed");
const OPERATION_PROBLEM_KEYS: Record<string, SettingsMessageKey> = {
  billing_insufficient_balance: "cloud.error.insufficientBalance",
  capacity_unavailable: "cloud.error.capacityUnavailable",
  billing_failed: "cloud.error.billingFailed",
};

type StatusTone = "success" | "accent" | "danger" | "neutral";
const badgeTone: Record<StatusTone, { pill: string; dot: string }> = {
  success: { pill: "bg-success/12 text-success ring-success/25", dot: "bg-success" },
  accent: { pill: "bg-accent/12 text-accent-text ring-accent/25", dot: "bg-accent animate-pulse" },
  danger: { pill: "bg-danger/12 text-danger ring-danger/25", dot: "bg-danger" },
  neutral: { pill: "bg-ink/[0.06] text-ink-secondary ring-ink/10", dot: "bg-ink-tertiary" },
};

function formatBalance(balanceCents: number | string | null): { display: string; full?: string } {
  if (balanceCents === null) return { display: dtSettings("cloud.unavailable") };
  const value = Number(balanceCents) / 100;
  if (!Number.isFinite(value)) return { display: dtSettings("cloud.unavailable") };
  return {
    display: formatRmbBalance(value),
    full: formatRmbBalanceFull(value),
  };
}

export function DoneBotCloudAccess({ heading = true, onPurchase }: { heading?: boolean; onPurchase?: () => void }) {
  const [snapshot, setSnapshot] = useState<DoneBotCloudSnapshot | null>(null);
  const [pending, setPending] = useState<DoneBotCloudMutation | null>(null);
  const [loading, setLoading] = useState(false), [busy, setBusy] = useState(false);
  const [error, setError] = useState(""), [notice, setNotice] = useState("");
  const renewTitleId = useId(), renewDescId = useId();
  const epoch = useRef(0);
  const flight = useRef(false);
  const alive = useRef(true);

  const refresh = useCallback(async (background = false) => {
    const generation = ++epoch.current;
    if (!background) setLoading(true);
    try {
      const next = await api<DoneBotCloudSnapshot>("/api/donebot/cloud", { background });
      if (epoch.current !== generation) return;
      setSnapshot(next); setError("");
      setPending(current => current && current.account_id === next.account_id && current.monthly_price === next.plan.monthly_price ? current : null);
    } catch (cause) {
      if (epoch.current === generation) { setSnapshot(null); setError(problem(cause)); }
    } finally {
      if (epoch.current === generation) setLoading(false);
    }
  }, []);

  useEffect(() => { alive.current = true; void refresh(); return () => { alive.current = false; epoch.current++; }; }, [refresh]);
  useEffect(() => {
    if (busy || loading || pending) return;
    const timer = window.setInterval(() => { if (!document.hidden) void refresh(true); }, 3000);
    return () => window.clearInterval(timer);
  }, [busy, loading, pending, refresh]);

  const instance = snapshot?.instance;
  const paid = !!instance?.paid_until && Date.parse(instance.paid_until) > Date.now();
  const renewable = paid && (instance?.subscription_state === "active" || instance?.subscription_state === "pending");
  const autoRenew = instance?.auto_renew ?? instance?.subscription_state !== "cancelled";
  const ready = !!instance && instance.actual === "running" && instance.desired === "running" && instance.subscription_state === "active" && paid && !instance.purge_locked;
  // Personal Cloud operations are ordered oldest-first by donebot-api; ignore historical failures once healthy.
  const latestOperation = snapshot?.operations.at(-1);
  const failed = instance?.actual === "error" && latestOperation?.action === "start" && latestOperation.state === "failed";
  const failure = instance?.error || (!ready && latestOperation?.state === "failed" ? latestOperation.error : "");
  const status = !instance
    ? dtSettings("cloud.status.notActivated")
    : instance.purge_locked
      ? dtSettings("cloud.status.purging")
      : failed
        ? dtSettings("cloud.status.activationFailed")
        : !paid
          ? dtSettings("cloud.status.expired")
          : ready
            ? dtSettings("cloud.status.running")
            : instance.desired === "stopped" && instance.actual === "stopped"
              ? dtSettings("cloud.status.stopped")
              : instance.actual === "error"
                ? dtSettings("cloud.status.needsRecovery")
                : dtSettings("cloud.status.preparing");
  const tone: StatusTone = ready ? "success"
    : (failed || instance?.purge_locked || instance?.actual === "error") ? "danger"
      : (instance && paid && instance.desired === "running" && !ready) ? "accent"
        : "neutral";

  const confirm = (action: DoneBotCloudAction) => {
    if (!snapshot || flight.current || pending) return;
    setError(""); setNotice("");
    setPending({ action, id: instance?.id, key: randomUuid(), account_id: snapshot.account_id, monthly_price: snapshot.plan.monthly_price });
  };

  const submit = async () => {
    if (!pending || flight.current) return;
    const generation = ++epoch.current;
    flight.current = true; setLoading(false); setBusy(true); setError("");
    try {
      const result = await api<DoneBotCloudMutationResult>("/api/donebot/cloud", { method: "POST", body: JSON.stringify(pending) });
      if (generation !== epoch.current) return;
      setPending(null); setNotice(result.operation.state === "failed" ? "" : dtSettings("cloud.notice.accepted"));
      await refresh();
    } catch (cause) { if (generation === epoch.current) setError(problem(cause)); }
    finally { flight.current = false; if (alive.current) setBusy(false); }
  };

  const connect = async () => {
    if (!instance || !snapshot || !ready || flight.current) return;
    const workspaces = window.ogb?.workspaces;
    if (!workspaces?.add) { setError(dtSettings("cloud.error.desktopOnly")); return; }
    const generation = ++epoch.current;
    flight.current = true; setLoading(false); setBusy(true); setError(""); setNotice("");
    try {
      if (workspaces.openCloud) {
        const outcome = await workspaces.openCloud(instance.id, snapshot.account_id);
        if (epoch.current === generation && outcome.outcome === "connected") setNotice(dtSettings("cloud.notice.connected"));
        return;
      }
      const result = await api<{ url: string }>("/api/donebot/cloud/connect", { method: "POST", body: JSON.stringify({ id: instance.id, account_id: snapshot.account_id }) });
      const current = await api<DoneBotCloudSnapshot>("/api/donebot/cloud");
      if (epoch.current !== generation) return;
      if (current.account_id !== snapshot.account_id || current.instance?.id !== instance.id) {
        setSnapshot(current); setPending(null); throw new Error("Account changed");
      }
      if (current.instance.actual !== "running" || current.instance.desired !== "running" || current.instance.subscription_state !== "active" ||
        current.instance.purge_locked || !current.instance.paid_until || Date.parse(current.instance.paid_until) <= Date.now()) throw new Error("Instance unavailable");
      const outcome = await workspaces.add("link", result.url);
      if (epoch.current !== generation) return;
      if (outcome === false || typeof outcome === "object" && outcome?.outcome !== "connected") throw new Error("Cloud pairing failed");
      setNotice(dtSettings("cloud.notice.connected"));
    } catch { if (epoch.current === generation) setError(dtSettings("cloud.error.connectFailed")); }
    finally { flight.current = false; if (alive.current) setBusy(false); }
  };

  const balance = snapshot ? formatBalance(snapshot.balance_cents) : null;
  const showAutoRenewSwitch = Boolean(instance && renewable && !instance.purge_locked);
  const showBotLink = Boolean(instance && window.ogb?.workspaces?.botLink);
  const showSettingsCard = showAutoRenewSwitch || showBotLink;
  const failureKey = failure ? OPERATION_PROBLEM_KEYS[failure] : undefined;

  return <section data-donebot-cloud-access className="flex w-full flex-col gap-5">
    <div className={cn(SIMPLE_CARD, "flex flex-col gap-4 p-4 sm:p-5")}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-ink/[0.06] text-ink ring-1 ring-inset ring-ink/[0.08]">
            <Cloud size={19} aria-hidden="true" />
          </div>
          <div className="min-w-0">
            {heading ? (
              <h3 className="text-[15px] font-semibold leading-5 text-ink">DoneBot Cloud</h3>
            ) : (
              <div className="text-[15px] font-semibold leading-5 text-ink">DoneBot Cloud</div>
            )}
            <p className="mt-0.5 truncate text-[12px] text-ink-secondary">
              {snapshot ? snapshot.email : dtSettings("cloud.subtitle")}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {snapshot && (
            <span
              role="status"
              className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-medium ring-1 ring-inset", badgeTone[tone].pill)}
            >
              <span aria-hidden="true" className={cn("size-1.5 rounded-full", badgeTone[tone].dot)} />
              {status}
            </span>
          )}
          <button
            type="button"
            disabled={busy || loading}
            onClick={() => void refresh()}
            className={`${button} text-[12px]`}
          >
            <RefreshCw size={13} aria-hidden="true" className={loading ? "animate-spin" : ""} />
            {dtSettings("cloud.refresh")}
          </button>
        </div>
      </div>

      {loading && !snapshot && (
        <p role="status" className="flex items-center gap-2 rounded-xl bg-inset/70 px-3.5 py-3 text-[13px] text-ink-secondary">
          <Loader2 size={14} aria-hidden="true" className="animate-spin" />
          {dtSettings("cloud.loading")}
        </p>
      )}

      {snapshot && <>
        <dl className={cn("grid w-full gap-2.5", instance ? "grid-cols-1 sm:grid-cols-3" : "grid-cols-1 sm:grid-cols-2")}>
          <div className="rounded-xl bg-inset/80 px-3.5 py-2.5 ring-1 ring-inset ring-ink/[0.06]">
            <dt className="text-[12px] text-ink-secondary">{dtSettings("cloud.monthlyFee")}</dt>
            <dd className="mt-1 text-[15px] font-semibold tabular-nums text-ink" data-cloud-price>
              {dtSettings("cloud.pricePerMonth", { price: formatRmbPlanPrice(snapshot.plan.monthly_price) })}
            </dd>
          </div>
          <div className="rounded-xl bg-inset/80 px-3.5 py-2.5 ring-1 ring-inset ring-ink/[0.06]">
            <dt className="text-[12px] text-ink-secondary">{dtSettings("account.balanceLabel")}</dt>
            <dd className="mt-1 text-[15px] font-semibold tabular-nums text-ink" data-cloud-balance title={balance?.full}>
              {balance?.display}
            </dd>
          </div>
          {instance && (
            <div className="rounded-xl bg-inset/80 px-3.5 py-2.5 ring-1 ring-inset ring-ink/[0.06]">
              <dt className="text-[12px] text-ink-secondary">{dtSettings("cloud.paidUntil")}</dt>
              <dd className="mt-1 text-[13px] font-medium tabular-nums text-ink">
                {instance.paid_until ? new Date(instance.paid_until).toLocaleString(activeLocale()) : dtSettings("cloud.status.notActivated")}
              </dd>
            </div>
          )}
        </dl>

        {failure && (
          <div role="alert" className="flex items-start gap-2.5 rounded-xl bg-danger/10 px-3.5 py-2.5 text-[13px] text-danger ring-1 ring-inset ring-danger/20">
            <AlertCircle size={15} aria-hidden="true" className="mt-0.5 shrink-0" />
            <span>{failureKey ? dtSettings(failureKey) : dtSettings("cloud.error.lastOpFailed")}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2.5">
          {(!instance || !paid || instance.desired !== "running" || failed) && !instance?.purge_locked && (
            <button
              type="button"
              disabled={busy || loading || !!pending || (!renewable && !snapshot.plan.enabled)}
              onClick={() => confirm("start")}
              className={`${button} ui-button-primary`}
            >
              {failed ? dtSettings("cloud.action.retryActivate") : !renewable ? dtSettings("cloud.action.buyCloud") : dtSettings("cloud.action.startCloud")}
            </button>
          )}
          {ready && (
            <button
              type="button"
              disabled={busy || loading || !!pending || !snapshot.connection_available}
              onClick={() => void connect()}
              className={`${button} ui-button-primary`}
            >
              <span>{dtSettings("cloud.action.connectCloud")}</span>
              <ArrowUpRight size={14} aria-hidden="true" />
            </button>
          )}
          {onPurchase && (
            <button
              type="button"
              data-cloud-purchase=""
              disabled={busy}
              onClick={onPurchase}
              className={button}
            >
              <Coins size={14} aria-hidden="true" />
              <span>{dtSettings("account.buyCredits")}</span>
            </button>
          )}
          {!snapshot.plan.enabled && !instance && (
            <p className="text-[13px] text-ink-secondary">{dtSettings("cloud.planDisabled")}</p>
          )}
          {ready && !snapshot.connection_available && (
            <p className="text-[13px] text-ink-secondary">{dtSettings("cloud.connectionUnconfigured")}</p>
          )}
        </div>

        {pending && (
          <div role="group" aria-label={dtSettings("cloud.confirm.aria")} className="flex flex-col gap-3 rounded-xl bg-inset p-4 text-[13px] ring-1 ring-inset ring-hairline/80">
            <h4 className="font-semibold text-ink">
              {pending.action === "keep"
                ? dtSettings("cloud.confirm.keepTitle")
                : pending.action === "cancel"
                  ? dtSettings("cloud.confirm.cancelTitle")
                  : renewable
                    ? dtSettings("cloud.confirm.startTitle")
                    : dtSettings("cloud.confirm.buyTitle")}
            </h4>
            <p className="leading-relaxed text-ink-secondary">
              {pending.action === "keep"
                ? dtSettings("cloud.confirm.keepBody", { price: formatRmbPlanPrice(pending.monthly_price) })
                : pending.action === "cancel"
                  ? dtSettings("cloud.confirm.cancelBody", {
                    until: new Date(instance!.paid_until!).toLocaleString(activeLocale()),
                    days: snapshot.plan.retention_days,
                  })
                  : renewable
                    ? dtSettings("cloud.confirm.startBody")
                    : dtSettings("cloud.confirm.buyBody", { price: formatRmbPlanPrice(pending.monthly_price) })}
            </p>
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" disabled={busy} onClick={() => { setPending(null); setError(""); }} className={button}>{dtSettings("cloud.confirm.back")}</button>
              <button type="button" disabled={busy} onClick={() => void submit()} className={`${button} ui-button-primary`}>
                {busy ? dtSettings("cloud.confirm.processing") : error ? dtSettings("cloud.confirm.retry") : dtSettings("cloud.confirm.ok")}
              </button>
            </div>
          </div>
        )}
      </>}

      {error && (
        <div role="alert" className="flex items-start gap-2 rounded-xl bg-danger/10 px-3.5 py-2.5 text-[13px] text-danger ring-1 ring-inset ring-danger/20">
          <AlertCircle size={15} aria-hidden="true" className="mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div role="status" className="flex items-center gap-2 rounded-xl bg-success/10 px-3.5 py-2 text-[13px] text-success ring-1 ring-inset ring-success/20">
          <CheckCircle2 size={14} aria-hidden="true" className="shrink-0" />
          <span>{notice}</span>
        </div>
      )}
    </div>

    {snapshot && showSettingsCard && (
      <SettingsGroup label={dtSettings("cloud.settingsGroup")}>
        <div className={cn(SIMPLE_CARD, "divide-y divide-hairline/40 py-0")}>
          {showAutoRenewSwitch && (
            <div className="flex items-start justify-between gap-4 px-4 py-3.5">
              <div className="min-w-0 flex-1 space-y-0.5">
                <div id={renewTitleId} className="text-[14px] font-medium leading-5 text-ink">{dtSettings("cloud.autoRenew.title")}</div>
                <p id={renewDescId} className="text-[12px] leading-relaxed text-ink-secondary">
                  {autoRenew
                    ? dtSettings("cloud.autoRenew.on")
                    : dtSettings("cloud.autoRenew.off", { days: snapshot.plan.retention_days })}
                </p>
              </div>
              <div className="flex shrink-0 items-center pt-0.5">
                <Switch
                  data-cloud-auto-renew-switch=""
                  checked={autoRenew}
                  aria-labelledby={renewTitleId}
                  aria-describedby={renewDescId}
                  disabled={busy || loading || !!pending}
                  onClick={() => confirm(autoRenew ? "cancel" : "keep")}
                />
              </div>
            </div>
          )}
          {instance && <DoneBotBotLink key={`${snapshot.account_id}:${instance.id}`} accountId={snapshot.account_id} instanceId={instance.id} ready={ready && snapshot.connection_available} />}
        </div>
      </SettingsGroup>
    )}

    {snapshot && (
      <p className="px-1 text-[12px] leading-relaxed text-ink-tertiary">
        {dtSettings("cloud.footnote", { days: snapshot.plan.retention_days })}
      </p>
    )}
  </section>;
}
