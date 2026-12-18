/**
 * G005 放射RIS系统 v3.0.6.11-106 - 简单 i18n 翻译函数与 locale 切换
 * R3 1100+ 功能点,i18n 命名空间合并
 * 对外导出:t(key, params) / getCurrentLocale() / onLocaleChange() / notifyLocaleChange()
 */
import type { ReactNode } from "react";
import { zhTranslations } from "./appI18nData.generated";

export type Locale = "zh-CN" | "en-US";

export type TranslationDict = Record<string, string>;

export type Translations = Record<Locale, TranslationDict>;

export const SUPPORTED_LOCALES: ReadonlyArray<Locale> = ["zh-CN", "en-US"];
export const DEFAULT_LOCALE: Locale = "zh-CN";

// [v3.0.6.22-1] 巨型字典已迁移至 appI18nData.generated.ts (gzip+base64, pako.inflate 同步解压)
// [v3.0.6.24-2] 按语言懒加载: 首屏只解压 zh-CN; en-US 初始为空对象, 切语言时才加载
//   appI18nData.en.generated.ts 并解压填充。translations 对象引用始终保持不变。
export const translations: Translations = {
  "zh-CN": zhTranslations,
  "en-US": {},
};

// [v3.0.6.11-106] 分命名空间字典自动合并 (src/i18n/namespaces/*.ts)
// 目的: 新命名空间各自独立文件, 避免多人/多 agent 并发整文件覆写导致的键丢失。
// [fix] import.meta.glob 是 Vite 静态宏, 必须"直接调用"; 之前赋给变量 globFn 导致
//   未被 Vite 转换 → 运行时 undefined → 所有命名空间键从未合并 (回退人性化英文)。
interface NamespaceModule {
  default?: { zh?: Record<string, string>; en?: Record<string, string> };
}
// [v3.0.6.27-1] 命名空间按语言拆分: *.ts 只含 zh, *.en.ts 只在切换 en-US 时懒加载。
const nsModules = import.meta.glob(
  ["./namespaces/*.ts", "!./namespaces/*.en.ts"],
  {
    eager: true,
  },
) as Record<string, NamespaceModule>;
const enNsModules = import.meta.glob("./namespaces/*.en.ts") as Record<
  string,
  () => Promise<NamespaceModule>
>;
for (const mod of Object.values(nsModules)) {
  const dict = mod?.default;
  if (!dict) continue;
  if (dict.zh) Object.assign(translations["zh-CN"], dict.zh);
}

let currentLocale: Locale = DEFAULT_LOCALE;
const localeChangeHandlers: Array<(locale: Locale) => void> = [];

export const getCurrentLocale = (): Locale => currentLocale;

export const onLocaleChange = (
  handler: (locale: Locale) => void,
): (() => void) => {
  localeChangeHandlers.push(handler);
  return () => {
    const idx = localeChangeHandlers.indexOf(handler);
    if (idx > -1) localeChangeHandlers.splice(idx, 1);
  };
};

// [v3.0.6.24-2] en-US 基础字典懒加载: 只在真正切到 en-US 时解压一次;
// 加载期间 t() 走既有回退逻辑显示 zh-CN。
let enLoaded = false;
let enLoadPromise: Promise<void> | null = null;

const ensureEnTranslations = (): Promise<void> => {
  if (enLoaded) return Promise.resolve();
  if (!enLoadPromise) {
    // [v3.0.6.27-1] 基础 en 字典与全部 en 命名空间并行加载, 合并顺序保持
    //   「基础字典 -> 命名空间覆盖」。
    enLoadPromise = Promise.all([
      import("./appI18nData.en.generated"),
      ...Object.values(enNsModules).map((load) => load()),
    ])
      .then(([mod, ...nsMods]) => {
        Object.assign(translations["en-US"], mod.enTranslations);
        for (const ns of nsMods) {
          const dict = ns?.default;
          if (dict?.en) Object.assign(translations["en-US"], dict.en);
        }
        enLoaded = true;
      })
      .catch((error: unknown) => {
        // 失败时保持 zh 回退, 下次切换可重试
        enLoadPromise = null;
        throw error;
      });
  }
  return enLoadPromise;
};

// [v3.0.6.24-2] 切到 en-US 且字典未加载时, 先异步加载, 完成后只通知一次;
// 返回值可 await, 旧的同步调用方式 (忽略返回值) 保持兼容。
let localeNotifyToken = 0;
export const notifyLocaleChange = (locale: Locale): Promise<void> => {
  currentLocale = locale;
  const token = (localeNotifyToken += 1);
  const emit = () => {
    if (token === localeNotifyToken) {
      localeChangeHandlers.forEach((h) => h(locale));
    }
  };
  if (locale === "en-US" && !enLoaded) {
    return ensureEnTranslations().then(emit, emit);
  }
  emit();
  return Promise.resolve();
};

/** [v3.0.6.11-106] 缺失键人性化兜底: 'cloudStorage.alertsTitle' -> 'Alerts Title' (避免直接显示原始键名) */
const humanizeKey = (key: string): string => {
  // [fix] 防御非字符串/空键: 数据字段缺失时 (如 t(undefined)) 不再抛
  //   "Cannot read properties of undefined (reading 'includes')".
  if (typeof key !== "string" || key.length === 0) return "";
  const last = key.includes(".") ? key.slice(key.lastIndexOf(".") + 1) : key;
  const words = last
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .trim();
  if (!words) return key;
  return words.charAt(0).toUpperCase() + words.slice(1);
};

export const t = (key: string, params?: Record<string, unknown>): string => {
  // [fix] 键可能来自 API/可选字段, 运行时为 undefined/null; 直接返回空串避免 humanizeKey 崩溃.
  if (typeof key !== "string") return "";
  const dict = translations[currentLocale] ?? translations[DEFAULT_LOCALE];
  let text = dict[key] ?? translations[DEFAULT_LOCALE][key] ?? humanizeKey(key);
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      text = text.replace(`{{${k}}}`, String(v));
    }
  }
  return text;
};

export const getDirection = (locale: string): "ltr" | "rtl" => {
  return locale === "ar" ||
    locale === "he" ||
    locale === "fa" ||
    locale === "ur"
    ? "rtl"
    : "ltr";
};

export type IconRenderer = () => ReactNode;
