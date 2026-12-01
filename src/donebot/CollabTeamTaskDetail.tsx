import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { randomUuid } from "@/lib/random-uuid";
import {
  AlertCircle,
  AlertTriangle,
  Bot,
  Calendar,
  CheckCircle2,
  Hash,
  Loader2,
  Paperclip,
  Pencil,
  Play,
  Quote,
  RotateCcw,
  Send,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { api } from "@/state/api";
import { useStore } from "@/state/store";
import { openBot } from "@/state/thread-navigation";
import { cn } from "@/lib/cn";
import {
  DONEBOT_COLLAB_MAX_FILE_BYTES,
  type DoneBotTeamTask,
  type DoneBotTeamTaskDetail,
  type DoneBotTeamTaskStatus,
  type DoneBotTeamTaskUpdate,
} from "../../shared/donebot-collab";
import type { DoneBotTeamIdentity, DoneBotTeamMember } from "../../shared/donebot-teams";
import { setCollabSidebarTab } from "./collab-store";
import {
  cleanError,
  COLLAB_BUTTON,
  COLLAB_INPUT,
  displayPersonName,
  formatFileSize,
  formatShortDueDate,
  isTaskOverdue,
  TASK_PRIORITY_DOT,
  taskPriorityLabel,
  taskStatusLabel,
  TASK_STATUS_PILL,
} from "./collab-types";
import { classifyChatMediaKind } from "./collab-chat-helpers";
import { CollabMediaPreviewDialog, type CollabMediaPreviewTarget } from "./CollabMediaPreview";
import {
  buildBotHandOffPrompt,
  CollabTaskBotReviewCard,
  CollabTaskCriteriaCard,
  CollabTaskDeliverablesGallery,
  CollabTaskTimeline,
  downloadTaskFile,
  taskFileUrl,
  uploadTaskFile,
} from "./CollabTeamTaskSections";
import { dtCollabTeam, TEAM_NEW_TASK_MSG_MARKERS } from "./i18n/collab-team";

const DETAIL_AUTO_REFRESH_MS = 5_000;
const MAX_SUBMIT_FILES = 10;

export function CollabTeamTaskDetailPanel({
  team,
  taskId,
  myUserId,
  members,
  jobTitles,
  onClose,
  onEdit,
  onMutated,
  onDeleted,
}: {
  team: DoneBotTeamIdentity;
  taskId: string;
  myUserId: number;
  members: DoneBotTeamMember[];
  jobTitles: Record<number, string>;
  onClose: () => void;
  onEdit: (task: DoneBotTeamTask) => void;
  onMutated: (task: DoneBotTeamTask) => Promise<void> | void;
  onDeleted: (taskId: string) => Promise<void> | void;
}) {
  const { state: appState, dispatch } = useStore();
  const [detail, setDetail] = useState<DoneBotTeamTaskDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [actionPane, setActionPane] = useState<null | "submit" | "reject" | "approve" | "bot">(null);
  const [submitBody, setSubmitBody] = useState("");
  const [submitFiles, setSubmitFiles] = useState<File[]>([]);
  const [submitNotify, setSubmitNotify] = useState(true);
  const [reviewBody, setReviewBody] = useState("");
  const [reviewNotify, setReviewNotify] = useState(true);
  const [commentDraft, setCommentDraft] = useState("");
  const [uploadPct, setUploadPct] = useState<number | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [previewMedia, setPreviewMedia] = useState<CollabMediaPreviewTarget | null>(null);
  const submitFileRef = useRef<HTMLInputElement>(null);
  const commentFileRef = useRef<HTMLInputElement>(null);
  const busyRef = useRef(false);
  const detailSeqRef = useRef(0);
  const submitInputId = useId();
  const commentFileId = useId();

  busyRef.current = busy;

  const memberById = useMemo(
    () => new Map(members.map(m => [m.user_id, m])),
    [members],
  );
  const availableLocalBots = useMemo(
    () => (appState.bots ?? []).filter(b => !b.hidden),
    [appState.bots],
  );

  const loadDetail = useCallback(async (opts?: { silent?: boolean }) => {
    const silent = opts?.silent === true;
    const seq = ++detailSeqRef.current;
    if (!silent) {
      setLoading(true);
      setError("");
    }
    try {
      const next = await api<DoneBotTeamTaskDetail>(`/api/donebot/collab/teams/${team.id}/tasks/${taskId}`);
      if (seq !== detailSeqRef.current) return;
      setDetail(next);
    } catch (cause) {
      if (seq !== detailSeqRef.current) return;
      if (!silent) setError(cleanError(cause, dtCollabTeam("taskDetail.err.load")));
    } finally {
      if (!silent && seq === detailSeqRef.current) setLoading(false);
    }
  }, [team.id, taskId]);

  useEffect(() => {
    setActionPane(null);
    setSubmitBody("");
    setSubmitFiles([]);
    setReviewBody("");
    setCommentDraft("");
    void loadDetail();
  }, [loadDetail]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (busyRef.current) return;
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      void loadDetail({ silent: true });
    }, DETAIL_AUTO_REFRESH_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible" && !busyRef.current) {
        void loadDetail({ silent: true });
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [loadDetail]);

  const task = detail?.task ?? null;
  const updates = detail?.updates ?? [];
  const deliverables = useMemo(
    () => updates.filter(u => u.kind === "submission" && u.file_id),
    [updates],
  );
  const latestFeedback = useMemo(
    () => [...updates].reverse().find(u => u.kind === "request_changes" || u.kind === "bot_reject"),
    [updates],
  );

  const personLabel = (uid?: number) => {
    if (!uid) return dtCollabTeam("taskDetail.unassigned");
    const m = memberById.get(uid);
    if (!m) return dtCollabTeam("common.memberFallback", { id: uid });
    const name = displayPersonName(m);
    const title = jobTitles[uid];
    return title ? `${name} · ${title}` : name;
  };

  const canExecute = Boolean(
    task && (
      !task.assignee_id
      || task.assignee_id === myUserId
      || task.collaborator_ids.includes(myUserId)
    ),
  );
  const canReview = Boolean(
    task && (
      task.reviewer_id === myUserId
      || !task.reviewer_id
      || team.role === "owner"
      || team.role === "admin"
    ),
  );
  const canDelete = Boolean(
    task && (task.creator_id === myUserId || team.role === "owner" || team.role === "admin"),
  );
  const canReopen = Boolean(task && task.status === "done" && (canReview || canExecute || canDelete));

  const assigneeShortName = task?.assignee_id
    ? (memberById.get(task.assignee_id) ? displayPersonName(memberById.get(task.assignee_id)!) : dtCollabTeam("common.memberFallback", { id: task.assignee_id }))
    : dtCollabTeam("taskDetail.meta.assignee");
  const reviewerShortName = task?.reviewer_id
    ? (memberById.get(task.reviewer_id) ? displayPersonName(memberById.get(task.reviewer_id)!) : dtCollabTeam("common.memberFallback", { id: task.reviewer_id }))
    : dtCollabTeam("taskDetail.meta.reviewer");
  const showStartBtn = Boolean(task && canExecute && task.status === "todo");
  const showSubmitBtn = Boolean(
    task && canExecute && (
      task.status === "todo"
      || task.status === "in_progress"
      || task.status === "bot_revising"
      || task.status === "changes_requested"
      || task.status === "blocked"
    ),
  );
  const showReviewBtns = Boolean(
    task && canReview && (
      task.status === "in_review"
      || task.status === "bot_reviewing"
      || task.status === "ready_for_review"
    ),
  );
  const showBlockBtn = Boolean(
    task && canExecute && (task.status === "in_progress" || task.status === "changes_requested"),
  );
  const showHandoffBtn = Boolean(
    task && canExecute && availableLocalBots.length > 0 && task.status !== "done",
  );
  const hasActionButtons = showStartBtn || showSubmitBtn || showReviewBtns || showBlockBtn || canReopen || showHandoffBtn;
  const passiveStatusNote = !task ? "" : (
    task.status === "todo" ? dtCollabTeam("taskDetail.passive.todo", { name: assigneeShortName })
      : task.status === "in_progress" ? dtCollabTeam("taskDetail.passive.inProgress", { name: assigneeShortName })
      : task.status === "bot_revising" ? dtCollabTeam("taskDetail.passive.botRevising", { name: assigneeShortName })
      : task.status === "changes_requested" ? dtCollabTeam("taskDetail.passive.changesRequested", { name: assigneeShortName })
      : task.status === "blocked" ? dtCollabTeam("taskDetail.passive.blocked", { name: assigneeShortName })
      : task.status === "in_review" || task.status === "bot_reviewing" || task.status === "ready_for_review"
        ? dtCollabTeam("taskDetail.passive.awaitingReview", { name: reviewerShortName })
      : dtCollabTeam("taskDetail.passive.done")
  );

  const quickStatus = async (status: DoneBotTeamTaskStatus, note?: string) => {
    if (!task || busy) return;
    setBusy(true);
    setError("");
    try {
      const updated = await api<DoneBotTeamTask>(`/api/donebot/collab/teams/${team.id}/tasks/${task.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status, ...(note ? { note } : {}) }),
      });
      await loadDetail();
      await onMutated(updated);
    } catch (cause) {
      setError(cleanError(cause, dtCollabTeam("taskDetail.err.updateStatus")));
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!task || busy) return;
    setBusy(true);
    setError("");
    try {
      for (const file of submitFiles) {
        if (file.size === 0) throw new Error(dtCollabTeam("taskDetail.err.emptyNamedFile", { name: file.name }));
        if (file.size > DONEBOT_COLLAB_MAX_FILE_BYTES) {
          throw new Error(dtCollabTeam("taskDetail.err.fileTooLarge", { name: file.name }));
        }
      }
      let next: DoneBotTeamTaskDetail;
      if (submitFiles.length === 1) {
        setUploadPct(0);
        next = await uploadTaskFile(team.id, task.id, "submission", submitFiles[0]!, submitBody, submitNotify, setUploadPct);
      } else if (submitFiles.length > 1) {
        const batchId = randomUuid();
        setUploadPct(0);
        for (let i = 0; i < submitFiles.length; i += 1) {
          const file = submitFiles[i]!;
          await uploadTaskFile(
            team.id,
            task.id,
            "submission",
            file,
            "",
            false,
            pct => setUploadPct(Math.round(((i + pct / 100) / submitFiles.length) * 95)),
            { batchId, finalize: false },
          );
        }
        next = await api<DoneBotTeamTaskDetail>(`/api/donebot/collab/teams/${team.id}/tasks/${task.id}/submit`, {
          method: "POST",
          body: JSON.stringify({
            body: submitBody.trim(),
            batch_id: batchId,
            notify_channel: submitNotify,
          }),
        });
        setUploadPct(100);
      } else {
        next = await api<DoneBotTeamTaskDetail>(`/api/donebot/collab/teams/${team.id}/tasks/${task.id}/submit`, {
          method: "POST",
          body: JSON.stringify({ body: submitBody.trim(), notify_channel: submitNotify }),
        });
      }
      setDetail(next);
      setActionPane(null);
      setSubmitBody("");
      setSubmitFiles([]);
      await onMutated(next.task);
    } catch (cause) {
      setError(cleanError(cause, dtCollabTeam("taskDetail.err.submit")));
    } finally {
      setUploadPct(null);
      setBusy(false);
    }
  };

  const handleReview = async (decision: "approve" | "request_changes") => {
    if (!task || busy) return;
    if (decision === "request_changes" && !reviewBody.trim()) {
      setError(dtCollabTeam("taskDetail.err.rejectNoteRequired"));
      return;
    }
    setBusy(true);
    setError("");
    try {
      const next = await api<DoneBotTeamTaskDetail>(`/api/donebot/collab/teams/${team.id}/tasks/${task.id}/review`, {
        method: "POST",
        body: JSON.stringify({
          decision,
          body: reviewBody.trim(),
          notify_channel: reviewNotify,
        }),
      });
      setDetail(next);
      setActionPane(null);
      setReviewBody("");
      await onMutated(next.task);
    } catch (cause) {
      setError(cleanError(cause, dtCollabTeam(decision === "approve" ? "taskDetail.err.approve" : "taskDetail.err.reject")));
    } finally {
      setBusy(false);
    }
  };

  const handleSendComment = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = commentDraft.trim();
    if (!task || !text || busy) return;
    setBusy(true);
    setError("");
    try {
      const next = await api<DoneBotTeamTaskDetail>(`/api/donebot/collab/teams/${team.id}/tasks/${task.id}/comments`, {
        method: "POST",
        body: JSON.stringify({ body: text }),
      });
      setDetail(next);
      setCommentDraft("");
      await onMutated(next.task);
    } catch (cause) {
      setError(cleanError(cause, dtCollabTeam("taskDetail.err.comment")));
    } finally {
      setBusy(false);
    }
  };

  const handleUploadCommentFile = async (file: File) => {
    if (!task || busy) return;
    setError("");
    if (file.size === 0) {
      setError(dtCollabTeam("taskDetail.err.emptyFile"));
      return;
    }
    if (file.size > DONEBOT_COLLAB_MAX_FILE_BYTES) {
      setError(dtCollabTeam("taskDetail.err.fileTooLarge", { name: file.name }));
      return;
    }
    setBusy(true);
    setUploadPct(0);
    try {
      const next = await uploadTaskFile(team.id, task.id, "comment", file, commentDraft.trim(), false, setUploadPct);
      setDetail(next);
      setCommentDraft("");
      await onMutated(next.task);
    } catch (cause) {
      setError(cleanError(cause, dtCollabTeam("taskDetail.err.uploadRef")));
    } finally {
      setUploadPct(null);
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!task || busy) return;
    if (!window.confirm(dtCollabTeam("taskDetail.deleteConfirm", { title: task.title }))) return;
    setBusy(true);
    setError("");
    try {
      await api(`/api/donebot/collab/teams/${team.id}/tasks/${task.id}`, { method: "DELETE" });
      await onDeleted(task.id);
    } catch (cause) {
      setError(cleanError(cause, dtCollabTeam("taskDetail.err.delete")));
    } finally {
      setBusy(false);
    }
  };

  const handOffToLocalBot = async (botId: string) => {
    if (!task || busy) return;
    const bot = availableLocalBots.find(b => b.id === botId);
    if (!bot) return;
    setBusy(true);
    setError("");
    try {
      const isChief = Boolean(bot.chiefOfStaff);
      await api("/api/donebot/collab/task-bindings", {
        method: "POST",
        body: JSON.stringify({
          teamId: team.id,
          teamName: team.name,
          taskId: task.id,
          taskTitle: task.title,
          botId: bot.id,
          threadId: bot.threadId,
          ...(isChief ? { chiefBotId: bot.id, chiefThreadId: bot.threadId } : {}),
        }),
      }).catch(() => {});
      if (task.status === "todo") {
        const updated = await api<DoneBotTeamTask>(`/api/donebot/collab/teams/${team.id}/tasks/${task.id}`, {
          method: "PATCH",
          body: JSON.stringify({ status: "in_progress" }),
        }).catch(() => null);
        if (updated) void onMutated(updated);
      }
      const recentMsgs = (bot.messages ?? []).slice(-12);
      const alreadyIntroducedTask = !latestFeedback && recentMsgs.some(m => {
        const text = m.text;
        return typeof text === "string"
          && TEAM_NEW_TASK_MSG_MARKERS.some(marker => text.includes(marker))
          && text.includes(task.title);
      });
      const prompt = alreadyIntroducedTask
        ? dtCollabTeam(isChief ? "taskDetail.handoff.chiefResume" : "taskDetail.handoff.botResume", { title: task.title })
        : buildBotHandOffPrompt(team.name, task, latestFeedback, { isChief });
      setCollabSidebarTab("bots");
      openBot(dispatch, bot, false);
      dispatch({ type: "showChat" });
      dispatch({
        type: "send",
        botId: bot.id,
        threadId: bot.threadId,
        text: prompt,
        ...(bot.busy ? { followUp: "queue" as const } : {}),
      });
      setActionPane(null);
    } finally {
      setBusy(false);
    }
  };

  const handleDownload = async (fileId: string, fileName: string) => {
    if (downloadingId) return;
    setDownloadingId(fileId);
    setError("");
    try {
      await downloadTaskFile(fileId, fileName);
    } catch (cause) {
      setError(cleanError(cause, dtCollabTeam("taskDetail.err.download")));
    } finally {
      setDownloadingId(null);
    }
  };

  const openMediaPreview = (u: DoneBotTeamTaskUpdate) => {
    if (!u.file_id) return;
    const mediaKind = classifyChatMediaKind(u.file_mime, u.file_name);
    if (mediaKind === "file") {
      void handleDownload(u.file_id, u.file_name || "file");
      return;
    }
    setPreviewMedia({
      kind: mediaKind,
      fileId: u.file_id,
      src: taskFileUrl(u.file_id, true),
      name: u.file_name || dtCollabTeam("taskDetail.deliverableFallback"),
      size: u.file_size,
    });
  };

  const overdue = task ? isTaskOverdue(task.due_at, task.status) : false;

  return (
    <section
      data-collab-task-detail={taskId}
      className="flex min-h-0 w-full flex-col border-l border-ink/[0.08] bg-app lg:w-[460px] xl:w-[500px] lg:shrink-0"
    >
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-ink/[0.07] px-4 py-3">
        <div className="flex min-w-0 items-center gap-2">
          {task && (
            <span className={cn("inline-flex shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset", TASK_STATUS_PILL[task.status])}>
              {taskStatusLabel(task.status)}
            </span>
          )}
          {task && (
            <span className="inline-flex shrink-0 items-center gap-1 text-[12px] text-ink-tertiary">
              <span className={cn("size-1.5 rounded-full", TASK_PRIORITY_DOT[task.priority])} />
              {dtCollabTeam("task.priorityWithSuffix", { priority: taskPriorityLabel(task.priority) })}
            </span>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {task && (
            <button
              type="button"
              title={dtCollabTeam("taskDetail.editTask")}
              aria-label={dtCollabTeam("taskDetail.editTask")}
              onClick={() => onEdit(task)}
              className="flex size-7 items-center justify-center rounded-full text-ink-secondary hover:bg-ink/[0.08] hover:text-ink"
            >
              <Pencil size={13.5} aria-hidden="true" />
            </button>
          )}
          {canDelete && (
            <button
              type="button"
              title={dtCollabTeam("taskDetail.deleteTask")}
              aria-label={dtCollabTeam("taskDetail.deleteTask")}
              disabled={busy}
              onClick={() => void handleDelete()}
              className="flex size-7 items-center justify-center rounded-full text-ink-secondary hover:bg-danger/10 hover:text-danger"
            >
              <Trash2 size={13.5} aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            title={dtCollabTeam("taskDetail.closeDetailTitle")}
            aria-label={dtCollabTeam("taskDetail.closeDetailAria")}
            onClick={onClose}
            className="flex size-7 items-center justify-center rounded-full text-ink-secondary hover:bg-ink/[0.08] hover:text-ink"
          >
            <X size={15} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-16 text-[13px] text-ink-secondary">
            <Loader2 size={15} className="animate-spin" aria-hidden="true" />
            <span>{dtCollabTeam("taskDetail.loading")}</span>
          </div>
        ) : !task ? (
          <div className="py-12 text-center text-[13px] text-danger">{error || dtCollabTeam("taskDetail.notFound")}</div>
        ) : (
          <div className="flex flex-col gap-4">
            {error && (
              <div role="alert" className="flex items-start gap-2 rounded-xl bg-danger/10 px-3 py-2 text-[12px] text-danger ring-1 ring-inset ring-danger/20">
                <AlertCircle size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
                <span className="flex-1">{error}</span>
                <button type="button" onClick={() => setError("")} className="opacity-70 hover:opacity-100"><X size={13} /></button>
              </div>
            )}

            <div>
              <h2 className="text-[16px] font-semibold leading-snug text-ink">{task.title}</h2>
              {task.description && (
                <p className="mt-1.5 whitespace-pre-wrap text-[13px] leading-relaxed text-ink-secondary">
                  {task.description}
                </p>
              )}
              {task.source_quote && (
                <div className="mt-2.5 flex items-start gap-2 rounded-xl bg-inset/65 px-3 py-2 text-[12px] text-ink-secondary ring-1 ring-inset ring-ink/[0.07]">
                  <Quote size={13} className="mt-0.5 shrink-0 text-ink-tertiary" aria-hidden="true" />
                  <span className="whitespace-pre-wrap">{task.source_quote}</span>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-card/85 p-3 ring-1 ring-inset ring-ink/[0.07]">
              {showStartBtn && (
                <button
                  type="button"
                  data-collab-task-start=""
                  disabled={busy}
                  onClick={() => void quickStatus("in_progress")}
                  className={`${COLLAB_BUTTON} ui-button-primary h-8 px-3.5 text-[13px]`}
                >
                  <Play size={12.5} aria-hidden="true" />{dtCollabTeam("taskDetail.action.start")}
                </button>
              )}

              {showSubmitBtn && (
                <button
                  type="button"
                  data-collab-task-open-submit=""
                  disabled={busy}
                  onClick={() => setActionPane(prev => (prev === "submit" ? null : "submit"))}
                  className={cn(
                    `${COLLAB_BUTTON} h-8 px-3.5 text-[13px]`,
                    task.status !== "todo" && "ui-button-primary",
                  )}
                >
                  <Upload size={13} aria-hidden="true" />{dtCollabTeam("taskDetail.action.submit")}
                </button>
              )}

              {showReviewBtns && (
                <>
                  <button
                    type="button"
                    data-collab-task-open-approve=""
                    disabled={busy}
                    onClick={() => setActionPane(prev => (prev === "approve" ? null : "approve"))}
                    className={`${COLLAB_BUTTON} h-8 bg-success/16 px-3.5 text-[13px] font-medium text-success ring-1 ring-inset ring-success/30 hover:bg-success/24`}
                  >
                    <CheckCircle2 size={13.5} aria-hidden="true" />{dtCollabTeam("taskDetail.action.approve")}
                  </button>
                  <button
                    type="button"
                    data-collab-task-open-reject=""
                    disabled={busy}
                    onClick={() => setActionPane(prev => (prev === "reject" ? null : "reject"))}
                    className={`${COLLAB_BUTTON} h-8 bg-orange-500/14 px-3.5 text-[13px] font-medium text-orange-500 ring-1 ring-inset ring-orange-500/30 hover:bg-orange-500/22`}
                  >
                    <RotateCcw size={13} aria-hidden="true" />{dtCollabTeam("taskDetail.action.reject")}
                  </button>
                </>
              )}

              {showBlockBtn && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void quickStatus("blocked")}
                  className={`${COLLAB_BUTTON} h-8 px-3 text-[12px] text-danger hover:bg-danger/10`}
                >
                  <AlertTriangle size={12.5} aria-hidden="true" />{dtCollabTeam("taskDetail.action.block")}
                </button>
              )}

              {canReopen && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void quickStatus("in_progress")}
                  className={`${COLLAB_BUTTON} h-8 px-3 text-[12px]`}
                >
                  <RotateCcw size={12.5} aria-hidden="true" />{dtCollabTeam("taskDetail.action.reopen")}
                </button>
              )}

              {showHandoffBtn && (
                <button
                  type="button"
                  data-collab-task-handoff-bot=""
                  disabled={busy}
                  onClick={() => setActionPane(prev => (prev === "bot" ? null : "bot"))}
                  className={`${COLLAB_BUTTON} ml-auto h-8 bg-accent/12 px-3 text-[12px] font-medium text-accent-text ring-1 ring-inset ring-accent/25 hover:bg-accent/20`}
                >
                  <Sparkles size={12.5} aria-hidden="true" />{dtCollabTeam("taskDetail.action.handoff")}
                </button>
              )}

              {!hasActionButtons && (
                <span data-collab-task-passive-status="" className="text-[13px] text-ink-secondary">
                  {passiveStatusNote}
                </span>
              )}
            </div>

            {actionPane === "submit" && canExecute && (
              <form
                onSubmit={e => void handleSubmitReview(e)}
                data-collab-task-submit-form=""
                className="flex flex-col gap-2.5 rounded-2xl bg-card p-3.5 ring-1 ring-inset ring-accent/30"
              >
                <div className="text-[13px] font-medium text-ink">{dtCollabTeam("taskDetail.submit.title")}</div>
                <textarea
                  rows={2}
                  data-collab-task-submit-note=""
                  placeholder={dtCollabTeam("taskDetail.submit.placeholder")}
                  value={submitBody}
                  onChange={e => setSubmitBody(e.target.value)}
                  className={`${COLLAB_INPUT} resize-y`}
                />
                <div className="flex flex-col gap-2">
                  <div className="flex items-center gap-2">
                    <input
                      ref={submitFileRef}
                      id={submitInputId}
                      type="file"
                      multiple
                      className="sr-only"
                      onChange={e => {
                        const picked = Array.from(e.target.files ?? []);
                        if (picked.length > 0) {
                          setSubmitFiles(prev => [...prev, ...picked].slice(0, MAX_SUBMIT_FILES));
                        }
                        e.target.value = "";
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => submitFileRef.current?.click()}
                      className={`${COLLAB_BUTTON} h-8 px-3 text-[12px]`}
                    >
                      <Paperclip size={13} aria-hidden="true" />
                      {submitFiles.length > 0
                        ? dtCollabTeam("taskDetail.submit.addMoreFiles", { count: submitFiles.length, max: MAX_SUBMIT_FILES })
                        : dtCollabTeam("taskDetail.submit.pickFiles")}
                    </button>
                  </div>
                  {submitFiles.length > 0 && (
                    <div className="flex flex-col gap-1">
                      {submitFiles.map((file, idx) => (
                        <div key={`${file.name}-${idx}`} className="flex min-w-0 items-center gap-1.5 rounded-lg bg-inset px-2.5 py-1 text-[12px] text-ink">
                          <span className="truncate flex-1">{file.name}</span>
                          <span className="shrink-0 text-ink-tertiary">{formatFileSize(file.size)}</span>
                          <button
                            type="button"
                            onClick={() => setSubmitFiles(prev => prev.filter((_, i) => i !== idx))}
                            className="text-ink-tertiary hover:text-ink"
                          >
                            <X size={12} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                {uploadPct !== null && (
                  <progress className="donebot-upload-progress" max={100} value={uploadPct} />
                )}
                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <label className="flex cursor-pointer items-center gap-1.5 text-[12px] text-ink-secondary">
                    <input
                      type="checkbox"
                      checked={submitNotify}
                      onChange={e => setSubmitNotify(e.target.checked)}
                      className="size-3.5 accent-accent"
                    />
                    <span>{dtCollabTeam("taskDetail.submit.notify")}</span>
                  </label>
                  <div className="flex items-center gap-1.5">
                    <button type="button" onClick={() => setActionPane(null)} className={`${COLLAB_BUTTON} h-7 px-3 text-[12px]`}>{dtCollabTeam("common.cancel")}</button>
                    <button
                      type="submit"
                      data-collab-task-submit-confirm=""
                      disabled={busy}
                      className={`${COLLAB_BUTTON} ui-button-primary h-7 px-3.5 text-[12px]`}
                    >
                      {busy && <Loader2 size={12} className="animate-spin" aria-hidden="true" />}{dtCollabTeam("taskDetail.submit.confirm")}
                    </button>
                  </div>
                </div>
              </form>
            )}

            {(actionPane === "approve" || actionPane === "reject") && (
              <div
                data-collab-task-review-form={actionPane}
                className={cn(
                  "flex flex-col gap-2.5 rounded-2xl bg-card p-3.5 ring-1 ring-inset",
                  actionPane === "approve" ? "ring-success/35" : "ring-orange-500/35",
                )}
              >
                <div className="text-[13px] font-medium text-ink">
                  {dtCollabTeam(actionPane === "approve" ? "taskDetail.review.approveTitle" : "taskDetail.review.rejectTitle")}
                </div>
                <textarea
                  rows={2}
                  autoFocus
                  data-collab-task-review-input=""
                  placeholder={dtCollabTeam(actionPane === "approve" ? "taskDetail.review.approvePlaceholder" : "taskDetail.review.rejectPlaceholder")}
                  value={reviewBody}
                  onChange={e => setReviewBody(e.target.value)}
                  className={`${COLLAB_INPUT} resize-y`}
                />
                <div className="flex items-center justify-between gap-2">
                  <label className="flex cursor-pointer items-center gap-1.5 text-[12px] text-ink-secondary">
                    <input
                      type="checkbox"
                      checked={reviewNotify}
                      onChange={e => setReviewNotify(e.target.checked)}
                      className="size-3.5 accent-accent"
                    />
                    <span>{dtCollabTeam("taskDetail.review.notify")}</span>
                  </label>
                  <div className="flex items-center gap-1.5">
                    <button type="button" onClick={() => setActionPane(null)} className={`${COLLAB_BUTTON} h-7 px-3 text-[12px]`}>{dtCollabTeam("common.cancel")}</button>
                    <button
                      type="button"
                      data-collab-task-review-confirm=""
                      disabled={busy || (actionPane === "reject" && !reviewBody.trim())}
                      onClick={() => void handleReview(actionPane === "approve" ? "approve" : "request_changes")}
                      className={cn(
                        `${COLLAB_BUTTON} h-7 px-3.5 text-[12px] font-medium`,
                        actionPane === "approve"
                          ? "bg-success text-white hover:opacity-90"
                          : "bg-orange-500 text-white hover:opacity-90",
                      )}
                    >
                      {busy && <Loader2 size={12} className="animate-spin" aria-hidden="true" />}
                      {dtCollabTeam(actionPane === "approve" ? "taskDetail.review.approveConfirm" : "taskDetail.review.rejectConfirm")}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {actionPane === "bot" && canExecute && (
              <div className="flex flex-col gap-2 rounded-2xl bg-card p-3.5 ring-1 ring-inset ring-accent/30">
                <div className="flex items-center justify-between">
                  <span className="text-[13px] font-medium text-ink">{dtCollabTeam("taskDetail.botPane.title")}</span>
                  <button type="button" onClick={() => setActionPane(null)} className="text-ink-tertiary hover:text-ink"><X size={13} /></button>
                </div>
                <p className="text-[12px] leading-relaxed text-ink-tertiary">
                  {dtCollabTeam("taskDetail.botPane.desc")}
                </p>
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {availableLocalBots.map(bot => (
                    <button
                      key={bot.id}
                      type="button"
                      disabled={busy}
                      data-collab-handoff-bot-pick={bot.id}
                      onClick={() => void handOffToLocalBot(bot.id)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-inset px-3 py-1.5 text-[13px] font-medium text-ink ring-1 ring-inset ring-ink/[0.08] hover:bg-accent/14 hover:text-accent-text hover:ring-accent/30 disabled:opacity-50"
                    >
                      <Bot size={13} aria-hidden="true" />
                      <span>{bot.name}</span>
                      {bot.chiefOfStaff && <span className="rounded bg-accent/15 px-1 text-[10px] text-accent-text">{dtCollabTeam("taskDetail.botPane.chiefBadge")}</span>}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <CollabTaskBotReviewCard task={task} />

            <CollabTaskCriteriaCard criteria={task.acceptance_criteria} />

            <div className="grid grid-cols-2 gap-2.5 rounded-2xl bg-card/65 p-3 text-[12px] ring-1 ring-inset ring-ink/[0.07]">
              <div>
                <div className="text-ink-tertiary">{dtCollabTeam("taskDetail.meta.assignee")}</div>
                <div className="mt-0.5 font-medium text-ink">{personLabel(task.assignee_id)}</div>
              </div>
              <div>
                <div className="text-ink-tertiary">{dtCollabTeam("taskDetail.meta.reviewer")}</div>
                <div className="mt-0.5 font-medium text-ink">
                  {task.reviewer_id ? personLabel(task.reviewer_id) : dtCollabTeam("taskDetail.meta.teamAdmin")}
                </div>
              </div>
              <div>
                <div className="text-ink-tertiary">{dtCollabTeam("task.field.channel")}</div>
                <div className="mt-0.5 flex items-center gap-1 font-medium text-ink">
                  <Hash size={11.5} className="text-ink-tertiary" aria-hidden="true" />
                  <span>{task.channel_name || dtCollabTeam("task.channelGeneral")}</span>
                </div>
              </div>
              <div>
                <div className="text-ink-tertiary">{dtCollabTeam("taskDetail.meta.due")}</div>
                <div className={cn("mt-0.5 flex items-center gap-1 font-medium", overdue ? "text-danger" : "text-ink")}>
                  <Calendar size={11.5} aria-hidden="true" />
                  <span>{task.due_at ? (overdue ? dtCollabTeam("taskDetail.meta.dueOverdue", { date: formatShortDueDate(task.due_at) }) : formatShortDueDate(task.due_at)) : dtCollabTeam("taskDetail.meta.notSet")}</span>
                </div>
              </div>
              {task.collaborator_ids.length > 0 && (
                <div className="col-span-2 border-t border-ink/[0.06] pt-2">
                  <div className="text-ink-tertiary">{dtCollabTeam("taskDetail.meta.collaborators")}</div>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {task.collaborator_ids.map(uid => (
                      <span key={uid} className="rounded-full bg-ink/[0.06] px-2 py-0.5 text-[12px] text-ink">
                        {personLabel(uid)}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <CollabTaskDeliverablesGallery
              deliverables={deliverables}
              latestBatchId={task.latest_submission_batch_id}
              downloadingId={downloadingId}
              onPreview={openMediaPreview}
              onDownload={(fileId, fileName) => void handleDownload(fileId, fileName)}
            />

            <CollabTaskTimeline
              updates={updates}
              downloadingId={downloadingId}
              onPreview={openMediaPreview}
              onDownload={(fileId, fileName) => void handleDownload(fileId, fileName)}
            />
          </div>
        )}
      </div>

      {task && (
        <form
          onSubmit={e => void handleSendComment(e)}
          className="flex shrink-0 items-center gap-2 border-t border-ink/[0.07] bg-app px-4 py-3"
        >
          <input
            ref={commentFileRef}
            id={commentFileId}
            type="file"
            className="sr-only"
            onChange={e => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) void handleUploadCommentFile(file);
            }}
          />
          <button
            type="button"
            disabled={busy}
            title={dtCollabTeam("taskDetail.comment.uploadRef")}
            aria-label={dtCollabTeam("taskDetail.comment.uploadRef")}
            onClick={() => commentFileRef.current?.click()}
            className="flex size-8 shrink-0 items-center justify-center rounded-full text-ink-secondary hover:bg-ink/[0.08] hover:text-ink"
          >
            <Paperclip size={15} aria-hidden="true" />
          </button>
          <input
            type="text"
            data-collab-task-comment-input=""
            placeholder={dtCollabTeam("taskDetail.comment.placeholder")}
            value={commentDraft}
            onChange={e => setCommentDraft(e.target.value)}
            disabled={busy}
            className={`${COLLAB_INPUT} h-9 py-1.5`}
          />
          <button
            type="submit"
            data-collab-task-comment-send=""
            disabled={busy || !commentDraft.trim()}
            aria-label={dtCollabTeam("taskDetail.comment.sendAria")}
            className={cn(
              "flex size-8 shrink-0 items-center justify-center rounded-full transition-colors",
              commentDraft.trim() && !busy
                ? "bg-accent text-accent-ink hover:opacity-90"
                : "bg-ink/[0.08] text-ink-tertiary",
            )}
          >
            {busy ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
          </button>
        </form>
      )}

      <CollabMediaPreviewDialog
        preview={previewMedia}
        downloading={downloadingId !== null}
        onClose={() => setPreviewMedia(null)}
        onDownload={(fileId, fileName) => void handleDownload(fileId, fileName)}
      />
    </section>
  );
}
