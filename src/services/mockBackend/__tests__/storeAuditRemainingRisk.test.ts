/**
 * [v3.0.6.35-1] store 审计 §4 剩余风险回归:
 *   1. `reports` 正文索引与 `exams` 报告主行双写同步:
 *      编辑正文后, 读 `reports` 的端点 (AI 草稿/RAG 上下文) 与 GET /reports/:id 都读到新正文。
 *   2. `/critical-alert` 告警链路统一 canonical `criticalEvents` 优先、本地 seed 兜底,
 *      未知 id 返回 404, 不再伪造成功。
 *
 * 使用 jsdom 默认环境: 本用例需要引入 handlers.ts (reportHandlers) 覆盖真实 PATCH 路径。
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { setupServer } from "msw/node";
import { initStore, create, get, list } from "../store";
import { reportHandlers } from "../handlers";
import { aiDraftAdvancedHandlers } from "../aiDraftAdvancedHandlers";
import { w5MissingHandlers } from "../w5MissingHandlers";
import { p0ReportDataConfigHandlers } from "../p0ReportDataConfigHandlers";

type MockCollection = Parameters<typeof list>[0];
type Row = Record<string, unknown>;

const BASE = "http://localhost:5173/api/v1";

const getJson = async (path: string) => {
  const res = await fetch(`${BASE}${path}`);
  return { status: res.status, body: (await res.json()) as any };
};

const patchJson = async (path: string, body: unknown) => {
  const res = await fetch(`${BASE}${path}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: (await res.json()) as any };
};

const putJson = async (path: string, body: unknown) => {
  const res = await fetch(`${BASE}${path}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: (await res.json()) as any };
};

const postJson = async (path: string, body?: unknown) => {
  const res = await fetch(`${BASE}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, body: (await res.json()) as any };
};

beforeAll(async () => {
  await initStore();
});

describe("reports 正文索引与 exams 主行同步", () => {
  const server = setupServer(
    ...reportHandlers,
    ...aiDraftAdvancedHandlers,
    ...p0ReportDataConfigHandlers,
  );
  beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
  afterAll(() => server.close());

  it("PATCH /reports/:id 后索引同步, RAG 上下文与详情读到新正文", async () => {
    create(
      "exams" as MockCollection,
      {
        id: "RPT-AUDIT-1",
        reportId: "RPT-AUDIT-1",
        examId: "EX-AUDIT-1",
        patientId: "PAT-AUDIT-1",
        patientName: "审计测试患者",
        modality: "CT",
        bodyPart: "胸部",
        status: "draft",
        findings: "双肺纹理清晰",
        impression: "肺部旧结论",
      } as { id: string },
    );
    create(
      "reports" as MockCollection,
      {
        id: "RPT-AUDIT-1",
        reportId: "RPT-AUDIT-1",
        examId: "EX-AUDIT-1",
        patientId: "PAT-AUDIT-1",
        bodyPart: "胸部",
        findings: "双肺纹理清晰",
        impression: "肺部旧结论",
      } as { id: string },
    );

    const patched = await patchJson("/reports/RPT-AUDIT-1", {
      findings: "脑实质未见异常信号",
      impression: "颅脑新结论",
    });
    expect(patched.status).toBe(200);

    // 索引与主行一致 (双写)
    const index = get<Row>("reports" as MockCollection, "RPT-AUDIT-1");
    expect(index?.findings).toBe("脑实质未见异常信号");
    expect(index?.impression).toBe("颅脑新结论");

    // reports 派生端点 (AI 草稿/RAG 上下文) 读到新正文
    const rag = await getJson("/ai-draft/rag-context?reportId=RPT-AUDIT-1");
    expect(rag.status).toBe(200);
    const terms = (rag.body.data.matchedTerms as Array<{ term: string }>).map(
      (t) => t.term,
    );
    expect(terms).toContain("脑");

    // 报告详情同样以 canonical 主行为准
    const detail = await getJson("/reports/RPT-AUDIT-1");
    expect(detail.status).toBe(200);
    expect(detail.body.data.findings).toBe("脑实质未见异常信号");
    expect(detail.body.data.impression).toBe("颅脑新结论");
  });

  it("GET /reports/:id 主行正文优先于索引旧快照", async () => {
    // 先建主行再建索引: 索引保持旧快照, 读路径必须以 exams 为准
    create(
      "exams" as MockCollection,
      {
        id: "RPT-AUDIT-2",
        reportId: "RPT-AUDIT-2",
        findings: "主行最新正文",
        impression: "主行最新结论",
      } as { id: string },
    );
    create(
      "reports" as MockCollection,
      {
        id: "RPT-AUDIT-2",
        reportId: "RPT-AUDIT-2",
        findings: "索引旧快照",
        impression: "索引旧结论",
      } as { id: string },
    );

    const detail = await getJson("/reports/RPT-AUDIT-2");
    expect(detail.status).toBe(200);
    expect(detail.body.data.findings).toBe("主行最新正文");
    expect(detail.body.data.impression).toBe("主行最新结论");
  });

  it("结构化字段保存回写主行并同步到索引", async () => {
    create(
      "exams" as MockCollection,
      {
        id: "RPT-AUDIT-3",
        reportId: "RPT-AUDIT-3",
      } as { id: string },
    );
    create(
      "reports" as MockCollection,
      {
        id: "RPT-AUDIT-3",
        reportId: "RPT-AUDIT-3",
      } as { id: string },
    );

    const fields = { chiefComplaint: "咳嗽", conclusion: "结节" };
    const put = await putJson("/reports/RPT-AUDIT-3/structured-fields", {
      fields,
    });
    expect(put.status).toBe(200);

    expect(
      (get<Row>("exams" as MockCollection, "RPT-AUDIT-3") as Row)
        ?.structuredFields,
    ).toEqual(fields);
    expect(
      (get<Row>("reports" as MockCollection, "RPT-AUDIT-3") as Row)
        ?.structuredFields,
    ).toEqual(fields);
  });
});

describe("/critical-alert 告警链路 canonical 优先", () => {
  const server = setupServer(...w5MissingHandlers);
  beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
  afterAll(() => server.close());

  it("canonical criticalEvents 出现在聚合列表并可推进/关闭", async () => {
    create(
      "criticalEvents" as MockCollection,
      {
        id: "CV-AUDIT-CANON",
        patientId: "PAT-CV-AUDIT",
        patientName: "危急值测试患者",
        severity: "critical",
        status: "pending",
        state: "FOUND",
        description: "颅内出血",
        createdAt: "2026-12-20T08:00:00.000Z",
      } as { id: string },
    );

    const listRes = await getJson("/critical-alert");
    expect(listRes.status).toBe(200);
    expect((listRes.body as Row[]).some((c) => c.id === "CV-AUDIT-CANON")).toBe(
      true,
    );

    const notified = await postJson(
      "/critical-alert/alerts/CV-AUDIT-CANON/notify",
    );
    expect(notified.status).toBe(200);
    expect(notified.body.flowStatus).toBe("notified");

    const confirmed = await postJson(
      "/critical-alert/alerts/CV-AUDIT-CANON/confirm",
    );
    expect(confirmed.status).toBe(200);
    expect(confirmed.body.flowStatus).toBe("confirmed");
    let canon = get<Row>("criticalEvents" as MockCollection, "CV-AUDIT-CANON");
    expect(canon?.status).toBe("acknowledged");
    expect(canon?.state).toBe("ACKNOWLEDGED");

    const closed = await postJson(
      "/critical-alert/alerts/CV-AUDIT-CANON/close",
    );
    expect(closed.status).toBe(200);
    expect(closed.body.flowStatus).toBe("closed");
    canon = get<Row>("criticalEvents" as MockCollection, "CV-AUDIT-CANON");
    expect(canon?.status).toBe("resolved");
    expect(canon?.state).toBe("RESOLVED");
    expect(canon?.closedAt).toBeTruthy();
  });

  it("本地 seed 记录在 canonical 未命中时兜底", async () => {
    const res = await postJson("/critical-alert/alerts/CV-001/notify");
    expect(res.status).toBe(200);
    expect(res.body.flowStatus).toBe("notified");
  });

  it("POST /critical-alert 写入 canonical 并出现在聚合列表", async () => {
    const created = await postJson("/critical-alert", {
      patientId: "PAT-CV-CREATE",
      patientName: "新建告警患者",
      severity: "warning",
      title: "新建危急值告警",
      description: "测试创建",
    });
    expect(created.status).toBe(200);
    const id = String(created.body.id);
    expect(get<Row>("criticalEvents" as MockCollection, id)).toBeTruthy();
    const listRes = await getJson("/critical-alert");
    expect((listRes.body as Row[]).some((c) => c.id === id)).toBe(true);
  });

  it("未知 id 返回 404, 不再伪造成功", async () => {
    const res = await postJson("/critical-alert/alerts/CV-NOT-EXIST/close");
    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
  });

  it("for-report 按 canonical 报告患者返回告警; 时间线未知 id 404", async () => {
    create(
      "exams" as MockCollection,
      {
        id: "RPT-CV-AUDIT",
        patientId: "PAT-CV-AUDIT",
      } as { id: string },
    );
    create(
      "criticalEvents" as MockCollection,
      {
        id: "CV-AUDIT-OTHER",
        patientId: "PAT-CV-OTHER",
        patientName: "其他患者",
        status: "pending",
        state: "FOUND",
        description: "其他危急值",
        createdAt: "2026-12-20T09:00:00.000Z",
      } as { id: string },
    );

    const related = await getJson("/critical-alert/for-report/RPT-CV-AUDIT");
    expect(related.status).toBe(200);
    const ids = (related.body as Row[]).map((c) => c.id);
    expect(ids).toContain("CV-AUDIT-CANON");
    expect(ids).not.toContain("CV-AUDIT-OTHER");

    const timeline = await getJson("/criticals/CV-AUDIT-CANON/timeline");
    expect(timeline.status).toBe(200);
    expect(timeline.body.criticalId).toBe("CV-AUDIT-CANON");

    const missing = await getJson("/criticals/CV-NOT-EXIST/timeline");
    expect(missing.status).toBe(404);
  });
});
