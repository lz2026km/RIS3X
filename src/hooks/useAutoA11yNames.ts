/**
 * [v3.0.6.36-1] 可访问名兜底: 为未命名的表单控件/可交互元素自动补 aria-label。
 *
 * 背景: 大量页面用 antd 原生控件且没有 label, axe 的 `label` / `button-name` /
 * `aria-progressbar-name` 等规则会反复命中, 逐页整改后仍会因懒加载组件重新出现。
 * 本 hook 在应用外壳里做一次统一兜底:
 *   - 名称来源优先级: 已有关联 label > placeholder > 下拉可见文本/选中项 title
 *     > 最近的可读文本节点 > 通用名称;
 *   - 只处理「确实没有可访问名」的元素, 不覆盖已有的 aria-label/labelledby/title;
 *   - 标记 data-auto-a11y-name, 便于审计与测试;
 *   - MutationObserver + requestAnimationFrame 去抖, 不在每帧重复全量扫描。
 *
 * 这是展示层的兜底, 组件仍应显式提供正确的 label。
 */
import { useEffect } from "react";
import { t } from "../i18n/appI18n";

const CONTROL_SELECTOR = [
  'input:not([type="hidden"])',
  "select",
  "textarea",
  '[role="combobox"]',
  '[role="spinbutton"]',
  '[role="switch"]',
  '[role="checkbox"]',
  '[role="slider"]',
  '[role="progressbar"]',
].join(",");

const MARK = "data-auto-a11y-name";
const SCROLL_MARK = "data-auto-scroll-region";
const FOCUSABLE =
  'a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])';

/**
 * [v3.0.6.38-1] 可滚动容器兜底: 有溢出、无任何可聚焦内容时补 tabindex/role/名称,
 * 满足 axe scrollable-region-focusable (键盘用户在 Safari 等环境也能滚动)。
 */
function applyScrollRegions(): void {
  for (const el of document.querySelectorAll<HTMLElement>(
    '.ant-table-body, .ant-table-content, [style*="overflow"]',
  )) {
    if (el.hasAttribute(SCROLL_MARK)) continue;
    if (el.hasAttribute("tabindex") || el.querySelector(FOCUSABLE)) continue;
    const cs = window.getComputedStyle(el);
    if (!/(auto|scroll)/.test(`${cs.overflowX} ${cs.overflowY}`)) continue;
    if (
      el.scrollHeight <= el.clientHeight + 2 &&
      el.scrollWidth <= el.clientWidth + 2
    )
      continue;
    el.setAttribute("tabindex", "0");
    el.setAttribute("role", "group");
    if (!el.getAttribute("aria-label")) {
      el.setAttribute("aria-label", t("a11yE.scrollRegion"));
    }
    el.setAttribute(SCROLL_MARK, "1");
  }
}

function hasAccessibleName(el: Element): boolean {
  if (el.getAttribute("aria-label")?.trim()) return true;
  if (el.getAttribute("aria-labelledby")?.trim()) return true;
  if (el.getAttribute("title")?.trim()) return true;
  const id = el.getAttribute("id");
  const escaped =
    id && typeof CSS !== "undefined" && CSS.escape ? CSS.escape(id) : id;
  if (escaped && document.querySelector(`label[for="${escaped}"]`)) return true;
  if (el.closest("label")) return true;
  return false;
}

function textOf(node: Element | null | undefined): string {
  return (node?.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 40);
}

function deriveName(el: Element): string {
  const placeholder = el.getAttribute("placeholder");
  if (placeholder?.trim()) return placeholder.trim();

  const wrap =
    el.closest(
      ".ant-select, .ant-input-number, .ant-picker, .ant-switch, .ant-checkbox-wrapper, .ant-progress",
    ) ?? el;
  const visible =
    textOf(wrap.querySelector(".ant-select-selection-placeholder")) ||
    textOf(wrap.querySelector(".ant-select-placeholder")) ||
    textOf(wrap.querySelector(".ant-select-selection-item")) ||
    textOf(wrap.querySelector(".ant-progress-text"));
  if (visible) return visible;

  const itemTitle = wrap
    .querySelector(".ant-select-selection-item")
    ?.getAttribute("title");
  if (itemTitle?.trim()) return itemTitle.trim();

  // 同一容器内最近的短文本 (label / 说明文字)
  let scope: Element | null = el.parentElement;
  for (
    let depth = 0;
    scope && depth < 3;
    depth += 1, scope = scope.parentElement
  ) {
    const candidates = scope.querySelectorAll("label, span, div");
    for (const c of candidates) {
      if (c.contains(el)) continue;
      const text = textOf(c);
      if (text && text.length <= 24 && c.children.length === 0) return text;
    }
  }
  return t("a11yE.filterControl");
}

function applyNames(): void {
  if (typeof document === "undefined") return;
  for (const el of document.querySelectorAll(CONTROL_SELECTOR)) {
    if (el.hasAttribute(MARK)) continue;
    if (hasAccessibleName(el)) {
      continue;
    }
    const name = deriveName(el);
    if (!name) continue;
    el.setAttribute("aria-label", name);
    el.setAttribute(MARK, "1");
  }
  applyScrollRegions();
  // [v3.0.6.39-1] antd Tabs 溢出的「更多」按钮位于 role=tablist 内却无 tab 角色,
  // 触发 axe aria-required-children; 补 role=tab (仍是隐藏 tab 的入口)。
  document
    .querySelectorAll<HTMLElement>(".ant-tabs-nav-more")
    .forEach((btn) => {
      if (!btn.hasAttribute("role")) btn.setAttribute("role", "tab");
    });
}

export function useAutoA11yNames(): void {
  useEffect(() => {
    if (
      typeof window === "undefined" ||
      typeof MutationObserver === "undefined"
    ) {
      return;
    }
    let frame = 0;
    const schedule = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        applyNames();
      });
    };
    applyNames();
    schedule();
    const observer = new MutationObserver(schedule);
    observer.observe(document.body, { childList: true, subtree: true });
    // 数据异步落地后可能没有 DOM 变更 (纯属性更新), 补几次延时扫描
    const timers = [500, 2000, 5000].map((ms) =>
      window.setTimeout(schedule, ms),
    );
    return () => {
      observer.disconnect();
      if (frame) window.cancelAnimationFrame(frame);
      for (const timer of timers) window.clearTimeout(timer);
    };
  }, []);
}
