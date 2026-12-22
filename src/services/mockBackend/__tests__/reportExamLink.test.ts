/**
 * [v3.0.6.36-1] 报告 examId 与报告 id 解耦回归 (MOCK-STORE-AUDIT §4.1):
 *   1. toReportDto.examId 返回主行真实检查号, reportId/id 保持报告身份不变;
 *   2. 主行确实没有检查号时回退报告 id (EXAM_REPORT_PRE 演示数据, 不伪造);
 *   3. toExamDto 归一 exams 三种行形状的性别/年龄/检查项目字段;
 *   4. 书写页数据链路: GET /reports/:id 的 examId → GET /exams/:examId 取到检查信息。
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { setupServer } from "msw/node";
import { initStore, create } from "../store";
import { reportHandlers, examListHandlers } from "../handlers";
import { toExamDto, toReportDto } from "../adapters";
import type { ExamReportRecord } from "@data/_generators/medicalDataGen";

type MockCollection = Parameters<typeof create>[0];

const BASE = "http://localhost:5173/api/v1";

const getJson = async (path: string) => {
  const res = await fetch(`${BASE}${path}`);
  return { status: res.status, body: (await res.json()) as any };
};

// EXAM_REPORT_PRE 基线字段 + 用例覆盖字段 (宽松字面量, 仅测 adapter 契约)
const reportRow = (over: Record<string, unknown>): ExamReportRecord =>
  ({
    patientId: "P-LINK-0",
    patientName: "解耦测试患者",
    patientAge: 30,
    patientGender: "男",
    modality: "CT",
    examItem: "胸部CT平扫",
    examItemCode: "CT-CHEST",
    bodyPart: "胸部",
    deviceId: "DEV-CT-01",
    deviceModel: "Revolution CT",
    doctorId: "T001",
    reportDoctorId: "D001",
    reviewDoctorId: null,
    cosignDoctorId: null,
    icd10: "R91.1",
    clinicalDiagnosis: "肺结节待查",
    findings: "",
    impression: "",
    examAt: "2026-12-20T08:00:00.000Z",
    reportAt: "2026-12-20T09:00:00.000Z",
    reviewedAt: null,
    signedAt: null,
    status: "draft",
    priority: "普通",
    defectCount: 0,
    qcScore: 90,
    hasCriticalValue: false,
    criticalValueType: null,
    ...over,
  }) as unknown as ExamReportRecord;

describe("toReportDto examId 解耦 (adapter)", () => {
  it("显式检查关联优先, 报告 id 字段不变", () => {
    const dto = toReportDto(
      reportRow({ id: "RPT-1", reportId: "RPT-1", examId: "EX-1" }),
    );
    expect(dto.examId).toBe("EX-1");
    expect(dto.reportId).toBe("RPT-1");
    expect(dto.id).toBe("RPT-1");
  });

  it("sourceExamId 可作为检查号来源", () => {
    const dto = toReportDto(
      reportRow({ id: "RPT-2", reportId: "RPT-2", sourceExamId: "EX-2" }),
    );
    expect(dto.examId).toBe("EX-2");
    expect(dto.reportId).toBe("RPT-2");
  });

  it("纯检查行 (无报告号) 以行 id 为检查号", () => {
    const dto = toReportDto(reportRow({ id: "RAD-EX-9" }));
    expect(dto.examId).toBe("RAD-EX-9");
  });

  it("主行确实没有检查号时回退报告 id (不伪造)", () => {
    const dto = toReportDto(reportRow({ reportId: "RPT-4" }));
    expect(dto.examId).toBe("RPT-4");
    expect(dto.reportId).toBe("RPT-4");
  });
});

describe("toExamDto 三种行形状字段归一", () => {
  it("unified-exams 形状: gender/age/examItemName", () => {
    const dto = toExamDto(
      reportRow({
        id: "RAD-EX-100",
        examItem: undefined,
        examItemName: "颅脑MR平扫",
        patientGender: undefined,
        patientAge: undefined,
        reportDoctorId: undefined,
        gender: "女",
        age: 42,
        radiologistId: "D042",
      }) as unknown as ExamReportRecord,
    );
    expect(dto.gender).toBe("女");
    expect(dto.age).toBe(42);
    expect(dto.examItem).toBe("颅脑MR平扫");
    expect(dto.examItemName).toBe("颅脑MR平扫");
    expect(dto.doctorId).toBe("D042");
  });

  it("EXAM_REPORT_PRE 形状: patientGender/patientAge/examItem 保持", () => {
    const dto = toExamDto(
      reportRow({
        reportId: "RPT-100",
        patientGender: "男",
        patientAge: 50,
        examItem: "胸部CT增强",
      }),
    );
    expect(dto.gender).toBe("男");
    expect(dto.age).toBe(50);
    expect(dto.examItem).toBe("胸部CT增强");
  });
});

describe("书写页数据链路: 报告 examId → 检查信息", () => {
  const server = setupServer(...reportHandlers, ...examListHandlers);
  beforeAll(async () => {
    await initStore();
    server.listen({ onUnhandledRequest: "error" });
    // 检查行 (unified 形状: gender/age) + 报告主行 (显式 examId 关联)
    create(
      "exams" as MockCollection,
      {
        id: "EX-LINK-1",
        patientId: "PAT-LINK-1",
        patientName: "检查信息患者",
        gender: "女",
        age: 42,
        modality: "CT",
        bodyPart: "胸部",
        examItemName: "胸部CT平扫",
        status: "已完成",
      } as { id: string },
    );
    create(
      "exams" as MockCollection,
      {
        id: "RPT-LINK-1",
        reportId: "RPT-LINK-1",
        examId: "EX-LINK-1",
        patientId: "PAT-LINK-1",
        patientName: "检查信息患者",
        modality: "CT",
        bodyPart: "胸部",
        status: "draft",
        findings: "双肺纹理清晰",
        impression: "未见明显异常",
      } as { id: string },
    );
  });
  afterAll(() => server.close());

  it("GET /reports/:id 返回真实 examId, 且 GET /exams/:examId 能取到性别/年龄", async () => {
    const report = await getJson("/reports/RPT-LINK-1");
    expect(report.status).toBe(200);
    expect(report.body.data.reportId).toBe("RPT-LINK-1");
    expect(report.body.data.examId).toBe("EX-LINK-1");

    const exam = await getJson(`/exams/${report.body.data.examId}`);
    expect(exam.status).toBe(200);
    expect(exam.body.data.gender).toBe("女");
    expect(exam.body.data.age).toBe(42);
    expect(exam.body.data.examItem).toBe("胸部CT平扫");
  });

  it("关联检查行不存在时, /exams/:examId 仍能命中引用它的报告行 (不丢患者信息)", async () => {
    create(
      "exams" as MockCollection,
      {
        id: "RPT-ALIAS-1",
        reportId: "RPT-ALIAS-1",
        examId: "EX-NO-ROW-1",
        patientId: "PAT-ALIAS-1",
        patientName: "别名患者",
        patientGender: "男",
        patientAge: 35,
        modality: "MR",
        bodyPart: "颅脑",
        status: "draft",
      } as { id: string },
    );

    const exam = await getJson("/exams/EX-NO-ROW-1");
    expect(exam.status).toBe(200);
    expect(exam.body.data.gender).toBe("男");
    expect(exam.body.data.age).toBe(35);
    expect(exam.body.data.id).toBe("RPT-ALIAS-1");
  });

  it("GET /exams/:id 未知 id 仍返回 404", async () => {
    const miss = await getJson("/exams/EX-TRULY-MISSING");
    expect(miss.status).toBe(404);
  });
});
