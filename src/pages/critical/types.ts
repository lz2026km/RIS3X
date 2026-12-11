export interface TimelineEvent {
  time: string;
  event: string;
  user: string;
  detail?: string;
}

export interface DocumentItem {
  id: string;
  name: string;
  type: string;
  uploadTime: string;
  url?: string;
}

/**
 * v3.0.6.11: CriticalValue.status 改为与 criticalStore 的状态机对齐。
 * 中文旧值('待处理'/'处理中'/'已处理'/'超时')由 store.statusToCn() 反向映射。
 */
export type CriticalValueStatus =
  | "pending"
  | "notified"
  | "voice_called"
  | "acknowledged"
  | "receipted"
  | "resolving"
  | "resolved"
  | "closed_loop"
  | "escalated"
  | "cancelled"
  | "overdue";

export interface CriticalValue {
  id: string;
  reportId: string;
  examId: string;
  patientId: string;
  patientName: string;
  gender: string;
  age: number;
  patientType: string;
  phone?: string;
  contactPerson?: string;
  modality: string;
  examItemName: string;
  bodyPart?: string;
  criticalFinding: string;
  findingDetails: string;
  description?: string;
  severity: string;
  resultValue?: string;
  resultUnit?: string;
  normalRange?: string;
  criticalRange?: string;
  exceedRatio?: string;
  reportedBy: string;
  reportedByName: string;
  reportedTime: string;
  createdAt?: string;
  receivingDoctorId?: string;
  receivingDoctorName?: string;
  receivingTime?: string;
  receivingDepartment?: string;
  notificationMethod?: string;
  acknowledged?: boolean;
  acknowledgedBy?: string;
  acknowledgedTime?: string;
  voiceCalledAt?: string;
  voiceCalledBy?: string;
  confirmedBy?: string;
  confirmedAt?: string;
  confirmedSignature?: string;
  confirmedComment?: string;
  readBackText?: string;
  readBackBy?: string;
  readBackAt?: string;
  receivedBy?: string;
  receiveNote?: string;
  status: CriticalValueStatus | string;
  state?: CriticalValueStatus | string;
  processingDoctor?: string;
  processingDoctorName?: string;
  processingTime?: string;
  processingDepartment?: string;
  processingMeasure?: string;
  processingResult?: string;
  processingDuration?: string;
  followUpNotes?: string;
  examDoctor?: string;
  examDoctorName?: string;
  examTime?: string;
  deviceName?: string;
  accessionNumber?: string;
  patientNo?: string;
  inpatientNo?: string;
  outpatientNo?: string;
  notifiedBy?: string;
  notifiedAt?: string;
  ackedBy?: string;
  acknowledgedAt?: string;
  ackedAt?: string;
  resolvedAt?: string;
  resolvedBy?: string;
  closedAt?: string;
  closedBy?: string;
  elapsedMin?: number;
  notifyOverdue?: boolean;
  ackOverdue?: boolean;
  timeline: TimelineEvent[];
  documents?: DocumentItem[];
  transferredToFollowUp?: boolean;
  followUpId?: string;
  followUpDate?: string;
}

export interface ClosedLoopStage5 {
  key: string;
  label: string;
  time?: string;
  user?: string;
  measure?: string;
  done: boolean;
  active: boolean;
}

export interface FollowUpRecord {
  id: string;
  time: string;
  type: "电话回访" | "短信确认" | "现场走访" | "系统通知";
  result: "已回复" | "无响应" | "转接成功" | "需再次回访";
  operator: string;
  content: string;
  relatedCVId?: string;
  followUpDate?: string;
}

export const PRIMARY_COLOR = "var(--color-primary-800)";
export const PRIMARY_LIGHT = "var(--color-primary-500)";
export const PRIMARY_BG = "#eff6ff";

/**
 * v3.0.6.11: STATUS_CONFIG 改为以 criticalStore 的英文状态为 key。
 * 兼容旧的中文 status: '待处理'→'pending' / '处理中'→'resolving' /
 * '已处理'→'resolved' / '超时'→'overdue'
 */
export const STATUS_CONFIG: Record<
  string,
  { bg: string; color: string; label: string }
> = {
  pending: { bg: "#fee2e2", color: "var(--color-error-600)", label: "待处理" },
  notified: {
    bg: "#fef3c7",
    color: "var(--color-warning-600)",
    label: "已通知",
  },
  voice_called: { bg: "#fef2f2", color: "#ea580c", label: "电话通知" },
  acknowledged: {
    bg: "#dbeafe",
    color: "var(--color-primary-600)",
    label: "已接收",
  },
  receipted: {
    bg: "#f0fdf4",
    color: "var(--color-success-600)",
    label: "已回执",
  },
  resolving: {
    bg: "#fef3c7",
    color: "var(--color-warning-600)",
    label: "处理中",
  },
  resolved: { bg: "#d1fae5", color: "var(--a11y-success-fg)", label: "已处理" },
  closed_loop: { bg: "#dcfce7", color: "#047857", label: "已闭环" },
  escalated: { bg: "#ffedd5", color: "#ea580c", label: "已升级" },
  cancelled: {
    bg: "#f1f5f9",
    color: "var(--text-muted, #64748b)",
    label: "已取消",
  },
  overdue: { bg: "#fecaca", color: "#991b1b", label: "超时" },
  // legacy Chinese keys → 兼容
  待处理: { bg: "#fee2e2", color: "var(--color-error-600)", label: "待处理" },
  处理中: { bg: "#fef3c7", color: "var(--color-warning-600)", label: "处理中" },
  已处理: { bg: "#d1fae5", color: "var(--a11y-success-fg)", label: "已处理" },
  超时: { bg: "#fecaca", color: "#991b1b", label: "超时" },
};

/** 中文 status → criticalStore 英文 status */
export const CN_STATUS_TO_STORE: Record<string, string> = {
  待处理: "pending",
  处理中: "resolving",
  已处理: "resolved",
  超时: "overdue",
};

export function toStoreStatus(raw: string): string {
  if (!raw) return raw;
  if (raw in CN_STATUS_TO_STORE) return CN_STATUS_TO_STORE[raw] ?? raw;
  return raw;
}

export const SEVERITY_CONFIG: Record<
  string,
  {
    bg: string;
    color: string;
    borderColor: string;
    slaMinutes: number;
    label: string;
  }
> = {
  CRITICAL: {
    bg: "#fef2f2",
    color: "var(--color-error-600)",
    borderColor: "var(--color-error-600)",
    slaMinutes: 5,
    label: "危及生命",
  },
  URGENT: {
    bg: "#fee2e2",
    color: "var(--color-error-500)",
    borderColor: "var(--color-error-500)",
    slaMinutes: 10,
    label: "危急",
  },
  HIGH: {
    bg: "#fffbeb",
    color: "#f97316",
    borderColor: "#f97316",
    slaMinutes: 30,
    label: "高危",
  },
  LOW: {
    bg: "#f0f9ff",
    color: "var(--color-primary-500)",
    borderColor: "var(--color-primary-500)",
    slaMinutes: 1440,
    label: "警告",
  },
  危及生命: {
    bg: "#fef2f2",
    color: "var(--color-error-600)",
    borderColor: "var(--color-error-600)",
    slaMinutes: 5,
    label: "危及生命",
  },
  危急: {
    bg: "#fee2e2",
    color: "var(--color-error-500)",
    borderColor: "var(--color-error-500)",
    slaMinutes: 10,
    label: "危急",
  },
  高危: {
    bg: "#fffbeb",
    color: "#f97316",
    borderColor: "#f97316",
    slaMinutes: 30,
    label: "高危",
  },
  紧急: {
    bg: "#eff6ff",
    color: "#eab308",
    borderColor: "#eab308",
    slaMinutes: 120,
    label: "紧急",
  },
  警告: {
    bg: "#f0f9ff",
    color: "var(--color-primary-500)",
    borderColor: "var(--color-primary-500)",
    slaMinutes: 1440,
    label: "警告",
  },
};

/** [v3.0.6.17-4] 后端严重度枚举 (CRITICAL/URGENT/HIGH/LOW) 统一映射, 兼容旧中文值 */
export const SEVERITY_TO_ENUM: Record<string, string> = {
  CRITICAL: "CRITICAL",
  URGENT: "URGENT",
  HIGH: "HIGH",
  LOW: "LOW",
  危及生命: "CRITICAL",
  危急: "URGENT",
  高危: "HIGH",
  紧急: "URGENT",
  警告: "LOW",
};

export function severityEnum(raw?: string): string {
  const key = String(raw ?? "").trim();
  return SEVERITY_TO_ENUM[key] ?? SEVERITY_TO_ENUM[key.toUpperCase()] ?? "";
}

export const SEVERITY_I18N_KEY: Record<string, string> = {
  CRITICAL: "cvList.sev.lifeThreatening",
  URGENT: "cvList.sev.critical",
  HIGH: "cvList.sev.high",
  LOW: "cvList.sev.warning",
};

/** [v3.0.6.17-4] 列表/详情统一取值: 空值显示 -- */
export function displayOrDash(value: unknown): string {
  if (value === null || value === undefined) return "--";
  const text = String(value).trim();
  return text && text !== "undefined" && text !== "null" ? text : "--";
}

const STATE_TO_STATUS: Record<string, CriticalValueStatus> = {
  FOUND: "pending",
  NOTIFIED: "notified",
  VOICE_CALLED: "voice_called",
  ACKNOWLEDGED: "acknowledged",
  RECEIPTED: "receipted",
  RESOLVING: "resolving",
  RESOLVED: "resolved",
  CLOSED_LOOP: "closed_loop",
  ESCALATED: "escalated",
  CANCELLED: "cancelled",
};

/**
 * [v3.0.6.17-4] 后端 CriticalValueDto → 页面视图模型。
 * 只映射后端真实字段, 不臆造患者/检查数据; 缺失字段由页面显示 --。
 */
export function fromCriticalDto(
  dto: import("../../services/api/criticalApi").CriticalValueDto,
): CriticalValue {
  const state = String(dto.state ?? "").toUpperCase();
  const description = dto.description ?? dto.finding ?? "";
  return {
    id: dto.id,
    reportId: dto.reportId ?? "",
    examId: dto.examId ?? "",
    patientId: dto.patientId ?? "",
    patientName: dto.patientName?.trim() || "--",
    gender: dto.patientGender ?? "--",
    age: dto.patientAge ?? 0,
    patientType: "",
    modality: dto.modality ?? "",
    examItemName: dto.examItem ?? dto.examItemName ?? "",
    bodyPart: dto.bodyPart,
    criticalFinding: description,
    findingDetails: description,
    description,
    severity: dto.severity,
    reportedBy: dto.notifiedBy ?? "",
    reportedByName: dto.notifiedBy ?? "",
    reportedTime: dto.createdAt ?? dto.triggeredAt ?? "",
    createdAt: dto.createdAt ?? dto.triggeredAt,
    receivingDoctorName: dto.receivedBy ?? dto.ackedBy,
    receivingDepartment: undefined,
    acknowledged: Boolean(dto.ackedAt),
    acknowledgedBy: dto.ackedBy,
    acknowledgedTime: dto.ackedAt ?? dto.acknowledgedAt,
    ackedBy: dto.ackedBy,
    ackedAt: dto.ackedAt,
    acknowledgedAt: dto.ackedAt ?? dto.acknowledgedAt,
    voiceCalledAt: dto.voiceCalledAt,
    voiceCalledBy: dto.voiceCalledBy,
    confirmedBy: dto.confirmedBy,
    confirmedAt: dto.confirmedAt,
    confirmedSignature: dto.confirmedSignature,
    confirmedComment: dto.confirmedComment,
    readBackText: dto.readBackText,
    readBackBy: dto.readBackBy,
    readBackAt: dto.readBackAt,
    receivedBy: dto.receivedBy,
    receiveNote: dto.receiveNote,
    status: dto.status ?? STATE_TO_STATUS[state] ?? "pending",
    state: state || undefined,
    notifiedBy: dto.notifiedBy,
    notifiedAt: dto.notifiedAt,
    resolvedAt: dto.resolvedAt,
    resolvedBy: dto.resolvedBy,
    closedAt: dto.closedAt,
    closedBy: dto.closedBy,
    accessionNumber: dto.accessionNumber,
    patientNo: dto.patientNo,
    inpatientNo: dto.inpatientNo,
    outpatientNo: dto.outpatientNo,
    elapsedMin: dto.elapsedMin,
    notifyOverdue: dto.notifyOverdue,
    ackOverdue: dto.ackOverdue,
    timeline: [],
  };
}
