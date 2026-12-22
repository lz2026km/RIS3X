// [G005 W6] 登记工作站 + 分诊深度 MSW handlers (确定性 seed, 无随机)
// 覆盖: /registration/scan | candidates | register | :visitId/prep-confirm | consent | charge | pay
//       /patients/:id/clinical-profile (GET/PATCH)
//       /triage/re-triage | /triage/nurse
// 必须注册在 handlers 数组最前 (避免被既有 /patients/:id 等参数路由拦截)。
import { http, HttpResponse, delay } from "msw";
// [v3.0.6.34-1] 患者数据统一: 登记页读 canonical 'patients', 本地 SEED_PATIENTS 仅兜底
import {
  findMany as storeFindMany,
  get as storeGet,
  list as storeList,
} from "./store";

const API = "/api/v1";

type IdType = "ID_CARD" | "PASSPORT" | "OFFICER_CARD" | "BIRTH_CERT" | "OTHER";
type IsolationFlag = "NONE" | "CONTACT" | "DROPLET" | "AIRBORNE" | "PROTECTIVE";
type PregnancyStatus =
  "NONE" | "PREGNANT" | "UNKNOWN" | "NOT_APPLICABLE" | "POSTPARTUM";

interface AllergyCode {
  code: string;
  display: string;
  severity?: string;
  reaction?: string;
}
interface Vitals {
  systolicBp?: number;
  diastolicBp?: number;
  heartRate?: number;
  temperature?: number;
  spo2?: number;
  respiratoryRate?: number;
  measuredAt?: string;
}
interface Renal {
  egfr?: number;
  creatinine?: number;
  egfrSource?: string;
  measuredAt?: string;
}
interface Patient {
  patientId: string;
  name: string;
  gender: "MALE" | "FEMALE" | "OTHER";
  birthDate: string;
  age: number;
  idType: IdType;
  documentNo: string;
  empiId: string;
  insuranceNo?: string;
  phone?: string;
  isolationFlag: IsolationFlag;
  structuredAllergyCodes: AllergyCode[];
  pregnancyStatus: PregnancyStatus;
  renalFunction: Renal;
  vitals: Vitals;
}

function hash(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const SEED_PATIENTS: Patient[] = [
  {
    patientId: "P100001",
    name: "张伟",
    gender: "MALE",
    birthDate: "1968-03-12",
    age: 58,
    idType: "ID_CARD",
    documentNo: "110101196803120011",
    empiId: "EMPI-000001",
    insuranceNo: "YB-1101010001",
    phone: "13800001001",
    isolationFlag: "NONE",
    structuredAllergyCodes: [
      {
        code: "373255001",
        display: "碘对比剂过敏",
        severity: "MODERATE",
        reaction: "皮疹/瘙痒",
      },
    ],
    pregnancyStatus: "NOT_APPLICABLE",
    renalFunction: {
      egfr: 78,
      creatinine: 92,
      egfrSource: "LIS",
      measuredAt: "2026-08-07T07:30:00.000Z",
    },
    vitals: {
      systolicBp: 158,
      diastolicBp: 92,
      heartRate: 88,
      temperature: 36.8,
      spo2: 96,
      respiratoryRate: 18,
      measuredAt: "2026-08-07T08:40:00.000Z",
    },
  },
  {
    patientId: "P100002",
    name: "李娜",
    gender: "FEMALE",
    birthDate: "1992-11-05",
    age: 33,
    idType: "ID_CARD",
    documentNo: "110101199211050028",
    empiId: "EMPI-000002",
    insuranceNo: "YB-1101010002",
    phone: "13800001002",
    isolationFlag: "CONTACT",
    structuredAllergyCodes: [],
    pregnancyStatus: "PREGNANT",
    renalFunction: {
      egfr: 102,
      creatinine: 61,
      egfrSource: "CALCULATED",
      measuredAt: "2026-08-07T08:10:00.000Z",
    },
    vitals: {
      systolicBp: 112,
      diastolicBp: 70,
      heartRate: 96,
      temperature: 36.6,
      spo2: 99,
      respiratoryRate: 16,
      measuredAt: "2026-08-07T08:42:00.000Z",
    },
  },
  {
    patientId: "P100003",
    name: "王芳",
    gender: "FEMALE",
    birthDate: "1974-06-20",
    age: 52,
    idType: "PASSPORT",
    documentNo: "E12345678",
    empiId: "EMPI-000003",
    insuranceNo: "YB-1101010003",
    phone: "13800001003",
    isolationFlag: "NONE",
    structuredAllergyCodes: [
      {
        code: "294595009",
        display: "青霉素过敏",
        severity: "MILD",
        reaction: "皮疹",
      },
    ],
    pregnancyStatus: "NOT_APPLICABLE",
    renalFunction: {
      egfr: 68,
      creatinine: 88,
      egfrSource: "MANUAL",
      measuredAt: "2026-08-06T09:00:00.000Z",
    },
    vitals: {
      systolicBp: 132,
      diastolicBp: 84,
      heartRate: 76,
      temperature: 36.5,
      spo2: 97,
      respiratoryRate: 17,
      measuredAt: "2026-08-07T08:20:00.000Z",
    },
  },
  {
    patientId: "P100004",
    name: "陈杰",
    gender: "MALE",
    birthDate: "1986-01-30",
    age: 40,
    idType: "ID_CARD",
    documentNo: "110101198601300037",
    empiId: "EMPI-000004",
    insuranceNo: "YB-1101010004",
    phone: "13800001004",
    isolationFlag: "DROPLET",
    structuredAllergyCodes: [],
    pregnancyStatus: "NOT_APPLICABLE",
    renalFunction: {
      egfr: 41,
      creatinine: 152,
      egfrSource: "LIS",
      measuredAt: "2026-08-07T07:50:00.000Z",
    },
    vitals: {
      systolicBp: 176,
      diastolicBp: 104,
      heartRate: 118,
      temperature: 38.4,
      spo2: 92,
      respiratoryRate: 24,
      measuredAt: "2026-08-07T08:44:00.000Z",
    },
  },
];

// ─────────────────────────────────────────────────────────────────────────────
// [v3.0.6.34-1] 患者数据统一 (SEED_PATIENTS → canonical 'patients')
//   读路径: canonical 'patients' 优先, 本地 SEED_PATIENTS 仅作缺省兜底
//           (canonical 无匹配时演示仍可用); 写路径 (临床档案 PATCH) 见
//           clinicalProfiles, 属于登记会话的演示态, 不回写患者主数据。
//   canonical 患者字段口径为 PatientMaster / POST /patients, 与登记视图不同,
//   由 toRegistrationPatient 做只读映射。
// ─────────────────────────────────────────────────────────────────────────────
type CanonicalRecord = Record<string, unknown>;

function canonicalGender(raw: unknown): Patient["gender"] {
  const g = String(raw ?? "").toUpperCase();
  if (g === "男" || g === "MALE" || g === "M") return "MALE";
  if (g === "女" || g === "FEMALE" || g === "F") return "FEMALE";
  return "OTHER";
}

/** canonical 患者 → 登记视图 (只读映射, 缺失字段按 id 确定性派生演示值) */
function toRegistrationPatient(p: CanonicalRecord): Patient {
  const patientId = String(p.id ?? "");
  const h = hash(patientId);
  const gender = canonicalGender(p.gender);
  const birthYear = Number(String(p.birthDate ?? "").slice(0, 4));
  const age =
    Number(p.age) ||
    (Number.isFinite(birthYear) && birthYear > 1900
      ? new Date().getFullYear() - birthYear
      : 0);
  return {
    patientId,
    name: String(p.name ?? "未知患者"),
    gender,
    birthDate: String(p.birthDate ?? ""),
    age,
    idType: "ID_CARD",
    documentNo: String(p.idCard ?? p.documentNo ?? ""),
    empiId: String(
      p.empiId ?? `EMPI-${patientId.replace(/\D/g, "").padStart(6, "0")}`,
    ),
    insuranceNo: typeof p.insuranceNo === "string" ? p.insuranceNo : undefined,
    phone: p.phone ? String(p.phone) : undefined,
    isolationFlag: "NONE",
    structuredAllergyCodes: [],
    pregnancyStatus:
      gender === "FEMALE"
        ? age > 55
          ? "NOT_APPLICABLE"
          : "UNKNOWN"
        : "NOT_APPLICABLE",
    renalFunction: {
      egfr: 55 + (h % 60),
      creatinine: 70 + (h % 60),
      egfrSource: h % 2 === 0 ? "LIS" : "MANUAL",
    },
    vitals: {
      systolicBp: 108 + (h % 70),
      diastolicBp: 66 + (h % 30),
      heartRate: 58 + (h % 50),
      temperature: 36 + (h % 15) / 10,
      spo2: 93 + (h % 8),
      respiratoryRate: 14 + (h % 10),
    },
  };
}

function matchesScanCode(p: Patient, code: string): boolean {
  const lower = code.toLowerCase();
  return (
    p.patientId.toLowerCase() === lower ||
    p.empiId.toLowerCase() === lower ||
    p.documentNo.toLowerCase() === lower ||
    (p.insuranceNo ?? "").toLowerCase() === lower ||
    (p.phone ?? "") === code ||
    p.name.includes(code)
  );
}

/** canonical 优先检索; 无命中时回退本地演示种子 (source 标注真实来源) */
function scanPatients(code: string): {
  hits: Patient[];
  source: "db" | "seed";
} {
  const lower = code.toLowerCase();
  try {
    const rows = storeFindMany<CanonicalRecord>(
      "patients",
      (p) =>
        String(p.id ?? "").toLowerCase() === lower ||
        String(p.idCard ?? "").toLowerCase() === lower ||
        String(p.phone ?? "") === code ||
        String(p.name ?? "").includes(code),
    );
    if (rows.length > 0) {
      return {
        hits: rows.slice(0, 20).map(toRegistrationPatient),
        source: "db",
      };
    }
  } catch {
    /* store 未就绪: 回退种子 */
  }
  return {
    hits: SEED_PATIENTS.filter((p) => matchesScanCode(p, code)),
    source: "seed",
  };
}

/** canonical 患者姓名优先, 本地种子兜底 */
function patientNameOf(patientId: string): string | undefined {
  try {
    const row = storeGet<CanonicalRecord>("patients", patientId);
    if (row?.name) return String(row.name);
  } catch {
    /* store 未就绪 */
  }
  return SEED_PATIENTS.find((p) => p.patientId === patientId)?.name;
}

const DEFAULT_PREP = [
  {
    key: "identity",
    label: "患者身份双标识核对 (姓名 + 证件号)",
    required: true,
  },
  { key: "order", label: "申请单与检查项目核对", required: true },
  { key: "consent", label: "知情同意已签署", required: true },
  { key: "allergy", label: "过敏史 / 对比剂禁忌评估", required: true },
  { key: "pregnancy", label: "育龄女性妊娠状态确认", required: true },
  { key: "renal", label: "肾功能 (eGFR) 评估", required: false },
  { key: "isolation", label: "隔离 / 感染防护确认", required: false },
  {
    key: "prep",
    label: "检查前准备 (禁食/肠道准备/金属物品)",
    required: false,
  },
  { key: "barcode", label: "条码 / 腕带打印", required: false },
];

interface DemoEncounterSeed {
  appointmentId: string;
  examId: string;
  accessionNumber: string;
  modality: string;
  bodyPart: string;
  scheduledAt: string;
}

const DEMO_ENCOUNTERS: Record<string, DemoEncounterSeed[]> = {
  P100001: [
    {
      appointmentId: "APT-2026-0001",
      examId: "EXM-2026-0001",
      accessionNumber: "CT202600001",
      modality: "CT",
      bodyPart: "胸部",
      scheduledAt: "2026-12-07T08:30:00.000Z",
    },
    {
      appointmentId: "APT-2026-0005",
      examId: "EXM-2026-0005",
      accessionNumber: "CT202600005",
      modality: "CT",
      bodyPart: "头颅",
      scheduledAt: "2026-12-08T09:00:00.000Z",
    },
  ],
  P100002: [
    {
      appointmentId: "APT-2026-0002",
      examId: "EXM-2026-0002",
      accessionNumber: "MR202600002",
      modality: "MR",
      bodyPart: "颅脑",
      scheduledAt: "2026-12-07T09:10:00.000Z",
    },
  ],
  P100003: [
    {
      appointmentId: "APT-2026-0003",
      examId: "EXM-2026-0003",
      accessionNumber: "DR202600003",
      modality: "DR",
      bodyPart: "腰椎",
      scheduledAt: "2026-12-07T10:00:00.000Z",
    },
  ],
  P100004: [
    {
      appointmentId: "APT-2026-0004",
      examId: "EXM-2026-0004",
      accessionNumber: "CT202600004",
      modality: "CT",
      bodyPart: "腹部",
      scheduledAt: "2026-12-07T10:30:00.000Z",
    },
  ],
};

interface EncounterState {
  appointmentState: string;
  examState: string;
}

const encounterStates = new Map<string, EncounterState>();

function encounterState(appointmentId: string): EncounterState {
  const existing = encounterStates.get(appointmentId);
  if (existing) return existing;
  const next: EncounterState = {
    appointmentState: "SCHEDULED",
    examState: "SCHEDULED",
  };
  encounterStates.set(appointmentId, next);
  return next;
}

// [v3.0.6.34-1] 本次可登记检查统一: 优先从 canonical 'exams' 按患者派生
//   (通过 POST /exams 或主流程新建的检查可直接登记), 无则回退 DEMO_ENCOUNTERS 演示种子。
function canonicalEncounters(patientId: string): DemoEncounterSeed[] {
  try {
    return storeList<CanonicalRecord>("exams")
      .filter((e) => String(e.patientId ?? "") === patientId)
      .slice(0, 10)
      .map((e, i) => {
        const id = String(e.id ?? e.reportId ?? `EXM-${i + 1}`);
        return {
          appointmentId: `APT-${id}`,
          examId: id,
          accessionNumber: String(e.accessionNumber ?? e.accessionNo ?? id),
          modality: String(e.modality ?? "CT"),
          bodyPart: String(e.bodyPart ?? ""),
          scheduledAt: String(
            e.scheduledAt ??
              e.examAt ??
              e.createdAt ??
              new Date().toISOString(),
          ),
        };
      });
  } catch {
    return [];
  }
}

function encountersFor(patientId: string) {
  const canonical = canonicalEncounters(patientId);
  const source =
    canonical.length > 0 ? canonical : (DEMO_ENCOUNTERS[patientId] ?? []);
  return source.map((e) => ({
    ...e,
    patientId,
    ...encounterState(e.appointmentId),
  }));
}

function encounterSource(patientId: string): "db" | "seed" {
  return canonicalEncounters(patientId).length > 0 ? "db" : "seed";
}

// ===== 登记站点本地类型 (字段按 handler 的真实读取/写入定义) =====

/** 临床档案 (GET/PATCH /patients/:id/clinical-profile) */
interface ClinicalProfile {
  patientId?: string;
  idType?: IdType;
  documentType?: string;
  documentNo?: string;
  empiId?: string;
  insuranceNo?: string;
  heightCm?: number;
  weightKg?: number;
  bmi?: number;
  structuredAllergyCodes?: AllergyCode[];
  pregnancyStatus?: PregnancyStatus;
  renalFunction?: Renal;
  isolationFlag?: IsolationFlag;
  implantHistory?: string;
  vitals?: Vitals;
  source?: string;
  updatedAt?: string;
  [key: string]: unknown;
}

/** 准备项 */
interface PrepItem {
  key: string;
  label: string;
  required: boolean;
  checked: boolean;
}

/** 准备项确认结果 */
interface PrepResult {
  visitId: string;
  items: PrepItem[];
  allRequiredChecked: boolean;
  pendingKeys: string[];
  confirmedBy?: unknown;
  confirmedAt: string;
}

/** 知情同意记录 */
interface ConsentRecord {
  id: string;
  visitId: string;
  examId?: unknown;
  patientId?: unknown;
  consentType: unknown;
  procedure: unknown;
  agreed: boolean;
  signedBy?: unknown;
  witnessName?: unknown;
  signedAt: string;
  status: string;
}

/** 缴费单条目 */
interface ChargeItem {
  code: string;
  name: string;
  category: string;
  unitPrice: number;
  insuranceEligible: boolean;
  quantity: number;
  amount: number;
  voided?: boolean;
}

/** 缴费单基础字段 (computeCharge 输入) */
interface ChargeSeed {
  visitId: string;
  visitNumber: string;
  patientId: string;
  patientName: string;
  items: ChargeItem[];
  refundedAmount: number;
  paymentOrderId?: string;
}

/** 缴费单完整字段 (computeCharge 输出) */
interface Charge extends ChargeSeed {
  totalAmount: number;
  insuranceAmount: number;
  selfPayAmount: number;
  paidAmount: number;
  balance: number;
  status: string;
  updatedAt: string;
}

/** 分诊请求体 (re-triage / nurse) */
interface TriageInput {
  vitals?: Partial<Vitals>;
  score?: number;
  level?: string;
  examId?: unknown;
  nurseId?: unknown;
  nurseName?: unknown;
}

/** 登记请求体 (POST /registration/register) */
interface RegisterInput {
  patientId?: string;
  appointmentId?: string;
  examId?: string;
  paymentId?: string;
}

/** 缴费条目修改请求体 */
interface ChargeItemPatchInput {
  voided?: unknown;
  quantity?: unknown;
}

/** 缴费请求体 */
interface PayInput {
  method?: string;
  amount?: number;
  paymentId?: string;
  operator?: string;
}

/** 退费请求体 */
interface RefundInput {
  amount?: number;
  paymentId?: string;
}

const clinicalProfiles = new Map<string, ClinicalProfile>();
const prepResults = new Map<string, PrepResult>();
const consents = new Map<string, ConsentRecord[]>();
const charges = new Map<string, Charge>();
let consentSeq = 0;

function seedProfile(patientId: string): ClinicalProfile {
  // [v3.0.6.34-1] canonical 'patients' 优先, 本地种子兜底; 都没有时按 id 确定性派生
  let p: Patient | undefined;
  try {
    const row = storeGet<CanonicalRecord>("patients", patientId);
    if (row) p = toRegistrationPatient(row);
  } catch {
    /* store 未就绪 */
  }
  if (!p) p = SEED_PATIENTS.find((x) => x.patientId === patientId);
  const h = hash(patientId);
  if (p) {
    return {
      patientId,
      idType: p.idType,
      documentType:
        p.idType === "ID_CARD"
          ? "居民身份证"
          : p.idType === "PASSPORT"
            ? "护照"
            : "证件",
      documentNo: p.documentNo,
      empiId: p.empiId,
      insuranceNo: p.insuranceNo,
      heightCm: 158 + (h % 25),
      weightKg: 52 + (h % 40),
      bmi: undefined,
      structuredAllergyCodes: p.structuredAllergyCodes,
      pregnancyStatus: p.pregnancyStatus,
      renalFunction: p.renalFunction,
      isolationFlag: p.isolationFlag,
      implantHistory: h % 2 === 0 ? "人工晶体" : undefined,
      vitals: p.vitals,
      source: "seed",
      updatedAt: new Date().toISOString(),
    };
  }
  const heightCm = 158 + (h % 25);
  const weightKg = 52 + (h % 40);
  return {
    patientId,
    idType: "ID_CARD" as IdType,
    documentType: "居民身份证",
    documentNo:
      `110101${String(19600101 + (h % 20000)).slice(-8)}${String(h % 10000).padStart(4, "0")}`.slice(
        0,
        18,
      ),
    empiId: `EMPI-${String(h % 1000000).padStart(6, "0")}`,
    insuranceNo: `YB-${String(h % 1000000000).padStart(9, "0")}`,
    heightCm,
    weightKg,
    bmi:
      Math.round((weightKg / ((heightCm / 100) * (heightCm / 100))) * 10) / 10,
    structuredAllergyCodes:
      h % 3 === 0
        ? [{ code: "373255001", display: "碘对比剂过敏", severity: "MODERATE" }]
        : [],
    pregnancyStatus: ["NOT_APPLICABLE", "NONE", "UNKNOWN", "PREGNANT"][
      h % 4
    ] as PregnancyStatus,
    renalFunction: {
      egfr: 55 + (h % 60),
      creatinine: 70 + (h % 60),
      egfrSource: h % 2 === 0 ? "LIS" : "MANUAL",
    },
    isolationFlag: ["NONE", "NONE", "CONTACT", "DROPLET", "AIRBORNE"][
      h % 5
    ] as IsolationFlag,
    implantHistory: undefined,
    vitals: {
      systolicBp: 108 + (h % 70),
      diastolicBp: 66 + (h % 30),
      heartRate: 58 + (h % 50),
      temperature: 36 + (h % 15) / 10,
      spo2: 93 + (h % 8),
      respiratoryRate: 14 + (h % 10),
    },
    source: "seed",
    updatedAt: new Date().toISOString(),
  };
}

function inferType(q: string): string {
  if (/^EMPI-/i.test(q)) return "EMPI";
  if (/^\d{17}[\dXx]$/.test(q)) return "ID_CARD";
  if (/^1[3-9]\d{9}$/.test(q)) return "PHONE";
  if (/^(BC|QR)/i.test(q)) return "BARCODE";
  return "UNKNOWN";
}

function computeCharge(charge: ChargeSeed, paidAmount: number): Charge {
  const active = charge.items.filter((i) => !i.voided);
  const totalAmount = active.reduce((a, i) => a + i.amount, 0);
  const insuranceAmount = Math.round(
    active
      .filter((i) => i.insuranceEligible)
      .reduce((a, i) => a + i.amount, 0) * 0.7,
  );
  const balance = Math.max(0, totalAmount - paidAmount);
  return {
    ...charge,
    totalAmount,
    insuranceAmount,
    selfPayAmount: totalAmount - insuranceAmount,
    paidAmount,
    balance,
    status:
      balance <= 0 && paidAmount > 0
        ? "PAID"
        : paidAmount > 0
          ? "PARTIAL"
          : "UNPAID",
    updatedAt: new Date().toISOString(),
  };
}

function seedCharge(visitId: string, patientId?: string, patientName?: string) {
  const h = hash(visitId || "VISIT");
  const catalog = [
    {
      code: "EXAM-CT",
      name: "CT 平扫 (单部位)",
      category: "检查费",
      unitPrice: 380,
      insuranceEligible: true,
    },
    {
      code: "EXAM-CT-ENH",
      name: "CT 增强 (含对比剂)",
      category: "检查费",
      unitPrice: 680,
      insuranceEligible: true,
    },
    {
      code: "CONTRAST",
      name: "碘对比剂 (碘海醇 300mgI/ml)",
      category: "药品费",
      unitPrice: 260,
      insuranceEligible: false,
    },
    {
      code: "FILM",
      name: "激光胶片 (14x17)",
      category: "材料费",
      unitPrice: 45,
      insuranceEligible: false,
    },
    {
      code: "SERVICE",
      name: "影像诊断服务费",
      category: "服务费",
      unitPrice: 120,
      insuranceEligible: true,
    },
  ];
  const count = 2 + (h % 3);
  const items = catalog
    .slice(0, count)
    .map((c) => ({ ...c, quantity: 1, amount: c.unitPrice }));
  const base = {
    visitId,
    visitNumber: `V${new Date().getFullYear()}${String(h % 100000).padStart(5, "0")}`,
    patientId: patientId?.trim() ?? "",
    patientName: patientName?.trim() || patientId?.trim() || "未知患者",
    items,
    refundedAmount: 0,
  };
  return computeCharge(base, 0);
}

function getCharge(
  visitId: string,
  patientId?: string,
  patientName?: string,
): Charge {
  const existing = charges.get(visitId);
  if (existing) {
    if (patientId?.trim()) existing.patientId = patientId.trim();
    if (patientName?.trim() || patientId?.trim())
      existing.patientName =
        patientName?.trim() || patientId?.trim() || existing.patientName;
    return existing;
  }
  const seeded = seedCharge(visitId, patientId, patientName);
  charges.set(visitId, seeded);
  return seeded;
}

const LEVEL_PRIORITY: Record<string, string> = {
  CRITICAL: "危重",
  URGENT: "紧急",
  SEMI_URGENT: "紧急",
  ROUTINE: "普通",
};

function esiFromBody(body: TriageInput): {
  esiLevel: number;
  breaches: string[];
  queuePriority: string;
} {
  const v = body?.vitals ?? {};
  const breaches: string[] = [];
  // 与后端一致: 由 level 映射基础 ESI, 体征越界升级
  const score = body?.score ?? 8;
  let esi =
    score >= 80 ? 2 : score >= 65 ? 2 : score >= 45 ? 3 : score >= 20 ? 4 : 5;
  const elevate = (to: number, label: string) => {
    breaches.push(label);
    if (to < esi) esi = to;
  };
  if (v.systolicBp !== undefined) {
    if (v.systolicBp < 90 || v.systolicBp >= 220)
      elevate(1, `收缩压危象 ${v.systolicBp}mmHg`);
    else if (v.systolicBp < 100 || v.systolicBp >= 180)
      elevate(2, `收缩压异常 ${v.systolicBp}mmHg`);
    else if (v.systolicBp >= 160) elevate(3, `收缩压偏高 ${v.systolicBp}mmHg`);
  }
  if (v.spo2 !== undefined) {
    if (v.spo2 < 90) elevate(1, `血氧危急 ${v.spo2}%`);
    else if (v.spo2 < 93) elevate(2, `血氧偏低 ${v.spo2}%`);
    else if (v.spo2 < 95) elevate(3, `血氧临界 ${v.spo2}%`);
  }
  if (v.heartRate !== undefined) {
    if (v.heartRate < 40 || v.heartRate > 150)
      elevate(1, `心率危象 ${v.heartRate}bpm`);
    else if (v.heartRate < 50 || v.heartRate > 120)
      elevate(2, `心率异常 ${v.heartRate}bpm`);
    else if (v.heartRate < 60 || v.heartRate > 100)
      elevate(3, `心率偏离 ${v.heartRate}bpm`);
  }
  if (v.respiratoryRate !== undefined) {
    if (v.respiratoryRate < 8 || v.respiratoryRate > 30)
      elevate(1, `呼吸危象 ${v.respiratoryRate}/min`);
    else if (v.respiratoryRate > 24 || v.respiratoryRate < 10)
      elevate(2, `呼吸异常 ${v.respiratoryRate}/min`);
    else if (v.respiratoryRate > 20)
      elevate(3, `呼吸偏快 ${v.respiratoryRate}/min`);
  }
  if (v.temperature !== undefined) {
    if (v.temperature >= 41 || v.temperature < 35)
      elevate(1, `体温危象 ${v.temperature}℃`);
    else if (v.temperature >= 39 || v.temperature < 36)
      elevate(2, `体温异常 ${v.temperature}℃`);
    else if (v.temperature >= 38) elevate(3, `发热 ${v.temperature}℃`);
  }
  const queuePriority = esi <= 1 ? "危重" : esi <= 3 ? "紧急" : "普通";
  return { esiLevel: esi, breaches, queuePriority };
}

const bad = (message: string, status = 400) =>
  HttpResponse.json(
    { success: false, error: { code: "BAD_REQUEST", message } },
    { status },
  );

export const w6RegHandlers = [
  // ---- 扫码 / 检索 ----
  http.get(`${API}/registration/scan`, async ({ request }) => {
    await delay(120);
    const url = new URL(request.url);
    const code = (url.searchParams.get("code") ?? "").trim();
    const type = url.searchParams.get("type") ?? inferType(code);
    if (!code) {
      return HttpResponse.json(
        {
          success: false,
          error: { code: "BAD_REQUEST", message: "扫描内容不能为空" },
        },
        { status: 400 },
      );
    }
    const { hits: candidates, source } = scanPatients(code);
    return HttpResponse.json({
      success: true,
      data: {
        query: code,
        type,
        matched: candidates[0] ?? null,
        candidates,
        source,
        scannedAt: new Date().toISOString(),
      },
    });
  }),

  // ---- 本次可登记的真实预约 / 检查 (演示 seed, source 明确标记) ----
  http.get(`${API}/registration/candidates`, async ({ request }) => {
    await delay(100);
    const url = new URL(request.url);
    const patientId = (url.searchParams.get("patientId") ?? "").trim();
    if (!patientId) return bad("patientId 不能为空");
    const encounters = encountersFor(patientId);
    return HttpResponse.json({
      success: true,
      data: {
        patientId,
        appointments: encounters.map((e) => ({
          id: e.appointmentId,
          examId: e.examId,
          accessionNumber: e.accessionNumber,
          modality: e.modality,
          bodyPart: e.bodyPart,
          scheduledAt: e.scheduledAt,
          state: e.appointmentState,
          priority: "ROUTINE",
        })),
        exams: encounters.map((e) => ({
          id: e.examId,
          accessionNumber: e.accessionNumber,
          modality: e.modality,
          bodyPart: e.bodyPart,
          scheduledAt: e.scheduledAt,
          state: e.examState,
        })),
        source: encounterSource(patientId),
      },
    });
  }),

  // ---- 完成登记 (幂等) ----
  http.post(`${API}/registration/register`, async ({ request }) => {
    await delay(150);
    const body = (await request.json().catch(() => ({}))) as RegisterInput;
    const patientId = String(body?.patientId ?? "").trim();
    if (!patientId) return bad("patientId 不能为空");
    if (!body?.appointmentId && !body?.examId)
      return bad("appointmentId 或 examId 至少提供一个");
    const encounters = encountersFor(patientId);
    const appointment = body?.appointmentId
      ? encounters.find((e) => e.appointmentId === body.appointmentId)
      : undefined;
    const exam = body?.examId
      ? encounters.find((e) => e.examId === body.examId)
      : appointment;
    if (body?.appointmentId && !appointment)
      return bad(`Appointment ${body.appointmentId} not found`, 404);
    if (body?.examId && !exam) return bad(`Exam ${body.examId} not found`, 404);
    if (appointment && exam && appointment.examId !== exam.examId)
      return bad("检查与预约不匹配");
    const target = appointment ?? exam;
    if (!target) return bad("未找到可登记对象", 404);
    const state = encounterState(target.appointmentId);
    let changed = false;
    if (
      !["REGISTERED", "CHECKED_IN", "IN_PROGRESS"].includes(
        state.appointmentState,
      )
    ) {
      state.appointmentState = "REGISTERED";
      changed = true;
    }
    if (state.examState === "SCHEDULED") {
      state.examState = "ARRIVED";
      changed = true;
    }
    if (body?.paymentId) {
      const linkedCharge = charges.get(target.examId);
      if (linkedCharge) linkedCharge.paymentOrderId = body.paymentId;
    }
    const data = {
      alreadyRegistered: !changed,
      patientId,
      patientName: patientNameOf(patientId),
      appointmentId: target.appointmentId,
      appointmentState: state.appointmentState,
      examId: target.examId,
      examState: state.examState,
      accessionNumber: target.accessionNumber,
      registrationNo: target.accessionNumber,
      visitId: target.examId,
      registeredAt: new Date().toISOString(),
      operatorId: "demo-user",
    };
    return HttpResponse.json({ success: true, data });
  }),

  // ---- 结构化临床档案 ----
  http.get(`${API}/patients/:id/clinical-profile`, async ({ params }) => {
    await delay(60);
    const id = String(params.id);
    const existing = clinicalProfiles.get(id) ?? seedProfile(id);
    clinicalProfiles.set(id, existing);
    return HttpResponse.json({ success: true, data: existing });
  }),

  http.patch(
    `${API}/patients/:id/clinical-profile`,
    async ({ params, request }) => {
      await delay(80);
      const id = String(params.id);
      const base = clinicalProfiles.get(id) ?? seedProfile(id);
      const patch = (await request.json()) as ClinicalProfile;
      const next: ClinicalProfile = {
        ...base,
        ...patch,
        structuredAllergyCodes:
          patch?.structuredAllergyCodes ?? base.structuredAllergyCodes,
        renalFunction: {
          ...base.renalFunction,
          ...(patch?.renalFunction ?? {}),
        },
        vitals: { ...base.vitals, ...(patch?.vitals ?? {}) },
        updatedAt: new Date().toISOString(),
      };
      if (next.heightCm && next.weightKg) {
        next.bmi =
          Math.round(
            (next.weightKg / ((next.heightCm / 100) * (next.heightCm / 100))) *
              10,
          ) / 10;
      }
      clinicalProfiles.set(id, next);
      return HttpResponse.json({ success: true, data: next });
    },
  ),

  // ---- 准备项 (读取 / 确认) ----
  http.get(`${API}/registration/:visitId/prep-confirm`, async ({ params }) => {
    await delay(50);
    return HttpResponse.json({
      success: true,
      data: prepResults.get(String(params.visitId)) ?? null,
    });
  }),

  http.post(
    `${API}/registration/:visitId/prep-confirm`,
    async ({ params, request }) => {
      await delay(100);
      const visitId = String(params.visitId);
      const body = (await request.json()) as {
        items?: Array<Partial<PrepItem>>;
        confirmedBy?: unknown;
      } | null;
      const provided: Array<Partial<PrepItem>> = Array.isArray(body?.items)
        ? body.items
        : [];
      const items = DEFAULT_PREP.map((def) => {
        const inc = provided.find((i) => i.key === def.key);
        return {
          key: def.key,
          label: inc?.label ?? def.label,
          required: inc?.required ?? def.required,
          checked: Boolean(inc?.checked),
        };
      });
      const pendingKeys = items
        .filter((i) => i.required && !i.checked)
        .map((i) => i.key);
      const result = {
        visitId,
        items,
        allRequiredChecked: pendingKeys.length === 0,
        pendingKeys,
        confirmedBy: body?.confirmedBy,
        confirmedAt: new Date().toISOString(),
      };
      prepResults.set(visitId, result);
      return HttpResponse.json({ success: true, data: result });
    },
  ),

  // ---- 知情同意 (读取 / 采集, examId 精确落检查) ----
  http.get(`${API}/registration/:visitId/consents`, async ({ params }) => {
    await delay(50);
    return HttpResponse.json({
      success: true,
      data: consents.get(String(params.visitId)) ?? [],
    });
  }),

  http.post(
    `${API}/registration/:visitId/consent`,
    async ({ params, request }) => {
      await delay(100);
      const visitId = String(params.visitId);
      const body = (await request.json()) as {
        examId?: unknown;
        patientId?: unknown;
        consentType?: unknown;
        procedure?: unknown;
        agreed?: unknown;
        signedBy?: unknown;
        witnessName?: unknown;
      } | null;
      const record = {
        id: `consent-${++consentSeq}`,
        visitId,
        examId: body?.examId,
        patientId: body?.patientId,
        consentType: body?.consentType ?? "registration",
        procedure: body?.procedure ?? "影像检查登记",
        agreed: body?.agreed !== false,
        signedBy: body?.signedBy,
        witnessName: body?.witnessName,
        signedAt: new Date().toISOString(),
        status: body?.agreed === false ? "refused" : "signed",
      };
      const list = consents.get(visitId) ?? [];
      list.push(record);
      consents.set(visitId, list);
      return HttpResponse.json(
        { success: true, data: record },
        { status: 201 },
      );
    },
  ),

  // ---- 缴费 ----
  http.get(
    `${API}/registration/:visitId/charge`,
    async ({ params, request }) => {
      await delay(80);
      const url = new URL(request.url);
      const visitId = String(params.visitId);
      const existing = getCharge(
        visitId,
        url.searchParams.get("patientId") ?? undefined,
        url.searchParams.get("patientName") ?? undefined,
      );
      return HttpResponse.json({ success: true, data: existing });
    },
  ),

  http.patch(
    `${API}/registration/:visitId/charge/items/:code`,
    async ({ params, request }) => {
      await delay(100);
      const visitId = String(params.visitId);
      const body = (await request
        .json()
        .catch(() => ({}))) as ChargeItemPatchInput;
      const charge = getCharge(visitId);
      const item = charge.items.find((i) => i.code === String(params.code));
      if (!item) return bad(`Charge item ${params.code} not found`, 404);
      if (body?.voided) {
        item.voided = true;
        item.quantity = 0;
        item.amount = 0;
      } else if (body?.quantity !== undefined) {
        const q = Number(body.quantity);
        if (!Number.isInteger(q) || q < 1)
          return bad("数量必须为大于 0 的整数");
        item.voided = false;
        item.quantity = q;
        item.amount = item.unitPrice * q;
      } else {
        return bad("quantity 或 voided 至少提供一个");
      }
      const updated = computeCharge(charge, charge.paidAmount);
      charges.set(visitId, updated);
      return HttpResponse.json({ success: true, data: updated });
    },
  ),

  http.post(`${API}/registration/:visitId/pay`, async ({ params, request }) => {
    await delay(150);
    const visitId = String(params.visitId);
    const body = (await request.json().catch(() => ({}))) as PayInput;
    const charge = getCharge(visitId);
    if (charge.balance <= 0 && charge.status === "PAID") {
      return HttpResponse.json({
        success: true,
        data: {
          ...charge,
          method: body?.method ?? "CASH",
          paidAt: new Date().toISOString(),
        },
      });
    }
    const amount = Number(body?.amount ?? charge.balance);
    if (!Number.isFinite(amount) || amount <= 0) {
      return HttpResponse.json(
        {
          success: false,
          error: { code: "BAD_REQUEST", message: "缴费金额必须大于 0" },
        },
        { status: 400 },
      );
    }
    if (amount > charge.balance + 0.001) return bad("缴费金额不能超过待缴金额");
    const updated = computeCharge(
      { ...charge, paymentOrderId: body?.paymentId ?? charge.paymentOrderId },
      charge.paidAmount + amount,
    );
    charges.set(visitId, updated);
    return HttpResponse.json({
      success: true,
      data: {
        ...updated,
        method: body?.method ?? "CASH",
        paidAt: new Date().toISOString(),
        operator: body?.operator,
      },
    });
  }),

  http.post(
    `${API}/registration/:visitId/refund`,
    async ({ params, request }) => {
      await delay(120);
      const visitId = String(params.visitId);
      const body = (await request.json().catch(() => ({}))) as RefundInput;
      const charge = getCharge(visitId);
      const refundable = Math.max(
        0,
        charge.paidAmount - (charge.refundedAmount ?? 0),
      );
      if (refundable <= 0) return bad("无可退金额 (缴费单尚未支付)");
      const amount = Number(body?.amount ?? refundable);
      if (!Number.isFinite(amount) || amount <= 0)
        return bad("退费金额必须大于 0");
      if (amount > refundable + 0.001)
        return bad(`退费金额不能超过可退金额 ${refundable}`);
      const updated = computeCharge(
        {
          ...charge,
          refundedAmount: (charge.refundedAmount ?? 0) + amount,
          paymentOrderId: body?.paymentId ?? charge.paymentOrderId,
        },
        Math.max(0, charge.paidAmount - amount),
      );
      charges.set(visitId, updated);
      return HttpResponse.json({ success: true, data: updated });
    },
  ),

  // ---- 分诊: 复评 + 护士指派 ----
  http.post(`${API}/triage/re-triage`, async ({ request }) => {
    await delay(120);
    const body = (await request.json()) as TriageInput;
    const esi = esiFromBody(body);
    const level = body?.level ?? "";
    return HttpResponse.json({
      success: true,
      data: {
        examId: body?.examId,
        score: body?.score ?? 0,
        level: LEVEL_PRIORITY[level] ? level : "ROUTINE",
        factors: [],
        esiLevel: esi.esiLevel,
        queuePriority: esi.queuePriority,
        vitalsBreaches: esi.breaches,
        reTriageRecommended: esi.breaches.length > 0,
        reTriageAt: new Date().toISOString(),
        nurseId: body?.nurseId,
        nurseName: body?.nurseName,
        status: "PENDING",
      },
    });
  }),

  http.post(`${API}/triage/nurse`, async ({ request }) => {
    await delay(100);
    const body = (await request.json()) as TriageInput;
    return HttpResponse.json({
      success: true,
      data: {
        examId: body?.examId,
        nurseId: body?.nurseId,
        nurseName: body?.nurseName,
        esiLevel: 3,
        queuePriority: "紧急",
      },
    });
  }),
];

export default w6RegHandlers;
