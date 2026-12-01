// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { setLocale } from "@/lib/i18n";
import type { AppSettingsSection, Bot } from "@/state/store";

const fixture = vi.hoisted(() => ({
  section: "usage" as AppSettingsSection,
  advancedMode: false,
  ownerOrAdmin: true as boolean | null,
  config: {} as Record<string, unknown>,
  bots: [] as Bot[],
  api: vi.fn(),
  dispatch: vi.fn(),
  spend: {
    available: true,
    days: 30,
    totalCost: 88.5,
    llmCost: 60.2,
    imageCost: 12.3,
    videoCost: 16.0,
    musicCost: 0,
    bots: [{ botId: "chief-1", botName: "多宝", botColor: "orange", totalCost: 60.2, llmCost: 60.2, imageCost: 0, videoCost: 0, musicCost: 0, eventCount: 4, lastUsedAt: "" }],
    raw: null,
  },
}));

vi.mock("@/lib/scroll-within", () => ({ scrollWithin: vi.fn(), scrollParent: () => null }));
vi.mock("@/lib/interface-mode", () => ({ useAdvancedMode: () => fixture.advancedMode, setAdvancedMode: vi.fn() }));
vi.mock("@/lib/use-owner-or-admin", () => ({ useOwnerOrAdmin: () => fixture.ownerOrAdmin }));
vi.mock("@/components/DesktopCapabilities", () => ({ useDesktopCapabilities: () => ({ capabilities: { host: { platform: "darwin" } } }) }));
vi.mock("@/components/SidebarProfileMenu", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/components/SidebarProfileMenu")>(),
  useServerUpdateItem: () => null,
}));
vi.mock("@/donebot/opc-api", () => ({
  opcApi: {
    getSpend: vi.fn(async () => structuredClone(fixture.spend)),
  },
}));
vi.mock("@/state/api", () => ({ api: fixture.api }));
vi.mock("@/state/store", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/state/store")>(),
  api: fixture.api,
  useStore: () => ({
    state: {
      appSettingsSection: fixture.section,
      instances: [],
      bots: fixture.bots,
      config: fixture.config,
    },
    dispatch: (action: { type: string; section?: AppSettingsSection }) => {
      fixture.dispatch(action);
      if (action.type === "toggleAppSettings" && action.section) fixture.section = action.section;
    },
    refreshInstances: vi.fn(),
  }),
}));

const { SettingsModal } = await import("@/components/SettingsModal");
const { DONEBOT_SETTINGS_PAGES } = await import("./DoneBotSettingsModal");
const { UsageSection: BotUsageCard } = await import("@/components/bot-settings/UsageSection");
const { GroupUsageChip } = await import("@/components/GroupUsageChip");
const { OpenAtLoginRow } = await import("@/components/OpenAtLoginRow");
const { usageSummary } = await import("@/lib/chat-usage-summary");
const { opcApi } = await import("@/donebot/opc-api");
const { doneBotSpendWindow } = await import("./spend-period");

let host: HTMLDivElement;
let root: Root;

beforeAll(() => {
  HTMLElement.prototype.checkVisibility ??= () => true;
});

beforeEach(() => {
  vi.clearAllMocks();
  setLocale("zh");
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 200 })));
  fixture.section = "usage";
  fixture.advancedMode = false;
  fixture.ownerOrAdmin = true;
  fixture.bots = [{
    id: "chief-1",
    name: "多宝",
    color: "orange",
    modelSelection: { instanceId: "donebot", model: "gpt-6.1-sol" },
    threadId: "t-1",
    tasks: [{ threadId: "t-1", title: "对话", createdAt: 1, usage: { input: 10_000, output: 2_000, cachedInput: 4_000, costUsd: 1.25, turns: 2 } }],
  } as unknown as Bot];
  fixture.config = {
    donebot: { enabled: true, authenticated: true, persistent: true, user: { id: "u-1", email: "boss@example.invalid" } },
    profile: { name: "Boss", email: "boss@example.invalid" },
    features: { browser: true },
    browserEngine: { kind: "bundled", installable: true },
    composio: { mode: "self" },
    rooms: { turnTimeoutMinutes: 5 },
    mcp: { callTimeoutMinutes: 5 },
    tts: { model: "qwen-tts-flash", asrAvailable: true, everyReply: false },
  };
  fixture.api.mockImplementation(async (path: string) => {
    if (path === "/api/donebot/account") return { balance_cents: 9736, concurrency: 30 };
    if (path === "/api/donebot/collab/profile") return { nickname: "Boss", email: "boss@example.invalid", avatar_url: "" };
    if (path === "/api/donebot/catalog") {
      return {
        gateway_contract_version: 4,
        catalog_scope_id: "scope-1",
        catalog_version: "v1",
        defaults: { text: "gpt-6.1-sol" },
        models: [{
          id: "gpt-6.1-sol",
          display_name: "GPT 6.1",
          media_types: ["text"],
          interfaces: ["openai.responses"],
          platforms: ["openai"],
          pricing: { currency: "CNY", unit: "million_tokens", input_per_million: 2, output_per_million: 8 },
        }],
      };
    }
    if (path === "/api/donebot/payments") {
      return {
        account_id: "u-1",
        email: "boss@example.invalid",
        balance: 97.36,
        enabled: true,
        multiplier: 1,
        bonus_mode: "bonus",
        bonus_tiers: [],
        notice: "",
        methods: [{ id: "alipay", name: "支付宝", currency: "CNY", available: true, min: 1, max: 1000, remaining: null, fee_rate: 0 }],
        orders: [],
      };
    }
    if (path === "/api/donebot/cloud") {
      return {
        account_id: "u-1",
        email: "boss@example.invalid",
        balance_cents: 9736,
        plan: { enabled: true, monthly_price: "29.900000", retention_days: 7 },
        instance: null,
        operations: [],
        connection_available: true,
      };
    }
    if (path === "/api/donebot/media-settings") {
      return {
        accountId: "u-1",
        preferences: { image: { primary: "seedream-5-5", fallback: "" }, video: { primary: "seedance-2-5", fallback: "" } },
        models: [
          { id: "seedream-5-5", name: "Seedream 5.5", kind: "image" },
          { id: "seedance-2-5", name: "Seedance 2.5", kind: "video" },
        ],
      };
    }
    if (path === "/api/donebot/turn-limits") return { maxSteps: 60, maxToolCalls: 120 };
    if (path === "/api/donebot/browser-proxy") return { mode: "system", url: "", bypass: "", detectedSystemProxy: "http://127.0.0.1:7890" };
    if (path.startsWith("/api/donebot/voice/capabilities")) {
      return {
        tts: { model: "qwen-tts-flash", models: [{ id: "qwen-tts-flash", displayName: "Qwen TTS Flash", voices: [], defaultVoice: "" }] },
        asr: { available: true, model: "qwen-asr-flash" },
      };
    }
    if (path.startsWith("/api/usage/traces")) {
      return {
        from: "2026-12-01T00:00:00.000Z",
        to: "2026-12-01T23:59:59.000Z",
        totals: { durationMs: 4200, costUsd: 1.25, input: 10_000, output: 2_000, cachedInput: 4_000, tokens: 12_000, steps: 3, tools: 1, errors: 0 },
        roots: [{
          id: "run-1",
          title: "测试任务",
          source: "chat",
          startedAt: Date.now() - 5000,
          endedAt: Date.now(),
          durationMs: 4200,
          timed: true,
          running: false,
          costUsd: 1.25,
          errors: 0,
          bots: [{ id: "chief-1", name: "多宝" }],
        }],
      };
    }
    if (path.startsWith("/api/usage")) {
      return {
        groupBy: "bot",
        groups: [{ key: "bot:chief-1", label: "多宝", turns: 2, input: 10_000, output: 2_000, cachedInput: 4_000, costUsd: 1.25 }],
        budget: null,
      };
    }
    if (path === "/api/vault") return { logins: [], secrets: [], onePassword: { connected: false }, bitwarden: { status: "unauthenticated" } };
    return {};
  });
  Object.assign(window, {
    ogb: {
      updater: { check: vi.fn(), install: vi.fn(), onState: vi.fn() },
      desktopPet: {
        state: vi.fn(async () => ({
          available: true,
          enabled: true,
          replyMode: "tts",
          voiceMode: true,
          wakeWord: "多宝",
          autoAnnounceReports: true,
          hideInFullscreen: true,
        })),
        set: vi.fn(async () => ({})),
        onState: vi.fn(() => () => {}),
      },
    },
  });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  delete window.ogb;
  vi.unstubAllGlobals();
  setLocale("en");
});

const mount = async () => { await act(async () => root.render(createElement(SettingsModal))); };
const modal = () => document.querySelector<HTMLElement>("[data-settings-sheet]")!;
const navPages = () => [...document.querySelectorAll<HTMLButtonElement>("[data-settings-page]")].map((el) => el.dataset.settingsPage);
const navGroups = () => [...document.querySelectorAll<HTMLElement>("[data-donebot-group]")].map((el) => el.dataset.donebotGroup);
const typeSearch = async (value: string) => {
  const input = document.querySelector<HTMLInputElement>("[data-settings-search]")!;
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
  await act(async () => { input.dispatchEvent(new Event("input", { bubbles: true })); });
};

describe("DoneBot unified settings modal and RMB billing", () => {
  it("renders 3 semantic groups and 7 distinct top-level pages with Buy Credits standalone and zero phone-pairing UI", async () => {
    fixture.advancedMode = true;
    await mount();

    expect(navGroups()).toEqual(["account", "ai", "system"]);
    expect(navPages()).toEqual(["accountBilling", "purchase", "cloudServer", "ai", "voicePet", "general", "browserData"]);
    const uniqueIcons = new Set(DONEBOT_SETTINGS_PAGES.map((p) => p.icon));
    expect(uniqueIcons.size).toBe(DONEBOT_SETTINGS_PAGES.length);

    expect(modal().textContent).toContain("可用余额（人民币）");
    expect(modal().textContent).toContain("¥97.36");
    expect(modal().textContent).not.toContain("可用余额（CNY）");
    expect(modal().textContent).toContain("账号总并发：30；文本、语音和媒体共用并发额度，满额时自动排队。");
    expect(modal().textContent).not.toContain("手机连接");
    expect(fixture.api.mock.calls.some(([path]) => path === "/api/donebot/mobile/status")).toBe(false);
  });

  it("displays real RMB spend on Usage without leaking upstream fake USD figures", async () => {
    await mount();
    expect(modal().textContent).toContain("真实算力消费（人民币）");
    expect(modal().textContent).toContain("¥88.50");
    expect(modal().textContent).toContain("¥60.20");
    expect(modal().textContent).not.toMatch(/US\$|\$\d/);
  });

  it("switches between Usage and Model Pricing tabs inside Account & Billing, and jumps to Buy Credits", async () => {
    await mount();
    const pricingTab = document.querySelector<HTMLButtonElement>('[data-billing-tab="modelPricing"]')!;
    await act(async () => pricingTab.click());
    await mount();
    expect(modal().textContent).toContain("2 元／百万 tokens");
    expect(modal().textContent).not.toContain("（CNY）");

    const purchaseBtn = document.querySelector<HTMLButtonElement>("[data-account-purchase]")!;
    await act(async () => purchaseBtn.click());
    await mount();
    expect(modal().textContent).toContain("¥50");
    expect(modal().textContent).toContain("¥100");
    expect(modal().textContent).toContain("¥97.36");
  });

  it("renders Cloud Server monthly price in RMB and provides Buy Credits shortcut", async () => {
    fixture.section = "cloudServer";
    await mount();
    expect(modal().textContent).toContain("月费（人民币）");
    expect(document.querySelector("[data-cloud-price]")?.textContent).toBe("¥29.90 / 月");
    expect(document.querySelector("[data-cloud-balance]")?.textContent).toBe("¥97.36");
    expect(document.querySelector("[data-cloud-purchase]")).not.toBeNull();
  });

  it("organizes AI, Voice & Pet, General & Appearance, and Browser & Data without phone pairing", async () => {
    fixture.section = "voicePet";
    await mount();
    expect(modal().textContent).toContain("全局语音引擎");
    expect(modal().textContent).toContain("桌面宠物");
    expect(modal().textContent).toContain("自定义唤醒词");

    fixture.section = "general";
    await mount();
    expect(modal().textContent).toContain("外观与排版");
    expect(modal().textContent).toContain("常规与启动");
    expect(modal().textContent).not.toContain("Bot 浏览器代理");
    expect(modal().textContent).not.toContain("Bot 单轮执行上限");

    fixture.section = "computer";
    await mount();
    expect(modal().textContent).toContain("内置浏览器与网络");
    expect(modal().textContent).toContain("Bot 浏览器代理");
    expect(modal().textContent).toContain("保险库");
    expect(modal().textContent).toContain("备份、导入与存储清理");
    expect(modal().textContent).toContain("版本与更新");
    expect(modal().textContent).not.toContain("手机连接");
    expect(modal().textContent).not.toContain("浏览器配置");
    expect(modal().textContent).not.toContain("AI 和应用密钥");
    expect(modal().textContent).not.toContain("Bitwarden");
    expect(modal().textContent).not.toContain("密码管理器");
    expect(modal().textContent).not.toContain("1Password");
    expect(modal().textContent).not.toContain("服务账户令牌");
    expect(document.querySelector("[data-vault-keys]")).toBeNull();
    expect(document.querySelector("[data-onepassword]")).toBeNull();
  });

  it("filters pages accurately by Chinese keywords via search", async () => {
    await mount();
    for (const [term, expectedPage] of [
      ["唤醒词", "voicePet"],
      ["代理", "browserData"],
      ["备份", "browserData"],
      ["字号", "general"],
      ["充值", "purchase"],
      ["价格", "accountBilling"],
      ["步数", "ai"],
    ] as const) {
      await typeSearch(term);
      expect(navPages(), term).toContain(expectedPage);
    }
  });

  it("uses RMB in bot usage card and suppresses fake USD in GroupUsageChip and chat usage summary", async () => {
    await act(async () => root.render(createElement("div", null,
      createElement(BotUsageCard, { bot: fixture.bots[0]! }),
      createElement(GroupUsageChip, {
        hideUsdCost: true,
        usage: {
          input: 1000,
          cachedInput: 400,
          output: 200,
          turns: 1,
          costUsd: 0.45,
        },
      }),
    )));
    expect(host.textContent).toContain("¥60.20");
    expect(host.textContent).toContain("人民币");
    expect(host.textContent).not.toMatch(/US\$|\$\d/);

    const summary = usageSummary(fixture.bots[0]!, []);
    expect(summary?.detail).not.toMatch(/US\$|\$\d/);
  });

  it("hides ACP automatic recovery and fallback model settings in AI & Models", async () => {
    fixture.section = "engines";
    await mount();
    const toggle = [...document.querySelectorAll<HTMLButtonElement>("button")]
      .find((btn) => btn.textContent?.includes("高级运行策略与应用连接"));
    expect(toggle).toBeDefined();
    await act(async () => toggle!.click());
    const advancedPanel = document.querySelector('[data-settings-disclosure="donebot-ai-advanced"]');
    expect(advancedPanel).not.toBeNull();
    expect(modal().textContent).not.toContain("自动恢复");
    expect(advancedPanel!.textContent).not.toContain("自动恢复");
    expect(advancedPanel!.textContent).not.toContain("使用备用模型");
  });

  it("computes exact local calendar spend windows on December 1", () => {
    const dec1 = new Date(2026, 11, 1, 10, 48, 0, 0);
    const dec1Start = new Date(2026, 11, 1, 0, 0, 0, 0).toISOString();
    const dec1End = new Date(2026, 11, 1, 23, 59, 59, 999).toISOString();

    const month = doneBotSpendWindow("month", dec1);
    expect(month).toEqual({ days: 1, start: dec1Start, end: dec1End });

    const lastMonth = doneBotSpendWindow("lastMonth", dec1);
    expect(lastMonth.start).toBe(new Date(2026, 10, 1, 0, 0, 0, 0).toISOString());
    expect(lastMonth.end).toBe(new Date(2026, 10, 30, 23, 59, 59, 999).toISOString());
    expect(lastMonth.cutoffDays).toBe(1);

    expect(doneBotSpendWindow("today", dec1)).toEqual({ days: 1, start: dec1Start, end: dec1End });
    expect(doneBotSpendWindow("week", dec1).days).toBe(7);
    expect(doneBotSpendWindow("days30", dec1).days).toBe(30);
  });

  it("updates GatewaySpendCard period subtitle and re-queries spend when period changes", async () => {
    const getSpend = vi.mocked(opcApi.getSpend);
    await mount();
    expect(modal().textContent).toContain("本月 · 网关实时结算");
    expect(getSpend).toHaveBeenCalledTimes(1);

    const periodSelect = document.querySelector<HTMLSelectElement>('select[aria-label="时段"]')
      ?? document.querySelector<HTMLSelectElement>("[data-testid='usage-page'] select")!;
    expect(periodSelect).not.toBeNull();

    const setSelect = async (value: string) => {
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!.set!.call(periodSelect, value);
      await act(async () => { periodSelect.dispatchEvent(new Event("change", { bubbles: true })); });
    };

    await setSelect("lastMonth");
    expect(modal().textContent).toContain("上个月 · 网关实时结算");
    expect(getSpend).toHaveBeenCalledTimes(2);
    expect(getSpend.mock.calls[1]?.[0]).toMatchObject({ cutoffDays: expect.any(Number) });

    await setSelect("today");
    expect(modal().textContent).toContain("今天 · 网关实时结算");
    expect(getSpend).toHaveBeenCalledTimes(3);
    expect(getSpend.mock.calls[2]?.[0]).toMatchObject({ days: 1 });
  });

  it("shows an error alert when OpenAtLogin fails to turn on instead of silently snapping back", async () => {
    const setMock = vi.fn(async () => ({ available: true, on: false }));
    Object.assign(window.ogb!, {
      openAtLogin: {
        state: vi.fn(async () => ({ available: true, on: false })),
        set: setMock,
      },
    });
    await act(async () => root.render(createElement(OpenAtLoginRow, { simple: true })));
    const toggle = host.querySelector<HTMLButtonElement>('button[role="switch"]')!;
    expect(toggle).not.toBeNull();

    await act(async () => toggle.click());
    expect(setMock).toHaveBeenCalledWith(true);
    const alert = host.querySelector('[role="alert"]');
    expect(alert).not.toBeNull();
    expect(alert?.textContent).toContain("应用程序");
  });

  it("localizes settings navigation, GatewaySpendCard, BotUsageCard, and search in English and Traditional Chinese", async () => {
    setLocale("en");
    await mount();
    expect(modal().textContent).toContain("Account & Billing");
    expect(modal().textContent).toContain("Buy Credits");
    expect(modal().textContent).toContain("Cloud Server");
    expect(modal().textContent).toContain("AI & Models");
    expect(modal().textContent).toContain("Real Compute Spend (RMB)");
    expect(modal().textContent).toContain("Real-time gateway billing");
    expect(modal().textContent).toContain("LLM Chat");
    await typeSearch("proxy");
    expect(navPages()).toContain("browserData");

    await act(async () => root.render(createElement(BotUsageCard, { bot: fixture.bots[0]! })));
    expect(host.textContent).toContain("Last 30 days real-time gateway billing (RMB)");

    setLocale("zh-tw");
    fixture.section = "usage";
    await mount();
    expect(modal().textContent).toContain("帳戶與資產");
    expect(modal().textContent).toContain("帳號與帳單");
    expect(modal().textContent).toContain("雲端伺服器");
    expect(modal().textContent).toContain("真實算力消費（人民幣）");
    expect(modal().textContent).toContain("閘道即時結算");
    expect(modal().textContent).toContain("影片生成");
    await typeSearch("雲端伺服器");
    expect(navPages()).toContain("cloudServer");

    await act(async () => root.render(createElement(BotUsageCard, { bot: fixture.bots[0]! })));
    expect(host.textContent).toContain("近 30 天閘道即時結算（人民幣）");
  });
});
