import { CriticalsService } from "./criticals.service";
import type { NotificationsGateway } from "../notifications/notifications.gateway";
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from "@nestjs/common";

const makeSystemConfig = () =>
  ({
    getNumber: jest.fn().mockResolvedValue(20),
    getString: jest.fn().mockResolvedValue(undefined),
  }) as never;

const makePrisma = (overrides: Record<string, unknown> = {}) => {
  const prisma: Record<string, unknown> = {
    criticalValue: {
      findUnique: jest.fn().mockRejectedValue(new Error("no db")),
      findFirst: jest.fn().mockRejectedValue(new Error("no db")),
      findMany: jest.fn().mockRejectedValue(new Error("no db")),
      count: jest.fn().mockRejectedValue(new Error("no db")),
      groupBy: jest.fn().mockRejectedValue(new Error("no db")),
      create: jest.fn().mockRejectedValue(new Error("no db")),
      update: jest.fn().mockRejectedValue(new Error("no db")),
      delete: jest.fn().mockRejectedValue(new Error("no db")),
    },
    criticalValueNotification: {
      findMany: jest.fn().mockRejectedValue(new Error("no db")),
      count: jest.fn().mockRejectedValue(new Error("no db")),
      groupBy: jest.fn().mockRejectedValue(new Error("no db")),
      createMany: jest.fn().mockRejectedValue(new Error("no db")),
    },
    exam: {
      findMany: jest.fn().mockRejectedValue(new Error("no db")),
      findFirst: jest.fn().mockRejectedValue(new Error("no db")),
      findUnique: jest.fn().mockRejectedValue(new Error("no db")),
    },
    patient: { findMany: jest.fn().mockRejectedValue(new Error("no db")) },
    systemConfig: {
      findUnique: jest.fn().mockRejectedValue(new Error("no db")),
    },
    auditLog: {
      create: jest.fn().mockRejectedValue(new Error("no db")),
    },
    ...overrides,
  };
  return prisma as never;
};

describe("CriticalsService", () => {
  describe("create", () => {
    it("writes patientId carried from linked exam", async () => {
      const create = jest
        .fn()
        .mockResolvedValue({ id: "cv-new", patientId: "P1" });
      const prisma = makePrisma({
        exam: {
          findFirst: jest
            .fn()
            .mockResolvedValue({ id: "EX-1", patientId: "P1" }),
        },
        criticalValue: { create },
      });
      const service = new CriticalsService(prisma, makeSystemConfig());
      const res = await service.create({
        examId: "EX-1",
        description: "低钠血症",
        severity: "HIGH",
        method: "SYSTEM",
      });
      expect(res.patientId).toBe("P1");
      expect(create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            examId: "EX-1",
            patientId: "P1",
            state: "FOUND",
          }),
        }),
      );
    });

    it("keeps patientId undefined when no examId provided", async () => {
      const create = jest.fn().mockResolvedValue({ id: "cv-new" });
      const findFirst = jest.fn().mockRejectedValue(new Error("no db"));
      const prisma = makePrisma({
        exam: {
          findMany: jest.fn().mockRejectedValue(new Error("no db")),
          findFirst,
        },
        criticalValue: { create },
      });
      const service = new CriticalsService(prisma, makeSystemConfig());
      await service.create({
        description: "孤立危急值",
        severity: "LOW",
        method: "SYSTEM",
      });
      expect(create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            examId: undefined,
            patientId: undefined,
          }),
        }),
      );
      expect(findFirst).not.toHaveBeenCalled();
    });

    it("throws 400 when linked exam does not exist", async () => {
      const prisma = makePrisma({
        exam: { findFirst: jest.fn().mockResolvedValue(null) },
        criticalValue: { create: jest.fn() },
      });
      const service = new CriticalsService(prisma, makeSystemConfig());
      await expect(
        service.create({
          examId: "nope",
          description: "x",
          severity: "HIGH",
          method: "SYSTEM",
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe("update / CLOSED_LOOP 终态", () => {
    it("writes closedAt/closedBy when state becomes CLOSED_LOOP", async () => {
      const update = jest
        .fn()
        .mockResolvedValue({ id: "cv-1", state: "CLOSED_LOOP" });
      const prisma = makePrisma({
        criticalValue: {
          findFirst: jest.fn().mockResolvedValue({
            id: "cv-1",
            description: "x",
            severity: "HIGH",
            state: "RESOLVED",
          }),
          update,
        },
      });
      const service = new CriticalsService(prisma, makeSystemConfig());
      const res = await service.update("cv-1", {
        state: "CLOSED_LOOP",
        closedBy: "医务处",
      });
      expect(res.state).toBe("CLOSED_LOOP");
      const data = update.mock.calls[0][0].data;
      expect(data.state).toBe("CLOSED_LOOP");
      expect(data.closedBy).toBe("医务处");
      expect(data.closedAt).toBeInstanceOf(Date);
      expect(data.resolvedAt).toBeInstanceOf(Date);
      expect(data.resolvedBy).toBe("医务处");
    });

    it("does not write closedAt unless state is CLOSED_LOOP", async () => {
      const update = jest.fn().mockResolvedValue({});
      const prisma = makePrisma({
        criticalValue: {
          findFirst: jest.fn().mockResolvedValue({
            id: "cv-1",
            description: "x",
            severity: "HIGH",
            state: "RESOLVING",
          }),
          update,
        },
      });
      const service = new CriticalsService(prisma, makeSystemConfig());
      await service.update("cv-1", { state: "RESOLVED", resolvedBy: "放射科" });
      const data = update.mock.calls[0][0].data;
      expect(data.closedAt).toBeUndefined();
      expect(data.closedBy).toBeUndefined();
      expect(data.resolvedAt).toBeInstanceOf(Date);
    });

    it("throws 404 when critical value does not exist", async () => {
      const prisma = makePrisma({
        criticalValue: {
          findFirst: jest.fn().mockResolvedValue(null),
          update: jest.fn(),
        },
      });
      const service = new CriticalsService(prisma, makeSystemConfig());
      await expect(
        service.update("nope", { state: "CLOSED_LOOP" }),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    // [v3.0.6.11-104 Wave 1B] 状态机门禁: 非法流转 400 / 合法流转 200
    it("合法流转: FOUND → NOTIFIED 通过", async () => {
      const update = jest
        .fn()
        .mockResolvedValue({ id: "cv-1", state: "NOTIFIED" });
      const prisma = makePrisma({
        criticalValue: {
          findFirst: jest.fn().mockResolvedValue({
            id: "cv-1",
            description: "x",
            severity: "HIGH",
            state: "FOUND",
          }),
          update,
        },
      });
      const service = new CriticalsService(prisma, makeSystemConfig());
      const res = await service.update("cv-1", { state: "NOTIFIED" });
      expect(res.state).toBe("NOTIFIED");
      expect(update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ state: "NOTIFIED" }),
        }),
      );
    });

    it("非法跳转: FOUND → RESOLVED 抛 400 INVALID_TRANSITION", async () => {
      const prisma = makePrisma({
        criticalValue: {
          findFirst: jest.fn().mockResolvedValue({
            id: "cv-1",
            description: "x",
            severity: "HIGH",
            state: "FOUND",
          }),
          update: jest.fn(),
        },
      });
      const service = new CriticalsService(prisma, makeSystemConfig());
      await expect(
        service.update("cv-1", { state: "RESOLVED" }),
      ).rejects.toBeInstanceOf(BadRequestException);
      await expect(
        service.update("cv-1", { state: "RESOLVED" }),
      ).rejects.toThrow("INVALID_TRANSITION");
    });

    it("终态不可变: CLOSED_LOOP → RESOLVED 抛 400", async () => {
      const prisma = makePrisma({
        criticalValue: {
          findFirst: jest.fn().mockResolvedValue({
            id: "cv-1",
            description: "x",
            severity: "HIGH",
            state: "CLOSED_LOOP",
          }),
          update: jest.fn(),
        },
      });
      const service = new CriticalsService(prisma, makeSystemConfig());
      await expect(
        service.update("cv-1", { state: "RESOLVED" }),
      ).rejects.toThrow("INVALID_TRANSITION");
    });

    it("同态幂等放行: FOUND → FOUND 不报错", async () => {
      const update = jest
        .fn()
        .mockResolvedValue({ id: "cv-1", state: "FOUND" });
      const prisma = makePrisma({
        criticalValue: {
          findFirst: jest.fn().mockResolvedValue({
            id: "cv-1",
            description: "x",
            severity: "HIGH",
            state: "FOUND",
          }),
          update,
        },
      });
      const service = new CriticalsService(prisma, makeSystemConfig());
      await service.update("cv-1", { state: "FOUND" });
      expect(update).toHaveBeenCalled();
    });
  });

  describe("getStats", () => {
    it("aggregates CriticalValue states into dashboard shape", async () => {
      const prisma = makePrisma({
        criticalValue: {
          groupBy: jest.fn().mockResolvedValue([
            { state: "FOUND", _count: { _all: 3 } },
            { state: "NOTIFIED", _count: { _all: 2 } },
            { state: "ACKNOWLEDGED", _count: { _all: 1 } },
            { state: "RECEIPTED", _count: { _all: 1 } },
            { state: "RESOLVED", _count: { _all: 4 } },
            { state: "CLOSED_LOOP", _count: { _all: 2 } },
            { state: "ESCALATED", _count: { _all: 1 } },
          ]),
          count: jest.fn().mockResolvedValueOnce(14).mockResolvedValueOnce(5),
        },
      });
      const service = new CriticalsService(prisma, makeSystemConfig());
      const stats = await service.getStats();
      expect(stats).toEqual({
        pending: 3,
        notified: 2,
        acknowledged: 1,
        receipted: 1,
        resolved: 6,
        escalated: 1,
        total: 14,
        todayCount: 5,
      });
    });

    it("returns zeros when no records exist", async () => {
      const prisma = makePrisma({
        criticalValue: {
          groupBy: jest.fn().mockResolvedValue([]),
          count: jest.fn().mockResolvedValueOnce(0).mockResolvedValueOnce(0),
        },
      });
      const service = new CriticalsService(prisma, makeSystemConfig());
      const stats = await service.getStats();
      expect(stats.total).toBe(0);
      expect(stats.pending).toBe(0);
      expect(stats.resolved).toBe(0);
    });
  });

  describe("notify", () => {
    const originalFetch = global.fetch;
    const envKeys = [
      "SMS_GATEWAY_URL",
      "SMS_GATEWAY_TOKEN",
      "VOICE_GATEWAY_URL",
      "VOICE_GATEWAY_TOKEN",
      "WECHAT_GATEWAY_URL",
      "APP_GATEWAY_URL",
      "SYSTEM_GATEWAY_URL",
    ];
    const savedEnv: Record<string, string | undefined> = {};

    beforeEach(() => {
      for (const key of envKeys) {
        savedEnv[key] = process.env[key];
        delete process.env[key];
      }
    });

    afterEach(() => {
      global.fetch = originalFetch;
      for (const key of envKeys) {
        if (savedEnv[key] === undefined) delete process.env[key];
        else process.env[key] = savedEnv[key];
      }
    });

    it("persists FAILED with NO_GATEWAY_CONFIGURED when no external gateway is configured", async () => {
      const createMany = jest.fn().mockResolvedValue({ count: 2 });
      const update = jest.fn().mockResolvedValue({});
      const auditCreate = jest.fn().mockResolvedValue({});
      const prisma = makePrisma({
        criticalValue: {
          findFirst: jest.fn().mockResolvedValue({
            id: "cv-1",
            state: "FOUND",
            description: "主动脉夹层",
            severity: "CRITICAL",
          }),
          update,
        },
        criticalValueNotification: { createMany },
        auditLog: { create: auditCreate },
      });
      const service = new CriticalsService(prisma, makeSystemConfig());
      const res = await service.notify({
        criticalId: "cv-1",
        channels: ["PHONE", "SMS"],
        recipientPhone: "13800000001",
      });

      expect(res.count).toBe(2);
      expect(res.status).toBe("NOTIFIED");
      const data = createMany.mock.calls[0][0].data as any[];
      expect(data).toHaveLength(2);
      expect(data[0]).toMatchObject({
        criticalId: "cv-1",
        finding: "主动脉夹层",
        category: "LIFE_THREATENING",
        patientName: "未知患者",
        channel: "PHONE",
        status: "FAILED",
      });
      expect(data[1].status).toBe("FAILED");
      const auditDetails = auditCreate.mock.calls.map(
        (call) => (call[0] as any).data.detail,
      );
      expect(auditDetails).toEqual([
        expect.objectContaining({
          status: "FAILED",
          failureReason: "NO_GATEWAY_CONFIGURED",
        }),
        expect.objectContaining({
          status: "FAILED",
          failureReason: "NO_GATEWAY_CONFIGURED",
        }),
      ]);
      expect(update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ state: "NOTIFIED" }),
        }),
      );
    });

    it("uses frontend-supplied fields when provided and records WECHAT as FAILED without gateway", async () => {
      const createMany = jest.fn().mockResolvedValue({ count: 1 });
      const prisma = makePrisma({
        criticalValue: {
          findFirst: jest.fn().mockResolvedValue({
            id: "cv-2",
            state: "FOUND",
            description: "x",
            severity: "HIGH",
          }),
          update: jest.fn().mockResolvedValue({}),
        },
        criticalValueNotification: { createMany },
      });
      const service = new CriticalsService(prisma, makeSystemConfig());
      await service.notify({
        criticalId: "cv-2",
        patientName: "张明远",
        patientId: "P1",
        category: "URGENT",
        finding: "颅内出血",
        channels: ["WECHAT"],
        recipientName: "王医生",
        recipientDept: "神经外科",
        recipientPhone: "13800000000",
      });
      const data = createMany.mock.calls[0][0].data as any[];
      expect(data[0]).toMatchObject({
        patientName: "张明远",
        patientId: "P1",
        category: "URGENT",
        finding: "颅内出血",
        recipientName: "王医生",
        recipientDept: "神经外科",
        recipientPhone: "13800000000",
        status: "FAILED",
      });
    });

    it("marks delivery FAILED when channel is explicitly disabled in config", async () => {
      const createMany = jest.fn().mockResolvedValue({ count: 1 });
      const auditCreate = jest.fn().mockResolvedValue({});
      const prisma = makePrisma({
        criticalValue: {
          findFirst: jest.fn().mockResolvedValue({
            id: "cv-3",
            state: "FOUND",
            description: "x",
            severity: "HIGH",
          }),
          update: jest.fn().mockResolvedValue({}),
        },
        criticalValueNotification: { createMany },
        systemConfig: {
          findUnique: jest.fn().mockResolvedValue({
            key: "critical_channel_PHONE",
            value: { enabled: false },
          }),
        },
        auditLog: { create: auditCreate },
      });
      const service = new CriticalsService(prisma, makeSystemConfig());
      await service.notify({
        criticalId: "cv-3",
        channels: ["PHONE"],
        recipientPhone: "13800000001",
      });
      const data = createMany.mock.calls[0][0].data as any[];
      expect(data[0].status).toBe("FAILED");
      expect((auditCreate.mock.calls[0][0] as any).data.detail).toMatchObject({
        status: "FAILED",
        failureReason: "CHANNEL_DISABLED",
      });
    });

    it("marks delivery FAILED with the HTTP status when the gateway returns 500", async () => {
      process.env.SMS_GATEWAY_URL = "https://sms.gateway.test/send";
      const fetchMock = jest.fn().mockResolvedValue({
        ok: false,
        status: 500,
        text: async () => "gateway exploded",
      });
      global.fetch = fetchMock as unknown as typeof fetch;
      const createMany = jest.fn().mockResolvedValue({ count: 1 });
      const auditCreate = jest.fn().mockResolvedValue({});
      const prisma = makePrisma({
        criticalValue: {
          findFirst: jest.fn().mockResolvedValue({
            id: "cv-4",
            state: "FOUND",
            description: "x",
            severity: "HIGH",
          }),
          update: jest.fn().mockResolvedValue({}),
        },
        criticalValueNotification: { createMany },
        auditLog: { create: auditCreate },
      });
      const service = new CriticalsService(prisma, makeSystemConfig());
      await service.notify({
        criticalId: "cv-4",
        channels: ["SMS"],
        recipientPhone: "13800000002",
      });
      const data = createMany.mock.calls[0][0].data as any[];
      expect(data[0].status).toBe("FAILED");
      expect((auditCreate.mock.calls[0][0] as any).data.detail).toMatchObject({
        status: "FAILED",
        failureReason: "GATEWAY_HTTP_500",
      });
      expect(fetchMock).toHaveBeenCalledWith(
        "https://sms.gateway.test/send",
        expect.objectContaining({ method: "POST" }),
      );
    });

    it("marks delivery SENT and persists the real messageId on gateway 200", async () => {
      process.env.SMS_GATEWAY_URL = "https://sms.gateway.test/send";
      process.env.SMS_GATEWAY_TOKEN = "secret-token";
      const fetchMock = jest.fn().mockResolvedValue({
        ok: true,
        status: 200,
        text: async () => JSON.stringify({ messageId: "MSG-REAL-1" }),
      });
      global.fetch = fetchMock as unknown as typeof fetch;
      const createMany = jest.fn().mockResolvedValue({ count: 1 });
      const auditCreate = jest.fn().mockResolvedValue({});
      const prisma = makePrisma({
        criticalValue: {
          findFirst: jest.fn().mockResolvedValue({
            id: "cv-5",
            state: "FOUND",
            description: "x",
            severity: "HIGH",
          }),
          update: jest.fn().mockResolvedValue({}),
        },
        criticalValueNotification: { createMany },
        auditLog: { create: auditCreate },
      });
      const service = new CriticalsService(prisma, makeSystemConfig());
      await service.notify({
        criticalId: "cv-5",
        channels: ["SMS"],
        recipientPhone: "13800000003",
      });
      const data = createMany.mock.calls[0][0].data as any[];
      expect(data[0].status).toBe("SENT");
      expect(auditCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            success: true,
            detail: expect.objectContaining({
              status: "SENT",
              messageId: "MSG-REAL-1",
              failureReason: null,
            }),
          }),
        }),
      );
      const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect((init.headers as Record<string, string>).Authorization).toBe(
        "Bearer secret-token",
      );
    });

    it("records in-app WebSocket delivery as SENT (IN_APP)", async () => {
      const push = jest.fn();
      const gateway = {
        push,
        emitWorklistRefresh: jest.fn(),
      } as unknown as NotificationsGateway;
      const createMany = jest.fn().mockResolvedValue({ count: 1 });
      const prisma = makePrisma({
        criticalValue: {
          findFirst: jest.fn().mockResolvedValue({
            id: "cv-6",
            state: "FOUND",
            description: "x",
            severity: "HIGH",
          }),
          update: jest.fn().mockResolvedValue({}),
        },
        criticalValueNotification: { createMany },
      });
      const service = new CriticalsService(prisma, makeSystemConfig(), gateway);
      await service.notify({
        criticalId: "cv-6",
        channels: ["APP"],
      });
      const data = createMany.mock.calls[0][0].data as any[];
      expect(data[0].status).toBe("SENT");
      expect(push).toHaveBeenCalledWith(
        "*",
        expect.objectContaining({
          notification: expect.objectContaining({ channel: "IN_APP" }),
        }),
      );
    });

    it("throws 404 when critical value does not exist", async () => {
      const prisma = makePrisma({
        criticalValue: {
          findFirst: jest.fn().mockResolvedValue(null),
          update: jest.fn(),
        },
      });
      const service = new CriticalsService(prisma, makeSystemConfig());
      await expect(
        service.notify({ criticalId: "nope", channels: ["SMS"] }),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe("getValue5StepList", () => {
    it("aggregates 5-step records from critical values, notifications, exam and patient", async () => {
      const prisma = makePrisma({
        criticalValue: {
          findMany: jest.fn().mockResolvedValue([
            {
              id: "cv-1",
              description: "颅内出血",
              severity: "CRITICAL",
              state: "ACKNOWLEDGED",
              examId: "EX-1",
              createdAt: new Date("2026-08-01T08:00:00Z"),
              voiceCalledAt: new Date("2026-08-01T08:05:00Z"),
              voiceCalledBy: "值班医生",
              ackedAt: new Date("2026-08-01T08:10:00Z"),
              ackedBy: "王医生",
              confirmedAt: null,
              confirmedBy: null,
              confirmedComment: null,
              resolvedAt: null,
              resolvedBy: null,
            },
            {
              id: "cv-2",
              description: "急性心肌梗死",
              severity: "URGENT",
              state: "RESOLVED",
              examId: null,
              createdAt: new Date("2026-08-02T08:00:00Z"),
              voiceCalledAt: null,
              voiceCalledBy: null,
              ackedAt: null,
              ackedBy: null,
              confirmedAt: new Date("2026-08-02T08:20:00Z"),
              confirmedBy: "心内科陈医生",
              confirmedComment: "已收治",
              resolvedAt: new Date("2026-08-02T09:00:00Z"),
              resolvedBy: "医务处",
            },
          ]),
        },
        criticalValueNotification: {
          findMany: jest.fn().mockResolvedValue([
            {
              criticalId: "cv-1",
              channel: "PHONE",
              status: "SUCCESS",
              triggeredAt: new Date("2026-08-01T08:05:00Z"),
              recipientPhone: "13800000001",
            },
          ]),
        },
        exam: {
          findMany: jest
            .fn()
            .mockResolvedValue([{ id: "EX-1", patientId: "P1" }]),
        },
        patient: {
          findMany: jest.fn().mockResolvedValue([{ id: "P1", name: "张明远" }]),
        },
      });
      const service = new CriticalsService(prisma, makeSystemConfig());
      const { items, total } = await service.getValue5StepList();

      expect(total).toBe(2);
      expect(items[0]).toMatchObject({
        id: "cv-1",
        patientName: "张明远",
        finding: "颅内出血",
        severity: "危及生命",
        currentStep: 3,
      });
      expect(items[0].steps.discovered.done).toBe(true);
      expect(items[0].steps.voiceCall.done).toBe(true);
      expect(items[0].steps.voiceCall.phone).toBe("13800000001");
      expect(items[0].steps.acknowledged.done).toBe(true);
      expect(items[0].steps.receipted.done).toBe(false);
      expect(items[1].currentStep).toBe(5);
      expect(items[1].steps.closed.done).toBe(true);
      expect(items[1].steps.closed.time).toBeDefined();
    });
  });

  describe("getMissedStats / getNotificationStats", () => {
    it("getMissedStats returns frontend-aligned shape", async () => {
      const prisma = makePrisma({
        criticalValue: {
          count: jest.fn().mockResolvedValueOnce(2).mockResolvedValueOnce(30),
        },
      });
      const service = new CriticalsService(prisma, makeSystemConfig());
      const stats = await service.getMissedStats();
      expect(stats).toEqual({
        missed: 2,
        total: 30,
        totalExams: 30,
        missedCount: 2,
        missedRate: "6.7%",
        topMissedReasons: [],
      });
    });

    it("getNotificationStats computes real 10-min completion from timestamps", async () => {
      const base = new Date("2026-08-01T08:00:00Z");
      const rows = [
        {
          id: "1",
          state: "NOTIFIED",
          createdAt: base,
          notifiedAt: new Date(base.getTime() + 8 * 60000),
          voiceCalledAt: null,
          ackedAt: null,
        },
        {
          id: "2",
          state: "NOTIFIED",
          createdAt: base,
          notifiedAt: new Date(base.getTime() + 12 * 60000),
          voiceCalledAt: null,
          ackedAt: null,
        },
        {
          id: "3",
          state: "FOUND",
          createdAt: base,
          notifiedAt: null,
          voiceCalledAt: null,
          ackedAt: null,
        },
        {
          id: "4",
          state: "VOICE_CALLED",
          createdAt: base,
          notifiedAt: null,
          voiceCalledAt: new Date(base.getTime() + 3 * 60000),
          ackedAt: null,
        },
      ];
      const prisma = makePrisma({
        criticalValue: { findMany: jest.fn().mockResolvedValue(rows) },
        criticalValueNotification: {
          groupBy: jest
            .fn()
            .mockResolvedValue([{ status: "SUCCESS", _count: { id: 3 } }]),
        },
      });
      const service = new CriticalsService(prisma, makeSystemConfig());
      const stats = await service.getNotificationStats();
      expect(stats.total).toBe(4);
      expect(stats.totalCount).toBe(4);
      expect(stats.notifiedCount).toBe(3);
      // 8min 与 3min 计入, 12min 不计
      expect(stats.completedWithin10Min).toBe(2);
      expect(stats.completionRate).toBe(50);
      // (8 + 12 + 3) / 3 = 7.666 → 7.7
      expect(stats.avgNotificationTime).toBe(7.7);
    });

    it("getNotificationStats returns null avg when nothing was notified", async () => {
      const prisma = makePrisma({
        criticalValue: {
          findMany: jest.fn().mockResolvedValue([
            {
              id: "1",
              state: "FOUND",
              createdAt: new Date(),
              notifiedAt: null,
              voiceCalledAt: null,
              ackedAt: null,
            },
          ]),
        },
        criticalValueNotification: {
          groupBy: jest.fn().mockResolvedValue([]),
        },
      });
      const service = new CriticalsService(prisma, makeSystemConfig());
      const stats = await service.getNotificationStats();
      expect(stats.completedWithin10Min).toBe(0);
      expect(stats.avgNotificationTime).toBeNull();
    });
  });

  // [v3.0.6.11-79] 消费者: default_page_size admin config 决定未传 take 时的分页大小
  describe("list (default_page_size 消费者)", () => {
    it("uses admin config default_page_size when take is not provided", async () => {
      const findMany = jest.fn().mockResolvedValue([]);
      const count = jest.fn().mockResolvedValue(0);
      const prisma = makePrisma({
        criticalValue: { findMany, count },
      });
      const cfg = () =>
        ({
          getNumber: jest.fn().mockResolvedValue(40),
          getString: jest.fn().mockResolvedValue(undefined),
        }) as never;
      const service = new CriticalsService(prisma, cfg());

      await service.list({});

      expect(findMany).toHaveBeenCalledWith(
        expect.objectContaining({ take: 40 }),
      );
    });

    it("honors explicit take param", async () => {
      const findMany = jest.fn().mockResolvedValue([]);
      const count = jest.fn().mockResolvedValue(0);
      const prisma = makePrisma({
        criticalValue: { findMany, count },
      });
      const service = new CriticalsService(prisma, makeSystemConfig());

      await service.list({ take: 5 });

      expect(findMany).toHaveBeenCalledWith(
        expect.objectContaining({ take: 5 }),
      );
    });
  });

  // [v3.0.6.11-107] 删除语义: 仅 FOUND 误录可删, 已进入流程记录保留审计
  describe("delete (审计保留)", () => {
    it("deletes FOUND record", async () => {
      const del = jest.fn().mockResolvedValue({});
      const prisma = makePrisma({
        criticalValue: {
          findFirst: jest
            .fn()
            .mockResolvedValue({ id: "cv-1", state: "FOUND" }),
          delete: del,
        },
      });
      const service = new CriticalsService(prisma, makeSystemConfig());
      await expect(service.delete("cv-1")).resolves.toEqual({ ok: true });
      expect(del).toHaveBeenCalledWith({
        where: { id: "cv-1", tenantId: expect.anything() },
      });
    });

    it("rejects deleting NOTIFIED record with 409 and keeps audit trail", async () => {
      const del = jest.fn();
      const prisma = makePrisma({
        criticalValue: {
          findFirst: jest
            .fn()
            .mockResolvedValue({ id: "cv-2", state: "NOTIFIED" }),
          delete: del,
        },
      });
      const service = new CriticalsService(prisma, makeSystemConfig());
      await expect(service.delete("cv-2")).rejects.toBeInstanceOf(
        ConflictException,
      );
      await expect(service.delete("cv-2")).rejects.toThrow(
        "请使用作废(CANCELLED)",
      );
      expect(del).not.toHaveBeenCalled();
    });
  });
});
