/**
 * G005 放射RIS系统 v3.0.0 - MSW 56 端点集成测试
 * Phase T1-W11: MSW 拦截验证
 */

import { describe, it, expect, beforeAll, afterAll, afterEach } from "vitest";
import { setupServer } from "msw/node";
import { handlers } from "../mockBackend/handlers";

const server = setupServer(...handlers);

// 测试内唯一标识, 避免同一 store 中多次运行互相污染
const unique = (prefix: string) =>
  `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

beforeAll(() => server.listen({ onUnhandledRequest: "bypass" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

describe("MSW Handlers - 56 端点", () => {
  describe("Reports(11)", () => {
    it("GET /reports 返回列表", async () => {
      const res = await fetch("http://localhost:5173/api/v1/reports");
      expect(res.ok).toBe(true);
      const data = await res.json();
      expect(data.success).toBe(true);
      expect(data.data).toBeInstanceOf(Array);
      expect(data.meta).toBeDefined();
    });

    it("GET /reports?status=已发布 筛选", async () => {
      const res = await fetch(
        "http://localhost:5173/api/v1/reports?status=已发布",
      );
      const data = await res.json();
      expect(data.success).toBe(true);
    });

    it("GET /reports/stats 统计", async () => {
      const res = await fetch("http://localhost:5173/api/v1/reports/stats");
      const data = await res.json();
      expect(data.success).toBe(true);
      expect(data.data.total).toBeGreaterThan(0);
    });

    it("POST /reports 创建报告", async () => {
      const res = await fetch("http://localhost:5173/api/v1/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          examId: "EX001",
          findings: "测试所见",
          diagnosis: "测试诊断",
        }),
      });
      const data = await res.json();
      expect(data.success).toBe(true);
      expect(data.data.reportId).toBeDefined();
      // toReportDto transforms status to Chinese ('draft' → '草稿')
      expect(["草稿", "draft"]).toContain(data.data.status);
    });

    it("POST /reports/:id/submit 提交", async () => {
      // Create a report first, then submit
      const cre = await fetch("http://localhost:5173/api/v1/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reportId: "rpt-submit-test", findings: "test" }),
      });
      const created = await cre.json();
      expect(created.success).toBe(true);
      const id = created.data.reportId;
      const res = await fetch(
        `http://localhost:5173/api/v1/reports/${id}/submit`,
        {
          method: "POST",
        },
      );
      const data = await res.json();
      expect(data.success).toBe(true);
      expect(["submitted", "已提交"]).toContain(data.data.status);
    });

    // [v3.0.6.11-98 Wave1A P0] 富文本 HTML 持久化: PATCH 写入 htmlContent → GET 回读 (书写页保存→刷新不丢)
    it("PATCH /reports/:id htmlContent 持久化 (保存→刷新回显)", async () => {
      const cre = await fetch("http://localhost:5173/api/v1/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reportId: "rpt-html-98", findings: "旧所见" }),
      });
      const created = await cre.json();
      expect(created.success).toBe(true);
      const id = created.data.reportId;

      const html =
        '<h2>影像所见</h2><p>右肺上叶结节</p><table style="border-collapse:collapse;"><tr><td>表头</td></tr></table><figure><img src="data:image/png;base64,AAAAB3NzaC1yc2E=" /><figcaption>图1: 病灶</figcaption></figure>';
      const patched = await fetch(
        `http://localhost:5173/api/v1/reports/${id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ findings: "右肺上叶结节", htmlContent: html }),
        },
      );
      const patchData = await patched.json();
      expect(patchData.success).toBe(true);
      expect(patchData.data.htmlContent).toBe(html);

      const fetched = await fetch(`http://localhost:5173/api/v1/reports/${id}`);
      const getData = await fetched.json();
      expect(getData.success).toBe(true);
      expect(getData.data.htmlContent).toBe(html);
      expect(getData.data.findings).toBe("右肺上叶结节");
    });
  });

  describe("Worklist(9)", () => {
    it("GET /worklist 列表", async () => {
      const res = await fetch("http://localhost:5173/api/v1/worklist");
      const data = await res.json();
      expect(data.success).toBe(true);
    });

    it("POST /worklist/:id/checkin 报到", async () => {
      // Create a worklist item first, then checkin
      const cre = await fetch("http://localhost:5173/api/v1/worklist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reportId: "wl-checkin-test",
          patientName: "测试",
          status: "pending",
        }),
      });
      const created = await cre.json();
      expect(created.success).toBe(true);
      const workId = created.data.id || created.data.reportId;
      const res = await fetch(
        `http://localhost:5173/api/v1/worklist/${workId}/checkin`,
        {
          method: "POST",
        },
      );
      const data = await res.json();
      expect(data.success).toBe(true);
      // v3.0.6.8-91 起 checkin 统一为后端规范状态 ARRIVED (SCHEDULED → ARRIVED → IN_PROGRESS → COMPLETED)
      expect(["ARRIVED", "已报到", "checkedIn", "checked_in"]).toContain(
        data.data.status,
      );
    });
  });

  describe("Patients(6)", () => {
    it("GET /patients 列表", async () => {
      const res = await fetch("http://localhost:5173/api/v1/patients");
      const data = await res.json();
      expect(data.success).toBe(true);
    });

    it("GET /patients/:id 详情", async () => {
      // Get list first to find an existing patient
      const listRes = await fetch("http://localhost:5173/api/v1/patients");
      const listData = await listRes.json();
      const patientId = listData.data.length > 0 ? listData.data[0].id : "P001";
      const res = await fetch(
        `http://localhost:5173/api/v1/patients/${patientId}`,
      );
      const data = await res.json();
      expect(data.success).toBe(true);
    });

    it("GET /patients/:id/exams 历史", async () => {
      const res = await fetch(
        "http://localhost:5173/api/v1/patients/P001/exams",
      );
      const data = await res.json();
      expect(data.success).toBe(true);
    });
  });

  describe("Devices(5)", () => {
    it("GET /devices 列表", async () => {
      const res = await fetch("http://localhost:5173/api/v1/devices");
      const data = await res.json();
      expect(data.success).toBe(true);
    });

    it("GET /devices/stats/today 今日统计", async () => {
      const res = await fetch(
        "http://localhost:5173/api/v1/devices/stats/today",
      );
      const data = await res.json();
      expect(data.success).toBe(true);
      expect(data.data.total).toBeGreaterThanOrEqual(0);
    });

    it("PUT /devices/:id/status 状态切换", async () => {
      // Use a known mock device - first get the list
      const listRes = await fetch("http://localhost:5173/api/v1/devices");
      const listData = await listRes.json();
      const deviceId =
        listData.data.length > 0 ? listData.data[0].id : "dev-001";
      const res = await fetch(
        `http://localhost:5173/api/v1/devices/${deviceId}/status`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: "inUse" }),
        },
      );
      const data = await res.json();
      expect(data.success).toBe(true);
      if (data.data) {
        expect(data.data.status).toBe("inUse");
      }
    });
  });

  describe("DICOM(7)", () => {
    it("GET /dicom/studies/:studyUid", async () => {
      const res = await fetch(
        "http://localhost:5173/api/v1/dicom/studies/study-001",
      );
      const data = await res.json();
      expect(data.success).toBe(true);
      expect(data.data.studyInstanceUID).toBe("study-001");
    });

    it("GET /dicom/series/:seriesUid", async () => {
      const res = await fetch(
        "http://localhost:5173/api/v1/dicom/series/series-001",
      );
      const data = await res.json();
      expect(data.success).toBe(true);
    });

    it("GET /dicom/studies/:studyUid/thumbnail 返回 binary", async () => {
      const res = await fetch(
        "http://localhost:5173/api/v1/dicom/studies/study-001/thumbnail",
      );
      expect(res.ok).toBe(true);
      expect(res.headers.get("Content-Type")).toBe("image/jpeg");
    });
  });

  describe("AI(3)", () => {
    it("POST /ai/generate 起草", async () => {
      const res = await fetch("http://localhost:5173/api/v1/ai/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: "CT 胸部" }),
      });
      const data = await res.json();
      expect(data.success).toBe(true);
      expect(data.data.content).toBeDefined();
    });

    it("POST /ai/quality 质控", async () => {
      const res = await fetch("http://localhost:5173/api/v1/ai/quality", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      expect(data.success).toBe(true);
      expect(data.data.score).toBeDefined();
    });

    it("POST /ai/rads RADS 分级", async () => {
      const res = await fetch("http://localhost:5173/api/v1/ai/rads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ findings: "8mm 结节", radsSystem: "Lung-RADS" }),
      });
      const data = await res.json();
      expect(data.success).toBe(true);
      expect(data.data.category).toBe("4A");
    });
  });

  describe("Critical Values(5)", () => {
    it("GET /critical 列表", async () => {
      const res = await fetch("http://localhost:5173/api/v1/critical");
      const data = await res.json();
      expect(data.success).toBe(true);
    });

    it("PUT /critical/:id/acknowledge 确认", async () => {
      const res = await fetch(
        "http://localhost:5173/api/v1/critical/cv-001/acknowledge",
        {
          method: "PUT",
        },
      );
      const data = await res.json();
      expect(data.success).toBe(true);
      expect(data.data.status).toBe("acknowledged");
    });

    it("PUT /critical/:id/resolve 闭环", async () => {
      const res = await fetch(
        "http://localhost:5173/api/v1/critical/cv-001/resolve",
        {
          method: "PUT",
        },
      );
      const data = await res.json();
      expect(data.success).toBe(true);
      expect(data.data.status).toBe("resolved");
    });
  });

  describe("Print(4)", () => {
    it("GET /print/queue 队列", async () => {
      const res = await fetch("http://localhost:5173/api/v1/print/queue");
      const data = await res.json();
      expect(data.success).toBe(true);
    });

    it("GET /print/printers 打印机", async () => {
      const res = await fetch("http://localhost:5173/api/v1/print/printers");
      const data = await res.json();
      expect(data.success).toBe(true);
      expect(data.data.length).toBeGreaterThan(0);
    });
  });

  describe("Stats(4)", () => {
    it("GET /stats/daily 今日", async () => {
      const res = await fetch("http://localhost:5173/api/v1/stats/daily");
      const data = await res.json();
      expect(data.success).toBe(true);
      expect(data.data.examCount).toBeDefined();
    });

    it("GET /stats/quality 质量", async () => {
      const res = await fetch("http://localhost:5173/api/v1/stats/quality");
      const data = await res.json();
      expect(data.success).toBe(true);
    });
  });

  describe("Terms(2)", () => {
    it("GET /terms/search?q=肺", async () => {
      const res = await fetch("http://localhost:5173/api/v1/terms/search?q=肺");
      const data = await res.json();
      expect(data.success).toBe(true);
    });

    it("GET /terms/categories 分类", async () => {
      const res = await fetch("http://localhost:5173/api/v1/terms/categories");
      const data = await res.json();
      expect(data.success).toBe(true);
      expect(data.data.length).toBe(7); // 7 类
    });
  });

  // [v3.0.6.30-1] FHIR batch Bundle / [v3.0.6.34-1] transaction (与后端 POST /fhir/r4 对齐)
  describe("FHIR Bundle (batch / transaction)", () => {
    const post = (body: unknown) =>
      fetch("http://localhost:5173/api/v1/fhir/r4", {
        method: "POST",
        headers: { "Content-Type": "application/fhir+json" },
        body: JSON.stringify(body),
      });

    it("batch: 成功条目与失败条目互不影响", async () => {
      const res = await post({
        resourceType: "Bundle",
        type: "batch",
        entry: [
          {
            resource: {
              resourceType: "Patient",
              name: [{ family: "张三", given: ["三"] }],
              gender: "male",
            },
            request: { method: "POST", url: "Patient" },
          },
          { request: { method: "GET", url: "Unknown/1" } },
        ],
      });
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.type).toBe("batch-response");
      expect(data.entry).toHaveLength(2);
      expect(data.entry[0].response.status).toBe("201 Created");
      expect(data.entry[1].response.status).toBe("422 Unprocessable Entity");
      expect(data.entry[1].resource.resourceType).toBe("OperationOutcome");
    });

    // [v3.0.6.34-1] transaction 已实现 (原子; 演示端为补偿式回滚)
    it("transaction: 成功时全部条目生效并返回 transaction-response", async () => {
      const marker = unique("TX-OK");
      const res = await post({
        resourceType: "Bundle",
        type: "transaction",
        entry: [
          {
            resource: {
              resourceType: "Patient",
              identifier: [{ system: "http://ris.local/mrn", value: marker }],
              name: [{ family: "事务成功", given: ["一"] }],
            },
            request: { method: "POST", url: "Patient" },
          },
          {
            resource: {
              resourceType: "DiagnosticReport",
              id: `DR-${marker}`,
              status: "final",
            },
            request: { method: "POST", url: "DiagnosticReport" },
          },
        ],
      });
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.type).toBe("transaction-response");
      expect(data.entry).toHaveLength(2);
      expect(data.entry[0].response.status).toBe("201 Created");
      expect(data.entry[0].response.location).toMatch(/^Patient\//);
      expect(data.entry[1].response.location).toBe(
        `DiagnosticReport/DR-${marker}`,
      );

      // 两条都真实写入 store
      const search = await (
        await fetch(
          `http://localhost:5173/api/v1/fhir/r4/Patient?identifier=${encodeURIComponent(marker)}`,
        )
      ).json();
      expect(search.data.total).toBe(1);
      const dr = await fetch(
        `http://localhost:5173/api/v1/fhir/r4/DiagnosticReport/DR-${marker}`,
      );
      expect(dr.status).toBe(200);
    });

    it("transaction: 一条失败时整体回滚 (补偿式)", async () => {
      const marker = unique("TX-ROLLBACK");
      const before = await (
        await fetch("http://localhost:5173/api/v1/fhir/r4/Patient")
      ).json();

      const res = await post({
        resourceType: "Bundle",
        type: "transaction",
        entry: [
          {
            resource: {
              resourceType: "Patient",
              identifier: [{ system: "http://ris.local/mrn", value: marker }],
              name: [{ family: "应回滚", given: [] }],
            },
            request: { method: "POST", url: "Patient" },
          },
          { request: { method: "GET", url: "Unknown/1" } },
        ],
      });
      expect(res.status).toBe(400);
      const data = await res.json();
      expect(data.resourceType).toBe("OperationOutcome");
      expect(data.issue[0].diagnostics).toContain("Bundle.entry[1]");

      // 第 1 条没有留下痕迹: 按 identifier 查不到, 总数也不变
      const search = await (
        await fetch(
          `http://localhost:5173/api/v1/fhir/r4/Patient?identifier=${encodeURIComponent(marker)}`,
        )
      ).json();
      expect(search.data.total).toBe(0);
      const after = await (
        await fetch("http://localhost:5173/api/v1/fhir/r4/Patient")
      ).json();
      expect(after.data.total).toBe(before.data.total);
    });

    it("不支持的 Bundle.type 明确拒绝", async () => {
      const res = await post({ resourceType: "Bundle", type: "collection" });
      expect(res.status).toBe(400);
    });

    it("非 Bundle 请求体返回 400", async () => {
      const res = await post({ resourceType: "Patient" });
      expect(res.status).toBe(400);
    });
  });
});
