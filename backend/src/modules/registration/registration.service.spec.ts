import { BadRequestException, NotFoundException } from "@nestjs/common";
import { RegistrationService } from "./registration.service";

const makePrisma = (overrides: Record<string, any> = {}) => {
  const prisma: Record<string, any> = {
    patient: {
      findFirst: jest
        .fn()
        .mockResolvedValue({ id: "P1", name: "张伟", deletedAt: null }),
    },
    appointment: {
      findFirst: jest.fn().mockResolvedValue(null),
      findMany: jest.fn().mockResolvedValue([]),
      update: jest.fn().mockResolvedValue({}),
    },
    exam: {
      findFirst: jest.fn().mockResolvedValue(null),
      findMany: jest.fn().mockResolvedValue([]),
      update: jest.fn().mockResolvedValue({}),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    auditLog: { create: jest.fn().mockResolvedValue({ id: "AUD-1" }) },
  };
  for (const [key, value] of Object.entries(overrides)) {
    prisma[key] = { ...(prisma[key] ?? {}), ...value };
  }
  return prisma as never;
};

describe("RegistrationService register [G005 1C]", () => {
  it("advances appointment SCHEDULED→REGISTERED and exam SCHEDULED→ARRIVED with audit", async () => {
    const prisma = makePrisma({
      appointment: {
        findFirst: jest.fn().mockResolvedValue({
          id: "A1",
          patientId: "P1",
          examId: "E1",
          state: "SCHEDULED",
        }),
      },
      exam: {
        findFirst: jest.fn().mockResolvedValue({
          id: "E1",
          patientId: "P1",
          state: "SCHEDULED",
          accessionNumber: "CT202600001",
          arrivedAt: null,
        }),
      },
    });
    const svc = new RegistrationService(prisma);
    const result = await svc.register(
      {
        appointmentId: "A1",
        examId: "E1",
        patientId: "P1",
        prepConfirmed: true,
        consent: true,
      },
      "USER-1",
    );
    expect(result.alreadyRegistered).toBe(false);
    expect(result.registrationNo).toBe("CT202600001");
    expect(result.accessionNumber).toBe("CT202600001");
    expect(result.visitId).toBe("E1");
    expect(result.appointmentState).toBe("REGISTERED");
    expect(result.examState).toBe("ARRIVED");
    expect((prisma as any).appointment.findFirst).toHaveBeenCalledWith({
      where: { id: "A1", tenantId: "default" },
    });
    expect((prisma as any).exam.findFirst).toHaveBeenCalledWith({
      where: { id: "E1", tenantId: "default" },
    });
    expect((prisma as any).appointment.update).toHaveBeenCalledWith({
      where: { id: "A1", tenantId: "default" },
      data: { state: "REGISTERED" },
    });
    expect((prisma as any).exam.update).toHaveBeenCalledWith({
      where: { id: "E1", tenantId: "default" },
      data: { state: "ARRIVED", arrivedAt: expect.any(Date) },
    });
    expect((prisma as any).auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        tenantId: "default",
        userId: "USER-1",
        action: "REGISTER",
        resource: "registration",
        resourceId: "E1",
      }),
    });
  });

  it("is idempotent when appointment and exam are already registered", async () => {
    const prisma = makePrisma({
      appointment: {
        findFirst: jest.fn().mockResolvedValue({
          id: "A1",
          patientId: "P1",
          examId: "E1",
          state: "REGISTERED",
        }),
      },
      exam: {
        findFirst: jest.fn().mockResolvedValue({
          id: "E1",
          patientId: "P1",
          state: "ARRIVED",
          accessionNumber: "CT202600001",
        }),
      },
    });
    const svc = new RegistrationService(prisma);
    const first = await svc.register(
      { appointmentId: "A1", patientId: "P1" },
      "USER-1",
    );
    const second = await svc.register(
      { appointmentId: "A1", patientId: "P1" },
      "USER-1",
    );
    expect(first.alreadyRegistered).toBe(true);
    expect(second.alreadyRegistered).toBe(true);
    expect(second.registrationNo).toBe("CT202600001");
    expect((prisma as any).appointment.update).not.toHaveBeenCalled();
    expect((prisma as any).exam.update).not.toHaveBeenCalled();
  });

  it("advances only the exam when the appointment is already REGISTERED", async () => {
    const prisma = makePrisma({
      appointment: {
        findFirst: jest.fn().mockResolvedValue({
          id: "A1",
          patientId: "P1",
          examId: "E1",
          state: "REGISTERED",
        }),
      },
      exam: {
        findFirst: jest.fn().mockResolvedValue({
          id: "E1",
          patientId: "P1",
          state: "SCHEDULED",
          accessionNumber: "CT202600001",
        }),
      },
    });
    const svc = new RegistrationService(prisma);
    const r = await svc.register(
      { appointmentId: "A1", patientId: "P1" },
      "USER-1",
    );
    expect(r.alreadyRegistered).toBe(false);
    expect((prisma as any).appointment.update).not.toHaveBeenCalled();
    expect((prisma as any).exam.update).toHaveBeenCalled();
  });

  it("rejects an appointment that belongs to another patient", async () => {
    const prisma = makePrisma({
      appointment: {
        findFirst: jest.fn().mockResolvedValue({
          id: "A1",
          patientId: "P-OTHER",
          examId: "E1",
          state: "SCHEDULED",
        }),
      },
    });
    const svc = new RegistrationService(prisma);
    await expect(
      svc.register({ appointmentId: "A1", patientId: "P1" }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("rejects an exam that belongs to another patient", async () => {
    const prisma = makePrisma({
      exam: {
        findFirst: jest.fn().mockResolvedValue({
          id: "E1",
          patientId: "P-OTHER",
          state: "SCHEDULED",
        }),
      },
    });
    const svc = new RegistrationService(prisma);
    await expect(
      svc.register({ examId: "E1", patientId: "P1" }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("enforces tenant scope and 404s for an appointment outside the tenant", async () => {
    const prisma = makePrisma({
      appointment: { findFirst: jest.fn().mockResolvedValue(null) },
    });
    const svc = new RegistrationService(prisma);
    await expect(
      svc.register({ appointmentId: "A-OTHER", patientId: "P1" }),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect((prisma as any).appointment.findFirst).toHaveBeenCalledWith({
      where: { id: "A-OTHER", tenantId: "default" },
    });
  });

  it("rejects a cancelled exam", async () => {
    const prisma = makePrisma({
      exam: {
        findFirst: jest.fn().mockResolvedValue({
          id: "E1",
          patientId: "P1",
          state: "CANCELLED",
        }),
      },
    });
    const svc = new RegistrationService(prisma);
    await expect(
      svc.register({ examId: "E1", patientId: "P1" }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("requires appointmentId or examId", async () => {
    const svc = new RegistrationService(makePrisma());
    await expect(svc.register({ patientId: "P1" })).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });
});

describe("RegistrationService candidates [G005 1C]", () => {
  it("returns tenant-scoped appointments and exams for the patient", async () => {
    const prisma = makePrisma({
      appointment: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: "A1",
            examId: "E1",
            modality: "CT",
            bodyPart: "胸部",
            scheduledAt: new Date("2026-12-07T08:00:00.000Z"),
            state: "SCHEDULED",
            priority: "ROUTINE",
          },
        ]),
      },
      exam: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: "E1",
            accessionNumber: "CT202600001",
            modality: "CT",
            bodyPart: "胸部",
            scheduledAt: new Date("2026-12-07T08:00:00.000Z"),
            state: "SCHEDULED",
          },
        ]),
      },
    });
    const svc = new RegistrationService(prisma);
    const r = await svc.getCandidates("P1");
    expect(r.source).toBe("db");
    expect(r.appointments[0]?.examId).toBe("E1");
    expect(r.appointments[0]?.accessionNumber).toBe("CT202600001");
    expect(r.exams[0]?.accessionNumber).toBe("CT202600001");
    expect((prisma as any).appointment.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          tenantId: "default",
          patientId: "P1",
        }),
      }),
    );
  });
});

describe("RegistrationService consent exam precision [G005 1C]", () => {
  it("writes consent to the exact exam passed by the frontend", async () => {
    const updateMany = jest.fn().mockResolvedValue({ count: 1 });
    const findFirst = jest.fn();
    const svc = new RegistrationService({
      exam: { updateMany, findFirst },
    } as never);
    const rec = await svc.recordConsent("VISIT-1", {
      examId: "E-EXACT",
      patientId: "P1",
      agreed: true,
    });
    expect(rec.examId).toBe("E-EXACT");
    expect(updateMany).toHaveBeenCalledWith({
      where: { id: "E-EXACT", tenantId: "default" },
      data: { consentStatus: "signed" },
    });
    expect(findFirst).not.toHaveBeenCalled();
  });

  it("does not guess the patient's latest exam when examId is missing", async () => {
    const updateMany = jest.fn().mockResolvedValue({ count: 0 });
    const findFirst = jest.fn();
    const svc = new RegistrationService({
      exam: { updateMany, findFirst },
    } as never);
    await svc.recordConsent("VISIT-2", { patientId: "P1", agreed: false });
    expect(updateMany).toHaveBeenCalledWith({
      where: { id: "VISIT-2", tenantId: "default" },
      data: { consentStatus: "refused" },
    });
    expect(findFirst).not.toHaveBeenCalled();
  });

  it("lists consent records by visit", async () => {
    const svc = new RegistrationService({} as never);
    await svc.recordConsent("VISIT-3", { examId: "E1", agreed: true });
    const list = svc.listConsents("VISIT-3");
    expect(list).toHaveLength(1);
    expect(list[0]?.examId).toBe("E1");
  });
});

describe("RegistrationService charge [G005 1C]", () => {
  it("uses the current patient instead of hashing the visit id", () => {
    const svc = new RegistrationService({} as never);
    const a = svc.getCharge("E-1", "P-REAL", "真实患者");
    expect(a.patientId).toBe("P-REAL");
    expect(a.patientName).toBe("真实患者");
    const b = svc.getCharge("E-2");
    expect(b.patientId).toBe("");
    expect(b.patientName).toBe("未知患者");
  });

  it("keeps the patient context when the same visit is loaded again", () => {
    const svc = new RegistrationService({} as never);
    svc.getCharge("E-1");
    const c = svc.getCharge("E-1", "P-REAL", "真实患者");
    expect(c.patientId).toBe("P-REAL");
    expect(c.patientName).toBe("真实患者");
  });

  it("supports quantity change and voiding with recomputed totals", () => {
    const svc = new RegistrationService({} as never);
    const charge = svc.getCharge("E-3", "P1", "张三");
    const code = charge.items[0]!.code;
    const qty = svc.updateChargeItem("E-3", code, { quantity: 3 });
    const item = qty.items.find((i) => i.code === code)!;
    expect(item.quantity).toBe(3);
    expect(item.amount).toBe(item.unitPrice * 3);
    const voided = svc.updateChargeItem("E-3", code, { voided: true });
    expect(voided.items.find((i) => i.code === code)?.voided).toBe(true);
    expect(voided.totalAmount).toBe(
      voided.items.filter((i) => !i.voided).reduce((a, i) => a + i.amount, 0),
    );
  });

  it("records the payment order id and supports refund", async () => {
    const svc = new RegistrationService({} as never);
    const charge = svc.getCharge("E-4", "P1", "张三");
    const paid = await svc.pay("E-4", {
      amount: charge.totalAmount,
      method: "WECHAT",
      paymentId: "PAY-1",
    });
    expect(paid.paymentOrderId).toBe("PAY-1");
    expect(paid.status).toBe("PAID");
    const refunded = svc.refundCharge("E-4", { amount: 10, reason: "test" });
    expect(refunded.refundedAmount).toBe(10);
    expect(refunded.paidAmount).toBe(paid.paidAmount - 10);
  });

  it("rejects paying more than the balance", async () => {
    const svc = new RegistrationService({} as never);
    const charge = svc.getCharge("E-5", "P1", "张三");
    await expect(
      svc.pay("E-5", { amount: charge.balance + 1 }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
