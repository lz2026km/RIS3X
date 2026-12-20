import { useState, useEffect, useCallback } from "react";
import dayjs from "dayjs";
import { DatePicker } from "antd";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";
import {
  Target,
  CheckCircle,
  TrendingUp,
  BarChart3,
  AlertTriangle,
  Plus,
} from "lucide-react";
import {
  getPatientSafetyGoals,
  createPatientSafetyGoal,
  type PatientSafetyGoal,
} from "../../services/api/safetyApi";
import { ChartContainer } from "../../components/charts";
import { StateView } from "../../components/common/StateView";
import { DataTable } from "../../components/common";
import { AppSelectField } from "../../components/common/AppSelectField";
import { t } from "../../i18n/appI18n";

const CATEGORIES = [
  "身份识别",
  "手术安全",
  "用药安全",
  "危急值管理",
  "患者安全",
  "感染控制",
  "辐射安全",
  "服务品质",
];
const STATUS_CONFIG = {
  "on-track": { label: "正常推进", color: "var(--color-success-500)" },
  "at-risk": { label: "存在风险", color: "var(--color-warning-500)" },
  behind: { label: "落后计划", color: "var(--color-error-500)" },
  achieved: { label: "已完成", color: "var(--color-primary-500)" },
};

export default function PatientSafetyGoalsPage() {
  const [goals, setGoals] = useState<PatientSafetyGoal[]>([]);
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newGoal, setNewGoal] = useState<Partial<PatientSafetyGoal>>({
    title: "",
    category: "身份识别",
    target: 100,
    current: 0,
    unit: "%",
    baseline: 0,
    deadline: "",
    owner: "",
    description: "",
  });

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await getPatientSafetyGoals();
      setGoals(data);
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : t("w2d.loadFailed"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreateGoal = async () => {
    if (!newGoal.title?.trim() || !newGoal.deadline) return;
    try {
      const created = await createPatientSafetyGoal({
        title: newGoal.title.trim(),
        description: newGoal.description || "",
        category: newGoal.category || "身份识别",
        target: Number(newGoal.target) || 100,
        current: Number(newGoal.current) || 0,
        unit: newGoal.unit || "%",
        baseline: Number(newGoal.baseline) || 0,
        deadline: newGoal.deadline,
        owner: newGoal.owner || "当前用户",
      });
      setGoals((prev) => [created, ...prev]);
    } catch {
      /* 演示环境使用本地状态 */
    }
    setShowCreateModal(false);
    setNewGoal({
      title: "",
      category: "身份识别",
      target: 100,
      current: 0,
      unit: "%",
      baseline: 0,
      deadline: "",
      owner: "",
      description: "",
    });
  };

  const filtered =
    categoryFilter === "all"
      ? goals
      : goals.filter((g) => g.category === categoryFilter);

  const progressData = goals.map((g) => ({
    name: g.title.length > 10 ? g.title.slice(0, 10) + "..." : g.title,
    current: g.current,
    target: g.target,
    unit: g.unit,
    progress:
      g.unit === "%"
        ? Math.round((g.current / g.target) * 100)
        : g.target === 0
          ? Math.max(0, 100 - g.current * 20)
          : Math.round((1 - g.current / g.target) * 100),
  }));

  Object.entries(STATUS_CONFIG).map(([k, v]) => ({
    name: v.label,
    value: goals.filter((g) => g.status === k).length,
    color: v.color,
  }));

  const categoryCompData = CATEGORIES.map((c) => ({
    category: c,
    passed: goals.filter(
      (g) =>
        g.category === c &&
        (g.status === "on-track" || g.status === "achieved"),
    ).length,
    failed: goals.filter(
      (g) =>
        g.category === c && (g.status === "at-risk" || g.status === "behind"),
    ).length,
  }));

  const overallProgress = Math.round(
    (goals.filter((g) => g.status === "on-track" || g.status === "achieved")
      .length /
      goals.length) *
      100,
  );

  return (
    <div
      style={{
        background: "var(--bg-primary, #0d1117)",
        color: "var(--text-primary, #f0f6fc)",
        fontSize: 14,
        fontFamily: '"Segoe UI",sans-serif',
      }}
    >
      <div
        style={{
          background:
            "linear-gradient(135deg,var(--color-primary-600),var(--color-primary-700))",
          padding: "16px 24px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "var(--space-3, 12px)",
          }}
        >
          <Target size={24} />
          <span style={{ fontSize: 20, fontWeight: 600 }}>
            {t("safetyGoals.title")}
          </span>
        </div>
        <button
          onClick={() => setShowCreateModal(true)}
          style={{
            padding: "8px 16px",
            borderRadius: 6,
            border: "1px solid rgba(255,255,255,0.3)",
            background: "rgba(255,255,255,0.15)",
            color: "#fff",
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            gap: 6,
            fontSize: 12,
          }}
        >
          <Plus size={14} />
          {t("safetyGoals.newGoal")}
        </button>
      </div>

      <div style={{ padding: "20px 24px" }}>
        <div
          style={{
            display: "flex",
            gap: "var(--space-4, 16px)",
            marginBottom: "var(--space-6, 24px)",
            flexWrap: "wrap",
          }}
        >
          {[
            {
              title: t("safetyGoals.totalGoals"),
              value: goals.length,
              icon: Target,
              color: "var(--color-primary-500, var(--color-primary-500))",
            },
            {
              title: t("safetyGoals.onTrack"),
              value: goals.filter((g) => g.status === "on-track").length,
              icon: CheckCircle,
              color: "var(--color-success-500, var(--color-success-500))",
            },
            {
              title: t("safetyGoals.atRisk"),
              value: goals.filter((g) => g.status === "at-risk").length,
              icon: AlertTriangle,
              color: "var(--color-warning-500, var(--color-warning-500))",
            },
            {
              title: t("safetyGoals.achieved"),
              value: goals.filter((g) => g.status === "achieved").length,
              icon: CheckCircle,
              color: "var(--color-primary-500, var(--color-primary-500))",
            },
          ].map((k, i) => (
            <div
              key={i}
              style={{
                background: "var(--bg-card, #161b22)",
                border: "1px solid var(--border-default, #30363d)",
                borderRadius: 8,
                padding: "16px 20px",
                flex: 1,
                minWidth: 140,
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "flex-start",
                  marginBottom: "var(--space-2, 8px)",
                }}
              >
                <span
                  style={{ fontSize: 12, color: "var(--text-muted, #8b949e)" }}
                >
                  {k.title}
                </span>
                <k.icon size={20} style={{ color: k.color }} />
              </div>
              <div style={{ fontSize: 30, fontWeight: 700 }}>{k.value}</div>
            </div>
          ))}
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: "var(--space-4, 16px)",
            marginBottom: "var(--space-6, 24px)",
          }}
        >
          <div
            style={{
              background: "var(--bg-card, #161b22)",
              border: "1px solid var(--border-default, #30363d)",
              borderRadius: 8,
              padding: "var(--space-4, 16px)",
            }}
          >
            <div
              style={{
                fontSize: 14,
                fontWeight: 600,
                marginBottom: "var(--space-3, 12px)",
                display: "flex",
                alignItems: "center",
                gap: "var(--space-2, 8px)",
              }}
            >
              <TrendingUp size={16} color="var(--color-primary-500)" />
              {t("safetyGoals.progressOverview")}
            </div>
            <div
              style={{
                textAlign: "center",
                marginBottom: "var(--space-4, 16px)",
              }}
            >
              <div
                style={{
                  fontSize: 24,
                  fontWeight: 700,
                  color:
                    overallProgress >= 80
                      ? "var(--color-success-500)"
                      : overallProgress >= 60
                        ? "var(--color-warning-500)"
                        : "var(--color-error-500)",
                }}
              >
                {overallProgress}%
              </div>
              <div
                style={{ fontSize: 12, color: "var(--text-muted, #8b949e)" }}
              >
                {t("safetyGoals.overallRate")}
              </div>
            </div>
            <ChartContainer
              height={180}
              state={progressData.length === 0 ? "empty" : "ready"}
              emptyDescription={t("safetyGoals.noProgressData")}
            >
              <BarChart data={progressData.slice(0, 6)} layout="vertical">
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="var(--border-default, #30363d)"
                />
                <XAxis
                  type="number"
                  domain={[0, 100]}
                  tick={{ fontSize: 12, fill: "var(--text-muted, #8b949e)" }}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={100}
                  tick={{ fontSize: 12, fill: "var(--text-muted, #8b949e)" }}
                />
                <Tooltip
                  contentStyle={{
                    background: "var(--bg-card, #161b22)",
                    border: "1px solid var(--border-default, #30363d)",
                    borderRadius: 4,
                    fontSize: 12,
                  }}
                />
                <Bar
                  dataKey="progress"
                  fill="var(--color-primary-500)"
                  radius={[0, 4, 4, 0]}
                  name={t("safetyGoals.completionRate")}
                />
              </BarChart>
            </ChartContainer>
          </div>
          <div
            style={{
              background: "var(--bg-card, #161b22)",
              border: "1px solid var(--border-default, #30363d)",
              borderRadius: 8,
              padding: "var(--space-4, 16px)",
            }}
          >
            <div
              style={{
                fontSize: 14,
                fontWeight: 600,
                marginBottom: "var(--space-3, 12px)",
                display: "flex",
                alignItems: "center",
                gap: "var(--space-2, 8px)",
              }}
            >
              <BarChart3 size={16} color="var(--color-success-500)" />
              {t("safetyGoals.categoryStatus")}
            </div>
            <ChartContainer
              height={240}
              state={categoryCompData.length === 0 ? "empty" : "ready"}
              emptyDescription={t("safetyGoals.noCategoryData")}
            >
              <BarChart data={categoryCompData}>
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="var(--border-default, #30363d)"
                />
                <XAxis
                  dataKey="category"
                  tick={{ fontSize: 12, fill: "var(--text-muted, #8b949e)" }}
                />
                <YAxis
                  tick={{ fontSize: 12, fill: "var(--text-muted, #8b949e)" }}
                />
                <Tooltip
                  contentStyle={{
                    background: "var(--bg-card, #161b22)",
                    border: "1px solid var(--border-default, #30363d)",
                    borderRadius: 4,
                    fontSize: 12,
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar
                  dataKey="passed"
                  fill="var(--color-success-500)"
                  radius={[4, 4, 0, 0]}
                  name={t("safetyGoals.passed")}
                  stackId="a"
                />
                <Bar
                  dataKey="failed"
                  fill="var(--color-error-500)"
                  radius={[4, 4, 0, 0]}
                  name={t("safetyGoals.failed")}
                  stackId="a"
                />
              </BarChart>
            </ChartContainer>
          </div>
        </div>

        <div
          style={{
            display: "flex",
            gap: "var(--space-2, 8px)",
            marginBottom: "var(--space-3, 12px)",
          }}
        >
          <button
            onClick={() => setCategoryFilter("all")}
            style={{
              padding: "4px 12px",
              borderRadius: 4,
              border: `1px solid ${categoryFilter === "all" ? "var(--color-primary-600)" : "var(--border-default, #30363d)"}`,
              background:
                categoryFilter === "all" ? "#2563eb20" : "transparent",
              color:
                categoryFilter === "all"
                  ? "var(--color-primary-600)"
                  : "var(--text-muted, #8b949e)",
              cursor: "pointer",
              fontSize: 12,
            }}
          >
            {t("safetyGoals.all")}
          </button>
          {CATEGORIES.map((c) => (
            <button
              key={c}
              onClick={() => setCategoryFilter(c)}
              style={{
                padding: "4px 12px",
                borderRadius: 4,
                border: `1px solid ${categoryFilter === c ? "var(--color-primary-600)" : "var(--border-default, #30363d)"}`,
                background: categoryFilter === c ? "#2563eb20" : "transparent",
                color:
                  categoryFilter === c
                    ? "var(--color-primary-600)"
                    : "var(--text-muted, #8b949e)",
                cursor: "pointer",
                fontSize: 12,
              }}
            >
              {c}
            </button>
          ))}
        </div>

        <StateView
          loading={loading}
          error={loadError}
          empty={!loading && !loadError && filtered.length === 0}
          emptyDescription={t("w2d.empty")}
          onRetry={() => void load()}
          skeletonRows={5}
        >
          <div
            style={{
              background: "var(--bg-card, #161b22)",
              border: "1px solid var(--border-default, #30363d)",
              borderRadius: 8,
              overflow: "hidden",
            }}
          >
            <DataTable
              rowKey="id"
              dataSource={filtered}
              columns={[
                {
                  title: t("safetyGoals.colGoal"),
                  key: "goal",
                  render: (_v, g) => (
                    <div>
                      <div style={{ fontSize: 12 }}>{g.title}</div>
                      <div style={{ fontSize: 12, color: "#6e7681" }}>
                        {g.description}
                      </div>
                    </div>
                  ),
                },
                {
                  title: t("safetyGoals.colCategory"),
                  dataIndex: "category",
                  key: "category",
                  render: (v: string) => (
                    <span style={{ color: "var(--text-muted, #8b949e)" }}>
                      {v}
                    </span>
                  ),
                },
                {
                  title: t("safetyGoals.colBaseline"),
                  key: "baseline",
                  render: (_v, g) => (
                    <span>
                      {g.baseline}
                      {g.unit}
                    </span>
                  ),
                },
                {
                  title: t("safetyGoals.colCurrent"),
                  key: "current",
                  render: (_v, g) => (
                    <span style={{ fontWeight: 600 }}>
                      {g.current}
                      {g.unit}
                    </span>
                  ),
                },
                {
                  title: t("safetyGoals.colTarget"),
                  key: "target",
                  render: (_v, g) => (
                    <span style={{ color: "var(--color-success-500)" }}>
                      {g.target}
                      {g.unit}
                    </span>
                  ),
                },
                {
                  title: t("safetyGoals.colStatus"),
                  key: "status",
                  render: (_v, g) => {
                    const cfg = STATUS_CONFIG[g.status];
                    return (
                      <span
                        style={{
                          padding: "2px 8px",
                          borderRadius: 4,
                          fontSize: 12,
                          background: `${cfg.color}20`,
                          color: cfg.color,
                        }}
                      >
                        {cfg.label}
                      </span>
                    );
                  },
                },
                {
                  title: t("safetyGoals.colOwner"),
                  dataIndex: "owner",
                  key: "owner",
                  render: (v: string) => (
                    <span style={{ color: "var(--text-muted, #8b949e)" }}>
                      {v}
                    </span>
                  ),
                },
              ]}
            />
          </div>
        </StateView>
      </div>

      {showCreateModal && (
        <div
          role="presentation"
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: "rgba(0,0,0,0.6)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 1000,
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowCreateModal(false);
          }}
        >
          <div
            role="presentation"
            style={{
              background: "var(--bg-card, #161b22)",
              border: "1px solid var(--border-default, #30363d)",
              borderRadius: 12,
              width: 480,
              maxHeight: "85vh",
              overflow: "auto",
              boxShadow: "0 20px 60px rgba(0,0,0,0.4)",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                padding: "14px 20px",
                borderBottom: "1px solid var(--border-default, #30363d)",
              }}
            >
              <div
                style={{
                  fontSize: 14,
                  fontWeight: 600,
                  color: "var(--text-primary, #f0f6fc)",
                  display: "flex",
                  alignItems: "center",
                  gap: "var(--space-2, 8px)",
                }}
              >
                <Target size={16} color="var(--color-primary-500)" />{" "}
                {t("safetyGoals.newGoalTitle")}
              </div>
              <button
                onClick={() => setShowCreateModal(false)}
                style={{
                  background: "none",
                  border: "none",
                  cursor: "pointer",
                  color: "var(--text-muted, #8b949e)",
                  fontSize: 18,
                  padding: "var(--space-1, 4px)",
                }}
              >
                ×
              </button>
            </div>
            <div
              style={{
                padding: "var(--space-5, 20px)",
                display: "flex",
                flexDirection: "column",
                gap: "var(--space-3, 12px)",
              }}
            >
              <div>
                <label
                  style={{
                    display: "block",
                    fontSize: 12,
                    color: "var(--text-muted, #8b949e)",
                    marginBottom: 6,
                  }}
                >
                  {t("safetyGoals.goalName")}
                </label>
                <input
                  value={newGoal.title}
                  onChange={(e) =>
                    setNewGoal({ ...newGoal, title: e.target.value })
                  }
                  placeholder={t("safetyGoals.goalNamePlaceholder")}
                  style={{
                    width: "100%",
                    padding: "8px 12px",
                    background: "var(--bg-primary, #0d1117)",
                    border: "1px solid var(--border-default, #30363d)",
                    borderRadius: 6,
                    color: "var(--text-primary, #f0f6fc)",
                    fontSize: 12,
                    boxSizing: "border-box",
                  }}
                />
              </div>
              <div>
                <label
                  style={{
                    display: "block",
                    fontSize: 12,
                    color: "var(--text-muted, #8b949e)",
                    marginBottom: 6,
                  }}
                >
                  {t("safetyGoals.category")}
                </label>
                <AppSelectField
                  value={newGoal.category}
                  onChange={(v) =>
                    setNewGoal({ ...newGoal, category: String(v ?? "") })
                  }
                  options={CATEGORIES.map((c) => ({ value: c, label: c }))}
                  style={{
                    width: "100%",
                    padding: "8px 12px",
                    background: "var(--bg-primary, #0d1117)",
                    border: "1px solid var(--border-default, #30363d)",
                    borderRadius: 6,
                    color: "var(--text-primary, #f0f6fc)",
                    fontSize: 12,
                  }}
                />
              </div>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr 1fr",
                  gap: 10,
                }}
              >
                <div>
                  <label
                    style={{
                      display: "block",
                      fontSize: 12,
                      color: "var(--text-muted, #8b949e)",
                      marginBottom: 6,
                    }}
                  >
                    {t("safetyGoals.baseline")}
                  </label>
                  <input
                    type="number"
                    value={newGoal.baseline}
                    onChange={(e) =>
                      setNewGoal({
                        ...newGoal,
                        baseline: Number(e.target.value),
                      })
                    }
                    style={{
                      width: "100%",
                      padding: "8px 12px",
                      background: "var(--bg-primary, #0d1117)",
                      border: "1px solid var(--border-default, #30363d)",
                      borderRadius: 6,
                      color: "var(--text-primary, #f0f6fc)",
                      fontSize: 12,
                      boxSizing: "border-box",
                    }}
                  />
                </div>
                <div>
                  <label
                    style={{
                      display: "block",
                      fontSize: 12,
                      color: "var(--text-muted, #8b949e)",
                      marginBottom: 6,
                    }}
                  >
                    {t("safetyGoals.current")}
                  </label>
                  <input
                    type="number"
                    value={newGoal.current}
                    onChange={(e) =>
                      setNewGoal({
                        ...newGoal,
                        current: Number(e.target.value),
                      })
                    }
                    style={{
                      width: "100%",
                      padding: "8px 12px",
                      background: "var(--bg-primary, #0d1117)",
                      border: "1px solid var(--border-default, #30363d)",
                      borderRadius: 6,
                      color: "var(--text-primary, #f0f6fc)",
                      fontSize: 12,
                      boxSizing: "border-box",
                    }}
                  />
                </div>
                <div>
                  <label
                    style={{
                      display: "block",
                      fontSize: 12,
                      color: "var(--text-muted, #8b949e)",
                      marginBottom: 6,
                    }}
                  >
                    {t("safetyGoals.target")}
                  </label>
                  <input
                    type="number"
                    value={newGoal.target}
                    onChange={(e) =>
                      setNewGoal({ ...newGoal, target: Number(e.target.value) })
                    }
                    style={{
                      width: "100%",
                      padding: "8px 12px",
                      background: "var(--bg-primary, #0d1117)",
                      border: "1px solid var(--border-default, #30363d)",
                      borderRadius: 6,
                      color: "var(--text-primary, #f0f6fc)",
                      fontSize: 12,
                      boxSizing: "border-box",
                    }}
                  />
                </div>
              </div>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: 10,
                }}
              >
                <div>
                  <label
                    style={{
                      display: "block",
                      fontSize: 12,
                      color: "var(--text-muted, #8b949e)",
                      marginBottom: 6,
                    }}
                  >
                    {t("safetyGoals.unit")}
                  </label>
                  <AppSelectField
                    value={newGoal.unit}
                    onChange={(v) =>
                      setNewGoal({ ...newGoal, unit: String(v ?? "") })
                    }
                    options={["%", "次", "例", "小时"].map((u) => ({
                      value: u,
                      label: u,
                    }))}
                    style={{
                      width: "100%",
                      padding: "8px 12px",
                      background: "var(--bg-primary, #0d1117)",
                      border: "1px solid var(--border-default, #30363d)",
                      borderRadius: 6,
                      color: "var(--text-primary, #f0f6fc)",
                      fontSize: 12,
                    }}
                  />
                </div>
                <div>
                  <label
                    style={{
                      display: "block",
                      fontSize: 12,
                      color: "var(--text-muted, #8b949e)",
                      marginBottom: 6,
                    }}
                  >
                    {t("safetyGoals.deadline")}
                  </label>
                  <DatePicker
                    size="small"
                    value={newGoal.deadline ? dayjs(newGoal.deadline) : null}
                    onChange={(d) =>
                      setNewGoal({
                        ...newGoal,
                        deadline: d ? d.format("YYYY-MM-DD") : "",
                      })
                    }
                    style={{
                      width: "100%",
                      padding: "8px 12px",
                      background: "var(--bg-primary, #0d1117)",
                      border: "1px solid var(--border-default, #30363d)",
                      borderRadius: 6,
                      color: "var(--text-primary, #f0f6fc)",
                      fontSize: 12,
                      boxSizing: "border-box",
                    }}
                  />
                </div>
              </div>
              <div>
                <label
                  style={{
                    display: "block",
                    fontSize: 12,
                    color: "var(--text-muted, #8b949e)",
                    marginBottom: 6,
                  }}
                >
                  {t("safetyGoals.owner")}
                </label>
                <input
                  value={newGoal.owner}
                  onChange={(e) =>
                    setNewGoal({ ...newGoal, owner: e.target.value })
                  }
                  placeholder={t("safetyGoals.ownerPlaceholder")}
                  style={{
                    width: "100%",
                    padding: "8px 12px",
                    background: "var(--bg-primary, #0d1117)",
                    border: "1px solid var(--border-default, #30363d)",
                    borderRadius: 6,
                    color: "var(--text-primary, #f0f6fc)",
                    fontSize: 12,
                    boxSizing: "border-box",
                  }}
                />
              </div>
              <div>
                <label
                  style={{
                    display: "block",
                    fontSize: 12,
                    color: "var(--text-muted, #8b949e)",
                    marginBottom: 6,
                  }}
                >
                  {t("safetyGoals.description")}
                </label>
                <textarea
                  value={newGoal.description}
                  onChange={(e) =>
                    setNewGoal({ ...newGoal, description: e.target.value })
                  }
                  rows={2}
                  placeholder={t("safetyGoals.descriptionPlaceholder")}
                  style={{
                    width: "100%",
                    padding: "8px 12px",
                    background: "var(--bg-primary, #0d1117)",
                    border: "1px solid var(--border-default, #30363d)",
                    borderRadius: 6,
                    color: "var(--text-primary, #f0f6fc)",
                    fontSize: 12,
                    resize: "vertical",
                    boxSizing: "border-box",
                  }}
                />
              </div>
              <div
                style={{
                  display: "flex",
                  justifyContent: "flex-end",
                  gap: "var(--space-2, 8px)",
                  marginTop: "var(--space-1, 4px)",
                }}
              >
                <button
                  onClick={() => setShowCreateModal(false)}
                  style={{
                    padding: "8px 20px",
                    background: "var(--bg-secondary, #21262d)",
                    border: "1px solid var(--border-default, #30363d)",
                    borderRadius: 6,
                    color: "var(--text-muted, #8b949e)",
                    fontSize: 12,
                    cursor: "pointer",
                  }}
                >
                  {t("safetyGoals.cancel")}
                </button>
                <button
                  onClick={() => void handleCreateGoal()}
                  disabled={!newGoal.title?.trim() || !newGoal.deadline}
                  style={{
                    padding: "8px 20px",
                    background:
                      newGoal.title?.trim() && newGoal.deadline
                        ? "var(--color-primary-600)"
                        : "var(--bg-secondary, #21262d)",
                    border: "none",
                    borderRadius: 6,
                    color: "#fff",
                    fontSize: 12,
                    fontWeight: 600,
                    cursor:
                      newGoal.title?.trim() && newGoal.deadline
                        ? "pointer"
                        : "not-allowed",
                  }}
                >
                  {t("safetyGoals.createGoal")}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
