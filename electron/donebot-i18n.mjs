import { createRequire } from "node:module";

const PET_MENU_MESSAGES = Object.freeze({
  openMainWindow: {
    en: "Open DoneBot Window",
    zh: "打开 DoneBot 主窗口",
    "zh-tw": "開啟 DoneBot 主視窗",
  },
  viewPendingReports: {
    en: "View Pending Approvals ({count})",
    zh: "查看待审批汇报（{count}）",
    "zh-tw": "檢視待審核回報（{count}）",
  },
  openWorkbench: {
    en: "Open Workbench",
    zh: "打开工作台",
    "zh-tw": "開啟工作台",
  },
  replyModeTts: {
    en: "Default to Voice Replies (TTS)",
    zh: "回复默认语音播报（TTS）",
    "zh-tw": "預設以語音播報回覆（TTS）",
  },
  replyModeText: {
    en: "Use Compact Text Bubbles",
    zh: "回复使用极简文本气泡",
    "zh-tw": "使用精簡文字氣泡回覆",
  },
  defaultWakeWord: {
    en: "Hello Chief",
    zh: "你好 主协调",
    "zh-tw": "你好 主協調",
  },
  voiceWake: {
    en: "Voice Wake (Say \"{wakeWord}\")",
    zh: "语音唤醒（免点击喊「{wakeWord}」）",
    "zh-tw": "語音喚醒（免點擊喊「{wakeWord}」）",
  },
  muteSpeech: {
    en: "Mute Voice",
    zh: "静音播报",
    "zh-tw": "靜音播報",
  },
  hideTemporarily: {
    en: "Hide Pet Temporarily",
    zh: "暂时隐藏桌宠",
    "zh-tw": "暫時隱藏桌寵",
  },
  petSettings: {
    en: "Desktop Pet Settings…",
    zh: "桌宠设置…",
    "zh-tw": "桌寵設定…",
  },
  quitApp: {
    en: "Quit DoneBot",
    zh: "退出 DoneBot",
    "zh-tw": "結束 DoneBot",
  },
});

export function resolveElectronLocale(locale) {
  const tag = String(locale || "en").trim().toLowerCase().replaceAll("_", "-");
  if (tag === "zh-tw" || tag === "zh-hant" || tag === "zh-hk" || tag === "zh-mo") return "zh-tw";
  if (tag === "zh" || tag.startsWith("zh-")) return "zh";
  return "en";
}

function readElectronAppLocale(app) {
  try {
    if (app && typeof app.getLocale === "function" && app.isReady?.() !== false) {
      return app.getLocale();
    }
  } catch {}
  if (process.versions?.electron) {
    try {
      const electronApp = createRequire(import.meta.url)("electron")?.app;
      if (electronApp && typeof electronApp.getLocale === "function" && electronApp.isReady?.() !== false) {
        return electronApp.getLocale();
      }
    } catch {}
  }
  try {
    return Intl.DateTimeFormat().resolvedOptions().locale;
  } catch {
    return "en";
  }
}

export function detectElectronLocale({ prefs = null, app = null } = {}) {
  let saved = "";
  try {
    const raw = prefs?.language?.();
    if (typeof raw === "string") saved = raw.trim();
  } catch {}
  return resolveElectronLocale(saved || readElectronAppLocale(app));
}

export function createPetMenuTranslator(locale) {
  const code = resolveElectronLocale(locale);
  return function tPet(key, params) {
    const entry = PET_MENU_MESSAGES[key];
    if (!entry) return key;
    const template = entry[code] ?? entry.en;
    if (!params) return template;
    return template.replace(/\{(\w+)\}/g, (match, name) =>
      Object.hasOwn(params, name) ? String(params[name]) : match,
    );
  };
}
