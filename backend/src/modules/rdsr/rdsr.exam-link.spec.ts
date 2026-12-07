/**
 * [v3.0.6.22-3B] RDSR 与检查关联: examId 必为真实检查, 剂量写回 Exam.doseDlp/doseCtdivol
 */
import { RdsrService } from "./rdsr.service";

const makePrisma = (exam: unknown = null) => ({
  exam: {
    findFirst: jest.fn().mockResolvedValue(exam),
    updateMany: jest.fn().mockResolvedValue({ count: 1 }),
  },
  doseRecord: { create: jest.fn().mockResolvedValue({ id: "D1" }) },
  auditLog: { create: jest.fn().mockResolvedValue({}) },
  systemConfig: { findUnique: jest.fn().mockResolvedValue(null) },
});

const linkedExam = {
  id: "E1",
  patientId: "P1",
  patient: { name: "张三" },
};

const rdsrJson = {
  BodyPartExamined: "胸部",
  CTDIvol: 12.5,
  DLP: 320,
  StudyInstanceUID: "1.2.3.4",
};

describe("RdsrService exam linkage", () => {
  it("examId 关联真实检查并把 DLP/CTDIvol 写回 Exam", async () => {
    const prisma = makePrisma(linkedExam);
    const svc = new RdsrService(prisma as never);
    const result = await svc.parse({ examId: "E1", dicomJson: rdsrJson });
    expect(result.examId).toBe("E1");
    expect(prisma.doseRecord.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          tenantId: "default",
          examId: "E1",
          patientId: "P1",
          patientName: "张三",
        }),
      }),
    );
    expect(prisma.exam.updateMany).toHaveBeenCalledWith({
      where: { id: "E1", tenantId: "default" },
      data: { doseCtdivol: 12.5, doseDlp: 320 },
    });
  });

  it("检查不存在 → 404, 不生成剂量记录", async () => {
    const prisma = makePrisma(null);
    const svc = new RdsrService(prisma as never);
    await expect(
      svc.parse({ examId: "E-MISSING", dicomJson: rdsrJson }),
    ).rejects.toThrow("E-MISSING");
    expect(prisma.doseRecord.create).not.toHaveBeenCalled();
  });

  it("患者与检查不一致 → RDSR_PATIENT_EXAM_MISMATCH", async () => {
    const prisma = makePrisma(linkedExam);
    const svc = new RdsrService(prisma as never);
    await expect(
      svc.parse({
        examId: "E1",
        patientId: "P-OTHER",
        dicomJson: rdsrJson,
      }),
    ).rejects.toMatchObject({
      response: expect.objectContaining({
        code: "RDSR_PATIENT_EXAM_MISMATCH",
      }),
    });
    expect(prisma.doseRecord.create).not.toHaveBeenCalled();
  });

  it("未传 examId 时不关联检查, 不写 Exam 剂量列", async () => {
    const prisma = makePrisma(linkedExam);
    const svc = new RdsrService(prisma as never);
    const result = await svc.parse({ dicomJson: rdsrJson });
    expect(result.examId).toBeNull();
    expect(prisma.exam.updateMany).not.toHaveBeenCalled();
  });
});
