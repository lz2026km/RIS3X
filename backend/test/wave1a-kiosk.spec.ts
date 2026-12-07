/**
 * [G005 Wave1A] Kiosk 模块 spec — Patient 派生 + 签到 + 统计
 */
import { NotFoundException } from "@nestjs/common";
import { KioskService } from "../src/modules/kiosk/kiosk.service";

function failingPrisma(): any {
  return new Proxy(
    {},
    {
      get: () => () => {
        throw new Error("no db (verification stub)");
      },
    },
  );
}

describe("Wave1A Kiosk", () => {
  it("patients: DB 失败时不返回伪造患者", async () => {
    const svc = new KioskService(failingPrisma());
    const hit = await svc.lookupPatients("1234");
    expect(hit).toHaveLength(0);
  });

  it("patients: DB 派生 (idCard endsWith + 待检项目)", async () => {
    const prisma: any = {
      patient: {
        findMany: jest
          .fn()
          .mockResolvedValue([
            { id: "P1", name: "张三", idCard: "310101196805121234" },
          ]),
      },
      exam: {
        findMany: jest
          .fn()
          .mockResolvedValue([
            { id: "E1", bodyPart: "胸部", modality: "CT", patientId: "P1" },
          ]),
      },
      appointment: {
        findMany: jest
          .fn()
          .mockResolvedValue([
            {
              id: "A1",
              bodyPart: "腹部",
              modality: "US",
              patientId: "P1",
              patientName: "张三",
            },
          ]),
      },
    };
    const svc = new KioskService(prisma);
    const patients = await svc.lookupPatients("1234");
    expect(patients).toHaveLength(1);
    expect(patients[0]!.idCardLast4).toBe("1234");
    expect(patients[0]!.exams[0]!.name).toBe("CT 胸部");
    expect(patients[0]!.exams[1]!.name).toBe("US 腹部");
  });

  it("checkIn: 真实写 Exam/Appointment 并从队列取稳定号", async () => {
    const prisma: any = {
      patient: {
        findFirst: jest.fn().mockResolvedValue({ id: "P1", name: "张三" }),
      },
      exam: {
        findFirst: jest.fn().mockResolvedValue({
          id: "E1",
          patientId: "P1",
          state: "SCHEDULED",
          deviceId: "D1",
          roomId: null,
          scheduledAt: new Date(),
        }),
        update: jest.fn(async ({ data }: any) => ({
          id: "E1",
          deviceId: "D1",
          ...data,
        })),
      },
      appointment: {
        findFirst: jest
          .fn()
          .mockResolvedValue({ id: "A1", state: "SCHEDULED", examId: "E1" }),
        update: jest.fn(async ({ data }: any) => ({ id: "A1", ...data })),
      },
      device: {
        findFirst: jest.fn().mockResolvedValue({ id: "D1", name: "MR-1室" }),
      },
      examRoom: { findFirst: jest.fn() },
    };
    prisma.$transaction = async (fn: any) => fn(prisma);
    const queue: any = {
      allocateQueueNumber: jest.fn().mockResolvedValue("Q001"),
      list: jest
        .fn()
        .mockResolvedValue([
          { examId: "E1", roomId: "D1", status: "等待中", queueNum: "Q001" },
        ]),
    };
    const svc = new KioskService(prisma, queue);
    const result = await svc.checkIn({
      patientId: "P1",
      patientName: "张三",
      examItemId: "E1",
    });
    expect(result.queueNumber).toBe("Q001");
    expect(result.roomName).toBe("MR-1室");
    expect(result.checkedInAt).toBeTruthy();
    expect(prisma.exam.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ state: "ARRIVED" }),
      }),
    );
    expect(prisma.appointment.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { state: "CHECKED_IN" } }),
    );
  });

  it("checkIn: 患者不存在 → NotFound", async () => {
    const prisma: any = {
      patient: { findFirst: jest.fn().mockResolvedValue(null) },
    };
    const svc = new KioskService(prisma);
    await expect(
      svc.checkIn({ patientId: "P-NOPE", examItemId: "E1" }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it("stats: DB 失败返回零值; DB 有数据时真实聚合", async () => {
    const fallback = new KioskService(failingPrisma());
    const seedStats = await fallback.getStats();
    expect(seedStats.todayCount).toBe(0);
    expect(seedStats.activeRooms).toBe(0);

    const prisma: any = {
      exam: {
        count: jest.fn().mockResolvedValueOnce(30).mockResolvedValueOnce(8),
      },
      device: { count: jest.fn().mockResolvedValue(5) },
    };
    const svc = new KioskService(prisma);
    const stats = await svc.getStats();
    expect(stats.todayCount).toBe(30);
    expect(stats.waitingCount).toBe(8);
    expect(stats.activeRooms).toBe(5);
  });

  it("settings / messages: 可列出", () => {
    const svc = new KioskService(failingPrisma());
    const settings = svc.listSettings();
    expect(settings.length).toBeGreaterThan(0);
    expect(settings.some((s) => s.key === "kiosk_enabled")).toBe(true);
    const messages = svc.listMessages();
    expect(messages.length).toBeGreaterThan(0);
    expect(messages.every((m) => m.title && m.content)).toBe(true);
  });
});
