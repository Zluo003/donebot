import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createDouyinMcpManager, DOUYIN_OFFICIAL_NOTICE_URL, handleDouyinMcpMarketRoute } from "./mcp-market-douyin.ts";
import { buildMarketMcpSpec } from "./mcp-market-runner.ts";

const tempDirs: string[] = [];
function makeTmp(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) rmSync(dir, { recursive: true, force: true });
  }
});

// Minimal valid 1x1 PNG header + bytes
const TINY_PNG = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
]);

describe("mcp-market-douyin", () => {
  it("downloads, verifies SHA-256, extracts binary + SKILL.md, and writes managed receipts", async () => {
    const work = makeTmp("dbc-dy-install-");
    const pkgSrc = join(work, "pkg");
    mkdirSync(join(pkgSrc, "skills", "douyin-open-cli", "references"), { recursive: true });
    writeFileSync(join(pkgSrc, "douyin-open-cli"), "#!/bin/sh\necho 'douyin-open-cli 1.0.6'\n", { mode: 0o755 });
    writeFileSync(join(pkgSrc, "skills", "douyin-open-cli", "SKILL.md"), "# Douyin Open CLI\n");
    writeFileSync(join(pkgSrc, "skills", "douyin-open-cli", "references", "avatar.md"), "# Avatar\n");

    const archiveName = "douyin-open-cli-1.0.6-darwin-arm64.tar.gz";
    const archiveFile = join(work, archiveName);
    execFileSync("tar", ["-czf", archiveFile, "-C", pkgSrc, "douyin-open-cli", "skills"]);
    const archiveBytes = readFileSync(archiveFile);
    const sha = createHash("sha256").update(archiveBytes).digest("hex");

    const fakeFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.endsWith("/version/")) {
        return new Response(JSON.stringify({ data: { latest_version: "1.0.6" } }), { status: 200 });
      }
      if (url.endsWith("/SHA256SUMS-1.0.6")) {
        return new Response(`${sha}  ${archiveName}\n`, { status: 200 });
      }
      if (url.endsWith(`/${archiveName}`)) {
        return new Response(archiveBytes, { status: 200 });
      }
      return new Response("not found", { status: 404 });
    };

    const dataDir = join(work, "data");
    const manager = createDouyinMcpManager({
      dataDir,
      platform: "darwin",
      arch: "arm64",
      fetchImpl: fakeFetch,
      versionUrl: "https://mock.douyin.test/version/",
      releaseBaseUrl: "https://mock.douyin.test/releases",
    });

    const installed = await manager.install();
    expect(installed.ok).toBe(true);
    expect(installed.version).toBe("1.0.6");
    expect(existsSync(installed.binaryPath)).toBe(true);
    expect(existsSync(join(installed.skillDir, "SKILL.md"))).toBe(true);
    expect(existsSync(join(installed.skillDir, ".douyin-open-cli-managed"))).toBe(true);
    expect(existsSync(join(dataDir, "donebot", "douyin-cli", "bin", ".douyin-open-cli-install"))).toBe(true);

    // Rejects tampered checksum
    const badFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.endsWith("/SHA256SUMS-1.0.6")) {
        return new Response(`${"0".repeat(64)}  ${archiveName}\n`, { status: 200 });
      }
      return fakeFetch(input);
    };
    const badManager = createDouyinMcpManager({
      dataDir: join(work, "data-bad"),
      platform: "darwin",
      arch: "arm64",
      fetchImpl: badFetch,
      versionUrl: "https://mock.douyin.test/version/",
      releaseBaseUrl: "https://mock.douyin.test/releases",
    });
    await expect(badManager.install({ force: true })).rejects.toThrow("SHA-256");
  });

  it("isolates per-profile auth dir, inlines PNG QR data URL, serializes complete calls, and logs out", async () => {
    const work = makeTmp("dbc-dy-qr-");
    const dataDir = join(work, "data");
    const qrFile = join(work, "qr.png");
    const logFile = join(work, "calls.log");
    const lockFlag = join(work, "inflight.lock");
    writeFileSync(qrFile, TINY_PNG);

    const fakeCli = join(work, "fake-douyin-cli.mjs");
    writeFileSync(
      fakeCli,
      `#!/usr/bin/env node
import { appendFileSync, existsSync, unlinkSync, writeFileSync } from "node:fs";
const args = process.argv.slice(2);
const authDir = process.env.DOUYIN_OPEN_CLI_AUTH_DIR || "";
appendFileSync(${JSON.stringify(logFile)}, JSON.stringify({ args, authDir }) + "\\n");
if (args[0] === "--version") { console.log("douyin-open-cli 1.0.6"); process.exit(0); }
const marker = authDir ? authDir + "/logged_in" : "";
if (args[0] === "auth" && args[1] === "status") {
  const ok = Boolean(marker && existsSync(marker));
  console.log(JSON.stringify({ ok: true, data: { logged_in: ok, open_id: ok ? "openid_1234567890" : "", expires_at: "2026-12-05T12:00:00Z" } }));
  process.exit(0);
}
if (args[0] === "auth" && args[1] === "login" && args.includes("--begin")) {
  console.log(JSON.stringify({ ok: true, data: { status: "pending", qr_image_path: ${JSON.stringify(qrFile)}, verification_url: "https://open.douyin.com/qr/demo", retry_after_seconds: 2, expires_at: "2026-12-04T18:05:00Z" } }));
  process.exit(0);
}
if (args[0] === "auth" && args[1] === "login" && args.includes("--complete")) {
  if (existsSync(${JSON.stringify(lockFlag)})) {
    console.log(JSON.stringify({ ok: false, error: { code: "CONCURRENT", message: "concurrent complete detected" } }));
    process.exit(1);
  }
  writeFileSync(${JSON.stringify(lockFlag)}, "1");
  await new Promise((r) => setTimeout(r, 80));
  unlinkSync(${JSON.stringify(lockFlag)});
  const countFile = authDir + "/complete_count";
  const done = existsSync(countFile);
  if (!done) {
    writeFileSync(countFile, "1");
    console.log(JSON.stringify({ ok: true, data: { status: "pending" } }));
  } else {
    writeFileSync(marker, "1");
    console.log(JSON.stringify({ ok: true, data: { status: "success", logged_in: true, expires_at: "2026-12-05T12:00:00Z" } }));
  }
  process.exit(0);
}
if (args[0] === "user" && args[1] === "profile") {
  console.log(JSON.stringify({ ok: true, data: { nickname: "星火短视频" } }));
  process.exit(0);
}
if (args[0] === "auth" && args[1] === "logout") {
  if (marker && existsSync(marker)) unlinkSync(marker);
  console.log(JSON.stringify({ ok: true }));
  process.exit(0);
}
`,
      { mode: 0o700 },
    );

    const manager = createDouyinMcpManager({ dataDir, platform: "darwin", arch: "arm64" });

    const before = await manager.detect({ profile: "matrix-a", cliPath: fakeCli });
    expect(before.available).toBe(true);
    expect(before.loggedIn).toBe(false);
    expect(before.profile).toBe("matrix-a");

    const started = await manager.startQr({ profile: "matrix-a", cliPath: fakeCli });
    expect(started.status).toBe("pending");
    expect(started.qrDataUrl).toMatch(/^data:image\/png;base64,/);
    expect(started.verificationUrl).toBe("https://open.douyin.com/qr/demo");
    expect(started.retryAfterSeconds).toBe(2);
    expect(started.noticeUrl).toBe(DOUYIN_OFFICIAL_NOTICE_URL);

    // Concurrent complete calls on same profile must serialize cleanly
    const [c1, c2] = await Promise.all([
      manager.completeQr({ profile: "matrix-a", cliPath: fakeCli }),
      manager.completeQr({ profile: "matrix-a", cliPath: fakeCli }),
    ]);
    expect(c1.status).toBe("pending");
    expect(c2.status).toBe("confirmed");
    expect(c2.accountNickname).toBe("星火短视频");

    // Different profile stays isolated and logged out
    const otherProfile = await manager.detect({ profile: "matrix-b", cliPath: fakeCli });
    expect(otherProfile.loggedIn).toBe(false);

    // Original profile detects logged in + masked openId + nickname
    const after = await manager.detect({ profile: "matrix-a", cliPath: fakeCli });
    expect(after.loggedIn).toBe(true);
    expect(after.accountNickname).toBe("星火短视频");
    expect(after.openIdMasked).toBe("open****7890");

    // Route handler smoke test + logout
    let status = 0;
    let body: unknown = null;
    const handled = await handleDouyinMcpMarketRoute(manager, {
      method: "POST",
      reqPath: "/api/donebot/mcp-market/auth/douyin/logout",
      url: new URL("http://localhost/api/donebot/mcp-market/auth/douyin/logout"),
      signal: new AbortController().signal,
      readBody: async () => ({ profile: "matrix-a", cliPath: fakeCli }),
      sendJson: (s, b) => { status = s; body = b; },
    });
    expect(handled).toBe(true);
    expect(status).toBe(200);
    expect(body).toEqual({ ok: true });

    const postLogout = await manager.detect({ profile: "matrix-a", cliPath: fakeCli });
    expect(postLogout.loggedIn).toBe(false);
  });

  it("marks linux/arm64 as qrSupported=false and sets resultBudget=24000 for douyin-open bundles", async () => {
    const work = makeTmp("dbc-dy-arm-");
    const manager = createDouyinMcpManager({
      dataDir: work,
      platform: "linux",
      arch: "arm64",
      env: { PATH: "" },
      homeDir: work,
    });
    const d = await manager.detect();
    expect(d.qrSupported).toBe(false);
    await expect(manager.startQr()).rejects.toThrow("arm64");

    const spec = buildMarketMcpSpec({
      dataDir: work,
      mode: {
        id: "official-cli",
        label: "official",
        runtime_type: "managed_bundle",
        fields: [{ key: "DOUYIN_PROFILE", label: "profile", required: false, secret: false, default: "default" }],
      },
      publicFields: { DOUYIN_PROFILE: "shop1" },
      vaultSecretIds: {},
      bundlePath: join(work, "donebot", "mcp-bundles", "douyin-open", "1.0.0", "index.mjs"),
    });
    expect(spec.resultBudget).toBe(24_000);
  });
});
