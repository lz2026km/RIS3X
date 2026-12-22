import { api } from "./client";
import type { ApiResponse } from "./types";

export interface DailyStatsDto {
  examCount: number;
  reportCount: number;
  criticalCount: number;
  cosignCount?: number;
  avgTAT?: number;
  defectCount?: number;
  qcAvgScore?: number;
  date?: string;
  byModality?: Record<string, number>;
}

export interface WeeklyStatsDto {
  totalExams: number;
  daily: { date: string; count: number }[];
}

export interface WorkloadDto {
  doctorName: string;
  examCount: number;
  reportCount: number;
  avgTime: number;
  doctorId?: string;
  department?: string;
  score?: number;
}

export interface QualityDto {
  averageScore: number;
  byDoctor: {
    doctorName: string;
    score: number;
    doctorId?: string;
    count?: number;
  }[];
  byModality: { modality: string; score: number; count?: number }[];
  totalReports?: number;
  defectRate?: number;
  gradeDistribution?: Record<string, number>;
}

/** /stats/by-modality 值: 每模态的 90 天汇总 (后端 ModalityStats / MSW 同形) */
export type ModalityStatsDto = {
  total: number;
  days: number;
  avg: number;
};

/** /stats/trend 行: 后端 TrendPoint + MSW dailyKpi 附带字段 */
export interface StatsTrendPointDto {
  date: string;
  examCount: number;
  reportCount: number;
  criticalCount: number;
  cosignCount?: number;
  avgTAT?: number;
  defectCount?: number;
  qcAvgScore?: number;
}

/** /stats/top-devices 行 */
export interface TopDeviceDto {
  deviceId: string;
  deviceName?: string;
  modality?: string;
  count: number;
}

/** /stats/top-modalities 行 */
export interface TopModalityDto {
  modality: string;
  count: number;
}

/** /stats/dashboard 全局汇总 (后端 StatsDashboardData, MSW 子集) */
export interface DashboardStatsDto {
  today: { exams: number; reports: number; critical?: number };
  week?: { exams: number; reports: number };
  month?: { exams: number; reports: number };
  totals: { exams: number; patients: number; criticalEvents: number };
  alerts: {
    openCritical: number;
    devicesActive: number;
    doctorsActive: number;
  };
}

// v3.0.6.11-73: 后端 stats 端点统一返回 { source, generatedAt, data } 信封,
// source 标注数据来源 ('database' 真实聚合 / 'seed' 确定性回退)。
// MSW 仍返回 { success, data: {...} } 平铺结构 → 仅在命中信封时解包。
interface StatsEnvelope<T> {
  source: "database" | "seed";
  generatedAt: string;
  data: T;
}

function unwrapEnvelope<T>(
  res: ApiResponse<StatsEnvelope<T> | T>,
): ApiResponse<T> {
  if (!res.success) return res as ApiResponse<T>;
  const payload = res.data as unknown;
  if (payload && typeof payload === "object") {
    const rec = payload as Record<string, unknown>;
    if (typeof rec.source === "string" && "data" in rec) {
      return { ...res, data: rec.data as T };
    }
  }
  return res as ApiResponse<T>;
}

export const statsApi = {
  getDaily: async () => {
    const res = await api.get<StatsEnvelope<DailyStatsDto> | DailyStatsDto>(
      "/stats/daily",
    );
    return unwrapEnvelope<DailyStatsDto>(res);
  },

  getWeekly: async () => {
    const res = await api.get<StatsEnvelope<WeeklyStatsDto> | WeeklyStatsDto>(
      "/stats/weekly",
    );
    return unwrapEnvelope<WeeklyStatsDto>(res);
  },

  getWorkload: async () => {
    const res = await api.get<StatsEnvelope<WorkloadDto[]> | WorkloadDto[]>(
      "/stats/workload",
    );
    return unwrapEnvelope<WorkloadDto[]>(res);
  },

  getQuality: async () => {
    const res = await api.get<StatsEnvelope<QualityDto> | QualityDto>(
      "/stats/quality",
    );
    return unwrapEnvelope<QualityDto>(res);
  },

  getDashboard: async () => {
    const res = await api.get<
      StatsEnvelope<DashboardStatsDto> | DashboardStatsDto
    >("/stats/dashboard");
    return unwrapEnvelope<DashboardStatsDto>(res);
  },

  getByModality: async () => {
    const res = await api.get<
      | StatsEnvelope<Record<string, ModalityStatsDto>>
      | Record<string, ModalityStatsDto>
    >("/stats/by-modality");
    return unwrapEnvelope<Record<string, ModalityStatsDto>>(res);
  },

  getTrend: async (days = 30) => {
    const res = await api.get<
      StatsEnvelope<StatsTrendPointDto[]> | StatsTrendPointDto[]
    >(`/stats/trend?days=${days}`);
    return unwrapEnvelope<StatsTrendPointDto[]>(res);
  },

  getTopModalities: (limit = 10) =>
    api.get<TopModalityDto[]>(`/stats/top-modalities?limit=${limit}`),

  getTopDevices: (limit = 10) =>
    api.get<TopDeviceDto[]>(`/stats/top-devices?limit=${limit}`),

  // [G005 Wave1B] GET /stats/export.csv — 后端直接返回 text/csv 流 (含 BOM)
  exportCsv: () => api.getBlob("/stats/export.csv"),
};
