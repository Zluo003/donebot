import type { Completion, CompletionTransportInput, OpenAIChatMessage } from "../drivers/openai-chat.ts";
import { ChatProtocolError } from "../drivers/openai-chat-protocol.ts";
import { classifyError, interruptibleDelay } from "../drivers/retry.ts";
import { lowestDoneBotReasoningEffort, planningDoneBotReasoningEffort } from "./capabilities.ts";
import { PET_BRIEF_CONTEXT } from "./pet-brief.ts";
import { TeamModelRequestHeld } from "./team-model-gateway.ts";
import type { TeamModelRequestContext } from "./team-requests.ts";

export interface CoordinatorTurnState {
  ackText?: string;
  userAnchorMessage?: OpenAIChatMessage;
  ordinalOffset: number;
  pass1Done: boolean;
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

function buildPass1Messages(messages: readonly OpenAIChatMessage[]): OpenAIChatMessage[] {
  const result: OpenAIChatMessage[] = [];
  for (const message of messages) {
    if (message.role === "system" && typeof message.content === "string") {
      const cleaned = stripPetBrief(message.content);
      if (cleaned !== message.content) {
        if (cleaned.trim()) result.push({ ...message, content: cleaned });
      } else {
        result.push(message);
      }
      continue;
    }
    if (message.role === "user") {
      if (typeof message.content === "string" && message.content.includes(PET_BRIEF_TRIMMED)) {
        result.push({ ...message, content: stripPetBrief(message.content) });
        continue;
      }
      if (Array.isArray(message.content) && message.content.some(part => part.type === "text" && part.text.includes(PET_BRIEF_TRIMMED))) {
        result.push({
          ...message,
          content: message.content.map(part => (part.type === "text" ? { ...part, text: stripPetBrief(part.text) } : part)),
        });
        continue;
      }
    }
    result.push(message);
  }
  const insertAt = result.findIndex(message => message.role !== "system");
  const fastSystem: OpenAIChatMessage = { role: "system", content: COORDINATOR_FAST_PASS_PROMPT };
  if (insertAt === -1) result.push(fastSystem);
  else result.splice(insertAt, 0, fastSystem);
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
    const parser = new FastPassTagParser(
      hasTools,
      input.onDelta ? (chunk) => input.onDelta!(chunk, "assistant_text") : undefined,
    );

    let pass1: Completion;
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

    const parsed = parser.finish(pass1.text);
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
                if (parser.hasEmittedVisible && state.ackText) {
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
