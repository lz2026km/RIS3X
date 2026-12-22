// [v3.0.6.8-32] 主数据池 → API DTO 适配函数
// 把 v27 master pool (1720 实体) + v27 generators (1910 预生成)
// 映射到前端 API client 期望的 DTO 结构
import {
  PATIENT_MASTER,
  DEVICE_MASTER,
  DOCTOR_MASTER,
} from "../../data/master";
import { EXAM_REPORT_PRE, QUALITY_SCORE_PRE } from "../../data/_generators";
import type {
  PatientMaster,
  DeviceMaster,
  DoctorMaster,
  ExamItemMaster,
} from "../../data/master";
import type {
  ExamReportRecord,
  DoctorPerformanceRecord,
  CriticalValueEvent,
  CosignTask,
  RadiologyKPIDaily,
  QualityScoreRecord,
} from "../../data/_generators/medicalDataGen";

// ==================== PatientDto ====================
export interface PatientDto {
  id: string;
  name: string;
  gender: string;
  age: number;
  birthDate: string;
  phone: string;
  idCard: string;
  bloodType: string;
  patientType: string;
  referringDepartment: string;
  referringDoctor: string;
  chiefComplaint: string;
  clinicalDiagnosis: string;
  icd10: string;
  modality: string;
  bodyPart: string;
  examItem: string;
  registeredAt: string;
  examDate: string;
  status: string;
  priority: string;
  isVIP: boolean;
  tags: string[];
}

export function toPatientDto(p: PatientMaster): PatientDto {
  return {
    id: p.id,
    name: p.name,
    gender: p.gender,
    age: p.age,
    birthDate: p.birthDate,
    phone: p.phone,
    idCard: p.idCard,
    bloodType: p.bloodType,
    patientType: p.type,
    referringDepartment: p.referringDepartment,
    referringDoctor: p.referringDoctor,
    chiefComplaint: p.chiefComplaint,
    clinicalDiagnosis: p.clinicalDiagnosis,
    icd10: p.icd10,
    modality: p.modality,
    bodyPart: p.bodyPart,
    examItem: p.examItem,
    registeredAt: p.registeredAt,
    examDate: p.examDate,
    status: p.status,
    priority: p.priority,
    isVIP: p.isVIP,
    tags: p.tags,
  };
}

// ==================== DeviceDto ====================
export interface DeviceDto {
  id: string;
  modality: string;
  brand: string;
  model: string;
  serialNumber: string;
  assetCode: string;
  room: string;
  floor: string;
  building: string;
  purchaseDate: string;
  purchasePrice: number;
  warrantyExpiry: string;
  vendorContact: string;
  tubeCount: number;
  sliceCount: number;
  fieldStrength: number;
  detectorType: string;
  status: string;
  totalScans: number;
  monthlyScans: number;
  avgScanDurationMin: number;
  lastMaintenanceAt: string;
  nextMaintenanceAt: string;
  maintenanceCycle: string;
  totalDowntime: number;
  monthlyDowntime: number;
  imageQualityGrade: string;
  doseComplianceRate: number;
  defectRate: number;
  installedAt: string;
  responsibleEngineer: string;
  responsibleDoctor: string;
  notes: string;
  utilization: number;
}

export function toDeviceDto(d: DeviceMaster): DeviceDto {
  return {
    id: d.id,
    modality: d.modality,
    brand: d.brand,
    model: d.model,
    serialNumber: d.serialNumber,
    assetCode: d.assetCode,
    room: d.room,
    floor: d.floor,
    building: d.building,
    purchaseDate: d.purchaseDate,
    purchasePrice: d.purchasePrice,
    warrantyExpiry: d.warrantyExpiry,
    vendorContact: d.vendorContact,
    tubeCount: d.tubeCount,
    sliceCount: d.sliceCount,
    fieldStrength: d.fieldStrength,
    detectorType: d.detectorType,
    status: d.status,
    totalScans: d.totalScans,
    monthlyScans: d.monthlyScans,
    avgScanDurationMin: d.avgScanDurationMin,
    lastMaintenanceAt: d.lastMaintenanceAt,
    nextMaintenanceAt: d.nextMaintenanceAt,
    maintenanceCycle: d.maintenanceCycle,
    totalDowntime: d.totalDowntime,
    monthlyDowntime: d.monthlyDowntime,
    imageQualityGrade: d.imageQualityGrade,
    doseComplianceRate: d.doseComplianceRate,
    defectRate: d.defectRate,
    installedAt: d.installedAt,
    responsibleEngineer: d.responsibleEngineer,
    responsibleDoctor: d.responsibleDoctor,
    notes: d.notes,
    utilization: Math.round(100 - (d.monthlyDowntime / 720) * 100),
  };
}

// ==================== UserDto ====================
export interface UserDto {
  id: string;
  name: string;
  username: string;
  role: string;
  department: string;
  title: string;
  subspecialty: string;
  yearsOfExperience: number;
  certifications: string[];
  schedule: string;
  monthlyExamCount: number;
  monthlyReportCount: number;
  monthlyCriticalValueCount: number;
  monthlyCosignCount: number;
  annualQCScore: number;
  defectRate: number;
  timelyRate: number;
  joinedAt: string;
  avatar: string;
  isActive: boolean;
}

export function toUserDto(d: DoctorMaster): UserDto {
  return {
    id: d.id,
    name: d.name,
    username: d.id.toLowerCase(),
    role: d.title,
    department: d.department,
    title: d.title,
    subspecialty: d.subspecialty,
    yearsOfExperience: d.yearsOfExperience,
    certifications: d.certifications,
    schedule: d.schedule,
    monthlyExamCount: d.monthlyExamCount,
    monthlyReportCount: d.monthlyReportCount,
    monthlyCriticalValueCount: d.monthlyCriticalValueCount,
    monthlyCosignCount: d.monthlyCosignCount,
    annualQCScore: d.annualQCScore,
    defectRate: d.defectRate as unknown as number,
    timelyRate: d.timelyRate as unknown as number,
    joinedAt: d.joinedAt,
    avatar: d.avatar,
    isActive: d.active,
  };
}

// ==================== ExamDto (从 EXAM_REPORT_PRE) ====================
export interface ExamDto {
  id: string;
  examId: string;
  patientId: string;
  patientName: string;
  gender: string;
  age: number;
  modality: string;
  bodyPart: string;
  status: string;
  priority: string;
  scheduledAt: string;
  patientType: string;
  deviceId: string;
  deviceModel: string;
  doctorId: string;
  contrastUsed: boolean;
  radiationDose: number;
  dlp: number;
  technicianId: string;
  imageCount: number;
  examItem: string;
  examItemName?: string; // 别名 (与 examItem 同值)
  examItemCode: string;
  deviceName?: string; // 别名 (与 deviceModel 同值)
  icd10: string;
  clinicalDiagnosis: string;
  hasCriticalValue: boolean;
  // [v3.0.6.37] 技师工作站/重拍流程透出字段 (EXAM_REPORT_PRE 行上的扩展字段)
  techNotes?: string;
  qcNotes?: string;
  qualityRating?: string;
  retakeCount?: number;
  timeoutVerified?: boolean;
  retakeStatus?: string | null;
  retakeReason?: string | null;
  retakeApprover?: string | null;
  retakeApprovedAt?: string | null;
  retakeRequestNote?: string | null;
}

export function toExamDto(r: ExamReportRecord): ExamDto {
  // [v3.0.6.33-1] 检查行可能只有 id (POST /exams 新建), 不一定有 reportId:
  //   对外主键回退到 id, 保证 GET /exams/:id 返回的实体能继续被 id 引用。
  const row = r as unknown as Record<string, unknown>;
  const examKey = r.reportId ?? (row.id as string | undefined) ?? "";
  // [v3.0.6.36-1] exams 集合有三种行形状 (EXAM_REPORT_PRE / unified-exams /
  //   initialRadiologyExams): 性别/年龄/检查项目/时间等字段名不同, 这里统一归一,
  //   避免书写页 examApi.getById 拿到检查行后性别/年龄为空 (审计 §4.1)。
  const examItemName = (r.examItem ?? row.examItemName ?? "") as string;
  return {
    id: examKey,
    examId: examKey,
    patientId: r.patientId,
    patientName: r.patientName,
    gender: (r.patientGender ?? row.gender ?? "") as string,
    age: Number(r.patientAge ?? row.age ?? 0),
    modality: r.modality,
    bodyPart: r.bodyPart,
    status: r.status,
    priority: r.priority,
    scheduledAt: String(
      r.examAt ?? row.scheduledAt ?? row.examDate ?? row.createdTime ?? "",
    ),
    patientType: String(row.patientType ?? "门诊"),
    deviceId: r.deviceId,
    deviceModel: (r.deviceModel ?? row.deviceName ?? "") as string,
    deviceName: (r.deviceModel ?? row.deviceName ?? "") as string, // 别名 (DicomViewerPage 等老页面用)
    doctorId: (r.reportDoctorId ?? row.radiologistId ?? "") as string,
    contrastUsed:
      r.criticalValueType !== null && r.criticalValueType !== undefined,
    radiationDose: 0,
    dlp: 0,
    technicianId: (r.doctorId ?? row.technologistId ?? "") as string,
    imageCount: Number(row.imageCount ?? row.imagesAcquired ?? 0),
    // [v3.0.6.11-95 Wave 1A 技师工作站] 透出 注释/评级/重拍次数 (重拍登记/PATCH state 落库字段)
    techNotes: (r as unknown as { techNotes?: string }).techNotes,
    qcNotes: (r as unknown as { qcNotes?: string }).qcNotes,
    qualityRating: (r as unknown as { qualityRating?: string }).qualityRating,
    retakeCount: Number(
      (r as unknown as { retakeCount?: number }).retakeCount ?? 0,
    ),
    // [W6] Time-Out 门禁 / 重拍审批状态透出 (前端 start/retake 门禁依赖)
    timeoutVerified: Boolean(
      (r as unknown as { timeoutVerified?: boolean }).timeoutVerified,
    ),
    retakeStatus:
      (r as unknown as { retakeStatus?: string | null }).retakeStatus ?? null,
    retakeReason:
      (r as unknown as { retakeReason?: string | null }).retakeReason ?? null,
    retakeApprover:
      (r as unknown as { retakeApprover?: string | null }).retakeApprover ??
      null,
    retakeApprovedAt:
      (r as unknown as { retakeApprovedAt?: string | null }).retakeApprovedAt ??
      null,
    retakeRequestNote:
      (r as unknown as { retakeRequestNote?: string | null })
        .retakeRequestNote ?? null,
    examItem: examItemName,
    examItemName, // 别名
    examItemCode: (r.examItemCode ?? row.examItemId ?? "") as string,
    icd10: r.icd10,
    clinicalDiagnosis: r.clinicalDiagnosis,
    hasCriticalValue: Boolean(r.hasCriticalValue ?? row.criticalFinding),
  };
}

// ==================== ReportDto ====================
export interface ReportDto {
  id: string;
  reportId: string;
  patientId: string;
  patientName: string;
  examId: string;
  modality: string;
  bodyPart: string;
  status: string;
  state?: string;
  findings: string;
  // [v3.0.6.11-98 Wave 1A P0] 富文本 HTML 持久化透出
  htmlContent?: string;
  diagnosis: string;
  impression: string;
  recommendations: string;
  createdTime: string;
  updatedTime: string;
  doctorId: string;
  // [F-8] 报告医生姓名 (原先只透出工号, 报告检索「医生」列显示成 D002)
  reportDoctorName?: string;
  qualityScore: number;
  reviewerId: string;
  coSignerId: string;
  qcGrade: string;
  defectCount: number;
  icd10: string;
  clinicalDiagnosis: string;
  priority: string;
  hasCriticalValue: boolean;
  rejectReason?: string;
}

// [W6] 报告小写 status → 后端大写 ReportState (toReportDto.state 透出 / 前端幂等门禁)
const REPORT_STATUS_TO_STATE: Record<string, string> = {
  draft: "WRITING",
  pending: "PENDING_ASSIGNMENT",
  submitted: "SUBMITTED",
  inreview: "INITIAL_REVIEW",
  in_review: "INITIAL_REVIEW",
  reviewed: "REVIEWED",
  cosigned: "CO_SIGN_REVIEW",
  signed: "SIGNED",
  published: "PUBLISHED",
  final: "PUBLISHED",
  amended: "AMENDED",
  rejected: "REJECTED",
  withdrawn: "WITHDRAWN",
  cancelled: "WITHDRAWN",
  archived: "ARCHIVED",
};

// [F-8] 医生工号 → 姓名 (报告检索「医生」列需要姓名, 不能只给工号)
const DOCTOR_NAME_BY_ID: Record<string, string> = Object.fromEntries(
  DOCTOR_MASTER.map((d) => [d.id, d.name]),
);

// [v3.0.6.36-1] 报告行 → 真实检查号 (审计 §4.1 解耦):
//   `exams` 同时承载「检查行」与「报告主行」, 真实检查号可能落在不同字段:
//   1. `examId` / `sourceExamId`: 显式检查关联 (POST /reports 带 examId、危急值派生行、检查拆分)
//   2. `id`: 纯检查行 (unified-exams / initialRadiologyExams) 以行 id 为检查主键
//   3. `reportId`: 兜底。EXAM_REPORT_PRE 演示数据只有报告号, 主行确实没有检查号,
//      此时保持旧行为回退报告 id (不伪造检查号), 并保证 examApi.getById 仍能命中所属行。
//   与 cdsHandlers 的 examKey 约定 (examId ?? id ?? reportId) 保持一致。
export function resolveReportExamId(r: ExamReportRecord): string {
  const row = r as unknown as Record<string, unknown>;
  const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  return (
    text(row.examId) ||
    text(row.sourceExamId) ||
    text(row.id) ||
    text(r.reportId)
  );
}

export function toReportDto(
  r: ExamReportRecord,
  q?: QualityScoreRecord,
): ReportDto {
  // [v3.0.6.37] 报告行扩展字段 (由 handlers 写入, 基础 ExamReportRecord 未声明)
  const ext = r as ExamReportRecord & {
    htmlContent?: string;
    rejectReason?: string;
    recommendations?: string;
  };
  return {
    id: r.reportId,
    reportId: r.reportId,
    patientId: r.patientId,
    patientName: r.patientName,
    // [v3.0.6.36-1] 不再折叠为报告 id: 报告与检查号解耦 (id/reportId 字段保持不变)
    examId: resolveReportExamId(r),
    modality: r.modality,
    bodyPart: r.bodyPart,
    status: mapReportStatus(r.status),
    // [W6] 透出后端大写 state (transition 落库或由 status 归一化) — 前端幂等流转门禁依赖
    state:
      (r as unknown as { state?: string }).state ??
      REPORT_STATUS_TO_STATE[String(r.status ?? "").toLowerCase()] ??
      undefined,
    findings: r.findings,
    // [v3.0.6.11-98 Wave 1A P0] 富文本 HTML 持久化透出 (POST/PATCH 存于 exam 行, 随更新回读)
    htmlContent: ext.htmlContent ?? "",
    diagnosis: r.impression,
    impression: r.impression,
    createdTime: r.examAt,
    updatedTime: r.signedAt || r.reviewedAt || r.reportAt,
    doctorId: r.reportDoctorId,
    // [F-8] 透出报告医生姓名 (报告检索「医生」列需要姓名, 不能只给工号)
    reportDoctorName:
      (r as unknown as { reportDoctorName?: string }).reportDoctorName ||
      DOCTOR_NAME_BY_ID[r.reportDoctorId] ||
      "",
    qualityScore: q?.totalScore ?? r.qcScore,
    reviewerId: r.reviewDoctorId || "",
    coSignerId: r.cosignDoctorId || "",
    qcGrade:
      q?.grade ??
      (r.qcScore >= 95
        ? "A+"
        : r.qcScore >= 90
          ? "A"
          : r.qcScore >= 85
            ? "B+"
            : r.qcScore >= 80
              ? "B"
              : r.qcScore >= 75
                ? "C"
                : "D"),
    defectCount: r.defectCount,
    icd10: r.icd10,
    clinicalDiagnosis: r.clinicalDiagnosis,
    priority: r.priority,
    hasCriticalValue: r.hasCriticalValue,
    // [v3.0.6.11-70] P0: 驳回原因透出 (transition → REJECTED 写入)
    rejectReason: ext.rejectReason,
    // [v3.0.6.11-70] P0: 报告正文透出 (所见/诊断/建议)
    recommendations: ext.recommendations ?? "",
  };
}

function mapReportStatus(s: ExamReportRecord["status"]): string {
  const map: Record<string, string> = {
    draft: "草稿",
    submitted: "已提交",
    reviewed: "已审核",
    cosigned: "已双签",
    published: "已发布",
  };
  return map[s] || s;
}

// ==================== 适配批量 ====================
export function adaptAllPatients(): PatientDto[] {
  return PATIENT_MASTER.map(toPatientDto);
}
export function adaptAllDevices(): DeviceDto[] {
  return DEVICE_MASTER.map(toDeviceDto);
}
export function adaptAllUsers(): UserDto[] {
  return DOCTOR_MASTER.map(toUserDto);
}
export function adaptAllExams(): ExamDto[] {
  return EXAM_REPORT_PRE.map(toExamDto);
}
export function adaptAllReports(): ReportDto[] {
  const qMap = new Map<string, QualityScoreRecord>();
  QUALITY_SCORE_PRE.forEach((q) => qMap.set(q.reportId, q));
  return EXAM_REPORT_PRE.map((r) => toReportDto(r, qMap.get(r.reportId)));
}

// ==================== Doctor Performance DTO ====================
export interface DoctorPerformanceDto {
  id: string;
  doctorId: string;
  doctorName: string;
  title: string;
  month: string;
  reportCount: number;
  defectCount: number;
  criticalValueCount: number;
  cosignCount: number;
  avgTAT: number;
  qcScore: number;
  grade: string;
  timelyRate: number;
  defectRate: number;
  radPathMatch: number;
  peerReview: number;
}

export function toDoctorPerformanceDto(
  r: DoctorPerformanceRecord,
): DoctorPerformanceDto {
  return {
    id: r.id,
    doctorId: r.doctorId,
    doctorName: r.doctorName,
    title: r.title,
    month: r.month,
    reportCount: r.reportCount,
    defectCount: r.defectCount,
    criticalValueCount: r.criticalValueCount,
    cosignCount: r.cosignCount,
    avgTAT: r.avgTAT,
    qcScore: r.qcScore,
    grade: r.grade,
    timelyRate: r.timelyRate,
    defectRate: r.defectRate,
    radPathMatch: r.radPathMatch,
    peerReview: r.peerReview,
  };
}

// ==================== Daily KPI DTO ====================
export interface DailyKpiDto {
  date: string;
  examCount: number;
  reportCount: number;
  criticalCount: number;
  cosignCount: number;
  avgTAT: number;
  defectCount: number;
  qcAvgScore: number;
  byModality: Record<string, number>;
  topDevices: { deviceId: string; count: number }[];
}

export function toDailyKpiDto(k: RadiologyKPIDaily): DailyKpiDto {
  return {
    date: k.date,
    examCount: k.examCount,
    reportCount: k.reportCount,
    criticalCount: k.criticalCount,
    cosignCount: k.cosignCount,
    avgTAT: k.avgTAT,
    defectCount: k.defectCount,
    qcAvgScore: k.qcAvgScore,
    byModality: k.byModality,
    topDevices: k.topDevices,
  };
}

// ==================== Critical Event DTO ====================
export interface CriticalEventDto {
  id: string;
  patientId: string;
  patientName: string;
  patientAge: number;
  patientGender: string;
  modality: string;
  examItem: string;
  category: string;
  value: string;
  valueType: string;
  discoveredAt: string;
  notifiedAt: string;
  acknowledgedAt: string;
  processedAt: string;
  closedAt: string | null;
  discoverDoctorId: string;
  notifyDoctorId: string;
  receiverDoctorId: string;
  clinicalDoctorId: string;
  status: string;
  notifyDurationMin: number;
  ackDurationMin: number;
  processDurationMin: number;
  totalDurationMin: number;
  slaMet: boolean;
  outcome: string | null;
  notes: string;
}

export function toCriticalEventDto(c: CriticalValueEvent): CriticalEventDto {
  return {
    id: c.id,
    patientId: c.patientId,
    patientName: c.patientName,
    patientAge: c.patientAge,
    patientGender: c.patientGender,
    modality: c.modality,
    examItem: c.examItem,
    category: c.category,
    value: c.value,
    valueType: c.valueType,
    discoveredAt: c.discoveredAt,
    notifiedAt: c.notifiedAt,
    acknowledgedAt: c.acknowledgedAt,
    processedAt: c.processedAt,
    closedAt: c.closedAt,
    discoverDoctorId: c.discoverDoctorId,
    notifyDoctorId: c.notifyDoctorId,
    receiverDoctorId: c.receiverDoctorId,
    clinicalDoctorId: c.clinicalDoctorId,
    status: c.status,
    notifyDurationMin: c.notifyDurationMin,
    ackDurationMin: c.ackDurationMin,
    processDurationMin: c.processDurationMin,
    totalDurationMin: c.totalDurationMin,
    slaMet: c.slaMet,
    outcome: c.outcome,
    notes: c.notes,
  };
}

// ==================== Cosign Task DTO ====================
export interface CosignTaskDto {
  id: string;
  reportId: string;
  patientId: string;
  patientName: string;
  modality: string;
  bodyPart: string;
  triggerReason: string;
  priority: string;
  authorId: string;
  authorName: string;
  cosignerId: string;
  cosignerName: string;
  submittedAt: string;
  cosignedAt: string | null;
  deadline: string;
  slaMinutes: number;
  elapsedMinutes: number;
  overdue: boolean;
  status: string;
  rejectReason: string | null;
  reminderCount: number;
  complexity: string;
  triggerDetails: string;
}

export function toCosignTaskDto(c: CosignTask): CosignTaskDto {
  return {
    id: c.id,
    reportId: c.reportId,
    patientId: c.patientId,
    patientName: c.patientName,
    modality: c.modality,
    bodyPart: c.bodyPart,
    triggerReason: c.triggerReason,
    priority: c.priority,
    authorId: c.authorId,
    authorName: c.authorName,
    cosignerId: c.cosignerId,
    cosignerName: c.cosignerName,
    submittedAt: c.submittedAt,
    cosignedAt: c.cosignedAt,
    deadline: c.deadline,
    slaMinutes: c.slaMinutes,
    elapsedMinutes: c.elapsedMinutes,
    overdue: c.overdue,
    status: c.status,
    rejectReason: c.rejectReason,
    reminderCount: c.reminderCount,
    complexity: c.complexity,
    triggerDetails: c.triggerDetails,
  };
}

// ==================== ExamItem DTO ====================
export interface ExamItemDto {
  code: string;
  name: string;
  modality: string;
  category: string;
  bodyPart: string;
  avgDurationMin: number;
  priceRMB: number;
  contrastAgent: string | null;
  contrastVolume: string | null;
  sliceThickness: string;
  reportTAT: number;
}

export function toExamItemDto(e: ExamItemMaster): ExamItemDto {
  return {
    code: e.code,
    name: e.name,
    modality: e.modality,
    category: e.category,
    bodyPart: e.bodyPart,
    avgDurationMin: e.avgDurationMin,
    priceRMB: e.priceRMB,
    contrastAgent: e.contrastAgent,
    contrastVolume: e.contrastVolume,
    sliceThickness: e.sliceThickness,
    reportTAT: e.reportTAT,
  };
}
