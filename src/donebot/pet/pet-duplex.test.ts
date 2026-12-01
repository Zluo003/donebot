import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setLocale } from "@/lib/i18n";
import { createCloudSpeechBridge } from "@/donebot/voice/cloud-speech-bridge";
import type { MicCaptureHandle, MicChunk } from "@/donebot/voice/mic-capture";
import { ASR_SAMPLE_RATE } from "@/donebot/voice/pcm";
import type { WebSocketLike } from "@/donebot/voice/realtime-asr";
import { createPetTtsPlayer } from "./pet-tts";
import { createPetVoiceController } from "./pet-voice";

class MockWs implements WebSocketLike {
  readyState = 0;
  bufferedAmount = 0;
  binaryType = "arraybuffer";
  onopen: ((event: unknown) => void) | null = null;
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onerror: ((event: unknown) => void) | null = null;
  onclose: ((event: { code?: number; reason?: string; wasClean?: boolean }) => void) | null = null;
  sentText: Record<string, unknown>[] = [];
  sentBinary: Uint8Array[] = [];
  closed = false;

  constructor(readonly url: string) {}
  open() { this.readyState = 1; this.onopen?.({}); }
  receive(payload: Record<string, unknown>) { this.onmessage?.({ data: JSON.stringify(payload) }); }
  send(data: string | ArrayBuffer | ArrayBufferView) {
    if (typeof data === "string") this.sentText.push(JSON.parse(data) as Record<string, unknown>);
    else if (data instanceof ArrayBuffer) this.sentBinary.push(new Uint8Array(data));
    else this.sentBinary.push(new Uint8Array(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength)));
  }
  close(code = 1000, reason = "") {
    if (this.closed) return;
    this.closed = true;
    this.readyState = 3;
    this.onclose?.({ code, reason, wasClean: code === 1000 });
  }
}

function fakeMic() {
  let activeListener: ((chunk: MicChunk) => void) | null = null;
  let activeToken = 0;
  const startMic = vi.fn(async (cb: (chunk: MicChunk) => void): Promise<MicCaptureHandle> => {
    const myToken = ++activeToken;
    let myActive = true;
    activeListener = cb;
    return {
      stop: () => {
        if (!myActive) return;
        myActive = false;
        if (activeToken === myToken) activeListener = null;
      },
      isActive: () => myActive,
      setListener: (next) => {
        if (myActive && activeToken === myToken) activeListener = next;
      },
    };
  });
  const emit = (rms: number, durationMs = 80) => {
    const pcm = new Uint8Array(new ArrayBuffer(Math.round((ASR_SAMPLE_RATE * durationMs) / 1000) * 2));
    activeListener?.({ pcm, rms, durationMs });
  };
  return { startMic, emit, isActive: () => activeListener !== null };
}

describe("Pet quasi-full-duplex barge-in & native fallback", () => {
  beforeEach(() => {
    setLocale("zh");
  });

  afterEach(() => {
    vi.useRealTimers();
    setLocale("en");
  });

  it("cancels ongoing TTS playback and queued chunks on barge-in, hands off ASR to listening, and sends new utterance", async () => {
    vi.useFakeTimers();
    let now = 20_000;
    const mic = fakeMic();
    const sockets: MockWs[] = [];

    const cloudBridge = createCloudSpeechBridge({
      startMic: mic.startMic,
      createWebSocket: (url) => {
        const ws = new MockWs(url);
        sockets.push(ws);
        return ws;
      },
      now: () => now,
    });

    // Multi-chunk TTS playback that stays active until aborted by barge-in.
    let playAborted = false;
    const playPcmStreamImpl = vi.fn((_res: Response, signal: AbortSignal) => new Promise<boolean>((resolve) => {
      signal.addEventListener("abort", () => {
        playAborted = true;
        resolve(false);
      }, { once: true });
    }));
    const fetchImpl = vi.fn(async () => new Response(new ReadableStream({ start() {} }), {
      status: 200,
      headers: { "content-type": "audio/pcm", "x-audio-sample-rate": "24000" },
    }));
    const ttsPlayer = createPetTtsPlayer({ fetchImpl, playPcmStreamImpl, preferStream: true });

    const nativeBridge = {
      speechStart: vi.fn(),
      speechStop: vi.fn(),
      speechFinish: vi.fn(),
      onSpeechTranscript: vi.fn(() => () => {}),
      onSpeechEnd: vi.fn(() => () => {}),
      callActive: vi.fn(),
    };

    const utterances: string[] = [];
    const phases: string[] = [];
    let bargeInCount = 0;

    const ctrl = createPetVoiceController({
      bridge: () => nativeBridge,
      initialBotName: "多宝",
      initialCloudAsr: { available: true, wsPath: "/api/voice/asr" },
      cloudBridge,
      currentSpokenText: () => ttsPlayer.currentText(),
      onChange: (s) => phases.push(s.phase),
      onWakeDetected: vi.fn(),
      onBargeIn: () => {
        bargeInCount += 1;
        ttsPlayer.stop();
      },
      onUtterance: (text) => utterances.push(text),
    });

    // Start long multi-sentence TTS playback (triggers streaming PCM path).
    const longReply = "老板，今天的工作汇报内容比较长，首先是研发进度同步，其次是客户反馈汇总与下周安排。";
    ctrl.markWaking();
    ctrl.markSpeaking();
    const speakPromise = ttsPlayer.speak(longReply, { voiceId: "longanhuan_v3.1" });
    await Promise.resolve();
    await Promise.resolve();

    // Native speech helper is never invoked while cloud ASR is enabled.
    expect(nativeBridge.speechStart).not.toHaveBeenCalled();

    // During silent playback: 0 ASR WebSockets opened.
    for (let i = 0; i < 6; i += 1) {
      now += 80;
      mic.emit(0.003, 80);
    }
    expect(sockets).toHaveLength(0);

    // User interrupts mid-playback -> opens WS, cloud returns non-echo transcript -> barge-in stops TTS immediately!
    for (let i = 0; i < 3; i += 1) {
      now += 80;
      mic.emit(0.11, 80);
    }
    expect(sockets).toHaveLength(1);
    const ws = sockets[0]!;
    ws.open();
    ws.receive({ type: "transcript", sentenceId: 1, text: "先别念了，帮我发邮件", final: false });

    expect(bargeInCount).toBe(1);
    expect(playAborted).toBe(true);
    expect(ttsPlayer.isSpeaking()).toBe(false);
    expect(phases.at(-1)).toBe("listening");

    // Speak promise resolves cleanly as interrupted.
    const speakRes = await speakPromise;
    expect(speakRes).toEqual({ ok: false, interrupted: true });

    // Calling afterSpeaking now must NOT clobber the active barge-in listening phase.
    ctrl.afterSpeaking({ expectCommand: false });
    vi.advanceTimersByTime(400);
    expect(phases.at(-1)).toBe("listening");

    // Cloud finalizes user's interrupting command -> dispatched to chief coordinator!
    ws.receive({ type: "transcript", sentenceId: 1, text: "先别念了，帮我发邮件给产品经理", final: true });
    expect(utterances).toEqual(["先别念了，帮我发邮件给产品经理"]);

    ctrl.dispose();
  });

  it("falls back smoothly to native dictation when cloud ASR is disabled", () => {
    vi.useFakeTimers();
    const nativeBridge = {
      speechStart: vi.fn(),
      speechStop: vi.fn(),
      speechFinish: vi.fn(),
      onSpeechTranscript: vi.fn(() => () => {}),
      onSpeechEnd: vi.fn(() => () => {}),
      callActive: vi.fn(),
    };

    const ctrl = createPetVoiceController({
      bridge: () => nativeBridge,
      initialBotName: "多宝",
      initialCloudAsr: { available: false },
      onChange: () => {},
      onWakeDetected: () => {},
      onUtterance: () => {},
    });

    ctrl.setWakeEnabled(true);
    vi.advanceTimersByTime(400);
    expect(nativeBridge.speechStart).toHaveBeenCalledWith({});

    // In native half-duplex mode, markSpeaking mutes mic via speechStop.
    nativeBridge.speechStop.mockClear();
    ctrl.markSpeaking();
    expect(nativeBridge.speechStop).toHaveBeenCalled();

    ctrl.dispose();
  });

  it("never calls cloud ASR while inactive/standby or during passive announcements, and respects suspend()", async () => {
    vi.useFakeTimers();
    let now = 50_000;
    const mic = fakeMic();
    const sockets: MockWs[] = [];
    const cloudBridge = createCloudSpeechBridge({
      startMic: mic.startMic,
      createWebSocket: (url) => {
        const ws = new MockWs(url);
        sockets.push(ws);
        return ws;
      },
      now: () => now,
    });

    const nativeHooks: { onTranscript: ((line: { text?: string; final?: boolean }) => void) | null } = { onTranscript: null };
    const nativeBridge = {
      speechStart: vi.fn(),
      speechStop: vi.fn(),
      speechFinish: vi.fn(),
      onSpeechTranscript: vi.fn((cb: (line: { text?: string; final?: boolean }) => void) => {
        nativeHooks.onTranscript = cb;
        return () => { nativeHooks.onTranscript = null; };
      }),
      onSpeechEnd: vi.fn(() => () => {}),
      callActive: vi.fn(),
    };

    const wakeHits: string[] = [];
    const ctrl = createPetVoiceController({
      bridge: () => nativeBridge,
      initialBotName: "多宝",
      initialCloudAsr: { available: true, wsPath: "/api/voice/asr" },
      cloudBridge,
      onChange: () => {},
      onWakeDetected: ({ immediateCommand }) => wakeHits.push(immediateCommand),
      onUtterance: () => {},
    });

    // 1. Suspended pet (e.g. hidden / main window visible / screen locked): setWakeEnabled MUST NOT start any mic or cloud ASR.
    ctrl.suspend();
    ctrl.setWakeEnabled(true);
    ctrl.setCloudAsr({ available: true, wsPath: "/api/voice/asr" });
    vi.advanceTimersByTime(5_000);
    expect(nativeBridge.speechStart).not.toHaveBeenCalled();
    expect(mic.startMic).not.toHaveBeenCalled();
    expect(sockets).toHaveLength(0);

    // 2. Resume standby: uses ONLY local native on-device speech, NEVER opens cloud ASR WS!
    ctrl.resume();
    vi.advanceTimersByTime(400);
    expect(nativeBridge.speechStart).toHaveBeenCalledTimes(1);
    expect(mic.startMic).not.toHaveBeenCalled();
    expect(sockets).toHaveLength(0);

    // 3. Passive announcement (state.active === false) calling markSpeaking() MUST NOT arm cloud barge-in or open WS!
    ctrl.markSpeaking();
    await Promise.resolve();
    expect(mic.startMic).not.toHaveBeenCalled();
    expect(sockets).toHaveLength(0);

    // 4. After announcement ends, returns to local native standby (still 0 cloud ASR calls).
    ctrl.afterSpeaking({ expectCommand: false });
    vi.advanceTimersByTime(400);
    expect(nativeBridge.speechStart).toHaveBeenCalledTimes(2);
    expect(sockets).toHaveLength(0);

    // 5. Only once user explicitly activates pet via wake word -> cloud ASR activates on demand!
    nativeHooks.onTranscript?.({ text: "你好多宝", final: false });
    expect(wakeHits).toEqual([""]);
    ctrl.afterSpeaking({ expectCommand: true });
    vi.advanceTimersByTime(250);
    await Promise.resolve();
    expect(sockets).toHaveLength(1);

    ctrl.dispose();
  });

  it("prioritizes local Sherpa-ONNX KWS standby on Windows/macOS with 0 cloud WS calls, and falls back only to native speech on kws-unavailable", async () => {
    vi.useFakeTimers();
    let now = 80_000;
    const mic = fakeMic();
    const sockets: MockWs[] = [];
    const cloudBridge = createCloudSpeechBridge({
      startMic: mic.startMic,
      createWebSocket: (url) => {
        const ws = new MockWs(url);
        sockets.push(ws);
        return ws;
      },
      now: () => now,
    });

    const kwsHooks: Array<{
      botName: string;
      wakeWord?: string;
      onWakeHit: (info: { label: string; tokens: string[] }) => void;
      onError?: (info: { code: string; message: string; fatal?: boolean }) => void;
      setBotName: ReturnType<typeof vi.fn>;
      setWakeWord: ReturnType<typeof vi.fn>;
      stop: ReturnType<typeof vi.fn>;
    }> = [];

    const createLocalKwsStandby = vi.fn((opts: {
      botName: string;
      wakeWord?: string;
      loadAssets: () => Promise<unknown>;
      onWakeHit: (info: { label: string; tokens: string[] }) => void;
      onError?: (info: { code: string; message: string; fatal?: boolean }) => void;
    }) => {
      const entry = {
        botName: opts.botName,
        wakeWord: opts.wakeWord,
        onWakeHit: opts.onWakeHit,
        onError: opts.onError,
        setBotName: vi.fn(),
        setWakeWord: vi.fn(),
        stop: vi.fn(),
      };
      kwsHooks.push(entry);
      return {
        setBotName: entry.setBotName,
        setWakeWord: entry.setWakeWord,
        isReady: () => true,
        isMicActive: () => true,
        stop: entry.stop,
      };
    });

    const nativeBridge = {
      speechStart: vi.fn(),
      speechStop: vi.fn(),
      speechFinish: vi.fn(),
      onSpeechTranscript: vi.fn(() => () => {}),
      onSpeechEnd: vi.fn(() => () => {}),
      loadKwsAssets: vi.fn(async () => null),
      callActive: vi.fn(),
    };

    const wakeHits: string[] = [];
    const ctrl = createPetVoiceController({
      bridge: () => nativeBridge,
      initialBotName: "多宝",
      initialCloudAsr: { available: true, wsPath: "/api/voice/asr" },
      cloudBridge,
      createLocalKwsStandby: createLocalKwsStandby as never,
      onChange: () => {},
      onWakeDetected: ({ immediateCommand }) => wakeHits.push(immediateCommand),
      onUtterance: () => {},
    });

    // 1. Standby prioritizes Sherpa-ONNX KWS over macOS native speech AND opens 0 cloud WS.
    ctrl.setWakeEnabled(true);
    vi.advanceTimersByTime(400);
    expect(createLocalKwsStandby).toHaveBeenCalledTimes(1);
    expect(nativeBridge.speechStart).not.toHaveBeenCalled();
    expect(sockets).toHaveLength(0);

    // 2. Runtime botName / custom wakeWord update propagates to active KWS worker.
    ctrl.setBotName("小宝");
    ctrl.setWakeWord("小宝同学");
    expect(kwsHooks[0]!.setBotName).toHaveBeenCalledWith("小宝");
    expect(kwsHooks[0]!.setWakeWord).toHaveBeenCalledWith("小宝同学");

    // 3. Offline KWS wake hit stops KWS session and activates conversation; cloud ASR opens only after greeting.
    kwsHooks[0]!.onWakeHit({ label: "小宝同学", tokens: ["x", "iǎo", "b", "ǎo", "t", "óng", "x", "ué"] });
    expect(wakeHits).toEqual([""]);
    expect(kwsHooks[0]!.stop).toHaveBeenCalledTimes(1);
    expect(sockets).toHaveLength(0);

    ctrl.afterSpeaking({ expectCommand: true });
    vi.advanceTimersByTime(250);
    await Promise.resolve();
    expect(sockets).toHaveLength(1);

    // 4. Ending conversation returns to local KWS standby; if KWS reports kws-unavailable, falls back to native (NEVER cloud standby).
    ctrl.stopConversation();
    vi.advanceTimersByTime(500);
    expect(createLocalKwsStandby).toHaveBeenCalledTimes(2);
    const socketsBeforeFallback = sockets.length;
    kwsHooks[1]!.onError?.({ code: "kws-unavailable", message: "missing model" });
    expect(nativeBridge.speechStart).toHaveBeenCalledTimes(1);
    expect(sockets).toHaveLength(socketsBeforeFallback);

    ctrl.dispose();
  });
});
