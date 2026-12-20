/**
 * v3.0.6.32-1 B 项: 危急值闭环流程 E2E
 * ---------------------------------------------------------------------------
 * 覆盖:
 *  1. 5 步闭环页 (/critical-value?tab=5step) 五节点流程 / 统计 / 工作流列表渲染
 *  2. 列表「当前步骤」标签合法 (含闭环终点, 不得出现「未知」), 统计口径与列表一致
 *  3. 单步动作的结果必须明确: 演示兜底记录不可写时给出服务端原因, 不静默、不乐观篡改
 *  4. 临床回执前必须复述原文: 未填写时「确定」禁用, 填写后启用
 *  5. 跨页一致性: 5 步闭环 / 统计大屏 / 告警列表 / 规则页都可渲染, 无错误边界
 *
 * 登录态: localStorage 注入 (与 lighthouse-a11y.spec.ts 的 seed 方式一致)。
 * 演示数据说明: 全新会话首次请求 /criticals/value5step/list 时, 后端集合尚未就绪,
 *   返回只读的兜底工作流 (CV5-001..004); 这些 id 不在 criticalEvents 集合中, 因此
 *   单步动作会被状态机拒绝。本 spec 不断言虚假的推进, 而是断言拒绝原因可见、
 *   弹窗保持打开、行状态不被篡改。
 */
import { test, expect, type Locator, type Page } from "@playwright/test";

const BASE = (process.env["E2E_BASE_URL"] ?? "http://localhost:5191").replace(
  /\/+$/,
  "",
);

// 5 节点闭环: 发现 → 电话通知 → 临床确认 → 临床回执 → 闭环完成
const STEP_TITLES = [
  "发现",
  "电话通知",
  "临床确认",
  "临床回执",
  "闭环完成",
] as const;
const CLOSED_LOOP_LABEL = "闭环完成";
const CANCELLED_LABEL = "已作废";
const ROW_STEP_LABELS: readonly string[] = [...STEP_TITLES, CANCELLED_LABEL];

// ErrorBoundary 默认兜底文案 (src/components/ErrorBoundary.tsx)
const ERROR_BOUNDARY_TEXT = "抱歉，出现了一些问题";

test.describe.configure({ timeout: 120_000 });

/** 通过 localStorage 注入登录态 (角色/用户/主题), 不依赖登录页交互 */
async function seedDemoSession(page: Page): Promise<void> {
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
      // localStorage 不可用时保持匿名访问, 由页面断言给出明确失败
    }
  });
}

/** 收集页面 JS 运行时错误 (pageerror), 测试末尾断言为空 */
function trackPageErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  return errors;
}

async function gotoApp(page: Page, path: string): Promise<void> {
  const response = await page.goto(`${BASE}${path}`, {
    waitUntil: "domcontentloaded",
    timeout: 30_000,
  });
  expect(response?.status() ?? 200, `${path} 应可访问`).toBeLessThan(400);
}

function fiveStepBox(page: Page): Locator {
  return page.getByTestId("critical-value-5step-embedded");
}

/** 打开 5 步闭环页并等待内嵌区域可见 */
async function openFiveStep(page: Page): Promise<Locator> {
  await gotoApp(page, "/critical-value?tab=5step");
  const box = fiveStepBox(page);
  await expect(box).toBeVisible({ timeout: 30_000 });
  await expect(box.getByText("危急值5步工作流")).toBeVisible();
  return box;
}

interface WorkflowRow {
  stepLabel: string;
  actionButtonCount: number;
}

/**
 * 读取工作流表格的数据行 (跳过表头行与 antd 的空测量行):
 * 第 5 列为「当前步骤」, 第 6 列为动作区。
 */
async function collectWorkflowRows(box: Locator): Promise<WorkflowRow[]> {
  const rows: WorkflowRow[] = [];
  const allRows = box.locator("tbody tr");
  const total = await allRows.count();
  for (let index = 0; index < total; index += 1) {
    const row = allRows.nth(index);
    const stepCell = row.locator("td").nth(4);
    if ((await stepCell.count()) === 0) continue;
    const stepLabel = (await stepCell.innerText()).trim();
    if (!stepLabel) continue;
    rows.push({
      stepLabel,
      actionButtonCount: await row.getByRole("button").count(),
    });
  }
  return rows;
}

/** 读取统计卡的数值 (StatCard: 标题行 + 数值行) */
async function readStat(box: Locator, label: string): Promise<number> {
  const text = await box.innerText();
  const match = new RegExp(`${label}\\s*\\n\\s*(\\d+)`).exec(text);
  expect(match, `统计卡「${label}」未渲染`).not.toBeNull();
  return Number(match?.[1] ?? Number.NaN);
}

test.describe("危急值闭环 5 步流程 [v3.0.6.32-1]", () => {
  test.beforeEach(async ({ page }) => {
    await seedDemoSession(page);
  });

  test("5 步闭环页渲染五节点流程、统计与工作流列表", async ({ page }) => {
    const errors = trackPageErrors(page);
    const box = await openFiveStep(page);

    await expect(box.getByText("5节点闭环")).toBeVisible();
    for (const title of STEP_TITLES) {
      await expect(box.getByText(title, { exact: true }).first()).toBeVisible();
    }

    // 工作流列表 (含刷新/导出工具栏) 与至少一条数据
    await expect(box.getByRole("button", { name: "刷新" })).toBeVisible();
    await expect(box.getByRole("button", { name: "导出" })).toBeVisible();
    await expect(box.locator("tbody tr").first()).toBeVisible();

    expect(errors, "页面 JS 运行时错误").toEqual([]);
  });

  test("工作流列表步骤标签合法, 统计口径与列表一致", async ({ page }) => {
    const errors = trackPageErrors(page);
    const box = await openFiveStep(page);
    await expect(box.locator("tbody tr").first()).toBeVisible();

    const rows = await collectWorkflowRows(box);
    expect(rows.length, "至少应渲染一条危急值工作流记录").toBeGreaterThan(0);

    for (const row of rows) {
      expect(ROW_STEP_LABELS, `未知的当前步骤标签: ${row.stepLabel}`).toContain(
        row.stepLabel,
      );
      // 闭环终点/已作废是终态, 不应再提供动作按钮
      if (
        row.stepLabel === CLOSED_LOOP_LABEL ||
        row.stepLabel === CANCELLED_LABEL
      ) {
        expect(
          row.actionButtonCount,
          `${row.stepLabel} 记录不应再提供动作按钮`,
        ).toBe(0);
      }
    }

    // 统计卡与列表同源: 总数 = 行数, 已完成 = 闭环终点的行数
    const total = await readStat(box, "总数");
    const done = await readStat(box, "已完成");
    expect(total).toBe(rows.length);
    expect(done).toBe(
      rows.filter((row) => row.stepLabel === CLOSED_LOOP_LABEL).length,
    );

    expect(errors, "页面 JS 运行时错误").toEqual([]);
  });

  test("单步动作不静默: 只读演示记录被状态机拒绝时给出原因且不篡改行状态", async ({
    page,
  }) => {
    const errors = trackPageErrors(page);
    const box = await openFiveStep(page);

    const row = box.locator("tbody tr", { hasText: "CV5-002" });
    await expect(row).toBeVisible();
    const stepCell = row.locator("td").nth(4);
    await expect(stepCell).toHaveText("临床确认");

    await row.getByRole("button", { name: "确认接收" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(dialog.locator(".ant-modal-title")).toHaveText("临床确认");

    await dialog.getByRole("button", { name: /确\s*定/ }).click();

    // 只读兜底记录 (CV5-002 不在 criticalEvents 中) → 状态机拒绝:
    // 必须有明确的服务端原因, 不能静默失败。
    const reason = page
      .locator(".ant-message-notice")
      .filter({ hasText: "INVALID_TRANSITION" });
    await expect(reason).toBeVisible();
    await expect(reason).toContainText("CV5-002");

    // 失败时不关闭弹窗、不乐观推进行状态
    await expect(dialog).toBeVisible();
    await expect(stepCell).toHaveText("临床确认");

    await dialog.getByRole("button", { name: /取\s*消/ }).click();
    await expect(dialog).toBeHidden();

    expect(errors, "页面 JS 运行时错误").toEqual([]);
  });

  test("临床回执强制复述: 未填写时确定禁用, 填写后启用", async ({ page }) => {
    const errors = trackPageErrors(page);
    const box = await openFiveStep(page);

    const row = box.locator("tbody tr", { hasText: "CV5-003" });
    await expect(row).toBeVisible();
    await expect(row.locator("td").nth(4)).toHaveText("临床回执");

    await row.getByRole("button", { name: "临床回执" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(dialog.locator(".ant-modal-title")).toHaveText("临床回执");

    const ok = dialog.getByRole("button", { name: /确\s*定/ });
    await expect(ok).toBeDisabled();

    const readBack =
      dialog.getByPlaceholder("请复述危急值原文 (须包含关键数值)");
    await expect(readBack).toBeVisible();
    await readBack.fill("急性心肌梗死，肌钙蛋白明显升高，已复述");
    await expect(ok).toBeEnabled();

    await dialog.getByRole("button", { name: /取\s*消/ }).click();
    await expect(dialog).toBeHidden();

    expect(errors, "页面 JS 运行时错误").toEqual([]);
  });

  test("跨页一致性: 5 步闭环 / 统计大屏 / 告警列表 / 规则页均可渲染且无错误边界", async ({
    page,
  }) => {
    const errors = trackPageErrors(page);

    // 5 步闭环
    await openFiveStep(page);
    await expect(page.getByText(ERROR_BOUNDARY_TEXT)).toHaveCount(0);

    // 统计大屏 (旧入口 /critical-value-stats 应收敛到 ?tab=stats)
    await gotoApp(page, "/critical-value-stats");
    await expect(page).toHaveURL(/tab=stats/);
    const statsBox = page.getByTestId("critical-value-stats-embedded");
    await expect(statsBox).toBeVisible({ timeout: 30_000 });
    await expect(statsBox.getByText("危急值统计大屏").first()).toBeVisible();
    await expect(statsBox.getByText("危急值总数").first()).toBeVisible();
    await expect(page.getByText(ERROR_BOUNDARY_TEXT)).toHaveCount(0);

    // 告警列表
    await gotoApp(page, "/critical-value?tab=alert");
    const alertBox = page.getByTestId("critical-alert-embedded");
    await expect(alertBox).toBeVisible({ timeout: 30_000 });
    await expect(alertBox.getByText("危急值告警").first()).toBeVisible();
    await expect(alertBox.getByText("危急值聚合列表").first()).toBeVisible();
    await expect(page.getByText(ERROR_BOUNDARY_TEXT)).toHaveCount(0);

    // 规则配置页
    await gotoApp(page, "/critical-value-rule");
    await expect(page.getByText("危急值规则配置").first()).toBeVisible({
      timeout: 30_000,
    });
    await expect(page.getByText(ERROR_BOUNDARY_TEXT)).toHaveCount(0);

    expect(errors, "页面 JS 运行时错误").toEqual([]);
  });
});
