import { useMemo, useState } from "react";
import { AlertCircle, Bot, Check, FileEdit, Loader2, Quote, Sparkles, X } from "lucide-react";
import { api } from "@/state/api";
import { cn } from "@/lib/cn";
import type {
  DoneBotTeamChannel,
  DoneBotTeamTask,
  DoneBotTeamTaskPriority,
} from "../../shared/donebot-collab";
import type { DoneBotTeamMember } from "../../shared/donebot-teams";
import {
  cleanError,
  COLLAB_BUTTON,
  COLLAB_INPUT,
  displayPersonName,
  TASK_PRIORITY_DOT,
  taskPriorityLabel,
  toDateInputValue,
} from "./collab-types";
import { CollabSelect, type CollabSelectOption } from "./CollabSelect";
import { CollabTeamTaskDispatchBar } from "./CollabTeamTaskDispatchBar";
import { dtCollabTeam } from "./i18n/collab-team";
import { resolveDoneBotLocale } from "./i18n/core";

export interface TaskFromMessageSeed {
  channelId: string;
  scopeType: "team" | "channel";
  targetId: string;
  messageId: number;
  quote: string;
  defaultTitle: string;
}

const PRIORITIES: DoneBotTeamTaskPriority[] = ["low", "normal", "high", "urgent"];

const MAX_REVISION_CHOICES = [
  { value: "2", labelKey: "taskDialog.maxRev.2" },
  { value: "1", labelKey: "taskDialog.maxRev.1" },
  { value: "3", labelKey: "taskDialog.maxRev.3" },
  { value: "0", labelKey: "taskDialog.maxRev.0" },
] as const;

export function CollabTeamTaskDialog({
  teamId,
  teamName = "",
  myUserId,
  channels,
  members,
  jobTitles,
  editingTask,
  defaultChannelId = "",
  seedFromMessage,
  onClose,
  onSaved,
  onAiDispatched,
}: {
  teamId: string;
  teamName?: string;
  myUserId: number;
  channels: DoneBotTeamChannel[];
  members: DoneBotTeamMember[];
  jobTitles: Record<number, string>;
  editingTask?: DoneBotTeamTask | null;
  defaultChannelId?: string;
  seedFromMessage?: TaskFromMessageSeed | null;
  onClose: () => void;
  onSaved: (task: DoneBotTeamTask) => Promise<void> | void;
  onAiDispatched?: () => Promise<void> | void;
}) {
  const activeChannels = useMemo(() => channels.filter(c => !c.archived_at), [channels]);
  const [createMode, setCreateMode] = useState<"ai" | "manual">(editingTask || seedFromMessage ? "manual" : "ai");
  const [title, setTitle] = useState(editingTask?.title ?? seedFromMessage?.defaultTitle ?? "");
  const [description, setDescription] = useState(editingTask?.description ?? "");
  const [criteriaText, setCriteriaText] = useState((editingTask?.acceptance_criteria ?? []).join("\n"));
  const [channelId, setChannelId] = useState(editingTask?.channel_id ?? seedFromMessage?.channelId ?? defaultChannelId);
  const [priority, setPriority] = useState<DoneBotTeamTaskPriority>(editingTask?.priority ?? "normal");
  const [assigneeId, setAssigneeId] = useState<string>(editingTask?.assignee_id ? String(editingTask.assignee_id) : "");
  const [reviewerId, setReviewerId] = useState<string>(
    editingTask
      ? (editingTask.reviewer_id ? String(editingTask.reviewer_id) : "")
      : (myUserId ? String(myUserId) : ""),
  );
  const [collaboratorIds, setCollaboratorIds] = useState<number[]>(editingTask?.collaborator_ids ?? []);
  const [dueDate, setDueDate] = useState<string>(toDateInputValue(editingTask?.due_at));
  const [autoReviewEnabled, setAutoReviewEnabled] = useState(editingTask?.auto_review_enabled ?? true);
  const [maxAutoRevisions, setMaxAutoRevisions] = useState<string>(String(editingTask?.max_auto_revisions ?? 2));
  const [assigneeAutoResubmit, setAssigneeAutoResubmit] = useState(editingTask?.assignee_auto_resubmit ?? true);
  const [notifyChannel, setNotifyChannel] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const selectedChannel = useMemo(
    () => activeChannels.find(ch => ch.id === channelId) ?? null,
    [activeChannels, channelId],
  );
  const eligibleMembers = useMemo(() => {
    if (!selectedChannel?.is_private) return members;
    const allowed = new Set(selectedChannel.member_ids);
    return members.filter(m => allowed.has(m.user_id));
  }, [members, selectedChannel]);

  const locale = resolveDoneBotLocale();

  const assigneeOptions = useMemo<CollabSelectOption[]>(() => [
    { value: "", label: dtCollabTeam("taskDialog.unassigned") },
    ...eligibleMembers.map(m => ({
      value: String(m.user_id),
      label: displayPersonName(m),
      hint: jobTitles[m.user_id],
    })),
  ], [eligibleMembers, jobTitles, locale]);

  const reviewerOptions = useMemo<CollabSelectOption[]>(() => [
    { value: "", label: dtCollabTeam("taskDialog.anyAdminReviewer") },
    ...eligibleMembers.map(m => ({
      value: String(m.user_id),
      label: displayPersonName(m),
      hint: jobTitles[m.user_id],
    })),
  ], [eligibleMembers, jobTitles, locale]);

  const channelOptions = useMemo<CollabSelectOption[]>(() => [
    { value: "", label: dtCollabTeam("task.channelGeneral") },
    ...activeChannels.map(ch => ({
      value: ch.id,
      label: ch.is_private ? `🔒 ${ch.name}` : `#${ch.name}`,
    })),
  ], [activeChannels, locale]);

  const priorityOptions = useMemo<CollabSelectOption[]>(() => PRIORITIES.map(p => ({
    value: p,
    label: taskPriorityLabel(p),
    dotClass: TASK_PRIORITY_DOT[p],
  })), [locale]);

  const maxRevisionOptions = useMemo<CollabSelectOption[]>(
    () => MAX_REVISION_CHOICES.map(opt => ({ value: opt.value, label: dtCollabTeam(opt.labelKey) })),
    [locale],
  );

  const toggleCollaborator = (uid: number) => {
    setCollaboratorIds(prev => (prev.includes(uid) ? prev.filter(id => id !== uid) : [...prev, uid]));
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle || busy) return;
    setBusy(true);
    setError("");
    try {
      const nextAssignee = assigneeId ? Number(assigneeId) : null;
      const nextReviewer = reviewerId ? Number(reviewerId) : null;
      const eligibleIds = new Set(eligibleMembers.map(m => m.user_id));
      const cleanCollaborators = collaboratorIds.filter(
        uid => eligibleIds.has(uid) && uid !== nextAssignee,
      );
      const acceptanceCriteria = criteriaText
        .split(/\r?\n/)
        .map(line => line.replace(/^[-*•\d.)\u3001\s]+/, "").trim())
        .filter(Boolean)
        .slice(0, 12);
      const parsedMaxRevisions = Math.max(0, Math.min(5, Number(maxAutoRevisions) || 0));

      let saved: DoneBotTeamTask;
      if (editingTask) {
        saved = await api<DoneBotTeamTask>(`/api/donebot/collab/teams/${teamId}/tasks/${editingTask.id}`, {
          method: "PATCH",
          body: JSON.stringify({
            channel_id: channelId,
            title: cleanTitle,
            description: description.trim(),
            acceptance_criteria: acceptanceCriteria,
            priority,
            ...(nextAssignee ? { assignee_id: nextAssignee } : { clear_assignee: true }),
            ...(nextReviewer ? { reviewer_id: nextReviewer } : { clear_reviewer: true }),
            collaborator_ids: cleanCollaborators,
            ...(dueDate ? { due_at: dueDate } : { clear_due_at: true }),
            auto_review_enabled: autoReviewEnabled,
            max_auto_revisions: parsedMaxRevisions,
            assignee_auto_resubmit: assigneeAutoResubmit,
          }),
        });
      } else {
        saved = await api<DoneBotTeamTask>(`/api/donebot/collab/teams/${teamId}/tasks`, {
          method: "POST",
          body: JSON.stringify({
            channel_id: channelId,
            title: cleanTitle,
            description: description.trim(),
            acceptance_criteria: acceptanceCriteria,
            priority,
            assignee_id: nextAssignee,
            reviewer_id: nextReviewer,
            collaborator_ids: cleanCollaborators,
            due_at: dueDate || null,
            auto_review_enabled: autoReviewEnabled,
            max_auto_revisions: parsedMaxRevisions,
            assignee_auto_resubmit: assigneeAutoResubmit,
            source_scope_type: seedFromMessage?.scopeType ?? "",
            source_target_id: seedFromMessage?.targetId ?? "",
            source_message_id: seedFromMessage?.messageId ?? null,
            source_quote: seedFromMessage?.quote ?? "",
            notify_channel: notifyChannel,
          }),
        });
      }
      await onSaved(saved);
      onClose();
    } catch (cause) {
      setError(cleanError(cause, dtCollabTeam(editingTask ? "taskDialog.err.update" : "taskDialog.err.create")));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={dtCollabTeam(editingTask ? "taskDialog.aria.edit" : "taskDialog.aria.create")}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      onClick={e => { if (e.target === e.currentTarget && !busy) onClose(); }}
    >
      <div className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-menu text-ink shadow-2xl ring-1 ring-ink/12">
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-ink/[0.07] px-5 py-3.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <h2 className="shrink-0 text-[16px] font-semibold text-ink">
              {dtCollabTeam(editingTask ? "taskDialog.heading.edit" : seedFromMessage ? "taskDialog.heading.fromMsg" : "taskDialog.aria.create")}
            </h2>
            {!editingTask && (
              <div
                role="tablist"
                aria-label={dtCollabTeam("taskDialog.modeTablist")}
                className="flex items-center rounded-full bg-ink/[0.06] p-0.5 ring-1 ring-inset ring-ink/[0.08]"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={createMode === "ai"}
                  data-collab-task-mode="ai"
                  onClick={() => setCreateMode("ai")}
                  className={cn(
                    "inline-flex h-6 items-center gap-1 rounded-full px-2.5 text-[12px] font-medium transition-colors",
                    createMode === "ai"
                      ? "bg-composer text-accent-text shadow-xs"
                      : "text-ink-secondary hover:text-ink",
                  )}
                >
                  <Sparkles size={11.5} aria-hidden="true" />
                  <span>{dtCollabTeam("taskDialog.mode.ai")}</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={createMode === "manual"}
                  data-collab-task-mode="manual"
                  onClick={() => setCreateMode("manual")}
                  className={cn(
                    "inline-flex h-6 items-center gap-1 rounded-full px-2.5 text-[12px] font-medium transition-colors",
                    createMode === "manual"
                      ? "bg-composer text-ink shadow-xs"
                      : "text-ink-secondary hover:text-ink",
                  )}
                >
                  <FileEdit size={11} aria-hidden="true" />
                  <span>{dtCollabTeam("taskDialog.mode.manual")}</span>
                </button>
              </div>
            )}
          </div>
          <button
            type="button"
            aria-label={dtCollabTeam("common.close")}
            onClick={onClose}
            className="flex size-7 shrink-0 items-center justify-center rounded-full text-ink-secondary hover:bg-ink/[0.08] hover:text-ink"
          >
            <X size={15} aria-hidden="true" />
          </button>
        </div>

        {!editingTask && createMode === "ai" ? (
          <CollabTeamTaskDispatchBar
            teamId={teamId}
            teamName={teamName}
            channelId={channelId || undefined}
            members={members}
            jobTitles={jobTitles}
            sourceQuote={seedFromMessage?.quote}
            mode="dialog"
            onDispatched={async () => { await onAiDispatched?.(); }}
            onCloseDialog={onClose}
          />
        ) : (
          <form onSubmit={e => void submit(e)} className="flex min-h-0 flex-1 flex-col overflow-hidden">

        <div className="flex flex-1 flex-col gap-3.5 overflow-y-auto px-5 py-4">
          {error && (
            <div role="alert" className="flex items-start gap-2 rounded-xl bg-danger/10 px-3 py-2 text-[12px] text-danger ring-1 ring-inset ring-danger/20">
              <AlertCircle size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {seedFromMessage?.quote && (
            <div className="flex items-start gap-2 rounded-xl bg-inset/70 px-3 py-2 text-[12px] text-ink-secondary ring-1 ring-inset ring-ink/[0.07]">
              <Quote size={13} className="mt-0.5 shrink-0 text-ink-tertiary" aria-hidden="true" />
              <span className="line-clamp-3 whitespace-pre-wrap">{seedFromMessage.quote}</span>
            </div>
          )}

          <div className="flex flex-col gap-1.5">
            <label htmlFor="collab-task-title" className="text-[13px] font-medium text-ink-secondary">{dtCollabTeam("taskDialog.field.title")}</label>
            <input
              id="collab-task-title"
              autoFocus
              data-collab-task-title-input=""
              maxLength={160}
              placeholder={dtCollabTeam("taskDialog.field.titlePlaceholder")}
              value={title}
              onChange={e => setTitle(e.target.value)}
              className={COLLAB_INPUT}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="collab-task-desc" className="text-[13px] font-medium text-ink-secondary">{dtCollabTeam("taskDialog.field.desc")}</label>
            <textarea
              id="collab-task-desc"
              rows={2}
              data-collab-task-desc-input=""
              maxLength={8000}
              placeholder={dtCollabTeam("taskDialog.field.descPlaceholder")}
              value={description}
              onChange={e => setDescription(e.target.value)}
              className={`${COLLAB_INPUT} resize-y`}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="collab-task-criteria" className="text-[13px] font-medium text-ink-secondary">
              {dtCollabTeam("taskDialog.field.criteria")}
            </label>
            <textarea
              id="collab-task-criteria"
              rows={3}
              data-collab-task-criteria-input=""
              maxLength={2000}
              placeholder={dtCollabTeam("taskDialog.field.criteriaPlaceholder")}
              value={criteriaText}
              onChange={e => setCriteriaText(e.target.value)}
              className={`${COLLAB_INPUT} resize-y`}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="collab-task-assignee" className="text-[13px] font-medium text-ink-secondary">{dtCollabTeam("taskDialog.field.assignee")}</label>
              <CollabSelect
                id="collab-task-assignee"
                ariaLabel={dtCollabTeam("taskDialog.field.assignee")}
                testAttr="data-collab-task-assignee-select"
                value={assigneeId}
                options={assigneeOptions}
                onChange={setAssigneeId}
                disabled={busy}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="collab-task-reviewer" className="text-[13px] font-medium text-ink-secondary">{dtCollabTeam("taskDialog.field.reviewer")}</label>
              <CollabSelect
                id="collab-task-reviewer"
                ariaLabel={dtCollabTeam("taskDialog.field.reviewer")}
                testAttr="data-collab-task-reviewer-select"
                value={reviewerId}
                options={reviewerOptions}
                onChange={setReviewerId}
                disabled={busy}
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="collab-task-channel" className="text-[13px] font-medium text-ink-secondary">{dtCollabTeam("task.field.channel")}</label>
              <CollabSelect
                id="collab-task-channel"
                ariaLabel={dtCollabTeam("task.field.channel")}
                value={channelId}
                options={channelOptions}
                onChange={setChannelId}
                disabled={busy}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="collab-task-priority" className="text-[13px] font-medium text-ink-secondary">{dtCollabTeam("taskDialog.field.priority")}</label>
              <CollabSelect
                id="collab-task-priority"
                ariaLabel={dtCollabTeam("taskDialog.field.priority")}
                value={priority}
                options={priorityOptions}
                onChange={next => setPriority(next as DoneBotTeamTaskPriority)}
                disabled={busy}
                menuMinWidth={124}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="collab-task-due" className="text-[13px] font-medium text-ink-secondary">{dtCollabTeam("taskDialog.field.dueDate")}</label>
              <input
                id="collab-task-due"
                type="date"
                value={dueDate}
                onChange={e => setDueDate(e.target.value)}
                className={COLLAB_INPUT}
              />
            </div>
          </div>

          <div className="flex flex-col gap-2 rounded-2xl bg-inset/50 p-3 ring-1 ring-inset ring-ink/[0.06]">
            <div className="flex items-center gap-1.5 text-[12px] font-medium text-ink">
              <Bot size={13.5} className="text-accent-text" aria-hidden="true" />
              <span>{dtCollabTeam("taskDialog.botPolicy.title")}</span>
            </div>
            <label className="flex cursor-pointer items-center gap-2 text-[12px] text-ink-secondary">
              <input
                type="checkbox"
                checked={autoReviewEnabled}
                onChange={e => setAutoReviewEnabled(e.target.checked)}
                className="size-3.5 accent-accent"
              />
              <span>{dtCollabTeam("taskDialog.botPolicy.autoReview")}</span>
            </label>
            {autoReviewEnabled && (
              <div className="flex flex-col gap-2 pl-5">
                <CollabSelect
                  ariaLabel={dtCollabTeam("taskDialog.botPolicy.maxRevAria")}
                  value={maxAutoRevisions}
                  options={maxRevisionOptions}
                  onChange={setMaxAutoRevisions}
                  disabled={busy}
                />
                <label className="flex cursor-pointer items-center gap-2 text-[12px] text-ink-tertiary">
                  <input
                    type="checkbox"
                    checked={assigneeAutoResubmit}
                    onChange={e => setAssigneeAutoResubmit(e.target.checked)}
                    className="size-3.5 accent-accent"
                  />
                  <span>{dtCollabTeam("taskDialog.botPolicy.autoResubmit")}</span>
                </label>
              </div>
            )}
          </div>

          {eligibleMembers.length > 1 && (
            <div className="flex flex-col gap-1.5">
              <span className="text-[13px] font-medium text-ink-secondary">{dtCollabTeam("taskDialog.field.collaborators")}</span>
              <div className="flex flex-wrap gap-1.5">
                {eligibleMembers
                  .filter(m => String(m.user_id) !== assigneeId)
                  .map(m => {
                    const active = collaboratorIds.includes(m.user_id);
                    return (
                      <button
                        key={m.user_id}
                        type="button"
                        onClick={() => toggleCollaborator(m.user_id)}
                        className={cn(
                          "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[12px] ring-1 ring-inset transition-colors",
                          active
                            ? "bg-accent/14 text-accent-text ring-accent/30"
                            : "bg-inset/70 text-ink-secondary ring-ink/[0.08] hover:text-ink",
                        )}
                      >
                        {active && <Check size={11} aria-hidden="true" />}
                        <span>{displayPersonName(m)}</span>
                      </button>
                    );
                  })}
              </div>
            </div>
          )}

          {!editingTask && (
            <label className="flex cursor-pointer items-center gap-2 rounded-xl bg-inset/50 px-3 py-2 text-[13px] text-ink-secondary ring-1 ring-inset ring-ink/[0.06]">
              <input
                type="checkbox"
                checked={notifyChannel}
                onChange={e => setNotifyChannel(e.target.checked)}
                className="size-4 accent-accent"
              />
              <span>{dtCollabTeam("taskDialog.notifyChannel")}</span>
            </label>
          )}
        </div>

        <div className="flex shrink-0 items-center justify-end gap-2 border-t border-ink/[0.07] px-5 py-3.5">
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className={`${COLLAB_BUTTON} h-8 px-3.5 text-[13px]`}
          >
            {dtCollabTeam("common.cancel")}
          </button>
          <button
            type="submit"
            data-collab-task-submit=""
            disabled={busy || !title.trim()}
            className={`${COLLAB_BUTTON} ui-button-primary h-8 px-4 text-[13px]`}
          >
            {busy && <Loader2 size={13} className="animate-spin" aria-hidden="true" />}
            {dtCollabTeam(editingTask ? "taskDialog.saveChanges" : "taskDialog.createTask")}
          </button>
        </div>
          </form>
        )}
      </div>
    </div>
  );
}
