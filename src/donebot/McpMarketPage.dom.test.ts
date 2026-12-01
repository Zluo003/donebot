// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setLocale } from "@/lib/i18n";
import type {
  McpMarketCatalogItemSummary,
  McpMarketCategory,
  McpMarketInstalledInstance,
  McpMarketItemDetailResponse,
  McpMarketItemsResponse,
} from "../../shared/donebot-mcp-market";

const fixture = vi.hoisted(() => ({
  listCategories: vi.fn(),
  listItems: vi.fn(),
  getItem: vi.fn(),
  listInstalled: vi.fn(),
  install: vi.fn(),
  update: vi.fn(),
  test: vi.fn(),
  uninstall: vi.fn(),
  openExternalLink: vi.fn(),
  bots: [
    { id: "bot-shop", name: "女装运营专员", title: "店铺运营", color: "blue", hidden: false },
    { id: "bot-travel", name: "行程助手", title: "出行规划", color: "green", hidden: false },
  ],
}));

vi.mock("@/state/store", () => ({
  useStore: () => ({
    state: { bots: fixture.bots, config: { donebot: { enabled: true } } },
    dispatch: vi.fn(),
  }),
}));

vi.mock("@/components/DesktopCapabilities", () => ({
  useCaptionChrome: () => ({ dragProps: {} }),
}));

vi.mock("@/components/McpServersPanel", () => ({
  McpServersPanel: ({ embedded }: { embedded?: boolean }) =>
    createElement("div", { "data-mock-custom-mcp": String(Boolean(embedded)) }, "自定义 MCP 面板"),
}));

vi.mock("@/components/Avatar", () => ({
  BotAvatar: ({ bot }: { bot: { name: string } }) =>
    createElement("span", { "data-bot-avatar": bot.name }, bot.name.slice(0, 1)),
}));

vi.mock("@/lib/app-links", () => ({
  openExternalLink: fixture.openExternalLink,
}));

vi.mock("./mcp-market-api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./mcp-market-api")>();
  return {
    ...actual,
    mcpMarketApi: {
      listCategories: fixture.listCategories,
      listItems: fixture.listItems,
      getItem: fixture.getItem,
      listInstalled: fixture.listInstalled,
      install: fixture.install,
      update: fixture.update,
      test: fixture.test,
      uninstall: fixture.uninstall,
    },
  };
});

const { McpMarketPage } = await import("./McpMarketPage");

const CATEGORIES: McpMarketCategory[] = [
  { id: 1, slug: "travel", name: "出行与地图", description: "", sort_order: 1, enabled: true },
  { id: 2, slug: "office", name: "办公协同", description: "", sort_order: 2, enabled: true },
  { id: 3, slug: "ecommerce", name: "电商与ERP", description: "", sort_order: 3, enabled: true },
];

const CATALOG_ITEMS: McpMarketCatalogItemSummary[] = [
  {
    id: "id-amap",
    slug: "amap-maps",
    category_id: 1,
    category_slug: "travel",
    category_name: "出行与地图",
    name: "高德地图",
    tagline: "查路线、找周边、看天气，3 分钟免费接入官方地图能力",
    description: "接入高德官方 MCP 服务。",
    icon_key: "amap",
    source_type: "official",
    threshold_level: "L1_FREE",
    threshold_label: "个人 3 分钟免费拿 Key",
    runtime_type: "remote_http",
    version: "1.0.0",
    supports_multi_instance: false,
    requires_ip_whitelist: false,
    console_url: "https://console.amap.com/dev/key/app",
    tags: ["地图", "出行"],
    has_bundle: false,
    mode_count: 1,
    tool_count: 8,
    has_high_risk_tools: false,
    max_risk_level: "L0_READ",
    sort_order: 1,
    status: "published",
    install_count: 320,
    installedCount: 0,
    installedInstances: [],
    updateAvailable: false,
  },
  {
    id: "id-miaoshou",
    slug: "miaoshou-erp",
    category_id: 3,
    category_slug: "ecommerce",
    category_name: "电商与ERP",
    name: "妙手 ERP",
    tagline: "管理多店铺订单、库存、采购与发货，支持分店铺独立授权",
    description: "专为跨境与国内电商卖家打造的妙手 ERP 连接器。",
    icon_key: "miaoshou",
    source_type: "donebot",
    threshold_level: "L3_BUSINESS",
    threshold_label: "需妙手 ERP 商家账号",
    runtime_type: "managed_bundle",
    version: "1.2.0",
    supports_multi_instance: true,
    requires_ip_whitelist: true,
    ip_whitelist_hint: "请在妙手开放平台将当前出口 IP 加入白名单。",
    console_url: "https://erp.91miaoshou.com/open",
    tags: ["电商", "ERP"],
    has_bundle: true,
    mode_count: 1,
    tool_count: 6,
    has_high_risk_tools: true,
    high_risk_tool_count: 2,
    max_risk_level: "L2_FUNDS",
    sort_order: 3,
    status: "published",
    install_count: 95,
    installedCount: 1,
    installedInstances: [
      {
        serverName: "miaoshou-erp",
        alias: "女装总店",
        modeId: "default",
        installedVersion: "1.1.0",
        enabled: true,
        updateAvailable: true,
        health: "healthy",
        authorizedBotIds: ["bot-shop"],
      },
    ],
    updateAvailable: true,
  },
];

const INSTALLED_LIST: McpMarketInstalledInstance[] = [
  {
    serverName: "miaoshou-erp",
    slug: "miaoshou-erp",
    name: "妙手 ERP",
    alias: "女装总店",
    iconKey: "miaoshou",
    modeId: "default",
    modeLabel: "托管安全运行",
    runtimeType: "managed_bundle",
    installedVersion: "1.1.0",
    latestVersion: "1.2.0",
    updateAvailable: true,
    enabled: true,
    secretKeys: ["APP_SECRET"],
    publicFields: { APP_ID: "ms_app_001" },
    botScope: "selected",
    authorizedBotIds: ["bot-shop"],
    health: "healthy",
    supportsMultiInstance: true,
    requiresIpWhitelist: true,
    hasHighRiskTools: true,
    installedAt: 1700000000000,
    updatedAt: 1700000000000,
  },
];

const MIAOSHOU_DETAIL: McpMarketItemDetailResponse = {
  item: {
    ...CATALOG_ITEMS[1]!,
    setup_steps: [
      {
        step: 1,
        title: "登录妙手 ERP 开放平台",
        description: "进入开放平台创建自用应用并记录 App ID 与 App Secret。",
        link_url: "https://erp.91miaoshou.com/open",
        link_label: "打开妙手开放平台",
      },
    ],
    modes: [
      {
        id: "default",
        label: "官方 OpenAPI 签名模式",
        recommended: true,
        runtime_type: "managed_bundle",
        fields: [
          { key: "APP_ID", label: "App ID", required: true, secret: false },
          { key: "APP_SECRET", label: "App Secret", required: true, secret: true, input_type: "password" },
        ],
      },
    ],
    tools: [
      { name: "erp_list_orders", title: "查询店铺订单", description: "按状态与时间检索订单", risk_level: "L0_READ" },
      { name: "erp_update_stock", title: "调整商品库存", description: "批量更新 SKU 库存", risk_level: "L1_WRITE" },
      { name: "erp_create_purchase", title: "创建采购单", description: "向供应商发起采购下单", risk_level: "L2_FUNDS", risk_note: "会触发真实采购金额" },
    ],
  },
  installedInstances: INSTALLED_LIST,
  environmentHint: {
    runtimeMode: "cloud",
    outboundIp: "47.98.12.34",
    ipHint: "请将上方 DoneBot 专属云固定出口 IP 加入妙手白名单。",
  },
};

let host: HTMLDivElement;
let root: Root;

const flush = async () => {
  await act(async () => { await Promise.resolve(); });
  await act(async () => { await Promise.resolve(); });
};

const findButton = (text: string) =>
  Array.from(host.querySelectorAll<HTMLButtonElement>("button")).find((b) =>
    b.textContent?.includes(text),
  );

beforeEach(() => {
  setLocale("zh");
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  fixture.listCategories.mockReset().mockResolvedValue({ categories: CATEGORIES });
  fixture.listItems.mockReset().mockImplementation(async (params): Promise<McpMarketItemsResponse> => {
    let list = CATALOG_ITEMS;
    if (params?.category) list = list.filter((i) => i.category_slug === params.category);
    if (params?.threshold) list = list.filter((i) => i.threshold_level === params.threshold);
    if (params?.q) list = list.filter((i) => i.name.includes(params.q));
    return { items: list, total: list.length, page: 1, page_size: 12 };
  });
  fixture.listInstalled.mockReset().mockResolvedValue({ instances: INSTALLED_LIST });
  fixture.getItem.mockReset().mockResolvedValue(MIAOSHOU_DETAIL);
  fixture.update.mockReset().mockResolvedValue({
    ok: true,
    instance: { ...INSTALLED_LIST[0]!, installedVersion: "1.2.0", updateAvailable: false },
    probe: { ok: true, code: "ok", title: "连通正常", message: "热更新后探测成功", suggestions: [], toolCount: 6, probedAt: Date.now() },
  });
  fixture.test.mockReset().mockResolvedValue({
    ok: true,
    serverName: "miaoshou-erp",
    probe: { ok: true, code: "ok", title: "连通正常", message: "妙手 ERP 接口响应正常", suggestions: [], toolCount: 6, probedAt: Date.now() },
  });
  fixture.uninstall.mockReset().mockResolvedValue({
    ok: true,
    serverName: "miaoshou-erp",
    deletedSecretCount: 1,
  });
  fixture.openExternalLink.mockReset().mockResolvedValue(undefined);

  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
  setLocale("en");
});

describe("McpMarketPage", () => {
  it("renders catalog cards with vault banner, badges, and supports category & threshold filters", async () => {
    await act(async () => root.render(createElement(McpMarketPage)));
    await flush();

    expect(host.textContent).toContain("所有密钥加密存于本地 / 专属云保险箱");
    expect(host.querySelectorAll("[data-mcp-card]").length).toBe(2);
    expect(host.textContent).toContain("平台官方");
    expect(host.textContent).toContain("DoneBot 精选");
    expect(host.textContent).toContain("个人 3 分钟免费拿 Key");
    expect(host.textContent).toContain("含资金操作");
    expect(host.textContent).toContain("添加账号");

    await act(async () => findButton("电商与ERP")!.click());
    await flush();
    expect(fixture.listItems).toHaveBeenLastCalledWith(expect.objectContaining({ category: "ecommerce" }));
    expect(host.querySelectorAll("[data-mcp-card]").length).toBe(1);

    await act(async () => findButton("个人免费")!.click());
    await flush();
    expect(fixture.listItems).toHaveBeenLastCalledWith(expect.objectContaining({ threshold: "L1_FREE" }));
    expect(host.querySelectorAll("[data-mcp-card]").length).toBe(0);
  });

  it("opens detail modal with tool risks, setup steps, IP whitelist hint, and external console link", async () => {
    await act(async () => root.render(createElement(McpMarketPage)));
    await flush();

    const miaoshouCard = host.querySelector('[data-mcp-card="miaoshou-erp"]')!;
    const guideBtn = Array.from(miaoshouCard.querySelectorAll<HTMLButtonElement>("button")).find((b) =>
      b.textContent?.includes("查看教程"),
    )!;
    await act(async () => guideBtn.click());
    await flush();

    const modal = host.querySelector("[data-mcp-market-detail]")!;
    expect(modal).toBeTruthy();
    expect(modal.textContent).toContain("能力与工具清单");
    expect(modal.textContent).toContain("只读");
    expect(modal.textContent).toContain("写入");
    expect(modal.textContent).toContain("涉及资金");
    expect(modal.textContent).toContain("需要配置 IP 白名单");
    expect(modal.textContent).toContain("47.98.12.34");
    expect(modal.textContent).toContain("登录妙手 ERP 开放平台");

    const consoleBtn = Array.from(modal.querySelectorAll<HTMLButtonElement>("button")).find((b) =>
      b.textContent?.includes("前往官方控制台"),
    )!;
    await act(async () => consoleBtn.click());
    expect(fixture.openExternalLink).toHaveBeenCalledWith("https://erp.91miaoshou.com/open");
  });

  it("manages installed instances: hot-upgrade, probe test, uninstall with vault secret wipe, and custom MCP tab", async () => {
    await act(async () => root.render(createElement(McpMarketPage)));
    await flush();

    await act(async () => findButton("已连接")!.click());
    await flush();

    expect(host.textContent).toContain("妙手 ERP · 女装总店");
    expect(host.textContent).toContain("已连通");
    expect(host.textContent).toContain("女装运营专员");

    await act(async () => findButton("热更新至 v1.2.0")!.click());
    await flush();
    expect(fixture.update).toHaveBeenCalledWith("miaoshou-erp", { upgradeBundle: true, retest: true });

    await act(async () => findButton("测试连通")!.click());
    await flush();
    expect(fixture.test).toHaveBeenCalledWith("miaoshou-erp");
    expect(host.textContent).toContain("妙手 ERP 接口响应正常");

    await act(async () => findButton("卸载")!.click());
    await flush();
    const uninstallDialog = host.querySelector("[data-mcp-uninstall-dialog]")!;
    expect(uninstallDialog).toBeTruthy();
    const checkbox = uninstallDialog.querySelector<HTMLInputElement>('input[type="checkbox"]')!;
    expect(checkbox.checked).toBe(true);
    expect(uninstallDialog.textContent).toContain("同时从保险箱销毁密钥");

    const confirmBtn = Array.from(uninstallDialog.querySelectorAll<HTMLButtonElement>("button")).find((b) =>
      b.textContent?.includes("确认卸载"),
    )!;
    await act(async () => confirmBtn.click());
    await flush();
    expect(fixture.uninstall).toHaveBeenCalledWith("miaoshou-erp", true);

    await act(async () => findButton("自定义 MCP")!.click());
    await flush();
    expect(host.querySelector('[data-mock-custom-mcp="true"]')).toBeTruthy();
  });

  it("opens single-instance detail CTA in manage mode without triggering duplicate install", async () => {
    const amapInstalled: McpMarketInstalledInstance = {
      serverName: "amap-maps",
      slug: "amap-maps",
      name: "高德地图",
      modeId: "official-http",
      runtimeType: "remote_http",
      installedVersion: "1.0.0",
      updateAvailable: false,
      enabled: true,
      secretKeys: ["AMAP_KEY"],
      publicFields: {},
      botScope: "all",
      authorizedBotIds: [],
      health: "healthy",
      installedAt: 1,
      updatedAt: 1,
    };
    fixture.listItems.mockResolvedValue({
      items: [{ ...CATALOG_ITEMS[0]!, installedCount: 1 }],
      total: 1,
      page: 1,
      page_size: 12,
    });
    fixture.listInstalled.mockResolvedValue({ instances: [amapInstalled] });
    fixture.getItem.mockResolvedValue({
      item: {
        ...CATALOG_ITEMS[0]!,
        setup_steps: [],
        modes: [
          {
            id: "official-http",
            label: "高德官方远程 MCP",
            recommended: true,
            runtime_type: "remote_http",
            fields: [{ key: "AMAP_KEY", label: "高德 Web 服务 Key", required: true, secret: true, input_type: "password" }],
          },
        ],
        tools: [],
      },
      installedInstances: [amapInstalled],
    });

    await act(async () => root.render(createElement(McpMarketPage)));
    await flush();

    await act(async () => findButton("查看教程")!.click());
    await flush();

    const modal = host.querySelector("[data-mcp-market-detail]")!;
    const manageCta = Array.from(modal.querySelectorAll<HTMLButtonElement>("button")).find((b) =>
      b.textContent?.includes("管理凭据与授权"),
    )!;
    expect(manageCta).toBeTruthy();
    await act(async () => manageCta.click());
    await flush();

    const connectModal = host.querySelector("[data-mcp-connect-modal]")!;
    expect(connectModal).toBeTruthy();
    expect(connectModal.textContent).toContain("管理连接 · 高德地图");
    expect(connectModal.textContent).toContain("保险箱已保存（留空不改）");
  });

  it("bypasses 60s cache with refresh=true when clicking manual refresh on catalog and installed tabs", async () => {
    await act(async () => root.render(createElement(McpMarketPage)));
    await flush();

    const refreshBtn = host.querySelector<HTMLButtonElement>('button[aria-label="刷新 MCP 市场"]')!;
    expect(refreshBtn).toBeTruthy();
    await act(async () => refreshBtn.click());
    await flush();

    expect(fixture.listCategories).toHaveBeenLastCalledWith({ refresh: true });
    expect(fixture.listItems).toHaveBeenLastCalledWith(expect.objectContaining({ refresh: true }));
    expect(fixture.listInstalled).toHaveBeenLastCalledWith({ refresh: true });

    await act(async () => findButton("已连接")!.click());
    await flush();
    fixture.listInstalled.mockClear();

    await act(async () => refreshBtn.click());
    await flush();
    expect(fixture.listInstalled).toHaveBeenLastCalledWith({ refresh: true });
  });

  it("renders MCP Market page, detail modal, and installed tab in English", async () => {
    setLocale("en");
    await act(async () => root.render(createElement(McpMarketPage)));
    await flush();

    expect(host.textContent).toContain("MCP Market");
    expect(host.textContent).toContain("Security guarantee: ");
    expect(host.textContent).toContain("All keys are encrypted in the local or DoneBot Cloud vault");
    expect(host.textContent).toContain("All tiers");
    expect(host.textContent).toContain("Free personal");
    expect(host.textContent).toContain("Official");
    expect(host.textContent).toContain("DoneBot Curated");
    expect(host.textContent).toContain("Financial");
    expect(host.textContent).toContain("Add account");
    expect(host.querySelector('button[aria-label="Refresh MCP Market"]')).toBeTruthy();

    const miaoshouCard = host.querySelector('[data-mcp-card="miaoshou-erp"]')!;
    const guideBtn = Array.from(miaoshouCard.querySelectorAll<HTMLButtonElement>("button")).find((b) =>
      b.textContent?.includes("Setup guide"),
    )!;
    await act(async () => guideBtn.click());
    await flush();

    const modal = host.querySelector("[data-mcp-market-detail]")!;
    expect(modal.textContent).toContain("Capabilities & Tools (3)");
    expect(modal.textContent).toContain("Read-only");
    expect(modal.textContent).toContain("Write");
    expect(modal.textContent).toContain("Financial");
    expect(modal.textContent).toContain("Step-by-Step Key Setup Guide");
    expect(modal.textContent).toContain("IP allowlist required");
    expect(modal.textContent).toContain("Current runtime: DoneBot Cloud");
    expect(modal.textContent).toContain("Open official console");

    const closeBtn = modal.querySelector<HTMLButtonElement>('button[aria-label="Close"]')!;
    await act(async () => closeBtn.click());
    await flush();

    await act(async () => findButton("Connected")!.click());
    await flush();

    expect(host.textContent).toContain("Update to v1.2.0");
    expect(host.textContent).toContain("Credentials & Bot Access");
    expect(host.textContent).toContain("Authorized Bots:");

    await act(async () => findButton("Uninstall")!.click());
    await flush();
    const uninstallDialog = host.querySelector("[data-mcp-uninstall-dialog]")!;
    expect(uninstallDialog.textContent).toContain("Also delete secrets from vault");
  });

  it("renders MCP Market page, detail modal, and installed tab in Traditional Chinese (Taiwan)", async () => {
    setLocale("zh-tw");
    await act(async () => root.render(createElement(McpMarketPage)));
    await flush();

    expect(host.textContent).toContain("MCP 市場");
    expect(host.textContent).toContain("連線市場");
    expect(host.textContent).toContain("已連線");
    expect(host.textContent).toContain("自訂 MCP");
    expect(host.textContent).toContain("所有金鑰均加密儲存於本機或專屬雲保險箱");
    expect(host.textContent).toContain("全部門檻");
    expect(host.textContent).toContain("個人免費");
    expect(host.textContent).toContain("DoneBot 精選");
    expect(host.textContent).toContain("新增帳號");
    expect(host.querySelector('button[aria-label="重新整理 MCP 市場"]')).toBeTruthy();

    const miaoshouCard = host.querySelector('[data-mcp-card="miaoshou-erp"]')!;
    const guideBtn = Array.from(miaoshouCard.querySelectorAll<HTMLButtonElement>("button")).find((b) =>
      b.textContent?.includes("查看教學"),
    )!;
    await act(async () => guideBtn.click());
    await flush();

    const modal = host.querySelector("[data-mcp-market-detail]")!;
    expect(modal.textContent).toContain("能力與工具清單（3）");
    expect(modal.textContent).toContain("唯讀");
    expect(modal.textContent).toContain("寫入");
    expect(modal.textContent).toContain("涉及資金");
    expect(modal.textContent).toContain("逐步取得金鑰指南");
    expect(modal.textContent).toContain("需要設定 IP 白名單");
    expect(modal.textContent).toContain("目前執行環境：DoneBot 專屬雲");
    expect(modal.textContent).toContain("前往官方主控台");

    const closeBtn = modal.querySelector<HTMLButtonElement>('button[aria-label="關閉"]')!;
    await act(async () => closeBtn.click());
    await flush();

    await act(async () => findButton("已連線")!.click());
    await flush();

    expect(host.textContent).toContain("熱更新至 v1.2.0");
    expect(host.textContent).toContain("測試連線");
    expect(host.textContent).toContain("管理憑證與機器人授權");
    expect(host.textContent).toContain("解除安裝");
    expect(host.textContent).toContain("已授權機器人：");
  });
});
