import { api } from "./client";
import type {
  ClinicalProfileDto,
  RegistrationPatientDto,
} from "../../types/dto";

export type {
  ClinicalProfileDto,
  RegistrationPatientDto,
} from "../../types/dto";

export interface ScanResultDto {
  query: string;
  type: string;
  matched: RegistrationPatientDto | null;
  candidates: RegistrationPatientDto[];
  source: "db" | "seed";
  scannedAt: string;
}

export interface PrepItemDto {
  key: string;
  label: string;
  required: boolean;
  checked: boolean;
}

export interface PrepConfirmResultDto {
  visitId: string;
  items: PrepItemDto[];
  allRequiredChecked: boolean;
  pendingKeys: string[];
  confirmedBy?: string;
  confirmedAt: string;
}

export interface ConsentRecordDto {
  id: string;
  visitId: string;
  examId?: string;
  patientId?: string;
  consentType: string;
  procedure: string;
  agreed: boolean;
  signedBy?: string;
  witnessName?: string;
  signedAt: string;
  status: "signed" | "refused" | "pending";
}

export interface ChargeItemDto {
  code: string;
  name: string;
  category: string;
  unitPrice: number;
  quantity: number;
  amount: number;
  insuranceEligible: boolean;
  voided?: boolean;
}

export interface ChargeDto {
  visitId: string;
  visitNumber: string;
  patientId: string;
  patientName: string;
  items: ChargeItemDto[];
  totalAmount: number;
  insuranceAmount: number;
  selfPayAmount: number;
  paidAmount: number;
  refundedAmount?: number;
  balance: number;
  status: "UNPAID" | "PARTIAL" | "PAID";
  paymentOrderId?: string;
  updatedAt: string;
}

export interface PayResultDto extends ChargeDto {
  method: string;
  paidAt: string;
  operator?: string;
}

export interface RegisterRequestDto {
  appointmentId?: string;
  examId?: string;
  patientId: string;
  prepConfirmed?: boolean;
  consent?: boolean;
  paymentId?: string;
}

export interface RegisterResultDto {
  alreadyRegistered: boolean;
  patientId: string;
  patientName?: string;
  appointmentId?: string;
  appointmentState?: string;
  examId?: string;
  examState?: string;
  accessionNumber?: string;
  registrationNo: string;
  visitId: string;
  registeredAt: string;
  operatorId?: string;
}

export interface RegistrationCandidateAppointmentDto {
  id: string;
  examId?: string;
  accessionNumber?: string;
  modality: string;
  bodyPart?: string;
  scheduledAt?: string;
  state: string;
  priority?: string;
}

export interface RegistrationCandidateExamDto {
  id: string;
  accessionNumber: string;
  modality: string;
  bodyPart: string;
  scheduledAt?: string;
  state: string;
}

export interface RegistrationCandidatesDto {
  patientId: string;
  appointments: RegistrationCandidateAppointmentDto[];
  exams: RegistrationCandidateExamDto[];
  source: "db" | "seed" | "unavailable";
}

export interface RegistrationClinicalProfileDto extends ClinicalProfileDto {
  implantHistory?: string;
  source?: "db" | "unknown" | "seed";
}

export const registrationApi = {
  // 扫码 / 检索 (条码 / 二维码 / 身份证号 / EMPI / 手机号)
  scan: (code: string, type?: string) => {
    const q = new URLSearchParams({ code });
    if (type) q.set("type", type);
    return api.get<ScanResultDto>(`/registration/scan?${q.toString()}`);
  },

  // 本次可登记的真实预约 / 检查
  getCandidates: (patientId: string) =>
    api.get<RegistrationCandidatesDto>(
      `/registration/candidates?patientId=${encodeURIComponent(patientId)}`,
    ),

  // 完成登记 (预约 REGISTERED / 检查 ARRIVED)
  register: (body: RegisterRequestDto) =>
    api.post<RegisterResultDto>("/registration/register", body),

  // 结构化临床档案
  getClinicalProfile: (patientId: string) =>
    api.get<RegistrationClinicalProfileDto>(
      `/patients/${encodeURIComponent(patientId)}/clinical-profile`,
    ),

  updateClinicalProfile: (
    patientId: string,
    patch: Partial<RegistrationClinicalProfileDto>,
  ) =>
    api.patch<RegistrationClinicalProfileDto>(
      `/patients/${encodeURIComponent(patientId)}/clinical-profile`,
      patch,
    ),

  // 准备项 (读取已确认状态 / 提交确认)
  getPrepConfirm: (visitId: string) =>
    api.get<PrepConfirmResultDto | null>(
      `/registration/${encodeURIComponent(visitId)}/prep-confirm`,
    ),

  prepConfirm: (
    visitId: string,
    body: { items?: PrepItemDto[]; confirmedBy?: string },
  ) =>
    api.post<PrepConfirmResultDto>(
      `/registration/${encodeURIComponent(visitId)}/prep-confirm`,
      body,
    ),

  // 缴费单 (患者来自当前登记上下文, 不由 visitId 哈希决定)
  getCharge: (visitId: string, patientId?: string, patientName?: string) => {
    const q = new URLSearchParams();
    if (patientId) q.set("patientId", patientId);
    if (patientName) q.set("patientName", patientName);
    const qs = q.toString();
    return api.get<ChargeDto>(
      `/registration/${encodeURIComponent(visitId)}/charge${qs ? `?${qs}` : ""}`,
    );
  },

  pay: (
    visitId: string,
    body: {
      amount?: number;
      method?: string;
      operator?: string;
      paymentId?: string;
    },
  ) =>
    api.post<PayResultDto>(
      `/registration/${encodeURIComponent(visitId)}/pay`,
      body,
    ),

  updateChargeItem: (
    visitId: string,
    code: string,
    body: { quantity?: number; voided?: boolean; reason?: string },
  ) =>
    api.patch<ChargeDto>(
      `/registration/${encodeURIComponent(visitId)}/charge/items/${encodeURIComponent(code)}`,
      body,
    ),

  refundCharge: (
    visitId: string,
    body: {
      amount?: number;
      reason?: string;
      paymentId?: string;
      operator?: string;
    },
  ) =>
    api.post<ChargeDto>(
      `/registration/${encodeURIComponent(visitId)}/refund`,
      body,
    ),

  // 知情同意 (读取记录 / 采集)
  listConsents: (visitId: string) =>
    api.get<ConsentRecordDto[]>(
      `/registration/${encodeURIComponent(visitId)}/consents`,
    ),

  consent: (visitId: string, body: Partial<ConsentRecordDto>) =>
    api.post<ConsentRecordDto>(
      `/registration/${encodeURIComponent(visitId)}/consent`,
      body,
    ),
};
