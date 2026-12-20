/**
 * [v3.0.6.32-1 D] TAT (Turnaround Time, 周转时间) 计算器
 *
 * 口径: 检查开始 → 报告签发 (signedAt, 缺失时回退 publishedAt)。
 *   - 纯函数, 不读取当前时间: 所有时间戳由调用方传入, 测试可用固定时间戳复现。
 *   - 未签发 (既无 signedAt 也无 publishedAt) 不计算 → excluded: 'not-issued'。
 *   - 已取消/已撤回的检查或报告不计算 → excluded: 'cancelled'。
 *   - 异常时间戳 → excluded: 'invalid-timestamp'; 结束早于开始 → 'negative-duration'。
 *   - 跨天不做任何切分: 直接按 epoch 毫秒差计算。
 *
 * 使用方: src/services/mockBackend/olapHandlers.ts (avg_report_time 指标)。
 */

/** 可接受的时间戳形态: ISO 字符串 / epoch 毫秒 / Date */
export type TimestampInput = string | number | Date | null | undefined;

export type TatStartNode =
  "examStartedAt" | "examCompletedAt" | "reportCreatedAt";
export type TatEndNode = "reportSignedAt" | "reportPublishedAt";

/** 不参与 TAT 统计的原因 */
export type TatExclusionReason =
  | "cancelled"
  | "not-issued"
  | "missing-start"
  | "invalid-timestamp"
  | "negative-duration";

export interface TatInput {
  /** 检查开始 (首选起点) */
  examStartedAt?: TimestampInput;
  /** 检查完成 (无开始时间时的次选起点) */
  examCompletedAt?: TimestampInput;
  /** 报告创建 (最后兜底起点) */
  reportCreatedAt?: TimestampInput;
  /** 报告签发 (首选终点) */
  reportSignedAt?: TimestampInput;
  /** 报告发布 (无签发时间时回退) */
  reportPublishedAt?: TimestampInput;
  /** 取消时间: 只要存在即视为取消 */
  cancelledAt?: TimestampInput;
  /** 检查状态 (CANCELLED / 已取消 ...) */
  examState?: string | null;
  /** 报告状态 (WITHDRAWN / 已撤回 ...) */
  reportState?: string | null;
}

export interface TatResult {
  /** 分钟数 (保留 1 位小数); 不可计算时为 null */
  minutes: number | null;
  /** 实际采用的起点/终点 ISO 时间 */
  startAt: string | null;
  endAt: string | null;
  startNode: TatStartNode | null;
  endNode: TatEndNode | null;
  /** 不可计算的原因; 可计算时为 null */
  excluded: TatExclusionReason | null;
}

export interface TatSummary {
  /** 输入样本总数 */
  total: number;
  /** 有效样本数 (minutes != null) */
  counted: number;
  avgMinutes: number;
  medianMinutes: number;
  p90Minutes: number;
  minMinutes: number;
  maxMinutes: number;
  /** 各排除原因计数 (全部键均存在, 无则为 0) */
  excluded: Record<TatExclusionReason, number>;
}

/** 视为「取消/撤回」的状态集合 (大小写不敏感; 中英文兼容) */
const CANCELLED_STATES = new Set([
  "CANCELLED",
  "CANCELED",
  "WITHDRAWN",
  "VOID",
  "已取消",
  "已撤回",
  "作废",
]);

export function isCancelledStatus(state?: string | null): boolean {
  if (state === null || state === undefined || state === "") return false;
  return CANCELLED_STATES.has(String(state).trim().toUpperCase());
}

interface TimestampProbe {
  /** 字段是否提供了值 (区分「缺失」与「非法」) */
  present: boolean;
  /** 合法 epoch 毫秒; 缺失或非法时为 null */
  ms: number | null;
}

function probeTimestamp(value: TimestampInput): TimestampProbe {
  if (value === null || value === undefined || value === "") {
    return { present: false, ms: null };
  }
  let ms: number;
  if (value instanceof Date) ms = value.getTime();
  else if (typeof value === "number") ms = value;
  else ms = Date.parse(String(value));
  return { present: true, ms: Number.isFinite(ms) ? ms : null };
}

/** 解析时间戳为 epoch 毫秒; 缺失/非法返回 null */
export function toEpochMs(value: TimestampInput): number | null {
  return probeTimestamp(value).ms;
}

function firstPresent<T extends string>(
  candidates: ReadonlyArray<readonly [T, TimestampInput]>,
): { node: T | null; probe: TimestampProbe } {
  for (const [node, value] of candidates) {
    const probe = probeTimestamp(value);
    // 首个「提供了值」的节点即被采用: 即便它非法也不静默跳过, 避免掩盖脏数据
    if (probe.present) return { node, probe };
  }
  return { node: null, probe: { present: false, ms: null } };
}

const round1 = (v: number): number => Math.round(v * 10) / 10;

const emptyResult = (excluded: TatExclusionReason): TatResult => ({
  minutes: null,
  startAt: null,
  endAt: null,
  startNode: null,
  endNode: null,
  excluded,
});

/**
 * 计算单份报告的 TAT (分钟)。
 * 判定顺序: 取消 → 未签发 → 异常时间戳 → 缺失起点 → 负时长。
 */
export function computeReportTat(input: TatInput): TatResult {
  if (
    probeTimestamp(input.cancelledAt).present ||
    isCancelledStatus(input.examState) ||
    isCancelledStatus(input.reportState)
  ) {
    return emptyResult("cancelled");
  }

  const end = firstPresent<TatEndNode>([
    ["reportSignedAt", input.reportSignedAt],
    ["reportPublishedAt", input.reportPublishedAt],
  ]);
  if (!end.node) return emptyResult("not-issued");
  if (end.probe.ms === null) return emptyResult("invalid-timestamp");

  const start = firstPresent<TatStartNode>([
    ["examStartedAt", input.examStartedAt],
    ["examCompletedAt", input.examCompletedAt],
    ["reportCreatedAt", input.reportCreatedAt],
  ]);
  if (!start.node) return emptyResult("missing-start");
  if (start.probe.ms === null) return emptyResult("invalid-timestamp");

  const startMs = start.probe.ms;
  const endMs = end.probe.ms;
  if (endMs < startMs) return emptyResult("negative-duration");

  return {
    minutes: round1((endMs - startMs) / 60000),
    startAt: new Date(startMs).toISOString(),
    endAt: new Date(endMs).toISOString(),
    startNode: start.node,
    endNode: end.node,
    excluded: null,
  };
}

/** 最近秩百分位 (nearest-rank), 输入需已升序 */
function nearestRank(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const rank = Math.ceil((p / 100) * sorted.length);
  const idx = Math.min(sorted.length - 1, Math.max(0, rank - 1));
  return sorted[idx] ?? 0;
}

/** 汇总 TAT: 平均值 / 中位数 / P90 / 极值 + 排除原因计数 */
export function summarizeTat(results: TatResult[]): TatSummary {
  const excluded: Record<TatExclusionReason, number> = {
    cancelled: 0,
    "not-issued": 0,
    "missing-start": 0,
    "invalid-timestamp": 0,
    "negative-duration": 0,
  };
  const values: number[] = [];
  for (const r of results) {
    if (r.minutes !== null) {
      values.push(r.minutes);
    } else if (r.excluded) {
      excluded[r.excluded] += 1;
    }
  }
  values.sort((a, b) => a - b);
  const counted = values.length;
  const sum = values.reduce((s, v) => s + v, 0);
  return {
    total: results.length,
    counted,
    avgMinutes: counted > 0 ? round1(sum / counted) : 0,
    medianMinutes: counted > 0 ? round1(nearestRank(values, 50)) : 0,
    p90Minutes: counted > 0 ? round1(nearestRank(values, 90)) : 0,
    minMinutes: counted > 0 ? (values[0] ?? 0) : 0,
    maxMinutes: counted > 0 ? (values[counted - 1] ?? 0) : 0,
    excluded,
  };
}
