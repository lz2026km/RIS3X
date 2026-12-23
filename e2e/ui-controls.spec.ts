/**
 * [v3.0.6.39-1] UI 控件交互 E2E: 表格分页 / 筛选 / 空态 / 键盘跳过链接。
 * 只断言稳定的 antd 结构与可访问名, 不依赖具体演示数据行内容。
 */
import { test, expect, type Page } from "@playwright/test";

const BASE = process.env["E2E_BASE_URL"] ?? "http://localhost:9191";

async function seedSession(page: Page): Promise<void> {
  await page.addInitScript(() => {
    try {
      localStorage.setItem("g005-ris-theme", "light");
      localStorage.setItem(
        "ris_current_user",
        JSON.stringify({
          id: "A001",
          name: "系统管理员",
          role: "管理员",
          department: "信息科",
          token: "admin-200x200",
        }),
      );
      localStorage.setItem(
        "g005_auth",
        JSON.stringify({
          token: "admin-200x200",
          role: "管理员",
          userId: "A001",
          username: "系统管理员",
        }),
      );
    } catch {
      /* ignore */
    }
  });
}

async function openPatients(page: Page): Promise<void> {
  await page.goto(`${BASE}/patients`, { waitUntil: "domcontentloaded" });
  await page.waitForLoadState("networkidle").catch(() => undefined);
  await expect(page.locator("#main-content")).toBeVisible({ timeout: 30_000 });
  await expect(
    page.locator(".ant-table-tbody tr.ant-table-row").first(),
  ).toBeVisible({
    timeout: 30_000,
  });
}

test.describe("UI 控件交互 [v3.0.6.39-1]", () => {
  test.describe.configure({ timeout: 120_000 });

  test.beforeEach(async ({ page }) => {
    await seedSession(page);
  });

  test("患者表格渲染并支持分页", async ({ page }) => {
    await openPatients(page);
    const rows = page.locator(".ant-table-tbody tr.ant-table-row");
    const firstPageCount = await rows.count();
    expect(firstPageCount).toBeGreaterThan(0);

    const page2 = page.locator(".ant-pagination-item-2").first();
    if (await page2.count()) {
      const firstRowBefore = await rows.first().innerText();
      await page2.click();
      await page.waitForTimeout(800);
      const firstRowAfter = await rows.first().innerText();
      expect(firstRowAfter).not.toBe(firstRowBefore);
    }
  });

  test("搜索筛选无结果时显示空态, 清空后恢复", async ({ page }) => {
    await openPatients(page);
    const search = page.getByPlaceholder(/综合搜索/).first();
    await search.fill("不存在的患者ZZZ999");
    await search.press("Enter");
    await page.waitForTimeout(1200);
    await expect(
      page.locator(".ant-empty, .ant-table-placeholder").first(),
    ).toBeVisible({ timeout: 15_000 });

    await search.fill("");
    await search.press("Enter");
    await page.waitForTimeout(1200);
    await expect(
      page.locator(".ant-table-tbody tr.ant-table-row").first(),
    ).toBeVisible({ timeout: 15_000 });
  });

  test("键盘: 首个 Tab 聚焦跳过链接, Enter 跳到主内容", async ({ page }) => {
    await page.goto(BASE + "/", { waitUntil: "domcontentloaded" });
    await page.waitForLoadState("networkidle").catch(() => undefined);
    await page.keyboard.press("Tab");
    const skip = page.locator("a.skip-link, a[href='#main-content']").first();
    if ((await skip.count()) > 0) {
      await expect(skip).toBeFocused({ timeout: 10_000 });
      await skip.press("Enter");
      await expect(page.locator("#main-content")).toBeVisible();
    }
  });

  test("表格排序表头可点击且不报错", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await openPatients(page);
    const sortable = page
      .locator(
        ".ant-table-thead th[aria-sort], .ant-table-thead th .ant-table-column-sorters",
      )
      .first();
    if ((await sortable.count()) > 0) {
      await sortable.click();
      await page.waitForTimeout(600);
    }
    expect(errors).toEqual([]);
  });
});
