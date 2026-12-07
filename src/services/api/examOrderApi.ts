import { api, invalidateApiCache, invalidateApiCacheByPrefix } from "./client";

export type ExamOrderStatus =
  "PENDING" | "SCHEDULED" | "REGISTERED" | "CANCELLED";

export type ExamOrderPriority = "ROUTINE" | "URGENT" | "STAT";

export type ExamOrderLaterality =
  "LEFT" | "RIGHT" | "BILATERAL" | "NONE" | "NA";

export interface ExamOrderPatient {
  id: string;
  name: string;
  gender?: string;
  birthDate?: string | null;
  idCard?: string | null;
  phone?: string | null;
}

export interface ExamOrderDto {
  id: string;
  tenantId?: string;
  patientId: string;
  patientName?: string;
  patient?: ExamOrderPatient | null;
  accessionNumber?: string | null;
  referringDept: string;
  referringDoctor: string;
  clinicalIndication: string;
  modality: string;
  bodyPart: string;
  laterality?: ExamOrderLaterality | string | null;
  priority: ExamOrderPriority | string;
  isContrast: boolean;
  status: ExamOrderStatus | string;
  appointmentId?: string | null;
  examId?: string | null;
  createdBy: string;
  cancelledBy?: string | null;
  cancelledAt?: string | null;
  cancelReason?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ExamOrderListParams {
  skip?: number;
  take?: number;
  status?: string;
  patientId?: string;
  modality?: string;
}

export interface CreateExamOrderInput {
  patientId: string;
  referringDept: string;
  referringDoctor: string;
  clinicalIndication: string;
  modality: string;
  bodyPart: string;
  laterality?: ExamOrderLaterality;
  priority?: ExamOrderPriority;
  isContrast?: boolean;
  accessionNumber?: string;
}

export type UpdateExamOrderInput = Partial<
  Omit<CreateExamOrderInput, "patientId" | "accessionNumber">
>;

export interface ScheduleExamOrderInput {
  deviceId: string;
  deviceName?: string;
  startAt: string;
  endAt?: string;
  durationMin?: number;
  roomId?: string;
  technicianId?: string;
}

const invalidateOrders = async (id?: string) => {
  if (id) await invalidateApiCache(`/exam-orders/${id}`);
  await invalidateApiCacheByPrefix("/exam-orders");
};

export const examOrderApi = {
  list: (params?: ExamOrderListParams) => {
    const query = new URLSearchParams();
    if (params?.skip != null) query.set("skip", String(params.skip));
    if (params?.take != null) query.set("take", String(params.take));
    if (params?.status) query.set("status", params.status);
    if (params?.patientId) query.set("patientId", params.patientId);
    if (params?.modality) query.set("modality", params.modality);
    const qs = query.toString();
    return api.getList<ExamOrderDto>(`/exam-orders${qs ? `?${qs}` : ""}`);
  },

  get: (id: string) => api.get<ExamOrderDto>(`/exam-orders/${id}`),

  create: async (data: CreateExamOrderInput) => {
    const res = await api.post<ExamOrderDto>("/exam-orders", data);
    await invalidateOrders();
    return res;
  },

  update: async (id: string, data: UpdateExamOrderInput) => {
    const res = await api.patch<ExamOrderDto>(`/exam-orders/${id}`, data);
    await invalidateOrders(id);
    return res;
  },

  cancel: async (id: string, reason?: string) => {
    const res = await api.post<ExamOrderDto>(`/exam-orders/${id}/cancel`, {
      reason,
    });
    await invalidateOrders(id);
    return res;
  },

  schedule: async (id: string, data: ScheduleExamOrderInput) => {
    const res = await api.post<ExamOrderDto>(
      `/exam-orders/${id}/schedule`,
      data,
    );
    await invalidateOrders(id);
    return res;
  },
};
