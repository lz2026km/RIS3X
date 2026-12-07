import { BadRequestException, ConflictException } from "@nestjs/common";
import {
  AppointmentsService,
  CreateAppointmentDto,
} from "./appointments.service";
import { tenantStorage } from "../common/interceptors/tenant-context.interceptor";

/**
 * P0 预约→检查联动: 单元测试 (内存假 Prisma)
 * 覆盖: 完整字段落库 / 事务内联动创建 Exam / 患者自动解析 / 冲突检测 / 5 个子资源
 */
interface AnyRow {
  id: string;
  [k: string]: any;
}

const makePrisma = () => {
  const appointments = new Map<string, AnyRow>();
  const patients = new Map<string, AnyRow>();
  const devices = new Map<string, AnyRow>();
  const exams = new Map<string, AnyRow>();
  const appointmentRules = new Map<string, AnyRow>();
  const users = new Map<string, AnyRow>();

  let seq = 0;
  const nextId = () => `id-${++seq}`;

  patients.set("p-base", {
    id: "p-base",
    name: "测试患者",
    gender: "MALE",
    tenantId: "default",
    deletedAt: null,
  });
  devices.set("dev-base", {
    id: "dev-base",
    code: "DEV-CT-X1",
    name: "CT-1（GE Revolution CT）",
    modality: "CT",
    aeTitle: "CT_SCANNER_01",
    tenantId: "default",
  });
  users.set("TECH-CT-01", {
    id: "TECH-CT-01",
    fullName: "王技师",
    role: "TECHNICIAN",
    department: "CT",
    active: true,
    tenantId: "default",
  });

  const tx = {
    appointment: {
      findUnique: async ({ where }: any) => appointments.get(where.id) ?? null,
      findFirst: async ({ where }: any) => {
        for (const a of appointments.values()) {
          if (where?.id && a.id !== where.id) continue;
          if (where?.tenantId && a.tenantId !== where.tenantId) continue;
          if (where?.deviceId && a.deviceId !== where.deviceId) continue;
          if (where?.state?.in && !where.state.in.includes(a.state)) continue;
          if (
            where?.scheduledAt?.lt &&
            !(a.scheduledAt < new Date(where.scheduledAt.lt))
          )
            continue;
          if (
            where?.scheduledAt?.gt &&
            !(a.scheduledAt > new Date(where.scheduledAt.gt))
          )
            continue;
          return a;
        }
        return null;
      },
      create: async ({ data }: any) => {
        const a: AnyRow = {
          ...data,
          id: nextId(),
          version: 0,
          createdAt: new Date(),
        };
        appointments.set(a.id, a);
        return a;
      },
      update: async ({ where, data }: any) => {
        const a = appointments.get(where.id);
        if (!a) throw { code: "P2025" };
        const updated = { ...a, ...data };
        appointments.set(a.id, updated);
        return updated;
      },
    },
    patient: {
      findUnique: async ({ where }: any) => {
        if (where?.idCard) {
          for (const p of patients.values())
            if (p.idCard === where.idCard) return p;
          return null;
        }
        return patients.get(where.id) ?? null;
      },
      findFirst: async ({ where }: any) => {
        for (const p of patients.values()) {
          if (where?.id && p.id !== where.id) continue;
          if (where?.tenantId && p.tenantId !== where.tenantId) continue;
          if (where?.name && p.name !== where.name) continue;
          if (where?.phone && p.phone !== where.phone) continue;
          return p;
        }
        return null;
      },
      create: async ({ data }: any) => {
        const p: AnyRow = { ...data, id: nextId(), createdAt: new Date() };
        patients.set(p.id, p);
        return p;
      },
      update: async ({ where, data }: any) => {
        const p = patients.get(where.id);
        if (!p) throw { code: "P2025" };
        const updated = { ...p, ...data };
        patients.set(p.id, updated);
        return updated;
      },
    },
    device: {
      findUnique: async ({ where }: any) => devices.get(where.id) ?? null,
      findFirst: async ({ where }: any) => {
        const ors: any[] = where?.OR ?? [];
        for (const d of devices.values()) {
          for (const o of ors) {
            if (o.code && d.code === o.code) return d;
            if (o.name && d.name === o.name) return d;
          }
        }
        return null;
      },
      create: async ({ data }: any) => {
        const d: AnyRow = { ...data, id: nextId(), version: 0 };
        devices.set(d.id, d);
        return d;
      },
    },
    exam: {
      create: jest.fn(async ({ data }: any) => {
        const e: AnyRow = { ...data, id: nextId(), version: 0 };
        exams.set(e.id, e);
        return e;
      }),
      findFirst: async ({ where }: any) => {
        for (const e of exams.values()) {
          if (where?.id && e.id !== where.id) continue;
          if (where?.tenantId && e.tenantId !== where.tenantId) continue;
          return e;
        }
        return null;
      },
      update: async ({ where, data }: any) => {
        const e = exams.get(where.id);
        if (!e) throw { code: "P2025" };
        const updated = { ...e, ...data };
        exams.set(e.id, updated);
        return updated;
      },
    },
  };

  const prisma = {
    $transaction: async (fn: any) => fn(tx),
    appointment: {
      findUnique: async ({ where }: any) => appointments.get(where.id) ?? null,
      findFirst: async ({ where }: any) => {
        for (const a of appointments.values()) {
          if (where?.id && a.id !== where.id) continue;
          if (where?.tenantId && a.tenantId !== where.tenantId) continue;
          return a;
        }
        return null;
      },
      findMany: async ({ where }: any = {}) => {
        if (where?.state)
          return [...appointments.values()].filter(
            (a) => a.state === where.state,
          );
        return [...appointments.values()];
      },
      count: async () => appointments.size,
      update: async ({ where, data }: any) => {
        const a = appointments.get(where.id);
        if (!a) throw { code: "P2025" };
        const updated = { ...a, ...data };
        appointments.set(a.id, updated);
        return updated;
      },
    },
    device: {
      findFirst: async ({ where }: any) => {
        const ors: any[] = where?.OR ?? [];
        for (const d of devices.values()) {
          if (where?.tenantId && d.tenantId !== where.tenantId) continue;
          for (const o of ors) {
            if (o.id && d.id === o.id) return d;
            if (o.code && d.code === o.code) return d;
            if (o.name && d.name === o.name) return d;
          }
        }
        return null;
      },
      findMany: async () => [...devices.values()],
    },
    user: {
      findFirst: async ({ where }: any) => {
        for (const u of users.values()) {
          if (where?.id && u.id !== where.id) continue;
          if (where?.tenantId && u.tenantId !== where.tenantId) continue;
          if (where?.active !== undefined && u.active !== where.active)
            continue;
          return u;
        }
        return null;
      },
      findMany: async ({ where }: any = {}) =>
        [...users.values()].filter(
          (u) =>
            (!where?.tenantId || u.tenantId === where.tenantId) &&
            (!where?.role || u.role === where.role) &&
            (where?.active === undefined || u.active === where.active),
        ),
    },
    appointmentRule: {
      findMany: async ({ where }: any = {}) =>
        [...appointmentRules.values()].filter(
          (r) => !where?.tenantId || r.tenantId === where.tenantId,
        ),
      findFirst: async ({ where }: any) => {
        for (const r of appointmentRules.values()) {
          if (where?.id && r.id !== where.id) continue;
          if (where?.tenantId && r.tenantId !== where.tenantId) continue;
          if (where?.deviceId && r.deviceId !== where.deviceId) continue;
          return r;
        }
        return null;
      },
      create: async ({ data }: any) => {
        const r: AnyRow = {
          ...data,
          id: nextId(),
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        appointmentRules.set(r.id, r);
        return r;
      },
      update: async ({ where, data }: any) => {
        const r = appointmentRules.get(where.id);
        if (!r) throw { code: "P2025" };
        const updated = { ...r, ...data, updatedAt: new Date() };
        appointmentRules.set(r.id, updated);
        return updated;
      },
      deleteMany: async ({ where }: any) => {
        let count = 0;
        for (const [id, r] of appointmentRules) {
          if (where?.id && r.id !== where.id) continue;
          if (where?.tenantId && r.tenantId !== where.tenantId) continue;
          appointmentRules.delete(id);
          count += 1;
        }
        return { count };
      },
    },
  };

  return {
    prisma: prisma as any,
    tx,
    appointments,
    patients,
    devices,
    exams,
    appointmentRules,
    users,
  };
};

const withTenant = async <T>(
  tenantId: string,
  fn: () => Promise<T>,
): Promise<T> => tenantStorage.run({ tenantId, enforce: false }, () => fn());

const baseDto = (
  overrides: Partial<CreateAppointmentDto> = {},
): CreateAppointmentDto => ({
  patientName: "测试患者",
  patientId: "p-base",
  modality: "CT",
  bodyPart: "胸部",
  startAt: "2026-08-05T01:00:00.000Z",
  endAt: "2026-08-05T01:30:00.000Z",
  deviceId: "dev-base",
  deviceName: "CT-1（GE Revolution CT）",
  priority: "URGENT",
  note: "空腹检查",
  createdById: "user-1",
  ...overrides,
});

describe("AppointmentsService (P0 预约→检查联动)", () => {
  it("create 完整落库: patientName/bodyPart/endAt/priority/createdById 全部写入", async () => {
    const { prisma, appointments } = makePrisma();
    const service = new AppointmentsService(prisma);
    const created = await withTenant("default", () =>
      service.create(baseDto()),
    );

    expect(created.patientName).toBe("测试患者");
    expect(created.bodyPart).toBe("胸部");
    expect(created.endAt).toBeInstanceOf(Date);
    expect(created.priority).toBe("URGENT");
    expect(created.createdById).toBe("user-1");
    expect(created.scheduledAt.toISOString()).toBe("2026-08-05T01:00:00.000Z");
    expect(created.state).toBe("SCHEDULED");
    const stored = appointments.get(created.id);
    expect(stored!.patientName).toBe("测试患者");
    expect(stored!.priority).toBe("URGENT");
    expect(stored!.tenantId).toBe("default");
  });

  it("create 同事务创建 Exam (SCHEDULED), patientId 与预约一致", async () => {
    const { prisma, tx, exams } = makePrisma();
    const service = new AppointmentsService(prisma);
    const created = await withTenant("default", () =>
      service.create(baseDto()),
    );

    expect(tx.exam.create).toHaveBeenCalledTimes(1);
    const examArgs = tx.exam.create.mock.calls[0][0];
    expect(examArgs.data.state).toBe("SCHEDULED");
    expect(examArgs.data.patientId).toBe(created.patientId);
    expect(examArgs.data.bodyPart).toBe("胸部");
    // [W5] 检查号改由 AccessionPolicy 生成: {模态}{年}{序列5}{校验位}
    expect(examArgs.data.accessionNumber).toMatch(/^CT\d{4}\d{5}\d$/);
    expect(examArgs.data.isContrastExam).toBe(false);
    expect(exams.size).toBe(1);
  });

  it("create 增强预约: contrastAgent 写入 Exam.isContrastExam", async () => {
    const { prisma, tx } = makePrisma();
    const service = new AppointmentsService(prisma);
    await withTenant("default", () =>
      service.create(baseDto({ contrastAgent: true })),
    );
    expect(tx.exam.create.mock.calls[0][0].data.isContrastExam).toBe(true);
  });

  it("create 患者校验: patientId 不存在时 400, 不按姓名合并", async () => {
    const { prisma } = makePrisma();
    const service = new AppointmentsService(prisma);
    await expect(
      withTenant("default", () =>
        service.create(baseDto({ patientId: "unknown-patient-id" })),
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("create 患者新建: 无 patientId 且 idCard/手机号均未命中时创建新患者", async () => {
    const { prisma, patients } = makePrisma();
    const service = new AppointmentsService(prisma);
    const created = await withTenant("default", () =>
      service.create(
        baseDto({
          patientId: "",
          patientName: "新患者",
          gender: "FEMALE",
          phone: "13800138000",
        }),
      ),
    );
    const p = patients.get(created.patientId);
    expect(p).toBeTruthy();
    expect(p!.name).toBe("新患者");
    expect(p!.gender).toBe("FEMALE");
    expect(p!.phone).toBe("13800138000");
  });

  it("create 患者匹配: 优先 idCard (唯一)", async () => {
    const { prisma, patients } = makePrisma();
    patients.set("p-card", {
      id: "p-card",
      name: "身份证患者",
      idCard: "310101199001010011",
      tenantId: "default",
      deletedAt: null,
    });
    const service = new AppointmentsService(prisma);
    const created = await withTenant("default", () =>
      service.create(
        baseDto({
          patientId: "",
          patientName: "身份证患者",
          idCard: "310101199001010011",
        }),
      ),
    );
    expect(created.patientId).toBe("p-card");
  });

  it("create 设备校验: 设备不存在时 400 (不自动造设备)", async () => {
    const { prisma } = makePrisma();
    const service = new AppointmentsService(prisma);
    await expect(
      withTenant("default", () =>
        service.create(
          baseDto({ deviceId: "DEV-NOT-EXIST", deviceName: "NO-DEVICE" }),
        ),
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("create 时间冲突: 同设备重叠时段抛 ConflictException 且不创建 Exam", async () => {
    const { prisma, devices, appointments, tx } = makePrisma();
    const service = new AppointmentsService(prisma);
    devices.set("dev-1", {
      id: "dev-1",
      code: "DEV-CT-X1",
      name: "CT-1（GE Revolution CT）",
      modality: "CT",
      tenantId: "default",
    });
    appointments.set("a-1", {
      id: "a-1",
      deviceId: "dev-base",
      state: "SCHEDULED",
      scheduledAt: new Date("2026-08-05T01:15:00.000Z"),
      tenantId: "default",
    });
    await expect(
      withTenant("default", () => service.create(baseDto())),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(tx.exam.create).not.toHaveBeenCalled();
  });

  it("waitlist 返回 SCHEDULED 预约并按 DTO 形状映射", async () => {
    const { prisma, appointments } = makePrisma();
    const service = new AppointmentsService(prisma);
    appointments.set("a-1", {
      id: "a-1",
      patientName: "张三",
      modality: "CT",
      bodyPart: "胸部",
      priority: "URGENT",
      state: "SCHEDULED",
      scheduledAt: new Date("2026-08-05T01:00:00.000Z"),
      createdAt: new Date("2026-08-04T10:00:00.000Z"),
      tenantId: "default",
    });
    const list = await withTenant("default", () => service.waitlist());
    // [W5] DB 派生条目在前 + 托管等候队列 seed (WL-001..003) 在后
    expect(list.length).toBeGreaterThanOrEqual(1);
    expect(list[0].patientName).toBe("张三");
    expect(list[0].priority).toBe("urgent");
    expect(list[0].preferredDate).toBe("2026-08-05");
    expect(list[0].preferredTime).toBe("09:00");
  });

  it("rules 返回设备规则列表 (含默认规则兜底)", async () => {
    const { prisma } = makePrisma();
    const service = new AppointmentsService(prisma);
    const rules = await withTenant("default", () => service.rules());
    expect(Array.isArray(rules)).toBe(true);
    expect(rules.length).toBeGreaterThan(0);
    expect(rules[0]).toHaveProperty("maxDailyAppointments");
    expect(rules[0]).toHaveProperty("enabled");
  });

  it("reminders / reschedules / cancellations 显式 source:'seed' 返回 seed 记录", async () => {
    const { prisma } = makePrisma();
    const service = new AppointmentsService(prisma);
    expect(service.reminders().length).toBeGreaterThan(0);
    expect(service.reminders()[0]).toHaveProperty("channel");
    const reschedules = await service.reschedules({ source: "seed" });
    expect(reschedules.length).toBeGreaterThan(0);
    expect(reschedules[0]).toHaveProperty("reason");
    const cancellations = await service.cancellations({ source: "seed" });
    expect(cancellations.length).toBeGreaterThan(0);
    expect(cancellations[0]).toHaveProperty("rebooked");
  });

  it("cancel 将状态置为 CANCELLED", async () => {
    const { prisma, appointments } = makePrisma();
    const service = new AppointmentsService(prisma);
    appointments.set("a-1", {
      id: "a-1",
      patientName: "张三",
      modality: "CT",
      state: "SCHEDULED",
      tenantId: "default",
      scheduledAt: new Date(),
      version: 0,
    });
    const cancelled = await service.cancel("a-1");
    expect(cancelled.state).toBe("CANCELLED");
  });

  // [v3.0.6.11-104 Wave 1B] 预约状态机门禁: 非法流转 400 / 合法流转 200
  describe("状态机门禁 (APPOINTMENT_TRANSITIONS)", () => {
    const seedAppointment = (
      appointments: Map<string, AnyRow>,
      state: string,
    ) =>
      appointments.set("a-1", {
        id: "a-1",
        patientName: "张三",
        modality: "CT",
        state,
        tenantId: "default",
        scheduledAt: new Date(),
        version: 0,
      });

    it("合法流转: SCHEDULED → CONFIRMED 通过并落库", async () => {
      const { prisma, appointments } = makePrisma();
      const service = new AppointmentsService(prisma);
      seedAppointment(appointments, "SCHEDULED");
      const updated = await service.update("a-1", { state: "CONFIRMED" });
      expect(updated.state).toBe("CONFIRMED");
    });

    it("合法流转: REGISTERED → CHECKED_IN 通过 (补齐枚举后可用)", async () => {
      const { prisma, appointments } = makePrisma();
      const service = new AppointmentsService(prisma);
      seedAppointment(appointments, "REGISTERED");
      const updated = await service.update("a-1", { state: "CHECKED_IN" });
      expect(updated.state).toBe("CHECKED_IN");
    });

    it("非法跳转: SCHEDULED → COMPLETED 抛 400 且含当前态合法去向", async () => {
      const { prisma, appointments } = makePrisma();
      const service = new AppointmentsService(prisma);
      seedAppointment(appointments, "SCHEDULED");
      await expect(
        service.update("a-1", { state: "COMPLETED" }),
      ).rejects.toBeInstanceOf(BadRequestException);
      await expect(
        service.update("a-1", { state: "COMPLETED" }),
      ).rejects.toThrow("INVALID_TRANSITION");
      await expect(
        service.update("a-1", { state: "COMPLETED" }),
      ).rejects.toThrow("CONFIRMED");
    });

    it("终态不可变: COMPLETED → IN_PROGRESS 抛 400", async () => {
      const { prisma, appointments } = makePrisma();
      const service = new AppointmentsService(prisma);
      seedAppointment(appointments, "COMPLETED");
      await expect(
        service.update("a-1", { state: "IN_PROGRESS" }),
      ).rejects.toThrow("INVALID_TRANSITION");
    });

    it("同态幂等放行: SCHEDULED → SCHEDULED 不报错", async () => {
      const { prisma, appointments } = makePrisma();
      const service = new AppointmentsService(prisma);
      seedAppointment(appointments, "SCHEDULED");
      const updated = await service.update("a-1", { state: "SCHEDULED" });
      expect(updated.state).toBe("SCHEDULED");
    });
  });

  describe("预约↔检查关联与级联", () => {
    it("create 回填 Appointment.examId 并持久化 roomId/technicianId", async () => {
      const { prisma, appointments, exams } = makePrisma();
      const service = new AppointmentsService(prisma);
      const created = await withTenant("default", () =>
        service.create(
          baseDto({ roomId: "ROOM-CT-01", technicianId: "TECH-CT-01" }),
        ),
      );
      const stored = appointments.get(created.id)!;
      expect(stored.examId).toBeTruthy();
      expect(exams.has(stored.examId)).toBe(true);
      expect(stored.roomId).toBe("ROOM-CT-01");
      expect(stored.technicianId).toBe("TECH-CT-01");
    });

    it("cancel → 未开始的 Exam 同步 CANCELLED, 取消元数据落库", async () => {
      const { prisma, appointments, exams } = makePrisma();
      const service = new AppointmentsService(prisma);
      appointments.set("a-1", {
        id: "a-1",
        patientName: "张三",
        modality: "CT",
        state: "SCHEDULED",
        tenantId: "default",
        scheduledAt: new Date(),
        version: 0,
        examId: "e-1",
      });
      exams.set("e-1", {
        id: "e-1",
        tenantId: "default",
        state: "SCHEDULED",
      });
      const cancelled = await service.cancel("a-1", "患者主动取消", "u-1");
      expect(cancelled.state).toBe("CANCELLED");
      expect(cancelled.cancelReason).toBe("患者主动取消");
      expect(cancelled.cancelledAt).toBeInstanceOf(Date);
      expect(cancelled.cancelledBy).toBe("u-1");
      expect(exams.get("e-1")!.state).toBe("CANCELLED");
    });

    it("cancel 不影响已开始的 Exam", async () => {
      const { prisma, appointments, exams } = makePrisma();
      const service = new AppointmentsService(prisma);
      appointments.set("a-1", {
        id: "a-1",
        patientName: "张三",
        modality: "CT",
        state: "SCHEDULED",
        tenantId: "default",
        scheduledAt: new Date(),
        version: 0,
        examId: "e-1",
      });
      exams.set("e-1", {
        id: "e-1",
        tenantId: "default",
        state: "IN_PROGRESS",
        startedAt: new Date(),
      });
      await service.cancel("a-1");
      expect(exams.get("e-1")!.state).toBe("IN_PROGRESS");
    });

    it("改约 → 同步 Exam scheduledAt/deviceId/roomId", async () => {
      const { prisma, appointments, exams, devices } = makePrisma();
      const service = new AppointmentsService(prisma);
      devices.set("dev-2", {
        id: "dev-2",
        code: "DEV-MR-01",
        name: "MR-1",
        modality: "MR",
        tenantId: "default",
      });
      appointments.set("a-1", {
        id: "a-1",
        patientName: "张三",
        modality: "CT",
        state: "SCHEDULED",
        tenantId: "default",
        scheduledAt: new Date("2026-08-05T01:00:00Z"),
        deviceId: "dev-1",
        version: 0,
        examId: "e-1",
      });
      exams.set("e-1", {
        id: "e-1",
        tenantId: "default",
        state: "SCHEDULED",
        scheduledAt: new Date("2026-08-05T01:00:00Z"),
      });
      await service.update("a-1", {
        startAt: "2026-08-06T02:00:00.000Z",
        deviceId: "dev-2",
        roomId: "ROOM-CT-02",
      });
      const exam = exams.get("e-1")!;
      expect(exam.scheduledAt.toISOString()).toBe("2026-08-06T02:00:00.000Z");
      expect(exam.deviceId).toBe("dev-2");
      expect(exam.roomId).toBe("ROOM-CT-02");
    });

    it("失约落库并联动 Exam; 恢复从 DB 读取前态", async () => {
      const { prisma, appointments, exams } = makePrisma();
      const service = new AppointmentsService(prisma);
      appointments.set("a-1", {
        id: "a-1",
        patientName: "张三",
        modality: "CT",
        state: "SCHEDULED",
        tenantId: "default",
        scheduledAt: new Date(),
        version: 0,
        examId: "e-1",
      });
      exams.set("e-1", {
        id: "e-1",
        tenantId: "default",
        state: "SCHEDULED",
      });
      const rec = await service.markNoShow("a-1", 0, "u-1");
      expect(rec.status).toBe("NO_SHOW");
      const stored = appointments.get("a-1")!;
      expect(stored.state).toBe("NO_SHOW");
      expect(stored.noShowAt).toBeInstanceOf(Date);
      expect(stored.noShowFromState).toBe("SCHEDULED");
      expect(exams.get("e-1")!.state).toBe("CANCELLED");

      const restored = await service.restoreNoShow("a-1", "u-1");
      expect(restored.status).toBe("RESTORED");
      expect(appointments.get("a-1")!.state).toBe("SCHEDULED");
      expect(appointments.get("a-1")!.noShowAt).toBeNull();
      expect(exams.get("e-1")!.state).toBe("SCHEDULED");
    });

    it("cancellations 从 DB 读取, DB 非空时不返回 seed", async () => {
      const { prisma, appointments } = makePrisma();
      const service = new AppointmentsService(prisma);
      appointments.set("a-1", {
        id: "a-1",
        patientName: "张三",
        modality: "CT",
        state: "CANCELLED",
        cancelledAt: new Date("2026-08-02T02:00:00Z"),
        cancelReason: "患者主动取消",
        tenantId: "default",
        scheduledAt: new Date(),
      });
      const list = await service.cancellations();
      expect(list).toHaveLength(1);
      expect(list[0].appointmentId).toBe("a-1");
      expect(list[0].reason).toBe("患者主动取消");
    });

    it("rules CRUD 持久化并返回 source", async () => {
      const { prisma } = makePrisma();
      const service = new AppointmentsService(prisma);
      const defaults = await service.rules();
      expect(defaults.every((r) => r.source === "default")).toBe(true);
      const created = await service.createRule({
        deviceId: "DEV-CT-01",
        deviceName: "CT-1",
        modality: "CT",
        maxPerTimeSlot: 6,
      });
      expect(created.source).toBe("db");
      const dbRules = await service.rules();
      expect(dbRules).toHaveLength(1);
      expect(dbRules[0]!.source).toBe("db");
      const updated = await service.updateRule(created.id!, {
        maxPerTimeSlot: 8,
      });
      expect(updated.maxPerTimeSlot).toBe(8);
      await service.deleteRule(created.id!);
      expect((await service.rules()).every((r) => r.source === "default")).toBe(
        true,
      );
    });

    it("reminder 无网关 → FAILED (绝不置 SENT)", async () => {
      const { prisma } = makePrisma();
      const service = new AppointmentsService(prisma);
      const plan = await service.createReminderPlan({
        patientName: "张三",
        phone: "13800138000",
        channel: "SMS",
        scheduledAt: new Date().toISOString(),
      });
      const fired = await service.fireReminderPlan(plan.id);
      expect(fired.status).toBe("FAILED");
      expect(fired.failureReason).toBe("NO_GATEWAY_CONFIGURED");
      expect(fired.sentAt).toBeNull();
    });
  });
});
