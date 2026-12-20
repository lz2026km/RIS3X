/**
 * [v3.0.6.32-1 D] 关键流程节点审计写入验证 (MSW 集成测试)
 *
 * 覆盖: 登记 (患者/检查) → 检查流转 → 报告审核 → 报告签发 → 审核通过/驳回 → 签名。
 * 断言 mock 后端的操作日志 (store.auditLog) 在每个节点都有记录。
 */
import { describe, it, expect, beforeAll, afterAll, afterEach } from "vitest";
import { setupServer } from "msw/node";
import { handlers } from "../mockBackend/handlers";
import { listAudit, type AuditEntry } from "../mockBackend/store";

const server = setupServer(...handlers);

beforeAll(() => server.listen({ onUnhandledRequest: "bypass" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const API = "http://localhost:5173/api/v1";

async function post(path: string, body?: unknown): Promise<Response> {
  return fetch(`${API}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

/** 某实体的全部审计记录 (不受其他用例影响) */
function auditOf(resourceId: string): AuditEntry[] {
  return listAudit(10000).filter((e) => e.resourceId === resourceId);
}

describe("关键流程节点审计写入", () => {
  it("登记患者: POST /patients 写 audit(create, patients)", async () => {
    const res = await post("/patients", {
      id: "P-AUD-001",
      name: "审计测试患者",
      gender: "M",
      type: "OUTPATIENT",
    });
    expect(res.status).toBe(201);
    const entries = auditOf("P-AUD-001");
    expect(
      entries.some((e) => e.resource === "patients" && e.action === "create"),
    ).toBe(true);
  });

  it("检查登记与流转: 创建 → 报到 → 开始 → 完成 均写 audit(worklist)", async () => {
    const created = await post("/worklist", {
      reportId: "WL-AUD-001",
      patientName: "审计测试患者",
      status: "SCHEDULED",
      timeoutVerified: true,
    });
    expect(created.status).toBe(201);
    expect((await post("/worklist/WL-AUD-001/checkin")).status).toBe(200);
    expect((await post("/worklist/WL-AUD-001/start")).status).toBe(200);
    expect((await post("/worklist/WL-AUD-001/complete")).status).toBe(200);

    const entries = auditOf("WL-AUD-001").filter(
      (e) => e.resource === "worklist",
    );
    expect(entries.some((e) => e.action === "create")).toBe(true);
    const statuses = entries
      .filter((e) => e.action === "status_change")
      .map((e) => (e.after as { status?: string })?.status);
    expect(statuses).toEqual(
      expect.arrayContaining(["ARRIVED", "IN_PROGRESS", "COMPLETED"]),
    );
  });

  it("报告审核: 提交 → 初审 → 终审 → 已审核 均写 audit(reports)", async () => {
    await post("/reports", { reportId: "RPT-AUD-RV", findings: "审核流转" });
    for (const to of [
      "SUBMITTED",
      "INITIAL_REVIEW",
      "FINAL_REVIEW",
      "REVIEWED",
    ]) {
      const res = await post("/reports/RPT-AUD-RV/transition", {
        to,
        actorId: "D001",
      });
      expect(res.status, `transition → ${to}`).toBe(200);
    }
    const statuses = auditOf("RPT-AUD-RV")
      .filter((e) => e.resource === "reports" && e.action === "status_change")
      .map((e) => (e.after as { status?: string })?.status);
    expect(statuses).toEqual(
      expect.arrayContaining(["submitted", "inReview", "reviewed"]),
    );
  });

  it("报告签发: REVIEWED → SIGNED 写 audit(reports, status=signed)", async () => {
    await post("/reports", { reportId: "RPT-AUD-SG", findings: "签发流转" });
    for (const to of [
      "SUBMITTED",
      "INITIAL_REVIEW",
      "FINAL_REVIEW",
      "REVIEWED",
      "SIGNED",
    ]) {
      const res = await post("/reports/RPT-AUD-SG/transition", {
        to,
        actorId: "D001",
      });
      expect(res.status, `transition → ${to}`).toBe(200);
    }
    const signed = auditOf("RPT-AUD-SG").find(
      (e) =>
        e.resource === "reports" &&
        e.action === "status_change" &&
        (e.after as { status?: string })?.status === "signed",
    );
    expect(signed).toBeDefined();
  });

  it("审核通过/驳回接口: POST /reviews/:id/(approve|reject) 写 audit(reviews)", async () => {
    expect((await post("/reviews/RPT-AUD-AP/approve")).status).toBe(200);
    expect(
      (
        await post("/reviews/RPT-AUD-RJ/reject", {
          reason: "内容不完整",
        })
      ).status,
    ).toBe(200);

    const approved = auditOf("RPT-AUD-AP").find(
      (e) =>
        e.resource === "reviews" &&
        (e.after as { status?: string })?.status === "APPROVED",
    );
    const rejected = auditOf("RPT-AUD-RJ").find(
      (e) =>
        e.resource === "reviews" &&
        (e.after as { status?: string; reason?: string })?.status ===
          "REJECTED",
    );
    expect(approved).toBeDefined();
    expect(rejected).toBeDefined();
    expect((rejected?.after as { reason?: string } | undefined)?.reason).toBe(
      "内容不完整",
    );
  });

  it("签名接口: POST /sign/reports/:id/sign 写 audit(signatures)", async () => {
    const res = await post("/sign/reports/RPT-AUD-CA/sign", {
      certificateId: "CERT-AUD-001",
    });
    expect(res.status).toBe(200);
    const entry = auditOf("RPT-AUD-CA").find(
      (e) =>
        e.resource === "signatures" &&
        (e.after as { status?: string })?.status === "SIGNED",
    );
    expect(entry).toBeDefined();
    expect(entry?.before).toEqual({ status: "SIGNING" });
  });
});
