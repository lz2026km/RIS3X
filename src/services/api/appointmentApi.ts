import { api } from "./client";

// [G005 Wave1B P1] 预约 API — CRUD 真实; rules/waitlist/reminders/reschedules/cancellations 已补
// (appointments.controller, Device/Appointment 派生 + seed), MSW 标注已更新。
export interface AppointmentDto {
  id: string;
  patientName: string;
  patientId: string;
  modality: string;
  bodyPart?: string;
  startAt: string;
  endAt: string;
  deviceId: string;
  deviceName: string;
  room?: string;
  priority: "ROUTINE" | "URGENT" | "STAT";
  note?: string;
  referringDoctor?: string;
  state:
    | "SCHEDULED"
    | "CONFIRMED"
    | "REGISTERED"
    | "CHECKED_IN"
    | "IN_PROGRESS"
    | "COMPLETED"
    | "CANCELLED"
    | "NO_SHOW";
  createdById: string;
  createdAt?: string;
  updatedAt?: string;
  // ===== [W5] 资源与安全字段 (可选) =====
  roomId?: string;
  roomName?: string;
  technicianId?: string;
  technicianName?: string;
  durationMin?: number;
  bufferMin?: number;
  prepInstruction?: string;
  consentRequired?: boolean;
  insuranceType?: string;
  insurancePreAuthNo?: string;
  greenChannel?: boolean;
  waitlistSeq?: number;
  rescheduleOf?: string;
  weightKg?: number;
  heightCm?: number;
  allergyHistory?: string;
  pregnant?: boolean;
  renalFunction?: string;
  contrastAgent?: boolean;
  clinicalIndication?: string;
  // [v3.0.6.20-5D] 开单/身份/取消恢复字段
  idCard?: string;
  gender?: "MALE" | "FEMALE" | "OTHER";
  referringDept?: string;
  laterality?: string;
  accessionNumber?: string;
  scheduledAt?: string;
  cancelledFromState?: string | null;
}

// ===== [W5] 资源/冲突/提醒/失约/绿色通道 DTO =====
export interface RoomDto {
  id?: string;
  name: string;
  modality: string;
  location?: string;
  maxPerSlot?: number;
  openTime?: string;
  closeTime?: string;
  status?: "ACTIVE" | "MAINTENANCE" | "CLOSED";
}

export interface TechnicianDto {
  id: string;
  name: string;
  modality: string;
  status: string;
  shiftStart: string;
  shiftEnd: string;
}

export type ConflictType =
  | "DEVICE"
  | "ROOM"
  | "TECHNICIAN"
  | "PATIENT"
  | "SLOT_CAPACITY"
  | "WORKING_HOURS"
  | "MAINTENANCE"
  | "SHIFT";

export interface AppointmentConflictDto {
  type: ConflictType;
  severity: "ERROR" | "WARN";
  resource: string;
  message: string;
  conflictingId?: string;
}

export interface ConflictCheckResultDto {
  conflicts: AppointmentConflictDto[];
  blocked: boolean;
}

export interface SlotCapacityDto {
  slot: string;
  count: number;
  max: number;
  full: boolean;
}

export interface WaitlistEntryDto {
  id: string;
  patientName: string;
  patientId?: string;
  phone: string;
  examItemName: string;
  modality: string;
  preferredDate: string;
  preferredTime: string;
  priority: string;
  seq?: number;
  status?: string;
  notified: boolean;
  addedAt: string;
}

export type ReminderChannelDto = "SMS" | "WECHAT" | "PHONE";

export interface ReminderPlanDto {
  id: string;
  appointmentId?: string | null;
  patientName: string;
  phone: string;
  channel: ReminderChannelDto;
  scheduledAt: string;
  status: string;
  template: string;
  message: string;
  sentAt?: string | null;
}

export interface NoShowRecordDto {
  id: string;
  appointmentId: string;
  patientName?: string;
  modality?: string;
  scheduledAt?: string;
  thresholdMin: number;
  markedAt: string;
  status: string;
}

export interface GreenChannelReservationDto {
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
  priority: "STAT";
  greenChannel: true;
}

export interface AppointmentListParams {
  skip?: number;
  take?: number;
  state?: string;
  deviceId?: string;
  dateFrom?: string;
  dateTo?: string;
  // [W2-4] 按患者过滤 (患者详情 360 时间线)
  patientId?: string;
}

export interface WaitlistPatientDto {
  id: string;
  patientName: string;
  phone: string;
  examItemName: string;
  modality: string;
  preferredDate: string;
  preferredTime: string;
  priority: string;
  addedAt: string;
  notified: boolean;
}

export interface ReminderRecordDto {
  id: string;
  patientName: string;
  phone: string;
  examType: string;
  examDate: string;
  examTime: string;
  reminderTime: string;
  channel: string;
  status: string;
  responseTime: string;
}

export interface RescheduleRecordDto {
  id: string;
  patientName: string;
  phone: string;
  examType: string;
  originalDate: string;
  originalTime: string;
  newDate: string;
  newTime: string;
  reason: string;
  operateTime: string;
}

export interface CancellationRecordDto {
  id: string;
  patientName: string;
  phone: string;
  examType: string;
  cancelTime: string;
  reason: string;
  rebooked: string;
}

// [G005 W4B] 检查号解析结果 (GET /appointments/accession/parse)
export interface AccessionParseResultDto {
  valid: boolean;
  modality?: string;
  year?: number;
  seq?: number;
  check?: string;
}

// [v3.0.6.20-5D] 独立申请单 (开单 → 预约 → 到检/登记)
export interface ExamOrderDto {
  id: string;
  tenantId?: string;
  patientId: string;
  patientName?: string;
  patient?: {
    id: string;
    name: string;
    gender?: string;
    birthDate?: string | null;
    idCard?: string | null;
    phone?: string | null;
  } | null;
  accessionNumber?: string | null;
  referringDept: string;
  referringDoctor: string;
  clinicalIndication: string;
  modality: string;
  bodyPart: string;
  laterality?: string | null;
  priority: "ROUTINE" | "URGENT" | "STAT" | string;
  isContrast: boolean;
  status: "PENDING" | "SCHEDULED" | "REGISTERED" | "CANCELLED" | string;
  appointmentId?: string | null;
  examId?: string | null;
  createdBy: string;
  cancelledBy?: string | null;
  cancelledAt?: string | null;
  cancelReason?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateExamOrderInput {
  patientId: string;
  referringDept: string;
  referringDoctor: string;
  clinicalIndication: string;
  modality: string;
  bodyPart: string;
  laterality?: "LEFT" | "RIGHT" | "BILATERAL" | "NONE" | "NA";
  priority?: "ROUTINE" | "URGENT" | "STAT";
  isContrast?: boolean;
  accessionNumber?: string;
}

export interface ScheduleExamOrderInput {
  deviceId: string;
  deviceName?: string;
  startAt: string;
  endAt?: string;
  durationMin?: number;
  roomId?: string;
  technicianId?: string;
}

export interface AppointmentRulesDto {
  id?: string;
  deviceId: string;
  deviceName: string;
  modality?: string;
  maxDailyAppointments: number;
  maxPerTimeSlot: number;
  minAdvanceDays: number;
  maxAdvanceDays: number;
  noShowPenalty: number;
  enabled: boolean;
  openTime?: string;
  closeTime?: string;
  source?: "db" | "default";
}

export const appointmentApi = {
  // [W4] 列表归一化: api.getList → 消费方始终拿到 { items, total }
  //   (兼容 Nest 查询分页与 MSW 裸数组 { success, data: [...] } 两种响应形状)
  list: (params?: AppointmentListParams) => {
    const query = new URLSearchParams();
    if (params?.skip != null) query.set("skip", String(params.skip));
    if (params?.take != null) query.set("take", String(params.take));
    if (params?.state) query.set("state", params.state);
    if (params?.deviceId) query.set("deviceId", params.deviceId);
    if (params?.dateFrom) query.set("dateFrom", params.dateFrom);
    if (params?.dateTo) query.set("dateTo", params.dateTo);
    if (params?.patientId) query.set("patientId", params.patientId);
    const qs = query.toString();
    return api.getList<AppointmentDto>(`/appointments${qs ? "?" + qs : ""}`);
  },

  /** @deprecated v3.0.6.11-100 unused — 无页面引用，仅供 API 兼容保留 */
  getById: (id: string) => api.get<AppointmentDto>(`/appointments/${id}`),

  create: (
    data: Omit<AppointmentDto, "id" | "state" | "createdAt" | "updatedAt">,
  ) => api.post<AppointmentDto>("/appointments", data),

  update: (
    id: string,
    data: Partial<
      Pick<
        AppointmentDto,
        | "state"
        | "startAt"
        | "endAt"
        | "note"
        | "deviceId"
        | "roomId"
        | "technicianId"
        | "rescheduleOf"
      >
    > & { rescheduleReason?: string },
  ) => api.patch<AppointmentDto>(`/appointments/${id}`, data),

  cancel: (id: string, reason?: string) =>
    api.delete<void>(
      `/appointments/${id}${reason ? `?reason=${encodeURIComponent(reason)}` : ""}`,
    ),

  getRules: () => api.get<AppointmentRulesDto[]>("/appointments/rules"),

  createRule: (data: AppointmentRulesDto) =>
    api.post<AppointmentRulesDto>("/appointments/rules", data),

  updateRule: (id: string, data: Partial<AppointmentRulesDto>) =>
    api.patch<AppointmentRulesDto>(`/appointments/rules/${id}`, data),

  deleteRule: (id: string) => api.delete<void>(`/appointments/rules/${id}`),

  getWaitlist: () => api.get<WaitlistPatientDto[]>("/appointments/waitlist"),

  getReminderRecords: () =>
    api.get<ReminderRecordDto[]>("/appointments/reminders"),

  getRescheduleRecords: (source?: "seed") =>
    api.get<RescheduleRecordDto[]>(
      `/appointments/reschedules${source ? `?source=${source}` : ""}`,
    ),

  // [G005 W4B] 改期历史 (结构化, GET /appointments/reschedule-history)
  getRescheduleHistory: (source?: "seed") =>
    api.get<RescheduleRecordDto[]>(
      `/appointments/reschedule-history${source ? `?source=${source}` : ""}`,
    ),

  getCancellationRecords: (source?: "seed") =>
    api.get<CancellationRecordDto[]>(
      `/appointments/cancellations${source ? `?source=${source}` : ""}`,
    ),

  // ===== [W5] 资源模型 =====
  getRooms: () => api.get<RoomDto[]>("/appointments/rooms"),

  createRoom: (data: RoomDto) => api.post<RoomDto>("/appointments/rooms", data),

  updateRoom: (id: string, data: Partial<RoomDto>) =>
    api.patch<RoomDto>(`/appointments/rooms/${id}`, data),

  deleteRoom: (id: string) => api.delete<void>(`/appointments/rooms/${id}`),

  getTechnicians: (modality?: string) =>
    api.get<TechnicianDto[]>(
      `/appointments/technicians${modality ? `?modality=${encodeURIComponent(modality)}` : ""}`,
    ),

  getSlotCapacity: (params: {
    date?: string;
    deviceId?: string;
    roomId?: string;
  }) => {
    const q = new URLSearchParams();
    if (params.date) q.set("date", params.date);
    if (params.deviceId) q.set("deviceId", params.deviceId);
    if (params.roomId) q.set("roomId", params.roomId);
    const qs = q.toString();
    return api.get<SlotCapacityDto[]>(
      `/appointments/slots/capacity${qs ? "?" + qs : ""}`,
    );
  },

  // ===== [W5] 冲突预检 =====
  checkConflicts: (
    data: Partial<AppointmentDto> & {
      id?: string;
      startAt: string;
      endAt: string;
    },
  ) => api.post<ConflictCheckResultDto>("/appointments/check-conflicts", data),

  // ===== [W5] 等候队列 =====
  addWaitlist: (data: {
    patientName: string;
    modality: string;
    patientId?: string;
    phone?: string;
    bodyPart?: string;
    priority?: string;
    preferredDate?: string;
    preferredTime?: string;
  }) => api.post<WaitlistEntryDto>("/appointments/waitlist", data),

  getNextWaitlist: () =>
    api.get<WaitlistEntryDto | null>("/appointments/waitlist/next"),

  assignWaitlist: (
    id: string,
    data?: { appointmentId?: string; deviceId?: string; startAt?: string },
  ) => api.post<WaitlistEntryDto>(`/appointments/waitlist/${id}/assign`, data),

  // ===== [W5] 提醒计划 =====
  getReminderPlans: () =>
    api.get<ReminderPlanDto[]>("/appointments/reminder-plans"),

  createReminderPlan: (data: {
    appointmentId?: string;
    patientName: string;
    phone?: string;
    channel: ReminderChannelDto;
    scheduledAt: string;
    template?: string;
  }) => api.post<ReminderPlanDto>("/appointments/reminder-plans", data),

  fireReminderPlan: (id: string) =>
    api.post<ReminderPlanDto>(`/appointments/reminder-plans/${id}/fire`),

  fireDueReminders: () =>
    api.post<ReminderPlanDto[]>("/appointments/reminder-plans/fire-due"),

  getReminderTemplates: () =>
    api.get<Array<{ channel: ReminderChannelDto; template: string }>>(
      "/appointments/reminder-templates",
    ),

  // ===== [W5] 失约管理 =====
  getNoShowList: () => api.get<NoShowRecordDto[]>("/appointments/no-show"),

  scanNoShow: (thresholdMin?: number) =>
    api.post<{ scanned: number; marked: string[] }>(
      `/appointments/no-show/scan${thresholdMin != null ? `?thresholdMin=${thresholdMin}` : ""}`,
    ),

  markNoShow: (id: string) =>
    api.post<NoShowRecordDto>(`/appointments/no-show/${id}`),

  restoreNoShow: (id: string) =>
    api.post<NoShowRecordDto>(`/appointments/no-show/${id}/restore`),

  // ===== [W5] 急诊绿色通道 =====
  getGreenChannel: () =>
    api.get<GreenChannelReservationDto[]>("/appointments/green-channel"),

  createGreenChannel: (data: {
    patientName: string;
    patientId?: string;
    modality: string;
    bodyPart?: string;
    deviceId: string;
    deviceName?: string;
    roomId?: string;
    technicianId?: string;
    createdById?: string;
    startAt?: string;
  }) =>
    api.post<GreenChannelReservationDto>("/appointments/green-channel", data),

  // ===== [W5] 编号策略 / 审计 =====
  nextAccession: (modality: string, year?: number) =>
    api.get<{ accessionNumber: string }>(
      `/appointments/accession/next?modality=${encodeURIComponent(modality)}${year != null ? `&year=${year}` : ""}`,
    ),

  // [v3.0.6.20-5D] 预览检查号 (只读号池, 不消耗)
  peekAccession: (modality: string, year?: number) =>
    api.get<{ accessionNumber: string }>(
      `/appointments/accession/peek?modality=${encodeURIComponent(modality)}${year != null ? `&year=${year}` : ""}`,
    ),

  // [v3.0.6.20-5D] 恢复已取消预约
  restore: (id: string) =>
    api.post<AppointmentDto>(`/appointments/${id}/restore`),

  // ===== [v3.0.6.20-5D] 独立申请单 =====
  listExamOrders: (params?: {
    skip?: number;
    take?: number;
    status?: string;
    patientId?: string;
    modality?: string;
  }) => {
    const query = new URLSearchParams();
    if (params?.skip != null) query.set("skip", String(params.skip));
    if (params?.take != null) query.set("take", String(params.take));
    if (params?.status) query.set("status", params.status);
    if (params?.patientId) query.set("patientId", params.patientId);
    if (params?.modality) query.set("modality", params.modality);
    const qs = query.toString();
    return api.getList<ExamOrderDto>(`/exam-orders${qs ? "?" + qs : ""}`);
  },

  createExamOrder: (data: CreateExamOrderInput) =>
    api.post<ExamOrderDto>("/exam-orders", data),

  getExamOrder: (id: string) => api.get<ExamOrderDto>(`/exam-orders/${id}`),

  updateExamOrder: (
    id: string,
    data: Partial<Omit<CreateExamOrderInput, "patientId" | "accessionNumber">>,
  ) => api.patch<ExamOrderDto>(`/exam-orders/${id}`, data),

  cancelExamOrder: (id: string, reason?: string) =>
    api.post<ExamOrderDto>(`/exam-orders/${id}/cancel`, { reason }),

  scheduleExamOrder: (id: string, data: ScheduleExamOrderInput) =>
    api.post<ExamOrderDto>(`/exam-orders/${id}/schedule`, data),

  // [G005 W4B] 解析检查号 → 结构化字段 (GET /appointments/accession/parse)
  parseAccession: (accession: string) =>
    api.get<AccessionParseResultDto>(
      `/appointments/accession/parse?accession=${encodeURIComponent(accession)}`,
    ),

  getAudit: (appointmentId?: string) =>
    api.get<
      Array<{
        id: string;
        appointmentId: string;
        action: string;
        actorId: string | null;
        at: string;
      }>
    >(
      `/appointments/audit${appointmentId ? `?appointmentId=${encodeURIComponent(appointmentId)}` : ""}`,
    ),
};
