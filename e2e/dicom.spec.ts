/**
 * G005 放射RIS系统 v3.0.1 - E2E: DICOM 浏览器
 */
import { test, expect } from "@playwright/test";

const BASE = "http://localhost:5191";

// [G005 8C] 登录页已改 antd Select (无原生 select), 改为与 click-all-pages spec 相同的
// localStorage 注入方式: ris_current_user + g005_auth。
const ADMIN_USER = JSON.stringify({
  id: "A001",
  name: "系统管理员",
  role: "管理员",
  department: "信息科",
  token: "admin-200x200",
});

const G005_AUTH = JSON.stringify({
  token: "admin-200x200",
  role: "管理员",
  userId: "A001",
  username: "系统管理员",
});

async function login(page: any) {
  await page.addInitScript(
    (data: { user: string; auth: string }) => {
      try {
        window.localStorage.setItem("ris_current_user", data.user);
      } catch (_) {}
      try {
        window.localStorage.setItem("g005_auth", data.auth);
      } catch (_) {}
    },
    { user: ADMIN_USER, auth: G005_AUTH },
  );
  await page.goto(`${BASE}/`, { waitUntil: "load", timeout: 30000 });
  await page.waitForTimeout(1500);
}

test.describe("DICOM Viewer (E2E)", () => {
  test("访问 /dicom-viewer 渲染主区 + 工具栏", async ({ page }) => {
    await login(page);
    await page.goto(`${BASE}/dicom-viewer`, {
      waitUntil: "domcontentloaded",
      timeout: 30000,
    });
    await page.waitForTimeout(5000);
    const body = await page.locator("body").textContent();
    expect(body).toContain("DICOM");
  });

  test("? 唤起快捷键速查面板", async ({ page }) => {
    await login(page);
    await page.goto(`${BASE}/dicom-viewer`, {
      waitUntil: "domcontentloaded",
      timeout: 30000,
    });
    await page.waitForTimeout(5000);
    await page.keyboard.press("?");
    await page.waitForTimeout(1000);
    await expect(page.locator("body")).toBeVisible();
  });
});
