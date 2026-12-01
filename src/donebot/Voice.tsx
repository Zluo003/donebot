import { useEffect, useMemo, useState } from "react";
import { Loader2, Square, Volume2 } from "lucide-react";
import type { DoneBotVoiceCapabilities, DoneBotVoiceDescriptor } from "../../shared/donebot";
import { api, useStore, type Bot, type ConfigStatus } from "@/state/store";
import { Select } from "@/components/Select";
import { Switch } from "@/components/SettingsPrimitives";
import { speaker } from "@/lib/tts";
import { useSpeech } from "@/lib/tts/useSpeech";
import { cn } from "@/lib/cn";
import { dtVoicePet } from "@/donebot/i18n/voice-pet";
import {
  formatDoneBotSpeechModelName,
  formatDoneBotVoiceDescription,
  formatDoneBotVoiceLabel,
  formatDoneBotVoiceName,
  genderLabel,
  loadDoneBotVoiceCapabilities,
  resolveVoiceSelection,
} from "@/donebot/voice/voices";

export { formatDoneBotVoiceLabel };

export interface VoiceSettingsProps {
  bot: Bot;
  onPatch(patch: Partial<Pick<Bot, "voice" | "speakReplies" | "voiceNotes" | "voiceNoteEveryReply">>): void;
  workspaceConfigurationLocked?: boolean;
}

export function DoneBotVoiceSettings({ bot, onPatch, workspaceConfigurationLocked }: VoiceSettingsProps) {
  const { state, dispatch } = useStore();
  const [capabilities, setCapabilities] = useState<DoneBotVoiceCapabilities | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [previewingVoiceId, setPreviewingVoiceId] = useState<string | null>(null);
  const speech = useSpeech();

  useEffect(() => {
    if (speech.status === "idle") setPreviewingVoiceId(null);
  }, [speech.status]);

  useEffect(() => {
    let active = true;
    setError("");
    void loadDoneBotVoiceCapabilities(api, state.config?.tts?.model).then(
      (value) => { if (active) setCapabilities(value); },
      () => { if (active) setError(dtVoicePet("voice.loadFailed")); },
    );
    return () => { active = false; };
  }, [state.config?.donebot?.user?.id, state.config?.tts?.model]);

  const models = capabilities?.tts.models ?? [];
  const selected = useMemo(
    () => models.find((model) => model.id === state.config?.tts?.model)
      ?? models.find((model) => model.id === capabilities?.tts.model)
      ?? models[0],
    [models, state.config?.tts?.model, capabilities?.tts.model],
  );
  const voices: readonly DoneBotVoiceDescriptor[] = selected?.voices ?? [];
  const resolved = useMemo(
    () => resolveVoiceSelection(bot.voice, voices, selected?.defaultVoice),
    [bot.voice, voices, selected?.defaultVoice],
  );

  const cloudAsrEnabled = Boolean(
    capabilities?.asr.available
    || state.config?.asr?.ready
    || state.config?.tts?.asrAvailable,
  );

  const saveModel = async (modelId: string) => {
    setBusy(true);
    setError("");
    try {
      const config = await api<ConfigStatus>("/api/config", {
        method: "PATCH",
        body: JSON.stringify({ tts: { model: modelId, voice: "" } }),
      });
      dispatch({ type: "configStatus", config });
      const targetModel = models.find((m) => m.id === modelId);
      const stillSupported = Boolean(bot.voice && targetModel?.voices.some((v) => v.id === bot.voice));
      if (!stillSupported) onPatch({ voice: "" });
    } catch (err) {
      setError(err instanceof Error ? err.message : dtVoicePet("voice.saveModelFailed"));
    } finally {
      setBusy(false);
    }
  };

  const previewSample = (voiceId?: string) => {
    const targetId = voiceId || resolved.effectiveVoiceId;
    if (!targetId) return;
    if (speech.status !== "idle" && previewingVoiceId === targetId) {
      speaker.stop();
      setPreviewingVoiceId(null);
      return;
    }
    setError("");
    setPreviewingVoiceId(targetId);
    const botTitle = bot.name?.trim() || "DoneBot";
    const sampleText = dtVoicePet("voice.previewSample", { bot: botTitle });
    void speaker.speak(sampleText, { botId: bot.id, voiceId: targetId }).catch((err) => {
      setPreviewingVoiceId(null);
      setError(err instanceof Error ? err.message : dtVoicePet("voice.previewFailed"));
    });
  };

  const defaultVoiceLabel = resolved.defaultVoiceId
    ? dtVoicePet("voice.defaultWithName", {
      voice: formatDoneBotVoiceLabel(resolved.defaultVoiceId, voices.find((v) => v.id === resolved.defaultVoiceId)),
    })
    : dtVoicePet("voice.default");

  const effectiveDesc = resolved.effectiveVoiceId
    ? formatDoneBotVoiceDescription(resolved.effectiveVoiceId, resolved.effectiveDescriptor)
    : "";

  return (
    <div className="rounded-xl bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[15px] font-medium text-ink">{dtVoicePet("voice.sectionTitle")}</p>
        {cloudAsrEnabled && (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/12 px-2 py-0.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
            {dtVoicePet("voice.realtimeBadge")}
          </span>
        )}
      </div>
      <p className="mt-1 text-[13px] text-ink-secondary">
        {dtVoicePet("voice.sectionSubtitle")}
      </p>

      <label className="mt-4 block text-[13px] text-ink-secondary">
        {dtVoicePet("voice.modelLabel")}
        <Select
          aria-label={dtVoicePet("voice.modelLabel")}
          className="mt-1 w-full"
          value={selected?.id ?? ""}
          disabled={busy || workspaceConfigurationLocked || !models.length}
          onChange={(event) => void saveModel(event.target.value)}
        >
          {!models.length && <option value="">{dtVoicePet("voice.noModels")}</option>}
          {models.map((model) => (
            <option key={model.id} value={model.id}>
              {formatDoneBotSpeechModelName(model.id, model.displayName)}
            </option>
          ))}
        </Select>
      </label>

      <label className="mt-3 block text-[13px] text-ink-secondary">
        {dtVoicePet("voice.voiceLabel")}
        <Select
          aria-label={dtVoicePet("voice.voiceLabel")}
          className="mt-1 w-full"
          value={resolved.isFallback ? (bot.voice ?? "") : resolved.selectedVoiceId}
          disabled={busy || !voices.length}
          onChange={(event) => onPatch({ voice: event.target.value })}
        >
          <option value="">{defaultVoiceLabel}</option>
          {resolved.isFallback && resolved.unavailableSavedVoice && (
            <option value={resolved.unavailableSavedVoice} disabled>
              {dtVoicePet("voice.savedUnavailableOption", {
                voice: formatDoneBotVoiceLabel(resolved.unavailableSavedVoice),
              })}
            </option>
          )}
          {voices.map((voice) => (
            <option key={voice.id} value={voice.id}>
              {formatDoneBotVoiceLabel(voice.id, voice)}{voice.recommended ? dtVoicePet("voice.recommendedSuffix") : ""}
            </option>
          ))}
        </Select>
      </label>

      {resolved.isFallback && resolved.unavailableSavedVoice && resolved.defaultVoiceId && (
        <p className="mt-2 rounded-lg bg-amber-500/10 px-2.5 py-1.5 text-[12px] leading-relaxed text-amber-700 dark:text-amber-300">
          {dtVoicePet("voice.savedUnavailableNotice", {
            saved: formatDoneBotVoiceLabel(resolved.unavailableSavedVoice),
            fallback: formatDoneBotVoiceLabel(resolved.defaultVoiceId, voices.find((v) => v.id === resolved.defaultVoiceId)),
          })}
        </p>
      )}

      {voices.length > 0 && (
        <div className="mt-3 grid grid-cols-1 gap-1.5 sm:grid-cols-2" role="radiogroup" aria-label={dtVoicePet("voice.listAria")}>
          {voices.map((voice) => {
            const isSelected = resolved.selectedVoiceId === voice.id
              || (!resolved.selectedVoiceId && !resolved.isFallback && resolved.effectiveVoiceId === voice.id);
            const isThisPreviewing = previewingVoiceId === voice.id && speech.status !== "idle";
            const isThisPreparing = previewingVoiceId === voice.id && speech.status === "preparing";
            const gLabel = genderLabel(voice.gender);
            const displayName = formatDoneBotVoiceName(voice.id, voice);
            const displayDesc = formatDoneBotVoiceDescription(voice.id, voice);
            const previewLabel = dtVoicePet("voice.previewVoiceAria", { voice: displayName });

            return (
              <div
                key={voice.id}
                role="radio"
                aria-checked={isSelected}
                tabIndex={0}
                onClick={() => {
                  if (!busy) onPatch({ voice: voice.id });
                }}
                onKeyDown={(event) => {
                  if (!busy && (event.key === "Enter" || event.key === " ")) {
                    event.preventDefault();
                    onPatch({ voice: voice.id });
                  }
                }}
                className={cn(
                  "flex cursor-pointer items-center justify-between gap-2 rounded-lg border px-2.5 py-2 transition-colors",
                  isSelected
                    ? "border-accent bg-accent/10 text-ink"
                    : "border-hairline/60 bg-inset/50 text-ink hover:bg-raised/70",
                )}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="truncate text-[13px] font-medium text-ink">
                      {displayName}
                    </span>
                    {gLabel && (
                      <span className="rounded bg-ink/[0.07] px-1.5 py-0.5 text-[10px] text-ink-secondary">
                        {gLabel}
                      </span>
                    )}
                    {voice.recommended && (
                      <span className="rounded bg-accent/15 px-1.5 py-0.5 text-[10px] font-medium text-accent">
                        {dtVoicePet("voice.recommended")}
                      </span>
                    )}
                  </div>
                  {displayDesc && (
                    <p className="mt-0.5 line-clamp-1 text-[11px] text-ink-secondary">
                      {displayDesc}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  aria-label={previewLabel}
                  title={isThisPreviewing ? dtVoicePet("voice.stopPreview") : previewLabel}
                  disabled={speech.status === "preparing" && !isThisPreparing}
                  onClick={(event) => {
                    event.stopPropagation();
                    previewSample(voice.id);
                  }}
                  className={cn(
                    "flex size-7 shrink-0 items-center justify-center rounded-md transition-colors",
                    isThisPreviewing
                      ? "bg-accent text-accent-ink"
                      : "bg-control text-ink-secondary hover:bg-raised-hover hover:text-ink",
                  )}
                >
                  {isThisPreparing ? (
                    <Loader2 size={13} className="animate-spin" />
                  ) : isThisPreviewing ? (
                    <Square size={11} />
                  ) : (
                    <Volume2 size={13} />
                  )}
                </button>
              </div>
            );
          })}
        </div>
      )}

      <div className="mt-3 flex items-center gap-2">
        <button
          type="button"
          className="ui-button inline-flex items-center gap-1.5"
          disabled={!voices.length || speech.status === "preparing"}
          onClick={() => previewSample(resolved.effectiveVoiceId)}
        >
          {speech.status === "preparing" ? (
            <Loader2 size={13} className="animate-spin" />
          ) : speech.status === "speaking" ? (
            <Square size={11} />
          ) : (
            <Volume2 size={13} />
          )}
          {speech.status === "speaking" ? dtVoicePet("voice.stopPreview") : dtVoicePet("voice.previewButton")}
        </button>
        {effectiveDesc && (
          <span className="truncate text-[12px] text-ink-tertiary">
            {dtVoicePet("voice.currentVoice", {
              voice: formatDoneBotVoiceLabel(resolved.effectiveVoiceId, resolved.effectiveDescriptor),
            })}
          </span>
        )}
      </div>

      {([
        [dtVoicePet("voice.toggleSpeakReplies"), "speakReplies", bot.speakReplies === true],
        [dtVoicePet("voice.toggleVoiceNotes"), "voiceNotes", bot.voiceNotes !== false],
        [dtVoicePet("voice.toggleEveryReply"), "voiceNoteEveryReply", bot.voiceNoteEveryReply ?? state.config?.tts?.everyReply ?? false],
      ] as const).map(([label, key, checked]) => (
        <div key={key} className="mt-4 flex items-center justify-between gap-4 text-[13px] text-ink">
          <span>{label}</span>
          <Switch checked={checked} aria-label={label} onClick={() => onPatch({ [key]: !checked })} />
        </div>
      ))}

      {error && <p role="alert" className="mt-3 text-[13px] text-danger">{error}</p>}
    </div>
  );
}
