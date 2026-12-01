import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Box,
  CheckCircle2,
  Download,
  ExternalLink,
  KeyRound,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Terminal,
} from "lucide-react";
import type {
  BlenderInstallAddonResponse,
  CreativeLocalSlug,
  LocalCreativeDetectResponse,
  McpOAuthProviderSlug,
} from "../../shared/donebot-mcp-market";
import { openExternalLink } from "@/lib/app-links";
import { dtMcpMarketWidgets } from "./i18n/mcp-market-widgets";
import { mcpMarketApi } from "./mcp-market-api";

const EPHEMERAL_PREFIX = "dmcp_tok_";

function isEphemeral(val: string | undefined): boolean {
  return Boolean(val && val.trim().startsWith(EPHEMERAL_PREFIX));
}

export function McpOAuthPkceWidget({
  slug,
  label,
  mcpUrl,
  hasSavedAuth,
  currentValue,
  onAuthorized,
}: {
  slug: McpOAuthProviderSlug;
  label: string;
  mcpUrl: string;
  hasSavedAuth: boolean;
  currentValue: string;
  onAuthorized: (tokenRef: string) => void;
}) {
  const [starting, setStarting] = useState(false);
  const [sessionId, setSessionId] = useState("");
  const [authUrl, setAuthUrl] = useState("");
  const [status, setStatus] = useState<"idle" | "waiting" | "confirmed" | "expired" | "error">("idle");
  const [note, setNote] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [manualUrl, setManualUrl] = useState("");
  const [exchanging, setExchanging] = useState(false);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopPolling = useCallback(() => {
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
  }, []);

  useEffect(() => () => stopPolling(), [stopPolling]);

  const handleStart = useCallback(async () => {
    stopPolling();
    setStarting(true);
    setErrorMsg("");
    setNote("");
    try {
      const started = await mcpMarketApi.startMcpOAuth({
        slug,
        ...(mcpUrl.trim() ? { mcpUrl: mcpUrl.trim() } : {}),
      });
      setSessionId(started.sessionId);
      setAuthUrl(started.authUrl);
      setStatus("waiting");
      void openExternalLink(started.authUrl);
    } catch (cause) {
      setStatus("error");
      setErrorMsg(
        cause instanceof Error ? cause.message : dtMcpMarketWidgets("oauth.startError", { label }),
      );
    } finally {
      setStarting(false);
    }
  }, [slug, label, mcpUrl, stopPolling]);

  useEffect(() => {
    if (status !== "waiting" || !sessionId) return;
    let alive = true;
    const pollOnce = async () => {
      try {
        const res = await mcpMarketApi.pollMcpOAuthStatus(sessionId);
        if (!alive) return;
        if (res.status === "confirmed" && res.tokenRef) {
          stopPolling();
          setStatus("confirmed");
          setNote(
            dtMcpMarketWidgets(res.hasRefreshToken ? "oauth.confirmedWithRefresh" : "oauth.confirmed", {
              label,
            }),
          );
          onAuthorized(res.tokenRef);
        } else if (res.status === "expired") {
          stopPolling();
          setStatus("expired");
          setErrorMsg(res.error || dtMcpMarketWidgets("oauth.expiredError"));
        } else if (res.status === "error") {
          stopPolling();
          setStatus("error");
          setErrorMsg(res.error || dtMcpMarketWidgets("oauth.failedError", { label }));
        }
      } catch {
        // Ignore transient local polling errors
      }
    };
    pollRef.current = setInterval(() => { void pollOnce(); }, 1500);
    return () => { alive = false; stopPolling(); };
  }, [status, sessionId, label, stopPolling, onAuthorized]);

  const handleManualExchange = async () => {
    const clean = manualUrl.trim();
    if (!sessionId) {
      setErrorMsg(dtMcpMarketWidgets("oauth.needSession", { label }));
      return;
    }
    if (!clean) {
      setErrorMsg(dtMcpMarketWidgets("oauth.needCallback"));
      return;
    }
    setExchanging(true);
    setErrorMsg("");
    try {
      const res = await mcpMarketApi.exchangeMcpOAuthManual({
        sessionId,
        callbackUrlOrCode: clean,
      });
      stopPolling();
      setStatus("confirmed");
      setManualUrl("");
      setNote(
        dtMcpMarketWidgets(res.hasRefreshToken ? "oauth.manualSuccessWithRefresh" : "oauth.manualSuccess", {
          label,
        }),
      );
      onAuthorized(res.tokenRef);
    } catch (cause) {
      setErrorMsg(cause instanceof Error ? cause.message : dtMcpMarketWidgets("oauth.manualError"));
    } finally {
      setExchanging(false);
    }
  };

  const ready = status === "confirmed" || isEphemeral(currentValue);

  return (
    <section
      aria-label={dtMcpMarketWidgets("oauth.sectionAria", { label })}
      className="space-y-3 rounded-xl border border-hairline bg-card/80 p-3.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-0.5">
          <div className="flex items-center gap-1.5 text-[13px] font-medium text-ink">
            <KeyRound size={14} className="text-accent-text" aria-hidden="true" />
            {dtMcpMarketWidgets("oauth.title", { label })}
          </div>
          <p className="text-[11px] text-ink-secondary">
            {dtMcpMarketWidgets("oauth.subtitle")}
          </p>
        </div>
        <button
          type="button"
          disabled={starting}
          onClick={() => void handleStart()}
          className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-[12px] font-medium text-white hover:opacity-90 disabled:opacity-50"
        >
          {starting ? (
            <Loader2 size={13} className="animate-spin" aria-hidden="true" />
          ) : status === "waiting" || ready ? (
            <RefreshCw size={13} aria-hidden="true" />
          ) : (
            <ExternalLink size={13} aria-hidden="true" />
          )}
          {starting
            ? dtMcpMarketWidgets("oauth.btnPreparing")
            : ready
              ? dtMcpMarketWidgets("oauth.btnReauthorize", { label })
              : hasSavedAuth
                ? dtMcpMarketWidgets("oauth.btnReauthorizeBrowser", { label })
                : dtMcpMarketWidgets("oauth.btnStart", { label })}
        </button>
      </div>

      {status === "waiting" && (
        <div className="space-y-2.5 rounded-xl border border-hairline/80 bg-inset/70 p-3 text-[12px]">
          <div className="flex items-center gap-2 font-medium text-ink">
            <Loader2 size={14} className="animate-spin text-accent" aria-hidden="true" />
            <span>{dtMcpMarketWidgets("oauth.waiting", { label })}</span>
          </div>
          {authUrl && (
            <button
              type="button"
              onClick={() => void openExternalLink(authUrl)}
              className="inline-flex items-center gap-1 text-[11px] text-accent-text hover:underline"
            >
              {dtMcpMarketWidgets("oauth.reopenLink", { label })}
              <ExternalLink size={11} aria-hidden="true" />
            </button>
          )}
          <details className="rounded-lg border border-hairline/70 bg-card/70 px-2.5 py-2">
            <summary className="cursor-pointer text-[11px] font-medium text-ink-secondary">
              {dtMcpMarketWidgets("oauth.manualSummary")}
            </summary>
            <div className="mt-2 flex flex-col gap-1.5 sm:flex-row">
              <input
                type="text"
                value={manualUrl}
                onChange={(e) => setManualUrl(e.target.value)}
                placeholder={dtMcpMarketWidgets("oauth.manualPlaceholder")}
                className="mcp-field-input min-w-0 flex-1 rounded-lg border border-hairline bg-inset px-2.5 py-1.5 text-[12px] text-ink placeholder:text-ink-tertiary"
              />
              <button
                type="button"
                disabled={exchanging}
                onClick={() => void handleManualExchange()}
                className="inline-flex shrink-0 items-center justify-center gap-1 rounded-lg bg-accent px-3 py-1.5 text-[12px] font-medium text-white hover:opacity-90 disabled:opacity-50"
              >
                {exchanging && <Loader2 size={12} className="animate-spin" aria-hidden="true" />}
                {dtMcpMarketWidgets("oauth.manualCta")}
              </button>
            </div>
          </details>
        </div>
      )}

      {ready && (
        <div className="flex items-center gap-2 rounded-lg border border-success/30 bg-success/10 px-3 py-2 text-[12px] text-success">
          <CheckCircle2 size={15} className="shrink-0" aria-hidden="true" />
          <span>
            {note || dtMcpMarketWidgets("oauth.readyFallback", { label })}
          </span>
        </div>
      )}

      {(status === "expired" || status === "error" || Boolean(errorMsg)) && errorMsg && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-[12px] text-danger"
        >
          <AlertCircle size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span>{errorMsg}</span>
        </div>
      )}
    </section>
  );
}

export function DreaminaCliSetupWidget({
  profile,
  region,
  cliPath,
}: {
  profile: string;
  region: string;
  cliPath: string;
}) {
  const [detecting, setDetecting] = useState(false);
  const [info, setInfo] = useState<LocalCreativeDetectResponse | null>(null);
  const [loginStatus, setLoginStatus] = useState<"idle" | "starting" | "waiting" | "confirmed" | "error">("idle");
  const [loginSessionId, setLoginSessionId] = useState("");
  const [loginUrl, setLoginUrl] = useState("");
  const [userCode, setUserCode] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopPolling = useCallback(() => {
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
  }, []);

  const runDetect = useCallback(async () => {
    setDetecting(true);
    setErrorMsg("");
    try {
      const res = await mcpMarketApi.detectLocalCreative("dreamina-canvas", {
        profile: profile.trim() || "default",
        region: region.trim() || "cn",
        cliPath: cliPath.trim() || undefined,
      });
      setInfo(res);
    } catch (cause) {
      setErrorMsg(cause instanceof Error ? cause.message : dtMcpMarketWidgets("dreamina.detectError"));
    } finally {
      setDetecting(false);
    }
  }, [profile, region, cliPath]);

  useEffect(() => { void runDetect(); }, [runDetect]);
  useEffect(() => () => stopPolling(), [stopPolling]);

  const handleStartLogin = async () => {
    stopPolling();
    setLoginStatus("starting");
    setErrorMsg("");
    try {
      const res = await mcpMarketApi.startDreaminaLogin({
        profile: profile.trim() || "default",
        region: region.trim() || "cn",
        ...(cliPath.trim() ? { cliPath: cliPath.trim() } : {}),
      });
      if (res.alreadyLoggedIn) {
        setLoginStatus("confirmed");
        await runDetect();
        return;
      }
      setLoginSessionId(res.sessionId);
      setLoginUrl(res.loginUrl ?? "");
      setUserCode(res.userCode ?? "");
      setLoginStatus("waiting");
      if (res.loginUrl) void openExternalLink(res.loginUrl);
    } catch (cause) {
      setLoginStatus("error");
      setErrorMsg(cause instanceof Error ? cause.message : dtMcpMarketWidgets("dreamina.loginStartError"));
    }
  };

  useEffect(() => {
    if (loginStatus !== "waiting" || !loginSessionId) return;
    let alive = true;
    const pollOnce = async () => {
      try {
        const res = await mcpMarketApi.pollDreaminaLoginStatus(loginSessionId);
        if (!alive) return;
        if (res.status === "confirmed") {
          stopPolling();
          setLoginStatus("confirmed");
          void runDetect();
        } else if (res.status === "expired" || res.status === "error") {
          stopPolling();
          setLoginStatus("error");
          setErrorMsg(res.error || dtMcpMarketWidgets("dreamina.loginFailed"));
        }
      } catch {}
    };
    pollRef.current = setInterval(() => { void pollOnce(); }, 2000);
    return () => { alive = false; stopPolling(); };
  }, [loginStatus, loginSessionId, stopPolling, runDetect]);

  return (
    <section
      aria-label={dtMcpMarketWidgets("dreamina.sectionAria")}
      className="space-y-3 rounded-xl border border-hairline bg-card/80 p-3.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[13px] font-medium text-ink">
          <Terminal size={14} className="text-accent-text" aria-hidden="true" />
          {dtMcpMarketWidgets("dreamina.title")}
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={detecting}
            onClick={() => void runDetect()}
            className="inline-flex items-center gap-1 rounded-lg border border-hairline bg-inset px-2.5 py-1 text-[11px] font-medium text-ink-secondary hover:text-ink disabled:opacity-50"
          >
            <RefreshCw size={11} className={detecting ? "animate-spin" : ""} aria-hidden="true" />
            {dtMcpMarketWidgets("common.redetect")}
          </button>
          {info?.available && (
            <button
              type="button"
              disabled={loginStatus === "starting"}
              onClick={() => void handleStartLogin()}
              className="inline-flex items-center gap-1 rounded-lg bg-accent px-2.5 py-1 text-[11px] font-medium text-white hover:opacity-90 disabled:opacity-50"
            >
              {loginStatus === "starting" ? <Loader2 size={11} className="animate-spin" aria-hidden="true" /> : <ExternalLink size={11} aria-hidden="true" />}
              {dtMcpMarketWidgets(info.loggedIn ? "dreamina.btnRelogin" : "dreamina.btnLogin")}
            </button>
          )}
        </div>
      </div>

      {info && (
        <div className={`rounded-lg border px-3 py-2 text-[12px] leading-relaxed ${
          info.available && info.loggedIn
            ? "border-success/30 bg-success/10 text-success"
            : info.available
              ? "border-warning/30 bg-warning/10 text-ink"
              : "border-danger/30 bg-danger/10 text-danger"
        }`}>
          <div className="font-medium">{info.summary}</div>
          {info.version && <div className="mt-0.5 font-mono text-[11px] opacity-85">{info.version}</div>}
          {info.path && <div className="mt-0.5 break-all font-mono text-[11px] opacity-80">{info.path}</div>}
          {info.detail && <div className="mt-1 text-[11px] text-ink-secondary">{info.detail}</div>}
        </div>
      )}

      {loginStatus === "waiting" && (
        <div className="space-y-1.5 rounded-lg border border-hairline/80 bg-inset/70 px-3 py-2.5 text-[12px]">
          <div className="flex items-center gap-2 font-medium text-ink">
            <Loader2 size={13} className="animate-spin text-accent" aria-hidden="true" />
            {dtMcpMarketWidgets("dreamina.waitingLogin")}
          </div>
          {userCode && <div className="font-mono text-[11px] text-ink-secondary">{dtMcpMarketWidgets("dreamina.deviceCode", { code: userCode })}</div>}
          {loginUrl && (
            <button
              type="button"
              onClick={() => void openExternalLink(loginUrl)}
              className="inline-flex items-center gap-1 text-[11px] text-accent-text hover:underline"
            >
              {dtMcpMarketWidgets("dreamina.reopenLogin")}
              <ExternalLink size={11} aria-hidden="true" />
            </button>
          )}
        </div>
      )}

      {errorMsg && (
        <div role="alert" className="flex items-start gap-2 rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-[12px] text-danger">
          <AlertCircle size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span>{errorMsg}</span>
        </div>
      )}
    </section>
  );
}

export function BlenderAddonSetupWidget({
  host,
  port,
}: {
  host: string;
  port: string;
}) {
  const [detecting, setDetecting] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [info, setInfo] = useState<LocalCreativeDetectResponse | null>(null);
  const [installRes, setInstallRes] = useState<BlenderInstallAddonResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState("");

  const runDetect = useCallback(async () => {
    setDetecting(true);
    setErrorMsg("");
    try {
      const res = await mcpMarketApi.detectLocalCreative("blender-3d", {
        host: host.trim() || "127.0.0.1",
        port: port.trim() || "9876",
      });
      setInfo(res);
    } catch (cause) {
      setErrorMsg(cause instanceof Error ? cause.message : dtMcpMarketWidgets("blender.detectError"));
    } finally {
      setDetecting(false);
    }
  }, [host, port]);

  useEffect(() => { void runDetect(); }, [runDetect]);

  const handleInstallAddon = async () => {
    setInstalling(true);
    setErrorMsg("");
    try {
      const res = await mcpMarketApi.installBlenderAddon();
      setInstallRes(res);
      await runDetect();
    } catch (cause) {
      setErrorMsg(cause instanceof Error ? cause.message : dtMcpMarketWidgets("blender.installError"));
    } finally {
      setInstalling(false);
    }
  };

  return (
    <section
      aria-label={dtMcpMarketWidgets("blender.sectionAria")}
      className="space-y-3 rounded-xl border border-hairline bg-card/80 p-3.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[13px] font-medium text-ink">
          <Box size={14} className="text-accent-text" aria-hidden="true" />
          {dtMcpMarketWidgets("blender.title")}
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={detecting}
            onClick={() => void runDetect()}
            className="inline-flex items-center gap-1 rounded-lg border border-hairline bg-inset px-2.5 py-1 text-[11px] font-medium text-ink-secondary hover:text-ink disabled:opacity-50"
          >
            <RefreshCw size={11} className={detecting ? "animate-spin" : ""} aria-hidden="true" />
            {dtMcpMarketWidgets("common.redetect")}
          </button>
          <button
            type="button"
            disabled={installing}
            onClick={() => void handleInstallAddon()}
            className="inline-flex items-center gap-1 rounded-lg bg-accent px-2.5 py-1 text-[11px] font-medium text-white hover:opacity-90 disabled:opacity-50"
          >
            {installing ? <Loader2 size={11} className="animate-spin" aria-hidden="true" /> : <Download size={11} aria-hidden="true" />}
            {dtMcpMarketWidgets("blender.installCta")}
          </button>
        </div>
      </div>

      {info && (
        <div className={`rounded-lg border px-3 py-2 text-[12px] leading-relaxed ${
          info.portOpen
            ? "border-success/30 bg-success/10 text-success"
            : info.available
              ? "border-warning/30 bg-warning/10 text-ink"
              : "border-hairline bg-inset text-ink-secondary"
        }`}>
          <div className="font-medium">{info.summary}</div>
          {info.detail && <div className="mt-1 text-[11px] text-ink-secondary">{info.detail}</div>}
        </div>
      )}

      {installRes && (
        <div className="rounded-lg border border-success/30 bg-success/10 px-3 py-2 text-[12px] text-success">
          <div className="flex items-center gap-1.5 font-medium">
            <CheckCircle2 size={14} className="shrink-0" aria-hidden="true" />
            <span>{dtMcpMarketWidgets("blender.addonReady", { filename: installRes.addonFilename })}</span>
          </div>
          <p className="mt-1 text-[11px] text-ink-secondary">{installRes.note}</p>
        </div>
      )}

      {errorMsg && (
        <div role="alert" className="flex items-start gap-2 rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-[12px] text-danger">
          <AlertCircle size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span>{errorMsg}</span>
        </div>
      )}
    </section>
  );
}

export function LocalCreativeDetectWidget({
  slug,
  queryParams,
}: {
  slug: Extract<CreativeLocalSlug, "davinci-resolve" | "jianying-draft">;
  queryParams: Record<string, string | undefined>;
}) {
  const [detecting, setDetecting] = useState(false);
  const [info, setInfo] = useState<LocalCreativeDetectResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState("");
  const paramKey = JSON.stringify(queryParams);

  const runDetect = useCallback(async () => {
    setDetecting(true);
    setErrorMsg("");
    try {
      const parsed = JSON.parse(paramKey) as Record<string, string | undefined>;
      setInfo(await mcpMarketApi.detectLocalCreative(slug, parsed));
    } catch (cause) {
      setErrorMsg(cause instanceof Error ? cause.message : dtMcpMarketWidgets("creative.detectError"));
    } finally {
      setDetecting(false);
    }
  }, [slug, paramKey]);

  useEffect(() => { void runDetect(); }, [runDetect]);

  return (
    <section
      aria-label={dtMcpMarketWidgets(slug === "davinci-resolve" ? "creative.davinciAria" : "creative.jianyingAria")}
      className="space-y-2.5 rounded-xl border border-hairline bg-card/80 p-3.5"
    >
      {slug === "davinci-resolve" && (
        <div className="flex items-start gap-2 rounded-lg border border-success/25 bg-success/8 px-3 py-2 text-[12px] leading-relaxed text-ink">
          <ShieldCheck size={15} className="mt-0.5 shrink-0 text-success" aria-hidden="true" />
          <div>
            <span className="font-medium text-ink">{dtMcpMarketWidgets("creative.davinciSafetyTitle")}</span>
            <span className="text-ink-secondary">
              {dtMcpMarketWidgets("creative.davinciSafetyBefore")}
              <code className="font-mono">run_script_unsafe</code>
              {dtMcpMarketWidgets("creative.davinciSafetyMiddle")}
              <code className="font-mono">run_script</code>
              {dtMcpMarketWidgets("creative.davinciSafetyAfter")}
            </span>
          </div>
        </div>
      )}

      <div className="flex items-center justify-between gap-2">
        <div className="text-[13px] font-medium text-ink">
          {dtMcpMarketWidgets(slug === "davinci-resolve" ? "creative.davinciTitle" : "creative.jianyingTitle")}
        </div>
        <button
          type="button"
          disabled={detecting}
          onClick={() => void runDetect()}
          className="inline-flex items-center gap-1 rounded-lg border border-hairline bg-inset px-2.5 py-1 text-[11px] font-medium text-ink-secondary hover:text-ink disabled:opacity-50"
        >
          <RefreshCw size={11} className={detecting ? "animate-spin" : ""} aria-hidden="true" />
          {dtMcpMarketWidgets("common.redetect")}
        </button>
      </div>

      {info && (
        <div className={`rounded-lg border px-3 py-2 text-[12px] leading-relaxed ${
          info.available
            ? "border-success/30 bg-success/10 text-success"
            : "border-warning/30 bg-warning/10 text-ink"
        }`}>
          <div className="font-medium">{info.summary}</div>
          {info.path && <div className="mt-0.5 break-all font-mono text-[11px] opacity-80">{info.path}</div>}
          {info.detail && <div className="mt-1 text-[11px] text-ink-secondary">{info.detail}</div>}
        </div>
      )}

      {errorMsg && (
        <div role="alert" className="flex items-start gap-2 rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-[12px] text-danger">
          <AlertCircle size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span>{errorMsg}</span>
        </div>
      )}
    </section>
  );
}
