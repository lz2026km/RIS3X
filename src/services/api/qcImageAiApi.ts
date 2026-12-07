import { api } from "./client";

// QC Image AI (AI 影像质控) API
// Backend: /qc/image-ai/*
// [G005 Wave1A W9] V1 方法与 V2 真实路由对齐 (后端无 /qc/image-ai/results*)

export interface QcImageAiResult {
  id: string;
  // [G005 1B P0] studyId = 后端解析出的真实 examId (无关联时为空), 不再用 DICOM 实例 ID 冒充
  studyId: string;
  examId?: string;
  instanceId: string;
  accessionNumber?: string;
  studyInstanceUid?: string;
  patientName: string;
  modality: string;
  device: string;
  examDate: string;
  score: number;
  maxScore: number;
  issues: QcImageAiIssue[];
  aiModel: string;
  status: "pending" | "reviewed" | "accepted" | "rejected";
  reviewerId?: string;
  reviewerName?: string;
  createdAt: string;
}

export interface QcImageAiIssue {
  id: string;
  category: string;
  description: string;
  severity: "low" | "medium" | "high" | "critical";
  location?: string;
  suggestion?: string;
}

export interface QcImageAiReviewDto {
  status: "accepted" | "rejected";
  comment?: string;
}

export interface QcImageAiBatchDto {
  studyIds: string[];
}

export interface QcImageAiStats {
  totalReviewed: number;
  avgScore: number;
  issueDistribution: { category: string; count: number; percentage: number }[];
  qualityTrend: { date: string; avgScore: number }[];
}

// [v3.0.6.11-50] V2 评分 (对齐 backend/src/modules/qc/image-ai.service.ts)

export interface QcImageAiArtifactScoresV2 {
  motion: number;
  metal: number;
  ring: number;
}

export interface QcImageAiPositioningScoresV2 {
  setup: number;
  rotation: number;
  offset: number;
}

export interface QcImageAiExposureV2 {
  value: "不足" | "正常" | "过度";
  score: number;
}

export interface QcImageAiScoreV2Dto {
  instanceId: string;
  modality: string;
  artifactScores: QcImageAiArtifactScoresV2;
  positioningScores: QcImageAiPositioningScoresV2;
  exposure: QcImageAiExposureV2;
  overall: number;
  operatorId?: string;
}

export interface QcImageAiScoreV2Result extends QcImageAiScoreV2Dto {
  id: string;
  // [G005 1B P0] 后端从 dicom_instances → Report → Exam 解析的真实检查关联
  examId?: string;
  accessionNumber?: string;
  studyInstanceUid?: string;
  patientName?: string;
  createdAt: string;
}

// [v3.0.6.11-104 Wave 2C] V1 评分结果 (对齐 backend GET /qc/image-ai/result/:instanceId → AiScoreResult)
export interface QcImageAiScoreV1Result {
  id: string;
  instanceId: string;
  modality: string;
  motionArtifact: number;
  metalArtifact: number;
  ringArtifact: number;
  exposureLow: number;
  exposureNormal: number;
  exposureOver: number;
  positioningCorrect: number;
  positioningMildRotation: number;
  positioningSevereOffset: number;
  overall: number;
  operatorId?: string;
  createdAt: string;
}

export interface QcImageAiStatsV2 {
  totalScores: number;
  avgArtifactMotion: number;
  avgArtifactMetal: number;
  avgArtifactRing: number;
  avgArtifactOverall: number;
  avgPositioningSetup: number;
  avgPositioningRotation: number;
  avgPositioningOffset: number;
  avgPositioningOverall: number;
  avgExposureScore: number;
  avgOverall: number;
  byModality: Record<string, number>;
  byDate: Record<string, number>;
  byOperator: Record<string, number>;
}

export interface QcImageAiStatsV2Query {
  modality?: string;
  dateFrom?: string;
  dateTo?: string;
  operatorId?: string;
}

// [G005 Wave4A] G-24 三维度自动质控 (伪影/曝光/体位) — 对齐 backend POST /qc/image-ai/assess
export interface QcAiDimensionAssessment {
  score: number; // 0-100
  label: string;
  issues: string[];
}

export interface QcAiAssessDto {
  studyId: string;
  instanceId?: string;
  modality?: string;
  bodyPart?: string;
}

export interface QcAiAssessResult {
  studyId: string;
  instanceId?: string;
  modality: string;
  bodyPart: string;
  assessedAt: string;
  artifact: QcAiDimensionAssessment;
  exposure: QcAiDimensionAssessment;
  positioning: QcAiDimensionAssessment;
  overall: { score: number; label: string };
}

// [G005 Wave3A P16] 历史评估记录 (GET /qc/image-ai/assessments, 内存 + seed)
export interface QcAiAssessRecord extends QcAiAssessResult {
  id: string;
}

export interface QcAiAssessmentsQuery {
  studyId?: string;
  page?: number;
  pageSize?: number;
}

// [G005 Wave1A W9] V1 评分统计 (后端 GET /qc/image-ai/stats 真实形状)
export interface QcImageAiStatsV1 {
  totalScores: number;
  avgArtifact: number;
  avgExposure: number;
  avgPositioning: number;
  avgOverall: number;
  byModality: Record<string, number>;
  byDate: Record<string, number>;
  byOperator: Record<string, number>;
}

// V2 评分记录 → V1 展示形状 (ImageQualityControlPage 列契约: studyId/patientName/device/examDate/score/maxScore/issues/status)
// [G005 1B P0] 检查号/患者姓名一律取后端真实关联值; examId 缺失时 studyId 为空, 由页面禁用质控操作。
function toV1Result(r: QcImageAiScoreV2Result): QcImageAiResult {
  const examId = r.examId?.trim() || "";
  const dims = [
    r.artifactScores.motion,
    r.artifactScores.metal,
    r.artifactScores.ring,
    r.positioningScores.setup,
    r.positioningScores.rotation,
    r.positioningScores.offset,
    r.exposure.score,
  ];
  const issues: QcImageAiIssue[] = dims
    .filter((v) => v <= 3)
    .map((v, i) => ({
      id: `iss-${r.id}-${i}`,
      category: i < 3 ? "artifact" : i < 6 ? "positioning" : "exposure",
      description: `维度评分偏低 (${v}/5)`,
      severity: v <= 2 ? "high" : "medium",
      suggestion: "建议技师复核采集参数",
    }));
  return {
    id: r.id,
    studyId: examId,
    examId: examId || undefined,
    instanceId: r.instanceId,
    accessionNumber: r.accessionNumber,
    studyInstanceUid: r.studyInstanceUid,
    patientName: r.patientName?.trim() || "--",
    modality: r.modality,
    device: "QC-AI v2",
    examDate: (r.createdAt ?? "").slice(0, 10),
    score: r.overall,
    maxScore: 5,
    issues,
    aiModel: "qc-ai-v2.1",
    status: "pending",
    createdAt: r.createdAt,
  };
}

// [Wave1B P2] V1 评分请求体 (后端 POST /qc/image-ai/score, ScoreSchema 对齐)
export interface QcImageAiScoreV1Dto {
  instanceId: string;
  modality: string;
  motionArtifact: number;
  metalArtifact: number;
  ringArtifact: number;
  exposureLow: number;
  exposureNormal: number;
  exposureOver: number;
  positioningCorrect: number;
  positioningMildRotation: number;
  positioningSevereOffset: number;
  overall: number;
  operatorId?: string;
}

export const qcImageAiApi = {
  // [G005 Wave1A W9] V1 方法改指 V2 真实路由 (backend/src/modules/qc/image-ai.controller.ts):
  //   listResults -> GET /qc/image-ai/result-v2 (V2 评分记录列表, 内部映射回 V1 展示形状)
  //   getResult   -> GET /qc/image-ai/result-v2/:instanceId
  //   getStats    -> GET /qc/image-ai/stats (V1 评分统计, 后端真实实现)
  //   analyzeStudy-> POST /qc/image-ai/assess (三维度自动质控, 后端真实实现)
  //   reviewResult/batchReview 后端无对应端点, 已移除 (无调用方)
  listResults: (params?: {
    status?: string;
    modality?: string;
    page?: number;
    pageSize?: number;
  }) => {
    const query = new URLSearchParams();
    if (params?.modality) query.set("modality", params.modality);
    return api
      .get<QcImageAiScoreV2Result[]>(
        `/qc/image-ai/result-v2?${query.toString()}`,
      )
      .then((res) => {
        if (!res.success || !Array.isArray(res.data)) return res;
        return { ...res, data: res.data.map((r) => toV1Result(r)) };
      });
  },

  getResult: (id: string) =>
    api
      .get<QcImageAiScoreV2Result>(`/qc/image-ai/result-v2/${id}`)
      .then((res) =>
        res.success && res.data ? { ...res, data: toV1Result(res.data) } : res,
      ),

  // [G005 Wave1A W9] 语义对齐: analyzeStudy → POST /qc/image-ai/assess (真实端点)
  // [W1-C 去重] 委托到 assess, 避免重复声明同一请求。
  analyzeStudy: (studyId: string) => qcImageAiApi.assess({ studyId }),

  getStats: (params?: { startDate?: string; endDate?: string }) => {
    const query = new URLSearchParams();
    if (params?.startDate) query.set("dateFrom", params.startDate);
    if (params?.endDate) query.set("dateTo", params.endDate);
    return api.get<QcImageAiStatsV1>(`/qc/image-ai/stats?${query.toString()}`);
  },

  // [v3.0.6.11-50] V2 端点 (backend/src/modules/qc/image-ai.controller.ts)

  // [Wave1B P2] V1 评分兼容封装 (页面用 score-v2, 本方法备用): POST /qc/image-ai/score
  scoreV1: (data: QcImageAiScoreV1Dto) =>
    api.post<QcImageAiScoreV2Result>("/qc/image-ai/score", data),

  scoreV2: (data: QcImageAiScoreV2Dto) =>
    api.post<QcImageAiScoreV2Result>("/qc/image-ai/score-v2", data),

  getResultV2: (instanceId: string) =>
    api.get<QcImageAiScoreV2Result>(`/qc/image-ai/result-v2/${instanceId}`),

  // [v3.0.6.11-104 Wave 2C] V1 结果按实例查询: GET /qc/image-ai/result/:instanceId
  getResultV1: (instanceId: string) =>
    api.get<QcImageAiScoreV1Result>(
      `/qc/image-ai/result/${encodeURIComponent(instanceId)}`,
    ),

  // [v3.0.6.11-104 Wave 2C] V2 结果列表 (原始 V2 形状): GET /qc/image-ai/result-v2
  listV2Results: (params?: QcImageAiStatsV2Query) => {
    const query = new URLSearchParams();
    if (params?.modality) query.set("modality", params.modality);
    if (params?.dateFrom) query.set("dateFrom", params.dateFrom);
    if (params?.dateTo) query.set("dateTo", params.dateTo);
    if (params?.operatorId) query.set("operatorId", params.operatorId);
    return api.get<QcImageAiScoreV2Result[]>(
      `/qc/image-ai/result-v2?${query.toString()}`,
    );
  },

  getStatsV2: (params?: QcImageAiStatsV2Query) => {
    const query = new URLSearchParams();
    if (params?.modality) query.set("modality", params.modality);
    if (params?.dateFrom) query.set("dateFrom", params.dateFrom);
    if (params?.dateTo) query.set("dateTo", params.dateTo);
    if (params?.operatorId) query.set("operatorId", params.operatorId);
    return api.get<QcImageAiStatsV2>(
      `/qc/image-ai/stats-v2?${query.toString()}`,
    );
  },

  // [G005 Wave4A] G-24 AI 自动质控三维度评估 (伪影/曝光/体位 + 总分)
  assess: (data: QcAiAssessDto) =>
    api.post<QcAiAssessResult>("/qc/image-ai/assess", data),

  // [G005 Wave3A P16] 历史三维度评估列表 (按检查/日期聚合, 内存 + seed)
  listAssessments: (params?: QcAiAssessmentsQuery) => {
    const query = new URLSearchParams();
    if (params?.studyId) query.set("studyId", params.studyId);
    if (params?.page !== undefined) query.set("page", String(params.page));
    if (params?.pageSize !== undefined)
      query.set("pageSize", String(params.pageSize));
    return api.get<QcAiAssessRecord[]>(
      `/qc/image-ai/assessments?${query.toString()}`,
    );
  },
};
