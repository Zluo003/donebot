// @vitest-environment happy-dom
import { act, createElement, Fragment } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { setLocale } from "@/lib/i18n";

const fixture = vi.hoisted(() => ({ api: vi.fn(), dispatch: vi.fn() }));
vi.mock("@/state/api", () => ({ api: fixture.api }));
vi.mock("@/state/store", async original => {
  const actual = await original<typeof import("@/state/store")>();
  return { ...actual, api: fixture.api, useStore: () => ({ state: { ...actual.initialState,
    config: { donebot: { enabled: true }, box: { configured: true }, modelgo: { configured: true }, features: {} },
  }, dispatch: fixture.dispatch, refreshInstances: vi.fn() }) };
});
vi.mock("@/lib/analytics", () => ({ track: vi.fn() }));

const { BoatOfferCard, BoatOfferPanel } = await import("@/components/BoatOffer");
const { ModelgoOfferCard, ModelgoOption } = await import("@/components/ModelgoOffer");
const { CloudAddDialog } = await import("@/components/CloudAddDialog");
const { CloudAccountSettings } = await import("@/components/CloudAccountSettings");
const { OrganizationSettings } = await import("@/components/OrganizationSettings");
const { ProSettingsCard, CloudPlanRow } = await import("@/components/ProIntroduction");
const { UpdatesConsentRow } = await import("@/components/UpdatesConsent");
const { KeyRow } = await import("@/components/keys/KeyRow");
const { KeysPage } = await import("@/components/keys/KeysPage");
const { PhoneAppDialog } = await import("@/components/PhoneAppDialog");
const { CloudBackendPicker } = await import("@/components/CloudBackendPicker");
const { PlaceAddSheet } = await import("@/components/PlaceAddSheet");
const { DoneBotCloudDialog } = await import("@/donebot/CloudDialog");
const { DoneBotMobileAccess } = await import("@/donebot/MobileAccess");
const { useCloudOffer } = await import("@/lib/use-cloud-offer");
const { IntroChips } = await import("@/components/HelperSetup");
const { openPlaceAction } = await import("@/lib/place-view");
const { LocalComputerSection } = await import("@/components/LocalComputerSection");
const { worksOnChoices } = await import("@/components/WorksOnGrid");

let host: HTMLDivElement, root: Root;
let calls: ReturnType<typeof vi.fn>;
const render = async (children: ReturnType<typeof createElement>[]) => {
  await act(async () => { root.render(createElement(Fragment, null, ...children)); });
};
beforeEach(() => {
  setLocale("en");
  fixture.api.mockReset().mockResolvedValue({ account_id: "fixture-user", email: "fixture@example.invalid", balance_cents: 5000,
    plan: { enabled: true, monthly_price: "12.500000", retention_days: 7 }, instance: null, operations: [], connection_available: true });
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  calls = vi.fn(async () => null);
  Object.assign(window, { ogb: {
    cloudAccount: { state: calls, offer: calls, onState: calls, begin: calls },
    cloudPlan: { state: calls, onState: calls, manage: calls },
    updatesConsent: { state: calls, choose: calls },
    organization: { state: calls, onState: calls },
    openExternal: calls,
  } });
  host = document.createElement("div"); document.body.append(host); root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount()); host.remove(); delete window.ogb; vi.unstubAllGlobals(); setLocale("en");
});

it("hides upstream sponsor cards and key entry points even with previously saved provider keys", async () => {
  const onDone = vi.fn();
  await render([
    createElement(BoatOfferCard, { key: "boat", onDone }), createElement(BoatOfferPanel, { key: "boat-panel" }),
    createElement(ModelgoOfferCard, { key: "modelgo", onDone }), createElement(ModelgoOption, { key: "modelgo-option", open: true, onToggle: onDone }),
    createElement(KeyRow, { key: "boat-key", id: "box" }), createElement(KeyRow, { key: "modelgo-key", id: "modelgo" }),
    createElement(KeysPage, { key: "keys" }),
  ]);
  for (const selector of ["[data-boat-offer]", "[data-modelgo-sponsor]", "[data-modelgo-option]", '[data-key-row="box"]', '[data-key-row="modelgo"]']) expect(host.querySelector(selector)).toBeNull();
  expect(host.textContent).not.toContain("$50");
  expect(calls).not.toHaveBeenCalled();
});

it("does not mount upstream account, checkout, newsletter or mobile download flows or query their bridges", async () => {
  const Offer = () => { useCloudOffer(true); return null; };
  await render([
    createElement(CloudAddDialog, { key: "buy" }), createElement(CloudAccountSettings, { key: "account" }),
    createElement(OrganizationSettings, { key: "organization" }), createElement(ProSettingsCard, { key: "pro" }),
    createElement(CloudPlanRow, { key: "plan", place: "account" }), createElement(UpdatesConsentRow, { key: "newsletter" }),
    createElement(PhoneAppDialog, { key: "phone", open: true, onClose: vi.fn() }), createElement(Offer, { key: "offer" }),
  ]);
  expect(host.innerHTML).toBe("");
  expect(calls).not.toHaveBeenCalled();
});

it("keeps local workspaces and self-hosted server connections available when main still advertises upstream purchases", async () => {
  await render([
    createElement(PlaceAddSheet, { key: "places", choices: { cloud: true, organization: true, account: true, local: true, link: true, address: true }, onClose: vi.fn(), onAccount: vi.fn() }),
    createElement(CloudBackendPicker, { key: "backend", value: "box", onChange: vi.fn() }),
  ]);
  expect(document.querySelector('[data-place-add="choose"]')).toBeTruthy();
  expect(document.querySelector('[data-place-add-sheet]')?.textContent).not.toMatch(/Buy a Cloud|Create an organization|Add another account/);
  expect(host.textContent).not.toContain("Boat");
  expect(host.textContent).toContain("VPS");
  const connect = document.querySelector<HTMLButtonElement>('[data-place-add-choice="server"]');
  expect(connect).toBeTruthy();
  await act(async () => connect!.click());
  expect(document.querySelector('[data-place-add="own-server"]')).toBeTruthy();
  expect(calls).not.toHaveBeenCalled();
});

it.each([true, false])("confirms Cloud inside the add sheet without opening a webpage (local=%s)", async local => {
  await render([createElement(PlaceAddSheet, { choices: { cloud: true, local, link: true, address: true }, onClose: vi.fn() })]);
  const entry = document.querySelector('[data-donebot-cloud-access]')!;
  expect(entry.textContent).toContain("¥12.50 / mo");
  const open = [...entry.querySelectorAll<HTMLButtonElement>("button")].find(button => button.textContent === "Purchase Cloud Server")!;
  await act(async () => open.click());
  expect(entry.querySelector('[aria-label="Confirm Cloud action"]')?.textContent).toContain("Insufficient balance prevents purchase or renewal");
  expect(fixture.api.mock.calls.every(([, init]) => !init?.method)).toBe(true);
  expect(calls).not.toHaveBeenCalled();
});

it("opens the application's own Cloud dialog without mounting upstream checkout", async () => {
  await render([createElement(DoneBotCloudDialog, { onClose: vi.fn() })]);
  expect(document.body.textContent).toContain("Add Cloud Service");
  expect(document.querySelector('[data-donebot-cloud-access]')?.textContent).toContain("Purchase Cloud Server");
  expect(calls).not.toHaveBeenCalled();

  setLocale("zh");
  await render([createElement(DoneBotCloudDialog, { onClose: vi.fn() }), createElement(KeysPage, { key: "keys-zh" })]);
  expect(document.body.textContent).toContain("添加云服务");
  expect(document.querySelector('[data-donebot-cloud-access]')?.textContent).toContain("购买 Cloud 云主机");
  expect(host.textContent).toContain("用于连接外部应用和扩展工具的项目密钥");

  setLocale("zh-tw");
  await render([createElement(DoneBotCloudDialog, { onClose: vi.fn() }), createElement(KeysPage, { key: "keys-tw" })]);
  expect(document.body.textContent).toContain("新增雲端服務");
  expect(document.querySelector('[data-donebot-cloud-access]')?.textContent).toContain("購買 Cloud 雲端伺服器");
  expect(host.textContent).toContain("用於連線外部應用程式與擴充工具的專案金鑰");

  fixture.api.mockResolvedValue({ authenticated: true, registered: true, relay: "connected", node: null, problem: "" });
  setLocale("en");
  await render([createElement(DoneBotMobileAccess, { key: "mobile-en" })]);
  expect(host.textContent).toContain("Phone Connection");
  expect(host.textContent).toContain("Phone connection ready");

  setLocale("zh-tw");
  await render([createElement(DoneBotMobileAccess, { key: "mobile-tw" })]);
  expect(host.textContent).toContain("手機連線");
  expect(host.textContent).toContain("手機連線已就緒");
});

it("omits cloud onboarding chips and refuses stale upstream service actions", async () => {
  await render([createElement(IntroChips, { key: "chips", chips: ["cloud", "phone"] })]);
  expect(host.querySelector('[data-helper-step="cloud"]')).toBeNull();
  expect(host.querySelector('[data-helper-step="phone"]')).toBeTruthy();
  fixture.dispatch.mockClear();
  for (const action of ["add-boat-key", "see-plan", "open-my-cloud", "open-vm-settings"] as const) {
    expect(openPlaceAction(action, { botId: "fixture" }, fixture.dispatch)).toBe(false);
  }
  expect(fixture.dispatch).not.toHaveBeenCalled();
  expect(calls).not.toHaveBeenCalled();
});

it("hides private desktop installation and stops polling its runtime while preserving self-hosted VPS management", async () => {
  const requests: string[] = [];
  vi.stubGlobal("fetch", vi.fn(async (path: string) => {
    requests.push(path);
    return new Response(JSON.stringify({ instances: [], configured: false, available: true, vpsAliases: [] }), { status: 200 });
  }));
  await render([createElement(LocalComputerSection)]);
  expect(host.textContent).not.toMatch(/Private desktops|Setup|Cloud desktops|Boat/);
  expect(requests).toContain("/api/computers/vps");
  expect(requests.some(path => path.startsWith("/api/local-computer") || path === "/api/computers/boxes")).toBe(false);
});

it("omits private and cloud desktops from work locations on both local and Cloud workspaces", () => {
  const capabilities = { host: { platform: "darwin" }, localComputer: {} } as DesktopCapabilities;
  for (const cloudHome of [false, true]) {
    const modes = worksOnChoices({ cloudHome }, capabilities).map(([mode]) => mode);
    expect(modes).not.toContain("vm");
    expect(modes).not.toContain("cloud");
    expect(modes).toEqual(expect.arrayContaining([null, "browser", "off"]));
    expect(modes.includes("local")).toBe(!cloudHome);
  }
});
