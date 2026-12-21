// @vitest-environment node
/**
 * [v3.0.6.33-1] 演示 store 统一回归:
 *   - w5MissingHandlers 的详情端点读 canonical store, 不再回退「种子第 0 条」
 *   - 未知 id 返回 404 而不是伪装成功
 *   - 报告书写数据 (结构化字段/批注) 落入 canonical 集合, 刷新后可回读
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { setupServer } from "msw/node";
import { w5MissingHandlers } from "../w5MissingHandlers";
import { p0ReportDataConfigHandlers } from "../p0ReportDataConfigHandlers";
import { initStore, create, get, list } from "../store";

type MockCollection = Parameters<typeof list>[0];

const server = setupServer(...w5MissingHandlers, ...p0ReportDataConfigHandlers);

const BASE = "http://localhost:5173/api/v1";

const getJson = async (path: string) => {
  const res = await fetch(`${BASE}${path}`);
  return { status: res.status, body: await res.json() };
};

const putJson = async (path: string, body: unknown) => {
  const res = await fetch(`${BASE}${path}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
};

const postJson = async (path: string, body: unknown) => {
  const res = await fetch(`${BASE}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
};

describe("mockBackend store 统一 (v3.0.6.33-1)", () => {
  beforeAll(async () => {
    await initStore();
    server.listen({ onUnhandledRequest: "error" });
    // canonical 报告 + 患者 + 检查 (模拟通过 API 新建的数据)
    create(
      "patients" as MockCollection,
      {
        id: "PAT-T1",
        name: "测试患者甲",
        gender: "男",
        birthDate: "1980-01-01",
      } as { id: string },
    );
    create(
      "exams" as MockCollection,
      {
        id: "EX-T1",
        patientId: "PAT-T1",
        patientName: "测试患者甲",
        accessionNumber: "ACC-T1",
        modality: "CT",
        bodyPart: "胸部",
        state: "SCHEDULED",
      } as { id: string },
    );
    create(
      "exams" as MockCollection,
      {
        id: "RPT-T1",
        reportId: "RPT-T1",
        examId: "EX-T1",
        patientId: "PAT-T1",
        patientName: "测试患者甲",
        modality: "CT",
        bodyPart: "胸部",
        status: "draft",
        findings: "右肺上叶结节影",
        impression: "右肺上叶结节",
      } as { id: string },
    );
  });
  afterAll(() => server.close());

  it("GET /reports/:id/related 读 canonical 报告 (而非种子第 0 条)", async () => {
    const { status, body } = await getJson("/reports/RPT-T1/related");
    expect(status).toBe(200);
    expect(body.reportId).toBe("RPT-T1");
    expect(body.patient?.name).toBe("测试患者甲");
    expect(body.exam?.id).toBe("EX-T1");
  });

  it("GET /reports/:id/related 未知 id 返回 404", async () => {
    const { status } = await getJson("/reports/RPT-NOT-EXIST/related");
    expect(status).toBe(404);
  });

  it("GET /exams/timeline/:id 读 canonical 检查, 未知 id 404", async () => {
    const hit = await getJson("/exams/timeline/EX-T1");
    expect(hit.status).toBe(200);
    expect(hit.body.patientName).toBe("测试患者甲");
    const miss = await getJson("/exams/timeline/EX-NOT-EXIST");
    expect(miss.status).toBe(404);
  });

  it("GET /patients/:id/summary 读 canonical 患者, 未知 id 404", async () => {
    const hit = await getJson("/patients/PAT-T1/summary");
    expect(hit.status).toBe(200);
    expect(hit.body.patient?.name).toBe("测试患者甲");
    const miss = await getJson("/patients/PAT-NOT-EXIST/summary");
    expect(miss.status).toBe(404);
  });

  it("结构化字段写入 canonical 集合并可回读", async () => {
    const fields = { chiefComplaint: "咳嗽", conclusion: "结节" };
    const put = await putJson("/reports/RPT-T1/structured-fields", { fields });
    expect(put.status).toBe(200);
    const row = get<{ fields?: Record<string, unknown> }>(
      "report_structured_fields" as MockCollection,
      "RPT-T1",
    );
    expect(row?.fields).toEqual(fields);
    const read = await getJson("/reports/RPT-T1/structured-fields");
    expect(read.status).toBe(200);
    expect(read.body.data?.fields).toEqual(fields);
  });

  it("报告批注写入 canonical 集合, 删除后列表为空", async () => {
    const created = await postJson("/reports/RPT-T1/comments", {
      content: "请补充鉴别诊断",
    });
    expect(created.status).toBe(201);
    const commentId = created.body.data?.id as string;
    expect(list("report_comments" as MockCollection).length).toBeGreaterThan(0);
    const before = await getJson("/reports/RPT-T1/comments");
    expect(before.body.data?.total).toBe(1);
    const del = await fetch(`${BASE}/reports/RPT-T1/comments/${commentId}`, {
      method: "DELETE",
    });
    expect(del.status).toBe(200);
    const after = await getJson("/reports/RPT-T1/comments");
    expect(after.body.data?.total).toBe(0);
  });
});
