import { BadRequestException, NotFoundException } from "@nestjs/common";
import { tenantStorage } from "../../common/interceptors/tenant-context.interceptor";
import { TriageService } from "./triage.service";

const withTenant = async <T>(
  tenantId: string,
  fn: () => Promise<T>,
): Promise<T> => tenantStorage.run({ tenantId, enforce: false }, () => fn());

const exam = (over: Record<string, any> = {}) => ({
  id: "e1",
  tenantId: "t1",
  patientId: "p1",
  modality: "CT",
  bodyPart: "胸部",
  priority: "ROUTINE",
  state: "ARRIVED",
  arrivedAt: new Date("2026-08-05T01:00:00Z"),
  scheduledAt: new Date("2026-08-05T01:00:00Z"),
  createdAt: new Date("2026-08-05T00:30:00Z"),
  patient: { id: "p1", name: "张三" },
  ...over,
});

const makePrisma = (opts: { exams?: any[]; users?: any[] } = {}) => {
  const records: any[] = [];
  const exams = opts.exams ?? [exam()];
  const users = opts.users ?? [
    {
      id: "doc1",
      fullName: "李医生",
      role: "DOCTOR",
      active: true,
      tenantId: "t1",
    },
    {
      id: "nurse1",
      fullName: "王护士",
      role: "NURSE",
      active: true,
      tenantId: "t1",
    },
  ];
  let seq = 0;
  const prisma: any = {
    exam: {
      findFirst: jest.fn(async ({ where }: any) => {
        if (!where?.id) return null;
        return exams.find((e) => e.id === where.id) ?? null;
      }),
      findMany: jest.fn(async () =>
        exams.filter((e) => ["ARRIVED", "IN_PROGRESS"].includes(e.state)),
      ),
      update: jest.fn(async ({ where, data }: any) => {
        const row = exams.find((e) => e.id === where.id);
        if (!row) throw { code: "P2025" };
        Object.assign(row, data);
        return row;
      }),
    },
    user: {
      findFirst: jest.fn(async ({ where }: any) => {
        for (const u of users) {
          if (where?.id && u.id !== where.id) continue;
          if (where?.tenantId && u.tenantId !== where.tenantId) continue;
          if (where?.active !== undefined && u.active !== where.active)
            continue;
          if (where?.role?.in && !where.role.in.includes(u.role)) continue;
          if (typeof where?.role === "string" && u.role !== where.role)
            continue;
          return u;
        }
        return null;
      }),
    },
    triageRecord: {
      findMany: jest.fn(async () => [...records]),
      findFirst: jest.fn(async ({ where }: any) => {
        return (
          records.find(
            (r) =>
              (!where?.examId || r.examId === where.examId) &&
              (!where?.tenantId || r.tenantId === where.tenantId),
          ) ?? null
        );
      }),
      create: jest.fn(async ({ data }: any) => {
        const row = {
          ...data,
          id: `tr-${++seq}`,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        records.push(row);
        return row;
      }),
      update: jest.fn(async ({ where, data }: any) => {
        const row = records.find((r) => r.id === where.id);
        if (!row) throw { code: "P2025" };
        Object.assign(row, data);
        return row;
      }),
    },
  };
  return { prisma, records, exams };
};

const queueStub = () => ({ setPriority: jest.fn(async () => ({})) }) as any;

const input = (over: Record<string, any> = {}) => ({
  examId: "e1",
  patientId: "p1",
  patientName: "张三",
  examType: "CT 胸部",
  ...over,
});

describe("TriageService 真实到检/分诊", () => {
  it("getPending 合并 ARRIVED 检查与已有 triage_records", async () => {
    const { prisma, records } = makePrisma({
      exams: [
        exam({ id: "e1" }),
        exam({
          id: "e2",
          patientId: "p2",
          patient: { id: "p2", name: "李四" },
        }),
      ],
    });
    records.push({
      id: "tr-1",
      tenantId: "t1",
      examId: "e1",
      patientId: "p1",
      patientName: "张三",
      examType: "CT 胸部",
      score: 20,
      status: "PENDING",
      createdAt: new Date(),
    });
    const svc = new TriageService(prisma);
    const pending = await withTenant("t1", () => svc.getPending());
    expect(pending.map((p) => p.examId).sort()).toEqual(["e1", "e2"]);
    expect(pending.find((p) => p.examId === "e1")!.id).toBe("tr-1");
    expect(pending.find((p) => p.examId === "e2")!.id).toBe("exam-e2");
  });

  it("score 拒绝伪造 examId", async () => {
    const { prisma } = makePrisma();
    const svc = new TriageService(prisma);
    await expect(
      withTenant("t1", () => svc.score(input({ examId: "fake" }))),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it("score 拒绝 patientId 与检查不匹配", async () => {
    const { prisma } = makePrisma();
    const svc = new TriageService(prisma);
    await expect(
      withTenant("t1", () => svc.score(input({ patientId: "p2" }))),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("score 落库 ESI 并回写检查优先级", async () => {
    const { prisma, records, exams } = makePrisma();
    const svc = new TriageService(prisma, queueStub());
    const result = await withTenant("t1", () =>
      svc.score(
        input({
          symptoms: "脑出血",
          vitals: { systolicBp: 80, heartRate: 160 },
        }),
      ),
    );
    expect(result.esiLevel).toBe(1);
    expect(records).toHaveLength(1);
    expect(records[0].tenantId).toBe("t1");
    expect(records[0].esiLevel).toBe(1);
    expect(exams[0].priority).toBe("STAT");
  });

  it("assign 使用真实 User 医生, 不随机", async () => {
    const { prisma } = makePrisma();
    const svc = new TriageService(prisma);
    const result = await withTenant("t1", () => svc.assign(input()));
    expect(result.assignedDoctor).toBe("李医生");
  });

  it("assign 拒绝非医生用户", async () => {
    const { prisma } = makePrisma();
    const svc = new TriageService(prisma);
    await expect(
      withTenant("t1", () => svc.assign(input({ doctorId: "nurse1" }))),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("assignNurse 校验真实护士并持久化", async () => {
    const { prisma, records } = makePrisma();
    const svc = new TriageService(prisma);
    const result = await withTenant("t1", () =>
      svc.assignNurse("e1", "nurse1"),
    );
    expect(result.nurseName).toBe("王护士");
    expect(records[0].nurseId).toBe("nurse1");
    await expect(
      withTenant("t1", () => svc.assignNurse("e1", "doc1")),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
