import { useEffect, useRef, useState } from "react";
import {
  DEFAULT_DONEBOT_TURN_LIMITS,
  MAX_DONEBOT_TURN_STEPS,
  MAX_DONEBOT_TURN_TOOL_CALLS,
  MIN_DONEBOT_TURN_STEPS,
  MIN_DONEBOT_TURN_TOOL_CALLS,
  type DoneBotTurnLimits,
} from "../../shared/donebot";
import { api } from "@/state/api";
import { Card, SettingRow } from "@/components/SettingsPrimitives";
import { dtSettings } from "./i18n/settings";

function parseWholeNumber(raw: string): number | null {
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const parsed = Number(trimmed);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

export function TurnLimitsSettings({ simple = false }: { simple?: boolean }) {
  const [saved, setSaved] = useState<DoneBotTurnLimits | null>(null);
  const [available, setAvailable] = useState(true);
  const [stepsDraft, setStepsDraft] = useState(String(DEFAULT_DONEBOT_TURN_LIMITS.maxSteps));
  const [toolCallsDraft, setToolCallsDraft] = useState(String(DEFAULT_DONEBOT_TURN_LIMITS.maxToolCalls));
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: "saved" | "error"; text: string } | null>(null);
  const epoch = useRef(0);

  useEffect(() => {
    const generation = ++epoch.current;
    void api<DoneBotTurnLimits>("/api/donebot/turn-limits")
      .then((result) => {
        if (generation !== epoch.current) return;
        setSaved(result);
        setStepsDraft(String(result.maxSteps));
        setToolCallsDraft(String(result.maxToolCalls));
      })
      .catch(() => {
        if (generation === epoch.current) setAvailable(false);
      });
    return () => { epoch.current += 1; };
  }, []);

  if (!available || !saved) return null;

  const parsedSteps = parseWholeNumber(stepsDraft);
  const parsedToolCalls = parseWholeNumber(toolCallsDraft);
  const dirty = parsedSteps !== saved.maxSteps || parsedToolCalls !== saved.maxToolCalls;
  const isCustom = saved.maxSteps !== DEFAULT_DONEBOT_TURN_LIMITS.maxSteps
    || saved.maxToolCalls !== DEFAULT_DONEBOT_TURN_LIMITS.maxToolCalls;

  const commit = async (next: DoneBotTurnLimits, reset = false) => {
    const generation = ++epoch.current;
    setBusy(true);
    setFeedback(null);
    try {
      const updated = await api<DoneBotTurnLimits>("/api/donebot/turn-limits", {
        method: "PUT",
        body: JSON.stringify(next),
      });
      if (generation !== epoch.current) return;
      setSaved(updated);
      setStepsDraft(String(updated.maxSteps));
      setToolCallsDraft(String(updated.maxToolCalls));
      setFeedback({
        kind: "saved",
        text: reset
          ? dtSettings("turnLimits.resetSaved", { steps: updated.maxSteps, tools: updated.maxToolCalls })
          : dtSettings("turnLimits.saved", { steps: updated.maxSteps, tools: updated.maxToolCalls }),
      });
    } catch (error) {
      if (generation === epoch.current) {
        setFeedback({
          kind: "error",
          text: error instanceof Error ? error.message : dtSettings("turnLimits.saveFailed"),
        });
      }
    } finally {
      if (generation === epoch.current) setBusy(false);
    }
  };

  const handleSave = () => {
    if (parsedSteps === null || parsedSteps < MIN_DONEBOT_TURN_STEPS || parsedSteps > MAX_DONEBOT_TURN_STEPS) {
      setFeedback({
        kind: "error",
        text: dtSettings("turnLimits.stepsRange", { min: MIN_DONEBOT_TURN_STEPS, max: MAX_DONEBOT_TURN_STEPS }),
      });
      return;
    }
    if (
      parsedToolCalls === null
      || parsedToolCalls < MIN_DONEBOT_TURN_TOOL_CALLS
      || parsedToolCalls > MAX_DONEBOT_TURN_TOOL_CALLS
    ) {
      setFeedback({
        kind: "error",
        text: dtSettings("turnLimits.toolsRange", { min: MIN_DONEBOT_TURN_TOOL_CALLS, max: MAX_DONEBOT_TURN_TOOL_CALLS }),
      });
      return;
    }
    if (parsedToolCalls < parsedSteps) {
      setFeedback({ kind: "error", text: dtSettings("turnLimits.toolsLtSteps") });
      return;
    }
    void commit({ maxSteps: parsedSteps, maxToolCalls: parsedToolCalls });
  };

  const row = (
    <SettingRow
      title={dtSettings("turnLimits.rowTitle")}
      subtitle={
        feedback ? (
          <span className={feedback.kind === "error" ? "text-danger" : "text-ink-secondary"}>
            {feedback.text}
          </span>
        ) : (
          dtSettings("turnLimits.rowSubtitle", {
            steps: DEFAULT_DONEBOT_TURN_LIMITS.maxSteps,
            tools: DEFAULT_DONEBOT_TURN_LIMITS.maxToolCalls,
          })
        )
      }
    >
      <div className="flex flex-wrap items-center justify-end gap-2">
        <label className="flex items-center gap-1.5 text-[12px] text-ink-secondary">
          <span>{dtSettings("turnLimits.stepsLabel")}</span>
          <input
            type="number"
            inputMode="numeric"
            min={MIN_DONEBOT_TURN_STEPS}
            max={MAX_DONEBOT_TURN_STEPS}
            aria-label={dtSettings("turnLimits.stepsAria")}
            value={stepsDraft}
            disabled={busy}
            onChange={(event) => {
              setStepsDraft(event.target.value);
              if (feedback) setFeedback(null);
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                if (dirty && !busy) handleSave();
              }
            }}
            className="h-8 w-[76px] rounded-full border border-hairline bg-app px-2.5 text-center text-[13px] text-ink focus:border-ink/40 focus:outline-none"
          />
        </label>
        <label className="flex items-center gap-1.5 text-[12px] text-ink-secondary">
          <span>{dtSettings("turnLimits.toolsLabel")}</span>
          <input
            type="number"
            inputMode="numeric"
            min={MIN_DONEBOT_TURN_TOOL_CALLS}
            max={MAX_DONEBOT_TURN_TOOL_CALLS}
            aria-label={dtSettings("turnLimits.toolsAria")}
            value={toolCallsDraft}
            disabled={busy}
            onChange={(event) => {
              setToolCallsDraft(event.target.value);
              if (feedback) setFeedback(null);
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                if (dirty && !busy) handleSave();
              }
            }}
            className="h-8 w-[84px] rounded-full border border-hairline bg-app px-2.5 text-center text-[13px] text-ink focus:border-ink/40 focus:outline-none"
          />
        </label>
        <button
          type="button"
          disabled={busy || !dirty}
          onClick={handleSave}
          className="ui-button ui-button-primary shrink-0 disabled:opacity-40"
        >
          {dtSettings("common.save")}
        </button>
        {isCustom && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void commit(DEFAULT_DONEBOT_TURN_LIMITS, true)}
            className="ui-button shrink-0"
          >
            {dtSettings("turnLimits.reset")}
          </button>
        )}
      </div>
    </SettingRow>
  );

  if (simple) return row;
  return (
    <Card title={dtSettings("turnLimits.cardTitle")} subtitle={dtSettings("turnLimits.cardSubtitle")}>
      {row}
    </Card>
  );
}
