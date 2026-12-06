import { Test } from "@nestjs/testing";
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";
import { ExportApprovalService } from "../src/modules/export-approval/export-approval.service";
import { PrismaService } from "../src/prisma/prisma.service";

describe("ExportApprovalService", () => {
  let svc: ExportApprovalService;
  let prisma: any;

  const mockItem = {
    id: "ea1",
    tenantId: "default",
    requesterId: "u1",
    approverId: "admin",
    resource: "REPORT",
    resourceId: "r1",
    reason: "科研用途",
    status: "PENDING",
    createdAt: new Date(),
  };

  const mockPrisma = {
    exportApproval: {
      create: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      count: jest.fn(),
      update: jest.fn(),
    },
    report: {
      findFirst: jest.fn(),
      groupBy: jest.fn(),
    },
    patient: { findFirst: jest.fn() },
    auditLog: { create: jest.fn() },
  };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      providers: [
        ExportApprovalService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();
    svc = module.get(ExportApprovalService);
    prisma = module.get(PrismaService);
  });

  beforeEach(() => jest.clearAllMocks());

  describe("request", () => {
    it("creates approval request", async () => {
      mockPrisma.exportApproval.create.mockResolvedValue(mockItem);
      const result = await svc.request({
        requesterId: "u1",
        resource: "report",
        reason: "科研",
      });
      expect(result.id).toBe("ea1");
    });
  });

  describe("approve", () => {
    it("approves pending request", async () => {
      mockPrisma.exportApproval.findFirst.mockResolvedValue(mockItem);
      mockPrisma.exportApproval.update.mockResolvedValue({
        ...mockItem,
        status: "APPROVED",
      });
      const result = await svc.approve("ea1", "admin");
      expect(result.status).toBe("APPROVED");
    });

    it("throws on missing request", async () => {
      mockPrisma.exportApproval.findFirst.mockResolvedValue(null);
      await expect(svc.approve("x", "admin")).rejects.toThrow(
        NotFoundException,
      );
    });

    it("throws on already processed request", async () => {
      mockPrisma.exportApproval.findFirst.mockResolvedValue({
        ...mockItem,
        status: "APPROVED",
      });
      await expect(svc.approve("ea1", "admin")).rejects.toThrow(
        BadRequestException,
      );
    });
  });

  describe("reject", () => {
    it("rejects pending request", async () => {
      mockPrisma.exportApproval.findFirst.mockResolvedValue(mockItem);
      mockPrisma.exportApproval.update.mockResolvedValue({
        ...mockItem,
        status: "REJECTED",
      });
      const result = await svc.reject("ea1", "admin", "理由不充分");
      expect(result.status).toBe("REJECTED");
    });
  });

  describe("list", () => {
    it("returns items", async () => {
      mockPrisma.exportApproval.findMany.mockResolvedValue([mockItem]);
      mockPrisma.exportApproval.count.mockResolvedValue(1);
      const result = await svc.list({ page: 1, pageSize: 20 });
      expect(result.items).toHaveLength(1);
    });
  });

  describe("download", () => {
    it("rejects unapproved requests", async () => {
      mockPrisma.exportApproval.findFirst.mockResolvedValue(mockItem);
      await expect(
        svc.download("ea1", { userId: "u1", role: "DOCTOR" }, "csv"),
      ).rejects.toThrow(ForbiddenException);
    });

    it("rejects cross-tenant/missing requests", async () => {
      mockPrisma.exportApproval.findFirst.mockResolvedValue(null);
      await expect(
        svc.download("ea1", { userId: "u1", role: "ADMIN" }, "csv"),
      ).rejects.toThrow(NotFoundException);
    });

    it("generates CSV from the report table and writes audit", async () => {
      mockPrisma.exportApproval.findFirst.mockResolvedValue({
        ...mockItem,
        status: "APPROVED",
      });
      mockPrisma.report.findFirst.mockResolvedValue({
        id: "r1",
        patientId: "p1",
        examId: "e1",
        state: "SIGNED",
        findings: "双肺纹理清晰",
        diagnosis: "正常",
        impression: "",
        conclusion: "",
        recommendations: "",
        qualityScore: 95,
        signedAt: new Date("2026-01-01T00:00:00Z"),
        publishedAt: null,
        createdAt: new Date("2026-01-01T00:00:00Z"),
        patient: { name: "张三", idCard: null },
        exam: { modality: "CT", bodyPart: "胸部", state: "COMPLETED" },
      });
      mockPrisma.auditLog.create.mockResolvedValue({ id: "log1" });
      const file = await svc.download(
        "ea1",
        { userId: "u1", role: "DOCTOR" },
        "csv",
      );
      expect(file.format).toBe("csv");
      expect(file.content).toContain("张三");
      expect(file.content).toContain("双肺纹理清晰");
      expect(mockPrisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: "EXPORT_DOWNLOAD",
            resource: "export-approval",
            resourceId: "ea1",
          }),
        }),
      );
    });

    it("generates NDJSON when requested", async () => {
      mockPrisma.exportApproval.findFirst.mockResolvedValue({
        ...mockItem,
        status: "APPROVED",
      });
      mockPrisma.report.findFirst.mockResolvedValue({
        id: "r1",
        patientId: "p1",
        examId: null,
        state: "SIGNED",
        findings: "f",
        diagnosis: "",
        impression: "",
        conclusion: "",
        recommendations: "",
        qualityScore: null,
        signedAt: null,
        publishedAt: null,
        createdAt: new Date("2026-01-01T00:00:00Z"),
        patient: { name: "张三", idCard: null },
        exam: null,
      });
      mockPrisma.auditLog.create.mockResolvedValue({ id: "log2" });
      const file = await svc.download(
        "ea1",
        { userId: "admin", role: "ADMIN" },
        "ndjson",
      );
      expect(file.format).toBe("ndjson");
      expect(file.content.split("\n")).toHaveLength(1);
      expect(JSON.parse(file.content).patientName).toBe("张三");
    });
  });
});
