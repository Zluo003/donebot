// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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
  openExternalLink: vi.fn(),
  bots: [
    { id: "bot-sales", name: "女装店长", title: "店铺运营", color: "orange", hidden: false },
    { id: "bot-ops", name: "办公助理", title: "飞书协同", color: "blue", hidden: false },
  ],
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
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  fixture.getItem.mockReset();
  fixture.install.mockReset();
  fixture.update.mockReset();
  fixture.startMijiaQr.mockReset();
  fixture.pollMijiaQrStatus.mockReset();
  fixture.exchangeQianchuanOAuth.mockReset();
  fixture.openExternalLink.mockReset();
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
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
});
