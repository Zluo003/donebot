import { createDoneBotTranslator, type DoneBotMessage } from "@/donebot/i18n/core";

export const MCP_MARKET_MESSAGES = {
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
  "common.all": {
    en: "All",
    zh: "全部",
    "zh-tw": "全部",
  },
  "common.optional": {
    en: "Optional",
    zh: "选填",
    "zh-tw": "選填",
  },
  "common.recommended": {
    en: "Recommended",
    zh: "推荐",
    "zh-tw": "推薦",
  },
  "common.manage": {
    en: "Manage",
    zh: "管理",
    "zh-tw": "管理",
  },
  "common.copyIp": {
    en: "Copy IP",
    zh: "复制 IP",
    "zh-tw": "複製 IP",
  },
  "common.copied": {
    en: "Copied",
    zh: "已复制",
    "zh-tw": "已複製",
  },
  "common.goConsole": {
    en: "Open official console",
    zh: "前往官方控制台",
    "zh-tw": "前往官方主控台",
  },
  "common.listSeparator": {
    en: ", ",
    zh: "、",
    "zh-tw": "、",
  },
  "common.processing": {
    en: "Processing…",
    zh: "正在处理中…",
    "zh-tw": "處理中…",
  },

  "source.official": {
    en: "Official",
    zh: "平台官方",
    "zh-tw": "平台官方",
  },
  "source.officialShort": {
    en: "Official",
    zh: "官方",
    "zh-tw": "官方",
  },
  "source.curated": {
    en: "{app} Curated",
    zh: "{app} 精选",
    "zh-tw": "{app} 精選",
  },

  "threshold.all": {
    en: "All tiers",
    zh: "全部门槛",
    "zh-tw": "全部門檻",
  },
  "threshold.l1Free": {
    en: "Free personal key (3 min)",
    zh: "个人 3 分钟免费拿 Key",
    "zh-tw": "個人 3 分鐘免費取得金鑰",
  },
  "threshold.l1FreeShort": {
    en: "Free personal",
    zh: "个人免费",
    "zh-tw": "個人免費",
  },
  "threshold.l2Oauth": {
    en: "QR / App OAuth",
    zh: "扫码 / 应用授权",
    "zh-tw": "掃碼／應用程式授權",
  },
  "threshold.l2OauthShort": {
    en: "QR / OAuth",
    zh: "扫码授权",
    "zh-tw": "掃碼授權",
  },
  "threshold.l3Business": {
    en: "Business account required",
    zh: "需商家 / 企业账号",
    "zh-tw": "需商家／企業帳號",
  },
  "threshold.l3BusinessShort": {
    en: "Business",
    zh: "商家企业",
    "zh-tw": "商家企業",
  },

  "risk.read": {
    en: "Read-only",
    zh: "只读",
    "zh-tw": "唯讀",
  },
  "risk.readTooltip": {
    en: "Reads and queries data only; never modifies external data or triggers financial changes",
    zh: "仅查询与读取信息，不会修改外部数据或产生资金变动",
    "zh-tw": "僅查詢與讀取資訊，不會修改外部資料或產生資金異動",
  },
  "risk.write": {
    en: "Write",
    zh: "写入",
    "zh-tw": "寫入",
  },
  "risk.writeTooltip": {
    en: "Creates or modifies external data (e.g. sending messages, editing tables, updating listings or inventory)",
    zh: "会创建或修改外部数据（如发消息、改表格、更新商品或库存）",
    "zh-tw": "會建立或修改外部資料（例如傳送訊息、編輯表格、更新商品或庫存）",
  },
  "risk.funds": {
    en: "Financial",
    zh: "涉及资金",
    "zh-tw": "涉及資金",
  },
  "risk.fundsTooltip": {
    en: "May involve orders, purchasing, charges, or financial transactions; grant only to specific Bots and keep execution confirmation enabled",
    zh: "可能涉及订单、采购、扣款或交易资金变动，建议仅授权给指定 Bot 并开启执行确认",
    "zh-tw": "可能涉及訂單、採購、扣款或交易資金異動，建議僅授權給指定機器人並開啟執行確認",
  },
  "risk.tooltipWithNote": {
    en: "{tooltip} ({note})",
    zh: "{tooltip}（{note}）",
    "zh-tw": "{tooltip}（{note}）",
  },

  "health.disabled": {
    en: "Disabled",
    zh: "已关闭",
    "zh-tw": "已停用",
  },
  "health.healthy": {
    en: "Connected",
    zh: "已连通",
    "zh-tw": "已連線",
  },
  "health.error": {
    en: "Needs attention",
    zh: "需检查",
    "zh-tw": "需檢查",
  },
  "health.pending": {
    en: "Not tested",
    zh: "待检测",
    "zh-tw": "待檢測",
  },

  "runtime.cloud": {
    en: "{app} Cloud",
    zh: "{app} 专属云",
    "zh-tw": "{app} 專屬雲",
  },
  "runtime.teamCloud": {
    en: "Team Cloud",
    zh: "团队专属云",
    "zh-tw": "團隊專屬雲",
  },
  "runtime.local": {
    en: "This computer",
    zh: "当前电脑",
    "zh-tw": "目前電腦",
  },

  "page.title": {
    en: "MCP Market",
    zh: "MCP 市场",
    "zh-tw": "MCP 市場",
  },
  "page.subtitle": {
    en: "Curated services · Configure credentials in 3 steps so Bots can use external tools",
    zh: "精选国内常用服务 · 3 步填好凭据，让 Bot 直接接管外部工具",
    "zh-tw": "精選常用服務 · 3 步驟填寫憑證，讓機器人直接操作外部工具",
  },
  "page.refreshAria": {
    en: "Refresh MCP Market",
    zh: "刷新 MCP 市场",
    "zh-tw": "重新整理 MCP 市場",
  },
  "page.tabsAria": {
    en: "MCP Market views",
    zh: "MCP 市场视图",
    "zh-tw": "MCP 市場檢視",
  },
  "page.tabCatalog": {
    en: "Catalog",
    zh: "连接市场",
    "zh-tw": "連線市場",
  },
  "page.tabInstalled": {
    en: "Connected",
    zh: "已连接",
    "zh-tw": "已連線",
  },
  "page.tabCustom": {
    en: "Custom MCP",
    zh: "自定义 MCP",
    "zh-tw": "自訂 MCP",
  },
  "page.updatesAvailableTitle": {
    en: "{count} connections have live updates available",
    zh: "有 {count} 个连接可热更新",
    "zh-tw": "有 {count} 個連線可熱更新",
  },
  "page.updatesAvailableAria": {
    en: "Live updates available",
    zh: "有可用热更新",
    "zh-tw": "有可用的熱更新",
  },
  "page.updatesBannerCta": {
    en: "{count} connected services can live-update",
    zh: "{count} 个已连接服务可热更新",
    "zh-tw": "{count} 個已連線服務可熱更新",
  },
  "page.vaultTitle": {
    en: "Security guarantee: ",
    zh: "安全保障：",
    "zh-tw": "安全保障：",
  },
  "page.vaultBody": {
    en: "All keys are encrypted in the local or {app} Cloud vault and never pass through public gateways or model context.",
    zh: "所有密钥加密存于本地 / 专属云保险箱，绝不经过公共网关与模型上下文。",
    "zh-tw": "所有金鑰均加密儲存於本機或專屬雲保險箱，絕不經過公共閘道與模型上下文。",
  },
  "page.offlineNotice": {
    en: "Offline cache mode — showing the most recently synced catalog data.",
    zh: "当前处于离线缓存模式，展示最近同步的目录数据。",
    "zh-tw": "目前處於離線快取模式，顯示最近一次同步的目錄資料。",
  },
  "page.filterAria": {
    en: "Filter MCP services",
    zh: "筛选 MCP 服务",
    "zh-tw": "篩選 MCP 服務",
  },
  "page.searchAria": {
    en: "Search MCP services",
    zh: "搜索 MCP 服务",
    "zh-tw": "搜尋 MCP 服務",
  },
  "page.searchPlaceholder": {
    en: "Search services, integrations, or use cases…",
    zh: "搜索高德、飞书、妙手 ERP 或使用场景…",
    "zh-tw": "搜尋高德、飛書、妙手 ERP 或使用情境…",
  },
  "page.clearSearchAria": {
    en: "Clear search",
    zh: "清空搜索",
    "zh-tw": "清除搜尋",
  },
  "page.thresholdFilterAria": {
    en: "Filter by access requirement",
    zh: "接入门槛筛选",
    "zh-tw": "依接入門檻篩選",
  },
  "page.categoryFilterAria": {
    en: "Service categories",
    zh: "服务分类",
    "zh-tw": "服務分類",
  },
  "page.loadingCatalog": {
    en: "Loading MCP Market services…",
    zh: "正在加载 MCP 市场服务…",
    "zh-tw": "正在載入 MCP 市場服務…",
  },
  "page.loadCatalogError": {
    en: "Failed to load MCP Market. Please try again.",
    zh: "加载 MCP 市场失败，请稍后重试。",
    "zh-tw": "載入 MCP 市場失敗，請稍後再試。",
  },
  "page.loadInstalledError": {
    en: "Failed to load connected MCP instances.",
    zh: "加载已连接 MCP 实例失败。",
    "zh-tw": "載入已連線的 MCP 執行個體失敗。",
  },
  "page.emptyTitle": {
    en: "No matching MCP services found",
    zh: "没有找到匹配的 MCP 服务",
    "zh-tw": "找不到符合條件的 MCP 服務",
  },
  "page.emptyBody": {
    en: "Try a different category or access filter, or go to Custom MCP to add any standard MCP server manually.",
    zh: "可以切换分类或门槛筛选，也可以前往「自定义 MCP」手动接入任意标准 MCP 服务。",
    "zh-tw": "你可以切換分類或門檻篩選，也可以前往「自訂 MCP」手動接入任意標準 MCP 伺服器。",
  },
  "page.resetFilters": {
    en: "Reset filters",
    zh: "重置筛选条件",
    "zh-tw": "重設篩選條件",
  },
  "page.goCustomMcp": {
    en: "Open Custom MCP",
    zh: "去自定义 MCP",
    "zh-tw": "前往自訂 MCP",
  },
  "page.cardToolsCount": {
    en: "{count} tools",
    zh: "{count} 个工具",
    "zh-tw": "{count} 個工具",
  },
  "page.cardFundsTitle": {
    en: "Includes high-risk financial or transaction actions; confirm authorization scope when connecting",
    zh: "含涉及资金/交易的高风险操作，连接时需确认授权范围",
    "zh-tw": "包含涉及資金／交易的高風險操作，連線時需確認授權範圍",
  },
  "page.cardWriteTitle": {
    en: "Includes actions that write to external data",
    zh: "含写入外部数据的操作",
    "zh-tw": "包含寫入外部資料的操作",
  },
  "page.cardFundsBadge": {
    en: "Financial",
    zh: "含资金操作",
    "zh-tw": "含資金操作",
  },
  "page.cardWriteBadge": {
    en: "Write",
    zh: "含写入",
    "zh-tw": "含寫入",
  },
  "page.cardIpWhitelistTitle": {
    en: "Requires adding the outbound IP to the provider's allowlist",
    zh: "需在服务商控制台添加出口 IP 白名单",
    "zh-tw": "需在服務商主控台將出口 IP 加入白名單",
  },
  "page.cardIpWhitelistBadge": {
    en: "IP allowlist",
    zh: "需 IP 白名单",
    "zh-tw": "需 IP 白名單",
  },
  "page.cardConnectedMulti": {
    en: "{count} accounts connected",
    zh: "已连 {count} 个账号",
    "zh-tw": "已連 {count} 個帳號",
  },
  "page.cardConnectedUpdate": {
    en: "Connected · Update available",
    zh: "已连接 · 可热更新",
    "zh-tw": "已連線 · 可熱更新",
  },
  "page.cardConnected": {
    en: "Connected",
    zh: "已连接",
    "zh-tw": "已連線",
  },
  "page.cardGuide": {
    en: "Setup guide",
    zh: "查看教程",
    "zh-tw": "查看教學",
  },
  "page.cardAddAccount": {
    en: "Add account",
    zh: "添加账号",
    "zh-tw": "新增帳號",
  },
  "page.cardManage": {
    en: "Manage",
    zh: "管理连接",
    "zh-tw": "管理連線",
  },
  "page.cardConnect": {
    en: "Connect",
    zh: "立即连接",
    "zh-tw": "立即連線",
  },
  "page.paginationAria": {
    en: "MCP Market pagination",
    zh: "MCP 市场分页",
    "zh-tw": "MCP 市場分頁",
  },
  "page.paginationSummary": {
    en: "{total} services · Page {page} of {totalPages}",
    zh: "共 {total} 个服务 · 第 {page} / {totalPages} 页",
    "zh-tw": "共 {total} 個服務 · 第 {page} / {totalPages} 頁",
  },
  "page.prevPage": {
    en: "Previous",
    zh: "上一页",
    "zh-tw": "上一頁",
  },
  "page.nextPage": {
    en: "Next",
    zh: "下一页",
    "zh-tw": "下一頁",
  },
  "page.toastConfigured": {
    en: '"{name}" is configured and enabled',
    zh: "「{name}」已配置完成并启用",
    "zh-tw": "「{name}」已完成設定並啟用",
  },

  "detail.fallbackTitle": {
    en: "Service details",
    zh: "服务详情",
    "zh-tw": "服務詳細資訊",
  },
  "detail.loadError": {
    en: "Failed to load service details. Please try again.",
    zh: "加载服务详情失败，请稍后重试。",
    "zh-tw": "載入服務詳細資訊失敗，請稍後再試。",
  },
  "detail.loading": {
    en: "Loading service details and setup guide…",
    zh: "正在加载服务详情与获取教程…",
    "zh-tw": "正在載入服務詳細資訊與設定教學…",
  },
  "detail.metaTools": {
    en: "· {count} tools",
    zh: "· {count} 项能力",
    "zh-tw": "· {count} 項能力",
  },
  "detail.metaInstalls": {
    en: "· {count} installs",
    zh: "· {count} 人已接入",
    "zh-tw": "· {count} 人已接入",
  },
  "detail.metaMultiAccount": {
    en: "· Multi-account supported",
    zh: "· 支持多店铺/多账号",
    "zh-tw": "· 支援多商店／多帳號",
  },
  "detail.connectedInstances": {
    en: "{count} account instances connected",
    zh: "当前已连接 {count} 个账号实例",
    "zh-tw": "目前已連線 {count} 個帳號執行個體",
  },
  "detail.toolsHeading": {
    en: "Capabilities & Tools ({count})",
    zh: "能力与工具清单（{count}）",
    "zh-tw": "能力與工具清單（{count}）",
  },
  "detail.toolsAutoFetch": {
    en: "Once connected, the full list of available tools will be fetched automatically from this service.",
    zh: "连接完成后，系统会自动从该服务实时拉取全部可用工具列表。",
    "zh-tw": "連線完成後，系統會自動從該服務即時擷取全部可用工具清單。",
  },
  "detail.riskNote": {
    en: "Risk note: {note}",
    zh: "风险提示：{note}",
    "zh-tw": "風險提示：{note}",
  },
  "detail.guideHeading": {
    en: "Step-by-Step Key Setup Guide",
    zh: "手把手获取 Key 指南",
    "zh-tw": "逐步取得金鑰指南",
  },
  "detail.ipWhitelistHeading": {
    en: "IP allowlist required (otherwise requests will be blocked by the provider)",
    zh: "需要配置 IP 白名单（否则请求会被平台拦截）",
    "zh-tw": "需要設定 IP 白名單（否則請求會被平台攔截）",
  },
  "detail.currentRuntime": {
    en: "Current runtime: {mode}",
    zh: "当前运行环境：{mode}",
    "zh-tw": "目前執行環境：{mode}",
  },
  "detail.noStepsHint": {
    en: 'Click "Start Setup" below and enter the required credentials to run a connection test.',
    zh: "点击下方「开始配置连接」，按表单提示填入对应凭据即可一键测试连通。",
    "zh-tw": "點擊下方「開始設定連線」，依表單提示填入對應憑證即可一鍵測試連線。",
  },
  "detail.stepTip": {
    en: "Tip: {tip}",
    zh: "小贴士：{tip}",
    "zh-tw": "小提醒：{tip}",
  },
  "detail.openOfficialPage": {
    en: "Open official page",
    zh: "打开官方页面",
    "zh-tw": "開啟官方頁面",
  },
  "detail.vaultBadge": {
    en: "Keys encrypted in vault",
    zh: "密钥加密存保险箱",
    "zh-tw": "金鑰加密存於保險箱",
  },
  "detail.officialDocs": {
    en: "Official docs",
    zh: "官方文档",
    "zh-tw": "官方文件",
  },
  "detail.ctaAddAccount": {
    en: "Add new account / store",
    zh: "添加新账号 / 店铺",
    "zh-tw": "新增帳號／商店",
  },
  "detail.ctaManage": {
    en: "Manage credentials & access",
    zh: "管理凭据与授权",
    "zh-tw": "管理憑證與授權",
  },
  "detail.ctaStart": {
    en: "Start Setup",
    zh: "开始配置连接",
    "zh-tw": "開始設定連線",
  },

  "installed.uninstallTitle": {
    en: 'Uninstall "{name}"',
    zh: "卸载「{name}」",
    "zh-tw": "解除安裝「{name}」",
  },
  "installed.uninstallBody": {
    en: "All authorized Bots will immediately lose access to this connection, while your chat history remains intact.",
    zh: "卸载后，所有已授权的 Bot 将立即失去该连接的能力，但不会影响你的历史聊天记录。",
    "zh-tw": "解除安裝後，所有已授權的機器人將立即失去此連線的能力，但不會影響你的歷史聊天紀錄。",
  },
  "installed.deleteSecretsLabel": {
    en: "Also delete secrets from vault",
    zh: "同时从保险箱销毁密钥",
    "zh-tw": "同時從保險箱銷毀金鑰",
  },
  "installed.deleteSecretsList": {
    en: "Permanently deletes {count} encrypted secret(s) stored in the vault for this connection ({keys}).",
    zh: "将同步永久删除本连接保存在保险箱中的 {count} 项加密密钥（{keys}）。",
    "zh-tw": "將同步永久刪除本連線儲存在保險箱中的 {count} 項加密金鑰（{keys}）。",
  },
  "installed.deleteSecretsFallback": {
    en: "Any vault secrets linked to this connection will also be permanently deleted.",
    zh: "如存在关联的保险箱密钥，卸载时一并清理销毁。",
    "zh-tw": "若存在關聯的保險箱金鑰，解除安裝時將一併清除銷毀。",
  },
  "installed.confirmUninstall": {
    en: "Uninstall",
    zh: "确认卸载",
    "zh-tw": "確認解除安裝",
  },
  "installed.toastTestOkWithCount": {
    en: '"{name}" connected ({count} tools found)',
    zh: "「{name}」连通正常（发现 {count} 个工具）",
    "zh-tw": "「{name}」連線正常（偵測到 {count} 個工具）",
  },
  "installed.toastTestOk": {
    en: '"{name}" connected',
    zh: "「{name}」连通正常",
    "zh-tw": "「{name}」連線正常",
  },
  "installed.testError": {
    en: "Connection test failed. Please try again.",
    zh: "测试连通失败，请稍后重试。",
    "zh-tw": "測試連線失敗，請稍後再試。",
  },
  "installed.toastUpgradeOk": {
    en: '"{name}" live-updated to v{version} and verified',
    zh: "「{name}」已热更新至 v{version}并探测通过",
    "zh-tw": "「{name}」已熱更新至 v{version} 並驗證通過",
  },
  "installed.toastUpgradeWarn": {
    en: '"{name}" live-updated to v{version}, but the connection check needs attention',
    zh: "「{name}」已热更新至 v{version}，但连通探测需要检查",
    "zh-tw": "「{name}」已熱更新至 v{version}，但連線檢測需要檢查",
  },
  "installed.upgradeError": {
    en: "Live update failed. Please try again.",
    zh: "热更新失败，请稍后重试。",
    "zh-tw": "熱更新失敗，請稍後再試。",
  },
  "installed.toastPaused": {
    en: 'Paused "{name}"',
    zh: "已暂停「{name}」",
    "zh-tw": "已暫停「{name}」",
  },
  "installed.toastEnabled": {
    en: 'Enabled "{name}"',
    zh: "已启用「{name}」",
    "zh-tw": "已啟用「{name}」",
  },
  "installed.toggleError": {
    en: "Failed to update status. Please try again.",
    zh: "切换状态失败，请稍后重试。",
    "zh-tw": "切換狀態失敗，請稍後再試。",
  },
  "installed.toastUninstalledWithSecrets": {
    en: 'Uninstalled "{name}" and deleted {count} secret(s) from the vault',
    zh: "已卸载「{name}」，并从保险箱销毁 {count} 项密钥",
    "zh-tw": "已解除安裝「{name}」，並從保險箱銷毀 {count} 項金鑰",
  },
  "installed.toastUninstalled": {
    en: 'Uninstalled "{name}"',
    zh: "已卸载「{name}」",
    "zh-tw": "已解除安裝「{name}」",
  },
  "installed.uninstallError": {
    en: "Uninstall failed. Please try again.",
    zh: "卸载失败，请稍后重试。",
    "zh-tw": "解除安裝失敗，請稍後再試。",
  },
  "installed.loading": {
    en: "Loading connected MCP instances…",
    zh: "正在加载已连接的 MCP 实例…",
    "zh-tw": "正在載入已連線的 MCP 執行個體…",
  },
  "installed.emptyTitle": {
    en: "No MCP services connected from the market yet",
    zh: "还没有通过市场连接的 MCP 服务",
    "zh-tw": "尚未透過市場連線任何 MCP 服務",
  },
  "installed.emptyBody": {
    en: "Browse the Catalog to pick a service, configure its credentials in 3 steps, and put your Bots to work right away.",
    zh: "去「连接市场」挑一个常用服务（如高德地图、飞书、妙手 ERP），3 步填好凭据就能让 Bot 立刻干活。",
    "zh-tw": "前往「連線市場」挑選常用服務（例如高德地圖、飛書、妙手 ERP），3 步驟填寫憑證即可讓機器人立即開工。",
  },
  "installed.browseCatalog": {
    en: "Browse Catalog",
    zh: "去连接市场看看",
    "zh-tw": "前往連線市場看看",
  },
  "installed.offlineNotice": {
    en: "Unable to reach the market catalog right now. Showing local installed instances only (cloud update checks unavailable).",
    zh: "当前暂时无法连接市场目录，仅展示本机已安装实例状态（暂无法检测云端新版本）。",
    "zh-tw": "目前暫時無法連線至市場目錄，僅顯示本機已安裝執行個體狀態（暫無法偵測雲端新版本）。",
  },
  "installed.hotUpgradeCta": {
    en: "Update to v{version}",
    zh: "热更新至 v{version}",
    "zh-tw": "熱更新至 v{version}",
  },
  "installed.highRiskTitle": {
    en: "Includes high-risk financial or transaction tools",
    zh: "包含涉及资金/交易的高风险工具",
    "zh-tw": "包含涉及資金／交易的高風險工具",
  },
  "installed.idPrefix": {
    en: "ID: ",
    zh: "标识：",
    "zh-tw": "識別碼：",
  },
  "installed.modeLabel": {
    en: "Mode: {label}",
    zh: "模式：{label}",
    "zh-tw": "模式：{label}",
  },
  "installed.vaultSecretsCount": {
    en: "{count} key(s) encrypted in vault",
    zh: "保险箱已加密 {count} 项密钥",
    "zh-tw": "保險箱已加密 {count} 項金鑰",
  },
  "installed.lastChecked": {
    en: "Last checked: {time}",
    zh: "上次探测：{time}",
    "zh-tw": "上次檢測：{time}",
  },
  "installed.actionTest": {
    en: "Test",
    zh: "测试连通",
    "zh-tw": "測試連線",
  },
  "installed.actionManage": {
    en: "Credentials & Bot Access",
    zh: "管理凭据与 Bot 授权",
    "zh-tw": "管理憑證與機器人授權",
  },
  "installed.disableAria": {
    en: "Disable {name}",
    zh: "停用 {name}",
    "zh-tw": "停用 {name}",
  },
  "installed.enableAria": {
    en: "Enable {name}",
    zh: "启用 {name}",
    "zh-tw": "啟用 {name}",
  },
  "installed.pauseTitle": {
    en: "Pause this connection",
    zh: "暂停该连接",
    "zh-tw": "暫停此連線",
  },
  "installed.enableTitle": {
    en: "Re-enable this connection",
    zh: "重新启用该连接",
    "zh-tw": "重新啟用此連線",
  },
  "installed.actionDisable": {
    en: "Disable",
    zh: "停用",
    "zh-tw": "停用",
  },
  "installed.actionEnable": {
    en: "Enable",
    zh: "启用",
    "zh-tw": "啟用",
  },
  "installed.actionUninstall": {
    en: "Uninstall",
    zh: "卸载",
    "zh-tw": "解除安裝",
  },
  "installed.authorizedBotsLabel": {
    en: "Authorized Bots:",
    zh: "已授权 Bot：",
    "zh-tw": "已授權機器人：",
  },
  "installed.allBotsAvailable": {
    en: "All Bots",
    zh: "全部 Bot 可用",
    "zh-tw": "所有機器人可用",
  },
  "installed.moreBots": {
    en: "+{count} more",
    zh: "+{count} 位",
    "zh-tw": "+{count} 個",
  },
  "installed.assignedBotsCount": {
    en: "{count} Bots assigned",
    zh: "已绑定 {count} 位 Bot",
    "zh-tw": "已綁定 {count} 個機器人",
  },
  "installed.noBotsAuthorized": {
    en: 'No Bots authorized yet (click "Credentials & Bot Access" to assign)',
    zh: "暂未授权给任何 Bot（点击「管理凭据与 Bot 授权」完成绑定）",
    "zh-tw": "尚未授權給任何機器人（點擊「管理憑證與機器人授權」完成綁定）",
  },
  "installed.toolsAvailableInline": {
    en: "· {count} tools available",
    zh: "· 可用工具 {count} 个",
    "zh-tw": "· 可用工具 {count} 個",
  },
} as const satisfies Record<string, DoneBotMessage>;

export type McpMarketMessageKey = keyof typeof MCP_MARKET_MESSAGES;

export const dtMcpMarket = createDoneBotTranslator(MCP_MARKET_MESSAGES);
