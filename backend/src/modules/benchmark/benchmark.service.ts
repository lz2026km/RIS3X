import { Injectable, Logger } from "@nestjs/common";
import { CacheService } from "../../cache/cache.service";
import { getCurrentTenantId } from "../../common/interceptors/tenant-context.interceptor";

export interface MetricDef {
  code: string;
  name: string;
  unit: string;
  higherIsBetter: boolean;
}

export interface CompareRequest {
  metricCode: string;
  timeRange: { start: string; end: string };
  compareMode: "yoy" | "qoq";
  dimension?: "dept" | "site" | "time";
  dimensionValues?: string[];
}

export interface CompareResult {
  metricName: string;
  current: number;
  previous: number;
  delta: number;
  deltaPercent: number;
  breakdown?: { label: string; current: number; previous: number }[];
  source?: "demo" | "db";
}

export interface CrossSiteRequest {
  metricCodes: string[];
  siteIds: string[];
  timeRange: { start: string; end: string };
}

export interface CrossSiteResult {
  siteId: string;
  siteName: string;
  values: Record<string, number>;
  source?: "demo" | "db";
}

export interface StatsSummary {
  totalExams: number;
  positiveRate: number;
  gradeARate: number;
  reportOnTimeRate: number;
  criticalClosedRate: number;
  totalCases: number;
  source?: "demo" | "db";
}

const METRICS: MetricDef[] = [
  { code: "exam_count", name: "检查量", unit: "例", higherIsBetter: true },
  { code: "positive_rate", name: "阳性率", unit: "%", higherIsBetter: false },
  { code: "grade_a_rate", name: "甲级片率", unit: "%", higherIsBetter: true },
  {
    code: "report_ontime_rate",
    name: "报告及时率",
    unit: "%",
    higherIsBetter: true,
  },
  {
    code: "critical_closed_rate",
    name: "危急值闭环率",
    unit: "%",
    higherIsBetter: true,
  },
];

const SITES = ["本院", "东院区", "西院区", "南院区", "北院区"];
const DEPTS = ["放射科", "CT室", "MR室", "超声科", "核医学科"];

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function seededRand(min: number, max: number, seedInput: string): number {
  let a = hashSeed(seedInput);
  a = (a + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  const r = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return Math.round((r * (max - min) + min) * 100) / 100;
}

@Injectable()
export class BenchmarkService {
  private readonly logger = new Logger(BenchmarkService.name);
  constructor(private readonly cache: CacheService) {}

  getMetrics(): MetricDef[] {
    return METRICS;
  }

  async compare(req: CompareRequest): Promise<CompareResult> {
    const metric =
      METRICS.find((m) => m.code === req.metricCode) ?? METRICS[0]!;
    const tenantId = getCurrentTenantId();
    const seedBase = [
      "benchmark:compare",
      tenantId,
      req.metricCode,
      req.compareMode,
      req.timeRange.start,
      req.timeRange.end,
      req.dimension ?? "none",
      (req.dimensionValues ?? []).join(","),
    ].join("|");
    const current = seededRand(60, 98, `${seedBase}|current`);
    const previous = seededRand(50, current, `${seedBase}|previous`);
    const delta = Math.round((current - previous) * 100) / 100;
    const deltaPercent =
      previous > 0 ? Math.round((delta / previous) * 10000) / 100 : 0;

    const result: CompareResult = {
      metricName: metric.name,
      current,
      previous,
      delta,
      deltaPercent,
      source: "demo",
    };

    if (req.dimension === "dept") {
      result.breakdown = DEPTS.map((d) => ({
        label: d,
        current: seededRand(55, 99, `${seedBase}|dept|${d}|current`),
        previous: seededRand(50, 95, `${seedBase}|dept|${d}|previous`),
      }));
    } else if (req.dimension === "site") {
      result.breakdown = SITES.map((s) => ({
        label: s,
        current: seededRand(55, 99, `${seedBase}|site|${s}|current`),
        previous: seededRand(50, 95, `${seedBase}|site|${s}|previous`),
      }));
    } else if (req.dimension === "time") {
      const months = 12;
      result.breakdown = Array.from({ length: months }, (_, i) => {
        const d = new Date(req.timeRange.start);
        d.setMonth(d.getMonth() + i);
        const label = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
        return {
          label,
          current: seededRand(55, 99, `${seedBase}|time|${label}|current`),
          previous: seededRand(50, 95, `${seedBase}|time|${label}|previous`),
        };
      });
    }

    return result;
  }

  async crossSite(req: CrossSiteRequest): Promise<CrossSiteResult[]> {
    const tenantId = getCurrentTenantId();
    return req.siteIds.map((siteId, i) => ({
      siteId,
      siteName: SITES[i] ?? `院区${siteId}`,
      values: Object.fromEntries(
        req.metricCodes.map((code) => [
          code,
          seededRand(
            50,
            100,
            `benchmark:cross-site|${tenantId}|${siteId}|${code}|${req.timeRange.start}|${req.timeRange.end}`,
          ),
        ]),
      ),
      source: "demo",
    }));
  }

  async stats(siteId?: string): Promise<StatsSummary> {
    const tenantId = getCurrentTenantId();
    const site = siteId?.trim() || "all";
    const cacheKey = `benchmark:stats:${tenantId}:${site}`;
    const cached = await this.cache.get<StatsSummary>(cacheKey);
    if (cached) return cached;
    const seedBase = `benchmark:stats|${tenantId}|${site}`;
    const data: StatsSummary = {
      totalExams: Math.round(seededRand(3000, 8000, `${seedBase}|totalExams`)),
      positiveRate: seededRand(30, 60, `${seedBase}|positiveRate`),
      gradeARate: seededRand(85, 98, `${seedBase}|gradeARate`),
      reportOnTimeRate: seededRand(88, 99, `${seedBase}|reportOnTimeRate`),
      criticalClosedRate: seededRand(90, 100, `${seedBase}|criticalClosedRate`),
      totalCases: Math.round(seededRand(2000, 10000, `${seedBase}|totalCases`)),
      source: "demo",
    };
    await this.cache.set(cacheKey, data, 600);
    return data;
  }
}
