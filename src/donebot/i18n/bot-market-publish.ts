import { createDoneBotTranslator, type DoneBotMessage } from "@/donebot/i18n/core";

export const BOT_MARKET_PUBLISH_MESSAGES = {
  "publish.titleNew": {
    en: "Share Bot to Market",
    zh: "分享 Bot 到广场",
    "zh-tw": "分享 Bot 至廣場",
  },
  "publish.titleUpdate": {
    en: "Publish new version · {name}",
    zh: "发布新版本 · {name}",
    "zh-tw": "發佈新版本 · {name}",
  },
  "publish.defaultTagline": {
    en: "{name} AI Assistant",
    zh: "{name} 智能助手",
    "zh-tw": "{name} 智慧助理",
  },
  "publish.tagSeparator": {
    en: ", ",
    zh: "，",
    "zh-tw": "，",
  },
  "publish.listSeparator": {
    en: ", ",
    zh: "、",
    "zh-tw": "、",
  },
  "publish.errorLoadLocalBots": {
    en: "Failed to load local bots.",
    zh: "加载本地 Bot 列表失败。",
    "zh-tw": "載入本機 Bot 清單失敗。",
  },
  "publish.errorStudioMinBots": {
    en: "A department bundle requires at least 2 local bots.",
    zh: "部门整包至少需要勾选 2 位本地 Bot 员工。",
    "zh-tw": "部門整包至少需要勾選 2 位本機 Bot 員工。",
  },
  "publish.errorStudioWeakSoul": {
    en: "\"{name}\" has fewer than 20 characters in SOUL.md. Please complete its persona before publishing.",
    zh: "「{name}」的 SOUL.md 不足 20 字，请先完善人设后再打包发布。",
    "zh-tw": "「{name}」的 SOUL.md 不足 20 字，請先完善人設後再打包發佈。",
  },
  "publish.errorSelectBot": {
    en: "Please select a local bot first.",
    zh: "请先选择一个本地 Bot。",
    "zh-tw": "請先選擇一個本機 Bot。",
  },
  "publish.errorBotWeakSoul": {
    en: "This bot's SOUL.md has fewer than 20 characters. Please expand its persona and rules in Bot Settings before sharing.",
    zh: "该 Bot 的 SOUL.md 内容不足 20 字，请先在 Bot 设置中完善人设与能力规则后再分享。",
    "zh-tw": "此 Bot 的 SOUL.md 內容不足 20 字，請先在 Bot 設定中完善人設與能力規則後再分享。",
  },
  "publish.errorSelectCategory": {
    en: "Please select a category.",
    zh: "请选择分类。",
    "zh-tw": "請選擇分類。",
  },
  "publish.errorNameTooShort": {
    en: "Display name must be at least 2 characters.",
    zh: "名称至少需要 2 个字。",
    "zh-tw": "名稱至少需要 2 個字。",
  },
  "publish.errorTaglineTooShort": {
    en: "Tagline must be at least 4 characters.",
    zh: "一句话简介至少需要 4 个字。",
    "zh-tw": "一句話簡介至少需要 4 個字。",
  },
  "publish.errorSubmitFailed": {
    en: "Failed to submit listing. Please try again later.",
    zh: "提交发布失败，请稍后重试。",
    "zh-tw": "送出發佈失敗，請稍後再試。",
  },
  "publish.resultPublished": {
    en: "Passed AI safety review and automatically published to Bot Market! You will earn ongoing compute revenue across all four categories whenever others install and use it.",
    zh: "已通过 AI 内容安全审核并自动上架至 Bot 广场！其他用户安装使用后，你将持续获得四品类算力分润。",
    "zh-tw": "已通過 AI 內容安全審核並自動上架至 Bot 廣場！其他使用者安裝使用後，你將持續獲得四大類別算力分潤。",
  },
  "publish.resultRejected": {
    en: "Did not pass AI content safety review. Please revise SOUL.md or SKILL.md based on the feedback below and resubmit.",
    zh: "AI 内容安全审核未通过，请根据下方提示修改 SOUL.md 或 SKILL.md 后重新提交。",
    "zh-tw": "AI 內容安全審核未通過，請依下方提示修改 SOUL.md 或 SKILL.md 後重新送出。",
  },
  "publish.resultPending": {
    en: "Submitted to the gateway AI safety review queue. Review usually finishes in seconds (check status under \"My Listings\").",
    zh: "已提交至网关专业 AI 安全审核队列，通常在数秒内完成审核（可在「我的发布」查看结果）。",
    "zh-tw": "已送至閘道器專業 AI 安全審核佇列，通常數秒內即可完成審核（可至「我的發佈」查看結果）。",
  },
  "publish.aiSummaryTitle": {
    en: "AI Review Summary (Risk score: {score})",
    zh: "AI 审核摘要（风险分：{score}）",
    "zh-tw": "AI 審核摘要（風險分：{score}）",
  },
  "publish.rejectionReasons": {
    en: "Rejection reasons",
    zh: "驳回原因",
    "zh-tw": "駁回原因",
  },
  "publish.fixSuggestions": {
    en: "Suggested fixes",
    zh: "整改建议",
    "zh-tw": "修改建議",
  },
  "publish.privacyTitle": {
    en: "Automatic privacy redaction: ",
    zh: "自动隐私脱敏：",
    "zh-tw": "自動隱私去識別化：",
  },
  "publish.privacyBody": {
    en: "Only the selected bot's SOUL.md, checked Skills (including SKILL.md and supporting text scripts/reference files), and basic description are published. Chat history, private MEMORY.md, API keys, and local tool permissions are automatically stripped, and no screenshots are required.",
    zh: "仅发布所选 Bot 的 SOUL.md、勾选的 Skill（含 SKILL.md 及附属文本脚本/参考文件）与基础介绍；自动剔除聊天记录、私有 MEMORY.md、密钥与本机工具权限，且无需上传截图。",
    "zh-tw": "僅發佈所選 Bot 的 SOUL.md、勾選的 Skill（含 SKILL.md 與附屬文字腳本/參考檔案）與基本介紹；系統將自動移除聊天紀錄、私有 MEMORY.md、金鑰與本機工具權限，且不需上傳截圖。",
  },
  "publish.listingTypeLabel": {
    en: "Listing type",
    zh: "发布形态",
    "zh-tw": "發佈形式",
  },
  "publish.listingTypeBot": {
    en: "Single specialist Bot",
    zh: "单个专家 Bot",
    "zh-tw": "單一專家 Bot",
  },
  "publish.listingTypeStudio": {
    en: "Department bundle (2–8 staff)",
    zh: "部门整包（2–8 位员工）",
    "zh-tw": "部門整包（2–8 位員工）",
  },
  "publish.selectStudioMembers": {
    en: "Select department members ({count}/8 selected, min 2)",
    zh: "勾选部门成员（已选 {count}/8，至少 2 位）",
    "zh-tw": "勾選部門成員（已選 {count}/8，至少 2 位）",
  },
  "publish.selectLocalBot": {
    en: "Choose a local Bot to share",
    zh: "选择要分享的本地 Bot",
    "zh-tw": "選擇要分享的本機 Bot",
  },
  "publish.loadingLocalBots": {
    en: "Loading local bots…",
    zh: "正在读取本地 Bot…",
    "zh-tw": "正在讀取本機 Bot…",
  },
  "publish.noLocalBots": {
    en: "No shareable local bots found (external coding agents cannot be shared yet).",
    zh: "暂无可分享的本地 Bot（外部编码代理暂不支持分享）。",
    "zh-tw": "目前沒有可分享的本機 Bot（外部程式設計代理暫不支援分享）。",
  },
  "publish.localBotMeta": {
    en: "SOUL {soulLength} chars · {skillCount} skills",
    zh: "SOUL {soulLength} 字 · {skillCount} 个 Skill",
    "zh-tw": "SOUL {soulLength} 字 · {skillCount} 個 Skill",
  },
  "publish.studioPreviewTitle": {
    en: "Department preview ({count} AI staff · automatic revenue attribution by usage)",
    zh: "部门编制预览（{count} 位 AI 员工 · 按实际消耗自动归因分润）",
    "zh-tw": "部門編制預覽（{count} 位 AI 員工 · 依實際消耗自動歸因分潤）",
  },
  "publish.studioMemberMeta": {
    en: "{name} · {count} skills",
    zh: "{name} · {count} 技能",
    "zh-tw": "{name} · {count} 技能",
  },
  "publish.soulBundleTitle": {
    en: "SOUL.md to bundle",
    zh: "将打包的 SOUL.md",
    "zh-tw": "將打包的 SOUL.md",
  },
  "publish.soulCharCount": {
    en: "{count} chars",
    zh: "{count} 字",
    "zh-tw": "{count} 字",
  },
  "publish.soulCharCountShort": {
    en: "{count} chars (min 20 required)",
    zh: "{count} 字（需不少于 20 字）",
    "zh-tw": "{count} 字（需不少於 20 字）",
  },
  "publish.soulNotSet": {
    en: "(No SOUL.md set)",
    zh: "（未设置 SOUL.md）",
    "zh-tw": "（尚未設定 SOUL.md）",
  },
  "publish.skillsBundleTitle": {
    en: "Bundled SKILL.md ({selected}/{total} selected, enabled by default)",
    zh: "内置 SKILL.md（已选 {selected}/{total}，安装后默认启用）",
    "zh-tw": "內建 SKILL.md（已選 {selected}/{total}，安裝後預設啟用）",
  },
  "publish.deselectAll": {
    en: "Deselect all",
    zh: "取消全选",
    "zh-tw": "取消全選",
  },
  "publish.selectAll": {
    en: "Select all",
    zh: "全选",
    "zh-tw": "全選",
  },
  "publish.noSkillsInstalled": {
    en: "This bot has no SKILL.md installed (you can publish SOUL.md on its own).",
    zh: "该 Bot 暂未安装任何 SKILL.md（可直接仅发布 SOUL.md）。",
    "zh-tw": "此 Bot 尚未安裝任何 SKILL.md（可直接僅發佈 SOUL.md）。",
  },
  "publish.skillFilesBadge": {
    en: "+{count} files",
    zh: "+{count} 文件",
    "zh-tw": "+{count} 檔案",
  },
  "publish.nameLabel": {
    en: "Display name *",
    zh: "展示名称 *",
    "zh-tw": "顯示名稱 *",
  },
  "publish.namePlaceholder": {
    en: "e.g. Viral Social Media Copywriter",
    zh: "例如：爆款小红书图文运营专家",
    "zh-tw": "例如：爆款社群圖文營運專家",
  },
  "publish.categoryLabel": {
    en: "Category *",
    zh: "分类 *",
    "zh-tw": "分類 *",
  },
  "publish.taglineLabel": {
    en: "Tagline *",
    zh: "一句话简介 *",
    "zh-tw": "一句話簡介 *",
  },
  "publish.taglinePlaceholder": {
    en: "Summarize what this bot excels at in one sentence (4–160 chars)",
    zh: "一句话说明这个 Bot 擅长解决什么问题（4–160 字）",
    "zh-tw": "用一句話說明這個 Bot 擅長解決什麼問題（4–160 字）",
  },
  "publish.descriptionLabel": {
    en: "Detailed description",
    zh: "详细说明",
    "zh-tw": "詳細說明",
  },
  "publish.descriptionPlaceholder": {
    en: "Describe use cases, core workflows, and tips (optional)",
    zh: "介绍适用场景、核心工作流与使用技巧（选填）",
    "zh-tw": "介紹適用情境、核心工作流程與使用技巧（選填）",
  },
  "publish.tagsLabel": {
    en: "Tags (comma-separated, up to 6)",
    zh: "标签（逗号分隔，最多 6 个）",
    "zh-tw": "標籤（以逗號分隔，最多 6 個）",
  },
  "publish.tagsPlaceholder": {
    en: "copywriting, social media, marketing",
    zh: "文案，自媒体，小红书",
    "zh-tw": "文案，自媒體，社群行銷",
  },
  "publish.promptsLabel": {
    en: "Sample prompts (one per line, up to 3)",
    zh: "示例提问（每行 1 条，最多 3 条）",
    "zh-tw": "範例提問（每行 1 則，最多 3 則）",
  },
  "publish.promptsPlaceholder": {
    en: "Write a coffee shop review post\nRewrite this script into a high-click title",
    zh: "帮我写一篇咖啡探店笔记\n把这段口播改写成爆款标题",
    "zh-tw": "幫我寫一篇咖啡廳探店筆記\n把這段口播改寫成吸睛標題",
  },
  "publish.costTierLabel": {
    en: "Estimated compute tier",
    zh: "预估算力档位",
    "zh-tw": "預估算力等級",
  },
  "publish.costTierLight": {
    en: "Light (mostly text tasks)",
    zh: "省流（轻量文本为主）",
    "zh-tw": "輕量（以輕量文字為主）",
  },
  "publish.costTierStandard": {
    en: "Standard (typical multi-step tasks)",
    zh: "标准算力（常规多步任务）",
    "zh-tw": "標準算力（一般多步驟任務）",
  },
  "publish.costTierHeavy": {
    en: "Heavy (images / video / deep research)",
    zh: "高算力（重度生图 / 视频 / 深度调研）",
    "zh-tw": "高算力（重度生圖 / 影片 / 深度調研）",
  },
  "publish.attachEvalSamples": {
    en: "Attach Capability Lab samples ({count} items, earns a \"Verified\" badge)",
    zh: "附带能力实验室实测样例（{count} 条，上架获「已实测」标识）",
    "zh-tw": "附帶能力實驗室實測範例（{count} 則，上架獲得「已實測」標記）",
  },
  "publish.changelogLabel": {
    en: "Release notes",
    zh: "版本更新日志",
    "zh-tw": "版本更新日誌",
  },
  "publish.changelogPlaceholder": {
    en: "Describe persona improvements or newly added skills in this release",
    zh: "说明本版本优化了哪些人设或新增了什么技能",
    "zh-tw": "說明此版本優化了哪些人設或新增了什麼技能",
  },
  "publish.submitNew": {
    en: "Submit for review",
    zh: "提交发布审核",
    "zh-tw": "送出發佈審核",
  },
  "publish.submitUpdate": {
    en: "Submit new version for review",
    zh: "提交新版本审核",
    "zh-tw": "送出新版本審核",
  },
  "dept.errorLoadCategories": {
    en: "Failed to load Bot Market categories. Please make sure you are signed in to your DoneBot account.",
    zh: "加载 Bot 广场分类失败，请确认已登录 DoneBot 账号。",
    "zh-tw": "載入 Bot 廣場分類失敗，請確認已登入 DoneBot 帳號。",
  },
  "dept.blockerEmpty": {
    en: "This department has no bots available to publish.",
    zh: "该部门暂无可发布的机器人成员。",
    "zh-tw": "此部門目前沒有可發佈的機器人成員。",
  },
  "dept.blockerExternal": {
    en: "This department includes external coding agents that cannot be published to Bot Market ({names}). Please remove them from the department first.",
    zh: "部门包含暂不支持发布到 Bot 广场的外部编码代理（{names}），请先将其移出该部门后再发布。",
    "zh-tw": "部門包含暫不支援發佈至 Bot 廣場的外部程式設計代理（{names}），請先將其移出該部門後再發佈。",
  },
  "dept.blockerMaxMembers": {
    en: "A department published to Bot Market can contain at most 8 members.",
    zh: "发布到 Bot 广场的部门最多包含 8 位成员。",
    "zh-tw": "發佈至 Bot 廣場的部門最多包含 8 位成員。",
  },
  "dept.blockerShortSoul": {
    en: "The following members have fewer than 20 characters in SOUL.md. Please expand their persona first: {names}.",
    zh: "以下成员的 SOUL.md 内容不足 20 字，请先完善人设设定：{names}。",
    "zh-tw": "以下成員的 SOUL.md 內容不足 20 字，請先完善人設設定：{names}。",
  },
  "dept.errorSelectCategory": {
    en: "Please select a Bot Market category.",
    zh: "请选择 Bot 广场分类。",
    "zh-tw": "請選擇 Bot 廣場分類。",
  },
  "dept.errorNameTooShort": {
    en: "Display name must be at least 2 characters.",
    zh: "展示名称至少需要 2 个字。",
    "zh-tw": "顯示名稱至少需要 2 個字。",
  },
  "dept.resultPublished": {
    en: "Passed the gateway's dedicated department AI safety review and is now live on Bot Market! You will earn ongoing compute revenue across all four categories when others hire and use it (self-installs excluded).",
    zh: "已通过网关部门专项 AI 安全审核并上架至 Bot 广场！其他用户雇佣使用后，你将持续获得四品类算力分润（本人安装不计返利）。",
    "zh-tw": "已通過閘道器部門專案 AI 安全審核並上架至 Bot 廣場！其他使用者僱用後，你將持續獲得四大類別算力分潤（本人安裝不計回饋）。",
  },
  "dept.resultRejected": {
    en: "Did not pass department safety review. Please adjust according to the feedback below and resubmit.",
    zh: "未通过部门专项安全审核，请根据下方整改建议调整后重新提交。",
    "zh-tw": "未通過部門專案安全審核，請依下方修改建議調整後重新送出。",
  },
  "dept.resultPending": {
    en: "Submitted to the gateway's department AI safety review queue. The system will automatically verify every member's SOUL, shared instructions, routines, and handoff topology. Check progress under \"Bot Market → My Listings\".",
    zh: "已提交至网关部门专项 AI 安全审核队列，系统将自动校验全员 SOUL、部门共享说明、例行任务与组织交接拓扑，可在「Bot 广场 → 我的发布」查看进度。",
    "zh-tw": "已送至閘道器部門專案 AI 安全審核佇列，系統將自動檢核全員 SOUL、部門共用說明、例行工作與組織交接拓撲，可至「Bot 廣場 → 我的發佈」查看進度。",
  },
  "dept.aiFeedbackTitle": {
    en: "AI Review Feedback (Risk score: {score})",
    zh: "AI 审核反馈（风险分：{score}）",
    "zh-tw": "AI 審核回饋（風險分：{score}）",
  },
  "dept.notApprovedReasons": {
    en: "Reasons not approved",
    zh: "未通过原因",
    "zh-tw": "未通過原因",
  },
  "dept.openMarket": {
    en: "Open Bot Market",
    zh: "前往 Bot 广场",
    "zh-tw": "前往 Bot 廣場",
  },
  "dept.privacyTitle": {
    en: "Department redaction & automated AI review: ",
    zh: "部门专项脱敏与 AI 自动审核：",
    "zh-tw": "部門專案去識別化與 AI 自動審核：",
  },
  "dept.privacyBody": {
    en: "Publishing to Bot Market automatically removes private MEMORY.md, starter notes, chat history, and local connection keys, submitting only the department roster, personas, skills, group chats, routines, and handoff structure. The gateway review agent runs a 7-dimension check covering anti-ping-pong loops, schedule frequency, and role clarity. Once approved and live, self-unlisting is not supported and self-installs do not earn rebates.",
    zh: "发布到 Bot 广场会自动剔除私有 MEMORY.md、初始笔记、聊天记录与本地连接密钥，仅提交部门编制、人设、技能、群聊、例行任务与组织交接架构；网关审核 Agent 将执行防跨 Bot 乒乓循环、定时频率与组织分工 7 维专项自动审核。审核通过上架后不支持自助下架，本人安装不计返利。",
    "zh-tw": "發佈至 Bot 廣場會自動移除私有 MEMORY.md、初始筆記、聊天紀錄與本機連線金鑰，僅送出部門編制、人設、技能、聊天室、例行工作與組織交接架構；閘道器審核 Agent 將執行防跨 Bot 乒乓迴圈、排程頻率與組織分工等 7 維度專案自動審核。審核通過上架後不支援自助下架，本人安裝不計回饋。",
  },
  "dept.membersSummary": {
    en: "Members to publish ({count} · {kind})",
    zh: "待发布成员（{count} 位 · {kind}）",
    "zh-tw": "待發佈成員（{count} 位 · {kind}）",
  },
  "dept.kindStudio": {
    en: "Department bundle",
    zh: "部门整包",
    "zh-tw": "部門整包",
  },
  "dept.kindBot": {
    en: "Specialist Bot",
    zh: "专家 Bot",
    "zh-tw": "專家 Bot",
  },
  "dept.routinesPausedSummary": {
    en: "{count} routines (paused by default after install)",
    zh: "{count} 条例行任务（安装后默认暂停）",
    "zh-tw": "{count} 項例行工作（安裝後預設暫停）",
  },
  "dept.chiefBadge": {
    en: "Chief of Staff",
    zh: "部门主 Bot",
    "zh-tw": "部門主 Bot",
  },
  "dept.externalBlocked": {
    en: "External agent cannot be published",
    zh: "外部代理不可发布",
    "zh-tw": "外部代理不可發佈",
  },
  "dept.soulChars": {
    en: "SOUL {count} chars",
    zh: "SOUL {count} 字",
    "zh-tw": "SOUL {count} 字",
  },
  "dept.categoryLabel": {
    en: "Market category *",
    zh: "广场分类 *",
    "zh-tw": "廣場分類 *",
  },
  "dept.loadingCategories": {
    en: "Loading categories…",
    zh: "正在加载分类…",
    "zh-tw": "正在載入分類…",
  },
  "dept.taglineLabel": {
    en: "Tagline * (4–160 chars)",
    zh: "一句话简介 *（4–160 字）",
    "zh-tw": "一句話簡介 *（4–160 字）",
  },
  "dept.taglinePlaceholder": {
    en: "Briefly describe the tasks and workflow this department handles",
    zh: "简明说明这个部门擅长完成什么任务与协同流程",
    "zh-tw": "簡要說明這個部門擅長完成的任務與協作流程",
  },
  "dept.descriptionPlaceholder": {
    en: "Describe member roles, collaboration flow, and use cases (optional)",
    zh: "介绍成员分工、协作流程与适用场景（选填）",
    "zh-tw": "介紹成員分工、協作流程與適用情境（選填）",
  },
  "dept.costTierStandard": {
    en: "Standard (typical multi-step collaboration)",
    zh: "标准算力（常规多步协作）",
    "zh-tw": "標準算力（一般多步驟協作）",
  },
  "dept.costTierHeavy": {
    en: "Heavy (deep research or media generation)",
    zh: "高算力（含深度调研或媒体生成）",
    "zh-tw": "高算力（含深度調研或媒體生成）",
  },
  "dept.tagsPlaceholder": {
    en: "team workflow, content, operations",
    zh: "部门协作，自媒体，运营",
    "zh-tw": "部門協作，自媒體，營運",
  },
  "dept.releaseNotesLabel": {
    en: "Release notes",
    zh: "发布说明",
    "zh-tw": "發佈說明",
  },
  "dept.releaseNotesPlaceholder": {
    en: "Highlight this department's setup or what's new (optional)",
    zh: "说明本部门配置特点或更新内容（选填）",
    "zh-tw": "說明此部門的配置特色或更新內容（選填）",
  },
  "dept.includeRoutines": {
    en: "Include this department's {count} scheduled routines (paused by default on install; max once per hour)",
    zh: "包含部门的 {count} 条定时例行任务（他人安装后默认暂停，且须满足每小时最多触发 1 次）",
    "zh-tw": "包含部門的 {count} 項排程例行工作（他人安裝後預設暫停，且須符合每小時最多觸發 1 次）",
  },
  "dept.submitting": {
    en: "Submitting for review…",
    zh: "正在提交审核…",
    "zh-tw": "正在送出審核…",
  },
  "dept.dialogTitle": {
    en: "Publish \"{name}\" to Bot Market",
    zh: "发布「{name}」到 Bot 广场",
    "zh-tw": "發佈「{name}」至 Bot 廣場",
  },
  "dept.dialogIntro": {
    en: "Choose a category and add a short tagline to submit for gateway AI safety review. Once approved, others can hire this department in one click.",
    zh: "选择分类并补充简介后提交网关 AI 专项安全审核，审核通过后其他用户即可一键雇佣该部门。",
    "zh-tw": "選擇分類並補充簡介後送出閘道器 AI 專案安全審核，審核通過後其他使用者即可一鍵僱用此部門。",
  },
  "dept.defaultTagline": {
    en: "{name} collaboration department",
    zh: "{name} 协作部门",
    "zh-tw": "{name} 協作部門",
  },
  "dept.publishButton": {
    en: "Publish to Bot Market",
    zh: "发布到 Bot 广场",
    "zh-tw": "發佈至 Bot 廣場",
  },
} as const satisfies Record<string, DoneBotMessage>;

export type BotMarketPublishKey = keyof typeof BOT_MARKET_PUBLISH_MESSAGES;
export const tBotMarketPublish = createDoneBotTranslator(BOT_MARKET_PUBLISH_MESSAGES);
