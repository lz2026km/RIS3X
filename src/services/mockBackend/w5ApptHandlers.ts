/**
 * [W5] 预约/排班深度增强 MSW handlers (确定性 seed)
 * 覆盖: 机房 CRUD / 技师 / 时段容量 / 冲突预检 / 等候队列 / 提醒计划 /
 *        失约管理 / 急诊绿色通道 / 检查号编号策略 / 预约审计
 * 注册位置: handlers.ts 数组最前 (避免被既有 /appointments/:id 抢占)
 */
import { http, HttpResponse, delay } from "msw";
// [v3.0.6.34-1] 机房/技师统一读 canonical 'devices' / 'doctors', 本地种子兜底
// [v3.0.6.36-1] 机房 CRUD 直接回写 canonical 'devices' (create/update/remove)
import {
  list as storeList,
  get as storeGet,
  create as storeCreate,
  update as storeUpdate,
  remove as storeRemove,
} from "./store";

const API_BASE =
  typeof process !== "undefined" && process.env.VITEST
    ? "http://localhost:5173/api/v1"
    : typeof window !== "undefined" && window.location?.origin
      ? window.location.origin + "/api/v1"
      : "http://localhost:5173/api/v1";

const ok = <T>(data: T, status = 200) =>
  HttpResponse.json({ success: true, data }, { status });

interface Room {
  id: string;
  name: string;
  modality: string;
  location: string;
  maxPerSlot: number;
  openTime: string;
  closeTime: string;
  status: string;
}

const seedRooms: Room[] = [
  {
    id: "ROOM-CT-01",
    name: "CT-1 机房",
    modality: "CT",
    location: "门诊楼1F-放射科",
    maxPerSlot: 4,
    openTime: "07:30",
    closeTime: "20:00",
    status: "ACTIVE",
  },
  {
    id: "ROOM-CT-02",
    name: "CT-2 机房",
    modality: "CT",
    location: "门诊楼1F-放射科",
    maxPerSlot: 4,
    openTime: "07:30",
    closeTime: "20:00",
    status: "ACTIVE",
  },
  {
    id: "ROOM-MR-01",
    name: "MR-1 机房",
    modality: "MR",
    location: "门诊楼B1-放射科",
    maxPerSlot: 2,
    openTime: "08:00",
    closeTime: "18:00",
    status: "ACTIVE",
  },
  {
    id: "ROOM-MR-02",
    name: "MR-2 机房",
    modality: "MR",
    location: "门诊楼B1-放射科",
    maxPerSlot: 2,
    openTime: "08:00",
    closeTime: "18:00",
    status: "MAINTENANCE",
  },
  {
    id: "ROOM-DR-01",
    name: "DR-1 机房",
    modality: "DR",
    location: "门诊楼1F-放射科",
    maxPerSlot: 5,
    openTime: "07:00",
    closeTime: "21:00",
    status: "ACTIVE",
  },
  {
    id: "ROOM-US-01",
    name: "超声-1 诊室",
    modality: "US",
    location: "门诊楼2F-超声科",
    maxPerSlot: 3,
    openTime: "08:00",
    closeTime: "17:30",
    status: "ACTIVE",
  },
];

const seedTechnicians = [
  {
    id: "TECH-CT-01",
    name: "王技师",
    modality: "CT",
    status: "ACTIVE",
    shiftStart: "08:00",
    shiftEnd: "16:00",
  },
  {
    id: "TECH-CT-02",
    name: "赵技师",
    modality: "CT",
    status: "ACTIVE",
    shiftStart: "12:00",
    shiftEnd: "20:00",
  },
  {
    id: "TECH-MR-01",
    name: "孙技师",
    modality: "MR",
    status: "ACTIVE",
    shiftStart: "08:00",
    shiftEnd: "16:00",
  },
  {
    id: "TECH-MR-02",
    name: "周技师",
    modality: "MR",
    status: "LEAVE",
    shiftStart: "08:00",
    shiftEnd: "16:00",
  },
  {
    id: "TECH-DR-01",
    name: "吴技师",
    modality: "DR",
    status: "ACTIVE",
    shiftStart: "07:00",
    shiftEnd: "15:00",
  },
  {
    id: "TECH-US-01",
    name: "郑技师",
    modality: "US",
    status: "ACTIVE",
    shiftStart: "08:00",
    shiftEnd: "17:00",
  },
];

// [v3.0.6.34-1] 机房/技师统一:
//   读路径 canonical 'devices' (机房) / 'doctors' (技师) 优先, 本地 seed 仅兜底。
// [v3.0.6.36-1] 机房 CRUD 直接回写 canonical 'devices':
//   新增 = store.create, 修改 = store.update, 删除 = store.remove (同步删 IndexedDB),
//   修改/删除按 id 定位 canonical 记录, 未知 id 返回 404; 刷新后不再恢复。
//   下面的覆盖表只服务于「canonical 为空」的纯演示兜底模式 (seedRooms 仍是列表来源时),
//   正常运行时 canonical 来自 DEVICE_MASTER / 设备管理, 不会走到这里。
const roomOverrides = new Map<string, Partial<Room>>();
const deletedRoomIds = new Set<string>();
let roomSeq = 0;

const DEVICE_STATUSES = ["运行中", "待机", "维护中", "故障", "停用", "校准中"];

function deviceStatusToRoomStatus(status: unknown): string {
  const s = String(status ?? "");
  if (s === "运行中" || s === "待机") return "ACTIVE";
  if (s === "维护中" || s === "校准中") return "MAINTENANCE";
  return "INACTIVE";
}

/** 机房状态 (ACTIVE/MAINTENANCE/INACTIVE) → 设备主数据中文状态 */
function roomStatusToDeviceStatus(status: unknown): string {
  const s = String(status ?? "");
  if (s === "ACTIVE") return "运行中";
  if (s === "MAINTENANCE") return "维护中";
  if (s === "INACTIVE") return "停用";
  if (DEVICE_STATUSES.includes(s)) return s;
  return "运行中";
}

/** 机房 location (自由文本, 如「门诊楼1F-放射科」) ↔ 设备 building/floor */
function splitLocation(location: string): { building: string; floor: string } {
  const idx = location.indexOf("-");
  return idx < 0
    ? { building: location, floor: "" }
    : { building: location.slice(0, idx), floor: location.slice(idx + 1) };
}

/** 机房请求体 → canonical 设备字段 (只映射出现过的字段, 未出现的保持原值) */
function roomPatchToDevice(body: Partial<Room>): Record<string, unknown> {
  const patch: Record<string, unknown> = {};
  if (body.name !== undefined) patch.room = body.name;
  if (body.modality !== undefined) patch.modality = body.modality;
  if (body.location !== undefined) {
    const { building, floor } = splitLocation(body.location);
    patch.building = building;
    patch.floor = floor;
  }
  if (body.maxPerSlot !== undefined) patch.maxPerSlot = body.maxPerSlot;
  if (body.openTime !== undefined) patch.openTime = body.openTime;
  if (body.closeTime !== undefined) patch.closeTime = body.closeTime;
  if (body.status !== undefined)
    patch.status = roomStatusToDeviceStatus(body.status);
  return patch;
}

/** 新建机房 → 完整设备主数据记录 (字段对齐 DeviceMaster, 机房调度字段一并保存) */
function newDeviceFromRoom(
  room: Room,
): { id: string } & Record<string, unknown> {
  const { building, floor } = splitLocation(room.location);
  return {
    id: room.id,
    modality: room.modality,
    brand: "演示",
    model: `${room.modality} 演示机型`,
    serialNumber: `SN-${room.id}`,
    assetCode: room.id,
    room: room.name,
    building,
    floor,
    purchaseDate: "",
    purchasePrice: 0,
    warrantyExpiry: "",
    vendorContact: "",
    tubeCount: 0,
    sliceCount: 0,
    fieldStrength: 0,
    detectorType: "-",
    status: roomStatusToDeviceStatus(room.status),
    totalScans: 0,
    monthlyScans: 0,
    avgScanDurationMin: 0,
    lastMaintenanceAt: "",
    nextMaintenanceAt: "",
    maintenanceCycle: "按需",
    totalDowntime: 0,
    monthlyDowntime: 0,
    imageQualityGrade: "B",
    doseComplianceRate: 0,
    defectRate: 0,
    installedAt: new Date().toISOString().slice(0, 10),
    responsibleEngineer: "",
    responsibleDoctor: "",
    notes: "预约机房管理创建",
    // 机房调度扩展字段 (canonicalRooms 读取)
    maxPerSlot: room.maxPerSlot,
    openTime: room.openTime,
    closeTime: room.closeTime,
  };
}

function canonicalRooms(): Room[] {
  try {
    return storeList<Record<string, unknown>>("devices").map((d, i) => ({
      id: String(d.id ?? `DEV-${i}`),
      name: String(
        d.room ?? d.name ?? `${String(d.modality ?? "CT")}-${i + 1} 机房`,
      ),
      modality: String(d.modality ?? "CT"),
      location: [d.building, d.floor]
        .filter((x) => typeof x === "string" && x)
        .join("-"),
      maxPerSlot: Number(d.maxPerSlot ?? 4),
      openTime: String(d.openTime ?? "07:30"),
      closeTime: String(d.closeTime ?? "20:00"),
      status: deviceStatusToRoomStatus(d.status),
    }));
  } catch {
    return [];
  }
}

function mergedRooms(): Room[] {
  const canonical = canonicalRooms();
  // [v3.0.6.36-1] canonical 'devices' 是机房唯一主数据; 仅当它为空时退回 seedRooms 演示兜底
  const base = canonical.length > 0 ? canonical : seedRooms;
  return base
    .filter((r) => !deletedRoomIds.has(r.id))
    .map((r) => ({ ...r, ...(roomOverrides.get(r.id) ?? {}) }));
}

const MODALITY_BY_SUBSPECIALTY: Record<string, string> = {
  CT: "CT",
  MR: "MR",
  超声诊断: "US",
  普放: "DR",
  乳腺放射: "MG",
  介入放射: "DSA",
  核医学: "PET-CT",
};

function canonicalTechnicians() {
  try {
    return storeList<Record<string, unknown>>("doctors")
      .filter((d) => /技师/.test(String(d.title ?? "")))
      .map((d, i) => ({
        id: String(d.id ?? `TECH-${i}`),
        name: String(d.name ?? `技师${i + 1}`),
        modality:
          MODALITY_BY_SUBSPECIALTY[String(d.subspecialty ?? "")] ?? "CT",
        status: d.active === false ? "LEAVE" : "ACTIVE",
        shiftStart: "08:00",
        shiftEnd: "16:00",
      }));
  } catch {
    return [];
  }
}

function technicianPool() {
  const canonical = canonicalTechnicians();
  return canonical.length > 0 ? canonical : seedTechnicians;
}

/** 等候队列条目 */
interface WaitlistEntry {
  id: string;
  patientName: string;
  patientId: string;
  phone: string;
  modality: string;
  bodyPart: string;
  examItemName: string;
  priority: string;
  preferredDate: string;
  preferredTime: string;
  seq: number;
  notified: boolean;
  status: string;
  addedAt: string;
  appointmentId?: string | null;
  deviceId?: string | null;
}

/** 提醒计划 */
interface ReminderPlan {
  id: string;
  appointmentId: string | null;
  patientName: string;
  phone: string;
  channel: string;
  scheduledAt: string;
  status: string;
  template: string;
  message: string;
  sentAt: string | null;
}

/** 失约记录 */
interface NoShowRecord {
  id: string;
  appointmentId: string;
  patientName?: string;
  modality?: string;
  scheduledAt?: string;
  thresholdMin: number;
  markedAt: string;
  status: string;
}

/** 急诊绿色通道预约 */
interface GreenChannelReservation {
  id: string;
  patientName: string;
  patientId: string;
  modality: string;
  bodyPart: string;
  deviceId: string;
  deviceName: string;
  roomId: string | null;
  technicianId: string | null;
  reservedStartAt: string;
  reservedEndAt: string;
  priority: string;
  greenChannel: boolean;
}

/** 冲突检测的预约候选/既有预约 */
interface AppointmentCandidate {
  id?: string;
  state?: string;
  startAt: string;
  endAt?: string;
  roomId?: string;
  deviceId?: string;
  technicianId?: string;
  patientId?: string;
}

/** 冲突条目 */
interface ScheduleConflict {
  type: string;
  severity: "ERROR" | "WARN";
  resource?: string;
  message: string;
  conflictingId?: string;
}

/** 等候队列创建请求体 */
interface WaitlistInput {
  patientName?: string;
  patientId?: string;
  phone?: string;
  modality?: string;
  bodyPart?: string;
  examItemName?: string;
  priority?: string;
  preferredDate?: string;
  preferredTime?: string;
}

/** 提醒计划创建请求体 */
interface ReminderPlanInput {
  appointmentId?: string;
  patientName?: string;
  phone?: string;
  channel?: string;
  scheduledAt?: string;
  template?: string;
}

/** 绿色通道预约请求体 */
interface GreenChannelInput {
  startAt?: string;
  patientName?: string;
  patientId?: string;
  modality?: string;
  bodyPart?: string;
  deviceId?: string;
  deviceName?: string;
  roomId?: string | null;
  technicianId?: string | null;
}

let waitlist: WaitlistEntry[] = [
  {
    id: "WL-001",
    patientName: "陈六",
    patientId: "P-10086",
    phone: "13800138006",
    modality: "MR",
    bodyPart: "膝关节",
    examItemName: "MR 膝关节平扫",
    priority: "urgent",
    preferredDate: "2026-08-05",
    preferredTime: "09:00",
    seq: 1,
    notified: false,
    status: "WAITING",
    addedAt: "2026-08-04 09:00",
  },
  {
    id: "WL-002",
    patientName: "冯七",
    patientId: "P-10087",
    phone: "13800138007",
    modality: "CT",
    bodyPart: "胸部",
    examItemName: "CT 胸部增强",
    priority: "critical",
    preferredDate: "2026-08-05",
    preferredTime: "08:00",
    seq: 2,
    notified: false,
    status: "WAITING",
    addedAt: "2026-08-04 09:20",
  },
  {
    id: "WL-003",
    patientName: "褚八",
    patientId: "P-10088",
    phone: "13800138008",
    modality: "CT",
    bodyPart: "头颅",
    examItemName: "CT 头颅平扫",
    priority: "normal",
    preferredDate: "2026-08-06",
    preferredTime: "10:00",
    seq: 3,
    notified: false,
    status: "WAITING",
    addedAt: "2026-08-04 10:05",
  },
];
let waitlistSeq = 3;

let reminderPlans: ReminderPlan[] = [
  {
    id: "RP-001",
    appointmentId: "APT-SEED-1",
    patientName: "张三",
    phone: "13800138001",
    channel: "SMS",
    scheduledAt: "2026-08-04T12:00:00.000Z",
    status: "PENDING",
    template:
      "【G005医院】{{patient}}您好，您预约的{{exam}}将于{{time}}进行，请提前准备。",
    message: "",
    sentAt: null,
  },
  {
    id: "RP-002",
    appointmentId: "APT-SEED-2",
    patientName: "李四",
    phone: "13800138002",
    channel: "WECHAT",
    scheduledAt: "2026-08-05T00:00:00.000Z",
    status: "PENDING",
    template: "{{patient}}您好，预约提醒：{{exam}} · {{time}}。请点击确认。",
    message: "",
    sentAt: null,
  },
];
let reminderSeq = 2;

let noShowRecords: NoShowRecord[] = [
  {
    id: "NS-001",
    appointmentId: "APT-SEED-9",
    patientName: "钱九",
    modality: "DR",
    scheduledAt: "2026-08-04T01:00:00.000Z",
    thresholdMin: 30,
    markedAt: "2026-08-04T02:00:00.000Z",
    status: "NO_SHOW",
  },
];
let noShowSeq = 1;

const greenChannelReservations: GreenChannelReservation[] = [];

// [demo seed] 急诊绿色通道预约 (幂等), 使绿色通道列表首次加载非空
function seedGreenChannel(): void {
  if (greenChannelReservations.length > 0) return;
  const seeds = [
    {
      id: "GC-SEED-001",
      patientName: "刘海",
      patientId: "P-20101",
      modality: "CT",
      bodyPart: "头颅",
      deviceId: "DEV-CT-01",
      deviceName: "CT-1 号机房",
      roomId: "ROOM-CT-01",
      technicianId: "TECH-CT-01",
      reservedStartAt: "2026-09-14T02:10:00.000Z",
      reservedEndAt: "2026-09-14T02:40:00.000Z",
    },
    {
      id: "GC-SEED-002",
      patientName: "王强",
      patientId: "P-20102",
      modality: "MR",
      bodyPart: "膝关节",
      deviceId: "DEV-MR-01",
      deviceName: "MR-1 号机房",
      roomId: "ROOM-MR-01",
      technicianId: "TECH-MR-01",
      reservedStartAt: "2026-09-14T03:00:00.000Z",
      reservedEndAt: "2026-09-14T03:30:00.000Z",
    },
    {
      id: "GC-SEED-003",
      patientName: "赵敏",
      patientId: "P-20103",
      modality: "DR",
      bodyPart: "胸部",
      deviceId: "DEV-DR-01",
      deviceName: "DR-1 号机房",
      roomId: "ROOM-DR-01",
      technicianId: "TECH-DR-01",
      reservedStartAt: "2026-09-15T01:30:00.000Z",
      reservedEndAt: "2026-09-15T02:00:00.000Z",
    },
  ];
  greenChannelReservations.push(
    ...seeds.map((s) => ({ ...s, priority: "STAT", greenChannel: true })),
  );
}
seedGreenChannel();

const REMINDER_TEMPLATES: Record<string, string> = {
  SMS: "【G005医院】{{patient}}您好，您预约的{{exam}}将于{{time}}在{{room}}进行，请携带身份证提前30分钟到达并完成准备：{{prep}}。回复TD退订。",
  WECHAT:
    "{{patient}}您好，预约提醒：{{exam}} · {{time}} · {{room}}。准备须知：{{prep}}。请点击确认。",
  PHONE:
    "电话提醒脚本：您好，请问是{{patient}}吗？提醒您{{time}}在{{room}}进行{{exam}}，请提前准备：{{prep}}。",
};

const generateAccession = (modality: string, year: number): string => {
  const mod = (modality || "CT").toUpperCase().slice(0, 4);
  const key = `${mod}-${year}`;
  const n = (accessionCounters[key] ?? 0) + 1;
  accessionCounters[key] = n;
  const body = `${mod}${year}${String(n).padStart(5, "0")}`;
  let sum = 0;
  for (let i = 0; i < body.length; i += 1) {
    const c = body[i]!;
    sum += (/[0-9]/.test(c) ? Number(c) : c.charCodeAt(0) % 10) * ((i % 2) + 1);
  }
  return `${body}${sum % 10}`;
};
const accessionCounters: Record<string, number> = {};
const CURRENT_YEAR = 2026;

// 简易冲突检测 (与后端 ConflictEngine 语义一致)
const detectConflicts = (
  candidate: AppointmentCandidate,
  existing: AppointmentCandidate[],
): ScheduleConflict[] => {
  const conflicts: ScheduleConflict[] = [];
  const start = new Date(candidate.startAt).getTime();
  const end = new Date(candidate.endAt as string).getTime();
  const active = [
    "SCHEDULED",
    "CONFIRMED",
    "REGISTERED",
    "CHECKED_IN",
    "IN_PROGRESS",
  ];
  const overlap = (
    aStart: number,
    aEnd: number,
    bStart: number,
    bEnd: number,
  ) => aStart < bEnd && aEnd > bStart;
  const room = mergedRooms().find((r) => r.id === candidate.roomId);
  for (const o of existing) {
    if (!active.includes(o.state ?? "")) continue;
    const oStart = new Date(o.startAt).getTime();
    const oEnd = o.endAt
      ? new Date(o.endAt).getTime()
      : oStart + 30 * 60 * 1000;
    if (!overlap(start, end, oStart, oEnd)) continue;
    if (candidate.deviceId && o.deviceId === candidate.deviceId)
      conflicts.push({
        type: "DEVICE",
        severity: "ERROR",
        resource: candidate.deviceId,
        message: `设备时段冲突: 与预约 ${o.id} 重叠`,
        conflictingId: o.id,
      });
    if (candidate.roomId && o.roomId === candidate.roomId)
      conflicts.push({
        type: "ROOM",
        severity: "ERROR",
        resource: candidate.roomId,
        message: `机房时段冲突: 与预约 ${o.id} 重叠`,
        conflictingId: o.id,
      });
    if (candidate.technicianId && o.technicianId === candidate.technicianId)
      conflicts.push({
        type: "TECHNICIAN",
        severity: "ERROR",
        resource: candidate.technicianId,
        message: `技师时段冲突: 与预约 ${o.id} 重叠`,
        conflictingId: o.id,
      });
    if (candidate.patientId && o.patientId === candidate.patientId)
      conflicts.push({
        type: "PATIENT",
        severity: "ERROR",
        resource: candidate.patientId,
        message: `患者时段冲突: 与预约 ${o.id} 重叠`,
        conflictingId: o.id,
      });
  }
  // 设备维护
  const dev =
    candidate.deviceId && String(candidate.deviceId).includes("MR-02");
  if (dev)
    conflicts.push({
      type: "MAINTENANCE",
      severity: "ERROR",
      resource: candidate.deviceId,
      message: "设备处于维护状态, 不可预约",
    });
  // 机房状态
  if (room && room.status !== "ACTIVE")
    conflicts.push({
      type: "ROOM",
      severity: "ERROR",
      resource: room.id,
      message: `机房 ${room.name} 当前状态为 ${room.status}, 不可预约`,
    });
  // 工作时间
  const hour = new Date(candidate.startAt).getHours();
  if (hour < 7 || hour >= 20)
    conflicts.push({
      type: "WORKING_HOURS",
      severity: "WARN",
      resource: candidate.deviceId ?? "schedule",
      message: "超出工作时间 (07:00-20:00)",
    });
  return conflicts;
};

export const w5ApptHandlers = [
  // ===== 机房 CRUD =====
  // [v3.0.6.36-1] 写路径落在 canonical 'devices' 上 (改/删按 id 定位, 未知 id 404)
  http.get(`${API_BASE}/appointments/rooms`, async () => {
    await delay(60);
    return ok(mergedRooms().map((r) => ({ ...r })));
  }),
  http.post(`${API_BASE}/appointments/rooms`, async ({ request }) => {
    const body = (await request.json()) as Partial<Room>;
    const existing = new Set(canonicalRooms().map((r) => r.id));
    if (body.id && existing.has(body.id)) {
      return HttpResponse.json(
        {
          success: false,
          error: { code: "CONFLICT", message: `机房 ${body.id} 已存在` },
        },
        { status: 409 },
      );
    }
    let id = body.id;
    if (!id) {
      do {
        id = `ROOM-${String(++roomSeq).padStart(3, "0")}`;
      } while (existing.has(id) || deletedRoomIds.has(id));
    }
    const room: Room = {
      id,
      name: body.name ?? "未命名机房",
      modality: body.modality ?? "CT",
      location: body.location ?? "",
      maxPerSlot: body.maxPerSlot ?? 4,
      openTime: body.openTime ?? "08:00",
      closeTime: body.closeTime ?? "18:00",
      status: body.status ?? "ACTIVE",
    };
    storeCreate("devices", newDeviceFromRoom(room));
    // 同 id 曾被删除时, 重新创建应重新可见
    deletedRoomIds.delete(id);
    roomOverrides.delete(id);
    return ok(mergedRooms().find((r) => r.id === id) ?? room, 201);
  }),
  http.patch(
    `${API_BASE}/appointments/rooms/:id`,
    async ({ params, request }) => {
      const body = (await request.json()) as Partial<Room>;
      const id = String(params.id);
      const device = storeGet<Record<string, unknown>>("devices", id);
      if (device) {
        storeUpdate<{ id: string } & Record<string, unknown>>(
          "devices",
          id,
          roomPatchToDevice(body),
        );
        const room = mergedRooms().find((r) => r.id === id);
        if (!room) {
          return HttpResponse.json(
            {
              success: false,
              error: { code: "NOT_FOUND", message: `机房 ${id} 不存在` },
            },
            { status: 404 },
          );
        }
        return ok(room);
      }
      // 演示兜底: canonical 为空时 seedRooms 仍是列表来源, 维持会话级覆盖
      if (canonicalRooms().length === 0 && seedRooms.some((r) => r.id === id)) {
        roomOverrides.set(id, {
          ...(roomOverrides.get(id) ?? {}),
          ...body,
          id,
        });
        return ok(mergedRooms().find((r) => r.id === id));
      }
      return HttpResponse.json(
        {
          success: false,
          error: { code: "NOT_FOUND", message: `机房 ${id} 不存在` },
        },
        { status: 404 },
      );
    },
  ),
  http.delete(`${API_BASE}/appointments/rooms/:id`, async ({ params }) => {
    const id = String(params.id);
    const device = storeGet<Record<string, unknown>>("devices", id);
    if (device) {
      storeRemove("devices", id);
      return ok({ ok: true, id });
    }
    // 演示兜底: canonical 为空时只隐藏本次会话的 seed 机房
    if (canonicalRooms().length === 0 && seedRooms.some((r) => r.id === id)) {
      deletedRoomIds.add(id);
      roomOverrides.delete(id);
      return ok({ ok: true, id });
    }
    return HttpResponse.json(
      {
        success: false,
        error: { code: "NOT_FOUND", message: `机房 ${id} 不存在` },
      },
      { status: 404 },
    );
  }),

  // ===== 技师 =====
  http.get(`${API_BASE}/appointments/technicians`, async ({ request }) => {
    await delay(50);
    const url = new URL(request.url);
    const modality = url.searchParams.get("modality");
    const pool = technicianPool();
    const data = modality ? pool.filter((t) => t.modality === modality) : pool;
    return ok(data.map((t) => ({ ...t })));
  }),

  // ===== 时段容量 =====
  http.get(`${API_BASE}/appointments/slots/capacity`, async () => {
    await delay(50);
    const max = 4;
    const slots: Array<Record<string, unknown>> = [];
    for (let m = 7 * 60; m < 21 * 60; m += 30) {
      slots.push({
        slot: `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`,
        count: 0,
        max,
        full: false,
      });
    }
    return ok(slots);
  }),

  // ===== 冲突预检 (无既有预约源时返回空, 便于 demo) =====
  http.post(`${API_BASE}/appointments/check-conflicts`, async ({ request }) => {
    const body = (await request.json()) as AppointmentCandidate;
    const conflicts = detectConflicts(body, []);
    return ok({
      conflicts,
      blocked: conflicts.some((c) => c.severity === "ERROR"),
    });
  }),

  // ===== 等候队列 =====
  http.get(`${API_BASE}/appointments/waitlist/next`, async () => {
    const weight: Record<string, number> = {
      critical: 0,
      urgent: 1,
      normal: 2,
    };
    const waiting = waitlist.filter((w) => w.status === "WAITING");
    waiting.sort(
      (a, b) =>
        (weight[a.priority] ?? 9) - (weight[b.priority] ?? 9) || a.seq - b.seq,
    );
    return ok(waiting[0] ?? null);
  }),
  http.post(`${API_BASE}/appointments/waitlist`, async ({ request }) => {
    const body = (await request.json()) as WaitlistInput;
    const seq = ++waitlistSeq;
    const entry = {
      id: `WL-${String(seq).padStart(3, "0")}`,
      patientName: body.patientName ?? "",
      patientId: body.patientId ?? "",
      phone: body.phone ?? "",
      modality: body.modality ?? "CT",
      bodyPart: body.bodyPart ?? "",
      examItemName:
        body.examItemName ??
        `${body.modality ?? "CT"} ${body.bodyPart ?? ""}`.trim(),
      priority: body.priority ?? "normal",
      preferredDate: body.preferredDate ?? "",
      preferredTime: body.preferredTime ?? "",
      seq,
      notified: false,
      status: "WAITING",
      addedAt: new Date().toISOString().slice(0, 16).replace("T", " "),
    };
    waitlist = [...waitlist, entry];
    return ok(entry, 201);
  }),
  http.post(
    `${API_BASE}/appointments/waitlist/:id/assign`,
    async ({ params, request }) => {
      const body = (await request.json().catch(() => ({}))) as {
        appointmentId?: string;
        deviceId?: string;
      };
      waitlist = waitlist.map((w) =>
        w.id === params.id
          ? {
              ...w,
              status: "ASSIGNED",
              appointmentId: body?.appointmentId ?? null,
              deviceId: body?.deviceId ?? null,
            }
          : w,
      );
      return ok(waitlist.find((w) => w.id === params.id));
    },
  ),

  // ===== 提醒计划 =====
  http.get(`${API_BASE}/appointments/reminder-templates`, async () =>
    ok(
      Object.entries(REMINDER_TEMPLATES).map(([channel, template]) => ({
        channel,
        template,
      })),
    ),
  ),
  http.get(`${API_BASE}/appointments/reminder-plans`, async () => {
    await delay(50);
    return ok(reminderPlans.map((p) => ({ ...p })));
  }),
  http.post(`${API_BASE}/appointments/reminder-plans`, async ({ request }) => {
    const body = (await request.json()) as ReminderPlanInput;
    const channel = body.channel ?? "SMS";
    const plan: ReminderPlan = {
      id: `RP-${String(++reminderSeq).padStart(3, "0")}`,
      appointmentId: body.appointmentId ?? null,
      patientName: body.patientName ?? "",
      phone: body.phone ?? "",
      channel,
      scheduledAt: new Date(body.scheduledAt ?? Date.now()).toISOString(),
      status: "PENDING",
      template:
        body.template ??
        REMINDER_TEMPLATES[channel] ??
        REMINDER_TEMPLATES.SMS ??
        "",
      message: "",
      sentAt: null,
    };
    reminderPlans = [plan, ...reminderPlans];
    return ok(plan, 201);
  }),
  http.post(`${API_BASE}/appointments/reminder-plans/fire-due`, async () => {
    const now = Date.now();
    const due = reminderPlans.filter(
      (p) => p.status === "PENDING" && new Date(p.scheduledAt).getTime() <= now,
    );
    const fired = due.map((p) => ({
      ...p,
      status: "SENT",
      message: p.template,
      sentAt: new Date().toISOString(),
    }));
    reminderPlans = reminderPlans.map(
      (p) => fired.find((f) => f.id === p.id) ?? p,
    );
    return ok(fired);
  }),
  http.post(
    `${API_BASE}/appointments/reminder-plans/:id/fire`,
    async ({ params }) => {
      let fired: ReminderPlan | undefined;
      reminderPlans = reminderPlans.map((p) => {
        if (p.id !== params.id) return p;
        fired = {
          ...p,
          status: "SENT",
          message: p.template,
          sentAt: new Date().toISOString(),
        };
        return fired;
      });
      return ok(fired);
    },
  ),

  // ===== 失约管理 =====
  http.get(`${API_BASE}/appointments/no-show`, async () => {
    await delay(50);
    return ok(noShowRecords.map((r) => ({ ...r })));
  }),
  http.post(`${API_BASE}/appointments/no-show/scan`, async ({ request }) => {
    const url = new URL(request.url);
    const thresholdMin = Number(url.searchParams.get("thresholdMin") ?? 30);
    return ok({ scanned: 0, marked: [], thresholdMin });
  }),
  http.post(
    `${API_BASE}/appointments/no-show/:id/restore`,
    async ({ params }) => {
      noShowRecords = noShowRecords.filter(
        (r) => r.appointmentId !== params.id,
      );
      return ok({ appointmentId: params.id, status: "RESTORED" });
    },
  ),
  http.post(`${API_BASE}/appointments/no-show/:id`, async ({ params }) => {
    const record = {
      id: `NS-${String(++noShowSeq).padStart(3, "0")}`,
      appointmentId: params.id as string,
      thresholdMin: 0,
      markedAt: new Date().toISOString(),
      status: "NO_SHOW",
    };
    noShowRecords = [record, ...noShowRecords];
    return ok(record, 201);
  }),

  // ===== 急诊绿色通道 =====
  http.get(`${API_BASE}/appointments/green-channel`, async () =>
    ok(greenChannelReservations.map((r) => ({ ...r }))),
  ),
  http.post(`${API_BASE}/appointments/green-channel`, async ({ request }) => {
    const body = (await request.json()) as GreenChannelInput;
    const base = body.startAt ? new Date(body.startAt) : new Date();
    const reservation: GreenChannelReservation = {
      id: `GC-${Date.now()}`,
      patientName: body.patientName ?? "",
      patientId: body.patientId ?? "",
      modality: body.modality ?? "CT",
      bodyPart: body.bodyPart ?? "",
      deviceId: body.deviceId ?? "",
      deviceName: body.deviceName ?? "",
      roomId: body.roomId ?? null,
      technicianId: body.technicianId ?? null,
      reservedStartAt: base.toISOString(),
      reservedEndAt: new Date(base.getTime() + 30 * 60 * 1000).toISOString(),
      priority: "STAT",
      greenChannel: true,
    };
    greenChannelReservations.push(reservation);
    return ok(reservation, 201);
  }),

  // ===== 编号策略 =====
  http.get(`${API_BASE}/appointments/accession/next`, async ({ request }) => {
    const url = new URL(request.url);
    const modality = url.searchParams.get("modality") ?? "CT";
    const year = Number(url.searchParams.get("year") ?? CURRENT_YEAR);
    return ok({ accessionNumber: generateAccession(modality, year) });
  }),

  // ===== 预约审计 =====
  http.get(`${API_BASE}/appointments/audit`, async ({ request }) => {
    const url = new URL(request.url);
    const appointmentId = url.searchParams.get("appointmentId");
    const all = [
      {
        id: "AA-0001",
        appointmentId: "APT-SEED-1",
        action: "CREATE",
        actorId: "system",
        at: "2026-08-01T09:00:00.000Z",
      },
      {
        id: "AA-0002",
        appointmentId: "APT-SEED-1",
        action: "STATE_CHANGE",
        actorId: "system",
        at: "2026-08-01T09:05:00.000Z",
      },
    ];
    return ok(
      appointmentId
        ? all.filter((a) => a.appointmentId === appointmentId)
        : all,
    );
  }),
];
