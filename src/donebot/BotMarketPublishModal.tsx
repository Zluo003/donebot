import { useEffect, useMemo, useState } from "react";
import { AlertCircle, CheckCircle2, FlaskConical, Loader2, ShieldCheck, Sparkles, Users, X } from "lucide-react";
import type {
  MarketCategory,
  MarketCostTier,
  MarketEvalSample,
  MarketListingDetail,
  MarketListingSummary,
  MarketListingType,
  MarketLocalBotOption,
} from "../../shared/donebot-market";
import { BotAvatar } from "@/components/Avatar";
import { Select } from "@/components/Select";
import { tBotMarket } from "@/donebot/i18n/bot-market";
import { tBotMarketPublish } from "@/donebot/i18n/bot-market-publish";
import { cn } from "@/lib/cn";
import { marketApi, marketStatusMeta, safeMarketColor } from "./market-api";
import { opcApi } from "./opc-api";

const PUBLISH_CODE_TOKEN_RE = /(SOUL\.md|SKILL\.md|MEMORY\.md|\bSkills?\b)/g;

function renderPublishCodeTokens(text: string) {
  return text.split(PUBLISH_CODE_TOKEN_RE).map((part, idx) =>
    idx % 2 === 1
      ? <code key={idx} className="rounded bg-raised px-1">{part}</code>
      : part,
  );
}

export function BotMarketPublishModal({
  categories,
  initialBotId,
  updatingListing,
  onClose,
  onPublished,
}: {
  categories: MarketCategory[];
  initialBotId?: string | null;
  updatingListing?: MarketListingSummary | null;
  onClose: () => void;
  onPublished: (detail: MarketListingDetail) => void;
}) {
  const [localBots, setLocalBots] = useState<MarketLocalBotOption[]>([]);
  const [loadingBots, setLoadingBots] = useState(true);
  const [listingType, setListingType] = useState<MarketListingType>(updatingListing?.listing_type === "studio" ? "studio" : "bot");
  const [selectedBotId, setSelectedBotId] = useState(initialBotId || updatingListing?.source_bot_id || "");
  const [selectedStudioBotIds, setSelectedStudioBotIds] = useState<string[]>([]);
  const [costTier, setCostTier] = useState<MarketCostTier>(updatingListing?.cost_tier ?? "standard");
  const [evalSamples, setEvalSamples] = useState<MarketEvalSample[]>([]);
  const [attachEvalSamples, setAttachEvalSamples] = useState(true);
  const [categoryId, setCategoryId] = useState<number>(updatingListing?.category_id || categories[0]?.id || 0);
  const [name, setName] = useState(updatingListing?.name || "");
  const [tagline, setTagline] = useState(updatingListing?.tagline || "");
  const [description, setDescription] = useState(updatingListing?.description || "");
  const [tagsText, setTagsText] = useState((updatingListing?.tags ?? []).join(tBotMarketPublish("publish.tagSeparator")));
  const [promptsText, setPromptsText] = useState((updatingListing?.sample_prompts ?? []).join("\n"));
  const [changelog, setChangelog] = useState("");
  const [selectedSkills, setSelectedSkills] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<MarketListingDetail | null>(null);

  useEffect(() => {
    let alive = true;
    setLoadingBots(true);
    marketApi.listLocalBots()
      .then(list => {
        if (!alive) return;
        setLocalBots(list);
        const preferred = list.find(b => b.id === (initialBotId || updatingListing?.source_bot_id))
          ?? list.find(b => b.soul_length >= 20)
          ?? list[0];
        if (preferred) {
          setSelectedBotId(preferred.id);
          setSelectedSkills(preferred.skills.map(s => s.name));
          if (!updatingListing) {
            setName(preferred.name.slice(0, 60));
            setTagline((preferred.title || preferred.description || tBotMarketPublish("publish.defaultTagline", { name: preferred.name })).slice(0, 160));
            setDescription((preferred.description || "").slice(0, 4000));
          }
        }
      })
      .catch(err => {
        if (alive) setError(err instanceof Error ? err.message : tBotMarketPublish("publish.errorLoadLocalBots"));
      })
      .finally(() => {
        if (alive) setLoadingBots(false);
      });
    return () => { alive = false; };
  }, [initialBotId, updatingListing]);

  useEffect(() => {
    if (!categoryId && categories.length > 0) setCategoryId(categories[0]!.id);
  }, [categories, categoryId]);

  const currentBot = useMemo(
    () => localBots.find(b => b.id === selectedBotId) ?? null,
    [localBots, selectedBotId],
  );

  const selectedStudioBots = useMemo(
    () => localBots.filter(b => selectedStudioBotIds.includes(b.id)),
    [localBots, selectedStudioBotIds],
  );

  const primaryEvalBotId = listingType === "studio" ? selectedStudioBots[0]?.id : currentBot?.id;
  useEffect(() => {
    if (!primaryEvalBotId) {
      setEvalSamples([]);
      return;
    }
    let alive = true;
    opcApi.getEvals(primaryEvalBotId)
      .then(res => { if (alive) setEvalSamples(res.verifiedSamples ?? []); })
      .catch(() => { if (alive) setEvalSamples([]); });
    return () => { alive = false; };
  }, [primaryEvalBotId]);

  const toggleStudioBot = (botId: string) => {
    setSelectedStudioBotIds(prev => {
      if (prev.includes(botId)) return prev.filter(id => id !== botId);
      if (prev.length >= 8) return prev;
      return [...prev, botId];
    });
  };

  const handleSelectBot = (botId: string) => {
    setSelectedBotId(botId);
    const bot = localBots.find(b => b.id === botId);
    if (!bot) return;
    setSelectedSkills(bot.skills.map(s => s.name));
    if (!updatingListing) {
      setName(bot.name.slice(0, 60));
      setTagline((bot.title || bot.description || tBotMarketPublish("publish.defaultTagline", { name: bot.name })).slice(0, 160));
      setDescription((bot.description || "").slice(0, 4000));
    }
  };

  const toggleSkill = (skillName: string) => {
    setSelectedSkills(prev => (
      prev.includes(skillName) ? prev.filter(n => n !== skillName) : [...prev, skillName]
    ));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const isStudio = listingType === "studio";
    if (isStudio) {
      if (selectedStudioBots.length < 2) {
        setError(tBotMarketPublish("publish.errorStudioMinBots"));
        return;
      }
      const weak = selectedStudioBots.find(b => b.soul_length < 20);
      if (weak) {
        setError(tBotMarketPublish("publish.errorStudioWeakSoul", { name: weak.name }));
        return;
      }
    } else {
      if (!currentBot) { setError(tBotMarketPublish("publish.errorSelectBot")); return; }
      if (currentBot.soul_length < 20) {
        setError(tBotMarketPublish("publish.errorBotWeakSoul"));
        return;
      }
    }
    if (!categoryId) { setError(tBotMarketPublish("publish.errorSelectCategory")); return; }
    if (name.trim().length < 2) { setError(tBotMarketPublish("publish.errorNameTooShort")); return; }
    if (tagline.trim().length < 4) { setError(tBotMarketPublish("publish.errorTaglineTooShort")); return; }

    const tags = tagsText
      .split(/[,，、\s]+/)
      .map(s => s.trim())
      .filter(Boolean)
      .slice(0, 6);
    const samplePrompts = promptsText
      .split(/\r?\n/)
      .map(s => s.trim())
      .filter(Boolean)
      .slice(0, 3);

    const includedSamples = attachEvalSamples && evalSamples.length > 0 ? evalSamples : [];

    setSubmitting(true);
    try {
      const detail = await marketApi.publish({
        listing_type: listingType,
        ...(isStudio ? { bot_ids: selectedStudioBots.map(b => b.id) } : { bot_id: currentBot!.id }),
        ...(updatingListing ? { listing_id: updatingListing.id } : {}),
        category_id: categoryId,
        name: name.trim(),
        tagline: tagline.trim(),
        description: description.trim(),
        tags,
        sample_prompts: samplePrompts,
        ...(!isStudio ? { skill_names: selectedSkills } : {}),
        cost_tier: costTier,
        eval_verified: includedSamples.length > 0,
        eval_samples: includedSamples,
        ...(changelog.trim() ? { changelog: changelog.trim() } : {}),
      });
      setResult(detail);
      onPublished(detail);
    } catch (err) {
      setError(err instanceof Error ? err.message : tBotMarketPublish("publish.errorSubmitFailed"));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
      onMouseDown={(e) => { if (e.target === e.currentTarget && !submitting) onClose(); }}
    >
      <div className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-hairline bg-panel text-ink shadow-2xl">
        <div className="flex items-center justify-between border-b border-hairline px-5 py-4">
          <div className="flex items-center gap-2">
            <Sparkles size={18} className="text-accent" />
            <h2 className="text-[16px] font-semibold">
              {updatingListing
                ? tBotMarketPublish("publish.titleUpdate", { name: updatingListing.name })
                : tBotMarketPublish("publish.titleNew")}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="rounded-lg p-1.5 text-ink-secondary hover:bg-raised hover:text-ink"
            aria-label={tBotMarket("common.close")}
          >
            <X size={16} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {result ? (
            <div className="flex flex-col gap-4 py-2">
              <div className="flex items-start gap-3 rounded-xl border border-hairline bg-card p-4">
                <CheckCircle2 size={20} className="mt-0.5 shrink-0 text-emerald-500" />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[15px] font-semibold">{result.name}</span>
                    <span className={cn("rounded-full px-2 py-0.5 text-[12px] font-medium", marketStatusMeta(result.status).className)}>
                      {marketStatusMeta(result.status).label}
                    </span>
                    <span className="text-[12px] text-ink-secondary">v{result.latest_version}</span>
                  </div>
                  <p className="text-[13px] leading-relaxed text-ink-secondary">
                    {result.status === "published"
                      ? tBotMarketPublish("publish.resultPublished")
                      : result.status === "rejected"
                        ? tBotMarketPublish("publish.resultRejected")
                        : tBotMarketPublish("publish.resultPending")}
                  </p>
                </div>
              </div>

              {result.status !== "published" && result.latest_release?.ai_report && (
                <div className="rounded-xl border border-hairline bg-card p-4 text-[13px] space-y-2">
                  <div className="font-medium text-ink">
                    {tBotMarketPublish("publish.aiSummaryTitle", { score: result.latest_release.ai_risk_score })}
                  </div>
                  <p className="text-ink-secondary">{result.latest_release.ai_report.summary}</p>
                  {result.latest_release.ai_report.rejection_reasons?.length ? (
                    <div className="space-y-1">
                      <div className="font-medium text-danger">{tBotMarketPublish("publish.rejectionReasons")}</div>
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

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={onClose}
                  className="ui-button rounded-xl bg-accent px-4 py-2 text-[13px] font-medium text-white hover:opacity-90"
                >
                  {tBotMarket("common.done")}
                </button>
              </div>
            </div>
          ) : (
            <form id="market-publish-form" onSubmit={handleSubmit} className="space-y-4">
              <div className="flex items-start gap-2.5 rounded-xl bg-accent/10 px-3.5 py-2.5 text-[12px] leading-relaxed text-ink-secondary">
                <ShieldCheck size={16} className="mt-0.5 shrink-0 text-accent" />
                <div>
                  <span className="font-medium text-ink">{tBotMarketPublish("publish.privacyTitle")}</span>
                  {renderPublishCodeTokens(tBotMarketPublish("publish.privacyBody"))}
                </div>
              </div>

              {error && (
                <div role="alert" className="flex items-start gap-2 rounded-xl bg-danger/10 px-3.5 py-2.5 text-[13px] text-danger">
                  <AlertCircle size={15} className="mt-0.5 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {!updatingListing && (
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[13px] font-medium text-ink">{tBotMarketPublish("publish.listingTypeLabel")}</span>
                  <div className="inline-flex rounded-xl bg-card p-0.5 ring-[0.5px] ring-hairline/70">
                    {([
                      { key: "bot", labelKey: "publish.listingTypeBot" },
                      { key: "studio", labelKey: "publish.listingTypeStudio" },
                    ] as const).map(opt => (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => {
                          setListingType(opt.key);
                          if (opt.key === "studio" && selectedStudioBotIds.length === 0) {
                            const eligible = localBots.filter(b => b.soul_length >= 20).slice(0, 3).map(b => b.id);
                            setSelectedStudioBotIds(eligible);
                          }
                        }}
                        className={cn(
                          "rounded-lg px-3 py-1 text-[12px] font-medium transition-colors",
                          listingType === opt.key ? "bg-raised text-ink" : "text-ink-secondary hover:text-ink",
                        )}
                      >
                        {tBotMarketPublish(opt.labelKey)}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-[13px] font-medium text-ink">
                  {listingType === "studio"
                    ? tBotMarketPublish("publish.selectStudioMembers", { count: selectedStudioBotIds.length })
                    : tBotMarketPublish("publish.selectLocalBot")}
                </label>
                {loadingBots ? (
                  <div className="flex items-center gap-2 text-[13px] text-ink-secondary">
                    <Loader2 size={14} className="animate-spin" /> {tBotMarketPublish("publish.loadingLocalBots")}
                  </div>
                ) : localBots.length === 0 ? (
                  <div className="rounded-xl border border-hairline bg-card px-3 py-2.5 text-[13px] text-ink-secondary">
                    {tBotMarketPublish("publish.noLocalBots")}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {localBots.map(bot => {
                      const active = listingType === "studio"
                        ? selectedStudioBotIds.includes(bot.id)
                        : bot.id === selectedBotId;
                      return (
                        <button
                          key={bot.id}
                          type="button"
                          onClick={() => listingType === "studio" ? toggleStudioBot(bot.id) : handleSelectBot(bot.id)}
                          className={cn(
                            "flex items-center gap-2.5 rounded-xl border p-2.5 text-left transition-colors",
                            active ? "border-accent bg-accent/10" : "border-hairline bg-card hover:bg-raised/60",
                          )}
                        >
                          <BotAvatar
                            bot={{
                              name: bot.name,
                              color: safeMarketColor(bot.color),
                              mascotBody: bot.mascot_body as never,
                              mascotFaceColor: bot.mascot_face_color as never,
                            }}
                            expression={bot.mascot_expression as never}
                            size={32}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-[13px] font-medium text-ink">{bot.name}</div>
                            <div className="truncate text-[12px] text-ink-secondary">
                              {tBotMarketPublish("publish.localBotMeta", { soulLength: bot.soul_length, skillCount: bot.skills.length })}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {listingType === "studio" && selectedStudioBots.length > 0 && (
                <div className="rounded-xl border border-hairline bg-card p-3 text-[12px] text-ink-secondary space-y-1">
                  <div className="flex items-center gap-1.5 font-medium text-ink">
                    <Users size={13} className="text-accent" />
                    {tBotMarketPublish("publish.studioPreviewTitle", { count: selectedStudioBots.length })}
                  </div>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {selectedStudioBots.map(b => (
                      <span key={b.id} className="rounded-md bg-app px-2 py-0.5 text-[12px] text-ink">
                        {tBotMarketPublish("publish.studioMemberMeta", { name: b.name, count: b.skills.length })}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {listingType === "bot" && currentBot && (
                <div className="rounded-xl border border-hairline bg-card p-3 space-y-2.5">
                  <div className="flex items-center justify-between text-[12px]">
                    <span className="font-medium text-ink">{tBotMarketPublish("publish.soulBundleTitle")}</span>
                    <span className={currentBot.soul_length >= 20 ? "text-emerald-500" : "text-danger"}>
                      {currentBot.soul_length < 20
                        ? tBotMarketPublish("publish.soulCharCountShort", { count: currentBot.soul_length })
                        : tBotMarketPublish("publish.soulCharCount", { count: currentBot.soul_length })}
                    </span>
                  </div>
                  <pre className="max-h-28 overflow-y-auto whitespace-pre-wrap rounded-lg bg-app/70 p-2.5 text-[12px] leading-relaxed text-ink-secondary">
                    {currentBot.soul || tBotMarketPublish("publish.soulNotSet")}
                  </pre>

                  <div>
                    <div className="mb-1.5 flex items-center justify-between text-[12px]">
                      <span className="font-medium text-ink">
                        {tBotMarketPublish("publish.skillsBundleTitle", {
                          selected: selectedSkills.length,
                          total: currentBot.skills.length,
                        })}
                      </span>
                      {currentBot.skills.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setSelectedSkills(selectedSkills.length === currentBot.skills.length ? [] : currentBot.skills.map(s => s.name))}
                          className="text-accent hover:underline"
                        >
                          {selectedSkills.length === currentBot.skills.length
                            ? tBotMarketPublish("publish.deselectAll")
                            : tBotMarketPublish("publish.selectAll")}
                        </button>
                      )}
                    </div>
                    {currentBot.skills.length === 0 ? (
                      <div className="text-[12px] text-ink-secondary">{tBotMarketPublish("publish.noSkillsInstalled")}</div>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {currentBot.skills.map(sk => {
                          const checked = selectedSkills.includes(sk.name);
                          return (
                            <label
                              key={sk.name}
                              className={cn(
                                "inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[12px] transition-colors",
                                checked ? "border-accent bg-accent/10 text-ink" : "border-hairline bg-app text-ink-secondary",
                              )}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleSkill(sk.name)}
                                className="accent-accent"
                              />
                              <span>{sk.name}</span>
                              {sk.files && sk.files.length > 0 && (
                                <span className="rounded bg-raised px-1 py-0.5 text-[11px] text-ink-tertiary">
                                  {tBotMarketPublish("publish.skillFilesBadge", { count: sk.files.length })}
                                </span>
                              )}
                            </label>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[13px] font-medium text-ink">{tBotMarketPublish("publish.nameLabel")}</label>
                  <input
                    value={name}
                    onChange={e => setName(e.target.value)}
                    maxLength={60}
                    placeholder={tBotMarketPublish("publish.namePlaceholder")}
                    className="w-full rounded-xl border border-hairline bg-app px-3 py-2 text-[13px] text-ink outline-none focus:border-accent"
                    required
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[13px] font-medium text-ink">{tBotMarketPublish("publish.categoryLabel")}</label>
                  <Select
                    value={categoryId}
                    onChange={e => setCategoryId(Number(e.target.value))}
                    className="w-full"
                    required
                  >
                    {categories.map(c => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </Select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[13px] font-medium text-ink">{tBotMarketPublish("publish.taglineLabel")}</label>
                <input
                  value={tagline}
                  onChange={e => setTagline(e.target.value)}
                  maxLength={160}
                  placeholder={tBotMarketPublish("publish.taglinePlaceholder")}
                  className="w-full rounded-xl border border-hairline bg-app px-3 py-2 text-[13px] text-ink outline-none focus:border-accent"
                  required
                />
              </div>

              <div>
                <label className="mb-1 block text-[13px] font-medium text-ink">{tBotMarketPublish("publish.descriptionLabel")}</label>
                <textarea
                  value={description}
                  onChange={e => setDescription(e.target.value)}
                  rows={3}
                  maxLength={4000}
                  placeholder={tBotMarketPublish("publish.descriptionPlaceholder")}
                  className="w-full rounded-xl border border-hairline bg-app px-3 py-2 text-[13px] text-ink outline-none focus:border-accent"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[13px] font-medium text-ink">{tBotMarketPublish("publish.tagsLabel")}</label>
                  <input
                    value={tagsText}
                    onChange={e => setTagsText(e.target.value)}
                    placeholder={tBotMarketPublish("publish.tagsPlaceholder")}
                    className="w-full rounded-xl border border-hairline bg-app px-3 py-2 text-[13px] text-ink outline-none focus:border-accent"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[13px] font-medium text-ink">{tBotMarketPublish("publish.promptsLabel")}</label>
                  <textarea
                    value={promptsText}
                    onChange={e => setPromptsText(e.target.value)}
                    rows={2}
                    placeholder={tBotMarketPublish("publish.promptsPlaceholder")}
                    className="w-full rounded-xl border border-hairline bg-app px-3 py-2 text-[13px] text-ink outline-none focus:border-accent"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[13px] font-medium text-ink">{tBotMarketPublish("publish.costTierLabel")}</label>
                  <Select
                    value={costTier}
                    onChange={e => setCostTier(e.target.value as MarketCostTier)}
                    className="w-full"
                  >
                    <option value="light">{tBotMarketPublish("publish.costTierLight")}</option>
                    <option value="standard">{tBotMarketPublish("publish.costTierStandard")}</option>
                    <option value="heavy">{tBotMarketPublish("publish.costTierHeavy")}</option>
                  </Select>
                </div>
                {evalSamples.length > 0 && (
                  <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/5 px-3 py-2 text-[12px]">
                    <input
                      type="checkbox"
                      checked={attachEvalSamples}
                      onChange={e => setAttachEvalSamples(e.target.checked)}
                      className="accent-accent"
                    />
                    <FlaskConical size={14} className="shrink-0 text-emerald-500" />
                    <span className="text-ink">
                      {tBotMarketPublish("publish.attachEvalSamples", { count: evalSamples.length })}
                    </span>
                  </label>
                )}
              </div>

              {updatingListing && (
                <div>
                  <label className="mb-1 block text-[13px] font-medium text-ink">{tBotMarketPublish("publish.changelogLabel")}</label>
                  <input
                    value={changelog}
                    onChange={e => setChangelog(e.target.value)}
                    maxLength={500}
                    placeholder={tBotMarketPublish("publish.changelogPlaceholder")}
                    className="w-full rounded-xl border border-hairline bg-app px-3 py-2 text-[13px] text-ink outline-none focus:border-accent"
                  />
                </div>
              )}
            </form>
          )}
        </div>

        {!result && (
          <div className="flex items-center justify-end gap-2 border-t border-hairline px-5 py-3.5">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="rounded-xl border border-hairline px-4 py-2 text-[13px] text-ink-secondary hover:bg-raised hover:text-ink"
            >
              {tBotMarket("common.cancel")}
            </button>
            <button
              type="submit"
              form="market-publish-form"
              disabled={
                submitting
                || categories.length === 0
                || (listingType === "studio"
                  ? selectedStudioBots.length < 2 || selectedStudioBots.some(b => b.soul_length < 20)
                  : !currentBot || currentBot.soul_length < 20)
              }
              className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-[13px] font-medium text-white hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting && <Loader2 size={14} className="animate-spin" />}
              {updatingListing ? tBotMarketPublish("publish.submitUpdate") : tBotMarketPublish("publish.submitNew")}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
