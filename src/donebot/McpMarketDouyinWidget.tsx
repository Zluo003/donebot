import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  ExternalLink,
  Loader2,
  LogOut,
  QrCode,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import type { DouyinCliDetectResponse } from "../../shared/donebot-mcp-market";
import { openExternalLink } from "@/lib/app-links";
import { dtMcpMarketWidgets } from "./i18n/mcp-market-widgets";
import { mcpMarketApi } from "./mcp-market-api";

const DOUYIN_NOTICE_URL =
  "https://lf3-cdn-tos.draftstatic.com/obj/ies-hotsoon-draft/microapp/86028a46-aa98-44d8-96eb-7b6add11cbe9.html";

export function DouyinCliSetupWidget({
  profile,
  cliPath,
}: {
  profile: string;
  cliPath: string;
}) {
  const effectiveProfile = profile.trim() || "default";
  const effectiveCliPath = cliPath.trim();

  const [detecting, setDetecting] = useState(true);
  const [detected, setDetected] = useState<DouyinCliDetectResponse | null>(null);
  const [installing, setInstalling] = useState(false);
  const [startingQr, setStartingQr] = useState(false);
  const [checkingQr, setCheckingQr] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const [qrStatus, setQrStatus] = useState<"idle" | "waiting" | "confirmed" | "expired" | "error">("idle");
  const [qrDataUrl, setQrDataUrl] = useState("");
  const [verificationUrl, setVerificationUrl] = useState("");
  const [noticeUrl, setNoticeUrl] = useState(DOUYIN_NOTICE_URL);
  const [accountNickname, setAccountNickname] = useState("");
  const [expiresAt, setExpiresAt] = useState<string | number | undefined>(undefined);
  const [infoMsg, setInfoMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const pollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inflightPollRef = useRef(false);
  const retrySecondsRef = useRef(3);
  const epochRef = useRef(0);

  const stopPolling = useCallback(() => {
    if (pollTimerRef.current) {
      clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  useEffect(() => () => {
    epochRef.current++;
    stopPolling();
  }, [stopPolling]);

  const runDetect = useCallback(async () => {
    const gen = ++epochRef.current;
    stopPolling();
    setDetecting(true);
    setErrorMsg("");
    try {
      const res = await mcpMarketApi.detectDouyinCli({
        profile: effectiveProfile,
        ...(effectiveCliPath ? { cliPath: effectiveCliPath } : {}),
      });
      if (gen !== epochRef.current) return;
      setDetected(res);
      setAccountNickname(res.accountNickname ?? "");
      setExpiresAt(res.expiresAt);
      if (res.loggedIn) {
        setQrStatus("confirmed");
        setQrDataUrl("");
      } else {
        setQrStatus("idle");
      }
    } catch (cause) {
      if (gen !== epochRef.current) return;
      setErrorMsg(cause instanceof Error ? cause.message : dtMcpMarketWidgets("douyin.detectError"));
    } finally {
      if (gen === epochRef.current) setDetecting(false);
    }
  }, [effectiveProfile, effectiveCliPath, stopPolling]);

  useEffect(() => {
    const t = setTimeout(() => { void runDetect(); }, 120);
    return () => clearTimeout(t);
  }, [runDetect]);

  const handleInstall = async (force: boolean) => {
    setInstalling(true);
    setErrorMsg("");
    setInfoMsg("");
    try {
      const res = await mcpMarketApi.installDouyinCli(force);
      setInfoMsg(res.summary);
      await runDetect();
    } catch (cause) {
      setErrorMsg(cause instanceof Error ? cause.message : dtMcpMarketWidgets("douyin.installError"));
    } finally {
      setInstalling(false);
    }
  };

  const pollOnce = useCallback(async (gen: number, manual = false) => {
    if (inflightPollRef.current) return;
    inflightPollRef.current = true;
    if (manual) setCheckingQr(true);
    try {
      const res = await mcpMarketApi.completeDouyinQr({
        profile: effectiveProfile,
        ...(effectiveCliPath ? { cliPath: effectiveCliPath } : {}),
      });
      if (gen !== epochRef.current) return;
      if (res.status === "confirmed") {
        stopPolling();
        setQrStatus("confirmed");
        setQrDataUrl("");
        setAccountNickname(res.accountNickname ?? "");
        setExpiresAt(res.expiresAt);
        setInfoMsg(
          res.accountNickname
            ? dtMcpMarketWidgets("douyin.confirmedWithName", { nickname: res.accountNickname })
            : dtMcpMarketWidgets("douyin.confirmed"),
        );
        setErrorMsg("");
        void mcpMarketApi
          .detectDouyinCli({
            profile: effectiveProfile,
            ...(effectiveCliPath ? { cliPath: effectiveCliPath } : {}),
          })
          .then((fresh) => {
            if (gen === epochRef.current) {
              setDetected(fresh);
              if (fresh.accountNickname) setAccountNickname(fresh.accountNickname);
              if (fresh.expiresAt !== undefined) setExpiresAt(fresh.expiresAt);
            }
          })
          .catch(() => {});
        return;
      }
      if (res.status === "expired") {
        stopPolling();
        setQrStatus("expired");
        setErrorMsg(res.error || dtMcpMarketWidgets("douyin.expiredError"));
        return;
      }
      if (res.status === "error") {
        stopPolling();
        setQrStatus("error");
        setErrorMsg(res.error || dtMcpMarketWidgets("douyin.completeError"));
        return;
      }
      // Still pending: schedule next serial poll without overlap
      stopPolling();
      pollTimerRef.current = setTimeout(() => {
        void pollOnce(gen, false);
      }, retrySecondsRef.current * 1000);
    } catch (cause) {
      if (gen !== epochRef.current) return;
      if (manual) {
        setErrorMsg(cause instanceof Error ? cause.message : dtMcpMarketWidgets("douyin.completeError"));
      }
      stopPolling();
      pollTimerRef.current = setTimeout(() => {
        void pollOnce(gen, false);
      }, Math.max(retrySecondsRef.current, 3) * 1000);
    } finally {
      inflightPollRef.current = false;
      if (manual) setCheckingQr(false);
    }
  }, [effectiveProfile, effectiveCliPath, stopPolling]);

  const handleStartQr = async (force: boolean) => {
    const gen = ++epochRef.current;
    stopPolling();
    setStartingQr(true);
    setErrorMsg("");
    setInfoMsg("");
    try {
      const started = await mcpMarketApi.startDouyinQr({
        profile: effectiveProfile,
        ...(effectiveCliPath ? { cliPath: effectiveCliPath } : {}),
        force,
      });
      if (gen !== epochRef.current) return;
      setNoticeUrl(started.noticeUrl || DOUYIN_NOTICE_URL);
      if (started.status === "already_logged_in") {
        setQrStatus("confirmed");
        setQrDataUrl("");
        setAccountNickname(started.accountNickname ?? "");
        setInfoMsg(
          started.accountNickname
            ? dtMcpMarketWidgets("douyin.confirmedWithName", { nickname: started.accountNickname })
            : dtMcpMarketWidgets("douyin.confirmed"),
        );
        await runDetect();
        return;
      }
      const delaySec = Math.max(1, Math.min(30, started.retryAfterSeconds ?? 3));
      retrySecondsRef.current = delaySec;
      setQrDataUrl(started.qrDataUrl ?? "");
      setVerificationUrl(started.verificationUrl ?? "");
      setExpiresAt(started.expiresAt);
      setQrStatus("waiting");
      pollTimerRef.current = setTimeout(() => {
        void pollOnce(gen, false);
      }, delaySec * 1000);
    } catch (cause) {
      if (gen !== epochRef.current) return;
      setQrStatus("error");
      setErrorMsg(cause instanceof Error ? cause.message : dtMcpMarketWidgets("douyin.startError"));
    } finally {
      if (gen === epochRef.current) setStartingQr(false);
    }
  };

  const handleLogout = async () => {
    stopPolling();
    setLoggingOut(true);
    setErrorMsg("");
    setInfoMsg("");
    try {
      await mcpMarketApi.logoutDouyinCli({
        profile: effectiveProfile,
        ...(effectiveCliPath ? { cliPath: effectiveCliPath } : {}),
      });
      setQrStatus("idle");
      setQrDataUrl("");
      setAccountNickname("");
      setExpiresAt(undefined);
      setInfoMsg(dtMcpMarketWidgets("douyin.logoutDone"));
      await runDetect();
    } catch (cause) {
      setErrorMsg(cause instanceof Error ? cause.message : dtMcpMarketWidgets("douyin.logoutError"));
    } finally {
      setLoggingOut(false);
    }
  };

  const busy = installing || startingQr || loggingOut;
  const loggedIn = qrStatus === "confirmed" || Boolean(detected?.loggedIn);
  const qrSupported = detected ? detected.qrSupported : true;

  return (
    <section
      aria-label={dtMcpMarketWidgets("douyin.sectionAria")}
      data-douyin-cli-widget=""
      className="space-y-3 rounded-xl border border-hairline bg-card/80 p-3.5"
    >
      <div className="flex items-start gap-2.5 rounded-lg border border-success/25 bg-success/8 px-3 py-2 text-[12px] leading-relaxed text-ink">
        <ShieldCheck size={15} className="mt-0.5 shrink-0 text-success" aria-hidden="true" />
        <div className="space-y-1">
          <div>
            <span className="font-medium text-ink">{dtMcpMarketWidgets("douyin.safetyTitle")}</span>
            <span className="text-ink-secondary">{dtMcpMarketWidgets("douyin.safetyBody")}</span>
          </div>
          <button
            type="button"
            onClick={() => void openExternalLink(noticeUrl)}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-accent-text hover:underline"
          >
            {dtMcpMarketWidgets("douyin.readNotice")}
            <ExternalLink size={11} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-1.5 text-[13px] font-medium text-ink">
            <QrCode size={14} className="text-accent-text" aria-hidden="true" />
            {dtMcpMarketWidgets("douyin.title")}
            <span className="rounded-full bg-raised px-2 py-0.5 text-[10px] font-normal text-ink-secondary">
              {dtMcpMarketWidgets("douyin.badgeProfile", { profile: effectiveProfile })}
            </span>
          </div>
          <p className="text-[11px] text-ink-secondary">{dtMcpMarketWidgets("douyin.subtitle")}</p>
        </div>
        <button
          type="button"
          disabled={detecting || busy}
          onClick={() => void runDetect()}
          className="inline-flex items-center gap-1 rounded-lg border border-hairline bg-control px-2.5 py-1 text-[11px] font-medium text-ink-secondary hover:bg-raised hover:text-ink disabled:opacity-50"
        >
          <RefreshCw size={11} className={detecting ? "animate-spin" : undefined} aria-hidden="true" />
          {dtMcpMarketWidgets("common.redetect")}
        </button>
      </div>

      {detecting ? (
        <p className="flex items-center gap-1.5 text-[12px] text-ink-secondary">
          <Loader2 size={13} className="animate-spin" aria-hidden="true" />
          {dtMcpMarketWidgets("douyin.detecting")}
        </p>
      ) : detected && (
        <div className="space-y-1 rounded-lg border border-hairline/70 bg-inset/70 px-3 py-2 text-[12px]">
          <div className="flex flex-wrap items-center gap-1.5 font-medium text-ink">
            {detected.loggedIn ? (
              <CheckCircle2 size={13} className="shrink-0 text-success" aria-hidden="true" />
            ) : (
              <AlertCircle size={13} className="shrink-0 text-warning" aria-hidden="true" />
            )}
            <span>{detected.summary}</span>
            {detected.available && (
              <span className="rounded bg-accent/12 px-1.5 py-0.5 text-[10px] font-medium text-accent-text">
                {detected.version || dtMcpMarketWidgets("douyin.badgeInstalled")}
              </span>
            )}
            {loggedIn && (
              <span className="rounded bg-success/14 px-1.5 py-0.5 text-[10px] font-medium text-success">
                {dtMcpMarketWidgets("douyin.badgeLoggedIn")}
              </span>
            )}
          </div>
          <p className="text-[11px] text-ink-secondary">{detected.detail}</p>
          {expiresAt !== undefined && loggedIn && (
            <p className="text-[11px] text-ink-tertiary">
              {dtMcpMarketWidgets("douyin.expiresLabel", { time: String(expiresAt) })}
            </p>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {!effectiveCliPath && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleInstall(Boolean(detected?.available))}
            className="inline-flex items-center gap-1.5 rounded-lg border border-hairline bg-control px-3 py-1.5 text-[12px] font-medium text-ink hover:bg-raised disabled:opacity-50"
          >
            {installing ? (
              <Loader2 size={13} className="animate-spin" aria-hidden="true" />
            ) : (
              <Download size={13} aria-hidden="true" />
            )}
            {installing
              ? dtMcpMarketWidgets("douyin.btnInstalling")
              : detected?.available
                ? dtMcpMarketWidgets("douyin.btnUpdate")
                : dtMcpMarketWidgets("douyin.btnInstall")}
          </button>
        )}

        <button
          type="button"
          disabled={busy || !qrSupported}
          onClick={() => void handleStartQr(loggedIn)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-[12px] font-medium text-white hover:opacity-90 disabled:opacity-50"
        >
          {startingQr ? (
            <Loader2 size={13} className="animate-spin" aria-hidden="true" />
          ) : (
            <QrCode size={13} aria-hidden="true" />
          )}
          {startingQr
            ? dtMcpMarketWidgets("douyin.btnGeneratingQr")
            : loggedIn
              ? dtMcpMarketWidgets("douyin.btnRescan")
              : dtMcpMarketWidgets("douyin.btnGenerateQr")}
        </button>

        {loggedIn && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleLogout()}
            className="inline-flex items-center gap-1 rounded-lg border border-hairline bg-control px-2.5 py-1.5 text-[12px] text-ink-secondary hover:bg-raised hover:text-danger disabled:opacity-50"
          >
            {loggingOut ? (
              <Loader2 size={12} className="animate-spin" aria-hidden="true" />
            ) : (
              <LogOut size={12} aria-hidden="true" />
            )}
            {dtMcpMarketWidgets("douyin.btnLogout")}
          </button>
        )}
      </div>

      {qrStatus === "waiting" && (
        <div className="flex flex-col items-center gap-2.5 rounded-xl border border-hairline bg-panel p-4 text-center">
          {qrDataUrl ? (
            <img
              src={qrDataUrl}
              alt={dtMcpMarketWidgets("douyin.qrAlt")}
              className="h-44 w-44 rounded-lg border border-hairline bg-white p-1.5 object-contain"
            />
          ) : verificationUrl ? (
            <button
              type="button"
              onClick={() => void openExternalLink(verificationUrl)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-accent/30 bg-accent/10 px-3 py-2 text-[12px] font-medium text-accent-text hover:bg-accent/15"
            >
              {dtMcpMarketWidgets("douyin.openVerificationUrl")}
              <ExternalLink size={12} aria-hidden="true" />
            </button>
          ) : null}
          <p className="text-[12px] text-ink-secondary">{dtMcpMarketWidgets("douyin.scanPrompt")}</p>
          <button
            type="button"
            disabled={checkingQr}
            onClick={() => void pollOnce(epochRef.current, true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-hairline bg-control px-3 py-1 text-[11px] font-medium text-ink hover:bg-raised disabled:opacity-50"
          >
            {checkingQr && <Loader2 size={11} className="animate-spin" aria-hidden="true" />}
            {checkingQr
              ? dtMcpMarketWidgets("douyin.btnChecking")
              : dtMcpMarketWidgets("douyin.btnCheckNow")}
          </button>
        </div>
      )}

      {infoMsg && (
        <p role="status" className="flex items-center gap-1.5 text-[12px] text-success">
          <CheckCircle2 size={13} className="shrink-0" aria-hidden="true" />
          <span>{infoMsg}</span>
        </p>
      )}
      {accountNickname && qrStatus === "confirmed" && !infoMsg && (
        <p role="status" className="flex items-center gap-1.5 text-[12px] text-success">
          <CheckCircle2 size={13} className="shrink-0" aria-hidden="true" />
          <span>{dtMcpMarketWidgets("douyin.confirmedWithName", { nickname: accountNickname })}</span>
        </p>
      )}
      {errorMsg && (
        <p role="alert" className="flex items-start gap-1.5 text-[12px] text-danger">
          <AlertCircle size={13} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span>{errorMsg}</span>
        </p>
      )}
    </section>
  );
}
