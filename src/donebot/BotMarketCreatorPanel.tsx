import { useCallback, useEffect, useState } from "react";
import { AlertCircle, ArrowRightLeft, CheckCircle2, Coins, Loader2, RefreshCw, Wallet } from "lucide-react";
import type {
  MarketCreatorWallet,
  MarketDailyRewardSummary,
  MarketWithdrawalRecord,
} from "../../shared/donebot-market";
import { tBotMarket } from "@/donebot/i18n/bot-market";
import { tBotMarketCreator } from "@/donebot/i18n/bot-market-creator";
import { cn } from "@/lib/cn";
import { intlLocale } from "@/lib/i18n";
import { formatCny, marketApi } from "./market-api";

function withdrawalStatusBadge(status: string): { label: string; className: string } {
  switch (status) {
    case "paid":
      return { label: tBotMarketCreator("creator.withdrawPaid"), className: "bg-emerald-500/15 text-emerald-500" };
    case "rejected":
      return { label: tBotMarketCreator("creator.withdrawRejected"), className: "bg-danger/15 text-danger" };
    default:
      return { label: tBotMarketCreator("creator.withdrawPending"), className: "bg-amber-500/15 text-amber-500" };
  }
}

function formatTokenCount(tokens: number): string {
  const n = Math.max(0, Math.round(Number(tokens) || 0));
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2).replace(/\.?0+$/, "")}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, "")}k`;
  return n.toLocaleString(intlLocale());
}

function formatMediaBreakdown(row: MarketDailyRewardSummary): string {
  const parts: string[] = [];
  if (row.image_count > 0) parts.push(tBotMarketCreator("creator.mediaImg", { count: row.image_count }));
  if (row.video_count > 0) parts.push(tBotMarketCreator("creator.mediaVid", { count: row.video_count }));
  if (row.music_count > 0) parts.push(tBotMarketCreator("creator.mediaMus", { count: row.music_count }));
  return parts.join(" · ");
}

export function BotMarketCreatorPanel({ cloudManaged = false }: { cloudManaged?: boolean }) {
  const [wallet, setWallet] = useState<MarketCreatorWallet | null>(null);
  const [dailySummaries, setDailySummaries] = useState<MarketDailyRewardSummary[]>([]);
  const [withdrawals, setWithdrawals] = useState<MarketWithdrawalRecord[]>([]);
  const [subTab, setSubTab] = useState<"daily" | "withdrawals">("daily");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [transferAmount, setTransferAmount] = useState("");
  const [transferring, setTransferring] = useState(false);

  const [withdrawAmount, setWithdrawAmount] = useState("");
  const [alipayAccount, setAlipayAccount] = useState("");
  const [alipayRealName, setAlipayRealName] = useState("");
  const [withdrawing, setWithdrawing] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [w, d, wd] = await Promise.all([
        marketApi.getWallet(),
        marketApi.listDailySummaries(1, 60),
        marketApi.listWithdrawals(1, 30),
      ]);
      setWallet(w);
      setDailySummaries(d.items ?? []);
      setWithdrawals(wd.items ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : tBotMarketCreator("creator.errorLoad"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadAll(); }, [loadAll]);

  const parsedTransfer = Number(transferAmount);
  const transferPreviewBase = transferAmount.trim() === ""
    ? (wallet?.available_amount ?? 0)
    : (Number.isFinite(parsedTransfer) && parsedTransfer > 0 ? parsedTransfer : 0);
  const transferBonusRate = wallet?.transfer_bonus_percent ?? 0;
  const transferPreviewBonus = transferPreviewBase * (transferBonusRate / 100);
  const transferPreviewTotal = transferPreviewBase + transferPreviewBonus;

  const handleTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!wallet) return;
    setError("");
    setNotice("");
    const amt = transferAmount.trim() === "" ? undefined : Number(transferAmount);
    if (amt !== undefined && (!Number.isFinite(amt) || amt < 1)) {
      setError(tBotMarketCreator("creator.errorMinTransfer"));
      return;
    }
    setTransferring(true);
    try {
      const res = await marketApi.transferToBalance(amt);
      setTransferAmount("");
      setNotice(
        res.bonus_amount > 0
          ? tBotMarketCreator("creator.transferSuccessWithBonus", {
            amount: formatCny(res.amount),
            bonus: formatCny(res.bonus_amount),
            credit: formatCny(res.credit_amount),
          })
          : tBotMarketCreator("creator.transferSuccess", {
            amount: formatCny(res.amount),
            credit: formatCny(res.credit_amount),
          }),
      );
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : tBotMarketCreator("creator.errorTransfer"));
    } finally {
      setTransferring(false);
    }
  };

  const handleWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!wallet) return;
    setError("");
    setNotice("");
    const amt = Number(withdrawAmount);
    if (!Number.isFinite(amt) || amt < wallet.min_withdraw_amount) {
      setError(tBotMarketCreator("creator.errorMinWithdraw", { min: formatCny(wallet.min_withdraw_amount) }));
      return;
    }
    if (!alipayAccount.trim() || !alipayRealName.trim()) {
      setError(tBotMarketCreator("creator.errorAlipayFields"));
      return;
    }
    setWithdrawing(true);
    try {
      await marketApi.requestWithdrawal({
        amount: amt,
        alipay_account: alipayAccount.trim(),
        alipay_real_name: alipayRealName.trim(),
      });
      setWithdrawAmount("");
      setNotice(tBotMarketCreator("creator.withdrawSuccess", {
        amount: formatCny(amt),
        account: alipayAccount.trim(),
      }));
      setSubTab("withdrawals");
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : tBotMarketCreator("creator.errorWithdraw"));
    } finally {
      setWithdrawing(false);
    }
  };

  if (loading && !wallet) {
    return (
      <div className="flex items-center justify-center gap-2 py-16 text-[13px] text-ink-secondary">
        <Loader2 size={16} className="animate-spin" /> {tBotMarketCreator("creator.loading")}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {error && (
        <div role="alert" className="flex items-start gap-2 rounded-xl bg-danger/10 px-4 py-3 text-[13px] text-danger">
          <AlertCircle size={16} className="mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div className="flex items-start gap-2 rounded-xl bg-emerald-500/12 px-4 py-3 text-[13px] text-emerald-500">
          <CheckCircle2 size={16} className="mt-0.5 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {wallet && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-2xl border border-hairline bg-card p-4">
              <div className="text-[12px] text-ink-secondary">{tBotMarketCreator("creator.availableTitle")}</div>
              <div className="mt-1 text-[22px] font-semibold text-emerald-500">{formatCny(wallet.available_amount)}</div>
              <div className="mt-1 text-[12px] text-ink-secondary">{tBotMarketCreator("creator.availableHint")}</div>
            </div>
            <div className="rounded-2xl border border-hairline bg-card p-4">
              <div className="text-[12px] text-ink-secondary">{tBotMarketCreator("creator.frozenTitle")}</div>
              <div className="mt-1 text-[22px] font-semibold text-amber-500">{formatCny(wallet.frozen_amount)}</div>
              <div className="mt-1 text-[12px] text-ink-secondary">{tBotMarketCreator("creator.frozenHint", { days: wallet.freeze_days })}</div>
            </div>
            <div className="rounded-2xl border border-hairline bg-card p-4">
              <div className="text-[12px] text-ink-secondary">{tBotMarketCreator("creator.totalEarnedTitle")}</div>
              <div className="mt-1 text-[22px] font-semibold text-ink">{formatCny(wallet.total_earned)}</div>
              <div className="mt-1 text-[12px] text-ink-secondary">{tBotMarketCreator("creator.totalEarnedHint")}</div>
            </div>
            <div className="rounded-2xl border border-hairline bg-card p-4">
              <div className="text-[12px] text-ink-secondary">{tBotMarketCreator("creator.settledTitle")}</div>
              <div className="mt-1 text-[18px] font-semibold text-ink">
                {formatCny(wallet.total_transferred)} / {formatCny(wallet.total_withdrawn)}
              </div>
              <div className="mt-1 text-[12px] text-ink-secondary">
                {tBotMarketCreator("creator.pendingWithdrawCount", { count: wallet.pending_withdraw_count })}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-hairline bg-card px-4 py-3 text-[13px]">
            <div className="flex flex-wrap items-center gap-2 text-ink-secondary">
              <Coins size={15} className="text-accent" />
              <span className="font-medium text-ink">{tBotMarketCreator("creator.rebateRatesLabel")}</span>
              <span className="rounded-md bg-app px-2 py-0.5 text-ink">{tBotMarketCreator("creator.rebateLlm", { rate: wallet.rebate_llm_percent })}</span>
              <span className="rounded-md bg-app px-2 py-0.5 text-ink">{tBotMarketCreator("creator.rebateImage", { rate: wallet.rebate_image_percent })}</span>
              <span className="rounded-md bg-app px-2 py-0.5 text-ink">{tBotMarketCreator("creator.rebateVideo", { rate: wallet.rebate_video_percent })}</span>
              <span className="rounded-md bg-app px-2 py-0.5 text-ink">{tBotMarketCreator("creator.rebateMusic", { rate: wallet.rebate_music_percent })}</span>
            </div>
            <button
              type="button"
              onClick={() => void loadAll()}
              disabled={loading}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[12px] text-ink-secondary hover:bg-raised hover:text-ink"
            >
              <RefreshCw size={12} className={loading ? "animate-spin" : ""} /> {tBotMarket("common.refresh")}
            </button>
          </div>

          {cloudManaged && (
            <div className="flex items-start gap-2 rounded-xl bg-amber-500/10 px-4 py-3 text-[13px] text-amber-500">
              <AlertCircle size={15} className="mt-0.5 shrink-0" />
              <span>{tBotMarketCreator("creator.cloudManagedNotice")}</span>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <form onSubmit={handleTransfer} className="flex flex-col justify-between rounded-2xl border border-hairline bg-card p-4 space-y-3">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-[14px] font-semibold text-ink">
                    <ArrowRightLeft size={16} className="text-accent" /> {tBotMarketCreator("creator.transferTitle")}
                  </div>
                  {transferBonusRate > 0 && (
                    <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[12px] font-medium text-emerald-500">
                      {tBotMarketCreator("creator.transferBonus", { rate: transferBonusRate })}
                    </span>
                  )}
                </div>
                <p className="text-[12px] text-ink-secondary">
                  {tBotMarketCreator("creator.transferDesc")}
                </p>
                <input
                  type="number"
                  step="0.01"
                  min="1"
                  max={wallet.available_amount || undefined}
                  value={transferAmount}
                  onChange={e => setTransferAmount(e.target.value)}
                  disabled={cloudManaged}
                  placeholder={tBotMarketCreator("creator.transferPlaceholder", { amount: formatCny(wallet.available_amount) })}
                  className="w-full rounded-xl border border-hairline bg-app px-3 py-2 text-[13px] text-ink outline-none focus:border-accent disabled:opacity-50"
                />
                {transferPreviewBase >= 1 && (
                  <div className="rounded-xl bg-app/70 px-3 py-2 text-[12px] text-ink-secondary">
                    {tBotMarketCreator("creator.transferPreviewLabel")}
                    <span className="font-semibold text-emerald-500">{formatCny(transferPreviewTotal)}</span>
                    {transferPreviewBonus > 0 && tBotMarketCreator("creator.transferPreviewBreakdown", {
                      base: formatCny(transferPreviewBase),
                      bonus: formatCny(transferPreviewBonus),
                    })}
                  </div>
                )}
              </div>
              <button
                type="submit"
                disabled={cloudManaged || transferring || wallet.available_amount < 1}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-[13px] font-medium text-white hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {transferring && <Loader2 size={14} className="animate-spin" />}
                {cloudManaged ? tBotMarketCreator("creator.transferBtnCloud") : tBotMarketCreator("creator.transferBtn")}
              </button>
            </form>

            <form onSubmit={handleWithdraw} className="flex flex-col justify-between rounded-2xl border border-hairline bg-card p-4 space-y-3">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-[14px] font-semibold text-ink">
                    <Wallet size={16} className="text-accent" /> {tBotMarketCreator("creator.withdrawTitle")}
                  </div>
                  <span className="text-[12px] text-ink-secondary">
                    {tBotMarketCreator("creator.withdrawMinBadge", { min: formatCny(wallet.min_withdraw_amount) })}
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <input
                    value={alipayAccount}
                    onChange={e => setAlipayAccount(e.target.value)}
                    disabled={cloudManaged}
                    placeholder={tBotMarketCreator("creator.alipayAccountPlaceholder")}
                    className="w-full rounded-xl border border-hairline bg-app px-3 py-2 text-[13px] text-ink outline-none focus:border-accent disabled:opacity-50"
                    required
                  />
                  <input
                    value={alipayRealName}
                    onChange={e => setAlipayRealName(e.target.value)}
                    disabled={cloudManaged}
                    placeholder={tBotMarketCreator("creator.alipayNamePlaceholder")}
                    className="w-full rounded-xl border border-hairline bg-app px-3 py-2 text-[13px] text-ink outline-none focus:border-accent disabled:opacity-50"
                    required
                  />
                </div>
                <input
                  type="number"
                  step="0.01"
                  min={wallet.min_withdraw_amount}
                  max={wallet.available_amount || undefined}
                  value={withdrawAmount}
                  onChange={e => setWithdrawAmount(e.target.value)}
                  disabled={cloudManaged}
                  placeholder={tBotMarketCreator("creator.withdrawAmountPlaceholder", { min: formatCny(wallet.min_withdraw_amount) })}
                  className="w-full rounded-xl border border-hairline bg-app px-3 py-2 text-[13px] text-ink outline-none focus:border-accent disabled:opacity-50"
                  required
                />
              </div>
              <button
                type="submit"
                disabled={cloudManaged || withdrawing || wallet.available_amount < wallet.min_withdraw_amount}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-accent bg-accent/10 px-4 py-2 text-[13px] font-medium text-accent hover:bg-accent/20 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {withdrawing && <Loader2 size={14} className="animate-spin" />}
                {cloudManaged
                  ? tBotMarketCreator("creator.withdrawBtnCloud")
                  : wallet.available_amount < wallet.min_withdraw_amount
                    ? tBotMarketCreator("creator.withdrawBtnBelowMin", { min: formatCny(wallet.min_withdraw_amount) })
                    : tBotMarketCreator("creator.withdrawBtn")}
              </button>
            </form>
          </div>
        </>
      )}

      <div className="rounded-2xl border border-hairline bg-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline px-4 pt-3">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setSubTab("daily")}
              className={cn(
                "border-b-2 px-3 pb-2.5 text-[13px] font-medium transition-colors",
                subTab === "daily" ? "border-accent text-ink" : "border-transparent text-ink-secondary hover:text-ink",
              )}
            >
              {tBotMarketCreator("creator.subTabDaily", { count: dailySummaries.length })}
            </button>
            <button
              type="button"
              onClick={() => setSubTab("withdrawals")}
              className={cn(
                "border-b-2 px-3 pb-2.5 text-[13px] font-medium transition-colors",
                subTab === "withdrawals" ? "border-accent text-ink" : "border-transparent text-ink-secondary hover:text-ink",
              )}
            >
              {tBotMarketCreator("creator.subTabWithdrawals", { count: withdrawals.length })}
            </button>
          </div>
          {subTab === "daily" && (
            <span className="pb-2.5 text-[12px] text-ink-secondary">
              {tBotMarketCreator("creator.dailyScheduleHint")}
            </span>
          )}
        </div>

        {subTab === "daily" ? (
          dailySummaries.length === 0 ? (
            <div className="px-4 py-10 text-center text-[13px] text-ink-secondary">
              {tBotMarketCreator("creator.dailyEmpty")}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[13px]">
                <thead className="border-b border-hairline text-ink-secondary">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">{tBotMarketCreator("creator.colDate")}</th>
                    <th className="px-4 py-2.5 font-medium">{tBotMarketCreator("creator.colInstalledCount")}</th>
                    <th className="px-4 py-2.5 font-medium">{tBotMarketCreator("creator.colLlmTokens")}</th>
                    <th className="px-4 py-2.5 font-medium">{tBotMarketCreator("creator.colMediaCount")}</th>
                    <th className="px-4 py-2.5 font-medium">{tBotMarketCreator("creator.colReward")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline">
                  {dailySummaries.map(row => {
                    const mediaDetail = formatMediaBreakdown(row);
                    return (
                      <tr key={row.date} className="hover:bg-raised/40">
                        <td className="whitespace-nowrap px-4 py-2.5 font-medium text-ink">
                          {row.date}
                        </td>
                        <td className="whitespace-nowrap px-4 py-2.5 text-ink">
                          {row.installed_count}
                          {row.new_installs > 0 ? (
                            <span className="ml-1.5 text-[11px] text-emerald-500">+{row.new_installs}</span>
                          ) : null}
                        </td>
                        <td
                          className="whitespace-nowrap px-4 py-2.5 text-ink"
                          title={row.llm_tokens > 0 ? `${row.llm_tokens.toLocaleString(intlLocale())} tokens` : undefined}
                        >
                          {formatTokenCount(row.llm_tokens)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-2.5 text-ink">
                          {row.media_count > 0 ? (
                            <>
                              <span>{tBotMarketCreator("creator.mediaCountUnit", { count: row.media_count })}</span>
                              {mediaDetail ? (
                                <span className="ml-1.5 text-[11px] text-ink-secondary">
                                  {tBotMarketCreator("creator.parenWrap", { text: mediaDetail })}
                                </span>
                              ) : null}
                            </>
                          ) : (
                            <span className="text-ink-secondary">0</span>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-4 py-2.5">
                          <span className={cn("font-semibold", row.reward_amount > 0 ? "text-emerald-500" : "text-ink-secondary")}>
                            {row.reward_amount > 0 ? `+${formatCny(row.reward_amount)}` : formatCny(0)}
                          </span>
                          {row.reward_amount > 0 ? (
                            <span className="ml-2 text-[11px] text-ink-secondary">
                              {row.status === "frozen"
                                ? tBotMarketCreator("creator.rewardFrozen")
                                : tBotMarketCreator("creator.rewardUnlocked")}
                            </span>
                          ) : null}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )
        ) : withdrawals.length === 0 ? (
          <div className="px-4 py-10 text-center text-[13px] text-ink-secondary">{tBotMarketCreator("creator.withdrawalsEmpty")}</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead className="border-b border-hairline text-ink-secondary">
                <tr>
                  <th className="px-4 py-2.5 font-medium">{tBotMarketCreator("creator.colRequestedAt")}</th>
                  <th className="px-4 py-2.5 font-medium">{tBotMarketCreator("creator.colWithdrawAmount")}</th>
                  <th className="px-4 py-2.5 font-medium">{tBotMarketCreator("creator.colAlipay")}</th>
                  <th className="px-4 py-2.5 font-medium">{tBotMarketCreator("creator.colStatus")}</th>
                  <th className="px-4 py-2.5 font-medium">{tBotMarketCreator("creator.colTradeNo")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline">
                {withdrawals.map(w => {
                  const badge = withdrawalStatusBadge(w.status);
                  return (
                    <tr key={w.id} className="hover:bg-raised/40">
                      <td className="whitespace-nowrap px-4 py-2.5 text-ink-secondary">
                        {new Date(w.created_at).toLocaleString(intlLocale())}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 font-semibold text-ink">{formatCny(w.amount)}</td>
                      <td className="px-4 py-2.5 text-ink">
                        {w.alipay_account}{" "}
                        <span className="text-ink-secondary">
                          {tBotMarketCreator("creator.parenWrap", { text: w.alipay_real_name })}
                        </span>
                      </td>
                      <td className="px-4 py-2.5">
                        <span className={cn("rounded-full px-2 py-0.5 text-[12px] font-medium", badge.className)}>
                          {badge.label}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-ink-secondary">
                        {w.payout_trade_no ? tBotMarketCreator("creator.tradeNoLabel", { no: w.payout_trade_no }) : (w.admin_note || "-")}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
