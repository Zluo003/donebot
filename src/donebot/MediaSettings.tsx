import { useEffect, useRef, useState } from "react";
import { RefreshCw } from "lucide-react";
import type { DoneBotMediaSettings, DoneBotMediaPreferences } from "../../shared/donebot";
import { api } from "@/state/api";
import { Card } from "@/components/SettingsPrimitives";
import { Select } from "@/components/Select";
import { dtSettings } from "./i18n/settings";

export function DoneBotMediaSettingsPanel() {
  const [settings, setSettings] = useState<DoneBotMediaSettings | null>(null);
  const [draft, setDraft] = useState<DoneBotMediaPreferences | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const epoch = useRef(0);
  const load = async () => {
    const generation = ++epoch.current;
    setBusy(true); setError(""); setSaved(false);
    try {
      const result = await api<DoneBotMediaSettings>("/api/donebot/media-settings");
      if (generation === epoch.current) { setSettings(result); setDraft(result.preferences); }
    } catch (error) { if (generation === epoch.current) setError(error instanceof Error ? error.message : dtSettings("media.loadFailed")); }
    finally { if (generation === epoch.current) setBusy(false); }
  };
  useEffect(() => { void load(); return () => { epoch.current++; }; }, []);
  const save = async () => {
    if (!settings || !draft) return;
    const generation = ++epoch.current;
    setBusy(true); setError(""); setSaved(false);
    try {
      const result = await api<DoneBotMediaSettings>("/api/donebot/media-settings", { method: "PUT", body: JSON.stringify({ accountId: settings.accountId, preferences: draft }) });
      if (generation === epoch.current) { setSettings(result); setDraft(result.preferences); setSaved(true); }
    } catch (error) { if (generation === epoch.current) setError(error instanceof Error ? error.message : dtSettings("media.saveFailed")); }
    finally { if (generation === epoch.current) setBusy(false); }
  };
  const change = (kind: "image" | "video", key: "primary" | "fallback", value: string) => {
    setSaved(false);
    setDraft(current => current ? { ...current, [kind]: { ...current[kind], [key]: value,
      ...(key === "primary" && current[kind].fallback === value ? { fallback: "" } : {}) } } : current);
  };
  return <Card title={dtSettings("media.title")} subtitle={dtSettings("media.subtitle")}>
    <div className="flex flex-col gap-5" data-donebot-media-settings>
      {(["image", "video"] as const).map(kind => <fieldset key={kind} disabled={busy || !draft} className="min-w-0">
        <legend className="mb-2 text-[14px] font-medium text-ink">{dtSettings(kind === "image" ? "media.kind.image" : "media.kind.video")}</legend>
        <div className="grid gap-3 sm:grid-cols-2">{(["primary", "fallback"] as const).map(key => {
          const label = kind === "image"
            ? dtSettings(key === "primary" ? "media.aria.imagePrimary" : "media.aria.imageFallback")
            : dtSettings(key === "primary" ? "media.aria.videoPrimary" : "media.aria.videoFallback");
          const value = draft?.[kind][key] ?? "";
          const choices = settings?.models.filter(model => model.kind === kind && (key === "primary" || model.id !== draft?.[kind].primary)) ?? [];
          return <label key={key} className="flex min-w-0 flex-col gap-1 text-[13px] text-ink-secondary">{dtSettings(key === "primary" ? "media.primary" : "media.fallback")}
            <Select aria-label={label} value={value} onChange={event => change(kind, key, event.target.value)} className="w-full">
              <option value="">{dtSettings(key === "primary" ? "media.autoPrimary" : "media.noFallback")}</option>
              {value && !choices.some(model => model.id === value) && <option value={value} disabled>{dtSettings("media.modelUnavailable", { model: value })}</option>}
              {choices.map(model => <option value={model.id} key={model.id}>{model.name}</option>)}
            </Select>
          </label>;
        })}</div>
      </fieldset>)}
      <p className="text-[12.5px] leading-relaxed text-ink-secondary">{dtSettings("media.note.fallback")}</p>
      <p className="text-[12.5px] leading-relaxed text-ink-secondary">{dtSettings("media.note.thirdParty")}</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="ui-button" disabled={busy || !draft} onClick={() => void save()}>{dtSettings(busy ? "media.syncing" : "media.save")}</button>
        <button type="button" className="ui-button inline-flex items-center gap-2" disabled={busy} onClick={() => void load()}><RefreshCw size={14} />{dtSettings("media.refresh")}</button>
      </div>
      {saved && <p role="status" className="text-[13px] text-ink-secondary">{dtSettings("media.saved")}</p>}
      {error && <p role="alert" className="text-[13px] text-danger">{error}</p>}
    </div>
  </Card>;
}
