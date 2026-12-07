// [G005 Wave3A P16] image-ai assess / listAssessments spec
import { ImageAiService } from "./image-ai.service";

describe("ImageAiService (assess / listAssessments)", () => {
  let service: ImageAiService;

  beforeEach(() => {
    service = new ImageAiService();
  });

  it("assess returns deterministic three-dimension scores (artifact/exposure/positioning)", async () => {
    const a = await service.assess({
      studyId: "EX-5001",
      modality: "MR",
      bodyPart: "头颅",
    });
    const b = await service.assess({
      studyId: "EX-5001",
      modality: "MR",
      bodyPart: "头颅",
    });
    expect(a.overall.score).toBeGreaterThanOrEqual(55);
    expect(a.overall.score).toBeLessThanOrEqual(99);
    expect(a.artifact.score).toBe(a.artifact.score);
    expect(a.artifact.issues.length).toBeGreaterThan(0);
    expect(a.exposure.score).toBe(b.exposure.score);
    expect(a.positioning.score).toBe(b.positioning.score);
    expect(a.overall.score).toBe(b.overall.score);
    expect(a.overall.score).toBe(
      Math.round(
        a.artifact.score * 0.35 +
          a.exposure.score * 0.3 +
          a.positioning.score * 0.35,
      ),
    );
  });

  it("listAssessments returns seed records sorted by assessedAt desc", () => {
    const list = service.listAssessments();
    expect(list.length).toBeGreaterThanOrEqual(10);
    for (let i = 1; i < list.length; i++) {
      expect(
        new Date(list[i - 1]!.assessedAt).getTime(),
      ).toBeGreaterThanOrEqual(new Date(list[i]!.assessedAt).getTime());
    }
    expect(list[0]!.id).toMatch(/^assess-\d+$/);
    expect(list[0]!.artifact.score).toBeGreaterThanOrEqual(55);
  });

  it("listAssessments filters by studyId and paginates", () => {
    const list = service.listAssessments({ studyId: "EX-5001", pageSize: 2 });
    expect(list.length).toBe(1);
    expect(list[0]!.studyId).toBe("EX-5001");
    const paged = service.listAssessments({ page: 2, pageSize: 3 });
    expect(paged.length).toBeLessThanOrEqual(3);
  });

  it("new assess results append to history list", async () => {
    await service.assess({
      studyId: "NEW-STU-9",
      modality: "DR",
      bodyPart: "胸部",
    });
    const found = service.listAssessments({ studyId: "NEW-STU-9" });
    expect(found.length).toBe(1);
    expect(found[0]!.studyId).toBe("NEW-STU-9");
  });
});

// [G005 1B P0] 评分记录 ↔ 真实检查关联: DTO 必须返回 examId/accession/patientName
describe("ImageAiService (exam linkage)", () => {
  const v2Dto = {
    instanceId: "inst-1",
    modality: "CT",
    artifactScores: { motion: 4, metal: 4, ring: 4 },
    positioningScores: { setup: 4, rotation: 4, offset: 4 },
    exposure: { value: "正常" as const, score: 4 },
    overall: 4,
  };

  it("scoreV2 resolves examId/accession/patientName via dicom instance → report → exam", async () => {
    const prisma = {
      dicomInstance: {
        findFirst: jest
          .fn()
          .mockResolvedValue({ reportId: "rep-1", studyInstanceUid: "1.2.3" }),
      },
      report: {
        findUnique: jest.fn().mockResolvedValue({
          examId: "EX-1",
          exam: {
            id: "EX-1",
            accessionNumber: "ACC-1",
            patient: { name: "张三" },
          },
        }),
      },
      exam: { findFirst: jest.fn() },
    };
    const svc = new ImageAiService(prisma as never);
    const saved = await svc.scoreV2(v2Dto);
    expect(saved.examId).toBe("EX-1");
    expect(saved.accessionNumber).toBe("ACC-1");
    expect(saved.studyInstanceUid).toBe("1.2.3");
    expect(saved.patientName).toBe("张三");
  });

  it("scoreV2 resolves exam by id/accession fallback when dicom instance is absent", async () => {
    const prisma = {
      dicomInstance: { findFirst: jest.fn().mockResolvedValue(null) },
      report: { findUnique: jest.fn() },
      exam: {
        findFirst: jest.fn().mockResolvedValue({
          id: "EX-2",
          accessionNumber: "ACC-2",
          patient: { name: "李四" },
        }),
      },
    };
    const svc = new ImageAiService(prisma as never);
    const saved = await svc.scoreV2({ ...v2Dto, instanceId: "ACC-2" });
    expect(saved.examId).toBe("EX-2");
    expect(saved.accessionNumber).toBe("ACC-2");
    expect(saved.patientName).toBe("李四");
  });

  it("scoreV2 leaves examId undefined when no real exam is linked", async () => {
    const prisma = {
      dicomInstance: { findFirst: jest.fn().mockResolvedValue(null) },
      report: { findUnique: jest.fn() },
      exam: { findFirst: jest.fn().mockResolvedValue(null) },
    };
    const svc = new ImageAiService(prisma as never);
    const saved = await svc.scoreV2(v2Dto);
    expect(saved.examId).toBeUndefined();
    expect(saved.patientName).toBeUndefined();
  });

  it("listV2 enriches stored records with the real exam link", async () => {
    const prisma = {
      dicomInstance: { findFirst: jest.fn().mockResolvedValue(null) },
      report: { findUnique: jest.fn() },
      exam: { findFirst: jest.fn().mockResolvedValue(null) },
    };
    const svc = new ImageAiService(prisma as never);
    await svc.scoreV2(v2Dto);
    prisma.dicomInstance.findFirst.mockResolvedValue({
      reportId: "rep-9",
      studyInstanceUid: "9.9",
    });
    prisma.report.findUnique.mockResolvedValue({
      examId: "EX-9",
      exam: {
        id: "EX-9",
        accessionNumber: "ACC-9",
        patient: { name: "王五" },
      },
    });
    const list = await svc.listV2();
    expect(list).toHaveLength(1);
    expect(list[0]!.examId).toBe("EX-9");
    expect(list[0]!.accessionNumber).toBe("ACC-9");
    expect(list[0]!.patientName).toBe("王五");
  });
});
