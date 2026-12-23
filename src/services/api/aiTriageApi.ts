import { api } from "./client";

interface AiTriageInput {
  examId: string;
  patientId: string;
  patientName: string;
  examType: string;
  symptoms?: string;
  clinicalInfo?: string;
  referringDept?: string;
  patientAge?: number;
  gender?: string;
  modality?: string;
  bodyPart?: string;
}

interface AiTriageFactor {
  name: string;
  weight: number;
  contribution: number;
  description: string;
}

export interface AiTriageResult {
  examId: string;
  patientId?: string;
  patientName?: string;
  examType?: string;
  score: number;
  level: "CRITICAL" | "URGENT" | "SEMI_URGENT" | "ROUTINE";
  factors: AiTriageFactor[];
  suggestedDoctor?: string;
  assignedDoctor?: string;
  aiConfidence: number;
  reasoning: string;
  // [W3-2] 任务流转状态 (MSW 提供, 后端可缺省)
  status?: "PENDING" | "ASSIGNED" | "COMPLETED";
}

export const aiTriageApi = {
  // [G005 Wave1A P0] 路径对齐: 原 MSW-only /ai-triage/* → 后端真实 /triage/* (triage.controller)
  score: (input: AiTriageInput) =>
    api.post<AiTriageResult>("/triage/score", input),

  /** @deprecated v3.0.6.11-100 unused — 无页面引用，仅供 API 兼容保留 */
  batchScore: (inputs: AiTriageInput[]) =>
    api.post<AiTriageResult[]>("/triage/batch-score", { items: inputs }),

  assign: (input: AiTriageInput) =>
    api.post<AiTriageResult & { assignedDoctor: string }>(
      "/triage/assign",
      input,
    ),

  getPending: () => api.get<AiTriageResult[]>("/triage/pending"),

  getStats: () =>
    api.get<{
      total: number;
      byLevel: Record<string, number>;
      avgScore: number;
      accuracy: number;
    }>("/triage/stats"),
};
