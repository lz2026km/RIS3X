// Ortho Specialty Page — 骨科影像分析 · 关节 · 脊柱 · 骨密度
// [v3.0.6.11-82] W3-C: 后端无骨科端点, 全页标注「演示数据」
import { useState, useMemo, useEffect } from "react";
import {
  Bone,
  Activity,
  AlertTriangle,
  Search,
  TrendingUp,
  Stethoscope,
  BarChart3,
  FileText,
  Scale,
  Plus,
} from "lucide-react";
import { t } from "../i18n/appI18n";
import { DataTable } from "../components/common";
import { AppSelectField } from "../components/common/AppSelectField";
import { Typography, message } from "antd";
import { LoadingBanner, ErrorBanner, AppEmpty } from "../components/feedback";
import {
  orthoSpecialtyApi,
  type OrthoStudy,
} from "../services/api/orthoSpecialtyApi";

const JOINT_LABELS: Record<string, string> = {
  shoulder: "ortho.jointShoulder",
  elbow: "ortho.jointElbow",
  wrist: "ortho.jointWrist",
  hip: "ortho.jointHip",
  knee: "ortho.jointKnee",
  ankle: "ortho.jointAnkle",
  cervical: "ortho.jointCervical",
  lumbar: "ortho.jointLumbar",
};
const KL_COLORS: Record<string, string> = {
  "0": "var(--color-success-600)",
  I: "var(--color-success-600)",
  II: "#ca8a04",
  III: "#ea580c",
  IV: "var(--color-error-600)",
};

const mockStudies = [
  {
    id: "OX001",
    name: "张伟",
    age: 65,
    gender: "M",
    joint: "knee",
    modality: "XR",
    klGrade: "III",
    oaScore: 7.5,
    fracture: false,
    date: "2026-07-15",
  },
  {
    id: "OX002",
    name: "李芳",
    age: 52,
    gender: "F",
    joint: "hip",
    modality: "XR",
    klGrade: "II",
    oaScore: 4.2,
    fracture: false,
    date: "2026-07-14",
  },
  {
    id: "OX003",
    name: "王明",
    age: 70,
    gender: "M",
    joint: "lumbar",
    modality: "MRI",
    klGrade: "IV",
    oaScore: 9.1,
    fracture: true,
    date: "2026-07-13",
  },
  {
    id: "OX004",
    name: "赵丽",
    age: 34,
    gender: "F",
    joint: "knee",
    modality: "MRI",
    klGrade: "0",
    oaScore: 0,
    fracture: false,
    date: "2026-07-12",
  },
  {
    id: "OX005",
    name: "陈浩",
    age: 58,
    gender: "M",
    joint: "shoulder",
    modality: "CT",
    klGrade: "I",
    oaScore: 2.0,
    fracture: true,
    date: "2026-07-11",
  },
];

const OrthoSpecialtyPage = () => {
  const [search, setSearch] = useState("");
  const [jointFilter, setJointFilter] = useState("");
  const [tab, setTab] = useState<"joints" | "spine" | "bmd" | "stats">(
    "joints",
  );
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newStudy, setNewStudy] = useState({
    name: "",
    joint: "knee" as keyof typeof JOINT_LABELS,
    modality: "XR",
    klGrade: "II",
  });
  const [studies, setStudies] = useState<OrthoStudy[]>(mockStudies);
  const [creating, setCreating] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  // [W10-B] 优先拉取后端 /ortho-specialty/studies, 接口不可用/返回空时保留内置演示数据
  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const res = await orthoSpecialtyApi.listStudies();
        if (
          !cancelled &&
          res.success &&
          Array.isArray(res.data) &&
          res.data.length > 0
        ) {
          setStudies(res.data);
          setLoadError(null);
        } else if (!cancelled) {
          setLoadError(t("w9.states.error"));
        }
      } catch {
        if (!cancelled) setLoadError(t("w9.states.error"));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [reloadTick]);
  const filtered = useMemo(() => {
    let list = [...studies];
    if (search)
      list = list.filter(
        (r) => r.name.includes(search) || r.id.includes(search),
      );
    if (jointFilter) list = list.filter((r) => r.joint === jointFilter);
    return list;
  }, [search, jointFilter, studies]);
  const fractureCount = studies.filter((r) => r.fracture).length;
  const severeOA = studies.filter((r) =>
    ["III", "IV"].includes(r.klGrade),
  ).length;

  const handleCreate = async () => {
    if (!newStudy.name.trim()) return;
    setCreating(true);
    try {
      const res = await orthoSpecialtyApi.createStudy({
        name: newStudy.name.trim(),
        joint: newStudy.joint,
        modality: newStudy.modality,
        klGrade: newStudy.klGrade,
      });
      if (!res.success || !res.data) {
        message.error(res.error?.message ?? t("stage8b.ortho.createFailed"));
        return;
      }
      message.success(
        t("stage8b.ortho.createSuccess", { name: res.data.name }),
      );
      setShowCreateModal(false);
      setNewStudy({ name: "", joint: "knee", modality: "XR", klGrade: "II" });
      setReloadTick((n) => n + 1);
    } catch (e) {
      message.error(
        e instanceof Error ? e.message : t("stage8b.ortho.createFailed"),
      );
    } finally {
      setCreating(false);
    }
  };

  return (
    <div style={{ padding: 0 }}>
      {loading && <LoadingBanner message={t("w9.states.loading")} />}
      {loadError && !loading && (
        <ErrorBanner
          message={loadError}
          onRetry={() => setReloadTick((n) => n + 1)}
          retryLabel={t("w9.states.retry")}
        />
      )}

      <div
        style={{
          marginBottom: "var(--space-6, 24px)",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <div>
          <Typography.Title
            level={4}
            style={{
              margin: 0,
              display: "flex",
              alignItems: "center",
              gap: "var(--space-2, 8px)",
            }}
          >
            <Bone size={24} color="#9333ea" /> {t("ortho.title")}{" "}
            <span
              style={{
                fontSize: 11,
                padding: "2px 8px",
                borderRadius: 10,
                background: "#8b5cf622",
                color: "#9333ea",
                border: "1px solid #e9d5ff",
              }}
            >
              {t("ortho.demoData")}
            </span>
          </Typography.Title>
          <p
            style={{
              fontSize: 12,
              color: "var(--text-secondary)",
              marginTop: "var(--space-1, 4px)",
            }}
          >
            {t("ortho.subtitle")}{" "}
            <span
              style={{
                fontSize: 12,
                padding: "2px 8px",
                borderRadius: 10,
                background: "var(--color-warning-bg)",
                color: "var(--color-warning-600)",
                fontWeight: 600,
              }}
            >
              {t("ortho.demoNoBackend")}
            </span>
          </p>
        </div>
        <button
          onClick={() => setShowCreateModal(true)}
          style={{
            padding: "8px 14px",
            borderRadius: 8,
            border: "none",
            background: "#9333ea",
            color: "#fff",
            cursor: "pointer",
            fontSize: 12,
            fontWeight: 500,
          }}
        >
          <Bone size={14} /> {t("ortho.newAnalysis")}
        </button>
      </div>

      {showCreateModal && (
        <div
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowCreateModal(false);
          }}
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: "rgba(15,23,42,0.6)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 1000,
          }}
        >
          <div
            role="presentation"
            onClick={(e) => e.stopPropagation()}
            style={{
              background: "var(--bg-card)",
              borderRadius: 12,
              padding: "var(--space-6, 24px)",
              width: 440,
              boxShadow: "0 20px 60px rgba(0,0,0,0.3)",
            }}
          >
            <div
              style={{
                fontSize: 16,
                fontWeight: 700,
                color: "var(--color-primary-800)",
                marginBottom: "var(--space-4, 16px)",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <span>{t("ortho.newAnalysisTitle")}</span>
              <button
                onClick={() => setShowCreateModal(false)}
                style={{
                  background: "none",
                  border: "none",
                  cursor: "pointer",
                  fontSize: 18,
                  color: "var(--text-secondary)",
                }}
              >
                ×
              </button>
            </div>
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "var(--space-3, 12px)",
              }}
            >
              <div>
                <label
                  style={{
                    fontSize: 12,
                    fontWeight: 600,
                    color: "var(--text-primary)",
                    display: "block",
                    marginBottom: 6,
                  }}
                >
                  {t("ortho.patientName")}
                </label>
                <input
                  value={newStudy.name}
                  onChange={(e) =>
                    setNewStudy({ ...newStudy, name: e.target.value })
                  }
                  placeholder={t("ortho.patientNamePlaceholder")}
                  style={{
                    width: "100%",
                    padding: "8px 12px",
                    border: "1px solid var(--border-color)",
                    borderRadius: 8,
                    fontSize: 12,
                    boxSizing: "border-box",
                  }}
                />
              </div>
              <div>
                <label
                  style={{
                    fontSize: 12,
                    fontWeight: 600,
                    color: "var(--text-primary)",
                    display: "block",
                    marginBottom: 6,
                  }}
                >
                  {t("ortho.joint")}
                </label>
                <AppSelectField
                  aria-label={t("ortho.joint")}
                  value={newStudy.joint}
                  onChange={(v) =>
                    setNewStudy({
                      ...newStudy,
                      joint: String(v ?? "") as keyof typeof JOINT_LABELS,
                    })
                  }
                  style={{
                    width: "100%",
                    padding: "8px 12px",
                    border: "1px solid var(--border-color)",
                    borderRadius: 8,
                    fontSize: 12,
                  }}
                  options={Object.entries(JOINT_LABELS).map(([k, v]) => ({
                    value: k,
                    label: t(v),
                  }))}
                />
              </div>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: "var(--space-3, 12px)",
                }}
              >
                <div>
                  <label
                    style={{
                      fontSize: 12,
                      fontWeight: 600,
                      color: "var(--text-primary)",
                      display: "block",
                      marginBottom: 6,
                    }}
                  >
                    {t("ortho.modality")}
                  </label>
                  <AppSelectField
                    aria-label={t("ortho.modality")}
                    value={newStudy.modality}
                    onChange={(v) =>
                      setNewStudy({ ...newStudy, modality: String(v ?? "") })
                    }
                    style={{
                      width: "100%",
                      padding: "8px 12px",
                      border: "1px solid var(--border-color)",
                      borderRadius: 8,
                      fontSize: 12,
                    }}
                    options={["XR", "MRI", "CT"].map((m) => ({
                      value: m,
                      label: m,
                    }))}
                  />
                </div>
                <div>
                  <label
                    style={{
                      fontSize: 12,
                      fontWeight: 600,
                      color: "var(--text-primary)",
                      display: "block",
                      marginBottom: 6,
                    }}
                  >
                    {t("ortho.klGrade")}
                  </label>
                  <AppSelectField
                    aria-label={t("ortho.klGrade")}
                    value={newStudy.klGrade}
                    onChange={(v) =>
                      setNewStudy({ ...newStudy, klGrade: String(v ?? "") })
                    }
                    style={{
                      width: "100%",
                      padding: "8px 12px",
                      border: "1px solid var(--border-color)",
                      borderRadius: 8,
                      fontSize: 12,
                    }}
                    options={["0", "I", "II", "III", "IV"].map((k) => ({
                      value: k,
                      label: `KL ${k}`,
                    }))}
                  />
                </div>
              </div>
              <div
                style={{
                  display: "flex",
                  justifyContent: "flex-end",
                  gap: "var(--space-3, 12px)",
                  marginTop: "var(--space-2, 8px)",
                }}
              >
                <button
                  onClick={() => setShowCreateModal(false)}
                  style={{
                    padding: "8px 20px",
                    background: "var(--bg-card)",
                    color: "var(--text-secondary)",
                    border: "1px solid var(--border-color)",
                    borderRadius: 8,
                    cursor: "pointer",
                    fontSize: 12,
                    fontWeight: 600,
                  }}
                >
                  {t("ortho.cancel")}
                </button>
                <button
                  onClick={() => void handleCreate()}
                  disabled={creating}
                  style={{
                    padding: "8px 20px",
                    background: "#9333ea",
                    color: "#fff",
                    border: "none",
                    borderRadius: 8,
                    cursor: creating ? "not-allowed" : "pointer",
                    opacity: creating ? 0.6 : 1,
                    fontSize: 12,
                    fontWeight: 600,
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                  }}
                >
                  <Plus size={14} />
                  {creating
                    ? t("stage8b.ortho.creating")
                    : t("ortho.createAnalysis")}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(5, 1fr)",
          gap: "var(--space-3, 12px)",
          marginBottom: "var(--space-5, 20px)",
        }}
      >
        {[
          {
            label: t("ortho.kpiToday"),
            value: "22",
            icon: Activity,
            color: "#9333ea",
            bg: "#8b5cf622",
          },
          {
            label: t("ortho.kpiFracture"),
            value: String(fractureCount),
            icon: AlertTriangle,
            color: "var(--color-error-600)",
            bg: "#ef444422",
          },
          {
            label: t("ortho.kpiSevereOa"),
            value: String(severeOA),
            icon: Stethoscope,
            color: "#ea580c",
            bg: "#f9731622",
          },
          {
            label: t("ortho.kpiOsteoporosis"),
            value: "3",
            icon: Scale,
            color: "#ca8a04",
            bg: "#f59e0b22",
          },
          {
            label: t("ortho.kpiPendingReport"),
            value: "4",
            icon: FileText,
            color: "var(--color-success-600)",
            bg: "#22c55e22",
          },
        ].map((k, i) => (
          <div
            key={i}
            style={{
              background: "var(--bg-card)",
              borderRadius: 12,
              padding: "18px 14px",
              boxShadow: "0 1px 4px rgba(0,0,0,0.06)",
            }}
          >
            <div
              style={{
                width: 40,
                height: 40,
                borderRadius: 10,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                marginBottom: 10,
                background: k.bg,
              }}
            >
              <k.icon size={20} color={k.color} />
            </div>
            <div
              style={{
                fontSize: 24,
                fontWeight: 700,
                color: "var(--color-primary-800)",
              }}
            >
              {k.value}
            </div>
            <div
              style={{
                fontSize: 12,
                color: "var(--text-secondary)",
                marginTop: "var(--space-1, 4px)",
              }}
            >
              {k.label}
            </div>
          </div>
        ))}
      </div>

      <div
        style={{
          display: "flex",
          gap: "var(--space-1, 4px)",
          marginBottom: "var(--space-4, 16px)",
        }}
      >
        {[
          { key: "joints", label: t("ortho.tabJoints") },
          { key: "spine", label: t("ortho.tabSpine") },
          { key: "bmd", label: t("ortho.tabBmd") },
          { key: "stats", label: t("ortho.tabStats") },
        ].map((tb) => (
          <button
            key={tb.key}
            onClick={() => setTab(tb.key as typeof tab)}
            style={{
              padding: "8px 16px",
              borderRadius: 8,
              border: "none",
              cursor: "pointer",
              fontSize: 12,
              fontWeight: 600,
              background: tab === tb.key ? "#9333ea" : "var(--bg-card)",
              color: tab === tb.key ? "#fff" : "#64748b",
            }}
          >
            {tb.label}
          </button>
        ))}
      </div>

      {tab === "joints" && (
        <div
          style={{
            background: "var(--bg-card)",
            borderRadius: 12,
            padding: "var(--space-5, 20px)",
            boxShadow: "0 1px 4px rgba(0,0,0,0.06)",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              marginBottom: "var(--space-3, 12px)",
            }}
          >
            <div
              style={{
                fontSize: 14,
                fontWeight: 700,
                color: "var(--color-primary-800)",
                display: "flex",
                alignItems: "center",
                gap: "var(--space-2, 8px)",
              }}
            >
              <Bone size={16} color="#9333ea" /> {t("ortho.jointImageList")}
            </div>
            <div style={{ display: "flex", gap: "var(--space-2, 8px)" }}>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  background: "var(--bg-card)",
                  borderRadius: 8,
                  padding: "4px 12px",
                }}
              >
                <Search size={16} color="var(--text-secondary)" />
                <input
                  placeholder={t("ortho.searchPatient")}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  style={{
                    border: "none",
                    background: "transparent",
                    marginLeft: "var(--space-2, 8px)",
                    fontSize: 12,
                    width: 160,
                  }}
                />
              </div>
              <AppSelectField
                aria-label={t("ortho.allJoints")}
                value={jointFilter}
                onChange={(v) => setJointFilter(String(v ?? ""))}
                placeholder={t("ortho.allJoints")}
                style={{
                  padding: "6px 12px",
                  borderRadius: 6,
                  border: "1px solid var(--border-color)",
                  fontSize: 12,
                }}
                options={Object.entries(JOINT_LABELS).map(([k, v]) => ({
                  value: k,
                  label: t(v),
                }))}
              />
            </div>
          </div>
          <div
            role="region"
            aria-label={t("ortho.jointImageList")}
            tabIndex={0}
            style={{ maxHeight: 320, overflowY: "auto" }}
          >
            <DataTable
              rowKey="id"
              dataSource={filtered}
              showPagination={false}
              emptyText={<AppEmpty variant="no-results" minHeight={160} />}
              columns={[
                { title: t("ortho.colId"), dataIndex: "id", key: "id" },
                {
                  title: t("ortho.colPatient"),
                  key: "patient",
                  render: (_: unknown, r: OrthoStudy) => (
                    <span style={{ fontWeight: 600 }}>
                      {r.name}
                      <br />
                      <span
                        style={{ fontSize: 11, color: "var(--text-secondary)" }}
                      >
                        {r.age}y {r.gender}
                      </span>
                    </span>
                  ),
                },
                {
                  title: t("ortho.colJoint"),
                  dataIndex: "joint",
                  key: "joint",
                  render: (v: string) => t(JOINT_LABELS[v] ?? v),
                },
                {
                  title: t("ortho.colModality"),
                  dataIndex: "modality",
                  key: "modality",
                  render: (v: string) => (
                    <span
                      style={{
                        padding: "2px 8px",
                        borderRadius: 4,
                        fontSize: 12,
                        fontWeight: 600,
                        background: "#9333ea",
                        color: "#fff",
                      }}
                    >
                      {v}
                    </span>
                  ),
                },
                {
                  title: t("ortho.klGrade"),
                  dataIndex: "klGrade",
                  key: "klGrade",
                  render: (v: string) => (
                    <span
                      style={{
                        padding: "2px 10px",
                        borderRadius: 12,
                        fontSize: 12,
                        fontWeight: 700,
                        background: `${KL_COLORS[v] ?? "#94a3b8"}18`,
                        color: KL_COLORS[v] ?? "#94a3b8",
                      }}
                    >
                      KL {v}
                    </span>
                  ),
                },
                {
                  title: t("ortho.colOaScore"),
                  dataIndex: "oaScore",
                  key: "oaScore",
                  render: (v: number) => (
                    <span
                      style={{
                        fontWeight: 700,
                        color:
                          v > 7
                            ? "var(--color-error-600)"
                            : v > 4
                              ? "#ea580c"
                              : "var(--color-success-600)",
                      }}
                    >
                      {v}
                    </span>
                  ),
                },
                {
                  title: t("ortho.colFracture"),
                  dataIndex: "fracture",
                  key: "fracture",
                  render: (v: boolean) => (
                    <span
                      style={{
                        padding: "3px 10px",
                        borderRadius: 20,
                        fontSize: 12,
                        fontWeight: 600,
                        background: v
                          ? "var(--color-error-bg)"
                          : "var(--color-success-bg)",
                        color: v
                          ? "var(--color-error-600)"
                          : "var(--color-success-600)",
                      }}
                    >
                      {v ? t("ortho.fractureYes") : t("ortho.fractureNo")}
                    </span>
                  ),
                },
                {
                  title: t("ortho.colDate"),
                  dataIndex: "date",
                  key: "date",
                  render: (v: string) => (
                    <span style={{ color: "var(--text-secondary)" }}>{v}</span>
                  ),
                },
              ]}
            />
          </div>
        </div>
      )}

      {tab === "spine" && (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: "var(--space-5, 20px)",
          }}
        >
          <div
            style={{
              background: "var(--bg-card)",
              borderRadius: 12,
              padding: "var(--space-5, 20px)",
              boxShadow: "0 1px 4px rgba(0,0,0,0.06)",
            }}
          >
            <div
              style={{
                fontSize: 14,
                fontWeight: 700,
                color: "var(--color-primary-800)",
                marginBottom: "var(--space-4, 16px)",
              }}
            >
              <Activity size={16} color="#9333ea" />{" "}
              {t("ortho.spineAssessment")}
            </div>
            {[
              "C3-C4",
              "C4-C5",
              "C5-C6",
              "C6-C7",
              "L3-L4",
              "L4-L5",
              "L5-S1",
            ].map((level, i) => {
              const pathologies = [
                "ortho.pathNormal",
                "ortho.pathNormal",
                "ortho.pathDiscHerniation",
                "ortho.pathNormal",
                "ortho.pathDiscBulging",
                "ortho.pathDiscHerniation",
                "ortho.pathNormal",
              ];
              const stenosis = [
                "ortho.stenosisNone",
                "ortho.stenosisNone",
                "ortho.stenosisMild",
                "ortho.stenosisNone",
                "ortho.stenosisNone",
                "ortho.stenosisModerate",
                "ortho.stenosisNone",
              ];
              const isNormal = pathologies[i] === "ortho.pathNormal";
              return (
                <div
                  key={level}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "var(--space-3, 12px)",
                    padding: "10px 0",
                    borderBottom: "1px solid var(--border-light)",
                  }}
                >
                  <span
                    style={{
                      width: 60,
                      fontSize: 12,
                      fontWeight: 700,
                      color: "var(--text-primary)",
                    }}
                  >
                    {level}
                  </span>
                  <span
                    style={{
                      flex: 1,
                      fontSize: 12,
                      color: isNormal ? "var(--color-success-600)" : "#ea580c",
                    }}
                  >
                    {t(pathologies[i]!)}
                  </span>
                  <span
                    style={{
                      fontSize: 12,
                      color:
                        stenosis[i] === "ortho.stenosisNone"
                          ? "#94a3b8"
                          : "var(--color-error-600)",
                      fontWeight: 600,
                    }}
                  >
                    {t("ortho.lumen")}: {t(stenosis[i]!)}
                  </span>
                </div>
              );
            })}
          </div>
          <div
            style={{
              background: "var(--bg-card)",
              borderRadius: 12,
              padding: "var(--space-5, 20px)",
              boxShadow: "0 1px 4px rgba(0,0,0,0.06)",
            }}
          >
            <div
              style={{
                fontSize: 14,
                fontWeight: 700,
                color: "var(--color-primary-800)",
                marginBottom: "var(--space-4, 16px)",
              }}
            >
              <Scale size={16} color="#ca8a04" /> {t("ortho.spineAlignment")}
            </div>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: "var(--space-3, 12px)",
              }}
            >
              {[
                {
                  label: t("ortho.cobbAngle"),
                  value: "12°",
                  status: t("ortho.abnormal"),
                  color: "#ea580c",
                },
                {
                  label: t("ortho.cervicalLordosis"),
                  value: "32°",
                  status: t("ortho.normal"),
                  color: "var(--color-success-600)",
                },
                {
                  label: t("ortho.lumbarLordosis"),
                  value: "48°",
                  status: t("ortho.normal"),
                  color: "var(--color-success-600)",
                },
                {
                  label: t("ortho.slippage"),
                  value: "5%",
                  status: t("ortho.gradeI"),
                  color: "#ca8a04",
                },
              ].map((item) => (
                <div
                  key={item.label}
                  style={{
                    padding: "var(--space-3, 12px)",
                    background: "var(--bg-card)",
                    borderRadius: 8,
                  }}
                >
                  <div
                    style={{
                      fontSize: 12,
                      color: "var(--text-secondary)",
                      marginBottom: "var(--space-1, 4px)",
                    }}
                  >
                    {item.label}
                  </div>
                  <div
                    style={{
                      fontSize: 24,
                      fontWeight: 700,
                      color: "var(--color-primary-800)",
                    }}
                  >
                    {item.value}
                  </div>
                  <div
                    style={{ fontSize: 12, color: item.color, fontWeight: 600 }}
                  >
                    {item.status}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === "bmd" && (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: "var(--space-5, 20px)",
          }}
        >
          <div
            style={{
              background: "var(--bg-card)",
              borderRadius: 12,
              padding: "var(--space-5, 20px)",
              boxShadow: "0 1px 4px rgba(0,0,0,0.06)",
            }}
          >
            <div
              style={{
                fontSize: 14,
                fontWeight: 700,
                color: "var(--color-primary-800)",
                marginBottom: "var(--space-4, 16px)",
              }}
            >
              <Scale size={16} color="#ca8a04" /> {t("ortho.bmdDetection")}
            </div>
            {[
              {
                site: t("ortho.siteL1L4"),
                tScore: -3.2,
                density: 0.72,
                cat: t("ortho.catOsteoporosis"),
              },
              {
                site: t("ortho.siteFemoralNeck"),
                tScore: -2.8,
                density: 0.68,
                cat: t("ortho.catOsteoporosis"),
              },
              {
                site: t("ortho.siteTotalHip"),
                tScore: -2.1,
                density: 0.82,
                cat: t("ortho.catOsteopenia"),
              },
            ].map((b) => (
              <div
                key={b.site}
                style={{
                  padding: 14,
                  background: "var(--bg-card)",
                  borderRadius: 10,
                  marginBottom: 10,
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    marginBottom: "var(--space-2, 8px)",
                  }}
                >
                  <span style={{ fontSize: 12, fontWeight: 600 }}>
                    {b.site}
                  </span>
                  <span
                    style={{
                      padding: "2px 8px",
                      borderRadius: 6,
                      fontSize: 12,
                      fontWeight: 600,
                      background: b.tScore < -2.5 ? "#fef2f2" : "#fefce8",
                      color:
                        b.tScore < -2.5 ? "var(--color-error-600)" : "#ca8a04",
                    }}
                  >
                    {b.cat}
                  </span>
                </div>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr",
                    gap: "var(--space-2, 8px)",
                    fontSize: 12,
                  }}
                >
                  <div>
                    <div style={{ color: "var(--text-secondary)" }}>
                      T-Score
                    </div>
                    <div
                      style={{
                        fontWeight: 700,
                        color:
                          b.tScore < -2.5
                            ? "var(--color-error-600)"
                            : "#ea580c",
                      }}
                    >
                      {b.tScore}
                    </div>
                  </div>
                  <div>
                    <div style={{ color: "var(--text-secondary)" }}>
                      {t("ortho.density")}
                    </div>
                    <div style={{ fontWeight: 700 }}>{b.density} g/cm²</div>
                  </div>
                </div>
              </div>
            ))}
          </div>
          <div
            style={{
              background: "var(--bg-card)",
              borderRadius: 12,
              padding: "var(--space-5, 20px)",
              boxShadow: "0 1px 4px rgba(0,0,0,0.06)",
            }}
          >
            <div
              style={{
                fontSize: 14,
                fontWeight: 700,
                color: "var(--color-primary-800)",
                marginBottom: "var(--space-4, 16px)",
              }}
            >
              <BarChart3 size={16} color="#9333ea" /> {t("ortho.fraxTitle")}
            </div>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: "var(--space-3, 12px)",
              }}
            >
              {[
                {
                  label: t("ortho.fraxHip"),
                  value: "8.5%",
                  color: "var(--color-error-600)",
                },
                {
                  label: t("ortho.fraxMajor"),
                  value: "15.2%",
                  color: "#ea580c",
                },
                {
                  label: t("ortho.fraxVertebral"),
                  value: "12.8%",
                  color: "#ca8a04",
                },
                {
                  label: t("ortho.fraxRadius"),
                  value: "6.3%",
                  color: "var(--color-success-600)",
                },
              ].map((f) => (
                <div
                  key={f.label}
                  style={{
                    padding: "var(--space-3, 12px)",
                    background: "var(--bg-card)",
                    borderRadius: 8,
                    textAlign: "center",
                  }}
                >
                  <div
                    style={{ fontSize: 24, fontWeight: 700, color: f.color }}
                  >
                    {f.value}
                  </div>
                  <div
                    style={{
                      fontSize: 12,
                      color: "var(--text-secondary)",
                      marginTop: "var(--space-1, 4px)",
                    }}
                  >
                    {f.label} {t("ortho.risk10Year")}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === "stats" && (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: "var(--space-5, 20px)",
          }}
        >
          <div
            style={{
              background: "var(--bg-card)",
              borderRadius: 12,
              padding: "var(--space-5, 20px)",
              boxShadow: "0 1px 4px rgba(0,0,0,0.06)",
            }}
          >
            <div
              style={{
                fontSize: 14,
                fontWeight: 700,
                color: "var(--color-primary-800)",
                marginBottom: "var(--space-4, 16px)",
              }}
            >
              <BarChart3 size={16} color="#9333ea" />{" "}
              {t("ortho.jointDistribution")}
            </div>
            {Object.entries(JOINT_LABELS).map(([k, v]) => {
              const count = mockStudies.filter((r) => r.joint === k).length;
              return (
                <div
                  key={k}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "var(--space-3, 12px)",
                    marginBottom: "var(--space-2, 8px)",
                  }}
                >
                  <span style={{ width: 60, fontSize: 12, fontWeight: 600 }}>
                    {t(v)}
                  </span>
                  <div
                    style={{
                      flex: 1,
                      height: 8,
                      background: "var(--bg-card)",
                      borderRadius: 4,
                    }}
                  >
                    <div
                      style={{
                        height: "100%",
                        width: `${count > 0 ? count * 12 : 0}%`,
                        background: "#9333ea",
                        borderRadius: 4,
                      }}
                    />
                  </div>
                  <span
                    style={{
                      fontSize: 12,
                      color: "var(--text-secondary)",
                      width: 30,
                      textAlign: "right",
                    }}
                  >
                    {count}
                  </span>
                </div>
              );
            })}
          </div>
          <div
            style={{
              background: "var(--bg-card)",
              borderRadius: 12,
              padding: "var(--space-5, 20px)",
              boxShadow: "0 1px 4px rgba(0,0,0,0.06)",
            }}
          >
            <div
              style={{
                fontSize: 14,
                fontWeight: 700,
                color: "var(--color-primary-800)",
                marginBottom: "var(--space-4, 16px)",
              }}
            >
              <TrendingUp size={16} color="var(--color-success-600)" />{" "}
              {t("ortho.fractureTrend")}
            </div>
            {["2026-07", "2026-06", "2026-05", "2026-04"].map((m, i) => {
              const vals = [8, 12, 6, 10];
              return (
                <div
                  key={m}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "var(--space-3, 12px)",
                    marginBottom: 10,
                  }}
                >
                  <span
                    style={{
                      width: 80,
                      fontSize: 12,
                      color: "var(--text-secondary)",
                    }}
                  >
                    {m}
                  </span>
                  <div
                    style={{
                      flex: 1,
                      height: 6,
                      background: "var(--bg-card)",
                      borderRadius: 3,
                    }}
                  >
                    <div
                      style={{
                        height: "100%",
                        width: `${(vals[i] ?? 0) * 5}%`,
                        background: "var(--color-error-600)",
                        borderRadius: 3,
                      }}
                    />
                  </div>
                  <span style={{ fontSize: 12, fontWeight: 600, width: 40 }}>
                    {vals[i] ?? 0}
                    {t("ortho.casesSuffix")}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

export default OrthoSpecialtyPage;
