// ============================================================
// G005 放射科RIS系统 v1.0.3 - 报告审核工作台
// Phase R3：双审流程（初+终）+ 审核时效 KPI + 驳回 + 审核历史
// [v3.0.6.11-70] P0 真实化: 任务列表/通过/驳回 接入后端 reports 模块
// ============================================================

import React, { useState, useMemo, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { message, Modal, Tag, Select } from "antd";
import type { ColumnsType } from "antd/es/table";
import {
  ClipboardCheck,
  Clock,
  XCircle,
  FileText,
  Search,
  BarChart3,
  TrendingUp,
  AlertTriangle,
  History,
  Eye,
  Edit2,
  Send,
  Award,
  ShieldCheck,
  ArrowRight,
  ThumbsUp,
  ThumbsDown,
  ListChecks,
} from "lucide-react";
import {
  type ReviewTask,
  type ReviewStage,
  type ReviewStatus,
} from "../data/reviewRevisionCollabMock";
import { reportApi, type ReportDto } from "../services/api/reportApi";
import { examApi } from "../services/api/examApi";
import { listItems } from "../services/api/client";
import { useAuth } from "../hooks/useAuth";
// [v3.0.6.11-103 Wave 12] 审核增强: diff 高亮 / 危急值自动检测 / 随访建议
import { computeDiff, type DiffChunk } from "../services/reportDiffEngine";
import { criticalAlertApi } from "../services/api/criticalAlertApi";
import FollowupAutoBookPanel from "../components/report/v3/R3.WRITING/FollowupAutoBookPanel";
import { t } from "../i18n/appI18n";
import {
  escapeHtml,
  printHtml,
  printKeyValueHtml,
} from "../utils/printDocument";
import { ActionButton } from "../components/common/ActionButton";
import { DataTable } from "../components/common/DataTable";
// [W14-UX] 右键上下文菜单 + 批量操作栏
import type { ContextMenuItem } from "../components/common/ContextMenu";
import BatchActionBar from "../components/batch/BatchActionBar";
import { CheckCircle2, Siren, CalendarClock } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import ReportFlowBar from "../components/report/ReportFlowBar";
import CosignApproveForm from "@components/report/v3/R3.REVIEW/CosignApproveForm";
import { describeReportError } from "@components/report/v3/R3.REVIEW/reportErrorText";

// [v3.0.6.19-4b] CO_SIGN_REVIEW 任务: 必须走双签端点, 禁止一键流转到 REVIEWED
function isCosignTask(task: ReviewTask): boolean {
  const raw = String(
    (task as unknown as { statusRaw?: string }).statusRaw ?? "",
  );
  return /CO_SIGN|CoSign|双签/i.test(raw);
}
// [v3.0.6.11-70] P0 真实化: 后端 ReportDto → 审核任务 (状态过滤/阶段映射)
function reportToReviewTask(r: ReportDto): ReviewTask | null {
  const key = `${r.status ?? ""}`;
  const is = (re: RegExp) => re.test(key);
  if (
    is(
      /草稿|DRAFT|draft|PENDING_ASSIGNMENT|ASSIGNED|WRITING|AMENDING|AMENDED|WITHDRAWN|ARCHIVED|RECTIFYING|SUPPLEMENTING|SUPPLEMENTED|REDISTRIBUTING|PUBLISHED|published|已发布/i,
    )
  )
    return null;
  let stage: ReviewStage = "initial";
  let status: ReviewStatus = "pending";
  if (is(/REJECTED|rejected|驳回/i)) {
    stage = "initial";
    status = "rejected";
  } else if (is(/REVIEWED|reviewed|已审核/i)) status = "completed";
  else if (is(/CO_SIGN|SIGNING|SIGNED|cosigned|已双签/i)) stage = "sign";
  else if (is(/FINAL_REVIEW|finalreview/i)) stage = "final";
  else if (is(/INITIAL_REVIEW|initialreview|SUBMITTED|submitted|已提交/i))
    stage = "initial";
  else return null;
  const submittedAt =
    r.reviewedAt ??
    r.reportAt ??
    r.updatedTime ??
    r.createdTime ??
    new Date().toISOString();
  const deadline = new Date(
    new Date(submittedAt).getTime() + 12 * 3600 * 1000,
  ).toISOString();
  const isOverdue = new Date(deadline).getTime() < Date.now();
  const hoursToDeadline = Math.round(
    (new Date(deadline).getTime() - Date.now()) / 3600000,
  );
  return {
    id: `rv-${r.reportId || r.id}`,
    reportId: r.reportId || r.id,
    examId: r.examId || undefined,
    patientName: r.patientName || t("w9c.reportReview.unknownPatient"),
    modality: r.modality || "--",
    bodyPart: r.bodyPart || "--",
    reportDoctorId: r.doctorId || "",
    reportDoctorName: r.doctorId || "--",
    reportDoctorTitle: "--",
    stage,
    status,
    submittedAt,
    deadline,
    qualityScore: r.qualityScore,
    criticalFinding: Boolean(r.hasCriticalValue),
    isOverdue,
    hoursToDeadline,
    findingsText: r.findings || undefined,
    impressionText: r.impression || r.diagnosis || undefined,
    recommendationsText: r.recommendations || undefined,
    statusRaw: r.status || r.state || "",
  } as ReviewTask;
}

// [v3.0.6.16-9] 报告结论侧别识别 (仅用于审核提示, 不阻断)
function detectReportLaterality(text: string): string | null {
  const hasLeft = /左/.test(text);
  const hasRight = /右/.test(text);
  const hasBilateral = /双侧|两侧/.test(text);
  if (hasBilateral || (hasLeft && hasRight)) return "BILATERAL";
  if (hasLeft) return "LEFT";
  if (hasRight) return "RIGHT";
  return null;
}

function normalizeLaterality(value?: string | null): string {
  if (!value) return "UNKNOWN";
  const norm = value === "NA" ? "NONE" : value;
  return ["LEFT", "RIGHT", "BILATERAL", "NONE"].includes(norm)
    ? norm
    : "UNKNOWN";
}

// ============================================================
// 阶段配置
// ============================================================
const STAGE_CONFIG: Record<
  ReviewStage,
  {
    label: string;
    color: string;
    bg: string;
    icon: LucideIcon;
    description: string;
  }
> = {
  initial: {
    label: t("reportReviewPage.stageInitial"),
    color: "var(--color-warning-500)",
    bg: "#f59e0b22",
    icon: Eye,
    description: t("reportReviewPage.stageInitialDesc"),
  },
  final: {
    label: t("reportReviewPage.stageFinal"),
    color: "#7c2d12",
    bg: "#f9731622",
    icon: ShieldCheck,
    description: t("reportReviewPage.stageFinalDesc"),
  },
  sign: {
    label: t("reportReviewPage.stageSign"),
    color: "#be185d",
    bg: "#ec489922",
    icon: Award,
    description: t("reportReviewPage.stageSignDesc"),
  },
};

const STATUS_CONFIG: Record<
  ReviewStatus,
  { label: string; color: string; bg: string; border: string }
> = {
  pending: {
    label: t("reportReviewPage.statusPending"),
    color: "var(--color-warning-500)",
    bg: "#f59e0b22",
    border: "var(--color-warning-300, #fcd34d)",
  },
  "in-progress": {
    label: t("reportReviewPage.statusInProgress"),
    color: "var(--color-info-600)",
    bg: "#06b6d422",
    border: "#67e8f9",
  },
  completed: {
    label: t("reportReviewPage.statusCompleted"),
    color: "#10b981",
    bg: "#22c55e22",
    border: "#6ee7b7",
  },
  rejected: {
    label: t("reportReviewPage.statusRejected"),
    color: "var(--color-error-500)",
    bg: "#ef444422",
    border: "#fca5a5",
  },
  overdue: {
    label: t("reportReviewPage.statusOverdue"),
    color: "#7f1d1d",
    bg: "#ef444422",
    border: "#f87171",
  },
};

// ============================================================
// 时间格式化
// ============================================================
function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 60) return t("w9c.reportReview.minutesAgo", { count: m });
  const h = Math.floor(m / 60);
  if (h < 24) return t("w9c.reportReview.hoursAgo", { count: h });
  return t("w9c.reportReview.daysAgo", { count: Math.floor(h / 24) });
}

function deadlineInfo(
  _deadline: string,
  isOverdue: boolean,
  hoursToDeadline: number,
): { label: string; color: string } {
  if (isOverdue) {
    return {
      label: t("w9c.reportReview.overdueH", {
        hours: Math.abs(hoursToDeadline),
      }),
      color: "var(--color-error-600)",
    };
  }
  if (hoursToDeadline < 2)
    return {
      label: t("w9c.reportReview.hoursWithin", { hours: hoursToDeadline }),
      color: "var(--color-warning-500)",
    };
  return {
    label: t("w9c.reportReview.hoursAfter", { hours: hoursToDeadline }),
    color: "var(--text-secondary)",
  };
}

// ============================================================
// 主组件
// ============================================================
export default function ReportReviewPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  // [v3.0.6.11-70] P0 真实化: 任务列表来自 reportApi.list (过滤待审核状态)
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tasks, setTasks] = useState<ReviewTask[]>([]);
  const [stage, setStage] = useState<ReviewStage | "all">("all");
  const [status, setStatus] = useState<ReviewStatus | "all">("all");
  const [search, setSearch] = useState("");
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [auditSuggestion, setAuditSuggestion] = useState("");
  const [auditScore, setAuditScore] = useState(90);
  const [auditDecision, setAuditDecision] = useState<
    "approve" | "reject" | null
  >(null);
  const [submitting, setSubmitting] = useState(false);
  // [W14-UX] 批量审核选择
  const [selectedTaskIds, setSelectedTaskIds] = useState<Set<string>>(
    new Set(),
  );
  // 避免 TypeScript 警告
  void navigate;

  // [v3.0.6.11-70] P0 真实化: 当前用户来自 useAuth (代替硬编码 'D005 刘文博')
  const currentUser = useMemo(
    () => ({
      id: user?.id ?? "--",
      name: user?.name ?? "--",
      title: user?.title ?? "--",
    }),
    [user?.id, user?.name, user?.title],
  );

  const loadTasks = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await reportApi.list({ take: "200" });
    if (!res.success) {
      setError(res.error?.message ?? t("reportReviewPage.msgLoadFailed"));
      setTasks([]);
      setLoading(false);
      return;
    }
    const rows = listItems<ReportDto>(res);
    const mapped = rows
      .map(reportToReviewTask)
      .filter((t): t is ReviewTask => t !== null);
    setTasks(mapped);
    setSelectedTaskId((prev) => {
      if (prev && mapped.some((t) => t.id === prev)) return prev;
      return mapped[0]?.id ?? null;
    });
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadTasks();
  }, [loadTasks]);

  // 过滤
  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      if (stage !== "all" && t.stage !== stage) return false;
      if (status !== "all" && t.status !== status) return false;
      if (
        search &&
        !t.patientName.includes(search) &&
        !t.reportId.includes(search)
      )
        return false;
      return true;
    });
  }, [tasks, stage, status, search]);

  // 选中任务
  const selectedTask = tasks.find((t) => t.id === selectedTaskId) ?? null;

  // [v3.0.6.11-70] KPI 从真实任务列表统计 (代替 REVIEW_KPI 常量)
  const reviewKpi = useMemo(() => {
    const pendingInitial = tasks.filter(
      (t) =>
        t.stage === "initial" &&
        (t.status === "pending" || t.status === "in-progress"),
    ).length;
    const pendingFinal = tasks.filter(
      (t) =>
        t.stage === "final" &&
        (t.status === "pending" || t.status === "in-progress"),
    ).length;
    const pendingSign = tasks.filter(
      (t) =>
        t.stage === "sign" &&
        (t.status === "pending" || t.status === "in-progress"),
    ).length;
    const overdue = tasks.filter(
      (t) => t.isOverdue && t.status !== "completed",
    ).length;
    const rejected = tasks.filter((t) => t.status === "rejected").length;
    const totalToday = tasks.length;
    const onTimeRate =
      totalToday > 0
        ? Math.round(((totalToday - overdue) / totalToday) * 100)
        : 100;
    return {
      totalToday,
      pendingInitial,
      pendingFinal,
      pendingSign,
      overdue,
      rejected,
      onTimeRate,
    };
  }, [tasks]);

  // [v3.0.6.11-70] P0 真实化: 通过/驳回 → 调后端 transition (REVIEWED / REJECTED + 驳回原因)
  const handleAuditSubmit = useCallback(
    async (decision: "approve" | "reject") => {
      if (!selectedTask) return;
      // [v3.0.6.19-4b] 双签任务不能走普通审核流转 (会跳过 coSignerId/coSignedAt)
      if (isCosignTask(selectedTask)) {
        message.warning(t("reportIntegrity.cosign.waiting"));
        return;
      }
      if (decision === "reject" && !auditSuggestion.trim()) {
        message.warning(t("reportReviewPage.msgRejectReasonRequired"));
        return;
      }
      if (!user?.id) {
        message.warning(t("reviewCenter.loginRequired"));
        return;
      }
      setSubmitting(true);
      const res =
        decision === "approve"
          ? await reportApi.review(selectedTask.reportId, {
              type:
                selectedTask.stage === "final"
                  ? "final"
                  : selectedTask.stage === "initial"
                    ? "initial"
                    : undefined,
              doctorId: currentUser.id,
              doctorName: currentUser.name,
              suggestion: auditSuggestion.trim() || undefined,
              score: auditScore,
            })
          : await reportApi.reject(
              selectedTask.reportId,
              auditSuggestion.trim(),
            );
      if (res.success) {
        message.success(
          decision === "approve"
            ? t("w9c.reportReview.approvedWithStage", {
                stage: STAGE_CONFIG[selectedTask.stage].label,
              })
            : t("reportReviewPage.msgRejectedBack"),
        );
        setAuditDecision(null);
        setAuditSuggestion("");
        await loadTasks();
      } else {
        message.error(
          describeReportError(res.error?.message) ||
            t("reportReviewPage.msgAuditFailed"),
        );
      }
      setSubmitting(false);
    },
    [
      selectedTask,
      auditSuggestion,
      auditScore,
      currentUser,
      loadTasks,
      user?.id,
    ],
  );

  // [W14-UX] 单条快捷通过 (右键菜单 / 批量复用)
  const approveTaskById = useCallback(
    async (task: ReviewTask) => {
      // [v3.0.6.19-4b] 双签任务必须由双签表单提交, 快捷通过不得跳过
      if (isCosignTask(task)) {
        message.warning(t("reportIntegrity.cosign.waiting"));
        return false;
      }
      const res = await reportApi.review(task.reportId);
      if (res.success) {
        message.success(
          t("w9c.reportReview.approvedWithStage", {
            stage: STAGE_CONFIG[task.stage].label,
          }),
        );
        await loadTasks();
        return true;
      }
      message.error(
        describeReportError(res.error?.message) ||
          t("reportReviewPage.msgAuditFailed"),
      );
      return false;
    },
    [loadTasks],
  );

  // [W14-UX] 批量审核 (通过/驳回/指派)
  const runBatchReviewAction = useCallback(
    async (action: string) => {
      const ids = Array.from(selectedTaskIds);
      if (ids.length === 0) return;
      const targets = tasks.filter((task) => ids.includes(task.id));
      let ok = 0;
      let fail = 0;
      if (action === "approve") {
        for (const task of targets) {
          const success = await approveTaskById(task);
          if (success) ok += 1;
          else fail += 1;
        }
      } else if (action === "reject") {
        const reason = t("w14Ux.batch.rejectReason");
        for (const task of targets) {
          const res = await reportApi.reject(task.reportId, reason);
          if (res.success) ok += 1;
          else fail += 1;
        }
        await loadTasks();
      } else if (action === "assign") {
        // [阶段 4C] 后端无审核指派端点: 不再本地改任务冒充成功
        message.error(t("reportReviewPage.assignNotSupported"));
        return;
      }
      if (fail === 0) {
        message.success(
          t("w14Ux.batch.done", {
            count: ok,
            action: t(
              `w14Ux.batch.${action === "approve" ? "review" : action === "reject" ? "reject" : "assign"}`,
            ),
          }),
        );
      } else {
        message.warning(t("w14Ux.batch.partial", { ok, fail }));
      }
      setSelectedTaskIds(new Set());
    },
    [selectedTaskIds, tasks, approveTaskById, loadTasks],
  );

  const printReviewTask = useCallback((task: ReviewTask) => {
    const rows: Array<readonly [string, unknown]> = [
      [t("reportReviewPage.reportIdLabel"), task.reportId],
      [t("exportPrint.patientName"), task.patientName],
      [t("apptPage.labelModality"), task.modality],
      [t("apptPage.labelBodyPart"), task.bodyPart],
      [
        t("exportPrint.reviewStage"),
        STAGE_CONFIG[task.stage]?.label ?? task.stage,
      ],
      [
        t("exportPrint.reviewStatus"),
        STATUS_CONFIG[task.status]?.label ?? task.status,
      ],
      [t("reportReviewPage.infoReportDoctor"), task.reportDoctorName],
      [t("reportReviewPage.infoSubmitTime"), task.submittedAt],
      [t("reportReviewPage.infoDeadline"), task.deadline],
      [t("reportReviewPage.infoQualityScore"), task.qualityScore ?? "-"],
      [
        t("exportPrint.criticalFinding"),
        task.criticalFinding ? t("exportPrint.yes") : t("exportPrint.no"),
      ],
      [t("exportPrint.rejectedReason"), task.rejectedReason ?? "-"],
    ];
    const html = `<div class="print-sub">${escapeHtml(t("app.hospital"))}</div>
<div class="print-title">${escapeHtml(t("exportPrint.reviewTaskTitle"))}</div>
${printKeyValueHtml(rows)}
<div class="print-footer"><span>${escapeHtml(t("exportPrint.printedAt"))}: ${escapeHtml(new Date().toLocaleString())}</span><span>${escapeHtml(task.patientName)} · ${escapeHtml(task.reportId)}</span></div>`;
    const ok = printHtml(t("exportPrint.reviewTaskTitle"), html);
    if (!ok) message.error(t("printExport.printFailed"));
  }, []);

  // [W14-UX] 右键行操作
  const buildTaskContextItems = useCallback(
    (task: ReviewTask): ContextMenuItem[] => [
      {
        key: "view",
        label: t("w14Ux.contextMenu.view"),
        onSelect: () => setSelectedTaskId(task.id),
      },
      {
        key: "approve",
        label: t("w14Ux.contextMenu.approve"),
        onSelect: () => {
          void approveTaskById(task);
        },
      },
      {
        key: "reject",
        label: t("w14Ux.contextMenu.reject"),
        onSelect: () => setSelectedTaskId(task.id),
      },
      {
        key: "assign",
        label: t("w14Ux.contextMenu.assignDoctor"),
        dividerBefore: true,
        onSelect: () =>
          setTasks((prev) =>
            prev.map((x) =>
              x.id === task.id
                ? {
                    ...x,
                    reportDoctorId: currentUser.id,
                    reportDoctorName: currentUser.name,
                  }
                : x,
            ),
          ),
      },
      {
        key: "print",
        label: t("w14Ux.contextMenu.print"),
        onSelect: () => printReviewTask(task),
      },
      {
        key: "export",
        label: t("w14Ux.contextMenu.export"),
        onSelect: () => {
          const csv = [
            "patient,reportId,modality,stage,status",
            `${task.patientName},${task.reportId},${task.modality},${task.stage},${task.status}`,
          ].join("\n");
          const blob = new Blob(["\ufeff" + csv], {
            type: "text/csv;charset=utf-8",
          });
          const url = URL.createObjectURL(blob);
          const link = document.createElement("a");
          link.href = url;
          link.download = `${t("coreWorkflowC.reportReview.reviewTaskExport")}_${task.reportId}.csv`;
          link.click();
          URL.revokeObjectURL(url);
        },
      },
    ],
    [
      approveTaskById,
      currentUser.id,
      currentUser.name,
      setTasks,
      printReviewTask,
    ],
  );

  const taskColumns: ColumnsType<ReviewTask> = [
    {
      title: t("reportReviewPage.stageInitial"),
      key: "stage",
      width: 110,
      render: (_: unknown, task) => {
        const stageConf = STAGE_CONFIG[task.stage];
        const statusConf = STATUS_CONFIG[task.status];
        const StageIcon = stageConf.icon;
        return (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "var(--space-1, 4px)",
              flexWrap: "wrap",
            }}
          >
            <span
              style={{
                padding: "1px 6px",
                borderRadius: 3,
                background: stageConf.bg,
                color: stageConf.color,
                fontSize: 12,
                fontWeight: 700,
                display: "flex",
                alignItems: "center",
                gap: 2,
              }}
            >
              <StageIcon size={9} /> {stageConf.label}
            </span>
            <span
              style={{
                padding: "1px 6px",
                borderRadius: 3,
                background: statusConf.bg,
                color: statusConf.color,
                border: `1px solid ${statusConf.border}`,
                fontSize: 12,
                fontWeight: 600,
              }}
            >
              {statusConf.label}
            </span>
            {task.criticalFinding && (
              <span
                style={{
                  fontSize: 12,
                  padding: "1px 4px",
                  background: "var(--color-error-600)",
                  color: "#fff",
                  borderRadius: 2,
                  fontWeight: 700,
                }}
              >
                {t("reportReviewPage.critical")}
              </span>
            )}
          </div>
        );
      },
    },
    {
      title: t("reportReviewPage.patientLabel"),
      dataIndex: "patientName",
      key: "patientName",
      render: (_: unknown, task) => (
        <div style={{ minWidth: 120 }}>
          <div
            style={{
              fontSize: 12,
              fontWeight: 600,
              color: "var(--text-primary)",
              marginBottom: 2,
            }}
          >
            {task.patientName} · {task.modality} {task.bodyPart}
          </div>
          <div style={{ display: "flex", gap: 2 }}>
            {["initial", "final", "sign"].map((s) => {
              const idx = ["initial", "final", "sign"];
              const isPast = idx.indexOf(s) < idx.indexOf(task.stage);
              const isCurrent = s === task.stage;
              return (
                <div
                  key={s}
                  style={{
                    flex: 1,
                    height: 3,
                    borderRadius: 2,
                    background: isPast
                      ? "#10b981"
                      : isCurrent
                        ? "var(--color-primary-500)"
                        : "#e2e8f0",
                  }}
                />
              );
            })}
          </div>
        </div>
      ),
    },
    {
      title: t("reportReviewPage.reportLabel"),
      key: "doctor",
      width: 100,
      render: (_: unknown, task) => (
        <span>
          {task.reportDoctorTitle} {task.reportDoctorName}
        </span>
      ),
    },
    {
      title: t("reportReviewPage.infoSubmitTime"),
      dataIndex: "submittedAt",
      key: "submittedAt",
      width: 90,
      render: (v: string) => timeAgo(v),
    },
  ];

  if (loading)
    return (
      <div
        role="status"
        data-testid="review-loading"
        style={{
          padding: "var(--space-10, 40px)",
          textAlign: "center",
          color: "var(--text-secondary)",
        }}
      >
        {t("reportReviewPage.loading")}
      </div>
    );
  if (error)
    return (
      <div
        role="alert"
        data-testid="review-error"
        style={{
          padding: "var(--space-10, 40px)",
          textAlign: "center",
          color: "var(--color-error-600)",
        }}
      >
        {error}
      </div>
    );
  if (tasks.length === 0) {
    return (
      <div
        data-testid="review-empty"
        style={{
          padding: "var(--space-10, 40px)",
          textAlign: "center",
          color: "var(--text-secondary)",
        }}
      >
        <div style={{ fontSize: 14, marginBottom: "var(--space-3, 12px)" }}>
          {t("reportReviewPage.emptyTitle")}
        </div>
        <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>
          {t("reportReviewPage.emptyHint")}
        </div>
      </div>
    );
  }

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        height: "100%",
        background: "var(--content-bg)",
      }}
    >
      {/* 顶部 KPI */}
      <div
        style={{
          background:
            "linear-gradient(135deg, var(--color-primary-800) 0%, #7c3aed 100%)",
          color: "#fff",
          padding: "12px 20px",
          flexShrink: 0,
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
          <div>
            <div
              style={{
                fontSize: 18,
                fontWeight: 700,
                display: "flex",
                alignItems: "center",
                gap: "var(--space-2, 8px)",
              }}
            >
              <ClipboardCheck size={20} />
              {t("reportReviewPage.title")}
              <span
                style={{
                  fontSize: 12,
                  padding: "2px 6px",
                  background: "#10b981",
                  color: "#fff",
                  borderRadius: 3,
                  fontWeight: 700,
                }}
              >
                R3
              </span>
            </div>
            <div style={{ fontSize: 12, opacity: 0.9, marginTop: 2 }}>
              {t("reportReviewPage.subtitle")}
            </div>
          </div>
          <div style={{ fontSize: 12, opacity: 0.9 }}>
            {t("reportReviewPage.currentReviewer")}：
            <strong>
              {currentUser.name}（{currentUser.title}）
            </strong>
          </div>
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(7, 1fr)",
            gap: "var(--space-2, 8px)",
          }}
        >
          <KpiMini
            icon={ListChecks}
            label={t("reportReviewPage.kpiToday")}
            value={reviewKpi.totalToday}
            color="#bfdbfe"
          />
          <KpiMini
            icon={Clock}
            label={t("reportReviewPage.kpiPendingInitial")}
            value={reviewKpi.pendingInitial}
            color="#fde68a"
          />
          <KpiMini
            icon={ShieldCheck}
            label={t("reportReviewPage.kpiPendingFinal")}
            value={reviewKpi.pendingFinal}
            color="#fed7aa"
          />
          <KpiMini
            icon={Award}
            label={t("reportReviewPage.kpiPendingSign")}
            value={reviewKpi.pendingSign}
            color="#fbcfe8"
          />
          <KpiMini
            icon={AlertTriangle}
            label={t("reportReviewPage.kpiOverdue")}
            value={reviewKpi.overdue}
            color="#fca5a5"
            alert
          />
          <KpiMini
            icon={XCircle}
            label={t("reportReviewPage.kpiRejected")}
            value={reviewKpi.rejected}
            color="#fca5a5"
          />
          <KpiMini
            icon={TrendingUp}
            label={t("reportReviewPage.kpiOnTimeRate")}
            value={`${reviewKpi.onTimeRate}%`}
            color="#bbf7d0"
            good
          />
        </div>
      </div>

      {/* 阶段 Tab */}
      <div
        style={{
          background: "var(--bg-card)",
          borderBottom: "1px solid var(--border-color)",
          padding: "0 20px",
          display: "flex",
          alignItems: "center",
          flexShrink: 0,
        }}
      >
        {[
          { key: "all", label: t("reportReviewPage.all"), icon: BarChart3 },
          {
            key: "initial",
            label: t("reportReviewPage.stageInitial"),
            icon: Eye,
          },
          {
            key: "final",
            label: t("reportReviewPage.stageFinal"),
            icon: ShieldCheck,
          },
          { key: "sign", label: t("reportReviewPage.stageSign"), icon: Award },
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.key}
              onClick={() => setStage(tab.key as ReviewStage | "all")}
              style={{
                padding: "10px 16px",
                border: "none",
                background: "transparent",
                color:
                  stage === tab.key ? "var(--color-primary-800)" : "#64748b",
                fontWeight: stage === tab.key ? 700 : 500,
                fontSize: 12,
                cursor: "pointer",
                borderBottom: `2px solid ${stage === tab.key ? "var(--color-primary-500)" : "transparent"}`,
                display: "flex",
                alignItems: "center",
                gap: 6,
              }}
            >
              <Icon size={13} /> {tab.label}
            </button>
          );
        })}

        <div
          style={{
            marginLeft: "auto",
            display: "flex",
            alignItems: "center",
            gap: "var(--space-2, 8px)",
            padding: "6px 0",
          }}
        >
          <div style={{ position: "relative" }}>
            <Search
              size={12}
              style={{
                position: "absolute",
                left: 8,
                top: 8,
                color: "var(--text-secondary)",
              }}
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t("reportReviewPage.searchPlaceholder")}
              style={{
                padding: "5px 8px 5px 26px",
                border: "1px solid var(--border-color)",
                borderRadius: 4,
                fontSize: 12,
                width: 180,
              }}
            />
          </div>
          <Select
            value={status}
            onChange={(value) => setStatus(value as ReviewStatus | "all")}
            style={{ width: 120 }}
            options={[
              { value: "all", label: t("reportReviewPage.allStatus") },
              { value: "pending", label: t("reportReviewPage.statusPending") },
              {
                value: "in-progress",
                label: t("reportReviewPage.statusInProgress"),
              },
              {
                value: "rejected",
                label: t("reportReviewPage.statusRejected"),
              },
              { value: "overdue", label: t("reportReviewPage.statusOverdue") },
            ]}
          />
        </div>
      </div>

      {/* 主体 */}
      <div style={{ flex: 1, display: "flex" }}>
        {/* 左：任务列表 */}
        <div
          style={{
            width: "clamp(300px, 32vw, 460px)",
            minWidth: 0,
            background: "var(--bg-card)",
            borderRight: "1px solid var(--border-color)",
            overflowY: "auto",
            flexShrink: 0,
          }}
        >
          <div
            style={{
              padding: "8px 12px",
              borderBottom: "1px solid var(--border-color)",
              fontSize: 12,
              color: "var(--text-secondary)",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <span>
              <strong style={{ color: "var(--color-primary-800)" }}>
                {filteredTasks.length}
              </strong>{" "}
              {t("reportReviewPage.taskUnit")}
            </span>
            <span>
              {t("reportReviewPage.totalPrefix")} {tasks.length}{" "}
              {t("reportReviewPage.recordUnit")}
            </span>
          </div>
          <DataTable<ReviewTask>
            columns={taskColumns}
            dataSource={filteredTasks}
            rowKey="id"
            pageSize={20}
            emptyText={t("reportReviewPage.noMatchingTask")}
            columnConfigKey="report-review-table"
            contextMenuTestId="review-context-menu"
            contextMenuItems={(task) => buildTaskContextItems(task)}
            rowSelection={{
              preserveSelectedRowKeys: true,
              selectedRowKeys: [...selectedTaskIds],
              onChange: (keys) => setSelectedTaskIds(new Set(keys.map(String))),
              // [v3.0.6.16-7] 勾选列的点击不得冒泡到行 onClick (否则勾选会误改当前详情任务)
              onCell: () => ({ onClick: (event) => event.stopPropagation() }),
            }}
            onRow={(task) => ({
              onClick: () => setSelectedTaskId(task.id),
              style: {
                cursor: "pointer",
                background:
                  task.id === selectedTaskId
                    ? "var(--color-info-bg)"
                    : task.isOverdue
                      ? "var(--color-error-bg)"
                      : undefined,
              },
            })}
            cellWrap="wrap"
          />
        </div>

        {/* [W14-UX] 批量审核操作栏 */}
        <BatchActionBar
          selectedCount={selectedTaskIds.size}
          onAction={(action) => void runBatchReviewAction(action)}
          onClear={() => setSelectedTaskIds(new Set())}
          actions={[
            {
              key: "approve",
              label: t("w14Ux.batch.review"),
              icon: <ThumbsUp size={13} />,
            },
            {
              key: "reject",
              label: t("w14Ux.batch.reject"),
              icon: <ThumbsDown size={13} />,
              confirm: t("w14Ux.batch.confirm"),
            },
          ]}
        />

        {/* 右：任务详情 + 审核操作 */}
        <div
          style={{
            flex: 1,
            minWidth: 0,
            overflowY: "auto",
            padding: "var(--space-4, 16px)",
          }}
        >
          {selectedTask ? (
            <ReviewTaskDetail
              task={selectedTask}
              currentUser={currentUser}
              auditSuggestion={auditSuggestion}
              setAuditSuggestion={setAuditSuggestion}
              auditScore={auditScore}
              setAuditScore={setAuditScore}
              auditDecision={auditDecision}
              setAuditDecision={setAuditDecision}
              submitting={submitting}
              onAuditSubmit={handleAuditSubmit}
              onReloadTasks={() => {
                void loadTasks();
              }}
            />
          ) : (
            <div
              style={{
                padding: "var(--space-10, 40px)",
                textAlign: "center",
                color: "var(--text-secondary)",
              }}
            >
              {t("reportReviewPage.selectTaskHint")}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ============================================================
// KPI 卡片
// ============================================================
const KpiMini: React.FC<{
  icon: LucideIcon;
  label: string;
  value: number | string;
  color: string;
  alert?: boolean;
  good?: boolean;
}> = ({ icon: Icon, label, value, color, alert, good }) => {
  void color;
  return (
    <div
      style={{
        background: "rgba(255,255,255,0.15)",
        backdropFilter: "blur(8px)",
        borderRadius: 6,
        padding: "6px 10px",
        border: alert
          ? "1px solid rgba(220,38,38,0.5)"
          : good
            ? "1px solid rgba(16,185,129,0.5)"
            : "1px solid rgba(255,255,255,0.2)",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <Icon
          size={12}
          style={{ color: alert ? "#fca5a5" : good ? "#bbf7d0" : "#bfdbfe" }}
        />
        <span style={{ fontSize: 12, opacity: 0.85 }}>{label}</span>
      </div>
      <div style={{ fontSize: 16, fontWeight: 700, marginTop: 2 }}>{value}</div>
    </div>
  );
};

// ============================================================
// 任务详情 + 审核操作
// ============================================================
// 危急值关键词: 报告正文命中即提示转危急值处置
const CRITICAL_KEYWORDS = [
  "脑疝",
  "主动脉夹层",
  "主动脉瘤",
  "肺栓塞",
  "气胸",
  "张力性气胸",
  "消化道穿孔",
  "急性肠梗阻",
  "颅内出血",
  "蛛网膜下腔出血",
  "脑出血",
  "急性心包填塞",
  "夹层",
  "大出血",
];
const ReviewTaskDetail: React.FC<{
  task: ReviewTask;
  currentUser: { id: string; name: string; title: string };
  auditSuggestion: string;
  setAuditSuggestion: (v: string) => void;
  auditScore: number;
  setAuditScore: (v: number) => void;
  auditDecision: "approve" | "reject" | null;
  setAuditDecision: (v: "approve" | "reject" | null) => void;
  submitting: boolean;
  onAuditSubmit: (decision: "approve" | "reject") => void;
  onReloadTasks?: () => void;
}> = ({
  task,
  currentUser,
  auditSuggestion,
  setAuditSuggestion,
  auditScore,
  setAuditScore,
  auditDecision,
  setAuditDecision,
  submitting,
  onAuditSubmit,
  onReloadTasks,
}) => {
  const stageConf = STAGE_CONFIG[task.stage];
  const statusConf = STATUS_CONFIG[task.status];
  const StageIcon = stageConf.icon;
  const deadline = deadlineInfo(
    task.deadline,
    task.isOverdue,
    task.hoursToDeadline,
  );

  // [v3.0.6.16-9] 终末审核: 申请侧别 vs 报告结论侧别一致性比对
  const [requestedLaterality, setRequestedLaterality] = useState<string | null>(
    task.requestedLaterality ?? null,
  );
  useEffect(() => {
    let cancelled = false;
    if (!task.examId) {
      setRequestedLaterality(task.requestedLaterality ?? null);
      return;
    }
    examApi
      .getById(task.examId)
      .then((res) => {
        if (cancelled) return;
        setRequestedLaterality(
          res.success && res.data ? (res.data.laterality ?? null) : null,
        );
      })
      .catch(() => {
        if (!cancelled) setRequestedLaterality(null);
      });
    return () => {
      cancelled = true;
    };
  }, [task.examId, task.requestedLaterality]);

  const findingsText = String(task.findingsText ?? "").trim();
  const impressionText = String(task.impressionText ?? "").trim();
  const reportContentMissing =
    findingsText.length === 0 || impressionText.length === 0;

  // [v3.0.6.11-98 Wave3B P1] 全屏预览: 报告内容全屏 Modal (详情组件内状态)
  const [previewFull, setPreviewFull] = useState(false);

  // [v3.0.6.11-103 Wave 12] 修改痕迹视图: GET /reports/:id/diff → 原文 vs 当前 diff 高亮
  const [diffOpen, setDiffOpen] = useState(false);
  const [diffLoading, setDiffLoading] = useState(false);
  const [diffData, setDiffData] = useState<{
    old: string;
    cur: string;
    changes: string[];
  } | null>(null);

  const loadDiff = useCallback(async () => {
    if (diffOpen) {
      setDiffOpen(false);
      return;
    }
    setDiffOpen(true);
    setDiffLoading(true);
    try {
      const res = await reportApi.diff(task.reportId);
      if (res.success && res.data) {
        const oldV = res.data.oldVersion ?? {};
        const newV = res.data.newVersion ?? {};
        const pick = (v: Record<string, unknown>) =>
          [v.findings, v.impression, v.diagnosis, v.recommendations]
            .filter(Boolean)
            .join("\n\n");
        setDiffData({
          old: pick(oldV as Record<string, unknown>) || findingsText,
          cur: pick(newV as Record<string, unknown>) || findingsText,
          changes: Array.isArray(res.data.changes) ? res.data.changes : [],
        });
      } else {
        setDiffData({ old: findingsText, cur: findingsText, changes: [] });
      }
    } catch {
      setDiffData({ old: findingsText, cur: findingsText, changes: [] });
    } finally {
      setDiffLoading(false);
    }
  }, [task.reportId, findingsText, diffOpen]);

  // [v3.0.6.11-103 Wave 12] 发布后处置: 危急值关键词自动检测 (报告正文命中即提示转危急值处置)
  const fullText = `${findingsText}\n${impressionText}\n${task.recommendationsText ?? ""}`;
  const reportLaterality = detectReportLaterality(fullText);
  const orderedLaterality = normalizeLaterality(requestedLaterality);
  const lateralityConflict =
    orderedLaterality !== "UNKNOWN" &&
    orderedLaterality !== "NONE" &&
    reportLaterality !== null &&
    orderedLaterality !== normalizeLaterality(reportLaterality);
  const lateralityText = (value: string): string =>
    t(`reportReviewPage.side.${normalizeLaterality(value)}`);
  const criticalHits = useMemo(
    () => CRITICAL_KEYWORDS.filter((k) => fullText.includes(k)),
    [fullText],
  );
  const [cvBusy, setCvBusy] = useState(false);
  const handleTransferCritical = useCallback(async () => {
    setCvBusy(true);
    try {
      const res = await criticalAlertApi.create({
        criticalValueId: task.reportId,
        level: "critical",
        patientId: task.patientId || task.reportId,
        patientName: task.patientName,
        studyId: task.reportId,
        modality: task.modality,
        title: t("w9c.reportReview.criticalNotifyTitle", {
          hits: criticalHits.join("/"),
        }),
        description: t("w9c.reportReview.criticalNotifyDesc", {
          reportId: task.reportId,
          hits: criticalHits.join("、"),
        }),
        reportId: task.reportId,
      });
      if (res.success) {
        message.success(t("w12.review.criticalCreated"));
        setTimeout(() => {
          window.location.href = "/critical-alert";
        }, 1200);
      } else {
        message.error(t("w12.review.criticalCreateFail"));
      }
    } catch {
      message.error(t("w12.review.criticalCreateFail"));
    } finally {
      setCvBusy(false);
    }
  }, [task, criticalHits]);

  const contentWarning = reportContentMissing ? (
    <div
      role="alert"
      style={{
        display: "flex",
        alignItems: "center",
        gap: "var(--space-2, 8px)",
        padding: "var(--space-3, 12px)",
        marginBottom: "var(--space-3, 12px)",
        background: "var(--color-error-bg)",
        border: "1px solid var(--color-error-600)",
        borderRadius: 8,
        color: "var(--color-error-600)",
        fontSize: 12,
        fontWeight: 700,
      }}
    >
      <AlertTriangle size={14} />
      {t("stage6bUi.reportReview.contentMissing")}
    </div>
  ) : null;

  return (
    <div>
      {contentWarning}
      {/* [v3.0.6.11-103 Wave 12] 报告流程状态条: 7 态状态机 + 下一步一键流转 (审核/签发场景) */}
      <div style={{ marginBottom: "var(--space-3, 12px)" }}>
        <ReportFlowBar
          status={
            task.statusRaw ||
            (task.stage === "initial"
              ? "INITIAL_REVIEW"
              : task.stage === "final"
                ? "FINAL_REVIEW"
                : task.stage === "sign"
                  ? "SIGNING"
                  : undefined)
          }
          reportId={task.reportId}
          compact
          onTransited={(to) => {
            void to;
            setAuditDecision(null);
            setAuditSuggestion("");
            setTimeout(() => {
              onReloadTasks?.();
            }, 800);
          }}
        />
      </div>
      {/* [v3.0.6.11-103 Wave 12] 修改痕迹视图: 原文 + diff 高亮 */}
      {diffOpen && (
        <div
          style={{
            background: "var(--bg-card)",
            borderRadius: 8,
            padding: "var(--space-4, 16px)",
            marginBottom: "var(--space-3, 12px)",
            border: "1px solid var(--border-color)",
          }}
          data-testid="review-diff-view"
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              marginBottom: "var(--space-2, 8px)",
            }}
          >
            <div
              style={{
                fontSize: 12,
                fontWeight: 700,
                color: "var(--color-primary-800)",
                display: "flex",
                alignItems: "center",
                gap: 6,
              }}
            >
              <History size={14} /> {t("w12.review.modificationView")}
              <Tag color="green" style={{ margin: 0 }}>
                {task.reportId}
              </Tag>
            </div>
            <button
              onClick={() => setDiffOpen(false)}
              style={{
                padding: "4px 8px",
                border: "1px solid var(--border-color)",
                borderRadius: 4,
                background: "var(--bg-card)",
                color: "var(--text-secondary)",
                fontSize: 12,
                cursor: "pointer",
              }}
            >
              {t("w12.review.originalView")}
            </button>
          </div>
          {diffLoading ? (
            <div
              style={{
                padding: "var(--space-6, 24px)",
                textAlign: "center",
                color: "var(--text-muted, #64748b)",
                fontSize: 12,
              }}
            >
              {t("w12.review.diffLoading")}
            </div>
          ) : diffData && diffData.old !== diffData.cur ? (
            <div
              style={{
                fontSize: 12,
                lineHeight: 1.8,
                color: "var(--text-primary)",
              }}
            >
              <div
                style={{ marginBottom: 6, color: "var(--text-muted, #64748b)" }}
              >
                <span
                  style={{
                    background: "#fef2f2",
                    color: "#b91c1c",
                    padding: "1px 6px",
                    borderRadius: 3,
                    marginRight: "var(--space-2, 8px)",
                  }}
                >
                  {t("reportReviewPage.diffRemoved")}
                </span>
                <span
                  style={{
                    background: "#ecfdf5",
                    color: "#047857",
                    padding: "1px 6px",
                    borderRadius: 3,
                  }}
                >
                  {t("reportReviewPage.diffAdded")}
                </span>
              </div>
              <DiffHighlight oldText={diffData.old} newText={diffData.cur} />
              {diffData.changes.length > 0 && (
                <div
                  style={{
                    marginTop: 10,
                    padding: "var(--space-2, 8px)",
                    background: "var(--color-warning-bg)",
                    borderRadius: 6,
                  }}
                >
                  <div
                    style={{
                      fontWeight: 700,
                      color: "#b45309",
                      marginBottom: "var(--space-1, 4px)",
                    }}
                  >
                    {t("w12.review.diffField")} ({diffData.changes.length})
                  </div>
                  {diffData.changes.map((c, i) => (
                    <div key={i} style={{ fontSize: 12, color: "#78350f" }}>
                      • {c}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div
              style={{
                padding: "var(--space-4, 16px)",
                textAlign: "center",
                color: "var(--color-success)",
                fontSize: 12,
              }}
            >
              <CheckCircle2
                size={14}
                style={{
                  verticalAlign: -2,
                  marginRight: "var(--space-1, 4px)",
                }}
              />{" "}
              {t("w12.review.diffNoChange")}
            </div>
          )}
        </div>
      )}

      {/* [v3.0.6.11-103 Wave 12] 发布后处置: 危急值自动检测 + 一键转危急值处置 + 随访自动建议 */}
      {(task.status === "completed" || task.status === "rejected") && (
        <div
          style={{
            background: "var(--bg-card)",
            borderRadius: 8,
            padding: "var(--space-4, 16px)",
            marginBottom: "var(--space-3, 12px)",
            border: "1px solid var(--border-color)",
          }}
          data-testid="post-publish-panel"
        >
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
            <ShieldCheck size={14} /> {t("w12.review.postPublish")}
          </div>
          <div style={{ marginBottom: 10 }}>
            {criticalHits.length > 0 ? (
              <div
                style={{
                  padding: 10,
                  borderRadius: 6,
                  background: "var(--color-error-bg)",
                  border: "1px solid #fca5a5",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "var(--space-2, 8px)",
                  flexWrap: "wrap",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "var(--space-2, 8px)",
                  }}
                >
                  <Siren size={16} color="var(--color-error-600)" />
                  <div>
                    <div
                      style={{
                        fontSize: 12,
                        fontWeight: 700,
                        color: "#b91c1c",
                      }}
                    >
                      {t("w12.review.criticalDetected")}:{" "}
                      {criticalHits.join("、")}
                    </div>
                    <div style={{ fontSize: 12, color: "#7f1d1d" }}>
                      {t("w12.review.criticalDetectedHint")}
                    </div>
                  </div>
                </div>
                <ActionButton
                  action="submit"
                  variant="danger"
                  loading={cvBusy}
                  icon={<AlertTriangle size={13} />}
                  onClick={() => void handleTransferCritical()}
                >
                  {t("w12.review.toCritical")}
                </ActionButton>
              </div>
            ) : (
              <div
                style={{
                  padding: 10,
                  borderRadius: 6,
                  background: "var(--color-success-bg)",
                  border: "1px solid var(--color-success-border)",
                  fontSize: 12,
                  color: "var(--color-success)",
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                }}
              >
                <CheckCircle2 size={13} /> {t("w12.review.criticalNone")}
              </div>
            )}
          </div>
          <div
            style={{
              borderTop: "1px dashed var(--border-color)",
              paddingTop: "var(--space-2, 8px)",
            }}
          >
            <div
              style={{
                fontSize: 12,
                fontWeight: 700,
                color: "var(--text-secondary, #475569)",
                marginBottom: 6,
                display: "flex",
                alignItems: "center",
                gap: 6,
              }}
            >
              <CalendarClock size={13} /> {t("w12.review.followupSuggest")}
            </div>
            <FollowupAutoBookPanel
              reportText={`${findingsText}\n${impressionText}\n${task.recommendationsText ?? ""}`}
              patientId={task.patientId || task.reportId}
              patientName={task.patientName}
              reportId={task.reportId}
              examId={task.examId}
            />
          </div>
        </div>
      )}
      {/* 头部 */}
      <div
        style={{
          background: "var(--bg-card)",
          borderRadius: 8,
          padding: "var(--space-4, 16px)",
          marginBottom: "var(--space-3, 12px)",
          border: "1px solid var(--border-color)",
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
          <div>
            <div
              style={{
                fontSize: 18,
                fontWeight: 700,
                color: "var(--text-primary)",
                display: "flex",
                alignItems: "center",
                gap: "var(--space-2, 8px)",
              }}
            >
              {task.patientName}
              <span
                style={{
                  fontSize: 12,
                  color: "var(--text-secondary)",
                  fontWeight: 400,
                }}
              >
                · {task.modality} {task.bodyPart}
              </span>
            </div>
            <div
              style={{
                fontSize: 12,
                color: "var(--text-secondary)",
                marginTop: 2,
              }}
            >
              {t("reportReviewPage.reportIdLabel")}：{task.reportId}
            </div>
          </div>
          <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
            <span
              style={{
                padding: "3px 10px",
                borderRadius: 4,
                background: stageConf.bg,
                color: stageConf.color,
                fontWeight: 700,
                fontSize: 12,
                display: "flex",
                alignItems: "center",
                gap: "var(--space-1, 4px)",
              }}
            >
              <StageIcon size={11} /> {stageConf.label}
            </span>
            <span
              style={{
                padding: "3px 10px",
                borderRadius: 4,
                background: statusConf.bg,
                color: statusConf.color,
                border: `1px solid ${statusConf.border}`,
                fontSize: 12,
                fontWeight: 600,
              }}
            >
              {statusConf.label}
            </span>
            <span
              style={{
                fontSize: 12,
                color: deadline.color,
                fontWeight: 700,
                padding: "3px 10px",
                background: "var(--content-bg)",
                borderRadius: 4,
              }}
            >
              {deadline.label}
            </span>
          </div>
        </div>

        {/* 三栏信息 */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(4, 1fr)",
            gap: 10,
            fontSize: 12,
          }}
        >
          <InfoCell
            label={t("reportReviewPage.infoReportDoctor")}
            value={`${task.reportDoctorTitle} ${task.reportDoctorName}`}
          />
          <InfoCell
            label={t("reportReviewPage.infoSubmitTime")}
            value={task.submittedAt}
          />
          <InfoCell
            label={t("reportReviewPage.infoDeadline")}
            value={task.deadline}
            alert={task.isOverdue}
          />
          <InfoCell
            label={t("reportReviewPage.infoQualityScore")}
            value={`${task.qualityScore}/100`}
          />
        </div>

        {/* [v3.0.6.16-9] 侧别一致性比对 (黄色警示, 不阻断) */}
        <div
          style={{
            marginTop: "var(--space-3, 12px)",
            padding: "10px 12px",
            borderRadius: 6,
            fontSize: 12,
            background: lateralityConflict
              ? "var(--color-warning-bg, #f59e0b15)"
              : "var(--content-bg)",
            border: `1px solid ${lateralityConflict ? "var(--color-warning-500)" : "var(--border-color)"}`,
          }}
        >
          <div style={{ fontWeight: 600 }}>
            {t("reportReviewPage.lateralityTitle")}
          </div>
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: "var(--space-4, 16px)",
              marginTop: "var(--space-1, 4px)",
              color: "var(--text-secondary)",
            }}
          >
            <span>
              {t("reportReviewPage.orderLaterality")}:
              {lateralityText(orderedLaterality)}
            </span>
            <span>
              {t("reportReviewPage.reportLaterality")}:
              {lateralityText(reportLaterality ?? "UNKNOWN")}
            </span>
          </div>
          {lateralityConflict && (
            <div
              style={{
                marginTop: "var(--space-1, 4px)",
                color: "var(--color-warning-500)",
                fontWeight: 600,
              }}
            >
              {t("reportReviewPage.lateralityMismatch")}
            </div>
          )}
        </div>

        {/* 阶段进度 */}
        <div
          style={{
            marginTop: "var(--space-3, 12px)",
            padding: 10,
            background: "var(--content-bg)",
            borderRadius: 6,
          }}
        >
          <div
            style={{
              fontSize: 12,
              color: "var(--text-secondary)",
              fontWeight: 600,
              marginBottom: 6,
            }}
          >
            {t("reportReviewPage.threeStageProcess")}
          </div>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "var(--space-1, 4px)",
            }}
          >
            {["initial", "final", "sign"].map((s, i) => {
              const sConf = STAGE_CONFIG[s as ReviewStage];
              const SIcon = sConf.icon;
              const isPast =
                ["initial", "final", "sign"].indexOf(s) <
                ["initial", "final", "sign"].indexOf(task.stage);
              const isCurrent = s === task.stage;
              return (
                <React.Fragment key={s}>
                  <div
                    style={{
                      flex: 1,
                      padding: "var(--space-2, 8px)",
                      background: "var(--bg-card)",
                      border: `1px solid ${isCurrent ? sConf.color : "var(--border-color, #e2e8f0)"}`,
                      borderRadius: 4,
                      textAlign: "center",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: "var(--space-1, 4px)",
                        fontSize: 12,
                        color: isPast
                          ? "#10b981"
                          : isCurrent
                            ? sConf.color
                            : "var(--text-secondary)",
                      }}
                    >
                      <SIcon size={11} />
                      <strong>{sConf.label}</strong>
                    </div>
                    <div
                      style={{
                        fontSize: 12,
                        color: "var(--text-secondary)",
                        marginTop: 2,
                      }}
                    >
                      {s === "initial" &&
                        (task.initialAuditCompletedAt
                          ? t("reportReviewPage.done")
                          : task.initialAuditStartAt
                            ? t("reportReviewPage.inProgress")
                            : t("reportReviewPage.notStarted"))}
                      {s === "final" &&
                        (task.finalAuditCompletedAt
                          ? t("reportReviewPage.done")
                          : task.finalAuditStartAt
                            ? t("reportReviewPage.inProgress")
                            : t("reportReviewPage.notStarted"))}
                      {s === "sign" &&
                        (task.status === "rejected"
                          ? t("reportReviewPage.rejectStatus")
                          : t("reportReviewPage.notStarted"))}
                    </div>
                  </div>
                  {i < 2 && <ArrowRight size={12} color="#cbd5e1" />}
                </React.Fragment>
              );
            })}
          </div>
        </div>
      </div>

      {/* 报告内容（只读） */}
      <div
        style={{
          background: "var(--bg-card)",
          borderRadius: 8,
          padding: "var(--space-4, 16px)",
          marginBottom: "var(--space-3, 12px)",
          border: "1px solid var(--border-color)",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            marginBottom: "var(--space-2, 8px)",
          }}
        >
          <div
            style={{
              fontSize: 12,
              fontWeight: 700,
              color: "var(--color-primary-800)",
              display: "flex",
              alignItems: "center",
              gap: 6,
            }}
          >
            <FileText size={14} /> {t("reportReviewPage.reportContent")}
          </div>
          <div
            style={{
              display: "flex",
              gap: "var(--space-2, 8px)",
              alignItems: "center",
            }}
          >
            {/* [v3.0.6.11-103 Wave 12] 修改痕迹开关: 原文 diff 高亮 */}
            <button
              onClick={() => void loadDiff()}
              style={{
                padding: "4px 8px",
                border: `1px solid ${diffOpen ? "var(--color-primary-800)" : "var(--border-color)"}`,
                borderRadius: 4,
                background: diffOpen
                  ? "var(--color-info-bg)"
                  : "var(--bg-card)",
                color: diffOpen
                  ? "var(--color-primary-800)"
                  : "var(--text-secondary)",
                fontSize: 12,
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                gap: "var(--space-1, 4px)",
                fontWeight: diffOpen ? 700 : 400,
              }}
            >
              <History size={11} />{" "}
              {diffOpen
                ? t("w12.review.originalView")
                : t("w12.review.modificationView")}
            </button>
            <ActionButton
              action="refresh"
              size="compact"
              icon={<Eye size={11} />}
              onClick={() => setPreviewFull(true)}
            >
              {t("reportReviewPage.fullscreenPreview")}
            </ActionButton>
          </div>
        </div>
        <div
          style={{
            fontSize: 12,
            lineHeight: 1.8,
            color: "var(--text-primary)",
          }}
        >
          <div style={{ marginBottom: "var(--space-2, 8px)" }}>
            <strong style={{ color: "var(--color-primary-800)" }}>
              {t("reportReviewPage.sectionFindings")}
            </strong>
            <div
              style={{
                marginTop: "var(--space-1, 4px)",
                padding: "var(--space-2, 8px)",
                background: "var(--content-bg)",
                borderRadius: 4,
              }}
            >
              {findingsText || "--"}
            </div>
          </div>
          <div style={{ marginBottom: "var(--space-2, 8px)" }}>
            <strong style={{ color: "var(--color-primary-800)" }}>
              {t("reportReviewPage.sectionImpression")}
            </strong>
            <div
              style={{
                marginTop: "var(--space-1, 4px)",
                padding: "var(--space-2, 8px)",
                background: "var(--content-bg)",
                borderRadius: 4,
              }}
            >
              {impressionText || "--"}
            </div>
          </div>
          <div>
            <strong style={{ color: "var(--color-primary-800)" }}>
              {t("reportReviewPage.sectionRecommendation")}
            </strong>
            <div
              style={{
                marginTop: "var(--space-1, 4px)",
                padding: "var(--space-2, 8px)",
                background: "var(--content-bg)",
                borderRadius: 4,
              }}
            >
              {task.recommendationsText || t("reportReviewPage.followupAdvice")}
            </div>
          </div>
        </div>
      </div>

      {/* [v3.0.6.11-98 Wave3B P1] 全屏预览 Modal */}
      <Modal
        title={t("w9c.reportReview.fullPreviewTitle", {
          patient: task.patientName,
          bodyPart: task.bodyPart,
        })}
        open={previewFull}
        onCancel={() => setPreviewFull(false)}
        footer={null}
        width="100%"
        styles={{ body: { maxHeight: "85vh", overflowY: "auto" } }}
      >
        <div
          style={{ fontSize: 12, lineHeight: 2, color: "var(--text-primary)" }}
        >
          {contentWarning}
          <div
            style={{
              marginBottom: "var(--space-4, 16px)",
              padding: "var(--space-3, 12px)",
              background: "var(--content-bg)",
              borderRadius: 8,
            }}
          >
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(4, 1fr)",
                gap: "var(--space-2, 8px)",
                fontSize: 12,
              }}
            >
              <div>
                <span style={{ color: "var(--text-secondary)" }}>
                  {t("reportReviewPage.patientLabel")}
                </span>
                {task.patientName}
              </div>
              <div>
                <span style={{ color: "var(--text-secondary)" }}>
                  {t("reportReviewPage.examLabel")}
                </span>
                {task.bodyPart}（{task.modality}）
              </div>
              <div>
                <span style={{ color: "var(--text-secondary)" }}>
                  {t("reportReviewPage.reportDoctorLabel")}
                </span>
                {task.reportDoctorTitle} {task.reportDoctorName}
              </div>
              <div>
                <span style={{ color: "var(--text-secondary)" }}>
                  {t("reportReviewPage.submitTimeLabel")}
                </span>
                {task.submittedAt}
              </div>
            </div>
          </div>
          <div style={{ marginBottom: "var(--space-3, 12px)" }}>
            <strong style={{ color: "var(--color-primary-800)" }}>
              {t("reportReviewPage.sectionFindings")}
            </strong>
            <div
              style={{
                marginTop: "var(--space-1, 4px)",
                padding: "var(--space-3, 12px)",
                background: "var(--content-bg)",
                borderRadius: 4,
              }}
            >
              {findingsText || "--"}
            </div>
          </div>
          <div style={{ marginBottom: "var(--space-3, 12px)" }}>
            <strong style={{ color: "var(--color-primary-800)" }}>
              {t("reportReviewPage.sectionImpression")}
            </strong>
            <div
              style={{
                marginTop: "var(--space-1, 4px)",
                padding: "var(--space-3, 12px)",
                background: "var(--content-bg)",
                borderRadius: 4,
              }}
            >
              {impressionText || "--"}
            </div>
          </div>
          <div>
            <strong style={{ color: "var(--color-primary-800)" }}>
              {t("reportReviewPage.sectionRecommendation")}
            </strong>
            <div
              style={{
                marginTop: "var(--space-1, 4px)",
                padding: "var(--space-3, 12px)",
                background: "var(--content-bg)",
                borderRadius: 4,
              }}
            >
              {task.recommendationsText || t("reportReviewPage.followupAdvice")}
            </div>
          </div>
        </div>
      </Modal>

      {/* 初审/终审历史 */}
      {(task.initialAuditCompletedAt || task.finalAuditCompletedAt) && (
        <div
          style={{
            background: "var(--bg-card)",
            borderRadius: 8,
            padding: "var(--space-4, 16px)",
            marginBottom: "var(--space-3, 12px)",
            border: "1px solid var(--border-color)",
          }}
        >
          <div
            style={{
              fontSize: 12,
              fontWeight: 700,
              color: "var(--color-primary-800)",
              marginBottom: "var(--space-2, 8px)",
              display: "flex",
              alignItems: "center",
              gap: 6,
            }}
          >
            <History size={14} /> {t("reportReviewPage.auditHistory")}
          </div>
          {task.initialAuditCompletedAt && (
            <div
              style={{
                padding: 10,
                background: "var(--color-info-bg)",
                border: "1px solid #bae6fd",
                borderRadius: 6,
                marginBottom: "var(--space-2, 8px)",
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  marginBottom: "var(--space-1, 4px)",
                }}
              >
                <strong style={{ color: "#0369a1", fontSize: 12 }}>
                  {t("reportReviewPage.initialAuditDone")}
                </strong>
                <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                  {task.initialAuditCompletedAt}
                </span>
              </div>
              <div
                style={{
                  fontSize: 12,
                  color: "var(--text-secondary)",
                  marginBottom: "var(--space-1, 4px)",
                }}
              >
                {task.initialAuditTitle} {task.initialAuditDoctorName} ·{" "}
                {t("reportReviewPage.score")} {task.initialAuditScore}/100
              </div>
              {task.initialAuditSuggestion && (
                <div
                  style={{
                    fontSize: 12,
                    color: "#0c4a6e",
                    padding: 6,
                    background: "var(--bg-card)",
                    borderRadius: 4,
                  }}
                >
                  {task.initialAuditSuggestion}
                </div>
              )}
            </div>
          )}
          {task.finalAuditCompletedAt && (
            <div
              style={{
                padding: 10,
                background: "#8b5cf622",
                border: "1px solid #f0abfc",
                borderRadius: 6,
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  marginBottom: "var(--space-1, 4px)",
                }}
              >
                <strong style={{ color: "#86198f", fontSize: 12 }}>
                  {t("reportReviewPage.finalAuditDone")}
                </strong>
                <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                  {task.finalAuditCompletedAt}
                </span>
              </div>
              <div
                style={{
                  fontSize: 12,
                  color: "var(--text-secondary)",
                  marginBottom: "var(--space-1, 4px)",
                }}
              >
                {task.finalAuditTitle} {task.finalAuditDoctorName} ·{" "}
                {t("reportReviewPage.score")} {task.finalAuditScore}/100
              </div>
              {task.finalAuditSuggestion && (
                <div
                  style={{
                    fontSize: 12,
                    color: "#86198f",
                    padding: 6,
                    background: "var(--bg-card)",
                    borderRadius: 4,
                  }}
                >
                  {task.finalAuditSuggestion}
                </div>
              )}
            </div>
          )}
          {task.rejectedReason && (
            <div
              style={{
                padding: 10,
                background: "var(--color-error-bg)",
                border: "1px solid #fca5a5",
                borderRadius: 6,
              }}
            >
              <div
                style={{
                  fontSize: 12,
                  fontWeight: 700,
                  color: "#b91c1c",
                  marginBottom: "var(--space-1, 4px)",
                  display: "flex",
                  alignItems: "center",
                  gap: "var(--space-1, 4px)",
                }}
              >
                <XCircle size={12} /> {t("reportReviewPage.statusRejected")}
              </div>
              <div style={{ fontSize: 12, color: "#7f1d1d" }}>
                {task.rejectedReason}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 审核操作面板 */}
      {(task.status === "pending" ||
        task.status === "in-progress" ||
        task.status === "overdue") && (
        <div
          style={{
            background: "var(--bg-card)",
            borderRadius: 8,
            padding: "var(--space-4, 16px)",
            border: "1px solid var(--border-color)",
          }}
        >
          <div
            style={{
              fontSize: 12,
              fontWeight: 700,
              color: "var(--color-primary-800)",
              marginBottom: "var(--space-3, 12px)",
              display: "flex",
              alignItems: "center",
              gap: 6,
            }}
          >
            <Edit2 size={14} /> {stageConf.label}
            {t("reportReviewPage.actions")}
          </div>

          {isCosignTask(task) ? (
            <CosignApproveForm
              reportId={task.reportId}
              onDone={() => onReloadTasks?.()}
            />
          ) : (
            <>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: "var(--space-3, 12px)",
                  marginBottom: "var(--space-3, 12px)",
                }}
              >
                <div>
                  <div
                    style={{
                      fontSize: 12,
                      color: "var(--text-secondary)",
                      fontWeight: 600,
                      marginBottom: "var(--space-1, 4px)",
                    }}
                  >
                    {t("reportReviewPage.auditScoreLabel")}
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={auditScore}
                    onChange={(e) => setAuditScore(Number(e.target.value))}
                    style={{ width: "100%" }}
                  />
                  <div
                    style={{
                      textAlign: "center",
                      fontSize: 16,
                      fontWeight: 700,
                      color:
                        auditScore >= 90
                          ? "#10b981"
                          : auditScore >= 75
                            ? "var(--color-warning-500)"
                            : "var(--color-error-600)",
                    }}
                  >
                    {auditScore} {t("reportReviewPage.scoreUnit")}
                  </div>
                </div>
                <div>
                  <div
                    style={{
                      fontSize: 12,
                      color: "var(--text-secondary)",
                      fontWeight: 600,
                      marginBottom: "var(--space-1, 4px)",
                    }}
                  >
                    {t("reportReviewPage.quickScore")}
                  </div>
                  <div style={{ display: "flex", gap: "var(--space-1, 4px)" }}>
                    {[60, 75, 85, 90, 95].map((s) => (
                      <button
                        key={s}
                        onClick={() => setAuditScore(s)}
                        style={{
                          flex: 1,
                          padding: "6px 4px",
                          background:
                            auditScore === s
                              ? "var(--color-info-bg)"
                              : "var(--bg-card)",
                          border: `1px solid ${auditScore === s ? "var(--color-primary-500)" : "#cbd5e1"}`,
                          borderRadius: 4,
                          fontSize: 12,
                          fontWeight: 600,
                          color:
                            auditScore === s
                              ? "var(--color-primary-800)"
                              : "#475569",
                          cursor: "pointer",
                        }}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div style={{ marginBottom: "var(--space-3, 12px)" }}>
                <div
                  style={{
                    fontSize: 12,
                    color: "var(--text-secondary)",
                    fontWeight: 600,
                    marginBottom: "var(--space-1, 4px)",
                  }}
                >
                  {t("reportReviewPage.auditOpinion")}
                </div>
                <textarea
                  value={auditSuggestion}
                  onChange={(e) => setAuditSuggestion(e.target.value)}
                  rows={3}
                  placeholder={t("reportReviewPage.auditOpinionPlaceholder")}
                  style={{
                    width: "100%",
                    padding: "var(--space-2, 8px)",
                    border: "1px solid var(--border-color)",
                    borderRadius: 4,
                    fontSize: 12,
                    resize: "vertical",
                    fontFamily: "inherit",
                  }}
                />
                {/* [v3.0.6.11-103 Wave 12] 快捷退回原因: 一键填充 */}
                <div style={{ marginTop: 6 }}>
                  <div
                    style={{
                      fontSize: 12,
                      color: "var(--text-secondary)",
                      marginBottom: "var(--space-1, 4px)",
                    }}
                  >
                    {t("w12.review.quickReasons")}
                  </div>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    {QUICK_REJECT_REASONS.map((r) => (
                      <button
                        key={r}
                        onClick={() => setAuditSuggestion(r)}
                        style={{
                          padding: "4px 8px",
                          borderRadius: 12,
                          fontSize: 12,
                          cursor: "pointer",
                          background:
                            auditSuggestion === r
                              ? "var(--color-error-bg)"
                              : "var(--bg-card)",
                          border: `1px solid ${auditSuggestion === r ? "#fca5a5" : "var(--border-color)"}`,
                          color:
                            auditSuggestion === r
                              ? "#b91c1c"
                              : "var(--text-secondary)",
                        }}
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* 决策按钮 */}
              <div style={{ display: "flex", gap: "var(--space-2, 8px)" }}>
                <button
                  onClick={() => setAuditDecision("approve")}
                  style={{
                    flex: 1,
                    padding: 10,
                    border: "none",
                    borderRadius: 6,
                    background:
                      auditDecision === "approve" ? "#10b981" : "#d1fae5",
                    color: auditDecision === "approve" ? "#fff" : "#047857",
                    fontSize: 12,
                    fontWeight: 700,
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 6,
                    borderBottom:
                      auditDecision === "approve"
                        ? "none"
                        : "2px solid #10b981",
                  }}
                >
                  <ThumbsUp size={14} /> {t("reportReviewPage.pass")}（
                  {stageConf.label}）
                </button>
                <button
                  onClick={() => setAuditDecision("reject")}
                  style={{
                    flex: 1,
                    padding: 10,
                    border: "none",
                    borderRadius: 6,
                    background:
                      auditDecision === "reject"
                        ? "var(--color-error-600)"
                        : "var(--color-error-bg)",
                    color: auditDecision === "reject" ? "#fff" : "#b91c1c",
                    fontSize: 12,
                    fontWeight: 700,
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 6,
                    borderBottom:
                      auditDecision === "reject"
                        ? "none"
                        : "2px solid var(--color-error-600)",
                  }}
                >
                  <ThumbsDown size={14} /> {t("reportReviewPage.rejectBtn")}
                </button>
              </div>

              <ActionButton
                action="submit"
                icon={<Send size={14} />}
                loading={submitting}
                disabled={
                  !auditDecision ||
                  (auditDecision === "reject" && !auditSuggestion)
                }
                block
                style={{ marginTop: "var(--space-2, 8px)" }}
                onClick={() => onAuditSubmit(auditDecision ?? "approve")}
              >
                {submitting
                  ? t("reportReviewPage.submitting")
                  : t("w9c.reportReview.submitLabel", {
                      stage: stageConf.label,
                      name: currentUser.name,
                    })}
              </ActionButton>
            </>
          )}
        </div>
      )}
    </div>
  );
};

// ============================================================
// 信息单元
// ============================================================
const InfoCell: React.FC<{ label: string; value: string; alert?: boolean }> = ({
  label,
  value,
  alert,
}) => (
  <div>
    <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>{label}</div>
    <div
      style={{
        fontSize: 12,
        color: alert ? "var(--color-error-600)" : "var(--text-primary)",
        fontWeight: 600,
        marginTop: 1,
      }}
    >
      {value}
    </div>
  </div>
);

// ============================================================
// [v3.0.6.11-103 Wave 12] 修改痕迹 diff 高亮 (computeDiff: 红=删除 绿=新增)
// ============================================================
const DiffHighlight: React.FC<{ oldText: string; newText: string }> = ({
  oldText,
  newText,
}) => {
  const chunks = useMemo<DiffChunk[]>(
    () => computeDiff(oldText, newText),
    [oldText, newText],
  );
  return (
    <div
      style={{
        whiteSpace: "pre-wrap",
        fontSize: 12,
        lineHeight: 1.8,
        color: "var(--text-primary)",
      }}
      data-testid="review-diff-highlight"
    >
      {chunks.map((c: DiffChunk, i: number) =>
        c.type === "removed" ? (
          <span
            key={i}
            style={{
              background: "#fef2f2",
              color: "#b91c1c",
              textDecoration: "line-through",
              borderRadius: 2,
              padding: "0 2px",
            }}
          >
            {c.text}
          </span>
        ) : c.type === "added" ? (
          <span
            key={i}
            style={{
              background: "#ecfdf5",
              color: "#047857",
              borderRadius: 2,
              padding: "0 2px",
            }}
          >
            {c.text}
          </span>
        ) : (
          <span key={i}>{c.text}</span>
        ),
      )}
    </div>
  );
};

// [v3.0.6.11-103 Wave 12] 退回快捷原因 (一键填充审核意见)
const QUICK_REJECT_REASONS = [
  t("reportReviewPage.quickReason1"),
  t("reportReviewPage.quickReason2"),
  t("reportReviewPage.quickReason3"),
  t("reportReviewPage.quickReason4"),
  t("reportReviewPage.quickReason5"),
];
