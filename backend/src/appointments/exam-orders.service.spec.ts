import { BadRequestException } from "@nestjs/common";
import { tenantStorage } from "../common/interceptors/tenant-context.interceptor";
import { ExamOrdersService } from "./exam-orders.service";

const withTenant = async <T>(
  tenantId: string,
  fn: () => Promise<T>,
): Promise<T> => tenantStorage.run({ tenantId, enforce: false }, () => fn());

const makePrisma = () => {
  const patients = new Map<string, any>();
  const orders = new Map<string, any>();
  const exams = new Map<string, any>();
  let seq = 0;
  const prisma: any = {
    patient: {
      findFirst: async ({ where }: any) => {
        for (const p of patients.values()) {
          if (where?.id && p.id !== where.id) continue;
          if (where?.tenantId && p.tenantId !== where.tenantId) continue;
          return p;
        }
        return null;
      },
      findMany: async ({ where }: any) =>
        [...patients.values()].filter(
          (p) =>
            (!where?.id?.in || where.id.in.includes(p.id)) &&
            (!where?.tenantId || p.tenantId === where.tenantId),
        ),
    },
    examOrder: {
      findMany: async ({ where }: any) =>
        [...orders.values()].filter(
          (o) => !where?.tenantId || o.tenantId === where.tenantId,
        ),
      count: async ({ where }: any) =>
        [...orders.values()].filter(
          (o) => !where?.tenantId || o.tenantId === where.tenantId,
        ).length,
      findFirst: async ({ where }: any) => orders.get(where.id) ?? null,
      create: async ({ data }: any) => {
        const row = {
          ...data,
          id: `ord-${++seq}`,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        orders.set(row.id, row);
        return row;
      },
      update: async ({ where, data }: any) => {
        const row = orders.get(where.id);
        if (!row) throw { code: "P2025" };
        const updated = { ...row, ...data };
        orders.set(where.id, updated);
        return updated;
      },
    },
    exam: {
      findFirst: async ({ where }: any) => exams.get(where.id) ?? null,
      update: async ({ where, data }: any) => {
        const row = exams.get(where.id);
        if (!row) throw { code: "P2025" };
        const updated = { ...row, ...data };
        exams.set(where.id, updated);
        return updated;
      },
    },
  };
  return { prisma, patients, orders, exams };
};

const makeAppointments = () =>
  ({
    create: jest.fn(async (dto: any) => ({
      id: "appt-1",
      examId: "exam-1",
      patientId: dto.patientId,
      patientName: dto.patientName,
      modality: dto.modality,
      bodyPart: dto.bodyPart,
      scheduledAt: new Date(dto.startAt),
      endAt: dto.endAt,
    })),
    cancel: jest.fn(async () => ({ id: "appt-1", state: "CANCELLED" })),
  }) as any;

describe("ExamOrdersService", () => {
  it("create: 患者必须真实存在", async () => {
    const { prisma } = makePrisma();
    const svc = new ExamOrdersService(prisma, makeAppointments());
    await expect(
      withTenant("t1", () =>
        svc.create(
          {
            patientId: "p-missing",
            referringDept: "急诊科",
            referringDoctor: "张医生",
            clinicalIndication: "胸痛",
            modality: "CT",
            bodyPart: "胸部",
          },
          "u1",
        ),
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("create: 写入 tenantId/createdBy 并可 list/get", async () => {
    const { prisma, patients } = makePrisma();
    patients.set("p1", { id: "p1", name: "张三", tenantId: "t1" });
    const svc = new ExamOrdersService(prisma, makeAppointments());
    const created = await withTenant("t1", () =>
      svc.create(
        {
          patientId: "p1",
          referringDept: "急诊科",
          referringDoctor: "张医生",
          clinicalIndication: "胸痛",
          modality: "CT",
          bodyPart: "胸部",
          priority: "STAT",
          isContrast: true,
        },
        "u1",
      ),
    );
    expect(created.tenantId).toBe("t1");
    expect(created.createdBy).toBe("u1");
    const detail = await withTenant("t1", () => svc.get(created.id));
    expect(detail.patientName).toBe("张三");
    expect(detail.isContrast).toBe(true);
  });

  it("schedule: 创建预约/检查并回填 appointmentId/examId/accessionNumber", async () => {
    const { prisma, patients, orders, exams } = makePrisma();
    patients.set("p1", { id: "p1", name: "张三", tenantId: "t1" });
    exams.set("exam-1", {
      id: "exam-1",
      tenantId: "t1",
      accessionNumber: "CT2026000010",
    });
    const appointments = makeAppointments();
    const svc = new ExamOrdersService(prisma, appointments);
    const created = await withTenant("t1", () =>
      svc.create(
        {
          patientId: "p1",
          referringDept: "急诊科",
          referringDoctor: "张医生",
          clinicalIndication: "胸痛",
          modality: "CT",
          bodyPart: "胸部",
        },
        "u1",
      ),
    );
    const scheduled = await withTenant("t1", () =>
      svc.schedule(
        created.id,
        { deviceId: "dev-1", startAt: "2026-08-05T01:00:00.000Z" },
        "u1",
      ),
    );
    expect(appointments.create).toHaveBeenCalledWith(
      expect.objectContaining({
        patientId: "p1",
        referringDept: "急诊科",
        clinicalIndication: "胸痛",
      }),
    );
    expect(scheduled.status).toBe("SCHEDULED");
    expect(scheduled.appointmentId).toBe("appt-1");
    expect(scheduled.examId).toBe("exam-1");
    expect(scheduled.accessionNumber).toBe("CT2026000010");
    expect(exams.get("exam-1").referringDept).toBe("急诊科");
  });

  it("schedule: 非 PENDING 状态拒绝", async () => {
    const { prisma, patients, orders } = makePrisma();
    patients.set("p1", { id: "p1", name: "张三", tenantId: "t1" });
    orders.set("ord-x", {
      id: "ord-x",
      tenantId: "t1",
      patientId: "p1",
      status: "SCHEDULED",
    });
    const svc = new ExamOrdersService(prisma, makeAppointments());
    await expect(
      withTenant("t1", () =>
        svc.schedule(
          "ord-x",
          { deviceId: "dev-1", startAt: "2026-08-05T01:00:00.000Z" },
          "u1",
        ),
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("cancel: 联动取消预约并落库取消元数据", async () => {
    const { prisma, orders } = makePrisma();
    orders.set("ord-1", {
      id: "ord-1",
      tenantId: "t1",
      patientId: "p1",
      status: "SCHEDULED",
      appointmentId: "appt-1",
    });
    const appointments = makeAppointments();
    const svc = new ExamOrdersService(prisma, appointments);
    const cancelled = await withTenant("t1", () =>
      svc.cancel("ord-1", "患者取消", "u1"),
    );
    expect(appointments.cancel).toHaveBeenCalledWith(
      "appt-1",
      "患者取消",
      "u1",
    );
    expect(cancelled.status).toBe("CANCELLED");
    expect(cancelled.cancelReason).toBe("患者取消");
    expect(cancelled.cancelledBy).toBe("u1");
  });

  it("cancel: 已登记申请单拒绝", async () => {
    const { prisma, orders } = makePrisma();
    orders.set("ord-1", {
      id: "ord-1",
      tenantId: "t1",
      patientId: "p1",
      status: "REGISTERED",
    });
    const svc = new ExamOrdersService(prisma, makeAppointments());
    await expect(
      withTenant("t1", () => svc.cancel("ord-1", "x", "u1")),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
