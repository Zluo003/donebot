import { Plus, Trash2 } from "lucide-react";
import type { OpcWorkflowScheduleKind } from "../../shared/donebot-opc";
import { wouldCreateWorkflowCycle } from "../../shared/donebot-opc-graph";
import { Select } from "@/components/Select";
import { Switch } from "@/components/SettingsPrimitives";
import { cn } from "@/lib/cn";
import type { Bot } from "@/state/store";
import { formatOpcInterval } from "./i18n/opc";
import { opcWfT } from "./i18n/opc-workflow";

export interface WorkflowDraftNode {
  id: string;
  name: string;
  botId: string;
  instruction: string;
  approvalGate: boolean;
  x: number;
  y: number;
  nextStepIds: string[];
}

export const WORKFLOW_TRIGGER_ID = "__trigger__";

export function OpcWorkflowInspector({
  bots,
  selectedId,
  name,
  description,
  scheduleKind,
  dailyTime,
  intervalMinutes,
  entryStepIds,
  nodes,
  onNameChange,
  onDescriptionChange,
  onScheduleKindChange,
  onDailyTimeChange,
  onIntervalMinutesChange,
  onPatchNode,
  onAddNodeAfter,
  onRemoveNode,
  onConnectEdge,
  onDisconnectEdge,
}: {
  bots: Bot[];
  selectedId: string;
  name: string;
  description: string;
  scheduleKind: OpcWorkflowScheduleKind;
  dailyTime: string;
  intervalMinutes: number;
  entryStepIds: string[];
  nodes: WorkflowDraftNode[];
  onNameChange: (value: string) => void;
  onDescriptionChange: (value: string) => void;
  onScheduleKindChange: (value: OpcWorkflowScheduleKind) => void;
  onDailyTimeChange: (value: string) => void;
  onIntervalMinutesChange: (value: number) => void;
  onPatchNode: (id: string, patch: Partial<WorkflowDraftNode>) => void;
  onAddNodeAfter: (sourceId?: string) => void;
  onRemoveNode: (id: string) => void;
  onConnectEdge: (fromId: string, toId: string) => void;
  onDisconnectEdge: (fromId: string, toId: string) => void;
}) {
  const selectedNode = selectedId === WORKFLOW_TRIGGER_ID
    ? null
    : (nodes.find(n => n.id === selectedId) ?? null);

  return (
    <aside aria-label={opcWfT("wf.inspector.asideAria")} className="flex w-[320px] shrink-0 flex-col border-l border-hairline/60 bg-panel">
      {!selectedNode ? (
        <>
          <div className="border-b border-hairline/50 px-5 py-4">
            <div className="text-[14px] font-semibold text-ink">{opcWfT("wf.inspector.triggerTitle")}</div>
            <div className="mt-0.5 text-[12px] text-ink-tertiary">{opcWfT("wf.inspector.triggerSubtitle")}</div>
          </div>
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4 text-[13px]">
            <label className="block space-y-1.5">
              <span className="text-[12px] text-ink-tertiary">{opcWfT("wf.canvas.nameAria")}</span>
              <input
                value={name}
                onChange={e => onNameChange(e.target.value)}
                placeholder={opcWfT("wf.inspector.wfNamePlaceholder")}
                className="h-8.5 w-full rounded-lg border border-hairline/70 bg-inset px-2.5 text-ink outline-none focus:border-ink/40"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-[12px] text-ink-tertiary">{opcWfT("wf.inspector.description")}</span>
              <textarea
                value={description}
                onChange={e => onDescriptionChange(e.target.value)}
                rows={2}
                placeholder={opcWfT("wf.inspector.descriptionPlaceholder")}
                className="w-full resize-none rounded-lg border border-hairline/70 bg-inset px-2.5 py-2 text-ink outline-none focus:border-ink/40"
              />
            </label>

            <div className="space-y-2 border-t border-hairline/40 pt-4">
              <span className="text-[12px] font-medium text-ink-tertiary">{opcWfT("wf.inspector.triggerMode")}</span>
              <Select
                value={scheduleKind}
                onChange={e => onScheduleKindChange(e.target.value as OpcWorkflowScheduleKind)}
                size="sm"
                className="w-full"
              >
                <option value="daily">{opcWfT("wf.inspector.modeDaily")}</option>
                <option value="interval">{opcWfT("wf.inspector.modeInterval")}</option>
                <option value="manual">{opcWfT("wf.inspector.modeManual")}</option>
              </Select>
              {scheduleKind === "daily" && (
                <input
                  type="time"
                  value={dailyTime}
                  onChange={e => onDailyTimeChange(e.target.value)}
                  className="h-8.5 w-full rounded-lg border border-hairline/70 bg-inset px-2.5 text-ink outline-none"
                />
              )}
              {scheduleKind === "interval" && (
                <Select
                  value={intervalMinutes}
                  onChange={e => onIntervalMinutesChange(Number(e.target.value))}
                  size="sm"
                  className="w-full"
                >
                  <option value={30}>{formatOpcInterval(30)}</option>
                  <option value={60}>{formatOpcInterval(60)}</option>
                  <option value={120}>{formatOpcInterval(120)}</option>
                  <option value={360}>{formatOpcInterval(360)}</option>
                  <option value={720}>{formatOpcInterval(720)}</option>
                </Select>
              )}
            </div>

            <div className="space-y-2 border-t border-hairline/40 pt-4">
              <div className="text-[12px] font-medium text-ink-tertiary">{opcWfT("wf.inspector.entryNodes")}</div>
              <div className="space-y-1">
                {nodes.map(n => {
                  const checked = entryStepIds.includes(n.id);
                  return (
                    <label key={n.id} className="flex cursor-pointer items-center justify-between rounded-lg px-2 py-1.5 hover:bg-ink/[0.04]">
                      <span className="truncate text-[13px] text-ink">{n.name || opcWfT("wf.canvas.unnamedStep")}</span>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={e => {
                          if (e.target.checked) onConnectEdge(WORKFLOW_TRIGGER_ID, n.id);
                          else onDisconnectEdge(WORKFLOW_TRIGGER_ID, n.id);
                        }}
                        className="size-3.5 rounded accent-ink"
                      />
                    </label>
                  );
                })}
              </div>
            </div>
          </div>
        </>
      ) : (
        <>
          <div className="flex items-center justify-between border-b border-hairline/50 px-5 py-4">
            <div className="min-w-0">
              <div className="truncate text-[14px] font-semibold text-ink">{selectedNode.name || opcWfT("wf.inspector.stepNodeDefault")}</div>
              <div className="text-[12px] text-ink-tertiary">{opcWfT("wf.inspector.stepSubtitle")}</div>
            </div>
            {nodes.length > 1 && (
              <button
                type="button"
                onClick={() => onRemoveNode(selectedNode.id)}
                aria-label={opcWfT("wf.inspector.deleteNodeAria")}
                className="rounded-full p-1.5 text-ink-tertiary hover:bg-danger/10 hover:text-danger"
              >
                <Trash2 size={14} />
              </button>
            )}
          </div>

          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4 text-[13px]">
            <label className="block space-y-1.5">
              <span className="text-[12px] text-ink-tertiary">{opcWfT("wf.inspector.nodeName")}</span>
              <input
                value={selectedNode.name}
                onChange={e => onPatchNode(selectedNode.id, { name: e.target.value })}
                placeholder={opcWfT("wf.inspector.nodeNamePlaceholder")}
                className="h-8.5 w-full rounded-lg border border-hairline/70 bg-inset px-2.5 text-ink outline-none focus:border-ink/40"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-[12px] text-ink-tertiary">{opcWfT("wf.inspector.assignedBot")}</span>
              <Select
                value={selectedNode.botId}
                onChange={e => onPatchNode(selectedNode.id, { botId: e.target.value })}
                size="sm"
                className="w-full"
              >
                {bots.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
              </Select>
            </label>

            <label className="block space-y-1.5">
              <span className="text-[12px] text-ink-tertiary">
                {opcWfT("wf.inspector.instruction")}
              </span>
              <textarea
                value={selectedNode.instruction}
                onChange={e => onPatchNode(selectedNode.id, { instruction: e.target.value })}
                rows={5}
                placeholder={opcWfT("wf.inspector.instructionPlaceholder")}
                className="w-full resize-none rounded-lg border border-hairline/70 bg-inset px-2.5 py-2 leading-relaxed text-ink outline-none focus:border-ink/40"
              />
              <span className="block text-[11px] leading-relaxed text-ink-tertiary">
                {selectedNode.nextStepIds.length === 0
                  ? opcWfT("wf.inspector.finalStepHint")
                  : opcWfT("wf.inspector.handoffHint")}
              </span>
            </label>

            <div className="flex items-center justify-between gap-3 border-t border-hairline/40 pt-4">
              <div>
                <div className="text-[13px] font-medium text-ink">{opcWfT("wf.inspector.approvalGate")}</div>
                <div className="text-[12px] text-ink-tertiary">{opcWfT("wf.inspector.approvalGateDesc")}</div>
              </div>
              <Switch
                checked={selectedNode.approvalGate}
                onClick={() => onPatchNode(selectedNode.id, { approvalGate: !selectedNode.approvalGate })}
              />
            </div>

            <div className="space-y-2 border-t border-hairline/40 pt-4">
              <div className="flex items-center justify-between">
                <span className="text-[12px] font-medium text-ink-tertiary">{opcWfT("wf.inspector.downstream")}</span>
                <button
                  type="button"
                  onClick={() => onAddNodeAfter(selectedNode.id)}
                  className="inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] font-medium text-ink-secondary hover:bg-ink/[0.06] hover:text-ink"
                >
                  <Plus size={11} /> {opcWfT("wf.inspector.addDownstream")}
                </button>
              </div>
              <div className="space-y-1">
                {nodes.filter(n => n.id !== selectedNode.id).length === 0 ? (
                  <p className="text-[12px] text-ink-tertiary">{opcWfT("wf.inspector.noDownstreamHint")}</p>
                ) : (
                  nodes.filter(n => n.id !== selectedNode.id).map(candidate => {
                    const linked = selectedNode.nextStepIds.includes(candidate.id);
                    const blockedCycle = !linked && wouldCreateWorkflowCycle(nodes, selectedNode.id, candidate.id);
                    return (
                      <label
                        key={candidate.id}
                        className={cn(
                          "flex items-center justify-between rounded-lg px-2 py-1.5",
                          blockedCycle ? "opacity-45" : "cursor-pointer hover:bg-ink/[0.04]",
                        )}
                      >
                        <span className="truncate text-[13px] text-ink">{candidate.name || opcWfT("wf.canvas.unnamedStep")}</span>
                        <input
                          type="checkbox"
                          checked={linked}
                          disabled={blockedCycle}
                          onChange={e => {
                            if (e.target.checked) onConnectEdge(selectedNode.id, candidate.id);
                            else onDisconnectEdge(selectedNode.id, candidate.id);
                          }}
                          className="size-3.5 rounded accent-ink"
                        />
                      </label>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </aside>
  );
}
