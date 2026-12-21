// [v3.0.6.30-1] FHIR batch Bundle: 条目级独立执行, 失败不阻断其他条目。
import { BadRequestException } from "@nestjs/common";
import { FhirService } from "./fhir.service";

function makeService() {
  const prisma = {
    patient: {
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => ({
        id: "pat-batch-1",
        ...data,
        createdAt: new Date("2026-01-01"),
        updatedAt: new Date("2026-01-01"),
      })),
      findFirst: jest.fn(async () => ({
        id: "pat-batch-1",
        name: "张三",
        gender: "MALE",
        birthDate: null,
        idCard: null,
        phone: null,
        tenantId: "default",
      })),
      update: jest.fn(async ({ data }: { data: Record<string, unknown> }) => ({
        id: "pat-batch-1",
        ...data,
      })),
      deleteMany: jest.fn(async () => ({ count: 1 })),
    },
    fhirResource: {
      upsert: jest.fn(async () => ({ versionId: 1 })),
      findMany: jest.fn(async () => []),
    },
  };
  const queue = { add: jest.fn() };
  const gateway = { emit: jest.fn() };
  const svc = new FhirService(
    prisma as never,
    queue as never,
    gateway as never,
  );
  return { svc, prisma };
}

const patientResource = {
  resourceType: "Patient",
  name: [{ family: "张三", given: ["三"] }],
  gender: "male",
};

describe("FhirService.processBundle", () => {
  it("batch: 成功条目返回资源, 不支持条目返回 422 且不影响其他条目", async () => {
    const { svc } = makeService();
    const res = await svc.processBundle({
      resourceType: "Bundle",
      type: "batch",
      entry: [
        {
          resource: patientResource,
          request: { method: "POST", url: "Patient" },
        },
        { request: { method: "GET", url: "Unknown/1" } },
        { request: { method: "DELETE", url: "Patient/pat-batch-1" } },
      ],
    });
    expect(res.type).toBe("batch-response");
    expect(res.entry).toHaveLength(3);
    expect(res.entry[0]?.response?.status).toBe("201 Created");
    expect(res.entry[1]?.response?.status).toBe("422 Unprocessable Entity");
    expect(
      (res.entry[1]?.resource as { resourceType: string }).resourceType,
    ).toBe("OperationOutcome");
    expect(res.entry[2]?.response?.status).toBe("200 OK");
  });

  // [v3.0.6.34-1] transaction 已实现 (见 fhir-transaction.spec.ts);
  // 其他 Bundle.type 仍明确拒绝。
  it("collection 等不支持的 Bundle.type 抛出明确错误", async () => {
    const { svc } = makeService();
    await expect(
      svc.processBundle({ resourceType: "Bundle", type: "collection" }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("entry 内 Patient 资源不合法时只失败该条", async () => {
    const { svc } = makeService();
    const res = await svc.processBundle({
      resourceType: "Bundle",
      type: "batch",
      entry: [
        {
          resource: { resourceType: "Patient" },
          request: { method: "POST", url: "Patient" },
        },
      ],
    });
    expect(res.entry[0]?.response?.status).toBe("422 Unprocessable Entity");
  });
});
