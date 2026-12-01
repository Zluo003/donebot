import { createDoneBotTranslator, type DoneBotMessage } from "@/donebot/i18n/core";

export const BOT_MARKET_CREATOR_MESSAGES = {
  "creator.withdrawPaid": {
    en: "Paid",
    zh: "已打款",
    "zh-tw": "已匯款",
  },
  "creator.withdrawRejected": {
    en: "Rejected (refunded)",
    zh: "已驳回（已退回）",
    "zh-tw": "已駁回（已退回）",
  },
  "creator.withdrawPending": {
    en: "Pending payout",
    zh: "待审核打款",
    "zh-tw": "待審核匯款",
  },
  "creator.mediaImg": {
    en: "Img {count}",
    zh: "图 {count}",
    "zh-tw": "圖 {count}",
  },
  "creator.mediaVid": {
    en: "Vid {count}",
    zh: "视 {count}",
    "zh-tw": "影 {count}",
  },
  "creator.mediaMus": {
    en: "Mus {count}",
    zh: "乐 {count}",
    "zh-tw": "樂 {count}",
  },
  "creator.errorLoad": {
    en: "Failed to load creator earnings.",
    zh: "加载创作者收益失败。",
    "zh-tw": "載入創作者收益失敗。",
  },
  "creator.errorMinTransfer": {
    en: "Minimum transfer to compute balance is ¥1.00.",
    zh: "单次转入算力余额不能少于 ¥1.00。",
    "zh-tw": "單次轉入算力餘額不可少於 ¥1.00。",
  },
  "creator.errorTransfer": {
    en: "Failed to transfer to compute balance.",
    zh: "转入算力余额失败。",
    "zh-tw": "轉入算力餘額失敗。",
  },
  "creator.transferSuccess": {
    en: "Transferred {amount}. Credited {credit} to your compute balance!",
    zh: "已成功转入 {amount}，实际到账算力余额 {credit}！",
    "zh-tw": "已成功轉入 {amount}，實際入帳算力餘額 {credit}！",
  },
  "creator.transferSuccessWithBonus": {
    en: "Transferred {amount} (including {bonus} bonus). Credited {credit} to your compute balance!",
    zh: "已成功转入 {amount}（含加成 {bonus}），实际到账算力余额 {credit}！",
    "zh-tw": "已成功轉入 {amount}（含加成 {bonus}），實際入帳算力餘額 {credit}！",
  },
  "creator.errorMinWithdraw": {
    en: "Withdrawal amount cannot be less than the minimum of {min}.",
    zh: "提现金额不能低于最低门槛 {min}。",
    "zh-tw": "提領金額不可低於最低門檻 {min}。",
  },
  "creator.errorAlipayFields": {
    en: "Please enter both your Alipay account and verified real name.",
    zh: "请填写完整的支付宝收款账号和实名姓名。",
    "zh-tw": "請填寫完整的支付寶收款帳號與實名姓名。",
  },
  "creator.errorWithdraw": {
    en: "Failed to submit withdrawal request.",
    zh: "提交提现申请失败。",
    "zh-tw": "送出提領申請失敗。",
  },
  "creator.withdrawSuccess": {
    en: "Submitted Alipay withdrawal request for {amount}. Funds will be sent to {account} once approved.",
    zh: "已提交 {amount} 支付宝提现申请，审核通过后将打款至 {account}。",
    "zh-tw": "已送出 {amount} 支付寶提領申請，審核通過後將匯款至 {account}。",
  },
  "creator.loading": {
    en: "Loading earnings account…",
    zh: "正在加载收益账户…",
    "zh-tw": "正在載入收益帳戶…",
  },
  "creator.availableTitle": {
    en: "Available earnings",
    zh: "可支配收益",
    "zh-tw": "可動用收益",
  },
  "creator.availableHint": {
    en: "Transfer to compute balance or withdraw",
    zh: "可转算力或申请提现",
    "zh-tw": "可轉算力或申請提領",
  },
  "creator.frozenTitle": {
    en: "Pending (frozen)",
    zh: "冻结中收益",
    "zh-tw": "凍結中收益",
  },
  "creator.frozenHint": {
    en: "Unlocks automatically {days} days after spend",
    zh: "消费满 {days} 天自动解冻",
    "zh-tw": "消費滿 {days} 天自動解凍",
  },
  "creator.totalEarnedTitle": {
    en: "Total earned",
    zh: "累计获得分润",
    "zh-tw": "累計獲得分潤",
  },
  "creator.totalEarnedHint": {
    en: "Based on settled gateway usage only",
    zh: "仅统计网关真实结算消费",
    "zh-tw": "僅統計閘道器實際結算消費",
  },
  "creator.settledTitle": {
    en: "Transferred / Withdrawn",
    zh: "已转算力 / 已提现",
    "zh-tw": "已轉算力 / 已提領",
  },
  "creator.pendingWithdrawCount": {
    en: "Pending withdrawals: {count}",
    zh: "待处理提现：{count} 笔",
    "zh-tw": "待處理提領：{count} 筆",
  },
  "creator.rebateRatesLabel": {
    en: "Current revenue share rates:",
    zh: "当前各品类分润比例：",
    "zh-tw": "目前各類別分潤比例：",
  },
  "creator.rebateLlm": {
    en: "LLM {rate}%",
    zh: "LLM {rate}%",
    "zh-tw": "LLM {rate}%",
  },
  "creator.rebateImage": {
    en: "Image {rate}%",
    zh: "图片 {rate}%",
    "zh-tw": "圖片 {rate}%",
  },
  "creator.rebateVideo": {
    en: "Video {rate}%",
    zh: "视频 {rate}%",
    "zh-tw": "影片 {rate}%",
  },
  "creator.rebateMusic": {
    en: "Music {rate}%",
    zh: "音乐 {rate}%",
    "zh-tw": "音樂 {rate}%",
  },
  "creator.cloudManagedNotice": {
    en: "You are currently in DoneBot Cloud and can view creator earnings anytime. To protect your funds, please switch back to \"This computer\" to transfer to compute balance or request an Alipay withdrawal.",
    zh: "当前位于云空间，可随时查看创作者收益与明细；为保障资金安全，转入算力余额与申请支付宝提现请切回「这台电脑」本机登录空间操作。",
    "zh-tw": "目前位於雲端空間，可隨時查看創作者收益與明細；為保障資金安全，轉入算力餘額與申請支付寶提領請切回「這台電腦」本機登入空間操作。",
  },
  "creator.transferTitle": {
    en: "Transfer to compute balance",
    zh: "转为算力余额",
    "zh-tw": "轉為算力餘額",
  },
  "creator.transferBonus": {
    en: "Bonus +{rate}%",
    zh: "额外赠送 +{rate}%",
    "zh-tw": "額外加贈 +{rate}%",
  },
  "creator.transferDesc": {
    en: "Instantly credited to your DoneBot compute account (min ¥1.00; leave blank to transfer all) for immediate model usage.",
    zh: "即时到账你的 DoneBot 算力账户（最低 ¥1.00，留空即全部转入），立即可用于调用模型。",
    "zh-tw": "即時入帳至你的 DoneBot 算力帳戶（最低 ¥1.00，留空即全部轉入），立即可用於呼叫模型。",
  },
  "creator.transferPlaceholder": {
    en: "Leave blank to transfer all (available {amount})",
    zh: "留空全部转入（可用 {amount}）",
    "zh-tw": "留空全部轉入（可用 {amount}）",
  },
  "creator.transferPreviewLabel": {
    en: "Estimated credit: ",
    zh: "预计到账算力余额：",
    "zh-tw": "預計入帳算力餘額：",
  },
  "creator.transferPreviewBreakdown": {
    en: " (principal {base} + bonus {bonus})",
    zh: "（本金 {base} + 加成 {bonus}）",
    "zh-tw": "（本金 {base} + 加成 {bonus}）",
  },
  "creator.transferBtnCloud": {
    en: "Transfer on This computer",
    zh: "请在本机空间操作转入",
    "zh-tw": "請在本機空間操作轉入",
  },
  "creator.transferBtn": {
    en: "Transfer to compute balance",
    zh: "立即转入算力余额",
    "zh-tw": "立即轉入算力餘額",
  },
  "creator.withdrawTitle": {
    en: "Withdraw via Alipay",
    zh: "申请支付宝提现",
    "zh-tw": "申請支付寶提領",
  },
  "creator.withdrawMinBadge": {
    en: "Min {min}",
    zh: "最低门槛 {min}",
    "zh-tw": "最低門檻 {min}",
  },
  "creator.alipayAccountPlaceholder": {
    en: "Alipay account (phone or email)",
    zh: "支付宝账号（手机号或邮箱）",
    "zh-tw": "支付寶帳號（手機號碼或電子郵件）",
  },
  "creator.alipayNamePlaceholder": {
    en: "Alipay verified real name",
    zh: "支付宝实名姓名",
    "zh-tw": "支付寶實名姓名",
  },
  "creator.withdrawAmountPlaceholder": {
    en: "Withdrawal amount (>= {min})",
    zh: "提现金额（>= {min}）",
    "zh-tw": "提領金額（>= {min}）",
  },
  "creator.withdrawBtnCloud": {
    en: "Withdraw on This computer",
    zh: "请在本机空间申请提现",
    "zh-tw": "請在本機空間申請提領",
  },
  "creator.withdrawBtnBelowMin": {
    en: "Available at {min} or more",
    zh: "满 {min} 可申请提现",
    "zh-tw": "滿 {min} 可申請提領",
  },
  "creator.withdrawBtn": {
    en: "Submit Alipay withdrawal",
    zh: "提交支付宝提现申请",
    "zh-tw": "送出支付寶提領申請",
  },
  "creator.subTabDaily": {
    en: "Daily Earnings Summary ({count})",
    zh: "每日收益汇总（{count}）",
    "zh-tw": "每日收益彙總（{count}）",
  },
  "creator.subTabWithdrawals": {
    en: "Withdrawal History ({count})",
    zh: "提现申请记录（{count}）",
    "zh-tw": "提領申請紀錄（{count}）",
  },
  "creator.dailyScheduleHint": {
    en: "Aggregated daily for the previous day (generated next day, not real-time)",
    zh: "每天汇总前一日数据（次日生成，不实时刷新）",
    "zh-tw": "每日彙總前一日資料（隔日產生，非即時更新）",
  },
  "creator.dailyEmpty": {
    en: "No daily earnings yet. Share your crafted bots or departments—once others install and use them via the gateway, a summary row will appear the next day.",
    zh: "暂无每日收益记录。分享你调教好的 Bot 或部门，其他用户安装并在网关消费后，次日将自动汇总生成一条记录！",
    "zh-tw": "目前尚無每日收益紀錄。分享你調校好的 Bot 或部門，其他使用者安裝並在閘道器消費後，隔日將自動彙總產生一筆紀錄！",
  },
  "creator.colDate": {
    en: "Date",
    zh: "日期",
    "zh-tw": "日期",
  },
  "creator.colInstalledCount": {
    en: "Active Installs",
    zh: "已安装数量",
    "zh-tw": "已安裝數量",
  },
  "creator.colLlmTokens": {
    en: "Daily LLM Tokens",
    zh: "当日消耗 Token（LLM）",
    "zh-tw": "當日消耗 Token（LLM）",
  },
  "creator.colMediaCount": {
    en: "Daily Media Generations",
    zh: "当日媒体生成",
    "zh-tw": "當日媒體生成",
  },
  "creator.colReward": {
    en: "Earnings",
    zh: "获得分润",
    "zh-tw": "獲得分潤",
  },
  "creator.mediaCountUnit": {
    en: "{count}",
    zh: "{count} 次",
    "zh-tw": "{count} 次",
  },
  "creator.parenWrap": {
    en: "({text})",
    zh: "（{text}）",
    "zh-tw": "（{text}）",
  },
  "creator.rewardFrozen": {
    en: "Frozen",
    zh: "冻结中",
    "zh-tw": "凍結中",
  },
  "creator.rewardUnlocked": {
    en: "Unlocked",
    zh: "已解冻",
    "zh-tw": "已解凍",
  },
  "creator.withdrawalsEmpty": {
    en: "No withdrawal requests yet.",
    zh: "暂无提现申请记录。",
    "zh-tw": "目前尚無提領申請紀錄。",
  },
  "creator.colRequestedAt": {
    en: "Requested At",
    zh: "申请时间",
    "zh-tw": "申請時間",
  },
  "creator.colWithdrawAmount": {
    en: "Amount",
    zh: "提现金额",
    "zh-tw": "提領金額",
  },
  "creator.colAlipay": {
    en: "Alipay Account",
    zh: "收款支付宝",
    "zh-tw": "收款支付寶",
  },
  "creator.colStatus": {
    en: "Status",
    zh: "状态",
    "zh-tw": "狀態",
  },
  "creator.colTradeNo": {
    en: "Payout Ref / Note",
    zh: "打款流水 / 备注",
    "zh-tw": "匯款序號 / 備註",
  },
  "creator.tradeNoLabel": {
    en: "Ref: {no}",
    zh: "流水号：{no}",
    "zh-tw": "交易序號：{no}",
  },
} as const satisfies Record<string, DoneBotMessage>;

export type BotMarketCreatorKey = keyof typeof BOT_MARKET_CREATOR_MESSAGES;
export const tBotMarketCreator = createDoneBotTranslator(BOT_MARKET_CREATOR_MESSAGES);
