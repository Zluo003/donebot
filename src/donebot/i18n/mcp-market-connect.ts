import { createDoneBotTranslator, type DoneBotMessage } from "@/donebot/i18n/core";

export const MCP_MARKET_CONNECT_MESSAGES = {
  "connect.stepCredentials": {
    en: "Credentials",
    zh: "填写凭据",
    "zh-tw": "填寫憑證",
  },
  "connect.stepProbe": {
    en: "Test",
    zh: "连通测试",
    "zh-tw": "連線測試",
  },
  "connect.stepAuthorize": {
    en: "Authorize Bots",
    zh: "授权 Bot",
    "zh-tw": "授權機器人",
  },
  "connect.validateRequired": {
    en: 'Please enter "{label}"',
    zh: "请填写「{label}」",
    "zh-tw": "請填寫「{label}」",
  },
  "connect.validateUrlProtocol": {
    en: "Please enter a valid URL starting with http:// or https://",
    zh: "请输入以 http:// 或 https:// 开头的有效地址",
    "zh-tw": "請輸入以 http:// 或 https:// 開頭的有效網址",
  },
  "connect.validateUrlFormat": {
    en: "Please enter a complete URL (e.g. https://...)",
    zh: "请输入完整的链接地址（如 https://...）",
    "zh-tw": "請輸入完整的連結網址（例如 https://...）",
  },
  "connect.loadError": {
    en: "Failed to load service configuration. Please try again.",
    zh: "加载服务配置失败，请稍后重试。",
    "zh-tw": "載入服務設定失敗，請稍後再試。",
  },
  "connect.probeOkTitle": {
    en: "Connected",
    zh: "连通正常",
    "zh-tw": "連線正常",
  },
  "connect.probeFailTitle": {
    en: "Connection test failed",
    zh: "连通测试未通过",
    "zh-tw": "連線測試未通過",
  },
  "connect.probeOkFallback": {
    en: "The service responded normally. You can now authorize Bots to use it.",
    zh: "服务响应正常，可以继续授权给 Bot 使用。",
    "zh-tw": "服務回應正常，可繼續授權給機器人使用。",
  },
  "connect.probeFailFallback": {
    en: "Could not reach the service. Check your credentials or network.",
    zh: "未能连通目标服务，请检查凭据或网络。",
    "zh-tw": "無法連線至目標服務，請檢查憑證或網路。",
  },
  "connect.probeRequestError": {
    en: "Connection test failed. Please try again.",
    zh: "连通测试失败，请稍后重试。",
    "zh-tw": "連線測試失敗，請稍後再試。",
  },
  "connect.authSelectBotError": {
    en: 'Select at least 1 Bot to authorize, or choose "Authorize all Bots".',
    zh: "请至少勾选 1 位要授权的 Bot，或选择“授权给所有 Bot”。",
    "zh-tw": "請至少勾選 1 個要授權的機器人，或選擇「授權給所有機器人」。",
  },
  "connect.authFundsAckError": {
    en: "This service includes high-risk financial or transaction tools. Please review and acknowledge the safety notice first.",
    zh: "该服务包含涉及资金/交易的高风险工具，请先阅读并勾选安全须知确认。",
    "zh-tw": "此服務包含涉及資金／交易的高風險工具，請先閱讀並勾選安全須知確認。",
  },
  "connect.authSaveError": {
    en: "Failed to save Bot authorization. Please try again.",
    zh: "保存 Bot 授权失败，请稍后重试。",
    "zh-tw": "儲存機器人授權失敗，請稍後再試。",
  },
  "connect.titleEdit": {
    en: "Manage Connection · {name}",
    zh: "管理连接 · {name}",
    "zh-tw": "管理連線 · {name}",
  },
  "connect.titleNew": {
    en: "Connect {name}",
    zh: "连接 {name}",
    "zh-tw": "連線 {name}",
  },
  "connect.vaultSubtitle": {
    en: "Keys are encrypted in the local or {app} Cloud vault and never pass through public gateways or model context",
    zh: "密钥仅加密保存在本地 / 专属云保险箱，绝不经过公共网关与模型上下文",
    "zh-tw": "金鑰僅加密儲存於本機或專屬雲保險箱，絕不經過公共閘道與模型上下文",
  },
  "connect.wizardNavAria": {
    en: "Connection wizard steps",
    zh: "连接向导步骤",
    "zh-tw": "連線精靈步驟",
  },
  "connect.loadingForm": {
    en: "Loading configuration form…",
    zh: "正在加载配置表单…",
    "zh-tw": "正在載入設定表單…",
  },
  "connect.notFound": {
    en: "Configuration for this service was not found.",
    zh: "未找到该服务的配置信息。",
    "zh-tw": "找不到此服務的設定資訊。",
  },
  "connect.step1Heading": {
    en: "Step 1: Enter service credentials",
    zh: "第 1 步：填写服务凭据",
    "zh-tw": "第 1 步：填寫服務憑證",
  },
  "connect.modeLegend": {
    en: "Connection method",
    zh: "选择连接方式",
    "zh-tw": "選擇連線方式",
  },
  "connect.aliasLabel": {
    en: "Account / store alias",
    zh: "账号 / 店铺别名",
    "zh-tw": "帳號／商店別名",
  },
  "connect.aliasOptional": {
    en: "(optional, recommended)",
    zh: "（选填，推荐填写）",
    "zh-tw": "（選填，建議填寫）",
  },
  "connect.aliasPlaceholder": {
    en: "e.g. Main Store, East Warehouse (helps tell accounts apart)",
    zh: "例如：女装总店、华东仓库（方便区分多个店铺）",
    "zh-tw": "例如：服飾總店、北區倉庫（方便區分多個商店）",
  },
  "connect.aliasHint": {
    en: "Supports multiple accounts or stores at once. In Step 3, you can assign each one to specific Bots.",
    zh: "支持同时连接多个独立店铺或账号，稍后第 3 步可将不同店铺分别绑定给对应 Bot。",
    "zh-tw": "支援同時連線多個獨立商店或帳號，稍後在第 3 步可將不同商店分別綁定給對應機器人。",
  },
  "connect.noKeyTitle": {
    en: "No API key needed — ready to use",
    zh: "该服务免 Key，即开即用",
    "zh-tw": "此服務免金鑰，即開即用",
  },
  "connect.noKeyBody": {
    en: 'No key is required. Click "Next: Test Connection" below to verify tools and authorize Bots.',
    zh: "无需申请或填写任何密钥，直接点击下方「下一步：连通测试」即可自动校验可用能力并授权给 Bot。",
    "zh-tw": "無需申請或填寫任何金鑰，直接點擊下方「下一步：連線測試」即可自動驗證可用能力並授權給機器人。",
  },
  "connect.autoFilledBadge": {
    en: "Auto-filled by auth helper",
    zh: "已通过授权助手自动填入",
    "zh-tw": "已透過授權助手自動填入",
  },
  "connect.savedInVaultBadge": {
    en: "Saved in vault (leave blank to keep)",
    zh: "保险箱已保存（留空不改）",
    "zh-tw": "保險箱已儲存（留空不變）",
  },
  "connect.savedSecretPlaceholder": {
    en: "Leave blank to keep the existing key in the vault",
    zh: "留空表示保留原保险箱密钥不修改",
    "zh-tw": "留空表示保留原保險箱金鑰不修改",
  },
  "connect.fieldPlaceholder": {
    en: "Enter {label}",
    zh: "请输入 {label}",
    "zh-tw": "請輸入 {label}",
  },
  "connect.hideSecretAria": {
    en: "Hide {label}",
    zh: "隐藏{label}",
    "zh-tw": "隱藏 {label}",
  },
  "connect.showSecretAria": {
    en: "Show {label}",
    zh: "显示{label}",
    "zh-tw": "顯示 {label}",
  },
  "connect.guideSummaryNoKey": {
    en: "View service overview and usage guide",
    zh: "查看服务说明与使用指引",
    "zh-tw": "查看服務說明與使用指引",
  },
  "connect.guideSummaryWithKey": {
    en: "Not sure how to get your key? Expand for a step-by-step guide",
    zh: "不确定怎么拿 Key？展开查看手把手获取教程",
    "zh-tw": "不確定怎麼取得金鑰？展開查看逐步設定教學",
  },
  "connect.ipWhitelistNotice": {
    en: "IP allowlist notice",
    zh: "IP 白名单提醒",
    "zh-tw": "IP 白名單提醒",
  },
  "connect.currentEnv": {
    en: "Current runtime: {mode}",
    zh: "当前环境：{mode}",
    "zh-tw": "目前環境：{mode}",
  },
  "connect.currentEnvWithIp": {
    en: "Current runtime: {mode} ({ip})",
    zh: "当前环境：{mode}（{ip}）",
    "zh-tw": "目前環境：{mode}（{ip}）",
  },
  "connect.skipToAuth": {
    en: "Skip test and edit Bot access",
    zh: "跳过测连，直接改 Bot 授权",
    "zh-tw": "略過測試，直接調整機器人授權",
  },
  "connect.nextProbe": {
    en: "Next: Test Connection",
    zh: "下一步：连通测试",
    "zh-tw": "下一步：連線測試",
  },
  "connect.backToCredentials": {
    en: "Back to Credentials",
    zh: "返回修改凭据",
    "zh-tw": "返回修改憑證",
  },
  "connect.retryProbe": {
    en: "Retry Test",
    zh: "重试测试",
    "zh-tw": "重新測試",
  },
  "connect.nextAuthorize": {
    en: "Next: Authorize Bots",
    zh: "下一步：授权 Bot",
    "zh-tw": "下一步：授權機器人",
  },
  "connect.back": {
    en: "Back",
    zh: "上一步",
    "zh-tw": "上一步",
  },
  "connect.finishEnable": {
    en: "Finish & Enable",
    zh: "完成授权并启用",
    "zh-tw": "完成授權並啟用",
  },
  "connect.stayHere": {
    en: "Stay Here",
    zh: "留在此页",
    "zh-tw": "留在此頁",
  },
  "connect.goInstalled": {
    en: "View Connected",
    zh: "去已连接查看",
    "zh-tw": "前往「已連線」查看",
  },

  "steps.probeHeading": {
    en: "Step 2: Connection test & diagnostics",
    zh: "第 2 步：连通测试与诊断",
    "zh-tw": "第 2 步：連線測試與診斷",
  },
  "steps.probingTitle": {
    en: 'Encrypting credentials and testing connection to "{name}"…',
    zh: "正在加密保存凭据并探测「{name}」连通性…",
    "zh-tw": "正在加密儲存憑證並測試「{name}」連線狀態…",
  },
  "steps.probingHint": {
    en: "Validating credentials and fetching available tools. This usually takes 2–5 seconds.",
    zh: "系统正在校验凭据有效性并拉取可用工具清单，通常需要 2–5 秒，请稍候。",
    "zh-tw": "系統正在驗證憑證有效性並擷取可用工具清單，通常需要 2–5 秒，請稍候。",
  },
  "steps.probeErrorHeading": {
    en: "Connection test request failed",
    zh: "连通测试请求失败",
    "zh-tw": "連線測試請求失敗",
  },
  "steps.probeErrorHint": {
    en: "Check your local or cloud network connection and credentials, then try again.",
    zh: "请检查本机/云端网络连接或凭据内容后重试。",
    "zh-tw": "請檢查本機或雲端網路連線與憑證內容後重試。",
  },
  "steps.toolsFound": {
    en: "{count} tools found",
    zh: "已发现 {count} 个工具",
    "zh-tw": "已偵測到 {count} 個工具",
  },
  "steps.toolsDiscoveredSummary": {
    en: "View discovered tools ({count})",
    zh: "查看本次探测到的工具列表（{count}）",
    "zh-tw": "查看本次偵測到的工具清單（{count}）",
  },
  "steps.troubleshooting": {
    en: "Troubleshooting",
    zh: "排查建议",
    "zh-tw": "排解建議",
  },
  "steps.outboundIpLabel": {
    en: "Current outbound IP:",
    zh: "当前出口 IP：",
    "zh-tw": "目前出口 IP：",
  },
  "steps.rolledBackHint": {
    en: "To keep your setup clean, temporary credentials from this failed test were automatically rolled back.",
    zh: "为保持配置整洁，本次未通过测试的临时凭据已自动回滚清理。",
    "zh-tw": "為保持設定整潔，本次未通過測試的暫存憑證已自動復原清除。",
  },
  "steps.authorizeHeading": {
    en: "Step 3: Choose which Bots to authorize",
    zh: "第 3 步：选择授权给哪些 Bot",
    "zh-tw": "第 3 步：選擇要授權哪些機器人",
  },
  "steps.multiStoreTitle": {
    en: "Multi-store isolation tip: ",
    zh: "多店铺防串店建议：",
    "zh-tw": "多商店隔離建議：",
  },
  "steps.multiStoreBody": {
    en: "{name} supports multiple accounts or stores. Authorize only the dedicated Bot for this store to prevent cross-store data mix-ups.",
    zh: "{name} 属于多账号/多店铺服务，推荐仅授权给负责该店铺的指定 Bot，避免不同店铺数据交叉混淆。",
    "zh-tw": "{name} 屬於多帳號／多商店服務，建議僅授權給負責該商店的指定機器人，避免不同商店資料交叉混淆。",
  },
  "steps.scopeLegend": {
    en: "Authorization scope",
    zh: "授权范围",
    "zh-tw": "授權範圍",
  },
  "steps.scopeSelectedTitle": {
    en: "Specific Bots",
    zh: "按指定 Bot 绑定",
    "zh-tw": "指定機器人綁定",
  },
  "steps.scopeSelectedDesc": {
    en: "Only selected Bots can use this connection, keeping access scoped",
    zh: "只让勾选的 Bot 使用该连接，权限可控防串店",
    "zh-tw": "僅允許勾選的機器人使用此連線，權限可控並防止跨店混淆",
  },
  "steps.scopeAllTitle": {
    en: "Authorize all Bots",
    zh: "授权给所有 Bot",
    "zh-tw": "授權給所有機器人",
  },
  "steps.scopeAllDesc": {
    en: "All current and future Bots can use this service directly",
    zh: "现有及新建的 Bot 均可直接调用此服务",
    "zh-tw": "現有及新建的機器人皆可直接呼叫此服務",
  },
  "steps.selectedBotsCount": {
    en: "Choose allowed Bots ({count} selected)",
    zh: "选择允许使用的 Bot（已选 {count} 位）",
    "zh-tw": "選擇允許使用的機器人（已選 {count} 個）",
  },
  "steps.clearSelection": {
    en: "Clear all",
    zh: "清空选择",
    "zh-tw": "清除選擇",
  },
  "steps.selectAll": {
    en: "Select all",
    zh: "全选",
    "zh-tw": "全選",
  },
  "steps.noBotsAvailable": {
    en: 'No individual Bots are available to select yet. Choose "Authorize all Bots" for now and adjust anytime in Connected.',
    zh: "当前还没有可单独勾选的 Bot，你可以先选择“授权给所有 Bot”，后续随时在「已连接」调整。",
    "zh-tw": "目前尚未有可單獨勾選的機器人，你可以先選擇「授權給所有機器人」，之後隨時可在「已連線」中調整。",
  },
  "steps.fundsNoticeTitle": {
    en: "Safety notice for financial & high-risk actions",
    zh: "资金与高风险操作安全须知",
    "zh-tw": "資金與高風險操作安全須知",
  },
  "steps.fundsNoticeBodyWithTools": {
    en: "This service includes high-risk tools involving funds, purchasing, or transaction changes (such as {tools}). Confirm the authorization scope before enabling, and keep manual confirmation for critical actions.",
    zh: "该服务包含涉及资金、采购或交易状态变更的高风险工具（如：{tools}）。请在确认授权范围可控后再启用，并保持关键动作的人工确认习惯。",
    "zh-tw": "此服務包含涉及資金、採購或交易狀態異動的高風險工具（例如：{tools}）。請確認授權範圍可控後再啟用，並對關鍵動作保持人工確認習慣。",
  },
  "steps.fundsNoticeBody": {
    en: "This service includes high-risk tools involving funds, purchasing, or transaction changes. Confirm the authorization scope before enabling, and keep manual confirmation for critical actions.",
    zh: "该服务包含涉及资金、采购或交易状态变更的高风险工具。请在确认授权范围可控后再启用，并保持关键动作的人工确认习惯。",
    "zh-tw": "此服務包含涉及資金、採購或交易狀態異動的高風險工具。請確認授權範圍可控後再啟用，並對關鍵動作保持人工確認習慣。",
  },
  "steps.fundsAckLabel": {
    en: "I understand this service includes high-risk financial or transaction capabilities and confirm enabling it with the scope above",
    zh: "我已知晓该服务包含涉及资金 / 交易的高风险能力，确认按以上范围授权启用",
    "zh-tw": "我已知悉此服務包含涉及資金／交易的高風險能力，確認依上述範圍授權啟用",
  },
  "steps.doneTitle": {
    en: "{name} is connected and enabled!",
    zh: "{name} 已连接并启用！",
    "zh-tw": "{name} 已連線並啟用！",
  },
  "steps.doneAllBots": {
    en: "Authorized for all Bots. Return to chat and ask any Bot to use it.",
    zh: "已授权给全部 Bot，现在回到对话直接吩咐即可调用。",
    "zh-tw": "已授權給所有機器人，現在回到對話直接指派即可呼叫。",
  },
  "steps.doneSelectedBots": {
    en: "Authorized for {count} selected Bots. Credentials are encrypted in the vault.",
    zh: "已授权给 {count} 位指定 Bot，凭据已加密存入保险箱。",
    "zh-tw": "已授權給 {count} 個指定機器人，憑證已加密存入保險箱。",
  },
  "steps.doneVersion": {
    en: "Version v{version}",
    zh: "版本 v{version}",
    "zh-tw": "版本 v{version}",
  },
  "steps.doneToolsReady": {
    en: "{count} tools ready",
    zh: "{count} 个工具已就绪",
    "zh-tw": "{count} 個工具已就緒",
  },
} as const satisfies Record<string, DoneBotMessage>;

export type McpMarketConnectMessageKey = keyof typeof MCP_MARKET_CONNECT_MESSAGES;

export const dtMcpMarketConnect = createDoneBotTranslator(MCP_MARKET_CONNECT_MESSAGES);
