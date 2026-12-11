// v3.0.6: Shell component - orchestrates sub-components
import { useState, useEffect, useMemo } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  ShieldAlert,
  CheckCircle,
  CheckSquare,
  Activity,
  ListOrdered,
  AlarmClock,
  BarChart3,
  TrendingUp,
  Printer,
} from "lucide-react";
import { message, Typography, Tag, Button } from "antd";
import { t } from "../../i18n/appI18n";
// [v3.0.6.11-105 Wave 2C] 国标指标联动: RQI-RCV-04 危急值 10min 通报完成率
import { RqiIndicatorLink } from "../../components/qc/RqiIndicatorLink";
import { useCriticalStore } from "../../store";
import { realtime, type RealtimePayload } from "../../services/realtime";
import { LoadingBanner, ErrorBanner } from "../../components/feedback";
import {
  toStoreStatus,
  STATUS_CONFIG,
  SEVERITY_CONFIG,
  fromCriticalDto,
  severityEnum,
} from "./types";
import type { CriticalValue, FollowUpRecord } from "./types";
import type {
  NationalDiagnosesResult,
  NotificationMethod,
} from "../../services/api/criticalApi";
import { criticalApi } from "../../services/api/criticalApi";
import { CriticalValueStatsSection } from "./CriticalValueStatsSection";
import { CriticalValueListSection } from "./CriticalValueListSection";
import { CriticalValueModals } from "./CriticalValueModals";
import { CriticalStateActions, STATE_TO_STATUS } from "./CriticalStateActions";
import BatchActionBar from "../../components/batch/BatchActionBar";
import { useOperationLog } from "../../hooks/useOperationLog";
import {
  useKeyboardShortcuts,
  useNavigationShortcuts,
  SHORTCUTS,
} from "../../hooks/useKeyboardShortcuts";
import { canApprove } from "../../services/auth/rbacService";
import { exportRowsToCsv } from "../../utils/exportRowsToCsv";
import { printHtml, printTableHtml } from "../../utils/printDocument";
import { ClosedLoopTracker5Nodes } from "./CriticalValueTimeline";
import { DetailPanel } from "./CriticalValueDetail";
import { criticalExtApi } from "../../services/api";
// [G005 v3.0.6.11-104 Wave 5B] 危急值多入口收敛: 4 个旧页面内嵌为 Tab
// 旧路由 /critical-value-center /critical-value-5step /critical-alert /critical-value-stats → /critical-value?tab=xxx
import CriticalValueCenterPage from "../CriticalValueCenterPage";
import CriticalValue5StepPage from "./CriticalValue5StepPage";
import CriticalAlertPage from "./CriticalAlertPage";
import CriticalValueStatsPage from "../CriticalValueStatsPage";
// [G005 v3.0.6.12] V3 危急值升级统计仪表盘 + 数据模型
import { CriticalStatsDashboard } from "../../components/v3/critical/CriticalStatsDashboard";
import type { CriticalValueV2 } from "../../components/v3/critical/CriticalEscalationV2";

const { Title } = Typography;

const TABS = [
  {
    key: "workbench",
    label: t("critical.tabWorkbench"),
    icon: <ShieldAlert size={15} />,
  },
  // [v3.0.6.11-104 Wave 5B] 吸收 CriticalValueCenterPage (旧 /critical-value-center)
  {
    key: "center",
    label: t("critical.tabCenter"),
    icon: <Activity size={15} />,
  },
  // [v3.0.6.11-104 Wave 5B] 吸收 CriticalValue5StepPage (旧 /critical-value-5step)
  {
    key: "5step",
    label: t("critical.tab5Step"),
    icon: <ListOrdered size={15} />,
  },
  // [v3.0.6.11-104 Wave 5B] 吸收 CriticalAlertPage 聚合列表 (旧 /critical-alert, 含 W2C)
  {
    key: "alert",
    label: t("critical.tabAlert"),
    icon: <AlarmClock size={15} />,
  },
  // [v3.0.6.11-104 Wave 5B] 吸收 CriticalValueStatsPage 统计扩展 (旧 /critical-value-stats, 含 W2D)
  {
    key: "stats",
    label: t("critical.tabStats"),
    icon: <BarChart3 size={15} />,
  },
  // [G005 v3.0.6.12] 升级统计仪表盘 (CriticalStatsDashboard)
  {
    key: "v3stats",
    label: t("critical.tabV3Stats"),
    icon: <TrendingUp size={15} />,
  },
  // [v3.0.6.16-4b] 国标 13 类危急值诊断字典 (GET /criticals/national-diagnoses)
  {
    key: "national",
    label: t("stage4b.critical.nationalDict"),
    icon: <ListOrdered size={15} />,
  },
];

// [v3.0.6.11-107] 前端筛选 → 后端 10 态 (overdue 为派生筛选项, 不走 state 查询)
const CRITICAL_STATUS_TO_STATE: Record<string, string> = {
  pending: "FOUND",
  notified: "NOTIFIED",
  voice_called: "VOICE_CALLED",
  acknowledged: "ACKNOWLEDGED",
  receipted: "RECEIPTED",
  resolving: "RESOLVING",
  resolved: "RESOLVED",
  closed_loop: "CLOSED_LOOP",
  escalated: "ESCALATED",
  cancelled: "CANCELLED",
};
const CRITICAL_SEVERITY_ENUMS = ["CRITICAL", "URGENT", "HIGH", "LOW"] as const;

function toSeverityParam(filter: string): string | undefined {
  if (!filter || filter === "全部") return undefined;
  const upper = filter.toUpperCase();
  return (CRITICAL_SEVERITY_ENUMS as readonly string[]).includes(upper)
    ? upper
    : undefined;
}

export default function CriticalValuePage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { log } = useOperationLog("critical_value");
  // [G005 v3.0.6.11-104 Wave 5B] Tab 枢纽: ?tab=workbench|center|5step|alert|stats
  const [activeTab, setActiveTab] = useState<string>(
    () => searchParams.get("tab") ?? "workbench",
  );
  // [v3.0.6.17-4] 外部导航/浏览器前进后退时同步 Tab; 点击时回写 URL (对齐 QCPage.selectTab)
  useEffect(() => {
    const tab = searchParams.get("tab");
    if (tab) setActiveTab(tab);
  }, [searchParams]);
  const selectTab = (key: string) => {
    setActiveTab(key);
    const next = new URLSearchParams(searchParams);
    next.set("tab", key);
    setSearchParams(next, { replace: true });
  };
  // [v3.0.6.16-4b] 国标诊断字典
  const [nationalDiagnoses, setNationalDiagnoses] =
    useState<NationalDiagnosesResult | null>(null);
  const [nationalLoading, setNationalLoading] = useState(false);
  const [nationalError, setNationalError] = useState<string | null>(null);

  useEffect(() => {
    if (activeTab !== "national" || nationalDiagnoses) return;
    let cancelled = false;
    setNationalLoading(true);
    void (async () => {
      try {
        const res = await criticalApi.getNationalDiagnoses();
        if (cancelled) return;
        if (!res.success || !res.data) {
          setNationalError(
            res.error?.message ?? t("stage4b.critical.dictLoadFailed"),
          );
          return;
        }
        setNationalDiagnoses(res.data);
        setNationalError(null);
      } catch (err) {
        if (!cancelled)
          setNationalError(
            (err as Error)?.message ?? t("stage4b.critical.dictLoadFailed"),
          );
      } finally {
        if (!cancelled) setNationalLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [activeTab, nationalDiagnoses]);

  const [statusFilter, setStatusFilter] = useState<string>("全部");
  const [modalityFilter, setModalityFilter] = useState<string>("全部");
  const [severityFilter, setSeverityFilter] = useState<string>("全部");
  const [timeRangeFilter, setTimeRangeFilter] = useState<string>("全部");
  const [dateRange, setDateRange] = useState("2026-05-01");
  const [search, setSearch] = useState("");
  const criticalQuery = useMemo(
    () => ({
      take: 200,
      state: CRITICAL_STATUS_TO_STATE[statusFilter],
      severity: toSeverityParam(severityFilter),
      dateFrom: dateRange || undefined,
    }),
    [statusFilter, severityFilter, dateRange],
  );
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [selectedCV, setSelectedCV] = useState<CriticalValue | null>(null);
  const [detailTab, setDetailTab] = useState(0);
  const [showSettings, setShowSettings] = useState(false);
  const [showProcessModal, setShowProcessModal] = useState(false);
  const [processCV, setProcessCV] = useState<CriticalValue | null>(null);
  const [showTransferModal, setShowTransferModal] = useState(false);
  const [transferCV, setTransferCV] = useState<CriticalValue | null>(null);
  const [criticalValues, setCriticalValues] = useState<CriticalValue[]>([]);
  const [followUpRecords, setFollowUpRecords] = useState<FollowUpRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [toast, setToast] = useState<{
    show: boolean;
    message: string;
    type: "success" | "error";
  }>({ show: false, message: "", type: "success" });
  const [showNotifyModal, setShowNotifyModal] = useState(false);
  const [notifyCV, setNotifyCV] = useState<CriticalValue | null>(null);
  const [notifyPhone, setNotifyPhone] = useState("");
  const [notifyNotes, setNotifyNotes] = useState("");
  const [notifyMethod, setNotifyMethod] = useState<string>("SYSTEM");
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [confirmType, setConfirmType] = useState<"notify" | "process">(
    "notify",
  );
  const [confirmMessage, setConfirmMessage] = useState("");
  const [showVoiceCallModal, setShowVoiceCallModal] = useState(false);
  const [voiceCallCV, setVoiceCallCV] = useState<CriticalValue | null>(null);
  const [voiceCallPhone, setVoiceCallPhone] = useState("");
  const [showReceiptModal, setShowReceiptModal] = useState(false);
  const [receiptCV, setReceiptCV] = useState<CriticalValue | null>(null);
  const [receiptDoctor, setReceiptDoctor] = useState("");
  const [receiptComment, setReceiptComment] = useState("");
  // [F-6] 临床回执签名 (真实可操作, 随回执提交)
  const [receiptSignature, setReceiptSignature] = useState("");
  // [v3.0.6.17-4] 接收人复述危急值原文 (后端 readBackText 必填)
  const [receiptReadBack, setReceiptReadBack] = useState("");
  // [W2-A] 升级操作 (POST /criticals/escalate)
  const [showEscalateModal, setShowEscalateModal] = useState(false);
  const [escalateCV, setEscalateCV] = useState<CriticalValue | null>(null);
  const [escalateTo, setEscalateTo] = useState("");
  const [escalateDept, setEscalateDept] = useState("");
  const [escalateReason, setEscalateReason] = useState("");
  // [W2-A] 详情完整信息 + 操作历史 (GET /criticals/:id + /criticals/:id/history)
  const [historyEvents, setHistoryEvents] = useState<
    { time: string; event: string; user: string; detail?: string }[]
  >([]);
  const [cvActionBusy, setCvActionBusy] = useState(false);
  const [exportingRegister, setExportingRegister] = useState(false);
  const [printingRegister, setPrintingRegister] = useState(false);

  // [W2-1] 支持从工作列表跳转携带筛选: ?search=<患者姓名/检查号>&patientId=&examId=
  useEffect(() => {
    const q = searchParams.get("search") ?? searchParams.get("q");
    if (q) setSearch(q);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      setLoading(true);
      await useCriticalStore.getState().load(criticalQuery);
      if (cancelled) return;
      const { values, error } = useCriticalStore.getState();
      if (values.length > 0) {
        setCriticalValues(values.map(fromCriticalDto));
        setLoadError(null);
      } else if (error) {
        // [F-1] 接口失败 → 错误横幅; 空列表 → 由列表自身空态承接, 不弹错误横幅
        setLoadError(error);
      } else {
        setCriticalValues([]);
        setLoadError(null);
      }
      setLoading(false);
      // [W2-4] 患者详情"危急值"跳转: /critical-value?cvId=xxx 自动打开该危急值详情
      const cvId = new URLSearchParams(window.location.search).get("cvId");
      if (cvId) {
        const target = values.map(fromCriticalDto).find((c) => c.id === cvId);
        if (target) setSelectedCV(target);
      }
    })();
    return () => {
      cancelled = true;
      // [G005 PERF1] 卸载时释放: 停止 actor + 清除 60s 升级定时器, 防止内存泄漏
      useCriticalStore.getState().dispose?.();
    };
  }, [criticalQuery]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const res = await criticalExtApi.listFollowUpRecords();
        // [G005 P0] 列表形状兼容: MSW 裸数组 / Nest {items,total}
        const followUpItems = Array.isArray(res.data)
          ? (res.data as unknown[])
          : ((res.data as { items?: unknown[] } | null)?.items ?? []);
        if (!cancelled && res.success) {
          setFollowUpRecords(followUpItems as FollowUpRecord[]);
        }
      } catch {
        // API may not be available
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // [W4-2] 实时推送: 危急值新事件 (创建/通知/升级/回执/状态更新) 即时提示 + 自动刷新
  useEffect(() => {
    realtime.connect();
    const offNotify = realtime.subscribe(
      "notify",
      (payload: RealtimePayload) => {
        if (payload?.type !== "CRITICAL") return;
        const title =
          typeof payload.title === "string"
            ? payload.title
            : t("criticalValuePage.criticalEvent");
        const content =
          typeof payload.content === "string" ? payload.content : "";
        message.warning({
          content: `${title}${content ? "：" + content : ""}`,
          duration: 6,
        });
        void useCriticalStore.getState().load();
      },
    );
    const offWorklist = realtime.subscribe("worklist-refresh", () => {
      void useCriticalStore.getState().load();
    });
    return () => {
      offNotify();
      offWorklist();
    };
  }, []);

  // [G005] 危急值时间解析: createdAt 优先, 缺失回退 reportedTime
  const cvTimeMs = (cv: CriticalValue): number => {
    const raw = cv.createdAt || cv.reportedTime || "";
    const ts = Date.parse(raw.includes("T") ? raw : raw.replace(" ", "T"));
    return Number.isNaN(ts) ? Number.NaN : ts;
  };

  const matchesFilters = (cv: CriticalValue): boolean => {
    if (search) {
      const s = search.trim().toLowerCase();
      const haystack = [
        cv.patientName,
        cv.id,
        cv.accessionNumber,
        cv.patientNo,
        cv.examItemName,
      ].map((v) => String(v ?? "").toLowerCase());
      if (!haystack.some((v) => v.includes(s))) return false;
    }
    const cvStoreStatus = toStoreStatus(String(cv.status));
    if (statusFilter === "overdue") {
      // [v3.0.6.17-4] 优先后端 SLA 标记 (5/10 分钟), 旧数据回退 2 小时
      const ts = cvTimeMs(cv);
      const terminal = ["resolved", "closed_loop", "cancelled"].includes(
        cvStoreStatus,
      );
      const overdue =
        !terminal &&
        (cv.ackOverdue ||
          cv.notifyOverdue ||
          (!Number.isNaN(ts) && Date.now() - ts > 120 * 60 * 1000));
      if (!overdue) return false;
    } else if (statusFilter !== "全部" && cvStoreStatus !== statusFilter)
      return false;
    if (modalityFilter !== "全部" && cv.modality !== modalityFilter)
      return false;
    if (
      severityFilter !== "全部" &&
      severityEnum(cv.severity) !== severityFilter.toUpperCase()
    )
      return false;
    // [G005] 时限筛选: createdAt 相对时间窗 (30分钟内/1小时内/2小时内/超时)
    if (timeRangeFilter !== "全部") {
      const ts = cvTimeMs(cv);
      if (!Number.isNaN(ts)) {
        const ageMs = Date.now() - ts;
        const WINDOW: Record<string, number> = {
          "30分钟内": 30 * 60 * 1000,
          "1小时内": 60 * 60 * 1000,
          "2小时内": 120 * 60 * 1000,
        };
        if (timeRangeFilter === "超时") {
          if (ageMs <= (WINDOW["2小时内"] ?? 0)) return false;
        } else {
          const limitMs = WINDOW[timeRangeFilter];
          if (limitMs !== undefined && ageMs > limitMs) return false;
        }
      }
    }
    // [G005] 日期筛选: 只保留所选日期当天及之后创建的危急值
    if (dateRange) {
      const dayStart = Date.parse(`${dateRange}T00:00:00`);
      const ts = cvTimeMs(cv);
      if (!Number.isNaN(dayStart) && !Number.isNaN(ts) && ts < dayStart)
        return false;
    }
    return true;
  };
  const filtered = criticalValues.filter(matchesFilters);

  // [G005 v3.0.6.17] 危急值登记本导出/打印共用: 按当前后端筛选条件重取全量 (take 1000) 再套用同一前端过滤
  const buildRegisterRows = async (): Promise<{
    rows: Record<string, string>[];
    summary: string;
  } | null> => {
    const res = await criticalApi.list({ ...criticalQuery, take: 1000 });
    if (!res.success) {
      message.error(
        res.error?.message ?? t("criticalValuePage.exportRegisterFailed"),
      );
      return null;
    }
    const all = (res.data?.items ?? []).map(fromCriticalDto);
    const rows = all.filter(matchesFilters);
    if (rows.length === 0) {
      message.warning(t("criticalValuePage.exportRegisterEmpty"));
      return null;
    }
    const severityLabel = (raw?: string): string => {
      const key = severityEnum(raw);
      return key
        ? (SEVERITY_CONFIG[key]?.label ?? String(raw ?? ""))
        : String(raw ?? "");
    };
    const minutesBetween = (from?: string, to?: string): number | null => {
      if (!from || !to) return null;
      const start = Date.parse(from);
      const end = Date.parse(to);
      if (Number.isNaN(start) || Number.isNaN(end)) return null;
      return Math.round((end - start) / 60000);
    };
    const line: Record<string, (cv: CriticalValue) => string> = {
      [t("coreWorkflowC.critPage.csvRegisteredAt")]: (cv: CriticalValue) =>
        cv.createdAt || cv.reportedTime || cv.examTime || "",
      [t("coreWorkflowC.critPage.csvPatient")]: (cv: CriticalValue) =>
        cv.patientName || cv.patientId || "",
      [t("coreWorkflowC.critPage.csvPatientNo")]: (cv: CriticalValue) =>
        cv.inpatientNo || cv.outpatientNo || cv.patientNo || cv.patientId || "",
      [t("coreWorkflowC.critPage.csvExamItem")]: (cv: CriticalValue) =>
        cv.examItemName || cv.modality || cv.examId || "",
      [t("coreWorkflowC.critPage.csvCriticalContent")]: (cv: CriticalValue) =>
        cv.criticalFinding || cv.findingDetails || "",
      [t("coreWorkflowC.critPage.csvSeverity")]: (cv: CriticalValue) =>
        severityLabel(String(cv.severity)),
      [t("coreWorkflowC.critPage.csvFoundAt")]: (cv: CriticalValue) =>
        cv.createdAt || cv.reportedTime || cv.examTime || "",
      [t("coreWorkflowC.critPage.csvNotifiedAt")]: (cv: CriticalValue) =>
        cv.notifiedAt || "",
      [t("coreWorkflowC.critPage.csvNotifiedBy")]: (cv: CriticalValue) =>
        cv.notifiedBy || cv.voiceCalledBy || cv.reportedByName || "",
      [t("coreWorkflowC.critPage.csvReceiver")]: (cv: CriticalValue) =>
        cv.ackedBy || cv.confirmedBy || cv.receivingDoctorName || "",
      [t("coreWorkflowC.critPage.csvReceivedAt")]: (cv: CriticalValue) =>
        cv.acknowledgedAt || cv.ackedAt || cv.confirmedAt || "",
      [t("coreWorkflowC.critPage.csvStatus")]: (cv: CriticalValue) =>
        STATUS_CONFIG[toStoreStatus(String(cv.status))]?.label ?? cv.status,
      [t("coreWorkflowC.critPage.csvClosedAt")]: (cv: CriticalValue) =>
        cv.closedAt || cv.resolvedAt || "",
      [t("coreWorkflowC.critPage.csvWithin10Min")]: (cv: CriticalValue) => {
        const mins = minutesBetween(
          cv.createdAt || cv.reportedTime,
          cv.notifiedAt,
        );
        return mins === null
          ? t("coreWorkflowC.critPage.no")
          : mins <= 10
            ? t("coreWorkflowC.critPage.yes")
            : t("coreWorkflowC.critPage.no");
      },
    };
    const exported = rows.map((cv) => {
      const record: Record<string, string> = {};
      for (const [key, pick] of Object.entries(line)) {
        record[key] = String(pick(cv) ?? "");
      }
      return record;
    });
    const summary = [
      statusFilter === "全部"
        ? t("coreWorkflowC.critPage.allStatuses")
        : statusFilter,
      severityFilter === "全部"
        ? t("coreWorkflowC.critPage.allSeverities")
        : severityFilter,
      dateRange || t("coreWorkflowC.critPage.allDates"),
    ].join("_");
    return { rows: exported, summary };
  };

  const handleExportRegister = async () => {
    setExportingRegister(true);
    try {
      const result = await buildRegisterRows();
      if (!result) return;
      exportRowsToCsv(
        result.rows,
        `${t("coreWorkflowC.critPage.exportFileName")}_${result.summary}`,
      );
      log("export_register", "critical-value", { count: result.rows.length });
      message.success(
        t("criticalValuePage.exportRegisterSuccess", {
          count: result.rows.length,
        }),
      );
    } catch (err) {
      message.error(
        err instanceof Error
          ? err.message
          : t("criticalValuePage.exportRegisterFailed"),
      );
    } finally {
      setExportingRegister(false);
    }
  };

  const handlePrintRegister = async () => {
    setPrintingRegister(true);
    try {
      const result = await buildRegisterRows();
      if (!result) return;
      const headers = Object.keys(result.rows[0] ?? {});
      const data = result.rows.map((row) =>
        headers.map((key) => row[key] ?? ""),
      );
      const body = [
        `<div class="print-title">${t("printExport.criticalRegister.title")}</div>`,
        `<div class="print-sub">${result.summary}</div>`,
        printTableHtml(headers, data),
      ].join("");
      if (!printHtml(t("printExport.criticalRegister.title"), body)) {
        message.error(t("printExport.printFailed"));
      }
    } catch (err) {
      message.error(
        err instanceof Error
          ? err.message
          : t("criticalValuePage.exportRegisterFailed"),
      );
    } finally {
      setPrintingRegister(false);
    }
  };

  // [G005 v3.0.6.12] 页面危急值 → V2 统计模型适配 (供 CriticalStatsDashboard 使用)
  const statsValues: CriticalValueV2[] = useMemo(
    () =>
      criticalValues.map((cv) => {
        const status = toStoreStatus(String(cv.status));
        const acked = [
          "acknowledged",
          "receipted",
          "resolving",
          "resolved",
          "closed_loop",
        ].includes(status);
        return {
          id: cv.id,
          triggeredAt: cv.createdAt || cv.reportedTime || "",
          category:
            severityEnum(cv.severity) === "CRITICAL"
              ? "LIFE_THREATENING"
              : severityEnum(cv.severity) === "URGENT"
                ? "URGENT"
                : "IMPORTANT",
          notifyStatus: acked ? "ACKED" : status.toUpperCase(),
          recipient:
            cv.receivingDoctorName ||
            cv.receivingDepartment ||
            cv.reportedByName ||
            "-",
          ackedAt: cv.acknowledgedTime,
        };
      }),
    [criticalValues],
  );

  const toggleSelect = (id: string) => {
    const newSet = new Set(selectedIds);
    if (newSet.has(id)) newSet.delete(id);
    else newSet.add(id);
    setSelectedIds(newSet);
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === filtered.length) setSelectedIds(new Set());
    else setSelectedIds(new Set(filtered.map((c) => c.id)));
  };

  const handleProcess = (cv: CriticalValue) => {
    setProcessCV(cv);
    setShowProcessModal(true);
  };
  // [W2-A] 详情: 先本地列表即时展示, 再并行拉取完整信息 + 操作历史
  const handleViewDetail = (cv: CriticalValue) => {
    setSelectedCV(cv);
    setDetailTab(0);
    setHistoryEvents([]);
    void (async () => {
      const [detailRes, historyRes] = await Promise.allSettled([
        criticalApi.getById(cv.id),
        criticalApi.listHistory(cv.id),
      ]);
      const detail = detailRes.status === "fulfilled" ? detailRes.value : null;
      if (detail?.success && detail.data) {
        const mapped = fromCriticalDto(detail.data);
        setSelectedCV((prev) =>
          prev && prev.id === cv.id ? { ...prev, ...mapped } : prev,
        );
      }
      const history =
        historyRes.status === "fulfilled" ? historyRes.value : null;
      if (history?.success && Array.isArray(history.data)) {
        setHistoryEvents(
          (history.data as Array<Record<string, unknown>>).map((h) => ({
            time: String(h.at ?? h.time ?? h.createdAt ?? ""),
            event: String(
              h.action ?? h.type ?? h.event ?? t("criticalValuePage.operation"),
            ),
            user: String(h.by ?? h.user ?? h.operator ?? ""),
            detail: [h.note, h.message, h.detail].find(
              (x) => typeof x === "string" && x,
            ) as string | undefined,
          })),
        );
      }
    })();
  };

  const showToast = (
    message: string,
    type: "success" | "error" = "success",
  ) => {
    setToast({ show: true, message, type });
    setTimeout(
      () => setToast({ show: false, message: "", type: "success" }),
      3000,
    );
  };

  // [F-1] 动作失败时展示接口真实错误 (store 动作失败会 reject), 不再统一弹「成功」
  const showActionError = (err: unknown) => {
    const detail = err instanceof Error ? err.message : String(err ?? "");
    message.error(detail || t("common.status.failed"));
  };

  const handleVoiceCall = (cv: CriticalValue) => {
    setVoiceCallCV(cv);
    setVoiceCallPhone(cv.phone || "");
    setShowVoiceCallModal(true);
  };

  const handleConfirmVoiceCall = async () => {
    setCvActionBusy(true);
    try {
      if (voiceCallCV) {
        await useCriticalStore
          .getState()
          .voiceCall(voiceCallCV.id, voiceCallPhone);
        log("voice_call", voiceCallCV.id, { phone: voiceCallPhone });
        showToast(t("criticalValuePage.phoneRecorded"));
      }
      setShowVoiceCallModal(false);
      setVoiceCallCV(null);
      setVoiceCallPhone("");
    } catch (err) {
      showActionError(err);
    } finally {
      setCvActionBusy(false);
    }
  };

  const handleAcknowledge = async (cv: CriticalValue) => {
    setCvActionBusy(true);
    try {
      await useCriticalStore.getState().acknowledge(cv.id);
      log("acknowledge", cv.id);
      showToast(t("criticalValuePage.clinicalAck"));
    } catch (err) {
      showActionError(err);
    } finally {
      setCvActionBusy(false);
    }
  };

  const handleClinicalReceipt = (cv: CriticalValue) => {
    setReceiptCV(cv);
    setReceiptDoctor("");
    setReceiptComment("");
    setReceiptSignature("");
    setReceiptReadBack("");
    setShowReceiptModal(true);
  };

  const handleConfirmReceipt = async () => {
    setCvActionBusy(true);
    try {
      if (receiptCV) {
        if (!receiptReadBack.trim()) {
          message.warning(t("cvModals.readBackRequired"));
          return;
        }
        await useCriticalStore.getState().clinicalReceipt(receiptCV.id, {
          readBackText: receiptReadBack.trim(),
          signature: receiptSignature || undefined,
          comment: receiptComment,
        });
        log("clinical_receipt", receiptCV.id, {
          readBack: receiptReadBack.trim(),
        });
        showToast(t("criticalValuePage.receiptRecorded"));
      }
      setShowReceiptModal(false);
      setReceiptCV(null);
      setReceiptDoctor("");
      setReceiptComment("");
      setReceiptSignature("");
      setReceiptReadBack("");
    } catch (err) {
      showActionError(err);
    } finally {
      setCvActionBusy(false);
    }
  };

  const handleContactClinical = (cv: CriticalValue) => {
    setNotifyCV(cv);
    setNotifyPhone(cv.phone || "");
    setNotifyNotes("");
    setNotifyMethod("SYSTEM");
    setShowNotifyModal(true);
  };

  const handleConfirmNotify = async () => {
    setCvActionBusy(true);
    try {
      if (notifyCV) {
        await useCriticalStore
          .getState()
          .notify(notifyCV.id, notifyMethod as NotificationMethod);
        log("notify", notifyCV.id, { method: notifyMethod });
        showToast(t("criticalValuePage.notifySent"));
      }
      setShowNotifyModal(false);
      setNotifyCV(null);
    } catch (err) {
      showActionError(err);
    } finally {
      setCvActionBusy(false);
    }
  };

  // [W2-A] 升级: 输入升级对象 + 原因 → POST /criticals/escalate
  const handleEscalate = (cv: CriticalValue) => {
    setEscalateCV(cv);
    setEscalateTo("");
    setEscalateDept("");
    setEscalateReason(t("criticalValuePage.escalateTimeout"));
    setShowEscalateModal(true);
  };

  const handleConfirmEscalate = async () => {
    setCvActionBusy(true);
    try {
      if (escalateCV) {
        const res = await criticalApi.escalate(
          escalateCV.id,
          escalateTo,
          escalateReason || t("criticalValuePage.manualEscalate"),
        );
        log("escalate", escalateCV.id, {
          to: escalateTo,
          reason: escalateReason,
        });
        if (res.success) {
          // 后端 POST /criticals/escalate 已在状态机门禁内推进到 ESCALATED, 不再重复 PATCH
          showToast(t("criticalValuePage.escalateSent"));
          setSelectedCV((prev) =>
            prev && prev.id === escalateCV.id
              ? { ...prev, status: "escalated", escalatedTo: escalateTo }
              : prev,
          );
          void useCriticalStore.getState().load();
        } else {
          showToast(
            res.error?.message ?? t("criticalValuePage.escalateFailed"),
            "error",
          );
        }
      }
      setShowEscalateModal(false);
      setEscalateCV(null);
      setEscalateTo("");
      setEscalateDept("");
      setEscalateReason("");
    } finally {
      setCvActionBusy(false);
    }
  };

  // [W2-A] 闭环: PATCH /criticals/:id state=CLOSED_LOOP (仅 RESOLVED 合法, 操作人取 JWT)
  const handleCloseLoop = async (cv: CriticalValue) => {
    setCvActionBusy(true);
    try {
      const res = await criticalApi.closeLoop(cv.id);
      log("close_loop", cv.id);
      if (res.success) {
        showToast(t("criticalValuePage.closedLoop"));
        setSelectedCV((prev) =>
          prev && prev.id === cv.id ? { ...prev, status: "closed_loop" } : prev,
        );
        void useCriticalStore.getState().load();
      } else {
        showToast(
          res.error?.message ?? t("criticalValuePage.closeFailed"),
          "error",
        );
      }
    } finally {
      setCvActionBusy(false);
    }
  };

  // [W2-A] 删除: DELETE /criticals/:id (后端仅允许删除 FOUND 误录)
  const handleDelete = async (cv: CriticalValue) => {
    setCvActionBusy(true);
    try {
      const res = await criticalApi.delete(cv.id);
      log("delete", cv.id);
      if (res.success) {
        showToast(t("criticalValuePage.deleted"));
        setSelectedIds((prev) => {
          const n = new Set(prev);
          n.delete(cv.id);
          return n;
        });
        setSelectedCV((prev) => (prev && prev.id === cv.id ? null : prev));
        void useCriticalStore.getState().load();
      } else {
        showToast(
          res.error?.message ?? t("criticalValuePage.deleteFailed"),
          "error",
        );
      }
    } finally {
      setCvActionBusy(false);
    }
  };

  // [v3.0.6.11-107] 状态机推进: 处理中 / 作废 走 PATCH /criticals/:id (后端 CRITICAL_TRANSITIONS 门禁)
  const handleAdvanceState = async (
    cv: CriticalValue,
    nextState: string,
    successMsg: string,
    logAction: string,
  ) => {
    setCvActionBusy(true);
    try {
      const res = await criticalApi.update(cv.id, { state: nextState });
      log(logAction, cv.id);
      if (res.success) {
        showToast(successMsg);
        setSelectedCV((prev) =>
          prev && prev.id === cv.id
            ? {
                ...prev,
                state: nextState,
                status: STATE_TO_STATUS[nextState] ?? prev.status,
              }
            : prev,
        );
        void useCriticalStore.getState().load();
      } else {
        showToast(res.error?.message ?? t("common.status.failed"), "error");
      }
    } catch (err) {
      showActionError(err);
    } finally {
      setCvActionBusy(false);
    }
  };

  const handleResolving = (cv: CriticalValue) => {
    void handleAdvanceState(
      cv,
      "RESOLVING",
      t("criticalValuePage.resolving"),
      "resolving",
    );
  };

  const handleCancel = (cv: CriticalValue) => {
    void handleAdvanceState(
      cv,
      "CANCELLED",
      t("criticalValuePage.cancelled"),
      "cancel",
    );
  };

  // [W2-A] 直达 5 步闭环工作流
  // [G005 v3.0.6.11-104 Wave 5B] 收敛: 内嵌 Tab 直达 (旧 /critical-value-5step redirect → /critical-value?tab=5step)
  const handleGo5Step = (cv: CriticalValue) => {
    selectTab("5step");
    navigate(`/critical-value?tab=5step&cvId=${encodeURIComponent(cv.id)}`);
  };

  const handleConfirmProcess = async () => {
    setCvActionBusy(true);
    try {
      if (processCV) {
        const currentUserId = "current-user-id";
        if (!canApprove(currentUserId, processCV.reportedBy ?? "")) {
          message.error(t("criticalValuePage.selfApproveForbidden"));
          setShowProcessModal(false);
          setProcessCV(null);
          return;
        }
        await useCriticalStore.getState().resolve(processCV.id);
        log("resolve", processCV.id);
        showToast(t("criticalValuePage.processed"));
      }
      setShowProcessModal(false);
      setProcessCV(null);
    } catch (err) {
      showActionError(err);
    } finally {
      setCvActionBusy(false);
    }
  };

  const handleTransferToFollowUp = (cv: CriticalValue) => {
    setTransferCV(cv);
    setShowTransferModal(true);
  };

  const handleConfirmTransfer = (followUpDate: string) => {
    if (!transferCV) return;
    const followUpId = `FU-${String(criticalValues.filter((c) => c.transferredToFollowUp).length + 1).padStart(3, "0")}`;
    setCriticalValues((prev) =>
      prev.map((cv) =>
        cv.id === transferCV.id
          ? { ...cv, transferredToFollowUp: true, followUpId, followUpDate }
          : cv,
      ),
    );
    const newFollowUpRecord: FollowUpRecord = {
      id: followUpId,
      time: new Date().toISOString().replace("T", " ").substring(0, 16),
      type: t("criticalValuePage.followUpType") as FollowUpRecord["type"],
      result: t("criticalValuePage.followUpResult") as FollowUpRecord["result"],
      operator: t("criticalValuePage.followUpOperator"),
      content: t("w9c.critical.transferredFollowUp", {
        id: transferCV.id,
        date: followUpDate,
      }),
      relatedCVId: transferCV.id,
      followUpDate,
    };
    setFollowUpRecords((prev) => [...prev, newFollowUpRecord]);
    showToast(
      t("w9c.critical.transferFollowUpSuccess", {
        id: followUpId,
        date: followUpDate,
      }),
    );
    setShowTransferModal(false);
    setTransferCV(null);
  };

  const handleBatchNotify = () => {
    setConfirmType("notify");
    setConfirmMessage(
      t("w9c.critical.confirmBatchNotify", { count: selectedIds.size }),
    );
    setShowConfirmModal(true);
  };
  const handleBatchProcess = () => {
    setConfirmType("process");
    setConfirmMessage(
      t("w9c.critical.confirmBatchProcess", { count: selectedIds.size }),
    );
    setShowConfirmModal(true);
  };

  const handleConfirm = async () => {
    setCvActionBusy(true);
    try {
      // [F-1] 批量动作逐条判定成败: 任一条失败即如实报错, 不再整体弹「成功」
      const failed: string[] = [];
      if (confirmType === "notify") {
        for (const id of Array.from(selectedIds)) {
          try {
            await useCriticalStore.getState().notify(id, "SYSTEM");
            log("batch_notify", id);
          } catch (err) {
            failed.push(id);
            showActionError(err);
          }
        }
        if (failed.length === 0) {
          showToast(
            t("w9c.critical.batchNotifySuccess", { count: selectedIds.size }),
          );
        }
      } else {
        for (const id of Array.from(selectedIds)) {
          try {
            await useCriticalStore.getState().resolve(id);
            log("batch_resolve", id);
          } catch (err) {
            failed.push(id);
            showActionError(err);
          }
        }
        if (failed.length === 0) {
          showToast(
            t("w9c.critical.batchProcessSuccess", { count: selectedIds.size }),
          );
        }
      }
      setSelectedIds(new Set());
      setShowConfirmModal(false);
    } finally {
      setCvActionBusy(false);
    }
  };

  useKeyboardShortcuts([
    SHORTCUTS.SUBMIT(() => {
      if (showProcessModal && processCV) handleConfirmProcess();
      else if (showConfirmModal) handleConfirm();
    }),
    SHORTCUTS.CANCEL(() => {
      setShowProcessModal(false);
      setProcessCV(null);
      setShowNotifyModal(false);
      setNotifyCV(null);
      setShowVoiceCallModal(false);
      setVoiceCallCV(null);
      setShowReceiptModal(false);
      setReceiptCV(null);
      setShowConfirmModal(false);
      setShowSettings(false);
      setSelectedCV(null);
    }),
    SHORTCUTS.REFRESH(() => {
      setSelectedIds(new Set());
    }),
  ]);
  useNavigationShortcuts([
    {
      sequence: ["g", "c"],
      action: () => {
        window.location.href = "/critical-value";
      },
      description: t("criticalValuePage.navCritical"),
    },
    {
      sequence: ["g", "r"],
      action: () => {
        window.location.href = "/reports";
      },
      description: t("criticalValuePage.navReport"),
    },
  ]);

  const handleBatchAction = (action: string) => {
    if (action === "acknowledge") {
      setConfirmType("notify");
      setConfirmMessage(
        t("w9c.critical.confirmBatchAck", { count: selectedIds.size }),
      );
    } else if (action === "resolve") {
      setConfirmType("process");
      setConfirmMessage(
        t("w9c.critical.confirmBatchResolve", { count: selectedIds.size }),
      );
    }
    selectedIds.forEach((id) => log("batch_" + action, id));
    setShowConfirmModal(true);
  };

  return (
    <div
      data-testid="critical-value-page"
      style={{
        padding: "var(--space-6, 24px)",
        background: "var(--bg-primary)",
      }}
    >
      {loading && <LoadingBanner message={t("criticalValuePage.loading")} />}
      {loadError && !loading && <ErrorBanner message={loadError} />}
      <style>
        {
          "@keyframes pulse { 0%, 100% { opacity: 1; transform: scale(1); } 50% { opacity: 0.7; transform: scale(1.1); } }"
        }
      </style>

      <div
        style={{
          background:
            "linear-gradient(135deg, #7c2d12 0%, var(--color-error-600) 100%)",
          borderRadius: 10,
          padding: "var(--space-3, 12px)",
          marginBottom: "var(--space-3, 12px)",
          display: "flex",
          alignItems: "center",
          gap: "var(--space-3, 12px)",
          color: "#fff",
        }}
      >
        <div style={{ fontSize: 18 }}></div>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 12, fontWeight: 700 }}>
            {t("criticalValuePage.bannerTitle")}
          </div>
          <div style={{ fontSize: 12, opacity: 0.9, marginTop: 2 }}>
            {t("criticalValuePage.bannerDesc")}
          </div>
        </div>
        <div style={{ display: "flex", gap: 6 }}>
          <button
            onClick={() => navigate("/critical-value-rule")}
            style={{
              padding: "5px 10px",
              border: "1px solid rgba(255,255,255,0.4)",
              borderRadius: 4,
              background: "rgba(255,255,255,0.15)",
              color: "#fff",
              fontSize: 12,
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            {t("criticalValuePage.ruleConfig")}
          </button>
          <button
            onClick={() => selectTab("stats")}
            style={{
              padding: "5px 10px",
              border: "1px solid rgba(255,255,255,0.4)",
              borderRadius: 4,
              background: "rgba(255,255,255,0.15)",
              color: "#fff",
              fontSize: 12,
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            {t("criticalValuePage.statsBoard")}
          </button>
          <button
            onClick={() => navigate("/special-assessment?system=birads")}
            style={{
              padding: "5px 10px",
              border: "none",
              borderRadius: 4,
              background: "var(--bg-card)",
              color: "var(--color-error-600)",
              fontSize: 12,
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            {t("criticalValuePage.assessment8")}
          </button>
        </div>
      </div>

      <div style={{ marginBottom: "var(--space-5, 20px)" }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            marginBottom: "var(--space-1, 4px)",
          }}
        >
          <ShieldAlert size={22} style={{ color: "var(--color-error-600)" }} />
          <Title level={4} style={{ margin: 0 }}>
            {t("criticalValuePage.title")}
          </Title>
          <span
            style={{
              fontSize: 12,
              color: "#fff",
              background:
                "linear-gradient(135deg, var(--color-primary-800) 0%, var(--color-primary-500) 100%)",
              padding: "3px 10px",
              borderRadius: 10,
              fontWeight: 600,
            }}
          >
            {t("criticalValuePage.versionBadge")}
          </span>
        </div>
        <p
          style={{
            fontSize: 12,
            color: "var(--text-muted, #64748b)",
            margin: 0,
            paddingLeft: "var(--space-8, 32px)",
          }}
        >
          {t("criticalValuePage.subtitle")}
        </p>
      </div>

      {/* [v3.0.6.11-105 Wave 2C] 国标指标联动: RQI-RCV-04 危急值 10min 通报完成率 */}
      <RqiIndicatorLink code="RQI-RCV-04" />

      {/* [G005 v3.0.6.11-104 Wave 5B] 多入口收敛: Tab 枢纽导航 (照 QCPage 内嵌模式) */}
      <div
        style={{
          background: "var(--bg-card)",
          borderRadius: 12,
          padding: 6,
          marginBottom: "var(--space-4, 16px)",
          display: "flex",
          gap: "var(--space-1, 4px)",
          border: "1px solid var(--border-color)",
          boxShadow: "var(--shadow-sm, 0 1px 3px rgba(0,0,0,0.06))",
        }}
      >
        {TABS.map((tab) => {
          const isActive = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              onClick={() => selectTab(tab.key)}
              style={{
                flex: 1,
                padding: "10px 16px",
                borderRadius: 8,
                border: "none",
                background: isActive ? "var(--color-error-600)" : "transparent",
                color: isActive ? "#fff" : "var(--color-gray-600)",
                fontSize: 12,
                fontWeight: 600,
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 6,
                transition: "all 0.2s",
              }}
            >
              {tab.icon}
              {tab.label}
            </button>
          );
        })}
      </div>

      {activeTab === "workbench" && (
        <>
          <CriticalValueStatsSection data={criticalValues} />

          <BatchActionBar
            selectedCount={selectedIds.size}
            onAction={handleBatchAction}
            onClear={() => setSelectedIds(new Set())}
            actions={[
              {
                key: "acknowledge",
                label: t("criticalValuePage.batchAck"),
                icon: <CheckSquare size={14} />,
                confirm: t("criticalValuePage.batchAckConfirm"),
              },
              {
                key: "resolve",
                label: t("criticalValuePage.batchProcess"),
                icon: <CheckCircle size={14} />,
                confirm: t("criticalValuePage.batchProcessConfirm"),
              },
            ]}
          />

          <div
            style={{
              display: "flex",
              justifyContent: "flex-end",
              marginBottom: "var(--space-2, 8px)",
            }}
          >
            <Button
              icon={<Printer size={14} />}
              loading={printingRegister}
              onClick={() => void handlePrintRegister()}
            >
              {t("printExport.criticalRegister.print")}
            </Button>
          </div>

          <div
            style={{
              display: "flex",
              gap: "var(--space-4, 16px)",
              alignItems: "flex-start",
            }}
          >
            <CriticalValueListSection
              search={search}
              setSearch={setSearch}
              statusFilter={statusFilter}
              setStatusFilter={setStatusFilter}
              modalityFilter={modalityFilter}
              setModalityFilter={setModalityFilter}
              severityFilter={severityFilter}
              setSeverityFilter={setSeverityFilter}
              timeRangeFilter={timeRangeFilter}
              setTimeRangeFilter={setTimeRangeFilter}
              dateRange={dateRange}
              setDateRange={setDateRange}
              onBatchNotify={handleBatchNotify}
              onBatchProcess={handleBatchProcess}
              selectedCount={selectedIds.size}
              onOpenSettings={() => setShowSettings(true)}
              onExportRegister={() => void handleExportRegister()}
              exportingRegister={exportingRegister}
              filtered={filtered}
              selectedIds={selectedIds}
              onToggleSelect={toggleSelect}
              onToggleSelectAll={toggleSelectAll}
              onProcess={handleProcess}
              onViewDetail={handleViewDetail}
              onContactClinical={handleContactClinical}
              onVoiceCall={handleVoiceCall}
              onClinicalReceipt={handleClinicalReceipt}
              onAcknowledge={handleAcknowledge}
              onTransferToFollowUp={handleTransferToFollowUp}
              onEscalate={handleEscalate}
              onCloseLoop={handleCloseLoop}
              onResolving={handleResolving}
              onCancel={handleCancel}
              onDelete={handleDelete}
              onGo5Step={handleGo5Step}
              actionBusy={cvActionBusy}
              criticalValues={criticalValues}
            />
            {selectedCV && (
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "var(--space-4, 16px)",
                  width: 480,
                }}
              >
                <ClosedLoopTracker5Nodes cv={selectedCV} />
                <DetailPanel
                  cv={selectedCV}
                  onClose={() => setSelectedCV(null)}
                  activeTab={detailTab}
                  setActiveTab={setDetailTab}
                  followUpRecords={followUpRecords}
                  historyEvents={historyEvents}
                  actions={
                    <CriticalStateActions
                      cv={selectedCV}
                      busy={cvActionBusy}
                      handlers={{
                        onNotify: () => handleContactClinical(selectedCV),
                        onVoiceCall: () => handleVoiceCall(selectedCV),
                        onAcknowledge: () => void handleAcknowledge(selectedCV),
                        onClinicalReceipt: () =>
                          handleClinicalReceipt(selectedCV),
                        onResolving: () => handleResolving(selectedCV),
                        onResolved: () => handleProcess(selectedCV),
                        onCloseLoop: () => void handleCloseLoop(selectedCV),
                        onEscalate: () => handleEscalate(selectedCV),
                        onCancel: () => handleCancel(selectedCV),
                        onDelete: () => void handleDelete(selectedCV),
                      }}
                    />
                  }
                />
              </div>
            )}
          </div>
        </>
      )}

      {/* [G005 v3.0.6.11-104 Wave 5B] 内嵌 Tab: 危急值中心 (旧 /critical-value-center) */}
      {activeTab === "center" && (
        <div data-testid="critical-value-center-embedded">
          <CriticalValueCenterPage />
        </div>
      )}

      {/* [G005 v3.0.6.11-104 Wave 5B] 内嵌 Tab: 5 步闭环 (旧 /critical-value-5step) */}
      {activeTab === "5step" && (
        <div data-testid="critical-value-5step-embedded">
          <CriticalValue5StepPage />
        </div>
      )}

      {/* [G005 v3.0.6.11-104 Wave 5B] 内嵌 Tab: 告警列表 (旧 /critical-alert, 保留 W2C 聚合列表) */}
      {activeTab === "alert" && (
        <div data-testid="critical-alert-embedded">
          <CriticalAlertPage />
        </div>
      )}

      {/* [G005 v3.0.6.11-104 Wave 5B] 内嵌 Tab: 统计大屏 (旧 /critical-value-stats, 保留 W2D 统计扩展) */}
      {activeTab === "stats" && (
        <div data-testid="critical-value-stats-embedded">
          <CriticalValueStatsPage />
        </div>
      )}

      {/* [G005 v3.0.6.12] 内嵌 Tab: V3 升级统计仪表盘 (CriticalStatsDashboard) */}
      {activeTab === "v3stats" && (
        <div data-testid="critical-value-v3stats-embedded">
          <CriticalStatsDashboard values={statsValues} />
        </div>
      )}

      {/* [v3.0.6.16-4b] 国标 13 类危急值诊断字典 */}
      {activeTab === "national" && (
        <div
          data-testid="critical-national-diagnoses"
          style={{
            background: "var(--bg-card)",
            borderRadius: 12,
            padding: "var(--space-4, 16px)",
            border: "1px solid var(--border-color)",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "var(--space-2, 8px)",
              marginBottom: "var(--space-3, 12px)",
            }}
          >
            <ListOrdered size={16} />
            <strong style={{ fontSize: 14 }}>
              {t("stage4b.critical.nationalDict")}
            </strong>
            {nationalDiagnoses && (
              <Tag color="blue">
                {nationalDiagnoses.nationalCount} / {nationalDiagnoses.total}
              </Tag>
            )}
            {nationalDiagnoses && (
              <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                {nationalDiagnoses.standard} · {nationalDiagnoses.generatedAt}
              </span>
            )}
          </div>
          {nationalError && <ErrorBanner message={nationalError} />}
          {nationalLoading && <LoadingBanner />}
          {!nationalLoading &&
            !nationalError &&
            (nationalDiagnoses?.items ?? []).length === 0 && (
              <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                {t("stage4b.critical.dictEmpty")}
              </div>
            )}
          {!nationalLoading &&
            Array.from(
              new Set((nationalDiagnoses?.items ?? []).map((d) => d.category)),
            ).map((category) => (
              <div
                key={category}
                style={{ marginBottom: "var(--space-3, 12px)" }}
              >
                <div
                  style={{
                    fontSize: 12,
                    fontWeight: 700,
                    marginBottom: "var(--space-1, 4px)",
                  }}
                >
                  {category}
                </div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                  {(nationalDiagnoses?.items ?? [])
                    .filter((d) => d.category === category)
                    .map((d) => (
                      <Tag key={d.code} color={d.isNational ? "red" : "blue"}>
                        {d.code} {d.name}
                      </Tag>
                    ))}
                </div>
              </div>
            ))}
        </div>
      )}

      <CriticalValueModals
        toast={toast}
        confirmBusy={cvActionBusy}
        showProcessModal={showProcessModal}
        processCV={processCV}
        onConfirmProcess={handleConfirmProcess}
        onCancelProcess={() => {
          setShowProcessModal(false);
          setProcessCV(null);
        }}
        showNotifyModal={showNotifyModal}
        notifyCV={notifyCV}
        notifyPhone={notifyPhone}
        notifyNotes={notifyNotes}
        notifyMethod={notifyMethod}
        onSetNotifyPhone={setNotifyPhone}
        onSetNotifyNotes={setNotifyNotes}
        onSetNotifyMethod={setNotifyMethod}
        onConfirmNotify={handleConfirmNotify}
        onCancelNotify={() => {
          setShowNotifyModal(false);
          setNotifyCV(null);
        }}
        showVoiceCallModal={showVoiceCallModal}
        voiceCallCV={voiceCallCV}
        voiceCallPhone={voiceCallPhone}
        onSetVoiceCallPhone={setVoiceCallPhone}
        onConfirmVoiceCall={handleConfirmVoiceCall}
        onCancelVoiceCall={() => {
          setShowVoiceCallModal(false);
          setVoiceCallCV(null);
          setVoiceCallPhone("");
        }}
        showReceiptModal={showReceiptModal}
        receiptCV={receiptCV}
        receiptDoctor={receiptDoctor}
        receiptComment={receiptComment}
        receiptSignature={receiptSignature}
        receiptReadBack={receiptReadBack}
        onSetReceiptDoctor={setReceiptDoctor}
        onSetReceiptComment={setReceiptComment}
        onSetReceiptSignature={setReceiptSignature}
        onSetReceiptReadBack={setReceiptReadBack}
        onConfirmReceipt={handleConfirmReceipt}
        onCancelReceipt={() => {
          setShowReceiptModal(false);
          setReceiptCV(null);
          setReceiptDoctor("");
          setReceiptComment("");
          setReceiptSignature("");
          setReceiptReadBack("");
        }}
        showConfirmModal={showConfirmModal}
        confirmMessage={confirmMessage}
        onConfirm={handleConfirm}
        onCancelConfirm={() => setShowConfirmModal(false)}
        showSettings={showSettings}
        onCloseSettings={() => setShowSettings(false)}
        showToastFn={showToast}
        showTransferModal={showTransferModal}
        transferCV={transferCV}
        onCloseTransfer={() => {
          setShowTransferModal(false);
          setTransferCV(null);
        }}
        onConfirmTransfer={handleConfirmTransfer}
        showEscalateModal={showEscalateModal}
        escalateCV={escalateCV}
        escalateTo={escalateTo}
        escalateDept={escalateDept}
        escalateReason={escalateReason}
        onSetEscalateTo={setEscalateTo}
        onSetEscalateDept={setEscalateDept}
        onSetEscalateReason={setEscalateReason}
        onConfirmEscalate={handleConfirmEscalate}
        onCancelEscalate={() => {
          setShowEscalateModal(false);
          setEscalateCV(null);
        }}
      />
    </div>
  );
}
