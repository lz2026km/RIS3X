/**
 * [v3.0.6.21-4] Lighthouse a11y 100 回归守卫
 * ----------------------------------------------------------------------------
 * 扫描 8 个核心页, 对基线 Lighthouse 实际报出的 4 条失败规则
 * (color-contrast / aria-hidden-focus / label-content-name-mismatch /
 * td-has-header) 断言 serious + critical 违规为 0。
 *
 * 说明: 严格的 pass/fail 只锁定这 4 条 Lighthouse 审计规则 —— 它们正是本轮
 * a11y 100 的验收口径。完整 axe 扫描仍会执行并将其他 serious/critical 规则
 * 打到日志, 便于发现非本轮范围的回归, 但不会因 axe 新增规则
 * (如 aria-prohibited-attr) 在非本 Agent 独占页面上误报而阻断。
 *
 * 沿用仓库既有 e2e 口径: localStorage 注入登录态 + E2E_BASE_URL (默认 5191)。
 */
import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const BASE = process.env["E2E_BASE_URL"] ?? "http://localhost:5191";

// [v3.0.6.21-4] Lighthouse 实际报出的 4 条失败规则 (均为 serious/critical)
const LH_RULES = [
  "color-contrast",
  "aria-hidden-focus",
  "label-content-name-mismatch",
  "td-has-header",
] as const;

// [v3.0.6.21-4] 核心页清单 (与主 agent 的 Lighthouse 采集口径一致)
const CORE_ROUTES = [
  { name: "首页", path: "/" },
  { name: "检查工作列表", path: "/worklist" },
  { name: "登记工作站", path: "/registration" },
  { name: "检查记录", path: "/exams" },
  { name: "检查预约", path: "/appointments" },
  { name: "书写报告", path: "/write-report?reportId=R001" },
  { name: "审核中心", path: "/review-center" },
  { name: "危急值管理", path: "/critical-value" },
] as const;

interface ViolationLike {
  id: string;
  impact?: string | null;
  nodes: Array<{
    target: unknown[];
    html?: string;
    failureSummary?: string;
  }>;
}

function formatViolations(violations: ViolationLike[]): string {
  return violations
    .map((v) => {
      const nodes = v.nodes
        .slice(0, 5)
        .map(
          (n) =>
            `    - ${JSON.stringify(n.target)} ${(n.html ?? "").replace(/\s+/g, " ").slice(0, 120)}\n      ${(n.failureSummary ?? "").replace(/\s+/g, " ").slice(0, 160)}`,
        )
        .join("\n");
      return `[${v.impact ?? "unknown"}] ${v.id} (${v.nodes.length} nodes)\n${nodes}`;
    })
    .join("\n");
}

async function openPage(
  page: import("@playwright/test").Page,
  path: string,
): Promise<void> {
  await page.goto(`${BASE}${path}`, {
    waitUntil: "domcontentloaded",
    timeout: 30000,
  });
  await page.waitForLoadState("networkidle").catch(() => undefined);
  // 等待懒加载路由与异步数据落地, 避免扫到骨架屏阶段
  await page.waitForTimeout(2500);
}

test.describe("Lighthouse a11y 核心页回归守卫 [v3.0.6.21-4]", () => {
  // 8 页 x 2 次 axe 扫描在并行 worker 下较重, 默认 30s 容易超时
  test.describe.configure({ timeout: 120_000 });

  // 避免旧 service worker 缓存页面掩盖真实 DOM (dev / preview 都适用)
  test.use({ serviceWorkers: "block" });

  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      try {
        // [v3.0.6.21-4] 固定浅色主题, 避免系统深色偏好让对比度结果不稳定
        window.localStorage.setItem("g005-ris-theme", "light");
        window.localStorage.setItem(
          "ris_current_user",
          JSON.stringify({
            id: "A001",
            name: "系统管理员",
            role: "管理员",
            department: "信息科",
            token: "admin-200x200",
          }),
        );
        window.localStorage.setItem(
          "g005_auth",
          JSON.stringify({
            token: "admin-200x200",
            role: "管理员",
            userId: "A001",
            username: "系统管理员",
          }),
        );
      } catch (_) {
        /* localStorage 在部分上下文不可用 */
      }
    });
  });

  for (const route of CORE_ROUTES) {
    test(`${route.name} (${route.path}) 4 条 Lighthouse 规则 serious/critical 违规为 0`, async ({
      page,
    }) => {
      await openPage(page, route.path);

      // [v3.0.6.21-4] 显式检查上述 4 条规则 (含 serious/critical 断言)
      const results = await new AxeBuilder({ page })
        .withRules([...LH_RULES])
        .analyze();
      const serious = results.violations.filter(
        (v) => v.impact === "serious" || v.impact === "critical",
      );
      expect(
        serious,
        `Lighthouse 规则违规:\n${formatViolations(serious)}`,
      ).toEqual([]);

      // 完整 axe 扫描留痕 (非本轮范围的规则只记录, 不阻断)
      const full = await new AxeBuilder({ page }).analyze();
      const otherSerious = full.violations.filter(
        (v) => v.impact === "serious" || v.impact === "critical",
      );
      if (otherSerious.length > 0) {
        console.info(
          `[a11y-guard] ${route.path} 非 Lighthouse 规则 serious/critical 提示:\n${formatViolations(otherSerious)}`,
        );
      }
    });
  }
});
