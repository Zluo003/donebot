import { randomUUID } from "node:crypto";
import { COORDINATOR_SOFT_COMPACT_TOKENS, SPECIALIST_SOFT_COMPACT_TOKENS } from "../context-budget.ts";
import { prefixBytes } from "../context-rebuild.ts";
import type { ContextMessage } from "../delta-context.ts";
import { sinceFreshStart } from "../fresh-start.ts";
import { isSystemCoordinator } from "../peer-roster.ts";
import type { BotRecord, Message, Store } from "../store.ts";

export const COORDINATOR_IDLE_ROLLOVER_MS = 15 * 60_000;
export const COORDINATOR_ROLLOVER_MIN_MESSAGES = 12;
export const COORDINATOR_ROLLOVER_MIN_BYTES = 24_000;
export const COORDINATOR_ROLLOVER_MIN_TOKENS = 16_000;

const MAX_KEPT_EXCHANGE_BYTES = 3_000;
const MAX_ROLLOVER_SUMMARY_BYTES = 2_000;
const MAX_SUMMARY_BULLETS = 6;
const MAX_BULLET_CHARS = 220;
const DEFAULT_POST_TURN_COMPACT_DELAY_MS = 5_000;
const POST_TURN_IDLE_FRACTION = 0.85;

export interface CoordinatorRolloverInput {
  bot: BotRecord;
  threadId: string;
  store: Pick<Store, "taskByThread" | "activePath" | "patchTask" | "appendMessage" | "groupByThread">;
  directContext: (bot: BotRecord, threadId: string, messages: Message[]) => ContextMessage[];
  latestCompaction: (messages: readonly Message[]) => ({ id: string; firstKeptId?: string; foldedThroughId?: string } & Record<string, unknown>) | undefined;
  personLine: boolean;
  excludedIds?: ReadonlySet<string>;
  awaitingTeammate: boolean;
  now?: number;
}

function oneLine(text: string, maxChars: number): string {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length <= maxChars ? flat : `${flat.slice(0, maxChars)}…`;
}

function hasOpenQuestionCard(messages: readonly Message[]): boolean {
  return messages.some(
    (m) =>
      m.kind === "options" &&
      Boolean(m.card) &&
      !m.card!.answered &&
      !m.card!.dismissed &&
      !m.card!.expired &&
      !m.card!.stopped,
  );
}

function buildLocalCarryoverSummary(botName: string, folded: readonly ContextMessage[]): string {
  const header = "空闲自动轻翻页交接（完整对话仍保存在当前窗口及跨会话检索中）：";
  const bullets = folded
    .filter((entry) => entry.text.trim().length > 0)
    .slice(-MAX_SUMMARY_BULLETS)
    .map((entry) => `- ${entry.role === "user" ? "用户" : botName}: ${oneLine(entry.text, MAX_BULLET_CHARS)}`);
  const body = bullets.length ? `${header}\n${bullets.join("\n")}` : header;
  return prefixBytes(body, MAX_ROLLOVER_SUMMARY_BYTES);
}

/** Zero-LLM idle rollover within the same coordinator thread: keeps sidebar single-thread and subordinate callbacks intact while resetting bloated active context after idle gaps. */
export function maybeRollOverCoordinatorSession(input: CoordinatorRolloverInput): boolean {
  const { bot, threadId, store, personLine, excludedIds, awaitingTeammate } = input;
  if (!personLine || !isSystemCoordinator(bot) || store.groupByThread(threadId) || awaitingTeammate) return false;
  const task = store.taskByThread(bot.id, threadId);
  if (!task) return false;
  const rawActive = sinceFreshStart(store.activePath(threadId));
  const active = excludedIds?.size ? rawActive.filter((m) => !excludedIds.has(m.id)) : rawActive;
  if (!active.length || hasOpenQuestionCard(active)) return false;

  const now = input.now ?? Date.now();
  const lastAt = active.reduce((max, m) => Math.max(max, typeof m.at === "number" ? m.at : 0), 0);
  if (lastAt <= 0 || now - lastAt < COORDINATOR_IDLE_ROLLOVER_MS) return false;

  const context = input.directContext(bot, threadId, active);
  const record = input.latestCompaction(active);
  let startIndex = 0;
  if (record) {
    const foldedThrough = record.foldedThroughId ? context.findIndex((entry) => entry.id === record.foldedThroughId) : -1;
    const cut = record.firstKeptId ? context.findIndex((entry) => entry.id === record.firstKeptId) : foldedThrough + 1;
    if (cut > foldedThrough && foldedThrough >= 0) startIndex = cut;
  }
  const unfolded = context.slice(startIndex).filter((entry) => entry.text.trim().length > 0 && entry.id !== record?.id);
  if (unfolded.length < 2) return false;

  const bytes = unfolded.reduce((sum, entry) => sum + Buffer.byteLength(entry.text), 0);
  const tokens = typeof task.usage?.context?.tokens === "number" ? task.usage.context.tokens : 0;
  if (
    unfolded.length < COORDINATOR_ROLLOVER_MIN_MESSAGES &&
    bytes < COORDINATOR_ROLLOVER_MIN_BYTES &&
    tokens < COORDINATOR_ROLLOVER_MIN_TOKENS
  ) {
    return false;
  }

  let lastUserIdx = -1;
  for (let i = unfolded.length - 1; i >= 0; i--) {
    if (unfolded[i]!.role === "user") {
      lastUserIdx = i;
      break;
    }
  }
  const tailBytes = lastUserIdx > 0
    ? unfolded.slice(lastUserIdx).reduce((sum, entry) => sum + Buffer.byteLength(entry.text), 0)
    : Number.POSITIVE_INFINITY;
  const keepTail = lastUserIdx > 0 && tailBytes <= MAX_KEPT_EXCHANGE_BYTES;
  const folded = keepTail ? unfolded.slice(0, lastUserIdx) : unfolded;
  const firstKeptId = keepTail ? unfolded[lastUserIdx]!.id : "";
  const foldedThroughId = folded.at(-1)?.id;
  if (!foldedThroughId) return false;

  const summary = buildLocalCarryoverSummary(bot.name, folded);
  store.appendMessage(
    threadId,
    {
      role: "bot",
      kind: "compaction",
      compaction: {
        summary,
        firstKeptId,
        foldedThroughId,
        tokensBefore: tokens || Math.ceil(bytes / 4),
        by: "harness",
      },
    },
    { kind: "compaction.append", key: `rollover:${threadId}:${foldedThroughId}:${firstKeptId}` },
  );
  store.patchTask(bot.id, threadId, {
    resumeCursors: {},
    contextFloor: undefined,
    ...(task.usage ? { usage: { ...task.usage, context: undefined } } : {}),
  });
  return true;
}

export interface PostTurnSoftCompactorDeps {
  store: Pick<Store, "bot" | "taskByThread" | "groupByThread">;
  enabled(): boolean;
  busy(botId: string, threadId: string): boolean;
  awaitingTeammate(threadId: string): boolean;
  compact(target: { botId: string; threadId: string; instanceId: string; generation: string }, idle: AbortSignal): Promise<void>;
  delayMs?: number;
}

export interface PostTurnSoftCompactor {
  noteTurnStarted(threadId: string): void;
  noteTurnCompleted(target: { botId: string; threadId: string; instanceId: string }, info: { ok: boolean; contextTokens?: number }): void;
  stop(): void;
}

/** Schedules non-blocking background soft-cap compaction right after a turn completes so the next user utterance never blocks waiting for a summary. */
export function createPostTurnSoftCompactor(deps: PostTurnSoftCompactorDeps): PostTurnSoftCompactor {
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  const inflight = new Map<string, AbortController>();
  const delayMs = deps.delayMs ?? DEFAULT_POST_TURN_COMPACT_DELAY_MS;
  let stopped = false;

  const cancel = (threadId: string) => {
    const timer = timers.get(threadId);
    if (timer) {
      clearTimeout(timer);
      timers.delete(threadId);
    }
    const controller = inflight.get(threadId);
    if (controller) {
      inflight.delete(threadId);
      controller.abort();
    }
  };

  return {
    noteTurnStarted(threadId) {
      cancel(threadId);
    },
    noteTurnCompleted(target, info) {
      if (stopped || !info.ok || !deps.enabled()) return;
      const { botId, threadId, instanceId } = target;
      if (deps.store.groupByThread(threadId)) return;
      const bot = deps.store.bot(botId);
      const task = deps.store.taskByThread(botId, threadId);
      if (!bot || !task) return;
      const softCap = isSystemCoordinator(bot) ? COORDINATOR_SOFT_COMPACT_TOKENS : SPECIALIST_SOFT_COMPACT_TOKENS;
      const observed = info.contextTokens ?? task.usage?.context?.tokens ?? 0;
      if (observed < Math.floor(softCap * POST_TURN_IDLE_FRACTION)) return;
      cancel(threadId);
      const timer = setTimeout(() => {
        timers.delete(threadId);
        if (stopped || deps.busy(botId, threadId) || deps.awaitingTeammate(threadId)) return;
        const controller = new AbortController();
        inflight.set(threadId, controller);
        void deps.compact({ botId, threadId, instanceId, generation: `post-turn:${randomUUID()}` }, controller.signal)
          .catch(() => {})
          .finally(() => {
            if (inflight.get(threadId) === controller) inflight.delete(threadId);
          });
      }, delayMs);
      timer.unref?.();
      timers.set(threadId, timer);
    },
    stop() {
      stopped = true;
      for (const threadId of timers.keys()) cancel(threadId);
      for (const threadId of inflight.keys()) cancel(threadId);
    },
  };
}
