import {
  BadRequestException,
  Injectable,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import { v4 as uuid } from "uuid";
import { PrismaService } from "../../prisma/prisma.service";
import { currentTenantId } from "../../common/tenant/tenant-utils";
import { CriticalAlertService } from "../critical-alert/critical-alert.service";

export type DoseMetric = "CTDIvol" | "AGD" | "DAP";

export interface RdsrParseRequest {
  dicomJson?: Record<string, unknown>;
  modality?: string;
  patientId?: string;
  patientName?: string;
  examId?: string;
  examDate?: string;
  age?: number;
  ageGroup?: "adult" | "child";
}

export interface RdsrResult {
  id: string;
  examId?: string | null;
  studyInstanceUid: string;
  modality: string;
  bodyPart: string;
  ctdivol: number | null;
  dlp: number | null;
  ssde?: number | null;
  agd?: number | null;
  dap?: number | null;
  metric: DoseMetric;
  warnings: string[];
  source: "RDSR" | "MANUAL";
  ageGroup: "adult" | "child";
  totalExposure: number;
  numberOfEvents: number;
  examDate: string;
  alertLevel: "normal" | "warning" | "critical";
  patientId?: string | null;
  patientName?: string | null;
}

export interface DrlEntry {
  modality: string;
  bodyPart: string;
  ctdivolDrl: number;
  dlpDrl: number;
  /** 乳腺摄影平均腺体剂量 DRL (mGy); 仅 MG 使用 */
  agdDrl?: number;
  /** 透视/摄影剂量面积乘积 DRL; 仅 DR/RF 使用 */
  dapDrl?: number;
  /** 该条目实际评估的指标, 缺省视为 CTDIvol+DLP */
  metric?: DoseMetric;
  source: string;
  /** 年龄段: adult 成人 (默认) / child 儿童; 未指定按成人阈值 */
  ageGroup?: "adult" | "child";
}

export interface DrlCheckRecordInput {
  patientId?: string;
  patientName?: string;
  modality: string;
  bodyPart: string;
  ctdivol?: number;
  dlp?: number;
  ssde?: number;
  agd?: number;
  dap?: number;
  examDate?: string;
  age?: number;
  ageGroup?: "adult" | "child";
}

export interface DrlCheckResult {
  id: string;
  patientId?: string | null;
  patientName?: string | null;
  modality: string;
  bodyPart: string;
  ctdivol: number;
  dlp: number;
  ssde?: number;
  examDate: string;
  ageGroup: "adult" | "child";
  metric: DoseMetric;
  level: "warning" | "critical";
  ctdivolDrl: number;
  dlpDrl: number;
  exceededBy: { ctdivol: number; dlp: number };
  reason: string;
  criticalAlertId?: string;
}

export interface DrlCheckSummary {
  checked: number;
  overLimitCount: number;
  warningCount: number;
  criticalCount: number;
  generatedAlertCount: number;
  overLimit: DrlCheckResult[];
}

export interface RdsrStats {
  totalExams: number;
  avgCtdivol: number;
  avgDlp: number;
  maxCtdivol: number;
  maxDlp: number;
  warningCount: number;
  criticalCount: number;
  trend: { date: string; avgCtdivol: number; avgDlp: number }[];
}

export interface BodyPartDoseStat {
  bodyPart: string;
  examCount: number;
  avgDlp: number;
  avgCtdiVol: number;
  overDrlCount: number;
}

export interface TodayDoseStats {
  date: string;
  totalExams: number;
  avgDlp: number;
  avgCtdiVol: number;
  maxDlp: number;
  overDrlCount: number;
  warningCount: number;
  criticalCount: number;
  bodyPartDistribution: BodyPartDoseStat[];
}

export interface PatientDoseSummary {
  patientId: string;
  patientName: string;
  examCount: number;
  firstExamDate: string;
  lastExamDate: string;
  totalDlp30d: number;
  totalDlp1y: number;
  overDrlCount: number;
}

export interface CumulativeDose {
  patientId: string;
  patientName: string;
  totalExams: number;
  totalDlp30d: number;
  totalDlp1y: number;
  totalCtdiVol1y: number;
  annualLimit: number;
  percentOfLimit30d: number;
  percentOfLimit1y: number;
  monthlyTrend: { month: string; totalDlp: number }[];
  exams: RdsrResult[];
}

export interface DoseAlert {
  id: string;
  patientId: string | null;
  patientName: string;
  modality: string;
  bodyPart: string;
  ctdivol: number;
  dlp: number;
  ssde?: number;
  metric: DoseMetric;
  ageGroup: "adult" | "child";
  date: string;
  level: "warning" | "critical";
  ctdivolDrl: number;
  dlpDrl: number;
  acknowledged: boolean;
  ackedAt?: string;
}

export interface DrlUpsertInput {
  bodyPart: string;
  modality?: string;
  ctdivolDrl?: number;
  dlpDrl?: number;
  agdDrl?: number;
  dapDrl?: number;
  source?: string;
  ageGroup?: "adult" | "child";
}

interface StoredDoseRecord {
  id: string;
  patientId?: string | null;
  patientName?: string | null;
  examId?: string | null;
  studyUid: string;
  modality: string;
  bodyPart: string;
  ctdiVol: number;
  dlp: number;
  ssde?: number | null;
  agd?: number | null;
  dap?: number | null;
  ageGroup: "adult" | "child";
  source: "RDSR" | "MANUAL";
  warnings: string[];
  date: string;
  createdAt: string;
}

// ── [G005 Wave 10A] DRL 阈值表完整版 (国家 DRLs 2023) ──
// CT 10 部位 × 成人/儿童; MG 2 视角; DR 5 部位; 介入 4 类
const DRL_DATA: DrlEntry[] = [
  // ── CT 成人 (10 部位) ──
  {
    modality: "CT",
    bodyPart: "头部",
    ctdivolDrl: 60,
    dlpDrl: 1000,
    source: "国家DRLs 2023",
  },
  {
    modality: "CT",
    bodyPart: "胸部",
    ctdivolDrl: 15,
    dlpDrl: 500,
    source: "国家DRLs 2023",
  },
  {
    modality: "CT",
    bodyPart: "腹部",
    ctdivolDrl: 25,
    dlpDrl: 800,
    source: "国家DRLs 2023",
  },
  {
    modality: "CT",
    bodyPart: "盆腔",
    ctdivolDrl: 20,
    dlpDrl: 600,
    source: "国家DRLs 2023",
  },
  {
    modality: "CT",
    bodyPart: "腰椎",
    ctdivolDrl: 40,
    dlpDrl: 700,
    source: "国家DRLs 2023",
  },
  {
    modality: "CT",
    bodyPart: "颈椎",
    ctdivolDrl: 30,
    dlpDrl: 500,
    source: "国家DRLs 2023",
  },
  {
    modality: "CT",
    bodyPart: "胸椎",
    ctdivolDrl: 20,
    dlpDrl: 450,
    source: "国家DRLs 2023",
  },
  {
    modality: "CT",
    bodyPart: "鼻窦",
    ctdivolDrl: 25,
    dlpDrl: 350,
    source: "国家DRLs 2023",
  },
  {
    modality: "CT",
    bodyPart: "颞骨",
    ctdivolDrl: 50,
    dlpDrl: 650,
    source: "国家DRLs 2023",
  },
  {
    modality: "CT",
    bodyPart: "冠状动脉CTA",
    ctdivolDrl: 60,
    dlpDrl: 1100,
    source: "国家DRLs 2023",
  },
  // ── MG 乳腺钼靶 (2 视角) ──
  {
    modality: "MG",
    bodyPart: "乳腺 CC",
    ctdivolDrl: 0,
    dlpDrl: 0,
    agdDrl: 2.5,
    metric: "AGD",
    source: "科室DRL基线",
    ageGroup: "adult",
  },
  {
    modality: "MG",
    bodyPart: "乳腺 MLO",
    ctdivolDrl: 0,
    dlpDrl: 0,
    agdDrl: 3,
    metric: "AGD",
    source: "科室DRL基线",
    ageGroup: "adult",
  },
  // ── DR 数字化摄影 (5 部位, DAP 单位 cGy·cm²) ──
  {
    modality: "DR",
    bodyPart: "胸部正位",
    ctdivolDrl: 0,
    dlpDrl: 0,
    dapDrl: 15,
    metric: "DAP",
    source: "科室DRL基线",
  },
  {
    modality: "DR",
    bodyPart: "腰椎正侧位",
    ctdivolDrl: 0,
    dlpDrl: 0,
    dapDrl: 100,
    metric: "DAP",
    source: "科室DRL基线",
  },
  {
    modality: "DR",
    bodyPart: "腹部正位",
    ctdivolDrl: 0,
    dlpDrl: 0,
    dapDrl: 80,
    metric: "DAP",
    source: "科室DRL基线",
  },
  {
    modality: "DR",
    bodyPart: "膝关节正侧位",
    ctdivolDrl: 0,
    dlpDrl: 0,
    dapDrl: 5,
    metric: "DAP",
    source: "科室DRL基线",
  },
  {
    modality: "DR",
    bodyPart: "骨盆正位",
    ctdivolDrl: 0,
    dlpDrl: 0,
    dapDrl: 50,
    metric: "DAP",
    source: "科室DRL基线",
  },
  // ── 介入放射 (4 类, DAP 单位 cGy·cm²) ──
  {
    modality: "RF",
    bodyPart: "冠脉造影",
    ctdivolDrl: 0,
    dlpDrl: 0,
    dapDrl: 3000,
    metric: "DAP",
    source: "科室DRL基线",
  },
  {
    modality: "RF",
    bodyPart: "冠脉介入(PCI)",
    ctdivolDrl: 0,
    dlpDrl: 0,
    dapDrl: 5000,
    metric: "DAP",
    source: "科室DRL基线",
  },
  {
    modality: "RF",
    bodyPart: "脑血管造影",
    ctdivolDrl: 0,
    dlpDrl: 0,
    dapDrl: 4000,
    metric: "DAP",
    source: "科室DRL基线",
  },
  {
    modality: "RF",
    bodyPart: "肝动脉栓塞(TACE)",
    ctdivolDrl: 0,
    dlpDrl: 0,
    dapDrl: 8000,
    metric: "DAP",
    source: "科室DRL基线",
  },
];

// 儿童 (年龄 < 15) DRL 默认值: 常见成人 DRL 的 60-75% (10 部位完整)
const CHILD_DRL_DATA: DrlEntry[] = [
  {
    modality: "CT",
    bodyPart: "头部",
    ctdivolDrl: 40,
    dlpDrl: 700,
    source: "国家DRLs 2023(儿童)",
    ageGroup: "child",
  },
  {
    modality: "CT",
    bodyPart: "胸部",
    ctdivolDrl: 12,
    dlpDrl: 400,
    source: "国家DRLs 2023(儿童)",
    ageGroup: "child",
  },
  {
    modality: "CT",
    bodyPart: "腹部",
    ctdivolDrl: 20,
    dlpDrl: 600,
    source: "国家DRLs 2023(儿童)",
    ageGroup: "child",
  },
  {
    modality: "CT",
    bodyPart: "盆腔",
    ctdivolDrl: 15,
    dlpDrl: 450,
    source: "国家DRLs 2023(儿童)",
    ageGroup: "child",
  },
  {
    modality: "CT",
    bodyPart: "腰椎",
    ctdivolDrl: 28,
    dlpDrl: 500,
    source: "国家DRLs 2023(儿童)",
    ageGroup: "child",
  },
  {
    modality: "CT",
    bodyPart: "颈椎",
    ctdivolDrl: 20,
    dlpDrl: 350,
    source: "国家DRLs 2023(儿童)",
    ageGroup: "child",
  },
  {
    modality: "CT",
    bodyPart: "胸椎",
    ctdivolDrl: 14,
    dlpDrl: 320,
    source: "国家DRLs 2023(儿童)",
    ageGroup: "child",
  },
  {
    modality: "CT",
    bodyPart: "鼻窦",
    ctdivolDrl: 18,
    dlpDrl: 250,
    source: "国家DRLs 2023(儿童)",
    ageGroup: "child",
  },
  {
    modality: "CT",
    bodyPart: "颞骨",
    ctdivolDrl: 35,
    dlpDrl: 480,
    source: "国家DRLs 2023(儿童)",
    ageGroup: "child",
  },
  {
    modality: "CT",
    bodyPart: "冠状动脉CTA",
    ctdivolDrl: 40,
    dlpDrl: 780,
    source: "国家DRLs 2023(儿童)",
    ageGroup: "child",
  },
  // ── 儿童 MG/DR/RF 阈值 (按部位, 与成人同指标不同阈值) ──
  {
    modality: "MG",
    bodyPart: "乳腺 CC",
    ctdivolDrl: 0,
    dlpDrl: 0,
    agdDrl: 2,
    metric: "AGD",
    source: "科室DRL基线(儿童)",
    ageGroup: "child",
  },
  {
    modality: "MG",
    bodyPart: "乳腺 MLO",
    ctdivolDrl: 0,
    dlpDrl: 0,
    agdDrl: 2.4,
    metric: "AGD",
    source: "科室DRL基线(儿童)",
    ageGroup: "child",
  },
  {
    modality: "DR",
    bodyPart: "胸部正位",
    ctdivolDrl: 0,
    dlpDrl: 0,
    dapDrl: 8,
    metric: "DAP",
    source: "科室DRL基线(儿童)",
    ageGroup: "child",
  },
  {
    modality: "DR",
    bodyPart: "腰椎正侧位",
    ctdivolDrl: 0,
    dlpDrl: 0,
    dapDrl: 60,
    metric: "DAP",
    source: "科室DRL基线(儿童)",
    ageGroup: "child",
  },
  {
    modality: "DR",
    bodyPart: "腹部正位",
    ctdivolDrl: 0,
    dlpDrl: 0,
    dapDrl: 45,
    metric: "DAP",
    source: "科室DRL基线(儿童)",
    ageGroup: "child",
  },
  {
    modality: "DR",
    bodyPart: "膝关节正侧位",
    ctdivolDrl: 0,
    dlpDrl: 0,
    dapDrl: 3,
    metric: "DAP",
    source: "科室DRL基线(儿童)",
    ageGroup: "child",
  },
  {
    modality: "DR",
    bodyPart: "骨盆正位",
    ctdivolDrl: 0,
    dlpDrl: 0,
    dapDrl: 30,
    metric: "DAP",
    source: "科室DRL基线(儿童)",
    ageGroup: "child",
  },
  {
    modality: "RF",
    bodyPart: "冠脉造影",
    ctdivolDrl: 0,
    dlpDrl: 0,
    dapDrl: 1800,
    metric: "DAP",
    source: "科室DRL基线(儿童)",
    ageGroup: "child",
  },
  {
    modality: "RF",
    bodyPart: "冠脉介入(PCI)",
    ctdivolDrl: 0,
    dlpDrl: 0,
    dapDrl: 3000,
    metric: "DAP",
    source: "科室DRL基线(儿童)",
    ageGroup: "child",
  },
  {
    modality: "RF",
    bodyPart: "脑血管造影",
    ctdivolDrl: 0,
    dlpDrl: 0,
    dapDrl: 2400,
    metric: "DAP",
    source: "科室DRL基线(儿童)",
    ageGroup: "child",
  },
  {
    modality: "RF",
    bodyPart: "肝动脉栓塞(TACE)",
    ctdivolDrl: 0,
    dlpDrl: 0,
    dapDrl: 4800,
    metric: "DAP",
    source: "科室DRL基线(儿童)",
    ageGroup: "child",
  },
];

const ANNUAL_DLP_LIMIT = 5000;

export const DRL_OVERRIDES_KEY = "rdsr.drl.overrides";

function toNumber(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const cleaned = value.trim().replace(/^["']|["']$/g, "");
    if (cleaned === "") return undefined;
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : undefined;
  }
  return undefined;
}

function pickNumber(
  obj: Record<string, unknown>,
  keys: string[],
): number | undefined {
  for (const key of keys) {
    const value = toNumber(obj[key]);
    if (value !== undefined) return value;
  }
  return undefined;
}

function findContentItem(
  dicomJson: Record<string, unknown>,
  keywords: string[],
): number | undefined {
  const contentSequence = dicomJson["ContentSequence"];
  if (!Array.isArray(contentSequence)) return undefined;
  for (const rawItem of contentSequence) {
    if (!rawItem || typeof rawItem !== "object") continue;
    const item = rawItem as Record<string, unknown>;
    const concept = item["ConceptNameCodeSequence"];
    const name =
      Array.isArray(concept) && concept.length > 0
        ? (concept[0] as Record<string, unknown>)
        : undefined;
    if (!name) continue;
    const codeValue = String(name["CodeValue"] ?? "");
    const codeMeaning = String(name["CodeMeaning"] ?? "");
    const haystack = `${codeValue} ${codeMeaning}`;
    if (!keywords.some((k) => haystack.toLowerCase().includes(k))) continue;
    const measured = item["MeasuredValueSequence"];
    if (Array.isArray(measured) && measured[0]) {
      const numeric = toNumber(
        (measured[0] as Record<string, unknown>)["NumericValue"],
      );
      if (numeric !== undefined) return numeric;
    }
    return toNumber(item["NumericValue"]);
  }
  return undefined;
}

function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function ageGroupOf(
  ageYears?: number,
  explicit?: "adult" | "child",
): "adult" | "child" {
  if (explicit === "adult" || explicit === "child") return explicit;
  if (ageYears !== undefined && Number.isFinite(ageYears))
    return ageYears < 15 ? "child" : "adult";
  return "adult";
}

function parseDicomAge(value: unknown): number | undefined {
  if (typeof value !== "string") return undefined;
  const m = value.trim().match(/^(\d{1,3})([DWMY])$/i);
  if (!m) return undefined;
  const n = Number(m[1]);
  const unit = (m[2] ?? "Y").toUpperCase();
  if (unit === "Y") return n;
  if (unit === "M") return n / 12;
  if (unit === "W") return n / 52;
  return n / 365;
}

function metricOf(modality: string): DoseMetric {
  const m = modality.toUpperCase();
  if (m === "MG") return "AGD";
  if (m === "DR" || m === "RF" || m === "DSA") return "DAP";
  return "CTDIvol";
}

export interface DrlEvaluation {
  exceeded: boolean;
  level: "normal" | "warning" | "critical";
  metric: DoseMetric;
  value: number;
  limit: number;
  dlpValue?: number;
  dlpLimit?: number;
  drlSource?: string;
  modality: string;
  bodyPart: string;
  ageGroup: "adult" | "child";
}

export function resolveDrlEntry(
  modality: string,
  bodyPart: string,
  ageGroup: "adult" | "child" = "adult",
  overrides?: Map<string, DrlEntry> | Record<string, DrlEntry>,
  fuzzy = false,
): DrlEntry | undefined {
  const upperModality = modality.toUpperCase();
  const overrideMap =
    overrides instanceof Map
      ? overrides
      : overrides
        ? new Map(Object.entries(overrides))
        : undefined;
  const key =
    ageGroup === "child"
      ? `${upperModality}:${bodyPart}:child`
      : `${upperModality}:${bodyPart}`;
  const override = overrideMap?.get(key);
  if (override) return override;
  const base = ageGroup === "child" ? CHILD_DRL_DATA : DRL_DATA;
  const exact = base.find(
    (d) => d.modality === upperModality && d.bodyPart === bodyPart,
  );
  if (exact || !fuzzy) return exact;
  const normalized = bodyPart.replace(/\s+/g, "").toUpperCase();
  if (!normalized) return undefined;
  return base
    .filter((d) => d.modality === upperModality)
    .filter((d) => {
      const part = d.bodyPart.replace(/\s+/g, "").toUpperCase();
      return normalized.includes(part) || part.includes(normalized);
    })
    .sort((a, b) => b.bodyPart.length - a.bodyPart.length)[0];
}

export function evaluateDrl(input: {
  modality: string;
  bodyPart: string;
  ageGroup?: "adult" | "child";
  ctdivol?: number | null;
  dlp?: number | null;
  agd?: number | null;
  dap?: number | null;
  drl?: DrlEntry;
}): DrlEvaluation | null {
  const ageGroup = input.ageGroup ?? "adult";
  const drl =
    input.drl ?? resolveDrlEntry(input.modality, input.bodyPart, ageGroup);
  if (!drl) return null;
  const modality = input.modality.toUpperCase();
  const metric = metricOf(modality);
  const base = {
    metric,
    modality,
    bodyPart: input.bodyPart,
    ageGroup,
    drlSource: drl.source,
  };
  if (metric === "CTDIvol") {
    const value = input.ctdivol ?? 0;
    const dlpValue = input.dlp ?? 0;
    const ctOver = drl.ctdivolDrl > 0 && value > drl.ctdivolDrl;
    const dlpOver = drl.dlpDrl > 0 && dlpValue > drl.dlpDrl;
    if (!ctOver && !dlpOver) {
      return {
        ...base,
        exceeded: false,
        level: "normal",
        value,
        limit: drl.ctdivolDrl,
        dlpValue,
        dlpLimit: drl.dlpDrl,
      };
    }
    const critical =
      (drl.ctdivolDrl > 0 && value > drl.ctdivolDrl * 1.5) ||
      (drl.dlpDrl > 0 && dlpValue > drl.dlpDrl * 1.5);
    return {
      ...base,
      exceeded: true,
      level: critical ? "critical" : "warning",
      value,
      limit: drl.ctdivolDrl,
      dlpValue,
      dlpLimit: drl.dlpDrl,
    };
  }
  const limit = metric === "AGD" ? (drl.agdDrl ?? 0) : (drl.dapDrl ?? 0);
  const value =
    metric === "AGD"
      ? (input.agd ?? input.ctdivol ?? 0)
      : (input.dap ?? input.dlp ?? 0);
  if (limit <= 0 || value <= limit) {
    return {
      ...base,
      exceeded: false,
      level: "normal",
      value,
      limit,
    };
  }
  return {
    ...base,
    exceeded: true,
    level: value > limit * 1.5 ? "critical" : "warning",
    value,
    limit,
  };
}

function addDays(d: Date, days: number): Date {
  const copy = new Date(d);
  copy.setDate(copy.getDate() + days);
  return copy;
}

// [G005 W3-BackendParity] GET /rdsr/pediatric — 儿童剂量记录 seed (无 DB 回退)
export interface PediatricDoseRecord {
  id: string;
  patientId: string;
  patientName: string;
  age: number;
  ageGroup: string;
  gender: string;
  examDate: string;
  modality: string;
  examItem: string;
  doseValue: number;
  doseUnit: string;
  doseReductionFactor: number;
  alertLevel: "normal" | "warning" | "critical";
  device: string;
}

// ── [G005 W8-Dose] 剂量监测扩展 seed (确定数据; 前端页面 API 优先, 空则回退) ──
export interface StaffDoseReading {
  month: string;
  dose: number;
}

export interface StaffDoseRecord {
  id: string;
  staffName: string;
  department: string;
  role: string;
  monthlyDose: number;
  annualDose: number;
  annualLimit: number;
  doseUnit: string;
  complianceRate: number;
  readings: StaffDoseReading[];
}

export interface BreastDoseRecord {
  id: string;
  patientId: string;
  patientName: string;
  age: number;
  examDate: string;
  agd: number;
  doseUnit: string;
  referenceValue: number;
  alertLevel: "normal" | "warning" | "critical";
  recallStatus: "none" | "recalled" | "completed";
  device: string;
}

export interface DeviceHistoryPoint {
  date: string;
  DLP: number;
  CTDIvol: number;
  DAP: number;
  examCount: number;
}

export interface DeviceDoseCard {
  device: string;
  todayDLP: number;
  todayCTDI: number;
  todayDAP: number;
  alertCount: number;
  status: "normal" | "warning" | "critical";
  examCount: number;
  utilizationRate: number;
  avgCTDI: number;
  maxCTDI: number;
}

export interface DoseHistoryPoint {
  date: string;
  CT: number;
  MR: number;
  DR: number;
  DSA: number;
  MG: number;
}

export interface CtdivolTrendPoint {
  date: string;
  CT1: number;
  CT2: number;
  threshold: number;
}

export interface DeviceDapPoint {
  device: string;
  DAP: number;
  threshold: number;
  avgDAP: number;
}

export interface DoseOverview {
  deviceDose: DeviceDoseCard[];
  doseHistory: DoseHistoryPoint[];
  ctdivolTrend: CtdivolTrendPoint[];
  deviceDap: DeviceDapPoint[];
}

@Injectable()
export class RdsrService {
  private parsedStore: Map<string, StoredDoseRecord> = new Map();
  private drlOverrideMap: Map<string, DrlEntry> = new Map();
  private drlLoaded = false;
  private ackMap: Map<string, string> = new Map();

  constructor(
    private readonly prisma?: PrismaService,
    @Optional() private readonly criticalAlert?: CriticalAlertService,
  ) {}

  private async ensureDrlOverrides(): Promise<void> {
    if (this.drlLoaded) return;
    if (this.prisma) {
      try {
        const row = await this.prisma.systemConfig.findUnique({
          where: { key: DRL_OVERRIDES_KEY },
        });
        if (row && typeof row.value === "object" && row.value) {
          this.drlOverrideMap = new Map(
            Object.entries(row.value as unknown as Record<string, DrlEntry>),
          );
        }
      } catch {
        // DB unavailable - keep in-memory overrides
      }
    }
    this.drlLoaded = true;
  }

  private async persistDrlOverrides(): Promise<void> {
    if (!this.prisma) return;
    try {
      await this.prisma.systemConfig.upsert({
        where: { key: DRL_OVERRIDES_KEY },
        create: {
          key: DRL_OVERRIDES_KEY,
          value: Object.fromEntries(this.drlOverrideMap) as object,
        },
        update: { value: Object.fromEntries(this.drlOverrideMap) as object },
      });
    } catch {
      // DB unavailable - in-memory only
    }
  }

  private async findDrl(
    modality: string,
    bodyPart: string,
    ageGroup: "adult" | "child" = "adult",
  ): Promise<DrlEntry | undefined> {
    await this.ensureDrlOverrides();
    return resolveDrlEntry(modality, bodyPart, ageGroup, this.drlOverrideMap);
  }

  private metricValue(record: StoredDoseRecord, metric: DoseMetric): number {
    if (metric === "AGD") return record.agd ?? record.ctdiVol;
    if (metric === "DAP") return record.dap ?? record.dlp;
    return record.ctdiVol;
  }

  private metricLimit(drl: DrlEntry, metric: DoseMetric): number {
    if (metric === "AGD") return drl.agdDrl ?? 0;
    if (metric === "DAP") return drl.dapDrl ?? 0;
    return drl.ctdivolDrl;
  }

  private async levelFor(
    record: StoredDoseRecord,
  ): Promise<"normal" | "warning" | "critical"> {
    const drl = await this.findDrl(
      record.modality,
      record.bodyPart,
      record.ageGroup,
    );
    if (!drl) return "normal";
    const evaluation = evaluateDrl({
      modality: record.modality,
      bodyPart: record.bodyPart,
      ageGroup: record.ageGroup,
      ctdivol: record.ctdiVol,
      dlp: record.dlp,
      agd: record.agd,
      dap: record.dap,
      drl,
    });
    return evaluation?.level ?? "normal";
  }

  private async saveRecord(record: StoredDoseRecord): Promise<void> {
    if (this.prisma) {
      try {
        const tenantId = currentTenantId();
        await this.prisma.doseRecord.create({
          data: {
            tenantId,
            patientId: record.patientId ?? null,
            patientName: record.patientName ?? null,
            examId: record.examId ?? null,
            studyUid: record.studyUid,
            modality: record.modality,
            bodyPart: record.bodyPart,
            ctdiVol: record.ctdiVol,
            dlp: record.dlp,
            ssde: record.ssde ?? null,
            date: new Date(record.date),
          },
        });
        await this.prisma.auditLog
          .create({
            data: {
              tenantId,
              action: "DOSE_SOURCE",
              resource: "dose_record",
              resourceId: record.id,
              detail: {
                source: record.source,
                ageGroup: record.ageGroup,
                examId: record.examId ?? null,
                warnings: record.warnings,
              },
            },
          })
          .catch(() => undefined);
        return;
      } catch {
        // DB unavailable - fall back to in-memory store
      }
    }
    this.parsedStore.set(record.id, record);
  }

  private async listRecords(): Promise<StoredDoseRecord[]> {
    if (this.prisma) {
      try {
        const tenantId = currentTenantId();
        const [rows, sourceLogs] = await Promise.all([
          this.prisma.doseRecord.findMany({
            where: { tenantId },
            orderBy: { date: "desc" },
          }),
          this.prisma.auditLog.findMany({
            where: { tenantId, action: "DOSE_SOURCE", resource: "dose_record" },
            select: { resourceId: true, detail: true },
          }),
        ]);
        const metaById = new Map<
          string,
          {
            source: "RDSR" | "MANUAL";
            ageGroup: "adult" | "child";
            warnings: string[];
          }
        >();
        for (const log of sourceLogs) {
          if (!log.resourceId) continue;
          const detail = (log.detail ?? {}) as Record<string, unknown>;
          const source = detail["source"] === "MANUAL" ? "MANUAL" : "RDSR";
          const ageGroup = detail["ageGroup"] === "child" ? "child" : "adult";
          const warnings = Array.isArray(detail["warnings"])
            ? detail["warnings"].map((w) => String(w))
            : [];
          metaById.set(log.resourceId, { source, ageGroup, warnings });
        }
        return rows.map((row) => {
          const metric = metricOf(row.modality);
          const meta = metaById.get(row.id);
          return {
            id: row.id,
            patientId: row.patientId,
            patientName: row.patientName,
            examId: row.examId,
            studyUid: row.studyUid,
            modality: row.modality,
            bodyPart: row.bodyPart,
            ctdiVol: row.ctdiVol,
            dlp: row.dlp,
            ssde: row.ssde,
            agd: metric === "AGD" ? row.ctdiVol : null,
            dap: metric === "DAP" ? row.dlp : null,
            ageGroup: meta?.ageGroup ?? "adult",
            source: meta?.source ?? (row.examId ? "MANUAL" : "RDSR"),
            warnings: meta?.warnings ?? [],
            date: isoDate(row.date),
            createdAt: row.createdAt.toISOString(),
          };
        });
      } catch {
        // DB unavailable - fall back to in-memory store
      }
    }
    return Array.from(this.parsedStore.values());
  }

  private toResult(
    record: StoredDoseRecord,
    level: "normal" | "warning" | "critical",
  ): RdsrResult {
    const metric = metricOf(record.modality);
    return {
      id: record.id,
      examId: record.examId ?? null,
      studyInstanceUid: record.studyUid,
      modality: record.modality,
      bodyPart: record.bodyPart,
      ctdivol:
        metric === "CTDIvol" && record.ctdiVol > 0 ? record.ctdiVol : null,
      dlp: metric === "CTDIvol" && record.dlp > 0 ? record.dlp : null,
      ssde: record.ssde ?? null,
      agd:
        metric === "AGD"
          ? (record.agd ?? (record.ctdiVol > 0 ? record.ctdiVol : null))
          : null,
      dap:
        metric === "DAP"
          ? (record.dap ?? (record.dlp > 0 ? record.dlp : null))
          : null,
      metric,
      warnings: [...record.warnings],
      source: record.source,
      ageGroup: record.ageGroup,
      totalExposure: 0,
      numberOfEvents: 0,
      examDate: record.date,
      alertLevel: level,
      patientId: record.patientId ?? null,
      patientName: record.patientName ?? null,
    };
  }

  private async notifyDoseAlert(
    record: StoredDoseRecord,
    level: "warning" | "critical",
  ): Promise<void> {
    if (level !== "critical" || !this.criticalAlert) return;
    const drl = await this.findDrl(
      record.modality,
      record.bodyPart,
      record.ageGroup,
    );
    const metric = metricOf(record.modality);
    const limit = drl ? this.metricLimit(drl, metric) : 0;
    const value = this.metricValue(record, metric);
    try {
      await this.criticalAlert.create({
        level: "critical",
        patientId: record.patientId ?? undefined,
        patientName: record.patientName ?? "未知患者",
        modality: record.modality,
        title: "辐射剂量严重超 DRL",
        description: `${record.modality}/${record.bodyPart} 实测 ${metric} ${value}, 超过 DRL ${limit} 的 150%, 需立即剂量复核`,
      });
    } catch {
      // 危急值告警创建失败不阻断剂量记录
    }
  }

  async parse(req: RdsrParseRequest): Promise<RdsrResult> {
    const json = req.dicomJson;
    if (
      !json ||
      typeof json !== "object" ||
      Array.isArray(json) ||
      Object.keys(json).length === 0
    ) {
      throw new BadRequestException({
        code: "RDSR_INVALID_INPUT",
        message: "未提供 DICOM JSON, 拒绝生成剂量记录",
      });
    }
    const examId = req.examId?.trim() || undefined;
    type LinkedExam = {
      id: string;
      patientId: string;
      patient?: { name?: string | null } | null;
    };
    let linkedExam: LinkedExam | null = null;
    if (examId) {
      if (!this.prisma?.exam?.findFirst) {
        throw new BadRequestException({
          code: "RDSR_EXAM_LINK_UNAVAILABLE",
          message: "检查关联不可用 (数据库未就绪)",
        });
      }
      const loaded = (await this.prisma.exam.findFirst({
        where: { id: examId, tenantId: currentTenantId() },
        select: {
          id: true,
          patientId: true,
          patient: { select: { name: true } },
        },
      })) as LinkedExam | null;
      if (!loaded) {
        throw new NotFoundException(`检查 ${examId} 不存在`);
      }
      if (req.patientId && req.patientId !== loaded.patientId) {
        throw new BadRequestException({
          code: "RDSR_PATIENT_EXAM_MISMATCH",
          message: `患者 ${req.patientId} 与检查 ${examId} 所属患者 ${loaded.patientId} 不一致`,
        });
      }
      linkedExam = loaded;
    }
    const rawModality =
      req.modality ??
      (typeof json["Modality"] === "string"
        ? (json["Modality"] as string)
        : "CT");
    const modality =
      rawModality.toUpperCase() === "DSA" ? "RF" : rawModality.toUpperCase();
    const metric = metricOf(modality);
    const warnings: string[] = [];

    const bodyPartValue =
      typeof json["BodyPartExamined"] === "string" &&
      json["BodyPartExamined"] !== ""
        ? (json["BodyPartExamined"] as string)
        : undefined;
    if (!bodyPartValue) warnings.push("缺少检查部位");
    const bodyPart = bodyPartValue ?? "未指定";

    let ctdiVol: number | undefined;
    let dlp: number | undefined;
    let ssde: number | undefined;
    let agd: number | undefined;
    let dap: number | undefined;

    if (metric === "CTDIvol") {
      ctdiVol =
        pickNumber(json, ["CTDIvol", "ctdivol", "(0018,9345)"]) ??
        findContentItem(json, ["113840", "113841", "ctdi"]);
      dlp =
        pickNumber(json, ["DLP", "dlp", "(0018,9342)", "TotalDose"]) ??
        findContentItem(json, ["113855", "dlp"]);
      ssde =
        pickNumber(json, ["SSDE", "ssde", "(0018,9345)ssde"]) ??
        findContentItem(json, ["113844", "113846", "ssde"]);
      if (ctdiVol === undefined) warnings.push("缺少 CTDIvol");
      if (dlp === undefined) warnings.push("缺少 DLP");
      if (ssde === undefined) warnings.push("缺少 SSDE");
      if (ctdiVol === undefined && dlp === undefined) {
        throw new BadRequestException({
          code: "RDSR_NO_DOSE",
          message: "RDSR 中缺少 CTDIvol 与 DLP, 拒绝生成剂量记录",
        });
      }
    } else if (metric === "AGD") {
      agd =
        pickNumber(json, ["AGD", "agd", "AverageGlandularDose"]) ??
        findContentItem(json, ["111936", "agd", "glandular"]);
      if (agd === undefined) {
        throw new BadRequestException({
          code: "RDSR_NO_DOSE",
          message: "RDSR 中缺少 AGD, 拒绝生成剂量记录",
        });
      }
    } else {
      dap =
        pickNumber(json, ["DAP", "dap", "DoseAreaProduct", "(0018,115E)"]) ??
        findContentItem(json, ["113848", "113849", "dap", "dose area"]);
      if (dap === undefined) {
        throw new BadRequestException({
          code: "RDSR_NO_DOSE",
          message: "RDSR 中缺少 DAP, 拒绝生成剂量记录",
        });
      }
    }

    let studyUid =
      typeof json["StudyInstanceUID"] === "string" &&
      json["StudyInstanceUID"] !== ""
        ? (json["StudyInstanceUID"] as string)
        : undefined;
    if (!studyUid) {
      studyUid = `LOCAL-RDSR-${uuid()}`;
      warnings.push("缺少 StudyInstanceUID");
    }

    const rawStudyDate =
      typeof json["StudyDate"] === "string"
        ? (json["StudyDate"] as string)
        : undefined;
    const studyDate =
      rawStudyDate && /^\d{8}$/.test(rawStudyDate)
        ? `${rawStudyDate.slice(0, 4)}-${rawStudyDate.slice(4, 6)}-${rawStudyDate.slice(6, 8)}`
        : rawStudyDate;
    const examDate = req.examDate ?? studyDate ?? isoDate(new Date());

    const rawPatientName = json["PatientName"];
    const dicomPatientName =
      typeof rawPatientName === "string"
        ? rawPatientName
        : rawPatientName && typeof rawPatientName === "object"
          ? String(
              (rawPatientName as Record<string, unknown>)["Alphabetic"] ?? "",
            )
          : undefined;

    const ageYears =
      req.age ??
      parseDicomAge(json["PatientAge"]) ??
      toNumber(json["PatientAgeYears"]);
    const ageGroup = ageGroupOf(ageYears, req.ageGroup);

    const record: StoredDoseRecord = {
      id: uuid(),
      examId: examId ?? null,
      patientId:
        linkedExam?.patientId ??
        req.patientId ??
        (typeof json["PatientID"] === "string"
          ? (json["PatientID"] as string)
          : undefined),
      patientName:
        req.patientName ??
        linkedExam?.patient?.name ??
        (dicomPatientName !== "" ? dicomPatientName : undefined),
      studyUid,
      modality,
      bodyPart,
      ctdiVol:
        metric === "AGD" ? (agd ?? 0) : metric === "DAP" ? 0 : (ctdiVol ?? 0),
      dlp: metric === "DAP" ? (dap ?? 0) : metric === "AGD" ? 0 : (dlp ?? 0),
      ssde: ssde ?? null,
      agd: agd ?? null,
      dap: dap ?? null,
      ageGroup,
      source: "RDSR",
      warnings,
      date: examDate,
      createdAt: new Date().toISOString(),
    };

    const level = await this.levelFor(record);
    await this.saveRecord(record);
    if (linkedExam && metric === "CTDIvol") {
      const doseUpdate: Record<string, number> = {};
      if (ctdiVol !== undefined) doseUpdate.doseCtdivol = ctdiVol;
      if (dlp !== undefined) doseUpdate.doseDlp = dlp;
      if (Object.keys(doseUpdate).length > 0) {
        try {
          await this.prisma!.exam.updateMany({
            where: { id: linkedExam.id, tenantId: currentTenantId() },
            data: doseUpdate,
          });
        } catch {}
      }
    }
    if (level !== "normal") await this.notifyDoseAlert(record, level);
    return this.toResult(record, level);
  }

  async getDrls(
    modality?: string,
    bodyPart?: string,
    ageGroup?: "adult" | "child",
  ): Promise<DrlEntry[]> {
    await this.ensureDrlOverrides();
    const base = ageGroup === "child" ? CHILD_DRL_DATA : DRL_DATA;
    let data = base.map(
      (d) =>
        this.drlOverrideMap.get(
          `${d.modality}:${d.bodyPart}${ageGroup === "child" ? ":child" : ""}`,
        ) ?? d,
    );
    for (const override of this.drlOverrideMap.values()) {
      if (override.ageGroup && override.ageGroup !== ageGroup) continue;
      if (
        !data.some(
          (d) =>
            d.modality === override.modality &&
            d.bodyPart === override.bodyPart,
        )
      ) {
        data.push(override);
      }
    }
    if (modality) data = data.filter((d) => d.modality === modality);
    if (bodyPart) data = data.filter((d) => d.bodyPart === bodyPart);
    return data;
  }

  async setDrl(input: DrlUpsertInput): Promise<DrlEntry[]> {
    await this.ensureDrlOverrides();
    const modality = input.modality ?? "CT";
    const ageGroup = input.ageGroup ?? "adult";
    const key =
      ageGroup === "child"
        ? `${modality}:${input.bodyPart}:child`
        : `${modality}:${input.bodyPart}`;
    const base = (ageGroup === "child" ? CHILD_DRL_DATA : DRL_DATA).find(
      (d) => d.modality === modality && d.bodyPart === input.bodyPart,
    );
    const current = this.drlOverrideMap.get(key);
    const entry: DrlEntry = {
      modality,
      bodyPart: input.bodyPart,
      ctdivolDrl:
        input.ctdivolDrl ?? current?.ctdivolDrl ?? base?.ctdivolDrl ?? 0,
      dlpDrl: input.dlpDrl ?? current?.dlpDrl ?? base?.dlpDrl ?? 0,
      agdDrl: input.agdDrl ?? current?.agdDrl ?? base?.agdDrl,
      dapDrl: input.dapDrl ?? current?.dapDrl ?? base?.dapDrl,
      metric: metricOf(modality),
      source: input.source ?? current?.source ?? "自定义",
      ageGroup: ageGroup === "child" ? "child" : undefined,
    };
    this.drlOverrideMap.set(key, entry);
    await this.persistDrlOverrides();
    return this.getDrls();
  }

  /**
   * DRL 告警检查: 对比实例剂量 vs 阈值 (按模态/部位/年龄段), 返回超限列表。
   * critical (超阈值 150%) 时同步生成危急值告警 (CriticalAlertService), 完成告警闭环。
   */
  async check(records: DrlCheckRecordInput[]): Promise<DrlCheckSummary> {
    const overLimit: DrlCheckResult[] = [];
    let generatedAlertCount = 0;
    for (const rec of records) {
      const ageGroup = ageGroupOf(rec.age, rec.ageGroup);
      const drl = await this.findDrl(rec.modality, rec.bodyPart, ageGroup);
      if (!drl) continue;
      const metric = metricOf(rec.modality);
      const value =
        metric === "AGD"
          ? (rec.agd ?? rec.ctdivol ?? 0)
          : metric === "DAP"
            ? (rec.dap ?? rec.dlp ?? 0)
            : (rec.ctdivol ?? 0);
      const limit = this.metricLimit(drl, metric);
      const dlpLimit = metric === "CTDIvol" ? drl.dlpDrl : 0;
      const dlpValue = metric === "CTDIvol" ? (rec.dlp ?? 0) : 0;
      const overMetric = limit > 0 && value > limit;
      const overDlp = dlpLimit > 0 && dlpValue > dlpLimit;
      if (!overMetric && !overDlp) continue;
      const level: "warning" | "critical" =
        (limit > 0 && value > limit * 1.5) ||
        (dlpLimit > 0 && dlpValue > dlpLimit * 1.5)
          ? "critical"
          : "warning";
      let criticalAlertId: string | undefined;
      if (level === "critical" && this.criticalAlert) {
        try {
          const alert = await this.criticalAlert.create({
            level: "critical",
            patientId: rec.patientId,
            patientName: rec.patientName ?? "未知患者",
            modality: rec.modality,
            title: "辐射剂量严重超 DRL",
            description: `${rec.modality}/${rec.bodyPart} 实测 ${metric} ${value}${dlpLimit > 0 ? `、DLP ${dlpValue}` : ""}, 超过 DRL ${limit}${dlpLimit > 0 ? `/${dlpLimit}` : ""} 的 150%, 需立即剂量复核`,
          });
          criticalAlertId = alert.id;
          generatedAlertCount += 1;
        } catch {
          // 危急值告警创建失败不阻断检查
        }
      }
      const exceededBy = {
        ctdivol: limit > 0 ? +(((value - limit) / limit) * 100).toFixed(0) : 0,
        dlp:
          dlpLimit > 0
            ? +(((dlpValue - dlpLimit) / dlpLimit) * 100).toFixed(0)
            : 0,
      };
      const ageLabel = ageGroup === "child" ? "儿童" : "成人";
      const reason =
        level === "critical"
          ? `超过 ${ageLabel} ${metric} DRL ${limit}${dlpLimit > 0 ? `/${dlpLimit}` : ""} 的 150%`
          : `超过 ${ageLabel} ${metric} DRL ${limit}${dlpLimit > 0 ? `/${dlpLimit}` : ""}`;
      overLimit.push({
        id: uuid(),
        patientId: rec.patientId ?? null,
        patientName: rec.patientName ?? null,
        modality: rec.modality,
        bodyPart: rec.bodyPart,
        ctdivol: metric === "CTDIvol" ? (rec.ctdivol ?? 0) : value,
        dlp: metric === "CTDIvol" ? (rec.dlp ?? 0) : value,
        ssde: rec.ssde,
        examDate: rec.examDate ?? isoDate(new Date()),
        ageGroup,
        metric,
        level,
        ctdivolDrl: metric === "CTDIvol" ? drl.ctdivolDrl : limit,
        dlpDrl: metric === "CTDIvol" ? drl.dlpDrl : limit,
        exceededBy,
        reason,
        criticalAlertId,
      });
    }
    return {
      checked: records.length,
      overLimitCount: overLimit.length,
      warningCount: overLimit.filter((o) => o.level === "warning").length,
      criticalCount: overLimit.filter((o) => o.level === "critical").length,
      generatedAlertCount,
      overLimit,
    };
  }

  async getTodayStats(): Promise<TodayDoseStats> {
    const today = isoDate(new Date());
    const records = (await this.listRecords()).filter((r) => r.date === today);
    const levels = await Promise.all(records.map((r) => this.levelFor(r)));
    const byBodyPart = new Map<string, StoredDoseRecord[]>();
    for (const record of records) {
      const list = byBodyPart.get(record.bodyPart) ?? [];
      list.push(record);
      byBodyPart.set(record.bodyPart, list);
    }
    const bodyPartDistribution: BodyPartDoseStat[] = [];
    for (const [bodyPart, items] of byBodyPart) {
      const itemLevels = await Promise.all(items.map((r) => this.levelFor(r)));
      bodyPartDistribution.push({
        bodyPart,
        examCount: items.length,
        avgDlp: +(items.reduce((s, r) => s + r.dlp, 0) / items.length).toFixed(
          1,
        ),
        avgCtdiVol: +(
          items.reduce((s, r) => s + r.ctdiVol, 0) / items.length
        ).toFixed(1),
        overDrlCount: itemLevels.filter((l) => l !== "normal").length,
      });
    }
    bodyPartDistribution.sort((a, b) => b.examCount - a.examCount);
    const total = records.length;
    return {
      date: today,
      totalExams: total,
      avgDlp:
        total === 0
          ? 0
          : +(records.reduce((s, r) => s + r.dlp, 0) / total).toFixed(1),
      avgCtdiVol:
        total === 0
          ? 0
          : +(records.reduce((s, r) => s + r.ctdiVol, 0) / total).toFixed(1),
      maxDlp: total === 0 ? 0 : Math.max(...records.map((r) => r.dlp)),
      overDrlCount: levels.filter((l) => l !== "normal").length,
      warningCount: levels.filter((l) => l === "warning").length,
      criticalCount: levels.filter((l) => l === "critical").length,
      bodyPartDistribution,
    };
  }

  private async patientInfo(
    records: StoredDoseRecord[],
  ): Promise<Map<string, { name: string; gender: string; age: number }>> {
    const map = new Map<
      string,
      { name: string; gender: string; age: number }
    >();
    if (!this.prisma) return map;
    const ids = [
      ...new Set(
        records.map((r) => r.patientId).filter((id): id is string => !!id),
      ),
    ];
    if (ids.length === 0) return map;
    try {
      const rows = await this.prisma.patient.findMany({
        where: { tenantId: currentTenantId(), id: { in: ids } },
        select: { id: true, name: true, gender: true, birthDate: true },
      });
      const now = Date.now();
      for (const row of rows) {
        const age = row.birthDate
          ? Math.floor(
              (now - row.birthDate.getTime()) / (365.25 * 24 * 3600 * 1000),
            )
          : 0;
        map.set(row.id, { name: row.name, gender: String(row.gender), age });
      }
    } catch {
      // DB unavailable - no patient demographics
    }
    return map;
  }

  /** [G005 W3-BackendParity] GET /rdsr/pediatric — 儿童剂量记录 (仅真实 DoseRecord + 患者出生日期) */
  async getPediatric(): Promise<PediatricDoseRecord[]> {
    const records = await this.listRecords();
    if (records.length === 0) return [];
    const info = await this.patientInfo(records);
    const rows: PediatricDoseRecord[] = [];
    for (const r of records) {
      const patient = r.patientId ? info.get(r.patientId) : undefined;
      const age = patient?.age ?? 0;
      if (!patient || age <= 0 || age >= 15) continue;
      const level = await this.levelFor(r);
      const childDrl = await this.findDrl(r.modality, r.bodyPart, "child");
      const adultDrl = await this.findDrl(r.modality, r.bodyPart, "adult");
      const metric = metricOf(r.modality);
      const childLimit = childDrl ? this.metricLimit(childDrl, metric) : 0;
      const adultLimit = adultDrl ? this.metricLimit(adultDrl, metric) : 0;
      rows.push({
        id: r.id,
        patientId: r.patientId ?? "",
        patientName: patient.name,
        age,
        ageGroup: age < 5 ? "0-5岁" : age < 10 ? "5-10岁" : "10-15岁",
        gender: patient.gender,
        examDate: r.date,
        modality: r.modality,
        examItem: `${r.bodyPart}${r.modality}`,
        doseValue:
          metric === "AGD"
            ? (r.agd ?? r.ctdiVol)
            : metric === "DAP"
              ? (r.dap ?? r.dlp)
              : r.dlp,
        doseUnit:
          metric === "AGD" ? "mGy" : metric === "DAP" ? "cGy·cm²" : "mGy·cm",
        doseReductionFactor:
          adultLimit > 0 ? +(childLimit / adultLimit).toFixed(2) : 1,
        alertLevel: level,
        device: "未分配",
      });
    }
    return rows;
  }

  /** [G005 W8-Dose] GET /rdsr/staff — 工作人员个人剂量监测记录 (无剂量计数据表时返回空态) */
  async getStaffDose(): Promise<StaffDoseRecord[]> {
    return [];
  }

  /** [G005 W8-Dose] GET /rdsr/breast — 乳腺摄影 AGD 剂量记录 (来自真实 MG DoseRecord) */
  async getBreastDose(): Promise<BreastDoseRecord[]> {
    const records = (await this.listRecords()).filter(
      (r) => r.modality === "MG",
    );
    if (records.length === 0) return [];
    const info = await this.patientInfo(records);
    const rows: BreastDoseRecord[] = [];
    for (const r of records) {
      const level = await this.levelFor(r);
      const drl = await this.findDrl(r.modality, r.bodyPart, r.ageGroup);
      const patient = r.patientId ? info.get(r.patientId) : undefined;
      rows.push({
        id: r.id,
        patientId: r.patientId ?? "",
        patientName: r.patientName ?? patient?.name ?? "未知患者",
        age: patient?.age ?? 0,
        examDate: r.date,
        agd: r.agd ?? r.ctdiVol,
        doseUnit: "mGy",
        referenceValue: drl?.agdDrl ?? 0,
        alertLevel: level,
        recallStatus: "none",
        device: "MG",
      });
    }
    return rows;
  }

  /** [G005 W8-Dose] GET /rdsr/device/:id/history — 设备近 7 日剂量历史 (来自真实 DoseRecord) */
  async getDeviceHistory(deviceId: string): Promise<DeviceHistoryPoint[]> {
    const records = await this.listRecords();
    if (records.length === 0) return [];
    let modality: string | undefined;
    if (this.prisma) {
      try {
        const device = await this.prisma.device.findFirst({
          where: {
            tenantId: currentTenantId(),
            OR: [{ id: deviceId }, { code: deviceId }, { name: deviceId }],
          },
          select: { modality: true },
        });
        modality = device?.modality;
      } catch {
        // DB unavailable - no device resolution
      }
    }
    if (!modality) return [];
    const byDate = new Map<
      string,
      { dlp: number; ctdi: number[]; dap: number; count: number }
    >();
    for (const r of records.filter((x) => x.modality === modality)) {
      const entry = byDate.get(r.date) ?? {
        dlp: 0,
        ctdi: [],
        dap: 0,
        count: 0,
      };
      entry.dlp += r.dlp;
      entry.dap +=
        r.dap ?? (r.modality === "DR" || r.modality === "RF" ? r.dlp : 0);
      if (r.ctdiVol > 0) entry.ctdi.push(r.ctdiVol);
      entry.count += 1;
      byDate.set(r.date, entry);
    }
    return [...byDate.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-7)
      .map(([date, v]) => ({
        date: date.slice(5),
        DLP: +v.dlp.toFixed(1),
        CTDIvol:
          v.ctdi.length > 0
            ? +(v.ctdi.reduce((s, x) => s + x, 0) / v.ctdi.length).toFixed(1)
            : 0,
        DAP: +v.dap.toFixed(1),
        examCount: v.count,
      }));
  }

  /** [G005 W8-Dose] GET /rdsr/overview — 剂量总览 (真实 DoseRecord 聚合; 无数据为空) */
  async getDoseOverview(): Promise<DoseOverview> {
    const records = await this.listRecords();
    if (records.length === 0) {
      return {
        deviceDose: [],
        doseHistory: [],
        ctdivolTrend: [],
        deviceDap: [],
      };
    }
    const today = isoDate(new Date());
    const byDate = new Map<string, DoseHistoryPoint>();
    const ctdiByDate = new Map<string, number[]>();
    const byModality = new Map<
      string,
      {
        dlp: number;
        ctdi: number[];
        dap: number;
        count: number;
        todayDlp: number;
        todayCtdi: number[];
        todayDap: number;
        todayCount: number;
      }
    >();
    for (const r of records) {
      const history = byDate.get(r.date) ?? {
        date: r.date.slice(5),
        CT: 0,
        MR: 0,
        DR: 0,
        DSA: 0,
        MG: 0,
      };
      const dap =
        r.dap ?? (r.modality === "DR" || r.modality === "RF" ? r.dlp : 0);
      if (r.modality === "CT") history.CT += r.dlp;
      else if (r.modality === "MG") history.MG += r.agd ?? r.ctdiVol;
      else if (r.modality === "DR") history.DR += dap;
      else if (r.modality === "RF") history.DSA += dap;
      else if (r.modality === "MR") history.MR += r.dlp;
      byDate.set(r.date, history);
      if (r.modality === "CT") {
        const list = ctdiByDate.get(r.date) ?? [];
        if (r.ctdiVol > 0) list.push(r.ctdiVol);
        ctdiByDate.set(r.date, list);
      }
      const mod = byModality.get(r.modality) ?? {
        dlp: 0,
        ctdi: [],
        dap: 0,
        count: 0,
        todayDlp: 0,
        todayCtdi: [],
        todayDap: 0,
        todayCount: 0,
      };
      mod.dlp += r.dlp;
      mod.dap += dap;
      if (r.ctdiVol > 0) mod.ctdi.push(r.ctdiVol);
      mod.count += 1;
      if (r.date === today) {
        mod.todayDlp += r.dlp;
        mod.todayDap += dap;
        if (r.ctdiVol > 0) mod.todayCtdi.push(r.ctdiVol);
        mod.todayCount += 1;
      }
      byModality.set(r.modality, mod);
    }
    const deviceDose: DeviceDoseCard[] = [...byModality.entries()].map(
      ([device, v]) => {
        const avg =
          v.ctdi.length > 0
            ? v.ctdi.reduce((s, x) => s + x, 0) / v.ctdi.length
            : 0;
        const max = v.ctdi.length > 0 ? Math.max(...v.ctdi) : 0;
        return {
          device,
          todayDLP: +v.todayDlp.toFixed(1),
          todayCTDI:
            v.todayCtdi.length > 0
              ? +(
                  v.todayCtdi.reduce((s, x) => s + x, 0) / v.todayCtdi.length
                ).toFixed(1)
              : 0,
          todayDAP: +v.todayDap.toFixed(1),
          alertCount:
            records.filter((r) => r.modality === device).length -
            v.count +
            v.todayCount,
          status: "normal",
          examCount: v.count,
          utilizationRate: 0,
          avgCTDI: +avg.toFixed(1),
          maxCTDI: +max.toFixed(1),
        };
      },
    );
    return {
      deviceDose,
      doseHistory: [...byDate.values()].sort((a, b) =>
        a.date.localeCompare(b.date),
      ),
      ctdivolTrend: [...ctdiByDate.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([date, values]) => ({
          date: date.slice(5),
          CT1: +(values.reduce((s, x) => s + x, 0) / values.length).toFixed(1),
          CT2: 0,
          threshold: 0,
        })),
      deviceDap: [...byModality.entries()].map(([device, v]) => ({
        device,
        DAP: +v.dap.toFixed(1),
        threshold: 0,
        avgDAP: v.count > 0 ? +(v.dap / v.count).toFixed(1) : 0,
      })),
    };
  }

  async getStats(
    dateFrom?: string,
    dateTo?: string,
    modality?: string,
  ): Promise<RdsrStats> {
    let items = await this.listRecords();
    if (dateFrom) items = items.filter((x) => x.date >= dateFrom!);
    if (dateTo) items = items.filter((x) => x.date <= dateTo!);
    if (modality) items = items.filter((x) => x.modality === modality);

    const total = items.length;
    if (total === 0) {
      return {
        totalExams: 0,
        avgCtdivol: 0,
        avgDlp: 0,
        maxCtdivol: 0,
        maxDlp: 0,
        warningCount: 0,
        criticalCount: 0,
        trend: [],
      };
    }

    const levels = await Promise.all(items.map((r) => this.levelFor(r)));
    const trend: { date: string; avgCtdivol: number; avgDlp: number }[] = [];
    const byDate: Record<string, { ctdi: number[]; dlp: number[] }> = {};
    for (const item of items) {
      if (!byDate[item.date]) byDate[item.date] = { ctdi: [], dlp: [] };
      byDate[item.date]!.ctdi.push(item.ctdiVol);
      byDate[item.date]!.dlp.push(item.dlp);
    }
    for (const [date, vals] of Object.entries(byDate)) {
      trend.push({
        date,
        avgCtdivol: vals.ctdi.reduce((s, x) => s + x, 0) / vals.ctdi.length,
        avgDlp: vals.dlp.reduce((s, x) => s + x, 0) / vals.dlp.length,
      });
    }
    trend.sort((a, b) => a.date.localeCompare(b.date));

    return {
      totalExams: total,
      avgCtdivol: items.reduce((s, x) => s + x.ctdiVol, 0) / total,
      avgDlp: items.reduce((s, x) => s + x.dlp, 0) / total,
      maxCtdivol: Math.max(...items.map((x) => x.ctdiVol)),
      maxDlp: Math.max(...items.map((x) => x.dlp)),
      warningCount: levels.filter((l) => l === "warning").length,
      criticalCount: levels.filter((l) => l === "critical").length,
      trend,
    };
  }

  async searchPatients(search?: string): Promise<PatientDoseSummary[]> {
    const records = await this.listRecords();
    const groups = new Map<
      string,
      { patientId: string; patientName: string; items: StoredDoseRecord[] }
    >();
    for (const record of records) {
      const key =
        record.patientId && record.patientId !== ""
          ? `id:${record.patientId}`
          : `name:${record.patientName ?? "unknown"}`;
      let group = groups.get(key);
      if (!group) {
        group = {
          patientId: record.patientId ?? record.patientName ?? key,
          patientName: record.patientName ?? record.patientId ?? "未知患者",
          items: [],
        };
        groups.set(key, group);
      }
      group.items.push(record);
    }
    const now = new Date();
    const cutoff30 = addDays(now, -30);
    const cutoff365 = addDays(now, -365);
    const summaries: PatientDoseSummary[] = [];
    for (const group of groups.values()) {
      const sorted = [...group.items].sort((a, b) =>
        a.date.localeCompare(b.date),
      );
      const dlp30 = sorted
        .filter((r) => r.date >= isoDate(cutoff30))
        .reduce((s, r) => s + r.dlp, 0);
      const dlp1y = sorted
        .filter((r) => r.date >= isoDate(cutoff365))
        .reduce((s, r) => s + r.dlp, 0);
      const levels = await Promise.all(sorted.map((r) => this.levelFor(r)));
      summaries.push({
        patientId: group.patientId,
        patientName: group.patientName,
        examCount: sorted.length,
        firstExamDate: sorted[0]!.date,
        lastExamDate: sorted[sorted.length - 1]!.date,
        totalDlp30d: +dlp30.toFixed(1),
        totalDlp1y: +dlp1y.toFixed(1),
        overDrlCount: levels.filter((l) => l !== "normal").length,
      });
    }
    if (search && search.trim() !== "") {
      const keyword = search.trim().toLowerCase();
      return summaries.filter(
        (s) =>
          s.patientName.toLowerCase().includes(keyword) ||
          s.patientId.toLowerCase().includes(keyword),
      );
    }
    return summaries.sort((a, b) => b.totalDlp1y - a.totalDlp1y);
  }

  async getPatientCumulative(patientId: string): Promise<CumulativeDose> {
    const records = (await this.listRecords())
      .filter((r) => r.patientId === patientId)
      .sort((a, b) => b.date.localeCompare(a.date));
    if (records.length === 0) {
      throw new NotFoundException(`未找到患者 ${patientId} 的剂量记录`);
    }
    const now = new Date();
    const cutoff30 = isoDate(addDays(now, -30));
    const cutoff365 = isoDate(addDays(now, -365));
    const totalDlp30d = records
      .filter((r) => r.date >= cutoff30)
      .reduce((s, r) => s + r.dlp, 0);
    const totalDlp1y = records
      .filter((r) => r.date >= cutoff365)
      .reduce((s, r) => s + r.dlp, 0);
    const totalCtdiVol1y = records
      .filter((r) => r.date >= cutoff365)
      .reduce((s, r) => s + r.ctdiVol, 0);
    const monthlyTrend: { month: string; totalDlp: number }[] = [];
    for (let i = 11; i >= 0; i--) {
      const monthDate = addDays(now, -30 * i);
      const month = monthDate.toISOString().slice(0, 7);
      const monthDlp = records
        .filter((r) => r.date.startsWith(month))
        .reduce((s, r) => s + r.dlp, 0);
      monthlyTrend.push({ month, totalDlp: +monthDlp.toFixed(1) });
    }
    const levels = await Promise.all(records.map((r) => this.levelFor(r)));
    return {
      patientId,
      patientName: records[0]!.patientName ?? patientId,
      totalExams: records.length,
      totalDlp30d: +totalDlp30d.toFixed(1),
      totalDlp1y: +totalDlp1y.toFixed(1),
      totalCtdiVol1y: +totalCtdiVol1y.toFixed(1),
      annualLimit: ANNUAL_DLP_LIMIT,
      percentOfLimit30d: +((totalDlp30d / ANNUAL_DLP_LIMIT) * 100).toFixed(1),
      percentOfLimit1y: +((totalDlp1y / ANNUAL_DLP_LIMIT) * 100).toFixed(1),
      monthlyTrend,
      exams: records.map((r, idx) => this.toResult(r, levels[idx]!)),
    };
  }

  private async loadAcks(): Promise<Map<string, string>> {
    if (!this.prisma) return this.ackMap;
    try {
      const rows = await this.prisma.auditLog.findMany({
        where: {
          tenantId: currentTenantId(),
          action: "DRL_ALERT_ACK",
          resource: "dose_record",
        },
        select: { resourceId: true, createdAt: true },
      });
      for (const row of rows) {
        if (row.resourceId && !this.ackMap.has(row.resourceId))
          this.ackMap.set(row.resourceId, row.createdAt.toISOString());
      }
    } catch {
      // DB unavailable - keep in-memory acknowledgements
    }
    return this.ackMap;
  }

  private async persistAck(id: string, ackedAt: string): Promise<void> {
    if (!this.prisma) return;
    try {
      await this.prisma.auditLog.create({
        data: {
          tenantId: currentTenantId(),
          action: "DRL_ALERT_ACK",
          resource: "dose_record",
          resourceId: id,
          detail: { ackedAt },
        },
      });
    } catch {
      // DB unavailable - in-memory only
    }
  }

  async getAlerts(status?: string): Promise<DoseAlert[]> {
    const records = await this.listRecords();
    await this.loadAcks();
    const alerts: DoseAlert[] = [];
    for (const record of records) {
      const level = await this.levelFor(record);
      if (level === "normal") continue;
      const drl = await this.findDrl(
        record.modality,
        record.bodyPart,
        record.ageGroup,
      );
      const metric = metricOf(record.modality);
      const limit = drl ? this.metricLimit(drl, metric) : 0;
      const value = this.metricValue(record, metric);
      const ackedAt = this.ackMap.get(record.id);
      alerts.push({
        id: record.id,
        patientId: record.patientId ?? null,
        patientName: record.patientName ?? "未知患者",
        modality: record.modality,
        bodyPart: record.bodyPart,
        ctdivol: metric === "CTDIvol" ? record.ctdiVol : value,
        dlp: metric === "CTDIvol" ? record.dlp : value,
        ssde: record.ssde ?? undefined,
        metric,
        ageGroup: record.ageGroup,
        date: record.date,
        level,
        ctdivolDrl: metric === "CTDIvol" ? (drl?.ctdivolDrl ?? 0) : limit,
        dlpDrl: metric === "CTDIvol" ? (drl?.dlpDrl ?? 0) : limit,
        acknowledged: ackedAt !== undefined,
        ackedAt,
      });
    }
    alerts.sort((a, b) => b.date.localeCompare(a.date) || b.dlp - a.dlp);
    if (status === "pending") return alerts.filter((a) => !a.acknowledged);
    if (status === "acknowledged") return alerts.filter((a) => a.acknowledged);
    return alerts;
  }

  async ackAlert(id: string): Promise<DoseAlert> {
    const records = await this.listRecords();
    const record = records.find((r) => r.id === id);
    if (!record) throw new NotFoundException(`未找到告警 ${id}`);
    const level = await this.levelFor(record);
    if (level === "normal")
      throw new NotFoundException(`记录 ${id} 未触发告警`);
    await this.loadAcks();
    if (!this.ackMap.has(id)) {
      const ackedAt = new Date().toISOString();
      this.ackMap.set(id, ackedAt);
      await this.persistAck(id, ackedAt);
    }
    const drl = await this.findDrl(
      record.modality,
      record.bodyPart,
      record.ageGroup,
    );
    const metric = metricOf(record.modality);
    const limit = drl ? this.metricLimit(drl, metric) : 0;
    const value = this.metricValue(record, metric);
    return {
      id,
      patientId: record.patientId ?? null,
      patientName: record.patientName ?? "未知患者",
      modality: record.modality,
      bodyPart: record.bodyPart,
      ctdivol: metric === "CTDIvol" ? record.ctdiVol : value,
      dlp: metric === "CTDIvol" ? record.dlp : value,
      ssde: record.ssde ?? undefined,
      metric,
      ageGroup: record.ageGroup,
      date: record.date,
      level,
      ctdivolDrl: metric === "CTDIvol" ? (drl?.ctdivolDrl ?? 0) : limit,
      dlpDrl: metric === "CTDIvol" ? (drl?.dlpDrl ?? 0) : limit,
      acknowledged: true,
      ackedAt: this.ackMap.get(id),
    };
  }
}
