import { createDoneBotTranslator, type DoneBotMessage } from "./core";

export const SETTINGS_MESSAGES = {
  "common.save": {
    en: "Save",
    zh: "保存",
    "zh-tw": "儲存",
  },

  "settings.group.account": {
    en: "Account & Billing",
    zh: "账户与资产",
    "zh-tw": "帳戶與資產",
  },
  "settings.group.ai": {
    en: "AI & Interaction",
    zh: "AI 与交互",
    "zh-tw": "AI 與互動",
  },
  "settings.group.system": {
    en: "Environment & System",
    zh: "环境与系统",
    "zh-tw": "環境與系統",
  },

  "settings.page.accountBilling": {
    en: "Account & Billing",
    zh: "账号与账单",
    "zh-tw": "帳號與帳單",
  },
  "settings.page.purchase": {
    en: "Buy Credits",
    zh: "购买算力",
    "zh-tw": "購買算力",
  },
  "settings.page.cloudServer": {
    en: "Cloud Server",
    zh: "云服务器",
    "zh-tw": "雲端伺服器",
  },
  "settings.page.botAccess": {
    en: "Members & Permissions",
    zh: "成员与权限",
    "zh-tw": "成員與權限",
  },
  "settings.page.ai": {
    en: "AI & Models",
    zh: "AI 与模型",
    "zh-tw": "AI 與模型",
  },
  "settings.page.voicePet": {
    en: "Voice & Desktop Pet",
    zh: "语音与桌宠",
    "zh-tw": "語音與桌寵",
  },
  "settings.page.general": {
    en: "General & Appearance",
    zh: "通用与外观",
    "zh-tw": "一般與外觀",
  },
  "settings.page.browserData": {
    en: "Browser & Data",
    zh: "浏览器与数据",
    "zh-tw": "瀏覽器與資料",
  },

  "settings.billing.viewAria": {
    en: "Billing and pricing views",
    zh: "账单与价格视图",
    "zh-tw": "帳單與價格檢視",
  },
  "settings.billing.tabUsage": {
    en: "Usage & Spend",
    zh: "消费与用量",
    "zh-tw": "消費與用量",
  },
  "settings.billing.tabPricing": {
    en: "Model Pricing",
    zh: "模型价格表",
    "zh-tw": "模型價格表",
  },
  "settings.ai.newBotDefaults": {
    en: "New Bot Defaults",
    zh: "新建 Bot 默认策略",
    "zh-tw": "新增 Bot 預設原則",
  },
  "settings.ai.turnLimits": {
    en: "Execution Safety Limits",
    zh: "执行熔断上限",
    "zh-tw": "執行熔斷上限",
  },
  "settings.ai.advanced": {
    en: "Advanced Runtime & App Connections",
    zh: "高级运行策略与应用连接",
    "zh-tw": "進階執行原則與應用程式連線",
  },
  "settings.voice.shortcut": {
    en: "Voice Shortcut",
    zh: "语音快捷键",
    "zh-tw": "語音快速鍵",
  },
  "settings.general.appearance": {
    en: "Appearance & Layout",
    zh: "外观与排版",
    "zh-tw": "外觀與排版",
  },
  "settings.general.startup": {
    en: "General & Startup",
    zh: "常规与启动",
    "zh-tw": "一般與啟動",
  },
  "settings.browser.network": {
    en: "Built-in Browser & Network",
    zh: "内置浏览器与网络",
    "zh-tw": "內建瀏覽器與網路",
  },
  "settings.browser.backupStorage": {
    en: "Backups, Import & Storage",
    zh: "备份、导入与存储清理",
    "zh-tw": "備份、匯入與儲存清理",
  },
  "settings.browser.updates": {
    en: "Version & Updates",
    zh: "版本与更新",
    "zh-tw": "版本與更新",
  },

  "account.requestFailed": {
    en: "Request failed. Please try again later.",
    zh: "请求失败，请稍后重试。",
    "zh-tw": "請求失敗，請稍後重試。",
  },
  "account.loadingAria": {
    en: "Loading DoneBot",
    zh: "正在加载 DoneBot",
    "zh-tw": "正在載入 DoneBot",
  },
  "account.team.title": {
    en: "DoneBot Team Workspace",
    zh: "DoneBot 团队空间",
    "zh-tw": "DoneBot 團隊空間",
  },
  "account.team.subtitle": {
    en: "Model services in this workspace are managed centrally by your team.",
    zh: "当前工作空间由团队统一提供模型服务。",
    "zh-tw": "目前工作空間由團隊統一提供模型服務。",
  },
  "account.team.currentTeam": {
    en: "Current team: {name}",
    zh: "当前团队：{name}",
    "zh-tw": "目前團隊：{name}",
  },
  "account.team.currentMember": {
    en: "Current member: {email}",
    zh: "当前成员：{email}",
    "zh-tw": "目前成員：{email}",
  },
  "account.team.billingNote": {
    en: "Team model usage is billed centrally in RMB to the team Owner. Switch back to this computer or your personal workspace to manage personal accounts, top-ups, Cloud subscriptions, or team members.",
    zh: "团队模型费用由团队 Owner 统一结算（人民币）；个人账号、余额充值、Cloud 订阅及团队成员管理请切回本机或个人空间操作。",
    "zh-tw": "團隊模型費用由團隊 Owner 統一結算（人民幣）；個人帳號、餘額儲值、Cloud 訂閱及團隊成員管理請切回本機或個人空間操作。",
  },
  "account.title": {
    en: "DoneBot Account",
    zh: "DoneBot 账号",
    "zh-tw": "DoneBot 帳號",
  },
  "account.subtitle": {
    en: "Model and voice services are provided through DoneBot and billed in RMB.",
    zh: "模型与语音服务由 DoneBot 统一提供，全站以人民币结算。",
    "zh-tw": "模型與語音服務由 DoneBot 統一提供，全站以人民幣結算。",
  },
  "account.signedIn": {
    en: "Signed in",
    zh: "已登录",
    "zh-tw": "已登入",
  },
  "account.editProfile": {
    en: "Edit Profile",
    zh: "编辑资料",
    "zh-tw": "編輯個人資料",
  },
  "account.signOut": {
    en: "Sign Out",
    zh: "退出登录",
    "zh-tw": "登出",
  },
  "account.balanceLabel": {
    en: "Available Balance (RMB)",
    zh: "可用余额（人民币）",
    "zh-tw": "可用餘額（人民幣）",
  },
  "account.buyCredits": {
    en: "Buy Credits",
    zh: "购买算力",
    "zh-tw": "購買算力",
  },
  "account.concurrencyPending": {
    en: "Account concurrency has not synced yet; media tasks will wait for configuration.",
    zh: "账号并发尚未同步，媒体任务将等待配置。",
    "zh-tw": "帳號併發尚未同步，媒體任務將等待設定。",
  },
  "account.concurrencyInfo": {
    en: "Total account concurrency: {count}. Text, voice, and media share this quota and queue automatically when full.",
    zh: "账号总并发：{count}；文本、语音和媒体共用并发额度，满额时自动排队。",
    "zh-tw": "帳號總併發：{count}；文字、語音與媒體共用併發額度，滿額時自動排隊。",
  },
  "account.nonPersistent": {
    en: "Persistent credential storage is not enabled on this device. You will need to sign in again after restarting.",
    zh: "当前设备未启用凭据持久保存，重启后需要重新登录。",
    "zh-tw": "目前裝置未啟用憑證持久保存，重新啟動後需要重新登入。",
  },

  "cloud.requestFailed": {
    en: "Cloud request did not complete. Refresh status and try again.",
    zh: "Cloud 请求未完成，请刷新状态后重试。",
    "zh-tw": "Cloud 請求未完成，請重新整理狀態後重試。",
  },
  "cloud.error.insufficientBalance": {
    en: "Insufficient account balance. DoneBot Cloud was not activated and no charge was made. Top up your balance and try again.",
    zh: "账户余额不足，Cloud 未开通且未扣款。补足余额后可重试。",
    "zh-tw": "帳戶餘額不足，Cloud 未開通且未扣款。補足餘額後可重試。",
  },
  "cloud.error.capacityUnavailable": {
    en: "No servers are currently available. DoneBot Cloud was not activated and no charge was made. Please try again later.",
    zh: "暂时没有可用服务器，Cloud 未开通且未扣款，请稍后重试。",
    "zh-tw": "暫時沒有可用伺服器，Cloud 未開通且未扣款，請稍後重試。",
  },
  "cloud.error.billingFailed": {
    en: "Activation charge did not complete. Refresh your account status and try again.",
    zh: "开通扣款未完成，请刷新账户状态后重试。",
    "zh-tw": "開通扣款未完成，請重新整理帳戶狀態後重試。",
  },
  "cloud.error.desktopOnly": {
    en: "Please connect to the cloud instance from the DoneBot desktop app.",
    zh: "请在 DoneBot 桌面客户端连接云实例。",
    "zh-tw": "請在 DoneBot 桌面用戶端連線雲端執行個體。",
  },
  "cloud.error.connectFailed": {
    en: "Could not connect to DoneBot Cloud. Refresh the instance status and try again.",
    zh: "连接 Cloud 未完成，请刷新实例状态后重试。",
    "zh-tw": "連線 Cloud 未完成，請重新整理執行個體狀態後重試。",
  },
  "cloud.error.lastOpFailed": {
    en: "The latest operation did not complete. Refresh status and try again.",
    zh: "最近的操作未完成，请刷新状态后重试。",
    "zh-tw": "最近的操作未完成，請重新整理狀態後重試。",
  },
  "cloud.unavailable": {
    en: "Unavailable",
    zh: "暂不可用",
    "zh-tw": "暫時無法使用",
  },
  "cloud.status.notActivated": {
    en: "Not Activated",
    zh: "尚未开通",
    "zh-tw": "尚未開通",
  },
  "cloud.status.purging": {
    en: "Permanently Deleting",
    zh: "正在永久删除",
    "zh-tw": "正在永久刪除",
  },
  "cloud.status.activationFailed": {
    en: "Activation Failed",
    zh: "开通未完成",
    "zh-tw": "開通未完成",
  },
  "cloud.status.expired": {
    en: "Expired, awaiting renewal or reclamation",
    zh: "已到期，等待续费或回收",
    "zh-tw": "已到期，等待續約或回收",
  },
  "cloud.status.running": {
    en: "Running",
    zh: "运行中",
    "zh-tw": "執行中",
  },
  "cloud.status.stopped": {
    en: "Stopped",
    zh: "已停机",
    "zh-tw": "已停機",
  },
  "cloud.status.needsRecovery": {
    en: "Needs Recovery",
    zh: "需要恢复",
    "zh-tw": "需要復原",
  },
  "cloud.status.preparing": {
    en: "Preparing, please wait",
    zh: "正在准备，请稍候",
    "zh-tw": "正在準備，請稍候",
  },
  "cloud.notice.accepted": {
    en: "Request accepted. Instance status will update automatically.",
    zh: "操作已受理，实例状态会自动更新。",
    "zh-tw": "操作已受理，執行個體狀態會自動更新。",
  },
  "cloud.notice.connected": {
    en: "Connected to DoneBot Cloud.",
    zh: "已连接 Cloud。",
    "zh-tw": "已連線至 Cloud。",
  },
  "cloud.subtitle": {
    en: "Use the same DoneBot account to activate and manage your dedicated cloud instance.",
    zh: "使用同一个 DoneBot 账号，开通或管理你的专属云实例。",
    "zh-tw": "使用同一個 DoneBot 帳號，開通或管理你的專屬雲端執行個體。",
  },
  "cloud.refresh": {
    en: "Refresh Cloud",
    zh: "刷新 Cloud",
    "zh-tw": "重新整理 Cloud",
  },
  "cloud.loading": {
    en: "Loading plan and balance…",
    zh: "正在加载套餐与余额…",
    "zh-tw": "正在載入方案與餘額…",
  },
  "cloud.monthlyFee": {
    en: "Monthly Fee (RMB)",
    zh: "月费（人民币）",
    "zh-tw": "月費（人民幣）",
  },
  "cloud.pricePerMonth": {
    en: "{price} / mo",
    zh: "{price} / 月",
    "zh-tw": "{price} / 月",
  },
  "cloud.paidUntil": {
    en: "Paid Until",
    zh: "已付费至",
    "zh-tw": "已付費至",
  },
  "cloud.action.retryActivate": {
    en: "Retry Activation",
    zh: "重试开通",
    "zh-tw": "重試開通",
  },
  "cloud.action.buyCloud": {
    en: "Purchase Cloud Server",
    zh: "购买 Cloud 云主机",
    "zh-tw": "購買 Cloud 雲端伺服器",
  },
  "cloud.action.startCloud": {
    en: "Start Cloud",
    zh: "启动 Cloud",
    "zh-tw": "啟動 Cloud",
  },
  "cloud.action.connectCloud": {
    en: "Connect to Cloud",
    zh: "连接 Cloud",
    "zh-tw": "連線 Cloud",
  },
  "cloud.planDisabled": {
    en: "DoneBot Cloud activation is not currently available.",
    zh: "Cloud 暂未开放开通。",
    "zh-tw": "Cloud 暫未開放開通。",
  },
  "cloud.connectionUnconfigured": {
    en: "Cloud instance connection is not configured yet. Please contact an administrator.",
    zh: "云实例连接尚未配置，请联系管理员。",
    "zh-tw": "雲端執行個體連線尚未設定，請聯絡管理員。",
  },
  "cloud.confirm.aria": {
    en: "Confirm Cloud action",
    zh: "Cloud 操作确认",
    "zh-tw": "確認 Cloud 操作",
  },
  "cloud.confirm.keepTitle": {
    en: "Enable auto-renewal?",
    zh: "确认开启自动续费？",
    "zh-tw": "確認開啟自動續約？",
  },
  "cloud.confirm.cancelTitle": {
    en: "Cancel auto-renewal?",
    zh: "确认取消自动续费？",
    "zh-tw": "確認取消自動續約？",
  },
  "cloud.confirm.startTitle": {
    en: "Start DoneBot Cloud?",
    zh: "确认启动 Cloud？",
    "zh-tw": "確認啟動 Cloud？",
  },
  "cloud.confirm.buyTitle": {
    en: "Purchase Cloud Server?",
    zh: "确认购买 Cloud 云主机？",
    "zh-tw": "確認購買 Cloud 雲端伺服器？",
  },
  "cloud.confirm.keepBody": {
    en: "When enabled, the monthly fee at renewal time (currently {price} / mo) will be deducted from your account balance when the paid period ends. Nothing is charged now and your expiration date will not change.",
    zh: "开启后将在已付费期限结束时，从当前账号余额扣除届时的月费（当前 {price} / 月）。本次不扣款，不改变当前到期时间。",
    "zh-tw": "開啟後將在已付費期限結束時，從目前帳號餘額扣除屆時的月費（目前 {price} / 月）。本次不扣款，不改變目前到期時間。",
  },
  "cloud.confirm.cancelBody": {
    en: "This only turns off auto-renewal. DoneBot Cloud stays online until {until}. After expiration, data is retained for {days} days before the instance and data are permanently deleted.",
    zh: "仅关闭到期自动续费，Cloud 继续运行至 {until}。到期停机后保留 {days} 天，之后永久删除实例与数据。",
    "zh-tw": "僅關閉到期自動續約，Cloud 會繼續執行至 {until}。到期停機後保留 {days} 天，之後永久刪除執行個體與資料。",
  },
  "cloud.confirm.startBody": {
    en: "Starting within the current paid period incurs no additional charge and does not change your auto-renewal setting.",
    zh: "当前已付费期限内启动不重复收费，也不改变自动续费设置。",
    "zh-tw": "在目前付費期限內啟動不重複收費，也不會改變自動續約設定。",
  },
  "cloud.confirm.buyBody": {
    en: "Monthly fee: {price} (RMB). After confirmation, this amount will be deducted from your DoneBot account balance for one month of DoneBot Cloud with auto-renewal enabled. Insufficient balance prevents purchase or renewal.",
    zh: "月费 {price}（人民币），确认后从当前 DoneBot 账号余额扣款，购买一个月 Cloud 服务并开启自动续费。余额不足无法购买或续期。",
    "zh-tw": "月費 {price}（人民幣），確認後從目前 DoneBot 帳號餘額扣款，購買一個月 Cloud 服務並開啟自動續約。餘額不足無法購買或續期。",
  },
  "cloud.confirm.back": {
    en: "Back",
    zh: "返回",
    "zh-tw": "返回",
  },
  "cloud.confirm.processing": {
    en: "Processing…",
    zh: "正在处理…",
    "zh-tw": "正在處理…",
  },
  "cloud.confirm.retry": {
    en: "Retry Confirmation",
    zh: "重试确认",
    "zh-tw": "重試確認",
  },
  "cloud.confirm.ok": {
    en: "Confirm",
    zh: "确认",
    "zh-tw": "確認",
  },
  "cloud.settingsGroup": {
    en: "Subscription & Collaboration",
    zh: "订阅与协作",
    "zh-tw": "訂閱與協作",
  },
  "cloud.autoRenew.title": {
    en: "Auto-Renew on Expiration",
    zh: "到期自动续费",
    "zh-tw": "到期自動續約",
  },
  "cloud.autoRenew.on": {
    en: "Enabled. Renews automatically from your current account balance on expiration.",
    zh: "已开启，到期时自动从当前账号余额续费。",
    "zh-tw": "已開啟，到期時自動從目前帳號餘額續約。",
  },
  "cloud.autoRenew.off": {
    en: "Disabled. Service stops upon expiration and data is retained for {days} days.",
    zh: "已关闭，到期后停止服务并保留 {days} 天。",
    "zh-tw": "已關閉，到期後停止服務並保留 {days} 天。",
  },
  "cloud.footnote": {
    en: "Prepaid monthly. When auto-renewal is enabled, renewal is deducted from the same account balance at expiration. After cancelling auto-renewal, service continues through the paid period. Insufficient balance blocks activation and renewal; after stopping at expiration, the instance and data are retained for {days} days before permanent deletion.",
    zh: "按月预付，启用自动续费后到期从同一账号余额扣款。取消自动续费后可继续使用至已付费期限结束。余额不足不开通、不续期；到期停机后保留 {days} 天，之后永久删除实例与数据。",
    "zh-tw": "按月預付，啟用自動續約後到期從同一帳號餘額扣款。取消自動續約後可繼續使用至已付費期限結束。餘額不足不開通、不續期；到期停機後保留 {days} 天，之後永久刪除執行個體與資料。",
  },

  "cloud.dialog.title": {
    en: "Add Cloud Service",
    zh: "添加云服务",
    "zh-tw": "新增雲端服務",
  },

  "cloud.session.connectError": {
    en: "Unable to reach DoneBot Cloud right now. Try again later or check the instance status.",
    zh: "Cloud 暂时无法连接，请稍后重试或检查实例运行状态。",
    "zh-tw": "暫時無法連線至 Cloud，請稍後重試或檢查執行個體執行狀態。",
  },
  "cloud.session.returnLocalError": {
    en: "Could not return to this computer right now. Switch to This computer from the computer menu.",
    zh: "暂时无法返回本地，请从电脑菜单切换到这台电脑。",
    "zh-tw": "暫時無法返回本機，請從電腦選單切換至這台電腦。",
  },
  "cloud.session.reconnectingTitle": {
    en: "Reconnecting to DoneBot Cloud…",
    zh: "正在重新连接 Cloud…",
    "zh-tw": "正在重新連線至 Cloud…",
  },
  "cloud.session.endedTitle": {
    en: "Cloud Session Ended",
    zh: "Cloud 会话已结束",
    "zh-tw": "Cloud 工作階段已結束",
  },
  "cloud.session.reconnectingBody": {
    en: "Restoring the cloud workspace. You can also return to local chats first.",
    zh: "正在恢复你的云端工作空间，也可以先返回本地对话。",
    "zh-tw": "正在恢復你的雲端工作空間，也可以先返回本機對話。",
  },
  "cloud.session.endedBody": {
    en: "Your chat history remains in the Cloud. You can reconnect later.",
    zh: "聊天记录仍保留在云端，可以稍后重新连接。",
    "zh-tw": "對話紀錄仍保留在雲端，可稍後重新連線。",
  },
  "cloud.session.returnLocal": {
    en: "Return to Local Chats",
    zh: "返回本地对话",
    "zh-tw": "返回本機對話",
  },
  "cloud.session.retryConnect": {
    en: "Retry Connection",
    zh: "重试连接",
    "zh-tw": "重試連線",
  },
  "cloud.session.backToConsole": {
    en: "Back to Cloud Console",
    zh: "返回 Cloud 控制台",
    "zh-tw": "返回 Cloud 控制台",
  },

  "media.loadFailed": {
    en: "Failed to load media models. Please try again.",
    zh: "媒体模型加载失败，请重试。",
    "zh-tw": "媒體模型載入失敗，請重試。",
  },
  "media.saveFailed": {
    en: "Failed to save media models. Please try again.",
    zh: "媒体模型保存失败，请重试。",
    "zh-tw": "媒體模型儲存失敗，請重試。",
  },
  "media.title": {
    en: "Default Media Models",
    zh: "默认媒体模型",
    "zh-tw": "預設媒體模型",
  },
  "media.subtitle": {
    en: "Choose the primary and fallback models for image and video generation in this workspace.",
    zh: "选择当前工作区生成图片和视频的首选及备用模型。",
    "zh-tw": "選擇目前工作區生成圖片與影片的首選及備用模型。",
  },
  "media.kind.image": {
    en: "Image",
    zh: "图片",
    "zh-tw": "圖片",
  },
  "media.kind.video": {
    en: "Video",
    zh: "视频",
    "zh-tw": "影片",
  },
  "media.aria.imagePrimary": {
    en: "Primary image model",
    zh: "图片首选模型",
    "zh-tw": "圖片首選模型",
  },
  "media.aria.imageFallback": {
    en: "Fallback image model",
    zh: "图片备用模型",
    "zh-tw": "圖片備用模型",
  },
  "media.aria.videoPrimary": {
    en: "Primary video model",
    zh: "视频首选模型",
    "zh-tw": "影片首選模型",
  },
  "media.aria.videoFallback": {
    en: "Fallback video model",
    zh: "视频备用模型",
    "zh-tw": "影片備用模型",
  },
  "media.primary": {
    en: "Primary model",
    zh: "首选模型",
    "zh-tw": "首選模型",
  },
  "media.fallback": {
    en: "Fallback model",
    zh: "备用模型",
    "zh-tw": "備用模型",
  },
  "media.autoPrimary": {
    en: "Auto-select enabled model",
    zh: "自动选择已启用模型",
    "zh-tw": "自動選擇已啟用模型",
  },
  "media.noFallback": {
    en: "No fallback model",
    zh: "不使用备用模型",
    "zh-tw": "不使用備用模型",
  },
  "media.modelUnavailable": {
    en: "{model} (currently unavailable)",
    zh: "{model}（当前不可用）",
    "zh-tw": "{model}（目前無法使用）",
  },
  "media.note.fallback": {
    en: "Only models enabled on your account and supported by this app are shown. If the primary model fails clearly, it switches to the fallback at most once (automatically for images, after confirmation for videos) and never resubmits in-flight tasks.",
    zh: "仅展示当前账号已启用且客户端支持的模型。首选明确失败后最多切换一次备用（图片直接继续，视频确认后继续），任务处理中不重复提交。",
    "zh-tw": "僅顯示目前帳號已啟用且用戶端支援的模型。首選明確失敗後最多切換一次備用（圖片直接繼續，影片確認後繼續），處理中的任務不會重複提交。",
  },
  "media.note.thirdParty": {
    en: "Third-party CLI/MCP channels remembered in chat take precedence over these defaults. Each generation is billed by the channel actually used (gateway channels are billed in RMB).",
    zh: "对话中已记忆的第三方 CLI／MCP 渠道优先于此处默认模型；每次生成按实际所用渠道计费（网关渠道以人民币结算）。",
    "zh-tw": "對話中已記憶的第三方 CLI／MCP 管道優先於此處預設模型；每次生成依實際使用的管道計費（閘道管道以人民幣結算）。",
  },
  "media.syncing": {
    en: "Syncing…",
    zh: "同步中…",
    "zh-tw": "同步中…",
  },
  "media.save": {
    en: "Save Media Settings",
    zh: "保存媒体设置",
    "zh-tw": "儲存媒體設定",
  },
  "media.refresh": {
    en: "Refresh Available Models",
    zh: "刷新可用模型",
    "zh-tw": "重新整理可用模型",
  },
  "media.saved": {
    en: "Media settings saved.",
    zh: "媒体设置已保存。",
    "zh-tw": "媒體設定已儲存。",
  },

  "proxy.saved": {
    en: "Browser proxy settings saved. New web requests will apply immediately.",
    zh: "已保存浏览器代理设置，后续网页访问立即生效。",
    "zh-tw": "已儲存瀏覽器代理設定，後續網頁存取立即生效。",
  },
  "proxy.saveFailed": {
    en: "Failed to save browser proxy settings. Please try again.",
    zh: "保存浏览器代理设置失败，请重试。",
    "zh-tw": "儲存瀏覽器代理設定失敗，請重試。",
  },
  "proxy.switchedSystem": {
    en: "Switched to system proxy. Turning your VPN on or off takes effect immediately.",
    zh: "已切换为跟随系统代理，开关 VPN 即时生效。",
    "zh-tw": "已切換為跟隨系統代理，開關 VPN 即時生效。",
  },
  "proxy.switchedDirect": {
    en: "Switched to direct connection (the Bot browser will not use a proxy).",
    zh: "已切换为直连模式（Bot 浏览器不使用代理）。",
    "zh-tw": "已切換為直連模式（Bot 瀏覽器不使用代理）。",
  },
  "proxy.urlRequired": {
    en: "Please enter a proxy URL (e.g. socks5://127.0.0.1:10808 or http://127.0.0.1:10809).",
    zh: "请填写代理地址（如 socks5://127.0.0.1:10808 或 http://127.0.0.1:10809）。",
    "zh-tw": "請填寫代理網址（如 socks5://127.0.0.1:10808 或 http://127.0.0.1:10809）。",
  },
  "proxy.urlInvalid": {
    en: "Invalid proxy URL format. Only socks5:// and http:// are supported (e.g. socks5://127.0.0.1:10808).",
    zh: "代理地址格式无效，仅支持 socks5:// 或 http://（例如 socks5://127.0.0.1:10808）。",
    "zh-tw": "代理網址格式無效，僅支援 socks5:// 或 http://（例如 socks5://127.0.0.1:10808）。",
  },
  "proxy.savedManual": {
    en: "Manual proxy saved ({url}). New web requests will apply immediately.",
    zh: "已保存手动代理（{url}），后续网页访问立即生效。",
    "zh-tw": "已儲存手動代理（{url}），後續網頁存取立即生效。",
  },
  "proxy.subtitle.systemDetected": {
    en: "System proxy detected: {proxy}. Automatically adapts to v2rayN / Clash / PAC; toggling your VPN takes effect immediately without restarting the browser.",
    zh: "已检测到系统代理：{proxy}。自动适配 v2rayN / Clash / PAC，开关 VPN 即时生效，无需重启浏览器。",
    "zh-tw": "已偵測到系統代理：{proxy}。自動支援 v2rayN / Clash / PAC，開關 VPN 即時生效，無需重新啟動瀏覽器。",
  },
  "proxy.subtitle.systemNone": {
    en: "No system proxy detected. Enabling a system proxy such as v2rayN or Clash applies automatically, or switch to Manual Proxy to enter a port directly.",
    zh: "当前未检测到系统代理。开启 v2rayN / Clash 等系统代理后自动生效，也可切换为「手动指定代理」直填端口。",
    "zh-tw": "目前未偵測到系統代理。開啟 v2rayN / Clash 等系統代理後自動生效，也可切換為「手動指定代理」直接填寫連接埠。",
  },
  "proxy.subtitle.manual": {
    en: "Specify an upstream VPN/proxy port for the Bot's built-in browser (such as a v2rayN SOCKS5 or HTTP port) without changing the system-wide proxy.",
    zh: "手动指定 Bot 内置浏览器的上游 VPN/代理端口（如 v2rayN 的 SOCKS5 或 HTTP 端口），无需修改系统全局代理。",
    "zh-tw": "手動指定 Bot 內建瀏覽器的上游 VPN／代理連接埠（如 v2rayN 的 SOCKS5 或 HTTP 連接埠），無需修改系統全域代理。",
  },
  "proxy.subtitle.direct": {
    en: "The Bot's built-in browser connects directly to the internet, ignoring system proxies and environment variables.",
    zh: "Bot 内置浏览器直接访问公网，忽略系统代理与环境变量。",
    "zh-tw": "Bot 內建瀏覽器直接連線網際網路，忽略系統代理與環境變數。",
  },
  "proxy.rowTitle": {
    en: "Bot Browser Proxy",
    zh: "Bot 浏览器代理",
    "zh-tw": "Bot 瀏覽器代理",
  },
  "proxy.modeAria": {
    en: "Bot browser proxy mode",
    zh: "Bot 浏览器代理模式",
    "zh-tw": "Bot 瀏覽器代理模式",
  },
  "proxy.mode.system": {
    en: "Follow System Proxy (Recommended)",
    zh: "跟随系统代理（推荐）",
    "zh-tw": "跟隨系統代理（推薦）",
  },
  "proxy.mode.manual": {
    en: "Manual Proxy",
    zh: "手动指定代理",
    "zh-tw": "手動指定代理",
  },
  "proxy.mode.direct": {
    en: "Direct (No Proxy)",
    zh: "直连（不使用代理）",
    "zh-tw": "直連（不使用代理）",
  },
  "proxy.detectAria": {
    en: "Re-detect system proxy",
    zh: "重新检测系统代理",
    "zh-tw": "重新偵測系統代理",
  },
  "proxy.detect": {
    en: "Detect",
    zh: "检测",
    "zh-tw": "偵測",
  },
  "proxy.urlLabel": {
    en: "Proxy URL (supports socks5:// or http://)",
    zh: "代理地址（支持 socks5:// 或 http://）",
    "zh-tw": "代理網址（支援 socks5:// 或 http://）",
  },
  "proxy.urlAria": {
    en: "Proxy URL",
    zh: "代理地址",
    "zh-tw": "代理網址",
  },
  "proxy.bypassLabel": {
    en: "Bypass domains (optional, comma-separated)",
    zh: "免代理域名（可选，逗号分隔）",
    "zh-tw": "略過代理網域（選填，以逗號分隔）",
  },
  "proxy.bypassAria": {
    en: "Bypass domains",
    zh: "免代理域名",
    "zh-tw": "略過代理網域",
  },
  "proxy.cardTitle": {
    en: "Bot Browser Network Proxy",
    zh: "Bot 浏览器网络代理",
    "zh-tw": "Bot 瀏覽器網路代理",
  },
  "proxy.cardSubtitle": {
    en: "Let the Bot's built-in browser reuse local v2rayN / Clash VPN proxy ports without restarting the browser.",
    zh: "让 Bot 内置浏览器复用本机 v2rayN / Clash 等 VPN 代理端口访问外网，无需重启浏览器。",
    "zh-tw": "讓 Bot 內建瀏覽器共用本機 v2rayN / Clash 等 VPN 代理連接埠存取外網，無需重新啟動瀏覽器。",
  },

  "turnLimits.resetSaved": {
    en: "Restored defaults ({steps} steps / {tools} tool calls).",
    zh: "已恢复默认（{steps} 步 / {tools} 次工具调用）。",
    "zh-tw": "已恢復預設（{steps} 步 / {tools} 次工具呼叫）。",
  },
  "turnLimits.saved": {
    en: "Saved ({steps} steps / {tools} tool calls). Applies immediately to future turns.",
    zh: "已保存（{steps} 步 / {tools} 次工具调用），后续对话立即生效。",
    "zh-tw": "已儲存（{steps} 步 / {tools} 次工具呼叫），後續對話立即生效。",
  },
  "turnLimits.saveFailed": {
    en: "Failed to save per-turn execution limits. Please try again.",
    zh: "单轮执行上限保存失败，请重试。",
    "zh-tw": "單輪執行上限儲存失敗，請重試。",
  },
  "turnLimits.stepsRange": {
    en: "Max steps must be an integer between {min} and {max}.",
    zh: "最大步数需为 {min} 到 {max} 之间的整数。",
    "zh-tw": "最大步數須為 {min} 到 {max} 之間的整數。",
  },
  "turnLimits.toolsRange": {
    en: "Max tool calls must be an integer between {min} and {max}.",
    zh: "最大工具调用次数需为 {min} 到 {max} 之间的整数。",
    "zh-tw": "最大工具呼叫次數須為 {min} 到 {max} 之間的整數。",
  },
  "turnLimits.toolsLtSteps": {
    en: "Max tool calls cannot be less than max steps.",
    zh: "最大工具调用次数不能小于最大步数。",
    "zh-tw": "最大工具呼叫次數不可小於最大步數。",
  },
  "turnLimits.rowTitle": {
    en: "Bot Per-Turn Execution Limit",
    zh: "Bot 单轮执行上限",
    "zh-tw": "Bot 單輪執行上限",
  },
  "turnLimits.rowSubtitle": {
    en: "Applies globally to all Bots (default {steps} steps / {tools} tool calls). Acts only as a circuit-breaker cap for long tasks; normal tasks do not consume extra tokens.",
    zh: "全局作用于所有 Bot（默认 {steps} 步 / {tools} 次工具调用）。仅作为长任务熔断上限，正常完成的任务不会多消耗 Token。",
    "zh-tw": "全域套用於所有 Bot（預設 {steps} 步 / {tools} 次工具呼叫）。僅作為長任務熔斷上限，正常完成的任務不會多消耗 Token。",
  },
  "turnLimits.stepsLabel": {
    en: "Steps",
    zh: "步数",
    "zh-tw": "步數",
  },
  "turnLimits.stepsAria": {
    en: "Max steps per turn",
    zh: "单轮最大步数",
    "zh-tw": "單輪最大步數",
  },
  "turnLimits.toolsLabel": {
    en: "Tool calls",
    zh: "工具调用",
    "zh-tw": "工具呼叫",
  },
  "turnLimits.toolsAria": {
    en: "Max tool calls per turn",
    zh: "单轮最大工具调用次数",
    "zh-tw": "單輪最大工具呼叫次數",
  },
  "turnLimits.reset": {
    en: "Reset Defaults",
    zh: "恢复默认",
    "zh-tw": "恢復預設",
  },
  "turnLimits.cardTitle": {
    en: "Bot Execution Limits",
    zh: "Bot 执行上限",
    "zh-tw": "Bot 執行上限",
  },
  "turnLimits.cardSubtitle": {
    en: "Configure global per-turn step and tool-call limits for long-running multi-step Bot tasks.",
    zh: "为需要长时间多步骤执行的 Bot 任务配置全局单轮步数与工具调用上限。",
    "zh-tw": "為需要長時間多步驟執行的 Bot 任務設定全域單輪步數與工具呼叫上限。",
  },

  "usage.gatewaySpend.aria": {
    en: "Real gateway compute spend",
    zh: "网关真实算力消费",
    "zh-tw": "閘道真實算力消費",
  },
  "usage.gatewaySpend.title": {
    en: "Real Compute Spend (RMB)",
    zh: "真实算力消费（人民币）",
    "zh-tw": "真實算力消費（人民幣）",
  },
  "usage.gatewaySpend.subtitle": {
    en: "{period} · Real-time gateway billing",
    zh: "{period} · 网关实时结算",
    "zh-tw": "{period} · 閘道即時結算",
  },
  "usage.gatewaySpend.llm": {
    en: "LLM Chat",
    zh: "LLM 对话",
    "zh-tw": "LLM 對話",
  },
  "usage.gatewaySpend.image": {
    en: "Image Generation",
    zh: "图片生成",
    "zh-tw": "圖片生成",
  },
  "usage.gatewaySpend.video": {
    en: "Video Generation",
    zh: "视频生成",
    "zh-tw": "影片生成",
  },
  "usage.gatewaySpend.music": {
    en: "Music Generation",
    zh: "音乐生成",
    "zh-tw": "音樂生成",
  },
  "usage.listSeparator": {
    en: ", ",
    zh: "、",
    "zh-tw": "、",
  },
  "usage.bot.gatewaySettlement30d": {
    en: "Last 30 days real-time gateway billing (RMB)",
    zh: "近 30 天网关实时结算（人民币）",
    "zh-tw": "近 30 天閘道即時結算（人民幣）",
  },
  "keys.externalAppsSubtitle": {
    en: "Project keys for connecting external apps and extension tools (such as Composio). Keys are saved and verified automatically after pasting.",
    zh: "用于连接外部应用和扩展工具的项目密钥（如 Composio）。粘贴密钥后会自动保存并检查。",
    "zh-tw": "用於連線外部應用程式與擴充工具的專案金鑰（如 Composio）。貼上金鑰後會自動儲存並檢查。",
  },
} as const satisfies Record<string, DoneBotMessage>;

export type SettingsMessageKey = keyof typeof SETTINGS_MESSAGES;
export const dtSettings = createDoneBotTranslator(SETTINGS_MESSAGES);
