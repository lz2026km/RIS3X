// [G005 W5] 缺失端点 MSW handlers — demo/mock 模式兜底
// 覆盖审计确认"前端会调用但既有 mockBackend 未注册"的路径, 保证 demo 模式不再 404/500。
// 必须前置注册 (handlers.ts 数组最前), 避免被既有参数/通配路由 (如 /worklist/:id、/devices/:id) 错配。
// 静态路由在簇内先于参数路由注册。数据确定性 (无 Math.random), 与后端 seed 口径一致。
import { http, HttpResponse } from "msw";
// [W6] 统一到 canonical store (handlers.ts 的工作列表/开始检查读同一个 'exams' 集合)
import {
  get as storeGet,
  update as storeUpdate,
  list as storeList,
  create as storeCreate,
  remove as storeRemove,
  flushPersistence,
} from "./store";
// [v3.0.6.37-1] 读取语义收拢到公共工具 (canonical 优先、seed 兜底、未知 id 可选 404)
import {
  canonicalFind,
  canonicalRows,
  findCanonicalOrSeed,
  readCanonicalOrSeed,
  seedFind,
  type MockCollection,
  type StoreRow,
} from "./canonicalRead";

const API_BASE =
  typeof process !== "undefined" && process.env.VITEST
    ? "http://localhost:5173/api/v1"
    : typeof window !== "undefined" && window.location?.origin
      ? window.location.origin + "/api/v1"
      : "http://localhost:5173/api/v1";

const nowIso = () => new Date().toISOString();
const DAY = 86_400_000;
const dateOnly = (offset = 0) =>
  new Date(Date.now() + offset * DAY).toISOString().slice(0, 10);
const range = (n: number, fn: (i: number) => Record<string, unknown>) =>
  Array.from({ length: n }, (_, i) => fn(i));

/**
 * [W6] 危急/工作列表记录读写: 优先 canonical 'exams' 集合 (与 /worklist、/:id/start 同源),
 * 回退到本文件 worklistStore seed, 保证 Time-Out / 重拍审批状态前后一致。
 */
function readExamRecord(id: string): Record<string, unknown> | null {
  try {
    const rec = storeGet<Record<string, unknown>>("exams", id);
    if (rec) return rec;
  } catch {
    /* 集合未就绪 */
  }
  return worklistStore.find((x) => x.id === id) ?? null;
}
function patchExamRecord(
  id: string,
  patch: Record<string, unknown>,
): Record<string, unknown> | null {
  try {
    const updated = storeUpdate<Record<string, unknown> & { id: string }>(
      "exams",
      id,
      patch,
    );
    if (updated) return updated;
  } catch {
    /* 集合未就绪 */
  }
  const w = worklistStore.find((x) => x.id === id);
  if (w) {
    Object.assign(w, patch);
    return w;
  }
  return null;
}
const clampDays = (raw: string | null, def = 30) => {
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 && n <= 365 ? Math.floor(n) : def;
};

// ───────────────────────────────────────────────────────────────────────────
// [v3.0.6.33-1] 演示 store 统一: canonical store 是唯一事实源, 本地 seed 仅作缺省补充。
//   背景: 本文件曾各自持有 patientStore/examStore/reportStore/criticalStore 副本,
//   通过 canonical API 新建的数据在这些端点里"不存在", 甚至回退到种子第 0 条
//   (例如 /reports/:id/related 对未知 id 返回 reportStore[0] 的错误患者)。
//   规则:
//     - 读: canonical 命中即返回; 未命中回退本地 seed (seed id 仍可演示)
//     - 写: 一律写 canonical, 并同步本地 seed (同会话内前后一致)
//     - 两边都没有: 返回 404, 不再伪装成功
// [v3.0.6.37-1] 读 helper (canonicalRows/canonicalFind/seedFind/findCanonicalOrSeed/
//   readCanonicalOrSeed) 已抽到 ./canonicalRead, 本文件只保留写路径的 seed 同步。
// ───────────────────────────────────────────────────────────────────────────

/** canonical 写入优先, 未命中再写本地 seed */
function patchCanonicalOrSeed(
  collection: MockCollection,
  id: string,
  patch: Record<string, unknown>,
  seed: StoreRow[],
): StoreRow | null {
  try {
    const updated = storeUpdate<Record<string, unknown> & { id: string }>(
      collection,
      id,
      patch,
    );
    if (updated) return updated;
  } catch {
    /* 集合未就绪 */
  }
  const local = seedFind(seed, id);
  if (local) {
    Object.assign(local, patch);
    return local;
  }
  return null;
}

/** canonical 删除优先, 再删本地 seed; 返回是否删到 */
function removeCanonicalOrSeed(
  collection: MockCollection,
  id: string,
  seed: StoreRow[],
): boolean {
  let removed = false;
  try {
    removed = storeRemove(collection, id);
  } catch {
    /* 集合未就绪 */
  }
  const idx = seed.findIndex((x) => String(x.id) === id);
  if (idx >= 0) {
    seed.splice(idx, 1);
    removed = true;
  }
  return removed;
}

// ───────────────────────────────────────────────────────────────────────────
// [v3.0.6.35-1] 危急值告警统一读写: canonical 'criticalEvents' 优先, 本地
//   criticalStore 兜底。canonical 是危急值主数据 (criticalExtHandlers 的状态机
//   也读写它), criticalStore 只是本文件的演示种子。列表按 id 合并去重
//   (canonical 覆盖同名 seed); 写操作先写 canonical, 未命中再写 seed;
//   两边都不存在时返回 404, 不再伪造成功。
// ───────────────────────────────────────────────────────────────────────────
const ALERT_FLOW_ORDER = [
  "triggered",
  "notified",
  "confirmed",
  "treating",
  "closed",
] as const;

function criticalAlertRows(): StoreRow[] {
  const merged = new Map<string, StoreRow>();
  criticalStore.forEach((c) => merged.set(String(c.id), c));
  canonicalRows("criticalEvents" as MockCollection).forEach((c) => {
    const id = String(c.id ?? "");
    if (!id) return;
    merged.set(id, { ...(merged.get(id) ?? {}), ...c });
  });
  return [...merged.values()];
}

function findCriticalAlert(id: string): StoreRow | null {
  return (
    canonicalFind("criticalEvents" as MockCollection, id) ??
    seedFind(criticalStore, id)
  );
}

function patchCriticalAlert(
  id: string,
  patch: Record<string, unknown>,
): StoreRow | null {
  return patchCanonicalOrSeed(
    "criticalEvents" as MockCollection,
    id,
    patch,
    criticalStore,
  );
}

function criticalNotFound(id: string) {
  return HttpResponse.json(
    {
      success: false,
      error: { code: "NOT_FOUND", message: `Critical alert ${id} not found` },
    },
    { status: 404 },
  );
}

/** 告警状态 (前端 active/acknowledged/resolved/escalated) 由危急值状态归一 */
function alertStatusOf(c: StoreRow): string {
  const status = String(c.status ?? "").toLowerCase();
  if (["active", "acknowledged", "resolved", "escalated"].includes(status))
    return status;
  const state = String(c.state ?? "").toUpperCase();
  if (state === "ESCALATED" || status === "escalated") return "escalated";
  if (
    ["RESOLVED", "CLOSED_LOOP", "CANCELLED"].includes(state) ||
    ["resolved", "closed_loop", "cancelled"].includes(status)
  )
    return "resolved";
  if (
    ["ACKNOWLEDGED", "RECEIPTED", "RESOLVING"].includes(state) ||
    ["acknowledged", "receipted", "resolving"].includes(status)
  )
    return "acknowledged";
  return "active";
}

function alertSeverityOf(c: StoreRow): string {
  const raw = String(c.severity ?? "").toLowerCase();
  if (/emergency|紧急|危及/.test(raw)) return "emergency";
  if (/critical|危急|高危|high/.test(raw)) return "critical";
  if (/warning|warn|中/.test(raw)) return "warning";
  if (/info|低/.test(raw)) return "info";
  return "critical";
}

function alertFlowStatusOf(c: StoreRow): string {
  const existing = String(c.flowStatus ?? "");
  if (existing) return existing;
  const state = String(c.state ?? "").toUpperCase();
  const status = String(c.status ?? "").toLowerCase();
  if (state === "ESCALATED" || status === "escalated") return "escalated";
  if (
    ["RESOLVED", "CLOSED_LOOP"].includes(state) ||
    ["resolved", "closed_loop", "cancelled"].includes(status)
  )
    return "closed";
  if (state === "RESOLVING" || status === "resolving") return "treating";
  if (
    ["ACKNOWLEDGED", "RECEIPTED"].includes(state) ||
    ["acknowledged", "receipted"].includes(status)
  )
    return "confirmed";
  if (
    ["NOTIFIED", "VOICE_CALLED"].includes(state) ||
    ["notified", "voice_called"].includes(status)
  )
    return "notified";
  return "triggered";
}

/** 补齐告警列表/详情展示字段 (已有值不覆盖) */
function toAlertView(c: StoreRow): StoreRow {
  const flowStatus = alertFlowStatusOf(c);
  const flowIndex = ALERT_FLOW_ORDER.indexOf(
    flowStatus as (typeof ALERT_FLOW_ORDER)[number],
  );
  return {
    ...c,
    alertType: c.alertType ?? "critical_value",
    severity: alertSeverityOf(c),
    title:
      c.title ??
      c.criticalFinding ??
      c.finding ??
      c.description ??
      "危急值告警",
    description:
      c.description ?? c.findingDetails ?? c.criticalFinding ?? c.finding ?? "",
    status: alertStatusOf(c),
    flowStatus,
    step: typeof c.step === "number" ? c.step : flowIndex >= 0 ? flowIndex : 0,
    flowSteps: c.flowSteps ?? {
      triggered: c.triggeredAt ?? c.createdAt ?? c.reportedTime,
      notified: c.notifiedAt ?? c.voiceCalledAt,
      confirmed: c.confirmedAt ?? c.ackedAt ?? c.acknowledgedTime,
      treating: c.processingTime,
      closed: c.closedAt ?? c.resolvedAt,
    },
    createdAt: c.createdAt ?? c.triggeredAt ?? c.reportedTime ?? nowIso(),
  };
}

let criticalAlertSeq = 0;
function nextCriticalAlertId(): string {
  const used = new Set(criticalAlertRows().map((c) => String(c.id)));
  let id = "";
  do {
    criticalAlertSeq += 1;
    id = `CV-${String(criticalAlertSeq).padStart(6, "0")}`;
  } while (used.has(id));
  return id;
}

/** 5 步流程推进: canonical 优先, seed 兜底; 未知 id 返回 null 由调用方 404 */
function updateCriticalAlertFlow(
  id: string,
  action: "notify" | "confirm" | "treat" | "close",
): StoreRow | null {
  const current = findCriticalAlert(id);
  if (!current) return null;
  const at = nowIso();
  const flowSteps = {
    ...((current.flowSteps as Record<string, unknown> | undefined) ?? {}),
  };
  const patch: Record<string, unknown> = {};
  if (action === "notify") {
    flowSteps.notified = at;
    Object.assign(patch, {
      flowStatus: "notified",
      step: 1,
      notifiedAt: at,
    });
  } else if (action === "confirm") {
    flowSteps.confirmed = at;
    Object.assign(patch, {
      flowStatus: "confirmed",
      step: 2,
      status: "acknowledged",
      state: "ACKNOWLEDGED",
      acknowledgedAt: at,
      ackedAt: at,
    });
  } else if (action === "treat") {
    flowSteps.treating = at;
    Object.assign(patch, {
      flowStatus: "treating",
      step: 3,
      processingTime: at,
    });
  } else {
    flowSteps.closed = at;
    Object.assign(patch, {
      flowStatus: "closed",
      step: 4,
      status: "resolved",
      state: "RESOLVED",
      resolvedAt: at,
      closedAt: at,
    });
  }
  patch.flowSteps = flowSteps;
  return patchCriticalAlert(id, patch);
}

// ───────────────────────────────────────────────────────────────────────────
// [v3.0.6.34-1] 统计端点统一: 以下 overview/分布/趋势端点按 canonical
//   'exams' / 'patients' 派生; canonical 为空时回退本地 seed。
//   响应字段与演示展示规模 (趋势窗口天数、分桶、前 N 名) 保持不变;
//   canonical 缺少数值字段时 (时长/房间名等) 回退演示常量并在注释说明。
// ───────────────────────────────────────────────────────────────────────────
function examStatRows(seed: StoreRow[]): StoreRow[] {
  const canonical = canonicalRows("exams" as MockCollection);
  return canonical.length > 0 ? canonical : seed;
}

function patientStatRows(seed: StoreRow[]): StoreRow[] {
  const canonical = canonicalRows("patients" as MockCollection);
  return canonical.length > 0 ? canonical : seed;
}

/** 检查/报告行统一字段读取 (canonical exams 混合报告行与检查行) */
function rowState(r: StoreRow): string {
  return String(r.state ?? r.status ?? "UNKNOWN");
}
function rowModality(r: StoreRow): string {
  return String(r.modality ?? "");
}
function rowDate(r: StoreRow): string {
  return String(
    r.examAt ??
      r.scheduledAt ??
      r.createdAt ??
      r.reportAt ??
      r.createdTime ??
      "",
  );
}
function rowDateOnly(r: StoreRow): string {
  return rowDate(r).slice(0, 10);
}
function rowDeviceId(r: StoreRow): string {
  return String(r.deviceId ?? "");
}
function rowReportDoctor(r: StoreRow): string {
  return String(r.reportDoctorId ?? r.doctorId ?? r.reviewDoctorId ?? "");
}
function isReportLike(r: StoreRow): boolean {
  return (
    r.reportId !== undefined ||
    r.findings !== undefined ||
    r.impression !== undefined ||
    r.signedAt !== undefined ||
    r.reportAt !== undefined
  );
}
const COMPLETED_STATES = new Set([
  "COMPLETED",
  "PUBLISHED",
  "SIGNED",
  "REVIEWED",
  "COSIGNED",
  "completed",
  "published",
  "signed",
  "reviewed",
  "cosigned",
]);
function isCompletedState(state: string): boolean {
  return COMPLETED_STATES.has(state);
}
function stateHas(state: string, needle: string): boolean {
  return state.toLowerCase().includes(needle);
}

/** 平均耗时 (分钟): 两端时间戳都存在且合理时取均值, 否则 null 供调用方回退 */
function avgMinutesOf(
  rows: StoreRow[],
  fromKey: string,
  toKey: string,
): number | null {
  let sum = 0;
  let n = 0;
  for (const r of rows) {
    const a = Date.parse(String(r[fromKey] ?? ""));
    const b = Date.parse(String(r[toKey] ?? ""));
    if (!Number.isFinite(a) || !Number.isFinite(b) || b <= a) continue;
    const minutes = (b - a) / 60000;
    if (minutes > 0 && minutes <= 24 * 60) {
      sum += minutes;
      n++;
    }
  }
  return n > 0 ? Math.round((sum / n) * 10) / 10 : null;
}

function examAvgDuration(rows: StoreRow[], fallback = 18): number {
  return (
    avgMinutesOf(rows, "scheduledAt", "completedAt") ??
    avgMinutesOf(rows, "examAt", "reportAt") ??
    fallback
  );
}

function deviceRoomName(deviceId: string): string {
  const d = canonicalFind("devices" as MockCollection, deviceId);
  return String(d?.room ?? d?.name ?? deviceId);
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

// ───────────────────────────────────────────────────────────────────────────
// 共享 seed
// ───────────────────────────────────────────────────────────────────────────
/** 本地演示种子行: 统一沿用 canonical 的 StoreRow 形状, 缺字段由读取侧兜底。 */
const PATIENTS: StoreRow[] = [
  {
    id: "P001",
    name: "张伟",
    gender: "男",
    birthDate: "1985-06-15",
    phone: "13800138001",
    type: "门诊",
    patientType: "门诊",
    createdAt: "2026-08-01T08:00:00.000Z",
  },
  {
    id: "P002",
    name: "李娜",
    gender: "女",
    birthDate: "1995-03-22",
    phone: "13800138002",
    type: "住院",
    patientType: "住院",
    createdAt: "2026-08-15T09:30:00.000Z",
  },
  {
    id: "P003",
    name: "王强",
    gender: "男",
    birthDate: "1968-02-15",
    phone: "13800138003",
    type: "门诊",
    patientType: "门诊",
    createdAt: "2026-09-01T10:00:00.000Z",
  },
  {
    id: "P004",
    name: "陈静",
    gender: "女",
    birthDate: "1979-11-08",
    phone: "13800138004",
    type: "门诊",
    patientType: "门诊",
    createdAt: "2026-09-10T14:00:00.000Z",
  },
];
const DOCTORS = [
  { id: "D001", name: "李明", department: "放射科" },
  { id: "D002", name: "赵敏", department: "放射科" },
  { id: "D003", name: "孙杰", department: "超声科" },
];
const MODALITIES = ["CT", "MR", "DR", "US", "CR"];

const patientStore: StoreRow[] = PATIENTS.map((p) => ({ ...p }));

/**
 * 工作列表种子行: /worklist/timeline 与 /worklist/:id/notes 直接读取这些字段,
 * 因此比通用 StoreRow 更精确; 其余字段仍保持开放。
 */
type WorklistSeedRow = StoreRow & {
  scheduledAt: string;
  state: string;
  deviceName: string;
  completedAt?: string | null;
  techNotes?: string;
  accessionNumber?: string;
  accessionNo?: string;
  patientId?: string;
  patientName?: string;
  modality?: string;
  bodyPart?: string;
};

const worklistStore: WorklistSeedRow[] = [
  {
    id: "WL001",
    patientId: "P001",
    patientName: "张伟",
    gender: "男",
    age: 41,
    modality: "CT",
    accessionNumber: "AC-20260921-001",
    accessionNo: "AC-20260921-001",
    bodyPart: "胸部",
    state: "SCHEDULED",
    status: "SCHEDULED",
    priority: "ROUTINE",
    scheduledAt: "2026-09-21T08:30:00.000Z",
    deviceId: "DEV001",
    deviceName: "CT-01",
    referringPhysician: "李明",
    isUrgent: false,
    timeoutVerified: false,
    consentStatus: "pending",
    egfr: null,
    implantHistory: null,
    allergyHistory: "青霉素过敏",
    pregnancyStatus: "negative",
    isolationFlag: false,
    retakeStatus: null,
  },
  {
    id: "WL002",
    patientId: "P002",
    patientName: "李娜",
    gender: "女",
    age: 31,
    modality: "MR",
    accessionNumber: "AC-20260921-002",
    accessionNo: "AC-20260921-002",
    bodyPart: "颅脑",
    state: "IN_PROGRESS",
    status: "IN_PROGRESS",
    priority: "URGENT",
    scheduledAt: "2026-09-21T09:00:00.000Z",
    deviceId: "DEV002",
    deviceName: "MR-01",
    referringPhysician: "赵敏",
    isUrgent: true,
    timeoutVerified: false,
    consentStatus: "signed",
    egfr: null,
    implantHistory: "心脏起搏器 (MR 不兼容)",
    pregnancyStatus: "negative",
    retakeStatus: null,
  },
  {
    id: "WL003",
    patientId: "P003",
    patientName: "王强",
    gender: "男",
    age: 58,
    modality: "DR",
    accessionNumber: "AC-20260921-003",
    accessionNo: "AC-20260921-003",
    bodyPart: "胸部",
    state: "COMPLETED",
    status: "COMPLETED",
    priority: "ROUTINE",
    scheduledAt: "2026-09-21T07:30:00.000Z",
    deviceId: "DEV003",
    deviceName: "DR-01",
    referringPhysician: "孙杰",
    isUrgent: false,
    timeoutVerified: true,
    timeoutVerifiedBy: "赵敏",
    timeoutVerifiedAt: "2026-09-21T07:20:00.000Z",
    retakeStatus: null,
  },
  {
    id: "WL004",
    patientId: "P004",
    patientName: "陈静",
    gender: "女",
    age: 46,
    modality: "CT",
    accessionNumber: "AC-20260921-004",
    accessionNo: "AC-20260921-004",
    bodyPart: "腹部",
    state: "QC_REJECT",
    status: "QC_REJECT",
    priority: "ROUTINE",
    scheduledAt: "2026-09-21T10:00:00.000Z",
    deviceId: "DEV001",
    deviceName: "CT-01",
    referringPhysician: "李明",
    isUrgent: false,
    timeoutVerified: true,
    timeoutVerifiedBy: "李明",
    timeoutVerifiedAt: "2026-09-21T09:55:00.000Z",
    retakeStatus: "pending",
    retakeRequestedBy: "李明",
    retakeRequestedAt: "2026-09-21T10:20:00.000Z",
    retakeReason: "motion_artifact",
  },
];

const examStore: StoreRow[] = [
  {
    id: "EX001",
    patientId: "P001",
    patientName: "张伟",
    accessionNumber: "AC-20260921-001",
    modality: "CT",
    bodyPart: "胸部",
    state: "COMPLETED",
    deviceId: "DEV001",
    scheduledAt: "2026-09-21T08:30:00.000Z",
    createdAt: "2026-09-21T08:00:00.000Z",
    completedAt: "2026-09-21T08:45:00.000Z",
  },
  {
    id: "EX002",
    patientId: "P002",
    patientName: "李娜",
    accessionNumber: "AC-20260921-002",
    modality: "MR",
    bodyPart: "颅脑",
    state: "IN_PROGRESS",
    deviceId: "DEV002",
    scheduledAt: "2026-09-21T09:00:00.000Z",
    createdAt: "2026-09-21T08:50:00.000Z",
    completedAt: null,
  },
  {
    id: "EX003",
    patientId: "P003",
    patientName: "王强",
    accessionNumber: "AC-20260921-003",
    modality: "DR",
    bodyPart: "胸部",
    state: "SCHEDULED",
    deviceId: "DEV003",
    scheduledAt: "2026-09-21T10:30:00.000Z",
    createdAt: "2026-09-21T09:00:00.000Z",
    completedAt: null,
  },
  {
    id: "EX004",
    patientId: "P004",
    patientName: "陈静",
    accessionNumber: "AC-20260921-004",
    modality: "US",
    bodyPart: "腹部",
    state: "SCHEDULED",
    deviceId: "DEV004",
    scheduledAt: "2026-09-21T11:00:00.000Z",
    createdAt: "2026-09-21T09:30:00.000Z",
    completedAt: null,
  },
];

const reportStore: StoreRow[] = [
  {
    id: "RPT-0001",
    patientId: "P001",
    patientName: "张伟",
    examId: "EX001",
    state: "PUBLISHED",
    modality: "CT",
    bodyPart: "胸部",
    findings: "双肺纹理清晰，未见明显实质性病变。",
    conclusion: "胸部 CT 未见明显异常。",
    isCritical: false,
    createdAt: "2026-09-21T09:00:00.000Z",
  },
  {
    id: "RPT-0002",
    patientId: "P002",
    patientName: "李娜",
    examId: "EX002",
    state: "WRITING",
    modality: "MR",
    bodyPart: "颅脑",
    findings: "脑实质未见异常信号。",
    conclusion: "颅脑 MR 未见明显异常。",
    isCritical: false,
    createdAt: "2026-09-21T09:30:00.000Z",
  },
  {
    id: "RPT-0003",
    patientId: "P003",
    patientName: "王强",
    examId: "EX003",
    state: "INITIAL_REVIEW",
    modality: "DR",
    bodyPart: "胸部",
    findings: "右肺上叶见结节影。",
    conclusion: "右肺上叶结节，建议随访。",
    isCritical: false,
    createdAt: "2026-09-21T08:00:00.000Z",
  },
  {
    id: "RPT-0004",
    patientId: "P004",
    patientName: "陈静",
    examId: "EX004",
    state: "PUBLISHED",
    modality: "US",
    bodyPart: "腹部",
    findings: "肝胆胰脾未见异常。",
    conclusion: "腹部超声未见明显异常。",
    isCritical: false,
    createdAt: "2026-09-20T15:00:00.000Z",
  },
];

const criticalStore: StoreRow[] = [
  {
    id: "CV-001",
    patientId: "P003",
    patientName: "王强",
    studyId: "EX003",
    modality: "DR",
    alertType: "critical_value",
    severity: "critical",
    title: "疑似肺栓塞",
    description: "右肺动脉充盈缺损，考虑肺栓塞。",
    status: "active",
    step: 0,
    flowStatus: "triggered",
    flowSteps: { triggered: "2026-09-21T08:10:00.000Z" },
    createdAt: "2026-09-21T08:10:00.000Z",
  },
  {
    id: "CV-002",
    patientId: "P002",
    patientName: "李娜",
    studyId: "EX002",
    modality: "MR",
    alertType: "unexpected_finding",
    severity: "warning",
    title: "颅内占位",
    description: "左侧额叶异常信号，建议增强。",
    status: "acknowledged",
    step: 2,
    flowStatus: "confirmed",
    flowSteps: {
      triggered: "2026-09-21T09:40:00.000Z",
      notified: "2026-09-21T09:42:00.000Z",
      confirmed: "2026-09-21T09:50:00.000Z",
    },
    createdAt: "2026-09-21T09:40:00.000Z",
  },
];

// ═══════════════════════════════════════════════════════════════════════════
// 1) Worklist (overview / by-modality / technician-stats / timeline / notes /
//    retake / timeout)
// ═══════════════════════════════════════════════════════════════════════════

// [W6] Time-Out 演示清单: 与后端 buildTimeoutChecklist 同口径 (passed/detail 由数据决定, 确定性)
function hashString(text: string): number {
  let hash = 0;
  for (let i = 0; i < text.length; i++)
    hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
  return hash;
}

// [W6] 演示后端身份: 前端不再传核对人, 由"服务端"从本地会话取 (对齐 JWT 身份)
function timeoutActor(): { name: string; role: string } {
  try {
    if (typeof window !== "undefined") {
      const raw = window.localStorage.getItem("ris_current_user");
      if (raw) {
        const user = JSON.parse(raw) as Record<string, unknown>;
        const name = user.name ?? user.username ?? user.fullName;
        if (typeof name === "string" && name.trim())
          return { name, role: String(user.role ?? "") };
      }
    }
  } catch {
    /* 本地存储不可用时回退演示技师 */
  }
  return { name: "王技师", role: "TECHNICIAN" };
}

function timeoutActorName(): string {
  return timeoutActor().name;
}

function buildTimeoutChecklist(w: Record<string, unknown>, id: string) {
  const verified = w.timeoutVerified === true;
  const modality = String(w.modality ?? "CT").toUpperCase();
  const bodyPart = String(w.bodyPart ?? "");
  const accession = String(w.accessionNumber ?? w.accessionNo ?? "");
  const examItem = String(w.examItem ?? w.examItemName ?? "");
  const marker = `${modality} ${bodyPart} ${accession} ${examItem}`;
  const isMr = modality === "MR";
  const hash = hashString(id);
  // 确定性演示数据: 增强检查 + 少量演示检查覆盖 consent pending / egfr 缺失
  const contrastExam =
    w.isContrastExam === true ||
    w.contrastUsed === true ||
    /增强|造影|对比剂|CONTRAST/i.test(marker) ||
    hash % 7 === 0;
  const gender = String(w.gender ?? w.patientSex ?? "");
  const age = Number(w.age ?? 0);
  const fertile =
    /女|FEMALE/i.test(gender) && (!age || (age >= 12 && age <= 55));
  const consentStatus = !contrastExam
    ? "not_required"
    : verified || w.consentStatus === "signed"
      ? "signed"
      : "pending";
  const egfr = typeof w.egfr === "number" ? w.egfr : verified ? 75 : null;
  const implantHistory =
    typeof w.implantHistory === "string" && w.implantHistory.trim()
      ? w.implantHistory
      : isMr && !verified
        ? "心脏起搏器 (MR 不兼容)"
        : null;
  const allergyHistory =
    typeof w.allergyHistory === "string" ? w.allergyHistory : null;
  const pregnancyStatus =
    typeof w.pregnancyStatus === "string"
      ? w.pregnancyStatus
      : fertile
        ? "negative"
        : "not_applicable";
  const isolationFlag = w.isolationFlag === true;
  const patientName = String(w.patientName ?? "未知患者");
  const patientId = typeof w.patientId === "string" ? w.patientId : null;
  const items = [
    {
      key: "identity",
      required: true,
      passed: Boolean(patientName) && Boolean(patientId || accession),
      detail: `${patientName} · ${accession || patientId || "--"}`,
    },
    {
      key: "bodyPart",
      required: true,
      passed: Boolean(bodyPart),
      detail: bodyPart || null,
    },
    {
      key: "allergy",
      required: true,
      passed: true,
      detail: allergyHistory,
    },
    {
      key: "pregnancy",
      required: fertile,
      passed: !fertile || pregnancyStatus !== "unknown",
      detail: pregnancyStatus,
    },
    {
      key: "isolation",
      required: true,
      passed: true,
      detail: isolationFlag ? "isolated" : "normal",
    },
    {
      key: "consent",
      required: contrastExam,
      passed: consentStatus !== "pending",
      detail: consentStatus,
    },
    {
      key: "protocol",
      required: contrastExam,
      passed: !contrastExam || verified,
      detail: contrastExam ? bodyPart || null : null,
    },
    {
      key: "implant",
      required: isMr,
      passed: !isMr || !implantHistory,
      detail: isMr ? implantHistory : null,
    },
    {
      key: "egfr",
      required: contrastExam,
      passed: !contrastExam || (egfr !== null && egfr >= 30),
      detail: egfr === null ? null : `eGFR ${egfr} mL/min/1.73m²`,
    },
  ];
  return {
    examId: id,
    verified,
    verifiedBy:
      typeof w.timeoutVerifiedBy === "string" ? w.timeoutVerifiedBy : null,
    verifiedAt:
      typeof w.timeoutVerifiedAt === "string" ? w.timeoutVerifiedAt : null,
    patient: {
      id: patientId,
      name: patientName,
      gender,
      age: Number.isFinite(age) && age > 0 ? age : null,
      identityPrimary: patientName,
      identitySecondary: accession || null,
      identitySecondaryType: "accession",
      allergyHistory,
      pregnancyStatus,
      isolationFlag,
      egfr,
      implantHistory,
    },
    exam: {
      id,
      accessionNumber: accession || null,
      modality,
      bodyPart: bodyPart || null,
    },
    consent: { required: contrastExam, status: consentStatus },
    items,
    checklist:
      (w.timeoutChecklist as Record<string, unknown> | null | undefined) ??
      null,
    // [v3.0.6.23-P0-2] 双人核对/见证 (演示记录持久化在同一 exam 记录)
    cosignedBy:
      typeof w.timeoutCosignedBy === "string" ? w.timeoutCosignedBy : null,
    cosignedAt:
      typeof w.timeoutCosignedAt === "string" ? w.timeoutCosignedAt : null,
    cosignNote:
      typeof w.timeoutCosignNote === "string" ? w.timeoutCosignNote : null,
    singlePersonReason:
      typeof w.timeoutSinglePersonReason === "string"
        ? w.timeoutSinglePersonReason
        : null,
    singlePersonBy:
      typeof w.timeoutSinglePersonBy === "string"
        ? w.timeoutSinglePersonBy
        : null,
    singlePersonAt:
      typeof w.timeoutSinglePersonAt === "string"
        ? w.timeoutSinglePersonAt
        : null,
  };
}

const worklistHandlers = [
  http.get(`${API_BASE}/worklist/overview`, () => {
    // [v3.0.6.34-1] canonical 'exams' 派生 (工作列表与 :id/start 同源), seed 兜底
    const rows = examStatRows(worklistStore);
    const byStatus: Record<string, number> = {};
    for (const w of rows) {
      const s = rowState(w);
      byStatus[s] = (byStatus[s] ?? 0) + 1;
    }
    const completed = rows.filter((w) => isCompletedState(rowState(w))).length;
    const today = dateOnly(0);
    // 无日期字段的行视为当前演示日数据, 避免演示看板全为 0
    const todayRows = rows.filter((w) => {
      const d = rowDateOnly(w);
      return d === "" || d === today;
    });
    const completedToday = todayRows.filter((w) =>
      isCompletedState(rowState(w)),
    ).length;
    const hourMap = new Map<string, number>();
    for (const w of rows) {
      const t = Date.parse(rowDate(w));
      if (!Number.isFinite(t)) continue;
      const key = `${String(new Date(t).getHours()).padStart(2, "0")}:00`;
      hourMap.set(key, (hourMap.get(key) ?? 0) + 1);
    }
    const byHour: Array<{ hour: string; count: number }> =
      hourMap.size > 0
        ? [...hourMap.entries()]
            .sort((a, b) => a[0].localeCompare(b[0]))
            .map(([hour, count]) => ({ hour, count }))
        : range(8, (i) => ({
            hour: `${String(8 + i).padStart(2, "0")}:00`,
            count: (i % 3) + 1,
          })).map((x) => ({ hour: String(x.hour), count: Number(x.count) }));
    const peakHour = byHour.reduce(
      (best, x) => (x.count > best.count ? x : best),
      byHour[0]!,
    ).hour;
    const roomMap = new Map<
      string,
      { count: number; completed: number; inProgress: number }
    >();
    for (const w of rows) {
      const id = rowDeviceId(w);
      if (!id) continue;
      const entry = roomMap.get(id) ?? {
        count: 0,
        completed: 0,
        inProgress: 0,
      };
      entry.count += 1;
      if (isCompletedState(rowState(w))) entry.completed += 1;
      if (
        String(w.state ?? "")
          .toUpperCase()
          .includes("IN_PROGRESS")
      )
        entry.inProgress += 1;
      roomMap.set(id, entry);
    }
    const byRoom =
      roomMap.size > 0
        ? [...roomMap.entries()]
            .sort((a, b) => b[1].count - a[1].count)
            .slice(0, 6)
            .map(([id, v]) => ({ room: deviceRoomName(id), ...v }))
        : [
            { room: "CT-01", count: 2, completed: 1, inProgress: 0 },
            { room: "MR-01", count: 1, completed: 0, inProgress: 1 },
          ];
    const modalityKeys = [
      ...new Set([...MODALITIES, ...rows.map(rowModality).filter(Boolean)]),
    ];
    return HttpResponse.json({
      date: dateOnly(0),
      total: rows.length,
      todayTotal: todayRows.length,
      completedToday,
      completedRate: rows.length ? round1((completed / rows.length) * 100) : 0,
      avgDurationMin: examAvgDuration(rows, 18.5),
      byStatus,
      byModality: modalityKeys.map((m) => ({
        modality: m,
        count: rows.filter((w) => rowModality(w) === m).length,
      })),
      byRoom,
      byHour,
      peakHour,
    });
  }),

  http.get(`${API_BASE}/worklist/by-modality`, () => {
    // [v3.0.6.34-1] canonical 'exams' 派生
    const all = examStatRows(worklistStore);
    const modalityKeys = [
      ...new Set([...MODALITIES, ...all.map(rowModality).filter(Boolean)]),
    ];
    const items = modalityKeys
      .map((m) => {
        const rows = all.filter((w) => rowModality(w) === m);
        const completed = rows.filter((w) =>
          isCompletedState(rowState(w)),
        ).length;
        const inProgress = rows.filter((w) =>
          String(w.state ?? "")
            .toUpperCase()
            .includes("IN_PROGRESS"),
        ).length;
        return {
          modality: m,
          total: rows.length,
          inProgress,
          completed,
          pending: rows.length - completed - inProgress,
          todayCompleted: completed,
          avgDurationMin: examAvgDuration(rows),
        };
      })
      .filter((x) => x.total > 0);
    return HttpResponse.json({ items, total: items.length });
  }),

  http.get(`${API_BASE}/worklist/technician-stats`, () => {
    const technicians = DOCTORS.slice(0, 2).map((d, i) => ({
      id: d.id,
      name: d.name,
      completedCount: 12 - i * 3,
      retakeCount: i,
      avgDurationMin: 17 + i * 2,
    }));
    const totalCompleted = technicians.reduce(
      (s, t) => s + t.completedCount,
      0,
    );
    const totalRetake = technicians.reduce((s, t) => s + t.retakeCount, 0);
    return HttpResponse.json({
      summary: {
        totalCompleted,
        totalRetake,
        avgDurationMin: 18,
        retakeRate: totalCompleted
          ? Math.round((totalRetake / totalCompleted) * 1000) / 10
          : 0,
        technicianCount: technicians.length,
      },
      technicians,
    });
  }),

  http.get(`${API_BASE}/worklist/timeline/:id`, ({ params }) => {
    const id = String(params.id);
    const w = worklistStore.find((x) => x.id === id) ?? worklistStore[0]!;
    const reportStates = [
      "SUBMITTED",
      "INITIAL_REVIEW",
      "FINAL_REVIEW",
      "CO_SIGN_REVIEW",
      "REVIEWED",
      "SIGNING",
      "SIGNED",
      "PUBLISHED",
      "AMENDING",
      "AMENDED",
    ];
    const derivationTs = w.completedAt ?? w.scheduledAt ?? nowIso();
    const events: Array<{
      type: string;
      label: string;
      timestamp: string;
      actor?: string;
      note?: string;
    }> = [
      {
        type: "registered",
        label: "登记",
        timestamp: w.scheduledAt,
        actor: "系统",
      },
      {
        type: "checked-in",
        label: "签到",
        timestamp: w.scheduledAt,
        actor: "前台",
      },
      {
        type: "started",
        label: "开始检查",
        timestamp: w.scheduledAt,
        actor: w.deviceName,
      },
      {
        type: "completed",
        label: "检查完成",
        timestamp: w.completedAt ?? nowIso(),
        actor: w.deviceName,
      },
    ];
    if (
      w.completedAt ||
      ["IMAGE_READY", "QC_PASS", "PENDING_REPORT", ...reportStates].includes(
        w.state,
      )
    ) {
      events.push({
        type: "image-ready",
        label: "图像可用",
        timestamp: derivationTs,
        note: "状态推导",
      });
    }
    if (reportStates.includes(w.state)) {
      events.push({
        type: "report-complete",
        label: "报告完成",
        timestamp: derivationTs,
        note: `状态: ${w.state}`,
      });
    }
    if (["REVIEWED", "SIGNED", "PUBLISHED"].includes(w.state)) {
      events.push({
        type: "report-review",
        label: "报告审核",
        timestamp: derivationTs,
        note: "状态推导",
      });
    }
    if (["SIGNED", "PUBLISHED"].includes(w.state)) {
      events.push({
        type: "report-publish",
        label: "报告签发",
        timestamp: derivationTs,
        note: "状态推导",
      });
    }
    return HttpResponse.json({
      examId: id,
      accessionNumber: w.accessionNumber,
      patientId: w.patientId,
      patientName: w.patientName,
      modality: w.modality,
      bodyPart: w.bodyPart,
      state: w.state,
      totalEvents: events.length,
      events,
    });
  }),

  http.post(`${API_BASE}/worklist/:id/notes`, async ({ params, request }) => {
    const id = String(params.id);
    const body = (await request.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    const note = String(body.note ?? "");
    const w = worklistStore.find((x) => x.id === id);
    if (w)
      w.techNotes = body.latest
        ? note
        : `${w.techNotes ? w.techNotes + "\n" : ""}${note}`;
    return HttpResponse.json({
      ok: true,
      examId: id,
      techNotes: w?.techNotes ?? note,
    });
  }),

  http.post(
    `${API_BASE}/worklist/:id/retake-request`,
    async ({ params, request }) => {
      const id = String(params.id);
      const body = (await request.json().catch(() => ({}))) as Record<
        string,
        unknown
      >;
      const rec = readExamRecord(id);
      if (!rec)
        return HttpResponse.json(
          {
            success: false,
            error: { code: "NOT_FOUND", message: "Exam not found" },
          },
          { status: 404 },
        );
      // [W6] 仅 QC_REJECT 可提交重拍申请 (对齐后端)
      const state = String(rec.state ?? rec.status ?? "").toUpperCase();
      if (state !== "QC_REJECT") {
        return HttpResponse.json(
          {
            success: false,
            error: {
              code: "BAD_REQUEST",
              message: `Exam ${id} 当前状态 ${state} 不允许提交重拍申请 (仅 QC_REJECT)`,
            },
          },
          { status: 400 },
        );
      }
      if (rec.retakeStatus === "pending") {
        return HttpResponse.json(
          {
            success: false,
            error: {
              code: "RETAKE_DUPLICATE",
              message: `RETAKE_DUPLICATE: Exam ${id} 已有待审批的重拍申请`,
            },
          },
          { status: 400 },
        );
      }
      patchExamRecord(id, {
        retakeStatus: "pending",
        retakeRequestedBy: body.applicant ?? "当前技师",
        retakeRequestedAt: nowIso(),
        retakeReason: body.reason ?? "other",
        retakeRequestNote: body.note ?? null,
        retakeApprover: null,
        retakeApprovedAt: null,
        retakeReviewNote: null,
      });
      return HttpResponse.json({
        ok: true,
        examId: id,
        retakeStatus: "pending",
      });
    },
  ),

  http.post(
    `${API_BASE}/worklist/:id/retake-approve`,
    async ({ params, request }) => {
      const id = String(params.id);
      const body = (await request.json().catch(() => ({}))) as Record<
        string,
        unknown
      >;
      const approved = body.approved === true;
      const rec = readExamRecord(id);
      if (!rec)
        return HttpResponse.json(
          {
            success: false,
            error: { code: "NOT_FOUND", message: "Exam not found" },
          },
          { status: 404 },
        );
      // [W6] 仅 pending 申请可审批; 审批不改变检查状态 (对齐后端, IN_PROGRESS 需另行流转)
      if (rec.retakeStatus !== "pending") {
        return HttpResponse.json(
          {
            success: false,
            error: {
              code: "RETAKE_NOT_PENDING",
              message: `RETAKE_NOT_PENDING: Exam ${id} 当前无待审批的重拍申请 (retakeStatus=${rec.retakeStatus ?? "none"})`,
            },
          },
          { status: 400 },
        );
      }
      patchExamRecord(id, {
        retakeStatus: approved ? "approved" : "rejected",
        retakeApprover: body.approver ?? "审核医师",
        retakeApprovedAt: nowIso(),
        retakeReviewNote: body.opinion ?? null,
      });
      return HttpResponse.json({
        ok: true,
        examId: id,
        retakeStatus: approved ? "approved" : "rejected",
      });
    },
  ),

  http.get(`${API_BASE}/worklist/:id/timeout-checklist`, ({ params }) => {
    const id = String(params.id);
    const w = readExamRecord(id) ?? worklistStore[0]!;
    return HttpResponse.json(buildTimeoutChecklist(w, id));
  }),

  http.post(
    `${API_BASE}/worklist/:id/timeout-verify`,
    async ({ params, request }) => {
      const id = String(params.id);
      const body = (await request.json().catch(() => ({}))) as Record<
        string,
        unknown
      >;
      const rec = readExamRecord(id);
      if (!rec)
        return HttpResponse.json(
          {
            success: false,
            error: { code: "NOT_FOUND", message: "Exam not found" },
          },
          { status: 404 },
        );
      const checklist = (body.checklist ?? {}) as Record<string, unknown>;
      if (
        body.checklist !== undefined &&
        (typeof body.checklist !== "object" ||
          body.checklist === null ||
          Array.isArray(body.checklist))
      ) {
        return HttpResponse.json(
          {
            success: false,
            error: {
              code: "VALIDATION_ERROR",
              message: "checklist must be an object",
            },
          },
          { status: 400 },
        );
      }
      const built = buildTimeoutChecklist(rec, id);
      const blockedKeys = built.items
        .filter(
          (item) =>
            item.required &&
            (item.passed !== true || checklist[item.key] !== true),
        )
        .map((item) => item.key);
      if (blockedKeys.length > 0) {
        return HttpResponse.json(
          {
            success: false,
            error: {
              code: "TIMEOUT_BLOCKED",
              message: `TIMEOUT_BLOCKED: 未通过的必填核对项: ${blockedKeys.join(", ")}`,
              blockedKeys,
            },
          },
          { status: 400 },
        );
      }
      const by = timeoutActorName();
      const at = nowIso();
      const checklistRecord = {
        verifiedBy: by,
        verifiedAt: at,
        note: typeof body.note === "string" ? body.note : null,
        responses: { ...checklist },
        snapshot: {
          patientId: built.patient.id,
          patientName: built.patient.name,
          identitySecondary: built.patient.identitySecondary,
          bodyPart: built.exam.bodyPart,
          allergyHistory: built.patient.allergyHistory,
          pregnancyStatus: built.patient.pregnancyStatus,
          isolationFlag: built.patient.isolationFlag,
          consentStatus: built.consent.status,
        },
      };
      patchExamRecord(id, {
        timeoutVerified: true,
        timeoutVerifiedBy: by,
        timeoutVerifiedAt: at,
        timeoutChecklist: checklistRecord,
        // [v3.0.6.23-P0-2] 重新核对作废旧 cosign / 单人例外
        timeoutCosignedBy: null,
        timeoutCosignedAt: null,
        timeoutCosignNote: null,
        timeoutSinglePersonReason: null,
        timeoutSinglePersonBy: null,
        timeoutSinglePersonAt: null,
      });
      return HttpResponse.json({
        success: true,
        ok: true,
        examId: id,
        timeoutVerified: true,
        timeoutVerifiedBy: by,
        timeoutVerifiedAt: at,
        checklist: checklistRecord,
      });
    },
  ),

  // [v3.0.6.23-P0-2] 第二人核对: 当前模拟身份 ≠ 主核对人
  http.post(
    `${API_BASE}/worklist/:id/timeout-cosign`,
    async ({ params, request }) => {
      const id = String(params.id);
      const body = (await request.json().catch(() => ({}))) as Record<
        string,
        unknown
      >;
      const rec = readExamRecord(id);
      if (!rec)
        return HttpResponse.json(
          {
            success: false,
            error: { code: "NOT_FOUND", message: "Exam not found" },
          },
          { status: 404 },
        );
      if (rec.timeoutVerified !== true) {
        return HttpResponse.json(
          {
            success: false,
            error: {
              code: "TIMEOUT_COSIGN_NOT_VERIFIED",
              message: `TIMEOUT_COSIGN_NOT_VERIFIED: Exam ${id} 主核对尚未完成, 不能进行第二人核对`,
            },
          },
          { status: 400 },
        );
      }
      const actor = timeoutActor();
      const primary =
        typeof rec.timeoutVerifiedBy === "string" ? rec.timeoutVerifiedBy : "";
      if (primary && primary === actor.name) {
        return HttpResponse.json(
          {
            success: false,
            error: {
              code: "TIMEOUT_COSIGN_SAME_USER",
              message: `TIMEOUT_COSIGN_SAME_USER: Exam ${id} 第二核对人不得与主核对人相同 (${actor.name})`,
            },
          },
          { status: 400 },
        );
      }
      if (typeof rec.timeoutCosignedBy === "string" && rec.timeoutCosignedBy) {
        return HttpResponse.json(
          {
            success: false,
            error: {
              code: "TIMEOUT_COSIGN_ALREADY_DONE",
              message: `TIMEOUT_COSIGN_ALREADY_DONE: Exam ${id} 已完成第二人核对`,
            },
          },
          { status: 400 },
        );
      }
      if (
        typeof rec.timeoutSinglePersonReason === "string" &&
        rec.timeoutSinglePersonReason
      ) {
        return HttpResponse.json(
          {
            success: false,
            error: {
              code: "TIMEOUT_COSIGN_ALREADY_EXCEPTED",
              message: `TIMEOUT_COSIGN_ALREADY_EXCEPTED: Exam ${id} 已记录单人紧急例外, 无需第二人核对`,
            },
          },
          { status: 400 },
        );
      }
      const at = nowIso();
      const note =
        typeof body.note === "string" && body.note.trim()
          ? body.note.trim()
          : null;
      patchExamRecord(id, {
        timeoutCosignedBy: actor.name,
        timeoutCosignedAt: at,
        timeoutCosignNote: note,
      });
      return HttpResponse.json({
        success: true,
        ok: true,
        examId: id,
        cosignedBy: actor.name,
        cosignedAt: at,
        cosignNote: note,
      });
    },
  ),

  // [v3.0.6.23-P0-2] 单人紧急例外: 仅 ADMIN/DIRECTOR, 必填原因
  http.post(
    `${API_BASE}/worklist/:id/timeout-single-person`,
    async ({ params, request }) => {
      const id = String(params.id);
      const body = (await request.json().catch(() => ({}))) as Record<
        string,
        unknown
      >;
      const actor = timeoutActor();
      const role = actor.role.toUpperCase();
      if (!["ADMIN", "DIRECTOR", "管理员", "主任"].includes(role)) {
        return HttpResponse.json(
          {
            success: false,
            error: {
              code: "TIMEOUT_SINGLE_PERSON_FORBIDDEN",
              message: `TIMEOUT_SINGLE_PERSON_FORBIDDEN: 仅 ADMIN/DIRECTOR 可记录单人紧急例外 (role=${actor.role || "unknown"})`,
            },
          },
          { status: 403 },
        );
      }
      const reason = typeof body.reason === "string" ? body.reason.trim() : "";
      if (!reason) {
        return HttpResponse.json(
          {
            success: false,
            error: {
              code: "TIMEOUT_SINGLE_PERSON_REASON_REQUIRED",
              message:
                "TIMEOUT_SINGLE_PERSON_REASON_REQUIRED: 单人紧急例外必须填写原因",
            },
          },
          { status: 400 },
        );
      }
      const rec = readExamRecord(id);
      if (!rec)
        return HttpResponse.json(
          {
            success: false,
            error: { code: "NOT_FOUND", message: "Exam not found" },
          },
          { status: 404 },
        );
      if (rec.timeoutVerified !== true) {
        return HttpResponse.json(
          {
            success: false,
            error: {
              code: "TIMEOUT_SINGLE_PERSON_NOT_VERIFIED",
              message: `TIMEOUT_SINGLE_PERSON_NOT_VERIFIED: Exam ${id} 主核对尚未完成`,
            },
          },
          { status: 400 },
        );
      }
      if (typeof rec.timeoutCosignedBy === "string" && rec.timeoutCosignedBy) {
        return HttpResponse.json(
          {
            success: false,
            error: {
              code: "TIMEOUT_SINGLE_PERSON_NOT_NEEDED",
              message: `TIMEOUT_SINGLE_PERSON_NOT_NEEDED: Exam ${id} 已完成第二人核对, 无需单人例外`,
            },
          },
          { status: 400 },
        );
      }
      const at = nowIso();
      patchExamRecord(id, {
        timeoutSinglePersonReason: reason,
        timeoutSinglePersonBy: actor.name,
        timeoutSinglePersonAt: at,
      });
      return HttpResponse.json({
        success: true,
        ok: true,
        examId: id,
        singlePersonReason: reason,
        singlePersonBy: actor.name,
        singlePersonAt: at,
      });
    },
  ),
];

// ═══════════════════════════════════════════════════════════════════════════
// 2) Exams (overview / by-modality / daily-trend / timeline / notes / create / delete)
// ═══════════════════════════════════════════════════════════════════════════
const examHandlers = [
  http.get(`${API_BASE}/exams/overview`, () => {
    // [v3.0.6.34-1] canonical 'exams' 派生, seed 兜底
    const rows = examStatRows(examStore);
    const byState: Record<string, number> = {};
    for (const e of rows) {
      const s = rowState(e);
      byState[s] = (byState[s] ?? 0) + 1;
    }
    const today = dateOnly(0);
    const isToday = (r: StoreRow) => {
      const d = rowDateOnly(r);
      return d === "" || d === today;
    };
    const totalRetake = rows.filter(
      (r) => r.retakeStatus !== undefined && r.retakeStatus !== null,
    ).length;
    return HttpResponse.json({
      total: rows.length,
      todayScheduled: rows.filter(isToday).length,
      todayCompleted: rows.filter(
        (e) => isToday(e) && isCompletedState(rowState(e)),
      ).length,
      avgDurationMin: examAvgDuration(rows),
      totalRetake,
      retakeRate: rows.length ? round1((totalRetake / rows.length) * 100) : 0,
      byState,
      byModality: MODALITIES.map((m) => ({
        modality: m,
        count: rows.filter((e) => rowModality(e) === m).length,
      })).filter((x) => x.count > 0),
    });
  }),

  http.get(`${API_BASE}/exams/by-modality`, () => {
    // [v3.0.6.34-1] canonical 'exams' 派生
    const all = examStatRows(examStore);
    const modalityKeys = [
      ...new Set([...MODALITIES, ...all.map(rowModality).filter(Boolean)]),
    ];
    const items = modalityKeys
      .map((m) => {
        const rows = all.filter((e) => rowModality(e) === m);
        return {
          modality: m,
          total: rows.length,
          inProgress: rows.filter((e) =>
            String(e.state ?? "")
              .toUpperCase()
              .includes("IN_PROGRESS"),
          ).length,
          completed: rows.filter((e) => isCompletedState(rowState(e))).length,
          avgDurationMin: examAvgDuration(rows),
        };
      })
      .filter((x) => x.total > 0);
    return HttpResponse.json({ items, total: items.length });
  }),

  http.get(`${API_BASE}/exams/daily-trend`, ({ request }) => {
    const days = clampDays(new URL(request.url).searchParams.get("days"));
    // [v3.0.6.34-1] 按 canonical 'exams' 日期分桶; 无日期字段时回退确定性演示曲线
    const grouped = new Map<string, { created: number; completed: number }>();
    for (const e of examStatRows(examStore)) {
      const d = rowDateOnly(e);
      if (!d) continue;
      const g = grouped.get(d) ?? { created: 0, completed: 0 };
      g.created += 1;
      if (isCompletedState(rowState(e))) g.completed += 1;
      grouped.set(d, g);
    }
    const items = range(days, (i) => {
      const date = dateOnly(i - days + 1);
      const g = grouped.get(date);
      return {
        date,
        created: grouped.size > 0 ? (g?.created ?? 0) : (i * 3) % 11,
        completed: grouped.size > 0 ? (g?.completed ?? 0) : (i * 2) % 9,
      };
    });
    return HttpResponse.json({ items, total: items.length });
  }),

  http.get(`${API_BASE}/exams/timeline/:id`, ({ params }) => {
    const id = String(params.id);
    // [v3.0.6.33-1] canonical 'exams' 优先: 通过 API 新建的检查也能查到时间线
    // [v3.0.6.37-1] 未知 id 的 404 由公共工具生成 (canonicalRead.readCanonicalOrSeed)
    const e = readCanonicalOrSeed(
      "exams" as MockCollection,
      id,
      examStore,
      () =>
        HttpResponse.json(
          {
            success: false,
            error: { code: "NOT_FOUND", message: "检查不存在" },
          },
          { status: 404 },
        ),
    );
    if (e instanceof Response) return e;
    const events = [
      { type: "created", label: "登记", timestamp: e.createdAt, actor: "系统" },
      {
        type: "scheduled",
        label: "预约",
        timestamp: e.scheduledAt,
        actor: "前台",
      },
      {
        type: "started",
        label: "开始",
        timestamp: e.scheduledAt,
        actor: e.deviceId,
      },
      {
        type: "completed",
        label: "完成",
        timestamp: e.completedAt ?? nowIso(),
        actor: e.deviceId,
      },
    ];
    return HttpResponse.json({
      examId: id,
      accessionNumber: e.accessionNumber,
      patientName: e.patientName,
      modality: e.modality,
      bodyPart: e.bodyPart,
      state: e.state,
      totalEvents: events.length,
      events,
    });
  }),

  http.post(`${API_BASE}/exams`, async ({ request }) => {
    const body = (await request.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    // [v3.0.6.33-1] id 需避开 canonical 中已存在的记录 (上一会话新建的 EX005 不能
    //   被本会话的种子计数覆盖写)。
    const usedExamIds = new Set(
      canonicalRows("exams" as MockCollection).map((e) => String(e.id ?? "")),
    );
    examStore.forEach((e) => usedExamIds.add(String(e.id)));
    let seq = examStore.length + 1;
    let id = `EX${String(seq).padStart(3, "0")}`;
    while (usedExamIds.has(id)) {
      seq += 1;
      id = `EX${String(seq).padStart(3, "0")}`;
    }
    // [v3.0.6.32-1] 新登记患者写在 canonical 'patients' 集合; 本地 patientStore 只是种子副本,
    // 只查它会得到「未知患者」。先查 canonical, 再回退种子。
    const sharedPatient = storeList<{ id: string; name?: string }>(
      "patients" as MockCollection,
    ).find((p) => p.id === body.patientId);
    const patient =
      sharedPatient ?? patientStore.find((p) => p.id === body.patientId);
    const record = {
      id,
      patientId: String(body.patientId ?? ""),
      patientName: patient?.name ?? "未知患者",
      accessionNumber: String(
        body.accessionNumber ?? `AC-${dateOnly(0).replace(/-/g, "")}-${id}`,
      ),
      modality: String(body.modality ?? "CT"),
      bodyPart: String(body.bodyPart ?? ""),
      state: "SCHEDULED",
      deviceId: body.deviceId ? String(body.deviceId) : null,
      scheduledAt: body.scheduledAt ? String(body.scheduledAt) : nowIso(),
      createdAt: nowIso(),
      completedAt: null,
    };
    examStore.unshift(record);
    // [v3.0.6.32-1] 同步写入 canonical 'exams' 集合: 工作列表的签到/开始/完成读的是它,
    // 只写本地 examStore 会让新开检查在工作列表里"不存在"。
    try {
      storeCreate("exams" as MockCollection, record);
    } catch {
      /* 已存在或集合不可写时保持原行为 */
    }
    // [v3.0.6.33-1] 响应前落盘, 避免「登记 → 立刻跳转」丢失新检查
    await flushPersistence();
    return HttpResponse.json(record);
  }),

  http.post(`${API_BASE}/exams/:id/notes`, async ({ params, request }) => {
    const id = String(params.id);
    const body = (await request.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    const note = String(body.note ?? "");
    // [v3.0.6.33-1] 写 canonical, 本地 seed 同步; 不存在的检查不再假成功
    const updated = patchCanonicalOrSeed(
      "exams" as MockCollection,
      id,
      { techNotes: note },
      examStore,
    );
    if (!updated)
      return HttpResponse.json(
        { ok: false, examId: id, error: { code: "NOT_FOUND" } },
        { status: 404 },
      );
    return HttpResponse.json({ ok: true, examId: id, techNotes: note });
  }),

  http.delete(`${API_BASE}/exams/:id`, ({ params }) => {
    const id = String(params.id);
    // [v3.0.6.33-1] 同步删除 canonical, 否则删掉的检查会从 IDB/工作列表"复活"
    const removed = removeCanonicalOrSeed(
      "exams" as MockCollection,
      id,
      examStore,
    );
    if (!removed)
      return HttpResponse.json(
        { success: false, error: { code: "NOT_FOUND" } },
        { status: 404 },
      );
    return HttpResponse.json({ success: true, data: null });
  }),
];

// ═══════════════════════════════════════════════════════════════════════════
// 3) Patients (overview / age-distribution / summary / visit-history / patch)
// ═══════════════════════════════════════════════════════════════════════════
const patientHandlers = [
  http.get(`${API_BASE}/patients/overview`, () => {
    // [v3.0.6.34-1] canonical 'patients' 派生 (含 POST 新建), seed 兜底
    const rows = patientStatRows(patientStore);
    const typeDistribution: Record<string, number> = {};
    const genderDistribution: Record<string, number> = {};
    for (const p of rows) {
      const type = String(p.type ?? p.patientType ?? "门诊");
      typeDistribution[type] = (typeDistribution[type] ?? 0) + 1;
      const gender = String(p.gender ?? "未知");
      genderDistribution[gender] = (genderDistribution[gender] ?? 0) + 1;
    }
    const today = dateOnly(0);
    const month = today.slice(0, 7);
    const createdAtOf = (p: StoreRow) =>
      String(p.createdAt ?? p.createdTime ?? p.registeredAt ?? "");
    const todayNew = rows.filter((p) =>
      createdAtOf(p).startsWith(today),
    ).length;
    const monthlyNew = rows.filter((p) =>
      createdAtOf(p).startsWith(month),
    ).length;
    const active = rows.filter((p) => p.deceased !== true).length;
    return HttpResponse.json({
      total: rows.length,
      todayNew,
      monthlyNew,
      active,
      activeRate: rows.length ? round1((active / rows.length) * 100) : 100,
      typeDistribution,
      genderDistribution,
    });
  }),

  http.get(`${API_BASE}/patients/age-distribution`, () => {
    // [v3.0.6.34-1] canonical 'patients' 派生, seed 兜底
    const rows = patientStatRows(patientStore);
    const buckets = [
      { bucket: "0-18", count: 0, male: 0, female: 0 },
      { bucket: "19-40", count: 0, male: 0, female: 0 },
      { bucket: "41-60", count: 0, male: 0, female: 0 },
      { bucket: "60+", count: 0, male: 0, female: 0 },
    ];
    const nowYear = new Date().getFullYear();
    for (const p of rows) {
      const age =
        Number(p.age) > 0
          ? Number(p.age)
          : p.birthDate
            ? nowYear - Number(String(p.birthDate).slice(0, 4))
            : 0;
      const b =
        age <= 18
          ? buckets[0]
          : age <= 40
            ? buckets[1]
            : age <= 60
              ? buckets[2]
              : buckets[3];
      if (!b) continue;
      b.count += 1;
      const g = String(p.gender ?? "").toUpperCase();
      if (g === "男" || g === "MALE" || g === "M") b.male += 1;
      else b.female += 1;
    }
    return HttpResponse.json({ total: rows.length, items: buckets });
  }),

  http.get(`${API_BASE}/patients/:id/summary`, ({ params }) => {
    const id = String(params.id);
    // [v3.0.6.33-1] canonical 'patients' 优先, 本地 seed 兜底; 都没有则 404
    const p = findCanonicalOrSeed(
      "patients" as MockCollection,
      id,
      patientStore,
    );
    if (!p)
      return HttpResponse.json(
        { success: false, error: { code: "NOT_FOUND", message: "患者不存在" } },
        { status: 404 },
      );
    // 检查/报告同源读取 canonical 'exams', 本地 seed 仅补缺
    const patientExams = canonicalRows("exams" as MockCollection).filter(
      (e) => String(e.patientId ?? "") === id,
    );
    const examRows: StoreRow[] =
      patientExams.length > 0
        ? patientExams
        : examStore.filter((e) => String(e.patientId) === id);
    const reportRows: StoreRow[] = (
      patientExams.length > 0
        ? patientExams.filter(
            (e) =>
              e.reportId !== undefined ||
              e.findings !== undefined ||
              e.impression !== undefined ||
              e.status !== undefined,
          )
        : reportStore.filter((r) => String(r.patientId) === id)
    ) as StoreRow[];
    return HttpResponse.json({
      patient: {
        id: p.id,
        name: p.name,
        gender: p.gender,
        birthDate: p.birthDate,
        phone: p.phone,
        type: p.type ?? p.patientType ?? "门诊",
        createdAt: p.createdAt ?? p.createdTime,
      },
      counts: {
        exams: examRows.length,
        reports: reportRows.length,
        followUps: 1,
        criticalValues: criticalAlertRows().filter(
          (c) => String(c.patientId) === id,
        ).length,
        invoices: 2,
      },
      totalCharges: 1860.5,
      recentExams: examRows.slice(0, 3).map((e) => ({
        id: e.id,
        modality: e.modality,
        bodyPart: e.bodyPart,
        state: e.state ?? e.status,
        createdAt: e.createdAt ?? e.createdTime ?? e.scheduledAt,
      })),
      recentReports: reportRows.slice(0, 2).map((r) => ({
        id: r.reportId ?? r.id,
        state: r.state ?? r.status,
        conclusion: r.impression ?? r.conclusion ?? r.diagnosis,
        createdAt: r.createdAt ?? r.createdTime ?? r.reportAt,
      })),
      followUps: [
        {
          id: "FU-001",
          nextDate: dateOnly(14),
          status: "PENDING",
          note: "3 个月后复查",
        },
      ],
      criticals: criticalAlertRows()
        .filter((c) => String(c.patientId) === id)
        .map((c) => ({
          id: c.id,
          description: c.description ?? c.findingDetails ?? c.criticalFinding,
          severity: c.severity,
          state: c.status,
          createdAt: c.createdAt ?? c.reportedTime,
        })),
    });
  }),

  http.get(`${API_BASE}/patients/:id/visit-history`, ({ params }) => {
    const id = String(params.id);
    // [v3.0.6.33-1] 就诊历史从 canonical 'exams' 派生 (同一患者), 不再固定返回假事件;
    //   仅当该患者只存在于本地 seed 时保留演示事件。
    const rows = canonicalRows("exams" as MockCollection).filter(
      (e) => String(e.patientId ?? "") === id,
    );
    const events: Array<Record<string, unknown>> = [];
    for (const e of rows.slice(0, 20)) {
      const date = String(
        e.createdAt ?? e.createdTime ?? e.examAt ?? e.scheduledAt ?? "",
      ).slice(0, 10);
      events.push({
        type: "exam",
        label: `${String(e.modality ?? "检查")} 检查`,
        date,
        detail: String(e.bodyPart ?? e.examItem ?? e.id ?? ""),
        status: "done",
      });
      if (
        e.reportId !== undefined ||
        e.findings !== undefined ||
        e.impression !== undefined ||
        e.status !== undefined
      ) {
        events.push({
          type: "report",
          label: "报告",
          date,
          detail: String(e.reportId ?? e.id ?? ""),
          status: "done",
        });
      }
    }
    if (events.length === 0 && seedFind(patientStore, id)) {
      events.push(
        {
          type: "registration",
          label: "建档",
          date: dateOnly(-120),
          detail: "门诊建档",
          status: "done",
        },
        {
          type: "exam",
          label: "CT 检查",
          date: dateOnly(-30),
          detail: "胸部 CT",
          status: "done",
        },
        {
          type: "report",
          label: "报告发布",
          date: dateOnly(-29),
          detail: "RPT-0001",
          status: "done",
        },
      );
    }
    return HttpResponse.json({
      patientId: id,
      total: events.length,
      events,
    });
  }),

  http.patch(`${API_BASE}/patients/:id`, async ({ params, request }) => {
    const id = String(params.id);
    const body = (await request.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    // [v3.0.6.33-1] 先写 canonical 'patients', 未命中再写本地 seed; 都没有则 404
    const updated = patchCanonicalOrSeed(
      "patients" as MockCollection,
      id,
      body,
      patientStore,
    );
    if (!updated)
      return HttpResponse.json(
        { success: false, error: { code: "NOT_FOUND", message: "患者不存在" } },
        { status: 404 },
      );
    return HttpResponse.json(updated);
  }),
];

// ═══════════════════════════════════════════════════════════════════════════
// 4) Reports (overview / by-doctor / daily-trend / related / templates-apply)
// ═══════════════════════════════════════════════════════════════════════════
// [v3.0.6.34-1] 报告统计行: canonical 'exams' 中带报告特征的行, 否则回退报告 seed
function reportStatRows(): StoreRow[] {
  const rows = examStatRows(reportStore).filter(isReportLike);
  return rows.length > 0 ? rows : reportStore;
}

const reportHandlers = [
  http.get(`${API_BASE}/reports/overview`, () => {
    // [v3.0.6.34-1] canonical 'exams' 报告行派生, seed 兜底
    const rows = reportStatRows();
    const byStatus: Record<string, number> = {};
    for (const r of rows) {
      const s = rowState(r);
      byStatus[s] = (byStatus[s] ?? 0) + 1;
    }
    const today = dateOnly(0);
    const isToday = (r: StoreRow) => {
      const d = rowDateOnly(r);
      return d === "" || d === today;
    };
    const pending = rows.filter(
      (r) =>
        !stateHas(rowState(r), "publish") && !stateHas(rowState(r), "sign"),
    );
    const avgHours = avgMinutesOf(rows, "examAt", "reportAt");
    return HttpResponse.json({
      total: rows.length,
      todayCreated: rows.filter(isToday).length,
      todayCompleted: rows.filter(
        (r) => isToday(r) && isCompletedState(rowState(r)),
      ).length,
      todaySigned: rows.filter(
        (r) => isToday(r) && stateHas(rowState(r), "sign"),
      ).length,
      todayPublished: rows.filter(
        (r) => isToday(r) && stateHas(rowState(r), "publish"),
      ).length,
      criticalCount: rows.filter(
        (r) => r.hasCriticalValue === true || r.isCritical === true,
      ).length,
      pendingCount: pending.length,
      // 超时口径: 待处理且检查时间超过 24h (演示 SLA)
      overdueCount: pending.filter((r) => {
        const t = Date.parse(String(r.examAt ?? r.scheduledAt ?? ""));
        return Number.isFinite(t) && Date.now() - t > 24 * 3600 * 1000;
      }).length,
      avgTurnaroundHours: avgHours !== null ? round1(avgHours / 60) : 3.5,
      byStatus,
    });
  }),

  http.get(`${API_BASE}/reports/by-doctor`, () => {
    // [v3.0.6.34-1] canonical 'exams' 按报告医生分组, 医生名读 canonical 'doctors'
    const rows = reportStatRows();
    const groups = new Map<string, StoreRow[]>();
    for (const r of rows) {
      const id = rowReportDoctor(r);
      if (!id) continue;
      const g = groups.get(id) ?? [];
      g.push(r);
      groups.set(id, g);
    }
    const doctorName = (id: string): string => {
      const d = canonicalFind("doctors" as MockCollection, id);
      if (d?.name) return String(d.name);
      return DOCTORS.find((x) => x.id === id)?.name ?? id;
    };
    let items = [...groups.entries()]
      .map(([id, list]) => {
        const published = list.filter((r) =>
          stateHas(rowState(r), "publish"),
        ).length;
        const avgMin = avgMinutesOf(list, "examAt", "reportAt");
        return {
          id,
          name: doctorName(id),
          total: list.length,
          published,
          pending: list.length - published,
          avgTurnaroundHours: avgMin !== null ? round1(avgMin / 60) : 3,
        };
      })
      .sort((a, b) => b.total - a.total)
      .slice(0, 20);
    // 无医生维度时保留原演示列表
    if (items.length === 0)
      items = DOCTORS.map((d, i) => ({
        id: d.id,
        name: d.name,
        total: 12 - i * 3,
        published: 9 - i * 2,
        pending: 3 - i,
        avgTurnaroundHours: 3 + i,
      }));
    return HttpResponse.json({ items, total: items.length });
  }),

  http.get(`${API_BASE}/reports/daily-trend`, ({ request }) => {
    const days = clampDays(new URL(request.url).searchParams.get("days"));
    // [v3.0.6.34-1] 按 canonical 报告行日期分桶; 无日期时回退确定性演示曲线
    const grouped = new Map<
      string,
      { created: number; published: number; signed: number }
    >();
    for (const r of reportStatRows()) {
      const d = rowDateOnly(r);
      if (!d) continue;
      const g = grouped.get(d) ?? { created: 0, published: 0, signed: 0 };
      g.created += 1;
      const s = rowState(r);
      if (stateHas(s, "publish")) g.published += 1;
      if (stateHas(s, "sign")) g.signed += 1;
      grouped.set(d, g);
    }
    const items = range(days, (i) => {
      const date = dateOnly(i - days + 1);
      const g = grouped.get(date);
      return {
        date,
        created: grouped.size > 0 ? (g?.created ?? 0) : (i * 2) % 8,
        published: grouped.size > 0 ? (g?.published ?? 0) : (i * 2) % 6,
        signed: grouped.size > 0 ? (g?.signed ?? 0) : i % 5,
      };
    });
    return HttpResponse.json({ items, total: items.length });
  }),

  http.get(`${API_BASE}/reports/:id/related`, ({ params }) => {
    const id = String(params.id);
    // [v3.0.6.33-1] canonical 'exams' 优先 (通过 API 新建的报告), seed 兜底;
    //   未知 id 返回 404, 不再把 reportStore[0] 的错误患者/检查当成该报告返回。
    // [v3.0.6.37-1] 404 由公共工具生成 (canonicalRead.readCanonicalOrSeed)
    const r = readCanonicalOrSeed(
      "exams" as MockCollection,
      id,
      reportStore,
      () =>
        HttpResponse.json(
          {
            success: false,
            error: { code: "NOT_FOUND", message: "报告不存在" },
          },
          { status: 404 },
        ),
    );
    if (r instanceof Response) return r;
    const patientId = String(r.patientId ?? "");
    const examId = String(r.examId ?? "");
    const p = patientId
      ? findCanonicalOrSeed(
          "patients" as MockCollection,
          patientId,
          patientStore,
        )
      : null;
    const e = examId
      ? findCanonicalOrSeed("exams" as MockCollection, examId, examStore)
      : r;
    // 同患者既往报告: canonical 报告行 + 本地 seed, 按 id 去重
    const prevMap = new Map<string, Record<string, unknown>>();
    canonicalRows("exams" as MockCollection)
      .filter(
        (x) =>
          String(x.patientId ?? "") === patientId &&
          String(x.reportId ?? x.id ?? "") !== id &&
          (x.reportId !== undefined ||
            x.findings !== undefined ||
            x.impression !== undefined ||
            x.status !== undefined),
      )
      .forEach((x) =>
        prevMap.set(String(x.reportId ?? x.id), {
          id: x.reportId ?? x.id,
          state: x.state ?? x.status,
          findings: x.findings,
          conclusion: x.impression ?? x.conclusion ?? x.diagnosis,
          createdAt: x.createdTime ?? x.createdAt ?? x.reportAt,
          isCritical: x.hasCriticalValue,
        }),
      );
    reportStore
      .filter((x) => String(x.patientId) === patientId && x.id !== id)
      .forEach((x) => {
        if (!prevMap.has(String(x.id)))
          prevMap.set(String(x.id), {
            id: x.id,
            state: x.state,
            findings: x.findings,
            conclusion: x.conclusion,
            createdAt: x.createdAt,
            isCritical: x.isCritical,
          });
      });
    // 危急值: canonical 'criticalEvents' 优先 + 本地 seed (统一 helper, 按患者过滤)
    const criticalMap = new Map<string, Record<string, unknown>>();
    criticalAlertRows()
      .filter((c) => String(c.patientId ?? "") === patientId)
      .forEach((c) => criticalMap.set(String(c.id), c));
    return HttpResponse.json({
      reportId: id,
      patient: p
        ? {
            id: p.id,
            name: p.name,
            gender: p.gender,
            birthDate: p.birthDate,
            phone: p.phone,
          }
        : null,
      exam: e
        ? {
            id: e.id,
            accessionNumber: e.accessionNumber,
            modality: e.modality,
            bodyPart: e.bodyPart,
            state: e.state ?? e.status,
            scheduledAt: e.scheduledAt,
            completedAt: e.completedAt,
          }
        : null,
      previousReports: [...prevMap.values()],
      followUpPlans: [
        {
          id: "FU-001",
          planDate: dateOnly(-5),
          nextDate: dateOnly(14),
          status: "PENDING",
          note: "复查",
        },
      ],
      criticalValues: [...criticalMap.values()].map((c) => ({
        id: c.id,
        description: c.description ?? c.criticalFinding ?? c.findingDetails,
        severity: c.severity,
        state: c.status,
        createdAt: c.createdAt ?? c.reportedTime,
        linkedByReport: String(c.patientId ?? "") === patientId,
      })),
    });
  }),

  http.post(
    `${API_BASE}/reports/:id/templates-apply`,
    async ({ params, request }) => {
      const id = String(params.id);
      const body = (await request.json().catch(() => ({}))) as Record<
        string,
        unknown
      >;
      // [v3.0.6.33-1] canonical 优先; 未知 id 404 而不是套用 seed 第 0 条
      const r = findCanonicalOrSeed("exams" as MockCollection, id, reportStore);
      if (!r)
        return HttpResponse.json(
          {
            success: false,
            error: { code: "NOT_FOUND", message: "报告不存在" },
          },
          { status: 404 },
        );
      const mode = String(body.mode ?? "append");
      const appended = "【模板应用】双肺纹理清晰，未见明显实质性病变。";
      const prevFindings = String(r.findings ?? "");
      const nextFindings =
        mode === "overwrite"
          ? appended
          : `${prevFindings ? prevFindings + "\n" : ""}${appended}`;
      const updated = patchCanonicalOrSeed(
        "exams" as MockCollection,
        id,
        { findings: nextFindings },
        reportStore,
      );
      return HttpResponse.json({
        ...(updated ?? r),
        templateApplied: {
          templateId: String(body.templateId ?? "tpl-1"),
          name: "胸部 CT 常规模板",
          mode,
        },
      });
    },
  ),
];

// ═══════════════════════════════════════════════════════════════════════════
// 5) AI Diagnosis (results / cases)
// ═══════════════════════════════════════════════════════════════════════════
const aiResult = (
  id: string,
  model: string,
  patientName: string,
  modality: string,
  status: string,
): Record<string, unknown> => ({
  id,
  studyId: `EX00${id.slice(-1)}`,
  patientName,
  modality,
  status,
  modelVersion: `${model}-v1.2.0`,
  confidence: 0.92,
  createdAt: nowIso(),
});
const aiDiagnosisHandlers = [
  http.get(`${API_BASE}/ai-diagnosis/cases`, () =>
    HttpResponse.json({
      lungCad: {
        total: 12,
        byCategory: [
          { key: "nodule", count: 7 },
          { key: "mass", count: 5 },
        ],
      },
      breastCad: {
        total: 9,
        byCategory: [
          { key: "mass", count: 5 },
          { key: "calcification", count: 4 },
        ],
      },
      fractureCad: {
        total: 6,
        byCategory: [
          { key: "rib", count: 4 },
          { key: "limb", count: 2 },
        ],
      },
      cardiacAi: {
        total: 5,
        byCategory: [
          { key: "stenosis", count: 3 },
          { key: "plaque", count: 2 },
        ],
      },
      generatedAt: nowIso(),
    }),
  ),
  http.get(`${API_BASE}/ai-diagnosis/cases/:model/:id`, ({ params }) =>
    HttpResponse.json({
      id: String(params.id),
      studyId: `EX00${String(params.id).slice(-1)}`,
      patientName: "张伟",
      status: "confirmed",
      createdAt: nowIso(),
      model: String(params.model),
    }),
  ),
  http.get(`${API_BASE}/ai-diagnosis/:model/results`, ({ params }) => {
    const model = String(params.model);
    return HttpResponse.json([
      aiResult("1", model, "张伟", "CT", "auto"),
      aiResult("2", model, "李娜", "MR", "reviewed"),
      aiResult("3", model, "王强", "CT", "confirmed"),
    ]);
  }),
  http.get(`${API_BASE}/ai-diagnosis/:model/results/:id`, ({ params }) =>
    HttpResponse.json(
      aiResult(String(params.id), String(params.model), "张伟", "CT", "auto"),
    ),
  ),
  http.post(
    `${API_BASE}/ai-diagnosis/:model/results/:id/review`,
    async ({ params, request }) => {
      const body = (await request.json().catch(() => ({}))) as Record<
        string,
        unknown
      >;
      return HttpResponse.json({
        ...aiResult(
          String(params.id),
          String(params.model),
          "张伟",
          "CT",
          String(body.status ?? "confirmed"),
        ),
        comment: body.comment ?? null,
      });
    },
  ),
];

// ═══════════════════════════════════════════════════════════════════════════
// 7) AI Draft / AI Platform review / Fusion workspace
// ═══════════════════════════════════════════════════════════════════════════
const draftResult = (): Record<string, unknown> => ({
  paragraphs: [
    {
      id: "p1",
      heading: "检查所见",
      content: "双肺纹理清晰，未见明显实质性病变。",
      confidence: 0.93,
      editable: true,
    },
    {
      id: "p2",
      heading: "诊断意见",
      content: "胸部 CT 未见明显异常。",
      confidence: 0.9,
      editable: true,
    },
  ],
  overallConfidence: 0.91,
  modelVersion: "g005-ai-v2",
  tokensUsed: 512,
});
const aiDraftHandlers = [
  http.post(`${API_BASE}/ai-draft/generate`, () =>
    HttpResponse.json({
      id: `draft-${Date.now()}`,
      draftText: "双肺纹理清晰，未见明显实质性病变。",
      findings: "双肺纹理清晰",
      impression: "未见明显异常",
      confidence: 0.92,
      modelVersion: "g005-ai-v2",
    }),
  ),
  http.post(`${API_BASE}/ai-draft/continue`, () =>
    HttpResponse.json({
      id: `draft-${Date.now()}`,
      draftText: "双肺纹理清晰，未见明显实质性病变。建议定期随访。",
      confidence: 0.9,
      modelVersion: "g005-ai-v2",
    }),
  ),
  http.post(`${API_BASE}/ai-draft/rewrite`, () =>
    HttpResponse.json({
      id: `draft-${Date.now()}`,
      draftText: "双肺透亮度正常，未见实质性病变。",
      confidence: 0.9,
      modelVersion: "g005-ai-v2",
    }),
  ),
  http.get(`${API_BASE}/ai/fusion-workspace`, () =>
    HttpResponse.json({
      studies: [
        {
          id: "FS-001",
          patient: "张伟",
          modalities: "CT+PET",
          fusionScore: 0.88,
          findings: 3,
          aiAlerts: 1,
          status: "complete",
          date: dateOnly(0),
        },
      ],
      aiInsights: [
        {
          id: "AI-001",
          type: "lesion",
          finding: "右肺上叶结节",
          confidence: 0.91,
          modality: "CT",
          source: "lung-cad",
          actionable: true,
        },
      ],
    }),
  ),
  http.post(`${API_BASE}/ai/draft`, () => HttpResponse.json(draftResult())),
  http.post(`${API_BASE}/ai/draft/continue`, () =>
    HttpResponse.json(draftResult()),
  ),
  http.post(`${API_BASE}/ai/draft/rewrite`, () =>
    HttpResponse.json(draftResult()),
  ),
  http.post(`${API_BASE}/ai/review`, async ({ request }) => {
    const body = (await request.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    return HttpResponse.json({
      reviewId: `rev-${Date.now()}`,
      score: 92,
      suggestions: ["建议补充既往史"],
      approved: true,
      reportText: body.reportText ?? "",
    });
  }),
];

// ═══════════════════════════════════════════════════════════════════════════
// 8) Audit (overview / high-risk / action-trend / user-activity)
// ═══════════════════════════════════════════════════════════════════════════
const auditHandlers = [
  // [fix v3.0.6.15-4] 与 backend audit.service / auditApi.ts DTO 对齐 (原形状漂移导致 /audit 页崩溃)
  http.get(`${API_BASE}/audit/overview`, () => {
    const topActions = [
      { action: "UPDATE_REPORT", count: 540 },
      { action: "LOGIN", count: 360 },
      { action: "CREATE_REPORT", count: 320 },
      { action: "DELETE_REPORT", count: 60 },
    ];
    const totalOperations = topActions.reduce((s, a) => s + a.count, 0);
    const failedCount = 26;
    const successCount = totalOperations - failedCount;
    return HttpResponse.json({
      date: dateOnly(0),
      todayOperations: 42,
      activeUsers: DOCTORS.length,
      highRiskCount: 3,
      successCount,
      failedCount,
      successRate: Math.round((successCount / totalOperations) * 1000) / 10,
      totalOperations,
      topActions,
      seeded: true,
    });
  }),
  http.get(`${API_BASE}/audit/high-risk`, () => {
    const dn = (i: number) => DOCTORS[i % DOCTORS.length]!.name;
    const actions = [
      {
        action: "DELETE_REPORT",
        pattern: "delete",
        patternZh: "删除",
        count: 12,
        lastAt: nowIso(),
        recentUsers: [dn(0), dn(1)],
      },
      {
        action: "EXPORT_CSV",
        pattern: "export",
        patternZh: "导出",
        count: 34,
        lastAt: nowIso(),
        recentUsers: [dn(2)],
      },
      {
        action: "BATCH_UPDATE",
        pattern: "batch",
        patternZh: "批量",
        count: 8,
        lastAt: nowIso(),
        recentUsers: [dn(0), dn(2)],
      },
      {
        action: "DELETE_PATIENT",
        pattern: "delete",
        patternZh: "删除",
        count: 3,
        lastAt: nowIso(),
        recentUsers: [dn(1)],
      },
    ];
    return HttpResponse.json({
      total: actions.reduce((s, a) => s + a.count, 0),
      byPattern: [
        { pattern: "delete", patternZh: "删除", count: 15 },
        { pattern: "export", patternZh: "导出", count: 34 },
        { pattern: "batch", patternZh: "批量", count: 8 },
      ],
      actions,
      seeded: true,
    });
  }),
  http.get(`${API_BASE}/audit/action-trend`, ({ request }) => {
    const days = clampDays(new URL(request.url).searchParams.get("days"));
    return HttpResponse.json(
      range(days, (i) => {
        const d = dateOnly(i - days + 1);
        return {
          date: d,
          label: d.slice(5),
          total: 20 + ((i * 7) % 40),
          highRisk: i % 5 === 0 ? 3 : 0,
          failed: i % 7 === 0 ? 2 : 0,
          seeded: true,
        };
      }),
    );
  }),
  http.get(`${API_BASE}/audit/user-activity`, ({ request }) => {
    const limit = clampDays(new URL(request.url).searchParams.get("limit"), 20);
    return HttpResponse.json(
      range(limit, (i) => {
        const doc = DOCTORS[i % DOCTORS.length]!;
        return {
          userId: doc.id,
          userName: doc.name,
          count: 40 - ((i * 3) % 30),
          lastActive: nowIso(),
          successRate: 88 + (i % 12),
        };
      }),
    );
  }),
];

// ═══════════════════════════════════════════════════════════════════════════
// 9) MFA TOTP
// ═══════════════════════════════════════════════════════════════════════════
const mfaHandlers = [
  http.post(`${API_BASE}/auth/totp/setup`, () =>
    HttpResponse.json({
      secret: "JBSWY3DPEHPK3PXP",
      otpauthUrl: "otpauth://totp/G005:demo?secret=JBSWY3DPEHPK3PXP",
      qrCode: null,
    }),
  ),
  http.post(`${API_BASE}/auth/totp/verify`, async ({ request }) => {
    const body = (await request.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    const code = String(body.code ?? "");
    return HttpResponse.json({
      verified: code.length === 6,
      enabled: code.length === 6,
    });
  }),
  http.post(`${API_BASE}/auth/totp/disable`, () =>
    HttpResponse.json({ disabled: true }),
  ),
];

// ═══════════════════════════════════════════════════════════════════════════
// 10) Auto collection tasks (create / detail)
// ═══════════════════════════════════════════════════════════════════════════
const autoTasks: StoreRow[] = [
  {
    id: "AC-T1",
    ruleId: "AC-R1",
    name: "每日 CT 质控采集",
    status: "completed",
    progress: 100,
    startedAt: nowIso(),
    finishedAt: nowIso(),
  },
  {
    id: "AC-T2",
    ruleId: "AC-R2",
    name: "MR 序列完整性采集",
    status: "running",
    progress: 45,
    startedAt: nowIso(),
    finishedAt: null,
  },
];
const autoCollectionHandlers = [
  http.get(`${API_BASE}/auto-collection/tasks/:id`, ({ params }) =>
    HttpResponse.json(
      autoTasks.find((t) => t.id === String(params.id)) ?? autoTasks[0],
    ),
  ),
  http.post(`${API_BASE}/auto-collection/tasks`, async ({ request }) => {
    const body = (await request.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    const record = {
      id: `AC-T${autoTasks.length + 1}`,
      ruleId: String(body.ruleId ?? "AC-R1"),
      name: String(body.name ?? "自动采集任务"),
      status: "queued",
      progress: 0,
      startedAt: nowIso(),
      finishedAt: null,
    };
    autoTasks.unshift(record);
    return HttpResponse.json(record);
  }),
];

// ═══════════════════════════════════════════════════════════════════════════
// 11) Clinical feedback detail
// ═══════════════════════════════════════════════════════════════════════════
const clinicalFeedbackHandlers = [
  http.get(`${API_BASE}/clinical-feedback/:id`, ({ params }) =>
    HttpResponse.json({
      id: String(params.id),
      reportId: "RPT-0001",
      patientId: "P001",
      patientName: "张伟",
      type: "objection",
      content: "结论与临床不符，请复核",
      submittedBy: "王医生",
      department: "急诊科",
      status: "SUBMITTED",
      createdAt: nowIso(),
      updatedAt: nowIso(),
    }),
  ),
];

// ═══════════════════════════════════════════════════════════════════════════
// 12) Consent education verify
// ═══════════════════════════════════════════════════════════════════════════
const consentEducationHandlers = [
  http.get(`${API_BASE}/consent-education/verify`, () =>
    HttpResponse.json({
      verified: true,
      consentId: "CE-001",
      patientId: "P001",
      signedAt: nowIso(),
      status: "signed",
    }),
  ),
];

// ═══════════════════════════════════════════════════════════════════════════
// 13) Cosign rules (create / delete)
// ═══════════════════════════════════════════════════════════════════════════
const cosignRules: StoreRow[] = [
  {
    id: "CR-001",
    name: "危急报告双签",
    condition: "isCritical == true",
    requiredRoles: ["主任医师"],
    enabled: true,
  },
  {
    id: "CR-002",
    name: "科研报告双签",
    condition: 'purpose == "research"',
    requiredRoles: ["副主任医师"],
    enabled: true,
  },
];
const cosignHandlers = [
  http.post(`${API_BASE}/cosign/rules`, async ({ request }) => {
    const body = (await request.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    const record = {
      id: `CR-${cosignRules.length + 1}`,
      name: String(body.name ?? "双签规则"),
      condition: String(body.condition ?? ""),
      requiredRoles: body.requiredRoles ?? [],
      enabled: body.enabled !== false,
    };
    cosignRules.push(record);
    return HttpResponse.json(record);
  }),
  http.delete(`${API_BASE}/cosign/rules/:key`, ({ params }) => {
    const idx = cosignRules.findIndex((r) => r.id === String(params.key));
    if (idx >= 0) cosignRules.splice(idx, 1);
    return HttpResponse.json({ success: true });
  }),
];

// ═══════════════════════════════════════════════════════════════════════════
// 14) Critical alert flow (aggregate / notify / confirm / treat / close / for-report)
// ═══════════════════════════════════════════════════════════════════════════
const criticalAlertHandlers = [
  http.get(`${API_BASE}/critical-alert/for-report/:reportId`, ({ params }) => {
    const reportId = String(params.reportId);
    // [v3.0.6.35-1] 报告先查 canonical 'exams', 再查正文索引, 最后 seed
    const r =
      findCanonicalOrSeed("exams" as MockCollection, reportId, reportStore) ??
      canonicalFind("reports" as MockCollection, reportId);
    const patientId = String(r?.patientId ?? "");
    return HttpResponse.json(
      criticalAlertRows()
        .filter(
          (c) => patientId !== "" && String(c.patientId ?? "") === patientId,
        )
        .map(toAlertView),
    );
  }),
  http.get(`${API_BASE}/critical-alert`, () =>
    HttpResponse.json(criticalAlertRows().map(toAlertView)),
  ),
  http.post(`${API_BASE}/critical-alert`, async ({ request }) => {
    const body = (await request.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    const record: StoreRow & { id: string } = {
      id: nextCriticalAlertId(),
      patientId: String(body.patientId ?? ""),
      patientName: String(body.patientName ?? ""),
      studyId: String(body.studyId ?? ""),
      modality: String(body.modality ?? ""),
      alertType: String(body.alertType ?? "critical_value"),
      severity: String(body.severity ?? "critical"),
      title: String(body.title ?? "危急值告警"),
      description: String(body.description ?? ""),
      status: "active",
      step: 0,
      flowStatus: "triggered",
      flowSteps: { triggered: nowIso() },
      createdAt: nowIso(),
    };
    // 写 canonical; canonical 集合不可写时退回本地 seed (纯演示兜底)
    try {
      storeCreate("criticalEvents" as MockCollection, record);
    } catch {
      criticalStore.unshift(record);
    }
    return HttpResponse.json(record);
  }),
  http.post(`${API_BASE}/critical-alert/alerts/:id/notify`, ({ params }) => {
    const id = String(params.id);
    const updated = updateCriticalAlertFlow(id, "notify");
    return updated ? HttpResponse.json(updated) : criticalNotFound(id);
  }),
  http.post(`${API_BASE}/critical-alert/alerts/:id/confirm`, ({ params }) => {
    const id = String(params.id);
    const updated = updateCriticalAlertFlow(id, "confirm");
    return updated ? HttpResponse.json(updated) : criticalNotFound(id);
  }),
  http.post(`${API_BASE}/critical-alert/alerts/:id/treat`, ({ params }) => {
    const id = String(params.id);
    const updated = updateCriticalAlertFlow(id, "treat");
    return updated ? HttpResponse.json(updated) : criticalNotFound(id);
  }),
  http.post(`${API_BASE}/critical-alert/alerts/:id/close`, ({ params }) => {
    const id = String(params.id);
    const updated = updateCriticalAlertFlow(id, "close");
    return updated ? HttpResponse.json(updated) : criticalNotFound(id);
  }),
];

// ═══════════════════════════════════════════════════════════════════════════
// 15) Critical statistics (overview / daily-trend / by-department / timeline)
// ═══════════════════════════════════════════════════════════════════════════
const criticalStatsHandlers = [
  http.get(`${API_BASE}/criticals/overview`, () => {
    // [v3.0.6.35-1] canonical 'criticalEvents' 优先, 本地 seed 兜底
    const rows = criticalAlertRows().map(toAlertView);
    const bySeverity: Record<string, number> = {};
    const byState: Record<string, number> = {};
    for (const c of rows) {
      bySeverity[String(c.severity)] =
        (bySeverity[String(c.severity)] ?? 0) + 1;
      byState[String(c.status)] = (byState[String(c.status)] ?? 0) + 1;
    }
    const today = dateOnly(0);
    return HttpResponse.json({
      total: rows.length,
      todayCount: rows.filter(
        (c) => String(c.createdAt ?? "").slice(0, 10) === today,
      ).length,
      unhandled: rows.filter((c) => c.status === "active").length,
      timeoutCount: 0,
      avgResponseMin: 6.5,
      avgCloseMin: 42,
      bySeverity,
      byState,
    });
  }),
  http.get(`${API_BASE}/criticals/by-department`, () => {
    const items = ["急诊科", "放射科", "呼吸科"].map((d, i) => ({
      department: d,
      total: 8 - i * 2,
      success: 7 - i * 2,
      pending: 1,
      escalated: i,
      successRate: 87.5 - i * 5,
    }));
    return HttpResponse.json({ items, total: items.length });
  }),
  http.get(`${API_BASE}/criticals/daily-trend`, ({ request }) => {
    const days = clampDays(new URL(request.url).searchParams.get("days"));
    const items = range(days, (i) => ({
      date: dateOnly(i - days + 1),
      found: (i * 2) % 6,
      closed: (i * 2) % 5,
    }));
    return HttpResponse.json({ items, total: items.length });
  }),
  http.get(`${API_BASE}/criticals/:id/timeline`, ({ params }) => {
    const id = String(params.id);
    // [v3.0.6.35-1] canonical 优先, seed 兜底; 未知 id 404 (不再回退种子第 0 条)
    const c = findCriticalAlert(id);
    if (!c) return criticalNotFound(id);
    const view = toAlertView(c);
    const flowSteps = (view.flowSteps ?? {}) as Record<
      string,
      string | undefined
    >;
    const events = [
      {
        type: "triggered",
        label: "触发",
        timestamp: view.createdAt,
        actor: "AI",
      },
      {
        type: "notified",
        label: "通知",
        timestamp: flowSteps.notified ?? view.createdAt,
        actor: "系统",
      },
      {
        type: "confirmed",
        label: "确认",
        timestamp: flowSteps.confirmed ?? view.createdAt,
        actor: "临床",
      },
    ];
    return HttpResponse.json({
      criticalId: id,
      state: view.status,
      severity: view.severity,
      steps: {
        triggered: true,
        notified: Boolean(flowSteps.notified),
        confirmed: Boolean(flowSteps.confirmed),
        treating: Boolean(flowSteps.treating),
        closed: Boolean(flowSteps.closed),
      },
      totalEvents: events.length,
      events,
    });
  }),
];

// ═══════════════════════════════════════════════════════════════════════════
// 16) Dental
// ═══════════════════════════════════════════════════════════════════════════
const dentalHandlers = [
  // 注: GET /dental/ceph/landmarks 已由 dentalHandlers 提供, 此处仅补 :id 参数版
  http.get(`${API_BASE}/dental/ceph/:id/landmarks`, ({ params }) =>
    HttpResponse.json({
      studyId: String(params.id),
      landmarks: [
        { key: "S", x: 10, y: 20, label: "蝶鞍中心" },
        { key: "N", x: 12, y: 18, label: "鼻根点" },
      ],
    }),
  ),
  http.get(`${API_BASE}/dental/studies/:id/dicom-paths`, ({ params }) =>
    HttpResponse.json({
      series: [
        {
          path: `/pacs/dental/${String(params.id)}/series/1`,
          modality: "CBCT",
          instanceCount: 320,
        },
      ],
    }),
  ),
  http.get(`${API_BASE}/dental/ortho/plans/:id`, ({ params }) =>
    HttpResponse.json({
      id: String(params.id),
      patientId: "P001",
      alignerCount: 24,
      stageCount: 12,
      status: "in_progress",
      createdAt: nowIso(),
    }),
  ),
  http.get(`${API_BASE}/dental/volume/studies/:id/curve-path`, ({ params }) =>
    HttpResponse.json({
      studyId: String(params.id),
      points: [
        { x: 0, y: 0, z: 0 },
        { x: 1, y: 0.5, z: 0.2 },
      ],
    }),
  ),
  http.get(`${API_BASE}/dental/schedule/appointments/:id`, ({ params }) =>
    HttpResponse.json({
      id: String(params.id),
      patientId: "P001",
      patientName: "张伟",
      startAt: nowIso(),
      status: "confirmed",
      chair: "椅位 1",
    }),
  ),
  http.put(
    `${API_BASE}/dental/appointments/:id`,
    async ({ params, request }) => {
      const body = (await request.json().catch(() => ({}))) as Record<
        string,
        unknown
      >;
      return HttpResponse.json({
        id: String(params.id),
        ...body,
        updatedAt: nowIso(),
      });
    },
  ),
  http.patch(
    `${API_BASE}/dental/ai-findings/:id`,
    async ({ params, request }) => {
      const body = (await request.json().catch(() => ({}))) as Record<
        string,
        unknown
      >;
      return HttpResponse.json({
        id: String(params.id),
        ...body,
        updatedAt: nowIso(),
      });
    },
  ),
  http.post(
    `${API_BASE}/dental/ortho/aligner-plans/:id/stages`,
    async ({ params, request }) => {
      const body = (await request.json().catch(() => ({}))) as Record<
        string,
        unknown
      >;
      return HttpResponse.json({
        planId: String(params.id),
        stageCount: Number(body.stageCount ?? 12),
        generatedAt: nowIso(),
        stages: range(Number(body.stageCount ?? 12), (i) => ({
          stage: i + 1,
          movements: [],
        })),
      });
    },
  ),
  http.post(
    `${API_BASE}/dental/ortho/aligner-plans/:id/progress`,
    ({ params }) =>
      HttpResponse.json({
        planId: String(params.id),
        progress: 50,
        completedStages: 6,
        totalStages: 12,
        updatedAt: nowIso(),
      }),
  ),
  http.post(`${API_BASE}/dental/volume/presets/:id/apply`, ({ params }) =>
    HttpResponse.json({
      presetId: String(params.id),
      applied: true,
      appliedAt: nowIso(),
    }),
  ),
];

// ═══════════════════════════════════════════════════════════════════════════
// 17) Devices (patch device + schedule blocks)
// ═══════════════════════════════════════════════════════════════════════════
const deviceBlocks: StoreRow[] = [
  {
    id: "BLK-001",
    deviceId: "DEV001",
    reason: "maintenance",
    startAt: "2026-09-22T08:00:00.000Z",
    endAt: "2026-09-22T10:00:00.000Z",
    note: "定期保养",
  },
];
const deviceHandlers = [
  http.get(`${API_BASE}/devices/schedule/blocks/:id/suggest`, ({ params }) =>
    HttpResponse.json({
      blockId: String(params.id),
      suggestions: [
        {
          startAt: "2026-09-23T08:00:00.000Z",
          endAt: "2026-09-23T10:00:00.000Z",
          score: 0.92,
        },
      ],
    }),
  ),
  http.patch(`${API_BASE}/devices/:id`, async ({ params, request }) => {
    const body = (await request.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    return HttpResponse.json({
      id: String(params.id),
      ...body,
      updatedAt: nowIso(),
    });
  }),
  http.post(`${API_BASE}/devices/schedule/blocks`, async ({ request }) => {
    const body = (await request.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    const record = {
      id: `BLK-${deviceBlocks.length + 1}`,
      deviceId: String(body.deviceId ?? "DEV001"),
      reason: String(body.reason ?? "maintenance"),
      startAt: String(body.startAt ?? nowIso()),
      endAt: String(body.endAt ?? nowIso()),
      note: body.note ? String(body.note) : null,
    };
    deviceBlocks.push(record);
    return HttpResponse.json(record);
  }),
  http.patch(
    `${API_BASE}/devices/schedule/blocks/:id`,
    async ({ params, request }) => {
      const body = (await request.json().catch(() => ({}))) as Record<
        string,
        unknown
      >;
      const b = deviceBlocks.find((x) => x.id === String(params.id));
      if (b) Object.assign(b, body);
      return HttpResponse.json(b ?? { id: String(params.id), ...body });
    },
  ),
  http.delete(`${API_BASE}/devices/schedule/blocks/:id`, ({ params }) => {
    const idx = deviceBlocks.findIndex((x) => x.id === String(params.id));
    if (idx >= 0) deviceBlocks.splice(idx, 1);
    return HttpResponse.json({ success: true });
  }),
];

// ═══════════════════════════════════════════════════════════════════════════
// 18) DICOM SR measurement templates
// ═══════════════════════════════════════════════════════════════════════════
// [fix] 与 MeasurementTemplate 结构对齐 (templateId/templateName/bodyPart/purpose/measurements/snomedFindings);
//   原 stub { id, name, category, modality, unit, code } 缺少 measurements/snomedFindings,
//   导致 DicomSrPage 表格 render v.length 及详情 measurements.length/snomedFindings.map 崩溃。
/** SR 模板种子行: 下方按 category/modality 聚合时直接读取这两个字段。 */
type SrTemplateSeedRow = StoreRow & { category: string; modality?: string };

const srTemplates: SrTemplateSeedRow[] = [
  {
    id: "SRT-001",
    templateId: "tid1500",
    templateName: "冠脉狭窄测量",
    modality: "CT",
    bodyPart: "心脏",
    category: "cardiac",
    purpose: "冠状动脉 CTA 狭窄定量测量",
    measurements: [
      {
        code: "308036002",
        scheme: "SCT",
        meaning: "管腔狭窄程度",
        unit: "%",
        normalRange: { max: 50, label: "< 50% (非显著)" },
        description: "狭窄最重处管腔直径百分比",
      },
      {
        code: "414661004",
        scheme: "SCT",
        meaning: "最小管腔直径",
        unit: "mm",
        normalRange: { min: 2 },
        description: "狭窄段最小管腔直径 (参考血管) ",
      },
    ],
    snomedFindings: ["414024009"],
  },
  {
    id: "SRT-002",
    templateId: "tid1500",
    templateName: "肺结节径线",
    modality: "CT",
    bodyPart: "胸部",
    category: "chest",
    purpose: "肺结节长径/短径/体积测量",
    measurements: [
      {
        code: "414693000",
        scheme: "SCT",
        meaning: "结节长径",
        unit: "mm",
        normalRange: { max: 30 },
        description: "结节最大径线",
      },
      {
        code: "414700007",
        scheme: "SCT",
        meaning: "结节体积",
        unit: "mm³",
        normalRange: { max: 1000 },
        description: "结节三维体积",
      },
    ],
    snomedFindings: ["396230008"],
  },
  {
    id: "SRT-003",
    templateId: "tid2000",
    templateName: "脑出血定量",
    modality: "CT",
    bodyPart: "头颅",
    category: "neuro",
    purpose: "脑出血体积与中线偏移测量",
    measurements: [
      {
        code: "274100004",
        scheme: "SCT",
        meaning: "血肿体积",
        unit: "mL",
        normalRange: { max: 30 },
        description: "脑实质血肿体积",
      },
      {
        code: "307277003",
        scheme: "SCT",
        meaning: "中线偏移",
        unit: "mm",
        normalRange: { max: 5 },
        description: "中线结构偏移距离",
      },
    ],
    snomedFindings: ["274100004"],
  },
];
// [fix] categories 需与 MeasurementTemplateCategory { category, count, modalities } 对齐,
//   原返回 { key, name } 导致 DicomSrPage 渲染 c.modalities.join('/') 崩溃 (reading 'join')。
const srTemplateCategories = () => {
  const map = new Map<
    string,
    { category: string; count: number; modalities: Set<string> }
  >();
  for (const tpl of srTemplates) {
    const entry = map.get(tpl.category) ?? {
      category: tpl.category,
      count: 0,
      modalities: new Set<string>(),
    };
    entry.count += 1;
    if (tpl.modality) entry.modalities.add(tpl.modality);
    map.set(tpl.category, entry);
  }
  return [...map.values()].map((c) => ({
    category: c.category,
    count: c.count,
    modalities: [...c.modalities],
  }));
};
const srHandlers = [
  http.get(`${API_BASE}/dicom-sr/measurement-templates/categories`, () =>
    HttpResponse.json(srTemplateCategories()),
  ),
  http.get(`${API_BASE}/dicom-sr/measurement-templates`, () =>
    HttpResponse.json(srTemplates),
  ),
  http.get(`${API_BASE}/dicom-sr/measurement-templates/:id`, ({ params }) =>
    HttpResponse.json(
      srTemplates.find((t) => t.id === String(params.id)) ?? srTemplates[0],
    ),
  ),
];

// ═══════════════════════════════════════════════════════════════════════════
// 19) DICOMweb studies/series/instances (read)
// ═══════════════════════════════════════════════════════════════════════════
const dicomWebHandlers = [
  http.get(
    `${API_BASE}/dicom-web/studies/:study/series/:series/instances/:instance/metadata`,
    ({ params }) =>
      HttpResponse.json({
        "00020002": { vr: "UI", Value: ["1.2.840.10008.5.1.4.1.1.2"] },
        "00020003": { vr: "UI", Value: [String(params.instance)] },
        "00020010": { vr: "UI", Value: ["1.2.840.10008.1.2.1"] },
        "00080016": { vr: "UI", Value: ["1.2.840.10008.5.1.4.1.1.2"] },
        "00080018": { vr: "UI", Value: [String(params.instance)] },
        "00080020": { vr: "DA", Value: ["20260501"] },
        "00080030": { vr: "TM", Value: ["131000"] },
        "00080050": { vr: "SH", Value: ["20260501680"] },
        "00080060": { vr: "CS", Value: ["CT"] },
        "00080070": { vr: "LO", Value: ["G005 Imaging"] },
        "00080080": { vr: "LO", Value: ["G005 Demonstration Hospital"] },
        "00081030": { vr: "LO", Value: ["Chest CT"] },
        "0008103E": { vr: "LO", Value: ["Axial Soft Tissue"] },
        "00100010": { vr: "PN", Value: [{ Alphabetic: "ZHANG^WEI" }] },
        "00100020": { vr: "LO", Value: ["RAD-P001"] },
        "00100030": { vr: "DA", Value: ["19960101"] },
        "00100040": { vr: "CS", Value: ["M"] },
        "00180015": { vr: "CS", Value: ["CHEST"] },
        "00180050": { vr: "DS", Value: [2.5] },
        "0020000D": { vr: "UI", Value: [String(params.study)] },
        "0020000E": { vr: "UI", Value: [String(params.series)] },
        "00200011": { vr: "IS", Value: [1] },
        "00200013": { vr: "IS", Value: [1] },
        "00200032": { vr: "DS", Value: [-125, -125, 42.5] },
        "00200037": { vr: "DS", Value: [1, 0, 0, 0, 1, 0] },
        "00280010": { vr: "US", Value: [512] },
        "00280011": { vr: "US", Value: [512] },
        "00280030": { vr: "DS", Value: [0.68, 0.68] },
        "00280100": { vr: "US", Value: [16] },
        "00281050": { vr: "DS", Value: [40] },
        "00281051": { vr: "DS", Value: [400] },
        "7FE00010": {
          vr: "OW",
          InlineBinary:
            "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
        },
      }),
  ),
  http.get(
    `${API_BASE}/dicom-web/studies/:study/series/:series/instances/:instance`,
    () => HttpResponse.json({}, { status: 200 }),
  ),
  http.get(
    `${API_BASE}/dicom-web/studies/:study/series/:series`,
    ({ params }) =>
      HttpResponse.json({
        "0020000E": { vr: "UI", Value: [String(params.series)] },
        "00080060": { vr: "CS", Value: ["CT"] },
        "00201209": { vr: "IS", Value: [1] },
      }),
  ),
  http.get(`${API_BASE}/dicom-web/studies/:study`, ({ params }) =>
    HttpResponse.json({
      "0020000D": { vr: "UI", Value: [String(params.study)] },
      "00100010": { vr: "PN", Value: [{ Alphabetic: "ZHANG^WEI" }] },
      "00080061": { vr: "CS", Value: ["CT"] },
    }),
  ),
];

// ═══════════════════════════════════════════════════════════════════════════
// 20) Dual read arbitrate
// ═══════════════════════════════════════════════════════════════════════════
const dualReadHandlers = [
  http.post(`${API_BASE}/dual-read/arbitrate`, async ({ request }) => {
    const body = (await request.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    return HttpResponse.json({
      id: `DR-${Date.now()}`,
      reportId: body.reportId ?? "RPT-0001",
      finalReader: "D001",
      decision: "reader-a",
      reason: "一致性较高",
      createdAt: nowIso(),
    });
  }),
];

// ═══════════════════════════════════════════════════════════════════════════
// 21) Export approval
// ═══════════════════════════════════════════════════════════════════════════
const exportApprovals: StoreRow[] = [
  {
    id: "EA-001",
    reportId: "RPT-0001",
    applicant: "D001",
    reason: "科研使用",
    status: "pending",
    createdAt: nowIso(),
  },
];
const exportApprovalHandlers = [
  http.get(`${API_BASE}/export-approval`, () =>
    HttpResponse.json(exportApprovals),
  ),
  http.post(`${API_BASE}/export-approval`, async ({ request }) => {
    const body = (await request.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    const record = {
      id: `EA-${exportApprovals.length + 1}`,
      reportId: String(body.reportId ?? ""),
      applicant: String(body.applicant ?? "当前用户"),
      reason: String(body.reason ?? ""),
      status: "pending",
      createdAt: nowIso(),
    };
    exportApprovals.unshift(record);
    return HttpResponse.json(record);
  }),
];

// ═══════════════════════════════════════════════════════════════════════════
// 22) Eye (optometry / low-vision / subspecialty / pacs export)
// ═══════════════════════════════════════════════════════════════════════════
const eyeHandlers = [
  http.get(`${API_BASE}/eye/low-vision/prescription`, () =>
    HttpResponse.json({
      success: true,
      data: {
        id: "LV-001",
        patientId: "P001",
        rightEye: { distance: "0.15", near: "0.4", device: "手持放大镜 4X" },
        leftEye: { distance: "0.2", near: "0.5", device: "手持放大镜 4X" },
        deviceRecommendation: "手持放大镜 4X",
        odSphere: -2.5,
        osSphere: -2.25,
        createdAt: nowIso(),
      },
    }),
  ),
  http.get(`${API_BASE}/eye/optometry/ok-lens`, () =>
    HttpResponse.json([
      {
        id: "OKL-001",
        patientId: "P001",
        design: "ortho-k",
        baseCurve: 8.6,
        returnZone: 0.5,
        diameter: 10.6,
        status: "active",
      },
    ]),
  ),
  http.get(`${API_BASE}/eye/optometry/refraction`, () =>
    HttpResponse.json([
      {
        id: "RF-001",
        patientId: "P001",
        odSphere: -2.5,
        osSphere: -2.25,
        method: "auto",
        createdAt: nowIso(),
      },
    ]),
  ),
  http.get(`${API_BASE}/eye/optometry/orders/:id`, ({ params }) =>
    HttpResponse.json({
      id: String(params.id),
      patientId: "P001",
      lensType: "progressive",
      status: "in_production",
      createdAt: nowIso(),
    }),
  ),
  http.get(`${API_BASE}/eye/subspecialty/:sub/records`, ({ params }) =>
    HttpResponse.json([
      {
        id: `SR-${String(params.sub)}-001`,
        subspecialty: String(params.sub),
        patientId: "P001",
        summary: "随访记录",
        createdAt: nowIso(),
      },
    ]),
  ),
  http.post(
    `${API_BASE}/eye/subspecialty/:sub/records`,
    async ({ params, request }) => {
      const body = (await request.json().catch(() => ({}))) as Record<
        string,
        unknown
      >;
      return HttpResponse.json({
        id: `SR-${String(params.sub)}-${Date.now()}`,
        subspecialty: String(params.sub),
        ...body,
        createdAt: nowIso(),
      });
    },
  ),
  http.post(
    `${API_BASE}/eye/pacs/measurements/export-sr`,
    async ({ request }) => {
      const body = (await request.json().catch(() => ({}))) as Record<
        string,
        unknown
      >;
      return HttpResponse.json({
        ok: true,
        studyUid: body.studyUid ?? "1.2.3",
        objectUrl: "/api/v1/eye/pacs/measurements/export-sr/result.dcm",
        createdAt: nowIso(),
      });
    },
  ),
];

// ═══════════════════════════════════════════════════════════════════════════
// 23) Finance (overview / daily-trend / by-modality / AR / charge-items)
// ═══════════════════════════════════════════════════════════════════════════
const chargeItems: StoreRow[] = [
  {
    id: "CI-001",
    name: "胸部 CT 平扫",
    category: "影像检查",
    unitPrice: 260,
    insuranceEligible: true,
    active: true,
  },
  {
    id: "CI-002",
    name: "颅脑 MR 平扫",
    category: "影像检查",
    unitPrice: 480,
    insuranceEligible: true,
    active: true,
  },
];
const financeHandlers = [
  http.get(`${API_BASE}/finance/overview`, () =>
    HttpResponse.json({
      period: "month",
      income: 286500,
      receivable: 42800,
      cost: 158000,
      profit: 128500,
      invoiceCount: 320,
      paidCount: 268,
      unpaidCount: 52,
      lastMonthIncome: 264000,
      incomeChangePercent: 8.5,
      byStatus: { PAID: 268, UNPAID: 52 },
      categoryBreakdown: [
        { category: "影像检查", amount: 210000, count: 240 },
        { category: "材料", amount: 76500, count: 80 },
      ],
    }),
  ),
  http.get(`${API_BASE}/finance/by-modality`, () => {
    const totalAmount = 286500;
    const items = [
      { modality: "CT", amount: 128000, count: 180 },
      { modality: "MR", amount: 96000, count: 90 },
      { modality: "DR", amount: 62500, count: 210 },
    ].map((x) => ({
      ...x,
      percent: Math.round((x.amount / totalAmount) * 1000) / 10,
    }));
    return HttpResponse.json({ items, totalAmount });
  }),
  http.get(`${API_BASE}/finance/accounts-receivable`, () =>
    HttpResponse.json({
      totalReceivable: 42800,
      totalCount: 52,
      aging: [
        { label: "0-30天", amount: 26000, count: 30 },
        { label: "31-60天", amount: 12800, count: 15 },
        { label: "60天+", amount: 4000, count: 7 },
      ],
      topReceivables: [
        {
          id: "INV-001",
          invoiceNumber: "INV-2026-001",
          patientId: "P001",
          amount: 1860,
          status: "UNPAID",
          issuedAt: dateOnly(-12),
        },
      ],
    }),
  ),
  http.get(`${API_BASE}/finance/daily-trend`, ({ request }) => {
    const days = clampDays(new URL(request.url).searchParams.get("days"));
    let cumulative = 0;
    const items = range(days, (i) => {
      const income = 6000 + (i % 7) * 800;
      cumulative += income;
      return {
        date: dateOnly(i - days + 1),
        income,
        receivable: 1200 + (i % 4) * 200,
        count: 8 + (i % 6),
        cumulativeIncome: cumulative,
      };
    });
    return HttpResponse.json({ items, total: items.length });
  }),
  http.put(
    `${API_BASE}/finance/charge-items/:id`,
    async ({ params, request }) => {
      const body = (await request.json().catch(() => ({}))) as Record<
        string,
        unknown
      >;
      const item = chargeItems.find((x) => x.id === String(params.id));
      if (item) Object.assign(item, body);
      return HttpResponse.json(item ?? { id: String(params.id), ...body });
    },
  ),
  http.delete(`${API_BASE}/finance/charge-items/:id`, ({ params }) => {
    const idx = chargeItems.findIndex((x) => x.id === String(params.id));
    if (idx >= 0) chargeItems.splice(idx, 1);
    return HttpResponse.json({ id: String(params.id) });
  }),
];

// ═══════════════════════════════════════════════════════════════════════════
// 24) Follow-ups (detail / result / from-report)
// ═══════════════════════════════════════════════════════════════════════════
const followups: StoreRow[] = [
  {
    id: "FU-001",
    patientId: "P001",
    patientName: "张伟",
    reportId: "RPT-0001",
    status: "PENDING",
    nextDate: dateOnly(14),
    note: "3 个月后复查",
    createdAt: nowIso(),
  },
  {
    id: "FU-002",
    patientId: "P003",
    patientName: "王强",
    reportId: "RPT-0003",
    status: "COMPLETED",
    nextDate: dateOnly(-5),
    note: "结节随访",
    createdAt: nowIso(),
  },
];
const followupHandlers = [
  http.post(`${API_BASE}/followups/from-report`, async ({ request }) => {
    const body = (await request.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    const record = {
      id: `FU-${followups.length + 1}`,
      patientId: String(body.patientId ?? "P001"),
      patientName: "张伟",
      reportId: String(body.reportId ?? "RPT-0001"),
      status: "PENDING",
      nextDate: String(body.nextDate ?? dateOnly(30)),
      note: String(body.note ?? ""),
      createdAt: nowIso(),
    };
    followups.unshift(record);
    return HttpResponse.json(record);
  }),
  http.get(`${API_BASE}/followups/:id`, ({ params }) =>
    HttpResponse.json(
      followups.find((f) => f.id === String(params.id)) ?? followups[0],
    ),
  ),
  http.post(`${API_BASE}/followups/:id/result`, async ({ params, request }) => {
    const body = (await request.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    const f = followups.find((x) => x.id === String(params.id));
    if (f) {
      f.status = "COMPLETED";
      f.result = body.result ?? "normal";
    }
    return HttpResponse.json({
      ok: true,
      id: String(params.id),
      status: "COMPLETED",
      result: body.result ?? "normal",
    });
  }),
];

// ═══════════════════════════════════════════════════════════════════════════
// 25) Fusion V2 / Fusion
// ═══════════════════════════════════════════════════════════════════════════
const fusionHandlers = [
  http.get(`${API_BASE}/fusion-v2/series/:patientId`, ({ params }) =>
    HttpResponse.json({
      patientId: String(params.patientId),
      series: [
        { id: "FS-001", modality: "CT", count: 120 },
        { id: "FS-002", modality: "PET", count: 90 },
      ],
    }),
  ),
  http.post(`${API_BASE}/fusion-v2/register`, async ({ request }) => {
    const body = (await request.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    return HttpResponse.json({
      registrationId: `FR-${Date.now()}`,
      fixedSeriesId: body.fixedSeriesId ?? "FS-001",
      movingSeriesId: body.movingSeriesId ?? "FS-002",
      matrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
      status: "registered",
    });
  }),
  http.post(`${API_BASE}/fusion-v2/render`, async ({ request }) => {
    const body = (await request.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    return HttpResponse.json({
      renderId: `RD-${Date.now()}`,
      registrationId: body.registrationId ?? "FR-1",
      imageUrl: "/mock-images/fusion-render.png",
      status: "ready",
    });
  }),
  http.get(`${API_BASE}/fusion/registration/:id`, ({ params }) =>
    HttpResponse.json({
      id: String(params.id),
      status: "completed",
      matrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
      createdAt: nowIso(),
    }),
  ),
  http.delete(`${API_BASE}/fusion/:id`, ({ params }) =>
    HttpResponse.json({ id: String(params.id), deleted: true }),
  ),
];

// ═══════════════════════════════════════════════════════════════════════════
// 26) Hanging protocols detail
// ═══════════════════════════════════════════════════════════════════════════
const hangingHandlers = [
  http.get(`${API_BASE}/hanging/protocols/:id`, ({ params }) =>
    HttpResponse.json({
      id: String(params.id),
      name: "胸部 CT 默认布局",
      modality: "CT",
      bodyPart: "胸部",
      layout: "2x2",
      createdAt: nowIso(),
    }),
  ),
];

// ═══════════════════════════════════════════════════════════════════════════
// 27) Health
// ═══════════════════════════════════════════════════════════════════════════
const healthHandlers = [
  http.get(`${API_BASE}/health`, () =>
    HttpResponse.json({
      status: "ok",
      service: "g005-ris",
      mode: "mock",
      uptimeSec: 3600,
      timestamp: nowIso(),
    }),
  ),
  http.get(`${API_BASE}/health/ready`, () =>
    HttpResponse.json({
      status: "ready",
      checks: { database: "ok", storage: "ok", pacs: "ok" },
    }),
  ),
];

// ═══════════════════════════════════════════════════════════════════════════
// 28) HL7 integration stats
// ═══════════════════════════════════════════════════════════════════════════
const hl7Handlers = [
  http.get(`${API_BASE}/hl7/overview`, () =>
    HttpResponse.json({
      totalMessages: 2240,
      todayMessages: 86,
      inboundCount: 1280,
      outboundCount: 960,
      failedCount: 12,
      pendingCount: 4,
      successRate: 99.1,
      seeded: true,
    }),
  ),
  http.get(`${API_BASE}/hl7/message-types`, () =>
    HttpResponse.json([
      {
        messageType: "ORU^R01",
        count: 820,
        percent: 36.6,
        avgBytes: 512,
        direction: "OUTBOUND",
        seeded: true,
      },
      {
        messageType: "ORM^O01",
        count: 460,
        percent: 20.5,
        avgBytes: 384,
        direction: "INBOUND",
        seeded: true,
      },
      {
        messageType: "ADT^A01",
        count: 320,
        percent: 14.3,
        avgBytes: 256,
        direction: "INBOUND",
        seeded: true,
      },
    ]),
  ),
  http.get(`${API_BASE}/hl7/error-analysis`, () =>
    HttpResponse.json({
      totalErrors: 12,
      byErrorType: [
        { errorType: "parse_error", count: 5, percent: 41.7 },
        { errorType: "timeout", count: 4, percent: 33.3 },
        { errorType: "ack_failed", count: 3, percent: 25.0 },
      ],
      byChannel: [
        { channel: "MLLP", count: 9 },
        { channel: "HTTP", count: 3 },
      ],
      byHour: [
        { hour: "08", count: 2 },
        { hour: "09", count: 4 },
        { hour: "10", count: 3 },
        { hour: "11", count: 3 },
      ],
      recentErrors: [
        {
          id: "hl7-err-001",
          messageType: "ORU^R01",
          ackStatus: "AE",
          createdAt: nowIso(),
        },
        {
          id: "hl7-err-002",
          messageType: "ORM^O01",
          ackStatus: "AR",
          createdAt: nowIso(),
        },
      ],
      seeded: true,
    }),
  ),
  http.get(`${API_BASE}/hl7/throughput`, ({ request }) => {
    const days = clampDays(new URL(request.url).searchParams.get("days"));
    return HttpResponse.json(
      range(days, (i) => {
        const success = 70 + (i % 9);
        const failed = 1 + (i % 3);
        const total = success + failed;
        return {
          date: dateOnly(i - days + 1),
          label: dateOnly(i - days + 1),
          total,
          success,
          failed,
          successRate: Number(((success / total) * 100).toFixed(1)),
          seeded: true,
        };
      }),
    );
  }),
];

// ═══════════════════════════════════════════════════════════════════════════
// 29) Kiosk check-in
// ═══════════════════════════════════════════════════════════════════════════
const kioskHandlers = [
  http.post(`${API_BASE}/kiosk/patients/:id/checkin`, ({ params }) =>
    HttpResponse.json({
      ok: true,
      patientId: String(params.id),
      checkedInAt: nowIso(),
      queueNumber: "A012",
    }),
  ),
];

// ═══════════════════════════════════════════════════════════════════════════
// 30) NLP
// ═══════════════════════════════════════════════════════════════════════════
const nlpHandlers = [
  http.post(`${API_BASE}/nlp/spellcheck`, async ({ request }) => {
    const body = (await request.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    const text = String(body.text ?? "");
    return HttpResponse.json({ text, corrected: text, issues: [] });
  }),
  http.post(`${API_BASE}/nlp/terminology`, async ({ request }) => {
    const body = (await request.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    const text = String(body.text ?? "");
    return HttpResponse.json({
      text,
      terms: text
        ? [
            {
              term: text.slice(0, 4),
              code: "R90.0",
              system: "ICD-10",
              score: 0.9,
            },
          ]
        : [],
    });
  }),
];

// ═══════════════════════════════════════════════════════════════════════════
// 31) Notification preferences
// ═══════════════════════════════════════════════════════════════════════════
const notifPrefs: Record<string, Record<string, unknown>> = {};
const notificationHandlers = [
  http.get(`${API_BASE}/notifications/preferences/:userId`, ({ params }) => {
    const userId = String(params.userId);
    return HttpResponse.json(
      notifPrefs[userId] ?? {
        userId,
        channels: { inApp: true, email: true, sms: false, push: true },
        severities: ["INFO", "WARN", "ERROR", "CRITICAL"],
        quietHours: null,
      },
    );
  }),
  http.put(
    `${API_BASE}/notifications/preferences/:userId`,
    async ({ params, request }) => {
      const userId = String(params.userId);
      const body = (await request.json().catch(() => ({}))) as Record<
        string,
        unknown
      >;
      notifPrefs[userId] = { userId, ...body };
      return HttpResponse.json(notifPrefs[userId]);
    },
  ),
];

// ═══════════════════════════════════════════════════════════════════════════
// 32) Occupancy
// ═══════════════════════════════════════════════════════════════════════════
const occupancyHandlers = [
  http.get(`${API_BASE}/occupancy/overview`, () =>
    HttpResponse.json({
      totalRooms: 12,
      occupied: 8,
      available: 3,
      maintenance: 1,
      occupancyRate: 66.7,
      currentPatients: 8,
    }),
  ),
  http.get(`${API_BASE}/occupancy/by-shift`, () =>
    HttpResponse.json([
      { shift: "morning", occupied: 9, rate: 75 },
      { shift: "afternoon", occupied: 7, rate: 58.3 },
      { shift: "night", occupied: 3, rate: 25 },
    ]),
  ),
  http.get(`${API_BASE}/occupancy/daily-trend`, ({ request }) => {
    const days = clampDays(new URL(request.url).searchParams.get("days"));
    return HttpResponse.json(
      range(days, (i) => ({
        date: dateOnly(i - days + 1),
        occupied: 5 + (i % 6),
        rate: 45 + (i % 5) * 8,
      })),
    );
  }),
];

// ═══════════════════════════════════════════════════════════════════════════
// 33) OEE (equipment effectiveness)
// ═══════════════════════════════════════════════════════════════════════════
const oeeHandlers = [
  http.get(`${API_BASE}/oee/overview`, () =>
    HttpResponse.json({
      availability: 0.94,
      performance: 0.88,
      quality: 0.97,
      oee: 0.8,
      totalRuntimeMin: 1420,
      downtimeMin: 86,
    }),
  ),
  http.get(`${API_BASE}/oee/by-modality`, () =>
    HttpResponse.json([
      {
        modality: "CT",
        oee: 0.82,
        availability: 0.95,
        performance: 0.9,
        quality: 0.96,
      },
      {
        modality: "MR",
        oee: 0.78,
        availability: 0.92,
        performance: 0.87,
        quality: 0.97,
      },
    ]),
  ),
  http.get(`${API_BASE}/oee/daily-trend`, ({ request }) => {
    const days = clampDays(new URL(request.url).searchParams.get("days"));
    return HttpResponse.json(
      range(days, (i) => ({
        date: dateOnly(i - days + 1),
        oee: 0.75 + (i % 5) * 0.02,
        availability: 0.9,
        performance: 0.88,
        quality: 0.96,
      })),
    );
  }),
  http.get(`${API_BASE}/oee/:id/downtime-analysis`, ({ params }) =>
    HttpResponse.json({
      deviceId: String(params.id),
      totalDowntimeMin: 86,
      byReason: [
        { reason: "maintenance", minutes: 50 },
        { reason: "fault", minutes: 36 },
      ],
      incidents: [
        { id: "DT-001", reason: "maintenance", minutes: 50, at: nowIso() },
      ],
    }),
  ),
];

// ═══════════════════════════════════════════════════════════════════════════
// 34) Orchestrator SLA update
// ═══════════════════════════════════════════════════════════════════════════
const orchestratorHandlers = [
  http.put(`${API_BASE}/orchestrator/sla`, async ({ request }) => {
    const body = (await request.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    return HttpResponse.json({ ok: true, sla: body, updatedAt: nowIso() });
  }),
];

// ═══════════════════════════════════════════════════════════════════════════
// 35) PACS admin server detail
// ═══════════════════════════════════════════════════════════════════════════
const pacsAdminHandlers = [
  http.get(`${API_BASE}/pacs-admin/servers/:id`, ({ params }) =>
    HttpResponse.json({
      id: String(params.id),
      name: `PACS-${String(params.id)}`,
      host: "10.0.0.21",
      port: 104,
      aeTitle: "G005_PACS",
      status: "online",
      lastSyncAt: nowIso(),
    }),
  ),
];

// ═══════════════════════════════════════════════════════════════════════════
// 36) Patient portal education detail
// ═══════════════════════════════════════════════════════════════════════════
const patientPortalHandlers = [
  http.get(`${API_BASE}/patient-portal/education/:id`, ({ params }) =>
    HttpResponse.json({
      id: String(params.id),
      title: "胸部 CT 检查注意事项",
      category: "检查须知",
      content: "检查前请去除金属物品，配合屏气。",
      readAt: null,
      createdAt: nowIso(),
    }),
  ),
];

// ═══════════════════════════════════════════════════════════════════════════
// 37) Queue priority
// ═══════════════════════════════════════════════════════════════════════════
const queueHandlers = [
  http.post(`${API_BASE}/queue/:id/priority`, async ({ params, request }) => {
    const body = (await request.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    return HttpResponse.json({
      ok: true,
      id: String(params.id),
      priority: body.priority ?? "high",
      updatedAt: nowIso(),
    });
  }),
];

// ═══════════════════════════════════════════════════════════════════════════
// 38) Regional integration & reports
// ═══════════════════════════════════════════════════════════════════════════
const regionalHandlers = [
  http.get(`${API_BASE}/regional/integration/fhir`, () =>
    HttpResponse.json({
      enabled: true,
      endpoint: "https://fhir.regional.local/r4",
      status: "connected",
      lastSyncAt: nowIso(),
    }),
  ),
  http.get(`${API_BASE}/regional/integration/ihe`, () =>
    HttpResponse.json({
      enabled: true,
      endpoint: "https://ihe.regional.local",
      status: "connected",
      lastSyncAt: nowIso(),
    }),
  ),
  http.get(`${API_BASE}/regional/integration/mllp`, () =>
    HttpResponse.json({
      enabled: true,
      host: "mllp.regional.local",
      port: 2575,
      status: "connected",
      lastSyncAt: nowIso(),
    }),
  ),
  http.get(`${API_BASE}/regional/reports`, () =>
    HttpResponse.json(
      reportStore.map((r) => ({
        id: r.id,
        patientName: r.patientName,
        state: r.state,
        modality: r.modality,
        bodyPart: r.bodyPart,
        createdAt: r.createdAt,
      })),
    ),
  ),
  http.get(`${API_BASE}/regional/reports/:id`, ({ params }) => {
    const r =
      reportStore.find((x) => x.id === String(params.id)) ?? reportStore[0];
    return HttpResponse.json({
      ...r,
      region: "区域医联体",
      sharedAt: nowIso(),
    });
  }),
];

// ═══════════════════════════════════════════════════════════════════════════
// 39) Report quality extended
// ═══════════════════════════════════════════════════════════════════════════
const defectLibrary: StoreRow[] = [
  {
    id: "DF-001",
    code: "DF-MISS",
    name: "漏项",
    category: "completeness",
    severity: "major",
    description: "报告缺少必要字段",
    createdAt: nowIso(),
  },
  {
    id: "DF-002",
    code: "DF-TYPO",
    name: "错别字",
    category: "language",
    severity: "minor",
    description: "文字拼写错误",
    createdAt: nowIso(),
  },
];
const scoreRules: StoreRow[] = [
  { id: "SR-001", name: "完整性", weight: 0.4, maxScore: 40, enabled: true },
  { id: "SR-002", name: "规范性", weight: 0.3, maxScore: 30, enabled: true },
];
const reportQualityHandlers = [
  http.get(`${API_BASE}/report-quality-ext/stats`, () =>
    HttpResponse.json({
      totalEvaluated: 420,
      avgScore: 88.5,
      passRate: 92.1,
      byGrade: { A: 180, B: 160, C: 60, D: 20 },
      trend: range(7, (i) => ({
        date: dateOnly(i - 6),
        avgScore: 86 + i * 0.3,
      })),
    }),
  ),
  http.get(`${API_BASE}/report-quality-ext/defect-library`, () =>
    HttpResponse.json(defectLibrary),
  ),
  http.post(
    `${API_BASE}/report-quality-ext/defect-library`,
    async ({ request }) => {
      const body = (await request.json().catch(() => ({}))) as Record<
        string,
        unknown
      >;
      const record = {
        id: `DF-${defectLibrary.length + 1}`,
        code: String(body.code ?? ""),
        name: String(body.name ?? "缺陷"),
        category: String(body.category ?? "other"),
        severity: String(body.severity ?? "minor"),
        description: String(body.description ?? ""),
        createdAt: nowIso(),
      };
      defectLibrary.push(record);
      return HttpResponse.json(record);
    },
  ),
  http.put(
    `${API_BASE}/report-quality-ext/defect-library/:id`,
    async ({ params, request }) => {
      const body = (await request.json().catch(() => ({}))) as Record<
        string,
        unknown
      >;
      const item = defectLibrary.find((x) => x.id === String(params.id));
      if (item) Object.assign(item, body);
      return HttpResponse.json(item ?? { id: String(params.id), ...body });
    },
  ),
  // [v3.0.6.16-7] 仅更新缺陷状态 (前端 DefectManagementPage 在用)
  http.patch(
    `${API_BASE}/report-quality-ext/defect-library/:id/status`,
    async ({ params, request }) => {
      const body = (await request.json().catch(() => ({}))) as Record<
        string,
        unknown
      >;
      const item = defectLibrary.find((x) => x.id === String(params.id));
      if (!item) {
        return HttpResponse.json(
          {
            success: false,
            error: { code: "NOT_FOUND", message: `缺陷 ${params.id} 不存在` },
          },
          { status: 404 },
        );
      }
      if (typeof body.status === "string")
        (item as Record<string, unknown>).status = body.status;
      return HttpResponse.json({ success: true, data: item });
    },
  ),
  http.get(`${API_BASE}/report-quality-ext/score-rules`, () =>
    HttpResponse.json(scoreRules),
  ),
  http.post(
    `${API_BASE}/report-quality-ext/score-rules`,
    async ({ request }) => {
      const body = (await request.json().catch(() => ({}))) as Record<
        string,
        unknown
      >;
      const record = {
        id: `SR-${scoreRules.length + 1}`,
        name: String(body.name ?? "评分规则"),
        weight: Number(body.weight ?? 0.2),
        maxScore: Number(body.maxScore ?? 20),
        enabled: body.enabled !== false,
      };
      scoreRules.push(record);
      return HttpResponse.json(record);
    },
  ),
  http.put(
    `${API_BASE}/report-quality-ext/score-rules/:id`,
    async ({ params, request }) => {
      const body = (await request.json().catch(() => ({}))) as Record<
        string,
        unknown
      >;
      const item = scoreRules.find((x) => x.id === String(params.id));
      if (item) Object.assign(item, body);
      return HttpResponse.json(item ?? { id: String(params.id), ...body });
    },
  ),
  // [G005 demo] 原实现返回 HttpResponse.json([]) 并 shadow reportQualityHandlers 的 seeded 版本 →
  //   商业演示列表为空。此处返回 5 条确定性 seed, 形状对齐 reportQualityApi ListPayload ({ items, total })。
  http.get(`${API_BASE}/report-quality-ext/ai-report-drafts`, () =>
    HttpResponse.json({
      success: true,
      data: {
        items: [
          {
            id: "AID-001",
            patientId: "P001",
            patientName: "张伟",
            reportId: "RPT-0001",
            draftText:
              "双肺纹理清晰，未见明显实质性病变。心影大小、形态未见异常。",
            confidence: 0.94,
            status: "DRAFT",
            createdAt: "2026-08-21T08:10:00.000Z",
          },
          {
            id: "AID-002",
            patientId: "P003",
            patientName: "李娜",
            reportId: "RPT-0003",
            draftText:
              "右肺上叶见一磨玻璃结节，直径约 6mm，边界尚清，建议 3 个月复查。",
            confidence: 0.88,
            status: "DRAFT",
            createdAt: "2026-08-23T09:35:00.000Z",
          },
          {
            id: "AID-003",
            patientId: "P005",
            patientName: "王强",
            reportId: "RPT-0005",
            draftText:
              "颅脑 CT 平扫未见明显异常密度影，脑室系统对称，中线结构居中。",
            confidence: 0.91,
            status: "REVIEWING",
            createdAt: "2026-08-25T13:20:00.000Z",
          },
          {
            id: "AID-004",
            patientId: "P007",
            patientName: "赵敏",
            reportId: "RPT-0007",
            draftText: "腰椎生理曲度变直，L4-L5 椎间盘膨出，硬膜囊轻度受压。",
            confidence: 0.86,
            status: "DRAFT",
            createdAt: "2026-08-27T10:05:00.000Z",
          },
          {
            id: "AID-005",
            patientId: "P009",
            patientName: "孙丽",
            reportId: "RPT-0009",
            draftText: "肝脏形态大小正常，肝实质回声均匀，肝内胆管未见扩张。",
            confidence: 0.89,
            status: "ACCEPTED",
            createdAt: "2026-08-29T15:40:00.000Z",
          },
        ],
        total: 5,
      },
    }),
  ),
  http.post(
    `${API_BASE}/report-quality-ext/ai-report-drafts`,
    async ({ request }) => {
      const body = (await request.json().catch(() => ({}))) as Record<
        string,
        unknown
      >;
      return HttpResponse.json({
        id: `AID-${Date.now()}`,
        reportId: body.reportId ?? "RPT-0001",
        draftText: "双肺纹理清晰，未见明显实质性病变。",
        confidence: 0.9,
        createdAt: nowIso(),
      });
    },
  ),
];

// ═══════════════════════════════════════════════════════════════════════════
// 40) Terminology
// ═══════════════════════════════════════════════════════════════════════════
const termHandlers = [
  http.get(`${API_BASE}/terms/category-tree`, () =>
    HttpResponse.json([
      {
        key: "anatomy",
        name: "解剖部位",
        children: [
          { key: "chest", name: "胸部" },
          { key: "brain", name: "颅脑" },
        ],
      },
      { key: "finding", name: "征象", children: [] },
    ]),
  ),
  http.get(`${API_BASE}/terms/extracted`, () =>
    HttpResponse.json([
      { term: "肺结节", count: 42, code: "R91.1", system: "ICD-10" },
      { term: "胸腔积液", count: 18, code: "J90", system: "ICD-10" },
    ]),
  ),
  http.get(`${API_BASE}/terms/synonyms`, () =>
    HttpResponse.json([
      { term: "肺结节", synonyms: ["肺部结节", "pulmonary nodule"] },
      { term: "胸腔积液", synonyms: ["胸水", "pleural effusion"] },
    ]),
  ),
  http.get(`${API_BASE}/terms/translations`, () =>
    HttpResponse.json([
      { zh: "肺结节", en: "pulmonary nodule" },
      { zh: "胸腔积液", en: "pleural effusion" },
    ]),
  ),
  http.get(`${API_BASE}/terms/suggestions`, () =>
    HttpResponse.json([
      { term: "肺结节", score: 0.95, source: "history" },
      { term: "肺气肿", score: 0.82, source: "dictionary" },
    ]),
  ),
];

// ═══════════════════════════════════════════════════════════════════════════
// 41) Triage update
// ═══════════════════════════════════════════════════════════════════════════
const triageHandlers = [
  http.put(`${API_BASE}/triage/:id`, async ({ params, request }) => {
    const body = (await request.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    return HttpResponse.json({
      id: String(params.id),
      ...body,
      updatedAt: nowIso(),
    });
  }),
];

// ═══════════════════════════════════════════════════════════════════════════
// 42) Typical cases
// ═══════════════════════════════════════════════════════════════════════════
const typicalCases: StoreRow[] = [
  {
    id: "TC-001",
    title: "典型肺腺癌",
    modality: "CT",
    bodyPart: "胸部",
    difficulty: "medium",
    tags: ["肿瘤", "胸部"],
    createdAt: nowIso(),
  },
];
const typicalCaseHandlers = [
  http.get(`${API_BASE}/typical-cases`, () => HttpResponse.json(typicalCases)),
  http.post(`${API_BASE}/typical-cases`, async ({ request }) => {
    const body = (await request.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    const record = {
      id: `TC-${typicalCases.length + 1}`,
      title: String(body.title ?? "典型病例"),
      modality: String(body.modality ?? "CT"),
      bodyPart: String(body.bodyPart ?? ""),
      difficulty: String(body.difficulty ?? "medium"),
      tags: body.tags ?? [],
      createdAt: nowIso(),
    };
    typicalCases.unshift(record);
    return HttpResponse.json(record);
  }),
];

// ═══════════════════════════════════════════════════════════════════════════
// 43) Users (activity / reset-password)
// ═══════════════════════════════════════════════════════════════════════════
const userHandlers = [
  http.get(`${API_BASE}/users/:id/activity`, ({ params }) =>
    HttpResponse.json({
      userId: String(params.id),
      total: 128,
      lastLoginAt: nowIso(),
      actions: [
        { action: "login", count: 42 },
        { action: "report.create", count: 30 },
        { action: "report.sign", count: 18 },
      ],
    }),
  ),
  http.post(
    `${API_BASE}/users/:id/reset-password`,
    async ({ params, request }) => {
      const body = (await request.json().catch(() => ({}))) as Record<
        string,
        unknown
      >;
      return HttpResponse.json({
        ok: true,
        userId: String(params.id),
        temporaryPassword: String(body.newPassword ?? "Temp@1234"),
        mustChange: true,
      });
    },
  ),
];

// ═══════════════════════════════════════════════════════════════════════════
// 44) VNA extended
// ═══════════════════════════════════════════════════════════════════════════
const vnaHandlers = [
  http.get(`${API_BASE}/vna/overview`, () =>
    HttpResponse.json({
      totalObjects: 1860,
      totalSizeBytes: 4_286_000_000_000,
      dicomCount: 1520,
      nonDicomCount: 340,
      wormLockedCount: 210,
      studyCount: 420,
      byTier: [
        {
          tier: "hot",
          count: 900,
          sizeBytes: 2_100_000_000_000,
          percent: 48.4,
        },
        {
          tier: "warm",
          count: 700,
          sizeBytes: 1_600_000_000_000,
          percent: 37.6,
        },
        { tier: "cold", count: 260, sizeBytes: 586_000_000_000, percent: 14 },
      ],
      last30dNewObjects: 126,
      growthRate: 6.8,
      storageSource: "memory",
      seeded: true,
    }),
  ),
  http.get(`${API_BASE}/vna/storage-trend`, ({ request }) => {
    const days = clampDays(new URL(request.url).searchParams.get("days"));
    let total = 4_000_000_000_000;
    return HttpResponse.json(
      range(days, (i) => {
        total += 12_000_000_000;
        return {
          date: dateOnly(i - days + 1),
          label: dateOnly(i - days + 1),
          newObjects: 4 + (i % 5),
          addedBytes: 12_000_000_000,
          totalSizeBytes: total,
          seeded: true,
        };
      }),
    );
  }),
  http.get(`${API_BASE}/vna/by-tier`, () =>
    HttpResponse.json([
      {
        tier: "hot",
        tierZh: "热层 (SSD 在线)",
        count: 900,
        sizeBytes: 2_100_000_000_000,
        percent: 48.4,
        documents: 160,
        images: 740,
      },
      {
        tier: "warm",
        tierZh: "温层 (近线 HDD)",
        count: 700,
        sizeBytes: 1_600_000_000_000,
        percent: 37.6,
        documents: 120,
        images: 580,
      },
      {
        tier: "cold",
        tierZh: "冷层 (冷归档)",
        count: 260,
        sizeBytes: 586_000_000_000,
        percent: 14,
        documents: 60,
        images: 200,
      },
    ]),
  ),
  http.get(`${API_BASE}/vna/duplicate-analysis`, () =>
    HttpResponse.json({
      totalDuplicates: 18,
      wastedBytes: 2_400_000_000,
      seeded: true,
      groups: [
        {
          name: "chest-ct-001.dcm",
          size: 240_000_000,
          count: 3,
          wastedBytes: 480_000_000,
          objectIds: ["OBJ-001", "OBJ-002", "OBJ-003"],
          createdAt: nowIso(),
        },
      ],
    }),
  ),
  http.post(`${API_BASE}/vna/objects/:id/verify`, ({ params }) =>
    HttpResponse.json({
      object: {
        id: String(params.id),
        patientId: "P001",
        studyUid: "1.2.3",
        objectType: "image",
        name: "chest-ct-001.dcm",
        description: "胸部 CT",
        mimeType: "application/dicom",
        size: 240_000_000,
        storagePath: null,
        wormLocked: true,
        createdAt: nowIso(),
        storageSource: "memory",
        tier: "hot",
      },
      verifiedAt: nowIso(),
      checksum: "sha256:9f2a...",
      sizeBytes: 240_000_000,
      expectedSizeBytes: 240_000_000,
      sizeMatch: true,
      status: "integrity-ok",
    }),
  ),
];

// ═══════════════════════════════════════════════════════════════════════════
// 45) Workflow (definition steps / routing rule delete)
// ═══════════════════════════════════════════════════════════════════════════
const workflowHandlers = [
  http.post(
    `${API_BASE}/workflow/definitions/:definitionId/steps`,
    async ({ params, request }) => {
      const body = (await request.json().catch(() => ({}))) as Record<
        string,
        unknown
      >;
      return HttpResponse.json({
        definitionId: String(params.definitionId),
        stepId: `STEP-${Date.now()}`,
        name: String(body.name ?? "新步骤"),
        order: Number(body.order ?? 1),
        assigneeRole: String(body.assigneeRole ?? "radiologist"),
        createdAt: nowIso(),
      });
    },
  ),
  http.delete(`${API_BASE}/workflow/routing-rules/:id`, ({ params }) =>
    HttpResponse.json({ id: String(params.id), deleted: true }),
  ),
];

export const w5MissingHandlers = [
  ...worklistHandlers,
  ...examHandlers,
  ...patientHandlers,
  ...reportHandlers,
  ...aiDiagnosisHandlers,
  ...aiDraftHandlers,
  ...auditHandlers,
  ...mfaHandlers,
  ...autoCollectionHandlers,
  ...clinicalFeedbackHandlers,
  ...consentEducationHandlers,
  ...cosignHandlers,
  ...criticalAlertHandlers,
  ...criticalStatsHandlers,
  ...dentalHandlers,
  ...deviceHandlers,
  ...srHandlers,
  ...dicomWebHandlers,
  ...dualReadHandlers,
  ...exportApprovalHandlers,
  ...eyeHandlers,
  ...financeHandlers,
  ...followupHandlers,
  ...fusionHandlers,
  ...hangingHandlers,
  ...healthHandlers,
  ...hl7Handlers,
  ...kioskHandlers,
  ...nlpHandlers,
  ...notificationHandlers,
  ...occupancyHandlers,
  ...oeeHandlers,
  ...orchestratorHandlers,
  ...pacsAdminHandlers,
  ...patientPortalHandlers,
  ...queueHandlers,
  ...regionalHandlers,
  ...reportQualityHandlers,
  ...termHandlers,
  ...triageHandlers,
  ...typicalCaseHandlers,
  ...userHandlers,
  ...vnaHandlers,
  ...workflowHandlers,
];
