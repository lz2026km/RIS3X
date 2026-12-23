/**
 * G005 放射RIS - Analytics 类型定义 v3.0.7
 * Phase A1-A12: KPI 引擎 / 实时大盘 / 报告生成 / 图表转换 / 导出 / 热力图 /
 *              时序 / 预测 / 队列 / 基准
 */

// ============================================================
// 通用
// ============================================================
export type KpiCategory =
  | "volume" // 数量
  | "timeliness" // 时效
  | "quality" // 质量
  | "efficiency" // 效率
  | "safety" // 安全
  | "finance" // 财务
  | "experience" // 体验
  | "utilization" // 利用率
  | "satisfaction"; // 满意度

type KpiFormat =
  "number" | "percent" | "minutes" | "hours" | "days" | "currency" | "score";

type TrendDirection = "up" | "down" | "flat";

export type Period = "today" | "week" | "month" | "quarter" | "year" | "custom";

export interface TimeRange {
  start: string; // ISO date
  end: string;
}

// ============================================================
// KPI 指标定义
// ============================================================
export interface KpiDefinition {
  id: string;
  code: string; // 业务代号 KPI-001
  name: string; // 中文名
  category: KpiCategory;
  format: KpiFormat;
  unit: string; // 后缀显示
  description: string;
  formula?: string; // 计算公式(描述)
  higherIsBetter: boolean; // 越高越好?
  target?: number; // 目标值
  warning?: number; // 警戒值
  source: string; // 数据源
  tags: string[];
  refreshSec: number; // 刷新周期(秒)
}

export interface KpiValue {
  kpiId: string;
  value: number;
  previous?: number; // 上一周期
  yoy?: number; // 同比
  mom?: number; // 环比
  trend: TrendDirection;
  target?: number;
  achieved?: number; // 完成率(百分比)
  sparkline?: number[]; // 最近 N 个数据点
  updatedAt: string;
}

export interface KpiSnapshot {
  period: Period;
  range: TimeRange;
  values: KpiValue[];
  generatedAt: string;
} // ============================================================
// 自定义报告
// ============================================================
interface ReportSection {
  id: string;
  title: string;
  type:
    | "kpi-grid"
    | "chart"
    | "table"
    | "text"
    | "heatmap"
    | "cohort"
    | "benchmark";
  source: string; // 数据源(图表ID / KPI ID)
  options?: Record<string, unknown>;
}

export interface ReportTemplate {
  id: string;
  name: string;
  description: string;
  sections: ReportSection[];
  schedule?: "manual" | "daily" | "weekly" | "monthly";
  recipients?: string[];
  createdAt: string;
}

// ============================================================
// 可视化
// ============================================================
export type ChartKind =
  | "line"
  | "bar"
  | "pie"
  | "area"
  | "scatter"
  | "radar"
  | "funnel"
  | "sankey"
  | "heatmap"
  | "gauge"
  | "sparkline"; // ============================================================
// 导出
// ============================================================
export type ExportFormat = "xlsx" | "csv" | "pdf" | "json";
// ============================================================
// 热力图
// ============================================================
export interface HeatmapCell {
  row: string;
  col: string;
  value: number;
  intensity: number; // 0..1
}
// ============================================================
// 时序
// ============================================================
export interface TimeSeriesPoint {
  t: string; // ISO
  v: number;
  meta?: Record<string, unknown>;
}
export interface ForecastPoint {
  t: string;
  predicted: number;
  lower: number;
  upper: number;
}
// ============================================================
// 队列分析
// ============================================================
export interface CohortDefinition {
  id: string;
  name: string;
  filter: CohortFilter;
  size: number;
}

interface CohortFilter {
  ageMin?: number;
  ageMax?: number;
  gender?: "男" | "女";
  modality?: string[];
  bodyPart?: string[];
  diagnosis?: string[];
  dateRange?: TimeRange;
}
export type DashboardWidget = {
  id: string;
  title: string;
  type: string;
  size: "sm" | "md" | "lg";
  position: number;
  visible: boolean;
  settings: Record<string, unknown>;
};
