import { useCallback, useEffect, useId, useMemo, useState } from "react";
import {
  AlertCircle,
  Check,
  ChevronDown,
  Eye,
  Folder,
  FolderOpen,
  FolderPlus,
  HardDrive,
  Loader2,
  Pencil,
  Trash2,
  X,
} from "lucide-react";
import { api } from "@/state/api";
import { Switch } from "@/components/SettingsPrimitives";
import { cn } from "@/lib/cn";
import { activeLocale } from "@/lib/i18n";
import type { CollabAccess, DoneBotFolderGrantInput, DoneBotOwnedFolder, DoneBotSharedFolder } from "../../shared/donebot-collab";
import { CollabAvatar, CollabTeamBadge } from "./CollabAvatar";
import { CollabFolderBrowser } from "./CollabFolderBrowser";
import { dtCollabRemote } from "./i18n/collab-remote";
import {
  accessLabel,
  buildGrantCandidates,
  cleanError,
  COLLAB_BUTTON,
  COLLAB_CARD,
  COLLAB_HERO,
  COLLAB_INPUT,
  displayPersonName,
  sourceText,
  type CollabOverview,
  type LocalCollabActivity,
  type LocalCollabFolder,
} from "./collab-types";

type DraftFolder = {
  id: string;
  path: string;
  name: string;
  enabled: boolean;
  grants: Map<string, DoneBotFolderGrantInput>;
  isNew: boolean;
};

const grantKey = (type: "user" | "team", id: string) => `${type}:${id}`;

export function CollabFoldersTab({
  overview,
  onReload,
}: {
  overview: CollabOverview;
  onReload: () => Promise<void>;
}) {
  const bridge = window.ogb?.collab;
  const [localFolders, setLocalFolders] = useState<LocalCollabFolder[]>([]);
  const [relayStatus, setRelayStatus] = useState<{ connected: boolean; activeCount: number; error?: string } | null>(null);
  const [activity, setActivity] = useState<LocalCollabActivity[]>([]);
  const [showActivity, setShowActivity] = useState(false);
  const [draft, setDraft] = useState<DraftFolder | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [browsing, setBrowsing] = useState<DoneBotSharedFolder | null>(null);
  const folderNameId = useId();

  const candidates = useMemo(() => buildGrantCandidates(overview), [overview]);

  const refreshLocal = useCallback(async () => {
    if (!bridge) return;
    try {
      const [list, st, log] = await Promise.all([
        bridge.listFolders(),
        bridge.status(),
        bridge.activity().catch(() => []),
      ]);
      setLocalFolders(list);
      setRelayStatus(st);
      setActivity(log);
    } catch (cause) {
      setError(cleanError(cause));
    }
  }, [bridge]);

  useEffect(() => {
    void refreshLocal();
    if (!bridge) return;
    const timer = window.setInterval(() => { if (!document.hidden) void refreshLocal(); }, 5000);
    return () => window.clearInterval(timer);
  }, [bridge, refreshLocal]);

  const localById = useMemo(() => new Map(localFolders.map(item => [item.id, item])), [localFolders]);

  const startPickFolder = async () => {
    if (!bridge || busy) return;
    setError("");
    try {
      const picked = await bridge.chooseFolder();
      if (!picked) return;
      setDraft({
        id: picked.id,
        path: picked.path,
        name: picked.name,
        enabled: true,
        grants: new Map(),
        isNew: true,
      });
    } catch (cause) {
      setError(cleanError(cause, dtCollabRemote("folders.err.pick")));
    }
  };

  const openEditor = (folder: DoneBotOwnedFolder) => {
    const local = localById.get(folder.id);
    const grants = new Map<string, DoneBotFolderGrantInput>();
    for (const g of folder.grants) {
      grants.set(grantKey(g.subject_type, g.subject_id), {
        subject_type: g.subject_type,
        subject_id: g.subject_id,
        access: g.access,
      });
    }
    setDraft({
      id: folder.id,
      path: local?.path ?? "",
      name: folder.name,
      enabled: folder.enabled,
      grants,
      isNew: false,
    });
    setError("");
  };

  const toggleGrant = (subjectType: "user" | "team", subjectId: string) => {
    if (!draft) return;
    const key = grantKey(subjectType, subjectId);
    const next = new Map(draft.grants);
    if (next.has(key)) next.delete(key);
    else next.set(key, { subject_type: subjectType, subject_id: subjectId, access: "read" });
    setDraft({ ...draft, grants: next });
  };

  const setGrantAccess = (subjectType: "user" | "team", subjectId: string, access: CollabAccess) => {
    if (!draft) return;
    const key = grantKey(subjectType, subjectId);
    const next = new Map(draft.grants);
    next.set(key, { subject_type: subjectType, subject_id: subjectId, access });
    setDraft({ ...draft, grants: next });
  };

  const saveDraft = async () => {
    if (!draft || busy) return;
    const cleanName = draft.name.trim();
    if (!cleanName) { setError(dtCollabRemote("folders.err.nameRequired")); return; }
    setBusy(true); setError("");
    try {
      const grantList = [...draft.grants.values()];
      const allowWrite = grantList.some(g => g.access === "write");
      if (bridge && draft.path) {
        await bridge.saveFolder({
          id: draft.id,
          path: draft.path,
          name: cleanName,
          enabled: draft.enabled,
          allowWrite,
        });
      }
      const route = draft.isNew ? "/api/donebot/collab/folders" : `/api/donebot/collab/folders/${draft.id}`;
      await api(route, {
        method: draft.isNew ? "POST" : "PUT",
        body: JSON.stringify({
          ...(draft.isNew ? { id: draft.id } : {}),
          device_name: overview.identity.device_name,
          name: cleanName,
          enabled: draft.enabled,
          grants: grantList,
        }),
      });
      setDraft(null);
      await Promise.all([onReload(), refreshLocal()]);
    } catch (cause) {
      setError(cleanError(cause, dtCollabRemote("folders.err.save")));
    } finally {
      setBusy(false);
    }
  };

  const toggleFolderEnabled = async (folder: DoneBotOwnedFolder, enabled: boolean) => {
    if (busy) return;
    setBusy(true); setError("");
    try {
      const local = localById.get(folder.id);
      const grants = folder.grants.map(({ subject_type, subject_id, access }) => ({ subject_type, subject_id, access }));
      const allowWrite = grants.some(g => g.access === "write");
      if (bridge && local?.path) {
        await bridge.saveFolder({ id: folder.id, path: local.path, name: folder.name, enabled, allowWrite });
      }
      await api(`/api/donebot/collab/folders/${folder.id}`, {
        method: "PUT",
        body: JSON.stringify({
          device_name: folder.device_name || overview.identity.device_name,
          name: folder.name,
          enabled,
          grants,
        }),
      });
      await Promise.all([onReload(), refreshLocal()]);
    } catch (cause) {
      setError(cleanError(cause));
    } finally {
      setBusy(false);
    }
  };

  const removeFolder = async (folder: DoneBotOwnedFolder) => {
    if (busy) return;
    if (!window.confirm(dtCollabRemote("folders.confirmRemove", { name: folder.name }))) return;
    setBusy(true); setError("");
    try {
      await api(`/api/donebot/collab/folders/${folder.id}`, { method: "DELETE" });
      if (bridge) await bridge.removeFolder(folder.id).catch(() => {});
      if (draft?.id === folder.id) setDraft(null);
      await Promise.all([onReload(), refreshLocal()]);
    } catch (cause) {
      setError(cleanError(cause));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Hero Banner */}
      <section className={cn(COLLAB_HERO, "flex flex-wrap items-center justify-between gap-4 p-5")}>
        <div className="flex min-w-0 items-center gap-3.5">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-[#009957]/15 text-[#4CC98C] ring-1 ring-inset ring-[#009957]/25">
            <HardDrive size={20} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[16px] font-semibold text-ink">{dtCollabRemote("folders.heroTitle")}</h2>
              {relayStatus && relayStatus.activeCount > 0 && (
                <span className={cn(
                  "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium ring-1 ring-inset",
                  relayStatus.connected
                    ? "bg-success/12 text-success ring-success/25"
                    : "bg-accent/12 text-accent-text ring-accent/25",
                )}>
                  <span className={cn("size-1.5 rounded-full", relayStatus.connected ? "bg-success" : "bg-accent")} aria-hidden="true" />
                  {relayStatus.connected ? dtCollabRemote("folders.relayOnline") : dtCollabRemote("folders.relayConnecting")}
                </span>
              )}
            </div>
            <p className="mt-0.5 text-[13px] text-ink-secondary">
              {dtCollabRemote("folders.heroDesc")}
            </p>
          </div>
        </div>
        {bridge && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void startPickFolder()}
            className={`${COLLAB_BUTTON} ui-button-primary shrink-0 px-3.5 text-[13px]`}
          >
            <FolderPlus size={14} aria-hidden="true" />{dtCollabRemote("folders.shareLocal")}
          </button>
        )}
      </section>

      {error && (
        <div role="alert" className="flex items-start gap-2.5 rounded-2xl bg-danger/10 px-4 py-3 text-[13px] text-danger ring-1 ring-inset ring-danger/20">
          <AlertCircle size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <section className="flex flex-col gap-2.5">
        <div className="flex items-center justify-between px-1">
          <h3 className="text-[13px] font-semibold text-ink">{dtCollabRemote("folders.ownedHeading", { count: overview.folders.owned.length })}</h3>
        </div>
        <div className={cn(COLLAB_CARD, "overflow-hidden divide-y divide-ink/[0.06]")}>
          {!bridge && (
            <div className="px-5 py-3.5 text-[13px] text-ink-secondary">
              {dtCollabRemote("folders.desktopOnly")}
            </div>
          )}

          {relayStatus?.error && (
            <div role="alert" className="flex items-start gap-2 bg-danger/8 px-5 py-3 text-[13px] text-danger">
              <AlertCircle size={14} aria-hidden="true" className="mt-0.5 shrink-0" />
              <span>{relayStatus.error}</span>
            </div>
          )}

          {draft && (
            <div className="flex flex-col gap-4 bg-inset/65 p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[14px] font-semibold text-ink">
                    {draft.isNew ? dtCollabRemote("folders.draftNewTitle") : dtCollabRemote("folders.draftEditTitle", { name: draft.name })}
                  </div>
                  {draft.path && (
                    <div className="mt-1 truncate font-mono text-[12px] text-ink-tertiary" title={draft.path}>
                      {dtCollabRemote("folders.localPath", { path: draft.path })}
                    </div>
                  )}
                </div>
                <button type="button" onClick={() => setDraft(null)} className="rounded-lg p-1 text-ink-tertiary hover:bg-ink/[0.06] hover:text-ink" aria-label={dtCollabRemote("common.cancel")}>
                  <X size={15} aria-hidden="true" />
                </button>
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor={folderNameId} className="text-[12px] font-medium text-ink-secondary">{dtCollabRemote("folders.displayNameLabel")}</label>
                <input
                  id={folderNameId}
                  name="folder_name"
                  value={draft.name}
                  onChange={e => setDraft({ ...draft, name: e.target.value })}
                  maxLength={120}
                  placeholder={dtCollabRemote("folders.displayNamePlaceholder")}
                  className={COLLAB_INPUT}
                  disabled={busy}
                />
              </div>

              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-medium text-ink-secondary">{dtCollabRemote("folders.grantHelp")}</span>
                  <span className="text-[12px] text-ink-tertiary">{dtCollabRemote("common.selectedCount", { count: draft.grants.size })}</span>
                </div>
                {candidates.length > 0 ? (
                  <div className="max-h-60 divide-y divide-ink/[0.05] overflow-y-auto rounded-xl bg-app/80 ring-1 ring-inset ring-ink/[0.08]">
                    {candidates.map(item => {
                      const key = grantKey(item.subject_type, item.subject_id);
                      const granted = draft.grants.get(key);
                      return (
                        <div key={key} className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5">
                          <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5">
                            <input
                              type="checkbox"
                              checked={Boolean(granted)}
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
                          {granted && (
                            <div role="group" aria-label={dtCollabRemote("folders.subjectPermissionsAria", { label: item.label })} className="inline-flex rounded-lg bg-ink/[0.06] p-0.5 ring-1 ring-inset ring-ink/[0.08]">
                              {(["read", "write"] as const).map(level => (
                                <button
                                  key={level}
                                  type="button"
                                  onClick={() => setGrantAccess(item.subject_type, item.subject_id, level)}
                                  className={cn(
                                    "rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors",
                                    granted.access === level
                                      ? "bg-composer text-ink shadow-xs ring-1 ring-ink/10"
                                      : "text-ink-secondary hover:text-ink",
                                  )}
                                >
                                  {accessLabel(level)}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="rounded-xl bg-app/50 px-4 py-3 text-[12px] text-ink-secondary ring-1 ring-inset ring-ink/[0.07]">
                    {dtCollabRemote("folders.noCandidates")}
                  </p>
                )}
              </div>

              <div className="flex justify-end gap-2">
                <button type="button" className={COLLAB_BUTTON} disabled={busy} onClick={() => setDraft(null)}>{dtCollabRemote("common.cancel")}</button>
                <button type="button" className={`${COLLAB_BUTTON} ui-button-primary`} disabled={busy || !draft.name.trim()} onClick={() => void saveDraft()}>
                  {busy ? <Loader2 size={13} className="animate-spin" aria-hidden="true" /> : <Check size={13} aria-hidden="true" />}
                  {dtCollabRemote("folders.saveConfig")}
                </button>
              </div>
            </div>
          )}

          {overview.folders.owned.length > 0 ? (
            <ul className="divide-y divide-ink/[0.06]">
              {overview.folders.owned.map(folder => {
                const local = localById.get(folder.id);
                const isThisDevice = folder.installation_id === overview.identity.installation_id;
                return (
                  <li key={folder.id} className="flex flex-col gap-3 px-5 py-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex min-w-0 flex-1 items-start gap-3">
                        <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl bg-[#009957]/14 text-[#4CC98C] ring-1 ring-inset ring-[#009957]/24">
                          <FolderOpen size={16} aria-hidden="true" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="truncate text-[14px] font-semibold text-ink">{folder.name}</span>
                            <span className={cn(
                              "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset",
                              folder.online
                                ? "bg-success/12 text-success ring-success/25"
                                : "bg-ink/[0.05] text-ink-tertiary ring-ink/10",
                            )}>
                              <span className={cn("size-1.5 rounded-full", folder.online ? "bg-success" : "bg-ink-tertiary/50")} aria-hidden="true" />
                              {folder.online ? dtCollabRemote("folders.status.online") : folder.enabled ? dtCollabRemote("folders.status.offline") : dtCollabRemote("folders.status.paused")}
                            </span>
                            <span className="text-[12px] text-ink-tertiary">
                              {folder.device_name}{isThisDevice ? dtCollabRemote("folders.thisDevice") : ""}
                            </span>
                          </div>
                          {local?.path && (
                            <div className="mt-0.5 truncate font-mono text-[11px] text-ink-tertiary" title={local.path}>{local.path}</div>
                          )}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <Switch
                          checked={folder.enabled}
                          disabled={busy}
                          aria-label={dtCollabRemote("folders.enableAria", { name: folder.name })}
                          onClick={() => void toggleFolderEnabled(folder, !folder.enabled)}
                        />
                        <button type="button" disabled={busy} onClick={() => openEditor(folder)} className={`${COLLAB_BUTTON} h-8 px-2.5 text-[12px]`}>
                          <Pencil size={12} aria-hidden="true" />{dtCollabRemote("folders.permissionsBtn")}
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void removeFolder(folder)}
                          className="inline-flex size-8 items-center justify-center rounded-lg text-ink-tertiary transition-colors hover:bg-danger/10 hover:text-danger disabled:opacity-50"
                          aria-label={dtCollabRemote("common.stopSharingTarget", { name: folder.name })}
                          title={dtCollabRemote("common.stopSharing")}
                        >
                          <Trash2 size={14} aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 pl-12">
                      {folder.grants.length > 0 ? folder.grants.map(g => (
                        <button
                          key={grantKey(g.subject_type, g.subject_id)}
                          type="button"
                          onClick={() => openEditor(folder)}
                          className={cn(
                            "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium ring-1 ring-inset transition-colors hover:brightness-110",
                            g.access === "write"
                              ? "bg-accent/14 text-accent-text ring-accent/25"
                              : "bg-ink/[0.05] text-ink-secondary ring-ink/10",
                          )}
                        >
                          <span>{g.label || g.subject_id}</span>
                          <span className="opacity-70">· {accessLabel(g.access)}</span>
                        </button>
                      )) : (
                        <span className="text-[12px] text-ink-tertiary">{dtCollabRemote("folders.noGrantsHint")}</span>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : !draft && (
            <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
              <div className="flex size-11 items-center justify-center rounded-2xl bg-ink/[0.05] text-ink-tertiary">
                <FolderOpen size={19} aria-hidden="true" />
              </div>
              <p className="text-[14px] font-medium text-ink">{dtCollabRemote("folders.emptyOwnedTitle")}</p>
              <p className="max-w-md text-[12px] leading-relaxed text-ink-tertiary">
                {dtCollabRemote("folders.emptyOwnedDesc")}
              </p>
            </div>
          )}

          {activity.length > 0 && (
            <div className="bg-inset/35 px-5 py-3">
              <button
                type="button"
                onClick={() => setShowActivity(v => !v)}
                className="flex w-full items-center justify-between text-[12px] font-medium text-ink-secondary hover:text-ink"
              >
                <span>{dtCollabRemote("folders.auditHeading", { count: activity.length })}</span>
                <ChevronDown size={14} aria-hidden="true" className={cn("transition-transform", showActivity && "rotate-180")} />
              </button>
              {showActivity && (
                <ul className="mt-2.5 max-h-48 divide-y divide-ink/[0.05] overflow-y-auto rounded-xl bg-app/75 ring-1 ring-inset ring-ink/[0.07]">
                  {activity.slice(0, 30).map((entry, idx) => (
                    <li key={`${entry.at}-${idx}`} className="flex items-center justify-between gap-3 px-3.5 py-2 text-[12px]">
                      <div className="min-w-0 flex-1 truncate text-ink-secondary">
                        <span className="font-medium text-ink">{entry.callerEmail}</span>
                        {" · "}
                        <span>{entry.action}</span>
                        {" · "}
                        <span className="font-mono">{entry.folderName}/{entry.detail}</span>
                        {!entry.ok && entry.error ? <span className="text-danger">{dtCollabRemote("folders.auditError", { error: entry.error })}</span> : null}
                      </div>
                      <span className="shrink-0 tabular-nums text-ink-tertiary">{new Date(entry.at).toLocaleTimeString(activeLocale())}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      </section>

      <section className="flex flex-col gap-2.5">
        <div className="flex items-center justify-between px-1">
          <h3 className="text-[13px] font-semibold text-ink">{dtCollabRemote("folders.sharedWithMeHeading", { count: overview.folders.shared_with_me.length })}</h3>
          <span className="text-[12px] text-ink-tertiary">{dtCollabRemote("folders.localBotsCanAccess")}</span>
        </div>
        <div className={cn(COLLAB_CARD, "overflow-hidden")}>
          {overview.folders.shared_with_me.length > 0 ? (
            <ul className="divide-y divide-ink/[0.06]">
              {overview.folders.shared_with_me.map(folder => {
                const isOpen = browsing?.id === folder.id;
                const ownerName = displayPersonName({
                  remark: folder.owner_remark,
                  nickname: folder.owner_nickname,
                  email: folder.owner_email,
                });
                return (
                  <li key={folder.id} className="flex flex-col gap-3.5 px-5 py-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex min-w-0 flex-1 items-start gap-3">
                        <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl bg-ink/[0.06] text-ink-secondary ring-1 ring-inset ring-ink/[0.08]">
                          <Folder size={16} aria-hidden="true" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="truncate text-[14px] font-semibold text-ink">{folder.name}</span>
                            <span className={cn(
                              "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset",
                              folder.online
                                ? "bg-success/12 text-success ring-success/25"
                                : "bg-ink/[0.05] text-ink-tertiary ring-ink/10",
                            )}>
                              <span className={cn("size-1.5 rounded-full", folder.online ? "bg-success" : "bg-ink-tertiary/50")} aria-hidden="true" />
                              {folder.online ? dtCollabRemote("folders.status.online") : dtCollabRemote("folders.status.peerOffline")}
                            </span>
                            <span className={cn(
                              "inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset",
                              folder.access === "write"
                                ? "bg-accent/14 text-accent-text ring-accent/25"
                                : "bg-ink/[0.05] text-ink-secondary ring-ink/10",
                            )}>
                              {accessLabel(folder.access)}
                            </span>
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[12px] text-ink-secondary">
                            <CollabAvatar
                              avatarUrl={folder.owner_avatar_url}
                              remark={folder.owner_remark}
                              nickname={folder.owner_nickname}
                              email={folder.owner_email}
                              size={18}
                            />
                            <span>{ownerName}</span>
                            <span className="text-ink-tertiary">· {folder.device_name} · {sourceText(folder.sources)}</span>
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={!folder.online}
                        onClick={() => setBrowsing(isOpen ? null : folder)}
                        className={cn(COLLAB_BUTTON, "text-[12px]", isOpen && "ui-button-primary")}
                      >
                        <Eye size={13} aria-hidden="true" />
                        {isOpen ? dtCollabRemote("folders.hideBrowse") : dtCollabRemote("folders.browseFiles")}
                      </button>
                    </div>

                    {isOpen && <CollabFolderBrowser folder={folder} />}
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="px-6 py-10 text-center text-[13px] text-ink-tertiary">
              {dtCollabRemote("folders.emptySharedWithMe")}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
