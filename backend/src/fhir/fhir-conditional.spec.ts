// [v3.0.6.33-1] FHIR conditional-create / conditional-update / PATCH (JSON Patch)
import {
  BadRequestException,
  INestApplication,
  NotFoundException,
  PreconditionFailedException,
} from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { FhirController } from "./fhir.controller";
import { FhirCapabilityService } from "./fhir-capability.service";
import { FhirService } from "./fhir.service";

const mockPatient = {
  id: "p1",
  tenantId: "default",
  name: "张三",
  gender: "MALE" as const,
  birthDate: new Date("1990-01-01"),
  idCard: "110101199001010000",
  phone: "13800001111",
  createdAt: new Date("2026-01-01T00:00:00Z"),
  updatedAt: new Date("2026-01-02T00:00:00Z"),
};

const mockDoctor = {
  id: "u1",
  tenantId: "default",
  username: "doctor_wang",
  fullName: "王芳",
  role: "DOCTOR" as const,
  title: "主治医师",
  department: "放射科",
  active: true,
  createdAt: new Date("2026-01-01T00:00:00Z"),
  updatedAt: new Date("2026-01-02T00:00:00Z"),
};

function makeService() {
  const prisma = {
    patient: {
      findFirst: jest.fn(async (): Promise<unknown> => mockPatient),
      findMany: jest.fn(async () => [] as unknown[]),
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => ({
        ...mockPatient,
        id: "p-new",
        ...data,
      })),
      update: jest.fn(async ({ data }: { data: Record<string, unknown> }) => ({
        ...mockPatient,
        ...data,
        updatedAt: new Date("2026-01-03T00:00:00Z"),
      })),
      deleteMany: jest.fn(async () => ({ count: 1 })),
    },
    user: {
      findFirst: jest.fn(async (): Promise<unknown> => mockDoctor),
      findMany: jest.fn(async () => [] as unknown[]),
    },
    fhirResource: {
      upsert: jest.fn(async () => ({ versionId: 1 })),
      updateMany: jest.fn(async () => ({ count: 1 })),
      findMany: jest.fn(async () => []),
    },
  };
  const queue = { addHl7Send: jest.fn() };
  const gateway = { push: jest.fn() };
  const svc = new FhirService(
    prisma as never,
    queue as never,
    gateway as never,
  );
  return { svc, prisma };
}

const createBody = {
  resourceType: "Patient" as const,
  name: [{ family: "李四", given: ["四"] }],
  gender: "male" as const,
};

describe("FhirService - conditional create", () => {
  it("If-None-Exist 未命中时正常创建", async () => {
    const { svc, prisma } = makeService();
    const result = await svc.conditionalCreatePatient(
      createBody,
      "identifier=NO-SUCH-ID",
    );
    expect(result.created).toBe(true);
    expect(prisma.patient.create).toHaveBeenCalledTimes(1);
    expect(prisma.patient.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          tenantId: "default",
          idCard: "NO-SUCH-ID",
        }),
        take: 2,
      }),
    );
  });

  it("If-None-Exist 命中 1 条时返回已有资源且不创建", async () => {
    const { svc, prisma } = makeService();
    prisma.patient.findMany.mockResolvedValue([mockPatient]);
    const result = await svc.conditionalCreatePatient(
      createBody,
      "identifier=110101199001010000",
    );
    expect(result.created).toBe(false);
    expect((result.resource as { id: string }).id).toBe("p1");
    expect(prisma.patient.create).not.toHaveBeenCalled();
  });

  it("If-None-Exist 命中多条时返回 412 OperationOutcome", async () => {
    const { svc, prisma } = makeService();
    prisma.patient.findMany.mockResolvedValue([
      mockPatient,
      { ...mockPatient, id: "p2" },
    ]);
    const error = await svc
      .conditionalCreatePatient(createBody, "name=张")
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(PreconditionFailedException);
    expect((error as PreconditionFailedException).getResponse()).toMatchObject({
      resourceType: "OperationOutcome",
      issue: [expect.objectContaining({ code: "multiple-matches" })],
    });
    expect(prisma.patient.create).not.toHaveBeenCalled();
  });

  it("未知搜索参数返回 400 OperationOutcome", async () => {
    const { svc } = makeService();
    const error = await svc
      .conditionalCreatePatient(createBody, "evil=1")
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(BadRequestException);
    expect((error as BadRequestException).getResponse()).toMatchObject({
      resourceType: "OperationOutcome",
    });
  });

  it("空 If-None-Exist 返回 400 而不是匹配全部", async () => {
    const { svc, prisma } = makeService();
    await expect(
      svc.conditionalCreatePatient(createBody, ""),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.patient.findMany).not.toHaveBeenCalled();
  });

  it("identifier 支持 system|value token 形式", async () => {
    const { svc, prisma } = makeService();
    await svc.conditionalCreatePatient(
      createBody,
      "identifier=http%3A%2F%2Fris.local%2Fmrn%7C110101199001010000",
    );
    expect(prisma.patient.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ idCard: "110101199001010000" }),
      }),
    );
  });
});

describe("FhirService - conditional update", () => {
  it("命中 1 条时更新该患者", async () => {
    const { svc, prisma } = makeService();
    prisma.patient.findMany.mockResolvedValue([mockPatient]);
    const result = await svc.conditionalUpdatePatient(
      { name: [{ family: "王五", given: ["五"] }] },
      "identifier=110101199001010000",
    );
    expect(result.created).toBe(false);
    expect(prisma.patient.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "p1", tenantId: "default" } }),
    );
  });

  it("未命中且请求体可创建时新建", async () => {
    const { svc, prisma } = makeService();
    const result = await svc.conditionalUpdatePatient(
      { name: [{ family: "王五", given: ["五"] }] },
      "identifier=NO-SUCH-ID",
    );
    expect(result.created).toBe(true);
    expect(prisma.patient.create).toHaveBeenCalledTimes(1);
  });

  it("未命中且缺少 name 时 400", async () => {
    const { svc } = makeService();
    await expect(
      svc.conditionalUpdatePatient({ gender: "female" }, "identifier=x"),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("命中多条时 412", async () => {
    const { svc, prisma } = makeService();
    prisma.patient.findMany.mockResolvedValue([
      mockPatient,
      { ...mockPatient, id: "p2" },
    ]);
    await expect(
      svc.conditionalUpdatePatient({ gender: "female" }, "name=张"),
    ).rejects.toBeInstanceOf(PreconditionFailedException);
  });
});

describe("FhirService - PATCH Patient (RFC 6902)", () => {
  it("replace 更新 phone 并写回 Patient 列", async () => {
    const { svc, prisma } = makeService();
    const result = await svc.patchPatient("p1", [
      { op: "replace", path: "/telecom/0/value", value: "13900002222" },
    ]);
    expect(prisma.patient.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "p1", tenantId: "default" },
        data: expect.objectContaining({ phone: "13900002222" }),
      }),
    );
    expect((result.telecom as Array<{ value: string }>)[0]?.value).toBe(
      "13900002222",
    );
    // 完整补丁结果写入 FhirResource 以便审计
    expect(prisma.fhirResource.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "p1", tenantId: "default" },
        data: expect.objectContaining({
          versionId: { increment: 1 },
        }),
      }),
    );
  });

  it("add / remove / move / copy / test 组合生效", async () => {
    const { svc, prisma } = makeService();
    const result = await svc.patchPatient("p1", [
      { op: "test", path: "/gender", value: "male" },
      { op: "add", path: "/active", value: true },
      { op: "copy", from: "/name/0/family", path: "/name/0/given/0" },
      { op: "move", from: "/telecom/0", path: "/telecom/-" },
      { op: "replace", path: "/birthDate", value: "1991-02-03" },
    ]);
    expect(prisma.patient.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          birthDate: new Date("1991-02-03"),
          phone: "13800001111",
        }),
      }),
    );
    expect(result.gender).toBe("male");
  });

  it("remove identifier 后 idCard 置空", async () => {
    const { svc, prisma } = makeService();
    await svc.patchPatient("p1", [{ op: "remove", path: "/identifier" }]);
    expect(prisma.patient.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ idCard: null }),
      }),
    );
  });

  it("非法 path 返回 400 OperationOutcome", async () => {
    const { svc } = makeService();
    const error = await svc
      .patchPatient("p1", [{ op: "replace", path: "/no/such/field", value: 1 }])
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(BadRequestException);
    expect((error as BadRequestException).getResponse()).toMatchObject({
      resourceType: "OperationOutcome",
      issue: [expect.objectContaining({ code: "invalid" })],
    });
  });

  it("test 失败返回 400 且不写库", async () => {
    const { svc, prisma } = makeService();
    await expect(
      svc.patchPatient("p1", [
        { op: "test", path: "/gender", value: "female" },
      ]),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.patient.update).not.toHaveBeenCalled();
  });

  it("请求体不是数组时 400", async () => {
    const { svc } = makeService();
    await expect(
      svc.patchPatient("p1", { resourceType: "Patient" }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("禁止修改资源 id / resourceType", async () => {
    const { svc } = makeService();
    await expect(
      svc.patchPatient("p1", [{ op: "replace", path: "/id", value: "p2" }]),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      svc.patchPatient("p1", [
        { op: "replace", path: "/resourceType", value: "Observation" },
      ]),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("无效 gender 返回 400", async () => {
    const { svc } = makeService();
    await expect(
      svc.patchPatient("p1", [
        { op: "replace", path: "/gender", value: "robot" },
      ]),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("患者不存在时 404", async () => {
    const { svc, prisma } = makeService();
    prisma.patient.findFirst.mockResolvedValue(null);
    await expect(
      svc.patchPatient("missing", [{ op: "remove", path: "/identifier" }]),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});

// [v3.0.6.35-1] DELETE /fhir/r4/Patient?<search> (conditional delete)
describe("FhirService - conditional delete", () => {
  it("命中 1 条时删除该患者", async () => {
    const { svc, prisma } = makeService();
    prisma.patient.findMany.mockResolvedValue([mockPatient]);
    const result = await svc.conditionalDeletePatient(
      "identifier=110101199001010000",
    );
    expect(prisma.patient.deleteMany).toHaveBeenCalledWith({
      where: { id: "p1", tenantId: "default" },
    });
    expect(result).toMatchObject({
      resourceType: "OperationOutcome",
      issue: [expect.objectContaining({ code: "deleted" })],
    });
  });

  it("未命中时返回 404 OperationOutcome 且不删除", async () => {
    const { svc, prisma } = makeService();
    prisma.patient.findMany.mockResolvedValue([]);
    const error = await svc
      .conditionalDeletePatient("identifier=NO-SUCH-ID")
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(NotFoundException);
    expect((error as NotFoundException).getResponse()).toMatchObject({
      resourceType: "OperationOutcome",
      issue: [expect.objectContaining({ code: "not-found" })],
    });
    expect(prisma.patient.deleteMany).not.toHaveBeenCalled();
  });

  it("命中多条时返回 412 OperationOutcome 且不删除", async () => {
    const { svc, prisma } = makeService();
    prisma.patient.findMany.mockResolvedValue([
      mockPatient,
      { ...mockPatient, id: "p2" },
    ]);
    const error = await svc
      .conditionalDeletePatient("name=张")
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(PreconditionFailedException);
    expect((error as PreconditionFailedException).getResponse()).toMatchObject({
      resourceType: "OperationOutcome",
      issue: [expect.objectContaining({ code: "multiple-matches" })],
    });
    expect(prisma.patient.deleteMany).not.toHaveBeenCalled();
  });

  it("非法参数返回 400 且不查询/不删除", async () => {
    const { svc, prisma } = makeService();
    await expect(svc.conditionalDeletePatient("evil=1")).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(svc.conditionalDeletePatient("")).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(prisma.patient.findMany).not.toHaveBeenCalled();
    expect(prisma.patient.deleteMany).not.toHaveBeenCalled();
  });
});

// [v3.0.6.35-1] Practitioner: User (临床人员) -> FHIR Practitioner
describe("FhirService - Practitioner", () => {
  it("read 返回 Practitioner 资源", async () => {
    const { svc, prisma } = makeService();
    const resource = await svc.readPractitioner("u1");
    expect(prisma.user.findFirst).toHaveBeenCalledWith({
      where: {
        id: "u1",
        tenantId: "default",
        role: { in: expect.arrayContaining(["DOCTOR"]) },
      },
    });
    expect(resource).toMatchObject({
      resourceType: "Practitioner",
      id: "u1",
      active: true,
      name: [{ use: "official", family: "王", given: ["芳"] }],
      identifier: expect.arrayContaining([
        { system: "http://ris.local/practitioner-id", value: "u1" },
        { system: "http://ris.local/username", value: "doctor_wang" },
      ]),
      qualification: [{ code: { text: "主治医师" } }],
    });
  });

  it("read 不存在时 404 OperationOutcome", async () => {
    const { svc, prisma } = makeService();
    prisma.user.findFirst.mockResolvedValue(null);
    const error = await svc
      .readPractitioner("missing")
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(NotFoundException);
    expect((error as NotFoundException).getResponse()).toMatchObject({
      resourceType: "OperationOutcome",
      issue: [expect.objectContaining({ code: "not-found" })],
    });
  });

  it("search 按 name / identifier / _count 构造查询并返回 Bundle", async () => {
    const { svc, prisma } = makeService();
    prisma.user.findMany.mockResolvedValue([mockDoctor]);
    const result = await svc.searchPractitioner({
      name: "王",
      identifier: "http://ris.local/username|doctor_wang",
      _count: "10",
    });
    expect(prisma.user.findMany).toHaveBeenCalledWith({
      where: expect.objectContaining({
        tenantId: "default",
        role: { in: expect.arrayContaining(["DOCTOR"]) },
        fullName: { contains: "王", mode: "insensitive" },
        username: "doctor_wang",
      }),
      take: 10,
    });
    expect(result).toMatchObject({
      resourceType: "Bundle",
      type: "searchset",
      total: 1,
    });
    expect(
      (
        result.entry as Array<{
          resource: Record<string, unknown>;
        }>
      )[0]?.resource.resourceType,
    ).toBe("Practitioner");
  });

  it("search 的 identifier 无 system 时按 id 或 username 匹配", async () => {
    const { svc, prisma } = makeService();
    await svc.searchPractitioner({ identifier: "doctor_wang" });
    expect(prisma.user.findMany).toHaveBeenCalledWith({
      where: expect.objectContaining({
        OR: [{ id: "doctor_wang" }, { username: "doctor_wang" }],
      }),
      take: 50,
    });
  });
});

describe("FhirController - conditional / PATCH HTTP 语义", () => {
  let app: INestApplication;
  const service = {
    createPatient: jest.fn(),
    conditionalCreatePatient: jest.fn(),
    conditionalUpdatePatient: jest.fn(),
    conditionalDeletePatient: jest.fn(),
    readPractitioner: jest.fn(),
    searchPractitioner: jest.fn(),
    patchPatient: jest.fn(),
  };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [FhirController],
      providers: [
        { provide: FhirService, useValue: service },
        { provide: FhirCapabilityService, useValue: {} },
      ],
    }).compile();
    app = module.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => jest.clearAllMocks());

  const patientBody = {
    resourceType: "Patient",
    name: [{ family: "张三", given: ["三"] }],
  };

  it("POST + If-None-Exist 命中时返回 200", async () => {
    service.conditionalCreatePatient.mockResolvedValue({
      created: false,
      resource: { resourceType: "Patient", id: "p1" },
    });
    const res = await request(app.getHttpServer())
      .post("/fhir/r4/Patient")
      .set("If-None-Exist", "identifier=x")
      .send(patientBody)
      .expect(200);
    expect(res.body.id).toBe("p1");
    expect(service.createPatient).not.toHaveBeenCalled();
  });

  it("POST + If-None-Exist 未命中时返回 201", async () => {
    service.conditionalCreatePatient.mockResolvedValue({
      created: true,
      resource: { resourceType: "Patient", id: "p2" },
    });
    await request(app.getHttpServer())
      .post("/fhir/r4/Patient")
      .set("If-None-Exist", "identifier=x")
      .send(patientBody)
      .expect(201);
  });

  it("PATCH application/json-patch+json 由控制器读取原始请求体", async () => {
    service.patchPatient.mockResolvedValue({
      resourceType: "Patient",
      id: "p1",
      gender: "female",
    });
    const ops = [{ op: "replace", path: "/gender", value: "female" }];
    const res = await request(app.getHttpServer())
      .patch("/fhir/r4/Patient/p1")
      .set("Content-Type", "application/json-patch+json")
      .send(JSON.stringify(ops))
      .expect(200);
    expect(service.patchPatient).toHaveBeenCalledWith("p1", ops);
    expect(res.body.gender).toBe("female");
  });

  it("PATCH 非法 JSON 返回 400 OperationOutcome", async () => {
    const res = await request(app.getHttpServer())
      .patch("/fhir/r4/Patient/p1")
      .set("Content-Type", "application/json-patch+json")
      .send("{not-json")
      .expect(400);
    expect(res.body.resourceType).toBe("OperationOutcome");
    expect(service.patchPatient).not.toHaveBeenCalled();
  });

  it("PUT ?search 命中返回 200, 新建返回 201", async () => {
    service.conditionalUpdatePatient.mockResolvedValueOnce({
      created: false,
      resource: { resourceType: "Patient", id: "p1" },
    });
    await request(app.getHttpServer())
      .put("/fhir/r4/Patient?identifier=x")
      .send({ gender: "female" })
      .expect(200);

    service.conditionalUpdatePatient.mockResolvedValueOnce({
      created: true,
      resource: { resourceType: "Patient", id: "p3" },
    });
    await request(app.getHttpServer())
      .put("/fhir/r4/Patient?identifier=y")
      .send({ name: [{ family: "新", given: [] }] })
      .expect(201);

    expect(service.conditionalUpdatePatient).toHaveBeenCalledWith(
      expect.anything(),
      "identifier=x",
    );
  });

  it("DELETE ?search 走条件删除并返回 200", async () => {
    service.conditionalDeletePatient.mockResolvedValue({
      resourceType: "OperationOutcome",
      issue: [{ severity: "information", code: "deleted" }],
    });
    const res = await request(app.getHttpServer())
      .delete("/fhir/r4/Patient?identifier=x")
      .expect(200);
    expect(service.conditionalDeletePatient).toHaveBeenCalledWith(
      "identifier=x",
    );
    expect(res.body.resourceType).toBe("OperationOutcome");
  });

  it("GET Practitioner/:id 与 GET Practitioner?name= 路由可达", async () => {
    service.readPractitioner.mockResolvedValue({
      resourceType: "Practitioner",
      id: "u1",
    });
    service.searchPractitioner.mockResolvedValue({
      resourceType: "Bundle",
      type: "searchset",
      total: 0,
      entry: [],
    });
    await request(app.getHttpServer())
      .get("/fhir/r4/Practitioner/u1")
      .expect(200);
    await request(app.getHttpServer())
      .get("/fhir/r4/Practitioner?name=%E7%8E%8B&_count=5")
      .expect(200);
    expect(service.readPractitioner).toHaveBeenCalledWith("u1");
    expect(service.searchPractitioner).toHaveBeenCalledWith({
      name: "王",
      identifier: undefined,
      _count: "5",
    });
  });
});
