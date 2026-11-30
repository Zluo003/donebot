import { afterEach, describe, expect, it, vi } from "vitest";
import type { BotRecord, Message } from "../store.ts";
import {
  COORDINATOR_IDLE_ROLLOVER_MS,
  createPostTurnSoftCompactor,
  maybeRollOverCoordinatorSession,
} from "./coordinator-session-rollover.ts";

function buildThread(exchanges: number, lastAt: number, textSize = 120): Message[] {
  const messages: Message[] = [];
  for (let i = 0; i < exchanges; i++) {
    const at = lastAt - (exchanges - 1 - i) * 60_000;
    messages.push(
      { id: `u-${i}`, role: "user", kind: "text", text: `用户指令 ${i} ${"x".repeat(textSize)}`, at } as Message,
      { id: `b-${i}`, role: "bot", kind: "text", text: `多宝回复 ${i} ${"y".repeat(textSize)}`, at: at + 1_000 } as Message,
    );
  }
  return messages;
}

describe("maybeRollOverCoordinatorSession", () => {
  const chief = { id: "chief-1", name: "多宝", chiefOfStaff: true, defaultBot: {} } as BotRecord;
  const specialist = { id: "spec-1", name: "导演", section: "影视部" } as BotRecord;
  const directContext = (_bot: BotRecord, _threadId: string, messages: Message[]) =>
    messages.filter((m) => m.kind === "text").map((m) => ({ id: m.id, role: m.role === "user" ? "user" as const : "assistant" as const, text: m.text ?? "" }));
  const latestCompaction = (messages: readonly Message[]) =>
    messages.findLast((m) => m.kind === "compaction" && m.compaction)?.compaction
      ? (() => {
          const found = messages.findLast((m) => m.kind === "compaction" && m.compaction)!;
          return { id: found.id, ...found.compaction! };
        })()
      : undefined;

  function makeStore(messages: Message[], tokens = 25_000) {
    const patches: unknown[] = [];
    const task = { resumeCursors: { donebot: "cur-1" }, usage: { context: { tokens, window: 1_050_000 } } };
    return {
      patches,
      store: {
        taskByThread: () => task as never,
        activePath: () => messages,
        groupByThread: () => undefined,
        patchTask: (_botId: string, _threadId: string, patch: unknown) => {
          patches.push(patch);
          Object.assign(task, patch);
          return undefined as never;
        },
        appendMessage: (_threadId: string, message: Partial<Message>) => {
          const made = { id: `c-${messages.length}`, at: Date.now(), ...message } as Message;
          messages.push(made);
          return made;
        },
      },
    };
  }

  it("performs zero-LLM rollover after 15m idle on a heavy System Coordinator thread while keeping the latest exchange", () => {
    const now = 1_800_000_000_000;
    const messages = buildThread(8, now - COORDINATOR_IDLE_ROLLOVER_MS - 10_000);
    const currentUser = { id: "u-current", role: "user", kind: "text", text: "今天什么安排", at: now } as Message;
    messages.push(currentUser);
    const { store, patches } = makeStore(messages, 28_000);

    const rolled = maybeRollOverCoordinatorSession({
      bot: chief,
      threadId: "t-chief",
      store,
      directContext,
      latestCompaction,
      personLine: true,
      excludedIds: new Set([currentUser.id]),
      awaitingTeammate: false,
      now,
    });

    expect(rolled).toBe(true);
    const compactions = messages.filter((m) => m.kind === "compaction");
    expect(compactions).toHaveLength(1);
    expect(compactions[0]!.compaction).toMatchObject({
      by: "harness",
      firstKeptId: "u-7",
      foldedThroughId: "b-6",
      tokensBefore: 28_000,
    });
    expect(compactions[0]!.compaction!.summary).toContain("空闲自动轻翻页交接");
    expect(compactions[0]!.compaction!.summary).toContain("用户指令 6");
    expect(patches[0]).toMatchObject({ resumeCursors: {}, contextFloor: undefined });
  });

  it("keeps continuous follow-up turns (< 15m idle) intact without rolling over", () => {
    const now = 1_800_000_000_000;
    const messages = buildThread(8, now - 60_000);
    const { store } = makeStore(messages, 40_000);

    const rolled = maybeRollOverCoordinatorSession({
      bot: chief,
      threadId: "t-chief",
      store,
      directContext,
      latestCompaction,
      personLine: true,
      awaitingTeammate: false,
      now,
    });

    expect(rolled).toBe(false);
    expect(messages.filter((m) => m.kind === "compaction")).toHaveLength(0);
  });

  it("skips rollover for specialists, awaiting teammates, or unanswered question cards", () => {
    const now = 1_800_000_000_000;
    const specMessages = buildThread(8, now - COORDINATOR_IDLE_ROLLOVER_MS - 1_000);
    expect(maybeRollOverCoordinatorSession({
      bot: specialist,
      threadId: "t-spec",
      store: makeStore(specMessages, 40_000).store,
      directContext,
      latestCompaction,
      personLine: true,
      awaitingTeammate: false,
      now,
    })).toBe(false);

    const waitingMessages = buildThread(8, now - COORDINATOR_IDLE_ROLLOVER_MS - 1_000);
    expect(maybeRollOverCoordinatorSession({
      bot: chief,
      threadId: "t-chief",
      store: makeStore(waitingMessages, 40_000).store,
      directContext,
      latestCompaction,
      personLine: true,
      awaitingTeammate: true,
      now,
    })).toBe(false);

    const cardMessages = buildThread(8, now - COORDINATOR_IDLE_ROLLOVER_MS - 1_000);
    cardMessages.push({ id: "opt-1", role: "bot", kind: "options", card: { title: "确认继续？" }, at: now - COORDINATOR_IDLE_ROLLOVER_MS } as Message);
    expect(maybeRollOverCoordinatorSession({
      bot: chief,
      threadId: "t-chief",
      store: makeStore(cardMessages, 40_000).store,
      directContext,
      latestCompaction,
      personLine: true,
      awaitingTeammate: false,
      now,
    })).toBe(false);
  });
});

describe("createPostTurnSoftCompactor", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("runs background compaction after turn completion once over soft cap and aborts immediately if a new turn starts", async () => {
    vi.useFakeTimers();
    const chief = { id: "chief-1", name: "多宝", chiefOfStaff: true, defaultBot: {} } as BotRecord;
    const signals: AbortSignal[] = [];
    const compact = vi.fn(async (_target, idle: AbortSignal) => {
      signals.push(idle);
      await new Promise<void>((resolve) => {
        idle.addEventListener("abort", () => resolve(), { once: true });
      });
    });

    const compactor = createPostTurnSoftCompactor({
      store: {
        bot: () => chief,
        taskByThread: () => ({ usage: { context: { tokens: 50_000, window: 1_050_000 } } }) as never,
        groupByThread: () => undefined,
      },
      enabled: () => true,
      busy: () => false,
      awaitingTeammate: () => false,
      compact,
      delayMs: 1_000,
    });

    compactor.noteTurnCompleted({ botId: "chief-1", threadId: "t-1", instanceId: "donebot" }, { ok: true, contextTokens: 20_000 });
    await vi.advanceTimersByTimeAsync(1_500);
    expect(compact).not.toHaveBeenCalled();

    compactor.noteTurnCompleted({ botId: "chief-1", threadId: "t-1", instanceId: "donebot" }, { ok: true, contextTokens: 50_000 });
    await vi.advanceTimersByTimeAsync(1_100);
    expect(compact).toHaveBeenCalledTimes(1);
    expect(signals[0]!.aborted).toBe(false);

    compactor.noteTurnStarted("t-1");
    expect(signals[0]!.aborted).toBe(true);
    compactor.stop();
  });
});
