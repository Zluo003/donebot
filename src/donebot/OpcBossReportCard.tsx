import { useId, useState } from "react";
import {
  ArrowUpRight,
  Check,
  ChevronRight,
  Download,
  Eye,
  FileText,
  Film,
  Image as ImageIcon,
  Loader2,
  Music,
  Paperclip,
  RotateCcw,
} from "lucide-react";
import type {
  OpcBossOverview,
  OpcBossReportAttachment,
  OpcBossReportItem,
} from "../../shared/donebot-opc";
import { useLocalFileSave } from "@/components/AttachmentPreview";
import { BotAvatar } from "@/components/Avatar";
import { ChatMarkdown } from "@/components/ChatMarkdown";
import { cn } from "@/lib/cn";
import type { Bot } from "@/state/store";
import { notifyOpcOverviewChanged, opcApi } from "./opc-api";
import {
  claimReviseDraftWork,
  clearReviseDraft,
  releaseReviseDraftWork,
  useReviseDraft,
} from "./paperclip-revise-draft-store";
import { isDoneBotChineseLocale } from "./i18n/core";
import { formatOpcAttachmentCount, formatOpcFullTime, opcT } from "./i18n/opc";

function AttachmentKindIcon({ kind }: { kind: OpcBossReportAttachment["kind"] }) {
  switch (kind) {
    case "image": return <ImageIcon size={15} className="shrink-0 text-ink-tertiary" aria-hidden="true" />;
    case "video": return <Film size={15} className="shrink-0 text-ink-tertiary" aria-hidden="true" />;
    case "audio": return <Music size={15} className="shrink-0 text-ink-tertiary" aria-hidden="true" />;
    default: return <FileText size={15} className="shrink-0 text-ink-tertiary" aria-hidden="true" />;
  }
}

function attachmentKindLabel(kind: OpcBossReportAttachment["kind"]): string {
  switch (kind) {
    case "image": return opcT("report.kindImage");
    case "video": return opcT("report.kindVideo");
    case "audio": return opcT("report.kindAudio");
    default: return opcT("report.kindDocument");
  }
}

export function ReportAttachmentTile({
  attachment,
  onPreview,
}: {
  attachment: OpcBossReportAttachment;
  onPreview: () => void;
}) {
  const save = useLocalFileSave(
    attachment.path,
    attachment.name,
    { threadId: attachment.threadId, messageId: attachment.messageId },
  );

  return (
    <div className="flex min-w-0 items-center gap-3 rounded-xl border border-hairline/45 bg-panel px-3 py-2.5 transition-colors hover:border-hairline/75">
      <button
        type="button"
        onClick={onPreview}
        aria-label={opcT("report.previewAttachmentAria", { name: attachment.name })}
        className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-ink/[0.04] ring-[0.5px] ring-hairline/40"
      >
        {attachment.kind === "image" ? (
          <img
            src={attachment.previewUrl}
            alt={attachment.name}
            loading="lazy"
            className="size-full object-cover"
          />
        ) : (
          <AttachmentKindIcon kind={attachment.kind} />
        )}
      </button>

      <div className="min-w-0 flex-1">
        <button
          type="button"
          onClick={onPreview}
          className="block max-w-full truncate text-left text-[13px] font-medium text-ink hover:underline"
        >
          {attachment.name}
        </button>
        <div className="mt-0.5 text-[12px] text-ink-tertiary">
          {save.state === "failed" && save.reason ? (
            <span className="text-danger">{save.reason}</span>
          ) : save.state === "saved" ? (
            <span className="text-emerald-600 dark:text-emerald-400">{opcT("common.savedLocally")}</span>
          ) : (
            attachmentKindLabel(attachment.kind)
          )}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1">
        <button
          type="button"
          onClick={onPreview}
          className="inline-flex h-7 items-center gap-1 rounded-full bg-ink/[0.05] px-2.5 text-[12px] font-medium text-ink-secondary transition-colors hover:bg-ink/[0.1] hover:text-ink"
        >
          <Eye size={12} aria-hidden="true" /> {opcT("common.preview")}
        </button>
        <button
          type="button"
          disabled={save.state === "saving"}
          onClick={() => void save.save()}
          className="inline-flex h-7 items-center gap-1 rounded-full bg-ink/[0.05] px-2.5 text-[12px] font-medium text-ink-secondary transition-colors hover:bg-ink/[0.1] hover:text-ink disabled:opacity-45"
        >
          {save.state === "saving"
            ? <Loader2 size={12} className="animate-spin" aria-hidden="true" />
            : save.state === "saved"
              ? <Check size={12} aria-hidden="true" />
              : <Download size={12} aria-hidden="true" />}
          {save.state === "saving" ? opcT("common.downloading") : save.state === "saved" ? opcT("common.saved") : opcT("common.download")}
        </button>
      </div>
    </div>
  );
}

/**
 * Fallback normalizer for older remote runtimes that only return `waitingWorkflowRuns` +
 * `pendingArtifacts` without the unified `pendingReports` field.
 */
export function resolvePendingBossReports(overview: OpcBossOverview | null): OpcBossReportItem[] {
  if (!overview) return [];
  if (Array.isArray(overview.pendingReports)) return overview.pendingReports;

  const out: OpcBossReportItem[] = [];
  for (const run of overview.waitingWorkflowRuns ?? []) {
    const step = run.stepResults[run.currentStepIndex];
    if (!step) continue;
    const body = step.output?.trim() || opcT("report.stepCompletedNoBody");
    out.push({
      id: `wf:${run.id}:${run.currentStepIndex}`,
      source: "workflow",
      title: `${run.workflowName} · ${step.stepName}`,
      summary: body.replace(/\s+/g, " ").slice(0, 120),
      body,
      botId: step.botId,
      botName: step.botName,
      botColor: "blue",
      at: step.finishedAt ?? step.startedAt ?? run.startedAt,
      threadId: step.threadId ?? "",
      attachments: [],
      artifactIds: [],
      workflow: {
        runId: run.id,
        workflowId: run.workflowId,
        workflowName: run.workflowName,
        stepIndex: run.currentStepIndex,
        totalSteps: run.stepResults.length,
        stepName: step.stepName,
        isLastStep: run.currentStepIndex + 1 >= run.stepResults.length,
      },
    });
  }

  const byMsg = new Map<string, typeof overview.pendingArtifacts>();
  for (const art of overview.pendingArtifacts ?? []) {
    const key = `${art.botId}:${art.threadId}:${art.reportMessageId}`;
    const list = byMsg.get(key) ?? [];
    list.push(art);
    byMsg.set(key, list);
  }
  for (const items of byMsg.values()) {
    const primary = items[0]!;
    out.push({
      id: `msg:${primary.threadId}:${primary.reportMessageId}`,
      source: "bot_report",
      title: primary.title || primary.name,
      summary: primary.threadTitle || primary.name,
      body: opcT("report.deliveredAttachments", {
        names: items.map(i => `\`${i.name}\``).join(isDoneBotChineseLocale() ? "、" : ", "),
      }),
      botId: primary.botId,
      botName: primary.botName,
      botColor: primary.botColor,
      at: Math.max(...items.map(i => i.at)),
      threadId: primary.threadId,
      reportMessageId: primary.reportMessageId,
      attachments: items.map(i => ({
        id: i.id,
        name: i.name,
        path: i.path,
        kind: i.kind,
        mime: i.mime,
        threadId: i.threadId,
        messageId: i.messageId,
        previewUrl: i.previewUrl,
      })),
      artifactIds: items.map(i => i.id),
    });
  }
  return out.sort((a, b) => b.at - a.at || a.id.localeCompare(b.id));
}

export function OpcBossReportCard({
  report,
  bot,
  defaultExpanded = false,
  onResolved,
  onPreviewAttachment,
  onJumpChat,
}: {
  report: OpcBossReportItem;
  bot?: Bot;
  defaultExpanded?: boolean;
  onResolved: (reportId: string, decision: "approved" | "changes_requested") => void;
  onPreviewAttachment: (att: OpcBossReportAttachment, report: OpcBossReportItem) => void;
  onJumpChat: (report: OpcBossReportItem) => void;
}) {
  const panelId = useId();
  const draftKey = `report:${report.id}`;
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [draft, updateDraft] = useReviseDraft(draftKey);
  const [error, setError] = useState("");
  const busy = draft.working !== null;

  const approveLabel = report.workflow && !report.workflow.isLastStep ? opcT("common.approveAndContinue") : opcT("common.approve");

  const approve = async () => {
    if (!claimReviseDraftWork(draftKey, "approve")) return;
    setError("");
    try {
      if (report.source === "workflow" && report.workflow) {
        await opcApi.decideWorkflowRun(report.workflow.runId, { action: "approve" });
      } else if (report.artifactIds.length > 1) {
        await opcApi.reviewReport({
          botId: report.botId,
          status: "approved",
          artifactIds: report.artifactIds,
          threadId: report.threadId,
          reportTitle: report.title,
        });
      } else if (report.artifactIds.length === 1) {
        await opcApi.reviewArtifact(report.artifactIds[0]!, {
          botId: report.botId,
          status: "approved",
          threadId: report.threadId,
          artifactTitle: report.title,
        });
      }
      clearReviseDraft(draftKey);
      notifyOpcOverviewChanged("boss-console");
      onResolved(report.id, "approved");
    } catch (err) {
      setError(err instanceof Error ? err.message : opcT("common.approvalFailed"));
      releaseReviseDraftWork(draftKey);
    }
  };

  const requestChanges = async () => {
    if (!draft.revising) {
      setExpanded(true);
      updateDraft({ revising: true });
      return;
    }
    if (!claimReviseDraftWork(draftKey, "revise")) return;
    setError("");
    try {
      const note = draft.reason.trim();
      if (report.source === "workflow" && report.workflow) {
        await opcApi.decideWorkflowRun(report.workflow.runId, { action: "revise", note });
      } else if (report.artifactIds.length > 1) {
        await opcApi.reviewReport({
          botId: report.botId,
          status: "changes_requested",
          artifactIds: report.artifactIds,
          note,
          threadId: report.threadId,
          reportTitle: report.title,
          dispatchRevision: true,
        });
      } else if (report.artifactIds.length === 1) {
        await opcApi.reviewArtifact(report.artifactIds[0]!, {
          botId: report.botId,
          status: "changes_requested",
          note,
          threadId: report.threadId,
          artifactTitle: report.title,
          dispatchRevision: true,
        });
      }
      clearReviseDraft(draftKey);
      notifyOpcOverviewChanged("boss-console");
      onResolved(report.id, "changes_requested");
    } catch (err) {
      setError(err instanceof Error ? err.message : opcT("common.dispatchRevisionFailed"));
      releaseReviseDraftWork(draftKey);
    }
  };

  const authorMeta = [
    report.botName,
    report.department,
    report.roleTitle,
  ].filter(Boolean).join(" · ");

  return (
    <article className="py-3.5">
      {/* Header row: expandable disclosure trigger on the left, one-click decision actions on the right */}
      <div className="flex flex-wrap items-start gap-3">
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={panelId}
          onClick={() => setExpanded(v => !v)}
          className="group flex min-w-0 flex-1 items-start gap-2.5 rounded-xl px-1.5 py-1 text-left transition-colors hover:bg-ink/[0.03]"
        >
          <ChevronRight
            size={15}
            aria-hidden="true"
            className={cn(
              "mt-1 shrink-0 text-ink-tertiary transition-transform duration-150 group-hover:text-ink",
              expanded && "rotate-90 text-ink",
            )}
          />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="truncate text-[15px] font-semibold text-ink">{report.title}</span>
              <span className="shrink-0 rounded-full bg-ink/[0.06] px-2 py-0.5 text-[11px] font-medium text-ink-secondary">
                {report.workflow
                  ? `${report.workflow.workflowName} · ${report.workflow.stepIndex + 1}/${report.workflow.totalSteps}`
                  : opcT("common.formalReport")}
              </span>
              {report.attachments.length > 0 && (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-ink/[0.05] px-2 py-0.5 text-[11px] tabular-nums text-ink-secondary">
                  <Paperclip size={10.5} aria-hidden="true" />
                  {formatOpcAttachmentCount(report.attachments.length)}
                </span>
              )}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-2 text-[12px] text-ink-tertiary">
              <span>{authorMeta}</span>
              {report.at > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{formatOpcFullTime(report.at, false)}</span>
                </>
              )}
              {!expanded && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-ink-secondary">{opcT("report.clickToExpand")}</span>
                </>
              )}
            </div>
            {!expanded && report.summary && (
              <p className="mt-1.5 line-clamp-2 text-[13px] leading-relaxed text-ink-secondary">
                {report.summary}
              </p>
            )}
          </div>
        </button>

        <div className="flex shrink-0 items-center gap-1.5 pt-0.5">
          <button
            type="button"
            disabled={busy}
            onClick={() => void requestChanges()}
            className="inline-flex h-8 items-center gap-1 rounded-full bg-ink/[0.06] px-3 text-[13px] font-medium text-ink transition-colors hover:bg-ink/[0.11] disabled:opacity-45"
          >
            {draft.working === "revise" ? <Loader2 size={12.5} className="animate-spin" aria-hidden="true" /> : <RotateCcw size={12.5} aria-hidden="true" />}
            {draft.revising ? opcT("common.sendRevision") : opcT("common.requestChanges")}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void approve()}
            className="inline-flex h-8 items-center gap-1 rounded-full bg-ink px-3.5 text-[13px] font-medium text-app transition-opacity hover:opacity-85 disabled:opacity-45"
          >
            {draft.working === "approve" ? <Loader2 size={12.5} className="animate-spin" aria-hidden="true" /> : <Check size={12.5} aria-hidden="true" />}
            {approveLabel}
          </button>
        </div>
      </div>

      {/* Expanded formal report document sheet */}
      {expanded && (
        <div
          id={panelId}
          className="mt-3 overflow-hidden rounded-2xl border border-hairline/55 bg-card"
        >
          {/* Report masthead */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline/45 bg-ink/[0.02] px-5 py-3">
            <div className="flex min-w-0 items-center gap-2.5">
              {bot && <BotAvatar bot={bot} size={26} />}
              <div className="min-w-0">
                <div className="truncate text-[13px] font-medium text-ink">
                  {opcT("common.reporter", { author: authorMeta })}
                </div>
                <div className="text-[12px] text-ink-tertiary">
                  {report.workflow
                    ? opcT("report.sourceWorkflow", {
                      workflow: report.workflow.workflowName,
                      step: report.workflow.stepIndex + 1,
                      total: report.workflow.totalSteps,
                      stepName: report.workflow.stepName,
                    })
                    : opcT("report.sourceBotReport")}
                  {report.at > 0 ? ` · ${formatOpcFullTime(report.at, false)}` : ""}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onJumpChat(report)}
              className="inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-[12px] font-medium text-ink-secondary transition-colors hover:bg-ink/[0.06] hover:text-ink"
            >
              {opcT("common.viewOriginalChat")} <ArrowUpRight size={13} aria-hidden="true" />
            </button>
          </div>

          {/* Formal Markdown report body */}
          <div className="px-5 py-4 text-[14px] leading-7 text-ink">
            <ChatMarkdown text={report.body} />
          </div>

          {/* Report attachments section */}
          {report.attachments.length > 0 && (
            <div className="border-t border-hairline/45 bg-ink/[0.015] px-5 py-3.5">
              <div className="mb-2.5 flex items-center gap-1.5 text-[12px] font-medium text-ink-secondary">
                <Paperclip size={12.5} aria-hidden="true" />
                <span>{opcT("common.reportAttachments", { count: report.attachments.length })}</span>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {report.attachments.map(att => (
                  <ReportAttachmentTile
                    key={att.id}
                    attachment={att}
                    onPreview={() => onPreviewAttachment(att, report)}
                  />
                ))}
              </div>
            </div>
          )}

          {/* Optional revision note box */}
          {draft.revising && (
            <div className="border-t border-hairline/45 bg-inset/50 px-5 py-3.5">
              <label className="block space-y-1.5">
                <span className="text-[12px] font-medium text-ink-secondary">{opcT("report.reviseLabel")}</span>
                <textarea
                  value={draft.reason}
                  onChange={e => updateDraft({ reason: e.target.value })}
                  rows={2}
                  placeholder={opcT("report.revisePlaceholder")}
                  className="w-full resize-none rounded-xl border border-hairline/70 bg-panel px-3 py-2 text-[13px] leading-relaxed text-ink outline-none placeholder:text-ink-tertiary focus:border-ink/40"
                />
              </label>
              <div className="mt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => updateDraft({ revising: false })}
                  className="h-7 rounded-full px-3 text-[12px] text-ink-tertiary hover:bg-ink/[0.06] hover:text-ink"
                >
                  {opcT("common.cancelNote")}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void requestChanges()}
                  className="inline-flex h-7 items-center gap-1 rounded-full bg-ink/[0.08] px-3 text-[12px] font-medium text-ink hover:bg-ink/[0.14] disabled:opacity-45"
                >
                  {draft.working === "revise" ? <Loader2 size={12} className="animate-spin" aria-hidden="true" /> : <RotateCcw size={12} aria-hidden="true" />}
                  {opcT("common.sendRevision")}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {error && <p role="alert" className="mt-2 pl-6 text-[12px] text-danger">{error}</p>}
    </article>
  );
}
