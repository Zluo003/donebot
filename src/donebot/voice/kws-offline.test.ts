import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setLocale } from "@/lib/i18n";
import { createKeywordSpotter, initKWSModule } from "@sherpaw/kws/core";
import { buildKwsKeywordEntries, encodeWakePhraseToTokenLists, parseTokensText } from "./kws-pinyin";
import {
  createLocalKwsStandbySession,
  type LocalKwsAssets,
  type LocalKwsWorkerLike,
} from "./local-kws-standby";
import type { MicCaptureHandle, MicChunk } from "./mic-capture";
import { ASR_SAMPLE_RATE, pcm16ToFloat32 } from "./pcm";

const REPO_ROOT = path.resolve(import.meta.dirname, "../../..");
const KWS_DIST_DIR = path.join(REPO_ROOT, "dist-native", "kws");
const KWS_TEST_WAV_DIR = path.join(REPO_ROOT, "node_modules", ".cache", "donebot", "kws", "test_wavs");
const HAS_REAL_KWS_ASSETS = existsSync(path.join(KWS_DIST_DIR, "encoder.onnx"))
  && existsSync(path.join(KWS_DIST_DIR, "tokens.txt"))
  && existsSync(path.join(KWS_TEST_WAV_DIR, "3.wav"))
  && existsSync(path.join(KWS_TEST_WAV_DIR, "6.wav"));

async function flushMicrotasks(turns = 6): Promise<void> {
  for (let i = 0; i < turns; i += 1) {
    await Promise.resolve();
  }
}

function readWavPcm16Mono(filePath: string): { samples: Float32Array; sampleRate: number } {
  const buf = readFileSync(filePath);
  const sampleRate = buf.readUInt32LE(24);
  let offset = 12;
  while (offset + 8 <= buf.byteLength) {
    const id = buf.toString("ascii", offset, offset + 4);
    const size = buf.readUInt32LE(offset + 4);
    if (id === "data") {
      const pcm = new Uint8Array(buf.buffer, buf.byteOffset + offset + 8, size);
      return { samples: pcm16ToFloat32(pcm), sampleRate };
    }
    offset += 8 + size + (size % 2);
  }
  throw new Error(`No data chunk in WAV: ${filePath}`);
}

function fakeMic() {
  let activeListener: ((chunk: MicChunk) => void) | null = null;
  let active = false;
  const startMic = vi.fn(async (cb: (chunk: MicChunk) => void): Promise<MicCaptureHandle> => {
    active = true;
    activeListener = cb;
    return {
      stop: () => {
        active = false;
        activeListener = null;
      },
      isActive: () => active,
      setListener: (next) => {
        if (active) activeListener = next;
      },
    };
  });
  const emit = (durationMs = 80) => {
    const pcm = new Uint8Array(new ArrayBuffer(Math.round((ASR_SAMPLE_RATE * durationMs) / 1000) * 2));
    activeListener?.({ pcm, rms: 0.05, durationMs });
  };
  return { startMic, emit, isActive: () => active };
}

class FakeWorker implements LocalKwsWorkerLike {
  onmessage: ((event: MessageEvent) => void) | null = null;
  onerror: ((event: ErrorEvent) => void) | null = null;
  posted: Array<{ message: Record<string, unknown>; transfer?: Transferable[] }> = [];
  terminated = false;

  postMessage(message: unknown, transfer?: Transferable[]) {
    this.posted.push({ message: message as Record<string, unknown>, transfer });
  }
  emit(data: Record<string, unknown>) {
    this.onmessage?.({ data } as MessageEvent);
  }
  terminate() {
    this.terminated = true;
  }
}

function loadTokensFixture(): Set<string> {
  if (existsSync(path.join(KWS_DIST_DIR, "tokens.txt"))) {
    return parseTokensText(readFileSync(path.join(KWS_DIST_DIR, "tokens.txt"), "utf8"));
  }
  // Minimal fallback token subset when dist-native/kws is not staged yet.
  return parseTokensText([
    "<blk> 0", "n 1", "ǐ 2", "h 3", "ǎo 4", "d 5", "uō 6", "b 7", "ǎo 8",
    "x 9", "iǎo 10", "ài 11", "t 12", "óng 13", "ué 14", "j 15", "ūn 16",
    "ǚ 17", "ér 18", "l 19", "ǜ 20", "s 21", "è 22", "D 23", "O 24", "N 25", "E 26", "B 27", "T 28",
  ].join("\n"));
}

describe("kws-pinyin token encoding", () => {
  const validTokens = loadTokensFixture();

  it("encodes Chinese, mixed English, umlaut (j/q/x/y vs n/l), and digits into valid WenetSpeech tokens", () => {
    const samples = [
      "你好多宝",
      "小爱同学",
      "你好军哥",
      "女儿",
      "绿色",
      "你好 DoneBot",
      "小宝123",
    ];
    for (const phrase of samples) {
      const lists = encodeWakePhraseToTokenLists(phrase, validTokens);
      expect(lists.length, `expected non-empty tokens for ${phrase}`).toBeGreaterThan(0);
      for (const tokens of lists) {
        for (const tok of tokens) {
          expect(validTokens.has(tok), `invalid token "${tok}" in ${phrase}: ${tokens.join(" ")}`).toBe(true);
        }
      }
    }

    // Check key phonological edge cases: j/q/x/y use u (not ü), n/l preserve ü.
    expect(encodeWakePhraseToTokenLists("小爱同学", validTokens)[0]).toEqual(["x", "iǎo", "ài", "t", "óng", "x", "ué"]);
    expect(encodeWakePhraseToTokenLists("女儿", validTokens)[0]).toEqual(["n", "ǚ", "ér"]);
    expect(encodeWakePhraseToTokenLists("绿色", validTokens)[0]).toEqual(["l", "ǜ", "s", "è"]);
  });

  it.skipIf(!HAS_REAL_KWS_ASSETS)("matches official WenetSpeech ground-truth tokens for test_keywords.txt", () => {
    const pairs: Array<[string, string]> = [
      ["文森特卡索", "w én s ēn t è k ǎ s uǒ"],
      ["周望军", "zh ōu w àng j ūn"],
      ["朱丽楠", "zh ū l ì n án"],
      ["蒋友伯", "j iǎng y ǒu b ó"],
      ["女儿", "n ǚ ér"],
      ["法国", "f ǎ g uó"],
      ["见面会", "j iàn m iàn h uì"],
      ["落实", "l uò sh í"],
    ];
    for (const [phrase, expected] of pairs) {
      const encoded = encodeWakePhraseToTokenLists(phrase, validTokens);
      const joined = encoded.map((list) => list.join(" "));
      expect(joined, `phrase "${phrase}"`).toContain(expected);
    }
  });
});

describe("createLocalKwsStandbySession (mock worker)", () => {
  beforeEach(() => {
    setLocale("zh");
  });

  afterEach(() => {
    setLocale("en");
  });

  const sampleAssets: LocalKwsAssets = {
    wasmBinary: new Uint8Array([0, 97, 115, 109]),
    encoder: new Uint8Array([1, 2, 3]),
    decoder: new Uint8Array([4, 5, 6]),
    joiner: new Uint8Array([7, 8, 9]),
    tokens: "n 1\nǐ 2\nh 3\nǎo 4\nd 5\nuō 6\nb 7\nǎo 8\nx 9\niǎo 10\nài 11\n",
  };

  it("initializes worker with transferred buffers, streams PCM locally, hot-updates keywords, debounces hits, and cleans up", async () => {
    let now = 10_000;
    const mic = fakeMic();
    const worker = new FakeWorker();
    const hits: string[] = [];
    const errors: string[] = [];

    const session = createLocalKwsStandbySession(
      {
        botName: "多宝",
        loadAssets: async () => sampleAssets,
        onWakeHit: ({ label }) => hits.push(label),
        onError: ({ code }) => errors.push(code),
        hitCooldownMs: 1_500,
      },
      {
        createWorker: () => worker,
        startMic: mic.startMic,
        now: () => now,
      },
    );

    await flushMicrotasks();
    expect(worker.posted).toHaveLength(1);
    const initMsg = worker.posted[0]!;
    expect(initMsg.message.type).toBe("init");
    expect(initMsg.transfer).toHaveLength(4);

    // Worker finishes WASM init -> mic starts and frames flow to worker.
    worker.emit({ type: "ready", id: initMsg.message.id as number });
    await flushMicrotasks();
    expect(session.isReady()).toBe(true);
    expect(session.isMicActive()).toBe(true);

    mic.emit(80);
    const audioMsgs = worker.posted.filter((p) => p.message.type === "audio");
    expect(audioMsgs).toHaveLength(1);
    expect(audioMsgs[0]!.message.sampleRate).toBe(ASR_SAMPLE_RATE);

    // Hot update custom wake word sends setKeywords message.
    session.setWakeWord("小爱");
    const kwMsgs = worker.posted.filter((p) => p.message.type === "setKeywords");
    expect(kwMsgs.length).toBeGreaterThanOrEqual(1);

    // Wake hit fires once and ignores duplicate hits within cooldown window.
    worker.emit({ type: "hit", label: "小爱", tokens: ["x", "iǎo", "ài"] });
    now += 500;
    worker.emit({ type: "hit", label: "小爱", tokens: ["x", "iǎo", "ài"] });
    expect(hits).toEqual(["小爱"]);

    now += 1_500;
    worker.emit({ type: "hit", label: "小爱", tokens: ["x", "iǎo", "ài"] });
    expect(hits).toEqual(["小爱", "小爱"]);

    session.stop();
    expect(mic.isActive()).toBe(false);
    expect(worker.terminated).toBe(true);
    expect(errors).toEqual([]);
  });

  it("reports kws-unavailable cleanly when assets are missing", async () => {
    const errors: Array<{ code: string; message: string }> = [];
    const session = createLocalKwsStandbySession(
      {
        botName: "多宝",
        loadAssets: async () => null,
        onWakeHit: vi.fn(),
        onError: (err) => errors.push(err),
      },
      { createWorker: () => new FakeWorker(), startMic: fakeMic().startMic },
    );

    await Promise.resolve();
    await Promise.resolve();
    expect(errors).toHaveLength(1);
    expect(errors[0]!.code).toBe("kws-unavailable");
    expect(errors[0]!.message).toContain("离线唤醒模型");
    session.stop();

    setLocale("en");
    const enErrors: Array<{ code: string; message: string }> = [];
    const enSession = createLocalKwsStandbySession(
      {
        botName: "多宝",
        loadAssets: async () => null,
        onWakeHit: vi.fn(),
        onError: (err) => enErrors.push(err),
      },
      { createWorker: () => new FakeWorker(), startMic: fakeMic().startMic },
    );
    await Promise.resolve();
    await Promise.resolve();
    expect(enErrors[0]?.message).toContain("Offline wake-word model");
    enSession.stop();

    setLocale("zh-tw");
    const twErrors: Array<{ code: string; message: string }> = [];
    const twSession = createLocalKwsStandbySession(
      {
        botName: "多宝",
        loadAssets: async () => null,
        onWakeHit: vi.fn(),
        onError: (err) => twErrors.push(err),
      },
      { createWorker: () => new FakeWorker(), startMic: fakeMic().startMic },
    );
    await Promise.resolve();
    await Promise.resolve();
    expect(twErrors[0]?.message).toContain("離線喚醒模型檔案");
    twSession.stop();
  });
});

describe.skipIf(!HAS_REAL_KWS_ASSETS)("real Sherpa-ONNX WASM offline Chinese keyword spotting", () => {
  it("detects real spoken Chinese keywords offline with zero false hits on unrelated wake words", async () => {
    const mod = await initKWSModule();
    const tokensText = readFileSync(path.join(KWS_DIST_DIR, "tokens.txt"), "utf8");
    const validTokens = parseTokensText(tokensText);

    try {
      if (!mod.FS.analyzePath("/kws-test").exists) mod.FS.mkdir("/kws-test");
    } catch {}
    mod.FS.writeFile("/kws-test/encoder.onnx", readFileSync(path.join(KWS_DIST_DIR, "encoder.onnx")));
    mod.FS.writeFile("/kws-test/decoder.onnx", readFileSync(path.join(KWS_DIST_DIR, "decoder.onnx")));
    mod.FS.writeFile("/kws-test/joiner.onnx", readFileSync(path.join(KWS_DIST_DIR, "joiner.onnx")));
    mod.FS.writeFile("/kws-test/tokens.txt", tokensText);

    // 1. Real target keywords compiled purely by our pinyin-pro encoder (zero hand-written tokens).
    const positiveKeywords = [
      ...buildKwsKeywordEntries({ botName: "多宝", wakeWord: "文森特卡索", validTokens }),
      ...buildKwsKeywordEntries({ botName: "多宝", wakeWord: "周望军", validTokens }),
      ...buildKwsKeywordEntries({ botName: "多宝", wakeWord: "朱丽楠", validTokens }),
      ...buildKwsKeywordEntries({ botName: "多宝", wakeWord: "蒋友伯", validTokens }),
      ...buildKwsKeywordEntries({ botName: "多宝", wakeWord: "女儿", validTokens }),
      ...buildKwsKeywordEntries({ botName: "多宝", wakeWord: "法国", validTokens }),
      ...buildKwsKeywordEntries({ botName: "多宝", wakeWord: "见面会", validTokens }),
      ...buildKwsKeywordEntries({ botName: "多宝", wakeWord: "落实", validTokens }),
    ];
    const spotter = createKeywordSpotter(mod, {
      model: {
        encoder: "/kws-test/encoder.onnx",
        decoder: "/kws-test/decoder.onnx",
        joiner: "/kws-test/joiner.onnx",
        tokens: "/kws-test/tokens.txt",
      },
      keywords: positiveKeywords,
      maxActivePaths: 4,
    });

    const runWav = (wavName: string): string[] => {
      const { samples, sampleRate } = readWavPcm16Mono(path.join(KWS_TEST_WAV_DIR, wavName));
      const found: string[] = [];
      // Stream in realistic 80ms microphone chunks + 1.0s trailing silence to flush Zipformer lookahead.
      const chunkLen = Math.round(sampleRate * 0.08);
      for (let off = 0; off < samples.length; off += chunkLen) {
        const hits = spotter.processAudio(samples.subarray(off, Math.min(off + chunkLen, samples.length)), sampleRate);
        for (const h of hits) found.push(h.label);
      }
      const tailHits = spotter.processAudio(new Float32Array(sampleRate), sampleRate);
      for (const h of tailHits) found.push(h.label);
      spotter.reset();
      return found;
    };

    // Positive Chinese speech clips (3.wav - 6.wav) detect every target keyword offline.
    expect(runWav("3.wav")).toEqual(expect.arrayContaining(["文森特卡索", "法国"]));
    expect(runWav("4.wav")).toEqual(expect.arrayContaining(["蒋友伯", "女儿"]));
    expect(runWav("5.wav")).toEqual(expect.arrayContaining(["周望军", "落实"]));
    expect(runWav("6.wav")).toEqual(expect.arrayContaining(["朱丽楠", "见面会"]));

    // Negative Chinese speech clips (0.wav - 2.wav) trigger 0 false positives.
    for (const wavName of ["0.wav", "1.wav", "2.wav"]) {
      expect(runWav(wavName), `expected 0 false hits in ${wavName}`).toEqual([]);
    }

    // 2. Switching keywords at runtime to an unrelated wake word ("你好多宝") yields 0 false positives across all clips.
    await spotter.setKeywords(buildKwsKeywordEntries({ botName: "多宝", validTokens }));
    for (const wavName of ["0.wav", "3.wav", "4.wav", "5.wav", "6.wav"]) {
      expect(runWav(wavName), `expected 0 false hits for 你好多宝 in ${wavName}`).toEqual([]);
    }

    spotter.dispose();
  }, 30_000);
});
