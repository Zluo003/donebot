/**
 * Dedicated Web Worker running Sherpa-ONNX WASM offline keyword spotting.
 * Accepts locally-loaded WASM + int8 ONNX model buffers from Electron IPC so wake-word
 * standby runs 100% offline with zero cloud ASR traffic and zero public network fetches.
 */
import { createKeywordSpotter, initKWSModule, type KWSModule, type KeywordEntry, type KeywordSpotter } from "@sherpaw/kws/core";

interface KwsWorkerScope {
  onmessage: ((event: MessageEvent<KwsWorkerInbound>) => void) | null;
  postMessage(message: unknown): void;
  close(): void;
}

const workerScope = globalThis as unknown as KwsWorkerScope;

interface KwsWorkerInitMessage {
  type: "init";
  id: number;
  wasmBinary: ArrayBuffer;
  files: {
    encoder: ArrayBuffer;
    decoder: ArrayBuffer;
    joiner: ArrayBuffer;
    tokens: string;
  };
  keywords: KeywordEntry[];
  maxActivePaths?: number;
}

interface KwsWorkerAudioMessage {
  type: "audio";
  samples: ArrayBuffer;
  sampleRate: number;
}

interface KwsWorkerSetKeywordsMessage {
  type: "setKeywords";
  id: number;
  keywords: KeywordEntry[];
}

interface KwsWorkerSimpleMessage {
  type: "reset" | "dispose";
  id?: number;
}

type KwsWorkerInbound =
  | KwsWorkerInitMessage
  | KwsWorkerAudioMessage
  | KwsWorkerSetKeywordsMessage
  | KwsWorkerSimpleMessage;

const MODEL_DIR = "/kws";
const MODEL_PATHS = {
  encoder: `${MODEL_DIR}/encoder.onnx`,
  decoder: `${MODEL_DIR}/decoder.onnx`,
  joiner: `${MODEL_DIR}/joiner.onnx`,
  tokens: `${MODEL_DIR}/tokens.txt`,
};

let kwsModule: KWSModule | null = null;
let spotter: KeywordSpotter | null = null;
let disposed = false;

function writeModelFiles(module: KWSModule, files: KwsWorkerInitMessage["files"]): void {
  try {
    if (!module.FS.analyzePath(MODEL_DIR).exists) {
      module.FS.mkdir(MODEL_DIR);
    }
  } catch {
    // Directory already exists
  }
  module.FS.writeFile(MODEL_PATHS.encoder, new Uint8Array(files.encoder));
  module.FS.writeFile(MODEL_PATHS.decoder, new Uint8Array(files.decoder));
  module.FS.writeFile(MODEL_PATHS.joiner, new Uint8Array(files.joiner));
  module.FS.writeFile(MODEL_PATHS.tokens, files.tokens);
}

async function initWithLocalWasm(wasmBinary: ArrayBuffer): Promise<KWSModule> {
  if (kwsModule) return kwsModule;
  const originalFetch = globalThis.fetch;
  const wasmCopy = wasmBinary.slice(0);
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    if (/\.wasm(?:[?#]|$)/i.test(url)) {
      return new Response(wasmCopy.slice(0), {
        status: 200,
        headers: { "content-type": "application/wasm" },
      });
    }
    return originalFetch(input, init);
  }) as typeof fetch;

  try {
    kwsModule = await initKWSModule();
    return kwsModule;
  } finally {
    globalThis.fetch = originalFetch;
  }
}

workerScope.onmessage = (event: MessageEvent<KwsWorkerInbound>) => {
  const msg = event.data;
  if (!msg || typeof msg !== "object" || disposed) return;

  if (msg.type === "init") {
    void (async () => {
      try {
        const mod = await initWithLocalWasm(msg.wasmBinary);
        if (disposed) return;
        writeModelFiles(mod, msg.files);
        spotter?.dispose();
        spotter = createKeywordSpotter(mod, {
          model: MODEL_PATHS,
          keywords: msg.keywords,
          maxActivePaths: msg.maxActivePaths ?? 4,
        });
        workerScope.postMessage({ type: "ready", id: msg.id });
      } catch (err) {
        workerScope.postMessage({
          type: "error",
          id: msg.id,
          message: err instanceof Error ? err.message : String(err),
        });
      }
    })();
    return;
  }

  if (msg.type === "audio") {
    if (!spotter) return;
    try {
      const samples = new Float32Array(msg.samples);
      const hits = spotter.processAudio(samples, msg.sampleRate);
      for (const hit of hits) {
        workerScope.postMessage({
          type: "hit",
          label: hit.label,
          tokens: hit.tokens,
          startTime: hit.startTime,
        });
      }
    } catch (err) {
      workerScope.postMessage({
        type: "error",
        message: err instanceof Error ? err.message : String(err),
      });
    }
    return;
  }

  if (msg.type === "setKeywords") {
    if (!spotter) {
      workerScope.postMessage({ type: "keywordsUpdated", id: msg.id });
      return;
    }
    void spotter.setKeywords(msg.keywords)
      .then(() => {
        if (!disposed) workerScope.postMessage({ type: "keywordsUpdated", id: msg.id });
      })
      .catch((err) => {
        if (!disposed) {
          workerScope.postMessage({
            type: "error",
            id: msg.id,
            message: err instanceof Error ? err.message : String(err),
          });
        }
      });
    return;
  }

  if (msg.type === "reset") {
    try {
      spotter?.reset();
    } catch {
      // Ignore reset errors during teardown
    }
    return;
  }

  if (msg.type === "dispose") {
    disposed = true;
    try {
      spotter?.dispose();
    } catch {
      // Ignore dispose errors
    }
    spotter = null;
    workerScope.close();
  }
};
