// @vitest-environment node
/**
 * [v3.0.6.36-1] 患者服务链路统一回归:
 *   1. w12PatientHandlers 的演示种子 (微信绑定用户/支付订单/通知日志/满意度应答/
 *      自助登记队列) 改为惰性初始化并以 canonical 'patients' 优先: canonical 新增
 *      患者后, 各演示域读路径都能看到该患者。
 *   2. 患者门户医生电话来自数据字段 DoctorMaster.phone (canonical 'doctors'),
 *      不再由门户按医生 id 派生。
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { setupServer } from "msw/node";
import { initStore, create, update, list, resetStore } from "../store";
import { w12PatientHandlers, wechatHandlers } from "../w12PatientHandlers";
import { patientPortalHandlers } from "../patientPortalHandlers";
import { DOCTOR_MASTER } from "../../../data/master";

type MockCollection = Parameters<typeof list>[0];

const BASE = "http://localhost:5173/api/v1";

// canonical 新增患者 (演示池按最新在前, 新增患者位于池首)
const NEW_PATIENT = {
  id: "PAT-W12-UNIFIED",
  name: "患者服务统一测试",
  gender: "女",
  phone: "13900001234",
  idCard: "110101199001011234",
};

const getJson = async (path: string) => {
  const res = await fetch(`${BASE}${path}`);
  return { status: res.status, body: (await res.json()) as any };
};

const postJson = async (path: string, body?: unknown) => {
  const res = await fetch(`${BASE}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, body: (await res.json()) as any };
};

const server = setupServer(
  ...wechatHandlers,
  ...w12PatientHandlers,
  ...patientPortalHandlers,
);

beforeAll(async () => {
  // Node 无 location: 给相对路径 MSW handler 提供解析基准 (浏览器中由 window.location 提供)
  (globalThis as unknown as { location?: { href: string } }).location = {
    href: "http://localhost:5173/",
  };
  await initStore();
  create("patients" as MockCollection, NEW_PATIENT as { id: string });
  server.listen({ onUnhandledRequest: "error" });
});

afterAll(async () => {
  server.close();
  // 还原共享的 fake IndexedDB, 避免本文件写入的演示患者/医生影响后续测试文件的「刷新恢复」用例
  await resetStore();
});

describe("w12PatientHandlers 演示种子随 canonical 患者同步", () => {
  it("微信绑定用户列表包含 canonical 新增患者", async () => {
    const { status, body } = await getJson("/wechat/users");
    expect(status).toBe(200);
    expect(
      body.data.items.some(
        (u: { boundPatientId?: string }) => u.boundPatientId === NEW_PATIENT.id,
      ),
    ).toBe(true);
  });

  it("支付订单列表包含 canonical 新增患者", async () => {
    const { status, body } = await getJson("/payment/orders");
    expect(status).toBe(200);
    expect(
      body.data.items.some(
        (o: { patientId?: string }) => o.patientId === NEW_PATIENT.id,
      ),
    ).toBe(true);
  });

  it("通知投递日志包含 canonical 新增患者", async () => {
    const { status, body } = await getJson("/notification-channel/logs");
    expect(status).toBe(200);
    expect(
      body.data.items.some(
        (l: { patientId?: string }) => l.patientId === NEW_PATIENT.id,
      ),
    ).toBe(true);
  });

  it("满意度应答包含 canonical 新增患者", async () => {
    const { status, body } = await getJson("/satisfaction/responses");
    expect(status).toBe(200);
    expect(
      body.data.items.some(
        (r: { patientId?: string }) => r.patientId === NEW_PATIENT.id,
      ),
    ).toBe(true);
  });

  it("自助登记 identify/队列/问卷读路径都能看到 canonical 新增患者", async () => {
    const identify = await postJson("/self-registration/identify", {
      name: NEW_PATIENT.name,
    });
    expect(identify.status).toBe(200);
    expect(identify.body.data.matched.patientId).toBe(NEW_PATIENT.id);
    expect(identify.body.data.source).toBe("db");

    const queue = await getJson("/self-registration/queue/CT");
    expect(
      queue.body.data.items.some(
        (q: { patientId?: string }) => q.patientId === NEW_PATIENT.id,
      ),
    ).toBe(true);

    const questionnaire = await getJson(
      `/self-registration/questionnaire/${NEW_PATIENT.id}`,
    );
    expect(questionnaire.body.data.patientId).toBe(NEW_PATIENT.id);
  });
});

describe("patientPortalHandlers 医生电话来自数据字段", () => {
  it("/mobile/doctors 电话等于 DoctorMaster.phone", async () => {
    const { status, body } = await getJson("/patient-portal/mobile/doctors");
    expect(status).toBe(200);
    expect(body.data.length).toBeGreaterThan(0);
    for (const doc of body.data as Array<{ id: string; phone: string }>) {
      expect(doc.phone).toMatch(/^1\d{10}$/);
      const master = DOCTOR_MASTER.find((d) => d.id === doc.id);
      if (master) expect(doc.phone).toBe(master.phone);
    }
  });

  it("canonical 医生电话被修改后门户直接读到新值", async () => {
    update<{ id: string; phone?: string }>(
      "doctors" as MockCollection,
      "D001",
      { phone: "13911112222" },
    );
    const { body } = await getJson("/patient-portal/mobile/doctors");
    const d001 = (body.data as Array<{ id: string; phone: string }>).find(
      (d) => d.id === "D001",
    );
    expect(d001?.phone).toBe("13911112222");
  });
});
