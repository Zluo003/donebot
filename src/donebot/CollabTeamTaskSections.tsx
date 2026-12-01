import { useEffect, useState } from "react";
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  FileText,
  ListChecks,
  Loader2,
  MessageSquare,
  Music,
  Paperclip,
  Play,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { api } from "@/state/api";
import { cn } from "@/lib/cn";
import type {
  DoneBotCollabTaskPrefs,
  DoneBotTeamTask,
  DoneBotTeamTaskDetail,
  DoneBotTeamTaskUpdate,
} from "../../shared/donebot-collab";
import {
  displayPersonName,
  formatChatTime,
  formatFileSize,
  formatShortDueDate,
} from "./collab-types";
import { classifyChatMediaKind, formatMessageStamp } from "./collab-chat-helpers";
import { CollabAvatar } from "./CollabAvatar";
import { dtCollabTeam } from "./i18n/collab-team";

export function taskFileUrl(fileId: string, inline = false): string {
  return `/api/donebot/collab/tasks/files/${encodeURIComponent(fileId)}${inline ? "?inline=1" : ""}`;
}

export async function downloadTaskFile(fileId: string, fileName: string) {
  const res = await fetch(taskFileUrl(fileId, false), { credentials: "same-origin" });
  if (!res.ok) {
    let msg = dtCollabTeam("taskSec.err.downloadHttp", { status: res.status });
    try {
      const payload = await res.json() as { error?: string };
      if (payload?.error) msg = payload.error;
    } catch { /* ignore */ }
    throw new Error(msg);
  }
  const blob = await res.blob();
  const blobUrl = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = blobUrl;
  a.download = fileName || "file";
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
}

export function uploadTaskFile(
  teamId: string,
  taskId: string,
  kind: "submission" | "comment",
  file: File,
  body: string,
  notifyChannel: boolean,
  onProgress: (pct: number) => void,
  opts?: { batchId?: string; finalize?: boolean },
): Promise<DoneBotTeamTaskDetail> {
  const params = new URLSearchParams({ kind, name: file.name });
  if (body.trim()) params.set("body", body.trim());
  if (notifyChannel) params.set("notify_channel", "1");
  if (opts?.batchId) params.set("batch_id", opts.batchId);
  if (opts?.finalize === false) params.set("finalize", "0");
  const url = `/api/donebot/collab/teams/${teamId}/tasks/${taskId}/files?${params.toString()}`;
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url, true);
    xhr.setRequestHeader("Content-Type", file.type || "application/octet-stream");
    xhr.upload.onprogress = evt => {
      if (evt.lengthComputable && evt.total > 0) {
        onProgress(Math.min(100, Math.round((evt.loaded / evt.total) * 100)));
      }
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress(100);
        try {
          resolve(JSON.parse(xhr.responseText) as DoneBotTeamTaskDetail);
        } catch {
          reject(new Error(dtCollabTeam("taskSec.err.invalidTaskData")));
        }
        return;
      }
      let message = dtCollabTeam("taskSec.err.uploadHttp", { status: xhr.status });
      try {
        const parsed = JSON.parse(xhr.responseText) as { error?: string; message?: string };
        if (parsed?.error) message = parsed.error;
        else if (parsed?.message) message = parsed.message;
      } catch { /* ignore */ }
      reject(new Error(message));
    };
    xhr.onerror = () => reject(new Error(dtCollabTeam("taskSec.err.uploadNetwork")));
    xhr.ontimeout = () => reject(new Error(dtCollabTeam("taskSec.err.uploadTimeout")));
    xhr.send(file);
  });
}

const TASK_PREFS_EVENT = "donebot-collab-task-prefs-changed";

export function ChiefAutoSubmitToggle({ variant = "compact" }: { variant?: "compact" | "card" }) {
  const [enabled, setEnabled] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let alive = true;
    void api<DoneBotCollabTaskPrefs>("/api/donebot/collab/task-prefs")
      .then(res => {
        if (alive && typeof res?.chief_auto_submit_on_approve === "boolean") {
          setEnabled(res.chief_auto_submit_on_approve);
        }
      })
      .catch(() => {});
    const onChanged = (evt: Event) => {
      const detail = (evt as CustomEvent<DoneBotCollabTaskPrefs>).detail;
      if (detail && typeof detail.chief_auto_submit_on_approve === "boolean") {
        setEnabled(detail.chief_auto_submit_on_approve);
      }
    };
    window.addEventListener(TASK_PREFS_EVENT, onChanged);
    return () => {
      alive = false;
      window.removeEventListener(TASK_PREFS_EVENT, onChanged);
    };
  }, []);

  const toggle = async () => {
    if (saving) return;
    const next = !enabled;
    setSaving(true);
    setEnabled(next);
    try {
      const saved = await api<DoneBotCollabTaskPrefs>("/api/donebot/collab/task-prefs", {
        method: "PATCH",
        body: JSON.stringify({ chief_auto_submit_on_approve: next }),
      });
      const resolved = typeof saved?.chief_auto_submit_on_approve === "boolean" ? saved.chief_auto_submit_on_approve : next;
      setEnabled(resolved);
      window.dispatchEvent(new CustomEvent<DoneBotCollabTaskPrefs>(TASK_PREFS_EVENT, {
        detail: { chief_auto_submit_on_approve: resolved },
      }));
    } catch {
      setEnabled(!next);
    } finally {
      setSaving(false);
    }
  };

  const tooltip = dtCollabTeam("taskSec.autoSubmit.tooltip");

  if (variant === "card") {
    return (
      <div
        data-collab-task-prefs-card=""
        className="flex items-start justify-between gap-4 rounded-2xl bg-card/75 p-4 ring-1 ring-inset ring-ink/[0.08]"
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 text-[13px] font-medium text-ink">
            <ShieldCheck size={15} className="text-accent-text" aria-hidden="true" />
            <span>{dtCollabTeam("taskSec.autoSubmit.cardTitle")}</span>
          </div>
          <p className="mt-1 text-[12px] leading-relaxed text-ink-secondary">
            {dtCollabTeam("taskSec.autoSubmit.cardDesc")}
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          aria-label={dtCollabTeam("taskSec.autoSubmit.cardTitle")}
          data-collab-chief-auto-submit=""
          disabled={saving}
          onClick={() => void toggle()}
          className={cn(
            "relative mt-0.5 inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full p-0.5 transition-colors disabled:opacity-60",
            enabled ? "bg-accent" : "bg-ink/20",
          )}
        >
          <span
            className={cn(
              "inline-block size-5 rounded-full bg-white shadow-xs transition-transform",
              enabled ? "translate-x-5" : "translate-x-0",
            )}
          />
        </button>
      </div>
    );
  }

  return (
    <button
      type="button"
      role="switch"
      aria-checked={enabled}
      data-collab-chief-auto-submit=""
      disabled={saving}
      title={tooltip}
      onClick={() => void toggle()}
      className={cn(
        "inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-[12px] font-medium transition-colors ring-1 ring-inset disabled:opacity-60",
        enabled
          ? "bg-accent/14 text-accent-text ring-accent/30 hover:bg-accent/20"
          : "bg-ink/[0.04] text-ink-secondary ring-ink/[0.08] hover:bg-ink/[0.08] hover:text-ink",
      )}
    >
      <ShieldCheck size={12.5} aria-hidden="true" />
      <span>{dtCollabTeam(enabled ? "taskSec.autoSubmit.compactOn" : "taskSec.autoSubmit.compactOff")}</span>
    </button>
  );
}

export function buildBotHandOffPrompt(
  teamName: string,
  task: DoneBotTeamTask,
  latestFeedback?: DoneBotTeamTaskUpdate,
  opts?: { isChief?: boolean },
): string {
  const isChief = opts?.isChief === true;
  const lines = [
    dtCollabTeam(isChief ? "taskSec.handoff.chiefIntro" : "taskSec.handoff.botIntro", { team: teamName }),
    dtCollabTeam("taskSec.handoff.title", { title: task.title }),
    dtCollabTeam("taskSec.handoff.id", { teamId: task.team_id, taskId: task.id }),
  ];
  if (task.channel_name) lines.push(dtCollabTeam("taskSec.handoff.channel", { channel: task.channel_name }));
  if (task.due_at) lines.push(dtCollabTeam("taskSec.handoff.due", { due: formatShortDueDate(task.due_at) }));
  if (task.description?.trim()) lines.push(dtCollabTeam("taskSec.handoff.desc", { desc: task.description.trim() }));
  if (task.acceptance_criteria && task.acceptance_criteria.length > 0) {
    lines.push(dtCollabTeam("taskSec.handoff.criteria", {
      items: task.acceptance_criteria.map((c, idx) => `${idx + 1}. ${c}`).join("\n"),
    }));
  }
  if (task.source_quote?.trim()) lines.push(dtCollabTeam("taskSec.handoff.quote", { quote: task.source_quote.trim() }));
  if (latestFeedback?.body?.trim()) lines.push(dtCollabTeam("taskSec.handoff.feedback", { feedback: latestFeedback.body.trim() }));
  lines.push(dtCollabTeam(isChief ? "taskSec.handoff.chiefOutro" : "taskSec.handoff.botOutro"));
  return lines.join("\n\n");
}

export function CollabTaskCriteriaCard({ criteria }: { criteria?: readonly string[] }) {
  if (!criteria || criteria.length === 0) return null;
  return (
    <div
      data-collab-task-criteria=""
      className="flex flex-col gap-2 rounded-2xl bg-card/70 p-3 ring-1 ring-inset ring-ink/[0.07]"
    >
      <div className="flex items-center gap-1.5 text-[12px] font-semibold text-ink-secondary">
        <ListChecks size={13} className="text-accent-text" aria-hidden="true" />
        <span>{dtCollabTeam("taskSec.criteria.heading", { count: criteria.length })}</span>
      </div>
      <ol className="flex flex-col gap-1.5 pl-0.5">
        {criteria.map((item, idx) => (
          <li key={`${idx}-${item}`} className="flex items-start gap-2 text-[13px] leading-relaxed text-ink">
            <span className="mt-0.5 inline-flex size-4 shrink-0 items-center justify-center rounded-full bg-ink/[0.08] text-[11px] font-medium tabular-nums text-ink-secondary">
              {idx + 1}
            </span>
            <span className="min-w-0 flex-1 break-words">{item}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function CollabTaskBotReviewCard({ task }: { task: DoneBotTeamTask }) {
  const review = task.latest_bot_review;
  if (task.status === "bot_reviewing") {
    return (
      <div
        data-collab-task-bot-review="reviewing"
        className="flex items-start gap-2.5 rounded-2xl bg-sky-500/[0.08] p-3 ring-1 ring-inset ring-sky-500/25"
      >
        <Bot size={16} className="mt-0.5 shrink-0 text-sky-500" aria-hidden="true" />
        <div className="min-w-0 flex-1 text-[13px]">
          <div className="font-medium text-ink">{dtCollabTeam("taskSec.botReview.reviewingTitle")}</div>
          <p className="mt-0.5 text-[12px] text-ink-secondary">
            {dtCollabTeam("taskSec.botReview.reviewingDesc")}
          </p>
        </div>
      </div>
    );
  }
  if (!review) return null;
  const isPass = review.verdict === "pass";
  const isReject = review.verdict === "hard_fail";
  const boxCls = isPass
    ? "bg-emerald-500/[0.06] ring-emerald-500/25"
    : isReject
      ? "bg-purple-500/[0.07] ring-purple-500/25"
      : "bg-amber-500/[0.08] ring-amber-500/25";
  const titleText = isPass
    ? dtCollabTeam("taskSec.botReview.passTitle")
    : isReject
      ? dtCollabTeam("taskSec.botReview.rejectTitle", {
        current: task.auto_revision_count ?? 1,
        max: task.max_auto_revisions ?? 2,
      })
      : dtCollabTeam("taskSec.botReview.escalateTitle");
  return (
    <div
      data-collab-task-bot-review={review.verdict}
      className={cn("flex flex-col gap-2 rounded-2xl p-3 ring-1 ring-inset", boxCls)}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5 text-[13px] font-semibold text-ink">
          <Sparkles size={13.5} className={isPass ? "text-emerald-500" : isReject ? "text-purple-400" : "text-amber-500"} aria-hidden="true" />
          <span className="truncate">{titleText}</span>
        </div>
        {review.bot_name && (
          <span className="shrink-0 rounded-full bg-ink/[0.06] px-2 py-0 text-[11px] leading-5 text-ink-secondary">
            {review.bot_name}
          </span>
        )}
      </div>
      {review.summary && (
        <p className="whitespace-pre-wrap text-[13px] leading-relaxed text-ink">{review.summary}</p>
      )}
      {review.passed_items && review.passed_items.length > 0 && (
        <div className="flex flex-col gap-1">
          <div className="text-[11px] font-medium text-emerald-500">{dtCollabTeam("taskSec.botReview.passedItems")}</div>
          {review.passed_items.map((item, idx) => (
            <div key={idx} className="flex items-start gap-1.5 text-[12px] text-ink-secondary">
              <CheckCircle2 size={12.5} className="mt-0.5 shrink-0 text-emerald-500" aria-hidden="true" />
              <span>{item}</span>
            </div>
          ))}
        </div>
      )}
      {review.attention_items && review.attention_items.length > 0 && (
        <div className="flex flex-col gap-1">
          <div className="text-[11px] font-medium text-amber-500">{dtCollabTeam("taskSec.botReview.attentionItems")}</div>
          {review.attention_items.map((item, idx) => (
            <div key={idx} className="flex items-start gap-1.5 text-[12px] text-ink">
              <Eye size={12.5} className="mt-0.5 shrink-0 text-amber-500" aria-hidden="true" />
              <span>{item}</span>
            </div>
          ))}
        </div>
      )}
      {review.failed_criteria && review.failed_criteria.length > 0 && (
        <div className="flex flex-col gap-1">
          <div className="text-[11px] font-medium text-orange-500">{dtCollabTeam("taskSec.botReview.failedCriteria")}</div>
          {review.failed_criteria.map((item, idx) => (
            <div key={idx} className="flex items-start gap-1.5 text-[12px] text-ink">
              <AlertTriangle size={12.5} className="mt-0.5 shrink-0 text-orange-500" aria-hidden="true" />
              <span>{item}</span>
            </div>
          ))}
        </div>
      )}
      {review.actionable_fixes && review.actionable_fixes.length > 0 && (
        <div className="flex flex-col gap-1 rounded-xl bg-inset/60 px-2.5 py-2">
          <div className="text-[11px] font-medium text-ink-secondary">{dtCollabTeam("taskSec.botReview.actionableFixes")}</div>
          {review.actionable_fixes.map((item, idx) => (
            <div key={idx} className="text-[12px] text-ink">{idx + 1}. {item}</div>
          ))}
        </div>
      )}
    </div>
  );
}

export function CollabTaskDeliverablesGallery({
  deliverables,
  latestBatchId,
  downloadingId,
  onPreview,
  onDownload,
}: {
  deliverables: DoneBotTeamTaskUpdate[];
  latestBatchId?: string;
  downloadingId: string | null;
  onPreview: (u: DoneBotTeamTaskUpdate) => void;
  onDownload: (fileId: string, fileName: string) => void;
}) {
  if (deliverables.length === 0) return null;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <span className="text-[12px] font-semibold text-ink-secondary">
          {dtCollabTeam("taskSec.deliverables.heading", { count: deliverables.length })}
        </span>
        <span className="text-[11px] text-ink-tertiary">{dtCollabTeam("taskSec.deliverables.hint")}</span>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {deliverables.map((u, idx) => {
          const mediaKind = classifyChatMediaKind(u.file_mime, u.file_name);
          const isLatest = latestBatchId
            ? u.batch_id === latestBatchId
            : idx === deliverables.length - 1;
          return (
            <div
              key={u.id}
              className="group relative flex flex-col overflow-hidden rounded-xl bg-card ring-1 ring-inset ring-ink/[0.08]"
            >
              <button
                type="button"
                onClick={() => onPreview(u)}
                className="relative flex h-24 w-full items-center justify-center overflow-hidden bg-inset/70 text-ink-secondary hover:opacity-90"
              >
                {mediaKind === "image" && u.file_id ? (
                  <img
                    src={taskFileUrl(u.file_id, true)}
                    alt={u.file_name || dtCollabTeam("taskSec.deliverables.imageAlt")}
                    className="h-full w-full object-cover"
                  />
                ) : mediaKind === "video" ? (
                  <div className="flex flex-col items-center gap-1">
                    <span className="flex size-9 items-center justify-center rounded-full bg-black/55 text-white">
                      <Play size={16} aria-hidden="true" />
                    </span>
                    <span className="text-[11px]">{dtCollabTeam("taskSec.deliverables.playVideo")}</span>
                  </div>
                ) : mediaKind === "audio" ? (
                  <div className="flex flex-col items-center gap-1">
                    <Music size={22} className="text-amber-500" aria-hidden="true" />
                    <span className="text-[11px]">{dtCollabTeam("taskSec.deliverables.playAudio")}</span>
                  </div>
                ) : (
                  <FileText size={24} className="text-ink-tertiary" aria-hidden="true" />
                )}
                <span className={cn(
                  "absolute left-1.5 top-1.5 rounded-full px-1.5 py-0 text-[10px] font-semibold leading-4",
                  isLatest ? "bg-accent text-accent-ink" : "bg-black/60 text-white",
                )}>
                  {isLatest ? dtCollabTeam("taskSec.deliverables.versionLatest", { n: idx + 1 }) : `v${idx + 1}`}
                </span>
              </button>
              <div className="flex items-center gap-1.5 px-2.5 py-1.5">
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[12px] font-medium text-ink">{u.file_name || dtCollabTeam("taskSec.deliverables.fileFallback")}</div>
                  <div className="text-[11px] text-ink-tertiary">{formatFileSize(u.file_size)}</div>
                </div>
                {u.file_id && (
                  <button
                    type="button"
                    aria-label={dtCollabTeam("taskSec.downloadFileAria", { name: u.file_name || "" })}
                    disabled={downloadingId !== null}
                    onClick={() => onDownload(u.file_id!, u.file_name || "file")}
                    className="flex size-6 shrink-0 items-center justify-center rounded-full text-ink-secondary hover:bg-ink/[0.08] hover:text-ink"
                  >
                    {downloadingId === u.file_id
                      ? <Loader2 size={12} className="animate-spin" />
                      : <Download size={12} />}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function CollabTaskTimeline({
  updates,
  downloadingId,
  onPreview,
  onDownload,
}: {
  updates: DoneBotTeamTaskUpdate[];
  downloadingId: string | null;
  onPreview: (u: DoneBotTeamTaskUpdate) => void;
  onDownload: (fileId: string, fileName: string) => void;
}) {
  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-center gap-1.5 text-[12px] font-semibold text-ink-secondary">
        <MessageSquare size={12.5} aria-hidden="true" />
        <span>{dtCollabTeam("taskSec.timeline.heading", { count: updates.length })}</span>
      </div>
      <div className="flex flex-col gap-2">
        {updates.map(u => {
          const actorName = displayPersonName({
            remark: u.actor_remark,
            nickname: u.actor_nickname,
            email: u.actor_email,
          });
          if (u.kind === "status_change") {
            return (
              <div key={u.id} className="flex items-center gap-2 px-1 py-0.5 text-[12px] text-ink-tertiary">
                <Clock size={11.5} className="shrink-0" aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="font-medium text-ink-secondary">{actorName}</span> {u.body}
                </span>
                <span className="shrink-0 tabular-nums">{formatChatTime(u.created_at)}</span>
              </div>
            );
          }
          const badge = u.kind === "submission"
            ? { label: dtCollabTeam("taskSec.badge.submission"), cls: "bg-accent/14 text-accent-text ring-accent/25" }
            : u.kind === "approve"
              ? { label: dtCollabTeam("taskSec.badge.approve"), cls: "bg-success/14 text-success ring-success/25" }
              : u.kind === "request_changes"
                ? { label: dtCollabTeam("taskSec.badge.requestChanges"), cls: "bg-orange-500/15 text-orange-500 ring-orange-500/30" }
                : u.kind === "bot_review_pass"
                  ? { label: dtCollabTeam("taskSec.badge.botReviewPass"), cls: "bg-emerald-500/14 text-emerald-500 ring-emerald-500/25" }
                  : u.kind === "bot_reject"
                    ? { label: dtCollabTeam("taskSec.badge.botReject"), cls: "bg-purple-500/15 text-purple-400 ring-purple-500/30" }
                    : u.kind === "bot_escalate"
                      ? { label: dtCollabTeam("taskSec.badge.botEscalate"), cls: "bg-amber-500/15 text-amber-500 ring-amber-500/30" }
                      : null;
          const isBotActor = u.actor_kind === "bot";
          return (
            <div
              key={u.id}
              data-collab-task-update={u.kind}
              className={cn(
                "flex flex-col gap-1.5 rounded-2xl p-3 ring-1 ring-inset",
                u.kind === "request_changes" || u.kind === "bot_escalate"
                  ? "bg-orange-500/[0.06] ring-orange-500/25"
                  : u.kind === "bot_reject"
                    ? "bg-purple-500/[0.06] ring-purple-500/25"
                    : u.kind === "approve" || u.kind === "bot_review_pass"
                      ? "bg-success/[0.06] ring-success/25"
                      : "bg-card/80 ring-ink/[0.07]",
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-1.5">
                  <CollabAvatar
                    avatarUrl={u.actor_avatar_url}
                    remark={u.actor_remark}
                    nickname={u.actor_nickname}
                    email={u.actor_email}
                    size={22}
                  />
                  <span className="truncate text-[13px] font-medium text-ink">{actorName}</span>
                  {isBotActor && (
                    <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-ink/[0.07] px-1.5 py-0 text-[10px] font-medium leading-4 text-ink-secondary">
                      <Bot size={10} aria-hidden="true" />
                      {u.actor_bot_name?.trim() || dtCollabTeam("taskSec.botFallback")}
                    </span>
                  )}
                  {badge && (
                    <span className={cn("inline-flex shrink-0 rounded-full px-1.5 py-0 text-[10px] font-medium leading-4 ring-1 ring-inset", badge.cls)}>
                      {badge.label}
                    </span>
                  )}
                </div>
                <span className="shrink-0 text-[11px] text-ink-tertiary">{formatMessageStamp(u.created_at)}</span>
              </div>
              {u.body && (
                <p className="whitespace-pre-wrap break-words text-[13px] leading-relaxed text-ink">{u.body}</p>
              )}
              {u.file_id && (
                <div className="flex items-center gap-2 rounded-xl bg-inset/75 px-2.5 py-2 text-[12px] ring-1 ring-inset ring-ink/[0.07]">
                  <button
                    type="button"
                    onClick={() => onPreview(u)}
                    className="flex min-w-0 flex-1 items-center gap-2 text-left hover:text-accent-text"
                  >
                    <Paperclip size={13} className="shrink-0 text-ink-tertiary" aria-hidden="true" />
                    <span className="truncate font-medium">{u.file_name || dtCollabTeam("taskSec.attachmentFallback")}</span>
                    <span className="shrink-0 text-[11px] text-ink-tertiary">{formatFileSize(u.file_size)}</span>
                  </button>
                  <button
                    type="button"
                    aria-label={dtCollabTeam("taskSec.downloadFileAria", { name: u.file_name || "" })}
                    disabled={downloadingId !== null}
                    onClick={() => onDownload(u.file_id!, u.file_name || "file")}
                    className="flex size-7 shrink-0 items-center justify-center rounded-full text-ink-secondary hover:bg-ink/[0.08] hover:text-ink"
                  >
                    {downloadingId === u.file_id ? <Loader2 size={13} className="animate-spin" /> : <Download size={13} />}
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
