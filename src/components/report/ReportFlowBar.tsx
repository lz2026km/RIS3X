/**
 * G005 RIS v3.0.6.11-103 Wave 12 — ReportFlowBar 报告流程状态条
 * 展示报告状态机 7 态: 待写 → 书写中 → 已提交 → 双签中 → 已审核 → 已发布 → 已归档
 * 当前状态高亮 + 下一步操作按钮 (一键流转, 走 reportApi transition)
 */
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Card, Steps, Space, Tag, Button, Tooltip, message } from "antd";
import {
  ArrowRight,
  FileEdit,
  PencilLine,
  Send,
  FileCheck2,
  ShieldCheck,
  Globe2,
  Archive,
  RotateCcw,
  CheckCircle2,
} from "lucide-react";
import {
  reportApi,
  type ReportIntegrityDto,
  type ReportSignatureDto,
} from "@services/api/reportApi";
import { api } from "@services/api/client";
import { getCurrentUser } from "@utils/auth";
import { toEnState } from "@components/report/statusMeta";
import { REPORT_STATUS_MAP } from "@utils/statusMaps";
import { t } from "@i18n/appI18n";
import CosignApproveModal from "@components/report/v3/R3.REVIEW/CosignApproveModal";
import { describeReportError } from "@components/report/v3/R3.REVIEW/reportErrorText";

export interface ReportFlowBarProps {
  /** 当前报告状态 (原始值: 后端英文 / MSW 中文 / 机器态均可) */
  status?: string | null;
  reportId?: string | null;
  /** 流转成功回调 (调用方同步本地状态) */
  onTransited?: (to: string) => void;
  compact?: boolean;
}

export interface FlowStepMeta {
  key: string;
  labelKey: string;
  icon: React.ComponentType<{ className?: string; size?: number | string }>;
}

export const REPORT_FLOW_STEPS: FlowStepMeta[] = [
  { key: "todo", labelKey: "w12.reportFlow.stepTodo", icon: FileEdit },
  { key: "writing", labelKey: "w12.reportFlow.stepWriting", icon: PencilLine },
  { key: "submitted", labelKey: "w12.reportFlow.stepSubmitted", icon: Send },
  { key: "cosign", labelKey: "w12.reportFlow.stepCosign", icon: FileCheck2 },
  {
    key: "reviewed",
    labelKey: "w12.reportFlow.stepReviewed",
    icon: ShieldCheck,
  },
  { key: "published", labelKey: "w12.reportFlow.stepPublished", icon: Globe2 },
  { key: "archived", labelKey: "w12.reportFlow.stepArchived", icon: Archive },
];

/** 原始状态 → 7 态索引 (0=待写 … 6=已归档) */
export function reportFlowIndex(status?: string | null): number {
  const en = toEnState(status);
  switch (en) {
    case "PENDING_ASSIGNMENT":
    case "ASSIGNED":
    case "DRAFT":
      return 0;
    case "WRITING":
    case "REJECTED":
    case "AMENDING":
    case "SUPPLEMENTING":
    case "RECTIFYING":
    case "REDISTRIBUTING":
      return 1;
    case "SUBMITTED":
      return 2;
    case "INITIAL_REVIEW":
    case "FINAL_REVIEW":
    case "CO_SIGN_REVIEW":
    case "SIGNING":
    case "ESCALATED":
      return 3;
    case "REVIEWED":
    case "SIGNED":
    case "AMENDED":
    case "SUPPLEMENTED":
      return 4;
    case "PUBLISHED":
      return 5;
    case "ARCHIVED":
      return 6;
    case "WITHDRAWN":
      return 1;
    default:
      return 0;
  }
}

export interface FlowActionResult {
  ok: boolean;
  error?: string;
}

interface NextAction {
  labelKey: string;
  kind?: "cosign";
  to?: string;
  run: (id: string) => Promise<FlowActionResult>;
}

function toFlowResult(r: {
  success: boolean;
  error?: { message: string };
}): FlowActionResult {
  return { ok: r.success, error: r.error?.message };
}

/** 根据当前状态推导下一步动作 (一键流转) */
export function nextFlowAction(status?: string | null): NextAction | null {
  const en = toEnState(status);
  switch (en) {
    case "PENDING_ASSIGNMENT":
    case "ASSIGNED":
    case "DRAFT":
      return {
        labelKey: "w12.reportFlow.actStartWriting",
        to: "WRITING",
        run: (id) =>
          reportApi.startWriting(id, "报告流程条: 开始书写").then(toFlowResult),
      };
    case "WRITING":
      return {
        labelKey: "w12.reportFlow.actSubmit",
        to: "SUBMITTED",
        run: (id) => reportApi.submitForReview(id).then(toFlowResult),
      };
    case "REJECTED":
      return {
        labelKey: "w12.reportFlow.actRework",
        to: "WRITING",
        run: (id) =>
          reportApi.rework(id, "报告流程条: 退回重写").then(toFlowResult),
      };
    case "SUBMITTED":
      return {
        labelKey: "w12.reportFlow.actInitialReview",
        to: "INITIAL_REVIEW",
        run: async (id) => {
          const res = await api.post(`/reports/${id}/transition`, {
            to: "INITIAL_REVIEW",
            actorId: getCurrentUser()?.id ?? "unknown",
          });
          return toFlowResult(res);
        },
      };
    case "INITIAL_REVIEW":
      return {
        labelKey: "w12.reportFlow.actInitialReview",
        to: "FINAL_REVIEW",
        run: (id) => reportApi.review(id).then(toFlowResult),
      };
    case "FINAL_REVIEW":
      return {
        labelKey: "w12.reportFlow.actFinalReview",
        to: "REVIEWED",
        run: (id) => reportApi.review(id).then(toFlowResult),
      };
    case "CO_SIGN_REVIEW":
      // [v3.0.6.19-4b] 不再一键 CO_SIGN_REVIEW → REVIEWED: 必须选择双签医师并调用 /cosign 端点
      return {
        labelKey: "w12.reportFlow.actCosign",
        kind: "cosign",
        run: async () => ({ ok: false }),
      };
    case "REVIEWED":
    case "SIGNING":
      return {
        labelKey: "w12.reportFlow.actSign",
        to: "SIGNED",
        run: (id) => reportApi.sign(id).then(toFlowResult),
      };
    case "SIGNED":
      return {
        labelKey: "w12.reportFlow.actPublish",
        to: "PUBLISHED",
        run: (id) => reportApi.publish(id).then(toFlowResult),
      };
    // [v3.0.6.16-9] 出口态补全: 此前修订/补充/升级/整改**只有在进入侧**, 无出口 ->
    // 已发布报告一旦「修订/补充」就永远停在修订中/补充中, 患者拿不到更正后报告。
    case "AMENDING":
      return {
        labelKey: "w12.reportFlow.actFinishAmend",
        to: "AMENDED",
        run: (id) => reportApi.transitionTo(id, "AMENDED").then(toFlowResult),
      };
    case "AMENDED":
      return {
        labelKey: "w12.reportFlow.actSign",
        to: "SIGNED",
        run: (id) => reportApi.transitionTo(id, "SIGNED").then(toFlowResult),
      };
    case "SUPPLEMENTING":
      return {
        labelKey: "w12.reportFlow.actFinishSupplement",
        to: "SUPPLEMENTED",
        run: (id) =>
          reportApi.transitionTo(id, "SUPPLEMENTED").then(toFlowResult),
      };
    // [阶段 4C] 后端真值表 SUPPLEMENTED: [SIGNED, REJECTED, WITHDRAWN] → 补充后必须重新签署再发布
    case "SUPPLEMENTED":
      return {
        labelKey: "w12.reportFlow.actSign",
        to: "SIGNED",
        run: (id) => reportApi.transitionTo(id, "SIGNED").then(toFlowResult),
      };
    case "ESCALATED":
    case "RECTIFYING":
      return {
        labelKey: "w12.reportFlow.actReReview",
        to: "REVIEWED",
        run: (id) => reportApi.transitionTo(id, "REVIEWED").then(toFlowResult),
      };
    case "REDISTRIBUTING":
      return {
        labelKey: "w12.reportFlow.actReassign",
        to: "ASSIGNED",
        run: (id) => reportApi.transitionTo(id, "ASSIGNED").then(toFlowResult),
      };
    case "PUBLISHED":
      return {
        labelKey: "w12.reportFlow.actArchive",
        to: "ARCHIVED",
        run: (id) => reportApi.archiveReport(id).then(toFlowResult),
      };
    default:
      return null;
  }
}

const ReportFlowBar: React.FC<ReportFlowBarProps> = ({
  status,
  reportId,
  onTransited,
  compact,
}) => {
  const [busy, setBusy] = useState(false);
  const [cosignOpen, setCosignOpen] = useState(false);
  const [sigTick, setSigTick] = useState(0);
  const [signature, setSignature] = useState<ReportSignatureDto | null>(null);
  const [integrity, setIntegrity] = useState<ReportIntegrityDto | null>(null);
  const [sigError, setSigError] = useState<string | null>(null);
  const current = reportFlowIndex(status);
  const action = nextFlowAction(status);
  const statusEn = toEnState(status);

  useEffect(() => {
    if (!reportId) return;
    let cancelled = false;
    void (async () => {
      const [sigRes, reportRes] = await Promise.allSettled([
        reportApi.getSignature(reportId),
        reportApi.getById(reportId),
      ]);
      if (cancelled) return;
      if (sigRes.status === "fulfilled" && sigRes.value.success) {
        setSignature(sigRes.value.data?.signature ?? null);
        setSigError(null);
      } else {
        setSignature(null);
        setSigError(
          sigRes.status === "fulfilled"
            ? describeReportError(sigRes.value.error?.message)
            : t("reportIntegrity.sig.loadFailed"),
        );
      }
      setIntegrity(
        reportRes.status === "fulfilled" && reportRes.value.success
          ? (reportRes.value.data ?? null)
          : null,
      );
    })();
    return () => {
      cancelled = true;
    };
  }, [reportId, sigTick]);

  const handleNext = useCallback(async () => {
    if (!action || !reportId || busy) return;
    if (action.kind === "cosign") {
      setCosignOpen(true);
      return;
    }
    setBusy(true);
    try {
      const result = await action.run(reportId);
      const nextIdx = Math.min(current + 1, REPORT_FLOW_STEPS.length - 1);
      const nextStep = REPORT_FLOW_STEPS[nextIdx] ?? REPORT_FLOW_STEPS[0];
      const toLabel = action.to
        ? (REPORT_STATUS_MAP[action.to as keyof typeof REPORT_STATUS_MAP] ??
          action.to)
        : nextStep
          ? t(nextStep.labelKey)
          : statusEn;
      if (result.ok) {
        message.success(
          t("w12.reportFlow.success", { from: statusEn, to: toLabel }),
        );
        setSigTick((n) => n + 1);
        onTransited?.(action.to ?? statusEn);
      } else {
        message.error(
          describeReportError(result.error) || t("w12.reportFlow.fail"),
        );
      }
    } catch (err) {
      message.error(
        describeReportError((err as Error)?.message) ||
          t("w12.reportFlow.fail"),
      );
    } finally {
      setBusy(false);
    }
  }, [action, reportId, busy, onTransited, statusEn, current]);

  const items = useMemo(
    () =>
      REPORT_FLOW_STEPS.map((s, i) => {
        const Icon = s.icon;
        return {
          title: (
            <span className="text-xs" data-testid={`report-flow-step-${s.key}`}>
              {t(s.labelKey)}
            </span>
          ),
          icon: (
            <Icon
              className={i <= current ? "text-blue-600" : "text-slate-400"}
              size={14}
            />
          ),
          description:
            i === current ? (
              <Tag color="blue" className="m-0 text-[10px]">
                当前
              </Tag>
            ) : undefined,
        };
      }),
    [current],
  );

  const reportState = String(integrity?.state ?? statusEn ?? "");
  const resignStates: Record<string, true> = {
    AMENDING: true,
    AMENDED: true,
    SUPPLEMENTING: true,
    SUPPLEMENTED: true,
  };
  const pendingResign =
    resignStates[reportState] === true ||
    (signature != null && signature.status !== "valid");
  const sigLabel = pendingResign
    ? t("reportIntegrity.sig.pendingResign")
    : !signature
      ? t("reportIntegrity.sig.unsigned")
      : signature.status === "valid"
        ? t("reportIntegrity.sig.signed")
        : signature.status === "superseded"
          ? t("reportIntegrity.sig.superseded")
          : signature.status === "revoked"
            ? t("reportIntegrity.sig.revoked")
            : signature.status;
  const sigColor = pendingResign
    ? "orange"
    : !signature
      ? "default"
      : signature.status === "valid"
        ? "green"
        : "red";
  const cosignPending = reportState === "CO_SIGN_REVIEW";
  const coSignerId = integrity?.coSignerId ?? "";
  const coSignedAt = integrity?.coSignedAt ?? "";
  const formatTime = (value?: string | null) =>
    value ? String(value).replace("T", " ").slice(0, 19) : "--";

  return (
    <Card
      size="small"
      className="v3-card no-print"
      data-testid="report-flow-bar"
      title={
        <Space size={6}>
          <CheckCircle2 className="w-4 h-4 text-blue-500" />
          <span className="text-sm font-semibold">
            {t("w12.reportFlow.title")}
          </span>
          <Tag
            color={current >= 5 ? "green" : current >= 2 ? "purple" : "orange"}
            className="m-0 text-[10px]"
          >
            {(REPORT_FLOW_STEPS[current] ?? REPORT_FLOW_STEPS[0])?.labelKey
              ? t(
                  (REPORT_FLOW_STEPS[current] ?? REPORT_FLOW_STEPS[0])!
                    .labelKey,
                )
              : statusEn}
          </Tag>
        </Space>
      }
      extra={
        <Space size={6}>
          {action && reportId ? (
            <Tooltip title={t("w12.reportFlow.nextAction")}>
              <Button
                type="primary"
                size="small"
                icon={<ArrowRight className="w-3 h-3" />}
                loading={busy}
                onClick={() => void handleNext()}
                data-testid="report-flow-next-action"
              >
                {t(action.labelKey)}
              </Button>
            </Tooltip>
          ) : (
            <Tooltip title={t("w12.reportFlow.noNext")}>
              <Tag
                icon={<RotateCcw className="w-3 h-3" />}
                color="default"
                className="m-0"
              >
                {t("w12.reportFlow.noNext")}
              </Tag>
            </Tooltip>
          )}
        </Space>
      }
      styles={{
        body: {
          paddingTop: compact ? 4 : 8,
          paddingBottom: "var(--space-2, 8px)",
        },
      }}
    >
      <Steps
        size="small"
        current={current}
        items={items}
        className="report-flow-steps"
      />
      {reportId && (
        <div
          data-testid="report-signature-status"
          style={{
            marginTop: 6,
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            gap: 8,
            fontSize: 11,
            color: "var(--text-secondary)",
          }}
        >
          <ShieldCheck size={12} />
          <span>{t("reportIntegrity.sig.title")}:</span>
          <Tag color={sigColor} style={{ margin: 0 }}>
            {sigLabel}
          </Tag>
          {signature && (
            <span>
              {t("reportIntegrity.sig.signer")}: {signature.signedById} ·{" "}
              {t("reportIntegrity.sig.signedAt")}:{" "}
              {formatTime(signature.signedAt)}
            </span>
          )}
          <Tag
            color={coSignerId ? "green" : cosignPending ? "orange" : "default"}
            style={{ margin: 0 }}
          >
            {t("reportIntegrity.sig.cosign")}:{" "}
            {coSignerId
              ? t("reportIntegrity.sig.cosignDone")
              : cosignPending
                ? t("reportIntegrity.sig.cosignPending")
                : t("reportIntegrity.sig.cosignNone")}
          </Tag>
          {coSignerId && (
            <span>
              {t("reportIntegrity.sig.cosigner")}: {coSignerId}
              {coSignedAt
                ? ` · ${t("reportIntegrity.sig.cosignedAt")}: ${formatTime(coSignedAt)}`
                : ""}
            </span>
          )}
          {sigError && (
            <span style={{ color: "var(--color-error-600)" }}>{sigError}</span>
          )}
        </div>
      )}
      <CosignApproveModal
        open={cosignOpen}
        reportId={reportId ?? null}
        onCancel={() => setCosignOpen(false)}
        onDone={(approved) => {
          setSigTick((n) => n + 1);
          onTransited?.(approved ? "REVIEWED" : "REJECTED");
        }}
      />
    </Card>
  );
};

export default ReportFlowBar;
