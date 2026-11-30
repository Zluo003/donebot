// Stage the pinned Apache-2.0 Sherpa-ONNX Chinese Zipformer 3.3M int8 KWS model
// and @sherpaw/kws standalone WASM runtime into dist-native/kws/ so both macOS and
// Windows desktop builds can run 100% offline wake-word spotting with zero cloud ASR traffic.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const KWS_MODEL_ID = "sherpa-onnx-kws-zipformer-wenetspeech-3.3M-2024-01-01-mobile";
export const KWS_ARCHIVE_NAME = `${KWS_MODEL_ID}.tar.bz2`;
export const KWS_ARCHIVE_URL =
  `https://github.com/k2-fsa/sherpa-onnx/releases/download/kws-models/${KWS_ARCHIVE_NAME}`;
export const KWS_ARCHIVE_SHA256 = "b812a043aef628a6915f89cb9a94e55f8e87e89ff904b516f822d7e0a3e6de2b";

export const KWS_EXTRACTED_FILES = Object.freeze({
  "encoder.onnx": "encoder-epoch-12-avg-2-chunk-16-left-64.int8.onnx",
  "decoder.onnx": "decoder-epoch-12-avg-2-chunk-16-left-64.onnx",
  "joiner.onnx": "joiner-epoch-12-avg-2-chunk-16-left-64.int8.onnx",
  "tokens.txt": "tokens.txt",
});

export const KWS_REQUIRED_FILES = Object.freeze([
  "kws.wasm",
  "encoder.onnx",
  "decoder.onnx",
  "joiner.onnx",
  "tokens.txt",
  "manifest.json",
]);

function sha256File(filePath) {
  return createHash("sha256").update(readFileSync(filePath)).digest("hex");
}

function resolveWasmSource(root) {
  const direct = join(root, "node_modules", "@sherpaw", "kws", "dist", "prebuilt", "kws.wasm");
  if (existsSync(direct)) return direct;
  throw new Error(`Missing @sherpaw/kws WASM binary at ${direct}. Run pnpm install first.`);
}

async function downloadFile(url, destination) {
  const response = await fetch(url, { redirect: "follow" });
  if (!response.ok) {
    throw new Error(`Failed to download KWS model (${response.status} ${response.statusText}): ${url}`);
  }
  const bytes = Buffer.from(await response.arrayBuffer());
  mkdirSync(dirname(destination), { recursive: true });
  const temp = `${destination}.${process.pid}.tmp`;
  writeFileSync(temp, bytes);
  renameSync(temp, destination);
}

export function verifyStagedKws(targetDir, expectedWasmSha256) {
  const manifestPath = join(targetDir, "manifest.json");
  if (!existsSync(manifestPath)) return false;
  let manifest;
  try {
    manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  } catch {
    return false;
  }
  if (manifest?.modelId !== KWS_MODEL_ID || manifest?.archiveSha256 !== KWS_ARCHIVE_SHA256) return false;
  if (!manifest?.files || typeof manifest.files !== "object") return false;
  for (const name of ["kws.wasm", "encoder.onnx", "decoder.onnx", "joiner.onnx", "tokens.txt"]) {
    const filePath = join(targetDir, name);
    const meta = manifest.files[name];
    if (!existsSync(filePath) || !meta?.sha256 || !meta?.size) return false;
    const size = statSync(filePath).size;
    if (size !== meta.size) return false;
    if (sha256File(filePath) !== meta.sha256) return false;
  }
  if (expectedWasmSha256 && manifest.files["kws.wasm"]?.sha256 !== expectedWasmSha256) {
    return false;
  }
  return true;
}

export async function prepareKws({ root = dirname(dirname(fileURLToPath(import.meta.url))) } = {}) {
  const wasmSource = resolveWasmSource(root);
  const wasmSha = sha256File(wasmSource);
  const targetDir = join(root, "dist-native", "kws");
  const cacheDir = join(root, "node_modules", ".cache", "donebot", "kws");
  const archivePath = join(cacheDir, KWS_ARCHIVE_NAME);

  if (verifyStagedKws(targetDir, wasmSha)) {
    console.log(`KWS assets already staged and verified at ${targetDir}`);
    return { targetDir, reused: true };
  }

  mkdirSync(cacheDir, { recursive: true });
  let haveValidArchive = existsSync(archivePath) && sha256File(archivePath) === KWS_ARCHIVE_SHA256;
  if (!haveValidArchive) {
    console.log(`Downloading ${KWS_ARCHIVE_NAME}...`);
    await downloadFile(KWS_ARCHIVE_URL, archivePath);
    const gotSha = sha256File(archivePath);
    if (gotSha !== KWS_ARCHIVE_SHA256) {
      rmSync(archivePath, { force: true });
      throw new Error(`KWS archive SHA-256 mismatch: expected ${KWS_ARCHIVE_SHA256}, got ${gotSha}`);
    }
    haveValidArchive = true;
  }

  const extractDir = mkdtempSync(join(tmpdir(), "donebot-kws-extract-"));
  try {
    const res = spawnSync("tar", ["-xjf", archivePath, "-C", extractDir], { encoding: "utf8" });
    if (res.status !== 0) {
      throw new Error(`tar extraction failed (${res.status}): ${res.stderr || res.stdout}`);
    }

    const modelRoot = join(extractDir, KWS_MODEL_ID);
    const stagingDir = `${targetDir}.${process.pid}.tmp`;
    rmSync(stagingDir, { recursive: true, force: true });
    mkdirSync(stagingDir, { recursive: true });

    const filesMeta = {};
    for (const [outName, srcName] of Object.entries(KWS_EXTRACTED_FILES)) {
      const srcPath = join(modelRoot, srcName);
      if (!existsSync(srcPath)) {
        throw new Error(`Expected KWS model file missing from archive: ${srcName}`);
      }
      const dstPath = join(stagingDir, outName);
      copyFileSync(srcPath, dstPath);
      filesMeta[outName] = { size: statSync(dstPath).size, sha256: sha256File(dstPath) };
    }

    const wasmDst = join(stagingDir, "kws.wasm");
    copyFileSync(wasmSource, wasmDst);
    filesMeta["kws.wasm"] = { size: statSync(wasmDst).size, sha256: wasmSha };

    // Keep official sample wavs in cache only (never shipped in app bundle) for real WASM integration tests.
    const testWavsSrc = join(modelRoot, "test_wavs");
    const testWavsCache = join(cacheDir, "test_wavs");
    if (existsSync(testWavsSrc) && !existsSync(join(testWavsCache, "6.wav"))) {
      mkdirSync(testWavsCache, { recursive: true });
      for (const sample of ["0.wav", "1.wav", "2.wav", "3.wav", "4.wav", "5.wav", "6.wav", "test_keywords.txt"]) {
        const s = join(testWavsSrc, sample);
        if (existsSync(s)) copyFileSync(s, join(testWavsCache, sample));
      }
    }

    const manifest = {
      modelId: KWS_MODEL_ID,
      archiveSha256: KWS_ARCHIVE_SHA256,
      files: filesMeta,
    };
    writeFileSync(join(stagingDir, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`, "utf8");

    mkdirSync(dirname(targetDir), { recursive: true });
    rmSync(targetDir, { recursive: true, force: true });
    renameSync(stagingDir, targetDir);

    const totalMb = (Object.values(filesMeta).reduce((sum, f) => sum + f.size, 0) / (1024 * 1024)).toFixed(2);
    console.log(`Staged offline KWS assets (${totalMb} MB) at ${targetDir}`);
    return { targetDir, reused: false };
  } finally {
    rmSync(extractDir, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  prepareKws().catch((err) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
}
