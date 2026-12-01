import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  BellOff,
  Loader2,
  Play,
  Plus,
  RotateCcw,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import type { OpcHeartbeatConfig } from "../../shared/donebot-opc";
import { cn } from "@/lib/cn";
import { Select } from "@/components/Select";
import { Switch } from "@/components/SettingsPrimitives";
import type { Bot } from "@/state/store";
import { opcApi } from "./opc-api";
import { formatOpcInterval, formatOpcTimeWithSeconds, opcT } from "./i18n/opc";

const INTERVAL_PRESET_MINUTES = [30, 60, 120, 360, 1440] as const;

export function OpcHeartbeatPanel({
  bots,
  compact = false,
  variant = "default",
}: {
  bots: Bot[];
  compact?: boolean;
  variant?: "default" | "editorial";
}) {
  const [items, setItems] = useState<OpcHeartbeatConfig[]>([]);
  const [creating, setCreating] = useState(false);
  const [botId, setBotId] = useState(bots[0]?.id ?? "");
  const [name, setName] = useState("");
  const [prompt, setPrompt] = useState("");
  const [intervalMinutes, setIntervalMinutes] = useState(60);
  const [silentWhenOk, setSilentWhenOk] = useState(true);
  const [maxFailures, setMaxFailures] = useState(3);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!botId && bots[0]) setBotId(bots[0].id);
  }, [botId, bots]);

  const load = useCallback(async () => {
    try {
      setItems(await opcApi.listHeartbeats());
    } catch {
      // Quietly degrade in restricted workspaces.
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!botId || !name.trim() || !prompt.trim()) return;
    setBusyId("create");
    setError("");
    try {
      const created = await opcApi.createHeartbeat({
        botId,
        name: name.trim(),
        prompt: prompt.trim(),
        intervalMinutes,
        silentWhenOk,
        maxConsecutiveFailures: maxFailures,
      });
      setItems(prev => [created, ...prev]);
      setName("");
      setPrompt("");
      setCreating(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : opcT("heartbeat.createFailed"));
    } finally {
      setBusyId(null);
    }
  };

  const handleToggle = async (hb: OpcHeartbeatConfig) => {
    setBusyId(`toggle:${hb.id}`);
    setError("");
    try {
      const updated = await opcApi.updateHeartbeat(hb.id, { enabled: !hb.enabled });
      setItems(prev => prev.map(x => (x.id === hb.id ? updated : x)));
    } catch (err) {
      setError(err instanceof Error ? err.message : opcT("heartbeat.toggleFailed"));
    } finally {
      setBusyId(null);
    }
  };

  const handleRunNow = async (hb: OpcHeartbeatConfig) => {
    setBusyId(`run:${hb.id}`);
    setError("");
    try {
      const res = await opcApi.runHeartbeatNow(hb.id);
      setItems(prev => prev.map(x => (x.id === hb.id ? res.heartbeat : x)));
      if (!res.ok && res.error) setError(res.error);
    } catch (err) {
      setError(err instanceof Error ? err.message : opcT("heartbeat.runFailed"));
    } finally {
      setBusyId(null);
    }
  };

  const handleResetBreaker = async (hb: OpcHeartbeatConfig) => {
    setBusyId(`reset:${hb.id}`);
    setError("");
    try {
      const res = await opcApi.resetCircuitBreaker(hb.id, true);
      setItems(prev => prev.map(x => (x.id === hb.id ? res.heartbeat : x)));
    } catch (err) {
      setError(err instanceof Error ? err.message : opcT("heartbeat.resetFailed"));
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (hb: OpcHeartbeatConfig) => {
    setBusyId(`del:${hb.id}`);
    try {
      await opcApi.deleteHeartbeat(hb.id);
      setItems(prev => prev.filter(x => x.id !== hb.id));
    } finally {
      setBusyId(null);
    }
  };

  if (bots.length === 0) return null;

  const isEditorial = variant === "editorial";

  return (
    <section
      aria-label={opcT("heartbeat.sectionTitle")}
      className={cn(
        "space-y-3",
        isEditorial ? "" : compact ? "rounded-2xl bg-card p-4 ring-[0.5px] ring-hairline/70" : "mb-6",
      )}
    >
      <div
        className={cn(
          "flex flex-wrap items-center justify-between gap-2",
          isEditorial ? "border-b border-hairline/50 pb-3" : "px-0.5",
        )}
      >
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            {!isEditorial && <Activity size={15} className="shrink-0 text-accent" aria-hidden="true" />}
            <h2 className={cn("font-semibold text-ink", isEditorial ? "text-[13px] tracking-wide" : "text-[14px]")}>
              {opcT("heartbeat.sectionTitle")}
            </h2>
            {isEditorial && items.length > 0 && (
              <span className="text-[12px] tabular-nums text-ink-tertiary">{items.length}</span>
            )}
          </div>
          {!isEditorial && (
            <p className="mt-0.5 text-[12px] text-ink-tertiary">{opcT("heartbeat.subtitle")}</p>
          )}
        </div>
        <button
          type="button"
          onClick={() => setCreating(v => !v)}
          className={cn(
            "inline-flex items-center gap-1 text-[12px] font-medium transition-colors",
            isEditorial
              ? "rounded-full px-2.5 py-1 text-ink-secondary hover:bg-ink/[0.06] hover:text-ink"
              : compact
                ? "h-7 rounded-lg bg-raised px-2.5 text-ink hover:bg-control"
                : "h-7 rounded-lg bg-card px-2.5 text-ink ring-[0.5px] ring-hairline/60 hover:bg-raised",
          )}
        >
          <Plus size={13} /> {creating ? opcT("heartbeat.collapse") : isEditorial ? opcT("heartbeat.newShort") : opcT("heartbeat.newCheck")}
        </button>
      </div>

      {error && (
        <div role="alert" className="rounded-xl bg-danger/10 px-3.5 py-2 text-[13px] text-danger">
          {error}
        </div>
      )}

      {creating && (
        <form
          onSubmit={handleCreate}
          className={cn(
            "space-y-3 rounded-2xl p-4",
            isEditorial ? "bg-ink/[0.03] ring-[0.5px] ring-hairline/50" : "border border-hairline/50 bg-card",
          )}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block space-y-1">
              <span className="text-[12px] font-medium text-ink-secondary">{opcT("heartbeat.onDutyBot")}</span>
              <Select
                value={botId}
                onChange={(e) => setBotId(e.target.value)}
                className="w-full"
              >
                {bots.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
              </Select>
            </label>
            <label className="block space-y-1">
              <span className="text-[12px] font-medium text-ink-secondary">{opcT("heartbeat.name")}</span>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={opcT("heartbeat.namePlaceholder")}
                className="w-full rounded-xl border border-hairline/70 bg-panel px-3 py-2 text-[13px] text-ink outline-none placeholder:text-ink-tertiary focus:border-accent"
              />
            </label>
          </div>

          <label className="block space-y-1">
            <span className="text-[12px] font-medium text-ink-secondary">{opcT("heartbeat.prompt")}</span>
            <textarea
              required
              rows={2}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder={opcT("heartbeat.promptPlaceholder")}
              className="w-full resize-none rounded-xl border border-hairline/70 bg-panel px-3 py-2 text-[13px] text-ink outline-none placeholder:text-ink-tertiary focus:border-accent"
            />
          </label>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-[12px] text-ink-secondary">{opcT("heartbeat.frequency")}</span>
            {INTERVAL_PRESET_MINUTES.map(minutes => (
              <button
                key={minutes}
                type="button"
                onClick={() => setIntervalMinutes(minutes)}
                className={cn(
                  "rounded-lg px-2.5 py-1 text-[12px] transition-colors",
                  intervalMinutes === minutes ? "bg-accent text-accent-ink font-medium" : "bg-panel text-ink-secondary hover:text-ink",
                )}
              >
                {formatOpcInterval(minutes)}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-hairline/40 pt-3">
            <div className="flex flex-wrap items-center gap-4 text-[12px] text-ink-secondary">
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={silentWhenOk}
                  onChange={(e) => setSilentWhenOk(e.target.checked)}
                  className="rounded border-hairline accent-accent"
                />
                <BellOff size={13} className="text-ink-tertiary" />
                {opcT("heartbeat.silentWhenOk")}
              </label>
              <label className="flex items-center gap-1.5">
                <ShieldAlert size={13} className="text-ink-tertiary" />
                {opcT("heartbeat.breakerPrefix")}
                <input
                  type="number"
                  min={2}
                  max={10}
                  value={maxFailures}
                  onChange={(e) => setMaxFailures(Math.max(2, Math.min(10, Number(e.target.value) || 3)))}
                  className="w-12 rounded-md border border-hairline/70 bg-panel px-1.5 py-0.5 text-center tabular-nums text-ink"
                />
                {opcT("heartbeat.breakerSuffix")}
              </label>
            </div>
            <button
              type="submit"
              disabled={busyId === "create"}
              className={cn(
                "inline-flex h-8 items-center gap-1.5 rounded-full px-4 text-[13px] font-medium transition-opacity hover:opacity-85 disabled:opacity-45",
                isEditorial ? "bg-ink text-app" : "bg-accent text-accent-ink",
              )}
            >
              {busyId === "create" && <Loader2 size={13} className="animate-spin" />}
              {opcT("heartbeat.save")}
            </button>
          </div>
        </form>
      )}

      {items.length === 0 && !creating && isEditorial && (
        <div className="py-2">
          <p className="text-[13px] leading-relaxed text-ink-tertiary">
            {opcT("heartbeat.emptyDesc")}
          </p>
          <button
            type="button"
            onClick={() => setCreating(true)}
            className="mt-3 inline-flex h-8 items-center gap-1.5 rounded-full bg-ink/[0.06] px-3.5 text-[13px] font-medium text-ink transition-colors hover:bg-ink/[0.11]"
          >
            <Plus size={13} /> {opcT("heartbeat.createFirst")}
          </button>
        </div>
      )}

      {items.length > 0 && (
        <ul
          className={cn(
            "divide-y divide-hairline/40",
            isEditorial ? "" : "overflow-hidden rounded-2xl border border-hairline/40 bg-card",
          )}
        >
          {items.map(hb => {
            const tripped = hb.pausedByCircuitBreaker;
            return (
              <li key={hb.id} className={cn("flex items-start gap-3", isEditorial ? "py-3" : "px-4 py-3.5")}>
                <span
                  aria-hidden="true"
                  className={cn(
                    "mt-1.5 size-2 shrink-0 rounded-full",
                    tripped
                      ? "bg-danger"
                      : !hb.enabled
                        ? "bg-ink-tertiary/40"
                        : hb.lastOutcome === "action_needed"
                          ? "bg-amber-500"
                          : "bg-emerald-500",
                  )}
                />
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[14px] font-medium text-ink">{hb.name}</span>
                    <span className="text-[12px] text-ink-tertiary">
                      {hb.botName} · {formatOpcInterval(hb.intervalMinutes)}
                      {hb.silentWhenOk ? opcT("heartbeat.silentTag") : ""}
                    </span>
                  </div>
                  <p className="text-[13px] text-ink-secondary">{hb.prompt}</p>
                  {tripped && (
                    <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[12px] text-danger">
                      <AlertTriangle size={13} className="shrink-0" />
                      <span>{hb.circuitBreakerReason || opcT("heartbeat.trippedFallback")}</span>
                      <button
                        type="button"
                        disabled={busyId !== null}
                        onClick={() => void handleResetBreaker(hb)}
                        className="inline-flex items-center gap-1 rounded-md bg-danger/12 px-2 py-0.5 text-[12px] font-medium text-danger hover:bg-danger/20"
                      >
                        <RotateCcw size={11.5} /> {opcT("heartbeat.resetAndResume")}
                      </button>
                    </div>
                  )}
                  {!tripped && hb.lastSummary && (
                    <div className="text-[12px] text-ink-tertiary">
                      {opcT("heartbeat.lastResult", {
                        time: formatOpcTimeWithSeconds(hb.lastRunAt),
                        summary: hb.lastSummary,
                      })}
                    </div>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    disabled={busyId !== null}
                    onClick={() => void handleRunNow(hb)}
                    title={opcT("heartbeat.runNowTitle")}
                    aria-label={opcT("heartbeat.runNowAria", { name: hb.name })}
                    className="rounded-lg p-1.5 text-ink-secondary hover:bg-raised hover:text-ink disabled:opacity-40"
                  >
                    {busyId === `run:${hb.id}` ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />}
                  </button>
                  <button
                    type="button"
                    disabled={busyId !== null}
                    onClick={() => void handleDelete(hb)}
                    title={opcT("heartbeat.deleteTitle")}
                    aria-label={opcT("heartbeat.deleteAria", { name: hb.name })}
                    className="rounded-lg p-1.5 text-ink-tertiary hover:bg-danger/10 hover:text-danger disabled:opacity-40"
                  >
                    <Trash2 size={14} />
                  </button>
                  <Switch
                    checked={hb.enabled && !tripped}
                    disabled={busyId === `toggle:${hb.id}` || tripped}
                    aria-label={opcT("heartbeat.toggleAria", { name: hb.name })}
                    onClick={() => void handleToggle(hb)}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
