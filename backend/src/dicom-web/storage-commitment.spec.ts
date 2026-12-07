/**
 * [v3.0.6.22-3B] STOW/C-STORE 成功后自动触发 Storage Commitment
 * 无配置 AE 时保持 PENDING/UNKNOWN, 不得伪造 COMMITTED。
 */
import { DicomWebService } from "./dicom-web.service";
import { DicomDimseService } from "../dicom-dimse/dicom-dimse.service";

const makeWebService = (dimse?: unknown) => {
  const prisma = {
    dicomInstance: {
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => ({
        id: "I1",
        ...data,
      })),
    },
  } as never;
  const config = { get: jest.fn().mockReturnValue(undefined) } as never;
  return new DicomWebService(prisma, config, undefined, dimse as never);
};

const dimseConfig = (values: Record<string, string>) =>
  ({
    get: jest.fn((key: string, fallback?: string) => values[key] ?? fallback),
  }) as never;

describe("Storage Commitment auto trigger", () => {
  it("STOW 入库成功后调用 DIMSE 的 Storage Commitment (按 study)", async () => {
    const maybe = jest.fn().mockResolvedValue({ status: "PENDING" });
    const svc = makeWebService({ maybeRequestStorageCommitment: maybe });
    await svc.storeInstance(
      "ST1",
      "SE1",
      "SOP1",
      "CT",
      "1.2.840.10008.5.1.4.1.1.2",
      10,
      "a/b.dcm",
    );
    expect(maybe).toHaveBeenCalledWith(["ST1"]);
  });

  it("未注入 DIMSE 服务时 STOW 仍成功入库", async () => {
    const svc = makeWebService();
    const row = await svc.storeInstance(
      "ST1",
      "SE1",
      "SOP1",
      "CT",
      "1.2.840.10008.5.1.4.1.1.2",
      10,
      "a/b.dcm",
    );
    expect(row.id).toBe("I1");
  });

  it("无配置 AE → 不发起事务, 不写 COMMITTED", async () => {
    const auditCreate = jest.fn().mockResolvedValue({});
    const prisma = {
      auditLog: { create: auditCreate },
      dicomInstance: { findMany: jest.fn().mockResolvedValue([]) },
    } as never;
    const service = new DicomDimseService(prisma, dimseConfig({}), undefined);
    const result = await service.maybeRequestStorageCommitment(["ST1"]);
    expect(result).toBeNull();
    expect(auditCreate).not.toHaveBeenCalled();
  });

  it("有配置 AE → 发起事务, 状态为 PENDING 并写审计", async () => {
    const auditCreate = jest.fn().mockResolvedValue({});
    const prisma = {
      auditLog: { create: auditCreate },
      dicomInstance: { findMany: jest.fn().mockResolvedValue([]) },
    } as never;
    const service = new DicomDimseService(
      prisma,
      dimseConfig({ STORAGE_COMMITMENT_AE: "ARCHIVE_SCP" }),
      undefined,
    );
    const result = await service.maybeRequestStorageCommitment(["ST1"]);
    expect(["PENDING", "UNKNOWN"]).toContain(result?.status);
    expect(result?.status).not.toBe("COMMITTED");
    expect(result?.remoteAe).toBe("ARCHIVE_SCP");
    expect(auditCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: "STORAGE_COMMITMENT_REQUEST",
          resourceId: result?.transactionUid,
        }),
      }),
    );
  });
});
