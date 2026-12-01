import { useMemo, useState } from "react";
import {
  AlertCircle,
  Bot,
  Check,
  Download,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { api } from "@/state/api";
import { cn } from "@/lib/cn";
import type { DoneBotBotGrantInput, DoneBotOwnedSharedBot, DoneBotSharedBot } from "../../shared/donebot-collab";
import { CollabAvatar, CollabTeamBadge } from "./CollabAvatar";
import { dtCollabRemote } from "./i18n/collab-remote";
import {
  buildGrantCandidates,
  cleanError,
  COLLAB_BUTTON,
  COLLAB_CARD,
  COLLAB_HERO,
  displayPersonName,
  initialGlyph,
  sourceText,
  type CollabOverview,
} from "./collab-types";

type BotShareDraft = {
  id?: string;
  botId: string;
  grants: Map<string, DoneBotBotGrantInput>;
};

const grantKey = (type: "user" | "team", id: string) => `${type}:${id}`;

export function CollabBotsTab({
  overview,
  onReload,
}: {
  overview: CollabOverview;
  onReload: () => Promise<void>;
}) {
  const [draft, setDraft] = useState<BotShareDraft | null>(null);
  const [busy, setBusy] = useState(false);
  const [installingId, setInstallingId] = useState<string | null>(null);
  const [installedNotice, setInstalledNotice] = useState("");
  const [error, setError] = useState("");

  const candidates = useMemo(() => buildGrantCandidates(overview), [overview]);

  const openNewShare = () => {
    const first = overview.local_bots[0];
    setDraft({ botId: first?.id ?? "", grants: new Map() });
    setError("");
    setInstalledNotice("");
  };

  const openEditShare = (item: DoneBotOwnedSharedBot) => {
    const grants = new Map<string, DoneBotBotGrantInput>();
    for (const g of item.grants) {
      grants.set(grantKey(g.subject_type, g.subject_id), { subject_type: g.subject_type, subject_id: g.subject_id });
    }
    setDraft({ id: item.id, botId: item.source_bot_id, grants });
    setError("");
  };

  const toggleGrant = (subjectType: "user" | "team", subjectId: string) => {
    if (!draft) return;
    const key = grantKey(subjectType, subjectId);
    const next = new Map(draft.grants);
    if (next.has(key)) next.delete(key);
    else next.set(key, { subject_type: subjectType, subject_id: subjectId });
    setDraft({ ...draft, grants: next });
  };

  const saveDraft = async () => {
    if (!draft || busy) return;
    if (!draft.id && !draft.botId) {
      setError(dtCollabRemote("bots.err.selectBot"));
      return;
    }
    setBusy(true); setError("");
    try {
      const grantList = [...draft.grants.values()];
      if (draft.id) {
        const current = overview.bots.owned.find(b => b.id === draft.id);
        await api(`/api/donebot/collab/bots/${draft.id}`, {
          method: "PUT",
          body: JSON.stringify({
            ...(draft.botId && overview.local_bots.some(b => b.id === draft.botId) ? { bot_id: draft.botId } : {}),
            ...(current ? { name: current.name, title: current.title, description: current.description } : {}),
            grants: grantList,
          }),
        });
      } else {
        await api("/api/donebot/collab/bots/share", {
          method: "POST",
          body: JSON.stringify({ bot_id: draft.botId, grants: grantList }),
        });
      }
      setDraft(null);
      await onReload();
    } catch (cause) {
      setError(cleanError(cause, dtCollabRemote("bots.err.save")));
    } finally {
      setBusy(false);
    }
  };

  const syncLatestBot = async (item: DoneBotOwnedSharedBot) => {
    if (busy || !item.source_bot_id) return;
    setBusy(true); setError("");
    try {
      await api("/api/donebot/collab/bots/share", {
        method: "POST",
        body: JSON.stringify({
          id: item.id,
          bot_id: item.source_bot_id,
          grants: item.grants.map(({ subject_type, subject_id }) => ({ subject_type, subject_id })),
        }),
      });
      setInstalledNotice(dtCollabRemote("bots.notice.synced", { name: item.name }));
      await onReload();
    } catch (cause) {
      setError(cleanError(cause, dtCollabRemote("bots.err.sync")));
    } finally {
      setBusy(false);
    }
  };

  const removeSharedBot = async (item: DoneBotOwnedSharedBot) => {
    if (busy) return;
    if (!window.confirm(dtCollabRemote("bots.confirmRemove", { name: item.name }))) return;
    setBusy(true); setError("");
    try {
      await api(`/api/donebot/collab/bots/${item.id}`, { method: "DELETE" });
      if (draft?.id === item.id) setDraft(null);
      await onReload();
    } catch (cause) {
      setError(cleanError(cause));
    } finally {
      setBusy(false);
    }
  };

  const installSharedBot = async (item: DoneBotSharedBot) => {
    if (installingId) return;
    setInstallingId(item.id); setError(""); setInstalledNotice("");
    try {
      const res = await api<{ bots?: Array<{ name: string }>; skills?: number }>(`/api/donebot/collab/bots/${item.id}/install`, {
        method: "POST",
        body: "{}",
      });
      const createdName = res?.bots?.[0]?.name || item.name;
      setInstalledNotice(dtCollabRemote("bots.notice.installed", { name: createdName }));
    } catch (cause) {
      setError(cleanError(cause, dtCollabRemote("bots.err.install")));
    } finally {
      setInstallingId(null);
    }
  };

  const selectedLocalBot = draft?.botId ? overview.local_bots.find(b => b.id === draft.botId) : null;

  return (
    <div className="flex flex-col gap-6">
      {/* Hero Banner */}
      <section className={cn(COLLAB_HERO, "flex flex-wrap items-center justify-between gap-4 p-5")}>
        <div className="flex min-w-0 items-center gap-3.5">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-accent/15 text-accent-text ring-1 ring-inset ring-accent/25">
            <Bot size={20} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 className="text-[16px] font-semibold text-ink">{dtCollabRemote("bots.heroTitle")}</h2>
            <p className="mt-0.5 text-[13px] text-ink-secondary">
              {dtCollabRemote("bots.heroDesc")}
            </p>
          </div>
        </div>
        <button
          type="button"
          disabled={busy || overview.local_bots.length === 0}
          onClick={openNewShare}
          className={`${COLLAB_BUTTON} ui-button-primary shrink-0 px-3.5 text-[13px]`}
        >
          <Plus size={14} aria-hidden="true" />{dtCollabRemote("bots.shareMine")}
        </button>
      </section>

      {error && (
        <div role="alert" className="flex items-start gap-2.5 rounded-2xl bg-danger/10 px-4 py-3 text-[13px] text-danger ring-1 ring-inset ring-danger/20">
          <AlertCircle size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {installedNotice && (
        <div role="status" className="flex items-start gap-2.5 rounded-2xl bg-success/12 px-4 py-3 text-[13px] text-success ring-1 ring-inset ring-success/25">
          <Check size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
          <span>{installedNotice}</span>
        </div>
      )}

      <section className="flex flex-col gap-2.5">
        <h3 className="px-1 text-[13px] font-semibold text-ink">{dtCollabRemote("bots.ownedHeading", { count: overview.bots.owned.length })}</h3>
        <div className={cn(COLLAB_CARD, "overflow-hidden divide-y divide-ink/[0.06]")}>
          {draft && (
            <div className="flex flex-col gap-4 bg-inset/65 p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[14px] font-semibold text-ink">
                    {draft.id ? dtCollabRemote("bots.draftEditTitle") : dtCollabRemote("bots.draftNewTitle")}
                  </div>
                  <p className="mt-0.5 text-[12px] text-ink-secondary">
                    {dtCollabRemote("bots.draftDesc")}
                  </p>
                </div>
                <button type="button" onClick={() => setDraft(null)} className="rounded-lg p-1 text-ink-tertiary hover:bg-ink/[0.06] hover:text-ink" aria-label={dtCollabRemote("common.cancel")}>
                  <X size={15} aria-hidden="true" />
                </button>
              </div>

              {!draft.id && (
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {overview.local_bots.map(bot => {
                    const active = draft.botId === bot.id;
                    return (
                      <button
                        key={bot.id}
                        type="button"
                        onClick={() => setDraft({ ...draft, botId: bot.id })}
                        className={cn(
                          "flex items-start gap-3 rounded-xl px-3.5 py-3 text-left transition-colors",
                          active
                            ? "bg-accent/14 ring-1 ring-inset ring-accent/40"
                            : "bg-app/75 ring-1 ring-inset ring-ink/[0.08] hover:bg-ink/[0.04]",
                        )}
                      >
                        <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-xl bg-ink/[0.08] text-[13px] font-semibold text-ink">
                          {initialGlyph(bot.name)}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[14px] font-semibold text-ink">{bot.name}</span>
                          {bot.title && <span className="block truncate text-[12px] text-ink-secondary">{bot.title}</span>}
                          <span className="mt-1 flex flex-wrap gap-1.5 text-[11px] text-ink-tertiary">
                            <span>{bot.has_soul ? dtCollabRemote("bots.hasSoul") : dtCollabRemote("bots.noSoul")}</span>
                            <span>· {dtCollabRemote("bots.skillCount", { count: bot.skill_count })}</span>
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {selectedLocalBot && (
                <div className="flex flex-wrap items-center gap-2 rounded-xl bg-app/75 px-3.5 py-2.5 text-[12px] text-ink-secondary ring-1 ring-inset ring-ink/[0.07]">
                  <Sparkles size={14} className="shrink-0 text-accent-text" aria-hidden="true" />
                  <span>
                    {dtCollabRemote(
                      selectedLocalBot.has_soul ? "bots.selectedWithSoul" : "bots.selectedNoSoul",
                      { name: selectedLocalBot.name, count: selectedLocalBot.skill_count },
                    )}
                  </span>
                </div>
              )}

              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-medium text-ink-secondary">{dtCollabRemote("bots.shareWithLabel")}</span>
                  <span className="text-[12px] text-ink-tertiary">{dtCollabRemote("common.selectedCount", { count: draft.grants.size })}</span>
                </div>
                {candidates.length > 0 ? (
                  <div className="max-h-52 divide-y divide-ink/[0.05] overflow-y-auto rounded-xl bg-app/80 ring-1 ring-inset ring-ink/[0.08]">
                    {candidates.map(item => {
                      const key = grantKey(item.subject_type, item.subject_id);
                      const checked = draft.grants.has(key);
                      return (
                        <label key={key} className="flex cursor-pointer items-center gap-2.5 px-3.5 py-2.5 hover:bg-ink/[0.03]">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleGrant(item.subject_type, item.subject_id)}
                            className="size-4 rounded accent-accent"
                          />
                          {item.subject_type === "team" ? (
                            <CollabTeamBadge name={item.label} size={28} />
                          ) : (
                            <CollabAvatar avatarUrl={item.avatarUrl} nickname={item.label} email={item.email} size={28} />
                          )}
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[13px] font-medium text-ink">{item.label}</span>
                            <span className="block truncate text-[11px] text-ink-tertiary">{item.hint}</span>
                          </span>
                        </label>
                      );
                    })}
                  </div>
                ) : (
                  <p className="rounded-xl bg-app/50 px-4 py-3 text-[12px] text-ink-secondary ring-1 ring-inset ring-ink/[0.07]">
                    {dtCollabRemote("bots.noCandidates")}
                  </p>
                )}
              </div>

              <div className="flex justify-end gap-2">
                <button type="button" className={COLLAB_BUTTON} disabled={busy} onClick={() => setDraft(null)}>{dtCollabRemote("common.cancel")}</button>
                <button type="button" className={`${COLLAB_BUTTON} ui-button-primary`} disabled={busy || (!draft.id && !draft.botId)} onClick={() => void saveDraft()}>
                  {busy ? <Loader2 size={13} className="animate-spin" aria-hidden="true" /> : <Check size={13} aria-hidden="true" />}
                  {draft.id ? dtCollabRemote("bots.saveAccess") : dtCollabRemote("bots.publishShare")}
                </button>
              </div>
            </div>
          )}

          {overview.bots.owned.length > 0 ? (
            <ul className="divide-y divide-ink/[0.06]">
              {overview.bots.owned.map(item => {
                const canSync = Boolean(item.source_bot_id && overview.local_bots.some(b => b.id === item.source_bot_id));
                return (
                  <li key={item.id} className="flex flex-col gap-3 px-5 py-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex min-w-0 flex-1 items-start gap-3">
                        <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl bg-accent/14 text-accent-text ring-1 ring-inset ring-accent/24">
                          <Bot size={16} aria-hidden="true" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="truncate text-[14px] font-semibold text-ink">{item.name}</span>
                            {item.has_soul && (
                              <span className="rounded-full bg-ink/[0.06] px-2 py-0.5 text-[11px] font-medium text-ink-secondary">SOUL.md</span>
                            )}
                            <span className="rounded-full bg-ink/[0.06] px-2 py-0.5 text-[11px] font-medium text-ink-secondary">
                              {dtCollabRemote("bots.skillCount", { count: item.skill_count })}
                            </span>
                            <span className="inline-flex items-center gap-1 rounded-full bg-success/10 px-2 py-0.5 text-[11px] font-medium text-success ring-1 ring-inset ring-success/20">
                              <ShieldCheck size={11} aria-hidden="true" />{dtCollabRemote("bots.noMemoryBadge")}
                            </span>
                          </div>
                          {(item.title || item.description) && (
                            <p className="mt-0.5 line-clamp-2 text-[12px] text-ink-secondary">{item.title || item.description}</p>
                          )}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        {canSync && (
                          <button type="button" disabled={busy} onClick={() => void syncLatestBot(item)} className={`${COLLAB_BUTTON} h-8 px-2.5 text-[12px]`} title={dtCollabRemote("bots.syncTitle")}>
                            <RefreshCw size={12} aria-hidden="true" />{dtCollabRemote("bots.syncBtn")}
                          </button>
                        )}
                        <button type="button" disabled={busy} onClick={() => openEditShare(item)} className={`${COLLAB_BUTTON} h-8 px-2.5 text-[12px]`}>
                          <Pencil size={12} aria-hidden="true" />{dtCollabRemote("bots.accessBtn")}
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void removeSharedBot(item)}
                          className="inline-flex size-8 items-center justify-center rounded-lg text-ink-tertiary hover:bg-danger/10 hover:text-danger disabled:opacity-50"
                          aria-label={dtCollabRemote("common.stopSharingTarget", { name: item.name })}
                          title={dtCollabRemote("common.stopSharing")}
                        >
                          <Trash2 size={14} aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 pl-12">
                      {item.grants.length > 0 ? item.grants.map(g => (
                        <span key={grantKey(g.subject_type, g.subject_id)} className="inline-flex items-center rounded-full bg-ink/[0.06] px-2.5 py-0.5 text-[11px] font-medium text-ink-secondary">
                          {g.label || g.subject_id}
                        </span>
                      )) : (
                        <span className="text-[12px] text-ink-tertiary">{dtCollabRemote("bots.noGrantsHint")}</span>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : !draft && (
            <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
              <div className="flex size-11 items-center justify-center rounded-2xl bg-ink/[0.05] text-ink-tertiary">
                <Bot size={19} aria-hidden="true" />
              </div>
              <p className="text-[14px] font-medium text-ink">{dtCollabRemote("bots.emptyOwnedTitle")}</p>
              <p className="max-w-md text-[12px] leading-relaxed text-ink-tertiary">
                {dtCollabRemote("bots.emptyOwnedDesc")}
              </p>
            </div>
          )}
        </div>
      </section>

      <section className="flex flex-col gap-2.5">
        <h3 className="px-1 text-[13px] font-semibold text-ink">{dtCollabRemote("bots.sharedWithMeHeading", { count: overview.bots.shared_with_me.length })}</h3>
        <div className={cn(COLLAB_CARD, "overflow-hidden")}>
          {overview.bots.shared_with_me.length > 0 ? (
            <ul className="divide-y divide-ink/[0.06]">
              {overview.bots.shared_with_me.map(item => {
                const ownerName = displayPersonName({
                  remark: item.owner_remark,
                  nickname: item.owner_nickname,
                  email: item.owner_email,
                });
                return (
                  <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                    <div className="flex min-w-0 flex-1 items-start gap-3">
                      <span className="mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent/14 text-[14px] font-semibold text-accent-text ring-1 ring-inset ring-accent/25">
                        {initialGlyph(item.name)}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="truncate text-[14px] font-semibold text-ink">{item.name}</span>
                          {item.has_soul && (
                            <span className="rounded-full bg-ink/[0.06] px-2 py-0.5 text-[11px] font-medium text-ink-secondary">SOUL.md</span>
                          )}
                          <span className="rounded-full bg-ink/[0.06] px-2 py-0.5 text-[11px] font-medium text-ink-secondary">
                            {dtCollabRemote("bots.skillCount", { count: item.skill_count })}
                          </span>
                        </div>
                        {(item.title || item.description) && (
                          <p className="mt-0.5 line-clamp-2 text-[12px] text-ink-secondary">{item.title || item.description}</p>
                        )}
                        <div className="mt-1.5 flex items-center gap-1.5 text-[12px] text-ink-tertiary">
                          <CollabAvatar
                            avatarUrl={item.owner_avatar_url}
                            remark={item.owner_remark}
                            nickname={item.owner_nickname}
                            email={item.owner_email}
                            size={16}
                          />
                          <span>{dtCollabRemote("bots.fromOwner", { owner: ownerName, source: sourceText(item.sources) })}</span>
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={installingId !== null}
                      onClick={() => void installSharedBot(item)}
                      className={`${COLLAB_BUTTON} ui-button-primary shrink-0 text-[12px]`}
                    >
                      {installingId === item.id ? <Loader2 size={13} className="animate-spin" aria-hidden="true" /> : <Download size={13} aria-hidden="true" />}
                      {dtCollabRemote("bots.installToComputer")}
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="px-6 py-10 text-center text-[13px] text-ink-tertiary">
              {dtCollabRemote("bots.emptySharedWithMe")}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
