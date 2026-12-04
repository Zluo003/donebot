// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setLocale } from "@/lib/i18n";

const mocks = vi.hoisted(() => ({
  detectDouyinCli: vi.fn(),
  installDouyinCli: vi.fn(),
  startDouyinQr: vi.fn(),
  completeDouyinQr: vi.fn(),
  logoutDouyinCli: vi.fn(),
  openExternalLink: vi.fn(),
}));

vi.mock("./mcp-market-api", () => ({
  mcpMarketApi: {
    detectDouyinCli: mocks.detectDouyinCli,
    installDouyinCli: mocks.installDouyinCli,
    startDouyinQr: mocks.startDouyinQr,
    completeDouyinQr: mocks.completeDouyinQr,
    logoutDouyinCli: mocks.logoutDouyinCli,
  },
}));

vi.mock("@/lib/app-links", () => ({
  openExternalLink: mocks.openExternalLink,
}));

import { DouyinCliSetupWidget } from "./McpMarketDouyinWidget";

describe("DouyinCliSetupWidget", () => {
  let host: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    vi.useFakeTimers();
    setLocale("zh");
    mocks.detectDouyinCli.mockReset();
    mocks.installDouyinCli.mockReset();
    mocks.startDouyinQr.mockReset();
    mocks.completeDouyinQr.mockReset();
    mocks.logoutDouyinCli.mockReset();
    mocks.openExternalLink.mockReset();
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    host.remove();
    vi.useRealTimers();
  });

  async function flushMicrotasks() {
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
  }

  it("detects CLI status, generates inline QR code, polls serially, and renders bound nickname", async () => {
    mocks.detectDouyinCli
      .mockResolvedValueOnce({
        available: true,
        managed: true,
        platform: "darwin",
        arch: "arm64",
        qrSupported: true,
        version: "douyin-open-cli 1.0.6",
        profile: "main",
        loggedIn: false,
        summary: "已就绪 douyin-open-cli（Profile: main 尚未扫码登录）",
        detail: "点击「生成抖音登录二维码」即可。",
      })
      .mockResolvedValueOnce({
        available: true,
        managed: true,
        platform: "darwin",
        arch: "arm64",
        qrSupported: true,
        version: "douyin-open-cli 1.0.6",
        profile: "main",
        loggedIn: true,
        accountNickname: "多宝影视号",
        expiresAt: "2026-12-05T18:00:00Z",
        summary: "已授权抖音账号「多宝影视号」（Profile: main）",
        detail: "可直接进行连通测试。",
      });

    mocks.startDouyinQr.mockResolvedValueOnce({
      status: "pending",
      profile: "main",
      qrDataUrl: "data:image/png;base64,iVBORw0KGgo=",
      retryAfterSeconds: 2,
      noticeUrl: "https://lf3-cdn-tos.draftstatic.com/obj/ies-hotsoon-draft/microapp/86028a46-aa98-44d8-96eb-7b6add11cbe9.html",
    });

    mocks.completeDouyinQr
      .mockResolvedValueOnce({ status: "pending" })
      .mockResolvedValueOnce({ status: "confirmed", accountNickname: "多宝影视号", expiresAt: "2026-12-05T18:00:00Z" });

    await act(async () => {
      root.render(createElement(DouyinCliSetupWidget, { profile: "main", cliPath: "" }));
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(150);
    });
    await flushMicrotasks();

    expect(host.textContent).toContain("douyin-open-cli 1.0.6");
    expect(host.textContent).toContain("Profile: main");

    const genBtn = [...host.querySelectorAll("button")].find((b) => b.textContent?.includes("生成抖音登录二维码"));
    expect(genBtn).toBeTruthy();

    await act(async () => {
      genBtn!.click();
    });
    await flushMicrotasks();

    const img = host.querySelector("img");
    expect(img).toBeTruthy();
    expect(img!.getAttribute("src")).toBe("data:image/png;base64,iVBORw0KGgo=");

    // First serial poll -> pending
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });
    await flushMicrotasks();
    expect(mocks.completeDouyinQr).toHaveBeenCalledTimes(1);

    // Second serial poll -> confirmed
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });
    await flushMicrotasks();
    expect(mocks.completeDouyinQr).toHaveBeenCalledTimes(2);
    expect(host.textContent).toContain("多宝影视号");
    expect(host.querySelector("img")).toBeNull();
  });

  it("renders English and Traditional Chinese locales cleanly", async () => {
    mocks.detectDouyinCli.mockResolvedValue({
      available: false,
      managed: false,
      platform: "darwin",
      arch: "arm64",
      qrSupported: true,
      profile: "default",
      loggedIn: false,
      summary: "missing",
      detail: "click install",
    });

    setLocale("en");
    await act(async () => {
      root.render(createElement(DouyinCliSetupWidget, { profile: "default", cliPath: "" }));
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(150);
    });
    expect(host.textContent).toContain("Douyin Official CLI & QR Sign-In");
    expect(host.textContent).toContain("Install Official CLI");
    expect(host.textContent).toContain("Generate Douyin QR Code");

    setLocale("zh-tw");
    await act(async () => {
      root.render(createElement(DouyinCliSetupWidget, { profile: "default", cliPath: " " }));
    });
    expect(host.textContent).toContain("抖音官方 CLI 偵測與掃碼授權");
    expect(host.textContent).toContain("產生抖音登入 QR Code");
  });
});
