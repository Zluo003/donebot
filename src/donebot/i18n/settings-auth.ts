import { createDoneBotTranslator, type DoneBotMessage } from "./core";

export const SETTINGS_AUTH_MESSAGES = {
  "auth.requestFailed": {
    en: "Unable to complete right now. Check your network and try again.",
    zh: "暂时无法完成，请检查网络后重试。",
    "zh-tw": "暫時無法完成，請檢查網路後重試。",
  },
  "auth.hideField": {
    en: "Hide {label}",
    zh: "隐藏{label}",
    "zh-tw": "隱藏{label}",
  },
  "auth.showField": {
    en: "Show {label}",
    zh: "显示{label}",
    "zh-tw": "顯示{label}",
  },
  "auth.captchaUnsupported": {
    en: "Security verification cannot open in this environment. Please use the latest DoneBot desktop app.",
    zh: "当前环境无法打开安全验证，请使用新版 DoneBot 桌面客户端。",
    "zh-tw": "目前環境無法開啟安全驗證，請使用新版 DoneBot 桌面用戶端。",
  },
  "auth.captchaCancelled": {
    en: "Security verification was cancelled. Please try again.",
    zh: "安全验证已取消，请重试。",
    "zh-tw": "安全驗證已取消，請重試。",
  },
  "auth.invalidEmail": {
    en: "Please enter a valid email address.",
    zh: "请填写有效的邮箱地址。",
    "zh-tw": "請填寫有效的電子郵件地址。",
  },
  "auth.actionUnavailable": {
    en: "This action is not currently available.",
    zh: "当前服务未开放此操作。",
    "zh-tw": "目前服務未開放此操作。",
  },
  "auth.resetCodeSent": {
    en: "If this email is registered, you will receive a password reset code valid for 15 minutes.",
    zh: "若该邮箱已注册，你将收到找回密码验证码。验证码 15 分钟内有效。",
    "zh-tw": "若該電子郵件已註冊，你將收到重設密碼驗證碼，15 分鐘內有效。",
  },
  "auth.verifyCodeSent": {
    en: "Verification code sent. Please check your inbox.",
    zh: "验证码已发送，请查看邮箱。",
    "zh-tw": "驗證碼已寄出，請查看電子郵件信箱。",
  },
  "auth.invalidTotp": {
    en: "Please enter the 6-digit authenticator code.",
    zh: "请输入六位动态验证码。",
    "zh-tw": "請輸入 6 位數動態驗證碼。",
  },
  "auth.passwordMismatch": {
    en: "Passwords do not match.",
    zh: "两次输入的密码不一致。",
    "zh-tw": "兩次輸入的密碼不一致。",
  },
  "auth.passwordTooShort": {
    en: "Password must be at least 6 characters.",
    zh: "密码至少需要六位。",
    "zh-tw": "密碼至少需要 6 個字元。",
  },
  "auth.requestCodeFirst": {
    en: "Please request an email verification code first.",
    zh: "请先获取邮箱验证码。",
    "zh-tw": "請先取得電子郵件驗證碼。",
  },
  "auth.invalidEmailCode": {
    en: "Please enter the 6-digit email verification code.",
    zh: "请输入六位邮箱验证码。",
    "zh-tw": "請輸入 6 位數電子郵件驗證碼。",
  },
  "auth.passwordUpdated": {
    en: "Password updated. Please sign in with your new password.",
    zh: "密码已更新，请使用新密码登录。",
    "zh-tw": "密碼已更新，請使用新密碼登入。",
  },
  "auth.agreementRequired": {
    en: "Please read and agree to the account terms.",
    zh: "请阅读并同意账号使用协议。",
    "zh-tw": "請閱讀並同意帳號使用條款。",
  },
  "auth.registrationClosed": {
    en: "Registration is currently closed.",
    zh: "当前未开放注册。",
    "zh-tw": "目前未開放註冊。",
  },
  "auth.title.verify": {
    en: "Verify Identity",
    zh: "验证身份",
    "zh-tw": "驗證身分",
  },
  "auth.title.forgot": {
    en: "Reset Password",
    zh: "找回密码",
    "zh-tw": "重設密碼",
  },
  "auth.title.register": {
    en: "Create Account",
    zh: "创建账号",
    "zh-tw": "建立帳號",
  },
  "auth.title.login": {
    en: "Sign In to DoneBot",
    zh: "登录 DoneBot",
    "zh-tw": "登入 DoneBot",
  },
  "auth.sectionAria": {
    en: "DoneBot Account",
    zh: "DoneBot 账号",
    "zh-tw": "DoneBot 帳號",
  },
  "auth.brand.headline": {
    en: "Hand the work off.",
    zh: "把事交出去。",
    "zh-tw": "把事交出去。",
  },
  "auth.brand.tagline": {
    en: "You set the direction; Duobao and the team move the work forward.",
    zh: "你定方向，多宝和团队推进工作。",
    "zh-tw": "你定方向，多寶與團隊推進工作。",
  },
  "auth.settingsLoadFailed": {
    en: "Unable to load account settings. Check your network and try again.",
    zh: "暂时无法读取账号设置，请检查网络后重试。",
    "zh-tw": "暫時無法讀取帳號設定，請檢查網路後重試。",
  },
  "auth.reload": {
    en: "Reload",
    zh: "重新加载",
    "zh-tw": "重新載入",
  },
  "auth.connecting": {
    en: "Connecting to DoneBot…",
    zh: "正在连接 DoneBot…",
    "zh-tw": "正在連線至 DoneBot…",
  },
  "auth.tabsAria": {
    en: "Account actions",
    zh: "账号操作",
    "zh-tw": "帳號操作",
  },
  "auth.tab.login": {
    en: "Sign In",
    zh: "登录",
    "zh-tw": "登入",
  },
  "auth.tab.register": {
    en: "Sign Up",
    zh: "注册",
    "zh-tw": "註冊",
  },
  "auth.backToLogin": {
    en: "Back to Sign In",
    zh: "返回登录",
    "zh-tw": "返回登入",
  },
  "auth.desc.2fa": {
    en: "Enter the 6-digit code from your authenticator app.",
    zh: "输入身份验证器中的六位动态验证码。",
    "zh-tw": "輸入身分驗證器中的 6 位數動態驗證碼。",
  },
  "auth.desc.forgotSent": {
    en: "Enter the verification code from your email and set a new password.",
    zh: "输入邮件中的验证码，并设置新密码。",
    "zh-tw": "輸入電子郵件中的驗證碼，並設定新密碼。",
  },
  "auth.desc.forgot": {
    en: "Use your registered email to receive a verification code.",
    zh: "使用注册邮箱获取验证码。",
    "zh-tw": "使用註冊電子郵件取得驗證碼。",
  },
  "auth.desc.register": {
    en: "Create an account to start working with your Bot team.",
    zh: "创建账号，开始与你的 Bot 团队协作。",
    "zh-tw": "建立帳號，開始與你的 Bot 團隊協作。",
  },
  "auth.desc.login": {
    en: "Welcome back. Continue working with your team.",
    zh: "欢迎回来，继续与你的团队协作。",
    "zh-tw": "歡迎回來，繼續與你的團隊協作。",
  },
  "auth.recoveryDisabled": {
    en: "Password recovery is not enabled on this service. Please contact an administrator.",
    zh: "当前服务未开放密码找回，请联系管理员。",
    "zh-tw": "目前服務未開放密碼重設，請聯絡管理員。",
  },
  "auth.field.totp": {
    en: "Authenticator Code",
    zh: "动态验证码",
    "zh-tw": "動態驗證碼",
  },
  "auth.field.email": {
    en: "Email",
    zh: "邮箱",
    "zh-tw": "電子郵件",
  },
  "auth.field.emailCode": {
    en: "Email Verification Code",
    zh: "邮箱验证码",
    "zh-tw": "電子郵件驗證碼",
  },
  "auth.code.sending": {
    en: "Sending…",
    zh: "发送中…",
    "zh-tw": "寄送中…",
  },
  "auth.code.resendIn": {
    en: "Resend in {seconds}s",
    zh: "{seconds} 秒后重发",
    "zh-tw": "{seconds} 秒後重寄",
  },
  "auth.code.resend": {
    en: "Resend",
    zh: "重新发送",
    "zh-tw": "重新寄送",
  },
  "auth.code.send": {
    en: "Send Code",
    zh: "发送验证码",
    "zh-tw": "寄送驗證碼",
  },
  "auth.field.newPassword": {
    en: "New Password",
    zh: "新密码",
    "zh-tw": "新密碼",
  },
  "auth.field.password": {
    en: "Password",
    zh: "密码",
    "zh-tw": "密碼",
  },
  "auth.field.confirmNewPassword": {
    en: "Confirm New Password",
    zh: "确认新密码",
    "zh-tw": "確認新密碼",
  },
  "auth.field.confirmPassword": {
    en: "Confirm Password",
    zh: "确认密码",
    "zh-tw": "確認密碼",
  },
  "auth.field.invitation": {
    en: "Invitation Code",
    zh: "邀请码",
    "zh-tw": "邀請碼",
  },
  "auth.field.promoOptional": {
    en: "Promo Code (Optional)",
    zh: "优惠码（可选）",
    "zh-tw": "優惠碼（選填）",
  },
  "auth.field.promoAria": {
    en: "Promo Code",
    zh: "优惠码",
    "zh-tw": "優惠碼",
  },
  "auth.supportedEmails": {
    en: "Supported email domains: {domains}",
    zh: "支持的邮箱：{domains}",
    "zh-tw": "支援的電子郵件網域：{domains}",
  },
  "auth.listSeparator": {
    en: ", ",
    zh: "、",
    "zh-tw": "、",
  },
  "auth.agreementAccept": {
    en: "I have read and agree to the account terms",
    zh: "我已阅读并同意账号使用协议",
    "zh-tw": "我已閱讀並同意帳號使用條款",
  },
  "auth.agreementView": {
    en: "View terms",
    zh: "查看协议",
    "zh-tw": "檢視條款",
  },
  "auth.submit.sendEmailCode": {
    en: "Send Verification Email",
    zh: "发送邮件验证码",
    "zh-tw": "寄送郵件驗證碼",
  },
  "auth.submit.verifyAndLogin": {
    en: "Verify & Sign In",
    zh: "验证并登录",
    "zh-tw": "驗證並登入",
  },
  "auth.submit.saveNewPassword": {
    en: "Save New Password",
    zh: "保存新密码",
    "zh-tw": "儲存新密碼",
  },
  "auth.action.forgot": {
    en: "Forgot password?",
    zh: "忘记密码？",
    "zh-tw": "忘記密碼？",
  },
  "auth.action.register": {
    en: "Sign Up for DoneBot",
    zh: "注册 DoneBot",
    "zh-tw": "註冊 DoneBot",
  },
  "auth.action.hasAccount": {
    en: "Already have an account? Sign in",
    zh: "已有账号？返回登录",
    "zh-tw": "已有帳號？返回登入",
  },

  "chief.defaultName": {
    en: "Duobao",
    zh: "多宝",
    "zh-tw": "多寶",
  },
  "chief.nameHelp": {
    en: "Leave blank to use {name}.",
    zh: "不填写则使用「{name}」。",
    "zh-tw": "不填寫則使用「{name}」。",
  },

  "botLink.statusUnavailable": {
    en: "Collaboration status is temporarily unavailable. Please try again later.",
    zh: "协作状态暂时不可用，请稍后重试。",
    "zh-tw": "協作狀態暫時無法使用，請稍後重試。",
  },
  "botLink.updateFailed": {
    en: "Could not update collaboration settings. Please try again.",
    zh: "协作设置未完成，请重试。",
    "zh-tw": "協作設定未完成，請重試。",
  },
  "botLink.title": {
    en: "Local & Cloud Collaboration",
    zh: "本机与 Cloud 协作",
    "zh-tw": "本機與 Cloud 協作",
  },
  "botLink.connected": {
    en: "Collaboration Connected",
    zh: "协作已连接",
    "zh-tw": "協作已連線",
  },
  "botLink.waiting": {
    en: "Collaboration Enabled, Waiting to Connect",
    zh: "协作已开启，等待连接",
    "zh-tw": "協作已開啟，等待連線",
  },
  "botLink.description": {
    en: "Enabled by default once personal Cloud is active: Bots on both sides can delegate tasks to each other and pass task context and attachments. Local tasks require this computer to stay running; new tasks are rejected while offline. Personal history, memory, and folders are never synced automatically.",
    zh: "开通个人 Cloud 后默认开启：两处的 Bot 可相互委派任务，并传递任务所需的上下文和附件。本机任务需要这台电脑保持运行；离线时拒绝新任务。个人历史、记忆和目录不会自动同步。",
    "zh-tw": "開通個人 Cloud 後預設開啟：兩處的 Bot 可相互委派任務，並傳遞任務所需的上下文與附件。本機任務需要這台電腦保持執行；離線時會拒絕新任務。個人歷史、記憶與資料夾不會自動同步。",
  },
  "botLink.waitForCloud": {
    en: "Collaboration will turn on automatically once personal Cloud is running.",
    zh: "个人 Cloud 启动运行后将自动开启协作。",
    "zh-tw": "個人 Cloud 啟動執行後將自動開啟協作。",
  },

  "mobile.statusError": {
    en: "Unable to read phone connection status. Please try again later.",
    zh: "无法读取手机连接状态，请稍后重试。",
    "zh-tw": "無法讀取手機連線狀態，請稍後重試。",
  },
  "mobile.checking": {
    en: "Checking connection…",
    zh: "正在检查连接…",
    "zh-tw": "正在檢查連線…",
  },
  "mobile.signInFirst": {
    en: "Sign in to DoneBot first",
    zh: "请先登录 DoneBot 账号",
    "zh-tw": "請先登入 DoneBot 帳號",
  },
  "mobile.ready": {
    en: "Phone connection ready",
    zh: "手机连接已就绪",
    "zh-tw": "手機連線已就緒",
  },
  "mobile.unavailable": {
    en: "Phone connection service is not enabled",
    zh: "手机连接服务尚未启用",
    "zh-tw": "手機連線服務尚未啟用",
  },
  "mobile.signInAgain": {
    en: "Sign in to DoneBot again",
    zh: "请重新登录 DoneBot 账号",
    "zh-tw": "請重新登入 DoneBot 帳號",
  },
  "mobile.connecting": {
    en: "Connecting to phone service",
    zh: "正在连接手机服务",
    "zh-tw": "正在連線手機服務",
  },
  "mobile.title": {
    en: "Phone Connection",
    zh: "手机连接",
    "zh-tw": "手機連線",
  },
  "mobile.subtitle": {
    en: "Sign in with the same DoneBot account in the mobile app to find this computer automatically, without scanning a QR code.",
    zh: "在手机 App 登录同一个 DoneBot 账号，即可自动找到这台电脑，无需扫码配对。",
    "zh-tw": "在手機 App 登入同一個 DoneBot 帳號，即可自動找到這台電腦，無需掃碼配對。",
  },
  "mobile.keepRunning": {
    en: "Keep DoneBot running on this computer.",
    zh: "请保持这台电脑的 DoneBot 运行。",
    "zh-tw": "請保持這台電腦的 DoneBot 執行。",
  },
  "mobile.deployRequired": {
    en: "Account sign-in is available, while remote phone access requires an administrator to finish deploying the service.",
    zh: "账号登录已可用，远程连接服务需要管理员完成部署后才能使用。",
    "zh-tw": "帳號登入已可使用，遠端連線服務需要管理員完成部署後才能使用。",
  },
  "mobile.connectingHint": {
    en: "Keep this computer running with access to DoneBot services. Connection status updates automatically.",
    zh: "电脑需要保持运行并能够访问 DoneBot 服务。连接状态会自动更新。",
    "zh-tw": "電腦需要保持執行並能存取 DoneBot 服務。連線狀態會自動更新。",
  },
} as const satisfies Record<string, DoneBotMessage>;

export type SettingsAuthMessageKey = keyof typeof SETTINGS_AUTH_MESSAGES;
export const dtSettingsAuth = createDoneBotTranslator(SETTINGS_AUTH_MESSAGES);
