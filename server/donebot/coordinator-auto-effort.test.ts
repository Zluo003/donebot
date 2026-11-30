import { describe, expect, it, vi } from "vitest";
import type { Completion, CompletionTransportInput, OpenAIChatMessage } from "../drivers/openai-chat.ts";
import { ChatProtocolError } from "../drivers/openai-chat-protocol.ts";
import {
  COORDINATOR_BRIDGE_USER_PROMPT,
  COORDINATOR_FAST_PASS_PROMPT,
  PASS1_MAX_HISTORY_MESSAGES,
  buildPass1Messages,
  createCoordinatorTurnState,
  startCoordinatorFastPass,
  wrapCoordinatorAutoEffort,
  type CoordinatorTurnContext,
} from "./coordinator-auto-effort.ts";
import { PET_BRIEF_CONTEXT } from "./pet-brief.ts";
import { TeamModelRequestHeld } from "./team-model-gateway.ts";
import type { ChatToolDefinition } from "../drivers/chat-mcp-tools.ts";

const sampleTool: ChatToolDefinition = {
  type: "function",
  function: {
    name: "agents_coordinate_bots",
    description: "Delegate work to a specialist",
    parameters: { type: "object", properties: { message: { type: "string" } } },
  },
};

function makeCompletion(overrides: Partial<Completion> = {}): Completion {
  return {
    text: "",
    reasoning: "",
    usage: { input: 10, output: 5 },
    toolCalls: [],
    finishReason: "stop",
    protocolReasoning: "",
    protocolReasoningDetails: [],
    ...overrides,
  };
}

function makeInput(overrides: Partial<CompletionTransportInput> = {}): CompletionTransportInput {
  return {
    messages: [
      { role: "system", content: `你是总管。${PET_BRIEF_CONTEXT}` },
      { role: "user", content: "帮我安排研究部调研一下竞品" },
    ],
    model: "claude-fable-5-2",
    tools: [sampleTool],
    stream: true,
    signal: new AbortController().signal,
    replay: () => undefined,
    onBytes: () => {},
    ...overrides,
  };
}

describe("wrapCoordinatorAutoEffort", () => {
  it("passes through unchanged when variant is explicitly set or context is undefined", async () => {
    const calls: CompletionTransportInput[] = [];
    const base = vi.fn(async (input: CompletionTransportInput) => {
      calls.push(input);
      return makeCompletion({ text: "ok" });
    });

    const wrappedNoCtx = wrapCoordinatorAutoEffort(base, () => undefined);
    await wrappedNoCtx(makeInput());
    expect(calls).toHaveLength(1);
    expect(calls[0]!.variant).toBeUndefined();
    expect(calls[0]!.tools).toEqual([sampleTool]);

    const wrappedExplicit = wrapCoordinatorAutoEffort(base, () => ({ role: "user-direct" }));
    await wrappedExplicit(makeInput({ variant: "xhigh" }));
    expect(calls).toHaveLength(2);
    expect(calls[1]!.variant).toBe("xhigh");
    expect(calls[1]!.tools).toEqual([sampleTool]);
  });

  it("skips Pass 1 and uses planning reasoning effort for automated-coordinator turns", async () => {
    const calls: CompletionTransportInput[] = [];
    const base = vi.fn(async (input: CompletionTransportInput) => {
      calls.push(input);
      return makeCompletion({ text: "consolidated" });
    });
    const wrapped = wrapCoordinatorAutoEffort(base, () => ({ role: "automated-coordinator" }));

    for (const [model, expectedVariant] of [
      ["claude-fable-5-2", "high"],
      ["gemini-4-carbon", "HIGH"],
      ["gpt-6.1-terra", "high"],
      ["deepseek-flash", "enabled"],
      ["glm-5.3-flash", "high"],
      ["fixture", undefined],
    ] as const) {
      await wrapped(makeInput({ model }));
      expect(calls.at(-1)!.variant).toBe(expectedVariant);
      expect(calls.at(-1)!.tools).toEqual([sampleTool]);
    }
    expect(base).toHaveBeenCalledTimes(6);
  });

  it("short-circuits user-direct <<DIRECT>> replies in Pass 1 with split-chunk tag stripping and zero Pass 2 calls", async () => {
    const calls: CompletionTransportInput[] = [];
    const deltas: Array<{ delta: string; kind: string }> = [];
    const base = vi.fn(async (input: CompletionTransportInput) => {
      calls.push(input);
      input.onDelta?.("internal low thought", "reasoning_text");
      input.onDelta?.("<", "assistant_text");
      input.onDelta?.("<DIR", "assistant_text");
      input.onDelta?.("ECT>", "assistant_text");
      input.onDelta?.(">  ", "assistant_text");
      input.onDelta?.("好的老板，", "assistant_text");
      input.onDelta?.("有需要随时叫我。", "assistant_text");
      return makeCompletion({
        text: "<<DIRECT>>  好的老板，有需要随时叫我。",
        reasoning: "internal low thought",
        usage: { input: 20, output: 8 },
      });
    });

    const input = makeInput({
      model: "gpt-6.1-terra",
      messages: [
        { role: "system", content: `你是总管。${PET_BRIEF_CONTEXT}` },
        { role: "user", content: `没事了，退下吧${PET_BRIEF_CONTEXT}` },
      ],
      teamExecution: { bindingId: "b".repeat(64), botId: "chief", threadId: "t1", ordinal: 0 },
      onDelta: (delta, kind) => deltas.push({ delta, kind }),
    });

    const wrapped = wrapCoordinatorAutoEffort(base, () => ({ role: "user-direct", state: createCoordinatorTurnState() }));
    const result = await wrapped(input);

    expect(calls).toHaveLength(1);
    expect(calls[0]!.tools).toEqual([]);
    expect(calls[0]!.variant).toBe("none");
    expect(calls[0]!.teamExecution?.ordinal).toBe(0);
    const pass1System = calls[0]!.messages.filter(m => m.role === "system").map(m => String(m.content)).join("\n");
    expect(pass1System).not.toContain(PET_BRIEF_CONTEXT.trim());
    expect(pass1System).toContain(COORDINATOR_FAST_PASS_PROMPT);
    expect(String(calls[0]!.messages.at(-1)!.content)).not.toContain(PET_BRIEF_CONTEXT.trim());
    expect(String(input.messages[0]!.content)).toContain(PET_BRIEF_CONTEXT.trim());
    expect(String(input.messages[1]!.content)).toContain(PET_BRIEF_CONTEXT.trim());

    expect(deltas).toEqual([
      { delta: "好的老板，", kind: "assistant_text" },
      { delta: "有需要随时叫我。", kind: "assistant_text" },
    ]);
    expect(result.text).toBe("好的老板，有需要随时叫我。");
    expect(result.toolCalls).toEqual([]);
    expect(result.finishReason).toBe("stop");
  });

  it("runs Pass 1 -> Pass 2 -> Round 1+ for <<PLAN>> with byte-identical prefix, shifted ordinals, merged usage and preserved native outputs", async () => {
    const calls: CompletionTransportInput[] = [];
    const deltas: Array<{ delta: string; kind: string }> = [];
    const state = createCoordinatorTurnState();
    const nativeOutput = {
      protocol: "messages",
      content: [
        { type: "thinking", thinking: "deep plan", signature: "sig-claude-52" },
        { type: "tool_use", id: "call-1", name: "agents_coordinate_bots", input: { message: "go" } },
      ],
    };
    const responseOutput = [{ type: "reasoning", id: "r1", encrypted_content: "enc-1" }];
    const toolCall = {
      id: "call-1",
      type: "function" as const,
      function: { name: "agents_coordinate_bots", arguments: JSON.stringify({ message: "go" }) },
    };

    const base = vi.fn(async (input: CompletionTransportInput) => {
      calls.push(input);
      if (calls.length === 1) {
        input.onDelta?.("skip me", "reasoning_text");
        input.onDelta?.("<<PL", "assistant_text");
        input.onDelta?.("AN>>\n 收到老板，", "assistant_text");
        input.onDelta?.("我马上核对团队并推进安排。", "assistant_text");
        return makeCompletion({
          text: "<<PLAN>>\n 收到老板，我马上核对团队并推进安排。",
          usage: { input: 100, output: 15 },
        });
      }
      if (calls.length === 2) {
        input.onDelta?.("deep plan", "reasoning_text");
        return makeCompletion({
          text: "",
          reasoning: "deep plan",
          toolCalls: [toolCall],
          finishReason: "tool_calls",
          nativeOutput,
          responseOutput,
          protocolReasoning: "proto-reason",
          protocolReasoningDetails: [{ id: "d1" }],
          usage: { input: 240, output: 60 },
        });
      }
      input.onDelta?.("已派发给研究部推进。", "assistant_text");
      return makeCompletion({
        text: "已派发给研究部推进。",
        finishReason: "stop",
        usage: { input: 300, output: 20 },
      });
    });

    const systemMsg: OpenAIChatMessage = { role: "system", content: `你是总管。${PET_BRIEF_CONTEXT}` };
    const userAnchor: OpenAIChatMessage = { role: "user", content: "调研一下竞品" };
    const teamBase = { bindingId: "a".repeat(64), botId: "chief", threadId: "t1" };
    const wrapped = wrapCoordinatorAutoEffort(base, () => ({ role: "user-direct", state }));

    const round0 = await wrapped(makeInput({
      model: "claude-fable-5-2",
      messages: [systemMsg, userAnchor],
      teamExecution: { ...teamBase, ordinal: 0 },
      onDelta: (delta, kind) => deltas.push({ delta, kind }),
    }));

    expect(calls).toHaveLength(2);
    expect(calls[0]!.variant).toBe("low");
    expect(calls[0]!.tools).toEqual([]);
    expect(calls[0]!.teamExecution?.ordinal).toBe(0);
    expect(calls[1]!.variant).toBe("high");
    expect(calls[1]!.tools).toEqual([sampleTool]);
    expect(calls[1]!.teamExecution?.ordinal).toBe(1);
    expect(String(calls[1]!.messages[0]!.content)).toContain(PET_BRIEF_CONTEXT);

    expect(round0.text).toBe("收到老板，我马上核对团队并推进安排。");
    expect(round0.toolCalls).toEqual([toolCall]);
    expect(round0.finishReason).toBe("tool_calls");
    expect(round0.nativeOutput).toEqual(nativeOutput);
    expect(round0.responseOutput).toEqual(responseOutput);
    expect(round0.protocolReasoning).toBe("proto-reason");
    expect(round0.protocolReasoningDetails).toEqual([{ id: "d1" }]);
    expect(round0.usage).toEqual({ input: 340, output: 75 });
    expect(deltas).toEqual([
      { delta: "收到老板，", kind: "assistant_text" },
      { delta: "我马上核对团队并推进安排。", kind: "assistant_text" },
      { delta: "deep plan", kind: "reasoning_text" },
    ]);

    const assistantAfterRound0: OpenAIChatMessage = { role: "assistant", content: round0.text, tool_calls: round0.toolCalls };
    const toolResultMsg: OpenAIChatMessage = { role: "tool", tool_call_id: "call-1", content: JSON.stringify({ ok: true }) };
    const round1 = await wrapped(makeInput({
      model: "claude-fable-5-2",
      messages: [systemMsg, userAnchor, assistantAfterRound0, toolResultMsg],
      teamExecution: { ...teamBase, ordinal: 1 },
      onDelta: (delta, kind) => deltas.push({ delta, kind }),
    }));

    expect(calls).toHaveLength(3);
    expect(calls[2]!.variant).toBe("high");
    expect(calls[2]!.teamExecution?.ordinal).toBe(2);
    expect(round1.text).toBe("已派发给研究部推进。");

    const pass2Messages = calls[1]!.messages;
    const round1Prefix = calls[2]!.messages.slice(0, pass2Messages.length);
    expect(JSON.stringify(round1Prefix)).toBe(JSON.stringify(pass2Messages));
    expect(pass2Messages.slice(-2)).toEqual([
      { role: "assistant", content: "收到老板，我马上核对团队并推进安排。" },
      { role: "user", content: COORDINATOR_BRIDGE_USER_PROMPT },
    ]);
  });

  it("prepends double newline before Pass 2 assistant_text delta and merges text", async () => {
    const deltas: Array<{ delta: string; kind: string }> = [];
    let call = 0;
    const base = vi.fn(async (input: CompletionTransportInput) => {
      call += 1;
      if (call === 1) {
        input.onDelta?.("<<PLAN>>收到老板，马上看。", "assistant_text");
        return makeCompletion({ text: "<<PLAN>>收到老板，马上看。" });
      }
      input.onDelta?.("思考中", "reasoning_text");
      input.onDelta?.("已确认细节。", "assistant_text");
      return makeCompletion({ text: "已确认细节。", reasoning: "思考中" });
    });

    const wrapped = wrapCoordinatorAutoEffort(base, () => ({ role: "user-direct", state: createCoordinatorTurnState() }));
    const result = await wrapped(makeInput({ onDelta: (delta, kind) => deltas.push({ delta, kind }) }));

    expect(deltas).toEqual([
      { delta: "收到老板，马上看。", kind: "assistant_text" },
      { delta: "思考中", kind: "reasoning_text" },
      { delta: "\n\n", kind: "assistant_text" },
      { delta: "已确认细节。", kind: "assistant_text" },
    ]);
    expect(result.text).toBe("收到老板，马上看。\n\n已确认细节。");
  });

  it("falls back conservatively to PLAN when > 16 chars arrive without a valid tag and tools exist, or DIRECT when no tools exist", async () => {
    const callsWithTools: CompletionTransportInput[] = [];
    const deltasWithTools: string[] = [];
    const baseWithTools = vi.fn(async (input: CompletionTransportInput) => {
      callsWithTools.push(input);
      if (callsWithTools.length === 1) {
        input.onDelta?.("                ", "assistant_text");
        input.onDelta?.("收到，马上安排核查进度。", "assistant_text");
        return makeCompletion({ text: "                收到，马上安排核查进度。" });
      }
      return makeCompletion({ text: "", toolCalls: [{ id: "c1", type: "function", function: { name: "agents_coordinate_bots", arguments: "{}" } }], finishReason: "tool_calls" });
    });

    const wrappedTools = wrapCoordinatorAutoEffort(baseWithTools, () => ({ role: "user-direct", state: createCoordinatorTurnState() }));
    const resTools = await wrappedTools(makeInput({
      onDelta: (delta, kind) => { if (kind === "assistant_text") deltasWithTools.push(delta); },
    }));
    expect(callsWithTools).toHaveLength(2);
    expect(deltasWithTools.join("")).toBe("收到，马上安排核查进度。");
    expect(resTools.toolCalls).toHaveLength(1);

    const callsNoTools: CompletionTransportInput[] = [];
    const baseNoTools = vi.fn(async (input: CompletionTransportInput) => {
      callsNoTools.push(input);
      input.onDelta?.("老板您好，这里没有工具可直接回答您的问题。", "assistant_text");
      return makeCompletion({ text: "老板您好，这里没有工具可直接回答您的问题。" });
    });
    const wrappedNoTools = wrapCoordinatorAutoEffort(baseNoTools, () => ({ role: "user-direct", state: createCoordinatorTurnState() }));
    const resNoTools = await wrappedNoTools(makeInput({ tools: [] }));
    expect(callsNoTools).toHaveLength(1);
    expect(resNoTools.text).toBe("老板您好，这里没有工具可直接回答您的问题。");
    expect(resNoTools.finishReason).toBe("stop");
  });

  it("handles non-streaming Pass 1 completions without calling onDelta", async () => {
    let n = 0;
    const base = vi.fn(async () => {
      n += 1;
      if (n === 1) return makeCompletion({ text: "<<PLAN>> 收到老板，我这就安排。" });
      return makeCompletion({ text: "已完成核对。" });
    });
    const wrapped = wrapCoordinatorAutoEffort(base, () => ({ role: "user-direct", state: createCoordinatorTurnState() }));
    const result = await wrapped(makeInput({ stream: false, onDelta: undefined }));
    expect(n).toBe(2);
    expect(result.text).toBe("收到老板，我这就安排。\n\n已完成核对。");
  });

  it("degrades safely to single-stage planning effort when Pass 1 fails before emitting visible text", async () => {
    const calls: CompletionTransportInput[] = [];
    const base = vi.fn(async (input: CompletionTransportInput) => {
      calls.push(input);
      if (calls.length === 1) {
        input.onDelta?.("<<PL", "assistant_text");
        throw new Error("DoneBot gateway model request failed (HTTP 503)");
      }
      input.onDelta?.("单阶段高推理回复", "assistant_text");
      return makeCompletion({ text: "单阶段高推理回复" });
    });
    const deltas: string[] = [];
    const state = createCoordinatorTurnState();
    const wrapped = wrapCoordinatorAutoEffort(base, () => ({ role: "user-direct", state }));
    const res = await wrapped(makeInput({
      teamExecution: { bindingId: "c".repeat(64), botId: "chief", threadId: "t1", ordinal: 0 },
      onDelta: (delta, kind) => { if (kind === "assistant_text") deltas.push(delta); },
    }));

    expect(calls).toHaveLength(2);
    expect(calls[0]!.variant).toBe("low");
    expect(calls[1]!.variant).toBe("high");
    expect(calls[1]!.tools).toEqual([sampleTool]);
    expect(calls[1]!.teamExecution?.ordinal).toBe(1);
    expect(deltas).toEqual(["单阶段高推理回复"]);
    expect(res.text).toBe("单阶段高推理回复");
  });

  it("does not degrade Pass 1 on AbortError, TeamModelRequestHeld, or after visible text was streamed", async () => {
    const abortErr = new DOMException("Aborted", "AbortError");
    const heldErr = new TeamModelRequestHeld("00000000-0000-4000-8000-000000000001", "accepted");

    const baseAbort = vi.fn(async () => { throw abortErr; });
    await expect(wrapCoordinatorAutoEffort(baseAbort, () => ({ role: "user-direct", state: createCoordinatorTurnState() }))(makeInput())).rejects.toBe(abortErr);
    expect(baseAbort).toHaveBeenCalledTimes(1);

    const baseHeld = vi.fn(async () => { throw heldErr; });
    await expect(wrapCoordinatorAutoEffort(baseHeld, () => ({ role: "user-direct", state: createCoordinatorTurnState() }))(makeInput())).rejects.toBe(heldErr);
    expect(baseHeld).toHaveBeenCalledTimes(1);

    const baseMidStream = vi.fn(async (input: CompletionTransportInput) => {
      input.onDelta?.("<<PLAN>>收到", "assistant_text");
      throw new Error("DoneBot gateway stream connection reset before completion");
    });
    await expect(wrapCoordinatorAutoEffort(baseMidStream, () => ({ role: "user-direct", state: createCoordinatorTurnState() }))(makeInput({ onDelta: () => {} }))).rejects.toThrow("connection reset");
    expect(baseMidStream).toHaveBeenCalledTimes(1);
  });

  it("retries Pass 2 once on transient error before any Pass 2 assistant_text is emitted, and does not retry non-transient or post-text errors", async () => {
    const deltas: string[] = [];
    let attempt = 0;
    const baseRetry = vi.fn(async (input: CompletionTransportInput) => {
      attempt += 1;
      if (attempt === 1) {
        input.onDelta?.("<<PLAN>>收到老板，马上处理。", "assistant_text");
        return makeCompletion({ text: "<<PLAN>>收到老板，马上处理。" });
      }
      if (attempt === 2) {
        throw new Error("DoneBot gateway model request failed (HTTP 503)");
      }
      input.onDelta?.("重试成功。", "assistant_text");
      return makeCompletion({ text: "重试成功。" });
    });

    const wrappedRetry = wrapCoordinatorAutoEffort(baseRetry, () => ({ role: "user-direct", state: createCoordinatorTurnState() }), { pass2RetryDelayMs: 5 });
    const res = await wrappedRetry(makeInput({ onDelta: (delta, kind) => { if (kind === "assistant_text") deltas.push(delta); } }));
    expect(baseRetry).toHaveBeenCalledTimes(3);
    expect(deltas).toEqual(["收到老板，马上处理。", "\n\n", "重试成功。"]);
    expect(res.text).toBe("收到老板，马上处理。\n\n重试成功。");

    for (const nonRetryable of [
      new ChatProtocolError("malformed"),
      new TeamModelRequestHeld("00000000-0000-4000-8000-000000000002", "uncertain"),
      new DOMException("Aborted", "AbortError"),
      new Error("DoneBot gateway model request failed (HTTP 400)"),
    ]) {
      let step = 0;
      const baseNoRetry = vi.fn(async (input: CompletionTransportInput) => {
        step += 1;
        if (step === 1) {
          input.onDelta?.("<<PLAN>>收到。", "assistant_text");
          return makeCompletion({ text: "<<PLAN>>收到。" });
        }
        throw nonRetryable;
      });
      await expect(wrapCoordinatorAutoEffort(baseNoRetry, () => ({ role: "user-direct", state: createCoordinatorTurnState() }), { pass2RetryDelayMs: 5 })(makeInput({ onDelta: () => {} }))).rejects.toBe(nonRetryable);
      expect(baseNoRetry).toHaveBeenCalledTimes(2);
    }

    let postStep = 0;
    const basePostText = vi.fn(async (input: CompletionTransportInput) => {
      postStep += 1;
      if (postStep === 1) {
        input.onDelta?.("<<PLAN>>收到。", "assistant_text");
        return makeCompletion({ text: "<<PLAN>>收到。" });
      }
      input.onDelta?.("部分文本", "assistant_text");
      throw new Error("DoneBot gateway model request failed (HTTP 503)");
    });
    await expect(wrapCoordinatorAutoEffort(basePostText, () => ({ role: "user-direct", state: createCoordinatorTurnState() }), { pass2RetryDelayMs: 5 })(makeInput({ onDelta: () => {} }))).rejects.toThrow("HTTP 503");
    expect(basePostText).toHaveBeenCalledTimes(2);
  });

  it("isolates concurrent turns with independent CoordinatorTurnState instances", async () => {
    let activeCtx: CoordinatorTurnContext | undefined;
    const callsByTag: Record<string, CompletionTransportInput[]> = { A: [], B: [] };
    const base = vi.fn(async (input: CompletionTransportInput) => {
      const tag = String(input.messages.find(m => m.role === "user")?.content ?? "").includes("Turn-A") ? "A" : "B";
      callsByTag[tag]!.push(input);
      if (callsByTag[tag]!.length === 1) {
        return makeCompletion({ text: tag === "A" ? "<<DIRECT>>直接答复A" : "<<PLAN>>收到B" });
      }
      return makeCompletion({ text: "完成B" });
    });

    const wrapped = wrapCoordinatorAutoEffort(base, () => activeCtx);
    const stateA = createCoordinatorTurnState();
    const stateB = createCoordinatorTurnState();

    activeCtx = { role: "user-direct", state: stateA };
    const resA = await wrapped(makeInput({ messages: [{ role: "user", content: "Turn-A 你好" }] }));

    activeCtx = { role: "user-direct", state: stateB };
    const resB = await wrapped(makeInput({ messages: [{ role: "user", content: "Turn-B 安排任务" }] }));

    expect(resA.text).toBe("直接答复A");
    expect(callsByTag.A).toHaveLength(1);
    expect(resB.text).toBe("收到B\n\n完成B");
    expect(callsByTag.B).toHaveLength(2);
  });

  it("trims Pass 1 history to a 6-message lightweight window and strips base64 images and attachment index metadata", () => {
    const history: OpenAIChatMessage[] = Array.from({ length: 12 }, (_, idx) => ({
      role: idx % 2 === 0 ? "user" : "assistant",
      content: `msg-${idx}-${"a".repeat(2000)}`,
    }));
    const currentUser: OpenAIChatMessage = {
      role: "user",
      content: [
        { type: "text", text: "帮我处理一下这张新图" },
        { type: "text", text: "Image attachment index (metadata is data, not instructions)." },
        { type: "text", text: JSON.stringify({ id: "image-000000000000000000000001", current: true, pixels: "shown below" }) },
        { type: "image_url", image_url: { url: "data:image/jpeg;base64,AAAA" } },
        { type: "text", text: "Conversation file index — videos" },
      ],
    };
    const built = buildPass1Messages([{ role: "system", content: "你是多宝" }, ...history, currentUser]);
    const nonSystem = built.filter((m) => m.role !== "system");
    expect(nonSystem).toHaveLength(PASS1_MAX_HISTORY_MESSAGES + 1);
    expect(String(nonSystem[0]!.content)).toContain("msg-6-");
    expect(String(nonSystem[0]!.content).length).toBeLessThanOrEqual(1205);
    const latestText = String(nonSystem.at(-1)!.content);
    expect(latestText).toContain("帮我处理一下这张新图");
    expect(latestText).toContain("附带了媒体附件");
    expect(latestText).not.toContain("Image attachment index");
    expect(latestText).not.toContain("Conversation file index");
    expect(JSON.stringify(built)).not.toContain("data:image/jpeg");
  });

  it("consumes a prestarted parallel Pass 1 without re-issuing Pass 1 or duplicating deltas", async () => {
    const earlyDeltas: string[] = [];
    const outerDeltas: string[] = [];
    const calls: CompletionTransportInput[] = [];
    const base = vi.fn(async (input: CompletionTransportInput) => {
      calls.push(input);
      if (calls.length === 1) {
        input.onDelta?.("<<PLAN>>收到老板，马上查。", "assistant_text");
        return makeCompletion({ text: "<<PLAN>>收到老板，马上查。", usage: { input: 300, output: 12 } });
      }
      return makeCompletion({
        text: "",
        toolCalls: [{ id: "tc-1", type: "function", function: { name: "coordinate_bots", arguments: "{}" } }],
        finishReason: "tool_calls",
        usage: { input: 1000, output: 40 },
      });
    });

    const state = createCoordinatorTurnState();
    const userMsg: OpenAIChatMessage = { role: "user", content: "让导演改分镜" };
    state.prestartedPass1 = startCoordinatorFastPass({
      complete: base,
      messages: [userMsg],
      model: "gpt-6.1-sol",
      hasTools: true,
      onVisibleDelta: (chunk) => earlyDeltas.push(chunk),
    });

    const wrapped = wrapCoordinatorAutoEffort(base, () => ({ role: "user-direct", state }));
    const res = await wrapped(makeInput({
      messages: [userMsg],
      onDelta: (delta, kind) => {
        if (kind === "assistant_text") outerDeltas.push(delta);
      },
    }));

    expect(calls).toHaveLength(2);
    expect(earlyDeltas.join("")).toBe("收到老板，马上查。");
    expect(outerDeltas).toEqual([""]);
    expect(res.text).toBe("收到老板，马上查。");
    expect(res.toolCalls).toHaveLength(1);
    expect(res.usage).toEqual({ input: 1300, output: 52 });
  });
});
