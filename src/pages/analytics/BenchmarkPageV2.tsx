import { useState, useEffect, useMemo, useCallback } from "react";
import dayjs, { type Dayjs } from "dayjs";
import {
  Card,
  Select,
  DatePicker,
  Button,
  Space,
  Tag,
  message,
  Spin,
  Typography,
  Empty,
  Alert,
} from "antd";
import { BarChart3, Download, Activity } from "lucide-react";
import BenchmarkV2, {
  type CompareMode,
  type MetricCode,
  type Dimension,
  type ChartType,
  type BenchmarkCompareData,
} from "../../components/analytics/BenchmarkV2";
import type { ColumnsType } from "antd/es/table";
import { benchmarkApi, olapApi } from "../../services/api";
import { t } from "../../i18n/appI18n";
import { seededInt, seededUnit } from "../../utils/seededRandom";
import { exportTableToXlsx } from "../../utils/exportTable";
import { DataTable, StatCard, StatCardGrid } from "../../components/common";
import { PageContainer } from "../../components/common";
// [v3.0.6.25-1] 首屏以下的交叉院区矩阵延迟挂载
import { DeferredSection } from "../../components/dashboard/DeferredSection";

const { Title } = Typography;

const { RangePicker } = DatePicker;

interface SiteRow {
  key: string;
  siteName: string;
  [metricCode: string]: number | string;
}

const SITES = [
  { id: "s1", name: "本院" },
  { id: "s2", name: "东院区" },
  { id: "s3", name: "西院区" },
  { id: "s4", name: "南院区" },
  { id: "s5", name: "北院区" },
];

// [v3.0.6.25-1] 提升到模块作用域: 原先每次渲染新建数组, 导致依赖它的
//   fetchCrossSite useCallback 每次重建 → effect 每渲染都重新请求 (请求风暴)。
const ALL_METRIC_CODES: MetricCode[] = [
  "exam_count",
  "positive_rate",
  "grade_a_rate",
  "report_ontime_rate",
  "critical_closed_rate",
];

const METRICS_LABEL: Record<string, string> = {
  exam_count: "secondaryF.benchmark.metricExamCount",
  positive_rate: "secondaryF.benchmark.metricPositiveRate",
  grade_a_rate: "secondaryF.benchmark.metricGradeARate",
  report_ontime_rate: "secondaryF.benchmark.metricReportOntimeRate",
  critical_closed_rate: "secondaryF.benchmark.metricCriticalClosedRate",
};

function rand(min: number, max: number, key: string): number {
  return Math.round((seededUnit(key) * (max - min) + min) * 100) / 100;
}

type DataSourceKind = "demo" | "db";

// [v3.0.6.17-7B] 后端 7A 可选 source 字段兼容: 支持 { source, data } 信封与平铺 source
function readSourceKind(payload: unknown): DataSourceKind | null {
  if (!payload || typeof payload !== "object") return null;
  const s = (payload as Record<string, unknown>).source;
  if (s === "db" || s === "database") return "db";
  if (s === "demo" || s === "seed") return "demo";
  return null;
}

function unwrapPayload<T>(payload: unknown): {
  data: T;
  source: DataSourceKind | null;
} {
  if (payload && typeof payload === "object" && !Array.isArray(payload)) {
    const rec = payload as Record<string, unknown>;
    if ("source" in rec && "data" in rec) {
      return { data: rec.data as T, source: readSourceKind(rec) };
    }
  }
  return { data: payload as T, source: readSourceKind(payload) };
}

function toIsoRange(range: [string, string]): { start: string; end: string } {
  return {
    start: `${range[0]}T00:00:00.000Z`,
    end: `${range[1]}T23:59:59.999Z`,
  };
}

interface CompareApiResult {
  metricName?: string;
  current?: number;
  previous?: number;
  delta?: number;
  deltaPercent?: number;
  breakdown?: { label: string; current: number; previous: number }[];
}

interface CrossSiteApiRow {
  siteId: string;
  siteName: string;
  values: Record<string, number>;
}

interface StatsApiResult {
  totalExams?: number;
  positiveRate?: number;
  gradeARate?: number;
  reportOnTimeRate?: number;
  criticalClosedRate?: number;
  totalCases?: number;
}

export default function BenchmarkPageV2() {
  const [selectedSites, setSelectedSites] = useState<string[]>([
    "s1",
    "s2",
    "s3",
  ]);
  const [dateRange, setDateRange] = useState<[string, string]>([
    "2026-01-01",
    "2026-06-30",
  ]);
  const [compareMode, setCompareMode] = useState<CompareMode>("yoy");
  const [metricCode, setMetricCode] = useState<MetricCode>("exam_count");
  const [dimension, setDimension] = useState<Dimension>("dept");
  const [chartType, setChartType] = useState<ChartType>("bar");
  const [compareData, setCompareData] = useState<
    BenchmarkCompareData | undefined
  >(undefined);
  const [crossSiteData, setCrossSiteData] = useState<SiteRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  // [G005 W8-Dose] 接口不可用/返回空时图表回退本地合成为演示数据
  const [usingDemo, setUsingDemo] = useState(false);
  // [v3.0.6.17-7B] 每块数据的来源标注 (source:'db' → 实时统计, demo/缺失 → 演示数据)
  const [compareSource, setCompareSource] = useState<DataSourceKind | null>(
    null,
  );
  const [crossSiteSource, setCrossSiteSource] = useState<DataSourceKind | null>(
    null,
  );
  const [statsSource, setStatsSource] = useState<DataSourceKind | null>(null);
  const [stats, setStats] = useState<Record<string, number>>({});
  const [metricNames, setMetricNames] =
    useState<Record<string, string>>(METRICS_LABEL);

  // [v3.0.6.21-1] KPI 下钻: 维度取自 benchmark.compare / olap.query 的真实响应, 无本地随机数
  type DrillDimension = "dept" | "doctor" | "month";
  interface DrillRow {
    label: string;
    current: number | null;
    previous: number | null;
  }
  const [drill, setDrill] = useState<{
    metricCode: MetricCode;
    dimension: DrillDimension;
  } | null>(null);
  const [drillRows, setDrillRows] = useState<DrillRow[]>([]);
  const [drillLoading, setDrillLoading] = useState(false);
  const [drillError, setDrillError] = useState<string | null>(null);
  const [drillSource, setDrillSource] = useState<DataSourceKind | null>(null);

  const allMetricCodes: MetricCode[] = ALL_METRIC_CODES;

  // [W2-C] 指标列表 (listMetrics): 动态补充指标名, 失败时回退静态表
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const res = await benchmarkApi.listMetrics();
      if (cancelled || !res.success || !Array.isArray(res.data)) return;
      const labels: Record<string, string> = { ...METRICS_LABEL };
      for (const m of res.data as Array<{ code?: string; name?: string }>) {
        if (m?.code && m?.name) labels[m.code] = m.name;
      }
      setMetricNames(labels);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const fetchCompare = useCallback(async () => {
    setLoading(true);
    setApiError(null);
    try {
      let data: BenchmarkCompareData | undefined;
      const res = await benchmarkApi.compare({
        metricCode,
        timeRange: toIsoRange(dateRange),
        compareMode,
        dimension,
        dimensionValues: dimension === "site" ? selectedSites : undefined,
      });
      if (res.success && res.data && typeof res.data === "object") {
        const { data: raw, source } = unwrapPayload<CompareApiResult>(res.data);
        const d = raw;
        data = {
          metricName: d.metricName ?? t(metricNames[metricCode] ?? metricCode),
          current: d.current ?? 0,
          previous: d.previous ?? 0,
          delta: d.delta ?? 0,
          deltaPercent: d.deltaPercent ?? 0,
          breakdown: Array.isArray(d.breakdown) ? d.breakdown : undefined,
        };
        setCompareData(data);
        setCompareSource(source ?? "demo");
      } else {
        setApiError(
          res.error?.message ?? t("secondaryF.benchmark.compareLoadFailed"),
        );
        setUsingDemo(true);
        setCompareSource("demo");
        // 回退本地模拟,保证页面可用
        data = {
          metricName: t(metricNames[metricCode] ?? metricCode),
          current: rand(
            60,
            98,
            `cmp-cur-${metricCode}-${compareMode}-${dimension}`,
          ),
          previous: rand(
            50,
            98,
            `cmp-prev-${metricCode}-${compareMode}-${dimension}`,
          ),
          delta: 0,
          deltaPercent: 0,
          breakdown:
            dimension === "dept"
              ? ["放射科", "CT室", "MR室", "超声科", "核医学科"].map((l) => ({
                  label: l,
                  current: rand(55, 99, `cmp-dept-${l}`),
                  previous: rand(50, 95, `cmp-dept-p-${l}`),
                }))
              : dimension === "site"
                ? SITES.map((s) => ({
                    label: s.name,
                    current: rand(55, 99, `cmp-site-${s.id}`),
                    previous: rand(50, 95, `cmp-site-p-${s.id}`),
                  }))
                : Array.from({ length: 6 }, (_, i) => {
                    const d = new Date(dateRange[0]);
                    d.setMonth(d.getMonth() + i);
                    const label = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
                    return {
                      label,
                      current: rand(55, 99, `cmp-mon-${label}`),
                      previous: rand(50, 95, `cmp-mon-p-${label}`),
                    };
                  }),
        };
        if (!data.breakdown?.length) data.breakdown = undefined;
        setCompareData(data);
      }
    } catch (e) {
      setApiError(
        (e as Error)?.message ?? t("secondaryF.benchmark.compareLoadFailed"),
      );
      setUsingDemo(true);
      setCompareSource("demo");
      setCompareData(undefined);
    } finally {
      setLoading(false);
    }
  }, [
    metricCode,
    dateRange,
    compareMode,
    dimension,
    selectedSites,
    metricNames,
  ]);

  const fetchCrossSite = useCallback(async () => {
    setLoading(true);
    setApiError(null);
    try {
      const res = await benchmarkApi.crossSite({
        metricCodes: allMetricCodes,
        siteIds: selectedSites,
        timeRange: toIsoRange(dateRange),
      });
      if (res.success && res.data) {
        const { data: raw, source } = unwrapPayload<CrossSiteApiRow[]>(
          res.data,
        );
        const apiRows = Array.isArray(raw) ? raw : [];
        const rows: SiteRow[] = apiRows.map((r) => {
          const row: SiteRow = {
            key: r.siteId,
            siteName: r.siteName ?? r.siteId,
          };
          for (const code of allMetricCodes) {
            const v = r.values?.[code];
            row[code] =
              typeof v === "number"
                ? v
                : rand(50, 100, `xs-${r.siteId}-${code}`);
          }
          return row;
        });
        if (rows.length === 0) setUsingDemo(true);
        setCrossSiteSource(rows.length > 0 ? (source ?? "demo") : "demo");
        setCrossSiteData(
          rows.length > 0
            ? rows
            : SITES.filter((s) => selectedSites.includes(s.id)).map((s) => {
                const row: SiteRow = { key: s.id, siteName: s.name };
                for (const code of allMetricCodes)
                  row[code] = rand(50, 100, `xs-fb-${s.id}-${code}`);
                return row;
              }),
        );
      } else {
        setApiError(
          res.error?.message ?? t("secondaryF.benchmark.crossSiteLoadFailed"),
        );
        setUsingDemo(true);
        setCrossSiteSource("demo");
        setCrossSiteData(
          SITES.filter((s) => selectedSites.includes(s.id)).map((s) => {
            const row: SiteRow = { key: s.id, siteName: s.name };
            for (const code of allMetricCodes)
              row[code] = rand(50, 100, `xs-er-${s.id}-${code}`);
            return row;
          }),
        );
      }
    } catch (e) {
      setApiError(
        (e as Error)?.message ?? t("secondaryF.benchmark.crossSiteLoadFailed"),
      );
      setUsingDemo(true);
      setCrossSiteSource("demo");
      setCrossSiteData([]);
    } finally {
      setLoading(false);
    }
  }, [selectedSites, dateRange, allMetricCodes]);

  const fetchStats = useCallback(async () => {
    const res = await benchmarkApi.stats();
    if (res.success && res.data && typeof res.data === "object") {
      const { data: d, source } = unwrapPayload<StatsApiResult>(res.data);
      if (
        d.totalExams === undefined ||
        d.positiveRate === undefined ||
        d.gradeARate === undefined ||
        d.reportOnTimeRate === undefined ||
        d.criticalClosedRate === undefined
      ) {
        setUsingDemo(true);
      }
      setStatsSource(source ?? "demo");
      setStats({
        totalExams: d.totalExams ?? seededInt("bench-total", 3000, 7999),
        positiveRate: d.positiveRate ?? rand(30, 60, "bench-pos"),
        gradeARate: d.gradeARate ?? rand(85, 98, "bench-gradea"),
        reportOnTimeRate: d.reportOnTimeRate ?? rand(88, 99, "bench-ontime"),
        criticalClosedRate:
          d.criticalClosedRate ?? rand(90, 100, "bench-critical"),
      });
      return;
    }
    setUsingDemo(true);
    setStatsSource("demo");
    setStats({
      totalExams: seededInt("bench-total-fb", 3000, 7999),
      positiveRate: rand(30, 60, "bench-pos-fb"),
      gradeARate: rand(85, 98, "bench-gradea-fb"),
      reportOnTimeRate: rand(88, 99, "bench-ontime-fb"),
      criticalClosedRate: rand(90, 100, "bench-critical-fb"),
    });
  }, []);

  useEffect(() => {
    fetchCompare();
  }, [fetchCompare]);
  useEffect(() => {
    fetchCrossSite();
  }, [fetchCrossSite]);
  useEffect(() => {
    fetchStats();
  }, [fetchStats]);

  const loadDrill = useCallback(async () => {
    if (!drill) return;
    setDrillLoading(true);
    setDrillError(null);
    setDrillRows([]);
    try {
      if (drill.dimension === "doctor") {
        const doctorMeasure: Partial<Record<MetricCode, string>> = {
          exam_count: "report_count",
          report_ontime_rate: "report_timely_rate",
          grade_a_rate: "quality_excellent_rate",
        };
        const measure = doctorMeasure[drill.metricCode];
        if (!measure) {
          setDrillError(t("enhE.drillDoctorUnsupported"));
          setDrillSource(null);
          return;
        }
        const cube = drill.metricCode === "grade_a_rate" ? "quality" : "report";
        const res = await olapApi.query({
          cube,
          dimensions: ["doctor"],
          measures: [measure],
          limit: 50,
        });
        if (!res.success || !res.data || !Array.isArray(res.data.rows)) {
          setDrillError(res.error?.message ?? t("enhE.drillFailed"));
          setDrillSource(null);
          return;
        }
        setDrillRows(
          res.data.rows.map((r) => {
            const v = r[measure];
            return {
              label: String(r.doctor ?? "—"),
              current: typeof v === "number" ? v : null,
              previous: null,
            };
          }),
        );
        setDrillSource("db");
        return;
      }
      const res = await benchmarkApi.compare({
        metricCode: drill.metricCode,
        timeRange: toIsoRange(dateRange),
        compareMode,
        dimension: drill.dimension === "month" ? "time" : "dept",
      });
      if (!res.success || !res.data) {
        setDrillError(res.error?.message ?? t("enhE.drillFailed"));
        setDrillSource(null);
        return;
      }
      const { data: raw, source } = unwrapPayload<CompareApiResult>(res.data);
      const breakdown = Array.isArray(raw.breakdown) ? raw.breakdown : [];
      setDrillRows(
        breakdown.map((b) => ({
          label: b.label,
          current: typeof b.current === "number" ? b.current : null,
          previous: typeof b.previous === "number" ? b.previous : null,
        })),
      );
      setDrillSource(source ?? "demo");
    } catch (e) {
      setDrillError((e as Error)?.message ?? t("enhE.drillFailed"));
      setDrillRows([]);
      setDrillSource(null);
    } finally {
      setDrillLoading(false);
    }
  }, [drill, dateRange, compareMode]);

  useEffect(() => {
    void loadDrill();
  }, [loadDrill]);

  const drillColumns: ColumnsType<DrillRow> = [
    { title: t("enhE.drillDimension"), dataIndex: "label", key: "label" },
    {
      title: t("enhE.drillCurrent"),
      dataIndex: "current",
      key: "current",
      align: "right",
      render: (v: number | null) => (v === null ? "—" : v),
    },
    {
      title: t("enhE.drillPrevious"),
      dataIndex: "previous",
      key: "previous",
      align: "right",
      render: (v: number | null) => (v === null ? "—" : v),
    },
    {
      title: t("enhE.drillDelta"),
      key: "delta",
      align: "right",
      render: (_v: unknown, r: DrillRow) => {
        if (r.current === null || r.previous === null || r.previous === 0)
          return "—";
        const pct = ((r.current - r.previous) / Math.abs(r.previous)) * 100;
        return `${pct >= 0 ? "+" : ""}${pct.toFixed(1)}%`;
      },
    },
  ];

  const bestPerMetric = useMemo(() => {
    const map: Record<string, number> = {};
    for (const code of allMetricCodes) {
      map[code] = Math.max(...crossSiteData.map((r) => Number(r[code]) || 0));
    }
    return map;
  }, [crossSiteData, allMetricCodes]);

  const worstPerMetric = useMemo(() => {
    const map: Record<string, number> = {};
    for (const code of allMetricCodes) {
      map[code] = Math.min(...crossSiteData.map((r) => Number(r[code]) || 0));
    }
    return map;
  }, [crossSiteData, allMetricCodes]);

  const columns: ColumnsType<SiteRow> = useMemo(
    () => [
      {
        title: t("secondaryF.benchmark.siteHeader"),
        dataIndex: "siteName",
        key: "siteName",
        width: 100,
        fixed: "left",
        render: (v: string) => (
          <span
            style={{ fontWeight: 600, color: "var(--text-primary, #1e293b)" }}
          >
            {v}
          </span>
        ),
      },
      ...allMetricCodes.map((code) => ({
        title: t(metricNames[code] ?? code),
        dataIndex: code,
        key: code,
        width: 120,
        sorter: (a: SiteRow, b: SiteRow) =>
          (Number(a[code]) || 0) - (Number(b[code]) || 0),
        render: (val: number, _record: SiteRow) => {
          const isBest = val === bestPerMetric[code];
          const isWorst = val === worstPerMetric[code];
          return (
            <span
              style={{
                color: isBest
                  ? "#10b981"
                  : isWorst
                    ? "var(--color-error-500)"
                    : "#1e293b",
                fontWeight: isBest || isWorst ? 700 : 400,
                backgroundColor: isBest
                  ? "#ecfdf5"
                  : isWorst
                    ? "#fef2f2"
                    : "transparent",
                padding: "2px 6px",
                borderRadius: 4,
              }}
            >
              {val}
              {code === "exam_count" ? t("secondaryF.benchmark.unitCase") : "%"}
              {isBest && (
                <Tag
                  color="success"
                  style={{
                    marginLeft: "var(--space-1, 4px)",
                    fontSize: 12,
                    lineHeight: "16px",
                  }}
                >
                  {t("secondaryF.benchmark.best")}
                </Tag>
              )}
              {isWorst && (
                <Tag
                  color="error"
                  style={{
                    marginLeft: "var(--space-1, 4px)",
                    fontSize: 12,
                    lineHeight: "16px",
                  }}
                >
                  {t("secondaryF.benchmark.worst")}
                </Tag>
              )}
            </span>
          );
        },
      })),
    ],
    [bestPerMetric, worstPerMetric, allMetricCodes, metricNames],
  );

  const handleExport = async () => {
    const headers = [
      t("exportPrint.siteName"),
      ...allMetricCodes.map((c) => t(metricNames[c] ?? c)),
    ];
    const rows = crossSiteData.map((r) => [
      r.siteName,
      ...allMetricCodes.map((c) => r[c] ?? ""),
    ]);
    const result = await exportTableToXlsx({
      fileName: `benchmark-cross-site-${dateRange[0]}-${dateRange[1]}`,
      sheetName: t("exportPrint.sheetBenchmark"),
      headers,
      rows,
      columnWidths: headers.map((header, index) =>
        index === 0 ? 16 : Math.max(12, header.length * 2 + 6),
      ),
    });
    if (result.ok) {
      message.success(t("printExport.export.success", { count: result.rows }));
    } else if (result.reason === "empty") {
      message.warning(t("printExport.export.empty"));
    } else {
      message.error(t("printExport.export.failed"));
    }
  };

  // [v3.0.6.17-7B] 来源徽标: db → 实时统计, demo/缺失 → 演示数据
  const sourceTag = (source: DataSourceKind | null) =>
    source === "db" ? (
      <Tag color="green">{t("demoDataUi.liveStats")}</Tag>
    ) : source === "demo" ? (
      <Tag color="orange">{t("demoDataUi.demoData")}</Tag>
    ) : null;

  return (
    <PageContainer maxWidth="full" padding="var(--space-5, 20px)">
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: "var(--space-5, 20px)",
        }}
      >
        <Space>
          <div
            style={{
              width: 40,
              height: 40,
              borderRadius: 10,
              background:
                "linear-gradient(135deg, var(--color-primary-500), #6366f1)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <BarChart3 size={22} color="#fff" />
          </div>
          <div>
            <Title level={4} style={{ margin: 0 }}>
              {t("secondaryF.benchmark.title")}
            </Title>
            <span style={{ color: "var(--text-muted, #94a3b8)", fontSize: 12 }}>
              {t("secondaryF.benchmark.subtitle")}
            </span>
          </div>
        </Space>
      </div>

      {apiError && (
        <div
          style={{
            marginBottom: "var(--space-3, 12px)",
            padding: "8px 12px",
            background: "#fef2f2",
            border: "1px solid #fecaca",
            color: "#b91c1c",
            borderRadius: 6,
            fontSize: 12,
          }}
        >
          {apiError}
        </div>
      )}

      {usingDemo && (
        <div
          style={{
            marginBottom: "var(--space-3, 12px)",
            padding: "8px 12px",
            background: "#fef3c7",
            border: "1px solid var(--color-warning-300, #fcd34d)",
            color: "var(--color-warning-600)",
            borderRadius: 6,
            fontSize: 12,
          }}
        >
          {t("w8Dose.benchmarkDemo")}
        </div>
      )}

      <Spin spinning={loading}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "var(--space-2, 8px)",
            marginBottom: "var(--space-2, 8px)",
          }}
        >
          <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>
            {t("demoDataUi.dataSource")}:
          </span>
          {sourceTag(statsSource)}
        </div>
        <StatCardGrid>
          <StatCard
            title={`${t("secondaryF.benchmark.kpiTotalExams")} · ${t("enhE.kpiDrillHint")}`}
            value={stats.totalExams ?? "--"}
            suffix="例"
            color="var(--color-primary-500)"
            onClick={() =>
              setDrill({ metricCode: "exam_count", dimension: "dept" })
            }
          />
          <StatCard
            title={`${t("secondaryF.benchmark.kpiPositiveRate")} · ${t("enhE.kpiDrillHint")}`}
            value={stats.positiveRate ?? "--"}
            suffix="%"
            color="var(--color-warning-500)"
            onClick={() =>
              setDrill({ metricCode: "positive_rate", dimension: "dept" })
            }
          />
          <StatCard
            title={`${t("secondaryF.benchmark.kpiGradeARate")} · ${t("enhE.kpiDrillHint")}`}
            value={stats.gradeARate ?? "--"}
            suffix="%"
            color="#10b981"
            onClick={() =>
              setDrill({ metricCode: "grade_a_rate", dimension: "dept" })
            }
          />
          <StatCard
            title={`${t("secondaryF.benchmark.kpiReportOntimeRate")} · ${t("enhE.kpiDrillHint")}`}
            value={stats.reportOnTimeRate ?? "--"}
            suffix="%"
            color="#6366f1"
            onClick={() =>
              setDrill({ metricCode: "report_ontime_rate", dimension: "dept" })
            }
          />
          <StatCard
            title={`${t("secondaryF.benchmark.kpiCriticalClosedRate")} · ${t("enhE.kpiDrillHint")}`}
            value={stats.criticalClosedRate ?? "--"}
            suffix="%"
            color="#ec4899"
            onClick={() =>
              setDrill({
                metricCode: "critical_closed_rate",
                dimension: "dept",
              })
            }
          />
        </StatCardGrid>

        {drill && (
          <Card
            title={
              <Space size="small">
                <BarChart3 size={16} />
                {t("enhE.drillTitle")} ·{" "}
                {t(metricNames[drill.metricCode] ?? drill.metricCode)}
              </Space>
            }
            style={{ marginBottom: "var(--space-4, 16px)" }}
            extra={
              <Space size="small">
                {sourceTag(drillSource)}
                <Select
                  size="small"
                  value={drill.dimension}
                  onChange={(v: DrillDimension) =>
                    setDrill((prev) =>
                      prev ? { ...prev, dimension: v } : prev,
                    )
                  }
                  style={{ minWidth: 140 }}
                  options={[
                    { value: "dept", label: t("enhE.drillDept") },
                    { value: "doctor", label: t("enhE.drillDoctor") },
                    { value: "month", label: t("enhE.drillMonth") },
                  ]}
                />
                <Button size="small" onClick={() => setDrill(null)}>
                  {t("enhE.drillClose")}
                </Button>
              </Space>
            }
          >
            {drillError && (
              <Alert
                type="error"
                showIcon
                message={drillError}
                style={{ marginBottom: "var(--space-3, 12px)" }}
              />
            )}
            <Spin spinning={drillLoading}>
              {drillRows.length > 0 ? (
                <DataTable<DrillRow>
                  rowKey="label"
                  dataSource={drillRows}
                  columns={drillColumns}
                  pagination={false}
                  locale={{ emptyText: t("enhE.drillNoData") }}
                />
              ) : !drillError ? (
                <Empty description={t("enhE.drillNoData")} />
              ) : null}
            </Spin>
          </Card>
        )}

        <div
          style={{
            marginTop: "var(--space-4, 16px)",
            marginBottom: "var(--space-4, 16px)",
            display: "flex",
            gap: "var(--space-3, 12px)",
            flexWrap: "wrap",
            alignItems: "center",
          }}
        >
          <span
            style={{
              fontSize: 12,
              fontWeight: 600,
              color: "var(--text-secondary, #475569)",
            }}
          >
            {t("secondaryF.benchmark.siteSelect")}
          </span>
          {sourceTag(compareSource)}
          <Select
            mode="multiple"
            value={selectedSites}
            onChange={setSelectedSites}
            style={{ minWidth: 280 }}
            options={SITES.map((s) => ({ label: s.name, value: s.id }))}
            size="small"
          />
          <RangePicker
            size="small"
            value={
              [
                dateRange[0] ? dayjs(dateRange[0]) : null,
                dateRange[1] ? dayjs(dateRange[1]) : null,
              ] as [Dayjs | null, Dayjs | null]
            }
            onChange={(dates) => {
              if (dates?.[0] && dates?.[1]) {
                setDateRange([
                  dates[0].format("YYYY-MM-DD"),
                  dates[1].format("YYYY-MM-DD"),
                ]);
              }
            }}
          />
        </div>

        <BenchmarkV2
          data={compareData}
          compareMode={compareMode}
          metricCode={metricCode}
          dimension={dimension}
          chartType={chartType}
          onCompareModeChange={setCompareMode}
          onMetricChange={setMetricCode}
          onDimensionChange={setDimension}
          onChartTypeChange={setChartType}
        />

        <DeferredSection minHeight={320}>
          <Card
            title={
              <Space size="small">
                <Activity size={16} />{" "}
                {t("secondaryF.benchmark.crossSiteMatrix")}
              </Space>
            }
            variant="borderless"
            style={{ borderRadius: 12, marginTop: "var(--space-4, 16px)" }}
            extra={
              <Space size="small">
                {sourceTag(crossSiteSource)}
                <Button
                  size="small"
                  icon={<Download size={14} />}
                  onClick={handleExport}
                >
                  {t("secondaryF.benchmark.exportExcel")}
                </Button>
              </Space>
            }
          >
            <DataTable
              dataSource={crossSiteData}
              columns={columns}
              rowKey="key"
              pagination={false}
              bordered
              scroll={{ x: "max-content" }}
            />
          </Card>
        </DeferredSection>
      </Spin>
    </PageContainer>
  );
}
