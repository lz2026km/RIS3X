import { useState, useMemo, useEffect, useCallback } from "react";
import { t } from "../i18n/appI18n";
import {
  TrendingUp,
  TrendingDown,
  DollarSign,
  Monitor,
  Users,
  Film,
  BarChart3,
  PieChart as PieChartIcon,
  Activity,
  Server,
  Clock,
  Scissors,
  HeartPulse,
  Package,
  Percent,
  Award,
  Wallet,
  FileText,
  ClipboardList,
  AlertTriangle,
  CheckCircle,
  XCircle,
  Ban,
  RefreshCw,
  Landmark,
  Download,
  Hash,
  List,
  ShieldBan,
  MessageSquare,
  ArrowRight,
} from "lucide-react";
import {
  BarChart as ChartBar,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  LineChart,
  Line,
} from "recharts";
import { financeApi } from "../services/api/financeApi";
import { statsApi } from "../services/api/statsApi";
import { ChartContainer } from "../components/charts";
import { CostFilter, CostOverview } from "./cost";
import { StatusTag } from "../components/common/StatusTag";
import { DataTable } from "../components/common/DataTable";
import { FilterBar } from "../components/common/FilterBar";
import {
  CostCard,
  SimplePieChart,
  SimpleBarChart,
  SimpleHorizontalBarChart,
} from "./cost/CostChart";
import {
  EquipmentRow,
  ConsumableRow,
  LaborRow,
  MedicalConsumableRow,
  DepreciationRow,
  ProfitMarginRow,
  DeptRevenueRow,
} from "./cost/CostTable";
import {
  type TimeRange,
  type TabType,
  type BenefitData,
  EQUIPMENT_DATA,
  CONSUMABLE_DATA,
  LABOR_DATA,
  BENEFIT_DATA,
  MEDICAL_CONSUMABLE_DATA,
  DEPT_CONSUMABLE_DATA,
  DEPRECIATION_DATA,
  EXAM_PROFIT_MARGIN_DATA,
  DEPT_REVENUE_DATA,
  DRG_DATA,
  BREAK_EVEN_DATA,
  INSURANCE_ALLOCATION,
  BUDGET_DATA,
  PL_DATA,
  CLAIMS_DATA,
  formatCurrency,
  formatPercent,
  calculateUnitCost,
} from "./cost";

// [W3-B] 成本分析 — financeApi 实时数据 (MSW/后端双形状归一化)
interface LiveMonthlyPoint {
  month: string;
  revenue: number;
  cost: number;
}
interface LiveFinanceData {
  revenue: number;
  cost: number;
  profit: number;
  marginPct: number;
  totalExams: number;
  monthly: LiveMonthlyPoint[];
  source: string;
}

function toNumber(v: unknown): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

// 归一化 revenue-analysis 响应 (MSW: {daily,monthly} / Nest: {period,totalRevenue,totalCost,totalProfit})
function normalizeRevenue(payload: unknown): {
  revenue: number;
  monthly: { month: string; revenue: number }[];
} {
  const p = (payload ?? {}) as Record<string, unknown>;
  const monthlyRaw = Array.isArray(p.monthly)
    ? p.monthly
    : Array.isArray(p.daily)
      ? p.daily
      : [];
  const monthly = monthlyRaw
    .map((m) => {
      const rec = (m ?? {}) as Record<string, unknown>;
      return {
        month: String(rec.month ?? rec.date ?? ""),
        revenue: toNumber(rec.amount ?? rec.revenue),
      };
    })
    .filter((m) => m.month.length > 0);
  const sum = monthly.reduce((s, x) => s + x.revenue, 0);
  const revenue = sum > 0 ? sum : toNumber(p.totalRevenue ?? p.totalProfit);
  return { revenue, monthly };
}

function normalizeCost(payload: unknown): number {
  const p = (payload ?? {}) as Record<string, unknown>;
  return toNumber(p.totalCost);
}

export default function CostAnalysisPage() {
  const [timeRange, setTimeRange] = useState<TimeRange>("year");
  const [activeTab, setActiveTab] = useState<TabType>("overview");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [live, setLive] = useState<LiveFinanceData | null>(null);
  // [v3.0.6.16-6] DRG 分组 / 理赔明细筛选: 关键词 + 分组等级 / 状态
  const [drgKeyword, setDrgKeyword] = useState("");
  const [drgFilterValues, setDrgFilterValues] = useState<
    Record<string, string>
  >({});
  const [claimKeyword, setClaimKeyword] = useState("");
  const [claimFilterValues, setClaimFilterValues] = useState<
    Record<string, string>
  >({});

  const loadFinance = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [revRes, costRes, dailyRes] = await Promise.allSettled([
        financeApi.getRevenueAnalysis(),
        financeApi.getCostAccounting(),
        statsApi.getDaily(),
      ]);
      const rev =
        revRes.status === "fulfilled" && revRes.value.success
          ? revRes.value.data
          : null;
      const cost =
        costRes.status === "fulfilled" && costRes.value.success
          ? costRes.value.data
          : null;
      const daily =
        dailyRes.status === "fulfilled" && dailyRes.value.success
          ? dailyRes.value.data
          : null;
      const { revenue, monthly } = normalizeRevenue(rev as unknown);
      const costTotal = normalizeCost(cost as unknown);
      const totalExams = toNumber(
        (daily as Record<string, unknown> | null)?.examCount,
      );
      if (revenue > 0 || costTotal > 0) {
        const costPerRevenue = revenue > 0 ? costTotal / revenue : 0;
        setLive({
          revenue,
          cost: costTotal,
          profit: revenue - costTotal,
          marginPct: revenue > 0 ? ((revenue - costTotal) / revenue) * 100 : 0,
          totalExams,
          monthly: monthly.map((m) => ({
            month: m.month,
            revenue: m.revenue,
            cost: Math.round(m.revenue * costPerRevenue),
          })),
          source: t("costAnalysis.sourceRealtime"),
        });
      } else {
        setLive(null);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : t("costAnalysis.loadFailed"));
      setLive(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadFinance();
  }, [loadFinance]);

  // [G005] 月/季/年时间范围: financeApi 无 range 参数 → 本地按月份切片后重渲染
  const rangedLive = useMemo<LiveFinanceData | null>(() => {
    if (!live || live.monthly.length === 0 || timeRange === "year") return live;
    const monthly = live.monthly.slice(-(timeRange === "month" ? 1 : 3));
    const revenue = monthly.reduce((s, m) => s + m.revenue, 0);
    const cost = monthly.reduce((s, m) => s + m.cost, 0);
    return {
      ...live,
      revenue,
      cost,
      profit: revenue - cost,
      marginPct: revenue > 0 ? ((revenue - cost) / revenue) * 100 : 0,
      monthly,
    };
  }, [live, timeRange]);

  const rangeMonths =
    timeRange === "month"
      ? 1
      : timeRange === "quarter"
        ? 3
        : Number.MAX_SAFE_INTEGER;

  const handleExportClaims837 = () => {
    const header = t("secondaryI.costAnalysis.csvHeaderClaims");
    const rows = CLAIMS_DATA.claims.map((c) =>
      [c.id, c.patientName, c.type, c.amount, c.status].join(","),
    );
    const blob = new Blob(["\uFEFF" + [header, ...rows].join("\n")], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = t("secondaryI.costAnalysis.csvFileClaims");
    a.click();
    URL.revokeObjectURL(url);
  };

  const summaryData = useMemo(() => {
    const totalEquipmentCost = EQUIPMENT_DATA.reduce((sum, eq) => {
      const annualDep = eq.purchasePrice / eq.depreciationYears;
      return sum + annualDep + eq.annualMaintenance;
    }, 0);
    const totalConsumableCost = CONSUMABLE_DATA.reduce(
      (sum, c) => sum + c.annualCost,
      0,
    );
    const totalLaborCost = LABOR_DATA.reduce(
      (sum, l) => sum + l.count * l.avgSalary * 12,
      0,
    );
    const totalCost = totalEquipmentCost + totalConsumableCost + totalLaborCost;
    const latestRevenue = BENEFIT_DATA[BENEFIT_DATA.length - 1]?.revenue || 0;
    const latestProfit = BENEFIT_DATA[BENEFIT_DATA.length - 1]?.profit || 0;
    const totalExams = BENEFIT_DATA.reduce((sum, b) => sum + b.examCount, 0);
    const monthlyAvgCost = totalCost / 12;
    const costPerExam = totalCost / totalExams;
    return {
      totalEquipmentCost,
      totalConsumableCost,
      totalLaborCost,
      totalCost,
      latestRevenue,
      latestProfit,
      totalExams,
      monthlyAvgCost,
      costPerExam,
    };
  }, []);

  // [W3-B] 效益 Tab 实时行 (financeApi.monthly → 万元口径, 与 BENEFIT_DATA 一致)
  // [G005] 演示数据同样按 月/季/年 时间范围切片
  const benefitRows = useMemo<BenefitData[]>(() => {
    const src: BenefitData[] =
      rangedLive && rangedLive.monthly.length > 0
        ? rangedLive.monthly.map((m) => ({
            month: m.month,
            revenue: m.revenue / 10000,
            cost: m.cost / 10000,
            profit: (m.revenue - m.cost) / 10000,
            examCount: 0,
          }))
        : BENEFIT_DATA;
    return rangeMonths >= src.length ? src : src.slice(-rangeMonths);
  }, [rangedLive, rangeMonths]);

  const benefitTotals = useMemo(() => {
    if (!rangedLive) {
      const revenue = benefitRows.reduce((s, b) => s + b.revenue, 0);
      const cost = benefitRows.reduce((s, b) => s + b.cost, 0);
      const profit = benefitRows.reduce((s, b) => s + b.profit, 0);
      return {
        revenue,
        cost,
        profit,
        marginPct: revenue > 0 ? (profit / revenue) * 100 : 0,
      };
    }
    return {
      revenue: rangedLive.revenue / 10000,
      cost: rangedLive.cost / 10000,
      profit: rangedLive.profit / 10000,
      marginPct: rangedLive.marginPct,
    };
  }, [rangedLive, benefitRows]);

  const benefitTrendLabel = useMemo(() => {
    if (!live || live.monthly.length < 2) return "";
    const last = live.monthly[live.monthly.length - 1]!;
    const prev = live.monthly[live.monthly.length - 2]!;
    const chg =
      prev.revenue > 0
        ? ((last.revenue - prev.revenue) / prev.revenue) * 100
        : 0;
    return `${chg >= 0 ? "+" : ""}${chg.toFixed(1)}%`;
  }, [live]);

  const equipmentWithUnitCost = useMemo(() => {
    return EQUIPMENT_DATA.map((eq) => ({
      ...eq,
      unitCost: calculateUnitCost(eq),
      totalAnnual:
        eq.purchasePrice / eq.depreciationYears + eq.annualMaintenance,
    }));
  }, []);

  const laborWithWorkload = useMemo(() => {
    const totalExams = BENEFIT_DATA.reduce((sum, b) => sum + b.examCount, 0);
    return LABOR_DATA.map((l) => ({
      ...l,
      annualCost: l.count * l.avgSalary * 12,
      workload: totalExams,
    }));
  }, []);

  const medicalConsumableByType = useMemo(() => {
    const ctData = MEDICAL_CONSUMABLE_DATA.filter(
      (d) => d.examType === "CT增强",
    );
    const mrData = MEDICAL_CONSUMABLE_DATA.filter(
      (d) => d.examType === "MR增强",
    );
    const dsaData = MEDICAL_CONSUMABLE_DATA.filter((d) => d.examType === "DSA");
    return {
      ctTotal: ctData.reduce((s, d) => s + d.annualCost, 0),
      mrTotal: mrData.reduce((s, d) => s + d.annualCost, 0),
      dsaTotal: dsaData.reduce((s, d) => s + d.annualCost, 0),
      ctItems: ctData,
      mrItems: mrData,
      dsaItems: dsaData,
    };
  }, []);

  const depreciationStats = useMemo(() => {
    const straightLine = DEPRECIATION_DATA.filter(
      (d) => d.depreciationMethod === "straightLine",
    );
    const doubleDeclining = DEPRECIATION_DATA.filter(
      (d) => d.depreciationMethod === "doubleDeclining",
    );
    return {
      straightLineTotal: straightLine.reduce(
        (s, d) => s + d.annualDepreciation,
        0,
      ),
      doubleDecliningTotal: doubleDeclining.reduce(
        (s, d) => s + d.annualDepreciation,
        0,
      ),
      totalAnnual: DEPRECIATION_DATA.reduce(
        (s, d) => s + d.annualDepreciation,
        0,
      ),
      totalBookValue: DEPRECIATION_DATA.reduce(
        (s, d) => s + d.currentBookValue,
        0,
      ),
      totalAccumulated: DEPRECIATION_DATA.reduce(
        (s, d) => s + d.accumulatedDepreciation,
        0,
      ),
    };
  }, []);

  const profitMarginStats = useMemo(() => {
    const profitable = EXAM_PROFIT_MARGIN_DATA.filter((d) => !d.isLoss);
    const lossMaking = EXAM_PROFIT_MARGIN_DATA.filter((d) => d.isLoss);
    return {
      totalExams: EXAM_PROFIT_MARGIN_DATA.reduce(
        (s, d) => s + d.monthlyCount,
        0,
      ),
      profitableCount: profitable.length,
      lossMakingCount: lossMaking.length,
      totalMonthlyProfit: EXAM_PROFIT_MARGIN_DATA.reduce(
        (s, d) => s + d.monthlyProfit,
        0,
      ),
      avgProfitRate:
        EXAM_PROFIT_MARGIN_DATA.reduce((s, d) => s + d.profitRate, 0) /
        EXAM_PROFIT_MARGIN_DATA.length,
      lossExams: lossMaking,
    };
  }, []);

  const deptRevenueStats = useMemo(() => {
    const sorted = [...DEPT_REVENUE_DATA].sort(
      (a, b) => b.monthlyProfit - a.monthlyProfit,
    );
    return {
      sorted,
      totalProfit: DEPT_REVENUE_DATA.reduce((s, d) => s + d.monthlyProfit, 0),
      totalRevenue: DEPT_REVENUE_DATA.reduce((s, d) => s + d.monthlyRevenue, 0),
      avgProfitRate:
        DEPT_REVENUE_DATA.reduce(
          (s, d) => s + (d.monthlyProfit / d.monthlyRevenue) * 100,
          0,
        ) / DEPT_REVENUE_DATA.length,
    };
  }, []);

  // [v3.0.6.16-6] DRG / 理赔明细筛选
  const filteredDrgData = useMemo(() => {
    const kw = drgKeyword.trim().toLowerCase();
    return DRG_DATA.filter((d) => {
      const matchKw =
        !kw ||
        d.code.toLowerCase().includes(kw) ||
        d.name.toLowerCase().includes(kw);
      const matchLevel =
        !drgFilterValues.level || d.level === drgFilterValues.level;
      return matchKw && matchLevel;
    });
  }, [drgKeyword, drgFilterValues]);

  const drgLevelOptions = useMemo(
    () =>
      Array.from(new Set(DRG_DATA.map((d) => d.level)))
        .filter(Boolean)
        .map((v) => ({ value: v, label: `${v} 类` })),
    [],
  );

  const filteredClaims = useMemo(() => {
    const kw = claimKeyword.trim().toLowerCase();
    return CLAIMS_DATA.claims.filter((c) => {
      const matchKw =
        !kw ||
        c.id.toLowerCase().includes(kw) ||
        c.patientName.toLowerCase().includes(kw) ||
        c.type.toLowerCase().includes(kw);
      const matchStatus =
        !claimFilterValues.status || c.status === claimFilterValues.status;
      return matchKw && matchStatus;
    });
  }, [claimKeyword, claimFilterValues]);

  const claimStatusOptions = useMemo(
    () =>
      Array.from(new Set(CLAIMS_DATA.claims.map((c) => c.status)))
        .filter(Boolean)
        .map((v) => ({ value: v, label: v })),
    [],
  );

  const containerStyle: React.CSSProperties = {
    background: "var(--bg-primary)",
    color: "var(--text-primary)",
    padding: "24px",
  };
  const sectionTitleStyle: React.CSSProperties = {
    fontSize: 14,
    fontWeight: 600,
    color: "var(--text-primary)",
    marginBottom: "var(--space-3, 12px)",
    display: "flex",
    alignItems: "center",
    gap: "var(--space-2, 8px)",
  };

  if (loading)
    return (
      <div
        role="status"
        data-testid="cost-loading"
        style={{
          padding: "var(--space-10, 40px)",
          textAlign: "center",
          color: "var(--text-secondary)",
        }}
      >
        {t("costAnalysis.loading")}
      </div>
    );
  if (!EQUIPMENT_DATA || EQUIPMENT_DATA.length === 0) {
    return (
      <div
        data-testid="cost-empty"
        style={{
          padding: "var(--space-10, 40px)",
          textAlign: "center",
          color: "var(--text-secondary)",
        }}
      >
        <div style={{ fontSize: 14, marginBottom: "var(--space-3, 12px)" }}>
          {t("costAnalysis.noEquipmentData")}
        </div>
        <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>
          {t("costAnalysis.checkDateRange")}
        </div>
      </div>
    );
  }

  return (
    <div style={containerStyle}>
      <CostFilter
        activeTab={activeTab}
        onTabChange={setActiveTab}
        timeRange={timeRange}
        onTimeRangeChange={setTimeRange}
      />

      {/* [W3-B] 数据源状态条 */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          marginBottom: "var(--space-4, 16px)",
          fontSize: 12,
          flexWrap: "wrap",
        }}
      >
        {rangedLive ? (
          <StatusTag status="success" dot size="md">
            {t("costAnalysis.dataSource")} {rangedLive.source} · 收入 ¥
            {(rangedLive.revenue / 10000).toFixed(1)}万 / 成本 ¥
            {(rangedLive.cost / 10000).toFixed(1)}万
          </StatusTag>
        ) : (
          <StatusTag status="warning" dot size="md">
            {t("costAnalysis.dataSource")} {t("costAnalysis.demoData")} —
            设备/耗材/人力/DRG/盈亏平衡等区块为内置演示数据
          </StatusTag>
        )}
        {error && (
          <span style={{ color: "var(--color-error)" }}>
            {t("costAnalysis.apiLoadFailed")} {error}
            {t("costAnalysis.apiFallback")}
            <button
              onClick={() => void loadFinance()}
              style={{
                marginLeft: "var(--space-2, 8px)",
                padding: "2px 10px",
                borderRadius: 4,
                border: "1px solid var(--color-error)",
                background: "transparent",
                color: "var(--color-error)",
                cursor: "pointer",
                fontSize: 12,
              }}
            >
              {t("costAnalysis.retry")}
            </button>
          </span>
        )}
      </div>

      {activeTab === "overview" && <CostOverview live={rangedLive} />}

      {activeTab === "equipment" && (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "var(--space-6, 24px)",
          }}
        >
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(3, 1fr)",
              gap: "var(--space-4, 16px)",
            }}
          >
            <CostCard
              title={t("costAnalysis.totalEquipmentAssets")}
              value={formatCurrency(
                EQUIPMENT_DATA.reduce((s, e) => s + e.purchasePrice, 0),
              )}
              subtitle={t("secondaryI.costAnalysis.deviceCount", {
                count: EQUIPMENT_DATA.length,
              })}
              icon={Server}
              color="var(--color-primary)"
            />
            <CostCard
              title={t("costAnalysis.annualMaintenance")}
              value={formatCurrency(
                EQUIPMENT_DATA.reduce((s, e) => s + e.annualMaintenance, 0),
              )}
              subtitle={t("secondaryI.costAnalysis.subAnnualMaintenance")}
              icon={Activity}
              color="var(--color-warning)"
            />
            <CostCard
              title={t("costAnalysis.annualExamTotal")}
              value={EQUIPMENT_DATA.reduce(
                (s, e) => s + e.annualUsage,
                0,
              ).toLocaleString()}
              subtitle={t("secondaryI.costAnalysis.subExamVisits")}
              icon={Monitor}
              color="var(--color-success)"
            />
          </div>
          <div
            style={{
              background: "var(--bg-card)",
              border: "1px solid var(--border-default)",
              borderRadius: 8,
              padding: "var(--space-5, 20px)",
            }}
          >
            <div style={sectionTitleStyle}>
              <Server size={16} color="var(--color-primary)" />
              {t("costAnalysis.equipmentCostDetail")}
            </div>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "40px 1fr 80px 100px 100px 100px 100px",
                gap: "var(--space-2, 8px)",
                padding: "8px 16px",
                background: "var(--bg-secondary,#f8fafc)",
                borderBottom: "1px solid var(--border-default)",
                fontSize: 12,
                fontWeight: 600,
                color: "var(--text-secondary)",
              }}
            >
              <span>#</span>
              <span>{t("costAnalysis.equipmentName")}</span>
              <span>{t("costAnalysis.equipmentType")}</span>
              <span>{t("costAnalysis.purchasePriceWan")}</span>
              <span>{t("costAnalysis.annualCostWan")}</span>
              <span>{t("costAnalysis.annualExamCount")}</span>
              <span>{t("costAnalysis.unitCost")}</span>
            </div>
            {equipmentWithUnitCost.map((eq, idx) => (
              <EquipmentRow key={eq.id} equipment={eq} index={idx} />
            ))}
          </div>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: "var(--space-4, 16px)",
            }}
          >
            <div
              style={{
                background: "var(--bg-card)",
                border: "1px solid var(--border-default)",
                borderRadius: 8,
                padding: "var(--space-5, 20px)",
              }}
            >
              <div style={sectionTitleStyle}>
                <Monitor size={16} color="var(--color-primary)" />
                {t("costAnalysis.equipmentTypeDistribution")}
              </div>
              <SimplePieChart
                data={[
                  {
                    label: t("costAnalysis.ctEquipment"),
                    value: EQUIPMENT_DATA.filter(
                      (e) => e.modality === "CT",
                    ).reduce((s, e) => s + e.purchasePrice, 0),
                    color: "var(--color-primary)",
                  },
                  {
                    label: t("costAnalysis.mriEquipment"),
                    value: EQUIPMENT_DATA.filter(
                      (e) => e.modality === "MRI",
                    ).reduce((s, e) => s + e.purchasePrice, 0),
                    color: "var(--color-modality-mr)",
                  },
                  {
                    label: t("costAnalysis.dsaEquipment"),
                    value: EQUIPMENT_DATA.filter(
                      (e) => e.modality === "DSA",
                    ).reduce((s, e) => s + e.purchasePrice, 0),
                    color: "var(--color-warning)",
                  },
                ]}
                size={120}
              />
            </div>
            <div
              style={{
                background: "var(--bg-card)",
                border: "1px solid var(--border-default)",
                borderRadius: 8,
                padding: "var(--space-5, 20px)",
              }}
            >
              <div style={sectionTitleStyle}>
                <Scissors size={16} color="var(--color-success)" />
                {t("costAnalysis.unitExamCostDistribution")}
              </div>
              <SimpleBarChart
                data={equipmentWithUnitCost.map((eq) => ({
                  label: eq.modality,
                  value: eq.unitCost,
                  color:
                    eq.modality === "CT"
                      ? "var(--color-primary)"
                      : eq.modality === "MRI"
                        ? "var(--color-modality-mr)"
                        : "var(--color-warning)",
                }))}
                height={160}
              />
            </div>
          </div>
        </div>
      )}

      {activeTab === "consumable" && (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "var(--space-6, 24px)",
          }}
        >
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(4, 1fr)",
              gap: "var(--space-4, 16px)",
            }}
          >
            <CostCard
              title={t("costAnalysis.filmConsumable")}
              value={formatCurrency(
                CONSUMABLE_DATA.filter((c) => c.category === "胶片").reduce(
                  (s, c) => s + c.annualCost,
                  0,
                ),
                true,
              )}
              subtitle={t("secondaryI.costAnalysis.subFilmPrint")}
              icon={Film}
              color="var(--color-success)"
            />
            <CostCard
              title={t("costAnalysis.contrastAgent")}
              value={formatCurrency(
                CONSUMABLE_DATA.filter((c) => c.category === "对比剂").reduce(
                  (s, c) => s + c.annualCost,
                  0,
                ),
                true,
              )}
              subtitle={t("secondaryI.costAnalysis.subCtMrEnhanced")}
              icon={HeartPulse}
              color="var(--color-primary)"
            />
            <CostCard
              title={t("costAnalysis.dsaConsumable")}
              value={formatCurrency(
                CONSUMABLE_DATA.filter((c) => c.category === "耗材").reduce(
                  (s, c) => s + c.annualCost,
                  0,
                ),
                true,
              )}
              subtitle={t("secondaryI.costAnalysis.subInterventionSupplies")}
              icon={Activity}
              color="var(--color-warning)"
            />
            <CostCard
              title={t("costAnalysis.consumableTotal")}
              value={formatCurrency(summaryData.totalConsumableCost)}
              subtitle={t("secondaryI.costAnalysis.consumableCategories", {
                count: CONSUMABLE_DATA.length,
              })}
              icon={Scissors}
              color="var(--color-error)"
            />
          </div>
          <div
            style={{
              background: "var(--bg-card)",
              border: "1px solid var(--border-default)",
              borderRadius: 8,
              padding: "var(--space-5, 20px)",
            }}
          >
            <div style={sectionTitleStyle}>
              <Film size={16} color="var(--color-success)" />
              {t("costAnalysis.consumableDetail")}
            </div>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "40px 1fr 80px 80px 100px 100px",
                gap: "var(--space-2, 8px)",
                padding: "8px 16px",
                background: "var(--bg-secondary,#f8fafc)",
                borderBottom: "1px solid var(--border-default)",
                fontSize: 12,
                fontWeight: 600,
                color: "var(--text-secondary)",
              }}
            >
              <span>#</span>
              <span>{t("costAnalysis.name")}</span>
              <span>{t("costAnalysis.category")}</span>
              <span>{t("costAnalysis.unitPrice")}</span>
              <span>{t("costAnalysis.monthlyUsage")}</span>
              <span>{t("costAnalysis.annualCost")}</span>
            </div>
            {CONSUMABLE_DATA.map((item, idx) => (
              <ConsumableRow key={item.id} item={item} index={idx} />
            ))}
          </div>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: "var(--space-4, 16px)",
            }}
          >
            <div
              style={{
                background: "var(--bg-card)",
                border: "1px solid var(--border-default)",
                borderRadius: 8,
                padding: "var(--space-5, 20px)",
              }}
            >
              <div style={sectionTitleStyle}>
                <PieChartIcon size={16} color="var(--text-secondary)" />
                {t("costAnalysis.consumableCategoryDistribution")}
              </div>
              <SimplePieChart
                data={[
                  {
                    label: t("secondaryI.costAnalysis.pieFilm"),
                    value: CONSUMABLE_DATA.filter(
                      (c) => c.category === "胶片",
                    ).reduce((s, c) => s + c.annualCost, 0),
                    color: "var(--color-success)",
                  },
                  {
                    label: t("secondaryI.costAnalysis.pieContrast"),
                    value: CONSUMABLE_DATA.filter(
                      (c) => c.category === "对比剂",
                    ).reduce((s, c) => s + c.annualCost, 0),
                    color: "var(--color-primary)",
                  },
                  {
                    label: t("secondaryI.costAnalysis.pieSyringe"),
                    value: CONSUMABLE_DATA.filter(
                      (c) => c.category === "注射器",
                    ).reduce((s, c) => s + c.annualCost, 0),
                    color: "var(--color-warning)",
                  },
                  {
                    label: t("secondaryI.costAnalysis.pieDsa"),
                    value: CONSUMABLE_DATA.filter(
                      (c) => c.category === "耗材",
                    ).reduce((s, c) => s + c.annualCost, 0),
                    color: "var(--color-error)",
                  },
                  {
                    label: t("secondaryI.costAnalysis.pieOther"),
                    value: CONSUMABLE_DATA.filter(
                      (c) => c.category === "其他",
                    ).reduce((s, c) => s + c.annualCost, 0),
                    color: "var(--text-secondary)",
                  },
                ]}
                size={130}
              />
            </div>
            <div
              style={{
                background: "var(--bg-card)",
                border: "1px solid var(--border-default)",
                borderRadius: 8,
                padding: "var(--space-5, 20px)",
              }}
            >
              <div style={sectionTitleStyle}>
                <BarChart3 size={16} color="var(--color-primary)" />
                {t("costAnalysis.majorConsumableRanking")}
              </div>
              <SimpleBarChart
                data={CONSUMABLE_DATA.sort(
                  (a, b) => b.annualCost - a.annualCost,
                )
                  .slice(0, 6)
                  .map((c) => ({
                    label: c.category,
                    value: c.annualCost,
                    color:
                      c.category === "胶片"
                        ? "var(--color-success)"
                        : c.category === "对比剂"
                          ? "var(--color-primary)"
                          : c.category === "耗材"
                            ? "var(--color-error)"
                            : "var(--color-warning)",
                  }))}
                height={160}
              />
            </div>
          </div>
        </div>
      )}

      {activeTab === "labor" && (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "var(--space-6, 24px)",
          }}
        >
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(4, 1fr)",
              gap: "var(--space-4, 16px)",
            }}
          >
            <CostCard
              title={t("costAnalysis.technicianLabor")}
              value={formatCurrency(
                laborWithWorkload
                  .filter((l) => l.role.includes("技师"))
                  .reduce((s, l) => s + l.annualCost, 0),
                true,
              )}
              subtitle={t("secondaryI.costAnalysis.staffCount", {
                count: laborWithWorkload
                  .filter((l) => l.role.includes("技师"))
                  .reduce((s, l) => s + l.count, 0),
              })}
              icon={Users}
              color="var(--color-primary)"
            />
            <CostCard
              title={t("costAnalysis.nurseLabor")}
              value={formatCurrency(
                laborWithWorkload
                  .filter((l) => l.role.includes("护士"))
                  .reduce((s, l) => s + l.annualCost, 0),
                true,
              )}
              subtitle={t("secondaryI.costAnalysis.staffCount", {
                count: laborWithWorkload
                  .filter((l) => l.role.includes("护士"))
                  .reduce((s, l) => s + l.count, 0),
              })}
              icon={Users}
              color="var(--color-success)"
            />
            <CostCard
              title={t("costAnalysis.physicianLabor")}
              value={formatCurrency(
                laborWithWorkload
                  .filter((l) => l.role.includes("医师"))
                  .reduce((s, l) => s + l.annualCost, 0),
                true,
              )}
              subtitle={t("secondaryI.costAnalysis.staffCount", {
                count: laborWithWorkload
                  .filter((l) => l.role.includes("医师"))
                  .reduce((s, l) => s + l.count, 0),
              })}
              icon={Users}
              color="var(--color-warning)"
            />
            <CostCard
              title={t("costAnalysis.laborCostTotal")}
              value={formatCurrency(summaryData.totalLaborCost)}
              subtitle={t("secondaryI.costAnalysis.staffCount", {
                count: LABOR_DATA.reduce((s, l) => s + l.count, 0),
              })}
              icon={DollarSign}
              color="var(--color-error)"
            />
          </div>
          <div
            style={{
              background: "var(--bg-card)",
              border: "1px solid var(--border-default)",
              borderRadius: 8,
              padding: "var(--space-5, 20px)",
            }}
          >
            <div style={sectionTitleStyle}>
              <Users size={16} color="var(--color-primary)" />
              {t("costAnalysis.laborCostDetail")}
            </div>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "40px 1fr 60px 100px 100px 100px",
                gap: "var(--space-2, 8px)",
                padding: "8px 16px",
                background: "var(--bg-secondary,#f8fafc)",
                borderBottom: "1px solid var(--border-default)",
                fontSize: 12,
                fontWeight: 600,
                color: "var(--text-secondary)",
              }}
            >
              <span>#</span>
              <span>{t("costAnalysis.position")}</span>
              <span>{t("costAnalysis.headcount")}</span>
              <span>{t("costAnalysis.monthlySalary")}</span>
              <span>{t("costAnalysis.annualCostYuan")}</span>
              <span>{t("costAnalysis.avgAnnualExamPerPerson")}</span>
            </div>
            {laborWithWorkload.map((item, idx) => (
              <LaborRow key={item.id} item={item} index={idx} />
            ))}
          </div>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: "var(--space-4, 16px)",
            }}
          >
            <div
              style={{
                background: "var(--bg-card)",
                border: "1px solid var(--border-default)",
                borderRadius: 8,
                padding: "var(--space-5, 20px)",
              }}
            >
              <div style={sectionTitleStyle}>
                <PieChartIcon size={16} color="var(--text-secondary)" />
                {t("costAnalysis.laborCostByPosition")}
              </div>
              <SimplePieChart
                data={[
                  {
                    label: t("costAnalysis.radiologyTech"),
                    value: laborWithWorkload
                      .filter((l) => l.role.includes("技师"))
                      .reduce((s, l) => s + l.annualCost, 0),
                    color: "var(--color-primary)",
                  },
                  {
                    label: t("secondaryI.costAnalysis.pieNurse"),
                    value: laborWithWorkload
                      .filter((l) => l.role.includes("护士"))
                      .reduce((s, l) => s + l.annualCost, 0),
                    color: "var(--color-success)",
                  },
                  {
                    label: t("costAnalysis.radiologyPhysician"),
                    value: laborWithWorkload
                      .filter((l) => l.role.includes("医师"))
                      .reduce((s, l) => s + l.annualCost, 0),
                    color: "var(--color-warning)",
                  },
                  {
                    label: t("costAnalysis.adminSupport"),
                    value: laborWithWorkload
                      .filter(
                        (l) =>
                          !l.role.includes("技师") &&
                          !l.role.includes("护士") &&
                          !l.role.includes("医师"),
                      )
                      .reduce((s, l) => s + l.annualCost, 0),
                    color: "var(--text-secondary)",
                  },
                ]}
                size={130}
              />
            </div>
            <div
              style={{
                background: "var(--bg-card)",
                border: "1px solid var(--border-default)",
                borderRadius: 8,
                padding: "var(--space-5, 20px)",
              }}
            >
              <div style={sectionTitleStyle}>
                <BarChart3 size={16} color="var(--color-success)" />
                {t("costAnalysis.avgAnnualCostByPosition")}
              </div>
              <SimpleBarChart
                data={[
                  {
                    label: t("costAnalysis.ctTechnician"),
                    value:
                      laborWithWorkload.find((l) => l.id === "tech-ct")
                        ?.annualCost || 0,
                    color: "var(--color-primary)",
                  },
                  {
                    label: t("costAnalysis.mriTechnician"),
                    value:
                      laborWithWorkload.find((l) => l.id === "tech-mri")
                        ?.annualCost || 0,
                    color: "var(--color-modality-mr)",
                  },
                  {
                    label: t("costAnalysis.dsaTechnician"),
                    value:
                      laborWithWorkload.find((l) => l.id === "tech-dsa")
                        ?.annualCost || 0,
                    color: "var(--color-warning)",
                  },
                  {
                    label: t("secondaryI.costAnalysis.piePhysician"),
                    value:
                      laborWithWorkload.find((l) => l.id === "physician")
                        ?.annualCost || 0,
                    color: "var(--color-success)",
                  },
                ]}
                height={160}
              />
            </div>
          </div>
        </div>
      )}

      {activeTab === "benefit" && (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "var(--space-6, 24px)",
          }}
        >
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(4, 1fr)",
              gap: "var(--space-4, 16px)",
            }}
          >
            <CostCard
              title={t("costAnalysis.annualRevenue")}
              value={formatCurrency(benefitTotals.revenue)}
              subtitle={
                live
                  ? t("secondaryI.costAnalysis.subLiveFinance")
                  : t("secondaryI.costAnalysis.subLast12Months")
              }
              icon={TrendingUp}
              trend="up"
              trendValue={benefitTrendLabel || "+18.2%"}
              color="var(--color-success)"
            />
            <CostCard
              title={t("costAnalysis.annualCostLabel")}
              value={formatCurrency(benefitTotals.cost)}
              subtitle={
                live
                  ? t("secondaryI.costAnalysis.subLiveFinance")
                  : t("secondaryI.costAnalysis.subLast12Months")
              }
              icon={DollarSign}
              color="var(--color-error)"
            />
            <CostCard
              title={t("costAnalysis.annualProfit")}
              value={formatCurrency(benefitTotals.profit)}
              subtitle="{t('costAnalysis.revenueMinusCost')}"
              icon={TrendingUp}
              trend="up"
              trendValue="+22.5%"
              color="var(--color-success)"
            />
            <CostCard
              title={t("costAnalysis.profitRate")}
              value={formatPercent(benefitTotals.marginPct)}
              subtitle="{t('costAnalysis.profitOverRevenue')}"
              icon={BarChart3}
              color="var(--color-primary)"
            />
          </div>

          <div
            style={{
              background: "var(--bg-card)",
              border: "1px solid var(--border-default)",
              borderRadius: 8,
              padding: "var(--space-5, 20px)",
            }}
          >
            <div style={sectionTitleStyle}>
              <BarChart3 size={16} color="var(--color-primary)" />
              {t("costAnalysis.monthlyRevenueVsCostTrend")}{" "}
              {live && (
                <span style={{ fontSize: 11, color: "var(--color-success)" }}>
                  (financeApi 实时 · 成本按收入占比分摊)
                </span>
              )}
            </div>
            <div
              style={{
                display: "flex",
                gap: "var(--space-4, 16px)",
                marginBottom: "var(--space-4, 16px)",
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "var(--space-2, 8px)",
                }}
              >
                <div
                  style={{
                    width: 12,
                    height: 12,
                    borderRadius: 2,
                    background: "var(--color-success)",
                  }}
                />
                <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                  {t("costAnalysis.revenue")}
                </span>
              </div>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "var(--space-2, 8px)",
                }}
              >
                <div
                  style={{
                    width: 12,
                    height: 12,
                    borderRadius: 2,
                    background: "var(--color-error)",
                  }}
                />
                <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                  {t("costAnalysis.cost")}
                </span>
              </div>
            </div>
            <SimpleBarChart
              data={benefitRows.map((b) => ({
                label: b.month.length >= 7 ? b.month.slice(5) : b.month,
                value: b.revenue,
                color: "var(--color-success)",
              }))}
              height={200}
            />
            <div style={{ marginTop: "var(--space-3, 12px)" }}>
              <SimpleBarChart
                data={benefitRows.map((b) => ({
                  label: b.month.length >= 7 ? b.month.slice(5) : b.month,
                  value: b.cost,
                  color: "var(--color-error)",
                }))}
                height={200}
              />
            </div>
          </div>

          <div
            style={{
              background: "var(--bg-card)",
              border: "1px solid var(--border-default)",
              borderRadius: 8,
              padding: "var(--space-5, 20px)",
            }}
          >
            <div style={sectionTitleStyle}>
              <TrendingUp size={16} color="var(--color-success)" />
              {t("costAnalysis.monthlyProfitTrend")}{" "}
              {live && (
                <span style={{ fontSize: 11, color: "var(--color-success)" }}>
                  (实时)
                </span>
              )}
            </div>
            <SimpleBarChart
              data={benefitRows.map((b) => ({
                label: b.month.length >= 7 ? b.month.slice(5) : b.month,
                value: b.profit,
                color: "var(--color-success)",
              }))}
              height={200}
            />
          </div>

          <div
            style={{
              background: "var(--bg-card)",
              border: "1px solid var(--border-default)",
              borderRadius: 8,
              padding: "var(--space-5, 20px)",
            }}
          >
            <div style={sectionTitleStyle}>
              <Activity size={16} color="var(--text-secondary)" />
              {t("costAnalysis.monthlyBenefitDetail")}{" "}
              {live && (
                <span style={{ fontSize: 11, color: "var(--color-success)" }}>
                  (financeApi 实时)
                </span>
              )}
            </div>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "80px 100px 100px 100px 100px",
                gap: "var(--space-2, 8px)",
                padding: "8px 16px",
                background: "var(--bg-secondary,#f8fafc)",
                borderBottom: "1px solid var(--border-default)",
                fontSize: 12,
                fontWeight: 600,
                color: "var(--text-secondary)",
              }}
            >
              <span>{t("costAnalysis.month")}</span>
              <span>{t("costAnalysis.revenueWan")}</span>
              <span>{t("costAnalysis.costWan")}</span>
              <span>{t("costAnalysis.profitWan")}</span>
              <span>{t("costAnalysis.examCount")}</span>
            </div>
            {benefitRows.map((item, idx) => {
              const profitRate = (item.profit / item.revenue) * 100;
              return (
                <div
                  key={item.month}
                  style={{
                    display: "grid",
                    gridTemplateColumns: "80px 100px 100px 100px 100px",
                    gap: "var(--space-2, 8px)",
                    padding: "12px 16px",
                    borderBottom: "1px solid var(--bg-secondary,#f8fafc)",
                    background:
                      idx % 2 === 0 ? "var(--bg-primary)" : "var(--bg-card)",
                    alignItems: "center",
                  }}
                >
                  <span
                    style={{ color: "var(--text-secondary)", fontSize: 12 }}
                  >
                    {item.month}
                  </span>
                  <span style={{ color: "var(--color-success)", fontSize: 12 }}>
                    {formatCurrency(item.revenue)}
                  </span>
                  <span style={{ color: "var(--color-error)", fontSize: 12 }}>
                    {formatCurrency(item.cost)}
                  </span>
                  <span
                    style={{
                      color: "var(--color-success)",
                      fontSize: 12,
                      fontWeight: 600,
                    }}
                  >
                    {formatCurrency(item.profit)}
                  </span>
                  <span style={{ color: "var(--text-primary)", fontSize: 12 }}>
                    {item.examCount > 0 ? item.examCount.toLocaleString() : "-"}
                    <span
                      style={{
                        color: "var(--text-muted)",
                        fontSize: 12,
                        marginLeft: "var(--space-1, 4px)",
                      }}
                    >
                      ({profitRate > 0 ? "+" : ""}
                      {profitRate.toFixed(1)}%)
                    </span>
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {activeTab === "medicalConsumable" && (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "var(--space-6, 24px)",
          }}
        >
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(4, 1fr)",
              gap: "var(--space-4, 16px)",
            }}
          >
            <CostCard
              title={t("costAnalysis.ctEnhancedSupply")}
              value={formatCurrency(
                medicalConsumableByType.ctTotal / 10000,
                true,
              )}
              subtitle={t("secondaryI.costAnalysis.subCtSupply")}
              icon={Package}
              color="var(--color-primary)"
            />
            <CostCard
              title={t("costAnalysis.mrEnhancedSupply")}
              value={formatCurrency(
                medicalConsumableByType.mrTotal / 10000,
                true,
              )}
              subtitle={t("secondaryI.costAnalysis.subMrSupply")}
              icon={Package}
              color="var(--color-modality-mr)"
            />
            <CostCard
              title={t("costAnalysis.dsaSupply")}
              value={formatCurrency(
                medicalConsumableByType.dsaTotal / 10000,
                true,
              )}
              subtitle={t("secondaryI.costAnalysis.subDsaSupply")}
              icon={Package}
              color="var(--color-warning)"
            />
            <CostCard
              title={t("costAnalysis.supplyTotal")}
              value={formatCurrency(
                (medicalConsumableByType.ctTotal +
                  medicalConsumableByType.mrTotal +
                  medicalConsumableByType.dsaTotal) /
                  10000,
                true,
              )}
              subtitle={t("secondaryI.costAnalysis.subAnnualConsumableCost")}
              icon={Wallet}
              color="var(--color-error)"
            />
          </div>

          <div
            style={{
              background: "var(--bg-card)",
              border: "1px solid var(--border-default)",
              borderRadius: 8,
              padding: "var(--space-5, 20px)",
            }}
          >
            <div style={sectionTitleStyle}>
              <Package size={16} color="var(--color-success)" />
              {t("costAnalysis.supplyDetail")}
            </div>
            {(["CT增强", "MR增强", "DSA"] as const).map((type) => {
              const typeColor =
                type === "CT增强"
                  ? "var(--color-primary)"
                  : type === "MR增强"
                    ? "var(--color-modality-mr)"
                    : "var(--color-warning)";
              const items =
                type === "CT增强"
                  ? medicalConsumableByType.ctItems
                  : type === "MR增强"
                    ? medicalConsumableByType.mrItems
                    : medicalConsumableByType.dsaItems;
              return (
                <div
                  key={type}
                  style={{ marginBottom: "var(--space-6, 24px)" }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "var(--space-2, 8px)",
                      marginBottom: "var(--space-3, 12px)",
                      padding: "8px 12px",
                      background: `${typeColor}20`,
                      borderRadius: 6,
                      borderLeft: `3px solid ${typeColor}`,
                    }}
                  >
                    <span
                      style={{
                        fontSize: 12,
                        fontWeight: 600,
                        color: typeColor,
                      }}
                    >
                      {type === "CT增强"
                        ? t("costAnalysis.ctEnhanced")
                        : type === "MR增强"
                          ? t("costAnalysis.mrEnhanced")
                          : "DSA"}
                    </span>
                  </div>
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns:
                        "40px 80px 1fr 80px 80px 100px 120px",
                      gap: "var(--space-2, 8px)",
                      padding: "8px 16px",
                      background: "var(--bg-secondary,#f8fafc)",
                      borderBottom: "1px solid var(--border-default)",
                      fontSize: 12,
                      fontWeight: 600,
                      color: "var(--text-secondary)",
                    }}
                  >
                    <span>#</span>
                    <span>{t("costAnalysis.equipmentType")}</span>
                    <span>{t("costAnalysis.itemName")}</span>
                    <span>{t("costAnalysis.unit")}</span>
                    <span>{t("costAnalysis.unitPriceYuan")}</span>
                    <span>{t("costAnalysis.monthlyUsage")}</span>
                    <span>{t("costAnalysis.annualCostYuan")}</span>
                  </div>
                  {items.map((item, idx) => (
                    <MedicalConsumableRow
                      key={item.id}
                      item={item}
                      index={idx}
                    />
                  ))}
                </div>
              );
            })}
          </div>

          <div
            style={{
              background: "var(--bg-card)",
              border: "1px solid var(--border-default)",
              borderRadius: 8,
              padding: "var(--space-5, 20px)",
            }}
          >
            <div style={sectionTitleStyle}>
              <Award size={16} color="var(--color-success)" />
              {t("costAnalysis.deptSupplyRanking")}
            </div>
            <div style={{ marginBottom: "var(--space-4, 16px)" }}>
              <SimpleHorizontalBarChart
                data={DEPT_CONSUMABLE_DATA.sort(
                  (a, b) => b.total - a.total,
                ).map((d) => ({
                  label: d.deptName,
                  value: d.total,
                  color:
                    d.modality === "CT"
                      ? "var(--color-primary)"
                      : d.modality === "MRI"
                        ? "var(--color-modality-mr)"
                        : d.modality === "DSA"
                          ? "var(--color-warning)"
                          : "var(--color-success)",
                }))}
                height={180}
              />
            </div>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "40px 1fr 80px 100px 100px 100px",
                gap: "var(--space-2, 8px)",
                padding: "8px 16px",
                background: "var(--bg-secondary,#f8fafc)",
                borderBottom: "1px solid var(--border-default)",
                fontSize: 12,
                fontWeight: 600,
                color: "var(--text-secondary)",
              }}
            >
              <span>#</span>
              <span>{t("costAnalysis.dept")}</span>
              <span>{t("costAnalysis.equipmentType")}</span>
              <span>{t("costAnalysis.ctSupplyWan")}</span>
              <span>{t("costAnalysis.mrSupplyWan")}</span>
              <span>{t("costAnalysis.dsaSupplyWan")}</span>
            </div>
            {DEPT_CONSUMABLE_DATA.sort((a, b) => b.total - a.total).map(
              (item, idx) => (
                <div
                  key={item.deptId}
                  style={{
                    display: "grid",
                    gridTemplateColumns: "40px 1fr 80px 100px 100px 100px",
                    gap: "var(--space-2, 8px)",
                    padding: "12px 16px",
                    borderBottom: "1px solid var(--bg-secondary,#f8fafc)",
                    background:
                      idx % 2 === 0 ? "var(--bg-primary)" : "var(--bg-card)",
                    alignItems: "center",
                  }}
                >
                  <span style={{ color: "var(--text-muted)", fontSize: 12 }}>
                    {idx + 1}
                  </span>
                  <span style={{ color: "var(--text-primary)", fontSize: 12 }}>
                    {item.deptName}
                  </span>
                  <span
                    style={{
                      padding: "2px 8px",
                      borderRadius: 4,
                      fontSize: 12,
                      fontWeight: 500,
                      background:
                        item.modality === "CT"
                          ? "color-mix(in srgb, var(--color-primary) 13%, transparent)"
                          : item.modality === "MRI"
                            ? "color-mix(in srgb, var(--color-modality-mr) 13%, transparent)"
                            : item.modality === "DSA"
                              ? "color-mix(in srgb, var(--color-warning) 13%, transparent)"
                              : "color-mix(in srgb, var(--color-success) 13%, transparent)",
                      color:
                        item.modality === "CT"
                          ? "var(--color-primary)"
                          : item.modality === "MRI"
                            ? "var(--color-modality-mr)"
                            : item.modality === "DSA"
                              ? "var(--color-warning)"
                              : "var(--color-success)",
                    }}
                  >
                    {item.modality}
                  </span>
                  <span style={{ color: "var(--color-primary)", fontSize: 12 }}>
                    {item.ctConsumable > 0 ? `${item.ctConsumable}万` : "-"}
                  </span>
                  <span
                    style={{ color: "var(--color-modality-mr)", fontSize: 12 }}
                  >
                    {item.mrConsumable > 0 ? `${item.mrConsumable}万` : "-"}
                  </span>
                  <span style={{ color: "var(--color-warning)", fontSize: 12 }}>
                    {item.dsaConsumable > 0 ? `${item.dsaConsumable}万` : "-"}
                  </span>
                </div>
              ),
            )}
          </div>
        </div>
      )}

      {activeTab === "depreciation" && (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "var(--space-6, 24px)",
          }}
        >
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(4, 1fr)",
              gap: "var(--space-4, 16px)",
            }}
          >
            <CostCard
              title={t("costAnalysis.equipmentTotalPrice")}
              value={formatCurrency(
                DEPRECIATION_DATA.reduce((s, d) => s + d.purchasePrice, 0),
              )}
              subtitle={t("secondaryI.costAnalysis.deviceCount", {
                count: DEPRECIATION_DATA.length,
              })}
              icon={Server}
              color="var(--color-primary)"
            />
            <CostCard
              title={t("costAnalysis.annualDepreciationTotal")}
              value={formatCurrency(depreciationStats.totalAnnual)}
              subtitle={t("secondaryI.costAnalysis.subAnnualDepreciation")}
              icon={TrendingDown}
              color="var(--color-error)"
            />
            <CostCard
              title={t("costAnalysis.accumulatedDepreciation")}
              value={formatCurrency(depreciationStats.totalAccumulated)}
              subtitle={t("secondaryI.costAnalysis.subAccumulatedDepreciation")}
              icon={Clock}
              color="var(--color-warning)"
            />
            <CostCard
              title={t("costAnalysis.currentNetValue")}
              value={formatCurrency(depreciationStats.totalBookValue)}
              subtitle={t("secondaryI.costAnalysis.subNetBookValue")}
              icon={Wallet}
              color="var(--color-success)"
            />
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: "var(--space-4, 16px)",
            }}
          >
            <div
              style={{
                background: "var(--bg-card)",
                border: "1px solid var(--border-default)",
                borderRadius: 8,
                padding: "var(--space-5, 20px)",
              }}
            >
              <div style={sectionTitleStyle}>
                <Activity size={16} color="var(--color-primary)" />
                {t("costAnalysis.straightLineDepreciation")}
              </div>
              <div
                style={{
                  fontSize: 12,
                  color: "var(--text-secondary)",
                  lineHeight: 1.6,
                }}
              >
                <p style={{ marginBottom: "var(--space-2, 8px)" }}>
                  {t("costAnalysis.formulaStraightLine")}
                </p>
                <p>{t("costAnalysis.featureStraightLine")}</p>
              </div>
              <div
                style={{
                  marginTop: "var(--space-4, 16px)",
                  padding: "var(--space-3, 12px)",
                  background: "var(--bg-secondary,#f8fafc)",
                  borderRadius: 6,
                }}
              >
                <div style={{ fontSize: 12, color: "var(--text-primary)" }}>
                  {t("costAnalysis.annualDepreciationLabel")}{" "}
                  <span
                    style={{ color: "var(--color-error)", fontWeight: 600 }}
                  >
                    {formatCurrency(depreciationStats.straightLineTotal)}
                  </span>
                </div>
              </div>
            </div>
            <div
              style={{
                background: "var(--bg-card)",
                border: "1px solid var(--border-default)",
                borderRadius: 8,
                padding: "var(--space-5, 20px)",
              }}
            >
              <div style={sectionTitleStyle}>
                <TrendingDown size={16} color="var(--color-modality-mr)" />
                {t("costAnalysis.doubleDecliningBalance")}
              </div>
              <div
                style={{
                  fontSize: 12,
                  color: "var(--text-secondary)",
                  lineHeight: 1.6,
                }}
              >
                <p style={{ marginBottom: "var(--space-2, 8px)" }}>
                  {t("costAnalysis.formulaDoubleDeclining")}
                </p>
                <p>{t("costAnalysis.featureDoubleDeclining")}</p>
              </div>
              <div
                style={{
                  marginTop: "var(--space-4, 16px)",
                  padding: "var(--space-3, 12px)",
                  background: "var(--bg-secondary,#f8fafc)",
                  borderRadius: 6,
                }}
              >
                <div style={{ fontSize: 12, color: "var(--text-primary)" }}>
                  {t("costAnalysis.annualDepreciationLabel")}{" "}
                  <span
                    style={{
                      color: "var(--color-modality-mr)",
                      fontWeight: 600,
                    }}
                  >
                    {formatCurrency(depreciationStats.doubleDecliningTotal)}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div
            style={{
              background: "var(--bg-card)",
              border: "1px solid var(--border-default)",
              borderRadius: 8,
              padding: "var(--space-5, 20px)",
            }}
          >
            <div style={sectionTitleStyle}>
              <Server size={16} color="var(--color-success)" />
              {t("costAnalysis.equipmentDepreciationDetail")}
            </div>
            <div
              style={{
                display: "grid",
                gridTemplateColumns:
                  "40px 1fr 80px 80px 80px 80px 100px 100px 100px",
                gap: "var(--space-2, 8px)",
                padding: "8px 16px",
                background: "var(--bg-secondary,#f8fafc)",
                borderBottom: "1px solid var(--border-default)",
                fontSize: 12,
                fontWeight: 600,
                color: "var(--text-secondary)",
              }}
            >
              <span>#</span>
              <span>{t("costAnalysis.equipmentName")}</span>
              <span>{t("costAnalysis.equipmentType")}</span>
              <span>{t("costAnalysis.depreciationMethod")}</span>
              <span>{t("costAnalysis.years")}</span>
              <span>{t("costAnalysis.originalPriceWan")}</span>
              <span>{t("costAnalysis.monthlyDepreciationWan")}</span>
              <span>{t("costAnalysis.annualDepreciationWan")}</span>
              <span>{t("costAnalysis.currentNetValueWan")}</span>
            </div>
            {DEPRECIATION_DATA.map((item, idx) => (
              <DepreciationRow key={item.id} item={item} index={idx} />
            ))}
          </div>

          <div
            style={{
              background: "var(--bg-card)",
              border: "1px solid var(--border-default)",
              borderRadius: 8,
              padding: "var(--space-5, 20px)",
            }}
          >
            <div style={sectionTitleStyle}>
              <Award size={16} color="var(--color-success)" />
              {t("costAnalysis.equipmentAnnualDepreciationRanking")}
            </div>
            <SimpleHorizontalBarChart
              data={DEPRECIATION_DATA.sort(
                (a, b) => b.annualDepreciation - a.annualDepreciation,
              ).map((d) => ({
                label:
                  d.name.length > 12 ? d.name.slice(0, 12) + "..." : d.name,
                value: d.annualDepreciation,
                color:
                  d.modality === "CT"
                    ? "var(--color-primary)"
                    : d.modality === "MRI"
                      ? "var(--color-modality-mr)"
                      : "var(--color-warning)",
              }))}
              height={160}
            />
          </div>
        </div>
      )}

      {activeTab === "profitMargin" && (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "var(--space-6, 24px)",
          }}
        >
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(4, 1fr)",
              gap: "var(--space-4, 16px)",
            }}
          >
            <CostCard
              title={t("costAnalysis.examItemCount")}
              value={EXAM_PROFIT_MARGIN_DATA.length.toString()}
              subtitle={t("secondaryI.costAnalysis.subAllItems")}
              icon={BarChart3}
              color="var(--color-primary)"
            />
            <CostCard
              title={t("costAnalysis.profitableItems")}
              value={profitMarginStats.profitableCount.toString()}
              subtitle={t("secondaryI.costAnalysis.subProfitShare", {
                pct: (
                  (profitMarginStats.profitableCount /
                    EXAM_PROFIT_MARGIN_DATA.length) *
                  100
                ).toFixed(0),
              })}
              icon={TrendingUp}
              trend="up"
              color="var(--color-success)"
            />
            <CostCard
              title={t("costAnalysis.lossItems")}
              value={profitMarginStats.lossMakingCount.toString()}
              subtitle={t("secondaryI.costAnalysis.subKeyAttention")}
              icon={TrendingDown}
              trend="down"
              color="var(--color-error)"
            />
            <CostCard
              title={t("costAnalysis.monthlyTotalProfit")}
              value={`¥${(profitMarginStats.totalMonthlyProfit / 10000).toFixed(1)}万`}
              subtitle={t("secondaryI.costAnalysis.subExamProfit")}
              icon={Wallet}
              color="var(--color-success)"
            />
          </div>

          {profitMarginStats.lossExams.length > 0 && (
            <div
              style={{
                background:
                  "color-mix(in srgb, var(--color-error) 13%, transparent)",
                border: "1px solid var(--color-error)",
                borderRadius: 8,
                padding: "var(--space-5, 20px)",
              }}
            >
              <div style={sectionTitleStyle}>
                <TrendingDown size={16} color="var(--color-error)" />
                {t("costAnalysis.lossItemWarning")}
              </div>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(250px, 1fr))",
                  gap: "var(--space-3, 12px)",
                }}
              >
                {profitMarginStats.lossExams.map((exam) => (
                  <div
                    key={exam.id}
                    style={{
                      background: "var(--bg-card)",
                      borderRadius: 6,
                      padding: "var(--space-3, 12px)",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                    }}
                  >
                    <div>
                      <div
                        style={{
                          fontSize: 12,
                          color: "var(--text-primary)",
                          fontWeight: 500,
                        }}
                      >
                        {exam.examName}
                      </div>
                      <div
                        style={{ fontSize: 12, color: "var(--text-secondary)" }}
                      >
                        {exam.modality} · {exam.monthlyCount}
                        {t("costAnalysis.casesPerMonth")}
                      </div>
                    </div>
                    <div style={{ textAlign: "right" }}>
                      <div
                        style={{
                          fontSize: 14,
                          color: "var(--color-error)",
                          fontWeight: 600,
                        }}
                      >
                        -¥{Math.abs(exam.monthlyProfit).toLocaleString()}
                      </div>
                      <div
                        style={{ fontSize: 12, color: "var(--color-error)" }}
                      >
                        {t("costAnalysis.profitRateLabel")}
                        {exam.profitRate.toFixed(1)}%
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div
            style={{
              background: "var(--bg-card)",
              border: "1px solid var(--border-default)",
              borderRadius: 8,
              padding: "var(--space-5, 20px)",
            }}
          >
            <div style={sectionTitleStyle}>
              <Percent size={16} color="var(--color-success)" />
              {t("costAnalysis.perExamCostProfitRate")}
            </div>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "40px 1fr 80px 90px 90px 90px 100px 100px",
                gap: "var(--space-2, 8px)",
                padding: "8px 16px",
                background: "var(--bg-secondary,#f8fafc)",
                borderBottom: "1px solid var(--border-default)",
                fontSize: 12,
                fontWeight: 600,
                color: "var(--text-secondary)",
              }}
            >
              <span>#</span>
              <span>{t("costAnalysis.itemName")}</span>
              <span>{t("costAnalysis.equipmentType")}</span>
              <span>{t("costAnalysis.monthlyExamVolume")}</span>
              <span>{t("costAnalysis.revenueYuan")}</span>
              <span>{t("costAnalysis.costYuan")}</span>
              <span>{t("costAnalysis.profitRateCol")}</span>
              <span>{t("costAnalysis.monthlyProfitYuan")}</span>
            </div>
            {EXAM_PROFIT_MARGIN_DATA.sort(
              (a, b) => b.profitRate - a.profitRate,
            ).map((item, idx) => (
              <ProfitMarginRow key={item.id} item={item} index={idx} />
            ))}
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: "var(--space-4, 16px)",
            }}
          >
            <div
              style={{
                background: "var(--bg-card)",
                border: "1px solid var(--border-default)",
                borderRadius: 8,
                padding: "var(--space-5, 20px)",
              }}
            >
              <div style={sectionTitleStyle}>
                <PieChartIcon size={16} color="var(--color-primary)" />
                {t("costAnalysis.profitRateDistribution")}
              </div>
              <SimplePieChart
                data={[
                  {
                    label: t("secondaryI.costAnalysis.profitMarginHigh"),
                    value: EXAM_PROFIT_MARGIN_DATA.filter(
                      (d) => d.profitRate > 40 && !d.isLoss,
                    ).reduce((s, d) => s + d.monthlyProfit, 0),
                    color: "var(--color-success)",
                  },
                  {
                    label: t("secondaryI.costAnalysis.profitMarginMedium"),
                    value: EXAM_PROFIT_MARGIN_DATA.filter(
                      (d) =>
                        d.profitRate >= 20 && d.profitRate <= 40 && !d.isLoss,
                    ).reduce((s, d) => s + d.monthlyProfit, 0),
                    color: "var(--color-primary)",
                  },
                  {
                    label: t("secondaryI.costAnalysis.profitMarginLow"),
                    value: EXAM_PROFIT_MARGIN_DATA.filter(
                      (d) => d.profitRate < 20 && d.profitRate > 0 && !d.isLoss,
                    ).reduce((s, d) => s + d.monthlyProfit, 0),
                    color: "var(--color-warning)",
                  },
                  {
                    label: t("secondaryI.costAnalysis.profitMarginLoss"),
                    value: Math.abs(
                      EXAM_PROFIT_MARGIN_DATA.filter((d) => d.isLoss).reduce(
                        (s, d) => s + d.monthlyProfit,
                        0,
                      ),
                    ),
                    color: "var(--color-error)",
                  },
                ]}
                size={130}
              />
            </div>
            <div
              style={{
                background: "var(--bg-card)",
                border: "1px solid var(--border-default)",
                borderRadius: 8,
                padding: "var(--space-5, 20px)",
              }}
            >
              <div style={sectionTitleStyle}>
                <BarChart3 size={16} color="var(--color-success)" />
                {t("costAnalysis.itemProfitRanking")}
              </div>
              <SimpleHorizontalBarChart
                data={EXAM_PROFIT_MARGIN_DATA.sort(
                  (a, b) => b.monthlyProfit - a.monthlyProfit,
                )
                  .slice(0, 5)
                  .map((d) => ({
                    label:
                      d.examName.length > 8
                        ? d.examName.slice(0, 8) + "..."
                        : d.examName,
                    value: Math.abs(d.monthlyProfit),
                    color: d.isLoss
                      ? "var(--color-error)"
                      : "var(--color-success)",
                  }))}
                height={160}
              />
            </div>
          </div>
        </div>
      )}

      {activeTab === "departmentRanking" && (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "var(--space-6, 24px)",
          }}
        >
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(4, 1fr)",
              gap: "var(--space-4, 16px)",
            }}
          >
            <CostCard
              title={t("costAnalysis.monthlyRevenue")}
              value={formatCurrency(deptRevenueStats.totalRevenue)}
              subtitle={t("secondaryI.costAnalysis.subDeptTotal")}
              icon={TrendingUp}
              trend="up"
              trendValue="+8.5%"
              color="var(--color-success)"
            />
            <CostCard
              title={t("costAnalysis.monthlyTotalProfit")}
              value={formatCurrency(deptRevenueStats.totalProfit)}
              subtitle={t("secondaryI.costAnalysis.subDeptTotal")}
              icon={Wallet}
              trend="up"
              trendValue="+12.3%"
              color="var(--color-success)"
            />
            <CostCard
              title={t("costAnalysis.avgProfitRate")}
              value={formatPercent(deptRevenueStats.avgProfitRate)}
              subtitle={t("secondaryI.costAnalysis.subDeptAverage")}
              icon={Percent}
              color="var(--color-primary)"
            />
            <CostCard
              title={t("costAnalysis.rankingDepts")}
              value={DEPT_REVENUE_DATA.length.toString()}
              subtitle={t("secondaryI.costAnalysis.subModalities")}
              icon={Award}
              color="var(--color-warning)"
            />
          </div>

          <div
            style={{
              background: "var(--bg-card)",
              border: "1px solid var(--border-default)",
              borderRadius: 8,
              padding: "var(--space-5, 20px)",
            }}
          >
            <div style={sectionTitleStyle}>
              <BarChart3 size={16} color="var(--color-success)" />
              {t("costAnalysis.deptRevenueRankingBar")}
            </div>
            <SimpleBarChart
              data={deptRevenueStats.sorted.map((d) => ({
                label: d.deptName,
                value: d.monthlyProfit,
                color:
                  d.modality === "CT"
                    ? "var(--color-primary)"
                    : d.modality === "MRI"
                      ? "var(--color-modality-mr)"
                      : d.modality === "DSA"
                        ? "var(--color-warning)"
                        : "var(--color-success)",
              }))}
              height={220}
            />
          </div>

          <div
            style={{
              background: "var(--bg-card)",
              border: "1px solid var(--border-default)",
              borderRadius: 8,
              padding: "var(--space-5, 20px)",
            }}
          >
            <div style={sectionTitleStyle}>
              <Award size={16} color="var(--color-success)" />
              {t("costAnalysis.deptRevenueRankingDetail")}
            </div>
            <div
              style={{
                display: "grid",
                gridTemplateColumns:
                  "40px 1fr 80px 90px 90px 90px 80px 90px 90px 90px",
                gap: "var(--space-2, 8px)",
                padding: "8px 16px",
                background: "var(--bg-secondary,#f8fafc)",
                borderBottom: "1px solid var(--border-default)",
                fontSize: 12,
                fontWeight: 600,
                color: "var(--text-secondary)",
              }}
            >
              <span>{t("costAnalysis.rank")}</span>
              <span>{t("costAnalysis.dept")}</span>
              <span>{t("costAnalysis.equipmentType")}</span>
              <span>{t("costAnalysis.examCount")}</span>
              <span>{t("costAnalysis.monthRevenueWan")}</span>
              <span>{t("costAnalysis.monthCostWan")}</span>
              <span>{t("costAnalysis.monthProfitWan")}</span>
              <span>{t("costAnalysis.perCapitaProfit")}</span>
              <span>{t("costAnalysis.yoy")}</span>
              <span>{t("costAnalysis.mom")}</span>
            </div>
            {deptRevenueStats.sorted.map((item, idx) => (
              <DeptRevenueRow key={item.deptId} item={item} index={idx} />
            ))}
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: "var(--space-4, 16px)",
            }}
          >
            <div
              style={{
                background: "var(--bg-card)",
                border: "1px solid var(--border-default)",
                borderRadius: 8,
                padding: "var(--space-5, 20px)",
              }}
            >
              <div style={sectionTitleStyle}>
                <TrendingUp size={16} color="var(--color-success)" />
                {t("costAnalysis.yoyGrowthRanking")}
              </div>
              <SimpleHorizontalBarChart
                data={DEPT_REVENUE_DATA.sort(
                  (a, b) => b.yoyGrowth - a.yoyGrowth,
                ).map((d) => ({
                  label: d.deptName,
                  value: d.yoyGrowth,
                  color:
                    d.yoyGrowth >= 0
                      ? "var(--color-success)"
                      : "var(--color-error)",
                }))}
                height={160}
              />
            </div>
            <div
              style={{
                background: "var(--bg-card)",
                border: "1px solid var(--border-default)",
                borderRadius: 8,
                padding: "var(--space-5, 20px)",
              }}
            >
              <div style={sectionTitleStyle}>
                <Activity size={16} color="var(--color-primary)" />
                {t("costAnalysis.momGrowthRanking")}
              </div>
              <SimpleHorizontalBarChart
                data={DEPT_REVENUE_DATA.sort(
                  (a, b) => b.momGrowth - a.momGrowth,
                ).map((d) => ({
                  label: d.deptName,
                  value: d.momGrowth,
                  color:
                    d.momGrowth >= 0
                      ? "var(--color-success)"
                      : "var(--color-error)",
                }))}
                height={160}
              />
            </div>
          </div>

          <div
            style={{
              background: "var(--bg-card)",
              border: "1px solid var(--border-default)",
              borderRadius: 8,
              padding: "var(--space-5, 20px)",
            }}
          >
            <div style={sectionTitleStyle}>
              <PieChartIcon size={16} color="var(--text-secondary)" />
              {t("costAnalysis.deptRevenueShareAnalysis")}
            </div>
            <SimplePieChart
              data={deptRevenueStats.sorted.map((d) => ({
                label: d.deptName,
                value: d.monthlyProfit,
                color:
                  d.modality === "CT"
                    ? "var(--color-primary)"
                    : d.modality === "MRI"
                      ? "var(--color-modality-mr)"
                      : d.modality === "DSA"
                        ? "var(--color-warning)"
                        : "var(--color-success)",
              }))}
              size={150}
            />
          </div>
        </div>
      )}

      {activeTab === "drg" && (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "var(--space-6, 24px)",
          }}
        >
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(4, 1fr)",
              gap: "var(--space-4, 16px)",
            }}
          >
            <CostCard
              title={t("costAnalysis.drgGroupCount")}
              value={DRG_DATA.length.toString()}
              subtitle={t("secondaryI.costAnalysis.subDrgGroups")}
              icon={Hash}
              color="var(--color-primary)"
            />
            <CostCard
              title={t("costAnalysis.avgCost")}
              value={`¥${(DRG_DATA.reduce((s, d) => s + d.cost, 0) / DRG_DATA.length).toLocaleString()}`}
              subtitle={t("secondaryI.costAnalysis.subDrgAvgPerGroup")}
              icon={DollarSign}
              color="var(--color-error)"
            />
            <CostCard
              title={t("costAnalysis.vsNationalAvg")}
              value={formatPercent(
                (DRG_DATA.reduce((s, d) => s + d.cost, 0) /
                  DRG_DATA.length /
                  (DRG_DATA.reduce((s, d) => s + d.nationalAvgCost, 0) /
                    DRG_DATA.length) -
                  1) *
                  100,
              )}
              subtitle={t("secondaryI.costAnalysis.subHospitalVsNational")}
              icon={TrendingDown}
              color="var(--color-warning)"
            />
            <CostCard
              title={t("costAnalysis.classAGroup")}
              value={DRG_DATA.filter((d) => d.level === "A").length.toString()}
              subtitle={t("secondaryI.costAnalysis.subHighWeightGroups")}
              icon={Award}
              color="var(--color-success)"
            />
          </div>

          <div
            style={{
              background: "var(--bg-card)",
              border: "1px solid var(--border-default)",
              borderRadius: 8,
              padding: "var(--space-5, 20px)",
            }}
          >
            <div style={sectionTitleStyle}>
              <BarChart3 size={16} color="var(--color-primary)" />{" "}
              {t("costAnalysis.hospitalCostVsNationalAvg")}
            </div>
            <ChartContainer
              height={280}
              state={DRG_DATA.length === 0 ? "empty" : "ready"}
              emptyDescription={t("costAnalysis.noDrgData")}
            >
              <ChartBar
                data={DRG_DATA.map((d) => ({
                  name: d.code.slice(0, 7),
                  本院费用: d.cost / 10000,
                  全国平均: d.nationalAvgCost / 10000,
                }))}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="var(--border-default)"
                />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 12, fill: "var(--text-secondary)" }}
                />
                <YAxis
                  tick={{ fontSize: 12, fill: "var(--text-secondary)" }}
                  tickFormatter={(v: number) => `${v}万`}
                />
                <Tooltip
                  contentStyle={{
                    background: "var(--bg-card)",
                    border: "1px solid var(--border-default)",
                    borderRadius: 6,
                    fontSize: 12,
                  }}
                  formatter={(v: number) => [
                    `¥${(v * 10000).toLocaleString()}`,
                    "",
                  ]}
                />
                <Legend />
                <Bar
                  dataKey="本院费用"
                  fill="var(--color-error)"
                  radius={[4, 4, 0, 0]}
                />
                <Bar
                  dataKey="全国平均"
                  fill="var(--color-primary)"
                  radius={[4, 4, 0, 0]}
                />
              </ChartBar>
            </ChartContainer>
          </div>

          <div
            style={{
              background: "var(--bg-card)",
              border: "1px solid var(--border-default)",
              borderRadius: 8,
              overflow: "hidden",
            }}
          >
            <div
              style={{
                padding: "12px 16px",
                borderBottom: "1px solid var(--border-default)",
                fontSize: 14,
                fontWeight: 600,
                color: "var(--text-primary)",
              }}
            >
              {t("costAnalysis.drgDipGroupDetail")}
            </div>
            <div style={{ padding: "12px 16px 0" }}>
              <FilterBar
                searchPlaceholder={t(
                  "secondaryI.costAnalysis.drgSearchPlaceholder",
                )}
                searchValue={drgKeyword}
                onSearchChange={setDrgKeyword}
                filters={[
                  {
                    key: "level",
                    label: t("secondaryI.costAnalysis.filterGroupLevel"),
                    options: drgLevelOptions,
                  },
                ]}
                filterValues={drgFilterValues}
                onFilterChange={(k, v) =>
                  setDrgFilterValues((prev) => ({ ...prev, [k]: v }))
                }
                onReset={() => {
                  setDrgKeyword("");
                  setDrgFilterValues({});
                }}
                summary={t("secondaryI.costAnalysis.filterSummary", {
                  shown: filteredDrgData.length,
                  total: DRG_DATA.length,
                })}
              />
            </div>
            <DataTable
              dataSource={filteredDrgData}
              rowKey={(d) => d.code}
              pagination={false}
              columns={[
                {
                  title: t("costAnalysis.drgCode"),
                  key: "code",
                  render: (_v, d) => (
                    <span
                      style={{
                        fontSize: 12,
                        color: "var(--color-primary)",
                        fontWeight: 500,
                      }}
                    >
                      {d.code}
                    </span>
                  ),
                },
                {
                  title: t("costAnalysis.name"),
                  key: "name",
                  render: (_v, d) => (
                    <span
                      style={{ fontSize: 12, color: "var(--text-primary)" }}
                    >
                      {d.name}
                    </span>
                  ),
                },
                {
                  title: t("costAnalysis.weight"),
                  key: "weight",
                  align: "center" as const,
                  render: (_v, d) => (
                    <span style={{ color: "var(--text-secondary)" }}>
                      {d.weight}
                    </span>
                  ),
                },
                {
                  title: t("costAnalysis.hospitalCost"),
                  key: "cost",
                  align: "right" as const,
                  render: (_v, d) => (
                    <span style={{ color: "var(--text-primary)" }}>
                      ¥{d.cost.toLocaleString()}
                    </span>
                  ),
                },
                {
                  title: t("costAnalysis.nationalAverage"),
                  key: "nationalAvgCost",
                  align: "right" as const,
                  render: (_v, d) => (
                    <span style={{ color: "var(--text-secondary)" }}>
                      ¥{d.nationalAvgCost.toLocaleString()}
                    </span>
                  ),
                },
                {
                  title: t("costAnalysis.difference"),
                  key: "diff",
                  align: "right" as const,
                  render: (_v, d) => {
                    const diff = d.nationalAvgCost - d.cost;
                    return (
                      <span
                        style={{
                          fontWeight: 600,
                          color:
                            diff >= 0
                              ? "var(--color-success)"
                              : "var(--color-error)",
                        }}
                      >
                        {diff >= 0 ? "+" : ""}¥{diff.toLocaleString()}
                      </span>
                    );
                  },
                },
                {
                  title: t("costAnalysis.level"),
                  key: "level",
                  render: (_v, d) => (
                    <StatusTag
                      status={
                        d.level === "A"
                          ? "success"
                          : d.level === "B"
                            ? "warning"
                            : "info"
                      }
                    >
                      {d.level}
                    </StatusTag>
                  ),
                },
              ]}
            />
          </div>
        </div>
      )}

      {activeTab === "breakeven" && (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "var(--space-6, 24px)",
          }}
        >
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(3, 1fr)",
              gap: "var(--space-4, 16px)",
            }}
          >
            {BREAK_EVEN_DATA.devices.map((d) => {
              const bep = Math.ceil(
                d.fixedCost / (d.revenuePerExam - d.variableCostPerExam),
              );
              const actualExams = d.monthlyExams;
              const isProfitable = actualExams > bep;
              return (
                <div
                  key={d.name}
                  style={{
                    background: "var(--bg-card)",
                    border: "1px solid var(--border-default)",
                    borderRadius: 8,
                    padding: "var(--space-5, 20px)",
                  }}
                >
                  <div
                    style={{
                      fontSize: 14,
                      fontWeight: 600,
                      color: "var(--text-primary)",
                      marginBottom: "var(--space-3, 12px)",
                    }}
                  >
                    {d.name}
                  </div>
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: "var(--space-2, 8px)",
                      fontSize: 12,
                      color: "var(--text-secondary)",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                      }}
                    >
                      <span>{t("costAnalysis.fixedCostPerMonth")}</span>
                      <span style={{ color: "var(--text-primary)" }}>
                        ¥{d.fixedCost.toLocaleString()}
                      </span>
                    </div>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                      }}
                    >
                      <span>{t("costAnalysis.variableCostPerExam")}</span>
                      <span style={{ color: "var(--text-primary)" }}>
                        ¥{d.variableCostPerExam}
                      </span>
                    </div>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                      }}
                    >
                      <span>{t("costAnalysis.revenuePerExam")}</span>
                      <span style={{ color: "var(--color-success)" }}>
                        ¥{d.revenuePerExam.toLocaleString()}
                      </span>
                    </div>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                      }}
                    >
                      <span>{t("costAnalysis.breakEvenPoint")}</span>
                      <span
                        style={{
                          color: "var(--color-warning)",
                          fontWeight: 600,
                        }}
                      >
                        {bep}例/月
                      </span>
                    </div>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                      }}
                    >
                      <span>{t("costAnalysis.actualExamVolume")}</span>
                      <span
                        style={{
                          color:
                            actualExams > bep
                              ? "var(--color-success)"
                              : "var(--color-error)",
                          fontWeight: 600,
                        }}
                      >
                        {actualExams}例/月
                      </span>
                    </div>
                    <div
                      style={{
                        marginTop: "var(--space-2, 8px)",
                        padding: "var(--space-2, 8px)",
                        borderRadius: 6,
                        background: isProfitable
                          ? "color-mix(in srgb, var(--color-success) 13%, transparent)"
                          : "color-mix(in srgb, var(--color-error) 13%, transparent)",
                        textAlign: "center",
                        fontSize: 12,
                        fontWeight: 600,
                        color: isProfitable
                          ? "var(--color-success)"
                          : "var(--color-error)",
                      }}
                    >
                      {isProfitable
                        ? t("costAnalysis.profitable")
                        : t("costAnalysis.loss")}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div
            style={{
              background: "var(--bg-card)",
              border: "1px solid var(--border-default)",
              borderRadius: 8,
              padding: "var(--space-5, 20px)",
            }}
          >
            <div style={sectionTitleStyle}>
              <BarChart3 size={16} color="var(--color-primary)" />{" "}
              {t("costAnalysis.monthlyRevenueCostTrend")}
            </div>
            <ChartContainer
              height={280}
              state={
                BREAK_EVEN_DATA.monthlyTrend.length === 0 ? "empty" : "ready"
              }
              emptyDescription={t("costAnalysis.noBreakEvenTrend")}
            >
              <ChartBar
                data={BREAK_EVEN_DATA.monthlyTrend.map((m) => ({
                  month: m.month.slice(5),
                  CT收入: m.ctRevenue / 10000,
                  CT成本: m.ctCost / 10000,
                  MR收入: m.mrRevenue / 10000,
                  MR成本: m.mrCost / 10000,
                }))}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="var(--border-default)"
                />
                <XAxis
                  dataKey="month"
                  tick={{ fontSize: 12, fill: "var(--text-secondary)" }}
                />
                <YAxis
                  tick={{ fontSize: 12, fill: "var(--text-secondary)" }}
                  tickFormatter={(v: number) => `${v}万`}
                />
                <Tooltip
                  contentStyle={{
                    background: "var(--bg-card)",
                    border: "1px solid var(--border-default)",
                    borderRadius: 6,
                  }}
                  formatter={(v: number) => [
                    `¥${(v * 10000).toLocaleString()}`,
                    "",
                  ]}
                />
                <Legend />
                <Bar
                  dataKey="CT收入"
                  fill="var(--color-success)"
                  radius={[4, 4, 0, 0]}
                />
                <Bar
                  dataKey="CT成本"
                  fill="var(--color-error)"
                  radius={[4, 4, 0, 0]}
                />
                <Bar
                  dataKey="MR收入"
                  fill="var(--color-modality-mr)"
                  radius={[4, 4, 0, 0]}
                />
                <Bar
                  dataKey="MR成本"
                  fill="var(--color-warning)"
                  radius={[4, 4, 0, 0]}
                />
              </ChartBar>
            </ChartContainer>
          </div>
        </div>
      )}

      {activeTab === "insurance" && (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "var(--space-6, 24px)",
          }}
        >
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(4, 1fr)",
              gap: "var(--space-4, 16px)",
            }}
          >
            <CostCard
              title={t("costAnalysis.medicalInsurancePayment")}
              value={`¥${INSURANCE_ALLOCATION.currentMonth
                .filter((i) => i.type === "医保")
                .reduce((s, i) => s + i.value, 0)
                .toLocaleString()}`}
              subtitle={t("secondaryI.costAnalysis.subEmployeeResident")}
              icon={Landmark}
              color="var(--color-primary)"
            />
            <CostCard
              title={t("costAnalysis.commercialInsurancePayment")}
              value={`¥${INSURANCE_ALLOCATION.currentMonth
                .filter((i) => i.type === "商保")
                .reduce((s, i) => s + i.value, 0)
                .toLocaleString()}`}
              subtitle={t("secondaryI.costAnalysis.subCommercialInsurance")}
              icon={ShieldBan}
              color="var(--color-success)"
            />
            <CostCard
              title={t("costAnalysis.selfPayPayment")}
              value={`¥${INSURANCE_ALLOCATION.currentMonth
                .filter((i) => i.type === "自费")
                .reduce((s, i) => s + i.value, 0)
                .toLocaleString()}`}
              subtitle={t("secondaryI.costAnalysis.subSelfPay")}
              icon={Wallet}
              color="var(--color-warning)"
            />
            <CostCard
              title={t("costAnalysis.medicalInsuranceRatio")}
              value={formatPercent(
                (INSURANCE_ALLOCATION.currentMonth
                  .filter((i) => i.type === "医保")
                  .reduce((s, i) => s + i.value, 0) /
                  INSURANCE_ALLOCATION.currentMonth.reduce(
                    (s, i) => s + i.value,
                    0,
                  )) *
                  100,
              )}
              subtitle={t("secondaryI.costAnalysis.subPayerShare")}
              icon={Percent}
              color="var(--color-success)"
            />
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: "var(--space-4, 16px)",
            }}
          >
            <div
              style={{
                background: "var(--bg-card)",
                border: "1px solid var(--border-default)",
                borderRadius: 8,
                padding: "var(--space-5, 20px)",
              }}
            >
              <div style={sectionTitleStyle}>
                <PieChartIcon size={16} color="var(--text-secondary)" />{" "}
                {t("costAnalysis.currentMonthPayerComposition")}
              </div>
              <SimplePieChart
                data={INSURANCE_ALLOCATION.currentMonth.map((i) => ({
                  label: i.name,
                  value: i.value / 10000,
                  color: i.color,
                }))}
                size={130}
              />
            </div>
            <div
              style={{
                background: "var(--bg-card)",
                border: "1px solid var(--border-default)",
                borderRadius: 8,
                padding: "var(--space-5, 20px)",
              }}
            >
              <div style={sectionTitleStyle}>
                <BarChart3 size={16} color="var(--color-primary)" />{" "}
                {t("costAnalysis.payerTrendWan")}
              </div>
              <ChartContainer
                height={220}
                state={
                  INSURANCE_ALLOCATION.monthlyTrend.length === 0
                    ? "empty"
                    : "ready"
                }
                emptyDescription={t("costAnalysis.noPayerTrend")}
              >
                <LineChart data={INSURANCE_ALLOCATION.monthlyTrend}>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="var(--border-default)"
                  />
                  <XAxis
                    dataKey="month"
                    tick={{ fontSize: 12, fill: "var(--text-secondary)" }}
                    tickFormatter={(v: string) => v.slice(5)}
                  />
                  <YAxis
                    tick={{ fontSize: 12, fill: "var(--text-secondary)" }}
                    tickFormatter={(v: number) => `${v}万`}
                  />
                  <Tooltip
                    contentStyle={{
                      background: "var(--bg-card)",
                      border: "1px solid var(--border-default)",
                      borderRadius: 6,
                    }}
                  />
                  <Legend />
                  <Line
                    type="monotone"
                    dataKey="medicalInsurance"
                    name={t("costAnalysis.medicalInsurance")}
                    stroke="var(--color-primary)"
                    strokeWidth={2}
                  />
                  <Line
                    type="monotone"
                    dataKey="commercial"
                    name={t("costAnalysis.commercialInsurance")}
                    stroke="var(--color-success)"
                    strokeWidth={2}
                  />
                  <Line
                    type="monotone"
                    dataKey="selfPay"
                    name={t("costAnalysis.selfPay")}
                    stroke="var(--color-warning)"
                    strokeWidth={2}
                  />
                </LineChart>
              </ChartContainer>
            </div>
          </div>
        </div>
      )}

      {activeTab === "budget" && (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "var(--space-6, 24px)",
          }}
        >
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(4, 1fr)",
              gap: "var(--space-4, 16px)",
            }}
          >
            <CostCard
              title={t("costAnalysis.annualBudget")}
              value={`¥${BUDGET_DATA.ytd.budget.toLocaleString()}`}
              subtitle={t("secondaryI.costAnalysis.subYtdBudget")}
              icon={ClipboardList}
              color="var(--color-primary)"
            />
            <CostCard
              title={t("costAnalysis.actualExpenditure")}
              value={`¥${BUDGET_DATA.ytd.actual.toLocaleString()}`}
              subtitle={t("secondaryI.costAnalysis.subYtdActual")}
              icon={DollarSign}
              color={
                BUDGET_DATA.ytd.variance > 0
                  ? "var(--color-error)"
                  : "var(--color-success)"
              }
            />
            <CostCard
              title={t("costAnalysis.surplusOrDeficit")}
              value={`¥${Math.abs(BUDGET_DATA.ytd.variance).toLocaleString()}`}
              subtitle={
                BUDGET_DATA.ytd.variance > 0
                  ? t("secondaryI.costAnalysis.subOverspend")
                  : t("secondaryI.costAnalysis.subSurplus")
              }
              icon={TrendingUp}
              color={
                BUDGET_DATA.ytd.variance > 0
                  ? "var(--color-error)"
                  : "var(--color-success)"
              }
            />
            <CostCard
              title={t("costAnalysis.deviationRate")}
              value={formatPercent(BUDGET_DATA.ytd.varianceRate)}
              subtitle={t("secondaryI.costAnalysis.subVariancePct")}
              icon={Percent}
              color={
                BUDGET_DATA.ytd.varianceRate > 5
                  ? "var(--color-error)"
                  : BUDGET_DATA.ytd.varianceRate > 2
                    ? "var(--color-warning)"
                    : "var(--color-success)"
              }
            />
          </div>

          <div
            style={{
              background: "var(--bg-card)",
              border: "1px solid var(--border-default)",
              borderRadius: 8,
              padding: "var(--space-5, 20px)",
            }}
          >
            <div style={sectionTitleStyle}>
              <BarChart3 size={16} color="var(--color-primary)" />{" "}
              {t("costAnalysis.monthlyBudgetVsActual")}
            </div>
            <ChartContainer
              height={260}
              state={BUDGET_DATA.monthly.length === 0 ? "empty" : "ready"}
              emptyDescription={t("costAnalysis.noBudgetData")}
            >
              <ChartBar
                data={BUDGET_DATA.monthly.map((m) => ({
                  month: m.month.slice(5),
                  预算: m.budget / 10000,
                  实际: m.actual / 10000,
                }))}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="var(--border-default)"
                />
                <XAxis
                  dataKey="month"
                  tick={{ fontSize: 12, fill: "var(--text-secondary)" }}
                />
                <YAxis
                  tick={{ fontSize: 12, fill: "var(--text-secondary)" }}
                  tickFormatter={(v: number) => `${v}万`}
                />
                <Tooltip
                  contentStyle={{
                    background: "var(--bg-card)",
                    border: "1px solid var(--border-default)",
                    borderRadius: 6,
                  }}
                  formatter={(v: number) => [
                    `¥${(v * 10000).toLocaleString()}`,
                    "",
                  ]}
                />
                <Legend />
                <Bar
                  dataKey="预算"
                  fill="var(--color-primary)"
                  radius={[4, 4, 0, 0]}
                />
                <Bar
                  dataKey="实际"
                  fill="var(--color-warning)"
                  radius={[4, 4, 0, 0]}
                />
              </ChartBar>
            </ChartContainer>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: "var(--space-4, 16px)",
            }}
          >
            <div
              style={{
                background: "var(--bg-card)",
                border: "1px solid var(--border-default)",
                borderRadius: 8,
                padding: "var(--space-5, 20px)",
              }}
            >
              <div style={sectionTitleStyle}>
                <List size={16} color="var(--text-secondary)" />{" "}
                {t("costAnalysis.categoryBudgetExecution")}
              </div>
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "var(--space-2, 8px)",
                }}
              >
                {BUDGET_DATA.categories.map((c) => {
                  const rate = ((c.actual - c.budget) / c.budget) * 100;
                  const isOver = rate > 10;
                  return (
                    <div
                      key={c.name}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "var(--space-2, 8px)",
                        padding: "6px 0",
                        borderBottom: "1px solid var(--bg-secondary,#f8fafc)",
                      }}
                    >
                      <span
                        style={{
                          fontSize: 12,
                          color: "var(--text-primary)",
                          width: 100,
                        }}
                      >
                        {c.name}
                      </span>
                      <div
                        style={{
                          flex: 1,
                          height: 8,
                          background: "var(--bg-secondary,#f8fafc)",
                          borderRadius: 4,
                          overflow: "hidden",
                        }}
                      >
                        <div
                          style={{
                            width: `${(c.actual / c.budget) * 100}%`,
                            height: "100%",
                            background: isOver
                              ? "var(--color-error)"
                              : "var(--color-success)",
                            borderRadius: 4,
                          }}
                        />
                      </div>
                      <span
                        style={{
                          fontSize: 12,
                          width: 40,
                          textAlign: "right",
                          color: isOver
                            ? "var(--color-error)"
                            : "var(--color-success)",
                        }}
                      >
                        {rate > 0 ? "+" : ""}
                        {rate.toFixed(1)}%
                      </span>
                      <span
                        style={{
                          fontSize: 12,
                          color: "var(--text-secondary)",
                          width: 70,
                          textAlign: "right",
                        }}
                      >
                        ¥{c.actual.toLocaleString()}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
            <div
              style={{
                background: "var(--bg-card)",
                border: "1px solid var(--border-default)",
                borderRadius: 8,
                padding: "var(--space-5, 20px)",
              }}
            >
              <div style={sectionTitleStyle}>
                <AlertTriangle size={16} color="var(--color-error)" />{" "}
                {t("costAnalysis.budgetOverrunWarning")}
              </div>
              {BUDGET_DATA.monthly.filter((m) => m.varianceRate > 5).length ===
              0 ? (
                <div style={{ color: "var(--color-success)", fontSize: 12 }}>
                  {t("costAnalysis.allMonthsGood")}
                </div>
              ) : (
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: "var(--space-2, 8px)",
                  }}
                >
                  {BUDGET_DATA.monthly
                    .filter((m) => m.varianceRate > 5)
                    .map((m) => (
                      <div
                        key={m.month}
                        style={{
                          padding: "var(--space-2, 8px)",
                          background:
                            "color-mix(in srgb, var(--color-error) 13%, transparent)",
                          borderRadius: 6,
                          fontSize: 12,
                        }}
                      >
                        <span style={{ color: "var(--text-primary)" }}>
                          {m.month}:{" "}
                        </span>
                        <span
                          style={{
                            color: "var(--color-error)",
                            fontWeight: 600,
                          }}
                        >
                          {t("costAnalysis.overBudget")}
                          {m.varianceRate.toFixed(1)}%
                        </span>
                        <span
                          style={{
                            color: "var(--text-secondary)",
                            marginLeft: "var(--space-2, 8px)",
                          }}
                        >
                          (+¥{m.variance.toLocaleString()})
                        </span>
                      </div>
                    ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {activeTab === "pl" && (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "var(--space-6, 24px)",
          }}
        >
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(4, 1fr)",
              gap: "var(--space-4, 16px)",
            }}
          >
            <CostCard
              title={t("costAnalysis.monthlyRevenueLabel")}
              value={`¥${PL_DATA.currentMonth.revenue.toLocaleString()}`}
              subtitle={t("secondaryI.costAnalysis.subTotalRevenue")}
              icon={TrendingUp}
              color="var(--color-success)"
            />
            <CostCard
              title={t("costAnalysis.monthlyCostLabel")}
              value={`¥${PL_DATA.currentMonth.cost.toLocaleString()}`}
              subtitle={t("secondaryI.costAnalysis.subTotalCost")}
              icon={DollarSign}
              color="var(--color-error)"
            />
            <CostCard
              title={t("costAnalysis.grossProfit")}
              value={`¥${PL_DATA.currentMonth.grossProfit.toLocaleString()}`}
              subtitle={t("secondaryI.costAnalysis.subGrossMargin", {
                pct: (
                  (PL_DATA.currentMonth.grossProfit /
                    PL_DATA.currentMonth.revenue) *
                  100
                ).toFixed(1),
              })}
              icon={Wallet}
              color="var(--color-warning)"
            />
            <CostCard
              title={t("costAnalysis.netProfit")}
              value={`¥${PL_DATA.currentMonth.netIncome.toLocaleString()}`}
              subtitle={t("secondaryI.costAnalysis.subNetMargin", {
                pct: PL_DATA.currentMonth.profitRate,
              })}
              icon={Award}
              color="var(--color-success)"
            />
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: "var(--space-4, 16px)",
            }}
          >
            <div
              style={{
                background: "var(--bg-card)",
                border: "1px solid var(--border-default)",
                borderRadius: 8,
                padding: "var(--space-5, 20px)",
              }}
            >
              <div style={sectionTitleStyle}>
                <List size={16} color="var(--text-secondary)" />{" "}
                {t("costAnalysis.monthlyPLDetail")}
              </div>
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "var(--space-1, 4px)",
                }}
              >
                {PL_DATA.breakdown.map((item, idx) => (
                  <div
                    key={idx}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      padding: "8px 0",
                      borderBottom:
                        idx < PL_DATA.breakdown.length - 1
                          ? "1px solid var(--bg-secondary,#f8fafc)"
                          : "none",
                      fontSize: 12,
                    }}
                  >
                    <span style={{ color: "var(--text-primary)" }}>
                      {item.item}
                    </span>
                    <span
                      style={{
                        color:
                          item.amount >= 0
                            ? "var(--color-success)"
                            : "var(--color-error)",
                        fontWeight: 600,
                      }}
                    >
                      {item.amount >= 0 ? "+" : ""}¥
                      {item.amount.toLocaleString()}
                    </span>
                  </div>
                ))}
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    padding: "10px 0",
                    fontSize: 14,
                    fontWeight: 700,
                    borderTop: "2px solid var(--border-default)",
                    marginTop: "var(--space-1, 4px)",
                  }}
                >
                  <span style={{ color: "var(--text-primary)" }}>
                    {t("costAnalysis.netProfit")}
                  </span>
                  <span
                    style={{
                      color:
                        PL_DATA.currentMonth.netIncome >= 0
                          ? "var(--color-success)"
                          : "var(--color-error)",
                    }}
                  >
                    ¥{PL_DATA.currentMonth.netIncome.toLocaleString()}
                  </span>
                </div>
              </div>
            </div>
            <div
              style={{
                background: "var(--bg-card)",
                border: "1px solid var(--border-default)",
                borderRadius: 8,
                padding: "var(--space-5, 20px)",
              }}
            >
              <div style={sectionTitleStyle}>
                <BarChart3 size={16} color="var(--color-primary)" />{" "}
                {t("costAnalysis.monthlyPLTrend")}
              </div>
              <ChartContainer
                height={280}
                state={PL_DATA.monthly.length === 0 ? "empty" : "ready"}
                emptyDescription={t("costAnalysis.noPlTrend")}
              >
                <ChartBar
                  data={PL_DATA.monthly.map((m) => ({
                    month: m.month.slice(5),
                    收入: m.revenue / 10000,
                    成本: m.cost / 10000,
                    毛利: m.grossProfit / 10000,
                    净利: m.netIncome / 10000,
                  }))}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="var(--border-default)"
                  />
                  <XAxis
                    dataKey="month"
                    tick={{ fontSize: 12, fill: "var(--text-secondary)" }}
                  />
                  <YAxis
                    tick={{ fontSize: 12, fill: "var(--text-secondary)" }}
                    tickFormatter={(v: number) => `${v}万`}
                  />
                  <Tooltip
                    contentStyle={{
                      background: "var(--bg-card)",
                      border: "1px solid var(--border-default)",
                      borderRadius: 6,
                    }}
                    formatter={(v: number) => [
                      `¥${(v * 10000).toLocaleString()}`,
                      "",
                    ]}
                  />
                  <Legend />
                  <Bar
                    dataKey="收入"
                    fill="var(--color-success)"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="成本"
                    fill="var(--color-error)"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="毛利"
                    fill="var(--color-warning)"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="净利"
                    fill="var(--color-primary)"
                    radius={[4, 4, 0, 0]}
                  />
                </ChartBar>
              </ChartContainer>
            </div>
          </div>
        </div>
      )}

      {activeTab === "claims" && (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "var(--space-6, 24px)",
          }}
        >
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(4, 1fr)",
              gap: "var(--space-4, 16px)",
            }}
          >
            <CostCard
              title={t("costAnalysis.claimTotal")}
              value={CLAIMS_DATA.claims.length.toString()}
              subtitle={t("secondaryI.costAnalysis.subThisMonth")}
              icon={FileText}
              color="var(--color-primary)"
            />
            <CostCard
              title={t("costAnalysis.approved")}
              value={CLAIMS_DATA.claims
                .filter((c) => c.status === "已通过")
                .length.toString()}
              subtitle={t("secondaryI.costAnalysis.subClaimApproved")}
              icon={CheckCircle}
              color="var(--color-success)"
            />
            <CostCard
              title={t("costAnalysis.rejected")}
              value={CLAIMS_DATA.claims
                .filter((c) => c.status === "已拒绝")
                .length.toString()}
              subtitle={t("secondaryI.costAnalysis.subNeedsAction")}
              icon={XCircle}
              color="var(--color-error)"
            />
            <CostCard
              title={t("costAnalysis.appealing")}
              value={CLAIMS_DATA.claims
                .filter((c) => c.status === "申诉中")
                .length.toString()}
              subtitle={t("secondaryI.costAnalysis.subToFollowUp")}
              icon={MessageSquare}
              color="var(--color-warning)"
            />
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: "var(--space-4, 16px)",
            }}
          >
            <div
              style={{
                background: "var(--bg-card)",
                border: "1px solid var(--border-default)",
                borderRadius: 8,
                overflow: "hidden",
              }}
            >
              <div
                style={{
                  padding: "12px 16px",
                  borderBottom: "1px solid var(--border-default)",
                  fontSize: 14,
                  fontWeight: 600,
                  color: "var(--text-primary)",
                }}
              >
                {t("costAnalysis.claimList")}
              </div>
              <div style={{ padding: "12px 16px 0" }}>
                <FilterBar
                  searchPlaceholder={t(
                    "secondaryI.costAnalysis.claimSearchPlaceholder",
                  )}
                  searchValue={claimKeyword}
                  onSearchChange={setClaimKeyword}
                  filters={[
                    {
                      key: "status",
                      label: t("secondaryI.costAnalysis.filterStatus"),
                      options: claimStatusOptions,
                    },
                  ]}
                  filterValues={claimFilterValues}
                  onFilterChange={(k, v) =>
                    setClaimFilterValues((prev) => ({ ...prev, [k]: v }))
                  }
                  onReset={() => {
                    setClaimKeyword("");
                    setClaimFilterValues({});
                  }}
                  summary={t("secondaryI.costAnalysis.filterSummary", {
                    shown: filteredClaims.length,
                    total: CLAIMS_DATA.claims.length,
                  })}
                />
              </div>
              <DataTable
                dataSource={filteredClaims}
                rowKey={(c) => c.id}
                pagination={false}
                columns={[
                  {
                    title: t("costAnalysis.claimNo"),
                    key: "id",
                    render: (_v, c) => (
                      <span
                        style={{ fontSize: 12, color: "var(--color-primary)" }}
                      >
                        {c.id}
                      </span>
                    ),
                  },
                  {
                    title: t("costAnalysis.patient"),
                    key: "patientName",
                    render: (_v, c) => (
                      <span
                        style={{ fontSize: 12, color: "var(--text-primary)" }}
                      >
                        {c.patientName}
                      </span>
                    ),
                  },
                  {
                    title: t("costAnalysis.type"),
                    key: "type",
                    render: (_v, c) => (
                      <span
                        style={{ fontSize: 12, color: "var(--text-secondary)" }}
                      >
                        {c.type}
                      </span>
                    ),
                  },
                  {
                    title: t("costAnalysis.amount"),
                    key: "amount",
                    align: "right" as const,
                    render: (_v, c) => (
                      <span
                        style={{ fontSize: 12, color: "var(--text-primary)" }}
                      >
                        ¥{c.amount.toLocaleString()}
                      </span>
                    ),
                  },
                  {
                    title: t("costAnalysis.status"),
                    key: "status",
                    render: (_v, c) => (
                      <StatusTag
                        status={
                          c.status === "已通过"
                            ? "success"
                            : c.status === "已拒绝"
                              ? "critical"
                              : c.status === "申诉中"
                                ? "warning"
                                : "info"
                        }
                      >
                        {c.status}
                      </StatusTag>
                    ),
                  },
                ]}
              />
              <div
                style={{
                  padding: "12px 16px",
                  borderTop: "1px solid var(--border-default)",
                  display: "flex",
                  gap: "var(--space-2, 8px)",
                }}
              >
                <button
                  onClick={handleExportClaims837}
                  style={{
                    padding: "6px 14px",
                    background: "var(--color-primary)",
                    color: "var(--text-inverse)",
                    border: "none",
                    borderRadius: 4,
                    fontSize: 12,
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    gap: "var(--space-1, 4px)",
                  }}
                >
                  <Download size={14} /> {t("costAnalysis.generate837")}
                </button>
                <button
                  onClick={() => void loadFinance()}
                  style={{
                    padding: "6px 14px",
                    background: "var(--bg-secondary,#f8fafc)",
                    color: "var(--text-secondary)",
                    border: "1px solid var(--border-default)",
                    borderRadius: 4,
                    fontSize: 12,
                    cursor: "pointer",
                  }}
                >
                  <RefreshCw
                    size={14}
                    style={{ marginRight: "var(--space-1, 4px)" }}
                  />
                  {t("costAnalysis.refresh")}
                </button>
              </div>
            </div>
            <div
              style={{
                background: "var(--bg-card)",
                border: "1px solid var(--border-default)",
                borderRadius: 8,
                padding: "var(--space-5, 20px)",
              }}
            >
              <div style={sectionTitleStyle}>
                <Ban size={16} color="var(--color-error)" />{" "}
                {t("costAnalysis.claimDenialReasonAnalysis")}
              </div>
              <SimpleHorizontalBarChart
                data={CLAIMS_DATA.denialReasons.map((r) => ({
                  label: r.reason,
                  value: r.count,
                  color: "var(--color-error)",
                }))}
                height={180}
              />
              <div
                style={{
                  marginTop: "var(--space-4, 16px)",
                  padding: "var(--space-3, 12px)",
                  background: "var(--bg-secondary,#f8fafc)",
                  borderRadius: 6,
                }}
              >
                <div
                  style={{
                    fontSize: 12,
                    color: "var(--text-secondary)",
                    marginBottom: "var(--space-2, 8px)",
                  }}
                >
                  {t("costAnalysis.appealProcess")}
                </div>
                <div
                  style={{
                    display: "flex",
                    gap: "var(--space-2, 8px)",
                    fontSize: 12,
                    color: "var(--text-primary)",
                  }}
                >
                  <span
                    style={{
                      padding: "4px 8px",
                      background:
                        "color-mix(in srgb, var(--color-primary) 13%, transparent)",
                      borderRadius: 4,
                      color: "var(--color-primary)",
                    }}
                  >
                    {t("costAnalysis.appealStep1")}
                  </span>
                  <ArrowRight
                    size={14}
                    style={{
                      color: "var(--text-secondary)",
                      alignSelf: "center",
                    }}
                  />
                  <span
                    style={{
                      padding: "4px 8px",
                      background:
                        "color-mix(in srgb, var(--color-warning) 13%, transparent)",
                      borderRadius: 4,
                      color: "var(--color-warning)",
                    }}
                  >
                    {t("costAnalysis.appealStep2")}
                  </span>
                  <ArrowRight
                    size={14}
                    style={{
                      color: "var(--text-secondary)",
                      alignSelf: "center",
                    }}
                  />
                  <span
                    style={{
                      padding: "4px 8px",
                      background:
                        "color-mix(in srgb, var(--color-success) 13%, transparent)",
                      borderRadius: 4,
                      color: "var(--color-success)",
                    }}
                  >
                    {t("costAnalysis.appealStep3")}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
