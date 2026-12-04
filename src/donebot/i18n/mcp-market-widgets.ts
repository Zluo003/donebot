import { createDoneBotTranslator, type DoneBotMessage } from "@/donebot/i18n/core";

export const MCP_MARKET_WIDGET_MESSAGES = {
  "common.redetect": {
    en: "Re-check",
    zh: "重新检测",
    "zh-tw": "重新偵測",
  },

  "mijia.startError": {
    en: "Failed to generate Mi Home QR code. Check your network and try again.",
    zh: "生成米家二维码失败，请检查网络后重试。",
    "zh-tw": "產生米家 QR Code 失敗，請檢查網路後重試。",
  },
  "mijia.expiredError": {
    en: "QR code expired. Click to generate a new one.",
    zh: "二维码已过期，请点击重新生成。",
    "zh-tw": "QR Code 已過期，請點擊重新產生。",
  },
  "mijia.authError": {
    en: "Mi Home QR authorization failed. Generate a new QR code and try again.",
    zh: "米家扫码授权失败，请重新生成二维码重试。",
    "zh-tw": "米家掃碼授權失敗，請重新產生 QR Code 重試。",
  },
  "mijia.sectionAria": {
    en: "Mi Home app QR authorization",
    zh: "米家 App 扫码授权",
    "zh-tw": "米家 App 掃碼授權",
  },
  "mijia.safetyTitle": {
    en: "Built-in physical safety guardrail: ",
    zh: "物理安全红线已内置：",
    "zh-tw": "已內建實體安全防護：",
  },
  "mijia.safetyBody": {
    en: "Smart door locks are hard-blocked from any write or unlock operations (read-only status and battery checks only). Lights, AC, curtains, cameras, and regular scenes work normally.",
    zh: "底层代码硬编码禁止对智能门锁执行任何写入或开锁操作（仅允许只读查询门锁状态与电量）；灯光、空调、窗帘、摄像头与常规场景可正常控制。",
    "zh-tw": "底層程式碼硬性禁止對智慧門鎖執行任何寫入或解鎖操作（僅允許唯讀查詢門鎖狀態與電量）；燈光、冷氣、窗簾、攝影機與一般情境均可正常控制。",
  },
  "mijia.title": {
    en: "Mi Home App QR Sign-In",
    zh: "米家 App 扫码登录授权",
    "zh-tw": "米家 App 掃碼登入授權",
  },
  "mijia.subtitle": {
    en: "QR credentials are exchanged directly with Xiaomi from this computer or {app} Cloud, encrypted in the vault, and refreshed automatically.",
    zh: "扫码凭据由本机 / 专属云直连小米官方换取并加密入库，自动静默续期。",
    "zh-tw": "掃碼憑證由本機或專屬雲直連小米官方換取並加密存入保險箱，自動靜默續期。",
  },
  "mijia.btnStarting": {
    en: "Generating…",
    zh: "正在生成…",
    "zh-tw": "正在產生…",
  },
  "mijia.btnRescan": {
    en: "Scan again",
    zh: "重新扫码授权",
    "zh-tw": "重新掃碼授權",
  },
  "mijia.btnRefreshQr": {
    en: "Refresh QR code",
    zh: "刷新二维码",
    "zh-tw": "重新整理 QR Code",
  },
  "mijia.btnRenew": {
    en: "Re-scan to renew",
    zh: "重新扫码更新授权",
    "zh-tw": "重新掃碼更新授權",
  },
  "mijia.btnGenerate": {
    en: "Generate Mi Home QR Code",
    zh: "生成米家登录二维码",
    "zh-tw": "產生米家登入 QR Code",
  },
  "mijia.qrAlt": {
    en: "Mi Home app sign-in QR code",
    zh: "米家 App 登录二维码",
    "zh-tw": "米家 App 登入 QR Code",
  },
  "mijia.qrUnavailable": {
    en: "QR code image could not load. Click below to open it in your browser.",
    zh: "暂未加载出二维码图片，可点击下方按钮在浏览器中查看。",
    "zh-tw": "暫時無法載入 QR Code 圖片，可點擊下方按鈕在瀏覽器中檢視。",
  },
  "mijia.scanPrompt": {
    en: 'Open Mi Home App → top-right "+" → Scan to confirm sign-in…',
    zh: "请打开手机「米家 App → 右上角 + → 扫一扫」确认登录…",
    "zh-tw": "請開啟手機「米家 App → 右上角 + → 掃一掃」確認登入…",
  },
  "mijia.openXiaomiLogin": {
    en: "Open Xiaomi sign-in page in browser",
    zh: "在浏览器中打开小米登录页",
    "zh-tw": "在瀏覽器中開啟小米登入頁",
  },
  "mijia.readyWithAccount": {
    en: 'Mi Home authorized (Xiaomi account {account}). Click "Next: Test Connection" below to save to the vault and load devices.',
    zh: "米家扫码授权成功（小米账号 {account}），点击下方「下一步：连通测试」将加密存入保险箱并拉取设备列表。",
    "zh-tw": "米家掃碼授權成功（小米帳號 {account}），點擊下方「下一步：連線測試」將加密存入保險箱並擷取裝置清單。",
  },
  "mijia.ready": {
    en: 'Mi Home authorized. Click "Next: Test Connection" below to save to the vault and load devices.',
    zh: "米家扫码授权成功，点击下方「下一步：连通测试」将加密存入保险箱并拉取设备列表。",
    "zh-tw": "米家掃碼授權成功，點擊下方「下一步：連線測試」將加密存入保險箱並擷取裝置清單。",
  },

  "qianchuan.needAppIdForOAuth": {
    en: "Enter your Ocean Engine Open Platform App ID below before opening the authorization page.",
    zh: "请先在下方填写巨量开放平台 App ID，再打开官方授权页。",
    "zh-tw": "請先在下方填寫巨量開放平台 App ID，再開啟官方授權頁。",
  },
  "qianchuan.needAppId": {
    en: "Please enter App ID below first.",
    zh: "请先在下方填写 App ID。",
    "zh-tw": "請先在下方填寫 App ID。",
  },
  "qianchuan.needAppSecret": {
    en: "Please enter App Secret below first.",
    zh: "请先在下方填写 App Secret。",
    "zh-tw": "請先在下方填寫 App Secret。",
  },
  "qianchuan.needAuthCode": {
    en: "Paste the full callback URL or auth_code returned after Qianchuan authorization.",
    zh: "请先粘贴巨量千川授权跳转后的完整回调链接或 auth_code。",
    "zh-tw": "請先貼上巨量千川授權跳轉後的完整回呼連結或 auth_code。",
  },
  "qianchuan.exchangeSuccess": {
    en: "OAuth token exchanged (access_token auto-refreshes; rolling refresh_token valid for ~{days} days).",
    zh: "已换取 OAuth 令牌（access_token 自动续签，滚动 refresh_token 有效期约 {days} 天）。",
    "zh-tw": "已換取 OAuth 權杖（access_token 自動續期，滾動 refresh_token 效期約 {days} 天）。",
  },
  "qianchuan.exchangeSuccessNoDays": {
    en: "OAuth token exchanged (access_token auto-refreshes with rolling refresh_token).",
    zh: "已换取 OAuth 令牌（access_token 自动续签，支持滚动 refresh_token）。",
    "zh-tw": "已換取 OAuth 權杖（access_token 自動續期，支援滾動 refresh_token）。",
  },
  "qianchuan.exchangeError": {
    en: "Failed to exchange Qianchuan token. Check your inputs and try again.",
    zh: "换取千川 Token 失败，请检查参数后重试。",
    "zh-tw": "換取千川權杖失敗，請檢查參數後重試。",
  },
  "qianchuan.title": {
    en: "Qianchuan OAuth Token Helper",
    zh: "巨量千川 OAuth 一键换票助手",
    "zh-tw": "巨量千川 OAuth 一鍵換票助手",
  },
  "qianchuan.subtitle": {
    en: "Enter App ID and App Secret below → open official OAuth page → paste callback URL to exchange a rolling token.",
    zh: "先填下方 App ID 与 App Secret → 打开官方授权页 → 粘贴跳转链接一键换取滚动 Token。",
    "zh-tw": "先填寫下方 App ID 與 App Secret → 開啟官方授權頁 → 貼上跳轉連結一鍵換取滾動權杖。",
  },
  "qianchuan.openOAuthPage": {
    en: "Open Qianchuan OAuth Page",
    zh: "打开千川官方授权页",
    "zh-tw": "開啟千川官方授權頁",
  },
  "qianchuan.authCodePlaceholder": {
    en: "Paste the redirect URL containing auth_code=... or paste auth_code directly",
    zh: "粘贴授权后浏览器跳转的完整链接（含 auth_code=...）或直接粘贴 auth_code",
    "zh-tw": "貼上授權後瀏覽器跳轉的完整連結（含 auth_code=...）或直接貼上 auth_code",
  },
  "qianchuan.exchanging": {
    en: "Exchanging…",
    zh: "正在换取…",
    "zh-tw": "正在換取…",
  },
  "qianchuan.exchangeCta": {
    en: "Exchange Token",
    zh: "一键换取 Token",
    "zh-tw": "一鍵換取權杖",
  },
  "qianchuan.redirectUriSummary": {
    en: "Custom Redirect URI (must match your Ocean Engine app configuration)",
    zh: "自定义回调地址 Redirect URI（需与巨量开放平台应用配置一致）",
    "zh-tw": "自訂回呼網址 Redirect URI（需與巨量開放平台應用程式設定一致）",
  },
  "qianchuan.readyFallback": {
    en: "Temporary OAuth credentials ready. Click Next to encrypt in the vault and verify connection.",
    zh: "已换取临时 OAuth 凭据，点击下一步将加密存入保险箱并校验连通。",
    "zh-tw": "已換取暫存 OAuth 憑證，點擊下一步將加密存入保險箱並驗證連線。",
  },
  "qianchuan.advertiserPicker": {
    en: "Select default Qianchuan advertiser ({count} authorized):",
    zh: "点选设为默认千川广告主（已授权 {count} 个）：",
    "zh-tw": "點選設為預設千川廣告主（已授權 {count} 個）：",
  },

  "oauth.startError": {
    en: "Failed to start {label} OAuth authorization. Please try again.",
    zh: "启动 {label} OAuth 授权失败，请稍后重试。",
    "zh-tw": "啟動 {label} OAuth 授權失敗，請稍後再試。",
  },
  "oauth.confirmedWithRefresh": {
    en: "{label} OAuth 2.1 authorized with encrypted rolling refresh_token auto-renewal.",
    zh: "{label} OAuth 2.1 授权成功，已启用加密滚动 refresh_token 自动续签。",
    "zh-tw": "{label} OAuth 2.1 授權成功，已啟用加密滾動 refresh_token 自動續期。",
  },
  "oauth.confirmed": {
    en: "{label} OAuth 2.1 authorized.",
    zh: "{label} OAuth 2.1 授权成功。",
    "zh-tw": "{label} OAuth 2.1 授權成功。",
  },
  "oauth.expiredError": {
    en: "Authorization session expired. Please start browser authorization again.",
    zh: "授权会话已过期，请重新发起一键浏览器授权。",
    "zh-tw": "授權工作階段已過期，請重新發起一鍵瀏覽器授權。",
  },
  "oauth.failedError": {
    en: "{label} authorization did not complete. Please try again.",
    zh: "{label} 授权未完成，请重试。",
    "zh-tw": "{label} 授權未完成，請重試。",
  },
  "oauth.needSession": {
    en: 'Click "Authorize {label} in Browser" first to start an authorization session.',
    zh: "请先点击「一键浏览器授权 {label}」启动授权会话。",
    "zh-tw": "請先點擊「一鍵瀏覽器授權 {label}」啟動授權工作階段。",
  },
  "oauth.needCallback": {
    en: "Paste the full browser callback URL or authorization code first.",
    zh: "请先粘贴浏览器跳转后的完整回调 URL 或授权码 code。",
    "zh-tw": "請先貼上瀏覽器跳轉後的完整回呼 URL 或授權碼 code。",
  },
  "oauth.manualSuccessWithRefresh": {
    en: "{label} manual token exchange succeeded with encrypted rolling refresh_token auto-renewal.",
    zh: "{label} 手动换票成功，已启用加密滚动 refresh_token 自动续签。",
    "zh-tw": "{label} 手動換票成功，已啟用加密滾動 refresh_token 自動續期。",
  },
  "oauth.manualSuccess": {
    en: "{label} manual token exchange succeeded.",
    zh: "{label} 手动换票成功。",
    "zh-tw": "{label} 手動換票成功。",
  },
  "oauth.manualError": {
    en: "Manual OAuth token exchange failed. Check that the callback URL is complete.",
    zh: "手动换取 OAuth 令牌失败，请检查链接是否完整。",
    "zh-tw": "手動換取 OAuth 權杖失敗，請檢查連結是否完整。",
  },
  "oauth.sectionAria": {
    en: "{label} OAuth 2.1 browser authorization",
    zh: "{label} OAuth 2.1 一键浏览器授权",
    "zh-tw": "{label} OAuth 2.1 一鍵瀏覽器授權",
  },
  "oauth.title": {
    en: "{label} Official OAuth 2.1 Browser Authorization",
    zh: "{label} 官方 OAuth 2.1 一键浏览器授权",
    "zh-tw": "{label} 官方 OAuth 2.1 一鍵瀏覽器授權",
  },
  "oauth.subtitle": {
    en: "Supports standard PKCE dynamic registration and encrypted refresh_token auto-renewal, securely stored locally or in {app} Cloud.",
    zh: "支持标准 PKCE 动态注册与加密 refresh_token 自动续签，凭据由本机 / 专属云安全保管。",
    "zh-tw": "支援標準 PKCE 動態註冊與加密 refresh_token 自動續期，憑證由本機或專屬雲安全保管。",
  },
  "oauth.btnPreparing": {
    en: "Preparing authorization…",
    zh: "正在准备授权页…",
    "zh-tw": "正在準備授權頁…",
  },
  "oauth.btnReauthorize": {
    en: "Re-authorize {label}",
    zh: "重新授权 {label}",
    "zh-tw": "重新授權 {label}",
  },
  "oauth.btnReauthorizeBrowser": {
    en: "Re-authorize {label} in Browser",
    zh: "重新浏览器授权 {label}",
    "zh-tw": "重新透過瀏覽器授權 {label}",
  },
  "oauth.btnStart": {
    en: "Authorize {label} in Browser",
    zh: "一键浏览器授权 {label}",
    "zh-tw": "一鍵瀏覽器授權 {label}",
  },
  "oauth.waiting": {
    en: "Waiting for {label} sign-in and consent in your browser…",
    zh: "正在等待浏览器完成 {label} 登录并点击同意授权…",
    "zh-tw": "正在等待瀏覽器完成 {label} 登入並點擊同意授權…",
  },
  "oauth.reopenLink": {
    en: "Didn't open automatically? Reopen {label} authorization page",
    zh: "未自动弹出？重新在浏览器打开 {label} 授权页",
    "zh-tw": "未自動彈出？重新在瀏覽器開啟 {label} 授權頁",
  },
  "oauth.manualSummary": {
    en: "Remote cloud workspace can't redirect back? Expand to paste callback URL manually",
    zh: "远端云空间无法自动回跳本机？展开粘贴回调链接手动完成",
    "zh-tw": "遠端雲端空間無法自動回跳本機？展開貼上回呼連結手動完成",
  },
  "oauth.manualPlaceholder": {
    en: "Paste the full http://127.0.0.1:.../oauth/callback?code=... URL from your browser",
    zh: "粘贴浏览器地址栏跳转后的 http://127.0.0.1:.../oauth/callback?code=... 完整链接",
    "zh-tw": "貼上瀏覽器網址列跳轉後的 http://127.0.0.1:.../oauth/callback?code=... 完整連結",
  },
  "oauth.manualCta": {
    en: "Exchange manually",
    zh: "手动换票",
    "zh-tw": "手動換票",
  },
  "oauth.readyFallback": {
    en: '{label} OAuth 2.1 credentials auto-filled. Click "Next: Test Connection" below to load official canvas tools.',
    zh: "{label} OAuth 2.1 授权凭据已自动填入，点击下方「下一步：连通测试」即可加载官方画布工具。",
    "zh-tw": "{label} OAuth 2.1 授權憑證已自動填入，點擊下方「下一步：連線測試」即可載入官方畫布工具。",
  },

  "dreamina.detectError": {
    en: "Failed to detect local Dreamina CLI.",
    zh: "探测本机即梦 CLI 失败。",
    "zh-tw": "偵測本機即夢 CLI 失敗。",
  },
  "dreamina.loginStartError": {
    en: "Failed to start Dreamina official sign-in.",
    zh: "启动即梦官方登录失败。",
    "zh-tw": "啟動即夢官方登入失敗。",
  },
  "dreamina.loginFailed": {
    en: "Dreamina sign-in did not complete. Please try again.",
    zh: "即梦登录未完成，请重试。",
    "zh-tw": "即夢登入未完成，請重試。",
  },
  "dreamina.sectionAria": {
    en: "Dreamina CLI environment & sign-in detection",
    zh: "即梦官方 CLI 环境与登录检测",
    "zh-tw": "即夢官方 CLI 環境與登入偵測",
  },
  "dreamina.title": {
    en: "Dreamina dreamina-canvas CLI Check (Path A)",
    zh: "即梦官方 dreamina-canvas CLI 检测（路线 A）",
    "zh-tw": "即夢官方 dreamina-canvas CLI 偵測（路線 A）",
  },
  "dreamina.btnRelogin": {
    en: "Sign in again / Switch account",
    zh: "重新登录 / 切换账号",
    "zh-tw": "重新登入／切換帳號",
  },
  "dreamina.btnLogin": {
    en: "Start Dreamina Sign-In",
    zh: "启动即梦官方登录",
    "zh-tw": "啟動即夢官方登入",
  },
  "dreamina.waitingLogin": {
    en: "Waiting for Dreamina sign-in confirmation in your browser…",
    zh: "正在等待浏览器完成即梦官方登录确认…",
    "zh-tw": "正在等待瀏覽器完成即夢官方登入確認…",
  },
  "dreamina.deviceCode": {
    en: "Device confirmation code: {code}",
    zh: "设备确认码：{code}",
    "zh-tw": "裝置確認碼：{code}",
  },
  "dreamina.reopenLogin": {
    en: "Reopen Dreamina sign-in link",
    zh: "重新打开即梦登录链接",
    "zh-tw": "重新開啟即夢登入連結",
  },

  "blender.detectError": {
    en: "Failed to detect local Blender environment.",
    zh: "探测本机 Blender 环境失败。",
    "zh-tw": "偵測本機 Blender 環境失敗。",
  },
  "blender.installError": {
    en: "Failed to install Blender add-on.",
    zh: "安装 Blender 插件失败。",
    "zh-tw": "安裝 Blender 外掛失敗。",
  },
  "blender.sectionAria": {
    en: "Blender add-on & port detection",
    zh: "Blender 插件与端口检测",
    "zh-tw": "Blender 外掛與連接埠偵測",
  },
  "blender.title": {
    en: "Local Blender Add-on & Port Check",
    zh: "本机 Blender 插件与端口检测",
    "zh-tw": "本機 Blender 外掛與連接埠偵測",
  },
  "blender.installCta": {
    en: "Install {app} Add-on",
    zh: "一键安装 {app} 插件",
    "zh-tw": "一鍵安裝 {app} 外掛",
  },
  "blender.addonReady": {
    en: "{filename} is ready",
    zh: "{filename} 已就绪",
    "zh-tw": "{filename} 已就緒",
  },

  "creative.detectError": {
    en: "Failed to detect local application environment.",
    zh: "检测本机软件环境失败。",
    "zh-tw": "偵測本機軟體環境失敗。",
  },
  "creative.davinciAria": {
    en: "DaVinci Resolve official ResolveMCP detection",
    zh: "达芬奇官方 ResolveMCP 检测",
    "zh-tw": "DaVinci Resolve 官方 ResolveMCP 偵測",
  },
  "creative.jianyingAria": {
    en: "Jianying / CapCut draft folder detection",
    zh: "剪映草稿目录检测",
    "zh-tw": "剪映草稿資料夾偵測",
  },
  "creative.davinciSafetyTitle": {
    en: "Unsafe script protection enabled by default: ",
    zh: "高危脚本防护已默认开启：",
    "zh-tw": "高風險指令碼防護已預設開啟：",
  },
  "creative.davinciSafetyBefore": {
    en: "Blocks ",
    zh: "底层默认屏蔽拥有完整系统文件/网络权限的 ",
    "zh-tw": "底層預設封鎖具備完整系統檔案／網路權限的 ",
  },
  "creative.davinciSafetyMiddle": {
    en: " (full file/network access) by default, allowing only the sandboxed ",
    zh: "，仅放行官方沙盒 ",
    "zh-tw": "，僅放行官方沙箱 ",
  },
  "creative.davinciSafetyAfter": {
    en: " and all editing, grading, and LUT tools.",
    zh: " 与全部剪辑/调色/LUT 工具。",
    "zh-tw": " 與全部剪輯／調色／LUT 工具。",
  },
  "creative.davinciTitle": {
    en: "Local DaVinci Resolve Studio 21.1+ Check",
    zh: "本机 DaVinci Resolve Studio 21.1+ 检测",
    "zh-tw": "本機 DaVinci Resolve Studio 21.1+ 偵測",
  },
  "creative.jianyingTitle": {
    en: "Local Jianying / CapCut Draft Folder Check",
    zh: "本机剪映 / CapCut 草稿箱检测",
    "zh-tw": "本機剪映／CapCut 草稿匣偵測",
  },

  "douyin.sectionAria": {
    en: "Douyin official CLI setup and QR authorization",
    zh: "抖音官方 CLI 安装与扫码授权",
    "zh-tw": "抖音官方 CLI 安裝與掃碼授權",
  },
  "douyin.safetyTitle": {
    en: "Write guardrails built in: ",
    zh: "已内置写操作与账号安全护栏：",
    "zh-tw": "已內建寫入與帳號安全防護：",
  },
  "douyin.safetyBody": {
    en: "Uses the official douyin-open-cli with SHA-256 verification and isolated profile storage. Publishing, commenting, and AI avatar edits require your explicit confirmation first. Single QR sign-in lasts ~1 day (personal accounts only).",
    zh: "底层经 SHA-256 校验调用官方 douyin-open-cli 并按 Profile 隔离登录态；投稿、发评与 AI 分身改动均需你确认后才会执行。当前仅支持个人账号，单次扫码有效期约 1 天。",
    "zh-tw": "底層經 SHA-256 驗證呼叫官方 douyin-open-cli 並依 Profile 隔離登入態；投稿、留言與 AI 分身變更均需你確認後才會執行。目前僅支援個人帳號，單次掃碼效期約 1 天。",
  },
  "douyin.readNotice": {
    en: "Read Official CLI Usage Notice",
    zh: "阅读官方 CLI 使用说明",
    "zh-tw": "閱讀官方 CLI 使用說明",
  },
  "douyin.title": {
    en: "Douyin Official CLI & QR Sign-In",
    zh: "抖音官方 CLI 检测与扫码授权",
    "zh-tw": "抖音官方 CLI 偵測與掃碼授權",
  },
  "douyin.subtitle": {
    en: "Automatically downloads and verifies douyin-open-cli plus its built-in SKILL.md docs, then signs in via Douyin App QR scan.",
    zh: "支持一键下载校验官方 CLI 与随包 SKILL.md 指南，使用手机抖音「扫一扫」即可完成授权。",
    "zh-tw": "支援一鍵下載驗證官方 CLI 與隨附 SKILL.md 指南，使用手機抖音「掃一掃」即可完成授權。",
  },
  "douyin.detecting": {
    en: "Checking Douyin CLI installation and sign-in status…",
    zh: "正在检测 douyin-open-cli 安装与授权状态…",
    "zh-tw": "正在偵測 douyin-open-cli 安裝與授權狀態…",
  },
  "douyin.detectError": {
    en: "Failed to check douyin-open-cli status.",
    zh: "检测抖音官方 CLI 状态失败。",
    "zh-tw": "偵測抖音官方 CLI 狀態失敗。",
  },
  "douyin.btnInstall": {
    en: "Install Official CLI",
    zh: "一键安装官方 CLI",
    "zh-tw": "一鍵安裝官方 CLI",
  },
  "douyin.btnUpdate": {
    en: "Update CLI",
    zh: "更新官方 CLI",
    "zh-tw": "更新官方 CLI",
  },
  "douyin.btnInstalling": {
    en: "Downloading & verifying…",
    zh: "正在下载并校验…",
    "zh-tw": "正在下載並驗證…",
  },
  "douyin.installError": {
    en: "Failed to download or verify official douyin-open-cli.",
    zh: "下载或校验官方 douyin-open-cli 失败。",
    "zh-tw": "下載或驗證官方 douyin-open-cli 失敗。",
  },
  "douyin.btnGenerateQr": {
    en: "Generate Douyin QR Code",
    zh: "生成抖音登录二维码",
    "zh-tw": "產生抖音登入 QR Code",
  },
  "douyin.btnRescan": {
    en: "Re-scan / Renew",
    zh: "重新扫码 / 续期",
    "zh-tw": "重新掃碼／續期",
  },
  "douyin.btnGeneratingQr": {
    en: "Preparing QR code…",
    zh: "正在准备二维码…",
    "zh-tw": "正在準備 QR Code…",
  },
  "douyin.btnCheckNow": {
    en: "I've scanned — verify now",
    zh: "我已扫码，立即核验",
    "zh-tw": "我已掃碼，立即驗證",
  },
  "douyin.btnChecking": {
    en: "Verifying…",
    zh: "正在核验…",
    "zh-tw": "正在驗證…",
  },
  "douyin.btnLogout": {
    en: "Sign out",
    zh: "退出当前账号",
    "zh-tw": "登出目前帳號",
  },
  "douyin.qrAlt": {
    en: "Douyin app sign-in QR code",
    zh: "抖音 App 登录二维码",
    "zh-tw": "抖音 App 登入 QR Code",
  },
  "douyin.scanPrompt": {
    en: "Open Douyin App → Scan QR code and confirm sign-in. Checking automatically…",
    zh: "请用手机抖音「扫一扫」扫描上方二维码并确认登录，系统正在自动核验…",
    "zh-tw": "請用手機抖音「掃一掃」掃描上方 QR Code 並確認登入，系統正在自動驗證…",
  },
  "douyin.openVerificationUrl": {
    en: "Open official authorization link",
    zh: "打开官方授权链接",
    "zh-tw": "開啟官方授權連結",
  },
  "douyin.confirmedWithName": {
    en: "Authorized Douyin account: {nickname}",
    zh: "已授权抖音账号：「{nickname}」",
    "zh-tw": "已授權抖音帳號：「{nickname}」",
  },
  "douyin.confirmed": {
    en: "Douyin account authorized. You can proceed to connectivity test.",
    zh: "抖音账号已完成扫码授权，可直接点击下方「下一步：连通测试」。",
    "zh-tw": "抖音帳號已完成掃碼授權，可直接點擊下方「下一步：連線測試」。",
  },
  "douyin.expiresLabel": {
    en: "Expires at: {time}",
    zh: "当前票据到期：{time}",
    "zh-tw": "目前憑證到期：{time}",
  },
  "douyin.expiredError": {
    en: "QR code expired. Click to generate a new one.",
    zh: "二维码已过期，请点击重新生成。",
    "zh-tw": "QR Code 已過期，請點擊重新產生。",
  },
  "douyin.startError": {
    en: "Failed to start Douyin QR sign-in.",
    zh: "发起抖音扫码登录失败，请稍后重试。",
    "zh-tw": "發起抖音掃碼登入失敗，請稍後重試。",
  },
  "douyin.completeError": {
    en: "Failed to verify Douyin QR sign-in status.",
    zh: "核验抖音扫码状态失败，请重试。",
    "zh-tw": "驗證抖音掃碼狀態失敗，請重試。",
  },
  "douyin.logoutDone": {
    en: "Signed out of local Douyin session.",
    zh: "已退出当前 Profile 的抖音本地登录态。",
    "zh-tw": "已登出目前 Profile 的抖音本機登入態。",
  },
  "douyin.logoutError": {
    en: "Failed to sign out of Douyin CLI.",
    zh: "退出抖音登录失败。",
    "zh-tw": "登出抖音登入失敗。",
  },
  "douyin.badgeInstalled": {
    en: "Installed",
    zh: "已安装",
    "zh-tw": "已安裝",
  },
  "douyin.badgeLoggedIn": {
    en: "Signed in",
    zh: "已授权",
    "zh-tw": "已授權",
  },
  "douyin.badgeProfile": {
    en: "Profile: {profile}",
    zh: "Profile: {profile}",
    "zh-tw": "Profile: {profile}",
  },
} as const satisfies Record<string, DoneBotMessage>;

export const dtMcpMarketWidgets = createDoneBotTranslator(MCP_MARKET_WIDGET_MESSAGES);
