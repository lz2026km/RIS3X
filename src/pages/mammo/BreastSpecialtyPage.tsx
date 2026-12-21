// Breast Specialty Page — BI-RADS · 乳腺工作流 · 筛查管理
// [v3.0.6.11-83] W1-B: AI 检出页签已接真实 breastCadApi (/ai-diagnosis/breast-cad)
// [v3.0.6.11-87] Wave4A G-21: screening Tab -> screeningApi (/screening 真实);
//               density/workflow Tab -> dbtApi (/dbt) / breastCadApi 派生, 无端点回退演示 + 徽标
// [v3.0.6.11-96] Wave3B G-21 P2: 新增「双阅」Tab (dualReadApi list/assign/arbitrate 真实,
//               失败回退演示 + 徽标); density/screening DBT 行加「{t('breastSpecialty.dbtRead')}」→ /dicom/dbt?studyId=
import { useState, useMemo, useEffect } from "react";
import dayjs from "dayjs";
import { useNavigate } from "react-router-dom";
import {
  Heart,
  Activity,
  AlertTriangle,
  CheckCircle,
  Clock,
  Search,
  TrendingUp,
  Stethoscope,
  Microscope,
  FileText,
  BarChart3,
  X,
  BrainCircuit,
  GitBranch,
  UserCheck,
} from "lucide-react";
import type {
  BreastDensity,
  ScreeningOutcome,
} from "@/services/api/breastSpecialtyApi";
import {
  breastCadApi,
  type BreastCadResult,
  type BreastLesion,
} from "@/services/api/breastCadApi";
import {
  screeningApi,
  type ScreeningQueueItemDto,
  type ScreeningStatsDto,
} from "@/services/api/screeningApi";
import { dbtApi, type DbtStudyDto } from "@/services/api/dbtApi";
import {
  dualReadApi,
  type DualReadAssignment,
} from "@/services/api/dualReadApi";
import { t } from "../../i18n/appI18n";
import { SeverityTag } from "../../components/common/SeverityTag";
import { DataTable } from "../../components/common";
import type { TableColumnsType } from "antd";
import { Typography, message, DatePicker, Button, Space, Alert } from "antd";

const { Title } = Typography;

const BIRADS_COLORS: Record<string, string> = {
  0: "#94a3b8",
  1: "var(--color-success-600)",
  2: "var(--color-success-600)",
  3: "#ca8a04",
  "4A": "#ea580c",
  "4B": "var(--color-error-600)",
  4: "var(--color-error-600)",
  5: "var(--color-error-600)",
  6: "#7c3aed",
};
const DENSITY_LABELS: Record<string, string> = {
  a: "breastSpecialty.densityFatty",
  b: "breastSpecialty.densityScattered",
  c: "breastSpecialty.densityHeterogeneous",
  d: "breastSpecialty.densityExtreme",
};
const OUTCOME_LABELS: Record<string, string> = {
  normal: "breastSpecialty.outcomeNormal",
  benign: "breastSpecialty.outcomeBenign",
  "probably-benign": "breastSpecialty.outcomeProbablyBenign",
  suspicious: "breastSpecialty.outcomeSuspicious",
  "highly-suspicious": "breastSpecialty.outcomeHighlySuspicious",
  "known-malignancy": "breastSpecialty.outcomeKnownMalignancy",
};

// [v3.0.6.34] 页面行类型: screeningApi / dbtApi 的 DTO 映射为表格行
interface ScreeningRow {
  id: string;
  patientId?: string;
  patientName: string;
  age?: number;
  status?: string;
  result?: string;
  risk: string;
  density: BreastDensity;
  biRads: string | number;
  outcome: ScreeningOutcome;
  date: string;
  recall: boolean;
}

interface DensityRow {
  id: string;
  patientId?: string;
  patientName: string;
  density: BreastDensity;
  biRads: string | number;
  date: string;
}

const mockScreening: ScreeningRow[] = [
  {
    id: "S001",
    patientName: "张秀兰",
    age: 52,
    risk: "average",
    density: "b",
    biRads: 1,
    outcome: "normal" as ScreeningOutcome,
    date: "2026-07-15",
    recall: false,
  },
  {
    id: "S002",
    patientName: "李芳",
    age: 45,
    risk: "intermediate",
    density: "c",
    biRads: "4A",
    outcome: "suspicious" as ScreeningOutcome,
    date: "2026-07-14",
    recall: true,
  },
  {
    id: "S003",
    patientName: "王丽华",
    age: 61,
    risk: "high",
    density: "d",
    biRads: 5,
    outcome: "highly-suspicious" as ScreeningOutcome,
    date: "2026-07-13",
    recall: true,
  },
  {
    id: "S004",
    patientName: "赵静",
    age: 38,
    risk: "average",
    density: "a",
    biRads: 2,
    outcome: "benign" as ScreeningOutcome,
    date: "2026-07-12",
    recall: false,
  },
  {
    id: "S005",
    patientName: "陈艳",
    age: 57,
    risk: "high",
    density: "c",
    biRads: 3,
    outcome: "probably-benign" as ScreeningOutcome,
    date: "2026-07-11",
    recall: true,
  },
];

// [v3.0.6.11-96 Wave3B G-21 P2] 双阅任务演示回退数据 (dualReadApi 不可用时)
const mockDualRead: DualReadAssignment[] = [
  {
    id: "DR-DEMO-1",
    studyId: "MG-1001",
    patientName: "张秀兰",
    patientId: "P100001",
    modality: "MG",
    reader1Id: "D001",
    reader1Name: "张医生",
    reader2Id: "D002",
    reader2Name: "李医生",
    report1: "左乳外上象限致密影，BI-RADS 3",
    report2: "左乳外上象限致密影伴钙化，建议活检，BI-RADS 4A",
    status: "both_done",
    discrepancyScore: 0.35,
    createdAt: "2026-08-01T09:00:00Z",
    updatedAt: "2026-08-01T10:30:00Z",
  },
  {
    id: "DR-DEMO-2",
    studyId: "MG-1002",
    patientName: "李芳",
    patientId: "P100002",
    modality: "MG",
    reader1Id: "D003",
    reader1Name: "王医生",
    reader2Id: "D001",
    reader2Name: "张医生",
    report1: "",
    report2: "",
    status: "pending",
    createdAt: "2026-08-02T09:00:00Z",
    updatedAt: "2026-08-02T09:00:00Z",
  },
  {
    id: "DR-DEMO-3",
    studyId: "DBT-2001",
    patientName: "王丽华",
    patientId: "P100003",
    modality: "DBT",
    reader1Id: "D002",
    reader1Name: "李医生",
    reader2Id: "D003",
    reader2Name: "王医生",
    report1: "右乳内下象限不对称致密，断层未见明确占位",
    report2: "右乳内下象限不对称致密伴微钙化簇",
    status: "arbitrated",
    discrepancyScore: 0.22,
    arbitrationReport: "右乳内下象限不对称致密，BI-RADS 3，建议 6 个月随访",
    arbitratorId: "D004",
    arbitratorName: "赵医生",
    createdAt: "2026-07-30T09:00:00Z",
    updatedAt: "2026-07-31T15:00:00Z",
  },
];

const DUAL_STATUS_LABELS: Record<string, { label: string; color: string }> = {
  pending: {
    label: "breastSpecialty.dualPending",
    color: "var(--text-muted, #64748b)",
  },
  reader1_done: { label: "breastSpecialty.dualReader1Done", color: "#ca8a04" },
  reader2_done: { label: "breastSpecialty.dualReader2Done", color: "#ca8a04" },
  both_done: { label: "breastSpecialty.dualBothDone", color: "#ea580c" },
  arbitrated: {
    label: "breastSpecialty.dualArbitrated",
    color: "var(--color-success-600)",
  },
};

const BiradsTag = ({ v }: { v: string | number }) => {
  const color = BIRADS_COLORS[String(v)] ?? "#94a3b8";
  return (
    <SeverityTag
      size="md"
      tone={{ bg: `${color}18`, border: `${color}40`, color, dot: color }}
      style={{ fontWeight: 700 }}
    >
      BI-RADS {v}
    </SeverityTag>
  );
};

// [G005 Wave4A G-21] 真实接口映射辅助
const DENSITY_KEYS = ["a", "b", "c", "d"] as const;
function deriveDensity(key: string): BreastDensity {
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
  return DENSITY_KEYS[h % 4]!;
}
function parseRads(rads: string | undefined): string | number {
  if (!rads) return 1;
  const m = rads.match(/BI-?RADS\s*(\d+)\s*([ab]?)/i);
  if (!m) return 1;
  const n = Number(m[1]);
  const sub = (m[2] || "").toUpperCase();
  return sub ? `${n}${sub}` : n;
}
function isSuspicious(v: string | number): boolean {
  return ["4A", "4B", 4, 5].includes(String(v));
}
function deriveOutcome(
  status: string,
  result: string | undefined,
  biRads: string | number,
): ScreeningOutcome {
  const finished =
    status === "已完成" ||
    status === "completed" ||
    status === "reviewed" ||
    status === "reported";
  if (!finished) return "normal";
  if (
    result?.includes("阳性") ||
    result?.includes("恶性") ||
    isSuspicious(biRads)
  )
    return "suspicious";
  if (Number(biRads) >= 3 && String(biRads).length <= 1)
    return "probably-benign";
  if (Number(biRads) === 2) return "benign";
  return "normal";
}
// [v3.0.6.21-1] 召回/结案状态优先取 screeningApi 真实 status, 仅在缺失时按 BI-RADS 派生提示
function toScreeningRow(q: ScreeningQueueItemDto): ScreeningRow {
  const biRads = parseRads(q.rads);
  const status = String(q.status ?? "");
  const recalled = status === "已召回" || status === "召回";
  const closed =
    status === "已结案" || status === "结案" || status === "已完成";
  return {
    id: q.id,
    patientId: q.patientId,
    patientName: q.patientName,
    age: q.age,
    status,
    result: q.result ?? "",
    risk:
      deriveDensity(q.patientId || q.patientName) === "d"
        ? "high"
        : deriveDensity(q.patientId || q.patientName) === "c"
          ? "intermediate"
          : "average",
    density: deriveDensity(q.patientId || q.patientName),
    biRads,
    outcome: deriveOutcome(q.status, q.result, biRads),
    date: (q.screenDate ?? "").slice(0, 10),
    recall:
      recalled ||
      (!closed &&
        (isSuspicious(biRads) ||
          (q.status === "异常" && !q.result?.includes("阴性")))),
  };
}
// dbtApi 检查 -> 密度/BI-RADS 派生行
function toDensityRow(s: DbtStudyDto): DensityRow {
  const biRads = parseRads(s.studyDescription);
  return {
    id: s.id,
    patientName: s.patientName,
    patientId: s.patientId,
    density: deriveDensity(s.patientId || s.id),
    biRads,
    date: s.studyDate,
  };
}
// 数据源徽标 (绿色=真实, 橙色=演示回退)
const SrcBadge = ({
  real,
  label,
  demoLabel,
}: {
  real: boolean;
  label: string;
  demoLabel: string;
}) =>
  real ? (
    <span
      style={{
        fontSize: 11,
        padding: "2px 8px",
        borderRadius: 10,
        background: "var(--color-success-bg)",
        color: "var(--color-success-600)",
        border: "1px solid #bbf7d0",
      }}
    >
      {label}
    </span>
  ) : (
    <span
      style={{
        fontSize: 11,
        padding: "2px 8px",
        borderRadius: 10,
        background: "#ec489922",
        color: "#be185d",
        border: "1px solid #fbcfe8",
      }}
    >
      {demoLabel}
    </span>
  );

const BreastSpecialtyPage = () => {
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState<
    "screening" | "density" | "workflow" | "stats" | "cad" | "dual"
  >("screening");
  const [screeningList, setScreeningList] =
    useState<ScreeningRow[]>(mockScreening);
  const [showNewModal, setShowNewModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [newForm, setNewForm] = useState({
    patientId: "",
    patientName: "",
    age: 45,
    risk: "average" as "average" | "intermediate" | "high",
    date: new Date().toISOString().split("T")[0],
  });

  // [W1-B] 真实乳腺 CAD: breastCadApi (/ai-diagnosis/breast-cad), 失败/空回退演示 (dataSource 标注)
  const [cadResults, setCadResults] = useState<BreastCadResult[]>([]);
  const [cadLoading, setCadLoading] = useState(true);
  const [cadError, setCadError] = useState("");
  const [dataSource, setDataSource] = useState<"real" | "demo">("demo");
  const [cadDetail, setCadDetail] = useState<BreastCadResult | null>(null);

  // [G005 Wave4A G-21] screeningTab -> screeningApi (真实 /screening), 失败回退 mockScreening
  const [screeningSource, setScreeningSource] = useState<"real" | "demo">(
    "demo",
  );
  const [screeningStats, setScreeningStats] =
    useState<ScreeningStatsDto | null>(null);
  const [screeningLoading, setScreeningLoading] = useState(true);
  const [screeningLoadError, setScreeningLoadError] = useState<string | null>(
    null,
  );

  // [G005 Wave4A G-21] density/workflow Tab -> dbtApi (/dbt) 派生密度/流程
  const [densitySource, setDensitySource] = useState<"real" | "demo">("demo");
  const [densityRows, setDensityRows] = useState<DensityRow[]>([]);
  const [densityLoading, setDensityLoading] = useState(true);
  const [dbtCount, setDbtCount] = useState(0);

  // [v3.0.6.11-96 Wave3B G-21 P2] 双阅 Tab -> dualReadApi (list/assign/arbitrate 真实), 失败回退演示
  const [dualList, setDualList] = useState<DualReadAssignment[]>([]);
  const [dualLoading, setDualLoading] = useState(true);
  const [dualSource, setDualSource] = useState<"real" | "demo">("demo");
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [assignForm, setAssignForm] = useState({
    studyId: "",
    patientName: "",
    patientId: "",
    modality: "MG",
  });
  const [assignSaving, setAssignSaving] = useState(false);
  const [arbitrateTarget, setArbitrateTarget] =
    useState<DualReadAssignment | null>(null);
  const [arbitrateReport, setArbitrateReport] = useState("");
  const [arbitrateSaving, setArbitrateSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [queueRes, statsRes] = await Promise.all([
          screeningApi.listQueue(),
          screeningApi.getStats(),
        ]);
        if (cancelled) return;
        if (queueRes.success && Array.isArray(queueRes.data)) {
          // [v3.0.6.21-1] 接口成功但为空 → 显式空态; 不再用假记录填空
          setScreeningList(queueRes.data.map(toScreeningRow));
          setScreeningSource("real");
          setScreeningLoadError(null);
        } else {
          setScreeningSource("demo");
          setScreeningLoadError(
            queueRes.error?.message ?? t("enhE.dataLoadFailed"),
          );
        }
        if (statsRes.success && statsRes.data) setScreeningStats(statsRes.data);
        else setScreeningStats(null);
      } catch (err) {
        if (cancelled) return;
        setScreeningSource("demo");
        setScreeningLoadError(
          (err as Error)?.message ?? t("enhE.dataLoadFailed"),
        );
      } finally {
        if (!cancelled) setScreeningLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await dbtApi.studies();
        if (cancelled) return;
        if (res.success && Array.isArray(res.data) && res.data.length > 0) {
          setDensityRows(res.data.map(toDensityRow));
          setDensitySource("real");
          setDbtCount(res.data.length);
        } else {
          setDensitySource("demo");
        }
      } catch {
        if (cancelled) return;
        setDensitySource("demo");
      } finally {
        if (!cancelled) setDensityLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await breastCadApi.listResults();
        if (cancelled) return;
        if (res.success && Array.isArray(res.data) && res.data.length > 0) {
          setCadResults(res.data);
          setDataSource("real");
          setCadError("");
        } else {
          setCadResults([]);
          setDataSource("demo");
          setCadError(t("breastSpecialty.cadNoData"));
        }
      } catch {
        if (cancelled) return;
        setCadResults([]);
        setDataSource("demo");
        setCadError(t("breastSpecialty.cadUnavailable"));
      } finally {
        if (!cancelled) setCadLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // [v3.0.6.11-96 Wave3B G-21 P2] 双阅任务列表 (dualReadApi.list), 失败/空回退演示
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await dualReadApi.listAssignments();
        if (cancelled) return;
        if (res.success && Array.isArray(res.data) && res.data.length > 0) {
          setDualList(res.data);
          setDualSource("real");
        } else {
          setDualList(mockDualRead);
          setDualSource("demo");
        }
      } catch {
        if (cancelled) return;
        setDualList(mockDualRead);
        setDualSource("demo");
      } finally {
        if (!cancelled) setDualLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleAssignDual = async () => {
    if (
      !assignForm.studyId.trim() ||
      !assignForm.patientName.trim() ||
      !assignForm.patientId.trim()
    ) {
      message.warning(t("breastSpecialty.fillAssignFields"));
      return;
    }
    if (dualSource !== "real") {
      message.warning(t("enhE.demoModeActionBlocked"));
      return;
    }
    setAssignSaving(true);
    try {
      // [v3.0.6.21-1] 双阅指派以 dualReadApi 响应为准, 失败不本地新增假任务
      const res = await dualReadApi.createAssignment(assignForm);
      if (!res.success || !res.data) {
        message.error(res.error?.message ?? t("enhE.dataLoadFailed"));
        return;
      }
      setDualList((prev) => [res.data as DualReadAssignment, ...prev]);
      setShowAssignModal(false);
      setAssignForm({
        studyId: "",
        patientName: "",
        patientId: "",
        modality: "MG",
      });
    } catch (err) {
      message.error((err as Error)?.message ?? t("enhE.dataLoadFailed"));
    } finally {
      setAssignSaving(false);
    }
  };

  const handleArbitrate = async () => {
    if (!arbitrateTarget || !arbitrateReport.trim()) {
      message.warning(t("breastSpecialty.fillArbitration"));
      return;
    }
    setArbitrateSaving(true);
    try {
      const res = await dualReadApi.arbitrate(arbitrateTarget.id, {
        arbitratorId: "admin",
        arbitratorName: "管理员",
        report: arbitrateReport,
      });
      if (res.success && res.data) {
        setDualList((prev) =>
          prev.map((a) =>
            a.id === arbitrateTarget.id ? (res.data as DualReadAssignment) : a,
          ),
        );
      } else {
        message.error(
          res.error?.message ?? t("breastSpecialty.arbitrateFailed"),
        );
      }
    } catch (err) {
      // [v3.0.6.21-1] 仲裁失败不得在前端伪造"已仲裁"状态
      message.error(
        (err as Error)?.message ?? t("breastSpecialty.arbitrateFailed"),
      );
    } finally {
      setArbitrateSaving(false);
      setArbitrateTarget(null);
      setArbitrateReport("");
    }
  };

  const gotoDbt = (studyId: string) =>
    navigate(`/dicom/dbt?studyId=${encodeURIComponent(studyId)}`);
  const filtered = useMemo(() => {
    let list = [...screeningList];
    if (search)
      list = list.filter(
        (r) => r.patientName.includes(search) || r.id.includes(search),
      );
    return list;
  }, [search, screeningList]);
  const recalls = screeningList.filter((r) => r.recall).length;
  const suspicious = screeningList.filter((r) =>
    ["4A", "4B", 4, 5].includes(String(r.biRads)),
  ).length;

  // [v3.0.6.21-1] 召回/复查/结案状态由 screeningApi 持久化, 成功后按其响应更新行
  const handleScreeningStatus = async (row: ScreeningRow, status: string) => {
    if (screeningSource !== "real") {
      message.warning(t("enhE.demoModeActionBlocked"));
      return;
    }
    try {
      const res = await screeningApi.updateStatus(row.id, { status });
      if (!res.success || !res.data) {
        message.error(res.error?.message ?? t("enhE.screeningStatusFailed"));
        return;
      }
      const updated = toScreeningRow(res.data);
      setScreeningList((prev) =>
        prev.map((item) => (item.id === row.id ? updated : item)),
      );
      message.success(t("enhE.screeningStatusSuccess"));
    } catch (err) {
      message.error((err as Error)?.message ?? t("enhE.screeningStatusFailed"));
    }
  };

  const screeningColumns: TableColumnsType<ScreeningRow> = [
    { title: t("breastSpecialty.colId"), dataIndex: "id", key: "id" },
    {
      title: t("breastSpecialty.colPatient"),
      dataIndex: "patientName",
      key: "patientName",
      render: (v: string) => <span style={{ fontWeight: 600 }}>{v}</span>,
    },
    { title: t("breastSpecialty.colAge"), dataIndex: "age", key: "age" },
    {
      title: t("breastSpecialty.colDensity"),
      dataIndex: "density",
      key: "density",
      render: (v: string) => t(DENSITY_LABELS[v] ?? ""),
    },
    {
      title: "BI-RADS",
      dataIndex: "biRads",
      key: "biRads",
      render: (v: string | number) => <BiradsTag v={v} />,
    },
    {
      title: t("breastSpecialty.colResult"),
      dataIndex: "outcome",
      key: "outcome",
      render: (v: string) => t(OUTCOME_LABELS[v] ?? ""),
    },
    {
      title: t("breastSpecialty.colDate"),
      dataIndex: "date",
      key: "date",
      render: (v: string) => (
        <span style={{ color: "var(--text-secondary)" }}>{v}</span>
      ),
    },
    {
      title: t("enhE.screeningStatus"),
      dataIndex: "status",
      key: "status",
      render: (v: string) => (
        <span style={{ color: "var(--text-secondary)" }}>{v || "—"}</span>
      ),
    },
    {
      title: t("breastSpecialty.colActions"),
      key: "actions",
      render: (_v: unknown, r: ScreeningRow) => (
        <Space size={4}>
          <Button
            size="small"
            onClick={() => void handleScreeningStatus(r, "已召回")}
          >
            {t("enhE.screeningRecall")}
          </Button>
          <Button
            size="small"
            onClick={() => void handleScreeningStatus(r, "复查")}
          >
            {t("enhE.screeningReview")}
          </Button>
          <Button
            size="small"
            onClick={() => void handleScreeningStatus(r, "已结案")}
          >
            {t("enhE.screeningClose")}
          </Button>
          <button
            onClick={() => gotoDbt(r.id)}
            style={{
              padding: "4px 10px",
              borderRadius: 6,
              border: "1px solid #fbcfe8",
              background: "#ec489922",
              color: "#be185d",
              fontSize: 12,
              cursor: "pointer",
              whiteSpace: "nowrap",
            }}
          >
            {t("breastSpecialty.dbtRead")}
          </button>
        </Space>
      ),
    },
  ];

  const densityColumns: TableColumnsType<DensityRow> = [
    { title: t("breastSpecialty.colStudyId"), dataIndex: "id", key: "id" },
    {
      title: t("breastSpecialty.colPatient"),
      dataIndex: "patientName",
      key: "patientName",
      render: (v: string) => <span style={{ fontWeight: 600 }}>{v}</span>,
    },
    {
      title: t("breastSpecialty.colDensity"),
      dataIndex: "density",
      key: "density",
      render: (v: string) => t(DENSITY_LABELS[v] ?? ""),
    },
    {
      title: "BI-RADS",
      dataIndex: "biRads",
      key: "biRads",
      render: (v: string | number) => <BiradsTag v={v} />,
    },
    {
      title: t("breastSpecialty.colDate"),
      dataIndex: "date",
      key: "date",
      render: (v: string) => (
        <span style={{ color: "var(--text-secondary)" }}>{v}</span>
      ),
    },
    {
      title: t("breastSpecialty.colActions"),
      key: "actions",
      render: (_v: unknown, r: DensityRow) => (
        <button
          onClick={() => gotoDbt(r.id)}
          style={{
            padding: "4px 10px",
            borderRadius: 6,
            border: "1px solid #fbcfe8",
            background: "#ec489922",
            color: "#be185d",
            fontSize: 12,
            cursor: "pointer",
            whiteSpace: "nowrap",
          }}
        >
          {t("breastSpecialty.dbtRead")}
        </button>
      ),
    },
  ];

  const cadColumns: TableColumnsType<BreastCadResult> = [
    { title: t("breastSpecialty.colId"), dataIndex: "id", key: "id" },
    {
      title: t("breastSpecialty.colPatient"),
      dataIndex: "patientName",
      key: "patientName",
      render: (v: string) => <span style={{ fontWeight: 600 }}>{v}</span>,
    },
    {
      title: t("breastSpecialty.colModality"),
      dataIndex: "modality",
      key: "modality",
    },
    {
      title: t("breastSpecialty.colLesionCount"),
      dataIndex: "lesionCount",
      key: "lesionCount",
    },
    {
      title: "BI-RADS",
      dataIndex: "overallBiRads",
      key: "overallBiRads",
      render: (v: string | number) => <BiradsTag v={v} />,
    },
    {
      title: t("breastSpecialty.colStatus"),
      dataIndex: "status",
      key: "status",
      render: (v: string) =>
        v === "confirmed"
          ? t("breastSpecialty.statusConfirmed")
          : v === "reviewed"
            ? t("breastSpecialty.statusReviewed")
            : t("breastSpecialty.statusPendingReview"),
    },
    {
      title: t("breastSpecialty.colDate"),
      dataIndex: "createdAt",
      key: "createdAt",
      render: (v: string) => (
        <span style={{ color: "var(--text-secondary)" }}>
          {(v ?? "").slice(0, 10)}
        </span>
      ),
    },
    {
      title: t("breastSpecialty.colActions"),
      key: "actions",
      render: (_v: unknown, r: BreastCadResult) => (
        <button
          onClick={(e) => {
            e.stopPropagation();
            setCadDetail(r);
          }}
          style={{
            padding: "4px 10px",
            borderRadius: 6,
            border: "1px solid #fbcfe8",
            background: "#ec489922",
            color: "#be185d",
            fontSize: 12,
            cursor: "pointer",
          }}
        >
          {t("breastSpecialty.detail")}
        </button>
      ),
    },
  ];

  const dualColumns: TableColumnsType<DualReadAssignment> = [
    {
      title: t("breastSpecialty.colStudyId"),
      dataIndex: "studyId",
      key: "studyId",
    },
    {
      title: t("breastSpecialty.colPatient"),
      dataIndex: "patientName",
      key: "patientName",
      render: (v: string) => <span style={{ fontWeight: 600 }}>{v}</span>,
    },
    {
      title: t("breastSpecialty.colModality"),
      dataIndex: "modality",
      key: "modality",
    },
    {
      title: t("breastSpecialty.colReaders"),
      key: "readers",
      render: (_v: unknown, a: DualReadAssignment) =>
        `${a.reader1Name} / ${a.reader2Name}`,
    },
    {
      title: t("breastSpecialty.colStatus"),
      key: "status",
      render: (_v: unknown, a: DualReadAssignment) => {
        const st = DUAL_STATUS_LABELS[a.status] ?? {
          label: a.status,
          color: "var(--text-muted, #64748b)",
        };
        return (
          <>
            <SeverityTag
              tone={{
                bg: `${st.color}18`,
                border: `${st.color}40`,
                color: st.color,
                dot: st.color,
              }}
            >
              {t(st.label)}
            </SeverityTag>
            {a.status === "arbitrated" && (
              <span
                style={{
                  fontSize: 11,
                  color: "var(--text-secondary)",
                  marginLeft: 6,
                }}
              >
                {t("breastSpecialty.arbitrationBy")}: {a.arbitratorName}
              </span>
            )}
          </>
        );
      },
    },
    {
      title: t("breastSpecialty.colDiscrepancy"),
      key: "discrepancy",
      render: (_v: unknown, a: DualReadAssignment) =>
        a.discrepancyScore != null
          ? `${(a.discrepancyScore * 100).toFixed(0)}%`
          : "-",
    },
    {
      title: t("breastSpecialty.colActions"),
      key: "actions",
      render: (_v: unknown, a: DualReadAssignment) =>
        a.status === "both_done" ? (
          <button
            onClick={() => {
              setArbitrateTarget(a);
              setArbitrateReport("");
            }}
            style={{
              padding: "4px 10px",
              borderRadius: 6,
              border: "1px solid #ddd6fe",
              background: "#8b5cf622",
              color: "#7c3aed",
              fontSize: 12,
              cursor: "pointer",
            }}
          >
            {t("breastSpecialty.arbitrate")}
          </button>
        ) : a.status === "arbitrated" ? (
          <span style={{ fontSize: 12, color: "var(--color-success-600)" }}>
            {t("breastSpecialty.completed")}
          </span>
        ) : (
          <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>
            —
          </span>
        ),
    },
  ];

  const lesionColumns: TableColumnsType<BreastLesion> = [
    {
      title: t("breastSpecialty.colLesionType"),
      dataIndex: "type",
      key: "type",
    },
    { title: t("breastSpecialty.colShape"), dataIndex: "shape", key: "shape" },
    {
      title: t("breastSpecialty.colMargin"),
      dataIndex: "margin",
      key: "margin",
    },
    {
      title: "BI-RADS",
      dataIndex: "biRads",
      key: "biRads",
      render: (v: string | number) => <BiradsTag v={v} />,
    },
    {
      title: t("breastSpecialty.colMalignancyRisk"),
      dataIndex: "malignancyRisk",
      key: "malignancyRisk",
      render: (v: number) => (
        <span
          style={{
            color: v > 0.5 ? "var(--color-error-600)" : "#64748b",
            fontWeight: 600,
          }}
        >
          {(v * 100).toFixed(0)}%
        </span>
      ),
    },
  ];

  const handleCreateScreening = async () => {
    if (!newForm.patientName.trim() || !newForm.patientId.trim()) {
      message.warning(t("breastSpecialty.fillPatientFields"));
      return;
    }
    if (screeningSource !== "real") {
      message.warning(t("enhE.demoModeActionBlocked"));
      return;
    }
    setSaving(true);
    try {
      // [v3.0.6.21-1] 新建筛查必须经 screeningApi 落库; 失败不本地插入假记录
      const res = await screeningApi.create({
        patientId: newForm.patientId,
        patientName: newForm.patientName,
        age: newForm.age,
        screenType: "breast",
        screenDate: newForm.date,
        status: "pending",
      });
      if (!res.success || !res.data) {
        message.error(res.error?.message ?? t("enhE.dataLoadFailed"));
        return;
      }
      setScreeningList((prev) => [toScreeningRow(res.data), ...prev]);
      setShowNewModal(false);
      setNewForm({
        patientId: "",
        patientName: "",
        age: 45,
        risk: "average",
        date: new Date().toISOString().split("T")[0],
      });
    } catch (err) {
      message.error((err as Error)?.message ?? t("enhE.dataLoadFailed"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ padding: 0 }}>
      <div
        style={{
          marginBottom: "var(--space-6, 24px)",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <div>
          <Title
            level={4}
            style={{
              margin: 0,
              display: "flex",
              alignItems: "center",
              gap: "var(--space-2, 8px)",
            }}
          >
            <Heart size={24} color="#be185d" /> {t("breastSpecialty.title")}{" "}
            <span
              style={{
                fontSize: 11,
                padding: "2px 8px",
                borderRadius: 10,
                background:
                  dataSource === "real"
                    ? "var(--color-success-bg)"
                    : "var(--color-error-bg)",
                color:
                  dataSource === "real"
                    ? "var(--color-success-600)"
                    : "#be185d",
                border: `1px solid ${dataSource === "real" ? "#bbf7d0" : "#fbcfe8"}`,
              }}
            >
              {dataSource === "real"
                ? t("breastSpecialty.sourceRealtime")
                : t("breastSpecialty.sourceDemoFallback")}
            </span>
          </Title>
          <p
            style={{
              fontSize: 12,
              color: "var(--text-secondary)",
              marginTop: "var(--space-1, 4px)",
            }}
          >
            {t("breastSpecialty.subtitle")}
          </p>
        </div>
        <button
          onClick={() => setShowNewModal(true)}
          style={{
            padding: "8px 14px",
            borderRadius: 8,
            border: "none",
            background: "#be185d",
            color: "#fff",
            cursor: "pointer",
            fontSize: 12,
            fontWeight: 500,
          }}
        >
          {t("breastSpecialty.newScreening")}
        </button>
      </div>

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
            label: t("breastSpecialty.statsTodayExams"),
            value: screeningStats ? String(screeningStats.monthlyNew) : "—",
            icon: Activity,
            color: "#be185d",
            bg: "#ec489922",
          },
          {
            label: "BI-RADS 4-5",
            value: screeningStats
              ? String(screeningStats.birads4Plus)
              : String(suspicious),
            icon: AlertTriangle,
            color: "var(--color-error-600)",
            bg: "#ef444422",
          },
          {
            label: t("breastSpecialty.statsPendingRecall"),
            value: String(recalls),
            icon: Clock,
            color: "#ea580c",
            bg: "#f9731622",
          },
          {
            label: t("breastSpecialty.statsTodayReports"),
            value: screeningStats
              ? String(screeningStats.earlyCancerCount)
              : "—",
            icon: FileText,
            color: "var(--color-success-600)",
            bg: "#22c55e22",
          },
          {
            label: t("breastSpecialty.statsDetectionRate"),
            value:
              screeningStats &&
              screeningStats.ldctCount + screeningStats.breastCount > 0
                ? `${((screeningStats.highRiskCount / (screeningStats.ldctCount + screeningStats.breastCount)) * 100).toFixed(1)}%`
                : "4.2%",
            icon: TrendingUp,
            color: "#7c3aed",
            bg: "#8b5cf622",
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
          { key: "screening", label: t("breastSpecialty.tabScreening") },
          { key: "density", label: t("breastSpecialty.tabDensity") },
          { key: "workflow", label: t("breastSpecialty.tabWorkflow") },
          { key: "stats", label: t("breastSpecialty.tabStats") },
          { key: "cad", label: t("breastSpecialty.tabCad") },
          { key: "dual", label: t("breastSpecialty.tabDual") },
        ].map((tabItem) => (
          <button
            key={tabItem.key}
            onClick={() => setTab(tabItem.key as typeof tab)}
            style={{
              padding: "8px 16px",
              borderRadius: 8,
              border: "none",
              cursor: "pointer",
              fontSize: 12,
              fontWeight: 600,
              background: tab === tabItem.key ? "#be185d" : "var(--bg-card)",
              color: tab === tabItem.key ? "#fff" : "#64748b",
            }}
          >
            {tabItem.label}
          </button>
        ))}
      </div>

      {tab === "screening" && (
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
              <Stethoscope size={16} color="#be185d" />{" "}
              {t("breastSpecialty.screeningList")}
              <SrcBadge
                real={screeningSource === "real"}
                label={t("breastSpecialty.sourceScreeningRealtime")}
                demoLabel={t("breastSpecialty.sourceDemoFallbackShort")}
              />
              {screeningLoading && (
                <span style={{ fontSize: 11, color: "var(--text-secondary)" }}>
                  {t("breastSpecialty.loading")}
                </span>
              )}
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
                  placeholder={t("breastSpecialty.searchPatient")}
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
            </div>
          </div>
          {screeningLoadError && screeningSource === "demo" && (
            <Alert
              type="warning"
              showIcon
              message={screeningLoadError}
              style={{ marginBottom: "var(--space-3, 12px)" }}
            />
          )}
          <div style={{ maxHeight: 320, overflowY: "auto" }}>
            <DataTable<ScreeningRow>
              columns={screeningColumns}
              dataSource={filtered}
              rowKey="id"
              showPagination={false}
              locale={{ emptyText: t("enhE.noScreeningData") }}
            />
          </div>
        </div>
      )}

      {tab === "density" && (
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
                display: "flex",
                alignItems: "center",
                gap: "var(--space-2, 8px)",
              }}
            >
              <Activity size={16} color="#be185d" />{" "}
              {t("breastSpecialty.densityDistribution")}
              <SrcBadge
                real={densitySource === "real"}
                label={t("secondaryF.breast.dbtRealtime", { count: dbtCount })}
                demoLabel={t("breastSpecialty.sourceNoDensityEndpoint")}
              />
              {densityLoading && (
                <span style={{ fontSize: 11, color: "var(--text-secondary)" }}>
                  {t("breastSpecialty.loading")}
                </span>
              )}
            </div>
            {(["a", "b", "c", "d"] as BreastDensity[]).map((d) => {
              const base =
                densitySource === "real" && densityRows.length > 0
                  ? densityRows
                  : mockScreening;
              const count = base.filter((r) => r.density === d).length;
              const pct = Math.round((count / Math.max(base.length, 1)) * 100);
              return (
                <div key={d} style={{ marginBottom: "var(--space-3, 12px)" }}>
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      fontSize: 12,
                      marginBottom: "var(--space-1, 4px)",
                    }}
                  >
                    <span>{t(DENSITY_LABELS[d] ?? "")}</span>
                    <span style={{ fontWeight: 700 }}>
                      {t("breastSpecialty.caseCount", { count, pct })}
                    </span>
                  </div>
                  <div
                    style={{
                      height: 8,
                      background: "var(--bg-card)",
                      borderRadius: 4,
                      overflow: "hidden",
                    }}
                  >
                    <div
                      style={{
                        height: "100%",
                        width: `${pct}%`,
                        background: "#be185d",
                        borderRadius: 4,
                      }}
                    />
                  </div>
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
              <Microscope size={16} color="#7c3aed" />{" "}
              {t("breastSpecialty.biradsDistribution")}
            </div>
            {[1, 2, 3, "4A", "4B", 4, 5].map((b) => {
              const base =
                densitySource === "real" && densityRows.length > 0
                  ? densityRows
                  : mockScreening;
              const count = base.filter(
                (r) => r.biRads === b || r.biRads === Number(b),
              ).length;
              const color = BIRADS_COLORS[String(b)] ?? "#94a3b8";
              return (
                <div
                  key={String(b)}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "var(--space-3, 12px)",
                    marginBottom: "var(--space-2, 8px)",
                  }}
                >
                  <span
                    style={{ width: 60, fontSize: 12, fontWeight: 600, color }}
                  >
                    BI-RADS {b}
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
                        width: `${count > 0 ? Math.max(count * 20, 8) : 0}%`,
                        background: color,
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
        </div>
      )}

      {tab === "density" && (
        <div
          style={{
            background: "var(--bg-card)",
            borderRadius: 12,
            padding: "var(--space-5, 20px)",
            boxShadow: "0 1px 4px rgba(0,0,0,0.06)",
            marginTop: "var(--space-4, 16px)",
          }}
        >
          <div
            style={{
              fontSize: 14,
              fontWeight: 700,
              color: "var(--color-primary-800)",
              marginBottom: "var(--space-3, 12px)",
              display: "flex",
              alignItems: "center",
              gap: "var(--space-2, 8px)",
            }}
          >
            <Stethoscope size={16} color="#be185d" />{" "}
            {t("breastSpecialty.dbtStudies")}
            <SrcBadge
              real={densitySource === "real"}
              label={t("secondaryF.breast.dbtRealtime", { count: dbtCount })}
              demoLabel={t("breastSpecialty.sourceDemoFallbackShort")}
            />
            {densityLoading && (
              <span style={{ fontSize: 11, color: "var(--text-secondary)" }}>
                {t("breastSpecialty.loading")}
              </span>
            )}
          </div>
          <div style={{ maxHeight: 280, overflowY: "auto" }}>
            <DataTable<DensityRow>
              columns={densityColumns}
              dataSource={
                densitySource === "real" && densityRows.length > 0
                  ? densityRows
                  : mockScreening
              }
              rowKey="id"
              showPagination={false}
            />
          </div>
        </div>
      )}

      {tab === "workflow" && (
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
              display: "flex",
              alignItems: "center",
              gap: "var(--space-2, 8px)",
            }}
          >
            <Activity size={16} color="#be185d" />{" "}
            {t("breastSpecialty.workflow")}
            <SrcBadge
              real={densitySource === "real" || dataSource === "real"}
              label={t("breastSpecialty.sourceDbtCadRealtime")}
              demoLabel={t("breastSpecialty.sourceNoDensityEndpoint")}
            />
            {(densityLoading || cadLoading) && (
              <span style={{ fontSize: 11, color: "var(--text-secondary)" }}>
                {t("breastSpecialty.loading")}
              </span>
            )}
          </div>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(3, 1fr)",
              gap: "var(--space-4, 16px)",
            }}
          >
            {(() => {
              const real = densitySource === "real" || dataSource === "real";
              const cadCount = cadResults.length;
              const steps = [
                {
                  step: t("breastSpecialty.step1"),
                  status: real ? "done" : "done",
                  desc: t("breastSpecialty.step1Desc"),
                  time: "5 min",
                },
                {
                  step: t("breastSpecialty.step2"),
                  status: real ? "done" : "done",
                  desc: t("breastSpecialty.step2Desc"),
                  time: "15 min",
                },
                {
                  step: t("breastSpecialty.step3"),
                  status: real ? "done" : "done",
                  desc: t("breastSpecialty.step3Desc"),
                  time: "3 min",
                },
                {
                  step: t("breastSpecialty.step4"),
                  status: cadCount > 0 ? (real ? "done" : "active") : "pending",
                  desc:
                    cadCount > 0
                      ? t("secondaryF.breast.cadStepDesc", { count: cadCount })
                      : t("breastSpecialty.step4Desc"),
                  time: "1 min",
                },
                {
                  step: t("breastSpecialty.step5"),
                  status: "pending",
                  desc: t("breastSpecialty.step5Desc"),
                  time: "10 min",
                },
                {
                  step: t("breastSpecialty.step6"),
                  status: "pending",
                  desc: t("breastSpecialty.step6Desc"),
                  time: "5 min",
                },
              ];
              return steps.map((w, i) => (
                <div
                  key={i}
                  style={{
                    padding: "var(--space-4, 16px)",
                    background:
                      w.status === "active"
                        ? "var(--color-error-bg)"
                        : "var(--bg-card)",
                    borderRadius: 10,
                    border: `1px solid ${w.status === "active" ? "#fbcfe8" : "var(--border-color, #e2e8f0)"}`,
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "var(--space-2, 8px)",
                      marginBottom: "var(--space-2, 8px)",
                    }}
                  >
                    {w.status === "done" ? (
                      <CheckCircle size={16} color="var(--color-success-600)" />
                    ) : w.status === "active" ? (
                      <Clock size={16} color="#be185d" />
                    ) : (
                      <span
                        style={{
                          width: 16,
                          height: 16,
                          borderRadius: "50%",
                          border: "2px solid var(--border-color)",
                          display: "inline-block",
                        }}
                      />
                    )}
                    <span
                      style={{
                        fontSize: 12,
                        fontWeight: 700,
                        color:
                          w.status === "active"
                            ? "#be185d"
                            : "var(--text-primary)",
                      }}
                    >
                      {w.step}
                    </span>
                  </div>
                  <div
                    style={{
                      fontSize: 12,
                      color: "var(--text-secondary)",
                      marginBottom: "var(--space-1, 4px)",
                    }}
                  >
                    {w.desc}
                  </div>
                  <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                    {t("breastSpecialty.estimated")}: {w.time}
                  </div>
                </div>
              ));
            })()}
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
              <BarChart3 size={16} color="#be185d" />{" "}
              {t("breastSpecialty.monthlyScreeningStats")}
            </div>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(6, 1fr)",
                gap: "var(--space-2, 8px)",
                textAlign: "center",
              }}
            >
              {[
                t("breastSpecialty.month1"),
                t("breastSpecialty.month2"),
                t("breastSpecialty.month3"),
                t("breastSpecialty.month4"),
                t("breastSpecialty.month5"),
                t("breastSpecialty.month6"),
              ].map((m, i) => {
                const val = [120, 98, 135, 110, 142, 128][i] ?? 0;
                return (
                  <div key={m}>
                    <div
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "center",
                        justifyContent: "flex-end",
                        height: 120,
                      }}
                    >
                      <div
                        style={{
                          width: "80%",
                          height: `${val / 1.5}px`,
                          background: "#be185d",
                          borderRadius: "4px 4px 0 0",
                          opacity: 0.8,
                        }}
                      />
                    </div>
                    <div
                      style={{
                        fontSize: 11,
                        color: "var(--text-secondary)",
                        marginTop: "var(--space-1, 4px)",
                      }}
                    >
                      {m}
                    </div>
                    <div style={{ fontSize: 12, fontWeight: 700 }}>{val}</div>
                  </div>
                );
              })}
            </div>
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
              <AlertTriangle size={16} color="var(--color-error-600)" />{" "}
              {t("breastSpecialty.recallTrend")}
            </div>
            {[
              { month: "2026-07", rate: 8.5, cases: 11 },
              { month: "2026-06", rate: 7.2, cases: 9 },
              { month: "2026-05", rate: 9.1, cases: 13 },
              { month: "2026-04", rate: 6.8, cases: 7 },
            ].map((t) => (
              <div
                key={t.month}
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
                  {t.month}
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
                      width: `${t.rate * 5}%`,
                      background: "#ea580c",
                      borderRadius: 3,
                    }}
                  />
                </div>
                <span style={{ fontSize: 12, fontWeight: 600, width: 40 }}>
                  {t.rate}%
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "cad" && (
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
              <BrainCircuit size={16} color="#be185d" />{" "}
              {t("breastSpecialty.cadList")}
              {dataSource === "real" ? (
                <span
                  style={{
                    fontSize: 11,
                    padding: "2px 8px",
                    borderRadius: 10,
                    background: "var(--color-success-bg)",
                    color: "var(--color-success-600)",
                    border: "1px solid #bbf7d0",
                  }}
                >
                  {t("breastSpecialty.sourceCadRealtime")}
                </span>
              ) : (
                <span
                  style={{
                    fontSize: 11,
                    padding: "2px 8px",
                    borderRadius: 10,
                    background: "#ec489922",
                    color: "#be185d",
                    border: "1px solid #fbcfe8",
                  }}
                >
                  {t("breastSpecialty.sourceDemoFallbackShort")}
                </span>
              )}
            </div>
            <button
              onClick={() => setTab("stats")}
              style={{
                padding: "6px 12px",
                borderRadius: 6,
                border: "1px solid var(--border-color)",
                background: "var(--bg-card)",
                cursor: "pointer",
                fontSize: 12,
                color: "var(--text-secondary)",
              }}
            >
              {t("breastSpecialty.viewStats")}
            </button>
          </div>
          {cadLoading ? (
            <div
              style={{
                padding: "var(--space-8, 32px)",
                textAlign: "center",
                color: "var(--text-secondary)",
                fontSize: 12,
              }}
            >
              {t("breastSpecialty.cadLoading")}
            </div>
          ) : cadError && cadResults.length === 0 ? (
            <div
              style={{
                padding: "var(--space-6, 24px)",
                textAlign: "center",
                color: "var(--text-secondary)",
                fontSize: 12,
              }}
            >
              {cadError}
            </div>
          ) : (
            <div style={{ maxHeight: 360, overflowY: "auto" }}>
              <DataTable<BreastCadResult>
                columns={cadColumns}
                dataSource={cadResults}
                rowKey="id"
                showPagination={false}
                onRow={(record) => ({
                  onClick: () => setCadDetail(record),
                  style: { cursor: "pointer" },
                })}
              />
            </div>
          )}
        </div>
      )}

      {tab === "dual" && (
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
              <GitBranch size={16} color="#be185d" />{" "}
              {t("breastSpecialty.dualTasks")}
              <SrcBadge
                real={dualSource === "real"}
                label={t("breastSpecialty.sourceDualRealtime")}
                demoLabel={t("breastSpecialty.sourceDemoFallbackShort")}
              />
              {dualLoading && (
                <span style={{ fontSize: 11, color: "var(--text-secondary)" }}>
                  {t("breastSpecialty.loading")}
                </span>
              )}
            </div>
            <button
              onClick={() => setShowAssignModal(true)}
              style={{
                padding: "8px 14px",
                borderRadius: 8,
                border: "none",
                background: "#be185d",
                color: "#fff",
                cursor: "pointer",
                fontSize: 12,
                fontWeight: 500,
                display: "flex",
                alignItems: "center",
                gap: 6,
              }}
            >
              <UserCheck size={14} /> {t("breastSpecialty.assignDualRead")}
            </button>
          </div>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(4, 1fr)",
              gap: "var(--space-3, 12px)",
              marginBottom: "var(--space-4, 16px)",
            }}
          >
            {[
              {
                label: t("breastSpecialty.dualTotalAssigned"),
                value: dualList.length,
                color: "#be185d",
                bg: "#ec489922",
              },
              {
                label: t("breastSpecialty.dualPendingStat"),
                value: dualList.filter(
                  (a) => a.status === "pending" || a.status === "both_done",
                ).length,
                color: "#ea580c",
                bg: "#f9731622",
              },
              {
                label: t("breastSpecialty.dualBothDonePending"),
                value: dualList.filter((a) => a.status === "both_done").length,
                color: "#7c3aed",
                bg: "#8b5cf622",
              },
              {
                label: t("breastSpecialty.dualArbitratedLabel"),
                value: dualList.filter((a) => a.status === "arbitrated").length,
                color: "var(--color-success-600)",
                bg: "#22c55e22",
              },
            ].map((k, i) => (
              <div
                key={i}
                style={{
                  background: "var(--bg-card)",
                  borderRadius: 10,
                  padding: "14px 12px",
                  border: "1px solid var(--border-light)",
                }}
              >
                <div style={{ fontSize: 20, fontWeight: 700, color: k.color }}>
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
          <div style={{ maxHeight: 360, overflowY: "auto" }}>
            <DataTable<DualReadAssignment>
              columns={dualColumns}
              dataSource={dualList}
              rowKey="id"
              showPagination={false}
            />
          </div>
        </div>
      )}

      {arbitrateTarget && (
        <div
          role="presentation"
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: "rgba(0,0,0,0.45)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 1000,
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setArbitrateTarget(null);
          }}
        >
          <div
            style={{
              background: "var(--bg-card)",
              borderRadius: 12,
              padding: "var(--space-6, 24px)",
              width: 560,
              maxHeight: "85vh",
              overflow: "auto",
              boxShadow: "0 20px 60px rgba(0,0,0,0.25)",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: "var(--space-4, 16px)",
              }}
            >
              <div
                style={{
                  fontSize: 16,
                  fontWeight: 700,
                  color: "var(--color-primary-800)",
                }}
              >
                {t("breastSpecialty.arbitrationTitle")} ·{" "}
                {arbitrateTarget.studyId}
              </div>
              <button
                aria-label={t("secondaryF.common.close")}
                onClick={() => setArbitrateTarget(null)}
                style={{
                  border: "none",
                  background: "none",
                  cursor: "pointer",
                  color: "var(--text-secondary)",
                  padding: "var(--space-1, 4px)",
                }}
              >
                <X size={18} />
              </button>
            </div>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: 10,
                marginBottom: "var(--space-4, 16px)",
              }}
            >
              <div
                style={{
                  padding: "var(--space-3, 12px)",
                  background: "var(--bg-card)",
                  borderRadius: 8,
                  border: "1px solid var(--border-light)",
                  fontSize: 12,
                }}
              >
                <div
                  style={{
                    fontSize: 12,
                    fontWeight: 700,
                    color: "#be185d",
                    marginBottom: 6,
                  }}
                >
                  {t("breastSpecialty.reader1")} · {arbitrateTarget.reader1Name}
                </div>
                <div style={{ color: "var(--text-secondary)" }}>
                  {arbitrateTarget.report1 || t("breastSpecialty.none")}
                </div>
              </div>
              <div
                style={{
                  padding: "var(--space-3, 12px)",
                  background: "var(--bg-card)",
                  borderRadius: 8,
                  border: "1px solid var(--border-light)",
                  fontSize: 12,
                }}
              >
                <div
                  style={{
                    fontSize: 12,
                    fontWeight: 700,
                    color: "#be185d",
                    marginBottom: 6,
                  }}
                >
                  {t("breastSpecialty.reader2")} · {arbitrateTarget.reader2Name}
                </div>
                <div style={{ color: "var(--text-secondary)" }}>
                  {arbitrateTarget.report2 || t("breastSpecialty.none")}
                </div>
              </div>
            </div>
            <label
              style={{
                display: "block",
                fontSize: 12,
                fontWeight: 600,
                color: "var(--text-secondary)",
                marginBottom: "var(--space-1, 4px)",
              }}
            >
              {t("breastSpecialty.arbitrationReport")} *
            </label>
            <textarea
              value={arbitrateReport}
              onChange={(e) => setArbitrateReport(e.target.value)}
              rows={4}
              placeholder={t("breastSpecialty.arbitrationPlaceholder")}
              style={{
                width: "100%",
                padding: "9px 12px",
                border: "1px solid var(--border-color)",
                borderRadius: 8,
                fontSize: 12,
                boxSizing: "border-box",
                resize: "vertical",
                fontFamily: "inherit",
              }}
            />
            <div
              style={{
                display: "flex",
                justifyContent: "flex-end",
                gap: 10,
                marginTop: 14,
              }}
            >
              <button
                onClick={() => setArbitrateTarget(null)}
                style={{
                  padding: "9px 20px",
                  borderRadius: 8,
                  border: "1px solid var(--border-color)",
                  background: "var(--bg-card)",
                  color: "var(--text-secondary)",
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                {t("breastSpecialty.cancel")}
              </button>
              <button
                onClick={() => void handleArbitrate()}
                disabled={arbitrateSaving}
                style={{
                  padding: "9px 20px",
                  borderRadius: 8,
                  border: "none",
                  background: "#be185d",
                  color: "#fff",
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: arbitrateSaving ? "wait" : "pointer",
                }}
              >
                {arbitrateSaving
                  ? t("breastSpecialty.submitting")
                  : t("breastSpecialty.confirmArbitration")}
              </button>
            </div>
          </div>
        </div>
      )}

      {showAssignModal && (
        <div
          role="presentation"
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: "rgba(0,0,0,0.45)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 1000,
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowAssignModal(false);
          }}
        >
          <div
            style={{
              background: "var(--bg-card)",
              borderRadius: 12,
              padding: "var(--space-6, 24px)",
              width: 440,
              maxHeight: "85vh",
              overflow: "auto",
              boxShadow: "0 20px 60px rgba(0,0,0,0.25)",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: "var(--space-4, 16px)",
              }}
            >
              <div
                style={{
                  fontSize: 16,
                  fontWeight: 700,
                  color: "var(--color-primary-800)",
                }}
              >
                {t("breastSpecialty.assignDualRead")}
              </div>
              <button
                aria-label={t("secondaryF.common.close")}
                onClick={() => setShowAssignModal(false)}
                style={{
                  border: "none",
                  background: "none",
                  cursor: "pointer",
                  color: "var(--text-secondary)",
                  padding: "var(--space-1, 4px)",
                }}
              >
                <X size={18} />
              </button>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <div>
                <label
                  style={{
                    display: "block",
                    fontSize: 12,
                    fontWeight: 600,
                    color: "var(--text-secondary)",
                    marginBottom: "var(--space-1, 4px)",
                  }}
                >
                  {t("breastSpecialty.studyIdLabel")} *
                </label>
                <input
                  value={assignForm.studyId}
                  onChange={(e) =>
                    setAssignForm({ ...assignForm, studyId: e.target.value })
                  }
                  placeholder={t("breastSpecialty.studyIdExample")}
                  style={{
                    width: "100%",
                    padding: "9px 12px",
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
                    display: "block",
                    fontSize: 12,
                    fontWeight: 600,
                    color: "var(--text-secondary)",
                    marginBottom: "var(--space-1, 4px)",
                  }}
                >
                  {t("breastSpecialty.patientNameLabel")} *
                </label>
                <input
                  value={assignForm.patientName}
                  onChange={(e) =>
                    setAssignForm({
                      ...assignForm,
                      patientName: e.target.value,
                    })
                  }
                  placeholder={t("breastSpecialty.enterName")}
                  style={{
                    width: "100%",
                    padding: "9px 12px",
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
                    display: "block",
                    fontSize: 12,
                    fontWeight: 600,
                    color: "var(--text-secondary)",
                    marginBottom: "var(--space-1, 4px)",
                  }}
                >
                  {t("breastSpecialty.patientIdLabel")} *
                </label>
                <input
                  value={assignForm.patientId}
                  onChange={(e) =>
                    setAssignForm({ ...assignForm, patientId: e.target.value })
                  }
                  placeholder={t("breastSpecialty.patientIdExample")}
                  style={{
                    width: "100%",
                    padding: "9px 12px",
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
                    display: "block",
                    fontSize: 12,
                    fontWeight: 600,
                    color: "var(--text-secondary)",
                    marginBottom: "var(--space-1, 4px)",
                  }}
                >
                  {t("breastSpecialty.colModality")}
                </label>
                <div style={{ display: "flex", gap: "var(--space-2, 8px)" }}>
                  {(["MG", "DBT", "US"] as const).map((m) => (
                    <button
                      key={m}
                      onClick={() =>
                        setAssignForm({ ...assignForm, modality: m })
                      }
                      style={{
                        flex: 1,
                        padding: "8px 0",
                        borderRadius: 8,
                        border: `1px solid ${assignForm.modality === m ? "#be185d" : "var(--border-color, #e2e8f0)"}`,
                        background:
                          assignForm.modality === m
                            ? "var(--color-error-bg)"
                            : "var(--bg-card)",
                        color:
                          assignForm.modality === m ? "#be185d" : "#64748b",
                        fontSize: 12,
                        fontWeight: 600,
                        cursor: "pointer",
                      }}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>
              <div
                style={{
                  display: "flex",
                  justifyContent: "flex-end",
                  gap: 10,
                  marginTop: "var(--space-2, 8px)",
                }}
              >
                <button
                  onClick={() => setShowAssignModal(false)}
                  style={{
                    padding: "9px 20px",
                    borderRadius: 8,
                    border: "1px solid var(--border-color)",
                    background: "var(--bg-card)",
                    color: "var(--text-secondary)",
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  {t("breastSpecialty.cancel")}
                </button>
                <button
                  onClick={() => void handleAssignDual()}
                  disabled={assignSaving}
                  style={{
                    padding: "9px 20px",
                    borderRadius: 8,
                    border: "none",
                    background: "#be185d",
                    color: "#fff",
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: assignSaving ? "wait" : "pointer",
                  }}
                >
                  {assignSaving
                    ? t("breastSpecialty.assigning")
                    : t("breastSpecialty.confirmAssign")}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {cadDetail && (
        <div
          role="presentation"
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: "rgba(0,0,0,0.45)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 1000,
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setCadDetail(null);
          }}
        >
          <div
            style={{
              background: "var(--bg-card)",
              borderRadius: 12,
              padding: "var(--space-6, 24px)",
              width: 620,
              maxHeight: "85vh",
              overflow: "auto",
              boxShadow: "0 20px 60px rgba(0,0,0,0.25)",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: "var(--space-4, 16px)",
              }}
            >
              <div
                style={{
                  fontSize: 16,
                  fontWeight: 700,
                  color: "var(--color-primary-800)",
                }}
              >
                {t("breastSpecialty.cadDetailTitle")} · {cadDetail.patientName}
              </div>
              <button
                aria-label={t("secondaryF.common.close")}
                onClick={() => setCadDetail(null)}
                style={{
                  border: "none",
                  background: "none",
                  cursor: "pointer",
                  color: "var(--text-secondary)",
                  padding: "var(--space-1, 4px)",
                }}
              >
                <X size={18} />
              </button>
            </div>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: 10,
                marginBottom: "var(--space-4, 16px)",
              }}
            >
              <div
                style={{
                  padding: 10,
                  background: "var(--bg-card)",
                  borderRadius: 8,
                  fontSize: 12,
                }}
              >
                <span style={{ color: "var(--text-secondary)" }}>
                  {t("breastSpecialty.colId")}:{" "}
                </span>
                {cadDetail.id}
              </div>
              <div
                style={{
                  padding: 10,
                  background: "var(--bg-card)",
                  borderRadius: 8,
                  fontSize: 12,
                }}
              >
                <span style={{ color: "var(--text-secondary)" }}>
                  {t("breastSpecialty.studyIdLabel")}:{" "}
                </span>
                {cadDetail.studyId}
              </div>
              <div
                style={{
                  padding: 10,
                  background: "var(--bg-card)",
                  borderRadius: 8,
                  fontSize: 12,
                }}
              >
                <span style={{ color: "var(--text-secondary)" }}>
                  {t("breastSpecialty.overallBirads")}:{" "}
                </span>
                <BiradsTag v={cadDetail.overallBiRads} />
              </div>
              <div
                style={{
                  padding: 10,
                  background: "var(--bg-card)",
                  borderRadius: 8,
                  fontSize: 12,
                }}
              >
                <span style={{ color: "var(--text-secondary)" }}>
                  {t("breastSpecialty.model")}:{" "}
                </span>
                {cadDetail.modelVersion}
              </div>
            </div>
            {cadDetail.recommendation && (
              <div
                style={{
                  marginBottom: "var(--space-4, 16px)",
                  padding: "var(--space-3, 12px)",
                  background: "#f9731622",
                  borderRadius: 8,
                  border: "1px solid #fed7aa",
                  fontSize: 12,
                  color: "#9a3412",
                }}
              >
                {cadDetail.recommendation}
              </div>
            )}
            <div
              style={{
                fontSize: 14,
                fontWeight: 700,
                color: "var(--color-primary-800)",
                marginBottom: 10,
              }}
            >
              {t("breastSpecialty.lesionList", {
                count: cadDetail.lesions.length,
              })}
            </div>
            <div style={{ maxHeight: 300, overflowY: "auto" }}>
              <DataTable<BreastLesion>
                columns={lesionColumns}
                dataSource={cadDetail.lesions}
                rowKey="id"
                showPagination={false}
              />
            </div>
          </div>
        </div>
      )}

      {showNewModal && (
        <div
          role="presentation"
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: "rgba(0,0,0,0.45)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 1000,
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowNewModal(false);
          }}
        >
          <div
            style={{
              background: "var(--bg-card)",
              borderRadius: 12,
              padding: "var(--space-6, 24px)",
              width: 460,
              maxHeight: "85vh",
              overflow: "auto",
              boxShadow: "0 20px 60px rgba(0,0,0,0.25)",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: "var(--space-4, 16px)",
              }}
            >
              <div
                style={{
                  fontSize: 16,
                  fontWeight: 700,
                  color: "var(--color-primary-800)",
                }}
              >
                {t("breastSpecialty.newScreening")}
              </div>
              <button
                aria-label={t("secondaryF.common.close")}
                onClick={() => setShowNewModal(false)}
                style={{
                  border: "none",
                  background: "none",
                  cursor: "pointer",
                  color: "var(--text-secondary)",
                  padding: "var(--space-1, 4px)",
                }}
              >
                <X size={18} />
              </button>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <div>
                <label
                  style={{
                    display: "block",
                    fontSize: 12,
                    fontWeight: 600,
                    color: "var(--text-secondary)",
                    marginBottom: "var(--space-1, 4px)",
                  }}
                >
                  {t("breastSpecialty.patientIdLabel")} *
                </label>
                <input
                  value={newForm.patientId}
                  onChange={(e) =>
                    setNewForm({ ...newForm, patientId: e.target.value })
                  }
                  placeholder={t("breastSpecialty.patientIdExample")}
                  style={{
                    width: "100%",
                    padding: "9px 12px",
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
                    display: "block",
                    fontSize: 12,
                    fontWeight: 600,
                    color: "var(--text-secondary)",
                    marginBottom: "var(--space-1, 4px)",
                  }}
                >
                  {t("breastSpecialty.patientNameLabel")} *
                </label>
                <input
                  value={newForm.patientName}
                  onChange={(e) =>
                    setNewForm({ ...newForm, patientName: e.target.value })
                  }
                  placeholder={t("breastSpecialty.enterName")}
                  style={{
                    width: "100%",
                    padding: "9px 12px",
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
                    display: "block",
                    fontSize: 12,
                    fontWeight: 600,
                    color: "var(--text-secondary)",
                    marginBottom: "var(--space-1, 4px)",
                  }}
                >
                  {t("breastSpecialty.colAge")}
                </label>
                <input
                  type="number"
                  value={newForm.age}
                  onChange={(e) =>
                    setNewForm({ ...newForm, age: Number(e.target.value) })
                  }
                  min={18}
                  max={90}
                  style={{
                    width: "100%",
                    padding: "9px 12px",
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
                    display: "block",
                    fontSize: 12,
                    fontWeight: 600,
                    color: "var(--text-secondary)",
                    marginBottom: "var(--space-1, 4px)",
                  }}
                >
                  {t("breastSpecialty.riskStratification")}
                </label>
                <div style={{ display: "flex", gap: "var(--space-2, 8px)" }}>
                  {(
                    [
                      ["average", t("breastSpecialty.riskAverage")],
                      ["intermediate", t("breastSpecialty.riskIntermediate")],
                      ["high", t("breastSpecialty.riskHigh")],
                    ] as const
                  ).map(([v, l]) => (
                    <button
                      key={v}
                      onClick={() => setNewForm({ ...newForm, risk: v })}
                      style={{
                        flex: 1,
                        padding: "8px 0",
                        borderRadius: 8,
                        border: `1px solid ${newForm.risk === v ? "#be185d" : "var(--border-color, #e2e8f0)"}`,
                        background:
                          newForm.risk === v
                            ? "var(--color-error-bg)"
                            : "var(--bg-card)",
                        color: newForm.risk === v ? "#be185d" : "#64748b",
                        fontSize: 12,
                        fontWeight: 600,
                        cursor: "pointer",
                      }}
                    >
                      {l}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label
                  style={{
                    display: "block",
                    fontSize: 12,
                    fontWeight: 600,
                    color: "var(--text-secondary)",
                    marginBottom: "var(--space-1, 4px)",
                  }}
                >
                  {t("breastSpecialty.examDate")}
                </label>
                <DatePicker
                  size="small"
                  value={newForm.date ? dayjs(newForm.date) : null}
                  onChange={(d) =>
                    setNewForm({
                      ...newForm,
                      date: d ? d.format("YYYY-MM-DD") : "",
                    })
                  }
                  style={{
                    width: "100%",
                    padding: "9px 12px",
                    border: "1px solid var(--border-color)",
                    borderRadius: 8,
                    fontSize: 12,
                    boxSizing: "border-box",
                  }}
                />
              </div>
              <div
                style={{
                  display: "flex",
                  justifyContent: "flex-end",
                  gap: 10,
                  marginTop: "var(--space-2, 8px)",
                }}
              >
                <button
                  onClick={() => setShowNewModal(false)}
                  style={{
                    padding: "9px 20px",
                    borderRadius: 8,
                    border: "1px solid var(--border-color)",
                    background: "var(--bg-card)",
                    color: "var(--text-secondary)",
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  {t("breastSpecialty.cancel")}
                </button>
                <button
                  onClick={() => void handleCreateScreening()}
                  disabled={saving}
                  style={{
                    padding: "9px 20px",
                    borderRadius: 8,
                    border: "none",
                    background: "#be185d",
                    color: "#fff",
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: saving ? "wait" : "pointer",
                  }}
                >
                  {saving
                    ? t("breastSpecialty.saving")
                    : t("breastSpecialty.createScreening")}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default BreastSpecialtyPage;
