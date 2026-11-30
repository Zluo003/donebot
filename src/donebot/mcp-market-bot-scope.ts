import { botOwner, type OwnedBot } from "../../shared/bot-owner";
import type {
  McpMarketInstalledInstance,
  McpMarketItemDetail,
} from "../../shared/donebot-mcp-market";

export interface MarketScopeBot extends OwnedBot {
  id: string;
  hidden?: boolean;
}

export interface McpBotSelection {
  botScope: "all" | "selected";
  selectedBotIds: string[];
}

/** Matches server/peer-roster.ts `isSystemCoordinator`: the unique General-scope personal System Coordinator. */
export function isMarketSystemCoordinator(
  bot: OwnedBot | null | undefined,
): boolean {
  return Boolean(
    bot && bot.chiefOfStaff === true && !(bot.section ?? "").trim() && !botOwner(bot),
  );
}

/** Default MCP Market bot authorization: excludes the System Coordinator when specialists exist. */
export function resolveDefaultMcpBotSelection(
  bots: readonly MarketScopeBot[],
  item?: Pick<McpMarketItemDetail, "supports_multi_instance"> | null,
  editingInstance?: Pick<McpMarketInstalledInstance, "botScope" | "authorizedBotIds"> | null,
): McpBotSelection {
  if (editingInstance) {
    return {
      botScope: editingInstance.botScope,
      selectedBotIds: [...editingInstance.authorizedBotIds],
    };
  }

  const visibleBots = bots.filter((bot) => !bot.hidden);
  const hasSystemCoordinator = visibleBots.some((bot) => isMarketSystemCoordinator(bot));
  const specialists = visibleBots.filter((bot) => !isMarketSystemCoordinator(bot));

  if (hasSystemCoordinator && specialists.length > 0) {
    return item?.supports_multi_instance
      ? { botScope: "selected", selectedBotIds: [] }
      : { botScope: "selected", selectedBotIds: specialists.map((bot) => bot.id) };
  }

  return {
    botScope: item?.supports_multi_instance ? "selected" : "all",
    selectedBotIds: [],
  };
}

export function sameMcpBotSelection(a: McpBotSelection, b: McpBotSelection): boolean {
  return (
    a.botScope === b.botScope &&
    a.selectedBotIds.length === b.selectedBotIds.length &&
    a.selectedBotIds.every((id, index) => id === b.selectedBotIds[index])
  );
}
