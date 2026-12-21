import { patientApi } from "../../services/api/patientApi";
import { sequentialId } from "../../utils/deterministicSeed";
import type { PatientDto } from "../../types/dto";
import type { ApiResponse } from "../../services/api/types";
import type {
  PatientSummaryDto,
  PatientVisitHistoryDto,
} from "../../services/api/patientApi";
import { ExamDto } from "../../types/dto";
import {
  Card,
  Descriptions,
  Tag,
  Timeline,
  Collapse,
  Button,
  Badge,
  Spin,
  Alert,
  Empty,
  Divider,
  Statistic,
  Row,
  Col,
} from "antd";
import {
  User,
  Phone,
  Activity,
  Image,
  AlertTriangle,
  Clock,
  ShieldAlert,
  Eye,
  Calendar,
} from "lucide-react";
import {
  BellOff,
  Inbox,
  Map,
  PhoneCall,
  Wallet,
  LineChart as LineChartIcon,
  Crosshair,
  Stethoscope,
  Database,
  FileText as FileTextIcon,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import dayjs from "dayjs";
import type { Dayjs } from "dayjs";
import { useParams, useNavigate } from "react-router-dom";
// [v3.0.6.11-99 Wave10B] 患者360深化: 随访/病灶追踪/费用/频次趋势
import { followupApi, type FollowUpPlan } from "../../services/api/followupApi";
import {
  lesionTrackingApi,
  type TrackedLesion,
  type LesionStats,
} from "../../services/api/lesionTrackingApi";
import { financeApi, type InvoiceDto } from "../../services/api/financeApi";
import { t } from "../../i18n/appI18n";
import { DataTable, PageContainer } from "../../components/common";
import { FilterBar } from "../../components/common/FilterBar";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

/** 兼容后端列表载荷: 裸数组 / { items } / { data } 包壳 */
function toRowList<T>(payload: unknown, keys: readonly string[]): T[] {
  if (Array.isArray(payload)) return payload as T[];
  if (isRecord(payload)) {
    for (const key of keys) {
      const value = payload[key];
      if (Array.isArray(value)) return value as T[];
    }
  }
  return [];
}

const REPORT_STATE_LABEL: Record<string, string> = {
  PUBLISHED: t("ssp.reportState.published"),
  AMENDED: t("ssp.reportState.amended"),
  SIGNED: t("ssp.reportState.signed"),
  SUBMITTED: t("ssp.reportState.submitted"),
};

const reportStateLabel = (state: string): string =>
  REPORT_STATE_LABEL[state] ?? "--";

const reportStateColor = (state: string): string | undefined =>
  state === "PUBLISHED" || state === "SIGNED" || state === "AMENDED"
    ? "success"
    : undefined;

interface ExamView {
  id: string;
  examDate: string;
  examItemName: string;
  modality: string;
  bodyPart?: string;
  deviceName?: string;
  status: string;
  criticalFinding: boolean;
  findings?: string;
  diagnosis?: string;
  radiologistName?: string;
  reportId?: string;
}

// [v3.0.6.34] 报告/时间轴接口的宽松行 (patientApi 返回宽松 JSON 数组)
interface ReportRow {
  id?: string;
  reportId?: string;
  examId?: string;
  findings?: string;
  diagnosis?: string;
  impression?: string;
  doctorId?: string;
}

interface TimelineEventRow {
  id?: string;
  date?: string;
  timestamp?: string;
  type?: string;
  event?: string;
  description?: string;
  content?: string;
}

const examStatusColor: Record<string, string> = {
  已完成: "var(--color-success-600)",
  待出报告: "var(--color-warning-600)",
  报告已发: "var(--color-primary-600)",
  检查中: "#8b5cf6",
};

const STATUS_MAP: Record<string, string> = {
  draft: "草稿",
  submitted: "待出报告",
  reviewed: "审核中",
  cosigned: "已双签",
  published: "报告已发",
  completed: "已完成",
  in_progress: "检查中",
  pending: "待出报告",
};

function normalizeStatus(status: string): string {
  if (!status) return "未知";
  if (/[\u4e00-\u9fa5]/.test(status)) return status;
  return STATUS_MAP[status.toLowerCase()] || status;
}

function toExamView(
  exam: ExamDto,
  report?: {
    findings?: string;
    diagnosis?: string;
    impression?: string;
    doctorId?: string;
    id?: string;
    reportId?: string;
  },
): ExamView {
  return {
    id: exam.id || exam.examId,
    examDate: exam.scheduledAt || "",
    examItemName: exam.examItem || "影像检查",
    modality: exam.modality,
    bodyPart: exam.bodyPart,
    deviceName: exam.deviceName || exam.deviceModel,
    status: normalizeStatus(exam.status),
    criticalFinding: exam.hasCriticalValue === true,
    findings: report?.findings,
    diagnosis: report?.diagnosis || report?.impression,
    radiologistName: report?.doctorId,
    reportId: report?.id || report?.reportId,
  };
}

export default function Patient360Page() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [patient, setPatient] = useState<PatientDto | null>(null);
  const [exams, setExams] = useState<ExamView[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // [v3.0.6.16-6] 检查/报告记录筛选: 关键词 + 检查类型/状态 + 时间范围
  const [examKeyword, setExamKeyword] = useState("");
  const [examFilterValues, setExamFilterValues] = useState<
    Record<string, string>
  >({});
  const [examDateRange, setExamDateRange] = useState<
    [Dayjs | null, Dayjs | null] | null
  >(null);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    void (async () => {
      setLoading(true);
      setError(null);
      try {
        const [patientRes, examRes, reportRes] = await Promise.all([
          patientApi.getById(id),
          patientApi.getExams(id),
          patientApi.getReports(id),
        ]);
        if (cancelled) return;
        if (patientRes.success && patientRes.data) {
          setPatient(patientRes.data as PatientDto);
        } else {
          setPatient(null);
        }
        const rawExams =
          examRes.success && Array.isArray(examRes.data)
            ? (examRes.data as ExamDto[])
            : [];
        const rawReports: ReportRow[] =
          reportRes.success && Array.isArray(reportRes.data)
            ? (reportRes.data as ReportRow[])
            : [];
        const reportByExam = new globalThis.Map<string, ReportRow>();
        for (const r of rawReports) {
          if (r.examId) reportByExam.set(r.examId, r);
          if (r.id) reportByExam.set(r.id, r);
        }
        const views = rawExams.map((e) =>
          toExamView(e, reportByExam.get(e.id) || reportByExam.get(e.examId)),
        );
        setExams(views);
        if (!patientRes.success && !examRes.success && !reportRes.success) {
          setError(t("patient360.loadFailed"));
        }
      } catch {
        if (!cancelled) setError(t("patient360.loadFailed"));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id]);

  const stats = useMemo(() => {
    if (!exams.length) return null;
    return {
      totalExams: exams.length,
      positiveCount: exams.filter(
        (ex) =>
          ex.criticalFinding ||
          (ex.findings &&
            /异常|占位|肿瘤|癌|结节|梗死|骨折|夹层/.test(ex.findings)),
      ).length,
      negativeCount: exams.filter(
        (ex) =>
          !ex.criticalFinding &&
          (!ex.findings ||
            !/异常|占位|肿瘤|癌|结节|梗死|骨折|夹层/.test(ex.findings)),
      ).length,
      firstExamDate: exams.length
        ? exams
            .map((e) => e.examDate)
            .filter(Boolean)
            .sort()[0]
            ?.slice(0, 10) || "-"
        : "-",
    };
  }, [exams]);

  // [v3.0.6.16-6] 检查/报告列表筛选 (仅列表区块, 不影响顶部档案与 KPI)
  const filteredExams = useMemo(() => {
    const kw = examKeyword.trim().toLowerCase();
    return exams.filter((ex) => {
      const matchKw =
        !kw ||
        ex.examItemName.toLowerCase().includes(kw) ||
        ex.modality.toLowerCase().includes(kw) ||
        String(ex.bodyPart ?? "")
          .toLowerCase()
          .includes(kw) ||
        String(ex.deviceName ?? "")
          .toLowerCase()
          .includes(kw) ||
        ex.status.toLowerCase().includes(kw) ||
        String(ex.diagnosis ?? "")
          .toLowerCase()
          .includes(kw) ||
        String(ex.findings ?? "")
          .toLowerCase()
          .includes(kw);
      const matchModality =
        !examFilterValues.modality || ex.modality === examFilterValues.modality;
      const matchStatus =
        !examFilterValues.status || ex.status === examFilterValues.status;
      let matchDate = true;
      if (examDateRange && (examDateRange[0] || examDateRange[1])) {
        const day = dayjs(ex.examDate);
        if (!ex.examDate || !day.isValid()) matchDate = false;
        else {
          if (examDateRange[0] && day.isBefore(examDateRange[0].startOf("day")))
            matchDate = false;
          if (examDateRange[1] && day.isAfter(examDateRange[1].endOf("day")))
            matchDate = false;
        }
      }
      return matchKw && matchModality && matchStatus && matchDate;
    });
  }, [exams, examKeyword, examFilterValues, examDateRange]);

  const examModalityOptions = useMemo(
    () =>
      Array.from(new Set(exams.map((e) => e.modality)))
        .filter(Boolean)
        .map((v) => ({ value: v, label: v })),
    [exams],
  );
  const examStatusOptions = useMemo(
    () =>
      Array.from(new Set(exams.map((e) => e.status)))
        .filter(Boolean)
        .map((v) => ({ value: v, label: v })),
    [exams],
  );

  const timelineEvents = useMemo(() => {
    return [...filteredExams]
      .sort(
        (a, b) =>
          new Date(b.examDate).getTime() - new Date(a.examDate).getTime(),
      )
      .map((ex) => ({
        date: ex.examDate,
        type: ex.modality,
        title: ex.examItemName,
        description: `${ex.modality} · ${ex.bodyPart || ""} · ${ex.deviceName || ""}`,
        status: ex.status,
        isCritical: ex.criticalFinding,
      }));
  }, [filteredExams]);

  const criticalExams = useMemo(
    () => exams.filter((ex) => ex.criticalFinding),
    [exams],
  );

  // ============================================================
  // [v3.0.6.11-99 Wave10B] 深化: 时间轴事件流 / 随访计划 / 病灶追踪 / 费用汇总 / 频次趋势
  // 全部接真实 API (followupApi / lesionTrackingApi / financeApi / patientApi.getTimeline),
  // 失败回退本地派生 + 数据源徽标。
  // ============================================================
  const [followUps, setFollowUps] = useState<FollowUpPlan[]>([]);
  const [lesions, setLesions] = useState<TrackedLesion[]>([]);
  const [lesionStats, setLesionStats] = useState<LesionStats | null>(null);
  const [invoices, setInvoices] = useState<InvoiceDto[]>([]);
  const [apiTimelineEvents, setApiTimelineEvents] = useState<
    TimelineEventRow[]
  >([]);
  const [deepSource, setDeepSource] = useState<"real" | "demo">("demo");
  const [deepLoading, setDeepLoading] = useState(false);
  const [deepError, setDeepError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    void (async () => {
      setDeepLoading(true);
      setDeepError(null);
      let anyReal = false;
      try {
        const [fuRes, lesionRes, lesionStatsRes, invRes, tlRes] =
          await Promise.allSettled([
            followupApi.list({ patientId: id, search: "" }),
            lesionTrackingApi.list(id),
            lesionTrackingApi.stats(id),
            financeApi.listInvoices(),
            patientApi.getTimeline(id),
          ]);
        if (cancelled) return;
        const settled = <T,>(
          r: PromiseSettledResult<ApiResponse<T>>,
        ): T | null =>
          r.status === "fulfilled" && r.value && r.value.success !== false
            ? (r.value.data ?? null)
            : null;

        // 随访计划 (GET /followups?patientId=..)
        const fu = settled(fuRes);
        const fuList: FollowUpPlan[] = toRowList<FollowUpPlan>(fu, [
          "items",
          "data",
        ]);
        if (fuList.length > 0) {
          setFollowUps(fuList.filter((p) => p.patientId === id).slice(0, 10));
          anyReal = true;
        }

        // 病灶追踪 (GET /lesion-tracking/lesions?patientId=..)
        const lesionPayload = settled(lesionRes);
        const lesionItems: TrackedLesion[] = toRowList<TrackedLesion>(
          lesionPayload,
          ["items"],
        );
        if (lesionItems.length > 0) {
          setLesions(lesionItems);
          anyReal = true;
        }
        const lStats = settled(lesionStatsRes);
        if (
          lStats &&
          typeof lStats === "object" &&
          lStats.total !== undefined
        ) {
          setLesionStats(lStats);
          anyReal = true;
        }

        // 费用汇总 (GET /finance/invoices → 按 patientId 过滤)
        const inv = settled(invRes);
        const invList: InvoiceDto[] = Array.isArray(inv) ? inv : [];
        const mine = invList.filter((i) => i.patientId === id);
        if (mine.length > 0) {
          setInvoices(mine);
          anyReal = true;
        }

        // 时间轴 (GET /patients/:id/timeline)
        const tl = settled(tlRes);
        if (Array.isArray(tl) && tl.length > 0) {
          setApiTimelineEvents(tl as TimelineEventRow[]);
          anyReal = true;
        }

        setDeepSource(anyReal ? "real" : "demo");
        if (!anyReal) setDeepError(t("patient360.deepUnavailable"));
      } catch {
        if (!cancelled) {
          setDeepSource("demo");
          setDeepError(t("patient360.deepLoadFailed"));
        }
      } finally {
        if (!cancelled) setDeepLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id]);

  // ============================================================
  // [v3.0.6.11-104 Wave 2B] 患者档案: 综合摘要 (summary) + 就诊历史 (visit-history)
  // ============================================================
  const [summary, setSummary] = useState<PatientSummaryDto | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [visitHistory, setVisitHistory] =
    useState<PatientVisitHistoryDto | null>(null);
  const [visitLoading, setVisitLoading] = useState(false);
  const [visitError, setVisitError] = useState<string | null>(null);
  const [profileReloadKey, setProfileReloadKey] = useState(0);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    void (async () => {
      setSummaryLoading(true);
      setVisitLoading(true);
      setSummaryError(null);
      setVisitError(null);
      const [summaryRes, visitRes] = await Promise.allSettled([
        patientApi.getSummary(id),
        patientApi.getVisitHistory(id),
      ]);
      if (cancelled) return;
      if (
        summaryRes.status === "fulfilled" &&
        summaryRes.value.success &&
        summaryRes.value.data
      ) {
        setSummary(summaryRes.value.data);
      } else {
        setSummary(null);
        setSummaryError(t("patientPage.summaryLoadFailed"));
      }
      if (
        visitRes.status === "fulfilled" &&
        visitRes.value.success &&
        visitRes.value.data
      ) {
        setVisitHistory(visitRes.value.data);
      } else {
        setVisitHistory(null);
        setVisitError(t("patientPage.visitHistoryLoadFailed"));
      }
      setSummaryLoading(false);
      setVisitLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [id, profileReloadKey]);

  // 时间轴事件流: 检查/报告/随访/危急值 合并为统一事件流
  const eventStream = useMemo(() => {
    const events: Array<{
      id: string;
      date: string;
      kind: "exam" | "report" | "followup" | "critical" | "system";
      title: string;
      desc: string;
      color: string;
    }> = [];
    exams.forEach((ex) => {
      events.push({
        id: `ev-ex-${ex.id}`,
        date: ex.examDate,
        kind: "exam",
        title: `检查 · ${ex.examItemName}`,
        desc: `${ex.modality} ${ex.bodyPart || ""} · ${ex.status}${ex.criticalFinding ? " · 含危急值" : ""}`,
        color: ex.criticalFinding
          ? "var(--color-error-600)"
          : "var(--color-primary-600)",
      });
    });
    followUps.forEach((f) => {
      events.push({
        id: `ev-fu-${f.id}`,
        date: f.nextDate || f.planDate,
        kind: "followup",
        title: `随访 · ${f.status}`,
        desc: f.note || `计划 ${f.planDate} → 下次 ${f.nextDate}`,
        color:
          f.status === "COMPLETED"
            ? "var(--color-success-600)"
            : f.status === "MISSED" || f.status === "OVERDUE"
              ? "var(--color-error-600)"
              : "var(--color-warning-600)",
      });
    });
    apiTimelineEvents.forEach((t) => {
      events.push({
        // [v3.0.6.21-2] 无后端 id 时用序号, 避免随机 key 导致重渲染漂移
        id: t.id ? `ev-tl-${t.id}` : sequentialId("ev-tl"),
        date: t.date ?? t.timestamp ?? "",
        kind: "system",
        title: `事件 · ${t.type ?? t.event ?? "记录"}`,
        desc: t.description ?? t.content ?? "",
        color: "#7c3aed",
      });
    });
    return events
      .sort((a, b) => String(b.date).localeCompare(String(a.date)))
      .slice(0, 30);
  }, [exams, followUps, apiTimelineEvents]);

  // 费用汇总
  const financeSummary = useMemo(() => {
    if (invoices.length === 0) return null;
    return {
      totalAmount: invoices.reduce((s, i) => s + Number(i.totalAmount ?? 0), 0),
      paidAmount: invoices.reduce((s, i) => s + Number(i.paidAmount ?? 0), 0),
      balance: invoices.reduce((s, i) => s + Number(i.balance ?? 0), 0),
      insuranceCovered: invoices.reduce(
        (s, i) => s + Number(i.insuranceCovered ?? 0),
        0,
      ),
      selfPay: invoices.reduce((s, i) => s + Number(i.selfPayAmount ?? 0), 0),
      unpaid: invoices.filter(
        (i) =>
          String(i.status).toLowerCase().includes("unpaid") ||
          Number(i.balance ?? 0) > 0,
      ).length,
    };
  }, [invoices]);

  // 检查频次趋势 (按月)
  const examFreqTrend = useMemo(() => {
    const byMonth: Record<string, number> = {};
    exams.forEach((ex) => {
      const m = String(ex.examDate ?? "").slice(0, 7);
      if (m) byMonth[m] = (byMonth[m] || 0) + 1;
    });
    const months = Object.keys(byMonth).sort();
    const max = Math.max(1, ...Object.values(byMonth));
    return months.slice(-8).map((m) => ({
      month: m,
      count: byMonth[m] ?? 0,
      percent: Math.round(((byMonth[m] ?? 0) / max) * 100),
    }));
  }, [exams]);

  // 病灶追踪汇总 (随访计划与病灶关联展示, 用于病灶卡"关联随访"高亮)
  // 已在病灶卡内直接通过 followUps.find 渲染, 见渲染区块3

  if (loading) {
    return (
      <div style={{ padding: "var(--space-20, 80px)", textAlign: "center" }}>
        <Spin size="large" tip={t("patient360.loadingTip")}>
          <div style={{ height: 60 }} />
        </Spin>
      </div>
    );
  }

  if (error) {
    return (
      <div style={{ padding: "var(--space-6, 24px)" }}>
        <Alert
          type="error"
          showIcon
          message={error}
          action={
            <Button size="small" onClick={() => navigate("/patients")}>
              {t("patient360.backToList")}
            </Button>
          }
        />
      </div>
    );
  }

  if (!patient) {
    return (
      <div
        style={{
          padding: "var(--space-12, 48px)",
          textAlign: "center",
          color: "var(--text-muted, #94a3b8)",
        }}
      >
        <User
          size={48}
          style={{ marginBottom: "var(--space-4, 16px)", color: "#cbd5e1" }}
        />
        <div style={{ fontSize: 16, fontWeight: 600 }}>
          {t("patient360.notFound")}
        </div>
        <Button
          type="primary"
          style={{ marginTop: "var(--space-4, 16px)" }}
          onClick={() => navigate("/patients")}
        >
          {t("patient360.backToList")}
        </Button>
      </div>
    );
  }

  return (
    <PageContainer padding={24}>
      <Card style={{ marginBottom: "var(--space-4, 16px)", borderRadius: 12 }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "var(--space-4, 16px)",
          }}
        >
          <div
            style={{
              width: 64,
              height: 64,
              borderRadius: "50%",
              background:
                "linear-gradient(135deg, var(--color-primary-800), var(--color-primary-500))",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 30,
              fontWeight: 700,
              color: "#fff",
              flexShrink: 0,
            }}
          >
            {patient.name.slice(0, 1)}
          </div>
          <div style={{ flex: 1 }}>
            <div
              style={{
                fontSize: 20,
                fontWeight: 700,
                color: "var(--color-primary-800)",
              }}
            >
              {patient.name}
              {patient.patientType && (
                <Tag
                  color="blue"
                  style={{ marginLeft: "var(--space-3, 12px)", fontSize: 12 }}
                >
                  {patient.patientType}
                </Tag>
              )}
            </div>
            <div
              style={{
                display: "flex",
                gap: "var(--space-6, 24px)",
                marginTop: "var(--space-2, 8px)",
                fontSize: 12,
                color: "var(--text-secondary, #475569)",
                flexWrap: "wrap",
              }}
            >
              <span>
                <User
                  size={13}
                  style={{ marginRight: "var(--space-1, 4px)" }}
                />
                {patient.gender} · {patient.age}
                {t("patient360.ageUnit")}
              </span>
              {patient.phone && (
                <span>
                  <Phone
                    size={13}
                    style={{ marginRight: "var(--space-1, 4px)" }}
                  />
                  {patient.phone}
                </span>
              )}
              <span>
                <Calendar
                  size={13}
                  style={{ marginRight: "var(--space-1, 4px)" }}
                />
                ID: {patient.id}
              </span>
              {patient.birthDate && (
                <span>
                  {t("patient360.birth")}
                  {patient.birthDate.slice(0, 10)}
                </span>
              )}
            </div>
          </div>
          <Button
            type="default"
            icon={<Image size={14} />}
            onClick={() => navigate(`/dicom/fusion-v2?patientId=${patient.id}`)}
          >
            {t("patient360.imageCompare")}
          </Button>
        </div>
      </Card>

      {stats && (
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
              label: t("patient360.statTotalExams"),
              value: stats.totalExams,
              color: "var(--color-primary-800)",
              bg: "var(--color-info-bg)",
              icon: Activity,
            },
            {
              label: t("patient360.statPositive"),
              value: stats.positiveCount,
              color: "var(--color-error)",
              bg: "var(--color-error-bg)",
              icon: AlertTriangle,
            },
            {
              label: t("patient360.statNegative"),
              value: stats.negativeCount,
              color: "var(--color-success)",
              bg: "var(--color-success-bg)",
              icon: Clock,
            },
            {
              label: t("patient360.statFirstExam"),
              value: stats.firstExamDate,
              color: "var(--text-secondary)",
              bg: "var(--bg-card)",
              icon: Calendar,
            },
          ].map((item) => (
            <div
              key={item.label}
              style={{
                background: item.bg,
                borderRadius: 10,
                padding: "14px 16px",
                display: "flex",
                alignItems: "center",
                gap: "var(--space-3, 12px)",
              }}
            >
              <item.icon size={22} style={{ color: item.color }} />
              <div>
                <div
                  style={{
                    fontSize: 24,
                    fontWeight: 800,
                    color: "var(--color-primary-800)",
                  }}
                >
                  {item.value}
                </div>
                <div
                  style={{
                    fontSize: 12,
                    color: "var(--text-secondary, #475569)",
                  }}
                >
                  {item.label}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* [v3.0.6.11-104 Wave 2B] 患者综合摘要 (GET /patients/:id/summary) */}
      <Card
        title={
          <span>
            <Database size={14} /> {t("patientPage.summaryCard")}
          </span>
        }
        style={{ marginBottom: "var(--space-4, 16px)", borderRadius: 12 }}
        extra={
          <Button
            size="small"
            onClick={() => setProfileReloadKey((k) => k + 1)}
            loading={summaryLoading}
          >
            {t("examPage.refresh")}
          </Button>
        }
      >
        {summaryError && !summaryLoading ? (
          <Alert type="warning" showIcon message={summaryError} />
        ) : !summary ? (
          <Empty
            image={<Inbox size={48} style={{ opacity: 0.4 }} />}
            description={t("patientPage.summaryEmpty")}
            style={{ padding: "var(--space-4, 16px)" }}
          />
        ) : (
          <>
            <Row gutter={[12, 12]}>
              {[
                {
                  label: t("patientPage.summaryExams"),
                  value: summary.counts.exams,
                  color: "var(--color-primary-800)",
                  bg: "var(--color-info-bg)",
                },
                {
                  label: t("patientPage.summaryReports"),
                  value: summary.counts.reports,
                  color: "var(--color-success-600)",
                  bg: "var(--color-success-bg)",
                },
                {
                  label: t("patientPage.summaryFollowUps"),
                  value: summary.counts.followUps,
                  color: "var(--color-warning-600)",
                  bg: "var(--color-warning-bg)",
                },
                {
                  label: t("patientPage.summaryCriticals"),
                  value: summary.counts.criticalValues,
                  color: "var(--color-error-600)",
                  bg: "var(--color-error-bg)",
                },
                {
                  label: t("patientPage.summaryInvoices"),
                  value: summary.counts.invoices,
                  color: "#7c3aed",
                  bg: "var(--bg-card)",
                },
              ].map((item) => (
                <Col xs={12} sm={8} md={4} key={item.label}>
                  <div
                    style={{
                      textAlign: "center",
                      padding: "var(--space-3, 12px)",
                      borderRadius: 10,
                      background: item.bg,
                    }}
                  >
                    <div
                      style={{
                        fontSize: 20,
                        fontWeight: 800,
                        color: item.color,
                      }}
                    >
                      {item.value}
                    </div>
                    <div
                      style={{
                        fontSize: 12,
                        color: "var(--text-secondary, #475569)",
                      }}
                    >
                      {item.label}
                    </div>
                  </div>
                </Col>
              ))}
              <Col xs={12} sm={8} md={4}>
                <div
                  style={{
                    textAlign: "center",
                    padding: "var(--space-3, 12px)",
                    borderRadius: 10,
                    background: "var(--bg-card)",
                    border: "1px solid var(--border-color)",
                  }}
                >
                  <div
                    style={{
                      fontSize: 20,
                      fontWeight: 800,
                      color: "var(--color-warning-600)",
                    }}
                  >
                    ¥{summary.totalCharges}
                  </div>
                  <div
                    style={{
                      fontSize: 12,
                      color: "var(--text-secondary, #475569)",
                    }}
                  >
                    {t("patientPage.summaryCharges")}
                  </div>
                </div>
              </Col>
            </Row>
            <Divider style={{ margin: "12px 0" }} />
            <Row gutter={[12, 12]}>
              <Col xs={24} md={12}>
                <div
                  style={{
                    fontSize: 12,
                    fontWeight: 700,
                    color: "var(--color-primary-800)",
                    marginBottom: "var(--space-2, 8px)",
                  }}
                >
                  {t("patientPage.recentExams")}
                </div>
                {summary.recentExams.length === 0 ? (
                  <div
                    style={{
                      fontSize: 12,
                      color: "var(--text-muted, #94a3b8)",
                    }}
                  >
                    {t("patientPage.noRecord")}
                  </div>
                ) : (
                  summary.recentExams.map((ex) => (
                    <div
                      key={ex.id}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "var(--space-2, 8px)",
                        fontSize: 12,
                        padding: "4px 0",
                      }}
                    >
                      <Tag color="blue">{ex.modality}</Tag>
                      <span style={{ color: "var(--text-primary, #334155)" }}>
                        {ex.bodyPart}
                      </span>
                      <span
                        style={{
                          color: "var(--text-muted, #94a3b8)",
                          marginLeft: "auto",
                        }}
                      >
                        {String(ex.createdAt).slice(0, 10)}
                      </span>
                    </div>
                  ))
                )}
              </Col>
              <Col xs={24} md={12}>
                <div
                  style={{
                    fontSize: 12,
                    fontWeight: 700,
                    color: "var(--color-primary-800)",
                    marginBottom: "var(--space-2, 8px)",
                  }}
                >
                  {t("patientPage.recentReports")}
                </div>
                {summary.recentReports.length === 0 ? (
                  <div
                    style={{
                      fontSize: 12,
                      color: "var(--text-muted, #94a3b8)",
                    }}
                  >
                    {t("patientPage.noRecord")}
                  </div>
                ) : (
                  summary.recentReports.map((r) => (
                    <div
                      key={r.id}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "var(--space-2, 8px)",
                        fontSize: 12,
                        padding: "4px 0",
                      }}
                    >
                      <Tag color={reportStateColor(r.state)}>
                        {reportStateLabel(r.state)}
                      </Tag>
                      <span
                        style={{
                          color: "var(--text-primary, #334155)",
                          flex: 1,
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {r.conclusion || "—"}
                      </span>
                      <span style={{ color: "var(--text-muted, #94a3b8)" }}>
                        {String(r.createdAt).slice(0, 10)}
                      </span>
                    </div>
                  ))
                )}
              </Col>
            </Row>
          </>
        )}
      </Card>

      {/* [v3.0.6.11-104 Wave 2B] 就诊历史 (GET /patients/:id/visit-history) */}
      <Card
        title={
          <span>
            <Calendar size={14} /> {t("patientPage.visitHistoryCard")}
          </span>
        }
        style={{ marginBottom: "var(--space-4, 16px)", borderRadius: 12 }}
        extra={
          <Tag color={visitError ? "orange" : "blue"}>
            {visitHistory?.total ?? 0}
          </Tag>
        }
      >
        {visitError && !visitLoading ? (
          <Alert type="warning" showIcon message={visitError} />
        ) : !visitHistory || visitHistory.events.length === 0 ? (
          <Empty
            image={<Inbox size={48} style={{ opacity: 0.4 }} />}
            description={t("patientPage.visitHistoryEmpty")}
            style={{ padding: "var(--space-4, 16px)" }}
          />
        ) : (
          <div
            // [v3.0.6.24-2] 滚动区域必须键盘可达 (scrollable-region-focusable)
            tabIndex={0}
            role="region"
            aria-label={t("patientPage.visitHistoryCard")}
            style={{
              maxHeight: 360,
              overflowY: "auto",
              paddingRight: "var(--space-2, 8px)",
            }}
          >
            <Timeline
              items={visitHistory.events.map((ev, idx) => ({
                color:
                  ev.type === "exam"
                    ? "var(--color-success-600)"
                    : ev.type === "appointment"
                      ? "var(--color-warning-600)"
                      : "var(--color-primary-600)",
                children: (
                  <div>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "var(--space-2, 8px)",
                        flexWrap: "wrap",
                      }}
                    >
                      <span
                        style={{
                          fontWeight: 600,
                          color: "var(--color-primary-800)",
                          fontSize: 12,
                        }}
                      >
                        {ev.label}
                      </span>
                      <Tag style={{ fontSize: 11, margin: 0 }}>
                        {ev.status || ev.type}
                      </Tag>
                      <span
                        style={{
                          fontSize: 11,
                          color: "var(--text-muted, #94a3b8)",
                          marginLeft: "auto",
                        }}
                      >
                        {String(ev.date || "").slice(0, 10)}
                      </span>
                    </div>
                    <div
                      style={{
                        fontSize: 12,
                        color: "var(--text-secondary, #475569)",
                        marginTop: 2,
                      }}
                    >
                      {ev.detail}
                    </div>
                  </div>
                ),
                key: `vh-${idx}`,
              }))}
            />
          </div>
        )}
      </Card>

      <FilterBar
        searchPlaceholder="搜索检查项目 / 部位 / 诊断 / 医生…"
        searchValue={examKeyword}
        onSearchChange={setExamKeyword}
        dateRange={{
          value: examDateRange,
          onChange: setExamDateRange,
          placeholder: ["检查开始", "检查结束"],
        }}
        filters={[
          { key: "modality", label: "检查类型", options: examModalityOptions },
          { key: "status", label: "状态", options: examStatusOptions },
        ]}
        filterValues={examFilterValues}
        onFilterChange={(k, v) =>
          setExamFilterValues((prev) => ({ ...prev, [k]: v }))
        }
        onReset={() => {
          setExamKeyword("");
          setExamFilterValues({});
          setExamDateRange(null);
        }}
        summary={`共 ${filteredExams.length} / ${exams.length} 条`}
      />

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: "var(--space-4, 16px)",
        }}
      >
        <Card title={t("patient360.examTimeline")} style={{ borderRadius: 12 }}>
          {timelineEvents.length === 0 ? (
            <Empty
              image={<Inbox size={48} style={{ opacity: 0.4 }} />}
              description={t("patient360.noExamRecord")}
              style={{ padding: "var(--space-6, 24px)" }}
            />
          ) : (
            <Timeline
              items={timelineEvents.map((evt) => ({
                color: evt.isCritical
                  ? "var(--color-error-600)"
                  : "var(--color-primary-500)",
                dot: evt.isCritical ? (
                  <Badge dot color="var(--color-error-600)">
                    <ShieldAlert size={14} color="var(--color-error-600)" />
                  </Badge>
                ) : undefined,
                children: (
                  <div>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "var(--space-2, 8px)",
                      }}
                    >
                      <span
                        style={{
                          fontWeight: 600,
                          color: "var(--color-primary-800)",
                        }}
                      >
                        {evt.title}
                      </span>
                      {evt.isCritical && (
                        <Tag
                          color="red"
                          style={{ fontSize: 11, lineHeight: "18px" }}
                        >
                          {t("patient360.criticalValue")}
                        </Tag>
                      )}
                    </div>
                    <div
                      style={{
                        fontSize: 12,
                        color: "var(--text-muted, #94a3b8)",
                        marginTop: 2,
                      }}
                    >
                      {evt.description}
                    </div>
                    <div
                      style={{
                        fontSize: 12,
                        color: "var(--text-secondary, #475569)",
                        marginTop: 2,
                      }}
                    >
                      <Calendar
                        size={11}
                        style={{ marginRight: "var(--space-1, 4px)" }}
                      />
                      {evt.date}
                      <Tag
                        color={
                          examStatusColor[evt.status] ||
                          "var(--text-secondary, #475569)"
                        }
                        style={{
                          marginLeft: "var(--space-2, 8px)",
                          fontSize: 11,
                        }}
                      >
                        {evt.status}
                      </Tag>
                    </div>
                  </div>
                ),
              }))}
            />
          )}
        </Card>

        <Card
          title={t("patient360.reportSummary")}
          style={{ borderRadius: 12 }}
        >
          {filteredExams.length === 0 ? (
            <Empty
              image={<Inbox size={48} style={{ opacity: 0.4 }} />}
              description={t("patient360.noReportRecord")}
              style={{ padding: "var(--space-6, 24px)" }}
            />
          ) : (
            <Collapse
              ghost
              items={filteredExams.map((ex, idx) => ({
                key: String(idx),
                label: (
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      width: "100%",
                    }}
                  >
                    <span
                      style={{
                        fontWeight: 600,
                        color: ex.criticalFinding
                          ? "var(--color-error-600)"
                          : "var(--color-primary-800)",
                      }}
                    >
                      {ex.examItemName}
                      {ex.criticalFinding && (
                        <AlertTriangle
                          size={12}
                          style={{
                            marginLeft: 6,
                            color: "var(--color-error-600)",
                          }}
                        />
                      )}
                    </span>
                    <span
                      style={{
                        fontSize: 12,
                        color: "var(--text-muted, #94a3b8)",
                      }}
                    >
                      {ex.examDate}
                    </span>
                  </div>
                ),
                extra: ex.criticalFinding ? (
                  <Tag color="red">{t("patient360.critical")}</Tag>
                ) : null,
                children: (
                  <div>
                    <Descriptions
                      size="small"
                      column={1}
                      style={{ fontSize: 12 }}
                    >
                      <Descriptions.Item label={t("patient360.examDate")}>
                        {ex.examDate || "-"}
                      </Descriptions.Item>
                      <Descriptions.Item label={t("patient360.examType")}>
                        {ex.modality || "-"}
                      </Descriptions.Item>
                      <Descriptions.Item label={t("patient360.examBodyPart")}>
                        {ex.bodyPart || "-"}
                      </Descriptions.Item>
                      <Descriptions.Item label={t("patient360.device")}>
                        {ex.deviceName || "-"}
                      </Descriptions.Item>
                      <Descriptions.Item label={t("patient360.status")}>
                        {ex.status}
                      </Descriptions.Item>
                      <Descriptions.Item label={t("patient360.findings")}>
                        {ex.findings || t("patient360.noAbnormal")}
                      </Descriptions.Item>
                      <Descriptions.Item label={t("patient360.diagnosis")}>
                        {ex.diagnosis || "-"}
                      </Descriptions.Item>
                    </Descriptions>
                    <div
                      style={{
                        marginTop: "var(--space-3, 12px)",
                        display: "flex",
                        gap: "var(--space-2, 8px)",
                      }}
                    >
                      <Button
                        size="small"
                        icon={<Eye size={12} />}
                        onClick={() =>
                          navigate(`/dicom-viewer?examId=${ex.id}`)
                        }
                      >
                        {t("patient360.viewImage")}
                      </Button>
                      {ex.reportId && (
                        <Button
                          size="small"
                          icon={<FileText size={12} />}
                          onClick={() =>
                            navigate(`/reports?reportId=${ex.reportId}`)
                          }
                        >
                          {t("patient360.viewReport")}
                        </Button>
                      )}
                    </div>
                  </div>
                ),
              }))}
            />
          )}
        </Card>
      </div>

      <Card
        title={t("patient360.criticalMark")}
        style={{ marginTop: "var(--space-4, 16px)", borderRadius: 12 }}
      >
        {criticalExams.length === 0 ? (
          <Empty
            image={<BellOff size={48} style={{ opacity: 0.4 }} />}
            description={t("patient360.noCriticalRecord")}
            style={{ padding: "var(--space-4, 16px)" }}
          />
        ) : (
          <DataTable
            dataSource={criticalExams}
            columns={[
              {
                title: t("patient360.examDate"),
                dataIndex: "examDate",
                key: "examDate",
                width: 120,
              },
              {
                title: t("patient360.examItem"),
                dataIndex: "examItemName",
                key: "examItemName",
                render: (_, r) => (
                  <span
                    style={{ color: "var(--color-error-600)", fontWeight: 600 }}
                  >
                    {r.examItemName}
                  </span>
                ),
              },
              {
                title: t("patient360.device"),
                dataIndex: "deviceName",
                key: "deviceName",
                width: 120,
              },
              {
                title: t("patient360.bodyPart"),
                dataIndex: "bodyPart",
                key: "bodyPart",
                width: 100,
              },
              {
                title: t("patient360.criticalDetails"),
                key: "criticalFindingDetails",
                render: (_, r) =>
                  r.findings || t("patient360.hasCriticalFinding"),
              },
              {
                title: t("patient360.action"),
                key: "action",
                width: 120,
                render: (_, r) => (
                  <Button
                    type="link"
                    danger
                    size="small"
                    onClick={() => navigate(`/critical-value?examId=${r.id}`)}
                  >
                    {t("patient360.viewHandle")}
                  </Button>
                ),
              },
            ]}
            rowKey="id"
            pagination={false}
            scroll={{ x: "max-content" }}
          />
        )}
      </Card>

      {/* ============================================================
          [v3.0.6.11-99 Wave10B] 深化: 时间轴事件流 / 随访 / 病灶 / 费用 / 频次趋势
          ============================================================ */}
      {/* 数据源徽标 */}
      <div
        style={{
          marginTop: "var(--space-4, 16px)",
          display: "flex",
          alignItems: "center",
          gap: "var(--space-2, 8px)",
          flexWrap: "wrap",
        }}
      >
        <span
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
            padding: "3px 12px",
            borderRadius: 999,
            fontSize: 12,
            fontWeight: 600,
            background:
              deepSource === "real"
                ? "var(--color-success-bg)"
                : "var(--color-warning-bg)",
            color: deepSource === "real" ? "#065f46" : "#92400e",
            border: `1px solid ${deepSource === "real" ? "#bbf7d0" : "var(--color-warning-300, #fcd34d)"}`,
          }}
        >
          <Database size={12} />
          {t("patient360.deepSource")}
          {deepSource === "real"
            ? t("patient360.deepReal")
            : t("patient360.deepDemo")}
        </span>
        {deepLoading && (
          <span style={{ fontSize: 12, color: "var(--text-muted, #94a3b8)" }}>
            {t("patient360.loading")}
          </span>
        )}
        {deepError && (
          <span style={{ fontSize: 11, color: "var(--color-warning-600)" }}>
            {deepError}
          </span>
        )}
      </div>

      {/* 1. 时间轴视图 (事件流: 检查/报告/随访/危急值) */}
      <Card
        title={
          <span>
            <Calendar size={14} /> {t("patient360.eventTimeline")}
          </span>
        }
        style={{ marginTop: "var(--space-4, 16px)", borderRadius: 12 }}
        extra={
          <Tag color={deepSource === "real" ? "green" : "orange"}>
            {deepSource === "real"
              ? t("patient360.apiRealtime")
              : t("patient360.derived")}
          </Tag>
        }
      >
        {eventStream.length === 0 ? (
          <Empty
            image={<Inbox size={48} style={{ opacity: 0.4 }} />}
            description={t("patient360.noEventRecord")}
            style={{ padding: "var(--space-4, 16px)" }}
          />
        ) : (
          <Timeline
            style={{
              maxHeight: 420,
              overflowY: "auto",
              paddingRight: "var(--space-2, 8px)",
            }}
            items={eventStream.map((ev) => ({
              color: ev.color,
              dot:
                ev.kind === "critical" ? (
                  <Badge dot color="var(--color-error-600)">
                    <ShieldAlert size={14} color="var(--color-error-600)" />
                  </Badge>
                ) : ev.kind === "followup" ? (
                  <Stethoscope size={14} style={{ color: ev.color }} />
                ) : ev.kind === "system" ? (
                  <Map size={14} style={{ color: ev.color }} />
                ) : undefined,
              children: (
                <div>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "var(--space-2, 8px)",
                      flexWrap: "wrap",
                    }}
                  >
                    <span
                      style={{ fontWeight: 600, color: ev.color, fontSize: 12 }}
                    >
                      {ev.title}
                    </span>
                    {ev.kind === "critical" && (
                      <Tag
                        color="red"
                        style={{ fontSize: 11, lineHeight: "18px", margin: 0 }}
                      >
                        {t("patient360.critical")}
                      </Tag>
                    )}
                    {ev.kind === "followup" && (
                      <Tag
                        color="orange"
                        style={{ fontSize: 11, lineHeight: "18px", margin: 0 }}
                      >
                        {t("patient360.followup")}
                      </Tag>
                    )}
                    <span
                      style={{
                        fontSize: 11,
                        color: "var(--text-muted, #94a3b8)",
                        marginLeft: "auto",
                      }}
                    >
                      {String(ev.date || "")
                        .slice(0, 16)
                        .replace("T", " ")}
                    </span>
                  </div>
                  <div
                    style={{
                      fontSize: 12,
                      color: "var(--text-secondary, #475569)",
                      marginTop: 2,
                    }}
                  >
                    {ev.desc}
                  </div>
                </div>
              ),
            }))}
          />
        )}
      </Card>

      {/* 2. 随访计划卡 */}
      <Card
        title={
          <span>
            <PhoneCall size={14} /> {t("patient360.followupPlan")}
          </span>
        }
        style={{ marginTop: "var(--space-4, 16px)", borderRadius: 12 }}
        extra={
          <Button
            size="small"
            type="primary"
            ghost
            onClick={() => navigate(`/follow-up?patientId=${patient.id}`)}
          >
            {t("patient360.goFollowupMgmt")}
          </Button>
        }
      >
        {followUps.length === 0 ? (
          <Empty
            image={<BellOff size={48} style={{ opacity: 0.4 }} />}
            description={t("patient360.noFollowupPlan")}
            style={{ padding: "var(--space-4, 16px)" }}
          />
        ) : (
          <DataTable
            dataSource={followUps}
            rowKey="id"
            pagination={false}
            scroll={{ x: "max-content" }}
            columns={[
              {
                title: t("patient360.status"),
                dataIndex: "status",
                key: "status",
                width: 100,
                render: (s: string) => {
                  const map: Record<string, { label: string; color: string }> =
                    {
                      PENDING: {
                        label: t("patient360.fuPending"),
                        color: "var(--color-warning-600)",
                      },
                      REMINDED: {
                        label: t("patient360.fuReminded"),
                        color: "var(--color-primary-600)",
                      },
                      IN_PROGRESS: {
                        label: t("patient360.fuInProgress"),
                        color: "#7c3aed",
                      },
                      COMPLETED: {
                        label: t("patient360.fuCompleted"),
                        color: "var(--color-success-600)",
                      },
                      MISSED: {
                        label: t("patient360.fuMissed"),
                        color: "var(--color-error-600)",
                      },
                      CANCELLED: {
                        label: t("patient360.fuCancelled"),
                        color: "var(--text-muted, #94a3b8)",
                      },
                      OVERDUE: {
                        label: t("patient360.fuOverdue"),
                        color: "var(--color-error-600)",
                      },
                    };
                  const cfg = map[s] || {
                    label: s,
                    color: "var(--text-secondary, #475569)",
                  };
                  return <Tag color={cfg.color}>{cfg.label}</Tag>;
                },
              },
              {
                title: t("patient360.planDate"),
                dataIndex: "planDate",
                key: "planDate",
                width: 120,
                render: (v: string) => String(v || "").slice(0, 10),
              },
              {
                title: t("patient360.nextDate"),
                dataIndex: "nextDate",
                key: "nextDate",
                width: 120,
                render: (v: string) => String(v || "").slice(0, 10),
              },
              {
                title: t("patient360.interval"),
                dataIndex: "intervalDays",
                key: "intervalDays",
                width: 70,
                render: (v: number) => `${v ?? "-"} ${t("patient360.days")}`,
              },
              {
                title: t("patient360.note"),
                dataIndex: "note",
                key: "note",
                ellipsis: true,
              },
              {
                title: t("patient360.completedAt"),
                dataIndex: "completedAt",
                key: "completedAt",
                width: 130,
                render: (v: string | null) =>
                  v ? String(v).slice(0, 10) : "—",
              },
            ]}
          />
        )}
      </Card>

      {/* 3. 病灶追踪摘要 */}
      <Card
        title={
          <span>
            <Crosshair size={14} /> {t("patient360.lesionSummary")}
          </span>
        }
        style={{ marginTop: "var(--space-4, 16px)", borderRadius: 12 }}
        extra={
          lesionStats && (
            <Tag color="purple">
              {t("patient360.lesionCount", {
                total: lesionStats.total,
                newCount: lesionStats.new,
                progressed: lesionStats.progressed,
                stable: lesionStats.stable,
              })}
            </Tag>
          )
        }
      >
        {lesions.length === 0 ? (
          <Empty
            image={<Inbox size={48} style={{ opacity: 0.4 }} />}
            description={t("patient360.noLesion")}
            style={{ padding: "var(--space-4, 16px)" }}
          />
        ) : (
          <Row gutter={[12, 12]}>
            {lesions.slice(0, 4).map((l) => {
              const ms = [...(l.measurements ?? [])].sort((a, b) =>
                String(a.date).localeCompare(String(b.date)),
              );
              const first = ms[0];
              const last = ms[ms.length - 1];
              const change =
                first && last && first.sizeMm
                  ? Math.round(
                      ((last.sizeMm - first.sizeMm) / first.sizeMm) * 1000,
                    ) / 10
                  : 0;
              const linked = followUps.find((f) => f.id === l.followupId);
              return (
                <Col xs={24} md={12} key={l.id}>
                  <div
                    style={{
                      padding: 14,
                      borderRadius: 10,
                      border: "1px solid var(--border-color)",
                      background: "var(--bg-card)",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "var(--space-2, 8px)",
                        marginBottom: "var(--space-2, 8px)",
                        flexWrap: "wrap",
                      }}
                    >
                      <span
                        style={{
                          fontWeight: 700,
                          color: "var(--color-primary-800)",
                          fontSize: 14,
                        }}
                      >
                        {l.name}
                      </span>
                      <Tag
                        color={
                          l.currentStatus === "增大"
                            ? "red"
                            : l.currentStatus === "缩小"
                              ? "green"
                              : l.currentStatus === "消失"
                                ? "green"
                                : l.currentStatus === "新发"
                                  ? "orange"
                                  : "blue"
                        }
                      >
                        {l.currentStatus}
                      </Tag>
                      <Tag>{l.type}</Tag>
                      <Tag color="cyan">{l.site}</Tag>
                    </div>
                    <div
                      style={{
                        fontSize: 12,
                        color: "var(--text-secondary, #475569)",
                        marginBottom: "var(--space-2, 8px)",
                      }}
                    >
                      {l.modality} · {t("patient360.registeredAt")}{" "}
                      {String(l.createdAt || "").slice(0, 10)}
                    </div>
                    {first && last && (
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "var(--space-3, 12px)",
                        }}
                      >
                        <div>
                          <div
                            style={{
                              fontSize: 18,
                              fontWeight: 700,
                              color: "var(--color-primary-800)",
                            }}
                          >
                            {last.sizeMm}mm
                          </div>
                          <div
                            style={{
                              fontSize: 11,
                              color: "var(--text-muted, #94a3b8)",
                            }}
                          >
                            {t("patient360.latest")} (
                            {String(last.date).slice(0, 10)})
                          </div>
                        </div>
                        <div
                          style={{
                            fontSize: 12,
                            color: "var(--text-muted, #94a3b8)",
                          }}
                        >
                          →
                        </div>
                        <div>
                          <div
                            style={{
                              fontSize: 14,
                              fontWeight: 600,
                              color: "var(--text-secondary, #475569)",
                            }}
                          >
                            {first.sizeMm}mm
                          </div>
                          <div
                            style={{
                              fontSize: 11,
                              color: "var(--text-muted, #94a3b8)",
                            }}
                          >
                            {t("patient360.baseline")} (
                            {String(first.date).slice(0, 10)})
                          </div>
                        </div>
                        <span
                          style={{
                            marginLeft: "auto",
                            fontSize: 12,
                            fontWeight: 700,
                            padding: "2px 10px",
                            borderRadius: 999,
                            background:
                              change > 0
                                ? "var(--color-error-bg)"
                                : change < 0
                                  ? "var(--color-success-bg)"
                                  : "var(--color-info-bg)",
                            color:
                              change > 0
                                ? "#b91c1c"
                                : change < 0
                                  ? "#065f46"
                                  : "var(--color-primary-800)",
                          }}
                        >
                          {change > 0 ? "+" : ""}
                          {change}%
                        </span>
                      </div>
                    )}
                    {linked && (
                      <div
                        style={{
                          marginTop: 10,
                          padding: "8px 10px",
                          borderRadius: 6,
                          fontSize: 12,
                          background: "var(--color-info-bg)",
                          color: "var(--color-primary-800)",
                          display: "flex",
                          alignItems: "center",
                          gap: 6,
                        }}
                      >
                        <Stethoscope size={12} />
                        {t("patient360.linkedFollowup")}{" "}
                        {String(linked.nextDate || "").slice(0, 10)} ·{" "}
                        {linked.status}
                      </div>
                    )}
                  </div>
                </Col>
              );
            })}
          </Row>
        )}
      </Card>

      {/* 4. 费用汇总 */}
      <Card
        title={
          <span>
            <Wallet size={14} /> {t("patient360.financeSummary")}
          </span>
        }
        style={{ marginTop: "var(--space-4, 16px)", borderRadius: 12 }}
      >
        {financeSummary ? (
          <>
            <Row gutter={[12, 12]}>
              <Col xs={12} md={6}>
                <div
                  style={{
                    textAlign: "center",
                    padding: 14,
                    background: "var(--color-info-bg)",
                    borderRadius: 10,
                  }}
                >
                  <Statistic
                    title={t("patient360.totalCost")}
                    value={financeSummary.totalAmount}
                    precision={2}
                    prefix="¥"
                    valueStyle={{
                      color: "var(--color-primary-800)",
                      fontSize: 20,
                    }}
                  />
                </div>
              </Col>
              <Col xs={12} md={6}>
                <div
                  style={{
                    textAlign: "center",
                    padding: 14,
                    background: "var(--color-success-bg)",
                    borderRadius: 10,
                  }}
                >
                  <Statistic
                    title={t("patient360.paid")}
                    value={financeSummary.paidAmount}
                    precision={2}
                    prefix="¥"
                    valueStyle={{
                      color: "var(--color-success-800)",
                      fontSize: 20,
                    }}
                  />
                </div>
              </Col>
              <Col xs={12} md={6}>
                <div
                  style={{
                    textAlign: "center",
                    padding: 14,
                    background:
                      financeSummary.balance > 0
                        ? "var(--color-warning-bg)"
                        : "var(--color-success-bg)",
                    borderRadius: 10,
                  }}
                >
                  <Statistic
                    title={t("patient360.unpaid")}
                    value={financeSummary.balance}
                    precision={2}
                    prefix="¥"
                    valueStyle={{
                      color:
                        financeSummary.balance > 0
                          ? "var(--color-warning-700)"
                          : "var(--color-success-800)",
                      fontSize: 20,
                    }}
                  />
                </div>
              </Col>
              <Col xs={12} md={6}>
                <div
                  style={{
                    textAlign: "center",
                    padding: 14,
                    background: "var(--bg-card)",
                    borderRadius: 10,
                    border: "1px solid var(--border-color)",
                  }}
                >
                  <div
                    style={{
                      fontSize: 12,
                      color: "var(--text-secondary, #475569)",
                    }}
                  >
                    {t("patient360.insuranceSelfPay")}
                  </div>
                  <div
                    style={{ fontSize: 20, fontWeight: 700, color: "#7c3aed" }}
                  >
                    ¥{financeSummary.insuranceCovered} / ¥
                    {financeSummary.selfPay}
                  </div>
                  <div
                    style={{
                      fontSize: 11,
                      color: "var(--text-muted, #94a3b8)",
                      marginTop: 2,
                    }}
                  >
                    {t("patient360.unpaidCount", {
                      count: financeSummary.unpaid,
                    })}
                  </div>
                </div>
              </Col>
            </Row>
            <Divider style={{ margin: "12px 0" }} />
            <DataTable
              dataSource={invoices}
              rowKey="id"
              pagination={false}
              scroll={{ x: "max-content" }}
              columns={[
                {
                  title: t("patient360.examItem"),
                  dataIndex: "examItem",
                  key: "examItem",
                },
                {
                  title: t("patient360.examDate"),
                  dataIndex: "examDate",
                  key: "examDate",
                  width: 120,
                  render: (v: string) => String(v || "").slice(0, 10),
                },
                {
                  title: t("patient360.totalAmount"),
                  dataIndex: "totalAmount",
                  key: "totalAmount",
                  width: 100,
                  render: (v: number) => `¥${Number(v ?? 0).toFixed(2)}`,
                },
                {
                  title: t("patient360.insurance"),
                  dataIndex: "insuranceCovered",
                  key: "insuranceCovered",
                  width: 100,
                  render: (v: number) => `¥${Number(v ?? 0).toFixed(2)}`,
                },
                {
                  title: t("patient360.balance"),
                  dataIndex: "balance",
                  key: "balance",
                  width: 100,
                  render: (v: number) => (
                    <span
                      style={{
                        color:
                          Number(v ?? 0) > 0
                            ? "var(--color-error-700)"
                            : "var(--color-success-800)",
                        fontWeight: 600,
                      }}
                    >
                      ¥{Number(v ?? 0).toFixed(2)}
                    </span>
                  ),
                },
                {
                  title: t("patient360.status"),
                  dataIndex: "status",
                  key: "status",
                  width: 90,
                  render: (v: string) => (
                    <Tag
                      color={
                        String(v).toLowerCase().includes("paid")
                          ? "green"
                          : "orange"
                      }
                    >
                      {v}
                    </Tag>
                  ),
                },
              ]}
            />
          </>
        ) : (
          <Empty
            image={<Wallet size={48} style={{ opacity: 0.4 }} />}
            description={t("patient360.noFinanceRecord")}
            style={{ padding: "var(--space-4, 16px)" }}
          />
        )}
      </Card>

      {/* 5. 检查频次趋势 */}
      <Card
        title={
          <span>
            <LineChartIcon size={14} /> {t("patient360.freqTrend")}
          </span>
        }
        style={{ marginTop: "var(--space-4, 16px)", borderRadius: 12 }}
      >
        {examFreqTrend.length === 0 ? (
          <Empty
            image={<Inbox size={48} style={{ opacity: 0.4 }} />}
            description={t("patient360.noFreqData")}
            style={{ padding: "var(--space-4, 16px)" }}
          />
        ) : (
          <div>
            <div
              style={{
                display: "flex",
                alignItems: "flex-end",
                gap: 6,
                height: 140,
                padding: "0 8px",
              }}
            >
              {examFreqTrend.map((m) => (
                <div
                  key={m.month}
                  style={{
                    flex: 1,
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    gap: "var(--space-1, 4px)",
                  }}
                >
                  <div
                    style={{
                      fontSize: 11,
                      color: "var(--text-secondary, #475569)",
                    }}
                  >
                    {m.count}
                  </div>
                  <div
                    style={{
                      width: "70%",
                      height: `${m.percent * 0.9}px`,
                      minHeight: 6,
                      borderRadius: "3px 3px 0 0",
                      background:
                        m.count >=
                        Math.max(...examFreqTrend.map((x) => x.count))
                          ? "linear-gradient(180deg, var(--color-primary-800), var(--color-primary-500))"
                          : "linear-gradient(180deg, #93c5fd, #bfdbfe)",
                      transition: "height 0.3s",
                    }}
                    title={`${m.month}: ${m.count} 次`}
                  />
                  <span
                    style={{
                      fontSize: 10,
                      color: "var(--text-muted, #94a3b8)",
                    }}
                  >
                    {m.month.slice(5)}
                    {t("patient360.monthUnit")}
                  </span>
                </div>
              ))}
            </div>
            <div
              style={{
                marginTop: 10,
                fontSize: 12,
                color: "var(--text-secondary, #475569)",
              }}
            >
              {t("patient360.freqSummaryPrefix", {
                months: examFreqTrend.length,
              })}{" "}
              <strong>{exams.length}</strong> {t("patient360.freqSummaryMid")}{" "}
              <strong>{Math.max(...examFreqTrend.map((x) => x.count))}</strong>{" "}
              {t("patient360.freqSummarySuffix")}
            </div>
            <div
              style={{
                marginTop: 10,
                display: "flex",
                gap: "var(--space-3, 12px)",
                flexWrap: "wrap",
              }}
            >
              <span
                style={{
                  fontSize: 12,
                  color: "var(--text-secondary, #475569)",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "var(--space-1, 4px)",
                }}
              >
                <Activity size={12} /> {t("patient360.firstExam")}{" "}
                {stats?.firstExamDate || "—"}
              </span>
              <span
                style={{
                  fontSize: 12,
                  color: "var(--text-secondary, #475569)",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "var(--space-1, 4px)",
                }}
              >
                <Clock size={12} /> {t("patient360.lastExam")}{" "}
                {exams
                  .map((e) => e.examDate)
                  .filter(Boolean)
                  .sort()
                  .slice(-1)[0]
                  ?.slice(0, 10) || "—"}
              </span>
            </div>
          </div>
        )}
      </Card>

      {/* ============================================================
          [v3.0.6.11-99 Wave10B] 深化 II: 报告要点/对比剂/就诊时段分布
          ============================================================ */}
      {/* 6. 报告结构化要点卡 */}
      <Card
        title={
          <span>
            <FileText size={14} /> {t("patient360.reportKeyPoints")}
          </span>
        }
        style={{ marginTop: "var(--space-4, 16px)", borderRadius: 12 }}
      >
        {exams.length === 0 ? (
          <Empty
            image={<Inbox size={48} style={{ opacity: 0.4 }} />}
            description={t("patient360.noReportPoints")}
            style={{ padding: "var(--space-4, 16px)" }}
          />
        ) : (
          <Row gutter={[12, 12]}>
            {exams
              .filter((ex) => ex.findings || ex.diagnosis)
              .slice(0, 3)
              .map((ex) => (
                <Col xs={24} md={12} xl={8} key={ex.id}>
                  <div
                    style={{
                      padding: 14,
                      borderRadius: 10,
                      border: "1px solid var(--border-color)",
                      background: "var(--bg-card)",
                      height: "100%",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "var(--space-2, 8px)",
                        marginBottom: "var(--space-2, 8px)",
                        flexWrap: "wrap",
                      }}
                    >
                      <span
                        style={{
                          fontWeight: 700,
                          color: "var(--color-primary-800)",
                          fontSize: 12,
                        }}
                      >
                        {ex.examItemName}
                      </span>
                      <Tag color="blue">{ex.modality}</Tag>
                      <span
                        style={{
                          fontSize: 11,
                          color: "var(--text-muted, #94a3b8)",
                          marginLeft: "auto",
                        }}
                      >
                        {String(ex.examDate || "").slice(0, 10)}
                      </span>
                    </div>
                    <div
                      style={{
                        fontSize: 12,
                        color: "var(--text-primary, #334155)",
                        lineHeight: 1.7,
                        marginBottom: "var(--space-2, 8px)",
                        maxHeight: 84,
                        overflow: "hidden",
                      }}
                    >
                      <strong style={{ color: "var(--color-primary-800)" }}>
                        {t("patient360.findingsLabel")}
                      </strong>{" "}
                      {ex.findings || t("patient360.notFilled")}
                    </div>
                    <div
                      style={{
                        fontSize: 12,
                        lineHeight: 1.7,
                        padding: "8px 10px",
                        borderRadius: 6,
                        background: ex.criticalFinding
                          ? "var(--color-error-bg)"
                          : "var(--color-info-bg)",
                        color: ex.criticalFinding
                          ? "#991b1b"
                          : "var(--color-primary-800)",
                      }}
                    >
                      <strong>{t("patient360.diagnosisLabel")}</strong>{" "}
                      {ex.diagnosis || "—"}
                      {ex.criticalFinding && (
                        <Tag
                          color="red"
                          style={{ marginLeft: "var(--space-2, 8px)" }}
                        >
                          {t("patient360.critical")}
                        </Tag>
                      )}
                    </div>
                  </div>
                </Col>
              ))}
          </Row>
        )}
      </Card>

      {/* 7. 对比剂与就诊时段分布 */}
      <Card
        title={
          <span>
            <Activity size={14} /> {t("patient360.visitProfile")}
          </span>
        }
        style={{ marginTop: "var(--space-4, 16px)", borderRadius: 12 }}
      >
        {(() => {
          const contrastCount = exams.filter(
            (e) =>
              String(e.findings || "").includes("对比剂") ||
              String(e.deviceName || "").includes("增强") ||
              String(e.examItemName).includes("增强"),
          ).length;
          const hourBuckets = {
            "上午 (8-12)": 0,
            "下午 (12-18)": 0,
            "晚间 (18-24)": 0,
            "凌晨 (0-8)": 0,
          };
          exams.forEach((e) => {
            const t = String(e.examDate || "");
            const h = Number(t.slice(11, 13) || 12);
            if (h >= 8 && h < 12) hourBuckets["上午 (8-12)"] += 1;
            else if (h >= 12 && h < 18) hourBuckets["下午 (12-18)"] += 1;
            else if (h >= 18) hourBuckets["晚间 (18-24)"] += 1;
            else hourBuckets["凌晨 (0-8)"] += 1;
          });
          const total = exams.length;
          const maxBucket = Math.max(1, ...Object.values(hourBuckets));
          return (
            <Row gutter={[12, 12]}>
              <Col xs={24} md={12}>
                <div
                  style={{
                    fontSize: 12,
                    fontWeight: 700,
                    color: "var(--color-primary-800)",
                    marginBottom: 10,
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                  }}
                >
                  <Activity size={13} /> {t("patient360.contrastUsage")}
                </div>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "var(--space-4, 16px)",
                    padding: "12px 0",
                  }}
                >
                  <div
                    style={{
                      position: "relative",
                      width: 90,
                      height: 90,
                      flexShrink: 0,
                    }}
                  >
                    <svg viewBox="0 0 100 100" width={90} height={90}>
                      <circle
                        cx="50"
                        cy="50"
                        r="42"
                        fill="none"
                        stroke="#e2e8f0"
                        strokeWidth="16"
                      />
                      <circle
                        cx="50"
                        cy="50"
                        r="42"
                        fill="none"
                        stroke="#8b5cf6"
                        strokeWidth="16"
                        strokeDasharray={`${(contrastCount / Math.max(1, total)) * 264} 264`}
                        transform="rotate(-90 50 50)"
                      />
                      <text
                        x="50"
                        y="48"
                        textAnchor="middle"
                        fontSize="16"
                        fontWeight="700"
                        fill="var(--color-primary-800)"
                      >
                        {total > 0
                          ? Math.round((contrastCount / total) * 100)
                          : 0}
                        %
                      </text>
                      <text
                        x="50"
                        y="63"
                        textAnchor="middle"
                        fontSize="8"
                        fill="#94a3b8"
                      >
                        {t("patient360.contrastRatio")}
                      </text>
                    </svg>
                  </div>
                  <div style={{ flex: 1 }}>
                    <div
                      style={{
                        fontSize: 12,
                        color: "var(--text-secondary, #475569)",
                        marginBottom: 6,
                      }}
                    >
                      {t("patient360.contrastExamPrefix")}{" "}
                      <strong style={{ color: "#8b5cf6" }}>
                        {contrastCount}
                      </strong>{" "}
                      {t("patient360.contrastExamMid")} <strong>{total}</strong>{" "}
                      {t("patient360.contrastExamSuffix")}
                    </div>
                    <div
                      style={{
                        fontSize: 11,
                        color: "var(--text-muted, #94a3b8)",
                        lineHeight: 1.6,
                      }}
                    >
                      {t("patient360.contrastHint")}
                    </div>
                  </div>
                </div>
              </Col>
              <Col xs={24} md={12}>
                <div
                  style={{
                    fontSize: 12,
                    fontWeight: 700,
                    color: "var(--color-primary-800)",
                    marginBottom: 10,
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                  }}
                >
                  <Clock size={13} /> {t("patient360.hourDistribution")}
                </div>
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: "var(--space-2, 8px)",
                  }}
                >
                  {Object.entries(hourBuckets).map(([label, count]) => (
                    <div key={label}>
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          fontSize: 12,
                          marginBottom: 3,
                        }}
                      >
                        <span
                          style={{ color: "var(--text-secondary, #475569)" }}
                        >
                          {label}
                        </span>
                        <span
                          style={{
                            color: "var(--color-primary-800)",
                            fontWeight: 700,
                          }}
                        >
                          {count} {t("patient360.times")}
                        </span>
                      </div>
                      <div
                        style={{
                          height: 7,
                          background: "var(--bg-primary, #f8fafc)",
                          borderRadius: 4,
                          overflow: "hidden",
                        }}
                      >
                        <div
                          style={{
                            width: `${(count / maxBucket) * 100}%`,
                            height: "100%",
                            borderRadius: 4,
                            background:
                              "linear-gradient(90deg, var(--color-primary-500), var(--color-primary-800))",
                            transition: "width 0.3s",
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
                <div
                  style={{
                    marginTop: "var(--space-2, 8px)",
                    fontSize: 11,
                    color: "var(--text-muted, #94a3b8)",
                  }}
                >
                  {t("patient360.peakHour")}{" "}
                  {Object.entries(hourBuckets).sort(
                    (a, b) => b[1] - a[1],
                  )[0]?.[0] || "—"}
                </div>
              </Col>
            </Row>
          );
        })()}
      </Card>
    </PageContainer>
  );
}

function FileText({ size }: { size?: number }) {
  return <FileTextIcon size={size || 14} />;
}
