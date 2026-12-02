import { useEffect, useRef, useState } from "react";
import {
  Cloud,
  Coins,
  HardDrive,
  Mic,
  Search,
  SlidersHorizontal,
  Sparkles,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { useStore, type AppSettingsSection } from "@/state/store";
import { skillsLibraryEnabled } from "@/lib/feature-flags";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/cn";
import { scrollWithin } from "@/lib/scroll-within";
import { glassPopupFrameStyle } from "@/lib/glass-popup";
import { useOwnerOrAdmin } from "@/lib/use-owner-or-admin";
import { AdminOnly } from "@/components/AdminOnly";
import { KeysPage } from "@/components/keys/KeysPage";
import { KEY_CATALOG, keyMatches, keySection, type KeyEntry } from "@/components/keys/key-catalog";
import { openKeySettings, useKeyFocus } from "@/components/keys/key-focus";
import { OpenAtLoginRow } from "@/components/OpenAtLoginRow";
import { DefaultBotSidebarRow } from "@/components/DefaultBotControls";
import { TalkShortcutRow, talkShortcutKeywords } from "@/components/TalkShortcutRow";
import { AttachmentStorageSettings } from "@/components/AttachmentStorageSettings";
import { AccessOverview } from "@/components/bot-access/AccessOverview";
import { BuiltInBrowserRow, ServerSitesRow } from "@/components/BrowserSettingsRows";
import { VaultSettings } from "@/components/VaultSettings";
import { PlaceLookRows } from "@/components/PlaceLookCard";
import { ChromeRailRow } from "@/components/ChromeRailToggle";
import { WindowFrameRow } from "@/components/WindowFrameRow";
import {
  Card,
  SettingsDisclosureRow,
  SettingsGroup,
  SettingsRows,
  SIMPLE_BUTTONS,
} from "@/components/SettingsPrimitives";
import { useIsTopLayer } from "@/components/Layer";
import { shortcutLabel } from "@/components/ShortcutHint";
import { UsageSection } from "@/components/UsageSection";
import { SkillsSection } from "@/components/SkillsSection";
import { LicenseExpiryBanner } from "@/components/LicenseExpiryBanner";
import { ThemeRow } from "@/components/ThemeRow";
import { ChatWidthRow, FontRow } from "@/components/AppearanceSelectRows";
import { RoomTurnTimeoutSettings } from "@/components/RoomTurnTimeoutSettings";
import { McpCallTimeoutSettings } from "@/components/McpCallTimeoutSettings";
import { AwayEmailsSetting } from "@/components/AwayEmailsSetting";
import { ThreadConcurrencySettings } from "@/components/ThreadConcurrencySettings";
import { ThreadCleanupSettings } from "@/components/ThreadCleanupSettings";
import { DefaultBotSettings } from "@/components/NewBotDialog";
import { WorkspaceBackupSettings } from "@/components/WorkspaceBackupSettings";
import { ImportSettings } from "@/components/ImportSettings";
import { NotificationRows } from "@/components/NotificationSettingsRows";
import { Select } from "@/components/Select";
import {
  ColorUserBubblesRow,
  FollowUpRow,
  LanguageRow,
  SendKeyRow,
  ToolCallsRow,
  UpdatesRow,
} from "@/components/AppSettingsRows";
import {
  LooksRow,
  ServerUpdatesRow,
  SimpleLooksPage,
  versionTitle,
} from "@/components/SettingsSimplePages";
import { DoneBotAccountCard } from "./Account";
import { DoneBotMediaSettingsPanel } from "./MediaSettings";
import { DoneBotCloudAccess } from "./CloudAccess";
import { DoneBotPayments } from "./Payments";
import { DoneBotModelPricing } from "./ModelPricing";
import { DoneBotDeviceName } from "./DeviceName";
import { DoneBotGlobalVoiceSettings } from "./GlobalVoiceSettings";
import { DesktopPetSettings } from "./pet/DesktopPetSettings";
import { TurnLimitsSettings } from "./TurnLimitsSettings";
import { BrowserProxySettings } from "./BrowserProxySettings";
import { dtSettings, type SettingsMessageKey } from "./i18n/settings";
import {
  UPSTREAM_SETTINGS,
  doneBotCloudServerVisible,
  doneBotKeyAllowed,
  doneBotPurchaseVisible,
} from "./services";

type DoneBotSettingsGroupId = "account" | "ai" | "system";

interface DoneBotSettingsGroup {
  id: DoneBotSettingsGroupId;
  labelKey: SettingsMessageKey;
}

export type DoneBotSettingsPageId =
  | "accountBilling"
  | "purchase"
  | "cloudServer"
  | "botAccess"
  | "ai"
  | "voicePet"
  | "general"
  | "browserData";

export interface DoneBotSettingsPage {
  id: DoneBotSettingsPageId;
  group: DoneBotSettingsGroupId;
  labelKey: SettingsMessageKey;
  icon: typeof Wallet;
  sections: AppSettingsSection[];
  keywords: string[];
}

export const DONEBOT_SETTINGS_GROUPS: readonly DoneBotSettingsGroup[] = [
  { id: "account", labelKey: "settings.group.account" },
  { id: "ai", labelKey: "settings.group.ai" },
  { id: "system", labelKey: "settings.group.system" },
];

const PRICING_QUERY_TERMS = ["价格", "價格", "单价", "單價", "pricing", "price", "千字", "百万", "百萬"];

export const DONEBOT_SETTINGS_PAGES: readonly DoneBotSettingsPage[] = [
  {
    id: "accountBilling",
    group: "account",
    labelKey: "settings.page.accountBilling",
    icon: Wallet,
    sections: ["usage", "modelPricing", "cloudAccount"],
    keywords: [
      "账号", "帳號", "账户", "帳戶", "余额", "餘額", "人民币", "人民幣", "账单", "帳單", "消费", "消費", "用量", "算力", "并发", "併發",
      "价格", "價格", "单价", "單價", "模型价格", "模型價格", "模型与价格", "模型與價格", "千字", "百万", "百萬",
      "account", "billing", "usage", "balance", "pricing", "price", "rmb", "cny", "tokens", "cost",
    ],
  },
  {
    id: "purchase",
    group: "account",
    labelKey: "settings.page.purchase",
    icon: Coins,
    sections: ["purchase"],
    keywords: [
      "购买", "購買", "算力", "充值", "儲值", "支付", "支付宝", "支付寶", "微信", "订单", "訂單", "人民币", "人民幣",
      "purchase", "recharge", "payment", "credits", "alipay", "wechat",
    ],
  },
  {
    id: "cloudServer",
    group: "account",
    labelKey: "settings.page.cloudServer",
    icon: Cloud,
    sections: ["cloudServer"],
    keywords: [
      "云服务器", "雲端伺服器", "云主机", "雲端主機", "个人云", "個人雲", "续费", "續約", "自动续费", "自動續約", "本机协作", "本機協作",
      "cloud", "donebot cloud", "cloud server",
    ],
  },
  {
    id: "botAccess",
    group: "account",
    labelKey: "settings.page.botAccess",
    icon: Users,
    sections: ["botAccess"],
    keywords: ["权限", "權限", "共享", "成员", "成員", "团队", "團隊", "access", "permissions", "team"],
  },
  {
    id: "ai",
    group: "ai",
    labelKey: "settings.page.ai",
    icon: Sparkles,
    sections: ["engines", "decisionModel", "imageGeneration", "connections", "skills"],
    keywords: [
      "ai", "模型", "媒体", "媒體", "图片", "圖片", "视频", "影片", "首选", "首選", "备用", "備用", "seedream", "seedance", "magi", "muse",
      "默认", "預設", "推理", "步数", "步數", "工具调用", "工具呼叫", "上限", "熔断", "熔斷", "超时", "逾時", "并发", "併發", "技能",
      "连接", "連線", "密钥", "金鑰", "composio", "models", "effort", "limits", "timeout", "concurrency",
      "skills", "connections", "keys",
    ],
  },
  {
    id: "voicePet",
    group: "ai",
    labelKey: "settings.page.voicePet",
    icon: Mic,
    sections: ["voicePet"],
    keywords: [
      "语音", "語音", "桌宠", "桌寵", "桌面宠物", "桌面寵物", "多宝", "多寶", "唤醒", "喚醒", "唤醒词", "喚醒詞", "音色", "声音", "聲音", "播报", "播報", "朗读", "朗讀",
      "打断", "打斷", "快捷键", "快速鍵", "按住说话", "按住說話", "voice", "tts", "asr", "pet", "wake", "talk", "shortcut",
      ...talkShortcutKeywords(),
    ],
  },
  {
    id: "general",
    group: "system",
    labelKey: "settings.page.general",
    icon: SlidersHorizontal,
    sections: ["general", "appearance", "people", "activity"],
    keywords: [
      "通用", "一般", "外观", "外觀", "主题", "主題", "皮肤", "風格", "深色", "浅色", "淺色", "暗色", "字体", "字體", "字号", "字級", "宽度", "寬度", "对话宽度", "對話寬度",
      "气泡", "氣泡", "工具调用", "工具呼叫", "语言", "語言", "输入", "輸入", "回车", "发送", "傳送", "追问", "追問", "通知", "提示音", "设备名", "裝置名稱",
      "电脑名称", "電腦名稱", "开机", "開機", "自启", "自啟", "general", "appearance", "theme", "skin", "font", "chat width",
      "language", "send", "notifications", "startup", "open at login",
    ],
  },
  {
    id: "browserData",
    group: "system",
    labelKey: "settings.page.browserData",
    icon: HardDrive,
    sections: ["computer", "logins", "backups", "import", "updates"],
    keywords: [
      "浏览器", "瀏覽器", "内置浏览器", "內建瀏覽器", "代理", "vpn", "socks5", "http", "网络", "網路", "登录", "登入",
      "密码", "密碼", "保险库", "保險庫", "凭据", "憑證", "2fa", "totp",
      "备份", "備份", "恢复", "復原", "导入", "匯入", "迁移", "遷移", "cursor", "claude", "codex", "附件", "清理", "存储", "儲存",
      "更新", "版本", "检查更新", "檢查更新", "browser", "proxy", "vault", "passwords", "logins",
      "backups", "restore", "import", "attachments", "cleanup", "updates", "version",
    ],
  },
];

function pageMatches(page: DoneBotSettingsPage, query: string): boolean {
  if (!query) return true;
  return [dtSettings(page.labelKey), ...page.keywords].some((part) => part.toLowerCase().includes(query));
}

function queryTargetsPricing(query: string): boolean {
  return query !== "" && PRICING_QUERY_TERMS.some((term) => query.includes(term));
}

function openKeyResult(entry: KeyEntry) {
  return entry.uses ? openKeySettings(entry.uses, entry.id) : openKeySettings(entry.id);
}

export function DoneBotSettingsDialog() {
  const isTop = useIsTopLayer();
  const { state, dispatch } = useStore();
  const remoteActive = window.ogb?.remoteClient?.active === true;
  const ownerOrAdmin = useOwnerOrAdmin();
  const scope = {
    enabled: state.config?.donebot?.enabled,
    cloudHome: state.config?.cloudHome,
    team: Boolean(state.config?.team),
    remote: remoteActive,
    ownerOrAdmin,
  };
  const purchaseAvailable = doneBotPurchaseVisible(scope);
  const cloudServerAvailable = doneBotCloudServerVisible(scope);
  const teamBotAccessAvailable = Boolean(state.config?.team) && ownerOrAdmin === true && !remoteActive;
  const showAppKeys = !remoteActive && (UPSTREAM_SETTINGS.apiKeys || UPSTREAM_SETTINGS.appKeys);

  const availablePages = DONEBOT_SETTINGS_PAGES.filter((page) => {
    switch (page.id) {
      case "purchase": return purchaseAvailable;
      case "cloudServer": return cloudServerAvailable;
      case "botAccess": return teamBotAccessAvailable;
      case "ai":
      case "voicePet":
      case "browserData":
        return !remoteActive;
      default:
        return true;
    }
  });

  const rawRequested = state.appSettingsSection;
  const section: AppSettingsSection = (() => {
    if (
      (rawRequested === "purchase" && !purchaseAvailable)
      || (rawRequested === "cloudServer" && !cloudServerAvailable)
      || (rawRequested === "botAccess" && !teamBotAccessAvailable)
      || rawRequested === "teamCollaboration"
      || rawRequested === "companion"
      || rawRequested === "remote"
      || rawRequested === "desktopWorkspaces"
    ) {
      return remoteActive ? "general" : "usage";
    }
    if (remoteActive) {
      if (rawRequested === "modelPricing" || rawRequested === "usage" || rawRequested === "cloudAccount") {
        return "modelPricing";
      }
      return rawRequested === "appearance" ? "appearance" : "general";
    }
    return availablePages.some((page) => page.sections.includes(rawRequested)) ? rawRequested : "usage";
  })();

  const dialogRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [looksOpen, setLooksOpen] = useState(false);
  const [aiMoreOpen, setAiMoreOpen] = useState(false);
  const keyFocus = useKeyFocus();

  useEffect(() => window.ogb?.environments?.onOpenSettings?.(() => setQuery("")), []);
  useEffect(() => window.ogb?.onOpenAppSettings?.(() => setQuery("")), []);
  useEffect(() => { if (keyFocus) setAiMoreOpen(true); }, [keyFocus]);
  useEffect(() => { if (section !== "general" && section !== "appearance") setLooksOpen(false); }, [section]);

  const q = query.trim().toLowerCase();
  const visiblePages = availablePages.filter((page) => pageMatches(page, q));
  const currentPage = availablePages.find((page) => page.sections.includes(section)) ?? availablePages[0]!;
  const keyResults: KeyEntry[] = showAppKeys && q
    ? KEY_CATALOG.filter((entry) => doneBotKeyAllowed(entry, true) && keyMatches(entry, q)).slice(0, 8)
    : [];

  const targetSectionForPage = (page: DoneBotSettingsPage): AppSettingsSection => {
    if (page.id === "accountBilling") {
      return remoteActive || queryTargetsPricing(q) ? "modelPricing" : "usage";
    }
    return page.sections[0]!;
  };

  const nextVisibleSection = currentPage && visiblePages.includes(currentPage)
    ? undefined
    : visiblePages[0] ? targetSectionForPage(visiblePages[0]) : undefined;

  useEffect(() => {
    if (nextVisibleSection) {
      dispatch({ type: "toggleAppSettings", open: true, section: nextVisibleSection });
    }
  }, [dispatch, nextVisibleSection]);

  useEffect(() => {
    const scroller = scrollRef.current;
    if (!scroller) return;
    const block = scroller.querySelector<HTMLElement>(`[data-settings-block="${section}"]`);
    if (block && section !== currentPage.sections[0]) scrollWithin(scroller, block);
    else scroller.scrollTop = 0;
  }, [section, currentPage]);

  useEffect(() => {
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const dialog = dialogRef.current;
    const search = dialog?.querySelector<HTMLInputElement>("[data-settings-search]");
    dialog?.focus();

    const onKey = (event: KeyboardEvent) => {
      if (!isTop()) return;
      if (
        dialog && document.activeElement === dialog
        && event.key.length === 1 && !event.metaKey && !event.ctrlKey && !event.altKey
        && search?.checkVisibility()
      ) {
        event.preventDefault();
        search.focus();
        setQuery((current) => current + event.key);
        return;
      }
      if (event.defaultPrevented || (dialog && [...dialog.querySelectorAll<HTMLElement>('[role="dialog"], [role="alertdialog"]')]
        .some((child) => child.getClientRects().length))) return;
      if (event.key === "Escape") {
        event.preventDefault();
        dispatch({ type: "toggleAppSettings", open: false });
        return;
      }
      if (event.key !== "Tab" || !dialog) return;

      const focusable = Array.from(
        dialog.querySelectorAll<HTMLElement>(
          'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((element) => element.checkVisibility());
      if (focusable.length === 0) {
        event.preventDefault();
        dialog.focus();
        return;
      }
      const first = focusable[0]!;
      const last = focusable[focusable.length - 1]!;
      const active = document.activeElement;
      if (event.shiftKey && (active === first || !dialog.contains(active))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      previousFocus?.focus();
    };
  }, [dispatch, isTop]);

  const close = () => dispatch({ type: "toggleAppSettings", open: false });
  const goTo = (next: AppSettingsSection) => {
    setLooksOpen(false);
    dispatch({ type: "toggleAppSettings", open: true, section: next });
  };

  const billingTab: "usage" | "modelPricing" = remoteActive || section === "modelPricing" ? "modelPricing" : "usage";
  const advancedAiExpanded = q !== "" || section === "connections" || Boolean(keyFocus) || aiMoreOpen;

  const renderPage = () => {
    switch (currentPage.id) {
      case "accountBilling":
        return (
          <div className="flex flex-col gap-5" data-donebot-page="accountBilling">
            {!remoteActive && (
              <DoneBotAccountCard onPurchase={purchaseAvailable ? () => goTo("purchase") : undefined} />
            )}
            <div className="flex flex-col gap-4">
              {!remoteActive && (
                <div
                  role="tablist"
                  aria-label={dtSettings("settings.billing.viewAria")}
                  className="inline-flex w-fit items-center gap-1 rounded-xl bg-inset/80 p-1 ring-1 ring-inset ring-hairline/40"
                >
                  <button
                    type="button"
                    role="tab"
                    data-billing-tab="usage"
                    aria-selected={billingTab === "usage"}
                    onClick={() => goTo("usage")}
                    className={cn(
                      "cursor-pointer rounded-lg px-3.5 py-1.5 text-[13px] font-medium transition-colors",
                      billingTab === "usage"
                        ? "bg-card text-ink shadow-2xs ring-[0.5px] ring-hairline/60"
                        : "text-ink-secondary hover:text-ink",
                    )}
                  >
                    {dtSettings("settings.billing.tabUsage")}
                  </button>
                  <button
                    type="button"
                    role="tab"
                    data-billing-tab="modelPricing"
                    aria-selected={billingTab === "modelPricing"}
                    onClick={() => goTo("modelPricing")}
                    className={cn(
                      "cursor-pointer rounded-lg px-3.5 py-1.5 text-[13px] font-medium transition-colors",
                      billingTab === "modelPricing"
                        ? "bg-card text-ink shadow-2xs ring-[0.5px] ring-hairline/60"
                        : "text-ink-secondary hover:text-ink",
                    )}
                  >
                    {dtSettings("settings.billing.tabPricing")}
                  </button>
                </div>
              )}
              {billingTab === "modelPricing" ? (
                <section data-settings-block="modelPricing" className="scroll-mt-4">
                  <DoneBotModelPricing />
                </section>
              ) : (
                <section data-settings-block="usage" className="scroll-mt-4">
                  <AdminOnly note="settings.adminOnly.usage"><UsageSection /></AdminOnly>
                </section>
              )}
            </div>
          </div>
        );

      case "purchase":
        return purchaseAvailable ? <DoneBotPayments key={state.config?.donebot?.user?.id} /> : null;

      case "cloudServer":
        return cloudServerAvailable
          ? <DoneBotCloudAccess key={state.config?.donebot?.user?.id} heading={false} onPurchase={purchaseAvailable ? () => goTo("purchase") : undefined} />
          : null;

      case "botAccess":
        return teamBotAccessAvailable ? <AccessOverview /> : null;

      case "ai":
        return (
          <div className="flex flex-col gap-5" data-donebot-page="ai">
            {!state.config?.team && (
              <div data-settings-block="engines" className="scroll-mt-4">
                <AdminOnly><DoneBotMediaSettingsPanel key={state.config?.donebot?.user?.id} /></AdminOnly>
              </div>
            )}
            <SettingsGroup label={dtSettings("settings.ai.newBotDefaults")} block="new-bot-defaults">
              <AdminOnly>
                <SettingsRows>
                  <DefaultBotSettings simple />
                  <DefaultBotSidebarRow simple />
                </SettingsRows>
              </AdminOnly>
            </SettingsGroup>
            <SettingsGroup label={dtSettings("settings.ai.turnLimits")} block="turn-limits">
              <AdminOnly>
                <SettingsRows>
                  <TurnLimitsSettings simple />
                </SettingsRows>
              </AdminOnly>
            </SettingsGroup>
            <SettingsDisclosureRow
              id="donebot-ai-advanced"
              title={dtSettings("settings.ai.advanced")}
              block="connections"
              open={advancedAiExpanded}
              onToggle={() => setAiMoreOpen((current) => !current)}
            >
              <div className="flex flex-col gap-3">
                <ThreadConcurrencySettings />
                <Card title={t("settings.roomTurns.title")} subtitle={t("settings.roomTurns.subtitle")}>
                  <RoomTurnTimeoutSettings />
                </Card>
                <Card title={t("settings.mcpCalls.title")} subtitle={t("settings.mcpCalls.subtitle")}>
                  <McpCallTimeoutSettings />
                </Card>
                {skillsLibraryEnabled(state.config) && (
                  <div data-settings-block="skills" className="scroll-mt-4">
                    <SkillsSection />
                  </div>
                )}
                {showAppKeys && (
                  <div data-settings-block="connections" className="scroll-mt-4">
                    <AdminOnly><KeysPage /></AdminOnly>
                  </div>
                )}
              </div>
            </SettingsDisclosureRow>
          </div>
        );

      case "voicePet":
        return (
          <div className="flex flex-col gap-5" data-donebot-page="voicePet">
            <DoneBotGlobalVoiceSettings />
            <DesktopPetSettings />
            <SettingsGroup label={dtSettings("settings.voice.shortcut")} block="voice-shortcut">
              <SettingsRows>
                <TalkShortcutRow />
              </SettingsRows>
            </SettingsGroup>
          </div>
        );

      case "general":
        if (looksOpen) {
          return (
            <SimpleLooksPage
              toolCalls={false}
              onBack={() => setLooksOpen(false)}
            />
          );
        }
        return (
          <div className="flex flex-col gap-5" data-donebot-page="general">
            <SettingsGroup label={dtSettings("settings.general.appearance")} block="appearance">
              <SettingsRows>
                <ThemeRow simple />
                <LooksRow onLooks={() => setLooksOpen(true)} />
                <PlaceLookRows />
                <ChromeRailRow />
                <WindowFrameRow />
                <FontRow />
                <ChatWidthRow />
                <ColorUserBubblesRow simple />
                {!remoteActive && <ToolCallsRow />}
              </SettingsRows>
            </SettingsGroup>
            <SettingsGroup label={t("settings.simple.group.typing")}>
              <SettingsRows>
                <LanguageRow simple />
                <SendKeyRow simple />
                <FollowUpRow simple />
              </SettingsRows>
            </SettingsGroup>
            <SettingsGroup label={t("notifications.title")}>
              <SettingsRows>
                <NotificationRows simple />
              </SettingsRows>
            </SettingsGroup>
            {!remoteActive && (
              <SettingsGroup label={dtSettings("settings.general.startup")} block="general">
                <SettingsRows>
                  <DoneBotDeviceName />
                  <AwayEmailsSetting row />
                  <OpenAtLoginRow simple />
                </SettingsRows>
              </SettingsGroup>
            )}
          </div>
        );

      case "browserData":
        return (
          <div className="flex flex-col gap-5" data-donebot-page="browserData">
            <SettingsGroup label={dtSettings("settings.browser.network")} block="computer">
              <SettingsRows>
                <BuiltInBrowserRow />
                <ServerSitesRow />
                <BrowserProxySettings simple />
              </SettingsRows>
            </SettingsGroup>
            <div data-settings-block="logins" className="scroll-mt-4">
              <VaultSettings hideExternalConnections />
            </div>
            <SettingsGroup label={dtSettings("settings.browser.backupStorage")} block="backups">
              <div className="flex flex-col gap-4">
                <AdminOnly><WorkspaceBackupSettings /></AdminOnly>
                <AdminOnly>
                  <div data-settings-block="import" className="scroll-mt-4">
                    <ImportSettings />
                  </div>
                </AdminOnly>
                <SettingsRows>
                  <AttachmentStorageSettings />
                </SettingsRows>
                <ThreadCleanupSettings />
              </div>
            </SettingsGroup>
            <SettingsGroup label={dtSettings("settings.browser.updates")} block="updates">
              <SettingsRows>
                {window.ogb?.updater ? <UpdatesRow title={versionTitle()} /> : <ServerUpdatesRow />}
              </SettingsRows>
            </SettingsGroup>
          </div>
        );
    }
  };

  return (
    <div
      className="glass-popup-frame"
      data-settings-sheet
      data-settings-look="simple"
      data-donebot-settings="1"
      style={glassPopupFrameStyle()}
      onMouseDown={(event) => event.target === event.currentTarget && close()}
    >
      <div aria-hidden="true" className="glass-scrim pointer-events-none absolute inset-0" />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="app-settings-title"
        tabIndex={-1}
        style={{ outline: "none" }}
        className="glass-surface glass-popup animate-pop-in relative flex overflow-hidden rounded-2xl text-ink"
      >
        <span id="app-settings-title" className="sr-only">{t("settings.title")}</span>
        <nav aria-label={t("settings.title")} className="glass-rail hidden min-h-0 w-[208px] shrink-0 flex-col gap-1 overflow-y-auto px-3 py-4 sm:flex">
          <div className="mb-2 flex h-8 shrink-0 items-center gap-2 rounded-lg bg-ink/[0.05] px-[9px] text-[13px] focus-within:ring-2 focus-within:ring-focus/60">
            <Search size={15} aria-hidden="true" className="shrink-0 text-ink-secondary" />
            <input
              data-settings-search
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key !== "Escape") return;
                event.stopPropagation();
                if (query) setQuery("");
                else close();
              }}
              placeholder={t("settings.search")}
              aria-label={t("settings.searchAria")}
              className="w-full min-w-0 bg-transparent text-[13px] text-ink placeholder:text-ink-secondary focus:outline-none"
            />
          </div>
          {visiblePages.length === 0 && keyResults.length === 0 && (
            <div className="px-[9px] py-3 text-[13px] leading-[18px] text-ink-secondary">
              {t("settings.noMatch", { query: query.trim() })}
            </div>
          )}
          {DONEBOT_SETTINGS_GROUPS.map((group) => {
            const entries = visiblePages.filter((page) => page.group === group.id);
            if (entries.length === 0) return null;
            return (
              <div
                key={group.id}
                role="group"
                aria-labelledby={`donebot-settings-group-${group.id}`}
                data-donebot-group={group.id}
                className="flex flex-col gap-0.5 pb-2"
              >
                <div
                  id={`donebot-settings-group-${group.id}`}
                  className="px-[9px] pb-1 pt-1.5 text-[11.5px] font-medium leading-4 text-ink-tertiary"
                >
                  {dtSettings(group.labelKey)}
                </div>
                {entries.map((page) => {
                  const Icon = page.icon;
                  const current = page.id === currentPage.id;
                  return (
                    <button
                      key={page.id}
                      type="button"
                      data-settings-page={page.id}
                      onClick={() => goTo(targetSectionForPage(page))}
                      aria-current={current ? "page" : undefined}
                      className={cn(
                        "flex h-8 shrink-0 cursor-pointer items-center gap-[9px] rounded-lg px-[9px] text-left text-[13px] text-ink transition-colors motion-reduce:transition-none",
                        current ? "bg-ink/[0.08] font-medium" : "hover:bg-ink/[0.06]",
                      )}
                    >
                      <Icon size={15} aria-hidden="true" className="shrink-0" />
                      <span className="truncate">{dtSettings(page.labelKey)}</span>
                    </button>
                  );
                })}
              </div>
            );
          })}
          {keyResults.map((entry) => (
            <button
              key={entry.id}
              type="button"
              data-settings-key-result={entry.id}
              onClick={() => {
                setQuery("");
                setAiMoreOpen(true);
                dispatch(openKeyResult(entry));
              }}
              className="flex min-h-8 shrink-0 cursor-pointer items-center rounded-lg px-[9px] py-1.5 text-left text-[13px] leading-[18px] text-ink transition-colors hover:bg-ink/[0.06] motion-reduce:transition-none"
            >
              <span>{t(entry.labelKey)} <span className="text-ink-secondary">· {t(keySection(entry).titleKey)}</span></span>
            </button>
          ))}
        </nav>

        <div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
          <header className="flex shrink-0 items-center gap-3 py-3 pl-4 pr-14 sm:pb-1.5 sm:pl-12 sm:pt-8">
            <Select
              className="min-w-0 sm:hidden"
              aria-label={t("settings.title")}
              value={currentPage.id}
              onChange={(event) => {
                setQuery("");
                const found = availablePages.find((candidate) => candidate.id === event.target.value);
                if (found) goTo(targetSectionForPage(found));
              }}
            >
              {DONEBOT_SETTINGS_GROUPS.map((group) => {
                const entries = availablePages.filter((page) => page.group === group.id);
                return entries.length === 0 ? null : (
                  <optgroup key={group.id} label={dtSettings(group.labelKey)}>
                    {entries.map((page) => (
                      <option key={page.id} value={page.id}>{dtSettings(page.labelKey)}</option>
                    ))}
                  </optgroup>
                );
              })}
            </Select>
            <h2 className="hidden truncate text-[17px] font-medium leading-6 tracking-[-0.008em] text-ink sm:block">
              {looksOpen && currentPage.id === "general" ? t("settings.simple.page.looks") : dtSettings(currentPage.labelKey)}
            </h2>
          </header>
          <button
            type="button"
            onClick={close}
            aria-label={t("settings.close")}
            title={`${t("settings.close")} (${shortcutLabel("close-panel")})`}
            className="absolute right-5 top-[18px] flex size-8 cursor-pointer items-center justify-center rounded-full text-ink-secondary transition-colors hover:bg-ink/[0.06] hover:text-ink motion-reduce:transition-none"
          >
            <X size={16} aria-hidden="true" />
          </button>

          <div
            ref={scrollRef}
            data-settings-scroll
            className={cn(
              "settings-scroll flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-4 pb-10 pt-4 sm:px-8 sm:pb-12 sm:pt-[22px]",
              SIMPLE_BUTTONS,
              "[&_.uppercase]:normal-case [&_.uppercase]:tracking-normal",
            )}
          >
            <LicenseExpiryBanner config={state.config} />
            {renderPage()}
          </div>
        </div>
      </div>
    </div>
  );
}
