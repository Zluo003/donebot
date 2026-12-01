import { useEffect, useId, useMemo, useState } from "react";
import { AlertCircle, CheckCircle2, Loader2, ShieldCheck, Store, Users } from "lucide-react";
import { isExternalCodingAgentBot } from "../../shared/coding-agents";
import type { MarketCategory, MarketCostTier, MarketListingDetail } from "../../shared/donebot-market";
import type { Bot } from "@/state/store";
import { Select } from "@/components/Select";
import { tBotMarket } from "@/donebot/i18n/bot-market";
import { tBotMarketPublish } from "@/donebot/i18n/bot-market-publish";
import { cn } from "@/lib/cn";
import { marketApi, marketStatusMeta } from "./market-api";

function renderMemoryCodeToken(text: string) {
  return text.split(/(MEMORY\.md)/g).map((part, idx) =>
    idx % 2 === 1
      ? <code key={idx} className="rounded bg-raised px-1">{part}</code>
      : part,
  );
}

export interface ShareDepartmentToMarketPanelProps {
  team: string;
  teamBots: readonly Bot[];
  routineCount: number;
  selectedSkills?: string[];
  avatars?: Record<string, string>;
  initialName: string;
  initialTagline: string;
  initialDescription: string;
  initialChangelog: string;
  onBack: () => void;
  onOpenMarket: () => void;
  onClose: () => void;
  onResultChange?: (result: MarketListingDetail | null) => void;
}

export function ShareDepartmentToMarketPanel({
  team,
  teamBots,
  routineCount,
  selectedSkills,
  avatars,
  initialName,
  initialTagline,
  initialDescription,
  initialChangelog,
  onBack,
  onOpenMarket,
  onClose,
  onResultChange,
}: ShareDepartmentToMarketPanelProps) {
  const nameId = useId();
  const catId = useId();
  const taglineId = useId();
  const descId = useId();
  const tierId = useId();
  const tagsId = useId();
  const changelogId = useId();

  const [categories, setCategories] = useState<MarketCategory[]>([]);
  const [loadingCats, setLoadingCats] = useState(true);
  const [categoryId, setCategoryId] = useState<number>(0);
  const [name, setName] = useState(initialName.slice(0, 60));
  const [tagline, setTagline] = useState(initialTagline.slice(0, 160));
  const [description, setDescription] = useState(initialDescription.slice(0, 4000));
  const [tagsText, setTagsText] = useState("");
  const [changelog, setChangelog] = useState(initialChangelog.slice(0, 1000));
  const [costTier, setCostTier] = useState<MarketCostTier>("standard");
  const [includeRoutines, setIncludeRoutines] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<MarketListingDetail | null>(null);

  useEffect(() => {
    let alive = true;
    setLoadingCats(true);
    marketApi.listCategories()
      .then(list => {
        if (!alive) return;
        setCategories(list);
        if (list.length > 0) setCategoryId(prev => prev || list[0]!.id);
      })
      .catch(cause => {
        if (alive) setError(cause instanceof Error ? cause.message : tBotMarketPublish("dept.errorLoadCategories"));
      })
      .finally(() => {
        if (alive) setLoadingCats(false);
      });
    return () => { alive = false; };
  }, []);

  const memberChecks = useMemo(() => teamBots.map(bot => {
    const external = isExternalCodingAgentBot(bot);
    const soulRunes = Array.from((bot.soul ?? "").trim()).length;
    return { bot, external, soulRunes, soulTooShort: !external && soulRunes < 20 };
  }), [teamBots]);

  const externalNames = useMemo(
    () => memberChecks.filter(m => m.external).map(m => m.bot.name),
    [memberChecks],
  );
  const shortSoulNames = useMemo(
    () => memberChecks.filter(m => m.soulTooShort).map(m => m.bot.name),
    [memberChecks],
  );

  const listSep = tBotMarketPublish("publish.listSeparator");
  const precheckBlocker = teamBots.length === 0
    ? tBotMarketPublish("dept.blockerEmpty")
    : externalNames.length > 0
      ? tBotMarketPublish("dept.blockerExternal", { names: externalNames.join(listSep) })
      : teamBots.length > 8
        ? tBotMarketPublish("dept.blockerMaxMembers")
        : shortSoulNames.length > 0
          ? tBotMarketPublish("dept.blockerShortSoul", { names: shortSoulNames.join(listSep) })
          : "";

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (submitting || precheckBlocker) return;
    setError("");
    if (!categoryId) { setError(tBotMarketPublish("dept.errorSelectCategory")); return; }
    if (Array.from(name.trim()).length < 2) { setError(tBotMarketPublish("dept.errorNameTooShort")); return; }
    if (Array.from(tagline.trim()).length < 4) { setError(tBotMarketPublish("publish.errorTaglineTooShort")); return; }

    const tags = tagsText
      .split(/[,，、\s]+/)
      .map(s => s.trim())
      .filter(Boolean)
      .slice(0, 6);

    setSubmitting(true);
    try {
      const detail = await marketApi.publishDepartment({
        team,
        category_id: categoryId,
        name: name.trim(),
        tagline: tagline.trim(),
        description: description.trim(),
        tags,
        ...(selectedSkills !== undefined ? { skill_names: selectedSkills } : {}),
        cost_tier: costTier,
        include_routines: includeRoutines,
        ...(avatars && Object.keys(avatars).length > 0 ? { avatars } : {}),
        ...(changelog.trim() ? { changelog: changelog.trim() } : {}),
      });
      setResult(detail);
      onResultChange?.(detail);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : tBotMarketPublish("publish.errorSubmitFailed"));
    } finally {
      setSubmitting(false);
    }
  };

  if (result) {
    const status = marketStatusMeta(result.status);
    return (
      <>
        <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-4 pt-2">
          <div className="flex items-start gap-3 rounded-xl border border-hairline bg-card p-4">
            <CheckCircle2 size={20} className="mt-0.5 shrink-0 text-emerald-500" />
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[15px] font-semibold text-ink">{result.name}</span>
                <span className={cn("rounded-full px-2 py-0.5 text-[12px] font-medium", status.className)}>
                  {status.label}
                </span>
                <span className="text-[12px] text-ink-secondary">v{result.latest_version}</span>
              </div>
              <p className="text-[13px] leading-relaxed text-ink-secondary">
                {result.status === "published"
                  ? tBotMarketPublish("dept.resultPublished")
                  : result.status === "rejected"
                    ? tBotMarketPublish("dept.resultRejected")
                    : tBotMarketPublish("dept.resultPending")}
              </p>
            </div>
          </div>

          {result.status !== "published" && result.latest_release?.ai_report && (
            <div className="mt-3 space-y-2 rounded-xl border border-hairline bg-card p-4 text-[13px]">
              <div className="font-medium text-ink">
                {tBotMarketPublish("dept.aiFeedbackTitle", { score: result.latest_release.ai_report.risk_score })}
              </div>
              <p className="text-ink-secondary">{result.latest_release.ai_report.summary}</p>
              {result.latest_release.ai_report.rejection_reasons?.length ? (
                <div className="space-y-1">
                  <div className="font-medium text-danger">{tBotMarketPublish("dept.notApprovedReasons")}</div>
                  <ul className="list-disc pl-5 text-danger/90">
                    {result.latest_release.ai_report.rejection_reasons.map((r, i) => <li key={i}>{r}</li>)}
                  </ul>
                </div>
              ) : null}
              {result.latest_release.ai_report.fix_suggestions?.length ? (
                <div className="space-y-1">
                  <div className="font-medium text-ink">{tBotMarketPublish("publish.fixSuggestions")}</div>
                  <ul className="list-disc pl-5 text-ink-secondary">
                    {result.latest_release.ai_report.fix_suggestions.map((s, i) => <li key={i}>{s}</li>)}
                  </ul>
                </div>
              ) : null}
            </div>
          )}
        </div>
        <footer className="flex justify-end gap-2 border-t border-hairline/35 px-6 py-3">
          <button type="button" onClick={onOpenMarket} className="inline-flex items-center gap-1.5 rounded-lg border border-hairline px-3.5 py-2 text-[13px] text-ink hover:bg-raised">
            <Store size={14} />{tBotMarketPublish("dept.openMarket")}
          </button>
          <button type="button" onClick={onClose} className="rounded-lg bg-accent px-4 py-2 text-[13px] font-medium text-white">
            {tBotMarket("common.done")}
          </button>
        </footer>
      </>
    );
  }

  const field = "mt-1 w-full rounded-lg border border-hairline/50 bg-inset px-3 py-2 text-[14px] text-ink disabled:opacity-60";

  return (
    <>
      <form id="share-dept-market-form" onSubmit={handleSubmit} className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 pb-4 pt-2">
        <div className="flex items-start gap-2.5 rounded-xl bg-accent/10 px-3.5 py-2.5 text-[13px] leading-relaxed text-ink-secondary">
          <ShieldCheck size={16} className="mt-0.5 shrink-0 text-accent" />
          <div>
            <span className="font-medium text-ink">{tBotMarketPublish("dept.privacyTitle")}</span>
            {renderMemoryCodeToken(tBotMarketPublish("dept.privacyBody"))}
          </div>
        </div>

        <div className="rounded-xl border border-hairline/60 bg-raised/35 p-3.5">
          <div className="flex items-center justify-between text-[13px]">
            <span className="inline-flex items-center gap-1.5 font-medium text-ink">
              <Users size={14} className="text-accent" />
              {tBotMarketPublish("dept.membersSummary", {
                count: teamBots.length,
                kind: teamBots.length >= 2 ? tBotMarketPublish("dept.kindStudio") : tBotMarketPublish("dept.kindBot"),
              })}
            </span>
            {routineCount > 0 && (
              <span className="text-[12px] text-ink-secondary">
                {tBotMarketPublish("dept.routinesPausedSummary", { count: routineCount })}
              </span>
            )}
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {memberChecks.map(({ bot, external, soulRunes, soulTooShort }) => (
              <span
                key={bot.id}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[12px]",
                  external || soulTooShort
                    ? "border-danger/40 bg-danger/10 text-danger"
                    : "border-hairline/60 bg-panel text-ink",
                )}
              >
                <span className="font-medium">{bot.name}</span>
                {bot.chiefOfStaff && <span className="rounded bg-accent/15 px-1 text-[11px] text-accent">{tBotMarketPublish("dept.chiefBadge")}</span>}
                <span className="text-[11px] opacity-80">
                  {external ? tBotMarketPublish("dept.externalBlocked") : tBotMarketPublish("dept.soulChars", { count: soulRunes })}
                </span>
              </span>
            ))}
          </div>
        </div>

        {precheckBlocker && (
          <div role="alert" className="flex items-start gap-2 rounded-xl bg-danger/10 px-3.5 py-2.5 text-[13px] text-danger">
            <AlertCircle size={15} className="mt-0.5 shrink-0" />
            <span>{precheckBlocker}</span>
          </div>
        )}

        {error && (
          <div role="alert" className="flex items-start gap-2 rounded-xl bg-danger/10 px-3.5 py-2.5 text-[13px] text-danger">
            <AlertCircle size={15} className="mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor={nameId} className="block text-[13px] text-ink-secondary">{tBotMarketPublish("publish.nameLabel")}</label>
            <input id={nameId} value={name} maxLength={60} disabled={submitting} onChange={e => setName(e.target.value)} className={field} required />
          </div>
          <div>
            <label htmlFor={catId} className="block text-[13px] text-ink-secondary">{tBotMarketPublish("dept.categoryLabel")}</label>
            {loadingCats ? (
              <div className="mt-2 flex items-center gap-1.5 text-[13px] text-ink-secondary">
                <Loader2 size={13} className="animate-spin" />{tBotMarketPublish("dept.loadingCategories")}
              </div>
            ) : (
              <Select id={catId} value={categoryId} disabled={submitting || categories.length === 0} onChange={e => setCategoryId(Number(e.target.value))} className="mt-1 w-full" required>
                {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
            )}
          </div>
        </div>

        <div>
          <label htmlFor={taglineId} className="block text-[13px] text-ink-secondary">{tBotMarketPublish("dept.taglineLabel")}</label>
          <input
            id={taglineId}
            value={tagline}
            maxLength={160}
            disabled={submitting}
            placeholder={tBotMarketPublish("dept.taglinePlaceholder")}
            onChange={e => setTagline(e.target.value)}
            className={field}
            required
          />
        </div>

        <div>
          <label htmlFor={descId} className="block text-[13px] text-ink-secondary">{tBotMarketPublish("publish.descriptionLabel")}</label>
          <textarea
            id={descId}
            value={description}
            maxLength={4000}
            rows={2}
            disabled={submitting}
            placeholder={tBotMarketPublish("dept.descriptionPlaceholder")}
            onChange={e => setDescription(e.target.value)}
            className={field}
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor={tierId} className="block text-[13px] text-ink-secondary">{tBotMarketPublish("publish.costTierLabel")}</label>
            <Select id={tierId} value={costTier} disabled={submitting} onChange={e => setCostTier(e.target.value as MarketCostTier)} className="mt-1 w-full">
              <option value="light">{tBotMarketPublish("publish.costTierLight")}</option>
              <option value="standard">{tBotMarketPublish("dept.costTierStandard")}</option>
              <option value="heavy">{tBotMarketPublish("dept.costTierHeavy")}</option>
            </Select>
          </div>
          <div>
            <label htmlFor={tagsId} className="block text-[13px] text-ink-secondary">{tBotMarketPublish("publish.tagsLabel")}</label>
            <input id={tagsId} value={tagsText} disabled={submitting} placeholder={tBotMarketPublish("dept.tagsPlaceholder")} onChange={e => setTagsText(e.target.value)} className={field} />
          </div>
        </div>

        <div>
          <label htmlFor={changelogId} className="block text-[13px] text-ink-secondary">{tBotMarketPublish("dept.releaseNotesLabel")}</label>
          <input id={changelogId} value={changelog} maxLength={1000} disabled={submitting} placeholder={tBotMarketPublish("dept.releaseNotesPlaceholder")} onChange={e => setChangelog(e.target.value)} className={field} />
        </div>

        {routineCount > 0 && (
          <label className="flex items-center gap-2 text-[13px] text-ink">
            <input type="checkbox" className="size-4 accent-accent" checked={includeRoutines} disabled={submitting} onChange={e => setIncludeRoutines(e.target.checked)} />
            {tBotMarketPublish("dept.includeRoutines", { count: routineCount })}
          </label>
        )}
      </form>

      <footer className="flex justify-end gap-2 border-t border-hairline/35 px-6 py-3">
        <button type="button" disabled={submitting} onClick={onBack} className="rounded-lg px-3 py-2 text-[13px] text-ink-secondary hover:bg-raised">
          {tBotMarket("common.back")}
        </button>
        <button
          type="submit"
          form="share-dept-market-form"
          disabled={submitting || loadingCats || categories.length === 0 || Boolean(precheckBlocker)}
          className="flex items-center gap-2 rounded-lg bg-accent px-4 py-2 text-[13px] font-medium text-white disabled:opacity-40"
        >
          {submitting && <Loader2 size={14} className="animate-spin" />}
          {submitting ? tBotMarketPublish("dept.submitting") : tBotMarketPublish("publish.submitNew")}
        </button>
      </footer>
    </>
  );
}
