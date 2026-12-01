import { useCallback, useEffect, useId, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  KeyRound,
  LogOut,
  Pencil,
  Plus,
  Trash2,
  UserPlus,
  X,
} from "lucide-react";
import { api } from "@/state/api";
import { CommandLine } from "@/components/SettingsPrimitives";
import { cn } from "@/lib/cn";
import { activeLocale } from "@/lib/i18n";
import { randomUuid } from "@/lib/random-uuid";
import type { DoneBotTeamCommand, DoneBotTeamInvitation } from "../../shared/donebot-teams";
import { CollabAvatar, CollabTeamBadge } from "./CollabAvatar";
import { CollabSelect } from "./CollabSelect";
import { dtCollabRemote } from "./i18n/collab-remote";
import { dtCollabShell } from "./i18n/collab-shell";
import {
  cleanError,
  COLLAB_BUTTON,
  COLLAB_CARD,
  COLLAB_INPUT,
  displayPersonName,
  personSecondaryLabel,
  TEAM_ROLE_PILL,
  teamRoleLabel,
  type CollabOverview,
} from "./collab-types";

export function CollabContactsTab({
  overview,
  onReload,
  initialFocus,
}: {
  overview: CollabOverview;
  onReload: () => Promise<void>;
  initialFocus?: "add-friend" | "create-team" | "accept-team";
}) {
  const [selectedTeamId, setSelectedTeamId] = useState(overview.teams[0]?.id ?? "");
  const [teamInvitations, setTeamInvitations] = useState<DoneBotTeamInvitation[]>([]);
  const [friendEmail, setFriendEmail] = useState("");
  const [friendNote, setFriendNote] = useState("");
  const [teamPanel, setTeamPanel] = useState<"create" | "accept" | "rename" | null>(
    initialFocus === "create-team" ? "create" : initialFocus === "accept-team" ? "accept" : null,
  );
  const [teamName, setTeamName] = useState("");
  const [acceptToken, setAcceptToken] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<"member" | "admin">("member");
  const [latestInvite, setLatestInvite] = useState<DoneBotTeamInvitation | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const createKey = useRef<{ name: string; key: string } | null>(null);
  const friendInputRef = useRef<HTMLInputElement>(null);
  const friendInputId = useId(), teamCreateId = useId(), teamAcceptId = useId(), teamInviteId = useId();

  useEffect(() => {
    if (initialFocus === "create-team") setTeamPanel("create");
    else if (initialFocus === "accept-team") setTeamPanel("accept");
    else if (initialFocus === "add-friend") friendInputRef.current?.focus();
  }, [initialFocus]);

  useEffect(() => {
    setSelectedTeamId(current => {
      if (current && overview.teams.some(t => t.id === current)) return current;
      return overview.teams[0]?.id ?? "";
    });
  }, [overview.teams]);

  const team = overview.teams.find(t => t.id === selectedTeamId) ?? null;
  const members = team ? (overview.team_members[team.id] ?? []) : [];

  const loadTeamInvitations = useCallback(async (teamId: string, role: string) => {
    if (!teamId || role === "member") { setTeamInvitations([]); return; }
    try {
      const list = await api<DoneBotTeamInvitation[]>(`/api/donebot/collab/teams/${teamId}/invitations`);
      setTeamInvitations(Array.isArray(list) ? list : []);
    } catch {
      setTeamInvitations([]);
    }
  }, []);

  useEffect(() => {
    setLatestInvite(null);
    if (team) void loadTeamInvitations(team.id, team.role);
    else setTeamInvitations([]);
  }, [team, loadTeamInvitations]);

  const runAction = async (work: () => Promise<void>) => {
    if (busy) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await work();
    } catch (cause) {
      setError(cleanError(cause));
    } finally {
      setBusy(false);
    }
  };

  const sendFriend = (e: React.FormEvent) => {
    e.preventDefault();
    void runAction(async () => {
      const res = await api<{ status?: string }>("/api/donebot/collab/friends/request", {
        method: "POST",
        body: JSON.stringify({ email: friendEmail.trim(), note: friendNote.trim() }),
      });
      setFriendEmail(""); setFriendNote("");
      setNotice(res?.status === "accepted" ? dtCollabRemote("contacts.notice.mutualFriends") : dtCollabRemote("contacts.notice.friendReqSent"));
      await onReload();
    });
  };

  const mutateTeam = async (command: DoneBotTeamCommand) => {
    await runAction(async () => {
      const result = await api<unknown>("/api/donebot/teams", { method: "POST", body: JSON.stringify(command) });
      if (command.action === "invite") {
        setLatestInvite(result as DoneBotTeamInvitation);
        setInviteEmail("");
        setNotice(dtCollabRemote("contacts.notice.teamInvSent"));
        if (team) await loadTeamInvitations(team.id, team.role);
        return;
      }
      if (command.action === "create") { createKey.current = null; setTeamName(""); setTeamPanel(null); }
      if (command.action === "accept") { setAcceptToken(""); setTeamPanel(null); }
      if (command.action === "rename") { setTeamName(""); setTeamPanel(null); }
      if (command.action === "revoke-invitation") {
        setLatestInvite(null);
        if (team) await loadTeamInvitations(team.id, team.role);
        return;
      }
      await onReload();
    });
  };

  const pendingCount = overview.friends.incoming_requests.length + overview.incoming_team_invitations.length;

  return (
    <div className="flex flex-col gap-6">
      {error && (
        <div role="alert" className="flex items-start gap-2.5 rounded-2xl bg-danger/10 px-4 py-3 text-[13px] text-danger ring-1 ring-inset ring-danger/20">
          <AlertCircle size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div role="status" className="flex items-start gap-2.5 rounded-2xl bg-success/12 px-4 py-3 text-[13px] text-success ring-1 ring-inset ring-success/25">
          <Check size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {pendingCount > 0 && (
        <section className="flex flex-col gap-2.5">
          <h3 className="px-1 text-[13px] font-semibold text-ink">{dtCollabRemote("contacts.pendingHeading", { count: pendingCount })}</h3>
          <div className={cn(COLLAB_CARD, "overflow-hidden divide-y divide-ink/[0.06]")}>
            {overview.friends.incoming_requests.map(req => {
              const sender = displayPersonName({ nickname: req.requester_nickname, email: req.requester_email });
              return (
                <div key={req.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <CollabAvatar avatarUrl={req.requester_avatar_url} nickname={req.requester_nickname} email={req.requester_email} size={36} />
                    <div className="min-w-0 flex-1">
                      <div className="text-[13px] font-medium text-ink">
                        {sender} <span className="font-normal text-ink-secondary">{dtCollabRemote("contacts.wantsFriend")}</span>
                      </div>
                      {req.note && <p className="mt-0.5 text-[12px] text-ink-secondary">{dtCollabRemote("contacts.noteLabel", { note: req.note })}</p>}
                    </div>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      className={`${COLLAB_BUTTON} text-[12px]`}
                      onClick={() => void runAction(async () => {
                        await api(`/api/donebot/collab/friends/requests/${req.id}/reject`, { method: "POST", body: "{}" });
                        await onReload();
                      })}
                    >
                      {dtCollabRemote("contacts.decline")}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      className={`${COLLAB_BUTTON} ui-button-primary text-[12px]`}
                      onClick={() => void runAction(async () => {
                        await api(`/api/donebot/collab/friends/requests/${req.id}/accept`, { method: "POST", body: "{}" });
                        setNotice(dtCollabRemote("contacts.notice.friendAdded", { name: sender }));
                        await onReload();
                      })}
                    >
                      {dtCollabRemote("contacts.accept")}
                    </button>
                  </div>
                </div>
              );
            })}

            {overview.incoming_team_invitations.map(inv => (
              <div key={inv.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <CollabTeamBadge name={inv.team_name} size={36} />
                  <div className="min-w-0 flex-1">
                    <div className="text-[13px] font-medium text-ink">
                      {dtCollabRemote("contacts.invitedToTeam", { team: inv.team_name })}
                      <span className={cn("ml-2 inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium ring-1 ring-inset", TEAM_ROLE_PILL[inv.role])}>
                        {teamRoleLabel(inv.role)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[12px] text-ink-secondary">
                      {dtCollabRemote("contacts.inviterMeta", {
                        inviter: inv.invited_by_nickname || inv.invited_by_email,
                        date: new Date(inv.expires_at).toLocaleDateString(activeLocale()),
                      })}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    className={`${COLLAB_BUTTON} text-[12px]`}
                    onClick={() => void runAction(async () => {
                      await api(`/api/donebot/collab/teams/invitations/${inv.id}/decline`, { method: "POST", body: "{}" });
                      await onReload();
                    })}
                  >
                    {dtCollabRemote("contacts.decline")}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    className={`${COLLAB_BUTTON} ui-button-primary text-[12px]`}
                    onClick={() => void runAction(async () => {
                      await api(`/api/donebot/collab/teams/invitations/${inv.id}/accept`, { method: "POST", body: "{}" });
                      setNotice(dtCollabRemote("contacts.notice.joinedTeam", { team: inv.team_name }));
                      await onReload();
                    })}
                  >
                    {dtCollabRemote("contacts.joinTeam")}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <h3 className="text-[13px] font-semibold text-ink">{dtCollabRemote("contacts.myTeamsHeading", { count: overview.teams.length })}</h3>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={busy}
              onClick={() => { setError(""); setTeamPanel(c => c === "create" ? null : "create"); }}
              className={`${COLLAB_BUTTON} ui-button-primary h-8 px-3 text-[12px]`}
            >
              <Plus size={13} aria-hidden="true" />{dtCollabRemote("contacts.newTeam")}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => { setError(""); setTeamPanel(c => c === "accept" ? null : "accept"); }}
              className={`${COLLAB_BUTTON} h-8 px-3 text-[12px]`}
            >
              <KeyRound size={13} aria-hidden="true" />{dtCollabRemote("contacts.joinWithCode")}
            </button>
          </div>
        </div>
        <div className={cn(COLLAB_CARD, "flex flex-col gap-4 p-5")}>
          {teamPanel === "create" && (
            <form
              className="flex flex-col gap-3 rounded-xl bg-inset/80 p-4 ring-1 ring-inset ring-ink/[0.08]"
              onSubmit={e => {
                e.preventDefault();
                const clean = teamName.trim();
                if (!createKey.current || createKey.current.name !== clean) createKey.current = { name: clean, key: randomUuid() };
                void mutateTeam({ action: "create", account_id: overview.identity.account_id, name: clean, key: createKey.current.key });
              }}
            >
              <label htmlFor={teamCreateId} className="text-[13px] font-semibold text-ink">{dtCollabRemote("contacts.newTeam")}</label>
              <input
                id={teamCreateId}
                name="team_name"
                autoFocus
                placeholder={dtCollabRemote("contacts.teamNamePlaceholder")}
                className={COLLAB_INPUT}
                value={teamName}
                onChange={e => setTeamName(e.target.value)}
                maxLength={100}
                required
                disabled={busy}
              />
              <div className="flex justify-end gap-2">
                <button type="button" className={COLLAB_BUTTON} onClick={() => setTeamPanel(null)}>{dtCollabRemote("common.cancel")}</button>
                <button type="submit" disabled={busy || !teamName.trim()} className={`${COLLAB_BUTTON} ui-button-primary`}>{dtCollabRemote("contacts.createTeam")}</button>
              </div>
            </form>
          )}

          {teamPanel === "accept" && (
            <form
              className="flex flex-col gap-3 rounded-xl bg-inset/80 p-4 ring-1 ring-inset ring-ink/[0.08]"
              onSubmit={e => {
                e.preventDefault();
                void mutateTeam({ action: "accept", account_id: overview.identity.account_id, token: acceptToken.trim() });
              }}
            >
              <label htmlFor={teamAcceptId} className="text-[13px] font-semibold text-ink">{dtCollabRemote("contacts.joinByCodeLabel")}</label>
              <input
                id={teamAcceptId}
                name="accept_token"
                autoFocus
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                placeholder={dtCollabRemote("contacts.joinByCodePlaceholder")}
                className={`${COLLAB_INPUT} font-mono`}
                value={acceptToken}
                onChange={e => setAcceptToken(e.target.value)}
                maxLength={43}
                pattern="[A-Za-z0-9_-]{43}"
                required
                disabled={busy}
              />
              <div className="flex justify-end gap-2">
                <button type="button" className={COLLAB_BUTTON} onClick={() => setTeamPanel(null)}>{dtCollabRemote("common.cancel")}</button>
                <button type="submit" disabled={busy || !/^[A-Za-z0-9_-]{43}$/.test(acceptToken.trim())} className={`${COLLAB_BUTTON} ui-button-primary`}>{dtCollabRemote("contacts.joinTeam")}</button>
              </div>
            </form>
          )}

          {overview.teams.length > 0 ? (
            <div role="group" aria-label={dtCollabRemote("contacts.joinedTeamsAria")} className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {overview.teams.map(item => {
                const active = item.id === selectedTeamId;
                const count = overview.team_members[item.id]?.length;
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-team-item={item.id}
                    aria-pressed={active}
                    onClick={() => { setSelectedTeamId(item.id); setTeamPanel(null); }}
                    className={cn(
                      "flex cursor-pointer items-center gap-3 rounded-xl px-3.5 py-3 text-left transition-colors",
                      active
                        ? "bg-accent/12 ring-1 ring-inset ring-accent/35"
                        : "bg-inset/60 ring-1 ring-inset ring-ink/[0.07] hover:bg-ink/[0.05]",
                    )}
                  >
                    <CollabTeamBadge name={item.name} size={38} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] font-semibold text-ink">{item.name}</span>
                      <span className="mt-1 flex items-center gap-1.5">
                        <span className={cn("inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium ring-1 ring-inset", TEAM_ROLE_PILL[item.role])}>
                          {teamRoleLabel(item.role)}
                        </span>
                        {count ? <span className="text-[11px] text-ink-tertiary">{dtCollabRemote("contacts.memberCountShort", { count })}</span> : null}
                      </span>
                    </span>
                    {active && <Check size={15} aria-hidden="true" className="shrink-0 text-accent-text" />}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="rounded-xl bg-inset/50 px-4 py-6 text-center text-[13px] text-ink-tertiary">
              {dtCollabRemote("contacts.emptyTeams")}
            </div>
          )}

          {team && (
            <div className="flex flex-col divide-y divide-ink/[0.06] overflow-hidden rounded-xl bg-inset/45 ring-1 ring-inset ring-ink/[0.07]">
              <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                <div className="flex items-center gap-2">
                  <span className="text-[14px] font-semibold text-ink">{team.name}</span>
                  <span className="text-[12px] text-ink-tertiary">{dtCollabRemote("contacts.membersHeading", { count: members.length })}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  {team.role !== "member" && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => { setTeamName(team.name); setTeamPanel(c => c === "rename" ? null : "rename"); }}
                      className={`${COLLAB_BUTTON} h-7 px-2.5 text-[12px]`}
                    >
                      <Pencil size={11} aria-hidden="true" />{dtCollabRemote("contacts.rename")}
                    </button>
                  )}
                  {team.role !== "owner" && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        if (!window.confirm(dtCollabRemote("contacts.confirmLeaveTeam", { name: team.name }))) return;
                        void runAction(async () => {
                          await api(`/api/donebot/collab/teams/${team.id}/leave`, { method: "POST", body: "{}" });
                          await onReload();
                        });
                      }}
                      className={`${COLLAB_BUTTON} h-7 px-2.5 text-[12px] hover:text-danger`}
                    >
                      <LogOut size={11} aria-hidden="true" />{dtCollabRemote("contacts.leaveTeam")}
                    </button>
                  )}
                </div>
              </div>

              {teamPanel === "rename" && (
                <form
                  className="flex items-center gap-2 px-4 py-3"
                  onSubmit={e => {
                    e.preventDefault();
                    void mutateTeam({ action: "rename", account_id: overview.identity.account_id, team_id: team.id, name: teamName.trim() });
                  }}
                >
                  <input
                    aria-label={dtCollabRemote("contacts.newTeamNameAria")}
                    value={teamName}
                    onChange={e => setTeamName(e.target.value)}
                    maxLength={100}
                    required
                    className={cn(COLLAB_INPUT, "flex-1")}
                    disabled={busy}
                  />
                  <button type="submit" disabled={busy || !teamName.trim()} className={`${COLLAB_BUTTON} ui-button-primary text-[12px]`}>{dtCollabRemote("common.save")}</button>
                  <button type="button" onClick={() => setTeamPanel(null)} className="p-1 text-ink-tertiary hover:text-ink" aria-label={dtCollabRemote("common.cancel")}><X size={14} /></button>
                </form>
              )}

              <ul className="divide-y divide-ink/[0.05]">
                {members.map(member => {
                  const manageable = member.role !== "owner" && (team.role === "owner" || (team.role === "admin" && member.role === "member"));
                  const name = displayPersonName(member);
                  const sub = personSecondaryLabel(member);
                  return (
                    <li key={member.user_id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <CollabAvatar avatarUrl={member.avatar_url} remark={member.remark} nickname={member.nickname} email={member.email} size={30} />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="truncate text-[13px] font-medium text-ink">{name}</span>
                            <span className={cn("inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium ring-1 ring-inset", TEAM_ROLE_PILL[member.role])}>
                              {teamRoleLabel(member.role)}
                            </span>
                          </div>
                          {sub && <div className="truncate text-[11px] text-ink-tertiary">{sub}</div>}
                        </div>
                      </div>
                      {manageable && (
                        <div className="flex shrink-0 gap-1.5">
                          {team.role === "owner" && (
                            <button
                              type="button"
                              disabled={busy}
                              className={`${COLLAB_BUTTON} h-7 px-2.5 text-[11px]`}
                              onClick={() => void mutateTeam({
                                action: "member-role",
                                account_id: overview.identity.account_id,
                                team_id: team.id,
                                user_id: member.user_id,
                                role: member.role === "admin" ? "member" : "admin",
                              })}
                            >
                              {member.role === "admin" ? dtCollabRemote("contacts.setMember") : dtCollabRemote("contacts.setAdmin")}
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={busy}
                            className={`${COLLAB_BUTTON} h-7 px-2.5 text-[11px] hover:text-danger`}
                            onClick={() => {
                              if (!window.confirm(dtCollabRemote("contacts.confirmRemoveMember", { name }))) return;
                              void mutateTeam({ action: "remove-member", account_id: overview.identity.account_id, team_id: team.id, user_id: member.user_id });
                            }}
                          >
                            {dtCollabRemote("contacts.remove")}
                          </button>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>

              {team.role !== "member" && (
                <div className="flex flex-col gap-3 px-4 py-3.5">
                  <form
                    className="flex flex-col gap-2 sm:flex-row sm:items-end"
                    onSubmit={e => {
                      e.preventDefault();
                      void mutateTeam({
                        action: "invite",
                        account_id: overview.identity.account_id,
                        team_id: team.id,
                        email: inviteEmail.trim(),
                        role: team.role === "owner" ? inviteRole : "member",
                      });
                    }}
                  >
                    <div className="flex min-w-0 flex-1 flex-col gap-1">
                      <label htmlFor={teamInviteId} className="text-[12px] font-medium text-ink-secondary">{dtCollabRemote("contacts.inviteToTeamLabel", { team: team.name })}</label>
                      <input
                        id={teamInviteId}
                        type="email"
                        autoComplete="email"
                        autoCorrect="off"
                        autoCapitalize="none"
                        spellCheck={false}
                        required
                        maxLength={254}
                        placeholder={dtCollabRemote("contacts.emailPlaceholder")}
                        value={inviteEmail}
                        onChange={e => setInviteEmail(e.target.value)}
                        className={COLLAB_INPUT}
                        disabled={busy}
                      />
                    </div>
                    {team.role === "owner" && (
                      <CollabSelect
                        ariaLabel={dtCollabRemote("contacts.inviteRoleAria")}
                        value={inviteRole}
                        options={[
                          { value: "member", label: teamRoleLabel("member") },
                          { value: "admin", label: teamRoleLabel("admin") },
                        ]}
                        onChange={next => setInviteRole(next === "admin" ? "admin" : "member")}
                        className="sm:w-28"
                        menuMinWidth={112}
                        disabled={busy}
                      />
                    )}
                    <button type="submit" disabled={busy || !inviteEmail.trim()} className={`${COLLAB_BUTTON} ui-button-primary h-[38px] shrink-0 px-3.5`}>
                      {dtCollabRemote("contacts.sendInvite")}
                    </button>
                  </form>

                  {latestInvite && (
                    <div className="flex flex-col gap-2 rounded-xl bg-app/75 p-3 ring-1 ring-inset ring-ink/[0.07]">
                      <p className="text-[12px] text-ink-secondary">
                        {dtCollabRemote("contacts.inviteCodeHint", { email: latestInvite.email })}
                      </p>
                      <CommandLine command={latestInvite.token} copyLabel={dtCollabRemote("contacts.copyInviteCode")} />
                    </div>
                  )}

                  {teamInvitations.length > 0 && (
                    <div className="flex flex-col gap-1.5">
                      <div className="text-[11px] font-medium text-ink-tertiary">{dtCollabRemote("contacts.pendingInvites", { count: teamInvitations.length })}</div>
                      <ul className="divide-y divide-ink/[0.05] rounded-xl bg-app/65 ring-1 ring-inset ring-ink/[0.07]">
                        {teamInvitations.map(inv => (
                          <li key={inv.id} className="flex items-center justify-between gap-2 px-3 py-2 text-[12px]">
                            <span className="truncate text-ink-secondary">
                              <span className="font-medium text-ink">{inv.email}</span> · {teamRoleLabel(inv.role)}
                            </span>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void mutateTeam({ action: "revoke-invitation", account_id: overview.identity.account_id, team_id: team.id, invitation_id: inv.id })}
                              className="inline-flex items-center gap-1 text-[11px] text-ink-tertiary hover:text-danger"
                            >
                              <Trash2 size={11} aria-hidden="true" />{dtCollabRemote("contacts.revoke")}
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      <section className="flex flex-col gap-2.5">
        <h3 className="px-1 text-[13px] font-semibold text-ink">{dtCollabRemote("contacts.myFriendsHeading", { count: overview.friends.friends.length })}</h3>
        <div className={cn(COLLAB_CARD, "overflow-hidden divide-y divide-ink/[0.06]")}>
          <form onSubmit={sendFriend} className="flex flex-col gap-2.5 p-5">
            <label htmlFor={friendInputId} className="flex items-center gap-1.5 text-[12px] font-medium text-ink-secondary">
              <UserPlus size={13} aria-hidden="true" />{dtCollabRemote("contacts.addFriend")}
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                ref={friendInputRef}
                id={friendInputId}
                type="email"
                autoComplete="email"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                required
                maxLength={254}
                placeholder={dtCollabRemote("contacts.emailPlaceholder")}
                value={friendEmail}
                onChange={e => setFriendEmail(e.target.value)}
                className={cn(COLLAB_INPUT, "flex-1")}
                disabled={busy}
              />
              <input
                type="text"
                maxLength={200}
                placeholder={dtCollabRemote("contacts.notePlaceholder")}
                aria-label={dtCollabRemote("contacts.noteAria")}
                value={friendNote}
                onChange={e => setFriendNote(e.target.value)}
                className={cn(COLLAB_INPUT, "sm:w-44")}
                disabled={busy}
              />
              <button type="submit" disabled={busy || !friendEmail.trim()} className={`${COLLAB_BUTTON} ui-button-primary shrink-0 px-4`}>
                {dtCollabRemote("contacts.sendRequest")}
              </button>
            </div>
          </form>

          {overview.friends.friends.length > 0 ? (
            <ul className="divide-y divide-ink/[0.06]">
              {overview.friends.friends.map(friend => {
                const name = displayPersonName(friend);
                const sub = personSecondaryLabel(friend);
                return (
                  <li key={friend.user_id} className="flex items-center justify-between gap-3 px-5 py-3.5">
                    <div className="flex min-w-0 items-center gap-3">
                      <CollabAvatar avatarUrl={friend.avatar_url} remark={friend.remark} nickname={friend.nickname} email={friend.email} size={36} />
                      <div className="min-w-0">
                        <div className="truncate text-[14px] font-medium text-ink">{name}</div>
                        <div className="truncate text-[12px] text-ink-tertiary">{sub || dtCollabShell("collab.source.friend")}</div>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        if (!window.confirm(dtCollabRemote("contacts.confirmRemoveFriend", { name }))) return;
                        void runAction(async () => {
                          await api(`/api/donebot/collab/friends/${friend.user_id}`, { method: "DELETE" });
                          await onReload();
                        });
                      }}
                      className={`${COLLAB_BUTTON} text-[12px] hover:text-danger`}
                    >
                      {dtCollabRemote("contacts.removeFriend")}
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="px-5 py-6 text-center text-[13px] text-ink-tertiary">
              {dtCollabRemote("contacts.emptyFriends")}
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
