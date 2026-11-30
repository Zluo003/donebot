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
      setErrorMsg(cause instanceof Error ? cause.message : `启动 ${label} OAuth 授权失败，请稍后重试。`);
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
            res.hasRefreshToken
              ? `${label} OAuth 2.1 授权成功，已启用加密滚动 refresh_token 自动续签。`
              : `${label} OAuth 2.1 授权成功。`,
          );
          onAuthorized(res.tokenRef);
        } else if (res.status === "expired") {
          stopPolling();
          setStatus("expired");
          setErrorMsg(res.error || "授权会话已过期，请重新发起一键浏览器授权。");
        } else if (res.status === "error") {
          stopPolling();
          setStatus("error");
          setErrorMsg(res.error || `${label} 授权未完成，请重试。`);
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
      setErrorMsg(`请先点击「一键浏览器授权 ${label}」启动授权会话。`);
      return;
    }
    if (!clean) {
      setErrorMsg("请先粘贴浏览器跳转后的完整回调 URL 或授权码 code。");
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
        res.hasRefreshToken
          ? `${label} 手动换票成功，已启用加密滚动 refresh_token 自动续签。`
          : `${label} 手动换票成功。`,
      );
      onAuthorized(res.tokenRef);
    } catch (cause) {
      setErrorMsg(cause instanceof Error ? cause.message : "手动换取 OAuth 令牌失败，请检查链接是否完整。");
    } finally {
      setExchanging(false);
    }
  };

  const ready = status === "confirmed" || isEphemeral(currentValue);

  return (
    <section
      aria-label={`${label} OAuth 2.1 一键浏览器授权`}
      className="space-y-3 rounded-xl border border-hairline bg-card/80 p-3.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-0.5">
          <div className="flex items-center gap-1.5 text-[13px] font-medium text-ink">
            <KeyRound size={14} className="text-accent-text" aria-hidden="true" />
            {label} 官方 OAuth 2.1 一键浏览器授权
          </div>
          <p className="text-[11px] text-ink-secondary">
            支持标准 PKCE 动态注册与加密 refresh_token 自动续签，凭据由本机 / 专属云安全保管。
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
            ? "正在准备授权页…"
            : ready
              ? `重新授权 ${label}`
              : hasSavedAuth
                ? `重新浏览器授权 ${label}`
                : `一键浏览器授权 ${label}`}
        </button>
      </div>

      {status === "waiting" && (
        <div className="space-y-2.5 rounded-xl border border-hairline/80 bg-inset/70 p-3 text-[12px]">
          <div className="flex items-center gap-2 font-medium text-ink">
            <Loader2 size={14} className="animate-spin text-accent" aria-hidden="true" />
            <span>正在等待浏览器完成 {label} 登录并点击同意授权…</span>
          </div>
          {authUrl && (
            <button
              type="button"
              onClick={() => void openExternalLink(authUrl)}
              className="inline-flex items-center gap-1 text-[11px] text-accent-text hover:underline"
            >
              未自动弹出？重新在浏览器打开 {label} 授权页
              <ExternalLink size={11} aria-hidden="true" />
            </button>
          )}
          <details className="rounded-lg border border-hairline/70 bg-card/70 px-2.5 py-2">
            <summary className="cursor-pointer text-[11px] font-medium text-ink-secondary">
              远端云空间无法自动回跳本机？展开粘贴回调链接手动完成
            </summary>
            <div className="mt-2 flex flex-col gap-1.5 sm:flex-row">
              <input
                type="text"
                value={manualUrl}
                onChange={(e) => setManualUrl(e.target.value)}
                placeholder="粘贴浏览器地址栏跳转后的 http://127.0.0.1:.../oauth/callback?code=... 完整链接"
                className="mcp-field-input min-w-0 flex-1 rounded-lg border border-hairline bg-inset px-2.5 py-1.5 text-[12px] text-ink placeholder:text-ink-tertiary"
              />
              <button
                type="button"
                disabled={exchanging}
                onClick={() => void handleManualExchange()}
                className="inline-flex shrink-0 items-center justify-center gap-1 rounded-lg bg-accent px-3 py-1.5 text-[12px] font-medium text-white hover:opacity-90 disabled:opacity-50"
              >
                {exchanging && <Loader2 size={12} className="animate-spin" aria-hidden="true" />}
                手动换票
              </button>
            </div>
          </details>
        </div>
      )}

      {ready && (
        <div className="flex items-center gap-2 rounded-lg border border-success/30 bg-success/10 px-3 py-2 text-[12px] text-success">
          <CheckCircle2 size={15} className="shrink-0" aria-hidden="true" />
          <span>
            {note || `${label} OAuth 2.1 授权凭据已自动填入，点击下方「下一步：连通测试」即可加载官方画布工具。`}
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
      setErrorMsg(cause instanceof Error ? cause.message : "探测本机即梦 CLI 失败。");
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
      setErrorMsg(cause instanceof Error ? cause.message : "启动即梦官方登录失败。");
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
          setErrorMsg(res.error || "即梦登录未完成，请重试。");
        }
      } catch {}
    };
    pollRef.current = setInterval(() => { void pollOnce(); }, 2000);
    return () => { alive = false; stopPolling(); };
  }, [loginStatus, loginSessionId, stopPolling, runDetect]);

  return (
    <section
      aria-label="即梦官方 CLI 环境与登录检测"
      className="space-y-3 rounded-xl border border-hairline bg-card/80 p-3.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[13px] font-medium text-ink">
          <Terminal size={14} className="text-accent-text" aria-hidden="true" />
          即梦官方 dreamina-canvas CLI 检测（路线 A）
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={detecting}
            onClick={() => void runDetect()}
            className="inline-flex items-center gap-1 rounded-lg border border-hairline bg-inset px-2.5 py-1 text-[11px] font-medium text-ink-secondary hover:text-ink disabled:opacity-50"
          >
            <RefreshCw size={11} className={detecting ? "animate-spin" : ""} aria-hidden="true" />
            重新检测
          </button>
          {info?.available && (
            <button
              type="button"
              disabled={loginStatus === "starting"}
              onClick={() => void handleStartLogin()}
              className="inline-flex items-center gap-1 rounded-lg bg-accent px-2.5 py-1 text-[11px] font-medium text-white hover:opacity-90 disabled:opacity-50"
            >
              {loginStatus === "starting" ? <Loader2 size={11} className="animate-spin" aria-hidden="true" /> : <ExternalLink size={11} aria-hidden="true" />}
              {info.loggedIn ? "重新登录 / 切换账号" : "启动即梦官方登录"}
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
            正在等待浏览器完成即梦官方登录确认…
          </div>
          {userCode && <div className="font-mono text-[11px] text-ink-secondary">设备确认码：{userCode}</div>}
          {loginUrl && (
            <button
              type="button"
              onClick={() => void openExternalLink(loginUrl)}
              className="inline-flex items-center gap-1 text-[11px] text-accent-text hover:underline"
            >
              重新打开即梦登录链接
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
      setErrorMsg(cause instanceof Error ? cause.message : "探测本机 Blender 环境失败。");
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
      setErrorMsg(cause instanceof Error ? cause.message : "安装 Blender 插件失败。");
    } finally {
      setInstalling(false);
    }
  };

  return (
    <section
      aria-label="Blender 插件与端口检测"
      className="space-y-3 rounded-xl border border-hairline bg-card/80 p-3.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[13px] font-medium text-ink">
          <Box size={14} className="text-accent-text" aria-hidden="true" />
          本机 Blender 插件与端口检测
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={detecting}
            onClick={() => void runDetect()}
            className="inline-flex items-center gap-1 rounded-lg border border-hairline bg-inset px-2.5 py-1 text-[11px] font-medium text-ink-secondary hover:text-ink disabled:opacity-50"
          >
            <RefreshCw size={11} className={detecting ? "animate-spin" : ""} aria-hidden="true" />
            重新检测
          </button>
          <button
            type="button"
            disabled={installing}
            onClick={() => void handleInstallAddon()}
            className="inline-flex items-center gap-1 rounded-lg bg-accent px-2.5 py-1 text-[11px] font-medium text-white hover:opacity-90 disabled:opacity-50"
          >
            {installing ? <Loader2 size={11} className="animate-spin" aria-hidden="true" /> : <Download size={11} aria-hidden="true" />}
            一键安装 DoneBot 插件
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
            <span>{installRes.addonFilename} 已就绪</span>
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
      setErrorMsg(cause instanceof Error ? cause.message : "检测本机软件环境失败。");
    } finally {
      setDetecting(false);
    }
  }, [slug, paramKey]);

  useEffect(() => { void runDetect(); }, [runDetect]);

  return (
    <section
      aria-label={slug === "davinci-resolve" ? "达芬奇官方 ResolveMCP 检测" : "剪映草稿目录检测"}
      className="space-y-2.5 rounded-xl border border-hairline bg-card/80 p-3.5"
    >
      {slug === "davinci-resolve" && (
        <div className="flex items-start gap-2 rounded-lg border border-success/25 bg-success/8 px-3 py-2 text-[12px] leading-relaxed text-ink">
          <ShieldCheck size={15} className="mt-0.5 shrink-0 text-success" aria-hidden="true" />
          <div>
            <span className="font-medium text-ink">高危脚本防护已默认开启：</span>
            <span className="text-ink-secondary">
              底层默认屏蔽拥有完整系统文件/网络权限的 <code className="font-mono">run_script_unsafe</code>，仅放行官方沙盒 <code className="font-mono">run_script</code> 与全部剪辑/调色/LUT 工具。
            </span>
          </div>
        </div>
      )}

      <div className="flex items-center justify-between gap-2">
        <div className="text-[13px] font-medium text-ink">
          {slug === "davinci-resolve" ? "本机 DaVinci Resolve Studio 21.1+ 检测" : "本机剪映 / CapCut 草稿箱检测"}
        </div>
        <button
          type="button"
          disabled={detecting}
          onClick={() => void runDetect()}
          className="inline-flex items-center gap-1 rounded-lg border border-hairline bg-inset px-2.5 py-1 text-[11px] font-medium text-ink-secondary hover:text-ink disabled:opacity-50"
        >
          <RefreshCw size={11} className={detecting ? "animate-spin" : ""} aria-hidden="true" />
          重新检测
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
