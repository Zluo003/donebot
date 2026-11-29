import { describe, expect, it, vi } from "vitest";
import type { AppConfig } from "../config.ts";
import type { DoneBotGateway } from "./gateway.ts";
import {
  createDoneBotHelpers,
  describeDoneBotDecider,
  doneBotDeciderReady,
  doneBotExtractorReady,
} from "./helpers.ts";

describe("DoneBot decision routing", () => {
  it("uses the original Jev System One request through the fixed gateway", async () => {
    const state = { message: "Which bot should answer?" };
    const request = vi.fn(async (_path: string, _init?: RequestInit) => new Response(JSON.stringify({
      answers: { answer: { type: "choice", choice: "bot-a", probabilities: { "bot-a": 0.9, "bot-b": 0.1 } } },
    }), { status: 200, headers: { "content-type": "application/json" } }));
    const gateway = { authenticated: () => true, request } as unknown as DoneBotGateway;
    const config = () => ({ decider: { provider: "openrouter", enabled: true, jobs: { roomRouting: true } } }) as AppConfig;
    const { decider } = createDoneBotHelpers(gateway, config);

    const result = await decider.choose("roomRouting", state, {
      instructions: "Pick the best responder.",
      options: { "bot-a": "Handles design", "bot-b": "Handles operations" },
    });
    expect(result).toStrictEqual({ ok: true, provider: "jev", answers: {
      type: "choice", choice: "bot-a", pTop: 0.9, margin: 0.8, probabilities: { "bot-a": 0.9, "bot-b": 0.1 },
    }, latencyMs: expect.any(Number) });

    expect(request).toHaveBeenCalledOnce();
    const [path, init] = request.mock.calls[0]!;
    expect(path).toBe("/v1/systemone");
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toMatchObject({
      model: "jev-latest",
      state,
      questions: { answer: { type: "choice", instructions: "Pick the best responder.", criteria: { "bot-a": "Handles design", "bot-b": "Handles operations" } } },
    });
  });

  it("does not fall back to an external decision provider when signed out", async () => {
    const request = vi.fn();
    const gateway = { authenticated: () => false, request } as unknown as DoneBotGateway;
    const config = () => ({ decider: { enabled: true } }) as AppConfig;
    const { decider } = createDoneBotHelpers(gateway, config);

    await expect(decider.choose("roomRouting", {}, {
      instructions: "Pick one.", options: { "bot-a": "A", "bot-b": "B" },
    })).resolves.toMatchObject({ ok: false, reason: "disabled" });
    expect(request).not.toHaveBeenCalled();
  });

  it("reports gateway-backed Jev as enabled when signed in so auto group chats route through donebot.cn", () => {
    expect(describeDoneBotDecider({} as AppConfig, true)).toEqual({
      provider: "jev",
      configured: true,
      enabled: true,
      included: true,
      jobs: { roomRouting: true },
    });
    expect(describeDoneBotDecider({} as AppConfig, false)).toMatchObject({
      provider: "jev",
      configured: false,
      enabled: false,
    });
    expect(describeDoneBotDecider({ decider: { enabled: false } } as AppConfig, true)).toMatchObject({
      provider: "jev",
      configured: true,
      enabled: false,
    });
  });

  it("exposes global decider and extractor readiness for gateway-backed Jev across all jobs", () => {
    expect(doneBotDeciderReady({} as AppConfig, true)).toBe(true);
    expect(doneBotDeciderReady({} as AppConfig, true, "roomRouting")).toBe(true);
    expect(doneBotDeciderReady({} as AppConfig, true, "inboxTriage")).toBe(true);
    expect(doneBotExtractorReady({} as AppConfig, true)).toBe(true);
    expect(doneBotExtractorReady({} as AppConfig, true, "inboxTriage")).toBe(true);

    expect(doneBotDeciderReady({} as AppConfig, false, "inboxTriage")).toBe(false);
    expect(doneBotExtractorReady({} as AppConfig, false, "inboxTriage")).toBe(false);
    expect(doneBotDeciderReady({ decider: { enabled: false } } as AppConfig, true, "inboxTriage")).toBe(false);
    expect(doneBotExtractorReady({ decider: { enabled: false } } as AppConfig, true, "inboxTriage")).toBe(false);
    expect(doneBotDeciderReady({ decider: { provider: "off" } } as AppConfig, true)).toBe(false);
    expect(doneBotDeciderReady({ decider: { jobs: { inboxTriage: false } } } as AppConfig, true, "inboxTriage")).toBe(false);
    expect(doneBotDeciderReady({ decider: { jobs: { inboxTriage: false } } } as AppConfig, true, "roomRouting")).toBe(true);
    expect(doneBotExtractorReady({ decider: { jobs: { inboxTriage: false } } } as AppConfig, true, "inboxTriage")).toBe(false);
    expect(doneBotExtractorReady({ decider: { jobs: { inboxTriage: false } } } as AppConfig, true, "botExtract")).toBe(true);
  });

  it("routes inboxTriage and botDecide through /v1/systemone with jev-latest without any local key", async () => {
    const request = vi.fn(async (_path: string, _init?: RequestInit) => new Response(JSON.stringify({
      answers: { answer: { type: "choice", choice: "reply", probabilities: { reply: 0.85, important: 0.1, skip: 0.05 } } },
    }), { status: 200, headers: { "content-type": "application/json" } }));
    const gateway = { authenticated: () => true, request } as unknown as DoneBotGateway;
    const { decider } = createDoneBotHelpers(gateway, () => ({} as AppConfig));

    const triage = await decider.choose("inboxTriage", { email: { from: "a@b.test", subject: "Hi", preview: "Need quote" } }, {
      instructions: "Sort email.",
      options: { reply: "Needs reply", important: "Important", skip: "Skip" },
    });
    expect(triage).toMatchObject({ ok: true, provider: "jev", answers: { choice: "reply" } });

    const pick = await decider.choose("botDecide", { connected_apps: ["gmail"], bots: [{ name: "Chief" }] }, {
      instructions: "Pick app.",
      options: { reply: "A", important: "B", skip: "C" },
    });
    expect(pick).toMatchObject({ ok: true, provider: "jev", answers: { choice: "reply" } });
    expect(request).toHaveBeenCalledTimes(2);
    for (const [path, init] of request.mock.calls) {
      expect(path).toBe("/v1/systemone");
      expect(JSON.parse(String(init?.body))).toMatchObject({ model: "jev-latest" });
    }
  });

  it("parses fenced JSON from the gateway text model during extraction", async () => {
    const sse = [
      `data: ${JSON.stringify({ choices: [{ delta: { content: "```json\n{\"values\":{\"total\":1080,\"paid\":true}}\n```" }, finish_reason: "stop" }] })}\n\n`,
      "data: [DONE]\n\n",
    ].join("");
    const request = vi.fn(async () => new Response(sse, { status: 200, headers: { "content-type": "text/event-stream" } }));
    const gateway = {
      authenticated: () => true,
      models: () => ({
        defaults: { text: "deepseek-flash" },
        models: [{ id: "deepseek-flash", display_name: "DeepSeek Flash", media_types: ["text"], interfaces: ["openai.chat_completions"] }],
      }),
      request,
    } as unknown as DoneBotGateway;
    const { extractor } = createDoneBotHelpers(gateway, () => ({} as AppConfig));
    const result = await extractor.extract("inboxTriage", { total: { type: "number" }, paid: { type: "boolean" } }, { text: "Total 1080 paid" });
    expect(result).toMatchObject({ ok: true, provider: "donebot", values: { total: 1080, paid: true } });
  });
});
