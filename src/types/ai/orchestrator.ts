/**
 * G005 放射RIS系统 v3.0.6.5 - AI 编排/市场/联邦/视觉/肿瘤 类型定义
 * A5-AI-ORCH / 20 点
 */

export type AIAlgorithmType =
  | "detection"
  | "segmentation"
  | "classification"
  | "quantification"
  | "triage"
  | "reporting"
  | "quality"
  | "temporal";

type AIAlgorithmStatus = "experimental" | "beta" | "stable" | "deprecated";

type AIAlgorithmLicense =
  "mit" | "apache-2.0" | "proprietary" | "research-only";

type AIDeploymentMode = "cloud" | "on-premise" | "edge" | "hybrid";

export interface AIAlgorithm {
  id: string;
  name: string;
  vendor: string;
  type: AIAlgorithmType;
  modality: string[];
  bodyParts: string[];
  version: string;
  status: AIAlgorithmStatus;
  license: AIAlgorithmLicense;
  deployment: AIDeploymentMode;
  accuracy: number;
  sensitivity: number;
  specificity: number;
  f1Score: number;
  avgLatencyMs: number;
  pricing: { model: "free" | "per-call" | "subscription"; costUsd: number };
  tags: string[];
  description: string;
  inputSchema: string[];
  outputSchema: string[];
  requiredTags: string[];
  contraindications: string[];
  installed: boolean;
  ratingAvg: number;
  ratingCount: number;
  installCount: number;
  publishedAt: string;
  updatedAt: string;
  regulatory: {
    fda: boolean;
    nmpa: boolean;
    ce: boolean;
    ceMarkClass?: string;
  };
}

export interface AIRouteRequest {
  studyId: string;
  modality: string;
  bodyPart: string;
  clinicalHistory: string;
  priority: "stat" | "urgent" | "routine";
  patient?: { age: number; gender: string; pregnancy?: boolean };
  tags?: string[];
}

export interface AIRouteDecision {
  studyId: string;
  primary: { algorithmId: string; confidence: number; reason: string };
  secondary: { algorithmId: string; confidence: number; reason: string }[];
  rejected: { algorithmId: string; reason: string }[];
  estimatedLatencyMs: number;
  policy: string;
  decidedAt: string;
}

export interface AIAlgorithmMatch {
  algorithm: AIAlgorithm;
  score: number;
  reasons: string[];
  warnings: string[];
}

export interface AIMarketplaceListing {
  algorithm: AIAlgorithm;
  rank: number;
  trending: boolean;
  featured: boolean;
  installTrend: number;
}

export interface AIMarketplaceFilter {
  type?: AIAlgorithmType;
  modality?: string;
  bodyPart?: string;
  status?: AIAlgorithmStatus;
  free?: boolean;
  minRating?: number;
  search?: string;
}

export interface AIMarketplaceInstall {
  id: string;
  algorithmId: string;
  userId: string;
  installedAt: string;
  config: Record<string, unknown>;
  status: "active" | "paused" | "uninstalled";
}

export interface AIMarketplaceRating {
  id: string;
  algorithmId: string;
  userId: string;
  userName: string;
  score: number;
  comment: string;
  createdAt: string;
}

export interface AIStreamEvent {
  id: string;
  taskId: string;
  type: "start" | "chunk" | "progress" | "complete" | "error" | "cancelled";
  timestamp: string;
  data?: string;
  progress?: number;
  error?: { code: string; message: string };
  usage?: { prompt: number; completion: number; total: number };
}

export interface AIStreamSubscription {
  taskId: string;
  status: "pending" | "active" | "completed" | "cancelled" | "error";
  chunks: AIStreamEvent[];
  startedAt: string;
  completedAt?: string;
}
