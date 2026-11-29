/**
 * 内置零依赖通用 stdio -> Streamable HTTP / SSE 远程 MCP 桥接器源码。
 * 密钥仅由原版 mcpKeys 在子进程启动瞬间注入内存 env，config.json 零明文，错误日志自动脱敏。
 */
export const REMOTE_QUERY_BRIDGE_SOURCE = `// DoneBot built-in remote-query-bridge (auto-maintained; do not edit manually)
import { createInterface } from "node:readline";

const MAX_BYTES = 32 * 1024 * 1024;
const urlTemplate = (process.env.MCP_BRIDGE_URL_TEMPLATE || process.env.DONEBOT_BRIDGE_URL_TEMPLATE || "").trim();
const transportArg = process.argv.find((a) => a.startsWith("--transport="))?.slice("--transport=".length);
const transport = (transportArg || process.env.MCP_BRIDGE_TRANSPORT || process.env.DONEBOT_BRIDGE_TRANSPORT || "http").trim().toLowerCase();
const headersTemplateRaw = process.env.MCP_BRIDGE_HEADERS_JSON || process.env.DONEBOT_BRIDGE_HEADERS_JSON || "{}";

const secretSet = new Set();
function trackSecret(val) {
  if (typeof val !== "string") return;
  const trimmed = val.trim();
  if (trimmed.length >= 4) {
    secretSet.add(trimmed);
    try { secretSet.add(encodeURIComponent(trimmed)); } catch {}
  }
}

function trackUrlSecrets(rawUrl) {
  if (!rawUrl) return;
  trackSecret(rawUrl);
  try {
    const parsed = new URL(rawUrl);
    if (parsed.search && parsed.search.length >= 4) trackSecret(parsed.search);
    for (const val of parsed.searchParams.values()) trackSecret(val);
    for (const seg of parsed.pathname.split("/")) {
      if (seg.length >= 16) trackSecret(seg);
    }
  } catch {}
}

function redact(input) {
  let out = String(input ?? "");
  const ordered = [...secretSet].sort((a, b) => b.length - a.length);
  for (const s of ordered) {
    if (out.includes(s)) out = out.split(s).join("[REDACTED]");
  }
  out = out.replace(/([?&](?:key|api_key|apikey|token|access_token|secret|app_secret|sign|signature|auth)=)[^&\\s"'<>]+/giu, "$1[REDACTED]");
  out = out.replace(/(Bearer\\s+)[A-Za-z0-9._~+/=-]{8,}/giu, "$1[REDACTED]");
  return out;
}

function logErr(msg) {
  process.stderr.write("remote-query-bridge: " + redact(msg) + "\\n");
}

function send(frame) {
  process.stdout.write(JSON.stringify(frame) + "\\n");
}

function sendError(id, code, message) {
  const safeId = (typeof id === "string" || (typeof id === "number" && Number.isFinite(id))) ? id : null;
  send({ jsonrpc: "2.0", id: safeId, error: { code, message: redact(message).slice(0, 1000) } });
}

function resolveTemplateUrl(tpl) {
  if (!tpl) throw new Error("missing MCP_BRIDGE_URL_TEMPLATE");
  const missing = [];
  const wholeMatch = /^\\{\\{([A-Za-z_][A-Za-z0-9_]*)\\}\\}$/.exec(tpl);
  let resolved;
  if (wholeMatch) {
    const key = wholeMatch[1];
    const val = (process.env[key] ?? "").trim();
    if (!val) missing.push(key);
    else trackSecret(val);
    resolved = val;
  } else {
    resolved = tpl.replace(/\\{\\{([A-Za-z_][A-Za-z0-9_]*)\\}\\}/gu, (_all, key, offset) => {
      const val = (process.env[key] ?? "").trim();
      if (!val) {
        missing.push(key);
        return "";
      }
      trackSecret(val);
      return offset === 0 ? val : encodeURIComponent(val);
    });
  }
  if (missing.length > 0) {
    throw new Error("missing required variable: " + missing.join(", "));
  }
  let parsed;
  try {
    parsed = new URL(resolved);
  } catch {
    throw new Error("invalid resolved upstream URL");
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("upstream URL must use http:// or https://");
  }
  trackUrlSecrets(parsed.toString());
  return parsed.toString();
}

function resolveTemplateHeaders(rawJson) {
  let parsed = {};
  try {
    parsed = JSON.parse(rawJson || "{}");
  } catch {
    throw new Error("invalid MCP_BRIDGE_HEADERS_JSON");
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("MCP_BRIDGE_HEADERS_JSON must be a JSON object");
  }
  const out = {};
  for (const [name, tpl] of Object.entries(parsed)) {
    if (typeof tpl !== "string") continue;
    let emptyVar = false;
    const val = tpl.replace(/\\{\\{([A-Za-z_][A-Za-z0-9_]*)\\}\\}/gu, (_all, key) => {
      const envVal = (process.env[key] ?? "").trim();
      if (!envVal) {
        emptyVar = true;
        return "";
      }
      trackSecret(envVal);
      return envVal;
    });
    if (emptyVar && (!val.trim() || /^Bearer\\s*$/i.test(val.trim()))) continue;
    if (/[\\r\\n]/.test(val)) throw new Error("header value contains newline: " + name);
    trackSecret(val);
    for (const part of val.split(/\\s+/)) {
      if (part.length >= 8) trackSecret(part);
    }
    out[name] = val;
  }
  return out;
}

let resolvedUrl;
let baseHeaders;
try {
  resolvedUrl = resolveTemplateUrl(urlTemplate);
  baseHeaders = resolveTemplateHeaders(headersTemplateRaw);
} catch (err) {
  logErr(err instanceof Error ? err.message : String(err));
  process.exit(1);
}

let sessionId = null;
let protocolVersion = null;
let initialized = false;
let closing = false;
const pending = new Map();
const activeTasks = new Set();
const sseAbort = new AbortController();
let sseEndpointPromise = null;

function exitAfterFlush(code = 1) {
  closing = true;
  rl.close();
  sseAbort.abort();
  process.stdout.write("", () => process.exit(code));
  setTimeout(() => process.exit(code), 150).unref();
}

function stripInitializeExtensions(frame) {
  if (!frame || frame.method !== "initialize" || !frame.params || typeof frame.params !== "object") return null;
  const caps = frame.params.capabilities;
  if (!caps || typeof caps !== "object" || !("extensions" in caps)) return null;
  const { extensions: _drop, ...restCaps } = caps;
  return { ...frame, params: { ...frame.params, capabilities: restCaps } };
}

function requestKey(id) {
  return (typeof id === "string" || (typeof id === "number" && Number.isFinite(id))) ? typeof id + ":" + id : undefined;
}

function buildHeaders(extra = {}) {
  const headers = new Headers(baseHeaders);
  headers.set("accept", "application/json, text/event-stream");
  if (sessionId) headers.set("mcp-session-id", sessionId);
  if (protocolVersion) headers.set("mcp-protocol-version", protocolVersion);
  for (const [k, v] of Object.entries(extra)) headers.set(k, v);
  return headers;
}

async function readBoundedText(response, limit = MAX_BYTES) {
  const reader = response.body?.getReader();
  if (!reader) return "";
  const decoder = new TextDecoder();
  let text = "";
  let total = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) return text + decoder.decode();
    total += value.byteLength;
    if (total > limit) {
      await reader.cancel().catch(() => {});
      throw new Error("response body too large");
    }
    text += decoder.decode(value, { stream: true });
  }
}

function parseSseBlock(block) {
  let event = "message";
  const data = [];
  for (const line of block.split("\\n")) {
    if (!line || line.startsWith(":")) continue;
    const colon = line.indexOf(":");
    const field = colon === -1 ? line : line.slice(0, colon);
    let value = colon === -1 ? "" : line.slice(colon + 1);
    if (value.startsWith(" ")) value = value.slice(1);
    if (field === "event") event = value;
    else if (field === "data") data.push(value);
  }
  return data.length ? { event, data: data.join("\\n") } : null;
}

async function readSseStream(response, signal, onEvent, flushAtEnd = false) {
  const reader = response.body?.getReader();
  if (!reader) throw new Error("empty event stream");
  const decoder = new TextDecoder();
  let buffer = "";
  let afterCr = false;
  let bytes = 0;
  const onAbort = () => void reader.cancel().catch(() => {});
  signal.addEventListener("abort", onAbort, { once: true });
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) {
        const tail = flushAtEnd ? parseSseBlock(buffer + decoder.decode()) : null;
        if (tail) onEvent(tail);
        return;
      }
      bytes += value.byteLength;
      if (bytes > MAX_BYTES) throw new Error("event stream too large");
      const chunk = decoder.decode(value, { stream: true });
      if (chunk) {
        const start = afterCr && chunk.startsWith("\\n") ? 1 : 0;
        afterCr = chunk.endsWith("\\r");
        buffer += chunk.slice(start).replace(/\\r\\n?/g, "\\n");
      }
      let sep;
      while ((sep = buffer.indexOf("\\n\\n")) !== -1) {
        const block = buffer.slice(0, sep);
        buffer = buffer.slice(sep + 2);
        const ev = parseSseBlock(block);
        if (ev && onEvent(ev) === "stop") {
          await reader.cancel().catch(() => {});
          return;
        }
      }
    }
  } finally {
    signal.removeEventListener("abort", onAbort);
  }
}

function sanitizeRpcFrame(msg) {
  if (!msg || typeof msg !== "object" || Array.isArray(msg)) return msg;
  if (msg.error && typeof msg.error === "object") {
    const err = { ...msg.error };
    if (typeof err.message === "string") err.message = redact(err.message);
    if (typeof err.data === "string") err.data = redact(err.data);
    return { ...msg, error: err };
  }
  return msg;
}

function extractNonRpcErrorSummary(obj) {
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return null;
  const parts = [];
  for (const key of ["infocode", "code", "errcode", "info", "message", "errmsg", "msg", "error"]) {
    const v = obj[key];
    if (typeof v === "string" && v.trim()) parts.push(v.trim());
    else if (typeof v === "number") parts.push(String(v));
  }
  return parts.length ? parts.join(" - ") : null;
}

function forwardParsedPayload(parsed, reqId, reqMethod) {
  const frames = Array.isArray(parsed) ? parsed : (parsed && typeof parsed === "object" ? [parsed] : []);
  let matched = false;
  let matchedError = false;
  for (const raw of frames) {
    if (!raw || typeof raw !== "object") continue;
    const isJsonRpc = raw.jsonrpc === "2.0" || "result" in raw || "error" in raw || typeof raw.method === "string";
    if (!isJsonRpc) {
      if (reqId !== undefined) {
        const summary = extractNonRpcErrorSummary(raw) || "unexpected non-JSON-RPC response";
        logErr("upstream error payload: " + summary);
        sendError(reqId, -32603, summary);
        matched = true;
        matchedError = true;
      }
      continue;
    }
    const clean = sanitizeRpcFrame(raw);
    if (reqMethod === "initialize" && clean.result && typeof clean.result === "object") {
      initialized = true;
      if (typeof clean.result.protocolVersion === "string") protocolVersion = clean.result.protocolVersion;
    }
    if (clean.error && typeof clean.error.message === "string") {
      logErr("upstream rpc error: " + clean.error.message);
      if (reqId !== undefined && clean.id === reqId) matchedError = true;
    }
    send(clean);
    if (reqId !== undefined && clean.id === reqId) matched = true;
  }
  return { matched, matchedError };
}

async function handleStreamableHttp(frame, signal, allowRetryWithoutExtensions = true) {
  const isRequest = requestKey(frame.id) !== undefined;
  const isInit = frame.method === "initialize";
  let response;
  try {
    response = await fetch(resolvedUrl, {
      method: "POST",
      headers: buildHeaders({ "content-type": "application/json" }),
      body: JSON.stringify(frame),
      signal,
    });
  } catch (err) {
    if (signal.aborted) {
      if (isRequest) sendError(frame.id, -32800, "MCP request cancelled");
      return;
    }
    const causeMsg = err && typeof err === "object" && err.cause && typeof err.cause === "object" ? String(err.cause.message || err.cause.code || "") : "";
    const detail = ((err instanceof Error ? err.message : String(err)) + (causeMsg ? " " + causeMsg : "")).trim();
    logErr("fetch failed: " + detail);
    if (isRequest) sendError(frame.id, -32603, "network unreachable: " + detail);
    if (isInit && !initialized) exitAfterFlush(1);
    return;
  }

  const nextSession = response.headers.get("mcp-session-id");
  if (nextSession) sessionId = nextSession;

  if (!response.ok) {
    if (isInit && response.status === 400 && allowRetryWithoutExtensions) {
      const stripped = stripInitializeExtensions(frame);
      if (stripped) {
        await response.body?.cancel().catch(() => {});
        sessionId = null;
        await handleStreamableHttp(stripped, signal, false);
        return;
      }
    }
    let snippet = "";
    try { snippet = redact(await readBoundedText(response, 4096)).replace(/\\s+/g, " ").trim().slice(0, 400); } catch {}
    const msg = "HTTP " + response.status + (snippet ? ": " + snippet : "");
    logErr(msg);
    if (isRequest) sendError(frame.id, -32603, msg);
    if (isInit && !initialized) exitAfterFlush(1);
    return;
  }

  if (response.status === 202 || response.status === 204) {
    await response.body?.cancel().catch(() => {});
    if (isRequest) send({ jsonrpc: "2.0", id: frame.id, result: {} });
    return;
  }

  const ctype = (response.headers.get("content-type") || "").toLowerCase();
  if (ctype.includes("text/event-stream")) {
    let answered = false;
    let initErrored = false;
    try {
      await readSseStream(response, signal, (ev) => {
        if (ev.event !== "message") return undefined;
        let parsed;
        try { parsed = JSON.parse(ev.data); } catch { return undefined; }
        const res = forwardParsedPayload(parsed, isRequest ? frame.id : undefined, frame.method);
        if (res.matched) {
          answered = true;
          initErrored = res.matchedError;
          return "stop";
        }
        return undefined;
      }, true);
    } catch (err) {
      logErr("sse read error: " + (err instanceof Error ? err.message : String(err)));
      if (isRequest && !answered) sendError(frame.id, -32603, err instanceof Error ? err.message : "SSE read failed");
      if (isInit && !initialized) exitAfterFlush(1);
      return;
    }
    if (isRequest && !answered) {
      sendError(frame.id, -32603, "event stream ended without response");
      if (isInit && !initialized) exitAfterFlush(1);
    } else if (isInit && initErrored && !initialized) {
      exitAfterFlush(1);
    }
    return;
  }

  const rawText = await readBoundedText(response, MAX_BYTES);
  if (!rawText.trim()) {
    if (isRequest) sendError(frame.id, -32603, "empty upstream response");
    if (isInit && !initialized) exitAfterFlush(1);
    return;
  }
  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    const safeText = redact(rawText).replace(/\\s+/g, " ").trim().slice(0, 300);
    logErr("non-json response: " + safeText);
    if (isRequest) sendError(frame.id, -32603, "unexpected non-JSON response: " + safeText);
    if (isInit && !initialized) exitAfterFlush(1);
    return;
  }
  const res = forwardParsedPayload(parsed, isRequest ? frame.id : undefined, frame.method);
  if (isRequest && !res.matched) {
    sendError(frame.id, -32603, "upstream response did not answer request");
    if (isInit && !initialized) exitAfterFlush(1);
  } else if (isInit && res.matchedError && !initialized) {
    exitAfterFlush(1);
  }
}

function ensureSseEndpoint(signal) {
  if (sseEndpointPromise) return sseEndpointPromise;
  sseEndpointPromise = new Promise((resolveEndpoint, rejectEndpoint) => {
    let settled = false;
    const fail = (err) => {
      if (!settled) {
        settled = true;
        rejectEndpoint(err);
      }
      sseEndpointPromise = null;
    };
    const headers = buildHeaders({ accept: "text/event-stream" });
    fetch(resolvedUrl, { method: "GET", headers, signal: AbortSignal.any([signal, sseAbort.signal]) })
      .then(async (response) => {
        if (!response.ok) {
          let snippet = "";
          try { snippet = redact(await readBoundedText(response, 4096)).replace(/\\s+/g, " ").trim().slice(0, 400); } catch {}
          const msg = "HTTP " + response.status + (snippet ? ": " + snippet : "");
          logErr("sse open failed: " + msg);
          fail(new Error(msg));
          return;
        }
        await readSseStream(response, sseAbort.signal, (ev) => {
          if (ev.event === "endpoint") {
            if (!settled) {
              settled = true;
              try {
                const postUrl = new URL(ev.data.trim(), resolvedUrl).toString();
                trackUrlSecrets(postUrl);
                resolveEndpoint(postUrl);
              } catch {
                rejectEndpoint(new Error("invalid SSE endpoint event"));
              }
            }
            return undefined;
          }
          if (ev.event !== "message") return undefined;
          let parsed;
          try { parsed = JSON.parse(ev.data); } catch { return undefined; }
          const frames = Array.isArray(parsed) ? parsed : [parsed];
          for (const msg of frames) {
            if (!msg || typeof msg !== "object") continue;
            const clean = sanitizeRpcFrame(msg);
            if (clean.result && typeof clean.result === "object" && typeof clean.result.protocolVersion === "string") {
              initialized = true;
              protocolVersion = clean.result.protocolVersion;
            }
            send(clean);
          }
          return undefined;
        });
        fail(new Error("SSE stream closed"));
      })
      .catch((err) => {
        const msg = err instanceof Error ? err.message : String(err);
        logErr("sse stream error: " + msg);
        fail(new Error(redact(msg)));
      });
  });
  return sseEndpointPromise;
}

async function handleLegacySse(frame, signal) {
  const isRequest = requestKey(frame.id) !== undefined;
  const isInit = frame.method === "initialize";
  let postUrl;
  try {
    postUrl = await ensureSseEndpoint(signal);
  } catch (err) {
    if (isRequest) sendError(frame.id, -32603, err instanceof Error ? err.message : "SSE connect failed");
    if (isInit && !initialized) exitAfterFlush(1);
    return;
  }
  try {
    const response = await fetch(postUrl, {
      method: "POST",
      headers: buildHeaders({ "content-type": "application/json" }),
      body: JSON.stringify(frame),
      signal,
    });
    if (!response.ok) {
      let snippet = "";
      try { snippet = redact(await readBoundedText(response, 4096)).replace(/\\s+/g, " ").trim().slice(0, 400); } catch {}
      const msg = "HTTP " + response.status + (snippet ? ": " + snippet : "");
      logErr("sse post failed: " + msg);
      if (isRequest) sendError(frame.id, -32603, msg);
      if (isInit && !initialized) exitAfterFlush(1);
      return;
    }
    await response.body?.cancel().catch(() => {});
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    logErr("sse post network error: " + msg);
    if (isRequest) sendError(frame.id, -32603, "network unreachable: " + msg);
    if (isInit && !initialized) exitAfterFlush(1);
  }
}

async function handleFrame(frame) {
  if (!frame || typeof frame !== "object" || Array.isArray(frame)) {
    sendError(null, -32600, "Invalid JSON-RPC frame");
    return;
  }
  if (frame.method === "notifications/cancelled") {
    const key = frame.params && typeof frame.params === "object" ? requestKey(frame.params.requestId) : undefined;
    if (key) pending.get(key)?.abort();
    return;
  }
  const key = requestKey(frame.id);
  const controller = new AbortController();
  if (key) pending.set(key, controller);
  const timeoutMs = frame.method === "tools/call" ? 120_000 : 30_000;
  const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(timeoutMs)]);
  try {
    if (transport === "sse") await handleLegacySse(frame, signal);
    else await handleStreamableHttp(frame, signal);
  } finally {
    if (key) pending.delete(key);
  }
}

const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on("line", (line) => {
  if (closing || !line.trim()) return;
  let parsed;
  try { parsed = JSON.parse(line); } catch {
    sendError(null, -32700, "Invalid JSON-RPC frame");
    return;
  }
  const task = handleFrame(parsed);
  activeTasks.add(task);
  void task.finally(() => activeTasks.delete(task));
});

async function shutdown() {
  if (closing) return;
  closing = true;
  rl.close();
  sseAbort.abort();
  for (const ctrl of pending.values()) ctrl.abort();
  await Promise.allSettled(activeTasks);
  if (sessionId && transport !== "sse") {
    try {
      const resp = await fetch(resolvedUrl, {
        method: "DELETE",
        headers: buildHeaders(),
        signal: AbortSignal.timeout(2_000),
      });
      await resp.body?.cancel().catch(() => {});
    } catch {}
  }
  process.exit(0);
}

rl.on("close", () => { void shutdown(); });
process.on("SIGTERM", () => { void shutdown(); });
process.on("SIGINT", () => { void shutdown(); });
`;
