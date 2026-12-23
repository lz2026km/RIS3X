// ============================================================
// G005 放射RIS系统 v3.0.6.5 - 测量/标注类型定义
// Phase R11: 病灶追踪 / 3D 测量 / ROI / 标注库 / DICOM SR TID 1500/1501
// 15 升级点:病灶追踪 / 3D / ROI / Livewire / RegionGrow / 库 / TID 1500 / TID 1501 / De-ID / AI 桥接
// ============================================================

// ---------- 1. 病灶追踪 (Lesion Tracking) ----------
/** 病灶追踪 ID(同一病灶跨 study 同一 ID) */
type LesionTrackingId = string;

/** 病灶分类 */
type LesionCategory =
  | "target" // 靶病灶 (RECIST target)
  | "non-target" // 非靶病灶
  | "new" // 新发病灶
  | "resolved"; // 已消退

/** 解剖位置编码 (RID/RadLex 兼容字符串) */
interface LesionLocation {
  /** 解剖区域(头颈/胸/腹/盆/脊柱/四肢) */
  region: string;
  /** 器官 (肺/肝/肾/淋巴...) */
  organ: string;
  /** 亚结构 (右肺上叶尖段...) */
  subStructure?: string;
  /** SNOMED CT 编码 (可选) */
  snomedCode?: string;
  /** RadLex 编码 (可选) */
  radLexCode?: string;
}

/** 单个研究中的病灶快照 */
export interface LesionSnapshot {
  studyInstanceUID: string;
  seriesInstanceUID?: string;
  sopInstanceUID?: string;
  acquisitionDate: string;
  /** 长径 mm */
  longDiameter: number;
  /** 短径 mm */
  shortDiameter?: number;
  /** 体积 mm³ (3D 分割时存在) */
  volume?: number;
  /** HU 平均值 */
  meanHU?: number;
  /** 响应评估类别 */
  response?: "CR" | "PR" | "SD" | "PD" | "NE";
  /** 备注 */
  notes?: string;
}

/** 病灶追踪记录 (跨多次研究) */
export interface TrackedLesion {
  id: LesionTrackingId;
  patientId: string;
  label: string; // 病灶 #1
  category: LesionCategory;
  location: LesionLocation;
  /** 历次快照(按检查日期升序) */
  snapshots: LesionSnapshot[];
  /** 基线日期 */
  baselineDate: string;
  /** 整体响应(最新一次评估) */
  overallResponse?: "CR" | "PR" | "SD" | "PD" | "NE";
  createdAt: string;
  createdBy: string;
}

// ---------- 3. ROI ----------
/** ROI 类型 */
export type RoiType =
  "freehand" | "livewire" | "regionGrow" | "ellipse" | "rectangle";

/** 自由手绘 ROI */
export interface FreehandRoi {
  id: string;
  type: "freehand";
  /** 闭合多边形点(像素坐标) */
  points: Array<{ x: number; y: number }>;
  /** 像素间距 mm */
  pixelSpacing: [number, number];
  /** 统计 */
  area: number; // mm²
  perimeter: number; // mm
  pixelCount: number;
  meanHU: number;
  minHU: number;
  maxHU: number;
  stdHU: number;
  /** 是否闭合 */
  closed: boolean;
}

// ---------- 5. DICOM PS3.15 De-identification ----------
/** De-ID 配置 */
export interface DeIdentifyConfig {
  /** 移除患者姓名 */
  removePatientName: boolean;
  /** 移除患者 ID (替换为哈希) */
  removePatientId: boolean;
  /** 移除患者出生日期 (保留年/月份) */
  removePatientBirthDate: "full" | "keepYearMonth" | "keepYear" | "keep";
  /** 移除检查日期 */
  removeStudyDate: "full" | "keepYear" | "shift" | "keep";
  /** 日期偏移天数(用于保留时间线) */
  dateShiftDays: number;
  /** 移除机构信息 */
  removeInstitution: boolean;
  /** 移除设备序列号 */
  removeDeviceSerial: boolean;
  /** 移除私人标签 */
  removePrivateTags: boolean;
  /** 保留的私有标签列表 */
  retainPrivateTags: string[];
  /** 默认配置 */
  preset: "basic" | "clean" | "full" | "research" | "custom";
}

/** De-ID 结果 */
export interface DeIdentifyResult {
  /** 处理过的 tag 集合 */
  elements: Array<{
    tag: string;
    action: "retain" | "replace" | "remove" | "empty" | "hash" | "shift";
    originalValue?: string;
    newValue?: string;
  }>;
  /** 处理摘要 */
  summary: {
    retained: number;
    replaced: number;
    removed: number;
    emptied: number;
    hashed: number;
    shifted: number;
  };
  /** 配置指纹(用于追溯) */
  configFingerprint: string;
}
