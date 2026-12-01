// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { loadLocale, setLocale } from "@/lib/i18n";
import type { MarketCategory, MarketListResponse, MarketListingSummary } from "../../shared/donebot-market";

const fixture = vi.hoisted(() => ({
  listCategories: vi.fn(),
  listBots: vi.fn(),
  listMine: vi.fn(),
  getDetail: vi.fn(),
  listLocalBots: vi.fn(),
  getWallet: vi.fn(),
  listDailySummaries: vi.fn(),
  listWithdrawals: vi.fn(),
  dispatch: vi.fn(),
}));

vi.mock("@/state/store", () => ({
  useStore: () => ({
    state: { marketPublishBotId: null, config: { donebot: { cloudManaged: false } } },
    dispatch: fixture.dispatch,
  }),
}));

vi.mock("@/components/DesktopCapabilities", () => ({
  useCaptionChrome: () => ({ dragProps: {} }),
}));

vi.mock("./opc-api", () => ({
  opcApi: {
    getEvals: vi.fn().mockResolvedValue({ verifiedSamples: [] }),
  },
}));

vi.mock("./market-api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./market-api")>();
  return {
    ...actual,
    marketApi: {
      ...actual.marketApi,
      listCategories: fixture.listCategories,
      listBots: fixture.listBots,
      listMine: fixture.listMine,
      getDetail: fixture.getDetail,
      listLocalBots: fixture.listLocalBots,
      getWallet: fixture.getWallet,
      listDailySummaries: fixture.listDailySummaries,
      listWithdrawals: fixture.listWithdrawals,
    },
  };
});

const { BotMarketPage, MARKET_PAGE_SIZE, buildPaginationItems } = await import("./BotMarketPage");
const { costTierLabel, marketStatusMeta } = await import("./market-api");

function makeListing(index: number, categoryId = 1): MarketListingSummary {
  return {
    id: `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`,
    listing_type: "bot",
    author_user_id: 1,
    author_name: "Tester",
    category_id: categoryId,
    category_name: categoryId === 1 ? "办公效率" : "研发编程",
    category_slug: categoryId === 1 ? "office" : "dev",
    name: `Bot ${index}`,
    tagline: `简介 ${index}`,
    description: `描述 ${index}`,
    tags: [],
    sample_prompts: [],
    has_soul: true,
    skill_count: 1,
    skill_names: ["skill-1"],
    latest_version: 1,
    published_version: 1,
    status: "published",
    featured: false,
    install_count: 100 - index,
    created_at: "2026-11-28T00:00:00Z",
    updated_at: "2026-11-28T00:00:00Z",
  };
}

const ALL_ITEMS = Array.from({ length: 30 }, (_, i) => makeListing(i + 1, i < 20 ? 1 : 2));
const CATEGORIES: MarketCategory[] = [
  { id: 1, slug: "office", name: "办公效率", description: "", sort_order: 1, enabled: true },
  { id: 2, slug: "dev", name: "研发编程", description: "", sort_order: 2, enabled: true },
];

let host: HTMLDivElement;
let root: Root;

beforeAll(async () => {
  await loadLocale("zh");
  await loadLocale("zh-tw");
});

beforeEach(() => {
  setLocale("zh");
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  fixture.dispatch.mockReset();
  fixture.listCategories.mockReset().mockResolvedValue(CATEGORIES);
  fixture.listMine.mockReset().mockResolvedValue([]);
  fixture.getDetail.mockReset().mockResolvedValue({
    ...ALL_ITEMS[0]!,
    soul_preview: "You are a helpful specialist.",
    skills: [],
  });
  fixture.listLocalBots.mockReset().mockResolvedValue([]);
  fixture.getWallet.mockReset().mockResolvedValue({
    user_id: 1,
    frozen_amount: 10,
    available_amount: 25,
    total_earned: 35,
    total_transferred: 0,
    total_withdrawn: 0,
    min_withdraw_amount: 50,
    freeze_days: 7,
    transfer_bonus_percent: 10,
    rebate_llm_percent: 10,
    rebate_image_percent: 10,
    rebate_video_percent: 10,
    rebate_music_percent: 10,
    pending_withdraw_count: 0,
    updated_at: "2026-11-28T00:00:00Z",
  });
  fixture.listDailySummaries.mockReset().mockResolvedValue({ items: [], total: 0 });
  fixture.listWithdrawals.mockReset().mockResolvedValue({ items: [], total: 0 });
  fixture.listBots.mockReset().mockImplementation(async (params: { category_id?: number; page?: number; page_size?: number }): Promise<MarketListResponse> => {
    const filtered = params.category_id ? ALL_ITEMS.filter(item => item.category_id === params.category_id) : ALL_ITEMS;
    const page = params.page ?? 1;
    const pageSize = params.page_size ?? MARKET_PAGE_SIZE;
    const start = (page - 1) * pageSize;
    return {
      items: filtered.slice(start, start + pageSize),
      total: filtered.length,
      page,
      page_size: pageSize,
      installed_by_listing: {},
    };
  });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  setLocale("en");
  vi.unstubAllGlobals();
});

const flush = async () => {
  await act(async () => { await Promise.resolve(); });
  await act(async () => { await Promise.resolve(); });
};

const clickButton = async (predicate: (btn: HTMLButtonElement) => boolean) => {
  const btn = Array.from(host.querySelectorAll<HTMLButtonElement>("button")).find(predicate);
  expect(btn).toBeTruthy();
  await act(async () => btn!.click());
  await flush();
};

describe("BotMarketPage pagination", () => {
  it("computes compact page lists with ellipses for large page counts", () => {
    expect(buildPaginationItems(1, 1)).toEqual([1]);
    expect(buildPaginationItems(2, 5)).toEqual([1, 2, 3, 4, 5]);
    expect(buildPaginationItems(1, 10)).toEqual([1, 2, 3, 4, 5, "ellipsis", 10]);
    expect(buildPaginationItems(5, 10)).toEqual([1, "ellipsis", 4, 5, 6, "ellipsis", 10]);
    expect(buildPaginationItems(10, 10)).toEqual([1, "ellipsis", 6, 7, 8, 9, 10]);
  });

  it("paginates 12 items per page, supports switching pages, and resets to page 1 on filter change", async () => {
    await act(async () => root.render(createElement(BotMarketPage)));
    await flush();

    expect(fixture.listBots).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1, page_size: 12 }));
    expect(host.querySelectorAll("article").length).toBe(12);
    expect(host.textContent).toContain("共 30 个 · 第 1 / 3 页");
    expect(host.querySelector('button[aria-current="page"]')?.textContent).toBe("1");

    const prevBtn = Array.from(host.querySelectorAll<HTMLButtonElement>("button")).find(b => b.textContent?.includes("上一页"))!;
    expect(prevBtn.getAttribute("aria-disabled")).toBe("true");
    await act(async () => prevBtn.click());
    await flush();
    expect(fixture.listBots).toHaveBeenCalledTimes(1);

    await clickButton(b => Boolean(b.textContent?.includes("下一页")));
    expect(fixture.listBots).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2, page_size: 12 }));
    expect(host.querySelectorAll("article").length).toBe(12);
    expect(host.textContent).toContain("共 30 个 · 第 2 / 3 页");
    expect(host.textContent).toContain("Bot 13");
    expect(host.textContent).not.toContain("Bot 1 ");

    await clickButton(b => b.getAttribute("aria-label") === "第 3 页");
    expect(fixture.listBots).toHaveBeenLastCalledWith(expect.objectContaining({ page: 3, page_size: 12 }));
    expect(host.querySelectorAll("article").length).toBe(6);
    expect(host.textContent).toContain("共 30 个 · 第 3 / 3 页");
    expect(host.querySelector('button[aria-current="page"]')?.textContent).toBe("3");

    const nextBtn = Array.from(host.querySelectorAll<HTMLButtonElement>("button")).find(b => b.textContent?.includes("下一页"))!;
    expect(nextBtn.getAttribute("aria-disabled")).toBe("true");
    const callsBeforeBoundaryClick = fixture.listBots.mock.calls.length;
    await act(async () => nextBtn.click());
    await flush();
    expect(fixture.listBots).toHaveBeenCalledTimes(callsBeforeBoundaryClick);

    await clickButton(b => b.textContent?.trim() === "研发编程");
    expect(fixture.listBots).toHaveBeenLastCalledWith(expect.objectContaining({ category_id: 2, page: 1, page_size: 12 }));
    expect(host.querySelectorAll("article").length).toBe(10);
    expect(host.textContent).toContain("共 10 个 · 第 1 / 1 页");
  });
});

describe("BotMarketPage localization", () => {
  it("renders Bot Market chrome, cards, pagination, and empty listings in English", async () => {
    setLocale("en");
    await act(async () => root.render(createElement(BotMarketPage)));
    await flush();

    expect(host.textContent).toContain("Bot Market");
    expect(host.textContent).toContain("Share my Bot");
    expect(host.textContent).toContain("Explore");
    expect(host.textContent).toContain("My Listings");
    expect(host.textContent).toContain("Creator Earnings");
    expect(host.textContent).toContain("All categories");
    expect(host.textContent).toContain("30 total · Page 1 / 3");
    expect(host.textContent).toContain("Previous");
    expect(host.textContent).toContain("Next");
    expect(host.textContent).toContain("Standard compute");
    expect(host.textContent).toContain("Details");
    expect(host.textContent).toContain("Install");
    expect(host.querySelector('button[aria-label="Page 2"]')).toBeTruthy();
    expect(marketStatusMeta("published").label).toBe("Published");
    expect(costTierLabel("light")).toBe("Light");

    await clickButton(b => Boolean(b.textContent?.includes("My Listings")));
    expect(host.textContent).toContain("You haven't published any bots yet");
    expect(host.textContent).toContain("Publish your first Bot");

    await clickButton(b => Boolean(b.textContent?.includes("Creator Earnings")));
    expect(host.textContent).toContain("Available earnings");
    expect(host.textContent).toContain("Transfer to compute balance");
    expect(host.textContent).toContain("Withdraw via Alipay");

    await clickButton(b => Boolean(b.textContent?.includes("Explore")));
    await clickButton(b => b.textContent?.trim() === "Details");
    expect(host.textContent).toContain("SOUL.md Persona & Rules");
    expect(host.textContent).toContain("Report");
    await clickButton(b => b.getAttribute("aria-label") === "Close");

    await clickButton(b => Boolean(b.textContent?.includes("Share my Bot")));
    expect(host.textContent).toContain("Share Bot to Market");
    expect(host.textContent).toContain("Automatic privacy redaction:");
  });

  it("renders Bot Market chrome, cards, pagination, and empty listings in Taiwan Traditional Chinese", async () => {
    setLocale("zh-tw");
    await act(async () => root.render(createElement(BotMarketPage)));
    await flush();

    expect(host.textContent).toContain("Bot 廣場");
    expect(host.textContent).toContain("逛廣場");
    expect(host.textContent).toContain("我的發佈");
    expect(host.textContent).toContain("創作者收益");
    expect(host.textContent).toContain("全部分類");
    expect(host.textContent).toContain("共 30 個 · 第 1 / 3 頁");
    expect(host.textContent).toContain("上一頁");
    expect(host.textContent).toContain("下一頁");
    expect(host.textContent).toContain("標準算力");
    expect(host.textContent).toContain("查看詳情");
    expect(host.textContent).toContain("安裝");
    expect(host.querySelector('button[aria-label="第 2 頁"]')).toBeTruthy();
    expect(marketStatusMeta("rejected").label).toBe("審核駁回");
    expect(costTierLabel("light")).toBe("輕量");

    await clickButton(b => Boolean(b.textContent?.includes("我的發佈")));
    expect(host.textContent).toContain("你還沒有發佈過 Bot");
    expect(host.textContent).toContain("發佈第一個 Bot");

    await clickButton(b => Boolean(b.textContent?.includes("創作者收益")));
    expect(host.textContent).toContain("可動用收益");
    expect(host.textContent).toContain("轉為算力餘額");
    expect(host.textContent).toContain("申請支付寶提領");

    await clickButton(b => Boolean(b.textContent?.includes("逛廣場")));
    await clickButton(b => b.textContent?.trim() === "查看詳情");
    expect(host.textContent).toContain("SOUL.md 人設與規則");
    expect(host.textContent).toContain("檢舉違規");
    await clickButton(b => b.getAttribute("aria-label") === "關閉");

    await clickButton(b => Boolean(b.textContent?.includes("分享我的 Bot")));
    expect(host.textContent).toContain("分享 Bot 至廣場");
    expect(host.textContent).toContain("自動隱私去識別化：");
  });
});
