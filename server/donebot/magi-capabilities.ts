import type { NativeModel } from "./capabilities.ts";
import type { MediaReferencePolicy } from "./media-assets.ts";

export const MAGI2_SOURCE = "https://token.secure-skill.com/docs#magi-2-video";
export const MAGI2_RATIOS = ["16:9", "9:16", "4:3", "3:4", "1:1", "21:9"];
export const MAGI2_RESOLUTIONS = ["1080p"];
export const MAGI2_FIELDS = ["model", "prompt", "resolution", "duration", "ratio", "media", "first_frame_url", "last_frame_url", "stream"];

export const MAGI2_MODE_GUIDANCE = "Magi 2 mode selection: without reference material use text. With any supplied image/video/audio material use reference by default, including one image or two images; image count never selects a frame mode. Only an explicit request for 图生视频/image-to-video/i2v or 首帧/first frame selects first_frame with one image. Only an explicit request for 首尾帧/first and last frames selects first_last_frame with two images, ordered as the requested start and end. Frame modes cannot mix with reference media. Explicit video edit and extend are unsupported.";

export const MAGI2_REFERENCE_GUIDANCE = "References: <=20 files total across all modalities (<=10 images, <=5 videos recommended >=2s, <=5 audios recommended >=2s). Use local_path files; first_frame/last_frame cannot be combined with reference media, and last_frame requires first_frame.";

export function isMagi2Model(id: string): boolean {
  return id === "magi-2" || id === "magi-2-times";
}

export function magi2Video(officialId: "magi-2" | "magi-2-times"): NativeModel {
  return {
    officialId,
    kind: "video",
    tools: false,
    input: ["text", "image", "video", "audio"],
    output: ["video", "audio"],
    streaming: false,
    verifiedAt: "2026-12-02",
    sources: [MAGI2_SOURCE],
    media: {
      operations: ["generate", "first_frame", "first_last_frame", "multimodal_reference"],
      maxReferences: { image: 10, video: 5, audio: 5 },
      resolutions: [...MAGI2_RESOLUTIONS],
      aspectRatios: [...MAGI2_RATIOS],
      formats: ["mp4"],
      duration: { min: 5, max: 30, automatic: false },
      audioOnlyReference: true,
      videoOutput: {
        fps: 24,
        audioChannels: 2,
        defaultResolution: "1080p",
        defaultRatio: "16:9",
        defaultFormat: "mp4",
        defaultDuration: 6,
        highResolutionHevc10Bit: [],
      },
      notes: [
        "Magi 2 requires explicit resolution=1080p, integer duration 5..30 seconds, and ratio in 16:9/9:16/4:3/3:4/1:1/21:9.",
        "Without media it generates text-to-video; reference mode accepts up to 10 images, 5 videos, and 5 audios (20 total).",
        "First/last frame mode uses top-level first_frame_url/last_frame_url and cannot be combined with reference media; last_frame_url requires first_frame_url. Video edit, extend, and streaming are unsupported.",
      ],
    },
  };
}

const localFile = {
  type: "object",
  additionalProperties: false,
  properties: { local_path: { type: "string" } },
  required: ["local_path"],
};

export const magi2ParameterSchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    prompt: { type: "string", minLength: 1 },
    duration: { type: "integer", minimum: 5, maximum: 30, default: 6 },
    resolution: { type: "string", enum: [...MAGI2_RESOLUTIONS], default: "1080p" },
    ratio: { type: "string", enum: [...MAGI2_RATIOS], default: "16:9" },
    media: {
      type: "array",
      maxItems: 20,
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          type: { type: "string", enum: ["reference_image", "reference_video", "reference_audio"] },
          url: localFile,
        },
        required: ["type", "url"],
      },
    },
    first_frame_url: localFile,
    last_frame_url: localFile,
    stream: { type: "boolean", enum: [false] },
  },
  required: ["prompt", "resolution", "duration", "ratio"],
};

export const magi2ParameterRules = {
  fields: MAGI2_FIELDS.filter(field => field !== "model"),
  required: ["prompt", "resolution", "duration", "ratio"],
  references: "media:[{type:'reference_image'|'reference_video'|'reference_audio',url:{local_path:'/allowed/file'}}]; up to 10 images, 5 videos, and 5 audios (20 total). Explicit frame modes use first_frame_url and optional last_frame_url without media.",
  rules: [
    MAGI2_MODE_GUIDANCE,
    "Magi 2: 1080p only; integer duration 5..30 seconds (default 6); ratio must be one of 16:9, 9:16, 4:3, 3:4, 1:1, 21:9 (default 16:9); MP4 output only.",
    MAGI2_REFERENCE_GUIDANCE,
    "No video edit, extend or stream. Continue querying the original task while generation or settlement is pending; uncertain outcomes must not be resubmitted.",
  ],
};

export const magi2ReferencePolicy: MediaReferencePolicy = {
  maxFiles: 20,
  validateFile: file => {
    if (!file.mime.startsWith("image/") && !file.mime.startsWith("video/") && !file.mime.startsWith("audio/")) {
      throw new Error("Magi 2 accepts image, video, or audio references only.");
    }
  },
};

export function normalizeMagi2Parameters(parameters: Record<string, unknown>): Record<string, unknown> {
  return { duration: 6, resolution: "1080p", ratio: "16:9", ...parameters };
}

const isRecord = (value: unknown): Record<string, unknown> | undefined =>
  value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : undefined;

const isHttpsUrl = (value: unknown): boolean => {
  if (typeof value !== "string") return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" && !parsed.username && !parsed.password;
  } catch {
    return false;
  }
};

function failMagi(message: string): never {
  throw new Error(`Magi 2 parameters: ${message}`);
}

export function validateMagi2Parameters(parameters: Record<string, unknown>, operation: string): void {
  if (operation !== "generate") failMagi("only generation is supported.");
  for (const key of Object.keys(parameters)) {
    if (!MAGI2_FIELDS.includes(key)) failMagi(`unsupported field ${key}.`);
  }
  if (typeof parameters.prompt !== "string" || !parameters.prompt.trim()) failMagi("prompt is required.");
  if (parameters.resolution !== "1080p") failMagi("resolution must be 1080p.");
  if (typeof parameters.duration !== "number" || !Number.isInteger(parameters.duration) || parameters.duration < 5 || parameters.duration > 30) {
    failMagi("duration must be an integer from 5 to 30.");
  }
  if (!MAGI2_RATIOS.includes(String(parameters.ratio))) failMagi(`ratio must be one of ${MAGI2_RATIOS.join(", ")}.`);
  if (parameters.stream !== undefined && parameters.stream !== false) failMagi("streaming is unsupported.");
  const hasFirst = parameters.first_frame_url !== undefined;
  const hasLast = parameters.last_frame_url !== undefined;
  if (hasFirst && !isHttpsUrl(parameters.first_frame_url)) failMagi("first_frame_url must be an uploaded HTTPS image URL.");
  if (hasLast && !isHttpsUrl(parameters.last_frame_url)) failMagi("last_frame_url must be an uploaded HTTPS image URL.");
  if (hasLast && !hasFirst) failMagi("last_frame_url requires first_frame_url.");
  const media = parameters.media;
  if (media !== undefined) {
    if (!Array.isArray(media) || media.length > 20) failMagi("media must contain at most 20 reference entries.");
    if ((hasFirst || hasLast) && media.length > 0) failMagi("first_frame_url and last_frame_url cannot be combined with reference media.");
    let images = 0, videos = 0, audios = 0;
    for (const entry of media) {
      const obj = isRecord(entry);
      if (!obj || !isHttpsUrl(obj.url)) failMagi("media entries require uploaded HTTPS URLs.");
      if (obj.type === "reference_image") images++;
      else if (obj.type === "reference_video") videos++;
      else if (obj.type === "reference_audio") audios++;
      else failMagi("unsupported media type.");
    }
    if (images > 10 || videos > 5 || audios > 5) failMagi("media exceeds Magi 2 per-modality reference limits.");
  }
}
