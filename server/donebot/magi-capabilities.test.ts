import { describe, expect, it } from "vitest";
import { modelCapabilities } from "./capabilities.ts";
import { doneBotMediaModel } from "./catalog.ts";
import { DONEBOT_MEDIA_MODELS, doneBotClientMediaCatalog } from "./media-registry.ts";
import { mediaModelSchema } from "./media-model-schema.ts";
import { UNIFIED_MEDIA_PROTOCOL } from "./unified-media.ts";
import { FAKE_DONEBOT_CATALOG } from "../testing/fake-donebot-gateway.ts";

function magiCatalog() {
  const catalog = structuredClone(FAKE_DONEBOT_CATALOG);
  catalog.models.push(
    {
      id: "magi-2",
      display_name: "magi-2",
      media_types: ["video"],
      interfaces: ["openai.videos"],
      platforms: ["openai"],
      pricing: { currency: "CNY", unit: "second", tiers: { "1080p": 3 } },
    },
    {
      id: "magi-2-times",
      display_name: "magi-2-times",
      media_types: ["video"],
      interfaces: ["openai.videos"],
      platforms: ["openai"],
      pricing: { currency: "CNY", unit: "second", tiers: { "1080p": 2.5 } },
    },
  );
  return doneBotClientMediaCatalog(catalog)!;
}

const ref = (type: "image" | "video" | "audio" = "image", role: "reference" | "first_frame" | "last_frame" = "reference", i = 1) => ({
  type,
  role,
  url: `https://assets.invalid/${type}-${i}`,
});

describe("magi-2 client registration", () => {
  it("registers magi-2 and magi-2-times without changing the default video model", () => {
    const local = magiCatalog();
    expect(DONEBOT_MEDIA_MODELS.video).toBe("seedance-2-5");
    const magi = local.models.find(m => m.id === "magi-2")!;
    const magiTimes = local.models.find(m => m.id === "magi-2-times")!;
    expect(magi.display_name).toBe("Magi 2");
    expect(magiTimes.display_name).toBe("Magi 2 (Times)");

    const cap = modelCapabilities(magi);
    expect(cap.availability.usable).toBe(true);
    expect(cap.client.referenceLimits.maxFiles).toBe(20);
    expect(cap.client.operations).toEqual(["generate", "first_frame", "first_last_frame", "multimodal_reference"]);
    expect(cap.client.operations).not.toContain("edit");
    expect(cap.client.operations).not.toContain("extend");
    expect(cap.client.defaultMode).toBe("multimodal_reference");

    const schema = mediaModelSchema(magi).parameters as { properties: Record<string, Record<string, unknown>> };
    expect(schema.properties.resolution).toMatchObject({ enum: ["1080p"] });
    expect(schema.properties.duration).toMatchObject({ minimum: 5, maximum: 30 });
    expect(schema.properties.aspect_ratio).toMatchObject({ enum: ["16:9", "9:16", "4:3", "3:4", "1:1", "21:9"] });
    expect(schema.properties.options?.properties).not.toHaveProperty("media");
    expect(schema.properties.options?.properties).not.toHaveProperty("first_frame_url");
    expect(schema.properties.options?.properties).not.toHaveProperty("last_frame_url");
  });

  it("normalizes defaults and validates text, multimodal references, and explicit frame modes", () => {
    const local = magiCatalog();
    const model = doneBotMediaModel(local, "magi-2", "video");

    const text = model.normalizeParameters!({ protocol: UNIFIED_MEDIA_PROTOCOL, mode: "text", prompt: "aerial highway" }, "generate");
    expect(text).toMatchObject({ duration: 6, resolution: "1080p", aspect_ratio: "16:9" });
    expect(() => model.validate!(text, "generate")).not.toThrow();

    // 10 images + 5 videos + 5 audios = 20 total
    const maxRefs = [
      ...Array.from({ length: 10 }, (_, i) => ref("image", "reference", i + 1)),
      ...Array.from({ length: 5 }, (_, i) => ref("video", "reference", i + 1)),
      ...Array.from({ length: 5 }, (_, i) => ref("audio", "reference", i + 1)),
    ];
    const multimodal = model.normalizeParameters!({
      protocol: UNIFIED_MEDIA_PROTOCOL,
      mode: "reference",
      prompt: "follow motion and rhythm",
      duration: 30,
      resolution: "1080p",
      aspect_ratio: "21:9",
      references: maxRefs,
    }, "generate");
    expect(() => model.validate!(multimodal, "generate")).not.toThrow();

    // Exceeding per-modality limits fails
    expect(() => model.validate!({ ...multimodal, references: [...maxRefs.slice(0, 10), ref("image", "reference", 11)] }, "generate")).toThrow("image references");
    expect(() => model.validate!({ ...multimodal, references: Array.from({ length: 6 }, (_, i) => ref("video", "reference", i + 1)) }, "generate")).toThrow("video references");
    expect(() => model.validate!({ ...multimodal, references: Array.from({ length: 6 }, (_, i) => ref("audio", "reference", i + 1)) }, "generate")).toThrow("audio references");

    // Explicit first_frame and first_last_frame use explicit ratios (not adaptive)
    for (const ratio of ["16:9", "9:16", "4:3", "3:4", "1:1", "21:9"]) {
      const first = model.normalizeParameters!({
        protocol: UNIFIED_MEDIA_PROTOCOL,
        mode: "first_frame",
        prompt: "start from frame",
        duration: 5,
        resolution: "1080p",
        aspect_ratio: ratio,
        references: [ref("image", "first_frame")],
      }, "generate");
      expect(() => model.validate!(first, "generate")).not.toThrow();
    }
    const firstLast = model.normalizeParameters!({
      protocol: UNIFIED_MEDIA_PROTOCOL,
      mode: "first_last_frame",
      prompt: "start to end",
      duration: 8,
      resolution: "1080p",
      aspect_ratio: "16:9",
      references: [ref("image", "first_frame", 1), ref("image", "last_frame", 2)],
    }, "generate");
    expect(() => model.validate!(firstLast, "generate")).not.toThrow();

    // Reject invalid resolutions, durations, adaptive ratio, unsupported modes, and mixed roles
    for (const bad of [
      { ...text, resolution: "720p" },
      { ...text, duration: 4 },
      { ...text, duration: 31 },
      { ...text, aspect_ratio: "adaptive" },
      { ...text, output_format: "mov" },
      { ...text, mode: "edit", references: [ref("video", "reference")] },
      { ...text, mode: "extend", references: [ref("video", "reference")] },
      { ...text, mode: "first_last_frame", references: [ref("image", "last_frame")] },
      { ...text, mode: "first_frame", references: [ref("image", "first_frame"), ref("image", "reference")] },
    ]) {
      expect(() => model.validate!(bad, "generate")).toThrow();
    }
  });

  it("validates native Magi 2 request parameters", () => {
    const local = magiCatalog();
    const model = doneBotMediaModel(local, "magi-2", "video");
    const native = model.normalizeParameters!({ prompt: "waves" }, "generate");
    expect(native).toEqual({ duration: 6, resolution: "1080p", ratio: "16:9", prompt: "waves" });
    expect(() => model.validate!(native, "generate")).not.toThrow();
    expect(() => model.validate!({ ...native, resolution: "720p" }, "generate")).toThrow("1080p");
    expect(() => model.validate!({ ...native, stream: true }, "generate")).toThrow("streaming");
    expect(() => model.validate!({ ...native, last_frame_url: "https://assets.invalid/end.jpg" }, "generate")).toThrow("first_frame_url");
  });
});
