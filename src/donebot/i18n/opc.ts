import { createDoneBotTranslator, isDoneBotChineseLocale, type DoneBotMessage } from "@/donebot/i18n/core";
import { intlLocale } from "@/lib/i18n";

const OPC_MESSAGES = {
  "time.today": { en: "Today", zh: "今天", "zh-tw": "今天" },
  "time.yesterday": { en: "Yesterday", zh: "昨天", "zh-tw": "昨天" },
  "time.archive": { en: "Archive", zh: "历史归档", "zh-tw": "歷史封存" },
  "time.todayAt": { en: "Today {time}", zh: "今天 {time}", "zh-tw": "今天 {time}" },
  "time.tomorrowAt": { en: "Tomorrow {time}", zh: "明天 {time}", "zh-tw": "明天 {time}" },
  "time.greeting.lateNight": { en: "Working late", zh: "夜深了", "zh-tw": "夜深了" },
  "time.greeting.morning": { en: "Good morning", zh: "早上好", "zh-tw": "早安" },
  "time.greeting.noon": { en: "Good afternoon", zh: "中午好", "zh-tw": "午安" },
  "time.greeting.afternoon": { en: "Good afternoon", zh: "下午好", "zh-tw": "午安" },
  "time.greeting.evening": { en: "Good evening", zh: "晚上好", "zh-tw": "晚安" },

  "common.workbench": { en: "Workbench", zh: "工作台", "zh-tw": "工作台" },
  "common.originalChat": { en: "Original chat", zh: "原对话", "zh-tw": "原對話" },
  "common.viewOriginalChat": { en: "View original chat", zh: "查看原对话", "zh-tw": "檢視原對話" },
  "common.viewWorkflows": { en: "View workflows", zh: "查看流程", "zh-tw": "檢視流程" },
  "common.approve": { en: "Approve", zh: "通过", "zh-tw": "核准" },
  "common.approveAndContinue": { en: "Approve & continue", zh: "通过并继续", "zh-tw": "核准並繼續" },
  "common.requestChanges": { en: "Request changes", zh: "打回修改", "zh-tw": "退回修改" },
  "common.sendRevision": { en: "Send revision", zh: "发送修改", "zh-tw": "送出修改" },
  "common.cancelNote": { en: "Cancel note", zh: "取消批注", "zh-tw": "取消備註" },
  "common.cancel": { en: "Cancel", zh: "取消", "zh-tw": "取消" },
  "common.retry": { en: "Retry", zh: "重试", "zh-tw": "重試" },
  "common.download": { en: "Download", zh: "下载", "zh-tw": "下載" },
  "common.downloading": { en: "Downloading...", zh: "下载中", "zh-tw": "下載中" },
  "common.downloadingEllipsis": { en: "Downloading...", zh: "下载中…", "zh-tw": "下載中…" },
  "common.saved": { en: "Saved", zh: "已保存", "zh-tw": "已儲存" },
  "common.savedLocally": { en: "Saved locally", zh: "已保存到本地", "zh-tw": "已儲存至本機" },
  "common.preview": { en: "Preview", zh: "预览", "zh-tw": "預覽" },
  "common.formalReport": { en: "Formal report", zh: "正式汇报", "zh-tw": "正式回報" },
  "common.approvedBadge": { en: "Approved", zh: "已通过", "zh-tw": "已核准" },
  "common.actionFailed": {
    en: "Action failed. Please try again later.",
    zh: "操作失败，请稍后重试。",
    "zh-tw": "操作失敗，請稍後再試。",
  },
  "common.dispatchRevisionFailed": {
    en: "Failed to send revision feedback.",
    zh: "派发修改意见失败。",
    "zh-tw": "派發修改意見失敗。",
  },
  "common.approvalFailed": {
    en: "Approval failed. Please try again later.",
    zh: "审批操作失败，请稍后重试。",
    "zh-tw": "審核操作失敗，請稍後再試。",
  },
  "common.reportAttachments": {
    en: "Report attachments ({count})",
    zh: "汇报附件（{count}）",
    "zh-tw": "回報附件（{count}）",
  },
  "common.attachmentCount": {
    en: "{count} attachments",
    zh: "{count} 份附件",
    "zh-tw": "{count} 份附件",
  },
  "common.attachmentCountOne": { en: "1 attachment", zh: "1 份附件", "zh-tw": "1 份附件" },
  "common.reporter": { en: "From: {author}", zh: "汇报人：{author}", "zh-tw": "回報人：{author}" },
  "common.approvedAt": { en: "Approved: {time}", zh: "通过时间：{time}", "zh-tw": "核准時間：{time}" },
  "common.submittedAt": { en: "Submitted: {time}", zh: "提交时间：{time}", "zh-tw": "提交時間：{time}" },
  "common.everyMinutes": { en: "Every {count} min", zh: "每 {count} 分钟", "zh-tw": "每 {count} 分鐘" },
  "common.everyHours": { en: "Every {count} hr", zh: "每 {count} 小时", "zh-tw": "每 {count} 小時" },
  "common.everyHourOne": { en: "Every 1 hr", zh: "每 1 小时", "zh-tw": "每 1 小時" },
  "common.daily": { en: "Daily", zh: "每天", "zh-tw": "每天" },

  "sidebar.workbenchWithPending": {
    en: "Workbench ({count} pending approval)",
    zh: "工作台（{count} 项待审批）",
    "zh-tw": "工作台（{count} 項待審核）",
  },

  "console.oldCloudImageNotice": {
    en: "The connected cloud runtime image is an older version; upgrade the cloud service image to enable full Workbench reporting and workflows.",
    zh: "当前连接的云端实例镜像版本较旧；升级云端服务镜像后将自动启用完整工作台汇报与工作流能力。",
    "zh-tw": "目前連線的雲端執行個體映像檔版本較舊；升級雲端服務映像檔後將自動啟用完整工作台回報與工作流程功能。",
  },
  "console.loadFailed": {
    en: "Unable to load Workbench status right now. Please try again later.",
    zh: "暂时无法读取工作台运行状态，请稍后重试。",
    "zh-tw": "暫時無法讀取工作台執行狀態，請稍後再試。",
  },
  "console.statusApprovals": { en: "{count} pending approval", zh: "{count} 项待审批", "zh-tw": "{count} 項待審核" },
  "console.statusQuestions": { en: "{count} awaiting reply", zh: "{count} 项待回复/确认", "zh-tw": "{count} 項待回覆/確認" },
  "console.statusAlerts": { en: "{count} alerts", zh: "{count} 项异常告警", "zh-tw": "{count} 項異常警示" },
  "console.statusSmoothRunning": {
    en: "Running smoothly · {count} tasks in progress",
    zh: "运行平稳 · {count} 项任务正在后台推进",
    "zh-tw": "運作順暢 · {count} 項任務正在背景推進",
  },
  "console.statusSmoothUnread": {
    en: "Running smoothly · {count} unread reports",
    zh: "运行平稳 · 有 {count} 份新报告待查阅",
    "zh-tw": "運作順暢 · 有 {count} 份新報告待查閱",
  },
  "console.statusSmoothIdle": {
    en: "Running smoothly · Nothing needs your attention",
    zh: "运行平稳 · 当前暂无待处理事项",
    "zh-tw": "運作順暢 · 目前沒有待處理事項",
  },
  "console.refreshAria": { en: "Refresh Workbench", zh: "刷新工作台", "zh-tw": "重新整理工作台" },
  "console.refreshTitle": { en: "Refresh", zh: "刷新", "zh-tw": "重新整理" },
  "console.kpiAria": { en: "Core operating metrics", zh: "核心运行指标", "zh-tw": "核心運作指標" },
  "console.kpiNeedsYou": { en: "Needs your action", zh: "待我处理", "zh-tw": "待我處理" },
  "console.kpiAllClear": { en: "All clear", zh: "全部已清空", "zh-tw": "全部已清除" },
  "console.kpiApprovals": { en: "Approvals {count}", zh: "审批 {count}", "zh-tw": "審核 {count}" },
  "console.kpiQuestions": { en: "Questions {count}", zh: "提问 {count}", "zh-tw": "提問 {count}" },
  "console.kpiAlerts": { en: "Alerts {count}", zh: "告警 {count}", "zh-tw": "警示 {count}" },
  "console.kpiInProgress": { en: "In progress", zh: "正在进行", "zh-tw": "正在進行" },
  "console.kpiWorkflows": { en: "Workflows {count}", zh: "工作流 {count}", "zh-tw": "工作流程 {count}" },
  "console.kpiTasks": { en: "Tasks {count}", zh: "任务 {count}", "zh-tw": "任務 {count}" },
  "console.kpiIdle": { en: "Idle", zh: "当前空闲", "zh-tw": "目前閒置" },
  "console.kpiTodayReports": { en: "Today's reports", zh: "今日报告", "zh-tw": "今日報告" },
  "console.kpiUnreadReports": { en: "{count} unread reports", zh: "{count} 份未读报告", "zh-tw": "{count} 份未讀報告" },
  "console.kpiArchivedTotal": { en: "{count} archived total", zh: "累计归档 {count} 份", "zh-tw": "累計封存 {count} 份" },
  "console.kpiAutomation": { en: "Active automations", zh: "自动化运行", "zh-tw": "自動化運作" },
  "console.kpiAlertIssues": { en: "{count} issues need attention", zh: "{count} 项异常待处理", "zh-tw": "{count} 項異常待處理" },
  "console.kpiCompleted24h": { en: "{count} completed in 24h", zh: "近 24h 完成 {count} 次", "zh-tw": "近 24h 完成 {count} 次" },

  "queue.sectionAria": { en: "Needs your action", zh: "待我处理", "zh-tw": "待我處理" },
  "queue.allClear": {
    en: "Everything is running smoothly. No pending approvals, questions, or alerts.",
    zh: "一切运转顺畅，当前没有待审批、提问或异常事项。",
    "zh-tw": "一切運作順暢，目前沒有待審核、提問或異常事項。",
  },
  "queue.viewUnreadBriefings": {
    en: "View unread reports ({count})",
    zh: "查看未读报告（{count}）",
    "zh-tw": "檢視未讀報告（{count}）",
  },
  "queue.breakdownQuestions": {
    en: "Questions & confirmations {count}",
    zh: "提问与确认 {count}",
    "zh-tw": "提問與確認 {count}",
  },
  "queue.pendingRepliesHeader": { en: "Awaiting reply or confirmation", zh: "待回复与确认", "zh-tw": "待回覆與確認" },
  "queue.waitingReplyFallback": {
    en: "Waiting for your reply or confirmation",
    zh: "等待你回复或确认",
    "zh-tw": "等待你回覆或確認",
  },
  "queue.deny": { en: "Deny", zh: "拒绝", "zh-tw": "拒絕" },
  "queue.allow": { en: "Allow", zh: "允许", "zh-tw": "允許" },
  "queue.goReply": { en: "Reply", zh: "去回复", "zh-tw": "去回覆" },
  "queue.waitingBadge": { en: "Waiting for reply", zh: "等待回复或确认", "zh-tw": "等待回覆或確認" },
  "queue.waitingThreadFallback": {
    en: "This conversation has a question or permission request waiting for you",
    zh: "当前对话有提问或授权请求等待你处理",
    "zh-tw": "目前對話有提問或授權請求等待你處理",
  },
  "queue.handle": { en: "Open", zh: "去处理", "zh-tw": "去處理" },
  "queue.alertsHeader": { en: "Alerts & circuit breakers", zh: "异常与熔断告警", "zh-tw": "異常與熔斷警示" },
  "queue.workflowTripped": {
    en: "Workflow \"{name}\" paused by circuit breaker",
    zh: "工作流「{name}」已熔断暂停",
    "zh-tw": "工作流程「{name}」已熔斷暫停",
  },
  "queue.workflowTrippedFallback": {
    en: "Paused automatically after {count} consecutive failures.",
    zh: "连续失败 {count} 次，已自动暂停调度。",
    "zh-tw": "連續失敗 {count} 次，已自動暫停排程。",
  },
  "queue.resumeEnable": { en: "Resume", zh: "恢复启用", "zh-tw": "恢復啟用" },
  "queue.workflowFailed": {
    en: "Workflow \"{name}\" failed",
    zh: "工作流「{name}」执行失败",
    "zh-tw": "工作流程「{name}」執行失敗",
  },
  "queue.rerun": { en: "Run again", zh: "重新运行", "zh-tw": "重新執行" },
  "queue.heartbeatTripped": {
    en: "Check \"{name}\" tripped circuit breaker",
    zh: "巡检「{name}」已触发熔断",
    "zh-tw": "巡檢「{name}」已觸發熔斷",
  },
  "queue.heartbeatTrippedFallback": {
    en: "Automatically paused after consecutive failures.",
    zh: "连续失败已自动暂停。",
    "zh-tw": "連續失敗已自動暫停。",
  },
  "queue.resumeHeartbeat": { en: "Resume check", zh: "恢复巡检", "zh-tw": "恢復巡檢" },
  "queue.routineMissed": {
    en: "Routine \"{name}\" missed schedule",
    zh: "定时任务「{name}」未按时触发",
    "zh-tw": "排程任務「{name}」未按時觸發",
  },
  "queue.routineFailed": {
    en: "Routine \"{name}\" failed",
    zh: "定时任务「{name}」执行失败",
    "zh-tw": "排程任務「{name}」執行失敗",
  },
  "queue.viewDetails": { en: "View", zh: "去查看", "zh-tw": "前往檢視" },

  "dashboard.overviewAria": { en: "Workbench overview", zh: "工作台概览", "zh-tw": "工作台總覽" },
  "dashboard.openFullWorkbench": { en: "Open full Workbench", zh: "打开完整工作台", "zh-tw": "開啟完整工作台" },
  "dashboard.pendingApprovals": { en: "Pending approvals", zh: "待我审批", "zh-tw": "待我審核" },
  "dashboard.automation": { en: "Automation", zh: "自动化", "zh-tw": "自動化" },
  "dashboard.spend30d": { en: "30d compute", zh: "30日算力", "zh-tw": "30日算力" },
  "dashboard.spendRegionAria": {
    en: "Per-bot actual compute spend over last 30 days",
    zh: "单 Bot 近 30 日真实算力消耗明细",
    "zh-tw": "單一機器人近 30 日實際算力消耗明細",
  },
  "dashboard.spendTitle": {
    en: "Last {days}d actual spend",
    zh: "近 {days} 日实际消费透视",
    "zh-tw": "近 {days} 日實際消費明細",
  },
  "dashboard.spendBreakdown": {
    en: "LLM {llm} · Img {image} · Vid {video} · Music {music}",
    zh: "LLM {llm} · 图 {image} · 视 {video} · 乐 {music}",
    "zh-tw": "LLM {llm} · 圖 {image} · 影 {video} · 樂 {music}",
  },
  "dashboard.spendEmpty": {
    en: "No per-bot spend recorded yet",
    zh: "暂无单 Bot 消费记录",
    "zh-tw": "尚無單一機器人消費紀錄",
  },
  "dashboard.colEmployee": { en: "Bot", zh: "员工", "zh-tw": "成員" },
  "dashboard.colLlm": { en: "LLM", zh: "LLM", "zh-tw": "LLM" },
  "dashboard.colMedia": { en: "Media", zh: "媒体", "zh-tw": "媒體" },
  "dashboard.colTotal": { en: "Total", zh: "合计", "zh-tw": "合計" },
  "dashboard.pendingReportsHeading": { en: "Reports awaiting approval", zh: "待审批汇报", "zh-tw": "待審核回報" },
  "dashboard.reportCount": { en: "{count}", zh: "{count} 份", "zh-tw": "{count} 份" },
  "dashboard.attachmentsHint": {
    en: "{count} attachments (open Workbench to read & download)",
    zh: "{count} 份附件（去工作台展开阅读与下载）",
    "zh-tw": "{count} 份附件（前往工作台展開閱讀與下載）",
  },
  "dashboard.locateAria": { en: "Jump to \"{title}\"", zh: "定位到「{title}」", "zh-tw": "前往「{title}」" },
  "dashboard.revisePlaceholder": {
    en: "Write revision feedback (sent directly to this bot)...",
    zh: "写一句修改意见（将自动发给该 Bot 返工）…",
    "zh-tw": "輸入修改意見（將自動傳送給此機器人修改）…",
  },
  "dashboard.expandFullReport": { en: "Open full report", zh: "展开完整报告", "zh-tw": "展開完整報告" },

  "report.kindImage": { en: "Image attachment", zh: "图片附件", "zh-tw": "圖片附件" },
  "report.kindVideo": { en: "Video attachment", zh: "视频附件", "zh-tw": "影片附件" },
  "report.kindAudio": { en: "Audio attachment", zh: "音频附件", "zh-tw": "音訊附件" },
  "report.kindDocument": { en: "Document attachment", zh: "文档附件", "zh-tw": "文件附件" },
  "report.previewAttachmentAria": {
    en: "Preview attachment \"{name}\"",
    zh: "预览附件「{name}」",
    "zh-tw": "預覽附件「{name}」",
  },
  "report.stepCompletedNoBody": {
    en: "(Step completed with no additional report body)",
    zh: "（该步骤已完成，暂无补充说明正文）",
    "zh-tw": "（此步驟已完成，暫無補充說明內容）",
  },
  "report.deliveredAttachments": {
    en: "**Delivered attachments**: {names}",
    zh: "**交付附件**：{names}",
    "zh-tw": "**交付附件**：{names}",
  },
  "report.clickToExpand": { en: "Click to expand report", zh: "点击展开报告", "zh-tw": "點擊展開報告" },
  "report.sourceWorkflow": {
    en: "Source: workflow \"{workflow}\" step {step}/{total} \"{stepName}\"",
    zh: "来源：固定工作流「{workflow}」第 {step}/{total} 步「{stepName}」",
    "zh-tw": "來源：固定工作流程「{workflow}」第 {step}/{total} 步「{stepName}」",
  },
  "report.sourceBotReport": {
    en: "Source: formal deliverable report",
    zh: "来源：员工正式交付汇报",
    "zh-tw": "來源：AI 成員正式交付回報",
  },
  "report.reviseLabel": { en: "Revision feedback", zh: "打回修改意见", "zh-tw": "退回修改意見" },
  "report.revisePlaceholder": {
    en: "Write specific revision feedback. Clicking \"Send revision\" asks the reporter to revise and resubmit...",
    zh: "写一句具体修改意见，点击「发送修改」后将自动派发给汇报人返工并重交正式汇报…",
    "zh-tw": "填寫具體修改意見，點擊「送出修改」後將自動派發給回報人修改並重新提交正式回報…",
  },
  "report.previewItemAria": { en: "Preview \"{name}\"", zh: "预览「{name}」", "zh-tw": "預覽「{name}」" },
  "report.lightboxPreview": { en: "Lightbox preview", zh: "灯箱预览", "zh-tw": "燈箱預覽" },
  "report.approvalRowRevisePlaceholder": {
    en: "Write revision feedback. Clicking \"Send revision\" sends it to this bot to rework...",
    zh: "写一句修改意见，点击「发送修改」后自动派发给该员工返工…",
    "zh-tw": "填寫修改意見，點擊「送出修改」後自動派發給此成員修改…",
  },

  "briefings.sectionAria": { en: "Work reports", zh: "工作报告", "zh-tw": "工作報告" },
  "briefings.tablistAria": { en: "Work report views", zh: "工作报告视图", "zh-tw": "工作報告檢視" },
  "briefings.tabBriefings": { en: "Latest reports", zh: "最新报告", "zh-tw": "最新報告" },
  "briefings.tabApproved": { en: "Approved archive", zh: "已通过归档", "zh-tw": "已核准封存" },
  "briefings.tabAttachments": { en: "Deliverables", zh: "交付附件", "zh-tw": "交付附件" },
  "briefings.unreadCountBadge": { en: "{count} unread", zh: "{count} 未读", "zh-tw": "{count} 未讀" },
  "briefings.markAllRead": { en: "Mark all read", zh: "全部标为已读", "zh-tw": "全部標為已讀" },
  "briefings.sourceWorkflowDone": { en: "{name} · Completed", zh: "{name} · 已完成", "zh-tw": "{name} · 已完成" },
  "briefings.sourceRoutine": { en: "Routine report", zh: "定时汇报", "zh-tw": "排程回報" },
  "briefings.sourceBriefing": { en: "Work report", zh: "工作报告", "zh-tw": "工作報告" },
  "briefings.unreadAria": { en: "Unread", zh: "未读", "zh-tw": "未讀" },
  "briefings.clickExpandBody": { en: "Click to expand", zh: "点击展开正文", "zh-tw": "點擊展開內容" },
  "briefings.markRead": { en: "Mark read", zh: "标为已读", "zh-tw": "標為已讀" },
  "briefings.read": { en: "Read", zh: "已读", "zh-tw": "已讀" },
  "briefings.viewReportChatAria": {
    en: "View original chat for \"{title}\"",
    zh: "查看「{title}」原对话",
    "zh-tw": "檢視「{title}」原對話",
  },
  "briefings.filterAll": { en: "All", zh: "全部", "zh-tw": "全部" },
  "briefings.filterImage": { en: "Images", zh: "图片", "zh-tw": "圖片" },
  "briefings.filterVideo": { en: "Videos", zh: "视频", "zh-tw": "影片" },
  "briefings.filterAudio": { en: "Audio", zh: "音频", "zh-tw": "音訊" },
  "briefings.filterDocument": { en: "Documents", zh: "文档", "zh-tw": "文件" },
  "briefings.emptyAttachmentsTitle": {
    en: "No deliverable attachments yet",
    zh: "暂无可预览的交付附件",
    "zh-tw": "尚無可預覽的交付附件",
  },
  "briefings.emptyAttachmentsDesc": {
    en: "Images, videos, documents, and tables attached to bot reports are gathered here for quick preview and download.",
    zh: "AI 员工在汇报中附带的图片、视频、文档与表格会统一汇集在这里，方便一键预览与保存。",
    "zh-tw": "AI 成員在回報中附帶的圖片、影片、文件與表格會統一彙整於此，方便一鍵預覽與儲存。",
  },
  "briefings.readStatusFilterAria": { en: "Filter by read status", zh: "已读状态筛选", "zh-tw": "已讀狀態篩選" },
  "briefings.unreadOnly": { en: "Unread only", zh: "仅未读", "zh-tw": "僅未讀" },
  "briefings.allDepartments": { en: "All departments", zh: "全部部门", "zh-tw": "所有部門" },
  "briefings.searchSr": { en: "Search work reports", zh: "搜索工作报告", "zh-tw": "搜尋工作報告" },
  "briefings.searchPlaceholder": {
    en: "Filter by title, sender, or department...",
    zh: "按标题、汇报人或部门筛选…",
    "zh-tw": "依標題、回報人或部門篩選…",
  },
  "briefings.emptyNoMatchTitle": { en: "No matching reports", zh: "没有匹配的报告", "zh-tw": "沒有符合的報告" },
  "briefings.emptyNoMatchDesc": {
    en: "Try a different keyword or clear your filters.",
    zh: "试试更换关键词或清空筛选条件。",
    "zh-tw": "請嘗試更換關鍵字或清除篩選條件。",
  },
  "briefings.emptyApprovedTitle": {
    en: "No approved reports yet",
    zh: "暂无已通过归档的汇报",
    "zh-tw": "尚無已核准封存的回報",
  },
  "briefings.emptyApprovedDesc": {
    en: "Reports and workflow outputs you approve in \"Needs your action\" are automatically archived here by date.",
    zh: "在上方「待我处理」点击「通过」的汇报与工作流产物，会按日期自动归档在这里。",
    "zh-tw": "在上方「待我處理」點擊「核准」的回報與工作流程產出，會依日期自動封存於此。",
  },
  "briefings.emptyAllReadTitle": { en: "All reports have been read", zh: "全部报告均已阅读", "zh-tw": "所有報告皆已閱讀" },
  "briefings.emptyAllReadDesc": {
    en: "Switch to \"All\" to revisit recent reports.",
    zh: "可以切换到「全部」回顾近期历史报告。",
    "zh-tw": "可切換至「全部」回顧近期歷史報告。",
  },
  "briefings.emptyBriefingsTitle": { en: "No reports yet", zh: "暂无免审批工作报告", "zh-tw": "尚無免審核工作報告" },
  "briefings.emptyBriefingsDesc": {
    en: "Regular bot updates, structured summaries, no-gate workflow outputs, and routine briefings appear here automatically.",
    zh: "无需审批的员工报告、结构化总结、无审批门工作流结果以及定时任务简报，都会自动汇聚在这里供你随时阅览。",
    "zh-tw": "無需審核的成員報告、結構化摘要、免審核節點的工作流程結果以及排程任務簡報，皆會自動彙整於此供你隨時查閱。",
  },
  "briefings.paginationAria": { en: "Work reports pagination", zh: "工作报告分页", "zh-tw": "工作報告分頁" },
  "briefings.paginationSummary": {
    en: "{total} items · Page {page} / {totalPages}",
    zh: "共 {total} 条 · 第 {page} / {totalPages} 页",
    "zh-tw": "共 {total} 筆 · 第 {page} / {totalPages} 頁",
  },
  "briefings.prevPage": { en: "Previous", zh: "上一页", "zh-tw": "上一頁" },
  "briefings.nextPage": { en: "Next", zh: "下一页", "zh-tw": "下一頁" },
  "briefings.pageAria": { en: "Page {page}", zh: "第 {page} 页", "zh-tw": "第 {page} 頁" },

  "approvedDrawer.title": { en: "Approved reports", zh: "已通过汇报", "zh-tw": "已核准回報" },
  "approvedDrawer.back": { en: "Back to approved reports", zh: "返回已通过汇报", "zh-tw": "返回已核准回報" },
  "approvedDrawer.closeAria": { en: "Close approved reports drawer", zh: "关闭已通过汇报栏", "zh-tw": "關閉已核准回報欄" },
  "approvedDrawer.searchSr": { en: "Search approved reports", zh: "搜索已通过汇报", "zh-tw": "搜尋已核准回報" },
  "approvedDrawer.emptyNoMatchTitle": {
    en: "No matching approved reports",
    zh: "没有匹配的已通过汇报",
    "zh-tw": "沒有符合的已核准回報",
  },
  "approvedDrawer.emptyNoMatchDesc": {
    en: "Try a different keyword or clear the filter.",
    zh: "试试更换关键词或清空筛选。",
    "zh-tw": "請嘗試更換關鍵字或清除篩選。",
  },
  "approvedDrawer.emptyTitle": { en: "No approved reports yet", zh: "暂无已通过的汇报", "zh-tw": "尚無已核准的回報" },
  "approvedDrawer.emptyDesc": {
    en: "Reports and attachments you approve in Workbench are archived here by date for easy review and download.",
    zh: "你在工作台点击「通过」的汇报与附件都会按日期归档在这里，随时查阅和下载。",
    "zh-tw": "你在工作台點擊「核准」的回報與附件都會依日期封存於此，方便隨時查閱與下載。",
  },

  "preview.tooLarge": {
    en: "File exceeds 2 MB. Please download it to view locally.",
    zh: "文件体积超过 2 MB，请直接下载到本地查看。",
    "zh-tw": "檔案大小超過 2 MB，請直接下載至本機檢視。",
  },
  "preview.loadFailed": {
    en: "Unable to read this attachment right now. You can download it to view locally.",
    zh: "暂时无法读取该附件内容，可直接下载到本地查看。",
    "zh-tw": "暫時無法讀取此附件內容，可直接下載至本機檢視。",
  },
  "preview.subtitle": { en: "Report attachment preview", zh: "汇报附件预览", "zh-tw": "回報附件預覽" },
  "preview.renderedView": { en: "Rendered view", zh: "排版预览", "zh-tw": "排版預覽" },
  "preview.viewSource": { en: "View source", zh: "查看源码", "zh-tw": "檢視原始碼" },
  "preview.closeAria": { en: "Close preview", zh: "关闭预览", "zh-tw": "關閉預覽" },
  "preview.downloadLocal": { en: "Download locally", zh: "下载到本地", "zh-tw": "下載至本機" },
  "preview.loading": { en: "Loading attachment...", zh: "正在加载附件内容…", "zh-tw": "正在載入附件內容…" },
  "preview.unsupported": {
    en: "This file format cannot be previewed inline. Download it to open locally.",
    zh: "该文件格式暂不支持在窗口内直接预览，可直接下载到本地打开。",
    "zh-tw": "此檔案格式暫不支援於視窗內直接預覽，可直接下載至本機開啟。",
  },
  "preview.downloadAttachment": { en: "Download attachment", zh: "下载附件", "zh-tw": "下載附件" },

  "artifacts.statusPending": { en: "Pending", zh: "待审", "zh-tw": "待審" },
  "artifacts.statusApproved": { en: "Approved", zh: "已通过", "zh-tw": "已核准" },
  "artifacts.statusRevise": { en: "Needs changes", zh: "需修改", "zh-tw": "需修改" },
  "artifacts.submitFailed": { en: "Failed to submit review.", zh: "提交审批失败。", "zh-tw": "提交審核失敗。" },
  "artifacts.downloadAria": { en: "Download {name}", zh: "下载 {name}", "zh-tw": "下載 {name}" },
  "artifacts.downloadOriginal": { en: "Download original file", zh: "下载原文件", "zh-tw": "下載原始檔案" },
  "artifacts.prevAria": { en: "Previous item", zh: "上一个作品", "zh-tw": "上一個作品" },
  "artifacts.nextAria": { en: "Next item", zh: "下一个作品", "zh-tw": "下一個作品" },
  "artifacts.openOrDownloadDoc": { en: "Open or download document", zh: "打开或下载文档", "zh-tw": "開啟或下載文件" },
  "artifacts.lastNote": { en: "Previous note: {note}", zh: "上次批注：{note}", "zh-tw": "上次備註：{note}" },
  "artifacts.revisePlaceholder": {
    en: "Need changes? Enter feedback and click \"Request changes\" to send it back to this bot...",
    zh: "需要调整？直接输入批注并点「打回修改」，将自动派给该 Bot 返工…",
    "zh-tw": "需要調整？輸入備註並點擊「退回修改」，將自動派發給此機器人修改…",
  },
  "artifacts.approveFinal": { en: "Approve final", zh: "通过定稿", "zh-tw": "核准定稿" },
  "artifacts.skillLab": { en: "Skill Lab", zh: "能力实验室", "zh-tw": "能力實驗室" },
  "artifacts.skillLabTitle": {
    en: "Version snapshot rollback & real-task evaluations",
    zh: "版本快照回滚与真题试岗评测",
    "zh-tw": "版本快照還原與實測評鑑",
  },
  "artifacts.loading": { en: "Loading deliverables...", zh: "加载作品柜…", "zh-tw": "載入作品櫃…" },
  "artifacts.emptyAll": { en: "No deliverables yet", zh: "还没有交付作品", "zh-tw": "尚未有交付作品" },
  "artifacts.emptyFiltered": { en: "No matching deliverables", zh: "当前筛选下暂无作品", "zh-tw": "目前篩選條件下沒有作品" },
  "artifacts.emptyDesc": {
    en: "Images, videos, audio, and documents created by {name} are collected here for review.",
    zh: "{name} 生成的图片、视频、音频和文档会自动收录在这里，供你随时审阅。",
    "zh-tw": "{name} 產出的圖片、影片、音訊與文件會自動收錄於此，供你隨時審閱。",
  },

  "heartbeat.sectionTitle": { en: "24h Silent Checks", zh: "24h 静默巡检", "zh-tw": "24h 靜默巡檢" },
  "heartbeat.subtitle": {
    en: "Quiet when all is well · Auto circuit breaker on repeated failures",
    zh: "无事静默不打扰 · 连续失败自动熔断防跑飞",
    "zh-tw": "無事靜默不打擾 · 連續失敗自動熔斷防失控",
  },
  "heartbeat.collapse": { en: "Collapse", zh: "收起", "zh-tw": "收合" },
  "heartbeat.newShort": { en: "New", zh: "新建", "zh-tw": "新增" },
  "heartbeat.newCheck": { en: "New check", zh: "新建巡检", "zh-tw": "新增巡檢" },
  "heartbeat.createFailed": { en: "Failed to create check.", zh: "创建巡检任务失败。", "zh-tw": "建立巡檢任務失敗。" },
  "heartbeat.toggleFailed": { en: "Failed to update status.", zh: "切换状态失败。", "zh-tw": "切換狀態失敗。" },
  "heartbeat.runFailed": { en: "Failed to run check now.", zh: "立即巡检失败。", "zh-tw": "立即巡檢失敗。" },
  "heartbeat.resetFailed": { en: "Failed to reset circuit breaker.", zh: "解除熔断失败。", "zh-tw": "解除熔斷失敗。" },
  "heartbeat.onDutyBot": { en: "Assigned bot", zh: "值班员工", "zh-tw": "值班成員" },
  "heartbeat.name": { en: "Check name", zh: "巡检名称", "zh-tw": "巡檢名稱" },
  "heartbeat.namePlaceholder": {
    en: "e.g. Competitor updates & comment watch",
    zh: "如：竞品动态与评论区巡检",
    "zh-tw": "例：競品動態與留言區巡檢",
  },
  "heartbeat.prompt": { en: "Check instructions", zh: "巡检说明", "zh-tw": "巡檢說明" },
  "heartbeat.promptPlaceholder": {
    en: "Describe what this bot should inspect each cycle and when to alert you...",
    zh: "告诉 AI 员工每次巡检要查什么、什么情况下需要叫醒你…",
    "zh-tw": "告訴 AI 成員每次巡檢要檢查什麼、什麼情況需要通知你…",
  },
  "heartbeat.frequency": { en: "Frequency:", zh: "频率：", "zh-tw": "頻率：" },
  "heartbeat.silentWhenOk": {
    en: "Stay quiet when OK, notify on findings",
    zh: "无事静默，有事推送",
    "zh-tw": "無事靜默，有狀況才通知",
  },
  "heartbeat.breakerPrefix": { en: "Trip breaker after", zh: "连续失败", "zh-tw": "連續失敗" },
  "heartbeat.breakerSuffix": { en: "consecutive failures", zh: "次自动熔断", "zh-tw": "次自動熔斷" },
  "heartbeat.save": { en: "Save check", zh: "保存巡检", "zh-tw": "儲存巡檢" },
  "heartbeat.emptyDesc": {
    en: "Schedule quiet background checks: silent when nothing changes, alert when something matters, with automatic failure protection.",
    zh: "设定定时巡检任务：无异常时静默不打扰，发现变化再推送；连续失败自动熔断保护算力。",
    "zh-tw": "設定排程巡檢任務：無異常時靜默不打擾，發現異動再通知；連續失敗自動熔斷以保護算力。",
  },
  "heartbeat.createFirst": { en: "Create first check", zh: "开启首条巡检", "zh-tw": "建立第一條巡檢" },
  "heartbeat.silentTag": { en: " · Silent when OK", zh: " · 无事静默", "zh-tw": " · 無事靜默" },
  "heartbeat.trippedFallback": {
    en: "Automatically paused after consecutive failures",
    zh: "连续失败已触发自动熔断保护",
    "zh-tw": "連續失敗已觸發自動熔斷保護",
  },
  "heartbeat.resetAndResume": { en: "Reset & resume", zh: "解除熔断并恢复", "zh-tw": "解除熔斷並恢復" },
  "heartbeat.lastResult": {
    en: "Last result ({time}): {summary}",
    zh: "上次结果（{time}）：{summary}",
    "zh-tw": "上次結果（{time}）：{summary}",
  },
  "heartbeat.runNowTitle": { en: "Run check now", zh: "立即巡检一次", "zh-tw": "立即巡檢一次" },
  "heartbeat.runNowAria": { en: "Run \"{name}\" now", zh: "立即运行「{name}」", "zh-tw": "立即執行「{name}」" },
  "heartbeat.deleteTitle": { en: "Delete check", zh: "删除巡检", "zh-tw": "刪除巡檢" },
  "heartbeat.deleteAria": { en: "Delete \"{name}\"", zh: "删除「{name}」", "zh-tw": "刪除「{name}」" },
  "heartbeat.toggleAria": { en: "Toggle \"{name}\"", zh: "开关「{name}」", "zh-tw": "開關「{name}」" },

  "studio.defaultCaseTitle": { en: "Benchmark task {num}", zh: "代表性真题 {num}", "zh-tw": "代表性實測題 {num}" },
  "studio.fallbackCaseTitle": { en: "Eval case {num}", zh: "试岗题 {num}", "zh-tw": "實測題 {num}" },
  "studio.loadFailed": { en: "Failed to load Skill Lab.", zh: "加载能力实验室失败。", "zh-tw": "載入能力實驗室失敗。" },
  "studio.snapshotSaved": { en: "Saved snapshot \"{label}\"", zh: "已保存快照「{label}」", "zh-tw": "已儲存快照「{label}」" },
  "studio.snapshotSaveFailed": { en: "Failed to save snapshot.", zh: "保存快照失败。", "zh-tw": "儲存快照失敗。" },
  "studio.snapshotRestored": {
    en: "Rolled back to \"{label}\" (current state backed up automatically)",
    zh: "已安全回滚至「{label}」（回滚前状态已自动备份）",
    "zh-tw": "已安全還原至「{label}」（還原前狀態已自動備份）",
  },
  "studio.snapshotRestoreFailed": { en: "Failed to restore snapshot.", zh: "回滚快照失败。", "zh-tw": "還原快照失敗。" },
  "studio.snapshotDeleteFailed": { en: "Failed to delete snapshot.", zh: "删除快照失败。", "zh-tw": "刪除快照失敗。" },
  "studio.needOnePrompt": { en: "Enter at least 1 test prompt.", zh: "请至少填写 1 条测试提示词。", "zh-tw": "請至少填寫 1 則測試提示詞。" },
  "studio.evalsDone": {
    en: "Completed {count} benchmark evaluations and generated verified samples for Bot Market.",
    zh: "已完成 {count} 条真题试岗评测，已生成广场「实测认证」样例。",
    "zh-tw": "已完成 {count} 則實測評鑑，已產生廣場「實測認證」範例。",
  },
  "studio.casesSaved": { en: "Benchmark cases saved.", zh: "黄金测试题已保存。", "zh-tw": "黃金測試題已儲存。" },
  "studio.title": { en: "Skill Lab · {name}", zh: "能力实验室 · {name}", "zh-tw": "能力實驗室 · {name}" },
  "studio.subtitle": {
    en: "SOUL & skill snapshots for safe rollback · Real-task evaluation comparisons",
    zh: "SOUL 与技能版本快照防翻车 · 真题试岗实测对比",
    "zh-tw": "SOUL 與技能版本快照防出錯 · 實測評鑑對照",
  },
  "studio.closeAria": { en: "Close Skill Lab", zh: "关闭能力实验室", "zh-tw": "關閉能力實驗室" },
  "studio.tabSnapshots": { en: "Snapshots & rollback", zh: "版本快照与回滚", "zh-tw": "版本快照與還原" },
  "studio.tabEvals": { en: "Evaluations (Evals)", zh: "真题试岗（Evals）", "zh-tw": "實測評鑑（Evals）" },
  "studio.publishVerified": {
    en: "Publish to Market with verified badge",
    zh: "带实测认证发到广场",
    "zh-tw": "附帶實測認證發布至廣場",
  },
  "studio.labelPlaceholder": {
    en: "Label for current SOUL + Skills (e.g. v1.2 stable)",
    zh: "给当前 SOUL + Skills 起个版本标签（如：v1.2 稳定版）",
    "zh-tw": "為目前的 SOUL + Skills 命名版本標籤（例：v1.2 穩定版）",
  },
  "studio.saveSnapshot": { en: "Save snapshot", zh: "保存当前快照", "zh-tw": "儲存目前快照" },
  "studio.emptySnapshots": {
    en: "No snapshots saved yet. Save one before major SOUL.md or skill edits so you can roll back anytime.",
    zh: "还没有保存过配置快照。每次大改 SOUL.md 或技能前先存一个快照，改坏随时一键回滚。",
    "zh-tw": "尚未儲存任何設定快照。每次大幅修改 SOUL.md 或技能前先儲存快照，改壞隨時一鍵還原。",
  },
  "studio.skillCountMeta": { en: "{count} skills", zh: "{count} 技能", "zh-tw": "{count} 技能" },
  "studio.deleteSnapshotAria": {
    en: "Delete snapshot \"{label}\"",
    zh: "删除快照「{label}」",
    "zh-tw": "刪除快照「{label}」",
  },
  "studio.diffHeading": {
    en: "Snapshot \"{label}\" vs current SOUL.md",
    zh: "快照「{label}」vs 当前 SOUL.md",
    "zh-tw": "快照「{label}」對照目前 SOUL.md",
  },
  "studio.diffMeta": {
    en: "{skills} skills · Current state will be backed up before restoring",
    zh: "包含 {skills} 个 Skill · 回滚前将自动保存当前状态备份",
    "zh-tw": "包含 {skills} 個 Skill · 還原前將自動備份目前狀態",
  },
  "studio.diffMetaWithSupport": {
    en: "{skills} skills ({files} attached files) · Current state will be backed up before restoring",
    zh: "包含 {skills} 个 Skill（含 {files} 个附属文件） · 回滚前将自动保存当前状态备份",
    "zh-tw": "包含 {skills} 個 Skill（含 {files} 個附屬檔案） · 還原前將自動備份目前狀態",
  },
  "studio.restoreVersion": { en: "Restore version", zh: "恢复此版本", "zh-tw": "還原此版本" },
  "studio.noDiff": {
    en: "Current SOUL.md matches this snapshot exactly.",
    zh: "当前 SOUL.md 与该快照完全一致。",
    "zh-tw": "目前 SOUL.md 與此快照完全一致。",
  },
  "studio.snapshotSkillsHeading": {
    en: "Skills in snapshot ({count})",
    zh: "快照包含的技能（{count}）",
    "zh-tw": "快照包含的技能（{count}）",
  },
  "studio.skillEnabled": { en: "Enabled", zh: "启用", "zh-tw": "啟用" },
  "studio.skillDisabled": { en: "Disabled", zh: "停用", "zh-tw": "停用" },
  "studio.supportFilesCount": { en: " · {count} attached files", zh: " · {count} 个附属文件", "zh-tw": " · {count} 個附屬檔案" },
  "studio.goldenCasesHeading": { en: "Golden eval cases (1–5)", zh: "黄金试岗题（1–5 条）", "zh-tw": "黃金實測題（1–5 題）" },
  "studio.addCase": { en: "Add case", zh: "添加题目", "zh-tw": "新增題目" },
  "studio.caseTitlePlaceholder": { en: "Case {num} title", zh: "题目 {num} 标题", "zh-tw": "題目 {num} 標題" },
  "studio.removeCaseAria": { en: "Remove this eval case", zh: "移除该试岗题", "zh-tw": "移除此實測題" },
  "studio.casePromptPlaceholder": {
    en: "Enter a real-world prompt that tests this bot's actual delivery quality...",
    zh: "输入一句最能检验该 Bot 真实交付水准的任务指令…",
    "zh-tw": "輸入一則最能檢驗此機器人真實交付水準的任務指令…",
  },
  "studio.saveCasesOnly": { en: "Save cases", zh: "仅保存题目", "zh-tw": "僅儲存題目" },
  "studio.runningEvals": { en: "Running evaluations...", zh: "正在真题试岗…", "zh-tw": "正在進行實測評鑑…" },
  "studio.runEvalsNow": { en: "Run evaluations", zh: "立即运行试岗评测", "zh-tw": "立即執行實測評鑑" },
  "studio.latestResultHeading": {
    en: "Latest evaluation ({label})",
    zh: "最新实测结果（{label}）",
    "zh-tw": "最新實測結果（{label}）",
  },
  "studio.compareHint": {
    en: "Compared side-by-side with previous run",
    zh: "右侧自动对照上一次试岗",
    "zh-tw": "右側自動對照上一次實測",
  },
  "studio.currentOutput": { en: "Current output", zh: "本次输出", "zh-tw": "本次輸出" },
  "studio.prevOutput": { en: "Previous run ({seconds}s)", zh: "上次对照（{seconds}s）", "zh-tw": "上次對照（{seconds}s）" },
  "studio.runFailedOutput": { en: "Execution failed: {error}", zh: "执行失败：{error}", "zh-tw": "執行失敗：{error}" },
  "studio.unknownError": { en: "Unknown error", zh: "未知错误", "zh-tw": "未知錯誤" },

  "automation.activeWorkAria": { en: "In progress", zh: "正在进行中", "zh-tw": "正在進行中" },
  "automation.activeCount": { en: "{count} active", zh: "{count} 项", "zh-tw": "{count} 項" },
  "automation.stepProgress": { en: "Step {current}/{total}", zh: "第 {current}/{total} 步", "zh-tw": "第 {current}/{total} 步" },
  "automation.stop": { en: "Stop", zh: "中止", "zh-tw": "中止" },
  "automation.queuedRunning": { en: "Queued", zh: "排队执行中", "zh-tw": "排隊執行中" },
  "automation.running": { en: "Running...", zh: "执行中…", "zh-tw": "執行中…" },
  "automation.viewProgress": { en: "View progress", zh: "查看进度", "zh-tw": "檢視進度" },
  "automation.statusCompleted": { en: "Completed", zh: "已完成", "zh-tw": "已完成" },
  "automation.statusRunning": { en: "Running", zh: "运行中", "zh-tw": "執行中" },
  "automation.statusQueued": { en: "Queued", zh: "排队中", "zh-tw": "排隊中" },
  "automation.statusWaiting": { en: "Waiting", zh: "等待中", "zh-tw": "等待中" },
  "automation.statusWaitingApproval": { en: "Pending approval", zh: "待审批", "zh-tw": "待審核" },
  "automation.statusMissed": { en: "Missed", zh: "未触发", "zh-tw": "未觸發" },
  "automation.statusCancelled": { en: "Cancelled", zh: "已取消", "zh-tw": "已取消" },
  "automation.statusStopped": { en: "Stopped", zh: "已中止", "zh-tw": "已中止" },
  "automation.statusFailed": { en: "Failed", zh: "失败", "zh-tw": "失敗" },
  "automation.stepsCount": { en: "{count}-step workflow", zh: "{count} 步流程", "zh-tw": "{count} 步流程" },
  "automation.workflowStarted": {
    en: "Started workflow \"{name}\"",
    zh: "已启动工作流「{name}」",
    "zh-tw": "已啟動工作流程「{name}」",
  },
  "automation.workflowStartFailed": {
    en: "Failed to start workflow. Please try again later.",
    zh: "启动工作流失败，请稍后重试。",
    "zh-tw": "啟動工作流程失敗，請稍後再試。",
  },
  "automation.footerHeading": {
    en: "Automation activity & quick launch",
    zh: "自动化动态与快捷启动",
    "zh-tw": "自動化動態與快速啟動",
  },
  "automation.footerSummary": {
    en: "{completed} completed in 24h",
    zh: "近 24h 完成 {completed} 次",
    "zh-tw": "近 24h 完成 {completed} 次",
  },
  "automation.footerSummaryWithProblems": {
    en: "{completed} completed in 24h · {problems} issues",
    zh: "近 24h 完成 {completed} 次 · 异常 {problems} 次",
    "zh-tw": "近 24h 完成 {completed} 次 · 異常 {problems} 次",
  },
  "automation.routinesLink": { en: "Routines", zh: "定时任务", "zh-tw": "排程任務" },
  "automation.workflowsLink": { en: "Workflows", zh: "工作流", "zh-tw": "工作流程" },
  "automation.quickLaunch": { en: "Quick launch:", zh: "快捷启动：", "zh-tw": "快速啟動：" },
  "automation.paramsHeading": {
    en: "Launch parameters for \"{name}\"",
    zh: "填写「{name}」启动参数",
    "zh-tw": "填寫「{name}」啟動參數",
  },
  "automation.paramPlaceholder": { en: "Enter {name}...", zh: "输入 {name}…", "zh-tw": "輸入 {name}…" },
  "automation.runNow": { en: "Run now", zh: "立即执行", "zh-tw": "立即執行" },
  "automation.nextScheduled": { en: "Next scheduled:", zh: "下次定时：", "zh-tw": "下次排程：" },
  "automation.emptyFooter": {
    en: "No routines or workflows configured yet. Create them in Automations or Org & Workflows from the sidebar.",
    zh: "尚未配置定时任务或固定工作流，可在左侧「自动化」或「组织与流程」创建。",
    "zh-tw": "尚未設定排程任務或固定工作流程，可於左側「自動化」或「組織與流程」建立。",
  },
} as const satisfies Record<string, DoneBotMessage>;

export const opcT = createDoneBotTranslator(OPC_MESSAGES);

function localDayKey(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function formatOpcTimeOnly(ts?: number | null): string {
  if (!ts) return "";
  return new Date(ts).toLocaleTimeString(intlLocale(), {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

export function formatOpcTimeWithSeconds(ts?: number | null): string {
  if (!ts) return "—";
  return new Date(ts).toLocaleTimeString(intlLocale(), { hour12: false });
}

export function formatOpcFullTime(ts?: number | null, withYear = false): string {
  if (!ts) return "";
  return new Date(ts).toLocaleString(intlLocale(), {
    ...(withYear ? { year: "numeric" as const } : {}),
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

export function formatOpcToday(): string {
  return new Date().toLocaleDateString(intlLocale(), {
    month: "long",
    day: "numeric",
    weekday: "short",
  });
}

export function formatOpcDayHeading(ts: number, now = new Date()): string {
  const d = new Date(ts);
  const todayKey = localDayKey(now.getTime());
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  const key = localDayKey(ts);
  const loc = intlLocale();
  const md = isDoneBotChineseLocale()
    ? `${d.getMonth() + 1}月${d.getDate()}日`
    : d.toLocaleDateString(loc, { month: "short", day: "numeric" });
  if (key === todayKey) return `${opcT("time.today")} · ${md}`;
  if (key === localDayKey(yesterday.getTime())) return `${opcT("time.yesterday")} · ${md}`;
  if (d.getFullYear() === now.getFullYear()) {
    const weekday = d.toLocaleDateString(loc, { weekday: "short" });
    return `${md} · ${weekday}`;
  }
  return isDoneBotChineseLocale()
    ? `${d.getFullYear()}年${md}`
    : d.toLocaleDateString(loc, { year: "numeric", month: "short", day: "numeric" });
}

export function formatOpcNextRunTime(ts: number): string {
  const target = new Date(ts);
  const now = new Date();
  const sameDay = target.getFullYear() === now.getFullYear()
    && target.getMonth() === now.getMonth()
    && target.getDate() === now.getDate();
  const hhmm = formatOpcTimeOnly(ts);
  if (sameDay) return opcT("time.todayAt", { time: hhmm });
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const isTomorrow = target.getFullYear() === tomorrow.getFullYear()
    && target.getMonth() === tomorrow.getMonth()
    && target.getDate() === tomorrow.getDate();
  if (isTomorrow) return opcT("time.tomorrowAt", { time: hhmm });
  const md = isDoneBotChineseLocale()
    ? `${target.getMonth() + 1}月${target.getDate()}日`
    : target.toLocaleDateString(intlLocale(), { month: "short", day: "numeric" });
  return `${md} ${hhmm}`;
}

export function formatOpcAttachmentCount(count: number): string {
  return count === 1 ? opcT("common.attachmentCountOne") : opcT("common.attachmentCount", { count });
}

export function formatOpcInterval(minutes: number): string {
  if (minutes === 1440) return opcT("common.daily");
  if (minutes === 60) return opcT("common.everyHourOne");
  if (minutes % 60 === 0) return opcT("common.everyHours", { count: minutes / 60 });
  return opcT("common.everyMinutes", { count: minutes });
}
