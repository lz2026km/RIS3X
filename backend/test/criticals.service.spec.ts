import { Test } from "@nestjs/testing";
import { BadRequestException, NotFoundException } from "@nestjs/common";
import { CriticalsService } from "../src/criticals/criticals.service";
import { PrismaService } from "../src/prisma/prisma.service";
import {
  createNoopGateway,
  NotificationsGateway,
} from "../src/notifications/notifications.gateway";
import { SystemConfigService } from "../src/system-storage/system-config.service";

const mockSystemConfig = {
  getNumber: jest.fn().mockResolvedValue(20),
  getString: jest.fn().mockResolvedValue(undefined),
  get: jest.fn(),
  invalidate: jest.fn(),
};

describe("CriticalsService", () => {
  let svc: CriticalsService;
  let prisma: any;

  const mockCritical = {
    id: "c1",
    examId: null,
    description: "危急值测试",
    severity: "HIGH",
    method: "SYSTEM",
    state: "FOUND",
    tenantId: "t1",
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const mockPrisma = {
    criticalValue: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      count: jest.fn(),
    },
    criticalValueNotification: {
      createMany: jest.fn(),
      findMany: jest.fn(),
    },
  };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      providers: [
        CriticalsService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: NotificationsGateway, useValue: createNoopGateway() },
        { provide: SystemConfigService, useValue: mockSystemConfig },
      ],
    }).compile();
    svc = module.get(CriticalsService);
    prisma = module.get(PrismaService);
  });

  beforeEach(() => jest.clearAllMocks());

  describe("list", () => {
    it("returns paginated criticals with total", async () => {
      mockPrisma.criticalValue.findMany.mockResolvedValue([mockCritical]);
      mockPrisma.criticalValue.count.mockResolvedValue(1);
      const result = await svc.list({ skip: 0, take: 20 });
      expect(result.items).toHaveLength(1);
      expect(result.total).toBe(1);
    });

    it("filters by state", async () => {
      mockPrisma.criticalValue.findMany.mockResolvedValue([]);
      mockPrisma.criticalValue.count.mockResolvedValue(0);
      await svc.list({ state: "NOTIFIED" });
      expect(mockPrisma.criticalValue.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            state: "NOTIFIED",
            tenantId: "default",
          }),
        }),
      );
    });

    it("filters by severity", async () => {
      await svc.list({ severity: "URGENT" });
      expect(mockPrisma.criticalValue.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ severity: "URGENT" }),
        }),
      );
    });

    it("filters by date range", async () => {
      await svc.list({ dateFrom: "2026-01-01", dateTo: "2026-12-31" });
      expect(mockPrisma.criticalValue.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            createdAt: expect.objectContaining({
              gte: expect.any(Date),
              lte: expect.any(Date),
            }),
          }),
        }),
      );
    });
  });

  describe("get", () => {
    it("returns critical value when found", async () => {
      mockPrisma.criticalValue.findFirst.mockResolvedValue(mockCritical);
      const result = await svc.get("c1");
      expect(result.id).toBe("c1");
      expect(mockPrisma.criticalValue.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: "c1", tenantId: "default" } }),
      );
    });

    it("throws NotFoundException when missing", async () => {
      mockPrisma.criticalValue.findFirst.mockResolvedValue(null);
      await expect(svc.get("x")).rejects.toThrow(NotFoundException);
    });
  });

  describe("create", () => {
    it("creates critical with FOUND state", async () => {
      mockPrisma.criticalValue.create.mockResolvedValue(mockCritical);
      const result = await svc.create({
        description: "危急值测试",
        severity: "HIGH",
        method: "SYSTEM",
      });
      expect(result.state).toBe("FOUND");
    });
  });

  describe("update", () => {
    it("writes server-side ackedAt/ackedBy when state becomes ACKNOWLEDGED", async () => {
      mockPrisma.criticalValue.findFirst.mockResolvedValue({
        ...mockCritical,
        state: "NOTIFIED",
      });
      mockPrisma.criticalValue.update.mockResolvedValue({
        ...mockCritical,
        description: "updated",
      });
      const result = await svc.update(
        "c1",
        {
          description: "updated",
          state: "ACKNOWLEDGED",
        },
        "d1",
      );
      expect(result.description).toBe("updated");
      expect(mockPrisma.criticalValue.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            ackedAt: expect.any(Date),
            ackedBy: "d1",
          }),
        }),
      );
    });

    it("sets resolvedAt when state becomes RESOLVED", async () => {
      mockPrisma.criticalValue.findFirst.mockResolvedValue({
        ...mockCritical,
        state: "RESOLVING",
      });
      mockPrisma.criticalValue.update.mockResolvedValue({
        ...mockCritical,
        state: "RESOLVED",
      });
      await svc.update("c1", { state: "RESOLVED", resolvedBy: "d1" });
      expect(mockPrisma.criticalValue.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ resolvedAt: expect.any(Date) }),
        }),
      );
    });

    it("throws NotFoundException when missing", async () => {
      mockPrisma.criticalValue.findFirst.mockResolvedValue(null);
      await expect(svc.update("x", { description: "x" })).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe("voiceCall", () => {
    it("updates state to VOICE_CALLED", async () => {
      mockPrisma.criticalValue.findFirst.mockResolvedValue({
        ...mockCritical,
        state: "NOTIFIED",
      });
      mockPrisma.criticalValue.update.mockResolvedValue({
        ...mockCritical,
        state: "VOICE_CALLED",
      });
      const result = await svc.voiceCall("c1", {
        calledBy: "d1",
        phoneNumber: "13800138000",
      });
      expect(result.state).toBe("VOICE_CALLED");
    });

    it("allows phone call as the first step from FOUND (5-minute rule)", async () => {
      mockPrisma.criticalValue.findFirst.mockResolvedValue(mockCritical);
      mockPrisma.criticalValue.update.mockResolvedValue({
        ...mockCritical,
        state: "VOICE_CALLED",
      });
      const result = await svc.voiceCall(
        "c1",
        { calledBy: "d1", phoneNumber: "13800138000" },
        "dr-jwt",
      );
      expect(result.state).toBe("VOICE_CALLED");
      expect(mockPrisma.criticalValue.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            state: "VOICE_CALLED",
            voiceCalledBy: "dr-jwt",
          }),
        }),
      );
    });

    it("rejects voice call on a terminal critical value", async () => {
      mockPrisma.criticalValue.findFirst.mockResolvedValue({
        ...mockCritical,
        state: "CLOSED_LOOP",
      });
      await expect(
        svc.voiceCall("c1", { calledBy: "d1", phoneNumber: "13800138000" }),
      ).rejects.toThrow(BadRequestException);
      expect(mockPrisma.criticalValue.update).not.toHaveBeenCalled();
    });

    it("throws NotFoundException when missing", async () => {
      mockPrisma.criticalValue.findFirst.mockResolvedValue(null);
      await expect(
        svc.voiceCall("x", { calledBy: "d1", phoneNumber: "13800138000" }),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe("clinicalReceipt", () => {
    it("updates state to RECEIPTED with confirmation and read-back", async () => {
      mockPrisma.criticalValue.findFirst.mockResolvedValue({
        ...mockCritical,
        state: "ACKNOWLEDGED",
      });
      mockPrisma.criticalValue.update.mockResolvedValue({
        ...mockCritical,
        state: "RECEIPTED",
      });
      const result = await svc.clinicalReceipt(
        "c1",
        {
          confirmedBy: "d1",
          comment: "已确认",
          readBackText: "危急值测试, 已复述",
        },
        "dr-jwt",
      );
      expect(result.state).toBe("RECEIPTED");
      expect(mockPrisma.criticalValue.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            readBackText: "危急值测试, 已复述",
            readBackBy: "dr-jwt",
            readBackAt: expect.any(Date),
            receivedBy: "dr-jwt",
            confirmedBy: "dr-jwt",
          }),
        }),
      );
    });

    it("rejects receipt without read-back (400 CRITICAL_READBACK_REQUIRED)", async () => {
      mockPrisma.criticalValue.findFirst.mockResolvedValue({
        ...mockCritical,
        state: "ACKNOWLEDGED",
      });
      await expect(
        svc.clinicalReceipt("c1", { confirmedBy: "d1" }),
      ).rejects.toThrow("CRITICAL_READBACK_REQUIRED");
      expect(mockPrisma.criticalValue.update).not.toHaveBeenCalled();
    });

    it("rejects read-back that does not contain the key numeric value", async () => {
      mockPrisma.criticalValue.findFirst.mockResolvedValue({
        ...mockCritical,
        state: "ACKNOWLEDGED",
        description: "血钾 7.2 mmol/L",
      });
      await expect(
        svc.clinicalReceipt("c1", {
          confirmedBy: "d1",
          readBackText: "血钾升高, 已复述",
        }),
      ).rejects.toThrow("CRITICAL_READBACK_MISMATCH");
      expect(mockPrisma.criticalValue.update).not.toHaveBeenCalled();
    });

    it("rejects receipt when the critical value is not acknowledged yet", async () => {
      mockPrisma.criticalValue.findFirst.mockResolvedValue(mockCritical);
      await expect(
        svc.clinicalReceipt("c1", { confirmedBy: "d1" }),
      ).rejects.toThrow(BadRequestException);
      expect(mockPrisma.criticalValue.update).not.toHaveBeenCalled();
    });

    it("throws NotFoundException when missing", async () => {
      mockPrisma.criticalValue.findFirst.mockResolvedValue(null);
      await expect(
        svc.clinicalReceipt("x", { confirmedBy: "d1" }),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe("delete", () => {
    it("deletes critical value", async () => {
      mockPrisma.criticalValue.findFirst.mockResolvedValue(mockCritical);
      mockPrisma.criticalValue.delete.mockResolvedValue(mockCritical);
      const result = await svc.delete("c1");
      expect(result.ok).toBe(true);
    });

    it("throws NotFoundException when missing", async () => {
      mockPrisma.criticalValue.findFirst.mockResolvedValue(null);
      await expect(svc.delete("x")).rejects.toThrow(NotFoundException);
    });
  });

  describe("notify", () => {
    it("creates notification records for each channel", async () => {
      mockPrisma.criticalValue.findFirst.mockResolvedValue(mockCritical);
      mockPrisma.criticalValue.update.mockResolvedValue(mockCritical);
      mockPrisma.criticalValueNotification.createMany.mockResolvedValue({
        count: 3,
      });
      const result = await svc.notify({
        criticalId: "c1",
        patientName: "张三",
        patientId: "p1",
        category: "LIFE_THREATENING",
        finding: "危急值",
        channels: ["SMS", "WECHAT", "PHONE"],
        recipientName: "李四",
        recipientDept: "急诊科",
        recipientPhone: "13800138000",
      });
      expect(result.count).toBe(3);
      expect(result.status).toBe("NOTIFIED");
      expect(mockPrisma.criticalValue.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ state: "NOTIFIED" }),
        }),
      );
    });
  });

  describe("escalate", () => {
    it("creates escalation records for each recipient", async () => {
      mockPrisma.criticalValueNotification.createMany.mockResolvedValue({
        count: 6,
      });
      const result = await svc.escalate({
        criticalId: "c1",
        reason: "未响应",
        newRecipients: [{ name: "王五", dept: "ICU", phone: "13900139000" }],
      });
      expect(result.count).toBe(6);
    });
  });

  describe("listHistory", () => {
    it("returns notifications for critical value", async () => {
      mockPrisma.criticalValueNotification.findMany.mockResolvedValue([
        { id: "n1" },
      ]);
      const result = await svc.listHistory("c1");
      expect(result).toHaveLength(1);
    });
  });
});
