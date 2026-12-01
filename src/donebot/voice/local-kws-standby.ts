/**
 * Cross-platform (Windows + macOS) 100% offline wake-word standby session powered by
 * Sherpa-ONNX WASM in a dedicated Web Worker.
 * Guarantees ZERO cloud ASR WebSocket connections while waiting for the wake word.
 */
import type { KeywordEntry } from "@sherpaw/kws";
import { dtVoicePet } from "@/donebot/i18n/voice-pet";
import { buildKwsKeywordEntries, parseTokensText } from "./kws-pinyin";
import { classifyMicCaptureError, startMicCapture, type MicCaptureDeps, type MicCaptureHandle, type MicChunk } from "./mic-capture";
import { ASR_SAMPLE_RATE, pcm16ToFloat32 } from "./pcm";

export interface LocalKwsAssets {
  wasmBinary: Uint8Array;
  encoder: Uint8Array;
  decoder: Uint8Array;
  joiner: Uint8Array;
  tokens: string;
}

export interface LocalKwsWorkerLike {
  onmessage: ((event: MessageEvent) => void) | null;
  onerror: ((event: ErrorEvent) => void) | null;
  postMessage(message: unknown, transfer?: Transferable[]): void;
  terminate(): void;
}

export interface LocalKwsStandbyOptions {
  botName: string;
  wakeWord?: string;
  loadAssets: () => Promise<LocalKwsAssets | null>;
  onWakeHit: (info: { label: string; tokens: string[] }) => void;
  onError?: (info: { code: string; message: string; fatal?: boolean }) => void;
  hitCooldownMs?: number;
}

export interface LocalKwsStandbySession {
  setBotName(name: string): void;
  setWakeWord(wakeWord: string): void;
  isReady(): boolean;
  isMicActive(): boolean;
  stop(): void;
}

export interface LocalKwsStandbyDeps {
  createWorker?: () => LocalKwsWorkerLike;
  startMic?: typeof startMicCapture;
  micDeps?: MicCaptureDeps;
  now?: () => number;
}

const DEFAULT_HIT_COOLDOWN_MS = 1_800;

function toOwnedBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

function defaultCreateWorker(): LocalKwsWorkerLike {
  return new Worker(new URL("./kws-worker.ts", import.meta.url), { type: "module" });
}

export function createLocalKwsStandbySession(
  options: LocalKwsStandbyOptions,
  deps?: LocalKwsStandbyDeps,
): LocalKwsStandbySession {
  const createWorker = deps?.createWorker ?? defaultCreateWorker;
  const startMic = deps?.startMic ?? startMicCapture;
  const nowFn = deps?.now ?? (() => Date.now());
  const hitCooldownMs = options.hitCooldownMs ?? DEFAULT_HIT_COOLDOWN_MS;

  let botName = options.botName.trim() || "多宝";
  let wakeWord = (options.wakeWord ?? "").trim();
  let stopped = false;
  let ready = false;
  let nextMsgId = 1;
  let lastHitAt = 0;

  let worker: LocalKwsWorkerLike | null = null;
  let mic: MicCaptureHandle | null = null;
  let validTokens: Set<string> | null = null;

  const compileKeywords = (): KeywordEntry[] => {
    if (!validTokens) return [];
    return buildKwsKeywordEntries({ botName, wakeWord, validTokens });
  };

  const pushKeywordsUpdate = () => {
    if (stopped || !ready || !worker || !validTokens) return;
    const entries = compileKeywords();
    worker.postMessage({ type: "setKeywords", id: nextMsgId++, keywords: entries });
  };

  const handleMicChunk = (chunk: MicChunk) => {
    if (stopped || !ready || !worker) return;
    const samples = pcm16ToFloat32(chunk.pcm);
    worker.postMessage(
      { type: "audio", samples: samples.buffer, sampleRate: ASR_SAMPLE_RATE },
      [samples.buffer],
    );
  };

  const teardown = () => {
    ready = false;
    if (mic) {
      const m = mic;
      mic = null;
      m.stop();
    }
    if (worker) {
      const w = worker;
      worker = null;
      w.onmessage = null;
      w.onerror = null;
      try { w.postMessage({ type: "dispose" }); } catch {}
      try { w.terminate(); } catch {}
    }
  };

  void (async () => {
    let assets: LocalKwsAssets | null;
    try {
      assets = await options.loadAssets();
    } catch (err) {
      if (!stopped) {
        options.onError?.({
          code: "kws-unavailable",
          message: err instanceof Error ? err.message : dtVoicePet("voice.kws.loadFailed"),
        });
      }
      return;
    }

    if (stopped) return;
    if (!assets || !assets.wasmBinary?.byteLength || !assets.encoder?.byteLength || !assets.tokens) {
      options.onError?.({
        code: "kws-unavailable",
        message: dtVoicePet("voice.kws.missingAssets"),
      });
      return;
    }

    validTokens = parseTokensText(assets.tokens);
    const keywords = compileKeywords();
    if (keywords.length === 0) {
      options.onError?.({
        code: "kws-invalid-keyword",
        message: dtVoicePet("voice.kws.invalidKeyword"),
      });
      return;
    }

    const w = createWorker();
    worker = w;

    const initId = nextMsgId++;
    const wasmBuf = toOwnedBuffer(assets.wasmBinary);
    const encBuf = toOwnedBuffer(assets.encoder);
    const decBuf = toOwnedBuffer(assets.decoder);
    const joiBuf = toOwnedBuffer(assets.joiner);

    await new Promise<void>((resolve, reject) => {
      let settled = false;
      const finishOk = () => {
        if (settled) return;
        settled = true;
        resolve();
      };
      const finishErr = (msg: string) => {
        if (settled) return;
        settled = true;
        reject(new Error(msg));
      };

      w.onmessage = (event: MessageEvent) => {
        if (stopped || w !== worker) return;
        const data = event.data as Record<string, unknown> | null;
        if (!data || typeof data !== "object") return;
        if (data.type === "ready" && data.id === initId) {
          ready = true;
          finishOk();
          return;
        }
        if (data.type === "hit") {
          const now = nowFn();
          if (now - lastHitAt < hitCooldownMs) return;
          lastHitAt = now;
          const label = typeof data.label === "string" ? data.label : "";
          const tokens = Array.isArray(data.tokens) ? data.tokens.map(String) : [];
          options.onWakeHit({ label, tokens });
          return;
        }
        if (data.type === "error") {
          const message = typeof data.message === "string" ? data.message : dtVoicePet("voice.kws.runtimeError");
          if (!settled) {
            finishErr(message);
          } else {
            options.onError?.({ code: "kws-runtime-error", message });
          }
        }
      };

      w.onerror = () => {
        finishErr(dtVoicePet("voice.kws.workerInitFailed"));
      };

      w.postMessage(
        {
          type: "init",
          id: initId,
          wasmBinary: wasmBuf,
          files: {
            encoder: encBuf,
            decoder: decBuf,
            joiner: joiBuf,
            tokens: assets.tokens,
          },
          keywords,
          maxActivePaths: 4,
        },
        [wasmBuf, encBuf, decBuf, joiBuf],
      );
    }).catch((err) => {
      if (stopped) return;
      teardown();
      options.onError?.({
        code: "kws-unavailable",
        message: err instanceof Error ? err.message : dtVoicePet("voice.kws.initFailed"),
      });
    });

    if (stopped || !ready) return;

    try {
      const handle = await startMic(handleMicChunk, deps?.micDeps);
      if (stopped) {
        handle.stop();
        return;
      }
      mic = handle;
      // Refresh keywords in case botName/wakeWord changed while WASM was initializing.
      pushKeywordsUpdate();
    } catch (err) {
      if (stopped) return;
      teardown();
      const mapped = classifyMicCaptureError(err);
      options.onError?.({
        code: mapped.reason,
        message: mapped.message,
        fatal: mapped.reason === "microphone-blocked" || mapped.reason === "microphone-missing",
      });
    }
  })();

  return {
    setBotName(name: string) {
      const trimmed = name.trim();
      if (!trimmed || trimmed === botName) return;
      botName = trimmed;
      pushKeywordsUpdate();
    },
    setWakeWord(next: string) {
      const trimmed = next.trim();
      if (trimmed === wakeWord) return;
      wakeWord = trimmed;
      pushKeywordsUpdate();
    },
    isReady: () => ready && !stopped,
    isMicActive: () => Boolean(mic && mic.isActive()),
    stop() {
      if (stopped) return;
      stopped = true;
      teardown();
    },
  };
}
