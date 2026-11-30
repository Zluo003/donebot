import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { Connect, Plugin } from "vite";
import { configDefaults, defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { DurationSequencer } from "./scripts/testing/duration-sequencer.ts";
import { hostE2eOnly, portableE2eFiles } from "./scripts/testing/host-e2e.ts";
import { hostTimeout } from "./server/testing/host-timeout.ts";

// The About dialog's version, inlined at build time: the preload bridge is
// absent in dev.
const { version } = JSON.parse(
  readFileSync(fileURLToPath(new URL("./package.json", import.meta.url)), "utf8"),
) as { version: string };

const root = fileURLToPath(new URL(".", import.meta.url));
const workers = Number(process.env.DONEBOT_VITEST_WORKERS) || 1;
const page = (file: string) => fileURLToPath(new URL(file, import.meta.url));

/** The window's rail of places loads /rail and the desktop pet loads /pet in development as from the server. */
function auxiliaryPages(): Plugin {
  const rewrite: Connect.NextHandleFunction = (req, _res, next) => {
    if (req.url === "/rail" || req.url?.startsWith("/rail?")) req.url = `/rail.html${req.url.slice("/rail".length)}`;
    else if (req.url === "/pet" || req.url?.startsWith("/pet?")) req.url = `/pet.html${req.url.slice("/pet".length)}`;
    next();
  };
  return {
    name: "auxiliary-pages",
    configureServer: (server) => void server.middlewares.use(rewrite),
    configurePreviewServer: (server) => void server.middlewares.use(rewrite),
  };
}

/** KWS WASM is shipped via Electron extraResources (`Resources/kws/kws.wasm`) and injected via IPC into `kws-worker.ts`. */
function stripDuplicateKwsWasm(): Plugin {
  return {
    name: "strip-duplicate-kws-wasm",
    apply: "build",
    enforce: "pre",
    transform(code, id) {
      if (!id.includes("@sherpaw/kws") && !id.includes("@sherpaw+kws")) return null;
      if (!code.includes("./prebuilt/kws.wasm")) return null;
      return {
        code: code
          .replaceAll('new URL("./prebuilt/kws.wasm", import.meta.url).toString()', '"https://kws.local/kws.wasm"')
          .replaceAll('new URL("./prebuilt/kws.wasm", import.meta.url).href', '"https://kws.local/kws.wasm"'),
        map: null,
      };
    },
  };
}

const include = [
  "evals/**/*.test.ts",
  "server/**/*.test.ts",
  "electron/**/*.test.mjs",
  "src/**/*.test.ts",
  "shared/**/*.test.ts",
  "companion/**/*.test.ts",
  "enterprise/**/*.test.ts",
  "connector/**/*.test.ts",
  "scripts/**/*.test.mjs",
  "scripts/**/*.test.ts",
];

export default defineConfig({
  plugins: [react(), tailwindcss(), auxiliaryPages()],
  optimizeDeps: {
    exclude: ["@sherpaw/kws"],
  },
  worker: {
    format: "es",
    plugins: () => [stripDuplicateKwsWasm()],
  },
  build: {
    rollupOptions: { input: { index: page("./index.html"), rail: page("./rail.html"), pet: page("./pet.html") } },
  },
  define: {
    __APP_VERSION__: JSON.stringify(version),
  },
  test: {
    environment: "node",
    include,
    // DONEBOT_VITEST_E2E=host (CI's Windows and macOS shards) leaves the e2e files that run on Linux only.
    exclude: [...configDefaults.exclude, ...(hostE2eOnly() ? portableE2eFiles(root, include) : [])],
    setupFiles: ["server/testing/setup.ts", "src/testing/all-locales.ts"],
    // One file at a time by default: the suite spawns fake provider CLIs and real
    // harness servers, which a laptop feels. CI sets its runner's count (scripts/ci-scope.mjs).
    fileParallelism: workers > 1,
    maxWorkers: workers,
    // --shard splits the files by recorded CI seconds, not count
    sequence: { sequencer: DurationSequencer },
    // Known flakes in scripts/testing/ci-retry-list.json get two retries in
    // CI only, each reported.
    runner: "./scripts/testing/ci-retry-runner.ts",
    // Doubled on Windows, whose runners are about 1.45x slower.
    testTimeout: hostTimeout(20_000),
    hookTimeout: hostTimeout(30_000),
  },
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  server: {
    // IPv4 explicitly — a bare ::1 bind makes localhost a coin-flip for
    // clients that resolve IPv4 first
    host: "127.0.0.1",
    port: Number(process.env.DONEBOT_UI_PORT) || 5299,
    // packager output lands inside the repo — its HTML files must never
    // trigger dev full-page reloads
    watch: {
      ignored: ["**/release/**", "**/build/**", "**/dist/**", "**/electron/resources/**"],
    },
    // the harness server owns every provider process; the app only ever
    // talks to /api — clients hold no transports
    proxy: {
      "/api": {
        ws: true,
        target: `http://127.0.0.1:${process.env.DONEBOT_PORT || 18899}`,
      },
      "/.well-known/donebot/environment": {
        target: `http://127.0.0.1:${process.env.DONEBOT_PORT || 18899}`,
      },
    },
  },
});
