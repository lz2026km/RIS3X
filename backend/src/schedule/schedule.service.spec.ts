import { ScheduleService } from "./schedule.service";

// [v3.0.6.11-79] admin config 读取桩: 可注入 critical_timeout_minutes 等键值
const makeSystemConfig = (values: Record<string, unknown> = {}) =>
  ({
    getNumber: jest.fn(async (key: string, fb: number) => {
      const v =
        values[key] ?? (key === "critical_timeout_minutes" ? 30 : undefined);
      return typeof v === "number" ? v : fb;
    }),
    getString: jest.fn(async (key: string, fb: string) =>
      typeof values[key] === "string" ? values[key] : fb,
    ),
    get: jest.fn(),
    invalidate: jest.fn(),
  }) as never;

const txClient = () => ({
  report: { update: jest.fn().mockResolvedValue({}) },
  reportRevision: { create: jest.fn().mockResolvedValue({}) },
  notification: { create: jest.fn().mockResolvedValue({}) },
  auditLog: { create: jest.fn().mockResolvedValue({}) },
});

const makePrisma = (overrides: Record<string, unknown> = {}) => {
  const prisma: Record<string, unknown> = {
    $transaction: jest.fn(async (fn: (tx: unknown) => Promise<unknown>) =>
      fn(txClient()),
    ),
    report: { findMany: jest.fn().mockRejectedValue(new Error("no db")) },
    reportRevision: { create: jest.fn().mockRejectedValue(new Error("no db")) },
    notification: { create: jest.fn().mockRejectedValue(new Error("no db")) },
    criticalValue: {
      findMany: jest.fn().mockRejectedValue(new Error("no db")),
      update: jest.fn().mockResolvedValue({}),
    },
    device: {
      findMany: jest.fn().mockRejectedValue(new Error("no db")),
      update: jest.fn().mockResolvedValue({}),
    },
    dicomInstance: {
      findMany: jest.fn().mockRejectedValue(new Error("no db")),
      update: jest.fn().mockResolvedValue({}),
    },
    systemConfig: { findUnique: jest.fn().mockResolvedValue(null) },
    auditLog: {
      create: jest.fn().mockResolvedValue({}),
      deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
    },
    exam: { findMany: jest.fn().mockRejectedValue(new Error("no db")) },
    ...overrides,
  };
  return prisma as any;
};

const makeCriticals = (overrides: Record<string, unknown> = {}) =>
  ({
    escalate: jest.fn().mockResolvedValue({ count: 1 }),
    ...overrides,
  }) as any;

const makeBackup = (overrides: Record<string, unknown> = {}) =>
  ({
    createBackup: jest.fn().mockResolvedValue({
      id: "bk-1",
      type: "CONFIG",
      sizeBytes: 1024,
      checksum: "a".repeat(64),
      filename: "backup-config-2026-08-07.json",
      recordCount: 3,
    }),
    ...overrides,
  }) as any;

describe("ScheduleService", () => {
  describe("checkCriticalTimeout (危急值 SLA 5/10 分钟升级)", () => {
    it("escalates via criticals.escalate + audits (no direct state write)", async () => {
      const criticalValueUpdate = jest.fn().mockResolvedValue({});
      const auditCreate = jest.fn().mockResolvedValue({});
      const prisma = makePrisma({
        criticalValue: {
          findMany: jest.fn().mockResolvedValue([
            {
              id: "cv-1",
              tenantId: "default",
              severity: "CRITICAL",
              state: "FOUND",
              description: "低钠血症",
              createdAt: new Date(Date.now() - 10 * 60 * 1000),
            },
          ]),
          update: criticalValueUpdate,
        },
        systemConfig: {
          findUnique: jest.fn().mockResolvedValue({
            key: "critical_escalation_recipients",
            value: [{ name: "值班二线", dept: "急诊科", phone: "13800000000" }],
          }),
        },
        auditLog: { create: auditCreate },
      });
      const criticals = makeCriticals();
      const service = new ScheduleService(
        prisma,
        criticals,
        makeBackup(),
        makeSystemConfig(),
      );

      await service.checkCriticalTimeout();

      expect(criticals.escalate).toHaveBeenCalledWith(
        expect.objectContaining({
          criticalId: "cv-1",
          newRecipients: [
            { name: "值班二线", dept: "急诊科", phone: "13800000000" },
          ],
        }),
      );
      // 状态机唯一入口: 定时任务不得直接 update 状态
      expect(criticalValueUpdate).not.toHaveBeenCalled();
      expect(auditCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: "CRITICAL_TIMEOUT_ESCALATED",
            resourceId: "cv-1",
          }),
        }),
      );
    });

    it("queries 5-min notify breach and 10-min ack breach", async () => {
      const findMany = jest.fn().mockResolvedValue([]);
      const prisma = makePrisma({
        criticalValue: { findMany, update: jest.fn() },
      });
      const service = new ScheduleService(
        prisma,
        makeCriticals(),
        makeBackup(),
        makeSystemConfig(),
      );

      await service.checkCriticalTimeout();

      const where = findMany.mock.calls[0]![0]!.where;
      const [notifyBreach, ackBreach] = where.OR;
      expect(notifyBreach.state).toBe("FOUND");
      expect(ackBreach.state.in).toEqual(["NOTIFIED", "VOICE_CALLED"]);
      expect(ackBreach.ackedAt).toBeNull();
      const notifyAgo =
        Date.now() - (notifyBreach.createdAt.lt as Date).getTime();
      const ackAgo = Date.now() - (ackBreach.createdAt.lt as Date).getTime();
      expect(notifyAgo).toBeGreaterThanOrEqual(4.9 * 60 * 1000);
      expect(notifyAgo).toBeLessThanOrEqual(5.1 * 60 * 1000);
      expect(ackAgo).toBeGreaterThanOrEqual(9.9 * 60 * 1000);
      expect(ackAgo).toBeLessThanOrEqual(10.1 * 60 * 1000);
    });

    it("does not throw when escalate service fails (error is caught & logged)", async () => {
      const prisma = makePrisma({
        criticalValue: {
          findMany: jest.fn().mockResolvedValue([
            {
              id: "cv-2",
              tenantId: "default",
              severity: "HIGH",
              state: "FOUND",
              description: "x",
              createdAt: new Date(Date.now() - 60 * 60 * 1000),
            },
          ]),
          update: jest.fn().mockResolvedValue({}),
        },
        systemConfig: {
          findUnique: jest.fn().mockResolvedValue({
            key: "critical_escalation_recipients",
            value: [{ name: "a", dept: "b", phone: "c" }],
          }),
        },
      });
      const criticals = makeCriticals({
        escalate: jest.fn().mockRejectedValue(new Error("boom")),
      });
      const service = new ScheduleService(
        prisma,
        criticals,
        makeBackup(),
        makeSystemConfig(),
      );

      await expect(service.checkCriticalTimeout()).resolves.toBeUndefined();
    });

    it("writes SLA details into the audit trail", async () => {
      const auditCreate = jest.fn().mockResolvedValue({});
      const prisma = makePrisma({
        criticalValue: {
          findMany: jest.fn().mockResolvedValue([
            {
              id: "cv-sla",
              tenantId: "default",
              severity: "URGENT",
              state: "NOTIFIED",
              description: "低血压",
              createdAt: new Date(Date.now() - 20 * 60 * 1000),
            },
          ]),
          update: jest.fn().mockResolvedValue({}),
        },
        systemConfig: {
          findUnique: jest.fn().mockResolvedValue({
            key: "critical_escalation_recipients",
            value: [{ name: "值班二线", dept: "急诊科", phone: "13800000000" }],
          }),
        },
        auditLog: { create: auditCreate },
      });
      const criticals = makeCriticals();
      const service = new ScheduleService(
        prisma,
        criticals,
        makeBackup(),
        makeSystemConfig(),
      );

      await service.checkCriticalTimeout();

      expect(criticals.escalate).toHaveBeenCalledWith(
        expect.objectContaining({
          criticalId: "cv-sla",
          reason: expect.stringContaining("SLA"),
        }),
      );
      expect(auditCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: "CRITICAL_TIMEOUT_ESCALATED",
          }),
        }),
      );
      const detail = auditCreate.mock.calls[0]![0]!.data.detail;
      expect(detail.notifySlaMin).toBe(5);
      expect(detail.ackSlaMin).toBe(10);
    });
  });

  describe("checkReportSlaEscalation (报告 SLA 超时升级)", () => {
    it("writes ESCALATED state + revision + notification + audit via transaction", async () => {
      const tx = txClient();
      const prisma = makePrisma({
        report: {
          findMany: jest.fn().mockResolvedValue([
            {
              id: "r-1",
              tenantId: "default",
              state: "WRITING",
              radiologistId: "U1",
              reviewerId: null,
              createdAt: new Date(Date.now() - 30 * 60 * 60 * 1000),
              exam: { priority: "ROUTINE" },
              patient: { type: "OUTPATIENT" },
            },
          ]),
        },
      });
      (prisma as any).$transaction = jest.fn(
        async (fn: (t: unknown) => Promise<unknown>) => fn(tx),
      );
      const service = new ScheduleService(
        prisma,
        makeCriticals(),
        makeBackup(),
        makeSystemConfig(),
      );

      await service.checkReportSlaEscalation();

      expect(tx.report.update).toHaveBeenCalledWith({
        where: { id: "r-1", tenantId: "default" },
        data: expect.objectContaining({ state: "ESCALATED" }),
      });
      expect(tx.reportRevision.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          reportId: "r-1",
          actorId: "system-scheduler",
          fromState: "WRITING",
          toState: "ESCALATED",
          reason: expect.stringContaining("REPORT_SLA_TIMEOUT"),
        }),
      });
      expect(tx.notification.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          userId: "U1",
          targetId: "r-1",
          type: "REPORT_ESCALATION",
        }),
      });
      expect(tx.auditLog.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          action: "REPORT_SLA_TIMEOUT",
          resourceId: "r-1",
        }),
      });
    });
  });

  describe("checkReportTimeoutEscalation (报告审核 SLA 统一口径)", () => {
    it("escalates submitted reports older than their SLA", async () => {
      const prisma = makePrisma({
        report: {
          findMany: jest.fn().mockResolvedValue([
            {
              id: "r-2",
              tenantId: "default",
              state: "SUBMITTED",
              radiologistId: null,
              reviewerId: "RV1",
              createdAt: new Date(Date.now() - 30 * 60 * 60 * 1000),
              exam: { priority: "ROUTINE" },
              patient: { type: "OUTPATIENT" },
            },
          ]),
        },
      });
      const service = new ScheduleService(
        prisma,
        makeCriticals(),
        makeBackup(),
        makeSystemConfig(),
      );

      await service.checkReportTimeoutEscalation();

      const where = (prisma.report.findMany as jest.Mock).mock.calls[0]![0]!
        .where;
      expect(where.state.in).toEqual(
        expect.arrayContaining([
          "SUBMITTED",
          "INITIAL_REVIEW",
          "FINAL_REVIEW",
          "CO_SIGN_REVIEW",
        ]),
      );
      expect(where.createdAt.lt).toBeInstanceOf(Date);
    });
  });

  describe("dailyDatabaseBackup (每日备份执行)", () => {
    it("calls backupService.createBackup with CONFIG and records success", async () => {
      const createBackup = jest.fn().mockResolvedValue({
        id: "bk-1",
        type: "CONFIG",
        sizeBytes: 512,
        checksum: "b".repeat(64),
        filename: "backup-config-2026-08-07.json",
        recordCount: 2,
      });
      const service = new ScheduleService(
        makePrisma(),
        makeCriticals(),
        makeBackup({ createBackup }),
        makeSystemConfig(),
      );

      await service.dailyDatabaseBackup();

      expect(createBackup).toHaveBeenCalledWith("CONFIG");
    });

    it("logs failure and does not throw when backup fails", async () => {
      const createBackup = jest.fn().mockRejectedValue(new Error("disk full"));
      const service = new ScheduleService(
        makePrisma(),
        makeCriticals(),
        makeBackup({ createBackup }),
        makeSystemConfig(),
      );

      await expect(service.dailyDatabaseBackup()).resolves.toBeUndefined();
    });
  });

  describe("checkDeviceHeartbeat (设备心跳真实更新)", () => {
    it("marks stale online devices OFFLINE + audits", async () => {
      const deviceUpdate = jest.fn().mockResolvedValue({});
      const auditCreate = jest.fn().mockResolvedValue({});
      const prisma = makePrisma({
        device: {
          findMany: jest.fn().mockResolvedValue([
            {
              id: "d-1",
              tenantId: "default",
              code: "DR-01",
              name: "DR 一号",
              updatedAt: new Date(Date.now() - 20 * 60 * 1000),
            },
          ]),
          update: deviceUpdate,
        },
        auditLog: { create: auditCreate },
      });
      const service = new ScheduleService(
        prisma,
        makeCriticals(),
        makeBackup(),
        makeSystemConfig(),
      );

      await service.checkDeviceHeartbeat();

      expect(deviceUpdate).toHaveBeenCalledWith({
        where: { id: "d-1" },
        data: expect.objectContaining({ state: "OFFLINE" }),
      });
      expect(auditCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ action: "DEVICE_HEARTBEAT_LOST" }),
        }),
      );
    });

    it("skips MAINTENANCE/OFFLINE devices (only queries IDLE/IN_USE)", async () => {
      const findMany = jest.fn().mockResolvedValue([]);
      const prisma = makePrisma({ device: { findMany, update: jest.fn() } });
      const service = new ScheduleService(
        prisma,
        makeCriticals(),
        makeBackup(),
        makeSystemConfig(),
      );

      await service.checkDeviceHeartbeat();

      expect(findMany.mock.calls[0]![0]!.where.state.in).toEqual([
        "IDLE",
        "IN_USE",
      ]);
    });
  });

  describe("migrateColdStorage (冷存储迁移)", () => {
    it("prefixes storagePath of old instances with cold:// and skips already-cold", async () => {
      const instanceUpdate = jest.fn().mockResolvedValue({});
      const prisma = makePrisma({
        dicomInstance: {
          findMany: jest.fn().mockResolvedValue([
            {
              id: "i-1",
              tenantId: "default",
              storagePath: null,
              studyInstanceUid: "1.2.3",
            },
            {
              id: "i-2",
              tenantId: "default",
              storagePath: "cold://dicom/i-2",
              studyInstanceUid: "1.2.4",
            },
            {
              id: "i-3",
              tenantId: "default",
              storagePath: "/data/dicom/i-3",
              studyInstanceUid: "1.2.5",
            },
          ]),
          update: instanceUpdate,
        },
      });
      const service = new ScheduleService(
        prisma,
        makeCriticals(),
        makeBackup(),
        makeSystemConfig(),
      );

      await service.migrateColdStorage();

      expect(instanceUpdate).toHaveBeenCalledTimes(2);
      expect(instanceUpdate).toHaveBeenCalledWith({
        where: { id: "i-1" },
        data: { storagePath: "cold://dicom/i-1" },
      });
      expect(instanceUpdate).toHaveBeenCalledWith({
        where: { id: "i-3" },
        data: { storagePath: "cold:///data/dicom/i-3" },
      });
    });
  });

  describe("archiveAuditLogs", () => {
    it("deletes audit logs older than 12 months", async () => {
      const deleteMany = jest.fn().mockResolvedValue({ count: 7 });
      const prisma = makePrisma({
        auditLog: { create: jest.fn(), deleteMany },
      });
      const service = new ScheduleService(
        prisma,
        makeCriticals(),
        makeBackup(),
        makeSystemConfig(),
      );

      await service.archiveAuditLogs();

      const where = deleteMany.mock.calls[0]![0]!.where;
      expect(where.createdAt.lt).toBeInstanceOf(Date);
    });
  });
});
