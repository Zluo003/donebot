import { describe, expect, it } from "vitest";
import {
  isMarketSystemCoordinator,
  resolveDefaultMcpBotSelection,
  sameMcpBotSelection,
  type MarketScopeBot,
} from "./mcp-market-bot-scope";

describe("isMarketSystemCoordinator", () => {
  it("recognizes personal General-scope System Coordinators, including defaultBot: {}", () => {
    expect(isMarketSystemCoordinator({ chiefOfStaff: true })).toBe(true);
    expect(isMarketSystemCoordinator({ chiefOfStaff: true, section: "" })).toBe(true);
    expect(isMarketSystemCoordinator({ chiefOfStaff: true, section: "   " })).toBe(true);
    expect(isMarketSystemCoordinator({ chiefOfStaff: true, defaultBot: {} })).toBe(true);
  });

  it("excludes Department Coordinators, ordinary bots, and Team Cloud owned bots", () => {
    expect(isMarketSystemCoordinator(null)).toBe(false);
    expect(isMarketSystemCoordinator(undefined)).toBe(false);
    expect(isMarketSystemCoordinator({ chiefOfStaff: false })).toBe(false);
    expect(isMarketSystemCoordinator({ defaultBot: {} })).toBe(false);
    expect(isMarketSystemCoordinator({ chiefOfStaff: true, section: "短剧部" })).toBe(false);
    expect(isMarketSystemCoordinator({ chiefOfStaff: true, defaultBot: { person: "ada@acme.test" } })).toBe(false);
    expect(isMarketSystemCoordinator({ chiefOfStaff: true, createdBy: "ada@acme.test" })).toBe(false);
    expect(isMarketSystemCoordinator({ chiefOfStaff: true, reportsTo: "bob@acme.test" })).toBe(false);
  });
});

describe("resolveDefaultMcpBotSelection", () => {
  const sysBot: MarketScopeBot = { id: "bot-sys", chiefOfStaff: true, defaultBot: {} };
  const deptLead: MarketScopeBot = { id: "bot-lead", chiefOfStaff: true, section: "电商部" };
  const specialist: MarketScopeBot = { id: "bot-sales", section: "电商部" };
  const hiddenBot: MarketScopeBot = { id: "bot-hidden", hidden: true };

  it("preserves existing botScope and authorizedBotIds when editing an installed instance", () => {
    const existingAll = resolveDefaultMcpBotSelection(
      [sysBot, specialist],
      { supports_multi_instance: false },
      { botScope: "all", authorizedBotIds: [] },
    );
    expect(existingAll).toEqual({ botScope: "all", selectedBotIds: [] });

    const originalIds = ["bot-sys"];
    const existingSelected = resolveDefaultMcpBotSelection(
      [sysBot, specialist],
      { supports_multi_instance: true },
      { botScope: "selected", authorizedBotIds: originalIds },
    );
    expect(existingSelected).toEqual({ botScope: "selected", selectedBotIds: ["bot-sys"] });
    expect(existingSelected.selectedBotIds).not.toBe(originalIds);
  });

  it("defaults single-instance new connections to selected specialists excluding the System Coordinator", () => {
    const selection = resolveDefaultMcpBotSelection(
      [sysBot, deptLead, specialist, hiddenBot],
      { supports_multi_instance: false },
      null,
    );
    expect(selection).toEqual({
      botScope: "selected",
      selectedBotIds: ["bot-lead", "bot-sales"],
    });
  });

  it("defaults multi-instance new connections to selected with empty list when System Coordinator and specialists exist", () => {
    const selection = resolveDefaultMcpBotSelection(
      [sysBot, specialist],
      { supports_multi_instance: true },
      null,
    );
    expect(selection).toEqual({
      botScope: "selected",
      selectedBotIds: [],
    });
  });

  it("keeps original default logic when only the System Coordinator is visible", () => {
    expect(
      resolveDefaultMcpBotSelection([sysBot, hiddenBot], { supports_multi_instance: false }, null),
    ).toEqual({ botScope: "all", selectedBotIds: [] });

    expect(
      resolveDefaultMcpBotSelection([sysBot, hiddenBot], { supports_multi_instance: true }, null),
    ).toEqual({ botScope: "selected", selectedBotIds: [] });
  });

  it("keeps original default logic when there is no visible System Coordinator", () => {
    const noSysBots: MarketScopeBot[] = [
      { id: "bot-sys-hidden", chiefOfStaff: true, hidden: true },
      deptLead,
      specialist,
      { id: "bot-team-chief", chiefOfStaff: true, createdBy: "ada@acme.test" },
    ];
    expect(
      resolveDefaultMcpBotSelection(noSysBots, { supports_multi_instance: false }, null),
    ).toEqual({ botScope: "all", selectedBotIds: [] });

    expect(
      resolveDefaultMcpBotSelection(noSysBots, { supports_multi_instance: true }, null),
    ).toEqual({ botScope: "selected", selectedBotIds: [] });
  });

  it("handles empty bot list gracefully", () => {
    expect(resolveDefaultMcpBotSelection([], { supports_multi_instance: false }, null)).toEqual({
      botScope: "all",
      selectedBotIds: [],
    });
    expect(resolveDefaultMcpBotSelection([], { supports_multi_instance: true }, null)).toEqual({
      botScope: "selected",
      selectedBotIds: [],
    });
  });
});

describe("sameMcpBotSelection", () => {
  it("compares botScope and selectedBotIds element-by-element", () => {
    expect(
      sameMcpBotSelection(
        { botScope: "selected", selectedBotIds: ["a", "b"] },
        { botScope: "selected", selectedBotIds: ["a", "b"] },
      ),
    ).toBe(true);
    expect(
      sameMcpBotSelection(
        { botScope: "selected", selectedBotIds: ["a", "b"] },
        { botScope: "all", selectedBotIds: ["a", "b"] },
      ),
    ).toBe(false);
    expect(
      sameMcpBotSelection(
        { botScope: "selected", selectedBotIds: ["a", "b"] },
        { botScope: "selected", selectedBotIds: ["a"] },
      ),
    ).toBe(false);
  });
});
