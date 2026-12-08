import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";
import { WorklistService, TIMEOUT_CHECKLIST_KEYS } from "./worklist.service";
import { TimeoutVerifyBodySchema } from "./worklist.controller";

const makePrisma = (overrides: Record<string, unknown> = {}) => {
  const prisma: Record<string, unknown> = {
    exam: {
      findFirst: jest.fn().mockRejectedValue(new Error("no db")),
      findUnique: jest.fn().mockRejectedValue(new Error("no db")),
      findMany: jest.fn().mockRejectedValue(new Error("no db")),
      count: jest.fn().mockRejectedValue(new Error("no db")),
      update: jest.fn().mockRejectedValue(new Error("no db")),
      updateMany: jest.fn().mockRejectedValue(new Error("no db")),
      groupBy: jest.fn().mockRejectedValue(new Error("no db")),
    },
    report: {
      findFirst: jest.fn().mockRejectedValue(new Error("no db")),
      update: jest.fn().mockRejectedValue(new Error("no db")),
      create: jest.fn().mockRejectedValue(new Error("no db")),
    },
    user: { findUnique: jest.fn().mockRejectedValue(new Error("no db")) },
    device: { findFirst: jest.fn().mockRejectedValue(new Error("no db")) },
    worklistOp: { findMany: jest.fn().mockRejectedValue(new Error("no db")) },
    ...overrides,
  };
  return prisma as never;
};

const exam = {
  id: "E1",
  tenantId: "default",
  patientId: "P1",
  accessionNumber: "ACC-001",
  modality: "CT",
  bodyPart: "头部",
  state: "SCHEDULED",
  deviceId: null,
};

describe("WorklistService", () => {
  describe("list", () => {
    it("applies status/modality/patientId filters and pagination", async () => {
      const findMany = jest.fn().mockResolvedValue([exam]);
      const count = jest.fn().mockResolvedValue(1);
      const prisma = makePrisma({ exam: { findMany, count } });
      const service = new WorklistService(prisma);
      const res = await service.list({
        page: 2,
        pageSize: 25,
        status: "ARRIVED",
        modality: "CT",
        patientId: "P1",
      });
      expect(res.total).toBe(1);
      expect(res.items).toHaveLength(1);
      expect(res.page).toBe(2);
      expect(findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          skip: 25,
          take: 25,
          where: expect.objectContaining({
            state: "ARRIVED",
            modality: "CT",
            patientId: "P1",
            tenantId: "default",
          }),
        }),
      );
      expect(count).toHaveBeenCalledWith({
        where: expect.objectContaining({ state: "ARRIVED" }),
      });
    });

    it("builds OR search across accessionNumber/bodyPart/patient name", async () => {
      const findMany = jest.fn().mockResolvedValue([exam]);
      const prisma = makePrisma({
        exam: { findMany, count: jest.fn().mockResolvedValue(1) },
      });
      const service = new WorklistService(prisma);
      await service.list({ search: "张" });
      expect(findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            OR: [
              { accessionNumber: { contains: "张" } },
              { bodyPart: { contains: "张" } },
              { patient: { name: { contains: "张" } } },
            ],
          }),
        }),
      );
    });

    it("filters by scheduledAt window when dateFrom/dateTo given", async () => {
      const findMany = jest.fn().mockResolvedValue([]);
      const prisma = makePrisma({
        exam: { findMany, count: jest.fn().mockResolvedValue(0) },
      });
      const service = new WorklistService(prisma);
      await service.list({
        dateFrom: "2026-08-01T00:00:00.000Z",
        dateTo: "2026-08-07T23:59:59.000Z",
      });
      expect(findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            scheduledAt: {
              gte: new Date("2026-08-01T00:00:00.000Z"),
              lte: new Date("2026-08-07T23:59:59.000Z"),
            },
          }),
        }),
      );
    });
  });

  describe("getById", () => {
    it("returns exam with patient/device/reports includes", async () => {
      const findFirst = jest.fn().mockResolvedValue({
        ...exam,
        patient: { id: "P1" },
        device: null,
        reports: [],
      });
      const prisma = makePrisma({ exam: { findFirst } });
      const service = new WorklistService(prisma);
      const res = await service.getById("E1");
      expect(res.id).toBe("E1");
      expect(findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "E1", tenantId: "default" },
        }),
      );
    });

    it("throws 404 for missing exam", async () => {
      const prisma = makePrisma({
        exam: { findFirst: jest.fn().mockResolvedValue(null) },
      });
      const service = new WorklistService(prisma);
      await expect(service.getById("gone")).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });

  describe("update", () => {
    it("sets state/deviceId/bodyPart and converts scheduledAt", async () => {
      const update = jest.fn().mockResolvedValue({ ...exam, state: "ARRIVED" });
      const prisma = makePrisma({
        exam: {
          findFirst: jest.fn().mockResolvedValue(exam),
          findUnique: jest.fn().mockResolvedValue(exam),
          update,
        },
      });
      const service = new WorklistService(prisma);
      await service.update("E1", {
        state: "ARRIVED",
        deviceId: "D1",
        bodyPart: "胸部",
        scheduledAt: "2026-08-08T02:00:00.000Z",
      });
      expect(update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "E1", tenantId: "default" },
          data: expect.objectContaining({
            state: "ARRIVED",
            deviceId: "D1",
            bodyPart: "胸部",
            scheduledAt: new Date("2026-08-08T02:00:00.000Z"),
          }),
        }),
      );
    });

    it("sets roomId when provided and validates the room belongs to tenant", async () => {
      const update = jest.fn().mockResolvedValue({ ...exam, roomId: "R1" });
      const roomFind = jest.fn().mockResolvedValue({ id: "R1" });
      const prisma = makePrisma({
        exam: {
          findFirst: jest.fn().mockResolvedValue(exam),
          findUnique: jest.fn().mockResolvedValue(exam),
          update,
        },
        examRoom: { findFirst: roomFind },
      });
      const service = new WorklistService(prisma);
      await service.update("E1", { roomId: "R1" });
      expect(roomFind).toHaveBeenCalledWith({
        where: { id: "R1", tenantId: "default" },
      });
      expect(update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "E1", tenantId: "default" },
          data: expect.objectContaining({ roomId: "R1" }),
        }),
      );
    });

    it("throws 404 when exam missing", async () => {
      const prisma = makePrisma({
        exam: {
          findFirst: jest.fn().mockResolvedValue(null),
          findUnique: jest.fn().mockResolvedValue(null),
        },
      });
      const service = new WorklistService(prisma);
      await expect(
        service.update("gone", { state: "ARRIVED" }),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  // [v3.0.6.11-103 Wave 13] 流程质量门禁: PATCH state 非法跳转 400 / 合法流转 200 / 防跳转
  describe("state machine gate (PATCH state 非法跳转校验)", () => {
    const makeService = (
      fromState: string,
      update = jest.fn().mockResolvedValue({ ...exam }),
      extra: Record<string, unknown> = {},
    ) => {
      const prisma = makePrisma({
        exam: {
          findFirst: jest
            .fn()
            .mockResolvedValue({ ...exam, state: fromState, ...extra }),
          findUnique: jest
            .fn()
            .mockResolvedValue({ ...exam, state: fromState, ...extra }),
          update,
        },
      });
      return { service: new WorklistService(prisma), update };
    };

    it("合法流转: SCHEDULED → ARRIVED → IN_PROGRESS 200", async () => {
      const { service, update } = makeService("SCHEDULED");
      await service.update("E1", { state: "ARRIVED" });
      expect(update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ state: "ARRIVED" }),
        }),
      );
      const { service: s2, update: u2 } = makeService("ARRIVED", undefined, {
        timeoutVerified: true,
      });
      await s2.update("E1", { state: "IN_PROGRESS" });
      expect(u2).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ state: "IN_PROGRESS" }),
        }),
      );
    });

    it("非法跳转: ARRIVED → COMPLETED (跳过 IN_PROGRESS) 400", async () => {
      const { service, update } = makeService("ARRIVED");
      await expect(
        service.update("E1", { state: "COMPLETED" }),
      ).rejects.toBeInstanceOf(BadRequestException);
      await expect(
        service.update("E1", { state: "COMPLETED" }),
      ).rejects.toThrow("INVALID_TRANSITION");
      expect(update).not.toHaveBeenCalled();
    });

    it("非法跳转: SCHEDULED → IN_PROGRESS / COMPLETED (未签到未开始) 400", async () => {
      const { service } = makeService("SCHEDULED");
      await expect(
        service.update("E1", { state: "IN_PROGRESS" }),
      ).rejects.toThrow("INVALID_TRANSITION");
      await expect(
        service.update("E1", { state: "COMPLETED" }),
      ).rejects.toThrow("INVALID_TRANSITION");
      await expect(
        service.update("E1", { state: "PENDING_REPORT" }),
      ).rejects.toThrow("INVALID_TRANSITION");
    });

    it("合法流转: IN_PROGRESS → PAUSED → IN_PROGRESS (暂停/继续侧链)", async () => {
      const { service, update } = makeService("IN_PROGRESS");
      await service.update("E1", { state: "PAUSED" });
      expect(update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ state: "PAUSED" }),
        }),
      );
      const { service: s2, update: u2 } = makeService("PAUSED");
      await s2.update("E1", { state: "IN_PROGRESS" });
      expect(u2).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ state: "IN_PROGRESS" }),
        }),
      );
    });

    it("合法流转: COMPLETED → IMAGE_READY → QC_REJECT → IN_PROGRESS (质控+重拍闭环)", async () => {
      const { service, update } = makeService("COMPLETED");
      await service.update("E1", { state: "IMAGE_READY" });
      expect(update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ state: "IMAGE_READY" }),
        }),
      );
      const { service: s2 } = makeService("IMAGE_READY");
      await s2.update("E1", { state: "QC_REJECT" });
      // [v3.0.6.11-104 Wave 3D] QC_REJECT → IN_PROGRESS 需审批通过
      const { service: s3 } = makeService("QC_REJECT", undefined, {
        retakeStatus: "approved",
      });
      await s3.update("E1", { state: "IN_PROGRESS" });
      // [v3.0.6.20-5C] QC_REJECT → PENDING_REPORT 需已批准重拍或明确例外原因
      const { service: s4 } = makeService("QC_REJECT");
      await expect(
        s4.update("E1", { state: "PENDING_REPORT" }),
      ).rejects.toThrow("RETAKE_APPROVAL_REQUIRED");
      const { service: s5, update: u5 } = makeService("QC_REJECT");
      await s5.update("E1", {
        state: "PENDING_REPORT",
        qcNote: "临床确认无需重拍",
      });
      expect(u5).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ state: "PENDING_REPORT" }),
        }),
      );
    });

    it("非法流转: CANCELLED / PENDING_REPORT 终态不可再流转", async () => {
      const { service } = makeService("CANCELLED");
      await expect(service.update("E1", { state: "ARRIVED" })).rejects.toThrow(
        "INVALID_TRANSITION",
      );
      const { service: s2 } = makeService("PENDING_REPORT");
      await expect(s2.update("E1", { state: "COMPLETED" })).rejects.toThrow(
        "INVALID_TRANSITION",
      );
    });

    it("同态幂等: SCHEDULED → SCHEDULED 200 (PATCH 重复提交放行)", async () => {
      const { service, update } = makeService("SCHEDULED");
      await service.update("E1", { state: "SCHEDULED" });
      expect(update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ state: "SCHEDULED" }),
        }),
      );
    });

    it("未携带 state 的 PATCH (priority/techNote 等) 不受门禁影响", async () => {
      const { service, update } = makeService("COMPLETED");
      await service.update("E1", { priority: "URGENT", techNote: "备注" });
      expect(update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            priority: "URGENT",
            techNotes: "备注",
          }),
        }),
      );
    });
  });

  describe("assign", () => {
    it("sets deviceId on exam (validating device exists)", async () => {
      const update = jest.fn().mockResolvedValue({ ...exam, deviceId: "D1" });
      const prisma = makePrisma({
        exam: {
          findFirst: jest.fn().mockResolvedValue(exam),
          findUnique: jest.fn().mockResolvedValue(exam),
          update,
        },
        device: { findFirst: jest.fn().mockResolvedValue({ id: "D1" }) },
      });
      const service = new WorklistService(prisma);
      const res = await service.assign("E1", { deviceId: "D1" });
      expect(res.deviceId).toBe("D1");
      expect(update).toHaveBeenCalledWith(
        expect.objectContaining({ data: { deviceId: "D1" } }),
      );
    });

    it("rejects unknown device", async () => {
      const prisma = makePrisma({
        exam: {
          findFirst: jest.fn().mockResolvedValue(exam),
          findUnique: jest.fn().mockResolvedValue(exam),
        },
        device: { findFirst: jest.fn().mockResolvedValue(null) },
      });
      const service = new WorklistService(prisma);
      await expect(
        service.assign("E1", { deviceId: "NOPE" }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it("updates existing report radiologistId and advances PENDING_ASSIGNMENT → ASSIGNED", async () => {
      const reportUpdate = jest
        .fn()
        .mockResolvedValue({ id: "R1", radiologistId: "U1" });
      const prisma = makePrisma({
        exam: {
          findFirst: jest
            .fn()
            .mockResolvedValue({ ...exam, state: "PENDING_REPORT" }),
          findUnique: jest
            .fn()
            .mockResolvedValue({ ...exam, state: "PENDING_REPORT" }),
          update: jest.fn().mockResolvedValue(exam),
        },
        user: {
          findFirst: jest.fn().mockResolvedValue({ id: "U1", role: "DOCTOR" }),
        },
        report: {
          findFirst: jest
            .fn()
            .mockResolvedValue({ id: "R1", state: "PENDING_ASSIGNMENT" }),
          update: reportUpdate,
        },
      });
      const service = new WorklistService(prisma);
      await service.assign("E1", { doctorId: "U1" }, "actor-1");
      expect(reportUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "R1", tenantId: "default" },
          data: { radiologistId: "U1", state: "ASSIGNED" },
        }),
      );
    });

    it("creates an ASSIGNED report when exam has none", async () => {
      const reportCreate = jest.fn().mockResolvedValue({ id: "R2" });
      const prisma = makePrisma({
        exam: {
          findFirst: jest
            .fn()
            .mockResolvedValue({ ...exam, state: "PENDING_REPORT" }),
          findUnique: jest
            .fn()
            .mockResolvedValue({ ...exam, state: "PENDING_REPORT" }),
          update: jest.fn().mockResolvedValue(exam),
        },
        user: { findFirst: jest.fn().mockResolvedValue({ id: "U1" }) },
        report: {
          findFirst: jest.fn().mockResolvedValue(null),
          create: reportCreate,
        },
      });
      const service = new WorklistService(prisma);
      await service.assign("E1", { doctorId: "U1" });
      expect(reportCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            examId: "E1",
            patientId: "P1",
            radiologistId: "U1",
            state: "ASSIGNED",
          }),
        }),
      );
    });

    it("rejects empty assignment body", async () => {
      const prisma = makePrisma({});
      const service = new WorklistService(prisma);
      await expect(service.assign("E1", {})).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });
  });

  describe("getStats", () => {
    it("aggregates counts by status with zero-filled buckets", async () => {
      const groupBy = jest.fn().mockResolvedValue([
        { state: "SCHEDULED", _count: { _all: 3 } },
        { state: "IN_PROGRESS", _count: { _all: 2 } },
      ]);
      const count = jest.fn().mockResolvedValue(5);
      const findMany = jest.fn().mockResolvedValue([]);
      const ops = jest.fn().mockResolvedValue([]);
      const prisma = makePrisma({
        exam: { groupBy, count, findMany },
        worklistOp: { findMany: ops },
      });
      const service = new WorklistService(prisma);
      const res = await service.getStats();
      expect(res.total).toBe(5);
      expect(res.byStatus).toEqual({
        SCHEDULED: 3,
        ARRIVED: 0,
        IN_PROGRESS: 2,
        PAUSED: 0,
        COMPLETED: 0,
        CANCELLED: 0,
        IMAGE_READY: 0,
        QC_REJECT: 0,
        QC_PASS: 0,
        PENDING_REPORT: 0,
      });
      expect(groupBy).toHaveBeenCalledWith(
        expect.objectContaining({ by: ["state"] }),
      );
    });

    // [v3.0.6.11-95 Wave1B] stats 扩展: completedToday / avgDurationMin / byTechnician
    it("extends stats with completedToday, avgDurationMin and byTechnician (from ops)", async () => {
      const groupBy = jest
        .fn()
        .mockResolvedValue([{ state: "COMPLETED", _count: { _all: 2 } }]);
      const count = jest.fn().mockResolvedValue(2);
      const findMany = jest.fn().mockResolvedValue([
        {
          id: "E1",
          startedAt: new Date("2026-08-10T01:00:00.000Z"),
          completedAt: new Date("2026-08-10T01:30:00.000Z"),
        },
        {
          id: "E2",
          startedAt: new Date("2026-08-10T02:00:00.000Z"),
          completedAt: new Date("2026-08-10T02:40:00.000Z"),
        },
      ]);
      const ops = jest.fn().mockResolvedValue([
        {
          id: "OP1",
          op: "START",
          examId: "E1",
          actorId: "T1",
          actor: { id: "T1", fullName: "王技师" },
        },
        {
          id: "OP2",
          op: "COMPLETE",
          examId: "E1",
          actorId: "T1",
          actor: { id: "T1", fullName: "王技师" },
        },
        {
          id: "OP3",
          op: "COMPLETE",
          examId: "E2",
          actorId: "T2",
          actor: { id: "T2", fullName: "李技师" },
        },
      ]);
      const prisma = makePrisma({
        exam: { groupBy, count, findMany },
        worklistOp: { findMany: ops },
      });
      const service = new WorklistService(prisma);
      const res = await service.getStats();
      expect(res.completedToday).toBe(2);
      expect(res.avgDurationMin).toBe(35); // (30 + 40) / 2
      expect(res.byTechnician).toHaveLength(2);
      const t1 = res.byTechnician.find((t: { id: string }) => t.id === "T1")!;
      expect(t1.name).toBe("王技师");
      expect(t1.completedCount).toBe(1);
      expect(t1.avgDurationMin).toBe(30);
      expect(count).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            completedAt: { gte: expect.any(Date) },
          }),
        }),
      );
    });

    it("returns zero/empty (no fabricated seed) for avgDurationMin/byTechnician when no durations/ops exist", async () => {
      const prisma = makePrisma({
        exam: {
          groupBy: jest.fn().mockResolvedValue([]),
          count: jest.fn().mockResolvedValue(0),
          findMany: jest.fn().mockResolvedValue([]),
        },
        worklistOp: { findMany: jest.fn().mockResolvedValue([]) },
      });
      const service = new WorklistService(prisma);
      const res = await service.getStats();
      expect(res.completedToday).toBe(0);
      expect(res.avgDurationMin).toBe(0);
      expect(res.byTechnician).toEqual([]);
      expect(res.source).toBe("empty");
    });
  });

  describe("batchAssign", () => {
    it("updateMany sets device for all ids and returns count", async () => {
      const updateMany = jest.fn().mockResolvedValue({ count: 2 });
      const prisma = makePrisma({
        exam: { updateMany },
        device: { findFirst: jest.fn().mockResolvedValue({ id: "D1" }) },
      });
      const service = new WorklistService(prisma);
      const res = await service.batchAssign(["E1", "E2"], { deviceId: "D1" });
      expect(res).toEqual({ ok: true, updated: 2 });
      expect(updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: { in: ["E1", "E2"] }, tenantId: "default" },
          data: { deviceId: "D1" },
        }),
      );
    });

    it("assigns room via roomId and returns the real updated count", async () => {
      const updateMany = jest.fn().mockResolvedValue({ count: 2 });
      const roomFind = jest.fn().mockResolvedValue({ id: "R1" });
      const prisma = makePrisma({
        exam: { updateMany },
        examRoom: { findFirst: roomFind },
      });
      const service = new WorklistService(prisma);
      const res = await service.batchAssign(["E1", "E2"], { roomId: "R1" });
      expect(res).toEqual({ ok: true, updated: 2 });
      expect(roomFind).toHaveBeenCalledWith({
        where: { id: "R1", tenantId: "default" },
      });
      expect(updateMany).toHaveBeenCalledWith({
        where: { id: { in: ["E1", "E2"] }, tenantId: "default" },
        data: { roomId: "R1" },
      });
    });

    it("rejects an unknown room", async () => {
      const prisma = makePrisma({
        examRoom: { findFirst: jest.fn().mockResolvedValue(null) },
      });
      const service = new WorklistService(prisma);
      await expect(
        service.batchAssign(["E1"], { roomId: "NOPE" }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it("assigns doctor to every exam report", async () => {
      const reportCreate = jest.fn().mockResolvedValue({ id: "R" });
      const prisma = makePrisma({
        exam: {
          findMany: jest.fn().mockResolvedValue([
            {
              id: "E1",
              patientId: "P1",
              tenantId: "default",
              state: "PENDING_REPORT",
            },
            {
              id: "E2",
              patientId: "P2",
              tenantId: "default",
              state: "PENDING_REPORT",
            },
          ]),
        },
        user: { findFirst: jest.fn().mockResolvedValue({ id: "U1" }) },
        report: {
          findFirst: jest.fn().mockResolvedValue(null),
          create: reportCreate,
        },
      });
      const service = new WorklistService(prisma);
      const res = await service.batchAssign(["E1", "E2"], { doctorId: "U1" });
      expect(res.updated).toBe(2);
      expect(reportCreate).toHaveBeenCalledTimes(2);
    });

    it("rejects empty payload", async () => {
      const prisma = makePrisma({});
      const service = new WorklistService(prisma);
      await expect(service.batchAssign(["E1"], {})).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });
  });

  describe("state machine (existing endpoints)", () => {
    it("checkin transitions SCHEDULED → ARRIVED", async () => {
      const update = jest.fn().mockResolvedValue({ ...exam, state: "ARRIVED" });
      const prisma = makePrisma({
        exam: {
          findFirst: jest.fn().mockResolvedValue(exam),
          findUnique: jest.fn().mockResolvedValue(exam),
          update,
        },
      });
      const service = new WorklistService(prisma);
      const res = await service.checkIn("E1");
      expect(res.state).toBe("ARRIVED");
      expect(update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            state: "ARRIVED",
            arrivedAt: expect.any(Date),
          }),
        }),
      );
    });

    it("checkin rejects non-SCHEDULED exam", async () => {
      const prisma = makePrisma({
        exam: {
          findFirst: jest
            .fn()
            .mockResolvedValue({ ...exam, state: "COMPLETED" }),
          findUnique: jest
            .fn()
            .mockResolvedValue({ ...exam, state: "COMPLETED" }),
        },
      });
      const service = new WorklistService(prisma);
      await expect(service.checkIn("E1")).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });
  });

  // [v3.0.6.11-92 Wave1B P0] 影像质控回写 exam 状态机 (PATCH /worklist/:id/state)
  describe("updateQcState (影像质控回写)", () => {
    it("IMAGE_READY: COMPLETED → IMAGE_READY (图像可用)", async () => {
      const update = jest
        .fn()
        .mockResolvedValue({ ...exam, state: "IMAGE_READY" });
      const prisma = makePrisma({
        exam: {
          findFirst: jest
            .fn()
            .mockResolvedValue({ ...exam, state: "COMPLETED" }),
          findUnique: jest
            .fn()
            .mockResolvedValue({ ...exam, state: "COMPLETED" }),
          update,
        },
      });
      const service = new WorklistService(prisma);
      const res = await service.updateQcState("E1", "IMAGE_READY", "质控通过");
      expect(res.state).toBe("IMAGE_READY");
      expect(update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ state: "IMAGE_READY" }),
        }),
      );
    });

    it("QC_REJECT: IMAGE_READY → QC_REJECT (质控退回)", async () => {
      const update = jest
        .fn()
        .mockResolvedValue({ ...exam, state: "QC_REJECT" });
      const prisma = makePrisma({
        exam: {
          findFirst: jest
            .fn()
            .mockResolvedValue({ ...exam, state: "IMAGE_READY" }),
          findUnique: jest
            .fn()
            .mockResolvedValue({ ...exam, state: "IMAGE_READY" }),
          update,
        },
      });
      const service = new WorklistService(prisma);
      const res = await service.updateQcState("E1", "QC_REJECT", "伪影超标");
      expect(res.state).toBe("QC_REJECT");
    });

    it("QC_PASS: QC_REJECT → PENDING_REPORT (质控通过 → 待报告, 对齐 examMachine)", async () => {
      const update = jest
        .fn()
        .mockResolvedValue({ ...exam, state: "PENDING_REPORT" });
      const prisma = makePrisma({
        exam: {
          findFirst: jest.fn().mockResolvedValue({
            ...exam,
            state: "QC_REJECT",
            retakeStatus: "approved",
          }),
          findUnique: jest.fn().mockResolvedValue({
            ...exam,
            state: "QC_REJECT",
            retakeStatus: "approved",
          }),
          update,
        },
      });
      const service = new WorklistService(prisma);
      const res = await service.updateQcState("E1", "QC_PASS");
      expect(res.state).toBe("PENDING_REPORT");
      expect(update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ state: "PENDING_REPORT" }),
        }),
      );
    });

    it("rejects qc-transition from non-image states (SCHEDULED/ARRIVED/CANCELLED)", async () => {
      const prisma = makePrisma({
        exam: {
          findFirst: jest
            .fn()
            .mockResolvedValue({ ...exam, state: "SCHEDULED" }),
          findUnique: jest
            .fn()
            .mockResolvedValue({ ...exam, state: "SCHEDULED" }),
        },
      });
      const service = new WorklistService(prisma);
      await expect(
        service.updateQcState("E1", "IMAGE_READY"),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it("throws NotFoundException for unknown exam", async () => {
      const prisma = makePrisma({
        exam: {
          findFirst: jest.fn().mockResolvedValue(null),
          findUnique: jest.fn().mockResolvedValue(null),
        },
      });
      const service = new WorklistService(prisma);
      await expect(
        service.updateQcState("nope", "IMAGE_READY"),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  // [v3.0.6.11-95 Wave1B] 批量状态流转 (POST /worklist/batch-checkin|start|complete)
  describe("batchTransition (批量状态流转)", () => {
    it("checkin transitions all SCHEDULED ids → ARRIVED with startedAt", async () => {
      const update = jest
        .fn()
        .mockResolvedValue({ id: "E1", state: "ARRIVED" });
      const prisma = makePrisma({
        exam: {
          findMany: jest.fn().mockResolvedValue([
            { id: "E1", state: "SCHEDULED" },
            { id: "E2", state: "SCHEDULED" },
          ]),
          update,
        },
      });
      const service = new WorklistService(prisma);
      const res = await service.batchTransition(["E1", "E2"], "checkin");
      expect(res.succeeded).toHaveLength(2);
      expect(res.failed).toHaveLength(0);
      expect(update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "E1", tenantId: "default" },
          data: expect.objectContaining({
            state: "ARRIVED",
            arrivedAt: expect.any(Date),
          }),
        }),
      );
    });

    it("start requires ARRIVED; complete requires IN_PROGRESS and sets completedAt", async () => {
      const update = jest.fn().mockResolvedValue({});
      const prisma = makePrisma({
        exam: {
          findMany: jest
            .fn()
            .mockResolvedValue([
              { id: "E1", state: "ARRIVED", timeoutVerified: true },
            ]),
          update,
        },
      });
      const service = new WorklistService(prisma);
      await service.batchTransition(["E1"], "start");
      expect(update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ state: "IN_PROGRESS" }),
        }),
      );
      const prisma2 = makePrisma({
        exam: {
          findMany: jest.fn().mockResolvedValue([
            {
              id: "E1",
              state: "IN_PROGRESS",
              patientId: "P1",
              tenantId: "default",
            },
          ]),
          update,
        },
        report: {
          findFirst: jest.fn().mockResolvedValue(null),
          create: jest.fn().mockResolvedValue({ id: "R" }),
        },
      });
      const service2 = new WorklistService(prisma2);
      await service2.batchTransition(["E1"], "complete");
      expect(update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            state: "COMPLETED",
            completedAt: expect.any(Date),
          }),
        }),
      );
    });

    // [v3.0.6.11-104 Wave 3A P0] 批量开始同样受检查前核对 (Time-Out) 门禁约束
    it("start rejects when Time-Out not verified (batch 门禁与单条一致)", async () => {
      const update = jest.fn().mockResolvedValue({});
      const prisma = makePrisma({
        exam: {
          findMany: jest
            .fn()
            .mockResolvedValue([
              { id: "E1", state: "ARRIVED", timeoutVerified: false },
            ]),
          update,
        },
      });
      const service = new WorklistService(prisma);
      const res = await service.batchTransition(["E1"], "start");
      expect(res.succeeded).toHaveLength(0);
      expect(res.failed).toHaveLength(1);
      expect(res.failed[0]?.message).toContain("TIMEOUT_NOT_VERIFIED");
      expect(update).not.toHaveBeenCalled();
    });

    // [v3.0.6.11-104 Wave 3A P0] 批量开始/完成同样落 WorklistOp 审计
    it("start writes a WorklistOp audit row (与单条 start 一致)", async () => {
      const update = jest.fn().mockResolvedValue({});
      const worklistOpCreate = jest.fn().mockResolvedValue({});
      const prisma = makePrisma({
        exam: {
          findMany: jest
            .fn()
            .mockResolvedValue([
              { id: "E1", state: "ARRIVED", timeoutVerified: true },
            ]),
          update,
        },
        worklistOp: {
          create: worklistOpCreate,
          findMany: jest.fn().mockResolvedValue([]),
        },
        user: { findFirst: jest.fn().mockResolvedValue({ id: "ADMIN-1" }) },
      });
      const service = new WorklistService(prisma);
      await service.batchTransition(["E1"], "start");
      expect(worklistOpCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ op: "START", examId: "E1" }),
        }),
      );
    });

    it("collects per-id failures without blocking others (invalid source state)", async () => {
      const update = jest.fn().mockResolvedValue({});
      const prisma = makePrisma({
        exam: {
          findMany: jest.fn().mockResolvedValue([
            { id: "E1", state: "SCHEDULED" },
            { id: "E2", state: "IN_PROGRESS" },
            { id: "E3", state: "COMPLETED" },
          ]),
          update,
        },
      });
      const service = new WorklistService(prisma);
      const res = await service.batchTransition(["E1", "E2", "E3"], "checkin");
      expect(res.succeeded).toEqual([{ id: "E1", state: "ARRIVED" }]);
      expect(res.failed).toHaveLength(2);
      expect(res.failed[0]?.message).toContain("不允许批量签到");
      expect(res.failed[1]?.message).toContain("不允许批量签到");
    });

    it("reports missing exams as failed", async () => {
      const prisma = makePrisma({
        exam: {
          findMany: jest
            .fn()
            .mockResolvedValue([{ id: "E1", state: "SCHEDULED" }]),
          update: jest.fn().mockResolvedValue({}),
        },
      });
      const service = new WorklistService(prisma);
      const res = await service.batchTransition(["E1", "gone"], "checkin");
      expect(res.succeeded).toHaveLength(1);
      expect(res.failed).toEqual([{ id: "gone", message: "检查不存在" }]);
    });
  });

  // [v3.0.6.11-96 Wave 2B (A)] 完成 → 待报告闭环: complete 自动创建 PENDING_ASSIGNMENT 报告
  describe("complete (完成 → 待报告闭环)", () => {
    const inProgressExam = { ...exam, state: "IN_PROGRESS" };

    it("complete: 无报告实体时自动创建 PENDING_ASSIGNMENT 报告", async () => {
      const update = jest.fn().mockResolvedValue({
        ...inProgressExam,
        state: "COMPLETED",
        completedAt: new Date(),
      });
      const reportCreate = jest.fn().mockResolvedValue({ id: "R-NEW" });
      const prisma = makePrisma({
        exam: {
          findFirst: jest.fn().mockResolvedValue(inProgressExam),
          findUnique: jest.fn().mockResolvedValue(inProgressExam),
          update,
        },
        report: {
          findFirst: jest.fn().mockResolvedValue(null),
          create: reportCreate,
        },
      });
      const service = new WorklistService(prisma);
      await service.complete("E1");
      expect(update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            state: "COMPLETED",
            completedAt: expect.any(Date),
          }),
        }),
      );
      expect(reportCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            examId: "E1",
            patientId: "P1",
            state: "PENDING_ASSIGNMENT",
            tenantId: "default",
          }),
        }),
      );
    });

    it("complete: 已有报告时不重复创建", async () => {
      const update = jest
        .fn()
        .mockResolvedValue({ ...inProgressExam, state: "COMPLETED" });
      const reportFind = jest.fn().mockResolvedValue({ id: "R1" });
      const reportCreate = jest.fn();
      const prisma = makePrisma({
        exam: {
          findFirst: jest.fn().mockResolvedValue(inProgressExam),
          findUnique: jest.fn().mockResolvedValue(inProgressExam),
          update,
        },
        report: { findFirst: reportFind, create: reportCreate },
      });
      const service = new WorklistService(prisma);
      await service.complete("E1");
      expect(reportCreate).not.toHaveBeenCalled();
    });

    it("complete: 拒绝非 IN_PROGRESS 状态", async () => {
      const prisma = makePrisma({
        exam: {
          findFirst: jest
            .fn()
            .mockResolvedValue({ ...exam, state: "SCHEDULED" }),
          findUnique: jest
            .fn()
            .mockResolvedValue({ ...exam, state: "SCHEDULED" }),
        },
      });
      const service = new WorklistService(prisma);
      await expect(service.complete("E1")).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    it("batchTransition complete: 为每个无报告的检查创建 PENDING_ASSIGNMENT", async () => {
      const reportCreate = jest.fn().mockResolvedValue({ id: "R" });
      const prisma = makePrisma({
        exam: {
          findMany: jest.fn().mockResolvedValue([
            {
              id: "E1",
              state: "IN_PROGRESS",
              patientId: "P1",
              tenantId: "default",
            },
            {
              id: "E2",
              state: "IN_PROGRESS",
              patientId: "P2",
              tenantId: "default",
            },
          ]),
          update: jest.fn().mockResolvedValue({}),
        },
        report: {
          findFirst: jest.fn().mockResolvedValue(null),
          create: reportCreate,
        },
      });
      const service = new WorklistService(prisma);
      const res = await service.batchTransition(["E1", "E2"], "complete");
      expect(res.succeeded).toHaveLength(2);
      expect(reportCreate).toHaveBeenCalledTimes(2);
      expect(reportCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            state: "PENDING_ASSIGNMENT",
            examId: "E2",
            patientId: "P2",
          }),
        }),
      );
    });
  });

  // [v3.0.6.11-95 Wave 1A P0-3] 批量改优先级落库 (PATCH /worklist/:id { priority })
  describe("update priority", () => {
    it("persists priority and normalizes Chinese alias 普通 → ROUTINE", async () => {
      const update = jest.fn().mockResolvedValue({
        ...exam,
        state: "SCHEDULED",
        priority: "ROUTINE",
      });
      const prisma = makePrisma({
        exam: {
          findFirst: jest.fn().mockResolvedValue(exam),
          findUnique: jest.fn().mockResolvedValue(exam),
          update,
        },
      });
      const service = new WorklistService(prisma);
      const res = await service.update("E1", { priority: "普通" });
      expect(res.priority).toBe("ROUTINE");
      expect(update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "E1", tenantId: "default" },
          data: expect.objectContaining({ priority: "ROUTINE" }),
        }),
      );
    });

    it("persists techNote/qcNote/rating on update", async () => {
      const update = jest.fn().mockResolvedValue({ ...exam });
      const prisma = makePrisma({
        exam: {
          findFirst: jest.fn().mockResolvedValue(exam),
          findUnique: jest.fn().mockResolvedValue(exam),
          update,
        },
      });
      const service = new WorklistService(prisma);
      await service.update("E1", {
        techNote: "技师备注",
        qcNote: "质控备注",
        rating: "优",
      });
      expect(update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            techNotes: "技师备注",
            qcNotes: "质控备注",
            qualityRating: "优",
          }),
        }),
      );
    });
  });

  // [v3.0.6.11-95 Wave 1A P1] 暂停/继续状态流转 (POST /worklist/:id/pause|resume)
  describe("pause/resume (暂停/继续)", () => {
    it("pause transitions IN_PROGRESS → PAUSED with pausedAt", async () => {
      const update = jest
        .fn()
        .mockResolvedValue({ ...exam, state: "PAUSED", pausedAt: new Date() });
      const prisma = makePrisma({
        exam: {
          findFirst: jest
            .fn()
            .mockResolvedValue({ ...exam, state: "IN_PROGRESS" }),
          findUnique: jest
            .fn()
            .mockResolvedValue({ ...exam, state: "IN_PROGRESS" }),
          update,
        },
      });
      const service = new WorklistService(prisma);
      const res = await service.pause("E1", "患者不适");
      expect(res.state).toBe("PAUSED");
      expect(update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            state: "PAUSED",
            pausedAt: expect.any(Date),
          }),
        }),
      );
    });

    it("pause rejects non-IN_PROGRESS exam", async () => {
      const prisma = makePrisma({
        exam: {
          findFirst: jest
            .fn()
            .mockResolvedValue({ ...exam, state: "SCHEDULED" }),
          findUnique: jest
            .fn()
            .mockResolvedValue({ ...exam, state: "SCHEDULED" }),
        },
      });
      const service = new WorklistService(prisma);
      await expect(service.pause("E1")).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    it("resume transitions PAUSED → IN_PROGRESS with resumedAt", async () => {
      const update = jest
        .fn()
        .mockResolvedValue({ ...exam, state: "IN_PROGRESS" });
      const prisma = makePrisma({
        exam: {
          findFirst: jest.fn().mockResolvedValue({ ...exam, state: "PAUSED" }),
          findUnique: jest.fn().mockResolvedValue({ ...exam, state: "PAUSED" }),
          update,
        },
      });
      const service = new WorklistService(prisma);
      const res = await service.resume("E1");
      expect(res.state).toBe("IN_PROGRESS");
      expect(update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            state: "IN_PROGRESS",
            resumedAt: expect.any(Date),
          }),
        }),
      );
      expect(update.mock.calls[0][0].data).not.toHaveProperty("pausedAt");
    });

    it("resume rejects non-PAUSED exam", async () => {
      const prisma = makePrisma({
        exam: {
          findFirst: jest
            .fn()
            .mockResolvedValue({ ...exam, state: "COMPLETED" }),
          findUnique: jest
            .fn()
            .mockResolvedValue({ ...exam, state: "COMPLETED" }),
        },
      });
      const service = new WorklistService(prisma);
      await expect(service.resume("E1")).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });
  });

  // [v3.0.6.11-95 Wave 1A P1] QC_REJECT → 重拍登记 (IN_PROGRESS + retakeCount + 备注)
  describe("updateQcState retake (重拍登记)", () => {
    it("QC_REJECT → IN_PROGRESS increments retakeCount and appends qcNotes (审批通过后)", async () => {
      const update = jest.fn().mockResolvedValue({
        ...exam,
        state: "IN_PROGRESS",
        retakeCount: 2,
        qcNotes: "重拍登记 第 1 次\n重拍登记 第 2 次: 伪影",
      });
      const prisma = makePrisma({
        exam: {
          findFirst: jest.fn().mockResolvedValue({
            ...exam,
            state: "QC_REJECT",
            qcNotes: "重拍登记 第 1 次",
            retakeCount: 1,
            retakeStatus: "approved",
          }),
          findUnique: jest.fn().mockResolvedValue({
            ...exam,
            state: "QC_REJECT",
            qcNotes: "重拍登记 第 1 次",
            retakeCount: 1,
            retakeStatus: "approved",
          }),
          update,
        },
      });
      const service = new WorklistService(prisma);
      const res = await service.updateQcState("E1", "IN_PROGRESS", "伪影");
      expect(res.state).toBe("IN_PROGRESS");
      expect(res.retakeCount).toBe(2);
      expect(update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            state: "IN_PROGRESS",
            retakeCount: 2,
            qcNotes: expect.stringContaining("重拍登记 第 2 次"),
          }),
        }),
      );
    });

    it("审批门禁: 未审批的 QC_REJECT → IN_PROGRESS 被拒绝", async () => {
      const prisma = makePrisma({
        exam: {
          findFirst: jest
            .fn()
            .mockResolvedValue({ ...exam, state: "QC_REJECT" }),
          findUnique: jest
            .fn()
            .mockResolvedValue({ ...exam, state: "QC_REJECT" }),
        },
      });
      const service = new WorklistService(prisma);
      await expect(service.updateQcState("E1", "IN_PROGRESS")).rejects.toThrow(
        "RETAKE_NOT_APPROVED",
      );
    });

    it("rejects retake from non-QC_REJECT state", async () => {
      const prisma = makePrisma({
        exam: {
          findFirst: jest
            .fn()
            .mockResolvedValue({ ...exam, state: "COMPLETED" }),
          findUnique: jest
            .fn()
            .mockResolvedValue({ ...exam, state: "COMPLETED" }),
        },
      });
      const service = new WorklistService(prisma);
      await expect(
        service.updateQcState("E1", "IN_PROGRESS"),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it("persists rating/qcNote with QC_REJECT", async () => {
      const update = jest.fn().mockResolvedValue({
        ...exam,
        state: "QC_REJECT",
        qualityRating: "差",
        qcNotes: "伪影超标",
      });
      const prisma = makePrisma({
        exam: {
          findFirst: jest
            .fn()
            .mockResolvedValue({ ...exam, state: "IMAGE_READY" }),
          findUnique: jest
            .fn()
            .mockResolvedValue({ ...exam, state: "IMAGE_READY" }),
          update,
        },
      });
      const service = new WorklistService(prisma);
      const res = await service.updateQcState("E1", "QC_REJECT", "伪影超标", {
        rating: "差",
      });
      expect(res.state).toBe("QC_REJECT");
      expect(update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            state: "QC_REJECT",
            qualityRating: "差",
            qcNotes: "伪影超标",
          }),
        }),
      );
    });
  });

  // [v3.0.6.11-104 Wave 3D] 重拍审批流: 申请 → 审批 → 门禁
  describe("retake approval (重拍审批流)", () => {
    it("requestRetake: QC_REJECT 提交申请 → retakeStatus=pending + 申请人/原因", async () => {
      const update = jest.fn().mockResolvedValue({
        ...exam,
        state: "QC_REJECT",
        retakeStatus: "pending",
      });
      const prisma = makePrisma({
        exam: {
          findFirst: jest
            .fn()
            .mockResolvedValue({ ...exam, state: "QC_REJECT" }),
          findUnique: jest
            .fn()
            .mockResolvedValue({ ...exam, state: "QC_REJECT" }),
          update,
        },
      });
      const service = new WorklistService(prisma);
      const res = await service.requestRetake(
        "E1",
        {
          reason: "motion_artifact",
          applicant: "forged-user",
          note: "呼吸运动",
        },
        "u-9",
      );
      expect((res as any).retakeStatus).toBe("pending");
      expect(update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            retakeStatus: "pending",
            retakeRequestedBy: "u-9",
            retakeReason: "motion_artifact",
          }),
        }),
      );
    });

    it("requestRetake: 非 QC_REJECT 状态拒绝", async () => {
      const prisma = makePrisma({
        exam: {
          findFirst: jest
            .fn()
            .mockResolvedValue({ ...exam, state: "IMAGE_READY" }),
          findUnique: jest
            .fn()
            .mockResolvedValue({ ...exam, state: "IMAGE_READY" }),
        },
      });
      const service = new WorklistService(prisma);
      await expect(
        service.requestRetake("E1", { note: "x" }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it("requestRetake: 重复申请 (已有 pending) 拒绝", async () => {
      const prisma = makePrisma({
        exam: {
          findFirst: jest.fn().mockResolvedValue({
            ...exam,
            state: "QC_REJECT",
            retakeStatus: "pending",
          }),
          findUnique: jest.fn().mockResolvedValue({
            ...exam,
            state: "QC_REJECT",
            retakeStatus: "pending",
          }),
        },
      });
      const service = new WorklistService(prisma);
      await expect(service.requestRetake("E1", {})).rejects.toThrow(
        "RETAKE_DUPLICATE",
      );
    });

    it("approveRetake: pending → approved (记录审批人/时间/意见)", async () => {
      const update = jest.fn().mockResolvedValue({
        ...exam,
        state: "QC_REJECT",
        retakeStatus: "approved",
      });
      const prisma = makePrisma({
        exam: {
          findFirst: jest.fn().mockResolvedValue({
            ...exam,
            state: "QC_REJECT",
            retakeStatus: "pending",
          }),
          findUnique: jest.fn().mockResolvedValue({
            ...exam,
            state: "QC_REJECT",
            retakeStatus: "pending",
          }),
          update,
        },
      });
      const service = new WorklistService(prisma);
      const res = await service.approveRetake(
        "E1",
        { approved: true, approver: "forged-user", opinion: "同意重拍" },
        "u-1",
      );
      expect((res as any).retakeStatus).toBe("approved");
      expect(update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            retakeStatus: "approved",
            retakeApprover: "u-1",
            retakeReviewNote: "同意重拍",
          }),
        }),
      );
    });

    it("approveRetake: pending → rejected 后仍不可流转 IN_PROGRESS", async () => {
      const prisma = makePrisma({
        exam: {
          findFirst: jest.fn().mockResolvedValue({
            ...exam,
            state: "QC_REJECT",
            retakeStatus: "rejected",
          }),
          findUnique: jest.fn().mockResolvedValue({
            ...exam,
            state: "QC_REJECT",
            retakeStatus: "rejected",
          }),
        },
      });
      const service = new WorklistService(prisma);
      await expect(service.updateQcState("E1", "IN_PROGRESS")).rejects.toThrow(
        "RETAKE_NOT_APPROVED",
      );
    });

    it("approveRetake: 无 pending 申请时审批拒绝", async () => {
      const prisma = makePrisma({
        exam: {
          findFirst: jest
            .fn()
            .mockResolvedValue({ ...exam, state: "QC_REJECT" }),
          findUnique: jest
            .fn()
            .mockResolvedValue({ ...exam, state: "QC_REJECT" }),
        },
      });
      const service = new WorklistService(prisma);
      await expect(
        service.approveRetake("E1", { approved: true }),
      ).rejects.toThrow("RETAKE_NOT_PENDING");
    });
  });

  // [v3.0.6.11-104 Wave 3A P0] 检查前核对 (Time-Out) 临床安全闭环
  describe("timeout (检查前核对)", () => {
    // 育龄女性: 出生日期相对当前年份 (30 岁), 避免随真实时间流逝越过育龄上限 (55 岁) 而脆断
    const patient = {
      id: "P1",
      name: "张三",
      gender: "FEMALE",
      birthDate: new Date(new Date().getFullYear() - 30, 0, 1),
      idCard: "110101199001010010",
      allergyHistory: "青霉素过敏",
      pregnancyStatus: "none",
      isolationFlag: false,
    };

    it("GET timeout-checklist 返回完整清单结构 (双标识/部位/过敏/妊娠/隔离/同意)", async () => {
      const prisma = makePrisma({
        exam: {
          findFirst: jest.fn().mockResolvedValue({
            ...exam,
            state: "ARRIVED",
            bodyPart: "胸部",
            patient,
          }),
          findUnique: jest.fn().mockResolvedValue({
            ...exam,
            state: "ARRIVED",
            bodyPart: "胸部",
            patient,
          }),
        },
      });
      const service = new WorklistService(prisma);
      const res = await service.getTimeoutChecklist("E1");
      expect(res.items.map((i) => i.key)).toEqual([...TIMEOUT_CHECKLIST_KEYS]);
      expect(res.patient.identityPrimary).toBe("张三");
      expect(res.patient.identitySecondary).toBe("0010");
      expect(res.patient.identitySecondaryType).toBe("idCard");
      expect(res.patient.allergyHistory).toBe("青霉素过敏");
      // 育龄女性妊娠必填
      expect(res.items.find((i) => i.key === "pregnancy")?.required).toBe(true);
      expect(res.items.find((i) => i.key === "isolation")?.required).toBe(true);
      // 平扫无需知情同意
      expect(res.consent.status).toBe("not_required");
      expect(res.items.find((i) => i.key === "consent")?.required).toBe(false);
      expect(res.verified).toBe(false);
    });

    it("无 DB (孤儿模式) 返回确定性 seed 清单, 不抛错", async () => {
      const prisma = makePrisma();
      const service = new WorklistService(prisma);
      const res = await service.getTimeoutChecklist("E-SEED");
      expect(res.examId).toBe("E-SEED");
      expect(res.items).toHaveLength(TIMEOUT_CHECKLIST_KEYS.length);
    });

    it("未核对时 start 返回 400 TIMEOUT_NOT_VERIFIED", async () => {
      const prisma = makePrisma({
        exam: {
          findFirst: jest.fn().mockResolvedValue({
            ...exam,
            state: "ARRIVED",
            patient,
            timeoutVerified: false,
          }),
          findUnique: jest.fn().mockResolvedValue({
            ...exam,
            state: "ARRIVED",
            patient,
            timeoutVerified: false,
          }),
        },
      });
      const service = new WorklistService(prisma);
      await expect(service.start("E1")).rejects.toThrow("TIMEOUT_NOT_VERIFIED");
      await expect(service.start("E1")).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    it("核对项不全时 timeout-verify 返回 400 TIMEOUT_BLOCKED", async () => {
      const prisma = makePrisma({
        exam: {
          findFirst: jest
            .fn()
            .mockResolvedValue({ ...exam, state: "ARRIVED", patient }),
          findUnique: jest
            .fn()
            .mockResolvedValue({ ...exam, state: "ARRIVED", patient }),
        },
      });
      const service = new WorklistService(prisma);
      await expect(
        service.verifyTimeout("E1", {
          verifiedBy: "王技师",
          checklist: { identity: true },
        }),
      ).rejects.toThrow("TIMEOUT_BLOCKED");
      await expect(
        service.verifyTimeout("E1", {
          verifiedBy: "王技师",
          checklist: { identity: true },
        }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({
          code: "TIMEOUT_BLOCKED",
          blockedKeys: expect.arrayContaining(["bodyPart", "allergy"]),
        }),
      });
    });

    it("核对通过后 timeoutVerified=true, start 200 成功进入 IN_PROGRESS", async () => {
      let current: Record<string, unknown> = {
        ...exam,
        state: "ARRIVED",
        patient,
        timeoutVerified: false,
      };
      const update = jest
        .fn()
        .mockImplementation(
          async ({ data }: { data: Record<string, unknown> }) => {
            current = { ...current, ...data };
            return current;
          },
        );
      const prisma = makePrisma({
        exam: {
          findFirst: jest.fn().mockImplementation(async () => current),
          findUnique: jest.fn().mockImplementation(async () => current),
          update,
        },
      });
      const service = new WorklistService(prisma);
      const res = await service.verifyTimeout(
        "E1",
        {
          verifiedBy: "伪造核对人",
          checklist: {
            identity: true,
            bodyPart: true,
            allergy: true,
            pregnancy: true,
            isolation: true,
          },
        },
        "tech-jwt-1",
      );
      expect(res.timeoutVerified).toBe(true);
      expect(res.timeoutVerifiedBy).toBe("tech-jwt-1");
      expect(update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            timeoutVerified: true,
            timeoutVerifiedBy: "tech-jwt-1",
          }),
        }),
      );
      // [v3.0.6.23-P0-2] 主核对后仍需第二人确认, 未 cosign 不得开始
      await expect(service.start("E1")).rejects.toThrow(
        "TIMEOUT_COSIGN_REQUIRED",
      );
      await service.cosignTimeout("E1", {}, "tech-jwt-2");
      const started = await service.start("E1");
      expect(started.state).toBe("IN_PROGRESS");
    });

    it("只发 {checklist}: verifiedBy 可选, 核对人取 JWT 身份", async () => {
      const update = jest.fn().mockResolvedValue({ ...exam });
      const prisma = makePrisma({
        exam: {
          findFirst: jest
            .fn()
            .mockResolvedValue({ ...exam, state: "ARRIVED", patient }),
          findUnique: jest
            .fn()
            .mockResolvedValue({ ...exam, state: "ARRIVED", patient }),
          update,
        },
      });
      const service = new WorklistService(prisma);
      const res = await service.verifyTimeout(
        "E1",
        {
          checklist: {
            identity: true,
            bodyPart: true,
            allergy: true,
            pregnancy: true,
            isolation: true,
          },
        },
        "tech-jwt-2",
      );
      expect(res.timeoutVerifiedBy).toBe("tech-jwt-2");
      expect(update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ timeoutVerifiedBy: "tech-jwt-2" }),
        }),
      );
    });

    it("客户端 verifiedBy 被忽略, 即使传空串也不影响 JWT 核对人", async () => {
      const update = jest.fn().mockResolvedValue({ ...exam });
      const prisma = makePrisma({
        exam: {
          findFirst: jest
            .fn()
            .mockResolvedValue({ ...exam, state: "ARRIVED", patient }),
          findUnique: jest
            .fn()
            .mockResolvedValue({ ...exam, state: "ARRIVED", patient }),
          update,
        },
      });
      const service = new WorklistService(prisma);
      const res = await service.verifyTimeout(
        "E1",
        {
          verifiedBy: "",
          checklist: {
            identity: true,
            bodyPart: true,
            allergy: true,
            pregnancy: true,
            isolation: true,
          },
        },
        "tech-jwt-3",
      );
      expect(res.timeoutVerifiedBy).toBe("tech-jwt-3");
      expect(res.checklist).toEqual(
        expect.objectContaining({ verifiedBy: "tech-jwt-3" }),
      );
    });

    it("req 不可用 (无 actorId) 时核对人回退 unknown", async () => {
      const update = jest.fn().mockResolvedValue({ ...exam });
      const prisma = makePrisma({
        exam: {
          findFirst: jest
            .fn()
            .mockResolvedValue({ ...exam, state: "ARRIVED", patient }),
          findUnique: jest
            .fn()
            .mockResolvedValue({ ...exam, state: "ARRIVED", patient }),
          update,
        },
      });
      const service = new WorklistService(prisma);
      const res = await service.verifyTimeout("E1", {
        checklist: {
          identity: true,
          bodyPart: true,
          allergy: true,
          pregnancy: true,
          isolation: true,
        },
      });
      expect(res.timeoutVerifiedBy).toBe("unknown");
    });

    it("增强检查同意书未签: 勾选 consent 仍被 TIMEOUT_BLOCKED", async () => {
      const contrastExam = {
        ...exam,
        state: "ARRIVED",
        bodyPart: "胸部增强",
        isContrastExam: true,
        consentStatus: null,
        patient: { ...patient, egfr: 75 },
      };
      const prisma = makePrisma({
        exam: {
          findFirst: jest.fn().mockResolvedValue(contrastExam),
          findUnique: jest.fn().mockResolvedValue(contrastExam),
        },
      });
      const service = new WorklistService(prisma);
      await expect(
        service.verifyTimeout("E1", {
          verifiedBy: "王技师",
          checklist: {
            identity: true,
            bodyPart: true,
            allergy: true,
            pregnancy: true,
            isolation: true,
            consent: true,
            protocol: true,
            egfr: true,
          },
        }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({
          code: "TIMEOUT_BLOCKED",
          blockedKeys: expect.arrayContaining(["consent"]),
        }),
      });
    });

    it("增强检查 eGFR 缺失或 <30: 勾选 egfr 仍被 TIMEOUT_BLOCKED", async () => {
      const contrastExam = {
        ...exam,
        state: "ARRIVED",
        bodyPart: "胸部增强",
        isContrastExam: true,
        consentStatus: "signed",
        patient: { ...patient, egfr: 22 },
      };
      const prisma = makePrisma({
        exam: {
          findFirst: jest.fn().mockResolvedValue(contrastExam),
          findUnique: jest.fn().mockResolvedValue(contrastExam),
        },
      });
      const service = new WorklistService(prisma);
      await expect(
        service.verifyTimeout("E1", {
          verifiedBy: "王技师",
          checklist: {
            identity: true,
            bodyPart: true,
            allergy: true,
            pregnancy: true,
            isolation: true,
            consent: true,
            protocol: true,
            egfr: true,
          },
        }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({
          code: "TIMEOUT_BLOCKED",
          blockedKeys: expect.arrayContaining(["egfr"]),
        }),
      });
    });

    it("MR 有植入物史: 勾选 implant 仍被 TIMEOUT_BLOCKED", async () => {
      const mrExam = {
        ...exam,
        state: "ARRIVED",
        modality: "MR",
        bodyPart: "颅脑",
        patient: { ...patient, implantHistory: "心脏起搏器" },
      };
      const prisma = makePrisma({
        exam: {
          findFirst: jest.fn().mockResolvedValue(mrExam),
          findUnique: jest.fn().mockResolvedValue(mrExam),
        },
      });
      const service = new WorklistService(prisma);
      await expect(
        service.verifyTimeout("E1", {
          verifiedBy: "王技师",
          checklist: {
            identity: true,
            bodyPart: true,
            allergy: true,
            pregnancy: true,
            isolation: true,
            implant: true,
          },
        }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({
          code: "TIMEOUT_BLOCKED",
          blockedKeys: expect.arrayContaining(["implant"]),
        }),
      });
    });

    it("PATCH ARRIVED → IN_PROGRESS 未完成 Time-Out 被拒 (不能绕过 start)", async () => {
      const update = jest.fn();
      const prisma = makePrisma({
        exam: {
          findFirst: jest.fn().mockResolvedValue({
            ...exam,
            state: "ARRIVED",
            timeoutVerified: false,
          }),
          findUnique: jest.fn().mockResolvedValue({
            ...exam,
            state: "ARRIVED",
            timeoutVerified: false,
          }),
          update,
        },
      });
      const service = new WorklistService(prisma);
      await expect(
        service.update("E1", { state: "IN_PROGRESS" }),
      ).rejects.toThrow("TIMEOUT_NOT_VERIFIED");
      expect(update).not.toHaveBeenCalled();
    });

    it("PATCH ARRIVED → IN_PROGRESS 已完成 Time-Out 放行", async () => {
      const update = jest
        .fn()
        .mockResolvedValue({ ...exam, state: "IN_PROGRESS" });
      const prisma = makePrisma({
        exam: {
          findFirst: jest.fn().mockResolvedValue({
            ...exam,
            state: "ARRIVED",
            timeoutVerified: true,
          }),
          findUnique: jest.fn().mockResolvedValue({
            ...exam,
            state: "ARRIVED",
            timeoutVerified: true,
          }),
          update,
        },
      });
      const service = new WorklistService(prisma);
      await service.update("E1", { state: "IN_PROGRESS" });
      expect(update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ state: "IN_PROGRESS" }),
        }),
      );
    });

    // [v3.0.6.20-5C] 真实后端必现 400 回归: verifiedBy 由 JWT 决定, body 可省略
    describe("TimeoutVerifyBodySchema", () => {
      const allTrue = Object.fromEntries(
        TIMEOUT_CHECKLIST_KEYS.map((key) => [key, true]),
      );

      it("只发 {checklist} (含 9 项) 可通过校验", () => {
        const parsed = TimeoutVerifyBodySchema.safeParse({
          checklist: allTrue,
        });
        expect(parsed.success).toBe(true);
      });

      it("兼容旧调用方: verifiedBy 仍可传入", () => {
        expect(
          TimeoutVerifyBodySchema.safeParse({
            verifiedBy: "王技师",
            checklist: allTrue,
          }).success,
        ).toBe(true);
      });

      it("拒绝非 boolean 的 checklist 值", () => {
        expect(
          TimeoutVerifyBodySchema.safeParse({
            checklist: { identity: "yes" },
          }).success,
        ).toBe(false);
      });
    });
  });

  // [v3.0.6.23-P0-2] Time-Out 双人核对/见证签名 + 单人紧急例外
  describe("timeout two-person cosign (双人核对/见证)", () => {
    const baseChecklist = {
      verifiedBy: "u-1",
      verifiedAt: "2026-09-21T08:00:00.000Z",
      responses: {},
    };
    const makeWitnessService = (
      rowOverrides: Record<string, unknown> = {},
      extra: Record<string, unknown> = {},
    ) => {
      let current: Record<string, unknown> = {
        ...exam,
        state: "ARRIVED",
        timeoutVerified: true,
        timeoutVerifiedBy: "u-1",
        timeoutVerifiedAt: new Date("2026-09-21T08:00:00.000Z"),
        timeoutChecklist: { ...baseChecklist },
        ...rowOverrides,
      };
      const update = jest
        .fn()
        .mockImplementation(
          async ({ data }: { data: Record<string, unknown> }) => {
            current = { ...current, ...data };
            return current;
          },
        );
      const auditCreate = jest.fn().mockResolvedValue({});
      const auditFindFirst = jest.fn().mockResolvedValue(null);
      const prisma = makePrisma({
        exam: {
          findFirst: jest.fn(async () => current),
          findUnique: jest.fn(async () => current),
          update,
        },
        auditLog: { create: auditCreate, findFirst: auditFindFirst },
        worklistOp: { create: jest.fn().mockResolvedValue({}) },
        ...extra,
      });
      return {
        service: new WorklistService(prisma),
        update,
        auditCreate,
        auditFindFirst,
        current: () => current,
      };
    };

    it("同一人 cosign → 400 TIMEOUT_COSIGN_SAME_USER", async () => {
      const { service } = makeWitnessService();
      await expect(
        service.cosignTimeout("E1", { note: "自签" }, "u-1"),
      ).rejects.toThrow("TIMEOUT_COSIGN_SAME_USER");
    });

    it("第二人 cosign 写 AuditLog(TIMEOUT_COSIGN) 后 start 放行", async () => {
      const { service, auditCreate } = makeWitnessService(
        {},
        {
          user: {
            findFirst: jest
              .fn()
              .mockResolvedValue({
                id: "u-2",
                fullName: "李技师",
                role: "TECHNICIAN",
              }),
          },
        },
      );
      const res = await service.cosignTimeout("E1", { note: "已复核" }, "u-2");
      expect(res.cosignedBy).toBe("李技师");
      expect(auditCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            tenantId: "default",
            action: "TIMEOUT_COSIGN",
            resource: "exam",
            resourceId: "E1",
            userId: "u-2",
            detail: expect.objectContaining({
              cosignerId: "u-2",
              cosignerName: "李技师",
              note: "已复核",
            }),
          }),
        }),
      );
      const started = await service.start("E1", "u-2");
      expect(started.state).toBe("IN_PROGRESS");
    });

    it("未 cosign → start 拒绝 TIMEOUT_COSIGN_REQUIRED", async () => {
      const { service } = makeWitnessService();
      await expect(service.start("E1")).rejects.toThrow(
        "TIMEOUT_COSIGN_REQUIRED",
      );
    });

    it("重复 cosign → 400 TIMEOUT_COSIGN_ALREADY_DONE", async () => {
      const { service } = makeWitnessService({
        timeoutChecklist: {
          ...baseChecklist,
          cosign: {
            cosignerId: "u-2",
            cosignerName: "李技师",
            at: "2026-09-21T08:05:00.000Z",
            note: null,
          },
        },
      });
      await expect(service.cosignTimeout("E1", {}, "u-3")).rejects.toThrow(
        "TIMEOUT_COSIGN_ALREADY_DONE",
      );
    });

    it("重新核对作废旧 cosign 并写 TIMEOUT_COSIGN_INVALIDATED 审计", async () => {
      const { service, auditCreate } = makeWitnessService({
        patient: {
          id: "P1",
          name: "张三",
          gender: "MALE",
          birthDate: new Date("1980-01-01"),
          idCard: "110101198001010011",
          allergyHistory: "青霉素过敏",
          pregnancyStatus: "not_applicable",
          isolationFlag: false,
        },
        timeoutChecklist: {
          ...baseChecklist,
          cosign: {
            cosignerId: "u-2",
            cosignerName: "李技师",
            at: "2026-09-21T08:05:00.000Z",
            note: null,
          },
        },
      });
      await service.verifyTimeout(
        "E1",
        {
          checklist: {
            identity: true,
            bodyPart: true,
            allergy: true,
            pregnancy: true,
            isolation: true,
          },
        },
        "u-1",
      );
      expect(auditCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: "TIMEOUT_COSIGN_INVALIDATED",
            resourceId: "E1",
            detail: expect.objectContaining({ reason: "reverify" }),
          }),
        }),
      );
    });

    it("GET timeout-checklist 从 AuditLog 最新记录回放 cosignedBy/At/Note", async () => {
      const auditFindFirst = jest.fn().mockResolvedValue({
        action: "TIMEOUT_COSIGN",
        detail: {
          cosignerId: "u-2",
          cosignerName: "李技师",
          at: "2026-09-21T08:05:00.000Z",
          note: "双人复核通过",
        },
      });
      const row = {
        ...exam,
        state: "ARRIVED",
        timeoutVerified: true,
        timeoutVerifiedBy: "u-1",
        timeoutVerifiedAt: new Date("2026-09-21T08:00:00.000Z"),
        timeoutChecklist: { ...baseChecklist },
        patient: {
          id: "P1",
          name: "张三",
          gender: "MALE",
          birthDate: new Date("1980-01-01"),
        },
      };
      const prisma = makePrisma({
        exam: {
          findFirst: jest.fn().mockResolvedValue(row),
          findUnique: jest.fn().mockResolvedValue(row),
        },
        auditLog: { findFirst: auditFindFirst },
      });
      const service = new WorklistService(prisma);
      const res = await service.getTimeoutChecklist("E1");
      expect(res.cosignedBy).toBe("李技师");
      expect(res.cosignedAt).toBe("2026-09-21T08:05:00.000Z");
      expect(res.cosignNote).toBe("双人复核通过");
      expect(res.singlePersonReason).toBeNull();
      expect(auditFindFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            tenantId: "default",
            resource: "exam",
            resourceId: "E1",
          }),
        }),
      );
    });

    it("单人例外: 技师禁止 / 管理员无原因拒绝 / 管理员有原因放行并写审计", async () => {
      const technician = makeWitnessService(
        {},
        {
          user: {
            findFirst: jest
              .fn()
              .mockResolvedValue({
                id: "t1",
                fullName: "王技师",
                role: "TECHNICIAN",
              }),
          },
        },
      );
      await expect(
        technician.service.singlePersonTimeout(
          "E1",
          { reason: "夜班仅一人" },
          "t1",
        ),
      ).rejects.toBeInstanceOf(ForbiddenException);

      const adminNoReason = makeWitnessService(
        {},
        {
          user: {
            findFirst: jest
              .fn()
              .mockResolvedValue({
                id: "a1",
                fullName: "管理员",
                role: "ADMIN",
              }),
          },
        },
      );
      await expect(
        adminNoReason.service.singlePersonTimeout("E1", { reason: "  " }, "a1"),
      ).rejects.toThrow("TIMEOUT_SINGLE_PERSON_REASON_REQUIRED");

      const admin = makeWitnessService(
        {},
        {
          user: {
            findFirst: jest
              .fn()
              .mockResolvedValue({
                id: "a1",
                fullName: "管理员",
                role: "ADMIN",
              }),
          },
        },
      );
      const res = await admin.service.singlePersonTimeout(
        "E1",
        { reason: "夜班仅一人, 紧急检查" },
        "a1",
      );
      expect(res.singlePersonReason).toBe("夜班仅一人, 紧急检查");
      expect(res.singlePersonBy).toBe("管理员");
      expect(admin.auditCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: "TIMEOUT_SINGLE_PERSON",
            tenantId: "default",
            detail: expect.objectContaining({
              actorId: "a1",
              reason: "夜班仅一人, 紧急检查",
            }),
          }),
        }),
      );
      const started = await admin.service.start("E1", "a1");
      expect(started.state).toBe("IN_PROGRESS");
    });

    it("DIRECTOR 单人例外同样可放行门禁", async () => {
      const director = makeWitnessService(
        {},
        {
          user: {
            findFirst: jest.fn().mockResolvedValue({
              id: "d1",
              fullName: "赵主任",
              role: "DIRECTOR",
            }),
          },
        },
      );
      await director.service.singlePersonTimeout(
        "E1",
        { reason: "急诊介入, 第二人不可用" },
        "d1",
      );
      const checklist = await director.service.getTimeoutChecklist("E1");
      expect(checklist.singlePersonReason).toBe("急诊介入, 第二人不可用");
      const started = await director.service.start("E1", "d1");
      expect(started.state).toBe("IN_PROGRESS");
    });
  });

  // [v3.0.6.20-5C] 单条操作审计 / 取消原因 / 重拍职责分离
  describe("operation audit & medical persistence", () => {
    it("start writes START worklistOp with JWT actor and startedAt", async () => {
      const update = jest
        .fn()
        .mockResolvedValue({ ...exam, state: "IN_PROGRESS" });
      const create = jest.fn().mockResolvedValue({ id: "op-start" });
      const prisma = makePrisma({
        exam: {
          findFirst: jest.fn().mockResolvedValue({
            ...exam,
            state: "ARRIVED",
            timeoutVerified: true,
          }),
          findUnique: jest.fn().mockResolvedValue({
            ...exam,
            state: "ARRIVED",
            timeoutVerified: true,
          }),
          update,
        },
        worklistOp: { create },
      });
      const service = new WorklistService(prisma);
      await service.start("E1", "tech-1");
      expect(update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            state: "IN_PROGRESS",
            startedAt: expect.any(Date),
          }),
        }),
      );
      expect(create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            op: "START",
            actorId: "tech-1",
            examId: "E1",
          }),
        }),
      );
    });

    it("complete writes COMPLETE worklistOp with JWT actor", async () => {
      const update = jest
        .fn()
        .mockResolvedValue({ ...exam, state: "COMPLETED" });
      const create = jest.fn().mockResolvedValue({ id: "op-complete" });
      const prisma = makePrisma({
        exam: {
          findFirst: jest
            .fn()
            .mockResolvedValue({ ...exam, state: "IN_PROGRESS" }),
          findUnique: jest
            .fn()
            .mockResolvedValue({ ...exam, state: "IN_PROGRESS" }),
          update,
        },
        report: {
          findFirst: jest.fn().mockResolvedValue({ id: "R1" }),
          create: jest.fn(),
        },
        worklistOp: { create },
      });
      const service = new WorklistService(prisma);
      await service.complete("E1", "tech-2");
      expect(create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            op: "COMPLETE",
            actorId: "tech-2",
          }),
        }),
      );
    });

    it("cancel persists reason/operator and writes CANCEL audit", async () => {
      const update = jest
        .fn()
        .mockResolvedValue({ ...exam, state: "CANCELLED" });
      const create = jest.fn().mockResolvedValue({ id: "op-cancel" });
      const prisma = makePrisma({
        exam: {
          findFirst: jest.fn().mockResolvedValue({ ...exam, state: "ARRIVED" }),
          findUnique: jest
            .fn()
            .mockResolvedValue({ ...exam, state: "ARRIVED" }),
          update,
        },
        worklistOp: { create },
      });
      const service = new WorklistService(prisma);
      await service.cancel("E1", "患者要求取消", "u-1");
      expect(update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            state: "CANCELLED",
            cancelReason: "患者要求取消",
            cancelledBy: "u-1",
            cancelledAt: expect.any(Date),
          }),
        }),
      );
      expect(create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            op: "CANCEL",
            actorId: "u-1",
            payload: expect.objectContaining({ reason: "患者要求取消" }),
          }),
        }),
      );
    });

    it("assignTechnicians records JWT actor, never the assigned technician", async () => {
      const create = jest.fn().mockResolvedValue({ id: "op-assign" });
      const prisma = makePrisma({
        exam: {
          findFirst: jest.fn().mockResolvedValue({ ...exam }),
          findUnique: jest.fn().mockResolvedValue({ ...exam }),
          update: jest.fn().mockResolvedValue({ ...exam }),
        },
        user: { findFirst: jest.fn().mockResolvedValue({ id: "t1" }) },
        worklistOp: { create },
      });
      const service = new WorklistService(prisma);
      await service.assignTechnicians("E1", { primaryId: "t1" }, "actor-9");
      expect(create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            op: "ASSIGN",
            actorId: "actor-9",
          }),
        }),
      );
    });

    it("approveRetake rejects when approver equals requester", async () => {
      const prisma = makePrisma({
        exam: {
          findFirst: jest.fn().mockResolvedValue({
            ...exam,
            state: "QC_REJECT",
            retakeStatus: "pending",
            retakeRequestedBy: "u-1",
          }),
          findUnique: jest.fn().mockResolvedValue({
            ...exam,
            state: "QC_REJECT",
            retakeStatus: "pending",
            retakeRequestedBy: "u-1",
          }),
        },
      });
      const service = new WorklistService(prisma);
      await expect(
        service.approveRetake("E1", { approved: true }, "u-1"),
      ).rejects.toThrow("RETAKE_SOD_VIOLATION");
    });
  });

  // [v3.0.6.21-3A] 完成门禁 / Time-Out 覆盖 / 图像关联 / 报告质控锁
  describe("execution gates (v3.0.6.21-3A)", () => {
    const inProgress = { ...exam, state: "IN_PROGRESS" };
    const patientRow = {
      id: "P1",
      name: "张三",
      gender: "MALE",
      birthDate: new Date("1980-01-01"),
      idCard: "110101198001010011",
      allergyHistory: "青霉素过敏",
      pregnancyStatus: "not_applicable",
      isolationFlag: false,
    };
    const makeRowService = (
      row: Record<string, unknown>,
      extra: Record<string, unknown> = {},
    ) => {
      const update = jest
        .fn()
        .mockResolvedValue({ ...row, state: "COMPLETED" });
      const prisma = makePrisma({
        exam: {
          findFirst: jest.fn().mockResolvedValue(row),
          findUnique: jest.fn().mockResolvedValue(row),
          update,
        },
        report: {
          findFirst: jest.fn().mockResolvedValue({ id: "R1" }),
          create: jest.fn(),
          update: jest.fn(),
          findMany: jest.fn().mockResolvedValue([]),
        },
        ...extra,
      });
      return { service: new WorklistService(prisma), update };
    };

    it("complete: 无关联图像且无原因 → COMPLETION_BLOCKED", async () => {
      const { service } = makeRowService(inProgress, {
        dicomInstance: { count: jest.fn().mockResolvedValue(0) },
      });
      await expect(service.complete("E1")).rejects.toThrow(
        "COMPLETION_BLOCKED",
      );
    });

    it("complete: 无图像但填写「无图像检查」原因 → 放行并持久化", async () => {
      const { service, update } = makeRowService(inProgress, {
        dicomInstance: { count: jest.fn().mockResolvedValue(0) },
      });
      await service.complete("E1", undefined, {
        noImageReason: "设备故障未采集",
      });
      expect(update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            state: "COMPLETED",
            noImageReason: "设备故障未采集",
          }),
        }),
      );
    });

    it("complete: 存在未处理序列 QC REJECT → 阻断", async () => {
      const { service } = makeRowService(inProgress, {
        dicomInstance: { count: jest.fn().mockResolvedValue(2) },
        examSeriesQc: {
          findMany: jest.fn().mockResolvedValue([
            { seriesNumber: 1, quality: "REJECT" },
            { seriesNumber: 2, quality: "PASS" },
          ]),
        },
      });
      await expect(service.complete("E1")).rejects.toThrow(
        "COMPLETION_BLOCKED",
      );
    });

    it("complete: 序列后续 PASS 覆盖早先 REJECT → 放行", async () => {
      const { service } = makeRowService(inProgress, {
        dicomInstance: { count: jest.fn().mockResolvedValue(2) },
        examSeriesQc: {
          findMany: jest.fn().mockResolvedValue([
            { seriesNumber: 1, quality: "REJECT" },
            { seriesNumber: 1, quality: "PASS" },
          ]),
        },
      });
      await service.complete("E1");
    });

    it("complete: 增强检查缺剂量且无原因 → 阻断; 填写原因放行", async () => {
      const contrast = {
        ...inProgress,
        isContrastExam: true,
        doseDlp: null,
        doseCtdivol: null,
      };
      const { service } = makeRowService(contrast, {
        dicomInstance: { count: jest.fn().mockResolvedValue(3) },
      });
      await expect(service.complete("E1")).rejects.toThrow(
        "COMPLETION_BLOCKED",
      );
      const { service: s2 } = makeRowService(contrast, {
        dicomInstance: { count: jest.fn().mockResolvedValue(3) },
      });
      await s2.complete("E1", undefined, {
        doseExceptionReason: "剂量系统未回传, 已人工核对",
      });
    });

    // [v3.0.6.22-3B] 完成检查时 DRL 评估: 超阈值不阻断但回传 drlExceeded 并写审计
    it("complete: 剂量超 DRL → 响应带 drlExceeded 且写审计", async () => {
      const row = {
        ...inProgress,
        modality: "CT",
        bodyPart: "胸部",
        doseCtdivol: 70,
        doseDlp: 900,
      };
      const auditCreate = jest.fn().mockResolvedValue({});
      const { service } = makeRowService(row, {
        dicomInstance: { count: jest.fn().mockResolvedValue(2) },
        auditLog: { create: auditCreate },
      });
      const result = (await service.complete("E1")) as unknown as {
        drlExceeded?: boolean;
      };
      expect(result.drlExceeded).toBe(true);
      expect(auditCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: "DRL_EXCEEDED",
            resource: "exam",
            resourceId: "E1",
          }),
        }),
      );
    });

    it("complete: 剂量未超 DRL → 不返回 drlExceeded", async () => {
      const row = {
        ...inProgress,
        modality: "CT",
        bodyPart: "胸部",
        doseCtdivol: 8,
        doseDlp: 200,
      };
      const { service } = makeRowService(row, {
        dicomInstance: { count: jest.fn().mockResolvedValue(2) },
      });
      const result = (await service.complete("E1")) as unknown as {
        drlExceeded?: boolean;
      };
      expect(result.drlExceeded).toBeUndefined();
    });

    it("timeout-override: 技师无权限 (FORBIDDEN), 医师可覆盖并写审计", async () => {
      const row = {
        ...exam,
        state: "ARRIVED",
        isContrastExam: true,
        bodyPart: "胸部增强",
        patient: { ...patientRow, egfr: 22 },
        consentStatus: "signed",
      };
      const auditCreate = jest.fn().mockResolvedValue({});
      const prisma = makePrisma({
        exam: {
          findFirst: jest.fn().mockResolvedValue(row),
          findUnique: jest.fn().mockResolvedValue(row),
          update: jest.fn().mockResolvedValue(row),
        },
        user: {
          findFirst: jest
            .fn()
            .mockResolvedValueOnce({
              id: "t1",
              role: "TECHNICIAN",
              fullName: "王技师",
            })
            .mockResolvedValue({
              id: "d1",
              role: "DOCTOR",
              fullName: "李医师",
            }),
        },
        auditLog: { create: auditCreate },
      });
      const service = new WorklistService(prisma);
      await expect(
        service.overrideTimeout(
          "E1",
          { reason: "获益大于风险", items: ["egfr"] },
          "t1",
        ),
      ).rejects.toBeInstanceOf(ForbiddenException);
      const res = await service.overrideTimeout(
        "E1",
        { reason: "获益大于风险", items: ["egfr"] },
        "d1",
      );
      expect(res.override.items).toEqual(["egfr"]);
      expect(auditCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ action: "TIMEOUT_OVERRIDE" }),
        }),
      );
    });

    it("timeout-verify: 覆盖后的 eGFR<30 项可勾选通过", async () => {
      const row = {
        ...exam,
        state: "ARRIVED",
        isContrastExam: true,
        bodyPart: "胸部增强",
        consentStatus: "signed",
        timeoutOverride: {
          reason: "获益大于风险",
          items: ["egfr"],
          approver: "d1",
          at: new Date().toISOString(),
        },
        patient: { ...patientRow, egfr: 22 },
      };
      const { service } = makeRowService(row);
      const res = await service.verifyTimeout(
        "E1",
        {
          checklist: {
            identity: true,
            bodyPart: true,
            allergy: true,
            pregnancy: true,
            isolation: true,
            consent: true,
            protocol: true,
            egfr: true,
          },
        },
        "tech-1",
      );
      expect(res.timeoutVerified).toBe(true);
    });

    it("timeout-verify: MR 植入物须 MR 安全确认才通过", async () => {
      const row = {
        ...exam,
        state: "ARRIVED",
        modality: "MR",
        bodyPart: "颅脑",
        patient: { ...patientRow, implantHistory: "心脏起搏器" },
      };
      const { service } = makeRowService(row);
      const base = {
        identity: true,
        bodyPart: true,
        allergy: true,
        pregnancy: true,
        isolation: true,
        implant: true,
      };
      await expect(
        service.verifyTimeout("E1", { checklist: base }, "tech-1"),
      ).rejects.toThrow("TIMEOUT_BLOCKED");
      const { service: s2 } = makeRowService(row);
      const res = await s2.verifyTimeout(
        "E1",
        { checklist: base, attestations: { mrSafety: true } },
        "tech-1",
      );
      expect(res.timeoutVerified).toBe(true);
    });

    it("laterality: 技师可修正侧别并作为核对项返回", async () => {
      const update = jest
        .fn()
        .mockResolvedValue({ ...exam, laterality: "LEFT" });
      const prisma = makePrisma({
        exam: {
          findFirst: jest.fn().mockResolvedValue({ ...exam }),
          findUnique: jest.fn().mockResolvedValue({ ...exam }),
          update,
        },
      });
      const service = new WorklistService(prisma);
      await service.update("E1", { laterality: "LEFT" });
      expect(update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ laterality: "LEFT" }),
        }),
      );
      const checklist = await service.getTimeoutChecklist("E1");
      expect(checklist.items.map((i) => i.key)).toContain("laterality");
    });

    it("images: GET /worklist/:id/images 返回关联数量与列表", async () => {
      const prisma = makePrisma({
        exam: {
          findFirst: jest.fn().mockResolvedValue({
            ...exam,
            studyInstanceUid: "1.2.3",
          }),
          findUnique: jest.fn().mockResolvedValue({
            ...exam,
            studyInstanceUid: "1.2.3",
          }),
        },
        dicomInstance: {
          findMany: jest.fn().mockResolvedValue([
            {
              id: "I1",
              sopInstanceUid: "1.2.3.1",
              seriesInstanceUid: "1.2.3.4",
            },
            {
              id: "I2",
              sopInstanceUid: "1.2.3.2",
              seriesInstanceUid: "1.2.3.4",
            },
          ]),
        },
      });
      const service = new WorklistService(prisma);
      const res = await service.listExamImages("E1");
      expect(res.count).toBe(2);
      expect(res.items).toHaveLength(2);
    });

    it("report QC lock: 未质控分配报告医生 → REPORT_QC_LOCKED", async () => {
      const prisma = makePrisma({
        exam: {
          findFirst: jest
            .fn()
            .mockResolvedValue({ ...exam, state: "IN_PROGRESS" }),
          findUnique: jest
            .fn()
            .mockResolvedValue({ ...exam, state: "IN_PROGRESS" }),
        },
        user: { findFirst: jest.fn().mockResolvedValue({ id: "U1" }) },
      });
      const service = new WorklistService(prisma);
      await expect(service.assign("E1", { doctorId: "U1" })).rejects.toThrow(
        "REPORT_QC_LOCKED",
      );
    });

    it("report QC lock: 质控退回将已分配报告退回待分配并加标记", async () => {
      const reportUpdate = jest.fn().mockResolvedValue({});
      const prisma = makePrisma({
        exam: {
          findFirst: jest
            .fn()
            .mockResolvedValue({ ...exam, state: "IMAGE_READY" }),
          findUnique: jest
            .fn()
            .mockResolvedValue({ ...exam, state: "IMAGE_READY" }),
          update: jest.fn().mockResolvedValue({ ...exam, state: "QC_REJECT" }),
        },
        report: {
          findMany: jest
            .fn()
            .mockResolvedValue([{ id: "R1", state: "ASSIGNED" }]),
          update: reportUpdate,
        },
      });
      const service = new WorklistService(prisma);
      await service.updateQcState("E1", "QC_REJECT", "伪影超标");
      expect(reportUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "R1", tenantId: "default" },
          data: expect.objectContaining({
            state: "PENDING_ASSIGNMENT",
            radiologistId: null,
          }),
        }),
      );
    });
  });
});
