import { useEffect, useRef, useState, type ReactNode } from "react";
import { Coins, Loader2, LogOut, Pencil } from "lucide-react";
import { doneBotMediaConcurrency, type DoneBotAccountState } from "../../shared/donebot";
import { api } from "@/state/api";
import { useStore } from "@/state/store";
import { Card } from "@/components/SettingsPrimitives";
import { WindowFrameBar } from "@/components/WindowFrameBar";
import { WindowCaptionButtons } from "@/components/WindowCaptionButtons";
import { useDesktopCapabilities } from "@/components/DesktopCapabilities";
import { DoneBotSignIn } from "./SignIn";
import { formatRmbBalance, formatRmbBalanceFull } from "./currency";
import { isDoneBotCloudBrowser } from "./services";
import { DoneBotMediaSettingsPanel } from "./MediaSettings";
import { CollabAvatar, CollabProfileDialog } from "./CollabAvatar";
import { isCollabEligible, isHumanTeamCollabVisible, refreshCollabOverview } from "./collab-store";
import { dtSettings } from "./i18n/settings";

const buttonClass = "ui-button inline-flex items-center justify-center gap-2 disabled:cursor-not-allowed disabled:opacity-50";
const errorText = (error: unknown) => error instanceof Error ? error.message : dtSettings("account.requestFailed");
const post = <T,>(path: string, body: Record<string, unknown>) => api<T>(`/api/donebot/${path}`, { method: "POST", body: JSON.stringify(body) });

export function DoneBotAccountGate({ children }: { children: ReactNode }) {
  const { state } = useStore();
  const { capabilities } = useDesktopCapabilities();
  const enabled = state.config?.donebot?.enabled === true;
  if (!state.config) return <main className="flex h-full items-center justify-center bg-app text-ink-secondary"><Loader2 size={20} className="animate-spin" aria-label={dtSettings("account.loadingAria")} /></main>;
  if (!enabled || state.config?.team || state.config?.donebot?.authenticated) return children;
  return <div className="flex h-full flex-col bg-app"><WindowFrameBar /><main className="min-h-0 flex-1 overflow-auto"><DoneBotSignIn /></main><WindowCaptionButtons visible={capabilities.windowChrome === "win-caption" && Boolean(window.ogb?.windowControls)} /></div>;
}

export function DoneBotAccountCard({ onPurchase }: { onPurchase?: () => void } = {}) {
  const { state, dispatch } = useStore();
  const team = state.config?.team;
  const [balance, setBalance] = useState<number | null>(null);
  const [concurrency, setConcurrency] = useState<number | null>(null);
  const [profile, setProfile] = useState<{ nickname: string; avatar_url: string }>({
    nickname: state.config?.profile?.name ?? "",
    avatar_url: state.config?.profile?.avatarUrl ?? "",
  });
  const [profileDialogOpen, setProfileDialogOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const epoch = useRef(0);
  const email = state.config?.donebot?.user?.email || state.config?.profile?.email;
  const canEditProfile = isCollabEligible(state.config);
  const refresh = async () => {
    const generation = ++epoch.current;
    setBusy(true); setError(""); setBalance(null); setConcurrency(null);
    try {
      const [account, remoteProfile] = await Promise.all([
        api<{ balance_cents?: number | string; concurrency?: number }>("/api/donebot/account"),
        canEditProfile
          ? api<{ email?: string; nickname?: string; avatar_url?: string; local_avatar_url?: string }>("/api/donebot/collab/profile").catch(() => null)
          : Promise.resolve(null),
      ]);
      if (generation !== epoch.current) return;
      const cents = account.balance_cents === undefined ? NaN : Number(account.balance_cents);
      setBalance(Number.isFinite(cents) ? cents / 100 : null);
      setConcurrency(typeof account.concurrency === "number" && doneBotMediaConcurrency(account.concurrency) !== null ? account.concurrency : null);
      if (remoteProfile) {
        const nextNickname = remoteProfile.nickname?.trim() || state.config?.profile?.name || "";
        const nextAvatar = remoteProfile.avatar_url?.trim() || state.config?.profile?.avatarUrl || "";
        setProfile({ nickname: nextNickname, avatar_url: nextAvatar });
        const nextLocalAvatar = remoteProfile.local_avatar_url !== undefined
          ? (remoteProfile.local_avatar_url || undefined)
          : (nextAvatar || undefined);
        const nextEmail = remoteProfile.email?.trim() || email || state.config?.profile?.email || "";
        if (
          state.config
          && (
            nextNickname !== (state.config.profile?.name ?? "")
            || nextLocalAvatar !== state.config.profile?.avatarUrl
            || nextEmail !== (state.config.profile?.email ?? "")
          )
        ) {
          dispatch({
            type: "configStatus",
            config: {
              ...state.config,
              profile: {
                ...state.config.profile,
                name: nextNickname,
                email: nextEmail,
                avatarUrl: nextLocalAvatar,
              },
            },
          });
        }
      }
    } catch (error) { if (generation === epoch.current) setError(errorText(error)); }
    finally { if (generation === epoch.current) setBusy(false); }
  };
  useEffect(() => { if (team) return; void refresh(); return () => { epoch.current++; }; }, [team, email, state.config?.donebot?.user?.id]);
  if (team) {
    return <Card title={dtSettings("account.team.title")} subtitle={dtSettings("account.team.subtitle")}>
      <p className="text-[14px] text-ink">{dtSettings("account.team.currentTeam", { name: team.name })}</p>
      {email && <p className="mt-2 text-[13px] text-ink-secondary">{dtSettings("account.team.currentMember", { email })}</p>}
      <p className="mt-3 text-[13px] text-ink-secondary">{dtSettings("account.team.billingNote")}</p>
    </Card>;
  }
  const logout = async () => {
    ++epoch.current; setBusy(true); setError("");
    try {
      const account = await post<DoneBotAccountState>("logout", {});
      if (state.config) dispatch({ type: "configStatus", config: { ...state.config, donebot: account } });
    } catch (error) { setError(errorText(error)); setBusy(false); }
  };
  return <>
    <Card title={dtSettings("account.title")} subtitle={dtSettings("account.subtitle")}>
      <div className="flex flex-wrap items-center justify-between gap-3 text-[14px] text-ink">
        <div className="flex min-w-0 items-center gap-3">
          <CollabAvatar
            avatarUrl={profile.avatar_url || state.config?.profile?.avatarUrl}
            nickname={profile.nickname || state.config?.profile?.name}
            email={email}
            size={40}
          />
          <div className="min-w-0">
            <div className="truncate font-medium text-ink">
              {profile.nickname || state.config?.profile?.name || email || dtSettings("account.signedIn")}
            </div>
            {(profile.nickname || state.config?.profile?.name) && email && (
              <div className="truncate text-[12px] text-ink-secondary">{email}</div>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canEditProfile && (
            <button type="button" disabled={busy} onClick={() => setProfileDialogOpen(true)} className={buttonClass}>
              <Pencil size={13} aria-hidden="true" />{dtSettings("account.editProfile")}
            </button>
          )}
          {!isDoneBotCloudBrowser() && <button type="button" disabled={busy} onClick={() => void logout()} className={buttonClass}><LogOut size={14} aria-hidden="true" />{dtSettings("account.signOut")}</button>}
        </div>
      </div>
      {(balance !== null || onPurchase) && (
        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-inset/75 px-3.5 py-2.5 ring-1 ring-inset ring-ink/[0.06]">
          <div className="min-w-0">
            <div className="text-[12px] text-ink-secondary">{dtSettings("account.balanceLabel")}</div>
            <div
              data-account-balance=""
              title={balance !== null ? formatRmbBalanceFull(balance) : undefined}
              className="mt-0.5 text-[20px] font-semibold leading-tight tabular-nums text-ink"
            >
              {balance !== null ? formatRmbBalance(balance) : "—"}
            </div>
          </div>
          {onPurchase && (
            <button
              type="button"
              data-account-purchase=""
              onClick={onPurchase}
              className={`${buttonClass} ui-button-primary`}
            >
              <Coins size={14} aria-hidden="true" />{dtSettings("account.buyCredits")}
            </button>
          )}
        </div>
      )}
      <p className="mt-3 text-[13px] text-ink-secondary">
        {concurrency === null
          ? dtSettings("account.concurrencyPending")
          : dtSettings("account.concurrencyInfo", { count: doneBotMediaConcurrency(concurrency) ?? concurrency })}
      </p>
      {!state.config?.donebot?.persistent && <p className="mt-3 text-[13px] text-ink-secondary">{dtSettings("account.nonPersistent")}</p>}
      {error && <p role="alert" className="mt-3 text-[13px] text-danger">{error}</p>}
    </Card>
    {canEditProfile && (
      <CollabProfileDialog
        open={profileDialogOpen}
        onClose={() => setProfileDialogOpen(false)}
        email={email ?? ""}
        initialNickname={profile.nickname || state.config?.profile?.name || ""}
        initialAvatarUrl={profile.avatar_url || state.config?.profile?.avatarUrl || ""}
        onSaved={async next => {
          setProfile(next);
          if (isHumanTeamCollabVisible(state.config)) {
            await refreshCollabOverview({ silent: true });
          }
        }}
      />
    )}
  </>;
}

export function DoneBotAccountSettings() {
  const { state } = useStore();
  return <div data-donebot-account className="flex flex-col gap-4">
    <DoneBotAccountCard />
    {!state.config?.team && <DoneBotMediaSettingsPanel key={state.config?.donebot?.user?.id} />}
  </div>;
}
