import {
  Card,
  message,
  Button,
  Modal,
  Tabs,
  Input,
  Select,
  Empty,
  Tooltip,
  Tag,
  Space,
  Spin,
  DatePicker,
} from "antd";
import type { TableColumnsType } from "antd";
import dayjs from "dayjs";
import { PageHeader } from "../components/common/PageHeader";
import { StatCard } from "../components/common/StatCard";
import { AppText } from "../components/common/AppText";
// G005 放射科RIS系统 - 检查预约管理 v2.1.0
// 完整模拟放射科检查预约流程：日历/列表视图 + 新建预约表单 + 规则设置 + 预约提醒管理
import {
  useState,
  useMemo,
  useEffect,
  useCallback,
  type CSSProperties,
} from "react";
import {
  CalendarClock,
  Plus,
  X,
  CheckCircle,
  Clock,
  AlertCircle,
  XCircle,
  User,
  Scan,
  Bell,
  Edit2,
  Eye,
  Upload,
  Download,
  Settings,
  Save,
  Monitor,
  Check,
  AlertTriangle,
  BarChart3,
  CalendarPlus,
  RefreshCw,
  Send,
  ListChecks,
  Building2,
  Zap,
  ClipboardList,
} from "lucide-react";
import { deviceApi, type DeviceDto } from "../services/api/deviceApi";
import {
  appointmentApi,
  type AppointmentDto,
  type RoomDto,
  type WaitlistEntryDto,
  type ReminderPlanDto,
  type GreenChannelReservationDto,
  type SlotCapacityDto,
  worklistApi,
} from "../services/api";
import type { AppointmentRulesDto } from "../services/api/appointmentApi";
import { notificationsApi } from "../services/api/notificationsApi";
import { invalidateApiCacheByPrefix } from "../services/api/client";
import { getCurrentUser } from "../utils/auth";
import { uniqueId } from "../utils/uniqueId";
import { LoadingBanner, ErrorBanner } from "../components/feedback";
import {
  replayOrderEvent,
  validateOrderStatus,
} from "../utils/orderStateAdapter";
import AppointmentCalendar from "./AppointmentCalendar";
import AppointmentForm from "./AppointmentForm";
// [W5] 资源甘特 + 运营面板 (等候/提醒/失约)
import ResourceGantt from "../components/appointments/ResourceGantt";
import AppointmentOpsPanels from "../components/appointments/AppointmentOpsPanels";
// [v3.0.6.11-103 Wave 10] 重复页合并: AppointmentManagementPage (冲突检测/统计/管理) 嵌入为 AppointmentPage "预约管理" 视图, 旧路由 /appointment-management redirect → /appointments
import AppointmentManagementPage from "./AppointmentManagementPage";
import { formatDateObj } from "../utils/date";
import {
  escapeHtml,
  printHtml,
  printKeyValueHtml,
} from "../utils/printDocument";
import { ActionButton } from "../components/common/ActionButton";
import { InlineEditCell } from "../components/common/InlineEditCell";
import { DataTable } from "../components/common";
import { useUndoActions } from "../components/UndoToast";
import { t } from "../i18n/appI18n";
import { PageContainer } from "../components/common";
// [W-D8] 诊室/候补/提醒/绿色通道 面板: 状态色统一走 @/theme/statusTokens (单一来源)
import { toneToAntd, statusColor } from "../theme/statusTokens";

// ==================== 类型定义 ====================
interface Appointment {
  id: string;
  patientId: string;
  patientName: string;
  patientInitials: string;
  gender: string;
  age: number;
  idCard: string;
  phone: string;
  examItemId: string;
  examItemName: string;
  modality: string;
  bodyPart: string;
  examDate: string;
  examTime: string;
  deviceId: string;
  deviceName: string;
  roomId: string;
  roomName: string;
  referringDoctorId: string;
  referringDoctorName: string;
  clinicalDiagnosis: string;
  notes: string;
  status:
    | "pending"
    | "confirmed"
    | "checked-in"
    | "completed"
    | "cancelled"
    | "no-show";
  state?: AppointmentDto["state"];
  priority: "normal" | "urgent" | "critical";
  cancelReason?: string;
  createdAt: string;
  updatedAt: string;
}

// [v3.0.6.19-3] 打印预约单所需字段 (本页与 AppointmentCalendar 的本地 Appointment 类型结构兼容)
interface AppointmentPrintTarget {
  id: string;
  patientName: string;
  gender: string;
  age: number;
  examItemName: string;
  modality: string;
  bodyPart: string;
  examDate: string;
  examTime: string;
  deviceName: string;
  roomName: string;
  referringDoctorName: string;
  clinicalDiagnosis: string;
  notes: string;
  status: string;
  priority: string;
}

// [v3.0.6.16-9] 预约状态机来源: backend/src/appointments/appointments.service.ts APPOINTMENT_TRANSITIONS
type AppointmentState = AppointmentDto["state"];

// 服务端/导入数据的宽松形状: 真实 DTO 字段 + 历史别名 (note/room 等)
interface AppointmentRawDto {
  id?: string;
  patientId?: string;
  patientName?: string;
  gender?: string;
  age?: number;
  idCard?: string;
  phone?: string;
  examItemId?: string;
  examItemName?: string;
  bodyPart?: string;
  modality?: string;
  startAt?: string;
  examDate?: string;
  examTime?: string;
  state?: AppointmentState;
  status?: string;
  priority?: string;
  deviceId?: string;
  deviceName?: string;
  roomId?: string;
  roomName?: string;
  room?: string;
  referringDoctorId?: string;
  referringDoctorName?: string;
  referringDoctor?: string;
  clinicalDiagnosis?: string;
  note?: string;
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}

const APPOINTMENT_TRANSITIONS: Record<AppointmentState, AppointmentState[]> = {
  SCHEDULED: ["CONFIRMED", "REGISTERED", "CHECKED_IN", "CANCELLED", "NO_SHOW"],
  CONFIRMED: ["REGISTERED", "CHECKED_IN", "CANCELLED", "NO_SHOW"],
  REGISTERED: ["CHECKED_IN", "CANCELLED", "NO_SHOW"],
  CHECKED_IN: ["IN_PROGRESS", "CANCELLED", "NO_SHOW"],
  IN_PROGRESS: ["COMPLETED", "CANCELLED"],
  COMPLETED: [],
  CANCELLED: [],
  NO_SHOW: [],
};

const STATE_TO_STATUS: Record<AppointmentState, Appointment["status"]> = {
  SCHEDULED: "pending",
  CONFIRMED: "confirmed",
  REGISTERED: "pending",
  CHECKED_IN: "checked-in",
  IN_PROGRESS: "checked-in",
  COMPLETED: "completed",
  CANCELLED: "cancelled",
  NO_SHOW: "no-show",
};

const STATUS_TO_STATE: Record<string, AppointmentState> = {
  pending: "SCHEDULED",
  scheduled: "SCHEDULED",
  confirmed: "CONFIRMED",
  registered: "REGISTERED",
  "checked-in": "CHECKED_IN",
  checkedIn: "CHECKED_IN",
  "in-progress": "IN_PROGRESS",
  inProgress: "IN_PROGRESS",
  completed: "COMPLETED",
  cancelled: "CANCELLED",
  "no-show": "NO_SHOW",
  noShow: "NO_SHOW",
};

const STATE_ACTION_LABEL_KEY: Record<AppointmentState, string> = {
  SCHEDULED: "apptPage.action.schedule",
  CONFIRMED: "apptPage.action.confirm",
  REGISTERED: "apptPage.action.register",
  CHECKED_IN: "apptPage.action.checkIn",
  IN_PROGRESS: "apptPage.action.startExam",
  COMPLETED: "apptPage.action.complete",
  CANCELLED: "apptPage.action.cancel",
  NO_SHOW: "apptPage.action.markNoShow",
};

const appointmentStateOf = (apt: {
  state?: AppointmentState;
  status?: string;
}): AppointmentState =>
  apt.state ?? STATUS_TO_STATE[apt.status ?? ""] ?? "SCHEDULED";

const withAppointmentState = (
  apt: Appointment,
  state: AppointmentState,
): Appointment => ({
  ...apt,
  state,
  status: STATE_TO_STATUS[state],
  updatedAt: new Date().toLocaleString("zh-CN"),
});

const mapAppointmentDto = (
  raw: AppointmentRawDto,
  fallback?: {
    gender?: string;
    age?: number;
    idCard?: string;
    phone?: string;
  },
): Appointment => {
  const start = raw.startAt ? new Date(raw.startAt) : new Date();
  const validStart = Boolean(raw.startAt) && !Number.isNaN(start.getTime());
  const examDate =
    raw.examDate ??
    (validStart
      ? `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, "0")}-${String(start.getDate()).padStart(2, "0")}`
      : "");
  const examTime =
    raw.examTime ??
    (validStart
      ? `${String(start.getHours()).padStart(2, "0")}:${String(start.getMinutes()).padStart(2, "0")}`
      : "");
  const state: AppointmentState =
    raw.state ?? STATUS_TO_STATE[String(raw.status ?? "")] ?? "SCHEDULED";
  const priority: Appointment["priority"] =
    raw.priority === "STAT"
      ? "critical"
      : raw.priority === "URGENT"
        ? "urgent"
        : raw.priority === "critical" || raw.priority === "urgent"
          ? raw.priority
          : "normal";
  return {
    id: String(raw.id ?? ""),
    patientId: String(raw.patientId ?? ""),
    patientName: String(raw.patientName ?? ""),
    patientInitials: getNameInitials(String(raw.patientName ?? "")),
    gender: raw.gender ?? fallback?.gender ?? "未知",
    age: raw.age ?? fallback?.age ?? 0,
    idCard: raw.idCard ?? fallback?.idCard ?? "",
    phone: raw.phone ?? fallback?.phone ?? "",
    examItemId: raw.examItemId ?? "",
    examItemName:
      raw.examItemName ??
      (raw.bodyPart
        ? `${raw.modality} ${raw.bodyPart}`
        : String(raw.modality ?? "")),
    modality: String(raw.modality ?? ""),
    bodyPart: raw.bodyPart ?? "",
    examDate,
    examTime,
    deviceId: String(raw.deviceId ?? ""),
    deviceName: String(raw.deviceName ?? ""),
    roomId: raw.roomId ?? "",
    roomName: raw.roomName ?? raw.room ?? "",
    referringDoctorId: raw.referringDoctorId ?? "",
    referringDoctorName: raw.referringDoctorName ?? raw.referringDoctor ?? "",
    clinicalDiagnosis: raw.clinicalDiagnosis ?? raw.note ?? "",
    notes: raw.notes ?? raw.note ?? "",
    status: STATE_TO_STATUS[state],
    state,
    priority,
    createdAt: raw.createdAt ?? "",
    updatedAt: raw.updatedAt ?? "",
  };
};

// 提醒记录类型
type ReminderStatus = "已发送" | "已确认" | "已改期" | "已取消";
type ReminderChannel = "短信" | "微信" | "APP推送";

interface ReminderRecord {
  id: string;
  patientName: string;
  phone: string;
  examType: string;
  examDate: string;
  examTime: string;
  reminderTime: string;
  channel: ReminderChannel;
  status: ReminderStatus;
  responseTime: string; // 患者响应时间
}

// 改期记录类型
interface RescheduleRecord {
  id: string;
  patientName: string;
  phone: string;
  examType: string;
  originalDate: string;
  originalTime: string;
  newDate: string;
  newTime: string;
  reason: "patient" | "doctor" | "device";
  operateTime: string;
  /** [W14-UX] 行内编辑备注 */
  note?: string;
}

// 取消记录类型
interface CancellationRecord {
  id: string;
  patientName: string;
  phone: string;
  examType: string;
  cancelTime: string;
  reason: string;
  rebooked: "是" | "否" | "待确认";
  /** [W14-UX] 行内编辑备注 */
  note?: string;
}

// ==================== 批量导入工具 ====================
// [v3.0.6.11-99 Wave8A P1] CSV/JSON 真实解析 → appointmentApi.create 逐条导入 (xlsx 二进制暂不支持, 提示导出 CSV/JSON)
function parseCsv(text: string): Record<string, unknown>[] {
  const lines = text
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];
  const headers = lines[0]!.split(/[,，\t]/).map((h) => h.trim());
  const rows: Record<string, unknown>[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cells = lines[i]!.split(/[,，\t]/).map((c) => c.trim());
    const row: Record<string, unknown> = {};
    headers.forEach((h, idx) => {
      row[h] = cells[idx] ?? "";
    });
    if (Object.values(row).some((v) => String(v) !== "")) rows.push(row);
  }
  return rows;
}

// 导入行 → AppointmentDto 载荷 (字段宽松匹配: 中文/英文表头)
function rowToAppointment(
  row: Record<string, unknown>,
  devices: DeviceDto[],
): Omit<AppointmentDto, "id" | "state" | "createdAt" | "updatedAt"> | null {
  const get = (...keys: string[]) => {
    for (const k of keys) {
      const v = row[k] ?? row[k.toLowerCase()] ?? row[k.toUpperCase()];
      if (v !== undefined && String(v).trim() !== "") return String(v).trim();
    }
    return "";
  };
  const patientName = get("姓名", "患者姓名", "name", "patientName");
  const deviceName = get("设备", "deviceName", "device");
  const dateStr = get("日期", "date", "examDate");
  const timeStr = get("时段", "时间", "time", "examTime");
  if (!patientName || !deviceName || !dateStr || !timeStr) return null;
  const startAt = `${dateStr} ${timeStr.includes(":") ? timeStr : timeStr.slice(0, 2) + ":00"}`;
  const start = new Date(startAt.replace(" ", "T"));
  const end = new Date(start.getTime() + 60 * 60 * 1000);
  if (Number.isNaN(start.getTime())) return null;
  const device =
    devices.find((d) => String(d.name).includes(deviceName)) ??
    devices.find((d) => deviceName.includes(String(d.modality)));
  return {
    patientName,
    patientId: get("患者ID", "patientId", "idCard") || uniqueId("P"),
    modality:
      (device?.modality ??
        get("检查项目", "检查类型", "modality", "examItemName")) ||
      "CT",
    bodyPart: get("部位", "bodyPart", "检查项目", "examItemName") || "",
    startAt: start.toISOString(),
    endAt: end.toISOString(),
    deviceId: device?.id ?? uniqueId("DEV-IMP"),
    deviceName,
    room: device?.room ?? undefined,
    priority: "ROUTINE",
    note: get("备注", "note") || undefined,
    referringDoctor: get("申请医生", "referringDoctor") || undefined,
    createdById: getCurrentUser()?.id ?? "unknown",
  };
}

// ==================== 工具函数 ====================
const getWeekDates = (baseDate: Date): Date[] => {
  const day = baseDate.getDay();
  const monday = new Date(baseDate);
  monday.setDate(baseDate.getDate() - (day === 0 ? 6 : day - 1));
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    return d;
  });
};

const formatDateCht = (d: Date): string => {
  const weekdays = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];
  return `${d.getMonth() + 1}月${d.getDate()}日${weekdays[d.getDay()]}`;
};

// [W2-4] 修复: 日历视图引用 formatDate 但未定义 → 运行时 ReferenceError 导致页面崩溃
const formatDate = (d: Date): string => {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const getNameInitials = (name: string): string => {
  if (!name) return "";
  const parts = name.split(/[\s·]/);
  if (parts.length >= 2) return parts[0]!.charAt(0) + parts[1]!.charAt(0);
  return name.slice(0, 2);
};

const timeSlots = [
  "08:00",
  "08:30",
  "09:00",
  "09:30",
  "10:00",
  "10:30",
  "11:00",
  "11:30",
  "13:30",
  "14:00",
  "14:30",
  "15:00",
  "15:30",
  "16:00",
  "16:30",
  "17:00",
  "17:30",
];

const STATUS_CONFIG: Record<
  string,
  { label: string; bg: string; color: string; border: string }
> = {
  pending: {
    label: t("apptPage.status.pending"),
    bg: "#f59e0b22",
    color: "var(--a11y-warning-fg)",
    border: "#fef08a",
  },
  confirmed: {
    label: t("apptPage.status.confirmed"),
    bg: "#22c55e22",
    color: "var(--a11y-success-fg)",
    border: "#6ee7b7",
  },
  "checked-in": {
    label: t("apptPage.status.checkedIn"),
    bg: "#3b82f622",
    color: "var(--a11y-primary-fg)",
    border: "#93c5fd",
  },
  checkedIn: {
    label: t("apptPage.status.checkedIn"),
    bg: "#3b82f622",
    color: "var(--a11y-primary-fg)",
    border: "#93c5fd",
  },
  cancelled: {
    label: t("apptPage.status.cancelled"),
    bg: "var(--bg-deep)",
    color: "var(--text-secondary)",
    border: "var(--border-color)",
  },
  "no-show": {
    label: t("apptPage.status.noShow"),
    bg: "#ef444422",
    color: "var(--a11y-error-fg)",
    border: "#fca5a5",
  },
  noShow: {
    label: t("apptPage.status.noShow"),
    bg: "#ef444422",
    color: "var(--a11y-error-fg)",
    border: "#fca5a5",
  },
  completed: {
    label: t("apptPage.status.completed"),
    bg: "#8b5cf622",
    color: "#7c3aed",
    border: "#c4b5fd",
  },
  "in-progress": {
    label: t("apptPage.status.inProgress"),
    bg: "#f59e0b22",
    color: "var(--a11y-warning-fg)",
    border: "var(--color-warning-300, #fcd34d)",
  },
  rescheduled: {
    label: t("apptPage.status.rescheduled"),
    bg: "#ec489922",
    color: "#be185d",
    border: "#f9a8d4",
  },
  default: {
    label: t("apptPage.status.unknown"),
    bg: "var(--bg-deep)",
    color: "var(--text-secondary)",
    border: "var(--border-color)",
  },
};
const getStatusConfig = (status: string) =>
  STATUS_CONFIG[status] || STATUS_CONFIG.default!;

const PRIORITY_CONFIG: Record<
  string,
  { label: string; bg: string; color: string }
> = {
  critical: {
    label: t("apptPage.priority.critical"),
    bg: "#ef444422",
    color: "var(--a11y-error-fg)",
  },
  urgent: {
    label: t("apptPage.priority.urgent"),
    bg: "#f59e0b22",
    color: "var(--a11y-warning-fg)",
  },
  normal: {
    label: t("apptPage.priority.normal"),
    bg: "var(--bg-deep)",
    color: "var(--text-secondary)",
  },
  default: {
    label: t("apptPage.priority.normal"),
    bg: "var(--bg-deep)",
    color: "var(--text-secondary)",
  },
};
const getPriorityConfig = (priority: string) =>
  PRIORITY_CONFIG[priority] || PRIORITY_CONFIG.default!;

const CANCEL_REASONS = [
  { value: "patient", label: t("apptPage.cancelReason.patient") },
  { value: "device", label: t("apptPage.cancelReason.device") },
  { value: "doctor", label: t("apptPage.cancelReason.doctor") },
  { value: "reschedule", label: t("apptPage.cancelReason.reschedule") },
  { value: "other", label: t("apptPage.cancelReason.other") },
];

const REMINDER_STATUS_CONFIG: Record<
  string,
  { label: string; bg: string; color: string }
> = {
  已发送: {
    label: t("apptPage.reminderStatus.sent"),
    bg: "#3b82f622",
    color: "var(--color-primary-700)",
  },
  已确认: {
    label: t("apptPage.reminderStatus.confirmed"),
    bg: "#22c55e22",
    color: "var(--a11y-success-fg)",
  },
  已改期: {
    label: t("apptPage.reminderStatus.rescheduled"),
    bg: "#f59e0b22",
    color: "var(--a11y-warning-fg)",
  },
  已取消: {
    label: t("apptPage.reminderStatus.cancelled"),
    bg: "var(--bg-deep)",
    color: "var(--text-secondary)",
  },
  default: {
    label: t("apptPage.reminderStatus.unknown"),
    bg: "var(--bg-deep)",
    color: "var(--text-secondary)",
  },
};
const getReminderStatusConfig = (status: string) =>
  REMINDER_STATUS_CONFIG[status] || REMINDER_STATUS_CONFIG.default!;

const RESCHEDULE_REASON_CONFIG: Record<
  string,
  { label: string; bg: string; color: string }
> = {
  patient: {
    label: t("apptPage.rescheduleReason.patient"),
    bg: "#3b82f622",
    color: "var(--color-primary-700)",
  },
  doctor: {
    label: t("apptPage.rescheduleReason.doctor"),
    bg: "#f59e0b22",
    color: "var(--a11y-warning-fg)",
  },
  device: {
    label: t("apptPage.rescheduleReason.device"),
    bg: "#ef444422",
    color: "var(--a11y-error-fg)",
  },
  default: {
    label: t("apptPage.rescheduleReason.other"),
    bg: "var(--bg-deep)",
    color: "var(--text-secondary)",
  },
};
const getRescheduleReasonConfig = (reason: string) =>
  RESCHEDULE_REASON_CONFIG[reason] || RESCHEDULE_REASON_CONFIG.default!;

// ==================== 冲突检测函数 ====================
interface ConflictResult {
  hasConflict: boolean;
  conflictingAppointments: Appointment[];
  message: string;
}

const findConflicts = (
  newDate: string,
  newTime: string,
  newDeviceId: string,
  newRoomId: string,
  existingAppointments: Appointment[],
  excludeId?: string,
): ConflictResult => {
  const conflicting = existingAppointments.filter(
    (a) =>
      a.id !== excludeId &&
      a.examDate === newDate &&
      a.examTime === newTime &&
      (a.deviceId === newDeviceId || a.roomId === newRoomId) &&
      a.status !== "cancelled" &&
      a.status !== "no-show",
  );
  if (conflicting.length > 0) {
    return {
      hasConflict: true,
      conflictingAppointments: conflicting,
      message: t("coreWorkflowC.apptRes.timeConflict", {
        count: conflicting.length,
      }),
    };
  }
  return { hasConflict: false, conflictingAppointments: [], message: "" };
};

// ==================== 候诊(等候名单)类型定义 ====================
interface WaitlistPatient {
  id: string;
  patientName: string;
  phone: string;
  examItemName: string;
  modality: string;
  preferredDate: string;
  preferredTime: string;
  priority: "normal" | "urgent" | "critical";
  addedAt: string;
  notified: boolean;
}

// ==================== 模拟预约数据 ====================

// ==================== 模拟设备规则 ====================

// ==================== 虚构提醒记录数据（30条）====================

// ==================== 虚构改期记录数据 ====================

// ==================== 虚构取消记录数据 ====================

// ==================== 主组件 ====================
export default function AppointmentPage() {
  const [currentWeekStart, setCurrentWeekStart] = useState(() => {
    const today = new Date();
    const day = today.getDay();
    const monday = new Date(today);
    monday.setDate(today.getDate() - (day === 0 ? 6 : day - 1));
    return monday;
  });
  // [v3.0.6.11-103 Wave 10] 重复页合并: + "management" 视图 (嵌入 AppointmentManagementPage)
  const [viewMode, setViewMode] = useState<
    "calendar" | "list" | "reminders" | "management"
  >("calendar");
  const [selectedDevice, setSelectedDevice] = useState<string>("all");
  const [listFilterDate] = useState<string>("");
  const [listFilterStatus] = useState<string>("all");
  const [searchKeyword, setSearchKeyword] = useState("");
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  // [W14-UX] 批量选择 + 撤销
  const [selectedAptIds, setSelectedAptIds] = useState<Set<string>>(new Set());
  const { showUndo } = useUndoActions();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      setLoading(true);
      try {
        const [aptRes, rulesRes] = await Promise.all([
          appointmentApi.list({
            deviceId: selectedDevice !== "all" ? selectedDevice : undefined,
            dateFrom: listFilterDate || undefined,
            dateTo: listFilterDate ? `${listFilterDate}T23:59:59` : undefined,
          }),
          appointmentApi.getRules(),
        ]);
        if (cancelled) return;
        // [W4] api.getList 已归一化为 { items, total }
        const aptItems =
          (aptRes.data as { items?: unknown[] } | null)?.items ?? [];
        if (aptRes.success && Array.isArray(aptItems)) {
          setAppointments(
            aptItems.map((item) =>
              mapAppointmentDto(item as AppointmentRawDto),
            ),
          );
          setLoadError(null);
        } else {
          setAppointments([]);
          setLoadError(aptRes.error?.message || t("apptPage.loadFailed"));
        }
        if (rulesRes.success && Array.isArray(rulesRes.data)) {
          setRules(rulesRes.data as AppointmentRulesDto[]);
        }
      } catch {
        if (!cancelled) setLoadError(t("apptPage.loadFailed"));
      }
      if (!cancelled) setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [reloadTick, selectedDevice, listFilterDate]);
  const [rules, setRules] = useState<AppointmentRulesDto[]>([]);

  // [v3.0.6.22-2C] 真实设备列表 (含模态/AE 信息), 替换 initialModalityDevices mock
  const [devices, setDevices] = useState<DeviceDto[]>([]);
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const res = await deviceApi.list({ take: 200 });
      if (cancelled) return;
      setDevices(res.success && Array.isArray(res.data) ? res.data : []);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // [W2-4] 一键预约: 支持 /appointments?patientId=xxx 从患者详情直达预约表单
  const [patientPreset, setPatientPreset] = useState<{
    patientId: string;
    patientName: string;
    gender: string;
    age: string;
    phone: string;
    idCard: string;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    const pid = new URLSearchParams(window.location.search).get("patientId");
    if (!pid) return;
    void (async () => {
      try {
        const res = await (
          await import("../services/api")
        ).patientApi.getById(pid);
        if (cancelled || !res.success || !res.data) return;
        const p = res.data as unknown as Record<string, unknown>;
        const name = String(p.name ?? p.patientName ?? "");
        const gender = String(p.gender ?? "男");
        setPatientPreset({
          patientId: pid,
          patientName: name,
          gender: gender.includes("女")
            ? "女"
            : gender.includes("男")
              ? "男"
              : "男",
          age: String(p.age ?? ""),
          phone: String(p.phone ?? ""),
          idCard: String(p.idCard ?? ""),
        });
        setFormData((prev) => ({
          ...prev,
          patientId: pid,
          patientName: name,
          gender: gender.includes("女") ? "女" : "男",
          age: String(p.age ?? ""),
          phone: String(p.phone ?? ""),
          idCard: String(p.idCard ?? ""),
        }));
        setShowForm(true);
        setSearchKeyword(pid);
      } catch {
        setPatientPreset({
          patientId: pid,
          patientName: "",
          gender: "男",
          age: "",
          phone: "",
          idCard: "",
        });
        setSearchKeyword(pid);
        setShowForm(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // 加载辅助数据 (等候名单/提醒/改期/取消) - P0: 接真实端点, 失败显式提示
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      setTabError(null);
      const [wlRes, remRes, rsRes, cxRes] = await Promise.all([
        appointmentApi.getWaitlist(),
        appointmentApi.getReminderRecords(),
        appointmentApi.getRescheduleRecords(),
        appointmentApi.getCancellationRecords(),
      ]);
      if (cancelled) return;
      if (wlRes.success && Array.isArray(wlRes.data))
        setWaitlist(wlRes.data as unknown as WaitlistPatient[]);
      if (remRes.success && Array.isArray(remRes.data))
        setReminderRecords(remRes.data as unknown as ReminderRecord[]);
      if (rsRes.success && Array.isArray(rsRes.data))
        setRescheduleRecords(rsRes.data as unknown as RescheduleRecord[]);
      if (cxRes.success && Array.isArray(cxRes.data))
        setCancellationRecords(cxRes.data as unknown as CancellationRecord[]);
      const failures = [wlRes, remRes, rsRes, cxRes].filter((r) => !r.success);
      if (failures.length > 0) {
        setTabError(
          `${t("apptPage.auxLoadFailed")}: ${failures
            .map((f) => f.error?.message || t("apptPage.unknownError"))
            .join("；")}`,
        );
      }
    })().catch((e: unknown) => {
      if (!cancelled)
        setTabError(
          `${t("apptPage.auxLoadFailed")}: ${(e as Error)?.message || String(e)}`,
        );
    });
    return () => {
      cancelled = true;
    };
  }, [reloadTick]);

  // [v3.0.6.16-4b] 平均等待 (GET /worklist/technician-dashboard) + 时段容量
  //   (GET /appointments/slots/capacity) — 失败显式提示, 不回退硬编码 "12min"
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const date = formatDateObj(new Date());
      const [dashboardRes, capacityRes] = await Promise.allSettled([
        worklistApi.getTechnicianDashboard(),
        appointmentApi.getSlotCapacity({ date }),
      ]);
      if (cancelled) return;
      const errors: string[] = [];
      if (
        dashboardRes.status === "fulfilled" &&
        dashboardRes.value.success &&
        dashboardRes.value.data
      ) {
        const value = dashboardRes.value.data.totals?.avgWaitTime;
        setAvgWaitMinutes(
          typeof value === "number" && value >= 0 ? value : null,
        );
      } else {
        errors.push(
          dashboardRes.status === "rejected"
            ? ((dashboardRes.reason as Error)?.message ??
                String(dashboardRes.reason))
            : (dashboardRes.value.error?.message ??
                t("stage4b.appt.avgWaitLoadFailed")),
        );
      }
      if (
        capacityRes.status === "fulfilled" &&
        capacityRes.value.success &&
        Array.isArray(capacityRes.value.data)
      ) {
        setSlotCapacities(capacityRes.value.data);
      } else {
        errors.push(
          capacityRes.status === "rejected"
            ? ((capacityRes.reason as Error)?.message ??
                String(capacityRes.reason))
            : (capacityRes.value.error?.message ??
                t("stage4b.appt.capacityLoadFailed")),
        );
      }
      setKpiLoadError(
        errors.length > 0
          ? `${t("stage4b.appt.kpiLoadFailed")}: ${errors.join("；")}`
          : null,
      );
    })();
    return () => {
      cancelled = true;
    };
  }, [reloadTick]);

  // 右侧面板
  const [showForm, setShowForm] = useState(false);
  const [showRules, setShowRules] = useState(false);
  // [G005] 预约规则面板设备搜索: 状态接入下方规则列表过滤
  const [ruleSearch, setRuleSearch] = useState("");
  const [showBatchImport, setShowBatchImport] = useState(false);

  // 预约详情/修改
  const [selectedAppointment, setSelectedAppointment] =
    useState<Appointment | null>(null);
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [showRescheduleModal, setShowRescheduleModal] = useState(false);
  const [rescheduleDate, setRescheduleDate] = useState("");
  const [rescheduleTime, setRescheduleTime] = useState("08:00");
  const [rescheduleSubmitting, setRescheduleSubmitting] = useState(false);
  const [rescheduleError, setRescheduleError] = useState("");
  const [cancelReason, setCancelReason] = useState("");
  const [validationError, setValidationError] = useState("");
  const [cancelReasonError, setCancelReasonError] = useState("");
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  // 日历子视图: day/week/month
  const [calendarSubView, setCalendarSubView] = useState<
    "day" | "week" | "month"
  >("week");

  // 等候名单
  const [waitlist, setWaitlist] = useState<WaitlistPatient[]>([]);
  const [showWaitlist, setShowWaitlist] = useState(false);
  const [waitlistNotifyLoading, setWaitlistNotifyLoading] = useState<
    string | null
  >(null);

  // [v3.0.6.11-98 Wave3B P1] 候补通知: notificationsApi.create 真实发送 (失败回退本地标记)
  const handleWaitlistNotify = async (w: WaitlistPatient) => {
    setWaitlistNotifyLoading(w.id);
    try {
      const res = await notificationsApi.create({
        userId: `patient-${w.id}`,
        type: "APPOINTMENT",
        severity: "INFO",
        title: t("apptPage.waitlistNotifyTitle"),
        content: `${w.patientName} 的 ${w.examItemName}（${w.modality}），期望 ${w.preferredDate} ${w.preferredTime}，现已有空位，请及时来院。`,
        targetId: w.id,
      });
      if (res.success) {
        setWaitlist((prev) =>
          prev.map((x) => (x.id === w.id ? { ...x, notified: true } : x)),
        );
        message.success(`${t("apptPage.notifySent")} ${w.patientName}`);
      } else {
        message.warning(res.error?.message || t("apptPage.notifyUnavailable"));
      }
    } catch (e) {
      message.warning((e as Error)?.message || t("apptPage.notifyUnavailable"));
    } finally {
      setWaitlistNotifyLoading(null);
    }
  };

  // [v3.0.6.22-2C] 候补自动分配: 后端按设备可用时段自动排期并创建预约 (POST /appointments/waitlist/:id/assign)
  const handleWaitlistAutoAssign = async (w: WaitlistPatient) => {
    setWaitlistNotifyLoading(w.id);
    try {
      const res = await appointmentApi.assignWaitlist(w.id);
      if (!res.success) {
        message.error(res.error?.message ?? t("apptPage.autoAssignFailed"));
        return;
      }
      message.success(t("apptPage.waitlistAssigned"));
      const wl = await appointmentApi.getWaitlist();
      if (wl.success && Array.isArray(wl.data))
        setWaitlist(wl.data as unknown as WaitlistPatient[]);
      setReloadTick((n) => n + 1);
    } catch (e) {
      message.error((e as Error)?.message || t("apptPage.autoAssignFailed"));
    } finally {
      setWaitlistNotifyLoading(null);
    }
  };

  // 冲突检测
  const [conflictModal, setConflictModal] = useState<{
    show: boolean;
    result: ConflictResult | null;
  }>({ show: false, result: null });
  const [preventSubmitOnConflict, setPreventSubmitOnConflict] = useState(false);
  const [creatingAppt, setCreatingAppt] = useState(false);

  // 提醒相关状态
  const [reminderRecords, setReminderRecords] = useState<ReminderRecord[]>([]);
  const [rescheduleRecords, setRescheduleRecords] = useState<
    RescheduleRecord[]
  >([]);
  const [cancellationRecords, setCancellationRecords] = useState<
    CancellationRecord[]
  >([]);
  const [tabError, setTabError] = useState<string | null>(null);
  // [v3.0.6.16-4b] KPI 真实数据源: 技师看板平均等待 + 时段容量
  const [avgWaitMinutes, setAvgWaitMinutes] = useState<number | null>(null);
  const [slotCapacities, setSlotCapacities] = useState<SlotCapacityDto[]>([]);
  const [kpiLoadError, setKpiLoadError] = useState<string | null>(null);
  const [reminderTab, setReminderTab] = useState<
    "reminders" | "reschedules" | "cancellations"
  >("reminders");
  const [reminderFilterStatus] = useState<string>("all");
  const [reminderFilterChannel] = useState<string>("all");

  // 新建预约表单状态
  const [formData, setFormData] = useState({
    patientId: "",
    patientName: "",
    gender: "男",
    age: "",
    idCard: "",
    phone: "",
    examType: "CT",
    examItemId: "",
    examItemName: "",
    bodyPart: "",
    examDate: formatDateObj(new Date()),
    examTime: "08:00",
    deviceId: "",
    deviceName: "",
    roomId: "",
    roomName: "",
    referringDoctorId: "",
    referringDoctorName: "",
    clinicalDiagnosis: "",
    notes: "",
    priority: "normal",
    // [W5] 资源/安全/医保/绿色通道字段
    technicianId: "",
    technicianName: "",
    durationMin: 30,
    bufferMin: 0,
    prepInstruction: "",
    consentRequired: false,
    insuranceType: "城镇职工医保",
    insurancePreAuthNo: "",
    greenChannel: false,
    allergyHistory: "",
    pregnant: false,
    renalFunction: "",
    contrastAgent: false,
    clinicalIndication: "",
    weightKg: "",
    heightCm: "",
  });

  // [W5] 视图开关: 资源甘特 + 运营面板 (不改动既有 viewMode 联合类型, 降低回归风险)
  const [showGantt, setShowGantt] = useState(false);
  const [showOps, setShowOps] = useState(false);
  // [W-D8] 诊室 / 候补 / 提醒 / 绿色通道 资源面板
  const [showResourceOps, setShowResourceOps] = useState(false);

  const weekDates = useMemo(
    () => getWeekDates(currentWeekStart),
    [currentWeekStart],
  );

  // 过滤后的设备 (真实 /devices)
  const filteredDevices = useMemo(() => {
    if (selectedDevice === "all")
      return devices.filter(
        (d) => !/维护|maintenance|offline|broken/i.test(String(d.status)),
      );
    return devices.filter(
      (d) =>
        d.id === selectedDevice &&
        !/维护|maintenance|offline|broken/i.test(String(d.status)),
    );
  }, [devices, selectedDevice]);

  // 按日期和设备分组的预约
  const appointmentsByDateDevice = useMemo(() => {
    const map: Record<string, Appointment[]> = {};
    appointments.forEach((apt) => {
      const key = `${apt.examDate}::${apt.deviceId}`;
      if (!map[key]) map[key] = [];
      map[key].push(apt);
    });
    return map;
  }, [appointments]);

  // 今日统计
  const todayStats = useMemo(() => {
    const today = formatDateObj(new Date());
    const todayApts = appointments.filter((a) => a.examDate === today);
    const checkedIn = todayApts.filter((a) => a.status === "checked-in");
    const totalCapacity = rules.reduce(
      (sum, r) => sum + (r.enabled ? r.maxDailyAppointments : 0),
      0,
    );
    const occupied = todayApts.filter((a) => a.status !== "cancelled").length;
    // [v3.0.6.16-4b] 利用率优先用后端时段容量 (count/max), 否则沿用规则容量
    const slotMax = slotCapacities.reduce((sum, s) => sum + (s.max || 0), 0);
    const slotUsed = slotCapacities.reduce((sum, s) => sum + (s.count || 0), 0);
    const denominator = slotMax > 0 ? slotMax : totalCapacity;
    const numerator = slotMax > 0 ? slotUsed : occupied;
    const utilizationRate =
      denominator > 0 ? Math.round((numerator / denominator) * 100) : 0;
    return {
      total: todayApts.length,
      pending: todayApts.filter((a) => a.status === "pending").length,
      confirmed: todayApts.filter((a) => a.status === "confirmed").length,
      checkedIn: checkedIn.length,
      noShow: todayApts.filter((a) => a.status === "no-show").length,
      cancelled: todayApts.filter((a) => a.status === "cancelled").length,
      utilizationRate,
      // [v3.0.6.16-4b] 移除硬编码 "12min"
      avgWaitTime:
        avgWaitMinutes !== null ? `${Math.round(avgWaitMinutes)}min` : "—",
    };
  }, [appointments, rules, slotCapacities, avgWaitMinutes]);

  // 列表视图过滤
  const filteredListAppointments = useMemo(() => {
    let list = [...appointments];
    if (searchKeyword) {
      const kw = searchKeyword.toLowerCase();
      list = list.filter(
        (a) =>
          a.patientName.toLowerCase().includes(kw) ||
          a.id.includes(kw) ||
          a.phone.includes(kw) ||
          a.examItemName.includes(kw),
      );
    }
    if (listFilterDate) {
      list = list.filter((a) => a.examDate === listFilterDate);
    }
    if (listFilterStatus !== "all") {
      list = list.filter((a) => a.status === listFilterStatus);
    }
    if (selectedDevice !== "all") {
      list = list.filter((a) => a.deviceId === selectedDevice);
    }
    return list.sort((a, b) => {
      const dateCmp = a.examDate.localeCompare(b.examDate);
      if (dateCmp !== 0) return dateCmp;
      return a.examTime.localeCompare(b.examTime);
    });
  }, [
    appointments,
    searchKeyword,
    listFilterDate,
    listFilterStatus,
    selectedDevice,
  ]);

  // 日历视图使用今日预约
  const filteredAppointments = useMemo(() => {
    const today = formatDateObj(new Date());
    return appointments.filter((a) => a.examDate === today);
  }, [appointments]);

  // 过滤后的提醒记录
  const filteredReminderRecords = useMemo(() => {
    let list = [...reminderRecords];
    if (reminderFilterStatus !== "all") {
      list = list.filter((r) => r.status === reminderFilterStatus);
    }
    if (reminderFilterChannel !== "all") {
      list = list.filter((r) => r.channel === reminderFilterChannel);
    }
    return list;
  }, [reminderRecords, reminderFilterStatus, reminderFilterChannel]);

  const reminderColumns: TableColumnsType<ReminderRecord> = [
    {
      title: t("apptPage.colPatient"),
      dataIndex: "patientName",
      key: "patientName",
      render: (v: string) => (
        <span style={{ fontWeight: 700, color: primaryBlue }}>{v}</span>
      ),
    },
    {
      title: t("apptPage.colPhone"),
      dataIndex: "phone",
      key: "phone",
      render: (v: string) => <span style={{ color: textGray }}>{v}</span>,
    },
    {
      title: t("apptPage.colExamItem"),
      dataIndex: "examType",
      key: "examType",
      render: (v: string) => <span style={{ color: textGray }}>{v}</span>,
    },
    {
      title: t("apptPage.colExamTime"),
      key: "examTime",
      render: (_v, r) => (
        <span style={{ color: textGray }}>
          {r.examDate} {r.examTime}
        </span>
      ),
    },
    {
      title: t("apptPage.colReminderTime"),
      dataIndex: "reminderTime",
      key: "reminderTime",
      render: (v: string) => <span style={{ color: textGray }}>{v}</span>,
    },
    {
      title: t("apptPage.colChannel"),
      dataIndex: "channel",
      key: "channel",
      render: (v: string) => <span style={{ color: textGray }}>{v}</span>,
    },
    {
      title: t("apptPage.colStatus"),
      dataIndex: "status",
      key: "status",
      render: (v: string) => (
        <span
          style={{
            padding: "2px 8px",
            borderRadius: 10,
            fontSize: 12,
            fontWeight: 700,
            ...getReminderStatusConfig(v),
          }}
        >
          {v}
        </span>
      ),
    },
    {
      title: t("apptPage.colResponseTime"),
      dataIndex: "responseTime",
      key: "responseTime",
      render: (v: string) => <span style={{ color: textGray }}>{v}</span>,
    },
  ];

  const rescheduleColumns: TableColumnsType<RescheduleRecord> = [
    {
      title: t("apptPage.colPatient"),
      dataIndex: "patientName",
      key: "patientName",
      render: (v: string) => (
        <span style={{ fontWeight: 700, color: primaryBlue }}>{v}</span>
      ),
    },
    {
      title: t("apptPage.colPhone"),
      dataIndex: "phone",
      key: "phone",
      render: (v: string) => <span style={{ color: textGray }}>{v}</span>,
    },
    {
      title: t("apptPage.colExamItem"),
      dataIndex: "examType",
      key: "examType",
      render: (v: string) => <span style={{ color: textGray }}>{v}</span>,
    },
    {
      title: t("apptPage.colOriginalTime"),
      key: "originalTime",
      render: (_v, r) => (
        <span style={{ color: textGray }}>
          {r.originalDate} {r.originalTime}
        </span>
      ),
    },
    {
      title: t("apptPage.colNewTime"),
      key: "newTime",
      render: (_v, r) => (
        <span style={{ fontWeight: 600, color: primaryBlue }}>
          {r.newDate} {r.newTime}
        </span>
      ),
    },
    {
      title: t("apptPage.colReason"),
      dataIndex: "reason",
      key: "reason",
      render: (v: RescheduleRecord["reason"]) => {
        const cfg = getRescheduleReasonConfig(v);
        return (
          <span
            style={{
              padding: "2px 8px",
              borderRadius: 10,
              fontSize: 12,
              fontWeight: 700,
              ...cfg,
            }}
          >
            {cfg.label}
          </span>
        );
      },
    },
    {
      title: t("w14Ux.inline.save"),
      key: "note",
      width: 120,
      render: (_v, r) => (
        <InlineEditCell
          value={r.note ?? ""}
          inputType="text"
          placeholder={t("w14Ux.inline.doubleClick")}
          ariaLabel={t("w14Ux.inline.save")}
          onSave={(next) => {
            const snapshot = rescheduleRecords;
            setRescheduleRecords((prev) =>
              prev.map((x) => (x.id === r.id ? { ...x, note: next } : x)),
            );
            showUndo(t("w14Ux.undo.updated", { name: r.patientName }), () =>
              setRescheduleRecords(snapshot),
            );
          }}
        />
      ),
    },
    {
      title: t("apptPage.colOperateTime"),
      dataIndex: "operateTime",
      key: "operateTime",
      render: (v: string) => <span style={{ color: textGray }}>{v}</span>,
    },
  ];

  const cancellationColumns: TableColumnsType<CancellationRecord> = [
    {
      title: t("apptPage.colPatient"),
      dataIndex: "patientName",
      key: "patientName",
      render: (v: string) => (
        <span style={{ fontWeight: 700, color: primaryBlue }}>{v}</span>
      ),
    },
    {
      title: t("apptPage.colPhone"),
      dataIndex: "phone",
      key: "phone",
      render: (v: string) => <span style={{ color: textGray }}>{v}</span>,
    },
    {
      title: t("apptPage.colExamItem"),
      dataIndex: "examType",
      key: "examType",
      render: (v: string) => <span style={{ color: textGray }}>{v}</span>,
    },
    {
      title: t("apptPage.colCancelTime"),
      dataIndex: "cancelTime",
      key: "cancelTime",
      render: (v: string) => <span style={{ color: textGray }}>{v}</span>,
    },
    {
      title: t("apptPage.colReason"),
      dataIndex: "reason",
      key: "reason",
      render: (v: string) => <span style={{ color: textGray }}>{v}</span>,
    },
    {
      title: t("apptPage.colRebooked"),
      dataIndex: "rebooked",
      key: "rebooked",
      render: (v: string) => (
        <span
          style={{
            padding: "2px 8px",
            borderRadius: 10,
            fontSize: 12,
            fontWeight: 700,
            background:
              v === "是"
                ? "var(--color-success-bg)"
                : v === "否"
                  ? "var(--bg-primary)"
                  : "var(--color-warning-bg)",
            color:
              v === "是"
                ? "var(--a11y-success-fg)"
                : v === "否"
                  ? "var(--color-gray-600)"
                  : "var(--color-warning-700)",
          }}
        >
          {v}
        </span>
      ),
    },
  ];

  // 统计某日某设备的预约数
  const getDeviceDayStats = (date: Date, deviceId: string) => {
    const dateStr = formatDateObj(date);
    const key = `${dateStr}::${deviceId}`;
    const dayApts = appointmentsByDateDevice[key] || [];
    const total = dayApts.length;
    const rule = rules.find((r) => r.deviceId === deviceId);
    const capacity = rule?.maxDailyAppointments || 60;
    const occupancy = capacity > 0 ? Math.round((total / capacity) * 100) : 0;
    return { total, occupancy };
  };

  // 新建预约提交 (P0): 参数与后端 schema 对齐, 以服务端返回对象更新列表
  const buildCreatePayload = (): Omit<
    AppointmentDto,
    "id" | "state" | "createdAt" | "updatedAt"
  > | null => {
    const device = devices.find((d) => d.id === formData.deviceId);
    const startAt = new Date(
      `${formData.examDate}T${formData.examTime || "08:00"}:00`,
    );
    if (Number.isNaN(startAt.getTime())) return null;
    const endAt = new Date(startAt.getTime() + 30 * 60 * 1000);
    const priority: AppointmentDto["priority"] =
      formData.priority === "urgent"
        ? "URGENT"
        : formData.priority === "critical"
          ? "STAT"
          : "ROUTINE";
    return {
      patientName: formData.patientName,
      // [v3.0.6.22-2C] 患者必须来自真实搜索/预设, 不再拼接占位 ID
      patientId: formData.patientId || patientPreset?.patientId || "",
      modality: formData.examType,
      bodyPart: formData.bodyPart || undefined,
      startAt: startAt.toISOString(),
      endAt: endAt.toISOString(),
      deviceId: formData.deviceId,
      deviceName: formData.deviceName || device?.name || "",
      room: device?.room || undefined,
      priority,
      note: formData.notes || undefined,
      referringDoctor: formData.referringDoctorName || undefined,
      createdById: "current-user",
      // [W5] 资源/安全/医保/绿色通道
      roomId: formData.roomId || undefined,
      roomName: formData.roomName || undefined,
      technicianId: formData.technicianId || undefined,
      technicianName: formData.technicianName || undefined,
      durationMin: Number(formData.durationMin) || 30,
      bufferMin: Number(formData.bufferMin) || 0,
      prepInstruction: formData.prepInstruction || undefined,
      consentRequired: !!formData.consentRequired,
      insuranceType: formData.insuranceType || undefined,
      insurancePreAuthNo: formData.insurancePreAuthNo || undefined,
      greenChannel: !!formData.greenChannel,
      weightKg:
        formData.weightKg === "" ? undefined : Number(formData.weightKg),
      heightCm:
        formData.heightCm === "" ? undefined : Number(formData.heightCm),
      allergyHistory: formData.allergyHistory || undefined,
      pregnant: !!formData.pregnant,
      renalFunction: formData.renalFunction || undefined,
      contrastAgent: !!formData.contrastAgent,
      clinicalIndication: formData.clinicalIndication || undefined,
    };
  };

  // 服务端返回对象 → 本地 Appointment (列表/日历展示)
  const toLocalAppointment = (dto: AppointmentDto): Appointment =>
    mapAppointmentDto(dto, {
      gender: formData.gender,
      age: parseInt(formData.age) || 0,
      idCard: formData.idCard,
      phone: formData.phone,
    });

  const resetAppointmentForm = () => {
    setFormData({
      patientId: "",
      patientName: "",
      gender: "男",
      age: "",
      idCard: "",
      phone: "",
      examType: "CT",
      examItemId: "",
      examItemName: "",
      bodyPart: "",
      examDate: formatDateObj(new Date()),
      examTime: "08:00",
      deviceId: "",
      deviceName: "",
      roomId: "",
      roomName: "",
      referringDoctorId: "",
      referringDoctorName: "",
      clinicalDiagnosis: "",
      notes: "",
      priority: "normal",
      technicianId: "",
      technicianName: "",
      durationMin: 30,
      bufferMin: 0,
      prepInstruction: "",
      consentRequired: false,
      insuranceType: "城镇职工医保",
      insurancePreAuthNo: "",
      greenChannel: false,
      allergyHistory: "",
      pregnant: false,
      renalFunction: "",
      contrastAgent: false,
      clinicalIndication: "",
      weightKg: "",
      heightCm: "",
    });
  };

  const submitAppointment = async (force: boolean) => {
    setCreatingAppt(true);
    try {
      const errs: Record<string, string> = {};
      if (!formData.patientName.trim())
        errs.patientName = t("apptPage.errPatientName");
      if (!formData.patientId)
        errs.patientId = t("stage2Frontend.appt.patientRequired");
      if (
        formData.idCard &&
        formData.idCard.length > 0 &&
        formData.idCard.length !== 18
      ) {
        errs.idCard = t("apptPage.errIdCard");
      }
      if (formData.phone && !/^1[3-9]\d{9}$/.test(formData.phone)) {
        errs.phone = t("apptPage.errPhone");
      }
      if (!formData.examItemId) errs.examItemId = t("apptPage.errExamItem");
      if (!formData.deviceId) errs.deviceId = t("apptPage.errDevice");
      setFormErrors(errs);
      if (Object.keys(errs).length > 0) {
        setValidationError(t("apptPage.errRequired"));
        return;
      }
      setValidationError("");
      if (!force) {
        const conflict = findConflicts(
          formData.examDate,
          formData.examTime,
          formData.deviceId,
          formData.roomId,
          appointments,
        );
        if (conflict.hasConflict) {
          setConflictModal({ show: true, result: conflict });
          setPreventSubmitOnConflict(true);
          return;
        }
      }
      const payload = buildCreatePayload();
      if (!payload) {
        setValidationError(t("apptPage.errInvalidTime"));
        return;
      }
      const res = await appointmentApi.create(payload);
      if (!res.success) {
        setValidationError(res.error?.message || t("apptPage.createFailed"));
        return;
      }
      // 以服务端返回为准: 联动 Exam 已创建, 失效工作列表缓存
      setAppointments((prev) => [...prev, toLocalAppointment(res.data)]);
      await invalidateApiCacheByPrefix("/worklist");
      setShowForm(false);
      setFormErrors({});
      resetAppointmentForm();
    } finally {
      setCreatingAppt(false);
    }
  };

  const handleCreateAppointment = () => void submitAppointment(false);

  // 取消预约
  const handleCancelAppointment = async () => {
    if (!selectedAppointment || !cancelReason) {
      setCancelReasonError(t("apptPage.errCancelReason"));
      return;
    }
    // orderMachine: approved/scheduled/confirmed → cancelled via CANCEL (with reason)
    const newState = replayOrderEvent(selectedAppointment.status, {
      type: "CANCEL",
      reason: cancelReason,
      by: "system",
    });
    if (!validateOrderStatus(newState)) {
      setCancelReasonError(t("apptPage.errCancelNotAllowed"));
      return;
    }
    const res = await appointmentApi.cancel(
      selectedAppointment.id,
      cancelReason,
    );
    if (!res.success) {
      setCancelReasonError(res.error?.message ?? t("apptPage.actionFailed"));
      return;
    }
    setAppointments((prev) =>
      prev.map((a) =>
        a.id === selectedAppointment.id
          ? {
              ...a,
              status: "cancelled",
              state: "CANCELLED",
              cancelReason,
              updatedAt: new Date().toLocaleString("zh-CN"),
            }
          : a,
      ),
    );
    message.success(t("apptPage.status.cancelled"));
    setShowCancelModal(false);
    setCancelReason("");
    setSelectedAppointment(null);
    setReloadTick((n) => n + 1);
  };

  // 打开详情
  const openDetail = (apt: Appointment) => {
    setSelectedAppointment(apt);
    setShowDetailModal(true);
  };

  // ====== [W14-UX] 右键上下文操作 + 批量操作 ======
  const cancelAppointmentDirect = (apt: Appointment) => {
    const state = appointmentStateOf(apt);
    if (!APPOINTMENT_TRANSITIONS[state].includes("CANCELLED")) {
      message.warning(t("apptPage.actionInvalid"));
      return;
    }
    setSelectedAppointment(apt);
    setShowCancelModal(true);
  };

  const applyStateTransition = async (
    apt: Appointment,
    target: AppointmentState,
  ) => {
    if (target === "CANCELLED") {
      cancelAppointmentDirect(apt);
      return;
    }
    if (!APPOINTMENT_TRANSITIONS[appointmentStateOf(apt)].includes(target)) {
      message.warning(t("apptPage.actionInvalid"));
      return;
    }
    const res =
      target === "NO_SHOW"
        ? await appointmentApi.markNoShow(apt.id)
        : await appointmentApi.update(apt.id, { state: target });
    if (!res.success) {
      message.error(res.error?.message ?? t("apptPage.actionFailed"));
      return;
    }
    const serverState =
      target === "NO_SHOW"
        ? "NO_SHOW"
        : ((res.data as AppointmentDto | null)?.state ?? target);
    const next = withAppointmentState(apt, serverState);
    setAppointments((prev) => prev.map((a) => (a.id === apt.id ? next : a)));
    setSelectedAppointment((prev) =>
      prev && prev.id === apt.id ? next : prev,
    );
    message.success(
      t("apptPage.actionDone", {
        state: t(STATE_ACTION_LABEL_KEY[target]),
      }),
    );
    setReloadTick((n) => n + 1);
  };

  const checkInAppointment = async (apt: Appointment) => {
    await applyStateTransition(apt, "CHECKED_IN");
  };

  const refreshRescheduleRecords = async () => {
    const rs = await appointmentApi.getRescheduleRecords();
    if (rs.success && Array.isArray(rs.data))
      setRescheduleRecords(rs.data as unknown as RescheduleRecord[]);
  };

  const performReschedule = async (
    apt: Appointment,
    date: string,
    time: string,
  ): Promise<boolean> => {
    if (!date || !time) return false;
    const start = new Date(`${date}T${time}:00`);
    if (Number.isNaN(start.getTime())) {
      message.error(t("apptPage.rescheduleFailed"));
      return false;
    }
    const end = new Date(start.getTime() + 30 * 60 * 1000);
    const startAt = start.toISOString();
    const endAt = end.toISOString();
    const check = await appointmentApi.checkConflicts({
      id: apt.id,
      patientId: apt.patientId || undefined,
      deviceId: apt.deviceId || undefined,
      roomId: apt.roomId || undefined,
      modality: apt.modality,
      startAt,
      endAt,
    });
    if (!check.success) {
      message.error(check.error?.message ?? t("apptPage.rescheduleFailed"));
      return false;
    }
    const conflicts = check.data?.conflicts ?? [];
    const blocked =
      !!check.data?.blocked || conflicts.some((c) => c.severity === "ERROR");
    if (blocked) {
      const detail = conflicts
        .filter((c) => c.severity === "ERROR")
        .map((c) => c.message)
        .join("; ");
      message.error(detail || t("apptPage.rescheduleConflict"));
      return false;
    }
    const res = await appointmentApi.update(apt.id, { startAt, endAt });
    if (!res.success) {
      message.error(res.error?.message ?? t("apptPage.rescheduleFailed"));
      return false;
    }
    setAppointments((prev) =>
      prev.map((a) =>
        a.id === apt.id
          ? {
              ...a,
              examDate: date,
              examTime: time,
              updatedAt: new Date().toLocaleString("zh-CN"),
            }
          : a,
      ),
    );
    return true;
  };

  const rescheduleAppointment = (apt: Appointment) => {
    setSelectedAppointment(apt);
    setRescheduleDate(apt.examDate || formatDateObj(new Date()));
    setRescheduleTime(apt.examTime || "08:00");
    setRescheduleError("");
    setShowRescheduleModal(true);
  };

  const handleRescheduleConfirm = async () => {
    if (!selectedAppointment || !rescheduleDate || !rescheduleTime) {
      setRescheduleError(t("apptPage.rescheduleFailed"));
      return;
    }
    setRescheduleSubmitting(true);
    setRescheduleError("");
    const ok = await performReschedule(
      selectedAppointment,
      rescheduleDate,
      rescheduleTime,
    );
    setRescheduleSubmitting(false);
    if (!ok) {
      setRescheduleError(t("apptPage.rescheduleFailed"));
      return;
    }
    setSelectedAppointment((prev) =>
      prev
        ? {
            ...prev,
            examDate: rescheduleDate,
            examTime: rescheduleTime,
            updatedAt: new Date().toLocaleString("zh-CN"),
          }
        : prev,
    );
    setShowRescheduleModal(false);
    message.success(t("apptPage.rescheduleSuccess"));
    await refreshRescheduleRecords();
    setReloadTick((n) => n + 1);
  };

  const handleRestoreNoShow = async (apt: Appointment) => {
    const res = await appointmentApi.restoreNoShow(apt.id);
    if (!res.success) {
      message.error(res.error?.message ?? t("apptPage.restoreFailed"));
      return;
    }
    message.success(t("apptPage.restoreSuccess"));
    setShowDetailModal(false);
    setSelectedAppointment(null);
    setReloadTick((n) => n + 1);
  };

  // [v3.0.6.22-2C] 恢复已取消预约 (POST /appointments/:id/restore)
  const handleRestoreCancelled = async (apt: Appointment) => {
    const res = await appointmentApi.restore(apt.id);
    if (!res.success) {
      message.error(res.error?.message ?? t("apptPage.restoreFailed"));
      return;
    }
    message.success(t("apptPage.restoreSuccess"));
    setShowDetailModal(false);
    setSelectedAppointment(null);
    setReloadTick((n) => n + 1);
  };

  const printAppointment = (apt?: AppointmentPrintTarget) => {
    const target = apt ?? selectedAppointment;
    if (!target) return;
    const rows: Array<readonly [string, unknown]> = [
      [t("apptPage.apptNo"), target.id],
      [t("exportPrint.status"), getStatusConfig(target.status).label],
      [t("exportPrint.priority"), t(`apptPage.priority.${target.priority}`)],
      [t("exportPrint.patientName"), target.patientName],
      [t("exportPrint.genderAge"), `${target.gender} / ${target.age}`],
      [t("apptPage.labelExamItem"), target.examItemName],
      [t("apptPage.labelModality"), target.modality],
      [t("apptPage.labelBodyPart"), target.bodyPart],
      [t("apptPage.labelApptDate"), target.examDate],
      [t("apptPage.labelApptTime"), target.examTime],
      [t("apptPage.labelDevice"), target.deviceName],
      [t("apptPage.labelRoom"), target.roomName],
      [t("apptPage.labelReferringDoctor"), target.referringDoctorName],
      [t("apptPage.clinicalDiagnosis"), target.clinicalDiagnosis],
      [t("apptPage.notes"), target.notes],
    ];
    const html = `<div class="print-sub">${escapeHtml(t("app.hospital"))}</div>
<div class="print-title">${escapeHtml(t("exportPrint.appointmentTitle"))}</div>
${printKeyValueHtml(rows)}
<div class="print-footer"><span>${escapeHtml(t("exportPrint.printedAt"))}: ${escapeHtml(new Date().toLocaleString())}</span><span>${escapeHtml(target.patientName)} · ${escapeHtml(target.id)}</span></div>`;
    const ok = printHtml(t("exportPrint.appointmentTitle"), html);
    if (!ok) message.error(t("printExport.printFailed"));
  };

  const handleAppointmentBatch = async (action: string, ids: string[]) => {
    const targets = appointments.filter((a) => ids.includes(a.id));
    let okCount = 0;
    let firstError = "";
    if (action === "checkin") {
      const updated = new Map<string, Appointment>();
      for (const apt of targets) {
        const res = await appointmentApi.update(apt.id, {
          state: "CHECKED_IN",
        });
        if (res.success) {
          okCount += 1;
          const state =
            (res.data as AppointmentDto | null)?.state ?? "CHECKED_IN";
          updated.set(apt.id, withAppointmentState(apt, state));
        } else if (!firstError) {
          firstError = res.error?.message ?? t("apptPage.actionFailed");
        }
      }
      if (updated.size > 0)
        setAppointments((prev) => prev.map((a) => updated.get(a.id) ?? a));
    } else if (action === "cancel") {
      const cancelled = new Set<string>();
      for (const apt of targets) {
        if (
          !APPOINTMENT_TRANSITIONS[appointmentStateOf(apt)].includes(
            "CANCELLED",
          )
        )
          continue;
        const res = await appointmentApi.cancel(apt.id);
        if (res.success) {
          okCount += 1;
          cancelled.add(apt.id);
        } else if (!firstError) {
          firstError = res.error?.message ?? t("apptPage.actionFailed");
        }
      }
      if (cancelled.size > 0)
        setAppointments((prev) =>
          prev.map((a) =>
            cancelled.has(a.id)
              ? { ...a, status: "cancelled", state: "CANCELLED" }
              : a,
          ),
        );
    } else if (action === "reschedule") {
      for (const apt of targets) {
        const d = new Date(apt.examDate);
        if (!Number.isNaN(d.getTime())) d.setDate(d.getDate() + 1);
        const nextDate = Number.isNaN(d.getTime())
          ? apt.examDate
          : formatDateObj(d);
        const ok = await performReschedule(
          apt,
          nextDate,
          apt.examTime || "08:00",
        );
        if (ok) okCount += 1;
        else if (!firstError) firstError = t("apptPage.rescheduleFailed");
      }
      if (okCount > 0) await refreshRescheduleRecords();
    }
    if (okCount > 0)
      message.success(
        t("w14Ux.batch.done", {
          count: okCount,
          action:
            action === "checkin"
              ? t("w14Ux.batch.checkIn")
              : action === "cancel"
                ? t("w14Ux.batch.cancel")
                : t("w14Ux.batch.reschedule"),
        }),
      );
    if (firstError) message.error(firstError);
    if (okCount > 0) setReloadTick((n) => n + 1);
    setSelectedAptIds(new Set());
  };

  // 颜色定义
  const primaryBlue = "var(--color-primary-800)";
  const lightBlue = "var(--color-info-bg)";
  const borderGray = "var(--border-color)";
  const textGray = "var(--color-gray-600)";
  const whiteBg = "var(--bg-card)";
  const selectedState = selectedAppointment
    ? appointmentStateOf(selectedAppointment)
    : null;
  const selectedTransitions = selectedState
    ? APPOINTMENT_TRANSITIONS[selectedState]
    : [];

  // ====== 渲染 ======
  return (
    <PageContainer
      background="none"
      maxWidth="fluid"
      padding={0}
      minHeight="auto"
      testId="appointment-page"
      style={{
        background: "var(--bg-card)",
        fontFamily:
          '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
      }}
    >
      {loading && <LoadingBanner message={t("apptPage.loadingData")} />}
      {loadError && !loading && (
        <ErrorBanner
          message={loadError}
          onRetry={() => setReloadTick((n) => n + 1)}
          retryLabel={t("w9.states.retry")}
        />
      )}
      {tabError && (
        <ErrorBanner
          message={tabError}
          onRetry={() => setReloadTick((n) => n + 1)}
          retryLabel={t("w9.states.retry")}
        />
      )}
      {kpiLoadError && (
        <ErrorBanner
          message={kpiLoadError}
          onRetry={() => setReloadTick((n) => n + 1)}
          retryLabel={t("w9.states.retry")}
        />
      )}

      {/* [W2-4] 一键预约横幅: 从患者详情跳转时展示 */}
      {patientPreset && (
        <div
          style={{
            background: "var(--color-info-bg)",
            borderBottom: "1px solid #bfdbfe",
            padding: "10px 24px",
            display: "flex",
            alignItems: "center",
            gap: 10,
            fontSize: 12,
            color: "var(--color-primary-800)",
          }}
        >
          <CalendarPlus size={16} />
          <span>
            {t("apptPage.presetPrefix")}
            <b>{patientPreset.patientName || patientPreset.patientId}</b>（
            {patientPreset.patientId}）{t("apptPage.presetSuffix")}
          </span>
          <button
            onClick={() => setPatientPreset(null)}
            style={{
              marginLeft: "auto",
              border: "none",
              background: "transparent",
              color: "var(--color-primary-800)",
              cursor: "pointer",
              fontSize: 12,
              fontWeight: 600,
            }}
          >
            {t("apptPage.close")}
          </button>
        </div>
      )}

      {/* ====== 顶部标题栏 ====== */}
      <div
        style={{
          background: whiteBg,
          borderBottom: `1px solid ${borderGray}`,
          padding: "16px 24px",
          boxShadow: "0 1px 3px rgba(0,0,0,0.05)",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
            maxWidth: 1600,
            margin: "0 auto",
          }}
        >
          <PageHeader
            variant="flex"
            icon={
              <CalendarClock
                size={22}
                style={{ color: "var(--color-warning-700)" }}
              />
            }
            title={t("apptPage.title")}
            subtitle={t("apptPage.subtitle")}
            style={{ marginBottom: 0 }}
          />
          <div
            style={{
              display: "flex",
              gap: "var(--space-2, 8px)",
              alignItems: "center",
            }}
          >
            <button
              onClick={() => {
                setShowBatchImport(true);
              }}
              style={{
                padding: "7px 14px",
                background: whiteBg,
                color: primaryBlue,
                border: `1px solid ${borderGray}`,
                borderRadius: 8,
                fontSize: 12,
                fontWeight: 600,
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                gap: 5,
              }}
            >
              <Upload size={13} /> {t("apptPage.batchImport")}
            </button>
            <button
              onClick={() => {
                setShowRules(!showRules);
                setShowForm(false);
              }}
              style={{
                padding: "7px 14px",
                background: showRules ? primaryBlue : whiteBg,
                color: showRules ? "#fff" : primaryBlue,
                border: `1px solid ${primaryBlue}`,
                borderRadius: 8,
                fontSize: 12,
                fontWeight: 600,
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                gap: 5,
              }}
            >
              <Settings size={13} /> {t("apptPage.rules")}
            </button>
            {/* [v3.0.6.11-103 Wave 10] 重复页合并: 预约管理视图 (嵌入 AppointmentManagementPage) */}
            <button
              onClick={() => {
                setViewMode(
                  viewMode === "management" ? "calendar" : "management",
                );
                setShowForm(false);
                setShowRules(false);
              }}
              style={{
                padding: "7px 14px",
                background: viewMode === "management" ? primaryBlue : whiteBg,
                color: viewMode === "management" ? "#fff" : primaryBlue,
                border: `1px solid ${primaryBlue}`,
                borderRadius: 8,
                fontSize: 12,
                fontWeight: 600,
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                gap: 5,
              }}
            >
              <BarChart3 size={13} /> {t("apptPage.management")}
            </button>
            {/* [W5] 资源甘特视图开关 */}
            <button
              data-testid="toggle-gantt"
              onClick={() => {
                setShowGantt(!showGantt);
                setShowForm(false);
                setShowRules(false);
              }}
              style={{
                padding: "7px 14px",
                background: showGantt ? primaryBlue : whiteBg,
                color: showGantt ? "#fff" : primaryBlue,
                border: `1px solid ${primaryBlue}`,
                borderRadius: 8,
                fontSize: 12,
                fontWeight: 600,
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                gap: 5,
              }}
            >
              <BarChart3 size={13} /> {t("w5Appt.ganttTitle")}
            </button>
            {/* [W5] 运营面板开关 */}
            <button
              data-testid="toggle-ops"
              onClick={() => {
                setShowOps(!showOps);
                setShowForm(false);
                setShowRules(false);
              }}
              style={{
                padding: "7px 14px",
                background: showOps ? primaryBlue : whiteBg,
                color: showOps ? "#fff" : primaryBlue,
                border: `1px solid ${primaryBlue}`,
                borderRadius: 8,
                fontSize: 12,
                fontWeight: 600,
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                gap: 5,
              }}
            >
              <Bell size={13} /> {t("w5Appt.opsTitle")}
            </button>
            {/* [W-D8] 诊室 / 候补 / 提醒 / 绿色通道 资源面板 */}
            <button
              data-testid="toggle-resource-ops"
              onClick={() => {
                setShowResourceOps(!showResourceOps);
                setShowForm(false);
                setShowRules(false);
              }}
              style={{
                padding: "7px 14px",
                background: showResourceOps ? primaryBlue : whiteBg,
                color: showResourceOps ? "#fff" : primaryBlue,
                border: `1px solid ${showResourceOps ? primaryBlue : borderGray}`,
                borderRadius: 8,
                fontSize: 12,
                fontWeight: 600,
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                gap: 5,
              }}
            >
              <Building2 size={13} />{" "}
              {t("coreWorkflowC.apptRes.panelShortTitle")}
            </button>
            <ActionButton
              action={showForm ? "cancel" : "create"}
              onClick={() => {
                setShowForm(!showForm);
                setShowRules(false);
              }}
              style={{
                background: "var(--color-warning-700)",
                borderColor: "var(--color-warning-700)",
                boxShadow: "0 2px 4px rgba(217,119,6,0.3)",
              }}
            >
              {showForm
                ? t("apptPage.cancelNew")
                : t("apptPage.newAppointment")}
            </ActionButton>
          </div>
        </div>
      </div>

      {/* ====== 主体内容 ====== */}
      <div style={{ maxWidth: 1600, margin: "0 auto", padding: "16px 24px" }}>
        {/* [v3.0.6.11-103 Wave 10] 重复页合并: 预约管理视图 = 嵌入 AppointmentManagementPage */}
        {viewMode === "management" ? (
          <AppointmentManagementPage />
        ) : (
          <>
            {/* 统计卡片 */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(6, 1fr)",
                gap: "var(--space-3, 12px)",
                marginBottom: "var(--space-4, 16px)",
              }}
            >
              <StatCard
                title={t("apptPage.todayAppointments")}
                value={todayStats.total}
                icon={<CalendarClock size={20} />}
                color="primary"
              />
              <StatCard
                title={t("apptPage.pendingConfirm")}
                value={todayStats.pending}
                icon={<Clock size={20} />}
                color="warning"
              />
              <StatCard
                title={t("apptPage.confirmed")}
                value={todayStats.confirmed}
                icon={<CheckCircle size={20} />}
                color="success"
              />
              <StatCard
                title={t("apptPage.noShow")}
                value={todayStats.noShow}
                icon={<XCircle size={20} />}
                color="error"
              />
              <StatCard
                title={t("apptPage.avgWait")}
                value={todayStats.avgWaitTime}
                icon={<Clock size={20} />}
                color="info"
              />
              <StatCard
                title={t("apptPage.utilization")}
                value={todayStats.utilizationRate}
                suffix="%"
                icon={<BarChart3 size={20} />}
                color="info"
              />
            </div>

            {/* [W5] 资源排班甘特 (设备/机房/技师) */}
            {showGantt && (
              <div style={{ marginBottom: "var(--space-4, 16px)" }}>
                <ResourceGantt
                  appointments={
                    appointments as unknown as Array<Record<string, unknown>>
                  }
                  onCreate={({ rowId, dimension, startMin, date }) => {
                    const hh = String(Math.floor(startMin / 60)).padStart(
                      2,
                      "0",
                    );
                    const mm = String(startMin % 60).padStart(2, "0");
                    setFormData((prev) => ({
                      ...prev,
                      examDate: date,
                      examTime: `${hh}:${mm}`,
                      ...(dimension === "ROOM" ? { roomId: rowId } : {}),
                      ...(dimension === "DEVICE" ? { deviceId: rowId } : {}),
                      ...(dimension === "TECH" ? { technicianId: rowId } : {}),
                    }));
                    setShowForm(true);
                    setShowGantt(false);
                  }}
                />
              </div>
            )}

            {/* [W5] 预约运营面板 (等候队列/提醒计划/失约清单) */}
            {showOps && (
              <div style={{ marginBottom: "var(--space-4, 16px)" }}>
                <AppointmentOpsPanels />
              </div>
            )}

            {/* [W-D8] 诊室 / 候补 / 提醒 / 绿色通道 资源面板 */}
            {showResourceOps && (
              <div style={{ marginBottom: "var(--space-4, 16px)" }}>
                <AppointmentResourcePanel />
              </div>
            )}

            <div
              style={{
                display: "flex",
                gap: "var(--space-4, 16px)",
                alignItems: "flex-start",
              }}
            >
              {/* ====== 左侧面板 (60%) ====== */}
              <div style={{ flex: "0 0 60%" }}>
                <AppointmentCalendar
                  viewMode={viewMode}
                  setViewMode={setViewMode}
                  calendarSubView={calendarSubView}
                  setCalendarSubView={setCalendarSubView}
                  weekDates={weekDates}
                  setCurrentWeekStart={setCurrentWeekStart}
                  currentWeekStart={currentWeekStart}
                  selectedDevice={selectedDevice}
                  setSelectedDevice={setSelectedDevice}
                  searchKeyword={searchKeyword}
                  setSearchKeyword={setSearchKeyword}
                  appointments={appointments}
                  devices={devices.map((d) => ({
                    id: d.id,
                    name: d.name,
                    modality: d.modality,
                    aeTitle: (d as DeviceDto & { aeTitle?: string }).aeTitle,
                  }))}
                  getStatusConfig={getStatusConfig}
                  formatDate={formatDate}
                  formatDateCht={formatDateCht}
                  timeSlots={timeSlots}
                  openDetail={(apt) => openDetail(apt as Appointment)}
                  showWaitlist={showWaitlist}
                  setShowWaitlist={setShowWaitlist}
                  filteredAppointments={filteredAppointments}
                  filteredListAppointments={filteredListAppointments}
                  selectedIds={selectedAptIds}
                  onToggleSelect={(id) =>
                    setSelectedAptIds((prev) => {
                      const next = new Set(prev);
                      if (next.has(id)) next.delete(id);
                      else next.add(id);
                      return next;
                    })
                  }
                  onToggleSelectAll={(checked) =>
                    setSelectedAptIds(
                      checked
                        ? new Set(filteredListAppointments.map((a) => a.id))
                        : new Set(),
                    )
                  }
                  onBatchAction={(action, ids) =>
                    void handleAppointmentBatch(action, ids)
                  }
                  contextActions={{
                    onView: (apt) => openDetail(apt as Appointment),
                    onCheckIn: (apt) =>
                      void checkInAppointment(apt as unknown as Appointment),
                    onCancel: cancelAppointmentDirect,
                    onReschedule: rescheduleAppointment,
                    onPrint: printAppointment,
                  }}
                  statsData={[
                    {
                      label: t("apptPage.todayAppointments"),
                      value: appointments.filter(
                        (a) => a.examDate === formatDateObj(new Date()),
                      ).length,
                      color: primaryBlue,
                      bg: lightBlue,
                    },
                    {
                      label: t("apptPage.status.checkedIn"),
                      value: appointments.filter(
                        (a) =>
                          a.examDate === formatDateObj(new Date()) &&
                          a.status === "checked-in",
                      ).length,
                      color: "var(--a11y-success-fg)",
                      bg: "#22c55e22",
                    },
                    {
                      label: t("apptPage.pendingConfirm"),
                      value: appointments.filter((a) => a.status === "pending")
                        .length,
                      color: "var(--a11y-warning-fg)",
                      bg: "#f59e0b22",
                    },
                    {
                      label: t("apptPage.noShow"),
                      value: appointments.filter((a) => a.status === "no-show")
                        .length,
                      color: "var(--a11y-error-fg)",
                      bg: "#ef444422",
                    },
                    {
                      label: t("apptPage.todayBooked"),
                      value: appointments.filter(
                        (a) =>
                          a.examDate === formatDateObj(new Date()) &&
                          a.status !== "cancelled",
                      ).length,
                      color: "#7c3aed",
                      bg: "#8b5cf622",
                    },
                  ]}
                />
                {viewMode === "reminders" && (
                  <div
                    style={{
                      background: whiteBg,
                      borderRadius: 10,
                      boxShadow: "0 1px 3px rgba(0,0,0,0.06)",
                      border: `1px solid ${borderGray}`,
                      overflow: "hidden",
                      marginTop: "var(--space-3, 12px)",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        gap: "var(--space-1, 4px)",
                        padding: "10px 12px",
                        borderBottom: `1px solid ${borderGray}`,
                        background: "var(--bg-card)",
                        flexWrap: "wrap",
                      }}
                    >
                      {(
                        [
                          ["reminders", t("apptPage.reminderRecords")],
                          ["reschedules", t("apptPage.rescheduleRecords")],
                          ["cancellations", t("apptPage.cancellationRecords")],
                        ] as const
                      ).map(([key, label]) => (
                        <button
                          key={key}
                          onClick={() => setReminderTab(key)}
                          style={{
                            padding: "6px 14px",
                            borderRadius: 6,
                            border: "none",
                            cursor: "pointer",
                            fontSize: 12,
                            fontWeight: 700,
                            background:
                              reminderTab === key ? primaryBlue : lightBlue,
                            color: reminderTab === key ? "#fff" : primaryBlue,
                          }}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                    {reminderTab === "reminders" && (
                      <div style={{ overflowX: "auto" }}>
                        <DataTable<ReminderRecord>
                          columns={reminderColumns}
                          dataSource={filteredReminderRecords}
                          rowKey="id"
                          emptyText={t("apptPage.noReminders")}
                        />
                      </div>
                    )}
                    {reminderTab === "reschedules" && (
                      <div style={{ overflowX: "auto" }}>
                        <DataTable<RescheduleRecord>
                          columns={rescheduleColumns}
                          dataSource={rescheduleRecords}
                          rowKey="id"
                          emptyText={t("apptPage.noReschedules")}
                        />
                      </div>
                    )}
                    {reminderTab === "cancellations" && (
                      <div style={{ overflowX: "auto" }}>
                        <DataTable<CancellationRecord>
                          columns={cancellationColumns}
                          dataSource={cancellationRecords}
                          rowKey="id"
                          emptyText={t("apptPage.noCancellations")}
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>
              {/* ====== 右侧面板 (40%) ====== */}{" "}
              <div
                style={{
                  flex: "0 0 40%",
                  display: "flex",
                  flexDirection: "column",
                  gap: "var(--space-3, 12px)",
                }}
              >
                <AppointmentForm
                  showForm={showForm}
                  setShowForm={setShowForm}
                  formData={formData}
                  setFormData={setFormData}
                  validationError={validationError}
                  formErrors={formErrors}
                  setFormErrors={setFormErrors}
                  setValidationError={setValidationError}
                  handleSubmit={handleCreateAppointment}
                  submitting={creatingAppt}
                  timeSlots={timeSlots}
                />
                {/* ====== 预约规则设置 ====== */}
                {showRules && (
                  <div
                    style={{
                      background: whiteBg,
                      borderRadius: 10,
                      boxShadow: "0 2px 8px rgba(0,0,0,0.08)",
                      border: `1px solid ${borderGray}`,
                      overflow: "hidden",
                    }}
                  >
                    <div
                      style={{
                        padding: "12px 16px",
                        background: primaryBlue,
                        color: "#fff",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 6,
                          fontSize: 14,
                          fontWeight: 700,
                        }}
                      >
                        <Settings size={15} /> {t("apptPage.rulesTitle")}
                      </div>
                      <button
                        aria-label={t("coreWorkflowC.common.close")}
                        onClick={() => setShowRules(false)}
                        style={{
                          background: "transparent",
                          border: "none",
                          color: "#fff",
                          cursor: "pointer",
                          display: "flex",
                          alignItems: "center",
                        }}
                      >
                        <X size={16} />
                      </button>
                    </div>
                    <div
                      style={{
                        padding: "var(--space-3, 12px)",
                        display: "flex",
                        flexDirection: "column",
                        gap: 10,
                        maxHeight: 600,
                        overflowY: "auto",
                      }}
                    >
                      {/* 全局说明 */}
                      <div
                        style={{
                          background: "var(--color-warning-bg)",
                          borderRadius: 6,
                          padding: "8px 10px",
                          fontSize: 12,
                          color: "#92400e",
                          border: "1px solid var(--color-warning-border)",
                        }}
                      >
                        <AlertTriangle
                          size={12}
                          style={{
                            display: "inline",
                            marginRight: "var(--space-1, 4px)",
                          }}
                        />
                        {t("apptPage.rulesNote")}
                      </div>
                      {/* 搜索 */}
                      <div
                        style={{ display: "flex", gap: "var(--space-2, 8px)" }}
                      >
                        <input
                          placeholder={t("apptPage.searchDevice")}
                          value={ruleSearch}
                          onChange={(e) => setRuleSearch(e.target.value)}
                          style={{
                            flex: 1,
                            padding: "5px 8px",
                            border: `1px solid ${borderGray}`,
                            borderRadius: 6,
                            fontSize: 12,
                            color: primaryBlue,
                          }}
                        />
                      </div>
                      {rules
                        .filter((rule) => {
                          const kw = ruleSearch.trim().toLowerCase();
                          if (!kw) return true;
                          const device = devices.find(
                            (d) => d.id === rule.deviceId,
                          );
                          return (
                            (rule.deviceName ?? "")
                              .toLowerCase()
                              .includes(kw) ||
                            (rule.deviceId ?? "").toLowerCase().includes(kw) ||
                            (device?.modality ?? "").toLowerCase().includes(kw)
                          );
                        })
                        .map((rule) => {
                          const device = devices.find(
                            (d) => d.id === rule.deviceId,
                          );
                          return (
                            <div
                              key={rule.id ?? rule.deviceId}
                              style={{
                                background: "var(--bg-card)",
                                borderRadius: 8,
                                padding: 10,
                                border: `1px solid ${borderGray}`,
                              }}
                            >
                              <div
                                style={{
                                  display: "flex",
                                  justifyContent: "space-between",
                                  alignItems: "center",
                                  marginBottom: "var(--space-2, 8px)",
                                }}
                              >
                                <div
                                  style={{
                                    display: "flex",
                                    alignItems: "center",
                                    gap: 6,
                                  }}
                                >
                                  <Monitor
                                    size={12}
                                    style={{ color: primaryBlue }}
                                  />
                                  <span
                                    style={{
                                      fontSize: 12,
                                      fontWeight: 700,
                                      color: primaryBlue,
                                    }}
                                  >
                                    {rule.deviceName?.split("（")[0]}
                                  </span>
                                  <AppText
                                    size="xs"
                                    color="secondary"
                                    as="span"
                                  >
                                    {device?.modality || ""}
                                  </AppText>
                                </div>
                                <label
                                  style={{
                                    display: "flex",
                                    alignItems: "center",
                                    gap: "var(--space-1, 4px)",
                                    cursor: "pointer",
                                  }}
                                >
                                  <input
                                    type="checkbox"
                                    checked={rule.enabled}
                                    onChange={(e) => {
                                      setRules((prev) =>
                                        prev.map((r) =>
                                          r.deviceId === rule.deviceId
                                            ? {
                                                ...r,
                                                enabled: e.target.checked,
                                              }
                                            : r,
                                        ),
                                      );
                                    }}
                                    style={{ cursor: "pointer" }}
                                  />
                                  <AppText
                                    size="xs"
                                    as="span"
                                    style={{
                                      color: rule.enabled
                                        ? "var(--a11y-success-fg)"
                                        : "#94a3b8",
                                    }}
                                  >
                                    {rule.enabled
                                      ? t("apptPage.enabled")
                                      : t("apptPage.disabled")}
                                  </AppText>
                                </label>
                              </div>
                              <div
                                style={{
                                  display: "grid",
                                  gridTemplateColumns: "1fr 1fr",
                                  gap: 6,
                                }}
                              >
                                <div>
                                  <label
                                    style={{
                                      fontSize: 12,
                                      color: textGray,
                                      display: "block",
                                      marginBottom: 2,
                                    }}
                                  >
                                    {t("apptPage.maxDaily")}
                                  </label>
                                  <input
                                    type="number"
                                    value={rule.maxDailyAppointments}
                                    disabled={!rule.enabled}
                                    onChange={(e) =>
                                      setRules((prev) =>
                                        prev.map((r) =>
                                          r.deviceId === rule.deviceId
                                            ? {
                                                ...r,
                                                maxDailyAppointments:
                                                  parseInt(e.target.value) || 0,
                                              }
                                            : r,
                                        ),
                                      )
                                    }
                                    style={{
                                      width: "100%",
                                      padding: "4px 6px",
                                      border: `1px solid ${borderGray}`,
                                      borderRadius: 4,
                                      fontSize: 12,
                                      color: primaryBlue,
                                      background: rule.enabled
                                        ? whiteBg
                                        : "var(--bg-primary)",
                                      boxSizing: "border-box",
                                    }}
                                  />
                                </div>
                                <div>
                                  <label
                                    style={{
                                      fontSize: 12,
                                      color: textGray,
                                      display: "block",
                                      marginBottom: 2,
                                    }}
                                  >
                                    {t("apptPage.maxPerSlot")}
                                  </label>
                                  <input
                                    type="number"
                                    value={rule.maxPerTimeSlot}
                                    disabled={!rule.enabled}
                                    onChange={(e) =>
                                      setRules((prev) =>
                                        prev.map((r) =>
                                          r.deviceId === rule.deviceId
                                            ? {
                                                ...r,
                                                maxPerTimeSlot:
                                                  parseInt(e.target.value) || 0,
                                              }
                                            : r,
                                        ),
                                      )
                                    }
                                    style={{
                                      width: "100%",
                                      padding: "4px 6px",
                                      border: `1px solid ${borderGray}`,
                                      borderRadius: 4,
                                      fontSize: 12,
                                      color: primaryBlue,
                                      background: rule.enabled
                                        ? whiteBg
                                        : "var(--bg-primary)",
                                      boxSizing: "border-box",
                                    }}
                                  />
                                </div>
                                <div>
                                  <label
                                    style={{
                                      fontSize: 12,
                                      color: textGray,
                                      display: "block",
                                      marginBottom: 2,
                                    }}
                                  >
                                    {t("apptPage.minAdvance")}
                                  </label>
                                  <input
                                    type="number"
                                    value={rule.minAdvanceDays}
                                    disabled={!rule.enabled}
                                    onChange={(e) =>
                                      setRules((prev) =>
                                        prev.map((r) =>
                                          r.deviceId === rule.deviceId
                                            ? {
                                                ...r,
                                                minAdvanceDays:
                                                  parseInt(e.target.value) || 0,
                                              }
                                            : r,
                                        ),
                                      )
                                    }
                                    style={{
                                      width: "100%",
                                      padding: "4px 6px",
                                      border: `1px solid ${borderGray}`,
                                      borderRadius: 4,
                                      fontSize: 12,
                                      color: primaryBlue,
                                      background: rule.enabled
                                        ? whiteBg
                                        : "var(--bg-primary)",
                                      boxSizing: "border-box",
                                    }}
                                  />
                                </div>
                                <div>
                                  <label
                                    style={{
                                      fontSize: 12,
                                      color: textGray,
                                      display: "block",
                                      marginBottom: 2,
                                    }}
                                  >
                                    {t("apptPage.maxAdvance")}
                                  </label>
                                  <input
                                    type="number"
                                    value={rule.maxAdvanceDays}
                                    disabled={!rule.enabled}
                                    onChange={(e) =>
                                      setRules((prev) =>
                                        prev.map((r) =>
                                          r.deviceId === rule.deviceId
                                            ? {
                                                ...r,
                                                maxAdvanceDays:
                                                  parseInt(e.target.value) || 0,
                                              }
                                            : r,
                                        ),
                                      )
                                    }
                                    style={{
                                      width: "100%",
                                      padding: "4px 6px",
                                      border: `1px solid ${borderGray}`,
                                      borderRadius: 4,
                                      fontSize: 12,
                                      color: primaryBlue,
                                      background: rule.enabled
                                        ? whiteBg
                                        : "var(--bg-primary)",
                                      boxSizing: "border-box",
                                    }}
                                  />
                                </div>
                                <div style={{ gridColumn: "1 / -1" }}>
                                  <label
                                    style={{
                                      fontSize: 12,
                                      color: textGray,
                                      display: "block",
                                      marginBottom: 2,
                                    }}
                                  >
                                    {t("apptPage.noShowPenalty")}
                                  </label>
                                  <input
                                    type="number"
                                    value={rule.noShowPenalty}
                                    disabled={!rule.enabled}
                                    onChange={(e) =>
                                      setRules((prev) =>
                                        prev.map((r) =>
                                          r.deviceId === rule.deviceId
                                            ? {
                                                ...r,
                                                noShowPenalty:
                                                  parseInt(e.target.value) || 0,
                                              }
                                            : r,
                                        ),
                                      )
                                    }
                                    style={{
                                      width: "100%",
                                      padding: "4px 6px",
                                      border: `1px solid ${borderGray}`,
                                      borderRadius: 4,
                                      fontSize: 12,
                                      color: primaryBlue,
                                      background: rule.enabled
                                        ? whiteBg
                                        : "var(--bg-primary)",
                                      boxSizing: "border-box",
                                    }}
                                  />
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      <button
                        onClick={() => {
                          void (async () => {
                            try {
                              const results = await Promise.all(
                                rules.map((rule) =>
                                  rule.id
                                    ? appointmentApi.updateRule(rule.id, rule)
                                    : appointmentApi.createRule(rule),
                                ),
                              );
                              const failed = results.find((r) => !r.success);
                              if (failed) {
                                message.error(
                                  failed.error?.message ??
                                    t("stage2Frontend.appt.rulesSaveFailed"),
                                );
                                return;
                              }
                              message.success(t("apptPage.rulesSaved"));
                              setShowRules(false);
                              setReloadTick((n) => n + 1);
                            } catch (e) {
                              message.error(
                                (e as Error)?.message ||
                                  t("stage2Frontend.appt.rulesSaveFailed"),
                              );
                            }
                          })();
                        }}
                        style={{
                          padding: "8px",
                          background: primaryBlue,
                          color: "#fff",
                          border: "none",
                          borderRadius: 8,
                          fontSize: 12,
                          fontWeight: 700,
                          cursor: "pointer",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          gap: 6,
                        }}
                      >
                        <Save size={13} /> {t("apptPage.saveRules")}
                      </button>
                    </div>
                  </div>
                )}

                {/* ====== 批量导入 ====== */}
                {showBatchImport && (
                  <div
                    style={{
                      background: whiteBg,
                      borderRadius: 10,
                      boxShadow: "0 2px 8px rgba(0,0,0,0.08)",
                      border: `1px solid ${borderGray}`,
                      overflow: "hidden",
                    }}
                  >
                    <div
                      style={{
                        padding: "12px 16px",
                        background: primaryBlue,
                        color: "#fff",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 6,
                          fontSize: 14,
                          fontWeight: 700,
                        }}
                      >
                        <Upload size={15} /> {t("apptPage.batchImportTitle")}
                      </div>
                      <button
                        aria-label={t("coreWorkflowC.common.close")}
                        onClick={() => setShowBatchImport(false)}
                        style={{
                          background: "transparent",
                          border: "none",
                          color: "#fff",
                          cursor: "pointer",
                          display: "flex",
                          alignItems: "center",
                        }}
                      >
                        <X size={16} />
                      </button>
                    </div>
                    <div
                      style={{
                        padding: "var(--space-5, 20px)",
                        textAlign: "center",
                      }}
                    >
                      <div
                        role="presentation"
                        style={{
                          border: `2px dashed ${borderGray}`,
                          borderRadius: 10,
                          padding: "30px 20px",
                          marginBottom: "var(--space-4, 16px)",
                          cursor: "pointer",
                          transition: "border-color 0.2s",
                        }}
                        onMouseEnter={(e) =>
                          ((
                            e.currentTarget as HTMLDivElement
                          ).style.borderColor = "var(--a11y-primary-fg)")
                        }
                        onMouseLeave={(e) =>
                          ((
                            e.currentTarget as HTMLDivElement
                          ).style.borderColor = borderGray)
                        }
                      >
                        <Upload
                          size={32}
                          style={{
                            color: textGray,
                            margin: "0 auto 10px",
                            display: "block",
                          }}
                        />
                        <div
                          style={{
                            fontSize: 12,
                            fontWeight: 700,
                            color: primaryBlue,
                            marginBottom: "var(--space-1, 4px)",
                          }}
                        >
                          {t("apptPage.clickUpload")}
                        </div>
                        <AppText size="xs" color="secondary" as="div">
                          {t("apptPage.uploadHint")}
                        </AppText>
                        <button
                          style={{
                            marginTop: "var(--space-3, 12px)",
                            padding: "6px 16px",
                            background: lightBlue,
                            color: primaryBlue,
                            border: "none",
                            borderRadius: 6,
                            fontSize: 12,
                            fontWeight: 600,
                            cursor: "pointer",
                          }}
                          onClick={() => {
                            const input = document.createElement("input");
                            input.type = "file";
                            input.accept = ".csv,.json,.xlsx,.xls";
                            // [v3.0.6.11-99 Wave8A P1] 真实导入: CSV/JSON 解析 → appointmentApi.create 逐条 (xlsx 二进制不支持, 提示)
                            input.onchange = async (e) => {
                              const file = (e.target as HTMLInputElement)
                                .files?.[0];
                              if (!file) return;
                              if (/\.(xlsx|xls)$/i.test(file.name)) {
                                message.warning(t("apptPage.importXlsxWarn"));
                                return;
                              }
                              let rows: Record<string, unknown>[] = [];
                              try {
                                const text = await file.text();
                                if (file.name.toLowerCase().endsWith(".json")) {
                                  const parsed: unknown = JSON.parse(text);
                                  const parsedRows =
                                    parsed !== null &&
                                    typeof parsed === "object" &&
                                    "rows" in parsed
                                      ? parsed.rows
                                      : undefined;
                                  rows = Array.isArray(parsed)
                                    ? parsed
                                    : Array.isArray(parsedRows)
                                      ? parsedRows
                                      : [];
                                } else {
                                  rows = parseCsv(text);
                                }
                              } catch {
                                message.error(t("apptPage.parseFailed"));
                                return;
                              }
                              if (rows.length === 0) {
                                message.warning(t("apptPage.noImportRows"));
                                return;
                              }
                              let ok = 0;
                              let fail = 0;
                              const errors: string[] = [];
                              for (const row of rows) {
                                const payload = rowToAppointment(row, devices);
                                if (!payload) {
                                  fail++;
                                  errors.push(t("apptPage.missingFields"));
                                  continue;
                                }
                                try {
                                  const res =
                                    await appointmentApi.create(payload);
                                  if (res.success) ok++;
                                  else {
                                    fail++;
                                    errors.push(
                                      res.error?.message ??
                                        t("apptPage.createFailed2"),
                                    );
                                  }
                                } catch {
                                  fail++;
                                  errors.push(t("apptPage.apiError"));
                                }
                              }
                              message.success(
                                t("apptPage.importDone", { ok, fail }),
                              );
                              if (fail > 0) {
                                message.warning(
                                  errors.slice(0, 3).join("；") +
                                    (errors.length > 3
                                      ? t("coreWorkflowC.apptRes.moreErrors", {
                                          count: errors.length,
                                        })
                                      : ""),
                                );
                              }
                              if (ok > 0) {
                                try {
                                  const reloadRes = await appointmentApi.list();
                                  const items =
                                    (
                                      reloadRes.data as {
                                        items?: unknown[];
                                      } | null
                                    )?.items ?? [];
                                  if (reloadRes.success && Array.isArray(items))
                                    setAppointments(
                                      items as unknown as Appointment[],
                                    );
                                } catch {
                                  /* 列表刷新失败不阻断 */
                                }
                                setShowBatchImport(false);
                              }
                            };
                            input.click();
                          }}
                        >
                          {t("apptPage.selectFile")}
                        </button>
                      </div>
                      <div
                        style={{
                          background: "var(--bg-card)",
                          borderRadius: 6,
                          padding: "10px 12px",
                          textAlign: "left",
                          border: `1px solid ${borderGray}`,
                        }}
                      >
                        <div
                          style={{
                            fontSize: 12,
                            fontWeight: 700,
                            color: primaryBlue,
                            marginBottom: 6,
                          }}
                        >
                          {t("apptPage.importGuide")}
                        </div>
                        <AppText
                          size="xs"
                          color="secondary"
                          as="div"
                          style={{ lineHeight: 1.8 }}
                        >
                          {t("apptPage.importStep1")}
                          <br />
                          {t("apptPage.importStep2")}
                          <br />
                          {t("apptPage.importStep3")}
                          <br />
                          {t("apptPage.importStep4")}
                          <br />
                          {t("apptPage.importStep5")}
                        </AppText>
                      </div>
                      <div
                        style={{
                          marginTop: "var(--space-3, 12px)",
                          display: "flex",
                          gap: "var(--space-2, 8px)",
                          justifyContent: "center",
                        }}
                      >
                        <button
                          style={{
                            padding: "6px 14px",
                            background: whiteBg,
                            color: primaryBlue,
                            border: `1px solid ${borderGray}`,
                            borderRadius: 6,
                            fontSize: 12,
                            fontWeight: 600,
                            cursor: "pointer",
                            display: "flex",
                            alignItems: "center",
                            gap: "var(--space-1, 4px)",
                          }}
                          onClick={async (evt) => {
                            const btn = (evt?.target ||
                              evt?.currentTarget) as HTMLButtonElement;
                            btn.disabled = true;
                            const orig = btn.innerHTML;
                            btn.innerHTML = t("apptPage.generating");
                            await new Promise((r) => setTimeout(r, 1500));
                            const template =
                              "姓名,性别,年龄,检查项目,设备,日期,时段,电话\n张三,男,45,CT增强,CT-1,2026-05-10,上午,13800001234";
                            const blob = new Blob(["\ufeff" + template], {
                              type: "text/csv;charset=utf-8",
                            });
                            const url = URL.createObjectURL(blob);
                            const a = document.createElement("a");
                            a.href = url;
                            a.download = t("apptPage.templateFilename");
                            a.click();
                            URL.revokeObjectURL(url);
                            btn.innerHTML = t("apptPage.downloaded");
                            setTimeout(() => {
                              btn.innerHTML = orig;
                              btn.disabled = false;
                            }, 2000);
                          }}
                        >
                          <Download size={12} />{" "}
                          {t("apptPage.downloadTemplate")}
                        </button>
                        <button
                          onClick={() => setShowBatchImport(false)}
                          style={{
                            padding: "6px 14px",
                            background: "var(--color-warning-700)",
                            color: "#fff",
                            border: "none",
                            borderRadius: 6,
                            fontSize: 12,
                            fontWeight: 600,
                            cursor: "pointer",
                            display: "flex",
                            alignItems: "center",
                            gap: "var(--space-1, 4px)",
                          }}
                        >
                          <Check size={12} /> {t("apptPage.startImport")}
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* ====== 等候名单面板 ====== */}
                {showWaitlist && (
                  <div
                    style={{
                      background: whiteBg,
                      borderRadius: 10,
                      boxShadow: "0 2px 8px rgba(0,0,0,0.08)",
                      border: `1px solid ${borderGray}`,
                      overflow: "hidden",
                    }}
                  >
                    <div
                      style={{
                        padding: "12px 16px",
                        background: "#7c3aed",
                        color: "#fff",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                      }}
                    >
                      <div
                        style={{
                          fontSize: 14,
                          fontWeight: 700,
                          display: "flex",
                          alignItems: "center",
                          gap: 6,
                        }}
                      >
                        <User size={15} /> {t("apptPage.waitlist")} (
                        {waitlist.length})
                      </div>
                      <button
                        aria-label={t("coreWorkflowC.common.close")}
                        onClick={() => setShowWaitlist(false)}
                        style={{
                          background: "transparent",
                          border: "none",
                          color: "#fff",
                          cursor: "pointer",
                        }}
                      >
                        <X size={16} />
                      </button>
                    </div>
                    <div
                      style={{
                        padding: "var(--space-3, 12px)",
                        maxHeight: 400,
                        overflowY: "auto",
                      }}
                    >
                      {waitlist.map((w) => (
                        <div
                          key={w.id}
                          style={{
                            padding: "8px 10px",
                            borderRadius: 8,
                            border: `1px solid ${borderGray}`,
                            marginBottom: 6,
                            background: "var(--bg-card)",
                          }}
                        >
                          <div
                            style={{
                              display: "flex",
                              justifyContent: "space-between",
                              alignItems: "center",
                              marginBottom: "var(--space-1, 4px)",
                            }}
                          >
                            <span
                              style={{
                                fontSize: 12,
                                fontWeight: 700,
                                color: primaryBlue,
                              }}
                            >
                              {w.patientName}
                            </span>
                            <span
                              style={{
                                padding: "1px 6px",
                                borderRadius: 8,
                                fontSize: 12,
                                fontWeight: 700,
                                background:
                                  w.priority === "critical"
                                    ? "var(--color-error-bg)"
                                    : w.priority === "urgent"
                                      ? "var(--color-warning-bg)"
                                      : "var(--bg-primary)",
                                color:
                                  w.priority === "critical"
                                    ? "var(--color-error-600)"
                                    : w.priority === "urgent"
                                      ? "var(--color-warning-700)"
                                      : "var(--color-gray-600)",
                              }}
                            >
                              {w.priority === "critical"
                                ? t("apptPage.priority.critical")
                                : w.priority === "urgent"
                                  ? t("apptPage.priority.urgent")
                                  : t("apptPage.priority.normal")}
                            </span>
                          </div>
                          <AppText size="xs" color="secondary" as="div">
                            {w.examItemName} · {w.modality}
                          </AppText>
                          <AppText
                            size="xs"
                            color="secondary"
                            as="div"
                            style={{ marginBottom: "var(--space-1, 4px)" }}
                          >
                            {t("apptPage.expect")} {w.preferredDate}{" "}
                            {w.preferredTime}
                          </AppText>
                          <div
                            style={{
                              display: "flex",
                              gap: "var(--space-1, 4px)",
                            }}
                          >
                            <button
                              onClick={() => void handleWaitlistNotify(w)}
                              style={{
                                padding: "3px 10px",
                                borderRadius: 4,
                                border: "none",
                                background:
                                  waitlistNotifyLoading === w.id
                                    ? "var(--color-warning-bg)"
                                    : "var(--color-info-bg)",
                                color:
                                  waitlistNotifyLoading === w.id
                                    ? "var(--color-warning-700)"
                                    : "var(--color-primary-600)",
                                fontSize: 12,
                                fontWeight: 600,
                                cursor: "pointer",
                                display: "flex",
                                alignItems: "center",
                                gap: 3,
                              }}
                            >
                              {waitlistNotifyLoading === w.id ? (
                                ""
                              ) : (
                                <Bell size={10} />
                              )}{" "}
                              {t("apptPage.notify")}
                            </button>
                            <button
                              onClick={() => void handleWaitlistAutoAssign(w)}
                              style={{
                                padding: "3px 10px",
                                borderRadius: 4,
                                border: "1px solid var(--border-color)",
                                background: "var(--bg-card)",
                                color: "var(--a11y-success-fg)",
                                fontSize: 12,
                                fontWeight: 600,
                                cursor: "pointer",
                              }}
                            >
                              {t("apptPage.autoAssign")}
                            </button>
                          </div>
                        </div>
                      ))}
                      <div
                        style={{
                          fontSize: 12,
                          color: "var(--text-secondary)",
                          textAlign: "center",
                          marginTop: 6,
                        }}
                      >
                        {t("apptPage.waitlistHint")}
                      </div>
                    </div>
                  </div>
                )}

                {/* ====== 今日概览卡片（非表单/规则时显示） ====== */}
                {!showForm &&
                  !showRules &&
                  !showBatchImport &&
                  !showWaitlist && (
                    <div
                      style={{
                        background: whiteBg,
                        borderRadius: 10,
                        boxShadow: "0 2px 8px rgba(0,0,0,0.08)",
                        border: `1px solid ${borderGray}`,
                        overflow: "hidden",
                      }}
                    >
                      <div
                        style={{
                          padding: "12px 16px",
                          background: primaryBlue,
                          color: "#fff",
                        }}
                      >
                        <div
                          style={{
                            fontSize: 14,
                            fontWeight: 700,
                            display: "flex",
                            alignItems: "center",
                            gap: 6,
                          }}
                        >
                          <CalendarClock size={15} /> {t("apptPage.overview")}
                        </div>
                      </div>
                      <div style={{ padding: "var(--space-3, 12px)" }}>
                        {/* 设备占用 */}
                        <div
                          style={{
                            fontSize: 12,
                            fontWeight: 700,
                            color: primaryBlue,
                            marginBottom: "var(--space-2, 8px)",
                          }}
                        >
                          {t("apptPage.deviceToday")}
                        </div>
                        {filteredDevices.map((device) => {
                          const stats = getDeviceDayStats(
                            new Date(),
                            device.id,
                          );
                          const rule = rules.find(
                            (r) => r.deviceId === device.id,
                          );
                          return (
                            <div
                              key={device.id}
                              style={{ marginBottom: "var(--space-2, 8px)" }}
                            >
                              <div
                                style={{
                                  display: "flex",
                                  justifyContent: "space-between",
                                  alignItems: "center",
                                  marginBottom: 3,
                                }}
                              >
                                <span
                                  style={{
                                    fontSize: 12,
                                    fontWeight: 600,
                                    color: "var(--text-primary)",
                                  }}
                                >
                                  {(device.name ?? "").split("（")[0]}
                                </span>
                                <span style={{ fontSize: 12, color: textGray }}>
                                  {stats.total} /{" "}
                                  {rule?.maxDailyAppointments || 60}{" "}
                                  {t("apptPage.personTimes")}
                                </span>
                              </div>
                              <div
                                style={{
                                  height: 6,
                                  background: "var(--border-color)",
                                  borderRadius: 3,
                                  overflow: "hidden",
                                }}
                              >
                                <div
                                  style={{
                                    height: "100%",
                                    width: `${stats.occupancy}%`,
                                    background:
                                      stats.occupancy > 85
                                        ? "var(--color-error-600)"
                                        : stats.occupancy > 60
                                          ? "var(--color-warning-700)"
                                          : "var(--a11y-primary-fg)",
                                    borderRadius: 3,
                                    transition: "width 0.3s",
                                  }}
                                />
                              </div>
                            </div>
                          );
                        })}
                        {/* 快捷操作 */}
                        <div style={{ marginTop: "var(--space-4, 16px)" }}>
                          <AppText
                            size="xs"
                            weight={700}
                            as="div"
                            style={{
                              color: primaryBlue,
                              marginBottom: "var(--space-2, 8px)",
                            }}
                          >
                            {t("apptPage.quickActions")}
                          </AppText>
                          <div
                            style={{
                              display: "grid",
                              gridTemplateColumns: "1fr 1fr",
                              gap: 6,
                            }}
                          >
                            {[
                              {
                                label: t("apptPage.newAppointment"),
                                icon: Plus,
                                action: () => setShowForm(true),
                                color: "var(--a11y-warning-fg)",
                                bg: "#f59e0b22",
                              },
                              {
                                label: t("apptPage.batchImport"),
                                icon: Upload,
                                action: () => setShowBatchImport(true),
                                color: "var(--a11y-primary-fg)",
                                bg: "#3b82f622",
                              },
                              {
                                label: t("apptPage.rules"),
                                icon: Settings,
                                action: () => {
                                  setShowRules(true);
                                  setShowForm(false);
                                },
                                color: "var(--color-primary-800)",
                                bg: lightBlue,
                              },
                              {
                                label: t("apptPage.exportData"),
                                icon: Download,
                                action: () => {
                                  const header =
                                    "ID,Patient,Gender,Age,ExamItem,Modality,Device,Date,Time,Status";
                                  const rows = appointments.map((a) =>
                                    [
                                      a.id,
                                      a.patientName,
                                      a.gender,
                                      a.age,
                                      a.examItemName,
                                      a.modality,
                                      a.deviceName,
                                      a.examDate,
                                      a.examTime,
                                      a.state ?? a.status,
                                    ]
                                      .map(
                                        (v) =>
                                          `"${String(v ?? "").replace(/"/g, '""')}"`,
                                      )
                                      .join(","),
                                  );
                                  const blob = new Blob(
                                    ["\ufeff" + [header, ...rows].join("\n")],
                                    { type: "text/csv;charset=utf-8" },
                                  );
                                  const url = URL.createObjectURL(blob);
                                  const a = document.createElement("a");
                                  a.href = url;
                                  a.download = "appointments.csv";
                                  a.click();
                                  URL.revokeObjectURL(url);
                                  message.success(t("apptPage.exportSuccess"));
                                },
                                color: "var(--a11y-success-fg)",
                                bg: "#22c55e22",
                              },
                            ].map((item, i) => (
                              <button
                                key={i}
                                onClick={item.action}
                                style={{
                                  padding: "8px 6px",
                                  background: item.bg,
                                  color: item.color,
                                  border: "none",
                                  borderRadius: 6,
                                  fontSize: 12,
                                  fontWeight: 700,
                                  cursor: "pointer",
                                  display: "flex",
                                  flexDirection: "column",
                                  alignItems: "center",
                                  gap: 3,
                                }}
                              >
                                <item.icon size={15} />
                                {item.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
              </div>
            </div>
          </>
        )}
      </div>

      {/* ====== 预约详情弹窗 ====== */}
      {showDetailModal && selectedAppointment && (
        <div
          role="presentation"
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: "rgba(0,0,0,0.45)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 1000,
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowDetailModal(false);
          }}
        >
          <Card
            bordered={false}
            style={{
              background: whiteBg,
              borderRadius: 12,
              width: 520,
              maxHeight: "85vh",
              overflowY: "auto",
              boxShadow: "0 8px 32px rgba(0,0,0,0.2)",
              border: `1px solid ${borderGray}`,
            }}
            onClick={(e) => e.stopPropagation()}
            styles={{ body: { padding: 0 } }}
          >
            <div
              style={{
                padding: "14px 18px",
                background: primaryBlue,
                color: "#fff",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                borderRadius: "12px 12px 0 0",
              }}
            >
              <div
                style={{
                  fontSize: 14,
                  fontWeight: 800,
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                }}
              >
                <Eye size={15} /> {t("apptPage.detailTitle")}
              </div>
              <button
                aria-label={t("coreWorkflowC.common.close")}
                onClick={() => setShowDetailModal(false)}
                style={{
                  background: "transparent",
                  border: "none",
                  color: "#fff",
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                }}
              >
                <X size={16} />
              </button>
            </div>
            <div style={{ padding: 18 }}>
              {/* 基本信息 */}
              <div
                style={{
                  background: "var(--bg-card)",
                  borderRadius: 8,
                  padding: "10px 12px",
                  marginBottom: 14,
                  border: `1px solid ${borderGray}`,
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginBottom: "var(--space-2, 8px)",
                  }}
                >
                  <div
                    style={{
                      fontSize: 14,
                      fontWeight: 800,
                      color: primaryBlue,
                    }}
                  >
                    {selectedAppointment.patientName}
                  </div>
                  <div style={{ display: "flex", gap: 6 }}>
                    <span
                      style={{
                        padding: "2px 8px",
                        borderRadius: 10,
                        fontSize: 12,
                        fontWeight: 700,
                        background: getStatusConfig(selectedAppointment.status)
                          .bg,
                        color: getStatusConfig(selectedAppointment.status)
                          .color,
                      }}
                    >
                      {getStatusConfig(selectedAppointment.status).label}
                    </span>
                    <span
                      style={{
                        padding: "2px 8px",
                        borderRadius: 10,
                        fontSize: 12,
                        fontWeight: 700,
                        background: getPriorityConfig(
                          selectedAppointment.priority,
                        ).bg,
                        color: getPriorityConfig(selectedAppointment.priority)
                          .color,
                      }}
                    >
                      {getPriorityConfig(selectedAppointment.priority).label}
                    </span>
                  </div>
                </div>
                <div
                  style={{
                    fontSize: 12,
                    color: textGray,
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr 1fr",
                    gap: "var(--space-1, 4px)",
                  }}
                >
                  <span>
                    {selectedAppointment.gender} / {selectedAppointment.age}
                    {t("apptPage.ageSuffix")}
                  </span>
                  <span>ID: {selectedAppointment.patientId}</span>
                  <span>
                    {t("apptPage.apptNo")}
                    {selectedAppointment.id}
                  </span>
                </div>
              </div>

              {/* 检查信息 */}
              <div style={{ marginBottom: 14 }}>
                <div
                  style={{
                    fontSize: 12,
                    fontWeight: 700,
                    color: primaryBlue,
                    marginBottom: 6,
                    display: "flex",
                    alignItems: "center",
                    gap: "var(--space-1, 4px)",
                  }}
                >
                  <Scan size={13} /> {t("apptPage.examInfo")}
                </div>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr",
                    gap: 6,
                    fontSize: 12,
                  }}
                >
                  {[
                    [
                      t("apptPage.labelExamItem"),
                      selectedAppointment.examItemName,
                    ],
                    [t("apptPage.labelModality"), selectedAppointment.modality],
                    [t("apptPage.labelBodyPart"), selectedAppointment.bodyPart],
                    [
                      t("apptPage.labelDevice"),
                      selectedAppointment.deviceName?.split("（")[0],
                    ],
                    [t("apptPage.labelApptDate"), selectedAppointment.examDate],
                    [t("apptPage.labelApptTime"), selectedAppointment.examTime],
                    [t("apptPage.labelRoom"), selectedAppointment.roomName],
                    [
                      t("apptPage.labelReferringDoctor"),
                      selectedAppointment.referringDoctorName || "-",
                    ],
                  ].map(([label, value]) => (
                    <div
                      key={label}
                      style={{
                        background: "var(--bg-card)",
                        borderRadius: 6,
                        padding: "5px 8px",
                        border: `1px solid ${borderGray}`,
                      }}
                    >
                      <AppText size="xs" color="secondary" as="div">
                        {label}
                      </AppText>
                      <div
                        style={{
                          fontWeight: 700,
                          color: primaryBlue,
                          marginTop: 1,
                        }}
                      >
                        {value}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* 临床诊断 */}
              {selectedAppointment.clinicalDiagnosis && (
                <div style={{ marginBottom: 14 }}>
                  <AppText
                    size="xs"
                    weight={700}
                    as="div"
                    style={{
                      color: primaryBlue,
                      marginBottom: 6,
                      display: "flex",
                      alignItems: "center",
                      gap: "var(--space-1, 4px)",
                    }}
                  >
                    <AlertCircle size={13} /> {t("apptPage.clinicalDiagnosis")}
                  </AppText>
                  <div
                    style={{
                      background: "var(--color-warning-bg)",
                      borderRadius: 6,
                      padding: "6px 10px",
                      fontSize: 12,
                      color: "#92400e",
                      border: "1px solid var(--color-warning-border)",
                    }}
                  >
                    {selectedAppointment.clinicalDiagnosis}
                  </div>
                </div>
              )}

              {/* 备注 */}
              {selectedAppointment.notes && (
                <div style={{ marginBottom: 14 }}>
                  <div
                    style={{
                      fontSize: 12,
                      fontWeight: 700,
                      color: primaryBlue,
                      marginBottom: 6,
                      display: "flex",
                      alignItems: "center",
                      gap: "var(--space-1, 4px)",
                    }}
                  >
                    <Bell size={13} /> {t("apptPage.notes")}
                  </div>
                  <div
                    style={{
                      background: "var(--color-info-bg)",
                      borderRadius: 6,
                      padding: "6px 10px",
                      fontSize: 12,
                      color: primaryBlue,
                      border: "1px solid #bfdbfe",
                    }}
                  >
                    {selectedAppointment.notes}
                  </div>
                </div>
              )}

              {/* 取消原因 */}
              {selectedAppointment.status === "cancelled" &&
                selectedAppointment.cancelReason && (
                  <div style={{ marginBottom: 14 }}>
                    <div
                      style={{
                        fontSize: 12,
                        fontWeight: 700,
                        color: "var(--color-error-600)",
                        marginBottom: 6,
                        display: "flex",
                        alignItems: "center",
                        gap: "var(--space-1, 4px)",
                      }}
                    >
                      <XCircle size={13} /> {t("apptPage.cancelReasonLabel")}
                    </div>
                    <div
                      style={{
                        background: "var(--color-error-bg)",
                        borderRadius: 6,
                        padding: "6px 10px",
                        fontSize: 12,
                        color: "#991b1b",
                        border: "1px solid #fca5a5",
                      }}
                    >
                      {CANCEL_REASONS.find(
                        (r) => r.value === selectedAppointment.cancelReason,
                      )?.label || selectedAppointment.cancelReason}
                    </div>
                  </div>
                )}

              {/* 时间线 */}
              <div style={{ marginBottom: 14 }}>
                <div
                  style={{
                    fontSize: 12,
                    fontWeight: 700,
                    color: primaryBlue,
                    marginBottom: 6,
                    display: "flex",
                    alignItems: "center",
                    gap: "var(--space-1, 4px)",
                  }}
                >
                  <Clock size={13} /> {t("apptPage.recordTime")}
                </div>
                <div style={{ fontSize: 12, color: textGray }}>
                  <div>
                    {t("apptPage.createdAt")}
                    {selectedAppointment.createdAt}
                  </div>
                  <div>
                    {t("apptPage.updatedAt")}
                    {selectedAppointment.updatedAt}
                  </div>
                </div>
              </div>

              {/* 操作 */}
              {(selectedTransitions.length > 0 ||
                selectedState === "NO_SHOW" ||
                selectedState === "CANCELLED") && (
                <div
                  style={{
                    borderTop: `1px solid ${borderGray}`,
                    paddingTop: 14,
                  }}
                >
                  <AppText
                    size="xs"
                    weight={700}
                    as="div"
                    style={{
                      color: primaryBlue,
                      marginBottom: "var(--space-2, 8px)",
                    }}
                  >
                    {t("apptPage.flowActions")}
                  </AppText>
                  <div
                    style={{
                      display: "flex",
                      flexWrap: "wrap",
                      gap: "var(--space-2, 8px)",
                    }}
                  >
                    {selectedTransitions.map((target) => (
                      <Button
                        key={target}
                        size="small"
                        type={target === "CANCELLED" ? "default" : "primary"}
                        danger={target === "CANCELLED"}
                        onClick={() => {
                          if (target === "CANCELLED") {
                            setShowDetailModal(false);
                            cancelAppointmentDirect(selectedAppointment);
                          } else {
                            void applyStateTransition(
                              selectedAppointment,
                              target,
                            );
                          }
                        }}
                      >
                        {t(STATE_ACTION_LABEL_KEY[target])}
                      </Button>
                    ))}
                    {selectedState === "NO_SHOW" && (
                      <Button
                        size="small"
                        type="primary"
                        onClick={() =>
                          void handleRestoreNoShow(selectedAppointment)
                        }
                      >
                        {t("apptPage.action.restore")}
                      </Button>
                    )}
                    {selectedState === "CANCELLED" && (
                      <Button
                        size="small"
                        type="primary"
                        onClick={() =>
                          void handleRestoreCancelled(selectedAppointment)
                        }
                      >
                        {t("apptPage.action.restore")}
                      </Button>
                    )}
                    <Button
                      size="small"
                      icon={<Edit2 size={13} />}
                      onClick={() => {
                        setFormData((prev) => ({
                          ...prev,
                          patientId: selectedAppointment.patientId,
                          patientName: selectedAppointment.patientName,
                          gender: selectedAppointment.gender,
                          age: String(selectedAppointment.age),
                          phone: selectedAppointment.phone,
                          idCard: selectedAppointment.idCard,
                          examType: selectedAppointment.modality,
                          examItemName: selectedAppointment.examItemName,
                          bodyPart: selectedAppointment.bodyPart,
                          examDate: selectedAppointment.examDate,
                          examTime: selectedAppointment.examTime,
                          deviceId: selectedAppointment.deviceId,
                          deviceName: selectedAppointment.deviceName,
                          clinicalDiagnosis:
                            selectedAppointment.clinicalDiagnosis,
                          notes: selectedAppointment.notes,
                          priority: selectedAppointment.priority,
                        }));
                        setShowDetailModal(false);
                        setShowForm(true);
                      }}
                    >
                      {t("apptPage.editAppointment")}
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </Card>
        </div>
      )}

      {/* ====== 取消预约弹窗 ====== */}
      {showCancelModal && selectedAppointment && (
        <div
          role="presentation"
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: "rgba(0,0,0,0.45)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 1001,
          }}
          onClick={(e) => {
            if (e.target !== e.currentTarget) return;
            setShowCancelModal(false);
            setCancelReason("");
          }}
        >
          <Card
            bordered={false}
            style={{
              background: whiteBg,
              borderRadius: 12,
              width: 420,
              boxShadow: "0 8px 32px rgba(0,0,0,0.2)",
              border: `1px solid ${borderGray}`,
            }}
            onClick={(e) => e.stopPropagation()}
            styles={{ body: { padding: 0 } }}
          >
            <div
              style={{
                padding: "14px 18px",
                background: "var(--color-error-600)",
                color: "#fff",
                borderRadius: "12px 12px 0 0",
                display: "flex",
                alignItems: "center",
                gap: 6,
                fontSize: 14,
                fontWeight: 800,
              }}
            >
              <XCircle size={16} /> {t("apptPage.cancelTitle")}
            </div>
            <div style={{ padding: 18 }}>
              <div style={{ marginBottom: 14 }}>
                <div
                  style={{
                    fontSize: 12,
                    color: textGray,
                    marginBottom: "var(--space-1, 4px)",
                  }}
                >
                  {t("apptPage.apptInfo")}
                </div>
                <div
                  style={{
                    background: "var(--bg-card)",
                    borderRadius: 6,
                    padding: "8px 10px",
                    border: `1px solid ${borderGray}`,
                  }}
                >
                  <div
                    style={{
                      fontSize: 12,
                      fontWeight: 700,
                      color: primaryBlue,
                    }}
                  >
                    {selectedAppointment.patientName}
                  </div>
                  <div style={{ fontSize: 12, color: textGray, marginTop: 2 }}>
                    {selectedAppointment.examItemName} ·{" "}
                    {selectedAppointment.examDate}{" "}
                    {selectedAppointment.examTime}
                  </div>
                </div>
              </div>
              <div style={{ marginBottom: 14 }}>
                <AppText
                  size="xs"
                  weight={700}
                  as="div"
                  style={{
                    color: primaryBlue,
                    marginBottom: "var(--space-2, 8px)",
                  }}
                >
                  {t("apptPage.cancelReasonRequired")}
                </AppText>
                {cancelReasonError && (
                  <AppText
                    size="xs"
                    color="error"
                    as="div"
                    style={{ marginBottom: "var(--space-2, 8px)" }}
                  >
                    {cancelReasonError}
                  </AppText>
                )}
                <div
                  style={{ display: "flex", flexDirection: "column", gap: 6 }}
                >
                  {CANCEL_REASONS.map((reason) => (
                    <label
                      key={reason.value}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "var(--space-2, 8px)",
                        padding: "6px 10px",
                        background:
                          cancelReason === reason.value
                            ? "var(--color-warning-bg)"
                            : "var(--bg-primary)",
                        borderRadius: 6,
                        border: `1px solid ${cancelReason === reason.value ? "var(--color-warning-border)" : borderGray}`,
                        cursor: "pointer",
                        fontSize: 12,
                        color: primaryBlue,
                      }}
                    >
                      <input
                        type="radio"
                        name="cancelReason"
                        value={reason.value}
                        checked={cancelReason === reason.value}
                        onChange={(e) => setCancelReason(e.target.value)}
                        style={{ cursor: "pointer" }}
                      />
                      {reason.label}
                    </label>
                  ))}
                </div>
              </div>
              <div style={{ display: "flex", gap: "var(--space-2, 8px)" }}>
                <button
                  onClick={() => {
                    setShowCancelModal(false);
                    setCancelReason("");
                  }}
                  style={{
                    flex: 1,
                    padding: "8px",
                    background: whiteBg,
                    color: primaryBlue,
                    border: `1px solid ${borderGray}`,
                    borderRadius: 8,
                    fontSize: 12,
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  {t("apptPage.back")}
                </button>
                <button
                  onClick={handleCancelAppointment}
                  disabled={!cancelReason}
                  style={{
                    flex: 1,
                    padding: "8px",
                    background: cancelReason
                      ? "var(--color-error-600)"
                      : "var(--bg-primary)",
                    color: cancelReason ? "#fff" : "#94a3b8",
                    border: "none",
                    borderRadius: 8,
                    fontSize: 12,
                    fontWeight: 700,
                    cursor: cancelReason ? "pointer" : "not-allowed",
                  }}
                >
                  {t("apptPage.confirmCancel")}
                </button>
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* ====== 改约弹窗 ====== */}
      {showRescheduleModal && selectedAppointment && (
        <div
          role="presentation"
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: "rgba(0,0,0,0.45)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 1001,
          }}
          onClick={(e) => {
            if (e.target !== e.currentTarget) return;
            if (!rescheduleSubmitting) {
              setShowRescheduleModal(false);
              setRescheduleError("");
            }
          }}
        >
          <Card
            bordered={false}
            style={{
              background: whiteBg,
              borderRadius: 12,
              width: 440,
              boxShadow: "0 8px 32px rgba(0,0,0,0.2)",
              border: `1px solid ${borderGray}`,
            }}
            onClick={(e) => e.stopPropagation()}
            styles={{ body: { padding: 0 } }}
          >
            <div
              style={{
                padding: "14px 18px",
                background: primaryBlue,
                color: "#fff",
                borderRadius: "12px 12px 0 0",
                display: "flex",
                alignItems: "center",
                gap: 6,
                fontSize: 14,
                fontWeight: 800,
              }}
            >
              <CalendarPlus size={16} /> {t("apptPage.rescheduleTitle")}
            </div>
            <div style={{ padding: 18 }}>
              <div
                style={{
                  background: "var(--bg-card)",
                  borderRadius: 6,
                  padding: "8px 10px",
                  border: `1px solid ${borderGray}`,
                  marginBottom: 14,
                }}
              >
                <div
                  style={{
                    fontSize: 12,
                    fontWeight: 700,
                    color: primaryBlue,
                  }}
                >
                  {selectedAppointment.patientName}
                </div>
                <div style={{ fontSize: 12, color: textGray, marginTop: 2 }}>
                  {selectedAppointment.examItemName} ·{" "}
                  {selectedAppointment.examDate} {selectedAppointment.examTime}
                </div>
              </div>
              {rescheduleError && (
                <AppText
                  size="xs"
                  color="error"
                  as="div"
                  style={{ marginBottom: "var(--space-2, 8px)" }}
                >
                  {rescheduleError}
                </AppText>
              )}
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: "var(--space-3, 12px)",
                  marginBottom: "var(--space-4, 16px)",
                }}
              >
                <div>
                  <AppText
                    size="xs"
                    color="secondary"
                    as="div"
                    style={{ marginBottom: "var(--space-1, 4px)" }}
                  >
                    {t("apptPage.rescheduleDate")}
                  </AppText>
                  <DatePicker
                    style={{ width: "100%" }}
                    format="YYYY-MM-DD"
                    value={rescheduleDate ? dayjs(rescheduleDate) : null}
                    onChange={(d) =>
                      setRescheduleDate(d ? d.format("YYYY-MM-DD") : "")
                    }
                  />
                </div>
                <div>
                  <AppText
                    size="xs"
                    color="secondary"
                    as="div"
                    style={{ marginBottom: "var(--space-1, 4px)" }}
                  >
                    {t("apptPage.rescheduleTime")}
                  </AppText>
                  <Select
                    aria-label={t("a11yB.appointment.rescheduleTime")}
                    style={{ width: "100%" }}
                    value={rescheduleTime}
                    onChange={(v) => setRescheduleTime(v)}
                    options={timeSlots.map((v) => ({ value: v, label: v }))}
                  />
                </div>
              </div>
              <div style={{ display: "flex", gap: "var(--space-2, 8px)" }}>
                <Button
                  style={{ flex: 1 }}
                  disabled={rescheduleSubmitting}
                  onClick={() => {
                    setShowRescheduleModal(false);
                    setRescheduleError("");
                  }}
                >
                  {t("apptPage.back")}
                </Button>
                <Button
                  type="primary"
                  style={{ flex: 1 }}
                  loading={rescheduleSubmitting}
                  disabled={
                    rescheduleSubmitting || !rescheduleDate || !rescheduleTime
                  }
                  onClick={() => void handleRescheduleConfirm()}
                >
                  {t("apptPage.rescheduleConfirm")}
                </Button>
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* ====== 冲突检测弹窗 ====== */}
      {conflictModal.show && conflictModal.result && (
        <div
          role="presentation"
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: "rgba(0,0,0,0.45)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 1002,
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget)
              setConflictModal({ show: false, result: null });
          }}
        >
          <Card
            bordered={false}
            style={{
              background: whiteBg,
              borderRadius: 12,
              width: 500,
              boxShadow: "0 8px 32px rgba(0,0,0,0.2)",
            }}
            onClick={(e) => e.stopPropagation()}
            styles={{ body: { padding: 0 } }}
          >
            <div
              style={{
                padding: "14px 18px",
                background: "var(--color-error-600)",
                color: "#fff",
                borderRadius: "12px 12px 0 0",
                display: "flex",
                alignItems: "center",
                gap: 6,
                fontSize: 14,
                fontWeight: 800,
              }}
            >
              <AlertTriangle size={16} /> {t("apptPage.conflictTitle")}
            </div>
            <div style={{ padding: 18 }}>
              <div style={{ marginBottom: 14 }}>
                <div
                  style={{
                    fontSize: 12,
                    color: textGray,
                    marginBottom: "var(--space-2, 8px)",
                  }}
                >
                  {conflictModal.result.message}
                </div>
                <div style={{ maxHeight: 200, overflowY: "auto" }}>
                  {conflictModal.result.conflictingAppointments.map((c) => (
                    <div
                      key={c.id}
                      style={{
                        padding: "8px 10px",
                        background: "var(--color-error-bg)",
                        borderRadius: 6,
                        marginBottom: 6,
                        border: "1px solid #fca5a5",
                      }}
                    >
                      <div
                        style={{
                          fontSize: 12,
                          fontWeight: 700,
                          color: "#991b1b",
                        }}
                      >
                        {c.patientName}
                      </div>
                      <AppText size="xs" as="div" style={{ color: "#7f1d1d" }}>
                        {c.examItemName} · {c.examDate} {c.examTime}
                      </AppText>
                      <AppText size="xs" as="div" style={{ color: "#7f1d1d" }}>
                        {t("apptPage.deviceLabel")}
                        {c.deviceName?.split("（")[0]} |{" "}
                        {t("apptPage.statusLabel")}{" "}
                        {STATUS_CONFIG[c.status]?.label}
                      </AppText>
                    </div>
                  ))}
                </div>
              </div>
              <AppText
                size="xs"
                color="warning"
                as="div"
                style={{
                  padding: "10px 12px",
                  background: "var(--color-warning-bg)",
                  borderRadius: 6,
                  border: "1px solid var(--color-warning-border)",
                  marginBottom: 14,
                }}
              >
                {t("apptPage.conflictHint")}
              </AppText>
              <div style={{ display: "flex", gap: "var(--space-2, 8px)" }}>
                <button
                  onClick={() => {
                    setConflictModal({ show: false, result: null });
                    if (preventSubmitOnConflict)
                      setPreventSubmitOnConflict(false);
                  }}
                  style={{
                    flex: 1,
                    padding: "8px",
                    background: whiteBg,
                    color: primaryBlue,
                    border: `1px solid ${borderGray}`,
                    borderRadius: 8,
                    fontSize: 12,
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  {t("apptPage.backToEdit")}
                </button>
                <button
                  disabled={creatingAppt}
                  onClick={() => {
                    setConflictModal({ show: false, result: null });
                    setPreventSubmitOnConflict(false);
                    void submitAppointment(true);
                  }}
                  style={{
                    flex: 1,
                    padding: "8px",
                    background: "var(--color-warning-700)",
                    color: "#fff",
                    border: "none",
                    borderRadius: 8,
                    fontSize: 12,
                    fontWeight: 700,
                    cursor: creatingAppt ? "wait" : "pointer",
                    opacity: creatingAppt ? 0.6 : 1,
                  }}
                >
                  {t("apptPage.forceBook")}
                </button>
              </div>
            </div>
          </Card>
        </div>
      )}
    </PageContainer>
  );
}

// ==================== [W-D8] 诊室 / 候补 / 提醒 / 绿色通道 资源面板 ====================
type ResourceOpsTab = "waitlist" | "reminder" | "green" | "audit";

const RES_BLUE = "var(--color-primary-800)";
const RES_BORDER = "var(--border-color)";

const MODALITY_OPTIONS = ["CT", "MR", "DR", "MG", "US", "DSA"].map((v) => ({
  value: v,
  label: v,
}));
const getWaitPriorityOptions = () => [
  { value: "normal", label: t("coreWorkflowC.apptRes.priorityNormal") },
  { value: "urgent", label: t("coreWorkflowC.apptRes.priorityUrgent") },
  { value: "critical", label: t("coreWorkflowC.apptRes.priorityCritical") },
];
const getReminderChannelOptions = () => [
  { value: "SMS", label: t("coreWorkflowC.apptRes.channelSms") },
  { value: "WECHAT", label: t("coreWorkflowC.apptRes.channelWechat") },
  { value: "PHONE", label: t("coreWorkflowC.apptRes.channelPhone") },
];
const getRoomStatusOptions = () => [
  { value: "ACTIVE", label: t("coreWorkflowC.apptRes.roomStatusActive") },
  {
    value: "MAINTENANCE",
    label: t("coreWorkflowC.apptRes.roomStatusMaintenance"),
  },
  { value: "CLOSED", label: t("coreWorkflowC.apptRes.roomStatusClosed") },
];

const RES_LABEL: CSSProperties = {
  fontSize: 12,
  color: "var(--text-secondary)",
  fontWeight: 600,
};

const toIsoOrNull = (value: string): string | undefined => {
  if (!value) return undefined;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed.toISOString();
};

function AppointmentResourcePanel() {
  const [tab, setTab] = useState<ResourceOpsTab>("waitlist");
  const [busy, setBusy] = useState(false);

  const [rooms, setRooms] = useState<RoomDto[]>([]);
  const [waitlist, setWaitlist] = useState<WaitlistEntryDto[]>([]);
  const [nextWait, setNextWait] = useState<WaitlistEntryDto | null>(null);
  const [reminders, setReminders] = useState<ReminderPlanDto[]>([]);
  const [greenList, setGreenList] = useState<GreenChannelReservationDto[]>([]);
  // [v3.0.6.16-4b] 提醒模板 + 预约审计
  const [reminderTemplates, setReminderTemplates] = useState<
    Array<{ channel: ReminderPlanDto["channel"]; template: string }>
  >([]);
  const [templateError, setTemplateError] = useState<string | null>(null);
  const [auditRows, setAuditRows] = useState<
    Array<{
      id: string;
      appointmentId: string;
      action: string;
      actorId: string | null;
      at: string;
    }>
  >([]);
  const [auditError, setAuditError] = useState<string | null>(null);
  const [editingRoomId, setEditingRoomId] = useState<string | null>(null);

  const [roomOpen, setRoomOpen] = useState(false);
  const [roomForm, setRoomForm] = useState({
    name: "",
    modality: "CT",
    location: "",
    maxPerSlot: "",
    status: "ACTIVE",
  });

  const [waitForm, setWaitForm] = useState({
    patientName: "",
    phone: "",
    modality: "CT",
    priority: "normal",
    preferredDate: "",
  });

  const [remOpen, setRemOpen] = useState(false);
  const [remForm, setRemForm] = useState({
    patientName: "",
    phone: "",
    channel: "SMS",
    scheduledAt: "",
    template: "",
  });

  const [greenOpen, setGreenOpen] = useState(false);
  const [greenForm, setGreenForm] = useState({
    patientName: "",
    patientId: "",
    modality: "CT",
    bodyPart: "",
    deviceId: "",
    startAt: "",
  });

  const load = useCallback(async () => {
    setBusy(true);
    try {
      const [roomRes, waitRes, nextRes, remRes, greenRes, tmplRes, auditRes] =
        await Promise.all([
          appointmentApi.getRooms(),
          appointmentApi.getWaitlist(),
          appointmentApi.getNextWaitlist(),
          appointmentApi.getReminderPlans(),
          appointmentApi.getGreenChannel(),
          appointmentApi.getReminderTemplates(),
          appointmentApi.getAudit(),
        ]);
      if (roomRes.success && Array.isArray(roomRes.data))
        setRooms(roomRes.data);
      if (waitRes.success && Array.isArray(waitRes.data))
        setWaitlist(waitRes.data);
      if (nextRes.success) setNextWait(nextRes.data ?? null);
      if (remRes.success && Array.isArray(remRes.data))
        setReminders(remRes.data);
      if (greenRes.success && Array.isArray(greenRes.data))
        setGreenList(greenRes.data);
      // [v3.0.6.16-4b] 模板/审计: 失败显示后端错误, 不本地伪造
      if (tmplRes.success && Array.isArray(tmplRes.data)) {
        setReminderTemplates(tmplRes.data);
        setTemplateError(null);
      } else {
        setTemplateError(
          tmplRes.error?.message ?? t("stage4b.appt.templateLoadFailed"),
        );
      }
      if (auditRes.success && Array.isArray(auditRes.data)) {
        setAuditRows(auditRes.data);
        setAuditError(null);
      } else {
        setAuditError(
          auditRes.error?.message ?? t("stage4b.appt.auditLoadFailed"),
        );
      }
    } catch (err) {
      /* 后端不可用: 保留既有数据, 面板维持空态并显示错误 */
      const msg = (err as Error)?.message ?? String(err);
      setTemplateError(msg);
      setAuditError(msg);
    }
    setBusy(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // [v3.0.6.16-4b] 诊室新建/编辑共用: PATCH /appointments/rooms/:id 更新
  const handleSaveRoom = async () => {
    if (!roomForm.name.trim() || !roomForm.modality) {
      message.warning(t("coreWorkflowC.apptRes.roomNameModalityRequired"));
      return;
    }
    const payload = {
      name: roomForm.name.trim(),
      modality: roomForm.modality,
      location: roomForm.location || undefined,
      maxPerSlot: roomForm.maxPerSlot ? Number(roomForm.maxPerSlot) : undefined,
      status: roomForm.status as RoomDto["status"],
    };
    try {
      const res = editingRoomId
        ? await appointmentApi.updateRoom(editingRoomId, payload)
        : await appointmentApi.createRoom(payload);
      if (!res.success) {
        message.error(
          res.error?.message ??
            (editingRoomId
              ? t("stage4b.appt.roomUpdateFailed")
              : t("coreWorkflowC.apptRes.roomCreateFailed")),
        );
        return;
      }
      message.success(
        editingRoomId
          ? t("stage4b.appt.roomUpdated")
          : t("coreWorkflowC.apptRes.roomCreated"),
      );
      setRoomOpen(false);
      setEditingRoomId(null);
      setRoomForm({
        name: "",
        modality: "CT",
        location: "",
        maxPerSlot: "",
        status: "ACTIVE",
      });
      void load();
    } catch (err) {
      message.error(
        (err as Error)?.message ??
          (editingRoomId
            ? t("stage4b.appt.roomUpdateFailed")
            : t("coreWorkflowC.apptRes.roomCreateFailed")),
      );
    }
  };

  const handleDeleteRoom = async (id: string) => {
    const res = await appointmentApi.deleteRoom(id);
    if (res.success) {
      message.success(t("coreWorkflowC.apptRes.roomDeleted"));
      void load();
    } else {
      message.error(
        res.error?.message ?? t("coreWorkflowC.apptRes.roomDeleteFailed"),
      );
    }
  };

  const handleAddWaitlist = async () => {
    if (!waitForm.patientName.trim()) {
      message.warning(t("coreWorkflowC.apptRes.patientNameRequired"));
      return;
    }
    const res = await appointmentApi.addWaitlist({
      patientName: waitForm.patientName.trim(),
      modality: waitForm.modality,
      phone: waitForm.phone || undefined,
      priority: waitForm.priority,
      preferredDate: waitForm.preferredDate || undefined,
    });
    if (res.success) {
      message.success(t("coreWorkflowC.apptRes.waitAdded"));
      setWaitForm({
        patientName: "",
        phone: "",
        modality: "CT",
        priority: "normal",
        preferredDate: "",
      });
      void load();
    } else {
      message.error(
        res.error?.message ?? t("coreWorkflowC.apptRes.waitAddFailed"),
      );
    }
  };

  const handleAssignWait = async (id: string) => {
    const res = await appointmentApi.assignWaitlist(id);
    if (res.success) {
      message.success(t("coreWorkflowC.apptRes.waitAssigned"));
      void load();
    } else {
      message.error(
        res.error?.message ?? t("coreWorkflowC.apptRes.assignFailed"),
      );
    }
  };

  const handleCreateReminder = async () => {
    const at = toIsoOrNull(remForm.scheduledAt);
    if (!remForm.patientName.trim() || !at) {
      message.warning(t("coreWorkflowC.apptRes.reminderNameTimeRequired"));
      return;
    }
    const res = await appointmentApi.createReminderPlan({
      patientName: remForm.patientName.trim(),
      phone: remForm.phone || undefined,
      channel: remForm.channel as ReminderPlanDto["channel"],
      scheduledAt: at,
      // [v3.0.6.16-4b] GET /appointments/reminder-templates 的下拉选择
      template: remForm.template || undefined,
    });
    if (res.success) {
      message.success(t("coreWorkflowC.apptRes.reminderCreated"));
      setRemForm({
        patientName: "",
        phone: "",
        channel: "SMS",
        scheduledAt: "",
        template: "",
      });
      setRemOpen(false);
      void load();
    } else {
      message.error(
        res.error?.message ?? t("coreWorkflowC.apptRes.reminderCreateFailed"),
      );
    }
  };

  const handleFireOne = async (id: string) => {
    const res = await appointmentApi.fireReminderPlan(id);
    if (res.success) {
      message.success(t("coreWorkflowC.apptRes.reminderSent"));
      void load();
    } else {
      message.error(
        res.error?.message ?? t("coreWorkflowC.apptRes.reminderSendFailed"),
      );
    }
  };

  const handleFireDue = async () => {
    const res = await appointmentApi.fireDueReminders();
    if (res.success) {
      const count = Array.isArray(res.data) ? res.data.length : 0;
      message.success(t("coreWorkflowC.apptRes.dueRemindersSent", { count }));
      void load();
    } else {
      message.error(
        res.error?.message ?? t("coreWorkflowC.apptRes.dueRemindersSendFailed"),
      );
    }
  };

  const handleCreateGreen = async () => {
    const at = toIsoOrNull(greenForm.startAt);
    if (
      !greenForm.patientName.trim() ||
      !greenForm.modality ||
      !greenForm.deviceId.trim()
    ) {
      message.warning(t("coreWorkflowC.apptRes.greenRequired"));
      return;
    }
    const res = await appointmentApi.createGreenChannel({
      patientName: greenForm.patientName.trim(),
      patientId: greenForm.patientId || undefined,
      modality: greenForm.modality,
      bodyPart: greenForm.bodyPart || undefined,
      deviceId: greenForm.deviceId.trim(),
      startAt: at,
    });
    if (res.success) {
      message.success(t("coreWorkflowC.apptRes.greenCreated"));
      setGreenForm({
        patientName: "",
        patientId: "",
        modality: "CT",
        bodyPart: "",
        deviceId: "",
        startAt: "",
      });
      setGreenOpen(false);
      void load();
    } else {
      message.error(
        res.error?.message ?? t("coreWorkflowC.apptRes.greenCreateFailed"),
      );
    }
  };

  const roomColumns: TableColumnsType<RoomDto> = [
    {
      title: t("coreWorkflowC.apptRes.colRoom"),
      dataIndex: "name",
      key: "name",
    },
    {
      title: t("coreWorkflowC.apptRes.colModality"),
      dataIndex: "modality",
      key: "modality",
      width: 90,
    },
    {
      title: t("coreWorkflowC.apptRes.colLocation"),
      key: "location",
      render: (_v: unknown, r: RoomDto) => r.location || "-",
    },
    {
      title: t("coreWorkflowC.apptRes.colMaxPerSlot"),
      dataIndex: "maxPerSlot",
      key: "maxPerSlot",
      width: 110,
      render: (v: unknown) => (v === undefined || v === null ? "-" : String(v)),
    },
    {
      title: t("coreWorkflowC.apptRes.colOpenTime"),
      key: "openTime",
      width: 150,
      render: (_v: unknown, r: RoomDto) =>
        `${r.openTime ?? "--:--"} ~ ${r.closeTime ?? "--:--"}`,
    },
    {
      title: t("coreWorkflowC.apptRes.colStatus"),
      dataIndex: "status",
      key: "status",
      width: 110,
      render: (v: unknown) => (
        <Tag color={toneToAntd(v)}>{String(v ?? "-")}</Tag>
      ),
    },
    {
      title: t("coreWorkflowC.apptRes.colAction"),
      key: "action",
      width: 140,
      render: (_v: unknown, r: RoomDto) => (
        <Space size={0}>
          <Button
            size="small"
            type="link"
            disabled={!r.id}
            onClick={() => {
              if (!r.id) return;
              setEditingRoomId(r.id);
              setRoomForm({
                name: r.name,
                modality: r.modality,
                location: r.location ?? "",
                maxPerSlot:
                  r.maxPerSlot === undefined || r.maxPerSlot === null
                    ? ""
                    : String(r.maxPerSlot),
                status: r.status ?? "ACTIVE",
              });
              setRoomOpen(true);
            }}
          >
            {t("stage4b.appt.editRoom")}
          </Button>
          <Button
            size="small"
            danger
            type="link"
            disabled={!r.id}
            onClick={() => {
              if (r.id) void handleDeleteRoom(r.id);
            }}
          >
            t("coreWorkflowC.apptRes.delete")
          </Button>
        </Space>
      ),
    },
  ];

  const auditColumns: TableColumnsType<{
    id: string;
    appointmentId: string;
    action: string;
    actorId: string | null;
    at: string;
  }> = [
    {
      title: t("stage4b.appt.colAction"),
      dataIndex: "action",
      key: "action",
    },
    {
      title: t("stage4b.appt.colAppointment"),
      dataIndex: "appointmentId",
      key: "appointmentId",
    },
    {
      title: t("stage4b.appt.colActor"),
      dataIndex: "actorId",
      key: "actorId",
      render: (v: string | null) => v ?? "-",
    },
    {
      title: t("stage4b.appt.colAt"),
      dataIndex: "at",
      key: "at",
      render: (v: string) => (v ? v.replace("T", " ").slice(0, 19) : "-"),
    },
  ];

  const waitColumns: TableColumnsType<WaitlistEntryDto> = [
    {
      title: t("coreWorkflowC.apptRes.colSeq"),
      key: "seq",
      width: 70,
      render: (_v: unknown, r: WaitlistEntryDto) => r.seq ?? "-",
    },
    {
      title: t("coreWorkflowC.apptRes.colPatient"),
      dataIndex: "patientName",
      key: "patientName",
    },
    {
      title: t("coreWorkflowC.apptRes.colModality"),
      dataIndex: "modality",
      key: "modality",
      width: 80,
    },
    {
      title: t("coreWorkflowC.apptRes.colPriority"),
      dataIndex: "priority",
      key: "priority",
      width: 90,
      render: (v: unknown) => (
        <Tag color={toneToAntd(v)}>{String(v ?? "normal")}</Tag>
      ),
    },
    {
      title: t("coreWorkflowC.apptRes.colPreferred"),
      key: "preferred",
      width: 170,
      render: (_v: unknown, r: WaitlistEntryDto) =>
        `${r.preferredDate ?? "-"} ${r.preferredTime ?? ""}`.trim(),
    },
    {
      title: t("coreWorkflowC.apptRes.colStatus"),
      dataIndex: "status",
      key: "status",
      width: 100,
      render: (v: unknown) => (
        <Tag color={toneToAntd(v)}>{String(v ?? "WAITING")}</Tag>
      ),
    },
    {
      title: t("coreWorkflowC.apptRes.colAction"),
      key: "action",
      width: 90,
      render: (_v: unknown, r: WaitlistEntryDto) =>
        r.status === "ASSIGNED" ? (
          <Tag color={toneToAntd("success")}>
            t("coreWorkflowC.apptRes.assigned")
          </Tag>
        ) : (
          <Button
            size="small"
            type="link"
            onClick={() => void handleAssignWait(r.id)}
          >
            t("coreWorkflowC.apptRes.assign")
          </Button>
        ),
    },
  ];

  const reminderColumns: TableColumnsType<ReminderPlanDto> = [
    {
      title: t("coreWorkflowC.apptRes.colPatient"),
      dataIndex: "patientName",
      key: "patientName",
    },
    {
      title: t("coreWorkflowC.apptRes.colChannel"),
      dataIndex: "channel",
      key: "channel",
      width: 90,
    },
    {
      title: t("coreWorkflowC.apptRes.colScheduled"),
      dataIndex: "scheduledAt",
      key: "scheduledAt",
      width: 170,
      render: (v: unknown) =>
        v ? new Date(String(v)).toLocaleString("zh-CN") : "-",
    },
    {
      title: t("coreWorkflowC.apptRes.colStatus"),
      dataIndex: "status",
      key: "status",
      width: 100,
      render: (v: unknown) => (
        <Tag color={toneToAntd(v)}>{String(v ?? "-")}</Tag>
      ),
    },
    {
      title: t("coreWorkflowC.apptRes.colAction"),
      key: "action",
      width: 90,
      render: (_v: unknown, r: ReminderPlanDto) =>
        r.status === "SENT" ? (
          <Tag color={toneToAntd("success")}>
            t("coreWorkflowC.apptRes.sent")
          </Tag>
        ) : (
          <Button
            size="small"
            type="link"
            icon={<Send size={12} />}
            onClick={() => void handleFireOne(r.id)}
          >
            t("coreWorkflowC.apptRes.send")
          </Button>
        ),
    },
  ];

  const greenColumns: TableColumnsType<GreenChannelReservationDto> = [
    {
      title: t("coreWorkflowC.apptRes.colPatient"),
      dataIndex: "patientName",
      key: "patientName",
    },
    {
      title: t("coreWorkflowC.apptRes.colModality"),
      dataIndex: "modality",
      key: "modality",
      width: 80,
    },
    {
      title: t("coreWorkflowC.apptRes.colBodyPart"),
      dataIndex: "bodyPart",
      key: "bodyPart",
      render: (v: unknown) => String(v ?? "-"),
    },
    {
      title: t("coreWorkflowC.apptRes.colDevice"),
      key: "device",
      render: (_v: unknown, r: GreenChannelReservationDto) =>
        r.deviceName || r.deviceId,
    },
    {
      title: t("coreWorkflowC.apptRes.colReservedStart"),
      dataIndex: "reservedStartAt",
      key: "reservedStartAt",
      width: 170,
      render: (v: unknown) =>
        v ? new Date(String(v)).toLocaleString("zh-CN") : "-",
    },
    {
      title: t("coreWorkflowC.apptRes.colPriority"),
      dataIndex: "priority",
      key: "priority",
      width: 90,
      render: (v: unknown) => (
        <Tag color={toneToAntd(v)}>{String(v ?? "STAT")}</Tag>
      ),
    },
  ];

  const kpis = [
    {
      title: t("coreWorkflowC.apptRes.kpiRooms"),
      value: rooms.length,
      color: "primary" as const,
    },
    {
      title: t("coreWorkflowC.apptRes.kpiWaitlist"),
      value: waitlist.length,
      color: "warning" as const,
    },
    {
      title: t("coreWorkflowC.apptRes.kpiReminders"),
      value: reminders.length,
      color: "info" as const,
    },
    {
      title: t("coreWorkflowC.apptRes.kpiGreen"),
      value: greenList.length,
      color: "error" as const,
    },
  ];

  return (
    <div
      data-testid="appointment-resource-panel"
      style={{
        background: "var(--bg-card)",
        borderRadius: 10,
        border: `1px solid ${RES_BORDER}`,
        boxShadow: "0 1px 3px rgba(0,0,0,0.06)",
        overflow: "hidden",
      }}
    >
      <div
        style={{
          padding: "10px 14px",
          borderBottom: `1px solid ${RES_BORDER}`,
          display: "flex",
          alignItems: "center",
          gap: "var(--space-2, 8px)",
          flexWrap: "wrap",
        }}
      >
        <span
          style={{
            fontSize: 12,
            fontWeight: 700,
            color: RES_BLUE,
            display: "inline-flex",
            alignItems: "center",
            gap: "var(--space-1, 4px)",
          }}
        >
          <Building2 size={14} /> {t("coreWorkflowC.apptRes.panelTitle")}
        </span>
        <Tooltip title={t("coreWorkflowC.apptRes.roomTooltip")}>
          <Button
            size="small"
            icon={<Settings size={13} />}
            onClick={() => setRoomOpen(true)}
          >
            {t("coreWorkflowC.apptRes.roomMgmt")}
          </Button>
        </Tooltip>
        <div style={{ marginLeft: "auto" }}>
          <Button
            size="small"
            icon={<RefreshCw size={13} />}
            loading={busy}
            onClick={() => void load()}
          >
            {t("coreWorkflowC.apptRes.refresh")}
          </Button>
        </div>
      </div>

      <Spin spinning={busy}>
        <div style={{ padding: "var(--space-3, 12px)" }}>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(4, minmax(0, 1fr))",
              gap: "var(--space-3, 12px)",
              marginBottom: "var(--space-3, 12px)",
            }}
          >
            {kpis.map((k) => (
              <StatCard
                key={k.title}
                title={k.title}
                value={k.value}
                color={k.color}
              />
            ))}
          </div>

          <Tabs
            size="small"
            activeKey={tab}
            onChange={(k) => setTab(k as ResourceOpsTab)}
            items={[
              {
                key: "waitlist",
                label: (
                  <span>
                    <ListChecks size={13} />{" "}
                    {t("coreWorkflowC.apptRes.tabWaitlist")}
                  </span>
                ),
                children: (
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: "var(--space-3, 12px)",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        gap: "var(--space-2, 8px)",
                        flexWrap: "wrap",
                        alignItems: "flex-end",
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          flexDirection: "column",
                          gap: "var(--space-1, 4px)",
                        }}
                      >
                        <span style={RES_LABEL}>
                          {t("coreWorkflowC.apptRes.patientName")}
                        </span>
                        <Input
                          size="small"
                          style={{ width: 140 }}
                          value={waitForm.patientName}
                          onChange={(e) =>
                            setWaitForm({
                              ...waitForm,
                              patientName: e.target.value,
                            })
                          }
                          placeholder={t("coreWorkflowC.apptRes.required")}
                          data-testid="wait-add-name"
                        />
                      </div>
                      <div
                        style={{
                          display: "flex",
                          flexDirection: "column",
                          gap: "var(--space-1, 4px)",
                        }}
                      >
                        <span style={RES_LABEL}>
                          {t("coreWorkflowC.apptRes.phone")}
                        </span>
                        <Input
                          size="small"
                          style={{ width: 140 }}
                          value={waitForm.phone}
                          onChange={(e) =>
                            setWaitForm({ ...waitForm, phone: e.target.value })
                          }
                        />
                      </div>
                      <div
                        style={{
                          display: "flex",
                          flexDirection: "column",
                          gap: "var(--space-1, 4px)",
                        }}
                      >
                        <span style={RES_LABEL}>
                          {t("coreWorkflowC.apptRes.modality")}
                        </span>
                        <Select
                          aria-label={t("a11yB.appointment.modality")}
                          size="small"
                          style={{ width: 110 }}
                          value={waitForm.modality}
                          onChange={(v) =>
                            setWaitForm({ ...waitForm, modality: v })
                          }
                          options={MODALITY_OPTIONS}
                        />
                      </div>
                      <div
                        style={{
                          display: "flex",
                          flexDirection: "column",
                          gap: "var(--space-1, 4px)",
                        }}
                      >
                        <span style={RES_LABEL}>
                          {t("coreWorkflowC.apptRes.priority")}
                        </span>
                        <Select
                          aria-label={t("a11yB.appointment.priority")}
                          size="small"
                          style={{ width: 110 }}
                          value={waitForm.priority}
                          onChange={(v) =>
                            setWaitForm({ ...waitForm, priority: v })
                          }
                          options={getWaitPriorityOptions()}
                        />
                      </div>
                      <div
                        style={{
                          display: "flex",
                          flexDirection: "column",
                          gap: "var(--space-1, 4px)",
                        }}
                      >
                        <span style={RES_LABEL}>
                          {t("coreWorkflowC.apptRes.preferredDate")}
                        </span>
                        <DatePicker
                          size="small"
                          style={{ width: 150 }}
                          value={
                            waitForm.preferredDate
                              ? dayjs(waitForm.preferredDate)
                              : null
                          }
                          onChange={(d) =>
                            setWaitForm({
                              ...waitForm,
                              preferredDate: d ? d.format("YYYY-MM-DD") : "",
                            })
                          }
                        />
                      </div>
                      <Button
                        size="small"
                        type="primary"
                        icon={<Plus size={13} />}
                        onClick={() => void handleAddWaitlist()}
                      >
                        {t("coreWorkflowC.apptRes.joinWaitlist")}
                      </Button>
                    </div>

                    <div
                      style={{
                        padding: "var(--space-3, 12px)",
                        border: `1px dashed ${RES_BORDER}`,
                        borderRadius: 8,
                        display: "flex",
                        alignItems: "center",
                        gap: "var(--space-3, 12px)",
                        flexWrap: "wrap",
                      }}
                    >
                      <span
                        style={{
                          fontSize: 12,
                          fontWeight: 700,
                          color: RES_BLUE,
                        }}
                      >
                        {t("coreWorkflowC.apptRes.nextWait")}
                      </span>
                      {nextWait ? (
                        <>
                          <Tag color={toneToAntd(nextWait.priority)}>
                            {String(nextWait.priority)}
                          </Tag>
                          <b style={{ fontSize: 14 }}>{nextWait.patientName}</b>
                          <span
                            style={{
                              fontSize: 12,
                              color: "var(--text-secondary)",
                            }}
                          >
                            {nextWait.modality} · {nextWait.preferredDate}{" "}
                            {nextWait.preferredTime}
                          </span>
                          <span
                            style={{
                              fontSize: 12,
                              color: statusColor("urgent"),
                              fontWeight: 700,
                            }}
                          >
                            {nextWait.phone ||
                              t("coreWorkflowC.apptRes.noPhone")}
                          </span>
                          <Button
                            size="small"
                            onClick={() => void handleAssignWait(nextWait.id)}
                          >
                            {t("coreWorkflowC.apptRes.assignNow")}
                          </Button>
                        </>
                      ) : (
                        <Empty
                          image={Empty.PRESENTED_IMAGE_SIMPLE}
                          description={t("coreWorkflowC.apptRes.noPendingWait")}
                        />
                      )}
                    </div>

                    <DataTable<WaitlistEntryDto>
                      dataSource={waitlist}
                      rowKey="id"
                      columns={waitColumns}
                      exportFileName="appointment-waitlist"
                      emptyText={t("coreWorkflowC.apptRes.noWaitRecords")}
                    />
                  </div>
                ),
              },
              {
                key: "reminder",
                label: (
                  <span>
                    <Bell size={13} /> {t("coreWorkflowC.apptRes.tabReminder")}
                  </span>
                ),
                children: (
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: "var(--space-3, 12px)",
                    }}
                  >
                    <Space wrap>
                      <Button
                        size="small"
                        type="primary"
                        icon={<Plus size={13} />}
                        onClick={() => setRemOpen(true)}
                      >
                        {t("coreWorkflowC.apptRes.newReminder")}
                      </Button>
                      <Button
                        size="small"
                        icon={<Send size={13} />}
                        onClick={() => void handleFireDue()}
                      >
                        {t("coreWorkflowC.apptRes.sendAllDue")}
                      </Button>
                    </Space>
                    <DataTable<ReminderPlanDto>
                      dataSource={reminders}
                      rowKey="id"
                      columns={reminderColumns}
                      exportFileName="appointment-reminders"
                      emptyText={t("coreWorkflowC.apptRes.noReminders")}
                    />
                  </div>
                ),
              },
              {
                key: "green",
                label: (
                  <span>
                    <Zap size={13} /> {t("coreWorkflowC.apptRes.tabGreen")}
                  </span>
                ),
                children: (
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: "var(--space-3, 12px)",
                    }}
                  >
                    <Space wrap>
                      <Button
                        size="small"
                        type="primary"
                        icon={<Plus size={13} />}
                        onClick={() => setGreenOpen(true)}
                      >
                        {t("coreWorkflowC.apptRes.newGreen")}
                      </Button>
                    </Space>
                    <DataTable<GreenChannelReservationDto>
                      dataSource={greenList}
                      rowKey="id"
                      columns={greenColumns}
                      exportFileName="appointment-green-channel"
                      emptyText={t("coreWorkflowC.apptRes.noGreen")}
                    />
                  </div>
                ),
              },
              {
                key: "audit",
                label: (
                  <span>
                    <ClipboardList size={13} /> {t("stage4b.appt.audit")}
                  </span>
                ),
                children: (
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: "var(--space-3, 12px)",
                    }}
                  >
                    {auditError && (
                      <span
                        style={{
                          fontSize: 12,
                          color: "var(--color-error-600)",
                        }}
                      >
                        {auditError}
                      </span>
                    )}
                    <DataTable<{
                      id: string;
                      appointmentId: string;
                      action: string;
                      actorId: string | null;
                      at: string;
                    }>
                      dataSource={auditRows}
                      rowKey="id"
                      columns={auditColumns}
                      exportFileName="appointment-audit"
                      emptyText={t("stage4b.appt.auditEmpty")}
                    />
                  </div>
                ),
              },
            ]}
          />
        </div>
      </Spin>

      {/* [W-D8] 诊室管理 Modal (列表 + 新建/编辑) */}
      <Modal
        title={
          editingRoomId
            ? t("stage4b.appt.editRoomTitle")
            : t("coreWorkflowC.apptRes.roomMgmt")
        }
        open={roomOpen}
        onCancel={() => {
          setRoomOpen(false);
          setEditingRoomId(null);
        }}
        footer={null}
        width={860}
        destroyOnClose
      >
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "var(--space-3, 12px)",
          }}
        >
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
              gap: "var(--space-3, 12px)",
            }}
          >
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "var(--space-1, 4px)",
              }}
            >
              <span style={RES_LABEL}>
                {t("coreWorkflowC.apptRes.roomNameRequired")}
              </span>
              <Input
                size="small"
                value={roomForm.name}
                onChange={(e) =>
                  setRoomForm({ ...roomForm, name: e.target.value })
                }
                placeholder={t("coreWorkflowC.apptRes.roomNamePlaceholder")}
                data-testid="room-name"
              />
            </div>
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "var(--space-1, 4px)",
              }}
            >
              <span style={RES_LABEL}>
                {t("coreWorkflowC.apptRes.modalityRequired")}
              </span>
              <Select
                aria-label={t("a11yB.appointment.roomModality")}
                size="small"
                value={roomForm.modality}
                onChange={(v) => setRoomForm({ ...roomForm, modality: v })}
                options={MODALITY_OPTIONS}
              />
            </div>
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "var(--space-1, 4px)",
              }}
            >
              <span style={RES_LABEL}>
                {t("coreWorkflowC.apptRes.colLocation")}
              </span>
              <Input
                size="small"
                value={roomForm.location}
                onChange={(e) =>
                  setRoomForm({ ...roomForm, location: e.target.value })
                }
              />
            </div>
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "var(--space-1, 4px)",
              }}
            >
              <span style={RES_LABEL}>
                {t("coreWorkflowC.apptRes.colMaxPerSlot")}
              </span>
              <Input
                size="small"
                type="number"
                value={roomForm.maxPerSlot}
                onChange={(e) =>
                  setRoomForm({ ...roomForm, maxPerSlot: e.target.value })
                }
              />
            </div>
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "var(--space-1, 4px)",
              }}
            >
              <span style={RES_LABEL}>{t("coreWorkflowC.apptRes.status")}</span>
              <Select
                aria-label={t("a11yB.appointment.roomStatus")}
                size="small"
                value={roomForm.status}
                onChange={(v) => setRoomForm({ ...roomForm, status: v })}
                options={getRoomStatusOptions()}
              />
            </div>
            <div style={{ display: "flex", alignItems: "flex-end" }}>
              <Button
                size="small"
                type="primary"
                icon={<Plus size={13} />}
                onClick={() => void handleSaveRoom()}
              >
                {editingRoomId
                  ? t("stage4b.appt.saveRoom")
                  : t("coreWorkflowC.apptRes.newRoom")}
              </Button>
            </div>
          </div>

          <DataTable<RoomDto>
            dataSource={rooms}
            rowKey={(r) => r.id ?? `${r.name}-${r.modality}`}
            columns={roomColumns}
            exportFileName="appointment-rooms"
            emptyText={t("coreWorkflowC.apptRes.noRooms")}
          />
        </div>
      </Modal>

      {/* [W-D8] 新建提醒计划 Modal */}
      <Modal
        title={t("coreWorkflowC.apptRes.newReminder")}
        open={remOpen}
        onCancel={() => setRemOpen(false)}
        onOk={() => void handleCreateReminder()}
        okText={t("coreWorkflowC.apptRes.create")}
        width={480}
        destroyOnClose
      >
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "var(--space-3, 12px)",
            paddingTop: "var(--space-2, 8px)",
          }}
        >
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "var(--space-1, 4px)",
            }}
          >
            <span style={RES_LABEL}>
              {t("coreWorkflowC.apptRes.patientNameRequired")}
            </span>
            <Input
              size="small"
              value={remForm.patientName}
              onChange={(e) =>
                setRemForm({ ...remForm, patientName: e.target.value })
              }
              data-testid="reminder-patient"
            />
          </div>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "var(--space-1, 4px)",
            }}
          >
            <span style={RES_LABEL}>{t("coreWorkflowC.apptRes.mobile")}</span>
            <Input
              size="small"
              value={remForm.phone}
              onChange={(e) =>
                setRemForm({ ...remForm, phone: e.target.value })
              }
            />
          </div>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "var(--space-1, 4px)",
            }}
          >
            <span style={RES_LABEL}>
              {t("coreWorkflowC.apptRes.reminderChannelRequired")}
            </span>
            <Select
              aria-label={t("a11yB.appointment.reminderChannel")}
              size="small"
              value={remForm.channel}
              onChange={(v) =>
                setRemForm({
                  ...remForm,
                  channel: v,
                  template: "",
                })
              }
              options={getReminderChannelOptions()}
            />
          </div>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "var(--space-1, 4px)",
            }}
          >
            <span style={RES_LABEL}>{t("stage4b.appt.template")}</span>
            <Select
              aria-label={t("stage4b.appt.template")}
              size="small"
              allowClear
              value={remForm.template || undefined}
              onChange={(v) => setRemForm({ ...remForm, template: v ?? "" })}
              options={[
                ...new Set(
                  reminderTemplates
                    .filter((x) => x.channel === remForm.channel)
                    .map((x) => x.template),
                ),
              ].map((v) => ({ value: v, label: v }))}
              placeholder={t("stage4b.appt.templatePlaceholder")}
            />
            {templateError && (
              <span style={{ fontSize: 12, color: "var(--color-error-600)" }}>
                {templateError}
              </span>
            )}
          </div>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "var(--space-1, 4px)",
            }}
          >
            <span style={RES_LABEL}>
              {t("coreWorkflowC.apptRes.reminderTimeRequired")}
            </span>
            <DatePicker
              showTime
              format="YYYY-MM-DD HH:mm"
              size="small"
              data-testid="reminder-time"
              value={remForm.scheduledAt ? dayjs(remForm.scheduledAt) : null}
              onChange={(d) =>
                setRemForm({
                  ...remForm,
                  scheduledAt: d ? d.format("YYYY-MM-DD HH:mm") : "",
                })
              }
            />
          </div>
        </div>
      </Modal>

      {/* [W-D8] 新建绿色通道 Modal */}
      <Modal
        title={t("coreWorkflowC.apptRes.newGreenTitle")}
        open={greenOpen}
        onCancel={() => setGreenOpen(false)}
        onOk={() => void handleCreateGreen()}
        okText={t("coreWorkflowC.apptRes.create")}
        width={520}
        destroyOnClose
      >
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "var(--space-3, 12px)",
            paddingTop: "var(--space-2, 8px)",
          }}
        >
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "var(--space-1, 4px)",
            }}
          >
            <span style={RES_LABEL}>
              {t("coreWorkflowC.apptRes.patientNameRequired")}
            </span>
            <Input
              size="small"
              value={greenForm.patientName}
              onChange={(e) =>
                setGreenForm({ ...greenForm, patientName: e.target.value })
              }
              data-testid="green-patient"
            />
          </div>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "var(--space-1, 4px)",
            }}
          >
            <span style={RES_LABEL}>
              {t("coreWorkflowC.apptRes.patientId")}
            </span>
            <Input
              size="small"
              value={greenForm.patientId}
              onChange={(e) =>
                setGreenForm({ ...greenForm, patientId: e.target.value })
              }
            />
          </div>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "var(--space-1, 4px)",
            }}
          >
            <span style={RES_LABEL}>
              {t("coreWorkflowC.apptRes.modalityRequired")}
            </span>
            <Select
              aria-label={t("a11yB.appointment.modality")}
              size="small"
              value={greenForm.modality}
              onChange={(v) => setGreenForm({ ...greenForm, modality: v })}
              options={MODALITY_OPTIONS}
            />
          </div>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "var(--space-1, 4px)",
            }}
          >
            <span style={RES_LABEL}>{t("coreWorkflowC.apptRes.bodyPart")}</span>
            <Input
              size="small"
              value={greenForm.bodyPart}
              onChange={(e) =>
                setGreenForm({ ...greenForm, bodyPart: e.target.value })
              }
            />
          </div>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "var(--space-1, 4px)",
            }}
          >
            <span style={RES_LABEL}>
              {t("coreWorkflowC.apptRes.deviceIdRequired")}
            </span>
            <Input
              size="small"
              value={greenForm.deviceId}
              onChange={(e) =>
                setGreenForm({ ...greenForm, deviceId: e.target.value })
              }
              placeholder={t("coreWorkflowC.apptRes.deviceIdPlaceholder")}
            />
          </div>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "var(--space-1, 4px)",
            }}
          >
            <span style={RES_LABEL}>
              {t("coreWorkflowC.apptRes.reservedStart")}
            </span>
            <DatePicker
              showTime
              format="YYYY-MM-DD HH:mm"
              size="small"
              value={greenForm.startAt ? dayjs(greenForm.startAt) : null}
              onChange={(d) =>
                setGreenForm({
                  ...greenForm,
                  startAt: d ? d.format("YYYY-MM-DD HH:mm") : "",
                })
              }
            />
          </div>
        </div>
      </Modal>
    </div>
  );
}
