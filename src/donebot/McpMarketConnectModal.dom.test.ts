// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setLocale } from "@/lib/i18n";
import type {
  McpMarketInstalledInstance,
  McpMarketItemDetailResponse,
} from "../../shared/donebot-mcp-market";

const fixture = vi.hoisted(() => ({
  getItem: vi.fn(),
  install: vi.fn(),
  update: vi.fn(),
  startMijiaQr: vi.fn(),
  pollMijiaQrStatus: vi.fn(),
  exchangeQianchuanOAuth: vi.fn(),
  startMcpOAuth: vi.fn(),
  pollMcpOAuthStatus: vi.fn(),
  exchangeMcpOAuthManual: vi.fn(),
  detectLocalCreative: vi.fn(),
  startDreaminaLogin: vi.fn(),
  pollDreaminaLoginStatus: vi.fn(),
  installBlenderAddon: vi.fn(),
  openExternalLink: vi.fn(),
  bots: [
    { id: "bot-sales", name: "女装店长", title: "店铺运营", color: "orange", hidden: false },
    { id: "bot-ops", name: "办公助理", title: "飞书协同", color: "blue", hidden: false },
  ] as Array<{
    id: string;
    name: string;
    title: string;
    color: string;
    hidden: boolean;
    chiefOfStaff?: boolean;
    section?: string;
    defaultBot?: { person?: string };
  }>,
}));

vi.mock("@/state/store", () => ({
  useStore: () => ({
    state: { bots: fixture.bots },
    dispatch: vi.fn(),
  }),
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
      ...actual.mcpMarketApi,
      getItem: fixture.getItem,
      install: fixture.install,
      update: fixture.update,
      startMijiaQr: fixture.startMijiaQr,
      pollMijiaQrStatus: fixture.pollMijiaQrStatus,
      exchangeQianchuanOAuth: fixture.exchangeQianchuanOAuth,
      startMcpOAuth: fixture.startMcpOAuth,
      pollMcpOAuthStatus: fixture.pollMcpOAuthStatus,
      exchangeMcpOAuthManual: fixture.exchangeMcpOAuthManual,
      detectLocalCreative: fixture.detectLocalCreative,
      startDreaminaLogin: fixture.startDreaminaLogin,
      pollDreaminaLoginStatus: fixture.pollDreaminaLoginStatus,
      installBlenderAddon: fixture.installBlenderAddon,
    },
  };
});

const { McpMarketConnectModal } = await import("./McpMarketConnectModal");

const FEISHU_DETAIL: McpMarketItemDetailResponse = {
  item: {
    id: "id-feishu",
    slug: "feishu",
    category_id: 2,
    category_slug: "office",
    category_name: "办公协同",
    name: "飞书",
    tagline: "读写云文档、多维表格与发群消息",
    description: "飞书官方协同能力。",
    icon_key: "feishu",
    source_type: "donebot",
    threshold_level: "L2_OAUTH",
    threshold_label: "企业自建应用或远程链接",
    runtime_type: "dual",
    version: "1.0.0",
    supports_multi_instance: false,
    requires_ip_whitelist: false,
    console_url: "https://open.feishu.cn/app",
    tags: ["飞书"],
    has_bundle: true,
    mode_count: 2,
    tool_count: 7,
    has_high_risk_tools: true,
    max_risk_level: "L1_WRITE",
    sort_order: 2,
    status: "published",
    install_count: 150,
    setup_steps: [{ step: 1, title: "创建飞书应用", description: "前往飞书开放平台创建应用。" }],
    modes: [
      {
        id: "self-built",
        label: "企业自建应用（推荐长效）",
        description: "凭证长期有效，支持自动续期。",
        recommended: true,
        runtime_type: "managed_bundle",
        fields: [
          { key: "FEISHU_APP_ID", label: "App ID", required: true, secret: false, placeholder: "cli_xxx" },
          { key: "FEISHU_APP_SECRET", label: "App Secret", required: true, secret: true, input_type: "password" },
        ],
      },
      {
        id: "official-remote",
        label: "官方远程链接（免建应用）",
        description: "粘贴飞书专属 MCP URL 即可。",
        runtime_type: "remote_http",
        fields: [
          { key: "FEISHU_MCP_URL", label: "专属 MCP 链接", required: true, secret: true, input_type: "url" },
        ],
      },
    ],
    tools: [
      { name: "feishu_list_chats", title: "获取群列表", description: "列出机器人所在群", risk_level: "L0_READ" },
      { name: "feishu_send_message", title: "发送消息", description: "向群发送通知", risk_level: "L1_WRITE" },
    ],
  },
  installedInstances: [],
};

const MIAOSHOU_DETAIL: McpMarketItemDetailResponse = {
  item: {
    id: "id-miaoshou",
    slug: "miaoshou-erp",
    category_id: 3,
    category_slug: "ecommerce",
    category_name: "电商与ERP",
    name: "妙手 ERP",
    tagline: "多店铺订单、库存与采购协同",
    description: "",
    icon_key: "miaoshou",
    source_type: "donebot",
    threshold_level: "L3_BUSINESS",
    threshold_label: "需商家账号",
    runtime_type: "managed_bundle",
    version: "1.2.0",
    supports_multi_instance: true,
    requires_ip_whitelist: true,
    ip_whitelist_hint: "请在妙手开放平台配置白名单。",
    tags: ["电商"],
    has_bundle: true,
    mode_count: 1,
    tool_count: 3,
    has_high_risk_tools: true,
    max_risk_level: "L2_FUNDS",
    sort_order: 3,
    status: "published",
    install_count: 66,
    setup_steps: [],
    modes: [
      {
        id: "default",
        label: "OpenAPI 签名模式",
        recommended: true,
        runtime_type: "managed_bundle",
        fields: [
          { key: "APP_ID", label: "App ID", required: true, secret: false },
          { key: "APP_SECRET", label: "App Secret", required: true, secret: true, input_type: "password" },
        ],
      },
    ],
    tools: [
      { name: "erp_create_purchase", title: "创建采购单", description: "创建供应商采购单", risk_level: "L2_FUNDS" },
    ],
  },
  installedInstances: [],
  environmentHint: {
    runtimeMode: "cloud",
    outboundIp: "47.98.12.34",
    ipHint: "请添加此出口 IP。",
  },
};

let host: HTMLDivElement;
let root: Root;

const flush = async () => {
  await act(async () => { await Promise.resolve(); });
  await act(async () => { await Promise.resolve(); });
};

function setInputValue(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  setter.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

const findButton = (text: string) =>
  Array.from(host.querySelectorAll<HTMLButtonElement>("button")).find((b) =>
    b.textContent?.includes(text),
  );

beforeEach(() => {
  setLocale("zh");
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  fixture.getItem.mockReset();
  fixture.install.mockReset();
  fixture.update.mockReset();
  fixture.startMijiaQr.mockReset();
  fixture.pollMijiaQrStatus.mockReset();
  fixture.exchangeQianchuanOAuth.mockReset();
  fixture.openExternalLink.mockReset();
  fixture.bots = [
    { id: "bot-sales", name: "女装店长", title: "店铺运营", color: "orange", hidden: false },
    { id: "bot-ops", name: "办公助理", title: "飞书协同", color: "blue", hidden: false },
  ];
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

describe("McpMarketConnectModal", () => {
  it("switches dual modes, toggles password visibility, and validates required fields", async () => {
    await act(async () =>
      root.render(
        createElement(McpMarketConnectModal, {
          slug: "feishu",
          initialDetail: FEISHU_DETAIL,
          onClose: vi.fn(),
          onCompleted: vi.fn(),
          onGoInstalled: vi.fn(),
        }),
      ),
    );
    await flush();

    // Default recommended mode: self-built
    expect(host.querySelector('input[name="FEISHU_APP_ID"]')).toBeTruthy();
    const secretInput = host.querySelector<HTMLInputElement>('input[name="FEISHU_APP_SECRET"]')!;
    expect(secretInput.type).toBe("password");

    const toggleBtn = host.querySelector<HTMLButtonElement>('button[aria-label="显示App Secret"]')!;
    expect(toggleBtn.getAttribute("aria-pressed")).toBe("false");
    await act(async () => toggleBtn.click());
    expect(secretInput.type).toBe("text");
    expect(host.querySelector('button[aria-label="隐藏App Secret"]')?.getAttribute("aria-pressed")).toBe("true");

    // Submit empty should show validation errors and NOT call install
    await act(async () => {
      host.querySelector<HTMLFormElement>("#mcp-connect-step1-form")!.dispatchEvent(
        new Event("submit", { bubbles: true, cancelable: true }),
      );
    });
    await flush();
    expect(fixture.install).not.toHaveBeenCalled();
    expect(host.textContent).toContain("请填写「App ID」");

    // Switch to official-remote mode
    const remoteRadio = host.querySelector<HTMLInputElement>('input[type="radio"][value="official-remote"]')!;
    await act(async () => remoteRadio.click());
    await flush();
    expect(host.querySelector('input[name="FEISHU_MCP_URL"]')).toBeTruthy();
    expect(host.querySelector('input[name="FEISHU_APP_ID"]')).toBeNull();
  });

  it("runs 3-step wizard with probe failure recovery, multi-instance alias, L2_FUNDS gate, and completion", async () => {
    const onCompleted = vi.fn();
    const onGoInstalled = vi.fn();

    fixture.install
      .mockResolvedValueOnce({
        ok: false,
        rolledBack: true,
        probe: {
          ok: false,
          code: "ip_whitelist",
          title: "IP 未在白名单中",
          message: "妙手开放平台拒绝了当前出口 IP 的访问。",
          suggestions: ["登录妙手开放平台将出口 IP 加入白名单后重试"],
          probedAt: Date.now(),
        },
      })
      .mockResolvedValueOnce({
        ok: true,
        serverName: "miaoshou-erp-2",
        instance: {
          serverName: "miaoshou-erp-2",
          slug: "miaoshou-erp",
          name: "妙手 ERP",
          alias: "女装总店",
          modeId: "default",
          runtimeType: "managed_bundle",
          installedVersion: "1.2.0",
          updateAvailable: false,
          enabled: false,
          secretKeys: ["APP_SECRET"],
          publicFields: { APP_ID: "ms-100" },
          botScope: "selected",
          authorizedBotIds: [],
          health: "healthy",
          installedAt: Date.now(),
          updatedAt: Date.now(),
        },
        probe: {
          ok: true,
          code: "ok",
          title: "连通正常",
          message: "成功连接妙手 ERP 并获取到可用工具。",
          suggestions: [],
          toolCount: 3,
          tools: [{ name: "erp_create_purchase", description: "创建采购单" }],
          probedAt: Date.now(),
        },
      });

    fixture.update.mockResolvedValue({
      ok: true,
      instance: {
        serverName: "miaoshou-erp-2",
        slug: "miaoshou-erp",
        name: "妙手 ERP",
        alias: "女装总店",
        modeId: "default",
        runtimeType: "managed_bundle",
        installedVersion: "1.2.0",
        updateAvailable: false,
        enabled: true,
        secretKeys: ["APP_SECRET"],
        publicFields: { APP_ID: "ms-100" },
        botScope: "selected",
        authorizedBotIds: ["bot-sales"],
        health: "healthy",
        installedAt: Date.now(),
        updatedAt: Date.now(),
      },
    });

    await act(async () =>
      root.render(
        createElement(McpMarketConnectModal, {
          slug: "miaoshou-erp",
          initialDetail: MIAOSHOU_DETAIL,
          onClose: vi.fn(),
          onCompleted,
          onGoInstalled,
        }),
      ),
    );
    await flush();

    // Fill Step 1: alias + credentials
    await act(async () => {
      setInputValue(host.querySelector<HTMLInputElement>('input[name="alias"]')!, "女装总店");
      setInputValue(host.querySelector<HTMLInputElement>('input[name="APP_ID"]')!, "ms-100");
      setInputValue(host.querySelector<HTMLInputElement>('input[name="APP_SECRET"]')!, "sec-xyz");
    });
    await act(async () => {
      host.querySelector<HTMLFormElement>("#mcp-connect-step1-form")!.dispatchEvent(
        new Event("submit", { bubbles: true, cancelable: true }),
      );
    });
    await flush();

    // Step 2: shows IP whitelist diagnostic & troubleshooting advice
    expect(fixture.install).toHaveBeenCalledWith({
      slug: "miaoshou-erp",
      modeId: "default",
      alias: "女装总店",
      fields: { APP_ID: "ms-100", APP_SECRET: "sec-xyz" },
      botIds: [],
      rollbackOnFail: true,
      enableOnSuccess: false,
    });
    expect(host.textContent).toContain("IP 未在白名单中");
    expect(host.textContent).toContain("47.98.12.34");

    // Go back to Step 1 and verify entered inputs are preserved
    await act(async () => findButton("返回修改凭据")!.click());
    await flush();
    expect(host.querySelector<HTMLInputElement>('input[name="alias"]')!.value).toBe("女装总店");
    expect(host.querySelector<HTMLInputElement>('input[name="APP_ID"]')!.value).toBe("ms-100");

    // Re-submit -> Step 2 passes
    await act(async () => {
      host.querySelector<HTMLFormElement>("#mcp-connect-step1-form")!.dispatchEvent(
        new Event("submit", { bubbles: true, cancelable: true }),
      );
    });
    await flush();
    expect(host.textContent).toContain("连通正常");
    expect(host.textContent).toContain("已发现 3 个工具");

    // Advance to Step 3: Bot authorization
    await act(async () => findButton("下一步：授权 Bot")!.click());
    await flush();
    expect(host.querySelector("[data-multi-instance-hint]")).toBeTruthy();
    expect(host.querySelector("[data-high-risk-notice]")).toBeTruthy();

    // Finish button disabled before L2_FUNDS confirmation
    const finishBtn = findButton("完成授权并启用")!;
    expect(finishBtn.disabled).toBe(true);

    // Select specific Bot + check L2_FUNDS confirmation
    const checkboxes = Array.from(host.querySelectorAll<HTMLInputElement>('input[type="checkbox"]'));
    await act(async () => checkboxes[0]!.click()); // 女装店长
    await act(async () => checkboxes[checkboxes.length - 1]!.click()); // L2_FUNDS ack
    await flush();
    expect(finishBtn.disabled).toBe(false);

    await act(async () => {
      host.querySelector<HTMLFormElement>("#mcp-connect-step3-form")!.dispatchEvent(
        new Event("submit", { bubbles: true, cancelable: true }),
      );
    });
    await flush();

    expect(fixture.update).toHaveBeenCalledWith("miaoshou-erp-2", {
      alias: "女装总店",
      botIds: ["bot-sales"],
      enabled: true,
      retest: false,
      acknowledgeHighRisk: true,
    });
    expect(onCompleted).toHaveBeenCalledOnce();
    expect(host.textContent).toContain("妙手 ERP · 女装总店 已连接并启用");

    await act(async () => findButton("去已连接查看")!.click());
    expect(onGoInstalled).toHaveBeenCalledOnce();
  });

  it("keeps existing vault secrets when updating an installed instance with blank secret inputs", async () => {
    const existing: McpMarketInstalledInstance = {
      serverName: "feishu",
      slug: "feishu",
      name: "飞书",
      modeId: "self-built",
      runtimeType: "managed_bundle",
      installedVersion: "1.0.0",
      updateAvailable: false,
      enabled: true,
      secretKeys: ["FEISHU_APP_SECRET"],
      publicFields: { FEISHU_APP_ID: "cli_old" },
      botScope: "all",
      authorizedBotIds: [],
      health: "healthy",
      installedAt: 1,
      updatedAt: 1,
    };

    fixture.update.mockResolvedValue({
      ok: true,
      instance: { ...existing, publicFields: { FEISHU_APP_ID: "cli_new" } },
      probe: { ok: true, code: "ok", title: "连通正常", message: "校验通过", suggestions: [], toolCount: 7, probedAt: Date.now() },
    });

    await act(async () =>
      root.render(
        createElement(McpMarketConnectModal, {
          slug: "feishu",
          initialDetail: FEISHU_DETAIL,
          editingInstance: existing,
          onClose: vi.fn(),
          onCompleted: vi.fn(),
          onGoInstalled: vi.fn(),
        }),
      ),
    );
    await flush();

    expect(host.textContent).toContain("保险箱已保存（留空不改）");
    expect(host.querySelector<HTMLInputElement>('input[name="FEISHU_APP_ID"]')!.value).toBe("cli_old");

    await act(async () => {
      setInputValue(host.querySelector<HTMLInputElement>('input[name="FEISHU_APP_ID"]')!, "cli_new");
    });
    await act(async () => {
      host.querySelector<HTMLFormElement>("#mcp-connect-step1-form")!.dispatchEvent(
        new Event("submit", { bubbles: true, cancelable: true }),
      );
    });
    await flush();

    expect(fixture.update).toHaveBeenCalledWith("feishu", {
      alias: undefined,
      modeId: "self-built",
      fields: { FEISHU_APP_ID: "cli_new" },
      enabled: true,
      retest: true,
    });
  });

  it("renders Mijia QR auth widget with lock write-ban notice and auto-fills tokenRef on scan confirmation", async () => {
    vi.useFakeTimers();
    try {
      const mijiaDetail: McpMarketItemDetailResponse = {
        item: {
          ...MIAOSHOU_DETAIL.item,
          id: "id-mijia",
          slug: "mijia-smart-home",
          category_slug: "life",
          category_name: "生活服务",
          name: "米家智能家居",
          icon_key: "mijia",
          threshold_level: "L2_OAUTH",
          max_risk_level: "L1_WRITE",
          has_high_risk_tools: false,
          modes: [
            {
              id: "mijia-qr-cloud",
              label: "米家 App 扫码直连",
              recommended: true,
              runtime_type: "managed_bundle",
              fields: [
                { key: "MIJIA_AUTH_JSON", label: "米家扫码授权凭据", required: true, secret: true, input_type: "password" },
                { key: "MIJIA_REGION", label: "米家服务器区域", required: false, secret: false, default: "cn" },
              ],
            },
          ],
          tools: [],
        },
        installedInstances: [],
      };

      fixture.startMijiaQr.mockResolvedValue({
        sessionId: "qr-sess-1",
        qrDataUrl: "data:image/png;base64,iVBORw0KGgo=",
        loginUrl: "https://account.xiaomi.com/login",
        expiresAt: Date.now() + 180_000,
      });
      fixture.pollMijiaQrStatus.mockResolvedValue({
        status: "confirmed",
        userIdMasked: "12****90",
        tokenRef: "dmcp_tok_mijia1234567890",
      });

      await act(async () =>
        root.render(
          createElement(McpMarketConnectModal, {
            slug: "mijia-smart-home",
            initialDetail: mijiaDetail,
            onClose: vi.fn(),
            onCompleted: vi.fn(),
            onGoInstalled: vi.fn(),
          }),
        ),
      );
      await flush();

      expect(host.textContent).toContain("禁止对智能门锁执行任何写入或开锁操作");
      await act(async () => findButton("生成米家登录二维码")!.click());
      await flush();

      expect(fixture.startMijiaQr).toHaveBeenCalledOnce();
      expect(host.querySelector('img[alt="米家 App 登录二维码"]')).toBeTruthy();

      await act(async () => {
        await vi.advanceTimersByTimeAsync(2100);
      });
      await flush();

      expect(fixture.pollMijiaQrStatus).toHaveBeenCalledWith("qr-sess-1");
      expect(host.textContent).toContain("12****90");
      expect(host.textContent).toContain("已通过授权助手自动填入");
      expect(host.querySelector<HTMLInputElement>('input[name="MIJIA_AUTH_JSON"]')!.value).toBe("dmcp_tok_mijia1234567890");
    } finally {
      vi.useRealTimers();
    }
  });

  it("renders Qianchuan OAuth exchange helper and lets user pick an authorized advertiser", async () => {
    const qcDetail: McpMarketItemDetailResponse = {
      item: {
        ...MIAOSHOU_DETAIL.item,
        id: "id-qc",
        slug: "qianchuan-ads",
        name: "巨量千川",
        icon_key: "qianchuan",
        modes: [
          {
            id: "self-built-oauth",
            label: "企业自研应用",
            recommended: true,
            runtime_type: "managed_bundle",
            fields: [
              { key: "QIANCHUAN_APP_ID", label: "App ID", required: true, secret: false },
              { key: "QIANCHUAN_APP_SECRET", label: "App Secret", required: true, secret: true, input_type: "password" },
              { key: "QIANCHUAN_TOKEN_BUNDLE", label: "OAuth 授权凭据", required: true, secret: true, input_type: "password" },
              { key: "QIANCHUAN_ADVERTISER_ID", label: "默认千川广告主 ID", required: false, secret: false },
            ],
          },
        ],
      },
      installedInstances: [],
    };

    fixture.exchangeQianchuanOAuth.mockResolvedValue({
      ok: true,
      tokenRef: "dmcp_tok_qc9876543210",
      advertisers: [
        { advertiser_id: "176001", advertiser_name: "女装旗舰店" },
        { advertiser_id: "176002", advertiser_name: "直播二店" },
      ],
      accessTokenExpiresInSeconds: 86400,
      refreshTokenExpiresInDays: 30,
    });

    await act(async () =>
      root.render(
        createElement(McpMarketConnectModal, {
          slug: "qianchuan-ads",
          initialDetail: qcDetail,
          onClose: vi.fn(),
          onCompleted: vi.fn(),
          onGoInstalled: vi.fn(),
        }),
      ),
    );
    await flush();

    await act(async () => {
      setInputValue(host.querySelector<HTMLInputElement>('input[name="QIANCHUAN_APP_ID"]')!, "180001");
      setInputValue(host.querySelector<HTMLInputElement>('input[name="QIANCHUAN_APP_SECRET"]')!, "sec_qc_999");
      const authInput = Array.from(host.querySelectorAll<HTMLInputElement>("input")).find((i) =>
        i.placeholder.includes("auth_code"),
      )!;
      setInputValue(authInput, "https://donebot.cn/oauth/callback?auth_code=abc777");
    });

    await act(async () => findButton("一键换取 Token")!.click());
    await flush();

    expect(fixture.exchangeQianchuanOAuth).toHaveBeenCalledWith({
      appId: "180001",
      appSecret: "sec_qc_999",
      authCodeOrUrl: "https://donebot.cn/oauth/callback?auth_code=abc777",
    });
    expect(host.querySelector<HTMLInputElement>('input[name="QIANCHUAN_TOKEN_BUNDLE"]')!.value).toBe("dmcp_tok_qc9876543210");

    await act(async () => findButton("直播二店")!.click());
    expect(host.querySelector<HTMLInputElement>('input[name="QIANCHUAN_ADVERTISER_ID"]')!.value).toBe("176002");
  });

  it("renders LibTV OAuth 2.1 browser authorization widget and auto-fills tokenRef upon confirmation", async () => {
    vi.useFakeTimers();
    try {
      const libtvDetail: McpMarketItemDetailResponse = {
        item: {
          ...MIAOSHOU_DETAIL.item,
          id: "id-libtv",
          slug: "libtv-studio",
          name: "LibTV 无限画布",
          icon_key: "libtv",
          modes: [
            {
              id: "oauth-pkce",
              label: "官方 OAuth 2.1 一键浏览器授权（推荐）",
              recommended: true,
              runtime_type: "managed_bundle",
              fields: [
                { key: "LIBTV_OAUTH_BUNDLE", label: "LibTV OAuth 授权凭据", required: true, secret: true, input_type: "password" },
                { key: "LIBTV_MCP_URL", label: "LibTV 官方 MCP 地址", required: false, secret: false, default: "https://mcp.liblib.tv/mcp" },
              ],
            },
            {
              id: "access-key",
              label: "Access Key 令牌模式",
              runtime_type: "managed_bundle",
              fields: [
                { key: "LIBTV_ACCESS_KEY", label: "LibTV Access Key", required: true, secret: true, input_type: "password" },
              ],
            },
          ],
        },
        installedInstances: [],
      };

      fixture.startMcpOAuth.mockResolvedValue({
        sessionId: "oauth-libtv-1",
        authUrl: "https://mcp.liblib.tv/authorize?client_id=abc",
        redirectUri: "http://127.0.0.1:45678/oauth/callback",
        mcpUrl: "https://mcp.liblib.tv/mcp",
        expiresAt: Date.now() + 300_000,
      });
      fixture.pollMcpOAuthStatus.mockResolvedValue({
        status: "confirmed",
        tokenRef: "dmcp_tok_libtv_99887766",
        hasRefreshToken: true,
      });

      await act(async () =>
        root.render(
          createElement(McpMarketConnectModal, {
            slug: "libtv-studio",
            initialDetail: libtvDetail,
            onClose: vi.fn(),
            onCompleted: vi.fn(),
            onGoInstalled: vi.fn(),
          }),
        ),
      );
      await flush();

      expect(host.textContent).toContain("LibTV 官方 OAuth 2.1 一键浏览器授权");
      await act(async () => findButton("一键浏览器授权 LibTV")!.click());
      await flush();

      expect(fixture.startMcpOAuth).toHaveBeenCalledWith({
        slug: "libtv-studio",
        mcpUrl: "https://mcp.liblib.tv/mcp",
      });
      expect(fixture.openExternalLink).toHaveBeenCalledWith("https://mcp.liblib.tv/authorize?client_id=abc");

      await act(async () => {
        await vi.advanceTimersByTimeAsync(1600);
      });
      await flush();

      expect(host.querySelector<HTMLInputElement>('input[name="LIBTV_OAUTH_BUNDLE"]')!.value).toBe("dmcp_tok_libtv_99887766");
      expect(host.textContent).toContain("自动续签");
    } finally {
      vi.useRealTimers();
    }
  });

  it("renders Blender 1-click addon installer and DaVinci Resolve unsafe script security banner", async () => {
    fixture.detectLocalCreative.mockResolvedValueOnce({
      slug: "blender-3d",
      platform: "darwin",
      available: true,
      portOpen: false,
      addonInstalled: false,
      detectedVersions: ["5.2"],
      summary: "已检测到本机 Blender 5.2，可一键安装插件",
    }).mockResolvedValueOnce({
      slug: "blender-3d",
      platform: "darwin",
      available: true,
      portOpen: false,
      addonInstalled: true,
      detectedVersions: ["5.2"],
      summary: "已检测到本机 Blender 5.2（已装 DoneBot Blender MCP 插件）",
    });
    fixture.installBlenderAddon.mockResolvedValue({
      ok: true,
      installedPaths: ["/Users/demo/Library/Application Support/Blender/5.2/scripts/addons/donebot_blender_mcp_addon.py"],
      detectedVersions: ["5.2"],
      addonFilename: "donebot_blender_mcp_addon.py",
      note: "已将插件写入 Blender 5.2 插件目录。",
    });

    const blenderDetail: McpMarketItemDetailResponse = {
      item: {
        ...MIAOSHOU_DETAIL.item,
        id: "id-blender",
        slug: "blender-3d",
        name: "Blender 3D",
        icon_key: "blender",
        modes: [
          {
            id: "local-socket",
            label: "本机 Blender 插件直连",
            recommended: true,
            runtime_type: "managed_bundle",
            fields: [
              { key: "BLENDER_HOST", label: "Blender 监听地址", required: false, secret: false, default: "127.0.0.1" },
              { key: "BLENDER_PORT", label: "Blender 监听端口", required: false, secret: false, default: "9876" },
            ],
          },
        ],
      },
      installedInstances: [],
    };

    await act(async () =>
      root.render(
        createElement(McpMarketConnectModal, {
          slug: "blender-3d",
          initialDetail: blenderDetail,
          onClose: vi.fn(),
          onCompleted: vi.fn(),
          onGoInstalled: vi.fn(),
        }),
      ),
    );
    await flush();

    expect(host.textContent).toContain("已检测到本机 Blender 5.2");
    await act(async () => findButton("一键安装 DoneBot 插件")!.click());
    await flush();

    expect(fixture.installBlenderAddon).toHaveBeenCalledOnce();
    expect(host.textContent).toContain("donebot_blender_mcp_addon.py 已就绪");
  });

  it("renders DaVinci Resolve unsafe script security banner and local binary detection", async () => {
    fixture.detectLocalCreative.mockResolvedValueOnce({
      slug: "davinci-resolve",
      platform: "darwin",
      available: true,
      path: "/Applications/DaVinci Resolve/DaVinci Resolve.app/Contents/Applications/ResolveMCP",
      summary: "已检测到 DaVinci Resolve Studio 21.1+ 官方原生 ResolveMCP",
    });

    const davinciDetail: McpMarketItemDetailResponse = {
      item: {
        ...MIAOSHOU_DETAIL.item,
        id: "id-davinci",
        slug: "davinci-resolve",
        name: "达芬奇 DaVinci Resolve 21+",
        icon_key: "davinci",
        modes: [
          {
            id: "official-resolve-mcp",
            label: "达芬奇 Studio 21.1+ 官方原生 ResolveMCP",
            recommended: true,
            runtime_type: "managed_bundle",
            fields: [
              { key: "RESOLVE_MCP_PATH", label: "ResolveMCP 路径", required: false, secret: false },
              { key: "RESOLVE_ALLOW_UNSAFE_SCRIPT", label: "是否允许高危系统脚本", required: false, secret: false, default: "false" },
            ],
          },
        ],
      },
      installedInstances: [],
    };

    await act(async () =>
      root.render(
        createElement(McpMarketConnectModal, {
          slug: "davinci-resolve",
          initialDetail: davinciDetail,
          onClose: vi.fn(),
          onCompleted: vi.fn(),
          onGoInstalled: vi.fn(),
        }),
      ),
    );
    await flush();

    expect(host.textContent).toContain("run_script_unsafe");
    expect(host.textContent).toContain("已检测到 DaVinci Resolve Studio 21.1+ 官方原生 ResolveMCP");
  });

  it("excludes the System Coordinator by default on Step 3 and submits only specialist bot IDs", async () => {
    fixture.bots = [
      { id: "bot-sys", name: "多宝", title: "总协调", color: "chrome", hidden: false, chiefOfStaff: true, defaultBot: {} },
      { id: "bot-sales", name: "女装店长", title: "店铺运营", color: "orange", hidden: false },
      { id: "bot-ops", name: "办公助理", title: "飞书协同", color: "blue", hidden: false, section: "办公部", chiefOfStaff: true },
    ];
    fixture.install.mockResolvedValueOnce({
      ok: true,
      serverName: "feishu",
      instance: {
        serverName: "feishu",
        slug: "feishu",
        name: "飞书",
        modeId: "self-built",
        runtimeType: "managed_bundle",
        installedVersion: "1.0.0",
        updateAvailable: false,
        enabled: false,
        secretKeys: ["FEISHU_APP_SECRET"],
        publicFields: { FEISHU_APP_ID: "cli_123" },
        botScope: "selected",
        authorizedBotIds: [],
        health: "healthy",
        installedAt: Date.now(),
        updatedAt: Date.now(),
      },
      probe: { ok: true, code: "ok", title: "连通正常", message: "ok", suggestions: [], toolCount: 2, probedAt: Date.now() },
    });
    fixture.update.mockResolvedValueOnce({
      ok: true,
      instance: {
        serverName: "feishu",
        slug: "feishu",
        name: "飞书",
        modeId: "self-built",
        runtimeType: "managed_bundle",
        installedVersion: "1.0.0",
        updateAvailable: false,
        enabled: true,
        secretKeys: ["FEISHU_APP_SECRET"],
        publicFields: { FEISHU_APP_ID: "cli_123" },
        botScope: "selected",
        authorizedBotIds: ["bot-sales", "bot-ops"],
        health: "healthy",
        installedAt: Date.now(),
        updatedAt: Date.now(),
      },
    });

    await act(async () =>
      root.render(
        createElement(McpMarketConnectModal, {
          slug: "feishu",
          initialDetail: FEISHU_DETAIL,
          onClose: vi.fn(),
          onCompleted: vi.fn(),
          onGoInstalled: vi.fn(),
        }),
      ),
    );
    await flush();

    await act(async () => {
      setInputValue(host.querySelector<HTMLInputElement>('input[name="FEISHU_APP_ID"]')!, "cli_123");
      setInputValue(host.querySelector<HTMLInputElement>('input[name="FEISHU_APP_SECRET"]')!, "sec_123");
    });
    await act(async () => {
      host.querySelector<HTMLFormElement>("#mcp-connect-step1-form")!.dispatchEvent(
        new Event("submit", { bubbles: true, cancelable: true }),
      );
    });
    await flush();

    await act(async () => findButton("下一步：授权 Bot")!.click());
    await flush();

    const selectedRadio = host.querySelector<HTMLInputElement>('input[name="mcp-bot-scope"][value="selected"]')!;
    const allRadio = host.querySelector<HTMLInputElement>('input[name="mcp-bot-scope"][value="all"]')!;
    expect(selectedRadio.checked).toBe(true);
    expect(allRadio.checked).toBe(false);

    const checkboxes = Array.from(host.querySelectorAll<HTMLInputElement>('input[type="checkbox"]'));
    expect(checkboxes).toHaveLength(3);
    expect(checkboxes[0]!.checked).toBe(false);
    expect(checkboxes[1]!.checked).toBe(true);
    expect(checkboxes[2]!.checked).toBe(true);

    await act(async () => {
      host.querySelector<HTMLFormElement>("#mcp-connect-step3-form")!.dispatchEvent(
        new Event("submit", { bubbles: true, cancelable: true }),
      );
    });
    await flush();

    expect(fixture.update).toHaveBeenCalledWith("feishu", {
      alias: undefined,
      botIds: ["bot-sales", "bot-ops"],
      enabled: true,
      retest: false,
      acknowledgeHighRisk: undefined,
    });
  });

  it("does not overwrite manual botScope or checkbox changes when bots refresh asynchronously", async () => {
    fixture.bots = [
      { id: "bot-sys", name: "多宝", title: "总协调", color: "chrome", hidden: false, chiefOfStaff: true, defaultBot: {} },
      { id: "bot-sales", name: "女装店长", title: "店铺运营", color: "orange", hidden: false },
      { id: "bot-ops", name: "办公助理", title: "飞书协同", color: "blue", hidden: false },
    ];
    fixture.install.mockResolvedValueOnce({
      ok: true,
      serverName: "feishu",
      probe: { ok: true, code: "ok", title: "连通正常", message: "ok", suggestions: [], toolCount: 2, probedAt: Date.now() },
    });

    const props = {
      slug: "feishu",
      initialDetail: FEISHU_DETAIL,
      onClose: vi.fn(),
      onCompleted: vi.fn(),
      onGoInstalled: vi.fn(),
    };

    await act(async () => root.render(createElement(McpMarketConnectModal, props)));
    await flush();

    await act(async () => {
      setInputValue(host.querySelector<HTMLInputElement>('input[name="FEISHU_APP_ID"]')!, "cli_123");
      setInputValue(host.querySelector<HTMLInputElement>('input[name="FEISHU_APP_SECRET"]')!, "sec_123");
    });
    await act(async () => {
      host.querySelector<HTMLFormElement>("#mcp-connect-step1-form")!.dispatchEvent(
        new Event("submit", { bubbles: true, cancelable: true }),
      );
    });
    await flush();
    await act(async () => findButton("下一步：授权 Bot")!.click());
    await flush();

    // Manually uncheck bot-ops (3rd checkbox)
    let checkboxes = Array.from(host.querySelectorAll<HTMLInputElement>('input[type="checkbox"]'));
    await act(async () => checkboxes[2]!.click());
    await flush();
    expect(checkboxes[1]!.checked).toBe(true);
    expect(checkboxes[2]!.checked).toBe(false);

    // Async store refresh adds a new bot
    fixture.bots = [
      ...fixture.bots,
      { id: "bot-extra", name: "新专员", title: "客服", color: "green", hidden: false },
    ];
    await act(async () => root.render(createElement(McpMarketConnectModal, props)));
    await flush();

    checkboxes = Array.from(host.querySelectorAll<HTMLInputElement>('input[type="checkbox"]'));
    expect(checkboxes).toHaveLength(4);
    expect(checkboxes[0]!.checked).toBe(false);
    expect(checkboxes[1]!.checked).toBe(true);
    expect(checkboxes[2]!.checked).toBe(false);
    expect(checkboxes[3]!.checked).toBe(false);

    // Manually switch to "all", then trigger another async bots refresh
    const allRadio = host.querySelector<HTMLInputElement>('input[name="mcp-bot-scope"][value="all"]')!;
    await act(async () => allRadio.click());
    await flush();
    expect(allRadio.checked).toBe(true);

    fixture.bots = [...fixture.bots];
    await act(async () => root.render(createElement(McpMarketConnectModal, props)));
    await flush();

    expect(host.querySelector<HTMLInputElement>('input[name="mcp-bot-scope"][value="all"]')!.checked).toBe(true);
  });

  it("resets default selection to empty list when async getItem resolves a multi-instance item", async () => {
    fixture.bots = [
      { id: "bot-sys", name: "多宝", title: "总协调", color: "chrome", hidden: false, chiefOfStaff: true, defaultBot: {} },
      { id: "bot-sales", name: "女装店长", title: "店铺运营", color: "orange", hidden: false },
    ];
    fixture.getItem.mockResolvedValueOnce(MIAOSHOU_DETAIL);
    fixture.install.mockResolvedValueOnce({
      ok: true,
      serverName: "miaoshou-erp-1",
      probe: { ok: true, code: "ok", title: "连通正常", message: "ok", suggestions: [], toolCount: 1, probedAt: Date.now() },
    });

    await act(async () =>
      root.render(
        createElement(McpMarketConnectModal, {
          slug: "miaoshou-erp",
          onClose: vi.fn(),
          onCompleted: vi.fn(),
          onGoInstalled: vi.fn(),
        }),
      ),
    );
    await flush();

    await act(async () => {
      setInputValue(host.querySelector<HTMLInputElement>('input[name="APP_ID"]')!, "ms-1");
      setInputValue(host.querySelector<HTMLInputElement>('input[name="APP_SECRET"]')!, "sec-1");
    });
    await act(async () => {
      host.querySelector<HTMLFormElement>("#mcp-connect-step1-form")!.dispatchEvent(
        new Event("submit", { bubbles: true, cancelable: true }),
      );
    });
    await flush();
    await act(async () => findButton("下一步：授权 Bot")!.click());
    await flush();

    expect(host.querySelector<HTMLInputElement>('input[name="mcp-bot-scope"][value="selected"]')!.checked).toBe(true);
    const botCheckboxes = Array.from(host.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')).slice(0, 2);
    expect(botCheckboxes.every((cb) => !cb.checked)).toBe(true);
  });

  it("keeps editingInstance botScope unchanged even when System Coordinator and specialists coexist", async () => {
    fixture.bots = [
      { id: "bot-sys", name: "多宝", title: "总协调", color: "chrome", hidden: false, chiefOfStaff: true, defaultBot: {} },
      { id: "bot-sales", name: "女装店长", title: "店铺运营", color: "orange", hidden: false },
    ];
    const existing: McpMarketInstalledInstance = {
      serverName: "feishu",
      slug: "feishu",
      name: "飞书",
      modeId: "self-built",
      runtimeType: "managed_bundle",
      installedVersion: "1.0.0",
      updateAvailable: false,
      enabled: true,
      secretKeys: ["FEISHU_APP_SECRET"],
      publicFields: { FEISHU_APP_ID: "cli_old" },
      botScope: "all",
      authorizedBotIds: [],
      health: "healthy",
      installedAt: 1,
      updatedAt: 1,
    };

    await act(async () =>
      root.render(
        createElement(McpMarketConnectModal, {
          slug: "feishu",
          initialDetail: FEISHU_DETAIL,
          editingInstance: existing,
          onClose: vi.fn(),
          onCompleted: vi.fn(),
          onGoInstalled: vi.fn(),
        }),
      ),
    );
    await flush();

    await act(async () => findButton("跳过测连，直接改 Bot 授权")!.click());
    await flush();

    expect(host.querySelector<HTMLInputElement>('input[name="mcp-bot-scope"][value="all"]')!.checked).toBe(true);
  });

  it("renders connect wizard steps, validation, and creative/auth widgets in English", async () => {
    setLocale("en");
    fixture.install.mockResolvedValueOnce({
      ok: true,
      serverName: "miaoshou-erp-en",
      instance: {
        serverName: "miaoshou-erp-en",
        slug: "miaoshou-erp",
        name: "妙手 ERP",
        alias: "Main Store",
        modeId: "default",
        runtimeType: "managed_bundle",
        installedVersion: "1.2.0",
        updateAvailable: false,
        enabled: false,
        secretKeys: ["APP_SECRET"],
        publicFields: { APP_ID: "ms-en" },
        botScope: "selected",
        authorizedBotIds: [],
        health: "healthy",
        installedAt: Date.now(),
        updatedAt: Date.now(),
      },
      probe: { ok: true, code: "ok", title: "Connected", message: "ok", suggestions: [], toolCount: 3, probedAt: Date.now() },
    });
    fixture.update.mockResolvedValueOnce({
      ok: true,
      instance: {
        serverName: "miaoshou-erp-en",
        slug: "miaoshou-erp",
        name: "妙手 ERP",
        alias: "Main Store",
        modeId: "default",
        runtimeType: "managed_bundle",
        installedVersion: "1.2.0",
        updateAvailable: false,
        enabled: true,
        secretKeys: ["APP_SECRET"],
        publicFields: { APP_ID: "ms-en" },
        botScope: "selected",
        authorizedBotIds: ["bot-sales"],
        health: "healthy",
        installedAt: Date.now(),
        updatedAt: Date.now(),
      },
    });

    await act(async () =>
      root.render(
        createElement(McpMarketConnectModal, {
          slug: "miaoshou-erp",
          initialDetail: MIAOSHOU_DETAIL,
          onClose: vi.fn(),
          onCompleted: vi.fn(),
          onGoInstalled: vi.fn(),
        }),
      ),
    );
    await flush();

    expect(host.textContent).toContain("Step 1: Enter service credentials");
    expect(host.textContent).toContain("Account / store alias");
    expect(host.textContent).toContain("Next: Test Connection");
    expect(host.querySelector('button[aria-label="Show App Secret"]')).toBeTruthy();

    await act(async () => {
      host.querySelector<HTMLFormElement>("#mcp-connect-step1-form")!.dispatchEvent(
        new Event("submit", { bubbles: true, cancelable: true }),
      );
    });
    await flush();
    expect(host.textContent).toContain('Please enter "App ID"');

    await act(async () => {
      setInputValue(host.querySelector<HTMLInputElement>('input[name="alias"]')!, "Main Store");
      setInputValue(host.querySelector<HTMLInputElement>('input[name="APP_ID"]')!, "ms-en");
      setInputValue(host.querySelector<HTMLInputElement>('input[name="APP_SECRET"]')!, "sec-en");
    });
    await act(async () => {
      host.querySelector<HTMLFormElement>("#mcp-connect-step1-form")!.dispatchEvent(
        new Event("submit", { bubbles: true, cancelable: true }),
      );
    });
    await flush();

    expect(host.textContent).toContain("Step 2: Connection test & diagnostics");
    expect(host.textContent).toContain("3 tools found");
    await act(async () => findButton("Next: Authorize Bots")!.click());
    await flush();

    expect(host.textContent).toContain("Step 3: Choose which Bots to authorize");
    expect(host.textContent).toContain("Multi-store isolation tip: ");
    expect(host.textContent).toContain("Safety notice for financial & high-risk actions");

    const checkboxes = Array.from(host.querySelectorAll<HTMLInputElement>('input[type="checkbox"]'));
    await act(async () => checkboxes[0]!.click());
    await act(async () => checkboxes[checkboxes.length - 1]!.click());
    await flush();

    await act(async () => {
      host.querySelector<HTMLFormElement>("#mcp-connect-step3-form")!.dispatchEvent(
        new Event("submit", { bubbles: true, cancelable: true }),
      );
    });
    await flush();

    expect(host.textContent).toContain("is connected and enabled!");
    expect(host.textContent).toContain("View Connected");

    // Verify auth widget localization (Mi Home)
    const mijiaDetail: McpMarketItemDetailResponse = {
      item: {
        ...MIAOSHOU_DETAIL.item,
        slug: "mijia-smart-home",
        name: "Mi Home",
        supports_multi_instance: false,
        modes: [{ id: "mijia-qr-cloud", label: "QR", recommended: true, runtime_type: "managed_bundle", fields: [] }],
      },
      installedInstances: [],
    };
    await act(async () =>
      root.render(
        createElement(McpMarketConnectModal, {
          key: "mijia-en",
          slug: "mijia-smart-home",
          initialDetail: mijiaDetail,
          onClose: vi.fn(),
          onCompleted: vi.fn(),
          onGoInstalled: vi.fn(),
        }),
      ),
    );
    await flush();
    expect(host.textContent).toContain("Built-in physical safety guardrail: ");
    expect(host.textContent).toContain("Generate Mi Home QR Code");
  });

  it("renders connect wizard steps and creative/auth widgets in Traditional Chinese (Taiwan)", async () => {
    setLocale("zh-tw");
    await act(async () =>
      root.render(
        createElement(McpMarketConnectModal, {
          slug: "feishu",
          initialDetail: FEISHU_DETAIL,
          onClose: vi.fn(),
          onCompleted: vi.fn(),
          onGoInstalled: vi.fn(),
        }),
      ),
    );
    await flush();

    expect(host.textContent).toContain("第 1 步：填寫服務憑證");
    expect(host.textContent).toContain("填寫憑證");
    expect(host.textContent).toContain("連線測試");
    expect(host.textContent).toContain("授權機器人");
    expect(host.textContent).toContain("選擇連線方式");
    expect(host.textContent).toContain("下一步：連線測試");
    expect(host.querySelector('button[aria-label="顯示 App Secret"]')).toBeTruthy();

    await act(async () => {
      host.querySelector<HTMLFormElement>("#mcp-connect-step1-form")!.dispatchEvent(
        new Event("submit", { bubbles: true, cancelable: true }),
      );
    });
    await flush();
    expect(host.textContent).toContain("請填寫「App ID」");

    // Verify creative widget localization (DaVinci Resolve)
    fixture.detectLocalCreative.mockResolvedValueOnce({
      slug: "davinci-resolve",
      platform: "darwin",
      available: true,
      summary: "ResolveMCP OK",
    });
    const davinciDetail: McpMarketItemDetailResponse = {
      item: {
        ...MIAOSHOU_DETAIL.item,
        slug: "davinci-resolve",
        name: "DaVinci Resolve",
        supports_multi_instance: false,
        modes: [{ id: "official-resolve-mcp", label: "ResolveMCP", recommended: true, runtime_type: "managed_bundle", fields: [] }],
      },
      installedInstances: [],
    };
    await act(async () =>
      root.render(
        createElement(McpMarketConnectModal, {
          key: "davinci-zhtw",
          slug: "davinci-resolve",
          initialDetail: davinciDetail,
          onClose: vi.fn(),
          onCompleted: vi.fn(),
          onGoInstalled: vi.fn(),
        }),
      ),
    );
    await flush();
    expect(host.textContent).toContain("高風險指令碼防護已預設開啟：");
    expect(host.textContent).toContain("本機 DaVinci Resolve Studio 21.1+ 偵測");
    expect(host.textContent).toContain("重新偵測");
  });
});
