/**
 * Client-side voice presentation metadata & capability normalization.
 * Single source of truth for registered model specs & validation lives in `shared/donebot-voice.ts`;
 * this module adds localized user-facing presentation labels for verified Qwen-Audio-3.1 voices
 * and legacy gpt-4o-mini-tts voices, plus graceful fallback when loading capabilities.
 */

import {
  DONEBOT_ASR_WS_PATH,
  DONEBOT_TTS_MODEL_PRIORITY,
  DONEBOT_VOICE_MODELS,
  doneBotSpeechModelSpec,
  doneBotSpeechVoices,
  isValidDoneBotVoiceId,
  type DoneBotCatalog,
  type DoneBotGatewayModel,
  type DoneBotVoiceCapabilities,
  type DoneBotVoiceDescriptor,
  type DoneBotVoiceGender,
} from "../../../shared/donebot";
import { resolveDoneBotLocale, type DoneBotMessage } from "@/donebot/i18n/core";
import { dtVoicePet, type VoicePetMessageKey } from "@/donebot/i18n/voice-pet";

export interface VoiceDisplayMeta {
  name: string;
  gender: DoneBotVoiceGender;
  shortStyle: string;
  description: string;
  tags?: string[];
  recommended?: boolean;
  legacyLabel?: string;
}

interface LocalizedVoiceDisplayMeta {
  readonly name: string | DoneBotMessage;
  readonly gender: DoneBotVoiceGender;
  readonly shortStyle: DoneBotMessage;
  readonly description: DoneBotMessage;
  readonly tags?: readonly DoneBotMessage[];
  readonly recommended?: boolean;
  readonly legacy?: boolean;
}

const VOICE_TAGS = {
  defaultRec: { en: "Recommended", zh: "默认推荐", "zh-tw": "預設推薦" },
  lively: { en: "Lively", zh: "活泼", "zh-tw": "活潑" },
  multiDialect: { en: "Multi-dialect", zh: "多方言", "zh-tw": "多方言" },
  gentle: { en: "Gentle", zh: "温柔", "zh-tw": "溫柔" },
  soothing: { en: "Soothing", zh: "治愈", "zh-tw": "療癒" },
  graceful: { en: "Graceful", zh: "优雅", "zh-tw": "優雅" },
  natural: { en: "Natural", zh: "自然", "zh-tw": "自然" },
  male: { en: "Male", zh: "男声", "zh-tw": "男聲" },
  steady: { en: "Steady", zh: "沉稳", "zh-tw": "沉穩" },
  warm: { en: "Warm", zh: "磁性", "zh-tw": "磁性" },
  friendly: { en: "Friendly", zh: "亲切", "zh-tw": "親切" },
  playful: { en: "Playful", zh: "俏丽", "zh-tw": "俏麗" },
  cute: { en: "Cute", zh: "可爱", "zh-tw": "可愛" },
  energetic: { en: "Energetic", zh: "元气", "zh-tw": "元氣" },
  bright: { en: "Bright", zh: "明亮", "zh-tw": "明亮" },
  clear: { en: "Clear", zh: "清亮", "zh-tw": "清亮" },
  soft: { en: "Soft", zh: "柔和", "zh-tw": "柔和" },
  sweet: { en: "Sweet", zh: "清甜", "zh-tw": "清甜" },
  pure: { en: "Pure", zh: "纯净", "zh-tw": "純淨" },
  intellectual: { en: "Poised", zh: "知性", "zh-tw": "知性" },
  crispPure: { en: "Crisp", zh: "清纯", "zh-tw": "清純" },
  english: { en: "English", zh: "英文", "zh-tw": "英文" },
  british: { en: "British", zh: "英式", "zh-tw": "英式" },
} as const satisfies Record<string, DoneBotMessage>;

function pickText(entry: string | DoneBotMessage): string {
  if (typeof entry === "string") return entry;
  const code = resolveDoneBotLocale();
  return entry[code] ?? entry.en;
}

function legacyEntry(
  name: string,
  gender: DoneBotVoiceGender,
  style: DoneBotMessage,
): LocalizedVoiceDisplayMeta {
  return { name, gender, shortStyle: style, description: style, legacy: true };
}

export const VERIFIED_VOICE_DISPLAY_META: Readonly<Record<string, LocalizedVoiceDisplayMeta>> = {
  "longanhuan_v3.1": {
    name: { en: "Long Anhuan", zh: "龙安欢", "zh-tw": "龍安歡" },
    gender: "female",
    shortStyle: { en: "Lively upbeat female", zh: "欢脱元气女声", "zh-tw": "活潑元氣女聲" },
    description: {
      en: "Upbeat, lively, and expressive with multi-dialect support",
      zh: "欢脱元气、开朗活泼，支持多方言与自然表达",
      "zh-tw": "活潑元氣、開朗大方，支援多方言與自然表達",
    },
    tags: [VOICE_TAGS.defaultRec, VOICE_TAGS.lively, VOICE_TAGS.multiDialect],
    recommended: true,
  },
  "longanlingxin_v3.1": {
    name: { en: "Long Anlingxin", zh: "龙安灵心", "zh-tw": "龍安靈心" },
    gender: "female",
    shortStyle: { en: "Gentle soothing female", zh: "温柔治愈女声", "zh-tw": "溫柔療癒女聲" },
    description: {
      en: "Warm, gentle, and reassuring—great for long chats and briefings",
      zh: "温柔细腻、温暖治愈陪伴，适合长对话与汇报",
      "zh-tw": "溫柔細膩、溫暖療癒陪伴，適合長對話與回報",
    },
    tags: [VOICE_TAGS.gentle, VOICE_TAGS.soothing, VOICE_TAGS.multiDialect],
  },
  "longanfengyue_v3.1": {
    name: { en: "Long Anfengyue", zh: "龙安风悦", "zh-tw": "龍安風悅" },
    gender: "female",
    shortStyle: { en: "Graceful melodic female", zh: "优雅动听女声", "zh-tw": "優雅動聽女聲" },
    description: {
      en: "Graceful and expressive—great for explanations and daily chats",
      zh: "优雅动听、表现力丰富，适合讲解与日常陪伴",
      "zh-tw": "優雅動聽、表現力豐富，適合講解與日常陪伴",
    },
    tags: [VOICE_TAGS.graceful, VOICE_TAGS.natural, VOICE_TAGS.multiDialect],
  },
  "xunanchuan_v3.1": {
    name: { en: "Xu Nanchuan", zh: "许南川", "zh-tw": "許南川" },
    gender: "male",
    shortStyle: { en: "Warm steady male", zh: "磁性沉稳男声", "zh-tw": "磁性沉穩男聲" },
    description: {
      en: "Warm, sincere, and steady narrative tone for briefings and discussions",
      zh: "磁性真诚、沉稳叙事感，适合播报与深度交流",
      "zh-tw": "磁性真誠、沉穩敘事感，適合播報與深度交流",
    },
    tags: [VOICE_TAGS.male, VOICE_TAGS.steady, VOICE_TAGS.warm],
  },
  "yuxiaoyun_v3.1": {
    name: { en: "Yu Xiaoyun", zh: "于小云", "zh-tw": "于小雲" },
    gender: "female",
    shortStyle: { en: "Friendly upbeat female", zh: "元气亲切女声", "zh-tw": "元氣親切女聲" },
    description: {
      en: "Friendly, crisp, and natural for everyday conversations",
      zh: "元气亲切自然，清晰明快，适合日常对话",
      "zh-tw": "元氣親切自然，清晰明快，適合日常對話",
    },
    tags: [VOICE_TAGS.friendly, VOICE_TAGS.natural],
  },
  "qiaoxiaojiao_v3.1": {
    name: { en: "Qiao Xiaojiao", zh: "乔小娇", "zh-tw": "喬小嬌" },
    gender: "female",
    shortStyle: { en: "Playful cute female", zh: "俏丽可爱女声", "zh-tw": "俏麗可愛女聲" },
    description: {
      en: "Playful, charming, and approachable with lively energy",
      zh: "俏丽可爱、灵动活泼，富有亲和力",
      "zh-tw": "俏麗可愛、靈動活潑，富有親和力",
    },
    tags: [VOICE_TAGS.playful, VOICE_TAGS.cute],
  },
  "xiaxiaochen_v3.1": {
    name: { en: "Xia Xiaochen", zh: "夏小晨", "zh-tw": "夏小晨" },
    gender: "female",
    shortStyle: { en: "Bright energetic female", zh: "元气明亮女声", "zh-tw": "元氣明亮女聲" },
    description: {
      en: "Bright, crisp, and brisk with refreshing energy",
      zh: "元气明亮、节奏轻快，声音清爽有活力",
      "zh-tw": "元氣明亮、節奏輕快，聲音清爽有活力",
    },
    tags: [VOICE_TAGS.energetic, VOICE_TAGS.bright],
  },
  "anmingyuan_v3.1": {
    name: { en: "An Mingyuan", zh: "安明远", "zh-tw": "安明遠" },
    gender: "male",
    shortStyle: { en: "Clear natural male", zh: "清亮自然男声", "zh-tw": "清亮自然男聲" },
    description: {
      en: "Clear, articulate, and natural—ideal for productivity and briefings",
      zh: "清亮自然、吐字清晰，适合效率助手与播报",
      "zh-tw": "清亮自然、咬字清晰，適合效率助理與播報",
    },
    tags: [VOICE_TAGS.male, VOICE_TAGS.clear, VOICE_TAGS.natural],
  },
  "wenhuaiqing_v3.1": {
    name: { en: "Wen Huaiqing", zh: "温怀清", "zh-tw": "溫懷清" },
    gender: "female",
    shortStyle: { en: "Clear soft female", zh: "清亮柔和女声", "zh-tw": "清亮柔和女聲" },
    description: {
      en: "Clear, soft, and comfortable with calm pacing",
      zh: "清亮柔和、娓娓道来，耐听舒适",
      "zh-tw": "清亮柔和、娓娓道來，耐聽舒適",
    },
    tags: [VOICE_TAGS.clear, VOICE_TAGS.soft],
  },
  "anxiaolan_v3.1": {
    name: { en: "An Xiaolan", zh: "安小岚", "zh-tw": "安小嵐" },
    gender: "female",
    shortStyle: { en: "Sweet pure female", zh: "清甜纯净女声", "zh-tw": "清甜純淨女聲" },
    description: {
      en: "Sweet, pure, and delicate—great for Desktop Pet companionship",
      zh: "清甜纯净、柔和细腻，适合桌宠陪伴",
      "zh-tw": "清甜純淨、柔和細膩，適合桌寵陪伴",
    },
    tags: [VOICE_TAGS.sweet, VOICE_TAGS.pure],
  },
  "xieshurou_v3.1": {
    name: { en: "Xie Shurou", zh: "谢舒柔", "zh-tw": "謝舒柔" },
    gender: "female",
    shortStyle: { en: "Poised intellectual female", zh: "柔和知性女声", "zh-tw": "柔和知性女聲" },
    description: {
      en: "Poised, natural, and composed—great for work and summaries",
      zh: "柔和自然知性、从容大方，适合办公与总结",
      "zh-tw": "柔和自然知性、從容大方，適合辦公與摘要",
    },
    tags: [VOICE_TAGS.intellectual, VOICE_TAGS.soft],
  },
  "baiqinglan_v3.1": {
    name: { en: "Bai Qinglan", zh: "白清岚", "zh-tw": "白清嵐" },
    gender: "female",
    shortStyle: { en: "Bright crisp female", zh: "明亮清纯女声", "zh-tw": "明亮清純女聲" },
    description: {
      en: "Bright, clear, and flowing with natural articulation",
      zh: "明亮清纯、声音清澈，表达自然流畅",
      "zh-tw": "明亮清純、聲音清澈，表達自然流暢",
    },
    tags: [VOICE_TAGS.bright, VOICE_TAGS.crispPure],
  },
  "Emily_v3.1": {
    name: "Emily",
    gender: "female",
    shortStyle: { en: "Natural British female", zh: "自然英式女声", "zh-tw": "自然英式女聲" },
    description: {
      en: "Natural British English with crisp, elegant pronunciation",
      zh: "自然英式英语，吐字优雅清晰",
      "zh-tw": "自然英式英語，咬字優雅清晰",
    },
    tags: [VOICE_TAGS.english, VOICE_TAGS.british],
  },

  alloy: legacyEntry("alloy", "neutral", { en: "Natural neutral", zh: "自然中性", "zh-tw": "自然中性" }),
  echo: legacyEntry("echo", "male", { en: "Steady male", zh: "沉稳男声", "zh-tw": "沉穩男聲" }),
  fable: legacyEntry("fable", "neutral", { en: "Warm narrator", zh: "温和叙事", "zh-tw": "溫和敘事" }),
  onyx: legacyEntry("onyx", "male", { en: "Deep male", zh: "低沉男声", "zh-tw": "低沉男聲" }),
  nova: legacyEntry("nova", "female", { en: "Clear female", zh: "清亮女声", "zh-tw": "清亮女聲" }),
  shimmer: legacyEntry("shimmer", "female", { en: "Gentle female", zh: "温柔女声", "zh-tw": "溫柔女聲" }),
  ash: legacyEntry("ash", "neutral", { en: "Crisp poised", zh: "干练清朗", "zh-tw": "俐落清朗" }),
  ballad: legacyEntry("ballad", "neutral", { en: "Lyrical soft", zh: "抒情柔和", "zh-tw": "抒情柔和" }),
  coral: legacyEntry("coral", "female", { en: "Bright friendly", zh: "明快亲和", "zh-tw": "明快親切" }),
  sage: legacyEntry("sage", "neutral", { en: "Calm analytical", zh: "知性冷静", "zh-tw": "知性冷靜" }),
  verse: legacyEntry("verse", "male", { en: "Expressive natural", zh: "生动自然", "zh-tw": "生動自然" }),
};

const MODEL_DISPLAY_LABEL_KEYS: Readonly<Record<string, VoicePetMessageKey>> = {
  [DONEBOT_VOICE_MODELS.ttsFlash]: "voice.model.ttsFlash",
  [DONEBOT_VOICE_MODELS.ttsPlus]: "voice.model.ttsPlus",
  [DONEBOT_VOICE_MODELS.ttsLegacy]: "voice.model.ttsLegacy",
};

export function resolveVoiceDisplayMeta(voiceId: string): VoiceDisplayMeta | undefined {
  if (!Object.hasOwn(VERIFIED_VOICE_DISPLAY_META, voiceId)) return undefined;
  const raw = VERIFIED_VOICE_DISPLAY_META[voiceId]!;
  const name = pickText(raw.name);
  const shortStyle = pickText(raw.shortStyle);
  const description = pickText(raw.description);
  return {
    name,
    gender: raw.gender,
    shortStyle,
    description,
    tags: raw.tags?.map((tag) => pickText(tag)),
    recommended: raw.recommended,
    legacyLabel: raw.legacy ? dtVoicePet("voice.legacyLabel", { name, style: shortStyle }) : undefined,
  };
}

export function formatDoneBotSpeechModelName(modelId: string, displayName?: string): string {
  if (Object.hasOwn(MODEL_DISPLAY_LABEL_KEYS, modelId)) {
    return dtVoicePet(MODEL_DISPLAY_LABEL_KEYS[modelId]!);
  }
  return displayName?.trim() || modelId;
}

export function genderLabel(gender?: DoneBotVoiceGender): string {
  if (gender === "female") return dtVoicePet("voice.gender.female");
  if (gender === "male") return dtVoicePet("voice.gender.male");
  if (gender === "neutral") return dtVoicePet("voice.gender.neutral");
  return "";
}

export function formatDoneBotVoiceName(
  voiceId: string,
  descriptor?: Partial<DoneBotVoiceDescriptor> | null,
): string {
  const id = String(voiceId ?? "").trim();
  const meta = id ? resolveVoiceDisplayMeta(id) : undefined;
  if (meta) return meta.name;
  return descriptor?.name?.trim() || descriptor?.label?.trim() || id;
}

export function formatDoneBotVoiceDescription(
  voiceId: string,
  descriptor?: Partial<DoneBotVoiceDescriptor> | null,
): string {
  const id = String(voiceId ?? "").trim();
  const meta = id ? resolveVoiceDisplayMeta(id) : undefined;
  if (meta) return meta.description;
  return descriptor?.description?.trim() || "";
}

export function enrichVoiceDescriptor(
  voice: string | DoneBotVoiceDescriptor,
): DoneBotVoiceDescriptor | null {
  if (typeof voice === "string") {
    if (!isValidDoneBotVoiceId(voice)) return null;
    const meta = resolveVoiceDisplayMeta(voice);
    return {
      id: voice,
      label: meta?.legacyLabel ?? meta?.name ?? voice,
      name: meta?.name ?? voice,
      gender: meta?.gender,
      description: meta?.description,
      tags: meta?.tags ? [...meta.tags] : undefined,
      recommended: meta?.recommended,
    };
  }
  if (!voice || typeof voice !== "object" || !isValidDoneBotVoiceId(voice.id)) return null;
  const meta = resolveVoiceDisplayMeta(voice.id);
  return {
    id: voice.id,
    name: meta?.name || voice.name || voice.label || voice.id,
    label: meta?.legacyLabel || meta?.name || voice.label || voice.id,
    gender: voice.gender ?? meta?.gender,
    description: meta?.description || voice.description,
    tags: meta?.tags ? [...meta.tags] : Array.isArray(voice.tags) && voice.tags.length > 0 ? [...voice.tags] : undefined,
    recommended: voice.recommended ?? meta?.recommended,
  };
}

/**
 * Formats a concise human-readable label for dropdowns & summary rows.
 * Example (zh): `longanhuan_v3.1` -> `龙安欢 · 欢脱元气女声`, `alloy` -> `alloy（自然中性）`.
 */
export function formatDoneBotVoiceLabel(
  voiceId: string,
  descriptor?: Partial<DoneBotVoiceDescriptor> | null,
): string {
  const id = String(voiceId ?? "").trim();
  if (!id) return dtVoicePet("voice.default");
  const meta = resolveVoiceDisplayMeta(id);
  if (meta?.legacyLabel) return meta.legacyLabel;
  if (meta) return `${meta.name} · ${meta.shortStyle}`;
  const name = descriptor?.name?.trim() || descriptor?.label?.trim();
  const desc = descriptor?.description?.trim();
  if (name && desc && !name.includes(desc)) {
    const brief = desc.split(/[，,。；;]/)[0]?.trim() || desc;
    return brief.length <= 16 ? `${name} · ${brief}` : name;
  }
  return name || id;
}

function modelPriorityIndex(modelId: string): number {
  const idx = (DONEBOT_TTS_MODEL_PRIORITY as readonly string[]).indexOf(modelId);
  return idx === -1 ? DONEBOT_TTS_MODEL_PRIORITY.length + 1 : idx;
}

function extractVoicesFromCatalogModel(model: DoneBotGatewayModel): DoneBotVoiceDescriptor[] {
  const params = model.media_parameters;
  const descriptorsRaw = params?.voice_descriptors;
  if (Array.isArray(descriptorsRaw) && descriptorsRaw.length > 0) {
    const out = descriptorsRaw
      .map((item) => enrichVoiceDescriptor(item as DoneBotVoiceDescriptor))
      .filter((item): item is DoneBotVoiceDescriptor => item !== null);
    if (out.length > 0) return out;
  }

  const voicesRaw = params?.voices;
  if (Array.isArray(voicesRaw) && voicesRaw.length > 0) {
    const out = voicesRaw
      .map((item) => enrichVoiceDescriptor(item as string | DoneBotVoiceDescriptor))
      .filter((item): item is DoneBotVoiceDescriptor => item !== null);
    if (out.length > 0) return out;
  }

  return doneBotSpeechVoices(model.id)
    .map((item) => enrichVoiceDescriptor(item))
    .filter((item): item is DoneBotVoiceDescriptor => item !== null);
}

/** Builds a `DoneBotVoiceCapabilities` view from `/api/donebot/catalog` as fallback. */
export function capabilitiesFromCatalog(
  catalog: DoneBotCatalog | null | undefined,
  preferredModelId?: string,
): DoneBotVoiceCapabilities {
  const speechModels = (catalog?.models ?? [])
    .filter((model) => Array.isArray(model.interfaces) && model.interfaces.includes("openai.audio.speech"))
    .sort((a, b) => modelPriorityIndex(a.id) - modelPriorityIndex(b.id));

  const models = speechModels.map((model) => {
    const voices = extractVoicesFromCatalogModel(model);
    const spec = doneBotSpeechModelSpec(model.id);
    const paramDefault = typeof model.media_parameters?.default_voice === "string"
      ? model.media_parameters.default_voice
      : "";
    const defaultVoice = (paramDefault && voices.some((v) => v.id === paramDefault) ? paramDefault : "")
      || (spec?.defaultVoice && voices.some((v) => v.id === spec.defaultVoice) ? spec.defaultVoice : "")
      || voices[0]?.id
      || "";
    return {
      id: model.id,
      displayName: formatDoneBotSpeechModelName(model.id, model.display_name),
      defaultVoice,
      voices,
    };
  });

  const activeModel = models.find((m) => m.id === preferredModelId) ?? models[0];
  const asrModel = (catalog?.models ?? []).find(
    (model) => Array.isArray(model.interfaces) && model.interfaces.includes("openai.audio.transcriptions.realtime"),
  );

  return {
    tts: {
      available: models.length > 0,
      model: activeModel?.id ?? "",
      defaultVoice: activeModel?.defaultVoice ?? "",
      models,
    },
    asr: {
      available: Boolean(asrModel),
      model: asrModel?.id ?? "",
      wsPath: DONEBOT_ASR_WS_PATH,
      sampleRate: 16000,
      format: "pcm",
    },
  };
}

export function normalizeVoiceCapabilities(
  raw: DoneBotVoiceCapabilities,
): DoneBotVoiceCapabilities {
  const models = [...(raw.tts?.models ?? [])]
    .sort((a, b) => modelPriorityIndex(a.id) - modelPriorityIndex(b.id))
    .map((model) => {
      const voices = (model.voices ?? [])
        .map((v) => enrichVoiceDescriptor(v))
        .filter((v): v is DoneBotVoiceDescriptor => v !== null);
      const defaultVoice = (model.defaultVoice && voices.some((v) => v.id === model.defaultVoice) ? model.defaultVoice : "")
        || voices[0]?.id
        || "";
      return {
        id: model.id,
        displayName: formatDoneBotSpeechModelName(model.id, model.displayName),
        defaultVoice,
        voices,
      };
    });

  const active = models.find((m) => m.id === raw.tts?.model) ?? models[0];
  return {
    tts: {
      available: raw.tts?.available === true && models.length > 0,
      model: active?.id ?? raw.tts?.model ?? "",
      defaultVoice: active?.defaultVoice ?? raw.tts?.defaultVoice ?? "",
      models,
    },
    asr: {
      available: raw.asr?.available === true,
      model: raw.asr?.model ?? "",
      wsPath: raw.asr?.wsPath || DONEBOT_ASR_WS_PATH,
      sampleRate: 16000,
      format: "pcm",
    },
  };
}

/**
 * Loads voice capabilities from `/api/voice/capabilities`, gracefully falling back to
 * `/api/donebot/catalog` on older servers or mocked tests.
 */
export async function loadDoneBotVoiceCapabilities(
  fetchJson: <T>(path: string) => Promise<T>,
  preferredModelId?: string,
): Promise<DoneBotVoiceCapabilities> {
  try {
    const res = await fetchJson<DoneBotVoiceCapabilities | DoneBotCatalog>("/api/voice/capabilities");
    if (res && typeof res === "object" && "tts" in res && res.tts && Array.isArray(res.tts.models)) {
      return normalizeVoiceCapabilities(res);
    }
    if (res && typeof res === "object" && "models" in res && Array.isArray(res.models)) {
      return capabilitiesFromCatalog(res, preferredModelId);
    }
  } catch {
    // Fall through to legacy catalog endpoint.
  }
  const catalog = await fetchJson<DoneBotCatalog>("/api/donebot/catalog");
  return capabilitiesFromCatalog(catalog, preferredModelId);
}

export interface ResolvedVoiceSelection {
  selectedVoiceId: string;
  effectiveVoiceId: string;
  defaultVoiceId: string;
  isFallback: boolean;
  unavailableSavedVoice?: string;
  effectiveDescriptor?: DoneBotVoiceDescriptor;
}

export function resolveVoiceSelection(
  savedVoiceId: string | undefined,
  voices: readonly DoneBotVoiceDescriptor[],
  defaultVoiceId?: string,
): ResolvedVoiceSelection {
  const saved = (savedVoiceId ?? "").trim();
  const fallbackDefault = (defaultVoiceId && voices.some((v) => v.id === defaultVoiceId) ? defaultVoiceId : "")
    || voices.find((v) => v.recommended)?.id
    || voices[0]?.id
    || "";

  if (!saved) {
    return {
      selectedVoiceId: "",
      effectiveVoiceId: fallbackDefault,
      defaultVoiceId: fallbackDefault,
      isFallback: false,
      effectiveDescriptor: voices.find((v) => v.id === fallbackDefault),
    };
  }

  const exact = voices.find((v) => v.id === saved);
  if (exact) {
    return {
      selectedVoiceId: exact.id,
      effectiveVoiceId: exact.id,
      defaultVoiceId: fallbackDefault,
      isFallback: false,
      effectiveDescriptor: exact,
    };
  }

  return {
    selectedVoiceId: "",
    effectiveVoiceId: fallbackDefault,
    defaultVoiceId: fallbackDefault,
    isFallback: true,
    unavailableSavedVoice: saved,
    effectiveDescriptor: voices.find((v) => v.id === fallbackDefault),
  };
}
