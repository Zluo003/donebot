import { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, ChevronRight, Download, Flag, FlaskConical, Loader2, MessageSquare, RefreshCw, ShieldCheck, Sparkles, Users, X } from "lucide-react";
import type { MarketInstalledBotInfo } from "../../shared/donebot-market";
import { BotAvatar } from "@/components/Avatar";
import { Select } from "@/components/Select";
import { tBotMarket, type BotMarketKey } from "@/donebot/i18n/bot-market";
import { cn } from "@/lib/cn";
import { costTierLabel, marketApi, safeMarketColor, type MarketDetailResponse } from "./market-api";

const REPORT_REASONS: ReadonlyArray<{ value: string; labelKey: BotMarketKey }> = [
  { value: "token_abuse", labelKey: "detail.reportReason.tokenAbuse" },
  { value: "malicious_loop", labelKey: "detail.reportReason.maliciousLoop" },
  { value: "data_exfiltration", labelKey: "detail.reportReason.dataExfiltration" },
  { value: "illegal_content", labelKey: "detail.reportReason.illegalContent" },
  { value: "spam_low_quality", labelKey: "detail.reportReason.spamLowQuality" },
  { value: "other", labelKey: "detail.reportReason.other" },
];

export function BotMarketDetailModal({
  listingId,
  installedHint,
  onClose,
  onInstalled,
  onOpenBot,
}: {
  listingId: string;
  installedHint?: MarketInstalledBotInfo;
  onClose: () => void;
  onInstalled: (listingId: string, info: MarketInstalledBotInfo) => void;
  onOpenBot: (botId: string) => void;
}) {
  const [detail, setDetail] = useState<MarketDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyAction, setBusyAction] = useState<"install" | "update" | "report" | null>(null);
  const [notice, setNotice] = useState("");
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState<string>("token_abuse");
  const [reportDetail, setReportDetail] = useState("");

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError("");
    marketApi.getDetail(listingId)
      .then(res => { if (alive) setDetail(res); })
      .catch(err => { if (alive) setError(err instanceof Error ? err.message : tBotMarket("detail.errorLoad")); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [listingId]);

  const installed = detail?.installed_local ?? installedHint;
  const hasNewVersion = Boolean(detail && installed && detail.published_version > installed.version);

  const handleInstall = async () => {
    setBusyAction("install");
    setError("");
    setNotice("");
    try {
      const res = await marketApi.install(listingId);
      onInstalled(listingId, res.install);
      setDetail(prev => prev ? { ...prev, installed_local: res.install, install_count: prev.install_count + 1 } : prev);
      setNotice(
        res.enabled_skills.length > 0
          ? tBotMarket("detail.installSuccessWithSkills", { count: res.enabled_skills.length })
          : tBotMarket("detail.installSuccess"),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : tBotMarket("common.errorInstallFailed"));
    } finally {
      setBusyAction(null);
    }
  };

  const handleUpdate = async () => {
    if (!installed) return;
    setBusyAction("update");
    setError("");
    setNotice("");
    try {
      const res = await marketApi.updateInstalled(listingId, installed.bot_id);
      onInstalled(listingId, res.install);
      setDetail(prev => prev ? { ...prev, installed_local: res.install } : prev);
      setNotice(tBotMarket("detail.updateSuccess", { version: res.install.version }));
    } catch (err) {
      setError(err instanceof Error ? err.message : tBotMarket("detail.errorUpdate"));
    } finally {
      setBusyAction(null);
    }
  };

  const handleReport = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction("report");
    setError("");
    try {
      await marketApi.report(listingId, reportReason, reportDetail.trim());
      setReportOpen(false);
      setReportDetail("");
      setNotice(tBotMarket("detail.reportSuccess"));
    } catch (err) {
      setError(err instanceof Error ? err.message : tBotMarket("detail.errorReport"));
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
      onMouseDown={(e) => { if (e.target === e.currentTarget && !busyAction) onClose(); }}
    >
      <div className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-hairline bg-panel text-ink shadow-2xl">
        <div className="flex items-center justify-between border-b border-hairline px-5 py-4">
          <div className="flex min-w-0 items-center gap-3">
            {detail && (
              <BotAvatar
                bot={{
                  name: detail.name,
                  color: safeMarketColor(detail.appearance?.color),
                  mascotBody: detail.appearance?.mascot_body as never,
                  mascotFaceColor: detail.appearance?.mascot_face_color as never,
                }}
                expression={detail.appearance?.mascot_expression as never}
                size={40}
              />
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="truncate text-[16px] font-semibold">{detail?.name || tBotMarket("detail.fallbackTitle")}</h2>
                {detail && (
                  <span className="rounded-full bg-accent/12 px-2 py-0.5 text-[11px] font-medium text-accent">
                    {detail.category_name}
                  </span>
                )}
              </div>
              {detail && (
                <div className="flex flex-wrap items-center gap-1.5 text-[12px] text-ink-secondary">
                  <span>{tBotMarket("detail.creator", { author: detail.author_name || tBotMarket("common.defaultAuthor") })}</span>
                  <span>· v{detail.published_version || detail.latest_version}</span>
                  <span>· {costTierLabel(detail.cost_tier)}</span>
                  <span>· {tBotMarket("page.hireCount", { count: detail.install_count })}</span>
                  {detail.eval_verified && (
                    <span className="inline-flex items-center gap-0.5 text-emerald-600 dark:text-emerald-400">
                      · <ShieldCheck size={12} /> {tBotMarket("detail.evalVerifiedBadge")}
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-ink-secondary hover:bg-raised hover:text-ink"
            aria-label={tBotMarket("common.close")}
          >
            <X size={16} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-12 text-[13px] text-ink-secondary">
              <Loader2 size={16} className="animate-spin" /> {tBotMarket("detail.loading")}
            </div>
          ) : error && !detail ? (
            <div className="flex items-start gap-2 rounded-xl bg-danger/10 p-3.5 text-[13px] text-danger">
              <AlertCircle size={16} className="mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          ) : detail ? (
            <>
              {error && (
                <div role="alert" className="flex items-start gap-2 rounded-xl bg-danger/10 px-3.5 py-2.5 text-[13px] text-danger">
                  <AlertCircle size={15} className="mt-0.5 shrink-0" />
                  <span>{error}</span>
                </div>
              )}
              {notice && (
                <div className="flex items-start gap-2 rounded-xl bg-emerald-500/12 px-3.5 py-2.5 text-[13px] text-emerald-500">
                  <CheckCircle2 size={15} className="mt-0.5 shrink-0" />
                  <span>{notice}</span>
                </div>
              )}

              <div className="space-y-2">
                <p className="text-[14px] font-medium text-ink">{detail.tagline}</p>
                {detail.description && (
                  <p className="whitespace-pre-wrap text-[13px] leading-relaxed text-ink-secondary">
                    {detail.description}
                  </p>
                )}
                {detail.tags?.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {detail.tags.map(tag => (
                      <span key={tag} className="rounded-full bg-raised px-2.5 py-0.5 text-[12px] text-ink-secondary">
                        #{tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {detail.listing_type === "studio" && (detail.bots_summary?.length ?? 0) > 0 && (
                <div className="rounded-xl border border-hairline bg-card p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between text-[13px]">
                    <span className="flex items-center gap-1.5 font-medium text-ink">
                      <Users size={14} className="text-accent" />
                      {tBotMarket("detail.studioRosterTitle", { count: detail.bot_count ?? detail.bots_summary?.length ?? 0 })}
                    </span>
                    <span className="text-[12px] text-ink-tertiary">{tBotMarket("detail.studioRosterHint")}</span>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {detail.bots_summary?.map((member, idx) => (
                      <div key={idx} className="flex items-center gap-2.5 rounded-lg bg-app/75 px-3 py-2">
                        <BotAvatar bot={{ name: member.name, color: safeMarketColor(member.color) }} size={28} />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[13px] font-medium text-ink">{member.name}</div>
                          <div className="truncate text-[11px] text-ink-secondary">
                            {member.role || tBotMarket("detail.memberDefaultRole")}
                            {member.skill_count ? tBotMarket("detail.memberSkillSuffix", { count: member.skill_count }) : ""}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {detail.eval_verified && (detail.eval_samples?.length ?? 0) > 0 && (
                <div className="rounded-xl border border-hairline bg-card p-3.5 space-y-2">
                  <div className="flex items-center justify-between text-[13px]">
                    <span className="flex items-center gap-1.5 font-medium text-ink">
                      <FlaskConical size={14} className="text-emerald-500" />
                      {tBotMarket("detail.evalSamplesTitle", { count: detail.eval_samples?.length ?? 0 })}
                    </span>
                    <span className="text-[11px] text-ink-tertiary">{tBotMarket("detail.evalSamplesHint")}</span>
                  </div>
                  <div className="space-y-1.5">
                    {detail.eval_samples?.map((sample, idx) => (
                      <details key={idx} className="rounded-lg bg-app/70 px-3 py-2">
                        <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-[12px] font-medium text-ink [&::-webkit-details-marker]:hidden">
                          <span className="truncate">
                            {tBotMarket("detail.sampleSummary", {
                              title: sample.title || tBotMarket("detail.sampleFallbackTitle", { index: idx + 1 }),
                              prompt: sample.prompt,
                            })}
                          </span>
                          {sample.model && (
                            <span className="shrink-0 font-mono text-[11px] tabular-nums text-ink-tertiary">
                              {sample.model}{sample.latency_ms ? ` · ${(sample.latency_ms / 1000).toFixed(1)}s` : ""}
                            </span>
                          )}
                        </summary>
                        <pre className="mt-2 max-h-44 overflow-auto whitespace-pre-wrap break-words border-t border-hairline/40 pt-2 font-sans text-[12px] leading-relaxed text-ink-secondary">
                          {sample.output_preview}
                        </pre>
                      </details>
                    ))}
                  </div>
                </div>
              )}

              {detail.sample_prompts?.length > 0 && (
                <div className="rounded-xl border border-hairline bg-card p-3.5 space-y-2">
                  <div className="text-[13px] font-medium text-ink">{tBotMarket("detail.samplePromptsTitle")}</div>
                  <div className="flex flex-col gap-1.5">
                    {detail.sample_prompts.map((prompt, idx) => (
                      <div key={idx} className="rounded-lg bg-app/70 px-3 py-2 text-[13px] text-ink-secondary">
                        {tBotMarket("detail.quotedPrompt", { prompt })}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="rounded-xl border border-hairline bg-card p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[13px] font-medium text-ink">{tBotMarket("detail.soulTitle")}</span>
                  <span className="text-[12px] text-ink-secondary">{tBotMarket("detail.soulHint")}</span>
                </div>
                <pre className="max-h-56 overflow-y-auto whitespace-pre-wrap rounded-lg bg-app/70 p-3 text-[12px] leading-relaxed text-ink-secondary">
                  {detail.soul_preview || tBotMarket("detail.soulEmpty")}
                </pre>
              </div>

              <div className="rounded-xl border border-hairline bg-card p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-[13px] font-medium text-ink">
                    <Sparkles size={14} className="text-accent" />
                    {tBotMarket("detail.skillsTitle", { count: detail.skills?.length ?? 0 })}
                  </span>
                  <span className="text-[12px] text-emerald-500">{tBotMarket("detail.skillsHint")}</span>
                </div>
                {!detail.skills?.length ? (
                  <p className="text-[12px] text-ink-secondary">{tBotMarket("detail.skillsEmpty")}</p>
                ) : (
                  <div className="divide-y divide-hairline overflow-hidden rounded-lg border border-hairline">
                    {detail.skills.map(sk => {
                      const supportFiles = sk.files ?? [];
                      return (
                        <details key={sk.name} className="group bg-app/50">
                          <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2 hover:bg-raised/60 [&::-webkit-details-marker]:hidden">
                            <ChevronRight
                              size={14}
                              aria-hidden="true"
                              className="shrink-0 text-ink-secondary transition-transform duration-200 group-open:rotate-90 motion-reduce:transition-none"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-[13px] font-medium text-ink">{sk.name}</span>
                                {supportFiles.length > 0 && (
                                  <span className="rounded bg-raised px-1.5 py-0.5 text-[11px] text-ink-tertiary">
                                    {tBotMarket("detail.extraFilesBadge", { count: supportFiles.length })}
                                  </span>
                                )}
                              </div>
                              {sk.description && (
                                <div className="truncate text-[12px] text-ink-secondary">{sk.description}</div>
                              )}
                            </div>
                          </summary>
                          <div className="space-y-2 border-t border-hairline bg-app px-3 py-2.5">
                            <pre className="max-h-48 overflow-y-auto whitespace-pre-wrap break-words text-[12px] leading-relaxed text-ink-secondary">
                              {sk.instructions}
                            </pre>
                            {supportFiles.length > 0 && (
                              <div className="space-y-1.5 border-t border-hairline/60 pt-2">
                                <div className="text-[11px] font-medium text-ink-tertiary">
                                  {tBotMarket("detail.extraFilesHeading", { count: supportFiles.length })}
                                </div>
                                {supportFiles.map(file => (
                                  <details
                                    key={file.path}
                                    className="group/file rounded-md border border-hairline/60 bg-card/60 px-2.5 py-1.5"
                                  >
                                    <summary className="flex cursor-pointer list-none items-center gap-1.5 font-mono text-[11px] font-medium text-ink [&::-webkit-details-marker]:hidden">
                                      <ChevronRight
                                        size={12}
                                        aria-hidden="true"
                                        className="shrink-0 text-ink-tertiary transition-transform duration-200 group-open/file:rotate-90 motion-reduce:transition-none"
                                      />
                                      <span className="truncate">{file.path}</span>
                                    </summary>
                                    <pre className="mt-1.5 max-h-44 overflow-auto whitespace-pre-wrap break-words border-t border-hairline/50 pt-1.5 font-mono text-[11px] leading-relaxed text-ink-secondary">
                                      {file.content}
                                    </pre>
                                  </details>
                                ))}
                              </div>
                            )}
                          </div>
                        </details>
                      );
                    })}
                  </div>
                )}
              </div>

              {reportOpen && (
                <form onSubmit={handleReport} className="rounded-xl border border-danger/30 bg-danger/5 p-3.5 space-y-2.5">
                  <div className="text-[13px] font-medium text-danger">{tBotMarket("detail.reportTitle")}</div>
                  <Select
                    value={reportReason}
                    onChange={e => setReportReason(e.target.value)}
                    size="sm"
                    className="w-full"
                  >
                    {REPORT_REASONS.map(r => (
                      <option key={r.value} value={r.value}>{tBotMarket(r.labelKey)}</option>
                    ))}
                  </Select>
                  <textarea
                    value={reportDetail}
                    onChange={e => setReportDetail(e.target.value)}
                    rows={2}
                    placeholder={tBotMarket("detail.reportDetailPlaceholder")}
                    className="w-full rounded-lg border border-hairline bg-app px-3 py-1.5 text-[13px] text-ink"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setReportOpen(false)}
                      className="rounded-lg border border-hairline px-3 py-1 text-[12px] text-ink-secondary hover:bg-raised"
                    >
                      {tBotMarket("common.cancel")}
                    </button>
                    <button
                      type="submit"
                      disabled={busyAction === "report"}
                      className="rounded-lg bg-danger px-3 py-1 text-[12px] font-medium text-white hover:opacity-90 disabled:opacity-50"
                    >
                      {busyAction === "report" ? tBotMarket("detail.reportSubmitting") : tBotMarket("detail.reportConfirm")}
                    </button>
                  </div>
                </form>
              )}
            </>
          ) : null}
        </div>

        {detail && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-hairline px-5 py-3.5">
            <button
              type="button"
              onClick={() => setReportOpen(v => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-[13px] text-ink-secondary hover:bg-raised hover:text-danger"
            >
              <Flag size={14} /> {tBotMarket("detail.reportTrigger")}
            </button>
            <div className="flex flex-wrap items-center gap-2">
              {installed && (
                <>
                  {hasNewVersion && (
                    <button
                      type="button"
                      onClick={() => void handleUpdate()}
                      disabled={busyAction !== null}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-accent px-3.5 py-2 text-[13px] font-medium text-accent hover:bg-accent/10 disabled:opacity-50"
                    >
                      {busyAction === "update" ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
                      {tBotMarket("detail.updateToVersion", { version: detail.published_version })}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onOpenBot(installed.bot_id)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-[13px] font-medium text-white hover:opacity-90"
                  >
                    <MessageSquare size={14} /> {tBotMarket("common.chat")}
                  </button>
                </>
              )}
              {(!installed || detail.status === "published") && (
                <button
                  type="button"
                  onClick={() => void handleInstall()}
                  disabled={busyAction !== null || detail.status !== "published"}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-[13px] font-medium transition-opacity disabled:cursor-not-allowed disabled:opacity-50",
                    installed
                      ? "border border-hairline text-ink hover:bg-raised"
                      : "bg-accent text-white hover:opacity-90",
                  )}
                >
                  {busyAction === "install" ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
                  {installed
                    ? tBotMarket("detail.installAnotherCopy")
                    : detail.listing_type === "studio"
                      ? tBotMarket("detail.hireFullDepartment", { count: detail.bot_count ?? 2 })
                      : tBotMarket("detail.installOneClick")}
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
