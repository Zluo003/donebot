import { useCallback, useEffect, useRef, useState } from "react";
import { RefreshCw } from "lucide-react";
import {
  DEFAULT_DONEBOT_BROWSER_PROXY,
  type DoneBotBrowserProxyConfig,
  type DoneBotBrowserProxyMode,
  type DoneBotBrowserProxyState,
} from "../../shared/donebot";
import { Select } from "@/components/Select";
import { Card, SettingRow } from "@/components/SettingsPrimitives";
import { api } from "@/state/api";
import { dtSettings } from "./i18n/settings";

function isValidManualProxyUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || /\s/.test(trimmed)) return false;
  try {
    const parsed = new URL(trimmed);
    const proto = parsed.protocol.toLowerCase();
    if (!["socks5:", "socks5h:", "socks:", "http:"].includes(proto)) return false;
    if (!parsed.hostname) return false;
    if (parsed.port) {
      const port = Number(parsed.port);
      if (!Number.isInteger(port) || port < 1 || port > 65_535) return false;
    }
    return !parsed.pathname || parsed.pathname === "/";
  } catch {
    return false;
  }
}

export function BrowserProxySettings({ simple = false }: { simple?: boolean }) {
  const [saved, setSaved] = useState<DoneBotBrowserProxyState | null>(null);
  const [available, setAvailable] = useState(true);
  const [modeDraft, setModeDraft] = useState<DoneBotBrowserProxyMode>(DEFAULT_DONEBOT_BROWSER_PROXY.mode);
  const [urlDraft, setUrlDraft] = useState("");
  const [bypassDraft, setBypassDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [detecting, setDetecting] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: "saved" | "error"; text: string } | null>(null);
  const epoch = useRef(0);

  const load = useCallback(async (showSpinner = false) => {
    const generation = ++epoch.current;
    if (showSpinner) setDetecting(true);
    try {
      const result = await api<DoneBotBrowserProxyState>("/api/donebot/browser-proxy");
      if (generation !== epoch.current) return;
      setSaved(result);
      setModeDraft(result.mode);
      setUrlDraft(result.url);
      setBypassDraft(result.bypass);
    } catch {
      if (generation === epoch.current && !showSpinner) setAvailable(false);
    } finally {
      if (generation === epoch.current && showSpinner) setDetecting(false);
    }
  }, []);

  useEffect(() => {
    void load(false);
    return () => { epoch.current += 1; };
  }, [load]);

  if (!available || !saved) return null;

  const commit = async (next: DoneBotBrowserProxyConfig, successText?: string) => {
    const generation = ++epoch.current;
    setBusy(true);
    setFeedback(null);
    try {
      const updated = await api<DoneBotBrowserProxyState>("/api/donebot/browser-proxy", {
        method: "PUT",
        body: JSON.stringify(next),
      });
      if (generation !== epoch.current) return;
      setSaved(updated);
      setModeDraft(updated.mode);
      setUrlDraft(updated.url);
      setBypassDraft(updated.bypass);
      setFeedback({
        kind: "saved",
        text: successText ?? dtSettings("proxy.saved"),
      });
    } catch (error) {
      if (generation === epoch.current) {
        setFeedback({
          kind: "error",
          text: error instanceof Error ? error.message : dtSettings("proxy.saveFailed"),
        });
      }
    } finally {
      if (generation === epoch.current) setBusy(false);
    }
  };

  const handleModeChange = (nextMode: DoneBotBrowserProxyMode) => {
    setModeDraft(nextMode);
    setFeedback(null);
    if (nextMode === "system") {
      void commit({ mode: "system", url: urlDraft.trim(), bypass: bypassDraft.trim() }, dtSettings("proxy.switchedSystem"));
    } else if (nextMode === "direct") {
      void commit({ mode: "direct", url: urlDraft.trim(), bypass: bypassDraft.trim() }, dtSettings("proxy.switchedDirect"));
    }
  };

  const handleSaveManual = () => {
    const trimmedUrl = urlDraft.trim();
    if (!trimmedUrl) {
      setFeedback({ kind: "error", text: dtSettings("proxy.urlRequired") });
      return;
    }
    if (!isValidManualProxyUrl(trimmedUrl)) {
      setFeedback({ kind: "error", text: dtSettings("proxy.urlInvalid") });
      return;
    }
    void commit(
      { mode: "manual", url: trimmedUrl, bypass: bypassDraft.trim() },
      dtSettings("proxy.savedManual", { url: trimmedUrl }),
    );
  };

  const manualDirty = modeDraft === "manual"
    && (saved.mode !== "manual" || urlDraft.trim() !== saved.url || bypassDraft.trim() !== saved.bypass);

  const defaultSubtitle = modeDraft === "system"
    ? saved.detectedSystemProxy
      ? dtSettings("proxy.subtitle.systemDetected", { proxy: saved.detectedSystemProxy })
      : dtSettings("proxy.subtitle.systemNone")
    : modeDraft === "manual"
      ? dtSettings("proxy.subtitle.manual")
      : dtSettings("proxy.subtitle.direct");

  const content = (
    <div className="space-y-3">
      <SettingRow
        title={dtSettings("proxy.rowTitle")}
        subtitle={
          feedback ? (
            <span className={feedback.kind === "error" ? "text-danger" : "text-ink-secondary"}>
              {feedback.text}
            </span>
          ) : (
            defaultSubtitle
          )
        }
      >
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Select
            aria-label={dtSettings("proxy.modeAria")}
            size="sm"
            value={modeDraft}
            disabled={busy}
            onChange={(event) => handleModeChange(event.target.value as DoneBotBrowserProxyMode)}
          >
            <option value="system">{dtSettings("proxy.mode.system")}</option>
            <option value="manual">{dtSettings("proxy.mode.manual")}</option>
            <option value="direct">{dtSettings("proxy.mode.direct")}</option>
          </Select>
          {modeDraft === "system" && (
            <button
              type="button"
              disabled={busy || detecting}
              onClick={() => void load(true)}
              aria-label={dtSettings("proxy.detectAria")}
              title={dtSettings("proxy.detectAria")}
              className="ui-button inline-flex shrink-0 items-center gap-1 disabled:opacity-45"
            >
              <RefreshCw size={12.5} className={detecting ? "animate-spin" : ""} aria-hidden="true" />
              {dtSettings("proxy.detect")}
            </button>
          )}
        </div>
      </SettingRow>

      {modeDraft === "manual" && (
        <div className="flex flex-wrap items-end justify-end gap-2 pb-1">
          <label className="flex min-w-[240px] flex-1 flex-col gap-1 text-[12px] text-ink-secondary">
            <span>{dtSettings("proxy.urlLabel")}</span>
            <input
              type="text"
              aria-label={dtSettings("proxy.urlAria")}
              value={urlDraft}
              disabled={busy}
              placeholder="socks5://127.0.0.1:10808"
              onChange={(event) => {
                setUrlDraft(event.target.value);
                if (feedback) setFeedback(null);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  if (!busy) handleSaveManual();
                }
              }}
              className="h-8 w-full rounded-full border border-hairline bg-app px-3 text-[13px] text-ink placeholder:text-ink-tertiary focus:border-ink/40 focus:outline-none"
            />
          </label>
          <label className="flex min-w-[180px] flex-1 flex-col gap-1 text-[12px] text-ink-secondary">
            <span>{dtSettings("proxy.bypassLabel")}</span>
            <input
              type="text"
              aria-label={dtSettings("proxy.bypassAria")}
              value={bypassDraft}
              disabled={busy}
              placeholder="localhost, *.cn"
              onChange={(event) => {
                setBypassDraft(event.target.value);
                if (feedback) setFeedback(null);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  if (!busy) handleSaveManual();
                }
              }}
              className="h-8 w-full rounded-full border border-hairline bg-app px-3 text-[13px] text-ink placeholder:text-ink-tertiary focus:border-ink/40 focus:outline-none"
            />
          </label>
          <button
            type="button"
            disabled={busy || !manualDirty}
            onClick={handleSaveManual}
            className="ui-button ui-button-primary shrink-0 disabled:opacity-40"
          >
            {dtSettings("common.save")}
          </button>
        </div>
      )}
    </div>
  );

  if (simple) return content;
  return (
    <Card title={dtSettings("proxy.cardTitle")} subtitle={dtSettings("proxy.cardSubtitle")}>
      {content}
    </Card>
  );
}
