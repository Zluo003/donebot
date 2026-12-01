import { useCallback, useEffect, useId, useRef, useState } from "react";
import {
  CheckCircle2,
  Download,
  ExternalLink,
  FolderOpen,
  Loader2,
  LogIn,
  MessageSquare,
  Plus,
  RefreshCw,
  ShieldAlert,
  X,
} from "lucide-react";
import type {
  ExternalCodingAgentId,
  ExternalCodingAgentStatus,
} from "../../shared/coding-agents";
import { api, openBot, useStore, type Bot } from "@/state/store";
import { useShowThreads } from "@/lib/thread-preferences";
import { cn } from "@/lib/cn";
import { CodingAgentAvatar } from "./CodingAgentAvatar";
import { dtCollabShell } from "./i18n/collab-shell";
import "./coding-agents.css";

interface AuthFlowView {
  agentId: ExternalCodingAgentId;
  flowId: string | null;
  authorizationUrl: string | null;
  userCode?: string;
  message?: string;
}

function sourceLabel(source: ExternalCodingAgentStatus["source"]): string {
  if (source === "desktop") return dtCollabShell("codingAgents.source.desktop");
  if (source === "managed") return dtCollabShell("codingAgents.source.managed");
  if (source === "cli") return dtCollabShell("codingAgents.source.cli");
  return dtCollabShell("codingAgents.source.none");
}

function isOutsideRect(event: PointerEvent, dialog: HTMLDialogElement): boolean {
  const rect = dialog.getBoundingClientRect();
  return (
    event.clientX < rect.left ||
    event.clientX > rect.right ||
    event.clientY < rect.top ||
    event.clientY > rect.bottom
  );
}

export function CodingAgentsDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { state, dispatch } = useStore();
  const showThreads = useShowThreads();
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const [agents, setAgents] = useState<ExternalCodingAgentStatus[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [busyAgentId, setBusyAgentId] = useState<ExternalCodingAgentId | null>(null);
  const [expandedAddId, setExpandedAddId] = useState<ExternalCodingAgentId | null>(null);
  const [customName, setCustomName] = useState("");
  const [customCwd, setCustomCwd] = useState("");
  const [authFlow, setAuthFlow] = useState<AuthFlowView | null>(null);
  const [callbackUrl, setCallbackUrl] = useState("");
  const [completingAuth, setCompletingAuth] = useState(false);

  const loadAgents = useCallback(async (fresh = false) => {
    setError("");
    if (fresh) setRefreshing(true);
    else setLoading(true);
    try {
      const data = await api<{ agents: ExternalCodingAgentStatus[] }>(
        `/api/donebot/coding-agents${fresh ? "?fresh=1" : ""}`,
      );
      setAgents(Array.isArray(data.agents) ? data.agents : []);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : dtCollabShell("codingAgents.err.detect"));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      if (!dialog.open && typeof dialog.showModal === "function") {
        dialog.showModal();
      }
      void loadAgents(false);
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open, loadAgents]);

  // Fallback for browsers without native <dialog closedby="any"> support (e.g. Safari).
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || "closedBy" in HTMLDialogElement.prototype) return;
    let pressedOutside = false;
    const onPointerDown = (event: PointerEvent) => {
      pressedOutside = isOutsideRect(event, dialog);
    };
    const onPointerUp = (event: PointerEvent) => {
      if (pressedOutside && isOutsideRect(event, dialog) && dialog.open) {
        dialog.close();
      }
      pressedOutside = false;
    };
    dialog.addEventListener("pointerdown", onPointerDown);
    dialog.addEventListener("pointerup", onPointerUp);
    return () => {
      dialog.removeEventListener("pointerdown", onPointerDown);
      dialog.removeEventListener("pointerup", onPointerUp);
    };
  }, []);

  useEffect(() => {
    if (!authFlow?.flowId) return;
    let cancelled = false;
    const timer = window.setInterval(() => {
      void api<{ auth: { phase: string; message?: string } }>(
        `/api/donebot/coding-agents/${authFlow.agentId}/auth/status?flowId=${encodeURIComponent(authFlow.flowId!)}`,
      )
        .then((res) => {
          if (cancelled) return;
          const phase = res.auth?.phase;
          if (phase === "succeeded") {
            setAuthFlow(null);
            void loadAgents(true);
          } else if (phase === "failed" || phase === "expired" || phase === "cancelled") {
            setError(res.auth?.message || dtCollabShell("codingAgents.err.authIncomplete"));
            setAuthFlow(null);
          }
        })
        .catch(() => { /* keep polling until completed or dismissed */ });
    }, 2_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [authFlow, loadAgents]);

  const handleClose = () => {
    const dialog = dialogRef.current;
    if (dialog) dialog.returnValue = "";
    setAuthFlow(null);
    setExpandedAddId(null);
    onCloseRef.current();
  };

  const closeDialog = () => {
    const dialog = dialogRef.current;
    if (dialog?.open) dialog.close();
    else handleClose();
  };

  const openExistingBot = (botId: string) => {
    const found = state.bots.find((b) => b.id === botId);
    if (found) openBot(dispatch, found, showThreads);
    closeDialog();
  };

  const createCodingAgentBot = async (
    agent: ExternalCodingAgentStatus,
    opts?: { name?: string; cwd?: string },
  ) => {
    setError("");
    setBusyAgentId(agent.id);
    try {
      const payload: Record<string, unknown> = {};
      if (opts?.name?.trim()) payload.name = opts.name.trim();
      if (opts?.cwd?.trim()) payload.cwd = opts.cwd.trim();
      const res = await api<{ bot: Bot }>(`/api/donebot/coding-agents/${agent.id}/bot`, {
        method: "POST",
        body: JSON.stringify(payload),
      });
      if (res.bot) {
        dispatch({ type: "botAdded", bot: res.bot });
        openBot(dispatch, res.bot, showThreads);
      }
      setExpandedAddId(null);
      setCustomName("");
      setCustomCwd("");
      closeDialog();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : dtCollabShell("codingAgents.err.create", { name: agent.displayName }));
    } finally {
      setBusyAgentId(null);
    }
  };

  const installManagedRuntime = async (agent: ExternalCodingAgentStatus) => {
    setError("");
    setBusyAgentId(agent.id);
    try {
      const res = await api<{ agent: ExternalCodingAgentStatus }>(
        `/api/donebot/coding-agents/${agent.id}/install`,
        { method: "POST" },
      );
      if (res.agent) {
        setAgents((prev) => prev.map((item) => (item.id === agent.id ? res.agent : item)));
      } else {
        await loadAgents(true);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : dtCollabShell("codingAgents.err.install", { name: agent.displayName }));
    } finally {
      setBusyAgentId(null);
    }
  };

  const startInAppAuth = async (agent: ExternalCodingAgentStatus) => {
    setError("");
    setBusyAgentId(agent.id);
    try {
      const res = await api<{
        auth: { phase: string; flowId: string | null; authorizationUrl: string | null; userCode?: string };
      }>(`/api/donebot/coding-agents/${agent.id}/auth/start`, { method: "POST" });
      if (res.auth.phase === "succeeded") {
        await loadAgents(true);
        return;
      }
      setAuthFlow({
        agentId: agent.id,
        flowId: res.auth.flowId,
        authorizationUrl: res.auth.authorizationUrl,
        userCode: res.auth.userCode,
      });
      setCallbackUrl("");
      if (res.auth.authorizationUrl && typeof window !== "undefined") {
        if (window.ogb?.openExternal) {
          await window.ogb.openExternal(res.auth.authorizationUrl).catch(() => {});
        } else {
          window.open(res.auth.authorizationUrl, "_blank", "noopener,noreferrer");
        }
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : dtCollabShell("codingAgents.err.startAuth", { name: agent.displayName }));
    } finally {
      setBusyAgentId(null);
    }
  };

  const submitManualCallback = async () => {
    if (!authFlow?.flowId || !callbackUrl.trim()) return;
    setError("");
    setCompletingAuth(true);
    try {
      const res = await api<{ agent: ExternalCodingAgentStatus }>(
        `/api/donebot/coding-agents/${authFlow.agentId}/auth/complete`,
        {
          method: "POST",
          body: JSON.stringify({ flowId: authFlow.flowId, callbackUrl: callbackUrl.trim() }),
        },
      );
      setAuthFlow(null);
      setCallbackUrl("");
      if (res.agent) {
        setAgents((prev) => prev.map((item) => (item.id === authFlow.agentId ? res.agent : item)));
      } else {
        await loadAgents(true);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : dtCollabShell("codingAgents.err.callback"));
    } finally {
      setCompletingAuth(false);
    }
  };

  const refreshSingleAgent = async (agent: ExternalCodingAgentStatus) => {
    setError("");
    setBusyAgentId(agent.id);
    try {
      const res = await api<{ agent: ExternalCodingAgentStatus }>(
        `/api/donebot/coding-agents/${agent.id}/refresh`,
        { method: "POST" },
      );
      if (res.agent) {
        setAgents((prev) => prev.map((item) => (item.id === agent.id ? res.agent : item)));
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : dtCollabShell("codingAgents.err.refresh", { name: agent.displayName }));
    } finally {
      setBusyAgentId(null);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: "any" } as Record<string, string>)}
      aria-labelledby={titleId}
      onClose={handleClose}
      className="donebot-coding-agents-dialog"
    >
      <div className="flex max-h-[min(86vh,760px)] flex-col overflow-hidden rounded-2xl border border-hairline/60 bg-panel shadow-2xl">
        <header className="flex items-start justify-between gap-3 border-b border-hairline/40 px-5 py-4">
          <div className="min-w-0">
            <h2 id={titleId} className="text-[16px] font-semibold tracking-tight text-ink">
              {dtCollabShell("shell.connectCodingAgent")}
            </h2>
            <p className="mt-1 text-[13px] leading-relaxed text-ink-secondary">
              {dtCollabShell("codingAgents.subtitle")}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => void loadAgents(true)}
              disabled={refreshing || loading}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-hairline/50 bg-raised/70 px-2.5 text-[12px] font-medium text-ink hover:bg-raised disabled:opacity-50"
            >
              <RefreshCw size={13} className={cn(refreshing && "animate-spin")} aria-hidden="true" />
              {dtCollabShell("codingAgents.redetect")}
            </button>
            <button
              type="button"
              onClick={closeDialog}
              aria-label={dtCollabShell("codingAgents.closeDialog")}
              className="flex size-8 items-center justify-center rounded-lg text-ink-secondary hover:bg-raised hover:text-ink"
            >
              <X size={16} aria-hidden="true" />
            </button>
          </div>
        </header>

        <div className="flex items-center gap-2 border-b border-hairline/30 bg-inset/60 px-5 py-2.5 text-[12px] text-ink-secondary">
          <ShieldAlert size={14} className="shrink-0 text-warning" aria-hidden="true" />
          <span>{dtCollabShell("codingAgents.localOnlyNotice")}</span>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {error && (
            <div
              role="alert"
              className="mb-3 rounded-xl border border-danger/30 bg-danger/10 px-3.5 py-2.5 text-[13px] text-danger"
            >
              {error}
            </div>
          )}

          {authFlow && (
            <div className="mb-3 rounded-xl border border-accent/30 bg-accent/10 px-3.5 py-3 text-[13px] text-ink">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-medium">
                  <Loader2 size={14} className="animate-spin text-accent" aria-hidden="true" />
                  <span>{dtCollabShell("codingAgents.auth.waiting")}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setAuthFlow(null)}
                  className="text-[12px] text-ink-secondary hover:text-ink"
                >
                  {dtCollabShell("codingAgents.auth.cancel")}
                </button>
              </div>
              {authFlow.userCode && (
                <div className="mt-2 flex items-center gap-2 text-[12px] text-ink-secondary">
                  <span>{dtCollabShell("codingAgents.auth.codeLabel")}</span>
                  <code className="rounded bg-inset px-2 py-0.5 font-mono text-[13px] font-semibold text-ink">
                    {authFlow.userCode}
                  </code>
                </div>
              )}
              {authFlow.authorizationUrl && (
                <button
                  type="button"
                  onClick={() => {
                    if (window.ogb?.openExternal) void window.ogb.openExternal(authFlow.authorizationUrl!);
                    else window.open(authFlow.authorizationUrl!, "_blank", "noopener,noreferrer");
                  }}
                  className="mt-2 inline-flex items-center gap-1 text-[12px] font-medium text-accent hover:underline"
                >
                  {dtCollabShell("codingAgents.auth.openPage")}
                  <ExternalLink size={12} aria-hidden="true" />
                </button>
              )}
              {authFlow.flowId && (
                <div className="mt-2.5 flex items-center gap-2">
                  <input
                    type="text"
                    value={callbackUrl}
                    onChange={(event) => setCallbackUrl(event.target.value)}
                    placeholder={dtCollabShell("codingAgents.auth.callbackPlaceholder")}
                    className="h-7 min-w-0 flex-1 rounded-lg border border-hairline/50 bg-panel px-2.5 text-[12px] text-ink focus:border-accent focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={completingAuth || !callbackUrl.trim()}
                    onClick={() => void submitManualCallback()}
                    className="h-7 shrink-0 rounded-lg bg-accent px-2.5 text-[12px] font-medium text-white hover:brightness-110 disabled:opacity-40"
                  >
                    {completingAuth ? dtCollabShell("codingAgents.auth.verifying") : dtCollabShell("codingAgents.auth.complete")}
                  </button>
                </div>
              )}
            </div>
          )}

          {loading && agents.length === 0 ? (
            <div className="flex items-center justify-center gap-2 py-12 text-[13px] text-ink-secondary">
              <Loader2 size={16} className="animate-spin" aria-hidden="true" />
              {dtCollabShell("codingAgents.loading")}
            </div>
          ) : (
            <ul className="flex flex-col gap-3">
              {agents.map((agent) => {
                const busy = busyAgentId === agent.id;
                const ready = agent.installed && agent.authenticated;
                const alreadyAdded = agent.bots.length > 0;
                const expanded = !alreadyAdded && expandedAddId === agent.id;
                return (
                  <li
                    key={agent.id}
                    data-coding-agent-card={agent.id}
                    className="rounded-2xl border border-hairline/45 bg-card p-3.5 transition-colors hover:border-hairline/80"
                  >
                    <div className="flex items-start gap-3.5">
                      <CodingAgentAvatar agentId={agent.id} size={44} label={agent.displayName} />

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[15px] font-semibold text-ink">{agent.displayName}</span>
                          <span className="rounded-md bg-inset px-1.5 py-0.5 text-[11px] font-medium text-ink-secondary">
                            {agent.vendor}
                          </span>
                          {ready ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-success/15 px-2 py-0.5 text-[11px] font-medium text-success">
                              <CheckCircle2 size={11} aria-hidden="true" />
                              {dtCollabShell("codingAgents.status.ready", { source: sourceLabel(agent.source) })}
                            </span>
                          ) : agent.installed ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-warning/15 px-2 py-0.5 text-[11px] font-medium text-warning">
                              {!agent.version && agent.reason
                                ? dtCollabShell("codingAgents.status.launchError", { source: sourceLabel(agent.source) })
                                : dtCollabShell("codingAgents.status.signInNeeded", { source: sourceLabel(agent.source) })}
                            </span>
                          ) : agent.desktopAppDetected ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-raised px-2 py-0.5 text-[11px] font-medium text-ink-secondary">
                              {dtCollabShell("codingAgents.status.desktopNeedsInit")}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full bg-raised px-2 py-0.5 text-[11px] font-medium text-ink-tertiary">
                              {dtCollabShell("codingAgents.status.notDetected")}
                            </span>
                          )}
                          {agent.version && (
                            <span className="text-[11px] text-ink-tertiary">v{agent.version}</span>
                          )}
                        </div>

                        <p className="mt-1 text-[13px] leading-relaxed text-ink-secondary">
                          {agent.tagline}
                        </p>

                        {agent.account && (
                          <div className="mt-1 text-[12px] text-ink-tertiary">
                            {dtCollabShell("codingAgents.account", { account: agent.account })}
                          </div>
                        )}

                        {!ready && (
                          <div className="mt-1.5 text-[12px] leading-relaxed text-ink-tertiary">
                            {agent.reason || agent.loginGuide}
                          </div>
                        )}

                        {agent.bots.length > 1 && (
                          <div className="mt-2 flex flex-wrap items-center gap-1.5">
                            {agent.bots.map((bot) => (
                              <button
                                key={bot.id}
                                type="button"
                                onClick={() => openExistingBot(bot.id)}
                                className="inline-flex items-center gap-1 rounded-lg border border-hairline/40 bg-inset/80 px-2 py-1 text-[12px] font-medium text-ink hover:bg-raised"
                              >
                                <MessageSquare size={11} className="text-accent" aria-hidden="true" />
                                <span>{dtCollabShell("codingAgents.openBot", { name: bot.name })}</span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="flex shrink-0 flex-col items-end gap-1.5">
                        {!agent.installed && agent.supportsManagedInstall ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void installManagedRuntime(agent)}
                            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-accent px-3 text-[13px] font-medium text-white hover:brightness-110 disabled:opacity-50"
                          >
                            {busy ? <Loader2 size={13} className="animate-spin" /> : <Download size={13} />}
                            {dtCollabShell("codingAgents.install")}
                          </button>
                        ) : agent.installed && !agent.authenticated && agent.supportsInAppAuth ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void startInAppAuth(agent)}
                            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-accent px-3 text-[13px] font-medium text-white hover:brightness-110 disabled:opacity-50"
                          >
                            {busy ? <Loader2 size={13} className="animate-spin" /> : <LogIn size={13} />}
                            {dtCollabShell("codingAgents.signIn")}
                          </button>
                        ) : alreadyAdded ? (
                          <button
                            type="button"
                            onClick={() => openExistingBot(agent.bots[0]!.id)}
                            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-hairline/50 bg-raised/80 px-3 text-[13px] font-medium text-ink hover:bg-raised"
                          >
                            <MessageSquare size={13} className="text-accent" aria-hidden="true" />
                            {dtCollabShell("codingAgents.openChat")}
                          </button>
                        ) : ready ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void createCodingAgentBot(agent)}
                            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-accent px-3 text-[13px] font-medium text-white hover:brightness-110 disabled:opacity-50"
                          >
                            {busy ? <Loader2 size={13} className="animate-spin" /> : <Plus size={13} />}
                            {dtCollabShell("codingAgents.addAsBot")}
                          </button>
                        ) : (
                          <a
                            href={agent.docsUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-hairline/50 bg-raised/70 px-2.5 text-[12px] font-medium text-ink hover:bg-raised"
                          >
                            {dtCollabShell("codingAgents.installGuide")}
                            <ExternalLink size={12} aria-hidden="true" />
                          </a>
                        )}

                        <div className="flex items-center gap-1">
                          {alreadyAdded && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[12px] text-ink-tertiary">
                              <CheckCircle2 size={11} className="text-success" aria-hidden="true" />
                              {dtCollabShell("codingAgents.added")}
                            </span>
                          )}
                          {ready && !alreadyAdded && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => {
                                if (expanded) {
                                  setExpandedAddId(null);
                                } else {
                                  setExpandedAddId(agent.id);
                                  setCustomName(agent.name);
                                  setCustomCwd("");
                                }
                              }}
                              className="rounded-md px-2 py-1 text-[12px] text-ink-secondary hover:bg-raised hover:text-ink"
                            >
                              {expanded ? dtCollabShell("codingAgents.hideConfig") : dtCollabShell("codingAgents.bindFolder")}
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void refreshSingleAgent(agent)}
                            title={dtCollabShell("codingAgents.recheckStatus")}
                            className="rounded-md p-1 text-ink-tertiary hover:bg-raised hover:text-ink disabled:opacity-40"
                          >
                            <RefreshCw size={12} className={cn(busy && "animate-spin")} aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    </div>

                    {expanded && ready && (
                      <div className="mt-3 flex flex-col gap-2 rounded-xl border border-hairline/40 bg-inset/60 p-3">
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          <label className="flex flex-col gap-1 text-[12px] text-ink-secondary">
                            <span>{dtCollabShell("codingAgents.botNameLabel")}</span>
                            <input
                              type="text"
                              value={customName}
                              maxLength={80}
                              onChange={(event) => setCustomName(event.target.value)}
                              placeholder={agent.name}
                              className="h-8 rounded-lg border border-hairline/50 bg-panel px-2.5 text-[13px] text-ink focus:border-accent focus:outline-none"
                            />
                          </label>
                          <label className="flex flex-col gap-1 text-[12px] text-ink-secondary">
                            <span className="inline-flex items-center gap-1">
                              <FolderOpen size={11} aria-hidden="true" />
                              {dtCollabShell("codingAgents.repoDirLabel")}
                            </span>
                            <input
                              type="text"
                              value={customCwd}
                              onChange={(event) => setCustomCwd(event.target.value)}
                              placeholder={dtCollabShell("codingAgents.repoDirPlaceholder")}
                              className="h-8 rounded-lg border border-hairline/50 bg-panel px-2.5 text-[13px] text-ink focus:border-accent focus:outline-none"
                            />
                          </label>
                        </div>
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setExpandedAddId(null)}
                            className="h-7 rounded-lg px-2.5 text-[12px] text-ink-secondary hover:bg-raised hover:text-ink"
                          >
                            {dtCollabShell("codingAgents.cancel")}
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void createCodingAgentBot(agent, { name: customName, cwd: customCwd })}
                            className="inline-flex h-7 items-center gap-1 rounded-lg bg-accent px-3 text-[12px] font-medium text-white hover:brightness-110 disabled:opacity-50"
                          >
                            {busy && <Loader2 size={12} className="animate-spin" />}
                            {dtCollabShell("codingAgents.createAndOpen")}
                          </button>
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </dialog>
  );
}
