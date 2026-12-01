import { useEffect, useMemo, useState } from "react";
import type { DoneBotVoiceCapabilities } from "../../shared/donebot";
import { Select } from "@/components/Select";
import { Card, SettingRow, Switch } from "@/components/SettingsPrimitives";
import { dtVoicePet } from "@/donebot/i18n/voice-pet";
import { formatDoneBotSpeechModelName, loadDoneBotVoiceCapabilities } from "@/donebot/voice/voices";
import { api, useStore, type ConfigStatus } from "@/state/store";

export function DoneBotGlobalVoiceSettings() {
  const { state, dispatch } = useStore();
  const [capabilities, setCapabilities] = useState<DoneBotVoiceCapabilities | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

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
  const cloudAsrEnabled = Boolean(
    capabilities?.asr.available
    || state.config?.asr?.ready
    || state.config?.tts?.asrAvailable,
  );
  const everyReply = state.config?.tts?.everyReply === true;

  const patchTts = async (patch: Record<string, unknown>, fallbackError: string) => {
    setBusy(true);
    setError("");
    try {
      const config = await api<ConfigStatus>("/api/config", {
        method: "PATCH",
        body: JSON.stringify({ tts: patch }),
      });
      dispatch({ type: "configStatus", config });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : fallbackError);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card
      title={dtVoicePet("voice.global.title")}
      subtitle={dtVoicePet("voice.global.subtitle")}
    >
      <div className="flex flex-col divide-y divide-hairline/40" data-donebot-global-voice="">
        {cloudAsrEnabled && (
          <div className="pb-3">
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/12 px-2.5 py-0.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
              {dtVoicePet("voice.realtimeBadge")}
            </span>
          </div>
        )}
        <SettingRow
          title={dtVoicePet("voice.global.modelTitle")}
          subtitle={dtVoicePet("voice.global.modelSubtitle")}
        >
          <Select
            size="sm"
            aria-label={dtVoicePet("voice.global.modelTitle")}
            className="w-full max-w-[240px]"
            value={selected?.id ?? ""}
            disabled={busy || !models.length}
            onChange={(event) => void patchTts(
              { model: event.target.value, voice: state.config?.tts?.voice ?? "" },
              dtVoicePet("voice.saveModelFailed"),
            )}
          >
            {!models.length && <option value="">{dtVoicePet("voice.noModels")}</option>}
            {models.map((model) => (
              <option key={model.id} value={model.id}>
                {formatDoneBotSpeechModelName(model.id, model.displayName)}
              </option>
            ))}
          </Select>
        </SettingRow>
        <SettingRow
          title={dtVoicePet("voice.global.everyReplyTitle")}
          subtitle={dtVoicePet("voice.global.everyReplySubtitle")}
        >
          <Switch
            checked={everyReply}
            disabled={busy}
            aria-label={dtVoicePet("voice.global.everyReplyTitle")}
            onClick={() => void patchTts({ everyReply: !everyReply }, dtVoicePet("voice.saveReplyFailed"))}
          />
        </SettingRow>
      </div>
      {error && <p role="alert" className="mt-3 text-[13px] text-danger">{error}</p>}
    </Card>
  );
}
