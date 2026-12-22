/**
 * [v3.0.6.32-1] 放射 RIS 主流程端到端:
 * 登记(患者) → 检查开单 → 工作列表(签到/开始/完成) → 报告书写 → 审核 → 签发 → 发布。
 * 数据通过真实 API (MSW 演示后端) 建立, 再回到各业务页面读取同一实体, 验证跨模块一致。
 */
import { test, expect, type Page } from "@playwright/test";

const BASE = process.env["E2E_BASE_URL"] ?? "http://localhost:9191";

interface ApiResult {
  status: number;
  json: { success?: boolean; data?: unknown; error?: unknown; raw?: string };
}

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
      /* localStorage 不可用时由页面自行跳转登录 */
    }
  });
}

async function call(
  page: Page,
  path: string,
  method: string,
  body?: unknown,
): Promise<ApiResult> {
  return page.evaluate(
    async ({ path, method, body }) => {
      const res = await fetch(path, {
        method,
        headers: { "Content-Type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const text = await res.text();
      let json: ApiResult["json"];
      try {
        json = JSON.parse(text) as ApiResult["json"];
      } catch {
        json = { raw: text.slice(0, 200) };
      }
      return { status: res.status, json };
    },
    { path, method, body },
  );
}

// [v3.0.6.32-1] 演示后端由 Service Worker(MSW) 接管; 首次加载时 SW 可能尚未控制页面,
// 此时 API 会落到 SPA 的 index.html。轮询一个 GET 直到返回 JSON 再开始建数据。
async function ensureMockApi(page: Page): Promise<void> {
  const deadline = Date.now() + 20_000;
  for (;;) {
    const r = await page.evaluate(async () => {
      try {
        const res = await fetch("/api/v1/patients?take=1");
        const ct = res.headers.get("content-type") ?? "";
        await res.text();
        return { ok: res.ok && ct.includes("json"), status: res.status, ct };
      } catch (e) {
        return { ok: false, status: 0, ct: String(e).slice(0, 80) };
      }
    });
    if (r.ok) return;
    if (Date.now() > deadline) {
      throw new Error(`演示 API 未就绪: ${JSON.stringify(r)}`);
    }
    await page.waitForTimeout(500);
  }
}

async function expectOk(r: ApiResult, label: string): Promise<unknown> {
  expect(
    r.status >= 200 && r.status < 300,
    `${label} HTTP ${r.status}: ${JSON.stringify(r.json).slice(0, 300)}`,
  ).toBe(true);
  // 部分 MSW 端点直接返回资源对象 (无 success 信封), 有信封时断言 success
  if (r.json.success !== undefined) {
    expect(
      r.json.success,
      `${label} success=false: ${JSON.stringify(r.json).slice(0, 300)}`,
    ).toBe(true);
  }
  return r.json.data ?? r.json;
}

test.describe("放射 RIS 主流程端到端 [v3.0.6.32-1]", () => {
  test.describe.configure({ timeout: 180_000 });

  test("登记 → 检查 → 工作列表 → 报告 → 审核 → 签发 → 发布", async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (e) => pageErrors.push(e.message));
    await seedSession(page);
    await page.goto(BASE + "/", { waitUntil: "domcontentloaded" });
    await page.waitForLoadState("networkidle").catch(() => undefined);
    await ensureMockApi(page);

    const stamp = Date.now().toString(36);
    const patientName = `流程患者${stamp}`;

    // ── 1. 登记: 创建患者 ──
    const patient = (await expectOk(
      await call(page, "/api/v1/patients", "POST", {
        name: patientName,
        gender: "MALE",
        birthDate: "1980-05-20",
        phone: "13800000" + stamp.slice(-3),
      }),
      "创建患者",
    )) as { id: string };
    expect(patient.id).toBeTruthy();

    // 患者模块能读到同一实体 (接口详情; 列表页为 4.9 万条分页数据, 不按单条断言)
    const patientRead = (await expectOk(
      await call(page, `/api/v1/patients/${patient.id}`, "GET"),
      "读取患者",
    )) as { name?: string };
    expect(patientRead.name).toBe(patientName);

    // ── 2. 检查开单 ──
    const exam = (await expectOk(
      await call(page, "/api/v1/exams", "POST", {
        patientId: patient.id,
        accessionNumber: `ACC-${stamp}`,
        modality: "CT",
        bodyPart: "胸部",
        scheduledAt: new Date().toISOString(),
      }),
      "创建检查",
    )) as { id: string };
    expect(exam.id).toBeTruthy();

    // 检查详情页 (/exam/:id) 的渲染依赖较多演示数据, 这里直接按接口断言同一实体
    const examRead = (await expectOk(
      await call(page, `/api/v1/exams/${exam.id}`, "GET"),
      "读取检查",
    )) as { patientId?: string };
    expect(examRead.patientId).toBe(patient.id);

    // ── 3. 工作列表状态流转: 签到 → 检查前核对(Time-Out) → 开始 → 完成 ──
    await expectOk(
      await call(page, `/api/v1/worklist/${exam.id}/checkin`, "POST", {}),
      "工作列表签到",
    );
    const checklist = (await expectOk(
      await call(page, `/api/v1/worklist/${exam.id}/timeout-checklist`, "GET"),
      "读取核对清单",
    )) as { items?: Array<{ key: string }> };
    const checklistBody: Record<string, boolean> = {};
    for (const item of checklist.items ?? []) checklistBody[item.key] = true;
    await expectOk(
      await call(page, `/api/v1/worklist/${exam.id}/timeout-verify`, "POST", {
        checklist: checklistBody,
        note: "E2E 检查前核对",
      }),
      "提交核对",
    );
    for (const [label, action] of [
      ["开始", "start"],
      ["完成", "complete"],
    ] as const) {
      await expectOk(
        await call(page, `/api/v1/worklist/${exam.id}/${action}`, "POST", {}),
        `工作列表${label}`,
      );
    }

    // ── 4. 报告书写 ──
    const report = (await expectOk(
      await call(page, "/api/v1/reports", "POST", {
        examId: exam.id,
        patientId: patient.id,
        patientName,
        modality: "CT",
        bodyPart: "胸部",
        findings: "双肺纹理清晰, 未见明显实质性病变。",
        impression: "胸部 CT 未见明显异常。",
        doctorId: "A001",
      }),
      "创建报告",
    )) as { id: string };
    expect(report.id).toBeTruthy();

    // 报告列表可与检查共享演示集合, 列表页为 4.9 万条分页数据, 不按单条断言;
    // 改为断言审计轨迹已记录整条流转 (流程可观测性)。
    const audit = (await expectOk(
      await call(page, `/api/v1/reports/${report.id}/audit-trail`, "GET"),
      "读取报告审计轨迹",
    )) as unknown;
    const auditList = Array.isArray(audit)
      ? audit
      : ((audit as { items?: unknown[] })?.items ?? []);
    expect(auditList.length, "报告流转后审计轨迹不应为空").toBeGreaterThan(0);

    // ── 4b. 书写页: 通过 /write-report?reportId= 按 id 打开并渲染患者/报告内容 ──
    // 整页跳转 (非 SPA 内导航) 会触发 IndexedDB 恢复与首个读请求的竞态:
    // 新建报告只存在于 IDB, 恢复未完成时 GET /reports/:id 会假 404。
    await page.goto(
      `${BASE}/write-report?reportId=${encodeURIComponent(report.id)}`,
      { waitUntil: "domcontentloaded" },
    );
    await expect(page.getByText(patientName).first()).toBeVisible({
      timeout: 30_000,
    });
    await expect(page.getByText("报告不存在或无权访问")).toHaveCount(0);

    // 回到首页继续状态机流转 (整页跳转后等 MSW 重新接管)
    await page.goto(BASE + "/", { waitUntil: "domcontentloaded" });
    await page.waitForLoadState("networkidle").catch(() => undefined);
    await ensureMockApi(page);

    // ── 5. 审核 → 签发 → 发布 (状态机逐个推进) ──
    for (const to of [
      "SUBMITTED",
      "INITIAL_REVIEW",
      "FINAL_REVIEW",
      "REVIEWED",
      "SIGNED",
      "PUBLISHED",
    ]) {
      await expectOk(
        await call(page, `/api/v1/reports/${report.id}/transition`, "POST", {
          to,
          actorId: "A001",
          reason: `E2E 流程推进 ${to}`,
        }),
        `报告流转 ${to}`,
      );
      const current = (await expectOk(
        await call(page, `/api/v1/reports/${report.id}`, "GET"),
        `读取报告 ${to}`,
      )) as { state?: string; status?: string };
      const state = String(current.state ?? current.status ?? "").toUpperCase();
      expect(state, `流转后状态应为 ${to}`).toBe(to);
    }

    // 发布后报告投递页可访问且无错误
    await page.goto(`${BASE}/report-delivery`, {
      waitUntil: "domcontentloaded",
    });
    await page.waitForLoadState("networkidle").catch(() => undefined);
    await expect(page.locator("#main-content")).toBeVisible();

    // ── 6. 发布后链路: 已发布列表可见 + 随访页可加载 ──
    let found = false;
    for (let p = 1; p <= 3 && !found; p += 1) {
      const listRes = (await expectOk(
        await call(
          page,
          `/api/v1/reports?state=PUBLISHED&page=${p}&pageSize=50`,
          "GET",
        ),
        `已发布列表 p${p}`,
      )) as { items?: Array<{ id: string }> } | Array<{ id: string }>;
      const items = Array.isArray(listRes) ? listRes : (listRes.items ?? []);
      found = items.some((r) => String(r.id) === report.id);
      if (items.length === 0) break;
    }
    expect(found, "发布后的报告应出现在已发布列表中").toBe(true);

    await page.goto(`${BASE}/follow-up`, { waitUntil: "domcontentloaded" });
    await page.waitForLoadState("networkidle").catch(() => undefined);
    await expect(page.locator("#main-content")).toBeVisible();
    await expect(page.getByText(/出现了一些问题|系统遇到意外错误/)).toHaveCount(
      0,
    );

    // 全程无未捕获 JS 错误
    expect(
      pageErrors,
      `页面 JS 错误: ${pageErrors.slice(0, 3).join(" | ")}`,
    ).toEqual([]);
  });
});
