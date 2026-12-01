import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setLocale } from "@/lib/i18n";
import { createPetTurnSpeechQueue, type PetTurnSpeechSpeakResult } from "./pet-stream-speech";
import { createPetTtsPlayer } from "./pet-tts";

interface DeferredSpeak {
  text: string;
  resolve: (result: PetTurnSpeechSpeakResult) => void;
}

function createControlledHarness(opts?: { wantVoice?: () => boolean; isBargeIn?: () => boolean }) {
  const bubbles: Array<{ text: string; kind: "reply" | "error" }> = [];
  const spoken: string[] = [];
  const pending: DeferredSpeak[] = [];
  const onStartSpeaking = vi.fn();
  const onAllFinished = vi.fn();
  const onSpeakFailure = vi.fn();
  const stop = vi.fn(() => {
    const active = pending.shift();
    active?.resolve({ ok: false, interrupted: true });
  });
  const speak = vi.fn((text: string) => new Promise<PetTurnSpeechSpeakResult>((resolve) => {
    spoken.push(text);
    pending.push({ text, resolve });
  }));

  const queue = createPetTurnSpeechQueue({
    onShowBubble: (text, kind) => bubbles.push({ text, kind }),
    speak,
    stop,
    onStartSpeaking,
    onAllFinished,
    onSpeakFailure,
    isBargeIn: opts?.isBargeIn ?? (() => false),
    wantVoice: opts?.wantVoice ?? (() => true),
  });

  const finishNext = async (result: PetTurnSpeechSpeakResult = { ok: true }) => {
    const next = pending.shift();
    if (!next) throw new Error("No active speak promise to resolve");
    next.resolve(result);
    await Promise.resolve();
    await Promise.resolve();
  };

  return { queue, bubbles, spoken, pending, speak, stop, onStartSpeaking, onAllFinished, onSpeakFailure, finishNext };
}

describe("createPetTurnSpeechQueue", () => {
  beforeEach(() => {
    setLocale("zh");
  });

  afterEach(() => {
    setLocale("en");
  });

  it("starts speaking the first completed sentence from deltas before item.completed or turn.completed", async () => {
    const h = createControlledHarness();

    h.queue.onDelta("item-1", "好的老板，");
    expect(h.spoken).toEqual([]);
    expect(h.bubbles).toEqual([]);
    expect(h.onStartSpeaking).not.toHaveBeenCalled();

    h.queue.onDelta("item-1", "我马上帮您安排。");
    expect(h.bubbles).toEqual([{ text: "好的老板，我马上帮您安排。", kind: "reply" }]);
    expect(h.onStartSpeaking).toHaveBeenCalledTimes(1);
    expect(h.spoken).toEqual(["好的老板，我马上帮您安排。"]);
    expect(h.onAllFinished).not.toHaveBeenCalled();

    await h.finishNext({ ok: true });
    expect(h.onAllFinished).not.toHaveBeenCalled();

    h.queue.onTurnCompleted(true);
    expect(h.onAllFinished).toHaveBeenCalledTimes(1);
    expect(h.onAllFinished).toHaveBeenCalledWith({ interruptedByBargeIn: false, spokeAny: true });
  });

  it("holds ultra-short punctuation fragments below 6 chars until enough content or a newline arrives", async () => {
    const h = createControlledHarness();

    h.queue.onDelta("item-1", "好的。");
    expect(h.spoken).toEqual([]);

    h.queue.onDelta("item-1", "我马上处理。");
    expect(h.spoken).toEqual(["好的。我马上处理。"]);

    await h.finishNext({ ok: true });
    h.queue.onDelta("item-2", "收到！\n");
    expect(h.spoken).toEqual(["好的。我马上处理。", "收到！"]);

    await h.finishNext({ ok: true });
    h.queue.onTurnCompleted(true);
    expect(h.onAllFinished).toHaveBeenCalledTimes(1);
  });

  it("plays queued sentences sequentially without interrupting the first sentence and waits for drain before onAllFinished", async () => {
    const h = createControlledHarness();

    h.queue.onDelta("item-1", "第一句话已经准备好播报了。第二句话紧接着流式到达！第三句在队列里等候；");
    expect(h.spoken).toEqual(["第一句话已经准备好播报了。"]);
    expect(h.stop).not.toHaveBeenCalled();
    expect(h.onStartSpeaking).toHaveBeenCalledTimes(1);

    h.queue.onTurnCompleted(true);
    expect(h.onAllFinished).not.toHaveBeenCalled();

    await h.finishNext({ ok: true });
    expect(h.spoken).toEqual(["第一句话已经准备好播报了。", "第二句话紧接着流式到达！"]);
    expect(h.bubbles.at(-1)).toEqual({ text: "第二句话紧接着流式到达！", kind: "reply" });
    expect(h.onAllFinished).not.toHaveBeenCalled();

    await h.finishNext({ ok: true });
    expect(h.spoken).toEqual([
      "第一句话已经准备好播报了。",
      "第二句话紧接着流式到达！",
      "第三句在队列里等候；",
    ]);
    expect(h.onAllFinished).not.toHaveBeenCalled();

    await h.finishNext({ ok: true });
    expect(h.onStartSpeaking).toHaveBeenCalledTimes(1);
    expect(h.onAllFinished).toHaveBeenCalledTimes(1);
    expect(h.onAllFinished).toHaveBeenCalledWith({ interruptedByBargeIn: false, spokeAny: true });
  });

  it("does not repeat the already-spoken prefix on item.completed and only speaks the unconsumed tail", async () => {
    const h = createControlledHarness();

    h.queue.onDelta("item-1", "好的老板，我马上安排。接下来同步");
    expect(h.spoken).toEqual(["好的老板，我马上安排。"]);

    h.queue.onItemCompleted("好的老板，我马上安排。接下来同步给导演");
    expect(h.spoken).toEqual(["好的老板，我马上安排。"]);

    await h.finishNext({ ok: true });
    expect(h.spoken).toEqual(["好的老板，我马上安排。", "接下来同步给导演"]);

    await h.finishNext({ ok: true });
    h.queue.onTurnCompleted(true);
    expect(h.onAllFinished).toHaveBeenCalledTimes(1);
  });

  it("deduplicates item.completed when all content was already streamed or only whitespace differed", async () => {
    const h = createControlledHarness();

    h.queue.onDelta("item-1", "  好的老板，我马上安排。");
    h.queue.onItemCompleted("好的老板，我马上安排。");
    h.queue.onTurnCompleted(true);

    await h.finishNext({ ok: true });
    expect(h.spoken).toEqual(["好的老板，我马上安排。"]);
    expect(h.onAllFinished).toHaveBeenCalledTimes(1);
  });

  it("plays dual-bubble same-turn replies in order whether bubble 2 arrives during or after bubble 1", async () => {
    // Timing A: bubble 2 arrives while bubble 1 is still speaking.
    const hA = createControlledHarness();
    hA.queue.onDelta("bubble-1", "好的老板，我马上查一下。");
    hA.queue.onItemCompleted("好的老板，我马上查一下。");
    hA.queue.onItemCompleted("已派发给导演处理，完成后向您汇报。");
    hA.queue.onTurnCompleted(true);

    expect(hA.spoken).toEqual(["好的老板，我马上查一下。"]);
    expect(hA.stop).not.toHaveBeenCalled();

    await hA.finishNext({ ok: true });
    expect(hA.spoken).toEqual([
      "好的老板，我马上查一下。",
      "已派发给导演处理，完成后向您汇报。",
    ]);
    expect(hA.onAllFinished).not.toHaveBeenCalled();

    await hA.finishNext({ ok: true });
    expect(hA.onAllFinished).toHaveBeenCalledTimes(1);

    // Timing B: bubble 1 finishes before bubble 2 starts streaming.
    const hB = createControlledHarness();
    hB.queue.onDelta("bubble-1", "好的老板，我马上安排。");
    hB.queue.onItemCompleted("好的老板，我马上安排。");
    await hB.finishNext({ ok: true });
    expect(hB.onAllFinished).not.toHaveBeenCalled();

    hB.queue.onDelta("bubble-2", "已派发给导演处理，完成后向您汇报。");
    hB.queue.onItemCompleted("已派发给导演处理，完成后向您汇报。");
    expect(hB.spoken).toEqual([
      "好的老板，我马上安排。",
      "已派发给导演处理，完成后向您汇报。",
    ]);
    expect(hB.onStartSpeaking).toHaveBeenCalledTimes(1);

    hB.queue.onTurnCompleted(true);
    await hB.finishNext({ ok: true });
    expect(hB.onAllFinished).toHaveBeenCalledTimes(1);
  });

  it("flushes previous item tail when itemId changes across deltas without item.completed", async () => {
    const h = createControlledHarness();

    h.queue.onDelta("item-1", "先帮您看一下");
    expect(h.spoken).toEqual([]);

    h.queue.onDelta("item-2", "已派发给专员处理。");
    expect(h.spoken).toEqual(["先帮您看一下"]);

    await h.finishNext({ ok: true });
    expect(h.spoken).toEqual(["先帮您看一下", "已派发给专员处理。"]);

    await h.finishNext({ ok: true });
    h.queue.onTurnCompleted(true);
    expect(h.onAllFinished).toHaveBeenCalledTimes(1);
  });

  it("aborts immediately on barge-in, clears queued segments, calls stop, and never fires onAllFinished", async () => {
    const h = createControlledHarness();

    h.queue.onDelta("item-1", "第一句话正在播报中。第二句话还在排队等待。");
    expect(h.spoken).toEqual(["第一句话正在播报中。"]);

    h.queue.abort();
    await Promise.resolve();
    await Promise.resolve();

    expect(h.stop).toHaveBeenCalledTimes(1);
    expect(h.spoken).toEqual(["第一句话正在播报中。"]);

    h.queue.onDelta("item-2", "被打断后不该再播报的内容。");
    h.queue.onItemCompleted("被打断后不该再播报的内容。");
    h.queue.onTurnCompleted(true, "兜底文本");
    await Promise.resolve();

    expect(h.spoken).toEqual(["第一句话正在播报中。"]);
    expect(h.onAllFinished).not.toHaveBeenCalled();
  });

  it("suppresses onAllFinished when aborted after turn.completed while remaining bubbles are still speaking", async () => {
    const h = createControlledHarness();

    h.queue.onDelta("item-1", "第一句正在播报中。第二句还在排队。");
    h.queue.onTurnCompleted(true);

    h.queue.abort();
    await Promise.resolve();
    await Promise.resolve();

    expect(h.stop).toHaveBeenCalledTimes(1);
    expect(h.spoken).toEqual(["第一句正在播报中。"]);
    expect(h.onAllFinished).not.toHaveBeenCalled();
  });

  it("propagates interruptedByBargeIn when speak returns interrupted while barge-in is active", async () => {
    let bargeIn = false;
    const h = createControlledHarness({ isBargeIn: () => bargeIn });

    h.queue.onDelta("item-1", "第一句话正在播报中。第二句话还在排队等待。");
    h.queue.onTurnCompleted(true);

    bargeIn = true;
    await h.finishNext({ ok: false, interrupted: true });

    expect(h.spoken).toEqual(["第一句话正在播报中。"]);
    expect(h.onAllFinished).toHaveBeenCalledTimes(1);
    expect(h.onAllFinished).toHaveBeenCalledWith({ interruptedByBargeIn: true, spokeAny: true });
  });

  it("updates bubbles without invoking TTS in text-only mode", () => {
    const h = createControlledHarness({ wantVoice: () => false });

    h.queue.onDelta("item-1", "好的老板，我马上处理。");
    h.queue.onItemCompleted("好的老板，我马上处理。完成后会通知您");
    h.queue.onTurnCompleted(true);

    expect(h.bubbles).toEqual([
      { text: "好的老板，我马上处理。", kind: "reply" },
      { text: "完成后会通知您", kind: "reply" },
    ]);
    expect(h.speak).not.toHaveBeenCalled();
    expect(h.onStartSpeaking).not.toHaveBeenCalled();
    expect(h.onAllFinished).toHaveBeenCalledTimes(1);
    expect(h.onAllFinished).toHaveBeenCalledWith({ interruptedByBargeIn: false, spokeAny: false });
  });

  it("handles fallback text, error text, empty turns, and avoids speaking raw code fences or lone punctuation", async () => {
    const hErr = createControlledHarness();
    hErr.queue.onTurnCompleted(false, undefined, "老板，刚才处理失败了。");
    expect(hErr.bubbles).toEqual([{ text: "老板，刚才处理失败了。", kind: "error" }]);
    expect(hErr.spoken).toEqual(["老板，刚才处理失败了。"]);
    await hErr.finishNext({ ok: true });
    expect(hErr.onAllFinished).toHaveBeenCalledWith({ interruptedByBargeIn: false, spokeAny: true });

    const hFallback = createControlledHarness();
    hFallback.queue.onTurnCompleted(true, "非流式兜底消息");
    expect(hFallback.spoken).toEqual(["非流式兜底消息"]);
    await hFallback.finishNext({ ok: true });
    expect(hFallback.onAllFinished).toHaveBeenCalledTimes(1);

    const hEmpty = createControlledHarness();
    hEmpty.queue.onTurnCompleted(true);
    expect(hEmpty.spoken).toEqual([]);
    expect(hEmpty.onAllFinished).toHaveBeenCalledWith({ interruptedByBargeIn: false, spokeAny: false });

    const hCode = createControlledHarness();
    hCode.queue.onDelta("item-1", "```ts\nconst a = 1;\n");
    expect(hCode.spoken).toEqual([]);
    hCode.queue.onDelta("item-1", "```\n好的老板，代码已经检查完毕。」");
    hCode.queue.onItemCompleted("```ts\nconst a = 1;\n```\n好的老板，代码已经检查完毕。」");
    hCode.queue.onTurnCompleted(true);
    expect(hCode.spoken).toEqual(["好的老板，代码已经检查完毕。"]);
    await hCode.finishNext({ ok: true });
    expect(hCode.onAllFinished).toHaveBeenCalledTimes(1);
  });
});

describe("createPetTtsPlayer short-sentence streaming", () => {
  it("streams uncached short phrases via /api/tts/stream while still serving pre-warmed cache and falling back cleanly", async () => {
    const urls: string[] = [];
    const warmBlob = new Blob(["RIFFwarm"], { type: "audio/wav" });
    const fallbackBlob = new Blob(["RIFFfallback"], { type: "audio/wav" });

    const fetchImpl = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      urls.push(url);
      const body = JSON.parse(String(init?.body ?? "{}")) as { text?: string };
      if (url === "/api/tts/stream") {
        if (body.text === "触发流式回退测试。") {
          return new Response("stream unavailable", { status: 503 });
        }
        return new Response(new ReadableStream({ start(c) { c.close(); } }), {
          status: 200,
          headers: { "content-type": "audio/pcm" },
        });
      }
      return new Response(body.text === "老板，我在。" ? warmBlob : fallbackBlob, {
        status: 200,
        headers: { "content-type": "audio/wav" },
      });
    });

    const playPcmStreamImpl = vi.fn(async () => true);
    const playBlobImpl = vi.fn(async () => true);
    const speakSystemImpl = vi.fn(async () => true);

    const player = createPetTtsPlayer({
      fetchImpl,
      playPcmStreamImpl,
      playBlobImpl,
      speakSystemImpl,
      preferStream: true,
    });

    // Short uncached phrase (11 chars <= 24) must go straight to /api/tts/stream.
    const shortRes = await player.speak("好的老板，我马上处理。");
    expect(shortRes.ok).toBe(true);
    expect(urls).toEqual(["/api/tts/stream"]);
    expect(playPcmStreamImpl).toHaveBeenCalledTimes(1);
    expect(playBlobImpl).not.toHaveBeenCalled();

    // Stream failure smoothly falls back to /api/tts/speak WAV blob.
    urls.length = 0;
    const fallbackRes = await player.speak("触发流式回退测试。");
    expect(fallbackRes.ok).toBe(true);
    expect(urls).toEqual(["/api/tts/stream", "/api/tts/speak"]);
    expect(playBlobImpl).toHaveBeenCalledTimes(1);

    // Pre-warmed phrase hits memory cache without calling /api/tts/stream.
    player.warmPhrases(["老板，我在。"]);
    await vi.waitFor(() => expect(urls).toContain("/api/tts/speak"));
    urls.length = 0;
    const cachedRes = await player.speak("老板，我在。");
    expect(cachedRes.ok).toBe(true);
    expect(urls).toEqual([]);
    expect(playBlobImpl).toHaveBeenCalledTimes(2);
  });
});
