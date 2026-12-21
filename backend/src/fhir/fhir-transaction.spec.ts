// [v3.0.6.34-1] FHIR transaction Bundle: 原子提交 / 任一条失败整体回滚 / transaction-response
import { BadRequestException, NotFoundException } from "@nestjs/common";
import { FhirService } from "./fhir.service";

type Row = Record<string, unknown>;

/**
 * 模拟 Prisma 事务语义:
 *   $transaction 回调内的读写先落在 committed 的 draft 副本上,
 *   回调成功才整体提交; 回调抛错则丢弃 draft (等价于数据库回滚)。
 */
function makeService() {
  const committed = {
    patients: new Map<string, Row>(),
    fhir: new Map<string, Row>(),
  };
  let seq = 0;
  let lastTx: ReturnType<typeof makeClient> | null = null;

  function makeClient(view: {
    patients: Map<string, Row>;
    fhir: Map<string, Row>;
  }) {
    return {
      patient: {
        create: jest.fn(async ({ data }: { data: Row }) => {
          const row: Row = {
            id: `pat-tx-${++seq}`,
            ...data,
            createdAt: new Date("2026-01-01T00:00:00Z"),
            updatedAt: new Date("2026-01-01T00:00:00Z"),
          };
          view.patients.set(String(row.id), row);
          return row;
        }),
        findFirst: jest.fn(
          async ({ where }: { where: { id: string } }) =>
            view.patients.get(where.id) ?? null,
        ),
        update: jest.fn(
          async ({ where, data }: { where: { id: string }; data: Row }) => {
            const row = { ...(view.patients.get(where.id) ?? {}), ...data };
            view.patients.set(where.id, row);
            return row;
          },
        ),
        deleteMany: jest.fn(async ({ where }: { where: { id: string } }) => {
          const existed = view.patients.delete(where.id);
          return { count: existed ? 1 : 0 };
        }),
      },
      fhirResource: {
        upsert: jest.fn(
          async ({
            where,
            create,
            update,
          }: {
            where: { id: string };
            create: Row;
            update: Row;
          }) => {
            const existing = view.fhir.get(where.id);
            const row = existing
              ? {
                  ...existing,
                  ...update,
                  versionId: Number(existing.versionId ?? 1) + 1,
                }
              : { ...create, versionId: 1 };
            view.fhir.set(where.id, row);
            return row;
          },
        ),
        findMany: jest.fn(async () => [] as Row[]),
      },
    };
  }

  const base = makeClient(committed);
  const prisma = {
    ...base,
    $transaction: jest.fn(
      async (fn: (tx: ReturnType<typeof makeClient>) => Promise<unknown>) => {
        const draft = {
          patients: new Map(committed.patients),
          fhir: new Map(committed.fhir),
        };
        const tx = makeClient(draft);
        lastTx = tx;
        const result = await fn(tx);
        committed.patients = draft.patients;
        committed.fhir = draft.fhir;
        return result;
      },
    ),
  };

  const svc = new FhirService(
    prisma as never,
    { addHl7Send: jest.fn() } as never,
    { push: jest.fn() } as never,
  );
  return {
    svc,
    prisma,
    committed,
    getLastTx: () => lastTx,
  };
}

const patientResource = (family: string) => ({
  resourceType: "Patient",
  name: [{ family, given: ["测"] }],
  gender: "male",
});

const diagnosticReportResource = {
  resourceType: "DiagnosticReport",
  status: "final",
  code: { coding: [{ system: "http://loinc.org", code: "18782-3" }] },
  subject: { reference: "Patient/ignored" },
};

describe("FhirService.processBundle - transaction (原子)", () => {
  it("成功事务: 多条 entry 全部生效, 返回 transaction-response + location", async () => {
    const { svc, prisma, committed } = makeService();
    const res = await svc.processBundle({
      resourceType: "Bundle",
      type: "transaction",
      entry: [
        {
          resource: patientResource("事务提交"),
          request: { method: "POST", url: "Patient" },
        },
        {
          resource: diagnosticReportResource,
          request: { method: "POST", url: "DiagnosticReport" },
        },
      ],
    } as never);

    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(res.type).toBe("transaction-response");
    expect(res.entry).toHaveLength(2);

    // transaction-response 结构: 每条 response.status + location
    expect(res.entry[0]?.response?.status).toBe("201 Created");
    expect(res.entry[0]?.response?.location).toMatch(/^Patient\/pat-tx-\d+$/);
    expect(
      (res.entry[0]?.resource as { resourceType?: string }).resourceType,
    ).toBe("Patient");
    expect(res.entry[1]?.response?.status).toBe("201 Created");
    expect(res.entry[1]?.response?.location).toMatch(
      /^DiagnosticReport\/[0-9a-f-]{36}$/,
    );

    // 全部写操作已提交 (Patient 行 + FhirResource: Patient/DiagnosticReport)
    expect(committed.patients.size).toBe(1);
    expect(committed.fhir.size).toBe(2);
  });

  it("失败事务: 一条失败 -> 全部回滚, 返回 OperationOutcome 而不是部分成功", async () => {
    const { svc, committed, getLastTx } = makeService();
    const error = await svc
      .processBundle({
        resourceType: "Bundle",
        type: "transaction",
        entry: [
          {
            resource: patientResource("应被回滚"),
            request: { method: "POST", url: "Patient" },
          },
          // 不支持的方法 -> 第 2 条失败
          { request: { method: "GET", url: "Unknown/1" } },
        ],
      } as never)
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(BadRequestException);
    const outcome = (error as BadRequestException).getResponse() as {
      resourceType: string;
      issue: Array<{ code: string; diagnostics?: string }>;
    };
    expect(outcome.resourceType).toBe("OperationOutcome");
    expect(outcome.issue[0]?.code).toBe("processing");
    expect(outcome.issue[0]?.diagnostics).toContain("Bundle.entry[1]");
    expect(outcome.issue[0]?.diagnostics).toContain("事务已回滚");

    // 第 1 条确实在事务内执行过, 但整体回滚后没有任何写入被提交
    expect(getLastTx()?.patient.create).toHaveBeenCalledTimes(1);
    expect(committed.patients.size).toBe(0);
    expect(committed.fhir.size).toBe(0);
  });

  it("事务内后续 entry 能看到前一条的写入 (同一 tx 客户端)", async () => {
    const { svc, committed } = makeService();
    const seeded = await svc.createPatient(patientResource("待改") as never);
    const id = String(seeded.id);

    const res = await svc.processBundle({
      resourceType: "Bundle",
      type: "transaction",
      entry: [
        {
          resource: { name: [{ family: "改名后", given: [] }] },
          request: { method: "PUT", url: `Patient/${id}` },
        },
        { request: { method: "DELETE", url: `Patient/${id}` } },
      ],
    } as never);

    expect(res.type).toBe("transaction-response");
    expect(res.entry[0]?.response?.status).toBe("200 OK");
    expect(res.entry[0]?.response?.location).toBe(`Patient/${id}`);
    expect(res.entry[1]?.response?.status).toBe("200 OK");
    // PUT 后 DELETE, 最终已无该患者
    expect(committed.patients.size).toBe(0);
  });

  it("找不到资源时回滚并映射为 404 OperationOutcome", async () => {
    const { svc, committed } = makeService();
    const error = await svc
      .processBundle({
        resourceType: "Bundle",
        type: "transaction",
        entry: [
          {
            resource: patientResource("先写"),
            request: { method: "POST", url: "Patient" },
          },
          {
            resource: { name: [{ family: "不存在", given: [] }] },
            request: { method: "PUT", url: "Patient/not-exist" },
          },
        ],
      } as never)
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(NotFoundException);
    expect((error as NotFoundException).getResponse()).toMatchObject({
      resourceType: "OperationOutcome",
    });
    expect(committed.patients.size).toBe(0);
  });

  it("相对路径与绝对 URL 均按 FHIR 规则解析", async () => {
    const { svc } = makeService();
    const res = await svc.processBundle({
      resourceType: "Bundle",
      type: "transaction",
      entry: [
        {
          resource: patientResource("绝对URL"),
          request: {
            method: "POST",
            url: "https://ris.example.com/fhir/r4/Patient",
          },
        },
        {
          resource: patientResource("前导斜杠"),
          request: { method: "POST", url: "/Patient" },
        },
      ],
    } as never);

    expect(res.entry).toHaveLength(2);
    expect(res.entry[0]?.response?.status).toBe("201 Created");
    expect(res.entry[1]?.response?.status).toBe("201 Created");
  });

  it("不支持的 Bundle.type 仍明确拒绝", async () => {
    const { svc } = makeService();
    const error = await svc
      .processBundle({ resourceType: "Bundle", type: "collection" } as never)
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(BadRequestException);
    expect((error as BadRequestException).getResponse()).toMatchObject({
      resourceType: "OperationOutcome",
    });
  });
});
