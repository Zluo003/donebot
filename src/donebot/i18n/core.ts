import { productName } from "@/lib/brand";
import { activeLocale } from "@/lib/i18n";

export type DoneBotLocaleCode = "en" | "zh" | "zh-tw" | "ja" | "ko";

export interface DoneBotMessage {
  readonly en: string;
  readonly zh: string;
  readonly "zh-tw": string;
  readonly ja?: string;
  readonly ko?: string;
}

export function resolveDoneBotLocale(locale = activeLocale()): DoneBotLocaleCode {
  const tag = (locale || "en").trim().toLowerCase().replaceAll("_", "-");
  if (tag === "zh-tw" || tag === "zh-hant" || tag === "zh-hk" || tag === "zh-mo") return "zh-tw";
  if (tag === "zh" || tag.startsWith("zh-")) return "zh";
  if (tag === "ja" || tag.startsWith("ja-")) return "ja";
  if (tag === "ko" || tag.startsWith("ko-")) return "ko";
  return "en";
}

export function isDoneBotChineseLocale(locale = activeLocale()): boolean {
  const code = resolveDoneBotLocale(locale);
  return code === "zh" || code === "zh-tw";
}

export function createDoneBotTranslator<const T extends Record<string, DoneBotMessage>>(catalog: T) {
  return function dt<K extends keyof T & string>(
    key: K,
    params?: Record<string, string | number>,
  ): string {
    const entry: DoneBotMessage = catalog[key];
    const code = resolveDoneBotLocale();
    const template = entry[code] ?? entry.en;
    if (!params && !template.includes("{app}")) return template;
    return template.replace(/\{(\w+)\}/g, (match, name: string) =>
      params && Object.hasOwn(params, name) ? String(params[name]) : name === "app" ? productName() : match,
    );
  };
}
