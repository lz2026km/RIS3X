import { api } from "./client";
import type { ApiResponse } from "./types";

export type NotificationMethod =
  "PHONE" | "SMS" | "SYSTEM" | "EMAIL" | "WECHAT" | "DINGTALK";

export interface CriticalValueDto {
  id: string;
  examId?: string;
  reportId?: string;
  patientName: string;
  patientId?: string;
  patientGender?: string;
  patientAge?: number;
  examItem?: string;
  accessionNumber?: string;
  finding: string;
  description?: string;
  severity: string;
  category?: string;
  method?: string;
  state?: string;
  status: string;
  triggeredAt: string;
  notifiedAt?: string;
  notifiedBy?: string;
  voiceCalledAt?: string;
  voiceCalledBy?: string;
  acknowledgedAt?: string;
  ackedAt?: string;
  ackedBy?: string;
  confirmedBy?: string;
  confirmedAt?: string;
  confirmedSignature?: string;
  confirmedComment?: string;
  readBackText?: string;
  readBackBy?: string;
  readBackAt?: string;
  receivedBy?: string;
  receiveNote?: string;
  resolvedAt?: string;
  resolvedBy?: string;
  closedAt?: string;
  closedBy?: string;
  escalatedAt?: string;
  escalatedTo?: string;
  doctorId?: string;
  notifiedTo?: string;
  notificationMethod?: NotificationMethod;
  createdAt?: string;
  updatedAt?: string;
  examItemName?: string;
  modality?: string;
  bodyPart?: string;
  patientNo?: string;
  inpatientNo?: string;
  outpatientNo?: string;
  elapsedMin?: number;
  notifyOverdue?: boolean;
  ackOverdue?: boolean;
}

export interface CriticalStatsDto {
  total: number;
  pending: number;
  notified: number;
  acknowledged: number;
  receipted: number;
  resolved: number;
  escalated: number;
  todayCount: number;
}

// [v3.0.6.11-105 Wave 1B] 国标 13 类危急值诊断字典
export interface NationalDiagnosisDto {
  code: string;
  name: string;
  category: string;
  isNational: boolean;
}

export interface NationalDiagnosesResult {
  items: NationalDiagnosisDto[];
  total: number;
  nationalCount: number;
  standard: string;
  generatedAt: string;
}

export interface CriticalRqiDetailDto {
  criticalId: string;
  patientId?: string;
  patientName?: string;
  diagnosisCode: string;
  diagnosisName: string;
  foundAt: string;
  notifiedAt?: string;
  notifiedBy?: string;
  receivedBy?: string;
  receiveNote?: string;
  notifyMinutes?: number;
  within10Min: boolean;
  signatureComplete: boolean;
}

export interface CriticalRqiStatsDto {
  months: number;
  windowStart: string;
  standard: string;
  deadlineMin: number;
  source: "db" | "seed";
  nationalTotal: number;
  within10MinCount: number;
  overdueCount: number;
  completionRate: number;
  details: CriticalRqiDetailDto[];
  signatureIntegrity: {
    total: number;
    notifiedAtCount: number;
    notifiedByCount: number;
    receivedByCount: number;
    receiveNoteCount: number;
    completeCount: number;
    completenessRate: number;
  };
}

// [G005 contract] 后端 GET /criticals 返回 { items, total } (MSW 旧 handler 为裸数组);
//   统一归一化为 { items, total }。
export interface CriticalListPayload {
  items: CriticalValueDto[];
  total: number;
}

// 后端 CriticalState (大写枚举) → 前端 lowercase status (状态机/页面兼容; MSW 旧数据已带 status)
const CRITICAL_STATE_TO_STATUS: Record<string, string> = {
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

function normalizeCritical(dto: CriticalValueDto): CriticalValueDto {
  const state = String(dto?.state ?? "").toUpperCase();
  return {
    ...dto,
    status:
      dto?.status ??
      CRITICAL_STATE_TO_STATUS[state] ??
      (state ? state.toLowerCase() : "pending"),
  };
}

const STATUS_TO_CRITICAL_STATE: Record<string, string> = {
  pending: "FOUND",
  notified: "NOTIFIED",
  voice_called: "VOICE_CALLED",
  acknowledged: "ACKNOWLEDGED",
  receipted: "RECEIPTED",
  resolving: "RESOLVING",
  resolved: "RESOLVED",
  closed_loop: "CLOSED_LOOP",
  escalated: "ESCALATED",
  cancelled: "CANCELLED",
};

/** 从 DTO 归一化出后端大写状态 (兼容旧 lowercase status) */
export function criticalStateOf(dto?: CriticalValueDto | null): string {
  const raw = String(dto?.state ?? "").toUpperCase();
  if (CRITICAL_STATE_TO_STATUS[raw]) return raw;
  const byStatus =
    STATUS_TO_CRITICAL_STATE[String(dto?.status ?? "").toLowerCase()];
  return byStatus ?? (raw || "FOUND");
}

// [W1-C 去重] GET/PATCH /criticals/:id 单一实现 (getById/update/流转链共用)
function fetchCriticalById(id: string) {
  return api.get<CriticalValueDto>(`/criticals/${id}`);
}

/**
 * [v3.0.6.17-4] 单步状态推进: 一次 PATCH 只提交一个合法目标态, 不自动补齐中间态。
 * 非法跳转由后端状态机返回 400, 前端如实展示错误。
 */
function patchCriticalState(
  id: string,
  state: string,
  extra?: Record<string, unknown>,
): Promise<ApiResponse<CriticalValueDto>> {
  return api.patch<CriticalValueDto>(`/criticals/${id}`, { state, ...extra });
}

export interface CriticalReceiptInput {
  /** 接收人复述危急值原文 (后端必填, 关键数值须一致; 缺失返回 400) */
  readBackText?: string;
  signature?: string;
  comment?: string;
  receiveNote?: string;
  /** @deprecated 操作人由后端 JWT 决定; 仅为旧调用方兼容保留 */
  confirmedBy?: string;
}

export const criticalApi = {
  // [W4] 列表归一化: 改用 api.getList (兼容 { items, total } 与裸数组), 再叠加 state→status 归一
  list: async (params?: {
    skip?: number;
    take?: number;
    state?: string;
    severity?: string;
    dateFrom?: string;
    dateTo?: string;
    patientId?: string;
  }) => {
    const searchParams = new URLSearchParams();
    if (params) {
      if (params.skip !== undefined)
        searchParams.set("skip", String(params.skip));
      if (params.take !== undefined)
        searchParams.set("take", String(params.take));
      if (params.state) searchParams.set("state", params.state);
      if (params.severity) searchParams.set("severity", params.severity);
      if (params.dateFrom) searchParams.set("dateFrom", params.dateFrom);
      if (params.dateTo) searchParams.set("dateTo", params.dateTo);
      if (params.patientId) searchParams.set("patientId", params.patientId);
    }
    const qs = searchParams.toString();
    const res = await api.getList<CriticalValueDto>(
      `/criticals${qs ? `?${qs}` : ""}`,
    );
    const items = res.data?.items ?? [];
    return {
      ...res,
      data: {
        items: items.map(normalizeCritical),
        total: res.data?.total ?? items.length,
      },
    };
  },

  getById: (id: string) => fetchCriticalById(id),

  // [G005 Wave 8] 报告→危急值反向引用: 按报告查询关联危急值 (级别/状态/时间)
  forReport: (reportId: string) =>
    api.get<{ reportId: string; items: CriticalValueDto[]; total: number }>(
      `/criticals/for-report/${encodeURIComponent(reportId)}`,
    ),

  create: (data: {
    examId?: string;
    description: string;
    severity?: string;
    method?: string;
    reportId?: string;
  }) => api.post<CriticalValueDto>("/criticals", data),

  update: (
    id: string,
    data: {
      description?: string;
      severity?: string;
      state?: string;
      notifiedTo?: string;
      readBackText?: string;
      receiveNote?: string;
    },
  ) => api.patch<CriticalValueDto>(`/criticals/${id}`, data),

  delete: (id: string) => api.delete(`/criticals/${id}`),

  // 操作人由后端从 JWT 推导, calledBy 仅为兼容旧客户端的可选字段
  voiceCall: (
    id: string,
    data: { phoneNumber: string; note?: string; calledBy?: string },
  ) => api.post<CriticalValueDto>(`/criticals/${id}/voice-call`, data),

  clinicalReceipt: (id: string, data: CriticalReceiptInput) =>
    api.post<CriticalValueDto>(`/criticals/${id}/clinical-receipt`, data),

  // 单步推进 (每一步由 UI 明确按钮触发, 后端状态机校验)
  acknowledge: (id: string) => patchCriticalState(id, "ACKNOWLEDGED"),

  resolving: (id: string) => patchCriticalState(id, "RESOLVING"),

  resolve: (id: string) => patchCriticalState(id, "RESOLVED"),

  closeLoop: (id: string) => patchCriticalState(id, "CLOSED_LOOP"),

  cancel: (id: string) => patchCriticalState(id, "CANCELLED"),

  notify: (
    id: string,
    method?: NotificationMethod,
    extra?: {
      patientName?: string;
      patientId?: string;
      category?: string;
      finding?: string;
      recipientName?: string;
      recipientDept?: string;
      recipientPhone?: string;
    },
  ) =>
    api.post<{ id: string; status?: string; count?: number }>(
      "/criticals/notify",
      { criticalId: id, channels: method ? [method] : ["SYSTEM"], ...extra },
    ),

  escalate: (id: string, to: string, reason: string) =>
    api.post<{ id: string }>("/criticals/escalate", {
      criticalId: id,
      reason,
      newRecipients: [{ name: to, dept: "", phone: "" }],
    }),

  listHistory: (criticalId: string) =>
    api.get<unknown[]>(`/criticals/${criticalId}/history`),

  // [G005-P0] 5 步工作流记录 (criticalValue + 通知记录聚合, 后端 /criticals/value5step/list)
  getValue5StepList: () =>
    api.get<{ items: unknown[]; total: number }>("/criticals/value5step/list"),

  runEscalationChain: (eventId: string) =>
    api.post<{
      chain: unknown;
      nodesTriggered: Array<{
        level: number;
        role: string;
        doctor: string;
        smsResults: number;
        voiceResults: number;
      }>;
    }>(`/criticals/${eventId}/escalation-chain`),

  getStats: () => api.get<CriticalStatsDto>("/criticals/stats"),

  // [v3.0.6.11-105 Wave 1B] 国标 13 类危急值诊断字典
  getNationalDiagnoses: () =>
    api.get<NationalDiagnosesResult>("/criticals/national-diagnoses"),

  // [v3.0.6.11-105 Wave 1B] 国标口径 RQI 统计 (10 分钟通报完成率 + 署名完整性)
  getRqiStats: (months = 1) =>
    api.get<CriticalRqiStatsDto>(`/criticals/rqi-stats?months=${months}`),
};
