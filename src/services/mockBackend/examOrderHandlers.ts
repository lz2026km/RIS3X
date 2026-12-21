import { http, HttpResponse, delay } from "msw";
import { create, get, list } from "./store";

const API_BASE =
  typeof process !== "undefined" && process.env.VITEST
    ? "http://localhost:5173/api/v1"
    : typeof window !== "undefined" && window.location?.origin
      ? window.location.origin + "/api/v1"
      : "http://localhost:5173/api/v1";

const ok = <T>(data: T, status = 200) =>
  HttpResponse.json({ success: true, data }, { status });
const fail = (message: string, status = 400) =>
  HttpResponse.json({ success: false, message }, { status });

interface MockExamOrder {
  id: string;
  patientId: string;
  patientName: string;
  accessionNumber: string | null;
  referringDept: string;
  referringDoctor: string;
  clinicalIndication: string;
  modality: string;
  bodyPart: string;
  laterality: string | null;
  priority: string;
  isContrast: boolean;
  status: string;
  appointmentId: string | null;
  examId: string | null;
  createdBy: string;
  cancelledBy: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  createdAt: string;
  updatedAt: string;
}

/** store 患者记录的已知字段 */
interface MockPatient {
  id: string;
  name?: string;
  gender?: string;
  birthDate?: string | null;
  idCard?: string | null;
  phone?: string | null;
}

/** POST /exam-orders 请求体 */
interface ExamOrderCreateBody {
  patientId?: string;
  accessionNumber?: string | null;
  referringDept: string;
  referringDoctor: string;
  clinicalIndication: string;
  modality: string;
  bodyPart: string;
  laterality?: string | null;
  priority?: string;
  isContrast?: boolean;
}

/** 按同一 key 写入, 保留各字段自身类型 (原动态下标赋值的类型安全版) */
function assignField<K extends keyof MockExamOrder>(
  target: MockExamOrder,
  key: K,
  value: MockExamOrder[K],
): void {
  target[key] = value;
}

const accessionCounters: Record<string, number> = {};

const normalizeModality = (modality: string): string =>
  (modality || "XX")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 4) || "XX";

const formatAccession = (mod: string, seq: number, year: number): string => {
  const body = `${mod}${year}${String(seq).padStart(5, "0")}`;
  let sum = 0;
  for (let i = 0; i < body.length; i += 1) {
    const c = body[i]!;
    sum += (/[0-9]/.test(c) ? Number(c) : c.charCodeAt(0) % 10) * ((i % 2) + 1);
  }
  return `${body}${sum % 10}`;
};

const nextAccession = (modality: string): string => {
  const mod = normalizeModality(modality);
  const year = new Date().getFullYear();
  const key = `${mod}-${year}`;
  const seq = (accessionCounters[key] ?? 0) + 1;
  accessionCounters[key] = seq;
  return formatAccession(mod, seq, year);
};

let orders: MockExamOrder[] | null = null;
let seq = 0;

const seedTemplates: Array<
  Partial<MockExamOrder> & { modality: string; bodyPart: string }
> = [
  {
    modality: "CT",
    bodyPart: "胸部",
    priority: "STAT",
    isContrast: true,
    status: "PENDING",
    referringDept: "急诊科",
    referringDoctor: "张医生",
    clinicalIndication: "胸痛伴呼吸困难, 排除主动脉夹层",
  },
  {
    modality: "MR",
    bodyPart: "头颅",
    priority: "URGENT",
    status: "PENDING",
    referringDept: "神经内科",
    referringDoctor: "李医生",
    clinicalIndication: "突发头痛, 排除颅内出血",
  },
  {
    modality: "DR",
    bodyPart: "胸部",
    priority: "ROUTINE",
    status: "PENDING",
    referringDept: "呼吸内科",
    referringDoctor: "王医生",
    clinicalIndication: "咳嗽两周, 除外肺部感染",
  },
  {
    modality: "CT",
    bodyPart: "腹部",
    priority: "ROUTINE",
    status: "SCHEDULED",
    referringDept: "消化内科",
    referringDoctor: "赵医生",
    clinicalIndication: "腹痛待查, 排除胆系结石",
  },
  {
    modality: "MR",
    bodyPart: "膝关节",
    priority: "URGENT",
    status: "SCHEDULED",
    referringDept: "骨科",
    referringDoctor: "陈医生",
    clinicalIndication: "运动损伤后膝关节肿痛",
  },
  {
    modality: "CT",
    bodyPart: "头颅",
    priority: "STAT",
    status: "REGISTERED",
    referringDept: "神经外科",
    referringDoctor: "刘医生",
    clinicalIndication: "外伤后意识障碍, 排除颅内血肿",
  },
  {
    modality: "DR",
    bodyPart: "腰椎",
    priority: "ROUTINE",
    status: "CANCELLED",
    referringDept: "骨科",
    referringDoctor: "陈医生",
    clinicalIndication: "慢性腰痛",
    cancelReason: "患者改约其他医院",
  },
  {
    modality: "US",
    bodyPart: "腹部",
    priority: "ROUTINE",
    status: "PENDING",
    referringDept: "消化内科",
    referringDoctor: "赵医生",
    clinicalIndication: "右上腹不适, 胆囊结石待排",
  },
  {
    modality: "CT",
    bodyPart: "胸部",
    priority: "ROUTINE",
    status: "SCHEDULED",
    referringDept: "体检中心",
    referringDoctor: "孙医生",
    clinicalIndication: "健康体检, 低剂量胸部筛查",
  },
  {
    modality: "MR",
    bodyPart: "颈椎",
    priority: "URGENT",
    status: "CANCELLED",
    referringDept: "康复科",
    referringDoctor: "周医生",
    clinicalIndication: "上肢麻木伴颈部疼痛",
    cancelReason: "患者未到检",
  },
  {
    modality: "MG",
    bodyPart: "乳腺",
    priority: "ROUTINE",
    status: "PENDING",
    referringDept: "乳腺外科",
    referringDoctor: "吴医生",
    clinicalIndication: "左乳结节随访",
  },
  {
    modality: "DSA",
    bodyPart: "头颅",
    priority: "STAT",
    status: "PENDING",
    isContrast: true,
    referringDept: "神经外科",
    referringDoctor: "刘医生",
    clinicalIndication: "蛛网膜下腔出血, 拟行脑血管造影",
  },
];

const ensureSeeded = (): MockExamOrder[] => {
  if (orders) return orders;
  const patients = list<MockPatient>("patients");
  const now = Date.now();
  orders = seedTemplates.map((tpl, i) => {
    const p = patients[i % Math.max(1, patients.length)] ?? {
      id: `P-DEMO-${String(i + 1).padStart(3, "0")}`,
      name: `演示患者${i + 1}`,
    };
    const scheduled = tpl.status === "SCHEDULED" || tpl.status === "REGISTERED";
    const createdAt = new Date(now - i * 8 * 3600 * 1000).toISOString();
    return {
      id: `EO-SEED-${String(i + 1).padStart(3, "0")}`,
      patientId: p.id,
      patientName: p.name ?? "",
      accessionNumber: scheduled ? nextAccession(tpl.modality) : null,
      referringDept: tpl.referringDept ?? "放射科",
      referringDoctor: tpl.referringDoctor ?? "医师",
      clinicalIndication: tpl.clinicalIndication ?? "",
      modality: tpl.modality,
      bodyPart: tpl.bodyPart,
      laterality: null,
      priority: tpl.priority ?? "ROUTINE",
      isContrast: tpl.isContrast ?? false,
      status: tpl.status ?? "PENDING",
      appointmentId: scheduled ? `APT-SEED-${i + 1}` : null,
      examId: scheduled ? `EXAM-SEED-${i + 1}` : null,
      createdBy: "A001",
      cancelledBy: tpl.status === "CANCELLED" ? "A001" : null,
      cancelledAt:
        tpl.status === "CANCELLED"
          ? new Date(now - i * 3600 * 1000).toISOString()
          : null,
      cancelReason: tpl.cancelReason ?? null,
      createdAt,
      updatedAt: createdAt,
    };
  });
  seq = orders.length;
  return orders;
};

const withPatient = (order: MockExamOrder) => {
  const p = get<MockPatient>("patients", order.patientId);
  return {
    ...order,
    patient: p
      ? {
          id: p.id,
          name: p.name,
          gender: p.gender,
          birthDate: p.birthDate ?? null,
          idCard: p.idCard ?? null,
          phone: p.phone ?? null,
        }
      : null,
    patientName: p?.name ?? order.patientName ?? "",
  };
};

const findOrder = (id?: string) =>
  ensureSeeded().find((o) => o.id === String(id ?? ""));

export const examOrderHandlers = [
  http.get(`${API_BASE}/exam-orders`, async ({ request }) => {
    await delay(60);
    const url = new URL(request.url);
    const skip = Number(url.searchParams.get("skip") ?? 0);
    const take = Number(url.searchParams.get("take") ?? 50);
    const status = url.searchParams.get("status");
    const patientId = url.searchParams.get("patientId");
    const modality = url.searchParams.get("modality");
    let all = ensureSeeded();
    if (status) all = all.filter((o) => o.status === status);
    if (patientId) all = all.filter((o) => o.patientId === patientId);
    if (modality) all = all.filter((o) => o.modality === modality);
    const sorted = [...all].sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt),
    );
    return ok({
      items: sorted.slice(skip, skip + take).map(withPatient),
      total: sorted.length,
    });
  }),

  http.post(`${API_BASE}/exam-orders`, async ({ request }) => {
    const body = (await request.json()) as ExamOrderCreateBody;
    const patient = get<MockPatient>("patients", String(body.patientId ?? ""));
    if (!patient) return fail(`患者不存在: ${body.patientId}`, 400);
    const now = new Date().toISOString();
    const order: MockExamOrder = {
      id: `EO-${Date.now()}-${++seq}`,
      patientId: patient.id,
      patientName: patient.name ?? "",
      accessionNumber: body.accessionNumber ?? null,
      referringDept: body.referringDept,
      referringDoctor: body.referringDoctor,
      clinicalIndication: body.clinicalIndication,
      modality: body.modality,
      bodyPart: body.bodyPart,
      laterality: body.laterality ?? null,
      priority: body.priority ?? "ROUTINE",
      isContrast: !!body.isContrast,
      status: "PENDING",
      appointmentId: null,
      examId: null,
      createdBy: "A001",
      cancelledBy: null,
      cancelledAt: null,
      cancelReason: null,
      createdAt: now,
      updatedAt: now,
    };
    ensureSeeded().unshift(order);
    return ok(withPatient(order), 201);
  }),

  http.get(`${API_BASE}/exam-orders/:id`, async ({ params }) => {
    const order = findOrder(params.id as string);
    if (!order) return fail(`ExamOrder ${params.id} not found`, 404);
    return ok(withPatient(order));
  }),

  http.patch(`${API_BASE}/exam-orders/:id`, async ({ params, request }) => {
    const order = findOrder(params.id as string);
    if (!order) return fail(`ExamOrder ${params.id} not found`, 404);
    if (order.status === "CANCELLED") return fail("已取消申请单不可修改", 400);
    const body = (await request.json()) as Partial<MockExamOrder>;
    const fields = [
      "referringDept",
      "referringDoctor",
      "clinicalIndication",
      "modality",
      "bodyPart",
      "laterality",
      "priority",
      "isContrast",
    ] as const;
    for (const key of fields) {
      const value = body[key];
      if (value !== undefined) assignField(order, key, value);
    }
    order.updatedAt = new Date().toISOString();
    return ok(withPatient(order));
  }),

  http.post(
    `${API_BASE}/exam-orders/:id/cancel`,
    async ({ params, request }) => {
      const order = findOrder(params.id as string);
      if (!order) return fail(`ExamOrder ${params.id} not found`, 404);
      if (order.status === "CANCELLED") return ok(withPatient(order));
      if (order.status === "REGISTERED")
        return fail("已登记申请单不可直接取消", 400);
      const body = (await request.json().catch(() => ({}))) as {
        reason?: string | null;
      };
      order.status = "CANCELLED";
      order.cancelledAt = new Date().toISOString();
      order.cancelledBy = "A001";
      order.cancelReason = body?.reason ?? null;
      order.updatedAt = order.cancelledAt;
      return ok(withPatient(order));
    },
  ),

  http.post(
    `${API_BASE}/exam-orders/:id/schedule`,
    async ({ params, request }) => {
      const order = findOrder(params.id as string);
      if (!order) return fail(`ExamOrder ${params.id} not found`, 404);
      if (order.status !== "PENDING")
        return fail(
          `申请单 ${order.id} 状态为 ${order.status}, 仅 PENDING 可预约`,
          400,
        );
      const body = (await request.json()) as {
        deviceId?: string;
        startAt?: string;
      };
      if (!body?.deviceId || !body?.startAt)
        return fail("deviceId/startAt 为必填", 400);
      order.accessionNumber = nextAccession(order.modality);
      order.status = "SCHEDULED";
      order.appointmentId = `APT-${Date.now()}`;
      const examId = `EX-${Date.now()}`;
      create("exams", {
        id: examId,
        reportId: examId,
        accessionNumber: order.accessionNumber,
        patientId: order.patientId,
        patientName: order.patientName,
        modality: order.modality,
        bodyPart: order.bodyPart,
        status: "已预约",
        state: "SCHEDULED",
        scheduledAt: body.startAt,
        examDate: String(body.startAt).slice(0, 10),
        priority: order.priority,
        referringDept: order.referringDept,
        clinicalIndication: order.clinicalIndication,
        isContrastExam: order.isContrast,
        deviceId: body.deviceId,
        createdAt: new Date().toISOString(),
      });
      order.examId = examId;
      order.updatedAt = new Date().toISOString();
      return ok(withPatient(order));
    },
  ),

  http.get(`${API_BASE}/appointments/accession/peek`, async ({ request }) => {
    const url = new URL(request.url);
    const mod = normalizeModality(url.searchParams.get("modality") ?? "CT");
    const year = Number(
      url.searchParams.get("year") ?? new Date().getFullYear(),
    );
    const seqNext = (accessionCounters[`${mod}-${year}`] ?? 0) + 1;
    return ok({ accessionNumber: formatAccession(mod, seqNext, year) });
  }),
];
