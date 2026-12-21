// @vitest-environment node
/**
 * [v3.0.6.34-1] 演示 store 剩余分裂风险回归:
 *   - 统计端点按 canonical 'exams'/'patients' 派生 (w5MissingHandlers)
 *   - 登记/预约/影像对比/占用/患者门户/患者服务/临床路径的本地患者副本
 *     统一到 canonical, 本地种子仅兜底。
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { setupServer } from "msw/node";
import { initStore, create, get, list } from "../store";
import { w5MissingHandlers } from "../w5MissingHandlers";
import { w6RegHandlers } from "../w6RegHandlers";
import { w5ApptHandlers } from "../w5ApptHandlers";
import { imagingCompareHandlers } from "../imagingCompareHandlers";
import { occupancyHandlers } from "../occupancyHandlers";
import { patientPortalHandlers } from "../patientPortalHandlers";
import { w12PatientHandlers } from "../w12PatientHandlers";
import { shellBatch3Handlers } from "../shellBatch3Handlers";

type MockCollection = Parameters<typeof list>[0];
type Row = Record<string, unknown>;

const BASE = "http://localhost:5173/api/v1";

const getJson = async (path: string) => {
  const res = await fetch(`${BASE}${path}`);
  return { status: res.status, body: await res.json() };
};

const postJson = async (path: string, body?: unknown) => {
  const res = await fetch(`${BASE}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
};

beforeAll(async () => {
  // Node 无 location: 给相对路径 MSW handler 提供解析基准 (浏览器中由 window.location 提供)
  (globalThis as unknown as { location?: { href: string } }).location = {
    href: "http://localhost:5173/",
  };
  await initStore();
});

describe("w5MissingHandlers 统计端点按 canonical 派生", () => {
  const server = setupServer(...w5MissingHandlers);
  beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
  afterAll(() => server.close());

  it("/worklist/overview 与 canonical exams 一致", async () => {
    const { body } = await getJson("/worklist/overview");
    expect(body.total).toBe(list("exams" as MockCollection).length);
    expect(Object.keys(body.byStatus).length).toBeGreaterThan(0);
    expect(body.byModality.length).toBeGreaterThan(0);
    expect(body.byHour.length).toBeGreaterThan(0);
  });

  it("/exams/overview 与 /exams/by-modality 按 canonical 派生", async () => {
    const exams = list("exams" as MockCollection);
    const overview = await getJson("/exams/overview");
    expect(overview.body.total).toBe(exams.length);
    expect(Object.keys(overview.body.byState).length).toBeGreaterThan(0);
    const byModality = await getJson("/exams/by-modality");
    expect(byModality.body.items.length).toBeGreaterThan(0);
    expect(byModality.body.total).toBe(byModality.body.items.length);
    const trend = await getJson("/exams/daily-trend?days=30");
    expect(trend.body.items).toHaveLength(30);
  });

  it("/patients/overview 与年龄分布按 canonical patients 派生", async () => {
    const patients = list("patients" as MockCollection);
    const overview = await getJson("/patients/overview");
    expect(overview.body.total).toBe(patients.length);
    expect(Object.keys(overview.body.typeDistribution).length).toBeGreaterThan(
      0,
    );
    const ages = await getJson("/patients/age-distribution");
    expect(ages.body.total).toBe(patients.length);
    expect(ages.body.items).toHaveLength(4);
    expect(
      ages.body.items.reduce(
        (n: number, b: { count: number }) => n + b.count,
        0,
      ),
    ).toBe(patients.length);
  });

  it("/reports/overview · by-doctor · daily-trend 按 canonical 报告行派生", async () => {
    const overview = await getJson("/reports/overview");
    expect(overview.body.total).toBeGreaterThan(0);
    expect(Object.keys(overview.body.byStatus).length).toBeGreaterThan(0);
    expect(typeof overview.body.avgTurnaroundHours).toBe("number");
    const byDoctor = await getJson("/reports/by-doctor");
    expect(byDoctor.body.items.length).toBeGreaterThan(0);
    expect(byDoctor.body.total).toBe(byDoctor.body.items.length);
    const trend = await getJson("/reports/daily-trend?days=30");
    expect(trend.body.items).toHaveLength(30);
    expect(
      trend.body.items.every(
        (i: { created: number; published: number; signed: number }) =>
          typeof i.created === "number" &&
          typeof i.published === "number" &&
          typeof i.signed === "number",
      ),
    ).toBe(true);
  });
});

describe("w6RegHandlers 登记患者读 canonical", () => {
  const server = setupServer(...w6RegHandlers);
  beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
  afterAll(() => server.close());

  it("扫码命中 canonical 新建患者并标注 source=db", async () => {
    create("patients" as MockCollection, {
      id: "PAT-W6-T",
      name: "登记测试患者",
      gender: "男",
      birthDate: "1970-01-01",
      phone: "13911110001",
    });
    const { body } = await getJson("/registration/scan?code=PAT-W6-T");
    expect(body.data.source).toBe("db");
    expect(body.data.matched.patientId).toBe("PAT-W6-T");
    expect(body.data.matched.gender).toBe("MALE");
  });

  it("clinical-profile 读 canonical 患者", async () => {
    const { body } = await getJson("/patients/PAT-W6-T/clinical-profile");
    expect(body.data.patientId).toBe("PAT-W6-T");
    expect(body.data.source).toBe("seed");
  });

  it("本次可登记检查从 canonical exams 派生 (source=db)", async () => {
    create("exams" as MockCollection, {
      id: "EX-W6-T",
      patientId: "PAT-W6-T",
      patientName: "登记测试患者",
      accessionNumber: "ACC-W6-T",
      modality: "CT",
      bodyPart: "胸部",
      scheduledAt: "2026-12-21T08:00:00.000Z",
    });
    const { body } = await getJson(
      "/registration/candidates?patientId=PAT-W6-T",
    );
    expect(body.data.source).toBe("db");
    expect(body.data.exams[0].id).toBe("EX-W6-T");
    expect(body.data.appointments[0].id).toBe("APT-EX-W6-T");
  });
});

describe("w5ApptHandlers 机房/技师读 canonical", () => {
  const server = setupServer(...w5ApptHandlers);
  beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
  afterAll(() => server.close());

  it("机房列表来自 canonical devices", async () => {
    const devices = list<Row>("devices" as MockCollection);
    const { body } = await getJson("/appointments/rooms");
    expect(body.data).toHaveLength(devices.length);
    expect(body.data[0].id).toBe(devices[0]!.id);
  });

  it("技师列表来自 canonical doctors 中的技师", async () => {
    const techs = list<Row>("doctors" as MockCollection).filter((d) =>
      String(d.title ?? "").includes("技师"),
    );
    const { body } = await getJson("/appointments/technicians");
    expect(body.data).toHaveLength(techs.length);
    expect(body.data[0].id).toBe(techs[0]!.id);
  });
});

describe("imagingCompareHandlers 患者下拉读 canonical", () => {
  const server = setupServer(...imagingCompareHandlers);
  beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
  afterAll(() => server.close());

  it("canonical 新建患者+检查出现在下拉并可查检查", async () => {
    create("patients" as MockCollection, {
      id: "PAT-IC-T",
      name: "影像对比测试患者",
      gender: "女",
    });
    create("exams" as MockCollection, {
      id: "EX-IC-T",
      patientId: "PAT-IC-T",
      patientName: "影像对比测试患者",
      patientGender: "女",
      accessionNumber: "ACC-IC-T",
      modality: "CT",
      bodyPart: "胸部",
      examAt: "2026-12-20T09:00:00.000Z",
    });
    const { body } = await getJson(
      "/imaging-compare/patients?keyword=影像对比测试",
    );
    expect(
      body.data.some((p: { patientId: string }) => p.patientId === "PAT-IC-T"),
    ).toBe(true);
    const studies = await getJson("/imaging-compare/patients/PAT-IC-T/studies");
    expect(studies.body.data.source).toBe("db");
    expect(studies.body.data.studies[0].accessionNumber).toBe("ACC-IC-T");
  });

  it("无 canonical 检查的种子患者仍可读演示序列", async () => {
    const { body } = await getJson("/imaging-compare/patients/P1001/studies");
    expect(body.data.source).toBe("seed");
    expect(body.data.studies.length).toBeGreaterThan(0);
  });
});

describe("occupancyHandlers 患者名读 canonical", () => {
  const server = setupServer(...occupancyHandlers);
  beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
  afterAll(() => server.close());

  it("占用房间/队列患者名来自 canonical 患者池", async () => {
    const names = new Set(
      list<Row>("patients" as MockCollection).map((p) => String(p.name ?? "")),
    );
    const rooms = await getJson("/occupancy/rooms");
    for (const room of rooms.body as Array<{ currentPatient?: string }>) {
      if (room.currentPatient)
        expect(names.has(room.currentPatient)).toBe(true);
    }
    const queue = await getJson("/occupancy/queue/room-2");
    expect(queue.body.queue.length).toBeGreaterThan(0);
    for (const q of queue.body.queue as Array<{ patientName: string }>) {
      expect(names.has(q.patientName)).toBe(true);
    }
  });
});

describe("patientPortalHandlers 医生/报告读 canonical", () => {
  const server = setupServer(...patientPortalHandlers);
  beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
  afterAll(() => server.close());

  it("/mobile/doctors 来自 canonical doctors", async () => {
    const docs = list<Row>("doctors" as MockCollection)
      .filter((d) => !["技师", "护士", "护师"].includes(String(d.title ?? "")))
      .slice(0, 20);
    const { body } = await getJson("/patient-portal/mobile/doctors");
    expect(body.data).toHaveLength(docs.length);
    expect(body.data[0].id).toBe(docs[0]!.id);
  });

  it("门户报告详情可打开 canonical 新建报告", async () => {
    create("exams" as MockCollection, {
      id: "RPT-PORTAL-T",
      patientId: "PAT-PORTAL-T",
      reportId: "RPT-PORTAL-T",
      findings: "门户测试所见",
      impression: "门户测试结论",
      status: "PUBLISHED",
      examAt: new Date().toISOString(),
    });
    const { status, body } = await getJson(
      "/patient-portal/reports/RPT-PORTAL-T",
    );
    expect(status).toBe(200);
    expect(body.data.id).toBe("RPT-PORTAL-T");
    expect(body.data.impression).toBe("门户测试结论");
  });
});

describe("w12PatientHandlers 患者池读 canonical", () => {
  const server = setupServer(...w12PatientHandlers);
  beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
  afterAll(() => server.close());

  it("自助登记 identify 命中 canonical 新建患者 (source=db)", async () => {
    create("patients" as MockCollection, {
      id: "PAT-W12-T",
      name: "患者服务测试患者",
      gender: "女",
      phone: "13900001234",
    });
    const { body } = await postJson("/self-registration/identify", {
      name: "患者服务测试患者",
    });
    expect(body.data.matched.patientId).toBe("PAT-W12-T");
    expect(body.data.source).toBe("db");
  });

  it("自助登记 check-in 接受 canonical 患者", async () => {
    const { status } = await postJson("/self-registration/check-in", {
      patientId: "PAT-W12-T",
    });
    expect(status).toBe(200);
  });
});

describe("shellBatch3Handlers 临床路径入组写 canonical", () => {
  const server = setupServer(...shellBatch3Handlers);
  beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
  afterAll(() => server.close());

  it("入组/推进/退出写 canonical patient.pathwayEnrollment", async () => {
    create("patients" as MockCollection, {
      id: "PAT-PW-T",
      name: "路径测试患者",
    });
    const enroll = await postJson("/clinical-pathways/enroll", {
      patientName: "路径测试患者",
      pathwayName: "测试路径",
    });
    expect(enroll.status).toBe(201);
    const enrollmentId = enroll.body.data.id;
    expect(enrollmentId).toBe("PP-PAT-PW-T");
    const stored = get<Row>("patients" as MockCollection, "PAT-PW-T");
    expect(stored?.pathwayEnrollment).toBeTruthy();

    const rows = await getJson("/clinical-pathways/patients");
    expect(
      rows.body.data.some((r: { id: string }) => r.id === enrollmentId),
    ).toBe(true);

    const advance = await postJson(
      `/clinical-pathways/patients/${enrollmentId}/advance`,
    );
    expect(advance.body.data.step).toBe(2);

    const exit = await postJson(
      `/clinical-pathways/patients/${enrollmentId}/exit`,
    );
    expect(exit.body.data.deleted).toBe(true);
    expect(
      get<Row>("patients" as MockCollection, "PAT-PW-T")?.pathwayEnrollment,
    ).toBeFalsy();
  });
});
