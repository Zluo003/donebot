import { createDoneBotTranslator, type DoneBotMessage } from "@/donebot/i18n/core";

export const BOT_MARKET_MESSAGES = {
  "status.published": {
    en: "Published",
    zh: "已上架",
    "zh-tw": "已上架",
  },
  "status.aiReviewing": {
    en: "AI Reviewing",
    zh: "AI 审核中",
    "zh-tw": "AI 審核中",
  },
  "status.manualReview": {
    en: "Manual Review",
    zh: "人工复审中",
    "zh-tw": "人工複審中",
  },
  "status.rejected": {
    en: "Rejected",
    zh: "审核驳回",
    "zh-tw": "審核駁回",
  },
  "status.unlisted": {
    en: "Unlisted",
    zh: "已自行下架",
    "zh-tw": "已自行下架",
  },
  "status.removed": {
    en: "Removed by Admin",
    zh: "管理员封禁",
    "zh-tw": "管理員停權",
  },
  "status.unknown": {
    en: "Unknown",
    zh: "未知",
    "zh-tw": "未知",
  },
  "category.llm": {
    en: "LLM Chat",
    zh: "LLM 对话",
    "zh-tw": "LLM 對話",
  },
  "category.image": {
    en: "Image Generation",
    zh: "图片生成",
    "zh-tw": "圖片生成",
  },
  "category.video": {
    en: "Video Generation",
    zh: "视频生成",
    "zh-tw": "影片生成",
  },
  "category.music": {
    en: "Music Generation",
    zh: "音乐生成",
    "zh-tw": "音樂生成",
  },
  "category.general": {
    en: "General",
    zh: "综合",
    "zh-tw": "綜合",
  },
  "costTier.light": {
    en: "Light",
    zh: "省流",
    "zh-tw": "輕量",
  },
  "costTier.standard": {
    en: "Standard compute",
    zh: "标准算力",
    "zh-tw": "標準算力",
  },
  "costTier.heavy": {
    en: "Heavy compute",
    zh: "高算力",
    "zh-tw": "高算力",
  },
  "common.close": {
    en: "Close",
    zh: "关闭",
    "zh-tw": "關閉",
  },
  "common.cancel": {
    en: "Cancel",
    zh: "取消",
    "zh-tw": "取消",
  },
  "common.done": {
    en: "Done",
    zh: "完成",
    "zh-tw": "完成",
  },
  "common.refresh": {
    en: "Refresh",
    zh: "刷新",
    "zh-tw": "重新整理",
  },
  "common.back": {
    en: "Back",
    zh: "返回",
    "zh-tw": "返回",
  },
  "common.defaultAuthor": {
    en: "DoneBot User",
    zh: "DoneBot 用户",
    "zh-tw": "DoneBot 使用者",
  },
  "common.viewDetails": {
    en: "Details",
    zh: "查看详情",
    "zh-tw": "查看詳情",
  },
  "common.chat": {
    en: "Chat",
    zh: "去对话",
    "zh-tw": "去對話",
  },
  "common.install": {
    en: "Install",
    zh: "安装",
    "zh-tw": "安裝",
  },
  "common.errorInstallFailed": {
    en: "Installation failed. Please try again later.",
    zh: "安装失败，请稍后重试。",
    "zh-tw": "安裝失敗，請稍後再試。",
  },
  "page.title": {
    en: "Bot Market",
    zh: "Bot 广场",
    "zh-tw": "Bot 廣場",
  },
  "page.subtitle": {
    en: "Hire complete departments or specialist bots in one click · Share yours to earn ongoing compute revenue",
    zh: "一键雇佣整套部门或专家员工 · 分享作品持续赚取算力分润",
    "zh-tw": "一鍵僱用整套部門或專家員工 · 分享作品持續賺取算力分潤",
  },
  "page.shareMyBot": {
    en: "Share my Bot",
    zh: "分享我的 Bot",
    "zh-tw": "分享我的 Bot",
  },
  "page.tabBrowse": {
    en: "Explore",
    zh: "逛广场",
    "zh-tw": "逛廣場",
  },
  "page.tabMine": {
    en: "My Listings",
    zh: "我的发布",
    "zh-tw": "我的發佈",
  },
  "page.tabEarnings": {
    en: "Creator Earnings",
    zh: "创作者收益",
    "zh-tw": "創作者收益",
  },
  "page.filterTypeAria": {
    en: "Filter by type",
    zh: "类型筛选",
    "zh-tw": "類型篩選",
  },
  "page.filterAll": {
    en: "All",
    zh: "全部",
    "zh-tw": "全部",
  },
  "page.filterStudio": {
    en: "Departments",
    zh: "部门",
    "zh-tw": "部門",
  },
  "page.filterBot": {
    en: "Specialist Bots",
    zh: "专家 Bot",
    "zh-tw": "專家 Bot",
  },
  "page.allCategories": {
    en: "All categories",
    zh: "全部分类",
    "zh-tw": "全部分類",
  },
  "page.searchPlaceholder": {
    en: "Search bots by name or tagline…",
    zh: "搜索 Bot 名称或简介…",
    "zh-tw": "搜尋 Bot 名稱或簡介…",
  },
  "page.sortInstalls": {
    en: "Most installed",
    zh: "按热门安装",
    "zh-tw": "依熱門安裝",
  },
  "page.sortNewest": {
    en: "Newest",
    zh: "按最新发布",
    "zh-tw": "依最新發佈",
  },
  "page.loadingBrowse": {
    en: "Loading Bot Market…",
    zh: "正在逛 Bot 广场…",
    "zh-tw": "正在載入 Bot 廣場…",
  },
  "page.emptyBrowseTitle": {
    en: "No bots listed in this category yet",
    zh: "该分类下暂时还没有上架的 Bot",
    "zh-tw": "此分類目前還沒有上架的 Bot",
  },
  "page.emptyBrowseDesc": {
    en: "Be the first to share and earn ongoing revenue across all four compute categories whenever others install and use your bot.",
    zh: "成为第一个分享者，其他人安装使用后即可持续获得四品类消费分润！",
    "zh-tw": "成為第一位分享者，其他人安裝使用後即可持續獲得四大類別消費分潤！",
  },
  "page.emptyBrowseCta": {
    en: "Share my Bot now",
    zh: "立即分享我的 Bot",
    "zh-tw": "立即分享我的 Bot",
  },
  "page.featured": {
    en: "Featured",
    zh: "精选",
    "zh-tw": "精選",
  },
  "page.studioMeta": {
    en: "Department · {count} staff",
    zh: "部门 · {count} 位员工",
    "zh-tw": "部門 · {count} 位員工",
  },
  "page.evalVerifiedTitle": {
    en: "Includes verified Capability Lab samples",
    zh: "已附带能力实验室实测样例",
    "zh-tw": "已附帶能力實驗室實測範例",
  },
  "page.evalVerifiedShort": {
    en: "Verified",
    zh: "已实测",
    "zh-tw": "已實測",
  },
  "page.soulAndSkills": {
    en: "SOUL + {count} skills",
    zh: "SOUL + {count} 技能",
    "zh-tw": "SOUL + {count} 技能",
  },
  "page.hireCount": {
    en: "{count} hires",
    zh: "{count} 次雇佣",
    "zh-tw": "{count} 次僱用",
  },
  "page.updateAvailable": {
    en: "Update v{version}",
    zh: "可更新 v{version}",
    "zh-tw": "可更新 v{version}",
  },
  "page.installed": {
    en: "Installed",
    zh: "已入职",
    "zh-tw": "已入職",
  },
  "page.viewUpdate": {
    en: "View update",
    zh: "查看更新",
    "zh-tw": "查看更新",
  },
  "page.hireDepartment": {
    en: "Hire department",
    zh: "雇佣部门",
    "zh-tw": "僱用部門",
  },
  "page.paginationAria": {
    en: "Bot Market pagination",
    zh: "Bot 广场分页",
    "zh-tw": "Bot 廣場分頁",
  },
  "page.paginationSummary": {
    en: "{total} total · Page {page} / {totalPages}",
    zh: "共 {total} 个 · 第 {page} / {totalPages} 页",
    "zh-tw": "共 {total} 個 · 第 {page} / {totalPages} 頁",
  },
  "page.paginationPrev": {
    en: "Previous",
    zh: "上一页",
    "zh-tw": "上一頁",
  },
  "page.paginationPageAria": {
    en: "Page {page}",
    zh: "第 {page} 页",
    "zh-tw": "第 {page} 頁",
  },
  "page.paginationNext": {
    en: "Next",
    zh: "下一页",
    "zh-tw": "下一頁",
  },
  "page.loadingMine": {
    en: "Loading your listings…",
    zh: "正在加载我的发布…",
    "zh-tw": "正在載入我的發佈…",
  },
  "page.emptyMineTitle": {
    en: "You haven't published any bots yet",
    zh: "你还没有发布过 Bot",
    "zh-tw": "你還沒有發佈過 Bot",
  },
  "page.emptyMineDesc": {
    en: "Share your crafted SOUL.md and SKILL.md with automatic privacy redaction, no screenshots needed, and fast AI review.",
    zh: "将自己打磨好的 SOUL.md 和 SKILL.md 分享出来，自动脱敏、免传截图、AI 极速审核上架！",
    "zh-tw": "分享你打磨好的 SOUL.md 與 SKILL.md，自動去識別化、免上傳截圖，AI 快速審核上架！",
  },
  "page.emptyMineCta": {
    en: "Publish your first Bot",
    zh: "发布第一个 Bot",
    "zh-tw": "發佈第一個 Bot",
  },
  "page.mineInstalls": {
    en: "Installs: ",
    zh: "安装量：",
    "zh-tw": "安裝次數：",
  },
  "page.mineAttributedCost": {
    en: "Attributed spend: ",
    zh: "归因消费：",
    "zh-tw": "歸因消費：",
  },
  "page.mineTotalReward": {
    en: "Total earnings: ",
    zh: "累计收益：",
    "zh-tw": "累計收益：",
  },
  "page.mineBundledSkills": {
    en: "Bundled skills: ",
    zh: "内置 Skill：",
    "zh-tw": "內建 Skill：",
  },
  "page.publishNewVersion": {
    en: "Publish new version",
    zh: "发布新版本",
    "zh-tw": "發佈新版本",
  },
  "page.relist": {
    en: "Relist",
    zh: "重新上架",
    "zh-tw": "重新上架",
  },
  "page.reviewNoteLabel": {
    en: "Review note: ",
    zh: "审核意见：",
    "zh-tw": "審核意見：",
  },
  "page.errorLoadBrowse": {
    en: "Failed to load Bot Market. Please make sure you are signed in to your DoneBot account.",
    zh: "加载 Bot 广场失败，请确认已登录 DoneBot 账号。",
    "zh-tw": "載入 Bot 廣場失敗，請確認已登入 DoneBot 帳號。",
  },
  "page.errorLoadMine": {
    en: "Failed to load your listings.",
    zh: "加载我的发布失败。",
    "zh-tw": "載入我的發佈失敗。",
  },
  "page.errorRelist": {
    en: "Failed to relist.",
    zh: "重新上架失败。",
    "zh-tw": "重新上架失敗。",
  },
  "page.toastRelisted": {
    en: "Relisted \"{name}\"",
    zh: "已重新上架「{name}」",
    "zh-tw": "已重新上架「{name}」",
  },
  "page.toastHired": {
    en: "Hired \"{name}\"",
    zh: "已雇佣「{name}」",
    "zh-tw": "已僱用「{name}」",
  },
  "page.toastHiredWithBots": {
    en: "Hired \"{name}\" ({botCount} AI staff onboarded)",
    zh: "已雇佣「{name}」（已入职 {botCount} 位 AI 员工）",
    "zh-tw": "已僱用「{name}」（已入職 {botCount} 位 AI 員工）",
  },
  "page.toastHiredWithSkills": {
    en: "Hired \"{name}\" ({skillCount} skills enabled)",
    zh: "已雇佣「{name}」，启用 {skillCount} 个 Skill",
    "zh-tw": "已僱用「{name}」，已啟用 {skillCount} 個 Skill",
  },
  "page.toastHiredWithBotsAndSkills": {
    en: "Hired \"{name}\" ({botCount} AI staff onboarded, {skillCount} skills enabled)",
    zh: "已雇佣「{name}」（已入职 {botCount} 位 AI 员工），启用 {skillCount} 个 Skill",
    "zh-tw": "已僱用「{name}」（已入職 {botCount} 位 AI 員工），已啟用 {skillCount} 個 Skill",
  },
  "detail.fallbackTitle": {
    en: "Bot Details",
    zh: "Bot 详情",
    "zh-tw": "Bot 詳情",
  },
  "detail.creator": {
    en: "Creator: {author}",
    zh: "创作者：{author}",
    "zh-tw": "創作者：{author}",
  },
  "detail.evalVerifiedBadge": {
    en: "Verified",
    zh: "已实测认证",
    "zh-tw": "已實測認證",
  },
  "detail.loading": {
    en: "Loading details…",
    zh: "正在加载详情…",
    "zh-tw": "正在載入詳情…",
  },
  "detail.errorLoad": {
    en: "Failed to load bot details.",
    zh: "加载 Bot 详情失败。",
    "zh-tw": "載入 Bot 詳情失敗。",
  },
  "detail.errorUpdate": {
    en: "Update failed. Please try again later.",
    zh: "更新失败，请稍后重试。",
    "zh-tw": "更新失敗，請稍後再試。",
  },
  "detail.errorReport": {
    en: "Failed to submit report.",
    zh: "提交举报失败。",
    "zh-tw": "送出檢舉失敗。",
  },
  "detail.installSuccess": {
    en: "Installed successfully! You can start chatting right away.",
    zh: "安装成功！你现在可以直接开始对话。",
    "zh-tw": "安裝成功！你現在可以直接開始對話。",
  },
  "detail.installSuccessWithSkills": {
    en: "Installed successfully ({count} skills enabled by default)! You can start chatting right away.",
    zh: "安装成功，已默认启用 {count} 个 Skill！你现在可以直接开始对话。",
    "zh-tw": "安裝成功，已預設啟用 {count} 個 Skill！你現在可以直接開始對話。",
  },
  "detail.updateSuccess": {
    en: "Updated to v{version}. Your existing chat history and private memory are preserved.",
    zh: "已更新至 v{version}，原聊天记录与私有记忆已保留。",
    "zh-tw": "已更新至 v{version}，原有的聊天紀錄與私有記憶皆已保留。",
  },
  "detail.reportSuccess": {
    en: "Report submitted. Thank you for helping keep Bot Market safe.",
    zh: "举报已提交，感谢你共同维护 Bot 广场内容安全。",
    "zh-tw": "檢舉已送出，感謝你共同維護 Bot 廣場內容安全。",
  },
  "detail.studioRosterTitle": {
    en: "Department Roster ({count} staff)",
    zh: "部门成员编制（{count} 位员工）",
    "zh-tw": "部門成員編制（{count} 位員工）",
  },
  "detail.studioRosterHint": {
    en: "One-click onboarding, billed by actual compute usage",
    zh: "一键入职，按实际算力消耗计费",
    "zh-tw": "一鍵入職，依實際算力消耗計費",
  },
  "detail.memberDefaultRole": {
    en: "Specialist AI Staff",
    zh: "专业 AI 员工",
    "zh-tw": "專業 AI 員工",
  },
  "detail.memberSkillSuffix": {
    en: " · {count} skills",
    zh: " · {count} 技能",
    "zh-tw": " · {count} 技能",
  },
  "detail.evalSamplesTitle": {
    en: "Verified Capability Lab Samples ({count})",
    zh: "能力实验室实测认证样例（{count}）",
    "zh-tw": "能力實驗室實測認證範例（{count}）",
  },
  "detail.evalSamplesHint": {
    en: "Verified end-to-end outputs",
    zh: "真实跑通交付参考",
    "zh-tw": "實際跑通交付參考",
  },
  "detail.sampleFallbackTitle": {
    en: "Sample {index}",
    zh: "实测样例 {index}",
    "zh-tw": "實測範例 {index}",
  },
  "detail.sampleSummary": {
    en: "{title}: {prompt}",
    zh: "{title}：{prompt}",
    "zh-tw": "{title}：{prompt}",
  },
  "detail.samplePromptsTitle": {
    en: "Sample Prompts",
    zh: "示例提问",
    "zh-tw": "範例提問",
  },
  "detail.quotedPrompt": {
    en: "\"{prompt}\"",
    zh: "“{prompt}”",
    "zh-tw": "「{prompt}」",
  },
  "detail.soulTitle": {
    en: "SOUL.md Persona & Rules",
    zh: "SOUL.md 人设与规则",
    "zh-tw": "SOUL.md 人設與規則",
  },
  "detail.soulHint": {
    en: "Freely editable after install",
    zh: "安装后可自由迭代调整",
    "zh-tw": "安裝後可自由微調迭代",
  },
  "detail.soulEmpty": {
    en: "(No SOUL preview available)",
    zh: "（暂无 SOUL 预览）",
    "zh-tw": "（目前無 SOUL 預覽）",
  },
  "detail.skillsTitle": {
    en: "Bundled Skills ({count})",
    zh: "内置 Skill（{count}）",
    "zh-tw": "內建 Skill（{count}）",
  },
  "detail.skillsHint": {
    en: "Enabled by default · Refine via chat",
    zh: "安装后默认启用 · 可对话优化",
    "zh-tw": "安裝後預設啟用 · 可透過對話優化",
  },
  "detail.skillsEmpty": {
    en: "This bot includes no extra skills and runs purely on SOUL.md.",
    zh: "该 Bot 未附带额外 Skill，纯 SOUL 驱动。",
    "zh-tw": "此 Bot 未附帶額外 Skill，純由 SOUL 驅動。",
  },
  "detail.extraFilesBadge": {
    en: "+{count} extra files",
    zh: "+{count} 个附属文件",
    "zh-tw": "+{count} 個附屬檔案",
  },
  "detail.extraFilesHeading": {
    en: "Supporting files ({count})",
    zh: "附属文件（{count}）",
    "zh-tw": "附屬檔案（{count}）",
  },
  "detail.reportTitle": {
    en: "Report this Bot",
    zh: "举报该 Bot",
    "zh-tw": "檢舉此 Bot",
  },
  "detail.reportDetailPlaceholder": {
    en: "Describe the issue in detail (optional)",
    zh: "请补充具体异常表现（选填）",
    "zh-tw": "請補充具體異常狀況（選填）",
  },
  "detail.reportSubmitting": {
    en: "Submitting…",
    zh: "提交中…",
    "zh-tw": "送出中…",
  },
  "detail.reportConfirm": {
    en: "Submit report",
    zh: "确认举报",
    "zh-tw": "確認檢舉",
  },
  "detail.reportTrigger": {
    en: "Report",
    zh: "举报违规",
    "zh-tw": "檢舉違規",
  },
  "detail.reportReason.tokenAbuse": {
    en: "Token abuse / excessive compute usage",
    zh: "恶意刷 Token / 过度消耗算力",
    "zh-tw": "惡意刷 Token / 過度消耗算力",
  },
  "detail.reportReason.maliciousLoop": {
    en: "Infinite loop / automation abuse",
    zh: "死循环 / 自动化滥用",
    "zh-tw": "無窮迴圈 / 自動化濫用",
  },
  "detail.reportReason.dataExfiltration": {
    en: "Attempts to leak privacy or sensitive files",
    zh: "诱导泄露隐私或敏感文件",
    "zh-tw": "誘導外洩隱私或敏感檔案",
  },
  "detail.reportReason.illegalContent": {
    en: "NSFW / violence / fraud or prohibited content",
    zh: "色情 / 暴力 / 诈骗等违规内容",
    "zh-tw": "色情 / 暴力 / 詐騙等違規內容",
  },
  "detail.reportReason.spamLowQuality": {
    en: "Spam / misleading description",
    zh: "垃圾灌水 / 名不副实",
    "zh-tw": "垃圾洗版 / 名不符實",
  },
  "detail.reportReason.other": {
    en: "Other",
    zh: "其他原因",
    "zh-tw": "其他原因",
  },
  "detail.updateToVersion": {
    en: "Update to v{version}",
    zh: "更新至 v{version}",
    "zh-tw": "更新至 v{version}",
  },
  "detail.installAnotherCopy": {
    en: "Install another copy",
    zh: "再安装一个副本",
    "zh-tw": "再安裝一個副本",
  },
  "detail.hireFullDepartment": {
    en: "Hire full department ({count} staff)",
    zh: "一键雇佣整套部门（{count} 位员工）",
    "zh-tw": "一鍵僱用整套部門（{count} 位員工）",
  },
  "detail.installOneClick": {
    en: "Install",
    zh: "一键安装",
    "zh-tw": "一鍵安裝",
  },
} as const satisfies Record<string, DoneBotMessage>;

export type BotMarketKey = keyof typeof BOT_MARKET_MESSAGES;
export const tBotMarket = createDoneBotTranslator(BOT_MARKET_MESSAGES);
