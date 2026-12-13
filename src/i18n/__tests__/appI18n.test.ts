/**
 * [v3.0.6.24-2] appI18n 按语言懒加载验证:
 * - zh-CN 首屏可用
 * - en-US 初始为空对象, translations 对象引用不变
 * - 切到 en-US 时异步加载并解压, 加载期间 t() 回退 zh, 完成后只通知一次
 * - 快速来回切换时过期通知不会触发
 */
import { describe, it, expect, vi } from "vitest";

const loadAppI18n = async () => {
  vi.resetModules();
  return import("../appI18n");
};

describe("appI18n 基础字典懒加载", () => {
  it("zh-CN 首屏可用, en-US 初始为空对象", async () => {
    const { translations, t, getCurrentLocale } = await loadAppI18n();
    expect(getCurrentLocale()).toBe("zh-CN");
    expect(Object.keys(translations["zh-CN"]).length).toBeGreaterThan(20000);
    expect(t("common.save")).toBe("保存");
    expect(t("nav.workbench")).toBe("工作台");
    expect(translations["en-US"]).toEqual({});
    // en 未加载时按既有回退逻辑显示 zh
    expect(t("common.save")).toBe("保存");
  });

  it("切到 en-US: 加载期间回退 zh, 完成后 en 完整且只通知一次", async () => {
    const {
      translations,
      t,
      notifyLocaleChange,
      onLocaleChange,
      getCurrentLocale,
    } = await loadAppI18n();
    const ref = translations;
    const handler = vi.fn();
    const off = onLocaleChange(handler);

    const pending = notifyLocaleChange("en-US");
    expect(getCurrentLocale()).toBe("en-US");
    // 微任务尚未完成: en 字典仍为空, t() 回退 zh
    expect(translations["en-US"]).toEqual({});
    expect(t("common.save")).toBe("保存");

    await pending;

    expect(translations).toBe(ref); // 导出对象始终同一引用
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith("en-US");
    expect(t("common.save")).toBe("Save");
    expect(t("nav.workbench")).toBe("Workbench");

    const enPayload = await import("../appI18nData.en.generated");
    const dict = translations["en-US"];
    expect(
      Object.keys(enPayload.enTranslations).filter((k) => !(k in dict)),
    ).toEqual([]);
    expect(Object.keys(dict).length).toBeGreaterThanOrEqual(
      Object.keys(enPayload.enTranslations).length,
    );

    // 已加载后再切 en 不重复加载, 同步通知
    handler.mockClear();
    await notifyLocaleChange("en-US");
    expect(handler).toHaveBeenCalledTimes(1);
    off();
  });

  it("切回 zh-CN 同步通知一次, 已加载的 en 字典保留", async () => {
    const { translations, t, notifyLocaleChange, onLocaleChange } =
      await loadAppI18n();
    const handler = vi.fn();
    onLocaleChange(handler);
    await notifyLocaleChange("en-US");
    handler.mockClear();

    const pending = notifyLocaleChange("zh-CN");
    // zh 无需加载: 通知是同步的
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith("zh-CN");
    await pending;
    expect(t("common.save")).toBe("保存");
    expect(translations["en-US"]["common.save"]).toBe("Save");
  });

  it("快速 en→zh 切换时过期的 en 通知不触发", async () => {
    const { notifyLocaleChange, onLocaleChange } = await loadAppI18n();
    const calls: string[] = [];
    onLocaleChange((l) => calls.push(l));

    const pendingEn = notifyLocaleChange("en-US");
    await notifyLocaleChange("zh-CN");
    await pendingEn;

    expect(calls).toEqual(["zh-CN"]);
  });

  it("onLocaleChange 取消订阅后不再收到通知", async () => {
    const { notifyLocaleChange, onLocaleChange } = await loadAppI18n();
    const handler = vi.fn();
    const off = onLocaleChange(handler);
    off();
    await notifyLocaleChange("zh-CN");
    expect(handler).not.toHaveBeenCalled();
  });
});
