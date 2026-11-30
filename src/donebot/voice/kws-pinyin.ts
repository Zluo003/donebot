/**
 * Converts Chinese / mixed wake phrases into exact Sherpa-ONNX WenetSpeech ppinyin token
 * sequences validated against the loaded model's `tokens.txt`.
 */
import { pinyin } from "pinyin-pro";
import type { KeywordEntry, KeywordMatch } from "@sherpaw/kws";

const JQXY_INITIALS = new Set(["j", "q", "x", "y"]);

const DIGIT_TO_ZH: Record<string, string> = {
  "0": "零",
  "1": "一",
  "2": "二",
  "3": "三",
  "4": "四",
  "5": "五",
  "6": "六",
  "7": "七",
  "8": "八",
  "9": "九",
};

const TONE_STRIP_MAP: Record<string, string> = {
  ā: "a", á: "a", ǎ: "a", à: "a",
  ō: "o", ó: "o", ǒ: "o", ò: "o",
  ē: "e", é: "e", ě: "e", è: "e",
  ī: "i", í: "i", ǐ: "i", ì: "i",
  ū: "u", ú: "u", ǔ: "u", ù: "u",
  ǖ: "ü", ǘ: "ü", ǚ: "ü", ǜ: "ü",
  ń: "n", ň: "n", ǹ: "n",
  ḿ: "m",
};

const SPECIAL_FINAL_FALLBACKS: Record<string, readonly string[]> = {
  ǹg: ["ń", "èn", "en"],
  ńg: ["ń", "én", "en"],
  ňg: ["ń", "ěn", "en"],
  ng: ["en", "ń"],
  ê: ["è", "e"],
  ế: ["é", "e"],
  ề: ["è", "e"],
  m̄: ["m"],
  ḿ: ["m"],
  m̀: ["m"],
};

function mapUmlautToU(finalStr: string): string {
  return finalStr
    .replaceAll("ǖ", "ū")
    .replaceAll("ǘ", "ú")
    .replaceAll("ǚ", "ǔ")
    .replaceAll("ǜ", "ù")
    .replaceAll("ü", "u");
}

function stripTone(str: string): string {
  let out = "";
  for (const ch of str) out += TONE_STRIP_MAP[ch] ?? ch;
  return out;
}

export function parseTokensText(tokensText: string): Set<string> {
  const valid = new Set<string>();
  for (const rawLine of tokensText.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const token = line.split(/\s+/)[0];
    if (token) valid.add(token);
  }
  return valid;
}

function resolveFinalToken(initial: string, rawFinal: string, validTokens: ReadonlySet<string>): string | null {
  const normalized = JQXY_INITIALS.has(initial) ? mapUmlautToU(rawFinal) : rawFinal;
  if (validTokens.has(normalized)) return normalized;

  const special = SPECIAL_FINAL_FALLBACKS[normalized];
  if (special) {
    for (const candidate of special) {
      if (validTokens.has(candidate)) return candidate;
    }
  }

  const mappedU = mapUmlautToU(normalized);
  if (mappedU !== normalized && validTokens.has(mappedU)) return mappedU;

  // Fallback for missing tone variant (e.g. neutral tone absent from tokens.txt): pick matching base final.
  const base = stripTone(normalized);
  if (validTokens.has(base)) return base;
  for (const tok of validTokens) {
    if (tok.startsWith("<") || tok.startsWith("#")) continue;
    if (stripTone(tok) === base) return tok;
  }
  return null;
}

function encodeSyllable(initial: string, finalStr: string, validTokens: ReadonlySet<string>): string[] | null {
  const out: string[] = [];
  if (initial) {
    if (!validTokens.has(initial)) return null;
    out.push(initial);
  }
  if (finalStr) {
    const resolved = resolveFinalToken(initial, finalStr, validTokens);
    if (!resolved) return null;
    out.push(resolved);
  }
  return out.length > 0 ? out : null;
}

function preprocessPhrase(raw: string): string {
  return raw
    .trim()
    .replace(/[0-9]/g, (d) => DIGIT_TO_ZH[d] ?? d)
    .replace(/[\s,，。！？!?、·•._-]+/g, "");
}

function dedupeTokenLists(lists: string[][], limit: number): string[][] {
  const seen = new Set<string>();
  const out: string[][] = [];
  for (const list of lists) {
    if (list.length < 2) continue;
    const key = list.join(" ");
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(list);
    if (out.length >= limit) break;
  }
  return out;
}

/**
 * Encodes a single wake phrase (e.g. `你好多宝`, `小爱同学`, `你好DoneBot`) into one or more
 * valid WenetSpeech KWS token sequences, expanding high-value polyphonic alternatives up to `maxVariants`.
 */
export function encodeWakePhraseToTokenLists(
  phrase: string,
  validTokens: ReadonlySet<string>,
  maxVariants = 4,
): string[][] {
  const cleaned = preprocessPhrase(phrase);
  if (!cleaned) return [];

  const items = pinyin(cleaned, { type: "all", toneType: "symbol" });
  const perCharOptions: string[][][] = [];

  for (const item of items) {
    if (item.isZh) {
      const options: string[][] = [];
      const primary = encodeSyllable(item.initial, item.final, validTokens);
      if (primary) options.push(primary);

      // Expand polyphonic pronunciations for single Chinese characters (capped at 2 per char to avoid explosion).
      const alts = pinyin(item.origin, { type: "all", toneType: "symbol", multiple: true });
      for (const alt of alts) {
        if (options.length >= 2) break;
        const encoded = encodeSyllable(alt.initial, alt.final, validTokens);
        if (!encoded) continue;
        const key = encoded.join(" ");
        if (!options.some((prev) => prev.join(" ") === key)) {
          options.push(encoded);
        }
      }
      if (options.length > 0) perCharOptions.push(options);
      continue;
    }

    // ASCII letters are represented as uppercase tokens A–Z in wenetspeech tokens.txt.
    const letters = item.origin.toUpperCase().replace(/[^A-Z]/g, "");
    for (const ch of letters) {
      if (validTokens.has(ch)) perCharOptions.push([[ch]]);
    }
  }

  if (perCharOptions.length === 0) return [];

  // Cartesian expansion bounded by `maxVariants`, always keeping the contextual primary pronunciation first.
  let combos: string[][] = [[]];
  for (const options of perCharOptions) {
    const next: string[][] = [];
    for (const prefix of combos) {
      for (const opt of options) {
        next.push([...prefix, ...opt]);
        if (next.length >= maxVariants * 2) break;
      }
      if (next.length >= maxVariants * 2) break;
    }
    combos = next;
  }

  return dedupeTokenLists(combos, maxVariants);
}

export interface BuildKwsKeywordsOptions {
  botName: string;
  wakeWord?: string;
  validTokens: ReadonlySet<string>;
  /** Higher score boosts keyword sensitivity in KWS beam search (default 1.5). */
  boostingScore?: number;
  /** Detection probability threshold in (0, 1] (default 0.25). */
  triggerThreshold?: number;
}

export function buildKwsKeywordEntries(options: BuildKwsKeywordsOptions): KeywordEntry[] {
  const custom = (options.wakeWord ?? "").trim();
  const botName = options.botName.trim() || "多宝";
  const primaryPhrase = custom || `你好${botName}`;
  const score = options.boostingScore ?? 1.5;
  const threshold = options.triggerThreshold ?? 0.25;

  const variants = encodeWakePhraseToTokenLists(primaryPhrase, options.validTokens, 4);
  if (variants.length === 0) return [];

  const matches: KeywordMatch[] = variants.map((tokens) => ({
    tokens,
    score,
    threshold,
  }));

  return [
    {
      label: primaryPhrase,
      matches,
      score,
      threshold,
    },
  ];
}
