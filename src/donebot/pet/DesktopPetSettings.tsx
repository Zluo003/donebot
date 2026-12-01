import { useEffect, useMemo, useState } from "react";
import type { DoneBotVoiceCapabilities, DoneBotVoiceDescriptor } from "../../../shared/donebot";
import { Select } from "@/components/Select";
import { Card, SettingRow, Switch } from "@/components/SettingsPrimitives";
import { dtVoicePet } from "@/donebot/i18n/voice-pet";
import {
  formatDoneBotVoiceDescription,
  formatDoneBotVoiceLabel,
  genderLabel,
  loadDoneBotVoiceCapabilities,
  resolveVoiceSelection,
} from "@/donebot/voice/voices";
import { speaker } from "@/lib/tts";
import { useSpeech } from "@/lib/tts/useSpeech";
import { api, persistBotUpdate, useStore } from "@/state/store";
import {
  buildWakePhrase,
  MAX_WAKE_WORD_LENGTH,
  MIN_WAKE_WORD_CHARS,
  pickWakeReply,
  resolveChiefCoordinatorBot,
  resolveUserAddressTitle,
  sanitizeWakeWord,
  wakeWordCoreChars,
} from "./pet-protocol";

type WakeWordNotice =
  | { kind: "error"; type: "tooShort" }
  | { kind: "saved"; type: "saved" | "reset"; phrase: string };

export function DesktopPetSettings({ simple = false }: { simple?: boolean }) {
  const bridge = window.ogb?.desktopPet;
  const { state: storeState, dispatch } = useStore();
  const [state, setState] = useState<DesktopPetState | null>(null);
  const [saving, setSaving] = useState(false);
  const [capabilities, setCapabilities] = useState<DoneBotVoiceCapabilities | null>(null);
  const [savingVoice, setSavingVoice] = useState(false);
  const [wakeWordDraft, setWakeWordDraft] = useState("");
  const [wakeWordStatus, setWakeWordStatus] = useState<WakeWordNotice | null>(null);
  const speech = useSpeech();

  const chief = useMemo(
    () => resolveChiefCoordinatorBot(storeState.bots ?? []),
    [storeState.bots],
  );
  const defaultWakePhrase = buildWakePhrase(chief?.name);
  const savedWakeWord = sanitizeWakeWord(state?.wakeWord);
  const wakePhrase = buildWakePhrase(chief?.name, savedWakeWord);
  const userTitle = resolveUserAddressTitle(chief?.soul, storeState.config?.profile?.name);

  useEffect(() => {
    if (!bridge) return;
    let mounted = true;
    void bridge.state().then((next) => {
      if (mounted) {
        setState(next);
        setWakeWordDraft(sanitizeWakeWord(next.wakeWord));
      }
    }).catch(() => {});
    const off = bridge.onState((next) => {
      if (mounted) {
        setState(next);
        setWakeWordDraft(sanitizeWakeWord(next.wakeWord));
      }
    });
    return () => {
      mounted = false;
      off();
    };
  }, [bridge]);

  useEffect(() => {
    if (!state?.enabled) return;
    let alive = true;
    void loadDoneBotVoiceCapabilities(api, storeState.config?.tts?.model)
      .then((next) => {
        if (alive) setCapabilities(next);
      })
      .catch(() => {});
    return () => { alive = false; };
  }, [state?.enabled, storeState.config?.tts?.model, storeState.config?.donebot?.user?.id]);

  const activeModel = useMemo(() => {
    const models = capabilities?.tts.models ?? [];
    return models.find((m) => m.id === storeState.config?.tts?.model)
      ?? models.find((m) => m.id === capabilities?.tts.model)
      ?? models[0];
  }, [capabilities, storeState.config?.tts?.model]);

  const voices: readonly DoneBotVoiceDescriptor[] = activeModel?.voices ?? [];
  const resolvedVoice = useMemo(
    () => resolveVoiceSelection(chief?.voice, voices, activeModel?.defaultVoice),
    [chief?.voice, voices, activeModel?.defaultVoice],
  );
  const cloudAsrEnabled = Boolean(
    capabilities?.asr.available
    || storeState.config?.asr?.ready
    || storeState.config?.tts?.asrAvailable,
  );

  if (!bridge || !state?.available) return null;

  const update = (patch: Partial<DesktopPetConfig>, onDone?: (next: DesktopPetState) => void) => {
    setSaving(true);
    void bridge.set(patch)
      .then((next) => {
        setState(next);
        onDone?.(next);
      })
      .catch(() => {})
      .finally(() => setSaving(false));
  };

  const normalizedDraft = sanitizeWakeWord(wakeWordDraft);
  const wakeWordDirty = normalizedDraft !== savedWakeWord;

  const saveWakeWord = () => {
    if (normalizedDraft && wakeWordCoreChars(normalizedDraft).length < MIN_WAKE_WORD_CHARS) {
      setWakeWordStatus({ kind: "error", type: "tooShort" });
      return;
    }
    setWakeWordStatus(null);
    update({ wakeWord: normalizedDraft }, (next) => {
      const effective = buildWakePhrase(chief?.name, next.wakeWord);
      setWakeWordDraft(sanitizeWakeWord(next.wakeWord));
      setWakeWordStatus({
        kind: "saved",
        type: next.wakeWord ? "saved" : "reset",
        phrase: effective,
      });
    });
  };

  const resetWakeWord = () => {
    setWakeWordStatus(null);
    setWakeWordDraft("");
    update({ wakeWord: "" }, (next) => {
      const effective = buildWakePhrase(chief?.name, next.wakeWord);
      setWakeWordDraft("");
      setWakeWordStatus({ kind: "saved", type: "reset", phrase: effective });
    });
  };

  const updateChiefVoice = async (voice: string) => {
    if (!chief) return;
    setSavingVoice(true);
    try {
      const saved = await persistBotUpdate(chief.id, { voice }, AbortSignal.timeout(10_000));
      dispatch({ type: "botPatched", bot: saved });
    } catch {
      // Keep previous voice on failure.
    } finally {
      setSavingVoice(false);
    }
  };

  const activeVoiceDesc = resolvedVoice.effectiveDescriptor;
  const activeVoiceDescText = resolvedVoice.effectiveVoiceId
    ? formatDoneBotVoiceDescription(resolvedVoice.effectiveVoiceId, activeVoiceDesc)
    : "";
  const activeVoiceSubtitle = activeVoiceDescText
    ? `${genderLabel(activeVoiceDesc?.gender) ? `${genderLabel(activeVoiceDesc?.gender)} · ` : ""}${activeVoiceDescText}`
    : dtVoicePet("pet.settings.chiefVoiceSubtitle");
  const wakeWordStatusText = wakeWordStatus
    ? wakeWordStatus.type === "tooShort"
      ? dtVoicePet("pet.settings.customWakeTooShort", { min: MIN_WAKE_WORD_CHARS })
      : wakeWordStatus.type === "saved"
        ? dtVoicePet("pet.settings.customWakeSaved", { phrase: wakeWordStatus.phrase })
        : dtVoicePet("pet.settings.customWakeReset", { phrase: wakeWordStatus.phrase })
    : null;
  const idleWakeReply = pickWakeReply(userTitle, false, 0);
  const busyWakeReply = pickWakeReply(userTitle, true, 0);

  const rows = (
    <>
      <SettingRow
        title={dtVoicePet("pet.settings.title")}
        subtitle={dtVoicePet("pet.settings.rowSubtitle")}
      >
        <Switch
          checked={state.enabled}
          disabled={saving}
          aria-label={dtVoicePet("pet.settings.enableAria")}
          onClick={() => update({ enabled: !state.enabled })}
        />
      </SettingRow>

      {state.enabled && (
        <>
          <SettingRow
            title={dtVoicePet("pet.settings.replyModeTitle")}
            subtitle={dtVoicePet("pet.settings.replyModeSubtitle")}
          >
            <Select
              size="sm"
              variant={simple ? "ghost" : "field"}
              className={simple ? undefined : "w-full max-w-[200px]"}
              aria-label={dtVoicePet("pet.settings.replyModeTitle")}
              value={state.replyMode}
              disabled={saving}
              onChange={(event) => update({ replyMode: event.target.value === "text" ? "text" : "tts" })}
            >
              <option value="tts">{dtVoicePet("pet.settings.replyModeTts")}</option>
              <option value="text">{dtVoicePet("pet.settings.replyModeText")}</option>
            </Select>
          </SettingRow>

          {chief && voices.length > 0 && (
            <SettingRow
              title={dtVoicePet("pet.settings.chiefVoiceTitle")}
              subtitle={
                resolvedVoice.isFallback && resolvedVoice.unavailableSavedVoice
                  ? dtVoicePet("pet.settings.chiefVoiceFallback", {
                    saved: formatDoneBotVoiceLabel(resolvedVoice.unavailableSavedVoice),
                    fallback: formatDoneBotVoiceLabel(resolvedVoice.defaultVoiceId, activeVoiceDesc),
                  })
                  : activeVoiceSubtitle
              }
            >
              <div className="flex items-center gap-2">
                <Select
                  size="sm"
                  variant={simple ? "ghost" : "field"}
                  className={simple ? undefined : "w-[200px]"}
                  aria-label={dtVoicePet("pet.settings.chiefVoiceTitle")}
                  value={resolvedVoice.isFallback ? "" : (chief.voice ?? "")}
                  disabled={savingVoice}
                  onChange={(event) => void updateChiefVoice(event.target.value)}
                >
                  <option value="">
                    {resolvedVoice.defaultVoiceId
                      ? dtVoicePet("voice.defaultShortWithName", {
                        voice: formatDoneBotVoiceLabel(
                          resolvedVoice.defaultVoiceId,
                          voices.find((v) => v.id === resolvedVoice.defaultVoiceId),
                        ),
                      })
                      : dtVoicePet("voice.default")}
                  </option>
                  {voices.map((v) => (
                    <option key={v.id} value={v.id}>
                      {formatDoneBotVoiceLabel(v.id, v)}{v.recommended ? dtVoicePet("voice.recommendedSuffix") : ""}
                    </option>
                  ))}
                </Select>
                <button
                  type="button"
                  disabled={speech.status === "preparing"}
                  onClick={() =>
                    void speaker
                      .speak(idleWakeReply, {
                        botId: chief.id,
                        voiceId: resolvedVoice.effectiveVoiceId || undefined,
                      })
                      .catch(() => {})
                  }
                  className="ui-button shrink-0"
                >
                  {dtVoicePet("voice.previewShort")}
                </button>
              </div>
            </SettingRow>
          )}

          <SettingRow
            title={dtVoicePet("pet.settings.voiceWakeTitle", { wakePhrase })}
            subtitle={
              dtVoicePet("pet.settings.voiceWakeSubtitle", {
                wakePhrase,
                idleReply: idleWakeReply,
                busyReply: busyWakeReply,
              })
              + (cloudAsrEnabled ? ` ${dtVoicePet("pet.settings.voiceWakeCloudSuffix")}` : "")
            }
          >
            <Switch
              checked={state.voiceMode}
              disabled={saving}
              aria-label={dtVoicePet("pet.settings.voiceWakeAria")}
              onClick={() => update({ voiceMode: !state.voiceMode })}
            />
          </SettingRow>

          <SettingRow
            title={dtVoicePet("pet.settings.customWakeTitle")}
            subtitle={
              wakeWordStatus && wakeWordStatusText ? (
                <span className={wakeWordStatus.kind === "error" ? "text-danger" : "text-ink-secondary"}>
                  {wakeWordStatusText}
                </span>
              ) : (
                dtVoicePet("pet.settings.customWakeHint", { defaultPhrase: defaultWakePhrase })
              )
            }
          >
            <div className="flex flex-wrap items-center justify-end gap-2">
              <input
                type="text"
                aria-label={dtVoicePet("pet.settings.customWakeTitle")}
                maxLength={MAX_WAKE_WORD_LENGTH}
                placeholder={defaultWakePhrase}
                value={wakeWordDraft}
                disabled={saving}
                onChange={(event) => {
                  setWakeWordDraft(event.target.value);
                  if (wakeWordStatus) setWakeWordStatus(null);
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    if (wakeWordDirty && !saving) saveWakeWord();
                  }
                }}
                className="h-8 w-[168px] rounded-full border border-hairline bg-app px-3 text-[13px] text-ink placeholder:text-ink-secondary/60 focus:border-ink/40 focus:outline-none"
              />
              <button
                type="button"
                disabled={saving || !wakeWordDirty}
                onClick={saveWakeWord}
                className="ui-button ui-button-primary shrink-0 disabled:opacity-40"
              >
                {dtVoicePet("pet.settings.save")}
              </button>
              {savedWakeWord && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={resetWakeWord}
                  className="ui-button shrink-0"
                >
                  {dtVoicePet("pet.settings.resetDefault")}
                </button>
              )}
            </div>
          </SettingRow>

          <SettingRow
            title={dtVoicePet("pet.settings.autoAnnounceTitle")}
            subtitle={dtVoicePet("pet.settings.autoAnnounceSubtitle", {
              example: dtVoicePet("pet.settings.autoAnnounceExample", { title: userTitle }),
            })}
          >
            <Switch
              checked={state.autoAnnounceReports}
              disabled={saving}
              aria-label={dtVoicePet("pet.settings.autoAnnounceTitle")}
              onClick={() => update({ autoAnnounceReports: !state.autoAnnounceReports })}
            />
          </SettingRow>

          <SettingRow
            title={dtVoicePet("pet.settings.hideFullscreenTitle")}
            subtitle={dtVoicePet("pet.settings.hideFullscreenSubtitle")}
          >
            <Switch
              checked={state.hideInFullscreen}
              disabled={saving}
              aria-label={dtVoicePet("pet.settings.hideFullscreenTitle")}
              onClick={() => update({ hideInFullscreen: !state.hideInFullscreen })}
            />
          </SettingRow>
        </>
      )}
    </>
  );

  if (simple) return rows;
  return (
    <Card title={dtVoicePet("pet.settings.title")} subtitle={dtVoicePet("pet.settings.cardSubtitle")}>
      {rows}
    </Card>
  );
}
