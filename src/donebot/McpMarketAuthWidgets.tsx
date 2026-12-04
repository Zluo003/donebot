import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  KeyRound,
  Loader2,
  QrCode,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import type { QianchuanAdvertiserSummary } from "../../shared/donebot-mcp-market";
import { openExternalLink } from "@/lib/app-links";
import { cn } from "@/lib/cn";
import { dtMcpMarketWidgets } from "./i18n/mcp-market-widgets";
import { mcpMarketApi } from "./mcp-market-api";
import {
  BlenderAddonSetupWidget,
  DreaminaCliSetupWidget,
  LocalCreativeDetectWidget,
  McpOAuthPkceWidget,
} from "./McpMarketCreativeWidgets";
import { DouyinCliSetupWidget } from "./McpMarketDouyinWidget";

export const EPHEMERAL_TOKEN_PREFIX = "dmcp_tok_";
const DEFAULT_QIANCHUAN_REDIRECT_URI = "https://donebot.cn/oauth/callback";

export function isEphemeralTokenValue(value: string | undefined): boolean {
  return Boolean(value && value.trim().startsWith(EPHEMERAL_TOKEN_PREFIX));
}

function MijiaQrAuthWidget({
  hasSavedAuth,
  currentValue,
  onAuthorized,
}: {
  hasSavedAuth: boolean;
  currentValue: string;
  onAuthorized: (tokenRef: string) => void;
}) {
  const [starting, setStarting] = useState(false);
  const [sessionId, setSessionId] = useState("");
  const [qrDataUrl, setQrDataUrl] = useState("");
  const [loginUrl, setLoginUrl] = useState("");
  const [status, setStatus] = useState<"idle" | "waiting" | "confirmed" | "expired" | "error">("idle");
  const [userIdMasked, setUserIdMasked] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const pollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopPolling = useCallback(() => {
    if (pollTimerRef.current) {
      clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  useEffect(() => () => stopPolling(), [stopPolling]);

  const startQr = useCallback(async () => {
    stopPolling();
    setStarting(true);
    setErrorMsg("");
    setUserIdMasked("");
    try {
      const started = await mcpMarketApi.startMijiaQr();
      setSessionId(started.sessionId);
      setQrDataUrl(started.qrDataUrl ?? "");
      setLoginUrl(started.loginUrl);
      setStatus("waiting");
    } catch (cause) {
      setStatus("error");
      setErrorMsg(cause instanceof Error ? cause.message : dtMcpMarketWidgets("mijia.startError"));
    } finally {
      setStarting(false);
    }
  }, [stopPolling]);

  useEffect(() => {
    if (status !== "waiting" || !sessionId) return;
    let alive = true;
    const pollOnce = async () => {
      try {
        const res = await mcpMarketApi.pollMijiaQrStatus(sessionId);
        if (!alive) return;
        if (res.status === "confirmed" && res.tokenRef) {
          stopPolling();
          setStatus("confirmed");
          setUserIdMasked(res.userIdMasked ?? "");
          onAuthorized(res.tokenRef);
        } else if (res.status === "expired") {
          stopPolling();
          setStatus("expired");
          setErrorMsg(res.error || dtMcpMarketWidgets("mijia.expiredError"));
        } else if (res.status === "error") {
          stopPolling();
          setStatus("error");
          setErrorMsg(res.error || dtMcpMarketWidgets("mijia.authError"));
        }
      } catch {
        // Keep polling on transient local network hiccup
      }
    };
    pollTimerRef.current = setInterval(() => {
      void pollOnce();
    }, 2000);
    return () => {
      alive = false;
      stopPolling();
    };
  }, [status, sessionId, stopPolling, onAuthorized]);

  const alreadyReady = status === "confirmed" || isEphemeralTokenValue(currentValue);

  return (
    <section
      aria-label={dtMcpMarketWidgets("mijia.sectionAria")}
      className="space-y-3 rounded-xl border border-hairline bg-card/80 p-3.5"
    >
      <div className="flex items-start gap-2.5 rounded-lg border border-success/25 bg-success/8 px-3 py-2 text-[12px] leading-relaxed text-ink">
        <ShieldCheck size={15} className="mt-0.5 shrink-0 text-success" aria-hidden="true" />
        <div>
          <span className="font-medium text-ink">{dtMcpMarketWidgets("mijia.safetyTitle")}</span>
          <span className="text-ink-secondary">
            {dtMcpMarketWidgets("mijia.safetyBody")}
          </span>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-0.5">
          <div className="flex items-center gap-1.5 text-[13px] font-medium text-ink">
            <QrCode size={14} className="text-accent-text" aria-hidden="true" />
            {dtMcpMarketWidgets("mijia.title")}
          </div>
          <p className="text-[11px] text-ink-secondary">
            {dtMcpMarketWidgets("mijia.subtitle")}
          </p>
        </div>
        <button
          type="button"
          disabled={starting}
          onClick={() => void startQr()}
          className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-[12px] font-medium text-white hover:opacity-90 disabled:opacity-50"
        >
          {starting ? (
            <Loader2 size={13} className="animate-spin" aria-hidden="true" />
          ) : status === "waiting" || alreadyReady ? (
            <RefreshCw size={13} aria-hidden="true" />
          ) : (
            <QrCode size={13} aria-hidden="true" />
          )}
          {starting
            ? dtMcpMarketWidgets("mijia.btnStarting")
            : alreadyReady
              ? dtMcpMarketWidgets("mijia.btnRescan")
              : status === "waiting"
                ? dtMcpMarketWidgets("mijia.btnRefreshQr")
                : hasSavedAuth
                  ? dtMcpMarketWidgets("mijia.btnRenew")
                  : dtMcpMarketWidgets("mijia.btnGenerate")}
        </button>
      </div>

      {status === "waiting" && (
        <div className="flex flex-col items-center gap-2.5 rounded-xl border border-hairline/80 bg-inset/70 p-4 text-center">
          {qrDataUrl ? (
            <div className="rounded-xl border border-hairline bg-white p-2.5 shadow-sm">
              <img
                src={qrDataUrl}
                alt={dtMcpMarketWidgets("mijia.qrAlt")}
                className="size-44 object-contain"
              />
            </div>
          ) : (
            <div className="rounded-xl border border-hairline bg-card px-4 py-3 text-[12px] text-ink-secondary">
              {dtMcpMarketWidgets("mijia.qrUnavailable")}
            </div>
          )}
          <div className="flex items-center gap-1.5 text-[12px] font-medium text-ink">
            <Loader2 size={13} className="animate-spin text-accent" aria-hidden="true" />
            {dtMcpMarketWidgets("mijia.scanPrompt")}
          </div>
          {loginUrl && (
            <button
              type="button"
              onClick={() => void openExternalLink(loginUrl)}
              className="inline-flex items-center gap-1 text-[11px] text-accent-text hover:underline"
            >
              {dtMcpMarketWidgets("mijia.openXiaomiLogin")}
              <ExternalLink size={11} aria-hidden="true" />
            </button>
          )}
        </div>
      )}

      {alreadyReady && (
        <div className="flex items-center gap-2 rounded-lg border border-success/30 bg-success/10 px-3 py-2 text-[12px] text-success">
          <CheckCircle2 size={15} className="shrink-0" aria-hidden="true" />
          <span>
            {userIdMasked
              ? dtMcpMarketWidgets("mijia.readyWithAccount", { account: userIdMasked })
              : dtMcpMarketWidgets("mijia.ready")}
          </span>
        </div>
      )}

      {(status === "expired" || status === "error") && errorMsg && (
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

function QianchuanOAuthWidget({
  appId,
  appSecret,
  serverName,
  hasSavedSecret,
  selectedAdvertiserId,
  currentTokenValue,
  onTokenExchanged,
  onSelectAdvertiser,
}: {
  appId: string;
  appSecret: string;
  serverName?: string | null;
  hasSavedSecret: boolean;
  selectedAdvertiserId: string;
  currentTokenValue: string;
  onTokenExchanged: (tokenRef: string) => void;
  onSelectAdvertiser: (advertiserId: string) => void;
}) {
  const [redirectUri, setRedirectUri] = useState(DEFAULT_QIANCHUAN_REDIRECT_URI);
  const [authCodeOrUrl, setAuthCodeOrUrl] = useState("");
  const [exchanging, setExchanging] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [successNote, setSuccessNote] = useState("");
  const [advertisers, setAdvertisers] = useState<QianchuanAdvertiserSummary[]>([]);

  const handleOpenOAuth = () => {
    const cleanAppId = appId.trim();
    if (!cleanAppId) {
      setErrorMsg(dtMcpMarketWidgets("qianchuan.needAppIdForOAuth"));
      return;
    }
    setErrorMsg("");
    const uri = redirectUri.trim() || DEFAULT_QIANCHUAN_REDIRECT_URI;
    const oauthUrl =
      `https://ad.oceanengine.com/openapi/audit/oauth.html?app_id=${encodeURIComponent(cleanAppId)}`
      + `&state=donebot&material_auth=1&redirect_uri=${encodeURIComponent(uri)}`;
    void openExternalLink(oauthUrl);
  };

  const handleExchange = async () => {
    const cleanAppId = appId.trim();
    const cleanSecret = appSecret.trim();
    const cleanInput = authCodeOrUrl.trim();
    if (!cleanAppId) {
      setErrorMsg(dtMcpMarketWidgets("qianchuan.needAppId"));
      return;
    }
    if (!cleanSecret && !(hasSavedSecret && serverName)) {
      setErrorMsg(dtMcpMarketWidgets("qianchuan.needAppSecret"));
      return;
    }
    if (!cleanInput) {
      setErrorMsg(dtMcpMarketWidgets("qianchuan.needAuthCode"));
      return;
    }
    setExchanging(true);
    setErrorMsg("");
    setSuccessNote("");
    try {
      const res = await mcpMarketApi.exchangeQianchuanOAuth({
        appId: cleanAppId,
        ...(cleanSecret ? { appSecret: cleanSecret } : {}),
        ...(serverName ? { serverName } : {}),
        authCodeOrUrl: cleanInput,
      });
      onTokenExchanged(res.tokenRef);
      setAdvertisers(res.advertisers ?? []);
      setAuthCodeOrUrl("");
      setSuccessNote(
        typeof res.refreshTokenExpiresInDays === "number"
          ? dtMcpMarketWidgets("qianchuan.exchangeSuccess", { days: res.refreshTokenExpiresInDays })
          : dtMcpMarketWidgets("qianchuan.exchangeSuccessNoDays"),
      );
      if (res.advertisers.length === 1 && !selectedAdvertiserId.trim()) {
        onSelectAdvertiser(res.advertisers[0]!.advertiser_id);
      }
    } catch (cause) {
      setErrorMsg(cause instanceof Error ? cause.message : dtMcpMarketWidgets("qianchuan.exchangeError"));
    } finally {
      setExchanging(false);
    }
  };

  const ready = Boolean(successNote) || isEphemeralTokenValue(currentTokenValue);

  return (
    <section
      aria-label={dtMcpMarketWidgets("qianchuan.title")}
      className="space-y-3 rounded-xl border border-hairline bg-card/80 p-3.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-0.5">
          <div className="flex items-center gap-1.5 text-[13px] font-medium text-ink">
            <KeyRound size={14} className="text-accent-text" aria-hidden="true" />
            {dtMcpMarketWidgets("qianchuan.title")}
          </div>
          <p className="text-[11px] text-ink-secondary">
            {dtMcpMarketWidgets("qianchuan.subtitle")}
          </p>
        </div>
        <button
          type="button"
          onClick={handleOpenOAuth}
          className="inline-flex items-center gap-1 rounded-lg bg-accent/12 px-2.5 py-1.5 text-[12px] font-medium text-accent-text hover:bg-accent/20"
        >
          {dtMcpMarketWidgets("qianchuan.openOAuthPage")}
          <ExternalLink size={12} aria-hidden="true" />
        </button>
      </div>

      <div className="space-y-2">
        <div className="flex flex-col gap-1.5 sm:flex-row">
          <input
            type="text"
            value={authCodeOrUrl}
            onChange={(e) => setAuthCodeOrUrl(e.target.value)}
            placeholder={dtMcpMarketWidgets("qianchuan.authCodePlaceholder")}
            autoComplete="off"
            spellCheck={false}
            className="mcp-field-input min-w-0 flex-1 rounded-lg border border-hairline bg-inset px-2.5 py-1.5 text-[12px] text-ink placeholder:text-ink-tertiary"
          />
          <button
            type="button"
            disabled={exchanging}
            onClick={() => void handleExchange()}
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-[12px] font-medium text-white hover:opacity-90 disabled:opacity-50"
          >
            {exchanging && <Loader2 size={13} className="animate-spin" aria-hidden="true" />}
            {dtMcpMarketWidgets(exchanging ? "qianchuan.exchanging" : "qianchuan.exchangeCta")}
          </button>
        </div>

        <details className="text-[11px] text-ink-secondary">
          <summary className="cursor-pointer select-none hover:text-ink">
            {dtMcpMarketWidgets("qianchuan.redirectUriSummary")}
          </summary>
          <input
            type="url"
            value={redirectUri}
            onChange={(e) => setRedirectUri(e.target.value)}
            placeholder={DEFAULT_QIANCHUAN_REDIRECT_URI}
            className="mcp-field-input mt-1.5 w-full rounded-lg border border-hairline bg-inset px-2.5 py-1.5 text-[12px] text-ink"
          />
        </details>
      </div>

      {ready && (
        <div className="space-y-2 rounded-lg border border-success/30 bg-success/10 px-3 py-2 text-[12px] text-success">
          <div className="flex items-start gap-2">
            <CheckCircle2 size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
            <span>{successNote || dtMcpMarketWidgets("qianchuan.readyFallback")}</span>
          </div>
          {advertisers.length > 0 && (
            <div className="space-y-1.5 pt-1 text-ink">
              <div className="text-[11px] font-medium text-ink-secondary">
                {dtMcpMarketWidgets("qianchuan.advertiserPicker", { count: advertisers.length })}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {advertisers.map((adv) => {
                  const active = selectedAdvertiserId.trim() === adv.advertiser_id;
                  return (
                    <button
                      key={adv.advertiser_id}
                      type="button"
                      onClick={() => onSelectAdvertiser(adv.advertiser_id)}
                      className={cn(
                        "rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors",
                        active
                          ? "border-accent bg-accent text-white"
                          : "border-hairline bg-card text-ink hover:bg-raised",
                      )}
                    >
                      {adv.advertiser_name ? `${adv.advertiser_name} (${adv.advertiser_id})` : adv.advertiser_id}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {errorMsg && (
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

export function McpMarketAuthWidget({
  slug,
  modeId,
  fields,
  savedSecretKeys,
  stagedServerName,
  onFieldChange,
}: {
  slug: string;
  modeId?: string;
  fields: Record<string, string>;
  savedSecretKeys: ReadonlySet<string>;
  stagedServerName?: string | null;
  onFieldChange: (key: string, value: string) => void;
}) {
  if (slug === "mijia-smart-home") {
    return (
      <MijiaQrAuthWidget
        hasSavedAuth={savedSecretKeys.has("MIJIA_AUTH_JSON")}
        currentValue={fields.MIJIA_AUTH_JSON ?? ""}
        onAuthorized={(ref) => onFieldChange("MIJIA_AUTH_JSON", ref)}
      />
    );
  }
  if (slug === "qianchuan-ads") {
    return (
      <QianchuanOAuthWidget
        appId={fields.QIANCHUAN_APP_ID ?? ""}
        appSecret={fields.QIANCHUAN_APP_SECRET ?? ""}
        serverName={stagedServerName}
        hasSavedSecret={savedSecretKeys.has("QIANCHUAN_APP_SECRET")}
        selectedAdvertiserId={fields.QIANCHUAN_ADVERTISER_ID ?? ""}
        currentTokenValue={fields.QIANCHUAN_TOKEN_BUNDLE ?? ""}
        onTokenExchanged={(ref) => onFieldChange("QIANCHUAN_TOKEN_BUNDLE", ref)}
        onSelectAdvertiser={(id) => onFieldChange("QIANCHUAN_ADVERTISER_ID", id)}
      />
    );
  }
  if (slug === "libtv-studio" && modeId !== "access-key") {
    return (
      <McpOAuthPkceWidget
        slug="libtv-studio"
        label="LibTV"
        mcpUrl={fields.LIBTV_MCP_URL ?? ""}
        hasSavedAuth={savedSecretKeys.has("LIBTV_OAUTH_BUNDLE")}
        currentValue={fields.LIBTV_OAUTH_BUNDLE ?? ""}
        onAuthorized={(ref) => onFieldChange("LIBTV_OAUTH_BUNDLE", ref)}
      />
    );
  }
  if (slug === "tapnow-studio") {
    return (
      <McpOAuthPkceWidget
        slug="tapnow-studio"
        label={modeId === "tapnow-media-oauth" ? "TapNow Media" : "TapNow"}
        mcpUrl={fields.TAPNOW_MCP_URL ?? ""}
        hasSavedAuth={savedSecretKeys.has("TAPNOW_OAUTH_BUNDLE")}
        currentValue={fields.TAPNOW_OAUTH_BUNDLE ?? ""}
        onAuthorized={(ref) => onFieldChange("TAPNOW_OAUTH_BUNDLE", ref)}
      />
    );
  }
  if (slug === "dreamina-canvas") {
    return (
      <DreaminaCliSetupWidget
        profile={fields.DREAMINA_PROFILE ?? "default"}
        region={fields.DREAMINA_REGION ?? "cn"}
        cliPath={fields.DREAMINA_CLI_PATH ?? ""}
      />
    );
  }
  if (slug === "douyin-open") {
    return (
      <DouyinCliSetupWidget
        profile={fields.DOUYIN_PROFILE ?? "default"}
        cliPath={fields.DOUYIN_CLI_PATH ?? ""}
      />
    );
  }
  if (slug === "blender-3d") {
    return (
      <BlenderAddonSetupWidget
        host={fields.BLENDER_HOST ?? "127.0.0.1"}
        port={fields.BLENDER_PORT ?? "9876"}
      />
    );
  }
  if (slug === "davinci-resolve") {
    return (
      <LocalCreativeDetectWidget
        slug="davinci-resolve"
        queryParams={{ resolvePath: fields.RESOLVE_MCP_PATH }}
      />
    );
  }
  if (slug === "jianying-draft") {
    return (
      <LocalCreativeDetectWidget
        slug="jianying-draft"
        queryParams={{ draftRoot: fields.JIANYING_DRAFT_ROOT, edition: fields.JIANYING_EDITION }}
      />
    );
  }
  return null;
}
