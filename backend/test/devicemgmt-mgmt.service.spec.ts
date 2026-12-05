import { Test } from "@nestjs/testing";
import { DeviceMgmtService } from "../src/devicemgmt/devicemgmt.service";
import { PrismaService } from "../src/prisma/prisma.service";

describe("DeviceMgmtService", () => {
  let svc: DeviceMgmtService;
  let prisma: any;

  const row = { id: "x1", createdAt: new Date(), updatedAt: new Date() };

  const mockPrisma = {
    device: { findMany: jest.fn(), findFirst: jest.fn(), update: jest.fn() },
    auditLog: { findMany: jest.fn(), create: jest.fn(), update: jest.fn() },
    adverseEvent: { findMany: jest.fn(), create: jest.fn() },
  };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      providers: [
        DeviceMgmtService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();
    svc = module.get(DeviceMgmtService);
    prisma = module.get(PrismaService);
  });

  beforeEach(() => jest.clearAllMocks());

  it("lists and gets equipment lifecycle", async () => {
    mockPrisma.device.findMany.mockResolvedValue([row]);
    const listed = await svc.listEquipmentLifecycle();
    expect(listed.items).toHaveLength(1);
    expect(listed.total).toBe(1);

    mockPrisma.device.findFirst.mockResolvedValue(row);
    const found = await svc.getEquipmentLifecycle("x1");
    expect(found!.id).toBe("x1");

    mockPrisma.device.findFirst.mockResolvedValue(null);
    const missing = await svc.getEquipmentLifecycle("nope");
    expect(missing).toBeNull();
  });

  it("updates equipment lifecycle", async () => {
    mockPrisma.device.findFirst.mockResolvedValue(row);
    mockPrisma.device.update.mockResolvedValue(row);
    const r = await svc.updateEquipmentLifecycle("x1", {
      status: "MAINTENANCE",
      tenantId: "other-tenant",
    });
    expect(r.id).toBe("x1");
    expect(mockPrisma.device.update).toHaveBeenCalledWith({
      where: { id: "x1", tenantId: "default" },
      data: { state: "MAINTENANCE" },
    });
  });

  it("maps retirement request and approval to state RETIRED", async () => {
    mockPrisma.device.findFirst.mockResolvedValue({
      ...row,
      state: "IDLE",
      retirementStatus: "NONE",
    });
    mockPrisma.device.update.mockResolvedValue({
      id: "x1",
      state: "IDLE",
      retirementStatus: "PENDING",
    });
    const requested = await svc.requestRetirement("x1", {
      reason: "超过使用年限",
    });
    expect(requested.retirementStatus).toBe("PENDING");
    expect(mockPrisma.device.update).toHaveBeenCalledWith({
      where: { id: "x1", tenantId: "default" },
      data: expect.objectContaining({
        retirementStatus: "PENDING",
        retiredReason: "超过使用年限",
      }),
    });

    mockPrisma.device.findFirst.mockResolvedValue({
      ...row,
      state: "IDLE",
      retirementStatus: "PENDING",
    });
    mockPrisma.device.update.mockResolvedValue({
      id: "x1",
      state: "RETIRED",
      retirementStatus: "APPROVED",
    });
    const approved = await svc.approveRetirement("x1", {
      approved: true,
      approvedBy: "admin",
    });
    expect(approved.retirementStatus).toBe("APPROVED");
    expect(mockPrisma.device.update).toHaveBeenCalledWith({
      where: { id: "x1", tenantId: "default" },
      data: expect.objectContaining({
        state: "RETIRED",
        retirementStatus: "APPROVED",
      }),
    });
  });

  it("refuses to approve a retirement with no pending request", async () => {
    mockPrisma.device.findFirst.mockResolvedValue({
      ...row,
      state: "IDLE",
      retirementStatus: "NONE",
    });
    await expect(
      svc.approveRetirement("x1", { approved: true }),
    ).rejects.toThrow();
  });

  it("lists, gets and updates devices", async () => {
    mockPrisma.device.findMany.mockResolvedValue([row]);
    expect((await svc.listDevices()).items).toHaveLength(1);

    mockPrisma.device.findFirst.mockResolvedValue(row);
    expect((await svc.getDevice("x1"))!.id).toBe("x1");
    mockPrisma.device.findFirst.mockResolvedValue(null);
    expect(await svc.getDevice("nope")).toBeNull();

    mockPrisma.device.findFirst.mockResolvedValue(row);
    mockPrisma.device.update.mockResolvedValue(row);
    const r = await svc.updateDevice("x1", { name: "CT-2" });
    expect(r.id).toBe("x1");
    expect(mockPrisma.device.update).toHaveBeenCalledWith({
      where: { id: "x1", tenantId: "default" },
      data: { name: "CT-2" },
    });
  });

  it("lists and reports device faults", async () => {
    mockPrisma.auditLog.findMany.mockResolvedValue([row]);
    expect((await svc.listDeviceFaults()).items).toHaveLength(1);
    expect(mockPrisma.auditLog.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          resource: "device-fault",
          tenantId: "default",
        }),
      }),
    );

    mockPrisma.auditLog.create.mockResolvedValue(row);
    const r = await svc.reportDeviceFault({
      level: "HIGH",
      message: "overheat",
    });
    expect(r.id).toBe("x1");
    expect(mockPrisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: "REPORT",
          resource: "device-fault",
        }),
      }),
    );
  });

  it("lists and adds materials", async () => {
    mockPrisma.auditLog.findMany.mockResolvedValue([]);
    expect((await svc.listMaterials()).items).toEqual([]);
    mockPrisma.auditLog.create.mockResolvedValue(row);
    const r = await svc.addMaterial({ name: "造影剂" });
    expect(r.id).toBe("x1");
    expect(mockPrisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: "ADD",
          resource: "device-material",
        }),
      }),
    );
  });

  it("tracks dose records", async () => {
    mockPrisma.auditLog.findMany.mockResolvedValue([row]);
    expect((await svc.getDoseTracking()).items).toHaveLength(1);
    mockPrisma.auditLog.create.mockResolvedValue(row);
    const r = await svc.recordDose({ dlp: 320 });
    expect(r.id).toBe("x1");
    expect(mockPrisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: "RECORD",
          resource: "dose-tracking",
        }),
      }),
    );
  });

  it("lists and reports adverse reactions", async () => {
    mockPrisma.adverseEvent.findMany.mockResolvedValue([row]);
    expect((await svc.listAdverseReactions()).items).toHaveLength(1);

    mockPrisma.adverseEvent.create.mockResolvedValue(row);
    const r = await svc.reportAdverseReaction({
      eventType: "ALLERGY",
      severity: "SEVERE",
      description: "rash",
      department: "放射科",
      reportedBy: "nurse",
    });
    expect(r.id).toBe("x1");
    expect(mockPrisma.adverseEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          eventType: "CONTRAST_REACTION",
          severity: "SEVERE",
        }),
      }),
    );

    mockPrisma.adverseEvent.create.mockResolvedValue(row);
    await svc.reportAdverseReaction({});
    expect(mockPrisma.adverseEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          eventType: "CONTRAST_REACTION",
          severity: "MINOR",
        }),
      }),
    );
  });

  it("manages contrast inventory and quality", async () => {
    mockPrisma.auditLog.findMany.mockResolvedValue([row]);
    expect((await svc.getInjectionWorkstation()).items).toHaveLength(1);
    expect((await svc.getContrastInventory()).items).toHaveLength(1);

    mockPrisma.auditLog.update.mockResolvedValue(row);
    const r = await svc.updateContrastInventory("x1", { stock: 10 });
    expect(r.id).toBe("x1");
    expect(mockPrisma.auditLog.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "x1", tenantId: "default" },
        data: { detail: { stock: 10 } },
      }),
    );

    expect((await svc.getContrastQuality()).items).toHaveLength(1);
  });
});
