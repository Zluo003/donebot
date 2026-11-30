import type { Completion, CompletionTransportInput, OpenAIChatMessage } from "../drivers/openai-chat.ts";
import { ChatProtocolError } from "../drivers/openai-chat-protocol.ts";
import { classifyError, interruptibleDelay } from "../drivers/retry.ts";
import { lowestDoneBotReasoningEffort, planningDoneBotReasoningEffort } from "./capabilities.ts";
import { PET_BRIEF_CONTEXT } from "./pet-brief.ts";
import { TeamModelRequestHeld } from "./team-model-gateway.ts";
import type { TeamModelRequestContext } from "./team-requests.ts";

export interface PrestartedPass1Result {
  ok: boolean;
  completion?: Completion;
  mode?: "direct" | "plan";
  text?: string;
  emittedVisible: boolean;
  error?: unknown;
}

export interface PrestartedPass1 {
  promise: Promise<PrestartedPass1Result>;
  abort(): void;
}

export interface CoordinatorTurnState {
  ackText?: string;
  userAnchorMessage?: OpenAIChatMessage;
  ordinalOffset: number;
  pass1Done: boolean;
  prestartedPass1?: PrestartedPass1;
}

export interface CoordinatorTurnContext {
  role: "user-direct" | "automated-coordinator";
  state?: CoordinatorTurnState;
}

export interface CoordinatorAutoEffortOptions {
  pass2RetryDelayMs?: number;
}

export const COORDINATOR_FAST_PASS_PROMPT = [
  "[主协调快速首响模式]",
  "你的回复必须严格以 <<DIRECT>> 或 <<PLAN>> 开头（标签前不加任何字符，标签后紧跟正文）：",
  "- <<DIRECT>>：仅当用户消息是打招呼、致谢、「没事了，退下吧」等结束语，或完全不需要调用任何工具、核查团队、读取文件/附件或派发任务的纯闲聊简答时使用；标签后直接给出完整简短回复。",
  "- <<PLAN>>：凡涉及布置任务、查状态、建人/装技能/配工具、读附件或任何需要调用工具/派单的请求时使用；标签后只写 1 句简短自然的接单确认（不超过 30 个汉字，沿用设定称呼如「老板」，例如「收到老板，我马上核对团队并推进安排。」）。",
  "严格约束：选择 <<PLAN>> 时仅作接单确认，严禁谎称已派单给具体下属或工具已执行完成；不使用 Markdown 列表；不解释标签。",
].join("\n");

export const COORDINATOR_BRIDGE_USER_PROMPT =
  "[系统内部衔接：上述简短接单回应已先行发送给用户。现在请使用深度推理完整理解用户指令，按规程核对或创建专员、配备技能并调用工具派发任务；请直接调用所需工具，不要重复开场接单寒暄。]";

export const PASS1_MAX_HISTORY_MESSAGES = 6;
export const PASS1_MAX_MESSAGE_CHARS = 1_200;
export const PASS1_MAX_SYSTEM_CHARS = 12_000;
export const PASS1_MAX_CURRENT_USER_CHARS = 4_000;
const PASS1_ATTACHMENT_HINT = "\n[系统提示：用户本条消息附带了媒体附件，若需查看或处理请选择 <<PLAN>>]";
const DIRECT_TAG = "<<DIRECT>>";
const PLAN_TAG = "<<PLAN>>";
const TAG_BUFFER_LIMIT = 16;
const PASS2_RETRY_DELAY_MS = 400;
const PET_BRIEF_TRIMMED = PET_BRIEF_CONTEXT.trim();

export function createCoordinatorTurnState(): CoordinatorTurnState {
  return { ordinalOffset: 0, pass1Done: false };
}

function shiftOrdinal(teamExecution: TeamModelRequestContext | undefined, offset: number): TeamModelRequestContext | undefined {
  if (!teamExecution) return undefined;
  return offset === 0 ? teamExecution : { ...teamExecution, ordinal: teamExecution.ordinal + offset };
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError";
}

function isRetryablePass2Error(error: unknown, signal: AbortSignal): boolean {
  if (signal.aborted || isAbortError(error)) return false;
  if (error instanceof TeamModelRequestHeld || error instanceof ChatProtocolError) return false;
  const err = error instanceof Error ? error : new Error(String(error));
  return classifyError(err).transient;
}

function lastUserIndex(messages: readonly OpenAIChatMessage[]): number {
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i]!.role === "user") return i;
  }
  return -1;
}

function isInitialUserStep(messages: readonly OpenAIChatMessage[]): boolean {
  const index = lastUserIndex(messages);
  if (index < 0) return false;
  for (let i = index + 1; i < messages.length; i++) {
    const role = messages[i]!.role;
    if (role === "assistant" || role === "tool") return false;
  }
  return true;
}

function stripPetBrief(text: string): string {
  if (!text.includes(PET_BRIEF_TRIMMED)) return text;
  return text.replaceAll(PET_BRIEF_CONTEXT, "").replaceAll(PET_BRIEF_TRIMMED, "");
}

function clipPass1Text(text: string, maxChars: number): string {
  const trimmed = text.trim();
  return trimmed.length <= maxChars ? trimmed : `${trimmed.slice(0, maxChars)}…`;
}

function isAttachmentIndexPart(text: string): boolean {
  const trimmed = text.trimStart();
  if (trimmed.startsWith("Image attachment index") || trimmed.startsWith("Conversation file index")) return true;
  if (trimmed.startsWith("{") && trimmed.includes("\"pixels\"") && trimmed.includes("\"id\"")) return true;
  return false;
}

function extractPass1UserText(content: OpenAIChatMessage["content"]): { text: string; hasCurrentImage: boolean } {
  if (typeof content === "string") {
    return { text: stripPetBrief(content), hasCurrentImage: false };
  }
  if (!Array.isArray(content)) return { text: "", hasCurrentImage: false };
  const texts: string[] = [];
  let hasCurrentImage = false;
  let sawIndexPart = false;
  let sawImagePart = false;
  for (const part of content) {
    if (part.type === "image_url") {
      sawImagePart = true;
      continue;
    }
    if (part.type !== "text") continue;
    if (isAttachmentIndexPart(part.text)) {
      sawIndexPart = true;
      if (part.text.includes("\"current\":true")) hasCurrentImage = true;
      continue;
    }
    const cleaned = stripPetBrief(part.text).trim();
    if (cleaned) texts.push(cleaned);
  }
  if (sawImagePart && !sawIndexPart) hasCurrentImage = true;
  return { text: texts.join("\n"), hasCurrentImage };
}

export function buildPass1Messages(
  messages: readonly OpenAIChatMessage[],
  options?: { hasCurrentAttachments?: boolean },
): OpenAIChatMessage[] {
  const systemParts: string[] = [];
  const dialog: OpenAIChatMessage[] = [];
  for (const message of messages) {
    if (message.role === "system" && typeof message.content === "string") {
      const cleaned = stripPetBrief(message.content).trim();
      if (cleaned) systemParts.push(cleaned);
      continue;
    }
    if (message.role === "user" || message.role === "assistant") {
      dialog.push(message);
    }
  }
  const combinedSystem = systemParts.join("\n\n");
  const boundedSystem = combinedSystem.length > PASS1_MAX_SYSTEM_CHARS
    ? `${combinedSystem.slice(0, PASS1_MAX_SYSTEM_CHARS)}\n[…后续系统说明已为快速首响省略，需要执行任务时请选择 <<PLAN>>]`
    : combinedSystem;
  const result: OpenAIChatMessage[] = [
    ...(boundedSystem ? [{ role: "system" as const, content: boundedSystem }] : []),
    { role: "system" as const, content: COORDINATOR_FAST_PASS_PROMPT },
  ];
  const latestUserAt = lastUserIndex(dialog);
  if (latestUserAt < 0) return result;
  const history = dialog.slice(Math.max(0, latestUserAt - PASS1_MAX_HISTORY_MESSAGES), latestUserAt);
  for (const entry of history) {
    const extracted = extractPass1UserText(entry.content).text;
    const clipped = clipPass1Text(extracted, PASS1_MAX_MESSAGE_CHARS);
    if (clipped) result.push({ role: entry.role, content: clipped });
  }
  const latest = dialog[latestUserAt]!;
  const current = extractPass1UserText(latest.content);
  const currentText = clipPass1Text(current.text, PASS1_MAX_CURRENT_USER_CHARS);
  const withAttachmentHint = current.hasCurrentImage || options?.hasCurrentAttachments
    ? `${currentText}${PASS1_ATTACHMENT_HINT}`
    : currentText;
  result.push({ role: "user", content: withAttachmentHint });
  return result;
}

function withBridgeMessages(messages: readonly OpenAIChatMessage[], state: CoordinatorTurnState): OpenAIChatMessage[] {
  if (!state.ackText || !state.userAnchorMessage) return [...messages];
  const anchorIndex = messages.indexOf(state.userAnchorMessage);
  if (anchorIndex < 0) return [...messages];
  const bridge: OpenAIChatMessage[] = [
    { role: "assistant", content: state.ackText },
    { role: "user", content: COORDINATOR_BRIDGE_USER_PROMPT },
  ];
  return [...messages.slice(0, anchorIndex + 1), ...bridge, ...messages.slice(anchorIndex + 1)];
}

function mergeUsage(first: Completion["usage"], second: Completion["usage"]): Completion["usage"] {
  if (!first && !second) return null;
  return {
    input: (first?.input ?? 0) + (second?.input ?? 0),
    output: (first?.output ?? 0) + (second?.output ?? 0),
  };
}

class FastPassTagParser {
  private mode: "pending" | "direct" | "plan" = "pending";
  private buffer = "";
  private leadingTrimmed = false;
  private visibleText = "";
  private sawDelta = false;
  private emittedVisible = false;
  private readonly hasTools: boolean;
  private readonly onVisible?: (chunk: string) => void;

  constructor(hasTools: boolean, onVisible?: (chunk: string) => void) {
    this.hasTools = hasTools;
    this.onVisible = onVisible;
  }

  get hasEmittedVisible(): boolean {
    return this.emittedVisible;
  }

  private emit(chunk: string, allowCallback: boolean): void {
    if (!chunk) return;
    let text = chunk;
    if (!this.leadingTrimmed) {
      text = text.trimStart();
      if (!text) return;
      this.leadingTrimmed = true;
    }
    this.visibleText += text;
    if (allowCallback && this.onVisible) {
      this.emittedVisible = true;
      this.onVisible(text);
    }
  }

  private resolvePending(allowCallback: boolean, final: boolean): void {
    const trimmed = this.buffer.trimStart();
    const upper = trimmed.toUpperCase();
    if (upper.startsWith(DIRECT_TAG)) {
      this.mode = "direct";
      const rest = trimmed.slice(DIRECT_TAG.length);
      this.buffer = "";
      this.emit(rest, allowCallback);
      return;
    }
    if (upper.startsWith(PLAN_TAG)) {
      this.mode = "plan";
      const rest = trimmed.slice(PLAN_TAG.length);
      this.buffer = "";
      this.emit(rest, allowCallback);
      return;
    }
    const couldMatch = trimmed.length === 0 || DIRECT_TAG.startsWith(upper) || PLAN_TAG.startsWith(upper);
    if (!final && couldMatch && this.buffer.length < TAG_BUFFER_LIMIT) return;
    this.mode = this.hasTools ? "plan" : "direct";
    const rest = this.buffer;
    this.buffer = "";
    this.emit(rest, allowCallback);
  }

  write(chunk: string): void {
    if (!chunk) return;
    this.sawDelta = true;
    if (this.mode !== "pending") {
      this.emit(chunk, true);
      return;
    }
    this.buffer += chunk;
    this.resolvePending(true, false);
  }

  finish(finalText: string): { mode: "direct" | "plan"; text: string } {
    if (!this.sawDelta) {
      this.buffer = finalText;
      this.resolvePending(false, true);
    } else if (this.mode === "pending") {
      this.resolvePending(true, true);
    }
    return { mode: this.mode === "direct" ? "direct" : "plan", text: this.visibleText };
  }
}

export function startCoordinatorFastPass(input: {
  complete: (req: CompletionTransportInput) => Promise<Completion>;
  messages: readonly OpenAIChatMessage[];
  model: string;
  hasTools: boolean;
  hasCurrentAttachments?: boolean;
  teamExecution?: TeamModelRequestContext;
  onVisibleDelta?: (chunk: string) => void;
  timeoutMs?: number;
}): PrestartedPass1 | undefined {
  const lowEffort = lowestDoneBotReasoningEffort(input.model);
  if (!lowEffort || !isInitialUserStep(input.messages)) return undefined;
  const controller = new AbortController();
  const timeoutMs = input.timeoutMs ?? 60_000;
  let idleTimer: NodeJS.Timeout | null = setTimeout(() => {
    controller.abort(new DOMException("Fast pass idle timeout elapsed", "AbortError"));
  }, timeoutMs);
  idleTimer.unref?.();
  const resetIdle = () => {
    if (idleTimer) clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      controller.abort(new DOMException("Fast pass idle timeout elapsed", "AbortError"));
    }, timeoutMs);
    idleTimer.unref?.();
  };
  const parser = new FastPassTagParser(input.hasTools, input.onVisibleDelta);
  const promise: Promise<PrestartedPass1Result> = input.complete({
    messages: buildPass1Messages(input.messages, { hasCurrentAttachments: input.hasCurrentAttachments }),
    model: input.model,
    tools: [],
    stream: true,
    variant: lowEffort,
    signal: controller.signal,
    replay: () => undefined,
    onBytes: resetIdle,
    teamExecution: shiftOrdinal(input.teamExecution, 0),
    onDelta: (delta, kind) => {
      if (kind === "assistant_text") parser.write(delta);
    },
  }).then(
    (completion) => {
      const parsed = parser.finish(completion.text);
      return {
        ok: true,
        completion,
        mode: parsed.mode,
        text: parsed.text,
        emittedVisible: parser.hasEmittedVisible,
      };
    },
    (error) => ({
      ok: false,
      emittedVisible: parser.hasEmittedVisible,
      error,
    }),
  ).finally(() => {
    if (idleTimer) {
      clearTimeout(idleTimer);
      idleTimer = null;
    }
  });
  return {
    promise,
    abort: () => {
      if (idleTimer) {
        clearTimeout(idleTimer);
        idleTimer = null;
      }
      if (!controller.signal.aborted) {
        controller.abort(new DOMException("Aborted", "AbortError"));
      }
    },
  };
}

export function wrapCoordinatorAutoEffort(
  complete: (input: CompletionTransportInput) => Promise<Completion>,
  getContext: () => CoordinatorTurnContext | undefined,
  options?: CoordinatorAutoEffortOptions,
): (input: CompletionTransportInput) => Promise<Completion> {
  const pass2RetryDelayMs = options?.pass2RetryDelayMs ?? PASS2_RETRY_DELAY_MS;
  let fallbackState = createCoordinatorTurnState();

  return async (input: CompletionTransportInput): Promise<Completion> => {
    if (input.variant?.trim()) return complete(input);
    const context = getContext();
    if (!context) return complete(input);

    const planning = planningDoneBotReasoningEffort(input.model);
    if (context.role === "automated-coordinator") {
      return complete({ ...input, ...(planning ? { variant: planning } : {}) });
    }

    let state = context.state;
    if (!state) {
      if (
        fallbackState.pass1Done &&
        (!fallbackState.userAnchorMessage || !input.messages.includes(fallbackState.userAnchorMessage)) &&
        isInitialUserStep(input.messages)
      ) {
        fallbackState = createCoordinatorTurnState();
      }
      state = fallbackState;
    }

    if (state.pass1Done) {
      return complete({
        ...input,
        messages: withBridgeMessages(input.messages, state),
        ...(planning ? { variant: planning } : {}),
        teamExecution: shiftOrdinal(input.teamExecution, state.ordinalOffset),
      });
    }

    const lowEffort = lowestDoneBotReasoningEffort(input.model);
    if (!isInitialUserStep(input.messages) || !lowEffort) {
      state.pass1Done = true;
      return complete({
        ...input,
        ...(planning ? { variant: planning } : {}),
        teamExecution: shiftOrdinal(input.teamExecution, state.ordinalOffset),
      });
    }

    const hasTools = input.tools.length > 0;
    let pass1: Completion;
    let parsed: { mode: "direct" | "plan"; text: string };
    let emittedVisible = false;

    if (state.prestartedPass1) {
      const prestarted = state.prestartedPass1;
      state.prestartedPass1 = undefined;
      const forwardAbort = () => prestarted.abort();
      input.signal.addEventListener("abort", forwardAbort, { once: true });
      if (input.signal.aborted) prestarted.abort();
      let preResult: PrestartedPass1Result;
      try {
        preResult = await prestarted.promise;
      } finally {
        input.signal.removeEventListener("abort", forwardAbort);
      }
      emittedVisible = preResult.emittedVisible;
      // Mark openai-chat's outer retry guard as streamed without emitting a duplicate content.delta frame.
      if (emittedVisible) input.onDelta?.("", "assistant_text");
      if (!preResult.ok || !preResult.completion) {
        const error = preResult.error ?? new Error("Fast pass failed");
        if (emittedVisible || input.signal.aborted || isAbortError(error) || error instanceof TeamModelRequestHeld) {
          throw error;
        }
        state.pass1Done = true;
        if (input.teamExecution) state.ordinalOffset = 1;
        return complete({
          ...input,
          ...(planning ? { variant: planning } : {}),
          teamExecution: shiftOrdinal(input.teamExecution, state.ordinalOffset),
        });
      }
      pass1 = preResult.completion;
      parsed = { mode: preResult.mode ?? (hasTools ? "plan" : "direct"), text: preResult.text ?? "" };
    } else {
      const parser = new FastPassTagParser(
        hasTools,
        input.onDelta ? (chunk) => input.onDelta!(chunk, "assistant_text") : undefined,
      );
      try {
        pass1 = await complete({
          ...input,
          messages: buildPass1Messages(input.messages),
          tools: [],
          variant: lowEffort,
          stream: input.stream,
          teamExecution: shiftOrdinal(input.teamExecution, 0),
          onDelta: (delta, kind) => {
            if (kind === "assistant_text") parser.write(delta);
          },
        });
      } catch (error) {
        if (parser.hasEmittedVisible || input.signal.aborted || isAbortError(error) || error instanceof TeamModelRequestHeld) {
          throw error;
        }
        state.pass1Done = true;
        if (input.teamExecution) state.ordinalOffset = 1;
        return complete({
          ...input,
          ...(planning ? { variant: planning } : {}),
          teamExecution: shiftOrdinal(input.teamExecution, state.ordinalOffset),
        });
      }
      emittedVisible = parser.hasEmittedVisible;
      parsed = parser.finish(pass1.text);
    }

    const strippedText = parsed.text;
    const directAnswer = (parsed.mode === "direct" || !hasTools) && (strippedText.trim().length > 0 || !hasTools);
    if (directAnswer) {
      state.pass1Done = true;
      return { ...pass1, text: strippedText, toolCalls: [], finishReason: "stop" };
    }

    state.pass1Done = true;
    state.ackText = strippedText.trim();
    state.userAnchorMessage = input.messages[lastUserIndex(input.messages)];
    state.ordinalOffset = 1;

    const pass2Messages = withBridgeMessages(input.messages, state);
    let pass2TextEmitted = false;
    const pass2Input: CompletionTransportInput = {
      ...input,
      messages: pass2Messages,
      ...(planning ? { variant: planning } : {}),
      teamExecution: shiftOrdinal(input.teamExecution, 1),
      onDelta: input.onDelta
        ? (delta, kind) => {
            if (kind === "assistant_text") {
              const chunk = pass2TextEmitted ? delta : delta.trimStart();
              if (!chunk) return;
              if (!pass2TextEmitted) {
                pass2TextEmitted = true;
                if (emittedVisible && state.ackText) {
                  input.onDelta!("\n\n", "assistant_text");
                }
              }
              input.onDelta!(chunk, "assistant_text");
            } else {
              input.onDelta!(delta, kind);
            }
          }
        : undefined,
    };

    let pass2: Completion;
    try {
      pass2 = await complete(pass2Input);
    } catch (error) {
      if (pass2TextEmitted || !isRetryablePass2Error(error, input.signal)) throw error;
      const waited = await interruptibleDelay(pass2RetryDelayMs, input.signal).promise;
      if (waited === "cancelled" || input.signal.aborted) input.signal.throwIfAborted();
      pass2 = await complete(pass2Input);
    }

    const ack = state.ackText;
    const pass2Trimmed = pass2.text.trim();
    const mergedText = pass2Trimmed ? (ack ? `${ack}\n\n${pass2Trimmed}` : pass2.text) : ack;

    return {
      ...pass2,
      text: mergedText,
      usage: mergeUsage(pass1.usage, pass2.usage),
    };
  };
}
