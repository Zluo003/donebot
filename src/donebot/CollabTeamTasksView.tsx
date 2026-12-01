import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Bot,
  Calendar,
  Columns3,
  Hash,
  LayoutList,
  ListChecks,
  ListTodo,
  Loader2,
  MessageSquare,
  Paperclip,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { api } from "@/state/api";
import { cn } from "@/lib/cn";
import type {
  DoneBotTeamChannel,
  DoneBotTeamTask,
  DoneBotTeamTaskStatus,
} from "../../shared/donebot-collab";
import type { DoneBotTeamIdentity, DoneBotTeamMember } from "../../shared/donebot-teams";
import { refreshCollabTaskCounts, teamTaskCountsFor } from "./collab-store";
import {
  cleanError,
  COLLAB_BUTTON,
  displayPersonName,
  formatShortDueDate,
  isTaskOverdue,
  TASK_PRIORITY_DOT,
  taskPriorityLabel,
  TASK_STATUS_DOT,
  taskStatusLabel,
  TASK_STATUS_PILL,
  type CollabOverview,
} from "./collab-types";
import { CollabAvatar } from "./CollabAvatar";
import { CollabSelect, type CollabSelectOption } from "./CollabSelect";
import { CollabTeamTaskDetailPanel } from "./CollabTeamTaskDetail";
import { ChiefAutoSubmitToggle } from "./CollabTeamTaskSections";
import { dtCollabTeam } from "./i18n/collab-team";
import { resolveDoneBotLocale } from "./i18n/core";

type TaskScopeFilter = "all" | "mine" | "review" | "created";
type TaskStatusFilter = "all" | "open" | "review_queue" | DoneBotTeamTaskStatus;
type TaskLayoutMode = "list" | "board";

const AUTO_REFRESH_MS = 5_000;

const BOARD_COLUMNS = [
  { id: "todo", labelKey: "tasksView.col.todo", statuses: ["todo"] as readonly DoneBotTeamTaskStatus[], accentCls: "bg-ink-tertiary" },
  { id: "active", labelKey: "tasksView.col.active", statuses: ["in_progress", "bot_revising", "changes_requested", "blocked"] as readonly DoneBotTeamTaskStatus[], accentCls: "bg-accent" },
  { id: "review", labelKey: "tasksView.col.review", statuses: ["bot_reviewing", "in_review", "ready_for_review"] as readonly DoneBotTeamTaskStatus[], accentCls: "bg-amber-500" },
  { id: "done", labelKey: "tasksView.col.done", statuses: ["done"] as readonly DoneBotTeamTaskStatus[], accentCls: "bg-success" },
] as const;

const STATUS_FILTER_STATUSES: readonly DoneBotTeamTaskStatus[] = [
  "ready_for_review",
  "bot_reviewing",
  "bot_revising",
  "in_review",
  "changes_requested",
  "in_progress",
  "todo",
  "blocked",
  "done",
];

export function CollabTeamTasksView({
  team,
  channels,
  members,
  jobTitles,
  overview,
  refreshKey,
  selectedTaskId,
  onSelectTask,
  onOpenCreate,
  onOpenEdit,
  onReloadOverview,
}: {
  team: DoneBotTeamIdentity;
  channels: DoneBotTeamChannel[];
  members: DoneBotTeamMember[];
  jobTitles: Record<number, string>;
  overview: CollabOverview;
  refreshKey: number;
  selectedTaskId: string | null;
  onSelectTask: (taskId: string | null) => void;
  onOpenCreate: (defaultChannelId?: string) => void;
  onOpenEdit: (task: DoneBotTeamTask) => void;
  onReloadOverview: () => Promise<void>;
}) {
  const [tasks, setTasks] = useState<DoneBotTeamTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [scope, setScope] = useState<TaskScopeFilter>("all");
  const [channelFilter, setChannelFilter] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<TaskStatusFilter>("all");
  const [layout, setLayout] = useState<TaskLayoutMode>("list");
  const requestSeqRef = useRef(0);

  const locale = resolveDoneBotLocale();
  const myUserId = Number(overview.identity.account_id);
  const activeChannels = useMemo(() => channels.filter(c => !c.archived_at), [channels]);
  const channelOptions = useMemo<CollabSelectOption[]>(() => [
    { value: "", label: dtCollabTeam("tasksView.channel.all") },
    ...activeChannels.map(ch => ({
      value: ch.id,
      label: ch.is_private ? `🔒 ${ch.name}` : `#${ch.name}`,
    })),
  ], [activeChannels, locale]);
  const statusFilterOptions = useMemo<CollabSelectOption[]>(() => [
    { value: "all", label: dtCollabTeam("tasksView.status.all") },
    { value: "open", label: dtCollabTeam("tasksView.status.open") },
    ...STATUS_FILTER_STATUSES.map(status => ({
      value: status,
      label: taskStatusLabel(status),
      dotClass: TASK_STATUS_DOT[status],
    })),
  ], [locale]);
  const memberById = useMemo(
    () => new Map(members.map(m => [m.user_id, m])),
    [members],
  );
  const counts = teamTaskCountsFor(overview, team.id);

  const loadTasks = useCallback(async (opts?: { silent?: boolean }) => {
    const silent = opts?.silent === true;
    const seq = ++requestSeqRef.current;
    if (!silent) {
      setLoading(true);
      setError("");
    }
    try {
      const params = new URLSearchParams();
      if (channelFilter) params.set("channel_id", channelFilter);
      params.set("status", layout === "board" ? "all" : statusFilter);
      if (scope !== "all") params.set("scope", scope);
      const list = await api<DoneBotTeamTask[]>(
        `/api/donebot/collab/teams/${team.id}/tasks?${params.toString()}`,
      );
      if (seq !== requestSeqRef.current) return;
      setTasks(Array.isArray(list) ? list : []);
      if (silent) setError("");
    } catch (cause) {
      if (seq !== requestSeqRef.current) return;
      if (!silent) {
        setError(cleanError(cause, dtCollabTeam("tasksView.err.load")));
      }
    } finally {
      if (!silent && seq === requestSeqRef.current) {
        setLoading(false);
      }
    }
  }, [team.id, channelFilter, statusFilter, scope, layout]);

  useEffect(() => {
    void loadTasks();
  }, [loadTasks, refreshKey]);

  useEffect(() => {
    let ticks = 0;
    const timer = window.setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      ticks += 1;
      void loadTasks({ silent: true });
      if (ticks % 3 === 0) void refreshCollabTaskCounts();
    }, AUTO_REFRESH_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        void loadTasks({ silent: true });
        void refreshCollabTaskCounts();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [loadTasks]);

  const handleMutated = async () => {
    await Promise.all([loadTasks(), onReloadOverview()]);
  };

  const handleDeleted = async (deletedId: string) => {
    if (selectedTaskId === deletedId) onSelectTask(null);
    await Promise.all([loadTasks(), onReloadOverview()]);
  };

  const renderPersonChip = (uid: number | undefined, roleHint: string) => {
    if (!uid) {
      return <span className="text-[12px] text-ink-tertiary">{dtCollabTeam("tasksView.personUnclaimed", { role: roleHint })}</span>;
    }
    const m = memberById.get(uid);
    const label = m ? displayPersonName(m) : dtCollabTeam("common.memberFallback", { id: uid });
    return (
      <span className="inline-flex items-center gap-1.5 text-[12px] text-ink-secondary">
        {m && (
          <CollabAvatar
            avatarUrl={m.avatar_url}
            remark={m.remark}
            nickname={m.nickname}
            email={m.email}
            size={18}
          />
        )}
        <span className="max-w-[110px] truncate">{dtCollabTeam("tasksView.personNamed", { role: roleHint, name: label })}</span>
      </span>
    );
  };

  const renderTaskCard = (task: DoneBotTeamTask, compact = false) => {
    const selected = selectedTaskId === task.id;
    const overdue = isTaskOverdue(task.due_at, task.status);
    const needsMyReview = (task.status === "in_review" || task.status === "ready_for_review") && task.reviewer_id === myUserId;
    const isBotReviewing = task.status === "bot_reviewing";
    const isBotRevising = task.status === "bot_revising";
    const needsMyFix = task.status === "changes_requested" && task.assignee_id === myUserId;
    const criteriaCount = task.acceptance_criteria?.length ?? 0;
    return (
      <button
        key={task.id}
        type="button"
        data-collab-task-card={task.id}
        onClick={() => onSelectTask(task.id)}
        className={cn(
          "flex w-full flex-col gap-2 rounded-2xl p-3 text-left transition-colors ring-1 ring-inset",
          selected
            ? "bg-raised ring-accent/45 shadow-[0_1px_3px_rgb(0_0_0/0.12)]"
            : "bg-card/85 ring-ink/[0.07] hover:bg-raised/65 hover:ring-ink/[0.14]",
        )}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span
              title={dtCollabTeam("task.priorityWithSuffix", { priority: taskPriorityLabel(task.priority) })}
              className={cn("size-2 shrink-0 rounded-full", TASK_PRIORITY_DOT[task.priority])}
            />
            <span className={cn("truncate text-[14px] font-medium", task.status === "done" ? "text-ink-tertiary line-through" : "text-ink")}>
              {task.title}
            </span>
          </div>
          {!compact && (
            <span className={cn("inline-flex shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset", TASK_STATUS_PILL[task.status])}>
              {taskStatusLabel(task.status)}
            </span>
          )}
        </div>

        {(needsMyReview || isBotReviewing || isBotRevising || needsMyFix) && (
          <div className="flex flex-wrap gap-1.5">
            {needsMyReview && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/16 px-2 py-0 text-[11px] font-medium leading-5 text-amber-500 ring-1 ring-inset ring-amber-500/30">
                {dtCollabTeam(task.status === "ready_for_review" ? "tasksView.badge.readyForReview" : "tasksView.badge.needsApproval")}
              </span>
            )}
            {isBotReviewing && (
              <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/14 px-2 py-0 text-[11px] font-medium leading-5 text-sky-500 ring-1 ring-inset ring-sky-500/25">
                <Bot size={10.5} aria-hidden="true" />{dtCollabTeam("tasksView.badge.botReviewing")}
              </span>
            )}
            {isBotRevising && (
              <span className="inline-flex items-center gap-1 rounded-full bg-purple-500/14 px-2 py-0 text-[11px] font-medium leading-5 text-purple-400 ring-1 ring-inset ring-purple-500/25">
                <Bot size={10.5} aria-hidden="true" />
                {dtCollabTeam("tasksView.badge.botRevising", {
                  current: task.auto_revision_count ?? 1,
                  max: task.max_auto_revisions ?? 2,
                })}
              </span>
            )}
            {needsMyFix && (
              <span className="inline-flex rounded-full bg-orange-500/14 px-2 py-0 text-[11px] font-medium leading-5 text-orange-500 ring-1 ring-inset ring-orange-500/25">
                {dtCollabTeam("tasksView.badge.needsFix")}
              </span>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          {renderPersonChip(task.assignee_id, dtCollabTeam("tasksView.role.assignee"))}
          {!compact && task.reviewer_id && renderPersonChip(task.reviewer_id, dtCollabTeam("tasksView.role.reviewer"))}
          {task.channel_name && (
            <span className="inline-flex items-center gap-0.5 rounded-full bg-ink/[0.05] px-2 py-0 text-[11px] text-ink-secondary">
              <Hash size={10} aria-hidden="true" />
              {task.channel_name}
            </span>
          )}
          {task.due_at && (
            <span className={cn("inline-flex items-center gap-1 text-[11px]", overdue ? "font-medium text-danger" : "text-ink-tertiary")}>
              <Calendar size={11} aria-hidden="true" />
              {overdue ? dtCollabTeam("tasksView.dueOverdue", { date: formatShortDueDate(task.due_at) }) : formatShortDueDate(task.due_at)}
            </span>
          )}
          <span className="ml-auto flex items-center gap-2 text-[11px] text-ink-tertiary">
            {criteriaCount > 0 && (
              <span className="inline-flex items-center gap-0.5" title={dtCollabTeam("tasksView.tooltip.criteria", { count: criteriaCount })}>
                <ListChecks size={11} aria-hidden="true" />{criteriaCount}
              </span>
            )}
            {task.deliverable_count > 0 && (
              <span className="inline-flex items-center gap-0.5 text-ink-secondary" title={dtCollabTeam("tasksView.tooltip.deliverables")}>
                <Paperclip size={11} aria-hidden="true" />{task.deliverable_count}
              </span>
            )}
            {task.update_count > 0 && (
              <span className="inline-flex items-center gap-0.5" title={dtCollabTeam("tasksView.tooltip.updates")}>
                <MessageSquare size={11} aria-hidden="true" />{task.update_count}
              </span>
            )}
          </span>
        </div>
      </button>
    );
  };

  return (
    <div data-collab-team-tasks="" className="flex min-h-0 flex-1 overflow-hidden">
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-ink/[0.07] px-4 py-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {([
              { id: "all" as const, label: dtCollabTeam("tasksView.scope.all") },
              { id: "mine" as const, label: dtCollabTeam("tasksView.scope.mine"), count: counts?.assigned_to_me ?? 0 },
              { id: "review" as const, label: dtCollabTeam("tasksView.scope.review"), count: counts?.review_by_me ?? 0 },
              { id: "created" as const, label: dtCollabTeam("tasksView.scope.created") },
            ]).map(item => (
              <button
                key={item.id}
                type="button"
                data-collab-task-scope={item.id}
                onClick={() => setScope(item.id)}
                className={cn(
                  "inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-[12px] font-medium transition-colors",
                  scope === item.id
                    ? "bg-ink/[0.11] text-ink ring-1 ring-inset ring-ink/[0.12]"
                    : "text-ink-secondary hover:bg-ink/[0.06] hover:text-ink",
                )}
              >
                <span>{item.label}</span>
                {item.count !== undefined && item.count > 0 && (
                  <span className={cn(
                    "inline-flex min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-semibold leading-4 tabular-nums",
                    item.id === "review" ? "bg-amber-500 text-white" : "bg-accent text-accent-ink",
                  )}>
                    {item.count}
                  </span>
                )}
              </button>
            ))}

            <CollabSelect
              variant="pill"
              ariaLabel={dtCollabTeam("tasksView.filterChannelAria")}
              testAttr="data-collab-task-channel-filter"
              value={channelFilter}
              options={channelOptions}
              onChange={setChannelFilter}
              menuMinWidth={156}
            />

            {layout === "list" && (
              <CollabSelect
                variant="pill"
                ariaLabel={dtCollabTeam("tasksView.filterStatusAria")}
                testAttr="data-collab-task-status-filter"
                value={statusFilter}
                options={statusFilterOptions}
                onChange={next => setStatusFilter(next as TaskStatusFilter)}
                menuMinWidth={156}
              />
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <ChiefAutoSubmitToggle variant="compact" />

            <div className="flex rounded-full bg-ink/[0.06] p-0.5 ring-1 ring-inset ring-ink/[0.07]">
              <button
                type="button"
                title={dtCollabTeam("tasksView.layout.list")}
                aria-label={dtCollabTeam("tasksView.layout.list")}
                aria-pressed={layout === "list"}
                onClick={() => setLayout("list")}
                className={cn(
                  "flex size-6 items-center justify-center rounded-full transition-colors",
                  layout === "list" ? "bg-composer text-ink shadow-xs" : "text-ink-secondary hover:text-ink",
                )}
              >
                <LayoutList size={13} aria-hidden="true" />
              </button>
              <button
                type="button"
                title={dtCollabTeam("tasksView.layout.board")}
                aria-label={dtCollabTeam("tasksView.layout.board")}
                aria-pressed={layout === "board"}
                onClick={() => setLayout("board")}
                className={cn(
                  "flex size-6 items-center justify-center rounded-full transition-colors",
                  layout === "board" ? "bg-composer text-ink shadow-xs" : "text-ink-secondary hover:text-ink",
                )}
              >
                <Columns3 size={13} aria-hidden="true" />
              </button>
            </div>

            <button
              type="button"
              title={dtCollabTeam("tasksView.refresh")}
              aria-label={dtCollabTeam("tasksView.refresh")}
              onClick={() => void loadTasks()}
              className="flex size-7 items-center justify-center rounded-full text-ink-secondary hover:bg-ink/[0.08] hover:text-ink"
            >
              <RefreshCw size={13} className={loading ? "animate-spin" : ""} aria-hidden="true" />
            </button>

            <button
              type="button"
              data-collab-new-task=""
              onClick={() => onOpenCreate(channelFilter || undefined)}
              className={`${COLLAB_BUTTON} ui-button-primary h-7 px-3 text-[12px]`}
            >
              <Sparkles size={12.5} aria-hidden="true" />{dtCollabTeam("tasksView.dispatchBtn")}
            </button>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
          {error && (
            <div role="alert" className="mb-3 flex items-start gap-2 rounded-xl bg-danger/10 px-3 py-2 text-[12px] text-danger ring-1 ring-inset ring-danger/20">
              <AlertCircle size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {loading ? (
            <div className="flex items-center justify-center gap-2 py-20 text-[13px] text-ink-secondary">
              <Loader2 size={15} className="animate-spin" aria-hidden="true" />
              <span>{dtCollabTeam("tasksView.loading")}</span>
            </div>
          ) : tasks.length === 0 ? (
            <div className="flex flex-col items-center gap-3 py-20 text-center">
              <span className="flex size-12 items-center justify-center rounded-2xl bg-accent/12 text-accent-text ring-1 ring-inset ring-accent/25">
                <ListTodo size={22} aria-hidden="true" />
              </span>
              <div>
                <h3 className="text-[15px] font-semibold text-ink">{dtCollabTeam("tasksView.empty.title")}</h3>
                <p className="mt-1 max-w-sm text-[13px] leading-relaxed text-ink-tertiary">
                  {dtCollabTeam("tasksView.empty.body")}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onOpenCreate(channelFilter || undefined)}
                className={`${COLLAB_BUTTON} ui-button-primary h-8 px-4 text-[13px]`}
              >
                <Sparkles size={13.5} aria-hidden="true" />{dtCollabTeam("tasksView.empty.cta")}
              </button>
            </div>
          ) : layout === "list" ? (
            <div className="mx-auto flex w-full max-w-[820px] flex-col gap-2">
              {tasks.map(task => renderTaskCard(task, false))}
            </div>
          ) : (
            <div className="grid min-h-full grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
              {BOARD_COLUMNS.map(col => {
                const colTasks = tasks.filter(t => col.statuses.includes(t.status));
                return (
                  <div
                    key={col.id}
                    className="flex flex-col gap-2 rounded-2xl bg-inset/45 p-2.5 ring-1 ring-inset ring-ink/[0.06]"
                  >
                    <div className="flex items-center justify-between px-1.5 py-0.5">
                      <span className="flex items-center gap-1.5 text-[12px] font-semibold text-ink-secondary">
                        <span className={cn("size-2 rounded-full", col.accentCls)} />
                        {dtCollabTeam(col.labelKey)}
                      </span>
                      <span className="rounded-full bg-ink/[0.07] px-1.5 text-[11px] tabular-nums text-ink-tertiary">
                        {colTasks.length}
                      </span>
                    </div>
                    <div className="flex flex-col gap-2">
                      {colTasks.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-ink/[0.08] py-6 text-center text-[12px] text-ink-tertiary">
                          {dtCollabTeam("tasksView.colEmpty")}
                        </div>
                      ) : (
                        colTasks.map(task => renderTaskCard(task, true))
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {selectedTaskId && (
        <CollabTeamTaskDetailPanel
          team={team}
          taskId={selectedTaskId}
          myUserId={myUserId}
          members={members}
          jobTitles={jobTitles}
          onClose={() => onSelectTask(null)}
          onEdit={onOpenEdit}
          onMutated={handleMutated}
          onDeleted={handleDeleted}
        />
      )}
    </div>
  );
}
