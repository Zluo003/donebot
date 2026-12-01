// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { setLocale } from "@/lib/i18n";
import { DoneBotCloudSessionEnded } from "./CloudSession";

let cleanup: (() => Promise<void>) | undefined;
beforeEach(() => setLocale("zh"));
afterEach(async () => { await cleanup?.(); delete window.ogb; vi.unstubAllGlobals(); setLocale("en"); });

it("returns to local immediately while automatic Cloud reconnect is still pending", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const returnLocal = vi.fn(async () => {}), reconnectCloud = vi.fn(() => new Promise<never>(() => {}));
  Object.assign(window, { ogb: { workspaces: { returnLocal, reconnectCloud } } });
  const host = document.createElement("div"); document.body.append(host);
  const root = createRoot(host);
  cleanup = async () => { await act(async () => root.unmount()); host.remove(); };
  await act(async () => root.render(createElement(DoneBotCloudSessionEnded)));
  const button = [...host.querySelectorAll("button")].find(entry => entry.textContent === "返回本地对话");
  expect(button?.disabled).toBe(false);
  await act(async () => button!.click());
  expect(returnLocal).toHaveBeenCalledOnce(); expect(reconnectCloud).toHaveBeenCalledOnce();
  expect(host.textContent).not.toContain("返回 Cloud 控制台");
});

it("renders Cloud session ended view in English and Traditional Chinese", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.createElement("div"); document.body.append(host);
  const root = createRoot(host);
  cleanup = async () => { await act(async () => root.unmount()); host.remove(); };

  setLocale("en");
  await act(async () => root.render(createElement(DoneBotCloudSessionEnded)));
  expect(host.textContent).toContain("Cloud Session Ended");
  expect(host.textContent).toContain("Back to Cloud Console");

  setLocale("zh-tw");
  await act(async () => root.render(createElement(DoneBotCloudSessionEnded)));
  expect(host.textContent).toContain("Cloud 工作階段已結束");
  expect(host.textContent).toContain("對話紀錄仍保留在雲端");
});
