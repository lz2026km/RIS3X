/**
 * [v3.0.6.17-3] PACS Admin 真实存储 / C-ECHO / cleanup spec
 */
import { PacsAdminService } from "./pacs-admin.service";

const makeConfig = (): any => ({
  get: jest.fn((key: string, fallback?: unknown) =>
    key === "DICOM_STORAGE_DIR" ? "dicom-test" : fallback,
  ),
});

const makeStorage = (): any => ({
  name: "fake",
  get: jest.fn(),
  put: jest.fn(),
  delete: jest.fn().mockResolvedValue(undefined),
  list: jest.fn().mockResolvedValue({
    keys: [
      {
        key: "orphan.dcm",
        size: 50,
        lastModified: new Date(Date.now() - 2 * 3600 * 1000),
      },
    ],
    isTruncated: false,
  }),
  stat: jest.fn(),
  testConnection: jest.fn(),
});

const makePrisma = (): any => ({
  dicomInstance: {
    findMany: jest.fn().mockResolvedValue([
      {
        studyInstanceUid: "ST1",
        seriesInstanceUid: "S1",
        sizeBytes: 100,
        modality: "CT",
        createdAt: new Date(),
        storagePath: "a.dcm",
      },
      {
        studyInstanceUid: "ST1",
        seriesInstanceUid: "S2",
        sizeBytes: 200,
        modality: "CT",
        createdAt: new Date(),
        storagePath: "b.dcm",
      },
    ]),
  },
  auditLog: { create: jest.fn().mockResolvedValue({}) },
});

describe("PacsAdminService 真实数据 (v3.0.6.17-3)", () => {
  it("listStorage: 来自真实实例聚合 (usedBytes=300, studyCount=1)", async () => {
    const svc = new PacsAdminService(makePrisma(), makeConfig(), makeStorage());
    const groups = await svc.listStorage();
    expect(groups).toHaveLength(1);
    expect(groups[0]!.usedBytes).toBe(300);
    expect(groups[0]!.studyCount).toBe(1);
    expect(groups[0]!.source).toBe("storage");
  });

  it("listArchives: sizeBytes 来自存储对象求和, 归档状态来自 Storage Commitment", async () => {
    const dicom: any = {
      listStorageCommitments: jest
        .fn()
        .mockResolvedValue([
          {
            transactionUid: "2.25.1",
            studyUids: ["ST1"],
            status: "COMMITTED",
            requestedAt: "",
            updatedAt: "",
            source: "manual",
          },
        ]),
    };
    const svc = new PacsAdminService(
      makePrisma(),
      makeConfig(),
      makeStorage(),
      dicom,
    );
    const archives = await svc.listArchives();
    expect(archives).toHaveLength(1);
    expect(archives[0]!.sizeBytes).toBe(300);
    expect(archives[0]!.instanceCount).toBe(2);
    expect(archives[0]!.status).toBe("archived");
    expect(archives[0]!.commitmentStatus).toBe("COMMITTED");
  });

  it("listArchives: 无 Storage Commitment 时不显示已归档", async () => {
    const svc = new PacsAdminService(makePrisma(), makeConfig(), makeStorage());
    const archives = await svc.listArchives();
    expect(archives[0]!.status).toBe("restoring");
    expect(archives[0]!.commitmentStatus).toBe("UNKNOWN");
  });

  it("testNode: 无 DIMSE 服务时返回失败而不是假成功", async () => {
    const prisma = makePrisma();
    prisma.device = { findMany: jest.fn().mockResolvedValue([]) };
    const svc = new PacsAdminService(prisma, makeConfig(), makeStorage());
    const result = await svc.testNode("NODE-01");
    expect(result.success).toBe(false);
    expect(result.message).toContain("DIMSE");
  });

  it("testNode: 使用 C-ECHO 真实状态码", async () => {
    const prisma = makePrisma();
    prisma.device = { findMany: jest.fn().mockResolvedValue([]) };
    const dicom: any = {
      cEcho: jest
        .fn()
        .mockResolvedValue({
          statusCode: 0,
          message: "C-ECHO-RSP: Success",
          pingMs: 12,
        }),
    };
    const svc = new PacsAdminService(
      prisma,
      makeConfig(),
      makeStorage(),
      dicom,
    );
    const result = await svc.testNode("NODE-01");
    expect(result.success).toBe(true);
    expect(result.latencyMs).toBe(12);
    expect(dicom.cEcho).toHaveBeenCalledWith(
      expect.objectContaining({ calledAeTitle: "PACS-CT1" }),
    );
  });

  it("cleanupStorage: 默认 dry-run 不谎报释放空间", async () => {
    const storage = makeStorage();
    const svc = new PacsAdminService(makePrisma(), makeConfig(), storage);
    const result = await svc.cleanupStorage();
    expect(result.dryRun).toBe(true);
    expect(result.freedBytes).toBe(0);
    expect(result.deletedCount).toBe(0);
    expect(result.candidates).toBe(1);
    expect(storage.delete).not.toHaveBeenCalled();
  });

  it("cleanupStorage: dryRun=false 时真实删除未引用对象", async () => {
    const storage = makeStorage();
    const svc = new PacsAdminService(makePrisma(), makeConfig(), storage);
    const result = await svc.cleanupStorage(false);
    expect(result.dryRun).toBe(false);
    expect(result.deletedCount).toBe(1);
    expect(result.freedBytes).toBe(50);
    expect(storage.delete).toHaveBeenCalledWith("orphan.dcm");
  });

  it("cleanupStorage: DB 无任何引用时拒绝删除", async () => {
    const prisma = makePrisma();
    prisma.dicomInstance.findMany.mockResolvedValue([]);
    const storage = makeStorage();
    const svc = new PacsAdminService(prisma, makeConfig(), storage);
    const result = await svc.cleanupStorage(false);
    expect(result.dryRun).toBe(true);
    expect(result.deletedCount).toBe(0);
    expect(storage.delete).not.toHaveBeenCalled();
  });
});
