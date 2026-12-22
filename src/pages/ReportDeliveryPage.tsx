// ============================================================
// G005 放射科RIS系统 v3.0.5.1 - 报告推送中心(强化)
// v1.0.6 基础 + R3.DIST 50 升级点
// ============================================================

import React, { useState, useMemo, useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  Tabs,
  Badge,
  message,
  Popconfirm,
  Modal,
  Tag,
  Typography,
  Button,
  Alert,
  Spin,
} from "antd";
import type { ColumnsType } from "antd/es/table";
import { Layers, FileText, Receipt, Smartphone } from "lucide-react";
import {
  Send,
  MessageSquare,
  Mail,
  Database,
  Printer,
  Cloud,
  Film,
  CheckCircle2,
  RefreshCw,
  Loader2,
  Bell,
  Eye,
  Filter,
  Undo2,
  RotateCcw,
  Play,
  type LucideIcon,
} from "lucide-react";
import MultiChannelSender from "@components/report/v3/R3.DIST/MultiChannelSender";
import DeliveryReceiptComponent from "@components/report/v3/R3.DIST/DeliveryReceipt";
import PatientReportPortal from "@components/report/v3/R3.DIST/PatientReportPortal";
import {
  DELIVERY_RECORDS,
  type DeliveryRecord,
  type DeliveryChannel,
} from "../data/deliveryExportSignatureMock";
import { reportApi } from "../services/api/reportApi";
import type {
  ReportRecallAckDto,
  ReportRecallLedgerDto,
} from "../services/api/reportApi";
import {
  distApi,
  type DistTaskDto,
  type DistReceiptDto,
} from "../services/api/distApi";
import type { ReportDto } from "../types/dto";
import { LoadingBanner } from "../components/feedback";
import { DataTable } from "../components/common/DataTable";
import { StatusTag } from "../components/common/StatusTag";
import { StatCard } from "../components/common";
import { t } from "../i18n/appI18n";
// [v3.0.6.16-0] 原生 select 改用设计系统 AppSelectField
import { AppSelectField } from "../components/common/AppSelectField";

const { Title } = Typography;

// [G005 W2-B] 推送记录以真实 /dist/tasks 为准; 渠道仅在任务缺省时按模板推断
const DELIVERY_CHANNEL_ALIAS: Record<string, DeliveryChannel> = {
  wechat: "wechat",
  weixin: "wechat",
  sms: "sms",
  email: "email",
  mail: "email",
  inapp: "inApp",
  in_app: "inApp",
  app: "inApp",
  system: "inApp",
  dicom: "dicom",
  paper: "paper",
  print: "paper",
  cloud: "cloud",
  film: "film",
};

function normalizeDeliveryChannel(raw?: string | null): DeliveryChannel {
  const key = String(raw ?? "")
    .trim()
    .toLowerCase();
  return DELIVERY_CHANNEL_ALIAS[key] ?? "inApp";
}

function distStatusToDelivery(
  status?: string | null,
): DeliveryRecord["status"] {
  const key = String(status ?? "").toLowerCase();
  if (key === "sent" || key === "delivered") return "delivered";
  if (key === "read") return "read";
  if (key === "failed") return "failed";
  return "pending";
}

// [v3.0.6.16-4b] 推送行携带后端患者 ID, 供 V3 子面板使用真实参数
type DeliveryRowRecord = DeliveryRecord & { patientId?: string };

function distTaskToDeliveryRecord(
  task: DistTaskDto,
  nameByReport: Map<string, string>,
): DeliveryRowRecord {
  const sentAt = task.sentAt ?? task.createdAt ?? "";
  return {
    id: task.id,
    reportId: task.reportId,
    patientName:
      nameByReport.get(task.reportId) ||
      task.recipient ||
      task.target ||
      t("reportDelivery.patient"),
    channel: normalizeDeliveryChannel(task.channel),
    deliveredAt: sentAt ? String(sentAt).replace("T", " ").slice(0, 19) : "",
    status: distStatusToDelivery(task.status),
    failureReason: task.error ?? undefined,
    retryCount: task.retryCount ?? 0,
    downloadCount: 0,
    notifyDoctor: "--",
    template: "standard",
  };
}

function distTasksOf(payload: unknown): DistTaskDto[] {
  if (Array.isArray(payload)) return payload as DistTaskDto[];
  if (payload && typeof payload === "object") {
    const data = (payload as { data?: unknown }).data;
    if (Array.isArray(data)) return data as DistTaskDto[];
  }
  return [];
}

// ============================================================
// 渠道配置
// ============================================================
const CHANNEL_CONFIG: Record<
  DeliveryChannel,
  {
    label: string;
    icon: LucideIcon;
    color: string;
    bg: string;
    description: string;
  }
> = {
  wechat: {
    label: t("reportDelivery.channelWechat"),
    icon: MessageSquare,
    color: "#07c160",
    bg: "#22c55e22",
    description: t("reportDelivery.channelWechatDesc"),
  },
  sms: {
    label: t("reportDelivery.channelSms"),
    icon: Smartphone,
    color: "var(--color-primary-500)",
    bg: "#3b82f622",
    description: t("reportDelivery.channelSmsDesc"),
  },
  email: {
    label: t("reportDelivery.channelEmail"),
    icon: Mail,
    color: "#ea580c",
    bg: "#f9731622",
    description: t("reportDelivery.channelEmailDesc"),
  },
  inApp: {
    label: t("reportDelivery.channelInApp"),
    icon: Bell,
    color: "#7c3aed",
    bg: "#8b5cf622",
    description: t("reportDelivery.channelInAppDesc"),
  },
  dicom: {
    label: "DICOM",
    icon: Database,
    color: "var(--color-info-600)",
    bg: "#06b6d422",
    description: t("reportDelivery.channelDicomDesc"),
  },
  paper: {
    label: t("reportDelivery.channelPaper"),
    icon: Printer,
    color: "var(--text-secondary)",
    bg: "var(--bg-deep)",
    description: t("reportDelivery.channelPaperDesc"),
  },
  cloud: {
    label: t("reportDelivery.channelCloud"),
    icon: Cloud,
    color: "#0ea5e9",
    bg: "#3b82f622",
    description: t("reportDelivery.channelCloudDesc"),
  },
  film: {
    label: t("reportDelivery.channelFilm"),
    icon: Film,
    color: "#059669",
    bg: "#22c55e22",
    description: t("reportDelivery.channelFilmDesc"),
  },
};

const STATUS_CONFIG = {
  pending: {
    label: t("reportDelivery.statusPending"),
    color: "var(--color-warning-500)",
    bg: "#f59e0b22",
  },
  delivered: {
    label: t("reportDelivery.statusDelivered"),
    color: "var(--color-primary-500)",
    bg: "#3b82f622",
  },
  read: {
    label: t("reportDelivery.statusRead"),
    color: "#10b981",
    bg: "#22c55e22",
  },
  failed: {
    label: t("reportDelivery.statusFailed"),
    color: "var(--color-error-500)",
    bg: "#ef444422",
  },
  // [G005 Wave6A] 撤回态: 本地记录 (后端无 delivery 撤回端点)
  recalled: {
    label: t("reportDelivery.statusRecalled"),
    color: "#7c3aed",
    bg: "#8b5cf622",
  },
};

const TEMPLATE_LABEL: Record<string, string> = {
  standard: t("reportDelivery.templateStandard"),
  simplified: t("reportDelivery.templateSimplified"),
  patient: t("reportDelivery.templatePatient"),
};

// [G005 Wave6A] 撤回记录 (本地状态流转)
// [G005 W8-Report] 召回记录 (真实后端 + 本地回退)
interface RecallEntry {
  at: string;
  reason: string;
  source?: "api" | "local";
  hl7ControlId?: string;
  acknowledged?: boolean;
  ackBy?: string;
  ackAt?: string;
  // [v3.0.6.16-4b] 真实回执来源/备注 (GET /reports/:id/recall-ack)
  ackNote?: string;
  ackSource?: "HIS" | "CLINICIAN";
}

// ============================================================
// 主组件
// ============================================================
export default function ReportDeliveryPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams(); // [W2-3] 支持 /report-delivery?reportId= 直达
  const fromReportId = searchParams.get("reportId") ?? "";
  const [records, setRecords] = useState<DeliveryRowRecord[]>([]);
  // [v3.0.6.19-4b] 数据源: api=后端 /dist/tasks; seed=接口失败时的演示回退 (页面显式标注)
  const [recordsSource, setRecordsSource] = useState<"api" | "seed">("api");
  const [recordsLoading, setRecordsLoading] = useState(true);
  const [recordsTick, setRecordsTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      setRecordsLoading(true);
      try {
        const [tasksRes, reportsRes] = await Promise.all([
          distApi.listTasks(),
          reportApi.list({ page: 1, pageSize: 200, take: "200", skip: "0" }),
        ]);
        if (cancelled) return;
        const nameByReport = new Map<string, string>();
        if (reportsRes.success && reportsRes.data) {
          const list: ReportDto[] = reportsRes.data.items ?? [];
          for (const r of list) {
            nameByReport.set(r.id, r.patientName);
            if (r.reportId) nameByReport.set(r.reportId, r.patientName);
          }
        }
        const tasks = tasksRes.success ? distTasksOf(tasksRes.data) : [];
        if (!tasksRes.success) {
          setRecords(DELIVERY_RECORDS as DeliveryRowRecord[]);
          setRecordsSource("seed");
        } else {
          setRecords(
            tasks.map((task) => distTaskToDeliveryRecord(task, nameByReport)),
          );
          setRecordsSource("api");
        }
      } catch {
        if (!cancelled) {
          setRecords(DELIVERY_RECORDS as DeliveryRowRecord[]);
          setRecordsSource("seed");
        }
      } finally {
        if (!cancelled) setRecordsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [recordsTick]);

  useEffect(() => {
    let cancelled = false;
    setRecallLedgerLoading(true);
    void (async () => {
      try {
        const res = await reportApi.listRecalls();
        if (!cancelled && res.success && res.data) {
          setRecallLedger(res.data.items ?? []);
        }
      } catch {
        if (!cancelled) setRecallLedger([]);
      } finally {
        if (!cancelled) setRecallLedgerLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const refreshRecallLedger = async () => {
    try {
      const res = await reportApi.listRecalls();
      if (res.success && res.data) setRecallLedger(res.data.items ?? []);
    } catch {
      /* 台账刷新失败保留当前列表 */
    }
  };
  const [filterChannel, setFilterChannel] = useState<string>("all");
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [selectedRecords, setSelectedRecords] = useState<Set<string>>(
    new Set(),
  );
  const [sending, setSending] = useState(false);
  const [sendProgress, setSendProgress] = useState(0);
  const [view, setView] = useState<"classic" | "v3">("v3");

  // [G005 Wave6A] 撤回/重发: 本地状态流转 (后端无 delivery 撤回端点 → 标注"状态本地记录")
  const [recalls, setRecalls] = useState<Record<string, RecallEntry>>({});
  const [recallLedger, setRecallLedger] = useState<ReportRecallLedgerDto[]>([]);
  const [recallLedgerLoading, setRecallLedgerLoading] = useState(false);
  // [v3.0.6.16-4b] GET /reports/:id/recall-ack 的真实回执 (来源/备注/时间)
  const [recallAckMap, setRecallAckMap] = useState<
    Record<string, ReportRecallAckDto>
  >({});
  const [ackLoadError, setAckLoadError] = useState<string | null>(null);
  const [recallTarget, setRecallTarget] = useState<DeliveryRecord | null>(null);
  const [recallReason, setRecallReason] = useState("");
  const [resendingId, setResendingId] = useState<string | null>(null);
  // [G005 Wave2A P1] 推送记录详情 (全字段展示)
  const [detailTarget, setDetailTarget] = useState<DeliveryRowRecord | null>(
    null,
  );
  // [v3.0.6.16-7] 分发队列手动处理 + 单任务真实回执
  const [processingQueue, setProcessingQueue] = useState(false);
  const [receiptTarget, setReceiptTarget] = useState<DeliveryRowRecord | null>(
    null,
  );
  const [receipt, setReceipt] = useState<DistReceiptDto | null>(null);
  const [receiptLoading, setReceiptLoading] = useState(false);
  const [receiptError, setReceiptError] = useState<string | null>(null);

  // [v3.0.6.16-4b] V3 子面板跟随选中行 (详情行优先, 其次勾选行, 最后首行),
  //   不再写死 rpt-038 / p-038
  const v3Target = useMemo<DeliveryRowRecord | null>(
    () =>
      detailTarget ??
      records.find((r) => selectedRecords.has(r.id)) ??
      records[0] ??
      null,
    [detailTarget, records, selectedRecords],
  );

  // 过滤
  const filteredRecords = useMemo(() => {
    return records.filter((r) => {
      if (filterChannel !== "all" && r.channel !== filterChannel) return false;
      if (filterStatus !== "all") {
        const eff = recalls[r.id] ? "recalled" : r.status;
        if (filterStatus !== eff) return false;
      }
      return true;
    });
  }, [records, filterChannel, filterStatus, recalls]);

  // [G005 W8-Report] 撤回/召回: 调后端 POST /reports/:id/recall (HL7 ORU C + 通知 + 回执),
  //   失败则回退本地状态记录
  const confirmRecall = async () => {
    if (!recallTarget) return;
    const reason = recallReason.trim() || t("reportDelivery.noReason");
    try {
      const res = await reportApi.recall(
        recallTarget.reportId || recallTarget.id,
        reason,
      );
      if (!res.success || !res.data) {
        message.error(res.error?.message ?? t("w8Report.recall.failed"));
        return;
      }
      const d = res.data;
      const entry: RecallEntry = {
        at: (d.recalledAt ?? new Date().toISOString())
          .replace("T", " ")
          .slice(0, 19),
        reason: d.reason ?? reason,
        source: "api",
        hl7ControlId: d.hl7?.controlId,
        acknowledged: Boolean(d.acknowledgement),
        ackBy: d.acknowledgement?.ackBy,
        ackAt: d.acknowledgement?.ackAt,
        ackNote: d.acknowledgement?.note,
        ackSource: d.acknowledgement?.source,
      };
      message.success(
        t("w8Report.recall.success", { name: recallTarget.patientName }),
      );
      setRecalls((prev) => ({ ...prev, [recallTarget.id]: entry }));
      setRecallTarget(null);
      setRecallReason("");
      void refreshRecallLedger();
    } catch (err) {
      message.error((err as Error)?.message ?? t("w8Report.recall.failed"));
    }
  };

  // [G005 W8-Report] 临床回执确认
  const handleAckRecallLedger = async (row: ReportRecallLedgerDto) => {
    try {
      const res = await reportApi.acknowledgeRecall(
        row.reportId,
        "临床-值班",
        t("w8Report.recall.ackNote"),
      );
      if (!res.success) {
        message.error(res.error?.message ?? t("w8Report.recall.ackFallback"));
        return;
      }
      message.success(t("w8Report.recall.ackSuccess"));
      void refreshRecallLedger();
    } catch (err) {
      message.error(
        (err as Error)?.message ?? t("w8Report.recall.ackFallback"),
      );
    }
  };

  // [Wave6A] 重发: 后端 /dist/tasks 重试或重新入队; 失败如实提示, 不本地假装成功
  const handleResend = async (r: DeliveryRecord) => {
    setResendingId(r.id);
    try {
      const res =
        recordsSource === "api"
          ? await distApi.retryTask(r.id)
          : await distApi.createTask({
              reportId: r.reportId,
              channel: r.channel,
              target: r.patientName,
            });
      if (!res.success) {
        message.error(
          res.error?.message ?? t("reportIntegrity.delivery.resendFailed"),
        );
        return;
      }
      message.success(t("reportIntegrity.delivery.resendSuccess"));
      setRecordsTick((n) => n + 1);
    } catch (err) {
      message.error(
        (err as Error)?.message ?? t("reportIntegrity.delivery.resendFailed"),
      );
    } finally {
      setResendingId(null);
    }
  };

  // [v3.0.6.16-7] 立即处理分发队列 (POST /dist/process)
  const handleProcessQueue = async () => {
    setProcessingQueue(true);
    try {
      const res = await distApi.processTasks({ limit: 20 });
      const result = (res.data as { data?: unknown })?.data ?? res.data;
      if (res.success && result) {
        const r = result as {
          processed: number;
          sent: number;
          failed: number;
          skipped: number;
        };
        message.success(
          t("om2.dist.processed", {
            processed: r.processed,
            sent: r.sent,
            failed: r.failed,
            skipped: r.skipped,
          }),
        );
        setRecordsTick((n) => n + 1);
      } else {
        message.error(res.error?.message ?? t("om2.dist.processFailed"));
      }
    } catch (err) {
      message.error((err as Error)?.message ?? t("om2.dist.processFailed"));
    } finally {
      setProcessingQueue(false);
    }
  };

  // [v3.0.6.16-7] 单任务真实回执 (GET /dist/tasks/:id/receipt)
  const openReceipt = async (r: DeliveryRowRecord) => {
    setReceiptTarget(r);
    setReceipt(null);
    setReceiptError(null);
    setReceiptLoading(true);
    try {
      const res = await distApi.getReceipt(r.id);
      const dto = (res.data as { data?: unknown })?.data ?? res.data;
      if (res.success && dto) setReceipt(dto as DistReceiptDto);
      else setReceiptError(res.error?.message ?? t("om2.dist.receiptFailed"));
    } catch (err) {
      setReceiptError((err as Error)?.message ?? t("om2.dist.receiptFailed"));
    } finally {
      setReceiptLoading(false);
    }
  };

  // 渠道统计
  const channelStats = useMemo(() => {
    const total: Record<string, number> = {};
    for (const r of records) {
      total[r.channel] = (total[r.channel] || 0) + 1;
    }
    return total;
  }, [records]);

  // [v3.0.6.19-4b] KPI 由真实分发记录聚合 (不再使用 DELIVERY_KPI 常量)
  const deliveryKpi = useMemo(() => {
    const total = records.length;
    const delivered = records.filter(
      (r) => r.status === "delivered" || r.status === "read",
    ).length;
    const read = records.filter((r) => r.status === "read").length;
    const downloaded = records.filter((r) => r.downloadCount > 0).length;
    const pct = (n: number) =>
      total > 0 ? Math.round((n / total) * 1000) / 10 : 0;
    return {
      total,
      successRate: pct(delivered),
      readRate: pct(read),
      downloadRate: pct(downloaded),
    };
  }, [records]);

  const recallLedgerRows = useMemo(() => {
    const nameByReport = new Map(
      records.map((r) => [r.reportId || r.id, r.patientName]),
    );
    return recallLedger.map((row) => {
      const ack = recallAckMap[row.reportId]?.acknowledgement ?? null;
      return {
        ...row,
        patientName:
          row.patientName && row.patientName !== "--"
            ? row.patientName
            : (nameByReport.get(row.reportId) ?? "--"),
        recalledByName: row.recalledByName || row.recalledById || "--",
        recalledAtText: row.recalledAt
          ? row.recalledAt.replace("T", " ").slice(0, 19)
          : "--",
        // [v3.0.6.16-4b] 真实回执来源/备注/时间 (替换 recalledByName/recalledAt 假回执)
        ackSourceText: ack?.source ?? "--",
        ackNoteText: ack?.note || "--",
        ackAtText: ack?.ackAt ? ack.ackAt.replace("T", " ").slice(0, 19) : "--",
        ackByText: ack?.ackBy ?? "--",
      };
    });
  }, [recallLedger, records, recallAckMap]);

  // [v3.0.6.16-4b] 真实回执: 逐报告 GET /reports/:id/recall-ack, 移除
  //   `acknowledged ? row.recalledByName : undefined` / `ackAt: row.recalledAt` 假字段
  useEffect(() => {
    if (recallLedger.length === 0) return;
    let cancelled = false;
    const ledgerByReport = new Map(
      recallLedger.map((row) => [row.reportId, row]),
    );
    void (async () => {
      const ackMap: Record<string, ReportRecallAckDto> = {};
      const errors: string[] = [];
      await Promise.all(
        [...ledgerByReport.keys()].map(async (reportId) => {
          try {
            const res = await reportApi.getRecallAck(reportId);
            if (res.success && res.data) ackMap[reportId] = res.data;
            else errors.push(res.error?.message ?? String(reportId));
          } catch (err) {
            errors.push((err as Error)?.message ?? String(reportId));
          }
        }),
      );
      if (cancelled) return;
      setRecallAckMap(ackMap);
      setAckLoadError(
        errors.length > 0
          ? `${t("stage4b.delivery.ackLoadFailed")}: ${errors.join("；")}`
          : null,
      );
      setRecalls((prev) => {
        let changed = false;
        const next = { ...prev };
        for (const record of records) {
          const reportId = record.reportId || record.id;
          const row = ledgerByReport.get(reportId);
          if (!row) continue;
          const ack = ackMap[reportId];
          const acknowledgement = ack?.acknowledgement ?? null;
          const existing = next[record.id];
          if (
            existing &&
            existing.acknowledged === row.acknowledged &&
            existing.reason === row.reason &&
            existing.ackBy === (acknowledgement?.ackBy ?? undefined) &&
            existing.ackAt === (acknowledgement?.ackAt ?? undefined)
          ) {
            continue;
          }
          next[record.id] = {
            at: row.recalledAt
              ? row.recalledAt.replace("T", " ").slice(0, 19)
              : "--",
            reason: row.reason,
            source: "api",
            acknowledged: row.acknowledged,
            ackBy: acknowledgement?.ackBy ?? undefined,
            ackAt: acknowledgement?.ackAt ?? undefined,
            ackNote: acknowledgement?.note ?? undefined,
            ackSource: acknowledgement?.source ?? undefined,
          };
          changed = true;
        }
        return changed ? next : prev;
      });
    })();
    return () => {
      cancelled = true;
    };
  }, [recallLedger, records]);

  // 批量推送
  const handleBatchSend = async () => {
    if (selectedRecords.size === 0) {
      message.warning(t("reportDelivery.selectReportFirst"));
      return;
    }
    setSending(true);
    setSendProgress(0);
    const ids = Array.from(selectedRecords);
    let ok = 0;
    let fail = 0;
    for (let i = 0; i < ids.length; i += 1) {
      const rec = records.find((r) => r.id === ids[i]);
      try {
        if (!rec) throw new Error("record not found");
        const res = await distApi.createTask({
          reportId: rec.reportId,
          channel:
            filterChannel === "all" ? rec.channel : (filterChannel as string),
        });
        if (res.success) ok += 1;
        else fail += 1;
      } catch {
        fail += 1;
      }
      setSendProgress(Math.round(((i + 1) / ids.length) * 100));
    }
    setSending(false);
    const summary = t("reportIntegrity.delivery.batchResult", { ok, fail });
    if (ok > 0) message.success(summary);
    else message.error(t("reportIntegrity.delivery.batchFailed"));
    setSelectedRecords(new Set());
    setRecordsTick((n) => n + 1);
  };

  const deliveryColumns: ColumnsType<DeliveryRecord> = [
    {
      title: t("reportDelivery.fPatientName"),
      dataIndex: "patientName",
      key: "patientName",
      render: (_: unknown, r) => {
        const cConf = CHANNEL_CONFIG[r.channel];
        const recall = recalls[r.id];
        return (
          <div style={{ minWidth: 220 }}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 6,
                marginBottom: 2,
              }}
            >
              <span
                style={{
                  fontSize: 12,
                  fontWeight: 600,
                  color: "var(--text-primary)",
                }}
              >
                {r.patientName}
              </span>
              <span
                style={{
                  fontSize: 12,
                  padding: "1px 4px",
                  borderRadius: 2,
                  background: cConf.bg,
                  color: cConf.color,
                  fontWeight: 600,
                }}
              >
                {cConf.label}
              </span>
            </div>
            <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>
              {r.patientPhone || r.patientEmail || r.patientWechat} ·{" "}
              {t("reportDelivery.templateLabel")}
              {TEMPLATE_LABEL[r.template] ?? r.template}
            </div>
            {r.failureReason && !recall && (
              <div
                style={{
                  fontSize: 12,
                  color: "var(--color-error-600)",
                  marginTop: 2,
                }}
              >
                {r.failureReason} · {t("reportDelivery.retry")} {r.retryCount}{" "}
                {t("reportDelivery.times")}
              </div>
            )}
            {recall && (
              <div style={{ fontSize: 12, color: "#7c3aed", marginTop: 2 }}>
                {t("reportDelivery.recalledLabel")}: {recall.reason} ·{" "}
                {recall.at} ·{" "}
                <span style={{ color: "var(--text-secondary)" }}>
                  {t("reportDelivery.localState")}
                </span>
              </div>
            )}
          </div>
        );
      },
    },
    {
      title: t("reportDelivery.fStatus"),
      dataIndex: "status",
      key: "status",
      width: 100,
      render: (_: unknown, r) => {
        const recall = recalls[r.id];
        const effStatus: DeliveryRecord["status"] | "recalled" = recall
          ? "recalled"
          : r.status;
        const sConf = STATUS_CONFIG[effStatus];
        return (
          <span
            style={{
              fontSize: 12,
              padding: "1px 4px",
              borderRadius: 2,
              background: sConf.bg,
              color: sConf.color,
              fontWeight: 700,
            }}
          >
            {sConf.label}
          </span>
        );
      },
    },
    {
      title: t("reportDelivery.fPushTime"),
      dataIndex: "deliveredAt",
      key: "deliveredAt",
      width: 180,
      render: (v: string, r) => (
        <div
          style={{
            fontSize: 12,
            color: "var(--text-secondary)",
            textAlign: "right",
          }}
        >
          <div>{v}</div>
          {r.openedAt && (
            <div style={{ color: "#10b981" }}>
              {t("reportDelivery.readAt")}
              {r.openedAt.slice(11)}
            </div>
          )}
          <div>
            {t("reportDelivery.downloads")} {r.downloadCount}{" "}
            {t("reportDelivery.times")}
          </div>
        </div>
      ),
    },
    {
      title: t("reportDelivery.fRetryCount"),
      dataIndex: "retryCount",
      key: "retryCount",
      width: 90,
      align: "center",
    },
    {
      title: t("w3tables.col.actions"),
      key: "actions",
      width: 240,
      render: (_: unknown, r) => {
        const recall = recalls[r.id];
        return (
          <div
            style={{
              display: "flex",
              gap: "var(--space-1, 4px)",
              flexWrap: "wrap",
            }}
          >
            {r.status === "failed" && !recall && (
              <button
                onClick={async () => {
                  try {
                    const res = await distApi.retryTask(r.id);
                    if (res.success) {
                      message.success(
                        t("coreWorkflowC.reportDelivery.requeued", {
                          id: r.id,
                        }),
                      );
                    } else {
                      message.warning(
                        t("coreWorkflowC.reportDelivery.retrySent", {
                          id: r.id,
                        }),
                      );
                    }
                  } catch (e: unknown) {
                    message.warning(
                      t("coreWorkflowC.reportDelivery.retrySentWithError", {
                        id: r.id,
                        error:
                          (e as { message?: string } | null)?.message ||
                          String(e),
                      }),
                    );
                  }
                }}
                style={{
                  padding: "4px 8px",
                  border: "1px solid var(--color-warning-500)",
                  borderRadius: 4,
                  background: "var(--bg-card)",
                  color: "var(--color-warning-500)",
                  fontSize: 12,
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  gap: 3,
                }}
              >
                <RefreshCw size={10} /> {t("reportDelivery.retry")}
              </button>
            )}
            {recall ? (
              <button
                onClick={() => void handleResend(r)}
                disabled={resendingId === r.id}
                style={{
                  padding: "4px 8px",
                  border: "1px solid #7c3aed",
                  borderRadius: 4,
                  background: "var(--bg-card)",
                  color: "#7c3aed",
                  fontSize: 12,
                  cursor: resendingId === r.id ? "not-allowed" : "pointer",
                  display: "flex",
                  alignItems: "center",
                  gap: 3,
                }}
              >
                <RotateCcw size={10} />{" "}
                {resendingId === r.id
                  ? t("reportDelivery.resending")
                  : t("reportDelivery.resend")}
              </button>
            ) : (
              <Popconfirm
                title={t("reportDelivery.confirmRecallTitle")}
                description={t("reportDelivery.confirmRecallDesc")}
                okText={t("reportDelivery.recall")}
                cancelText={t("reportDelivery.cancel")}
                onConfirm={() => {
                  setRecallTarget(r);
                  setRecallReason("");
                }}
              >
                <button
                  style={{
                    padding: "4px 8px",
                    border: "1px solid var(--color-error-600)",
                    borderRadius: 4,
                    background: "var(--bg-card)",
                    color: "var(--color-error-600)",
                    fontSize: 12,
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    gap: 3,
                  }}
                >
                  <Undo2 size={10} /> {t("reportDelivery.recall")}
                </button>
              </Popconfirm>
            )}
            <button
              onClick={() => setDetailTarget(r)}
              style={{
                padding: "4px 8px",
                border: "1px solid var(--border-color)",
                borderRadius: 4,
                background: "var(--bg-card)",
                color: "var(--text-secondary)",
                fontSize: 12,
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                gap: 3,
              }}
            >
              <Eye size={10} /> {t("reportDelivery.detail")}
            </button>
            <Button
              size="small"
              icon={<Receipt size={12} />}
              onClick={() => void openReceipt(r)}
            >
              {t("om2.dist.receipt")}
            </Button>
          </div>
        );
      },
    },
  ];

  return (
    <div
      style={{
        padding: "var(--space-5, 20px)",
        maxWidth: 1600,
        margin: "0 auto",
      }}
    >
      {recordsLoading && <LoadingBanner message={t("w9.states.loading")} />}
      {fromReportId && (
        <div
          style={{
            marginBottom: "var(--space-3, 12px)",
            padding: "10px 14px",
            background: "var(--color-success-bg)",
            border: "1px solid #bbf7d0",
            borderRadius: 8,
            fontSize: 12,
            color: "#166534",
            display: "flex",
            alignItems: "center",
            gap: "var(--space-2, 8px)",
          }}
        >
          <Send size={14} />
          <span>
            {t("reportDelivery.fromReportList")} <strong>{fromReportId}</strong>{" "}
            — {t("reportDelivery.fromReportHint")}
            <button
              onClick={() => navigate("/reports")}
              style={{
                marginLeft: 10,
                padding: "2px 8px",
                border: "1px solid #bbf7d0",
                borderRadius: 4,
                background: "var(--bg-card)",
                color: "#047857",
                fontSize: 12,
                cursor: "pointer",
              }}
            >
              {t("reportDelivery.backToReportList")}
            </button>
          </span>
        </div>
      )}
      {/* 顶部 v3 升级标识 */}
      <div
        style={{
          marginBottom: "var(--space-3, 12px)",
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
            <Send size={20} color="#07c160" /> {t("reportDelivery.title")}
            <StatusTag status="success" style={{ fontWeight: 700 }}>
              R6
            </StatusTag>
            <StatusTag status="info" style={{ fontWeight: 700 }}>
              R3.DIST v3.0.5.1
            </StatusTag>
            {recordsSource === "api" ? (
              <span
                style={{
                  fontSize: 12,
                  padding: "2px 8px",
                  background: "var(--color-info-bg)",
                  color: "var(--color-primary-700)",
                  borderRadius: 10,
                  fontWeight: 700,
                  border: "1px solid #bfdbfe",
                }}
              >
                {recordsLoading
                  ? t("reportDelivery.loading")
                  : `${t("reportIntegrity.delivery.sourceApi")} · ${records.length} ${t("reportDelivery.items")}`}
              </span>
            ) : (
              <span
                style={{
                  fontSize: 12,
                  padding: "2px 8px",
                  background: "var(--color-warning-bg)",
                  color: "var(--color-warning-600)",
                  borderRadius: 10,
                  fontWeight: 700,
                  border: "1px solid #fde68a",
                }}
              >
                {recordsLoading
                  ? t("reportDelivery.loading")
                  : t("reportIntegrity.delivery.sourceSeed")}
              </span>
            )}
          </Title>
          <p
            style={{
              fontSize: 12,
              color: "var(--text-secondary)",
              margin: "4px 0 0",
            }}
          >
            {t("reportDelivery.subtitle")}
          </p>
        </div>
        <Tabs
          activeKey={view}
          onChange={(k) => setView(k as "classic" | "v3")}
          tabBarExtraContent={
            <Badge
              count={records.length}
              title={`${t("reportDelivery.recordsCount")} ${records.length}`}
              style={{ backgroundColor: "#10b981" }}
            />
          }
          items={[
            {
              key: "v3",
              label: (
                <span>
                  <Layers className="w-3 h-3 inline mr-1" />
                  {t("reportDelivery.tabV3")}
                </span>
              ),
            },
            {
              key: "classic",
              label: (
                <span>
                  <FileText className="w-3 h-3 inline mr-1" />
                  {t("reportDelivery.tabClassic")}
                </span>
              ),
            },
          ]}
        />
      </div>

      {/* [G005 W8-Report] 召回台账 (report_recalls 表, GET /reports/recalls) */}
      {(recallLedger.length > 0 || recallLedgerLoading) && (
        <div
          style={{
            marginBottom: "var(--space-4, 16px)",
            border: "1px solid var(--border-color)",
            borderRadius: 8,
            background: "var(--bg-card)",
            padding: "var(--space-3, 12px)",
          }}
        >
          <div
            style={{
              fontSize: 12,
              fontWeight: 700,
              color: "var(--color-error-600)",
              marginBottom: "var(--space-2, 8px)",
              display: "flex",
              alignItems: "center",
              gap: 6,
            }}
          >
            <Undo2 size={13} /> {t("w8Report.recall.listTitle")} (
            {recallLedgerRows.length})
          </div>
          {ackLoadError && (
            <Alert type="error" showIcon message={ackLoadError} />
          )}
          <DataTable
            rowKey="id"
            loading={recallLedgerLoading}
            dataSource={recallLedgerRows}
            pagination={false}
            columns={[
              {
                title: t("w8Report.recall.col.reportId"),
                dataIndex: "reportId",
                key: "reportId",
                width: 160,
              },
              {
                title: t("w8Report.recall.col.patient"),
                dataIndex: "patientName",
                key: "patientName",
                width: 120,
              },
              {
                title: t("w8Report.recall.col.reason"),
                dataIndex: "reason",
                key: "reason",
                ellipsis: true,
              },
              {
                title: t("w8Report.recall.col.actor"),
                dataIndex: "recalledByName",
                key: "recalledByName",
                width: 120,
              },
              {
                title: t("w8Report.recall.col.time"),
                dataIndex: "recalledAtText",
                key: "recalledAtText",
                width: 170,
              },
              {
                // [v3.0.6.16-4b] 来自 GET /reports/:id/recall-ack
                title: t("stage4b.delivery.ackInfo"),
                key: "ackInfo",
                width: 240,
                render: (_: unknown, row) => (
                  <div style={{ fontSize: 12 }}>
                    <div>
                      {t("stage4b.delivery.ackSource")}: {row.ackSourceText} ·{" "}
                      {row.ackByText}
                    </div>
                    <div>
                      {t("stage4b.delivery.ackAt")}: {row.ackAtText}
                    </div>
                    <div title={row.ackNoteText}>
                      {t("stage4b.delivery.ackNote")}: {row.ackNoteText}
                    </div>
                  </div>
                ),
              },
              {
                title: t("w8Report.recall.col.status"),
                key: "status",
                width: 150,
                render: (_: unknown, row) => {
                  const acked =
                    row.acknowledged || row.notifyStatus === "acked";
                  const failed = row.notifyStatus === "failed";
                  const pending = row.notifyStatus === "pending";
                  return (
                    <span
                      style={{
                        display: "inline-flex",
                        gap: 6,
                        alignItems: "center",
                      }}
                    >
                      <Tag
                        color={
                          acked
                            ? "green"
                            : failed
                              ? "red"
                              : pending
                                ? "orange"
                                : "blue"
                        }
                      >
                        {acked
                          ? t("w8Report.recall.status.acked")
                          : failed
                            ? t("w8Report.recall.status.failed")
                            : pending
                              ? t("w8Report.recall.status.pending")
                              : t("w8Report.recall.status.sent")}
                      </Tag>
                      {!acked && (
                        <Button
                          size="small"
                          onClick={() => void handleAckRecallLedger(row)}
                        >
                          {t("w8Report.recall.ackAction")}
                        </Button>
                      )}
                    </span>
                  );
                },
              },
            ]}
          />
        </div>
      )}

      {view === "v3" ? (
        <div className="space-y-3">
          <Tabs
            defaultActiveKey="multi"
            tabBarExtraContent={
              <Badge
                count={3}
                title={t("reportDelivery.submodules")}
                style={{ backgroundColor: "#7c3aed" }}
              />
            }
            items={[
              {
                key: "multi",
                label: (
                  <span>
                    <Layers className="w-3 h-3 inline mr-1" />
                    {t("reportDelivery.multiChannel")}
                  </span>
                ),
                children: (
                  <MultiChannelSender
                    reportId={v3Target?.reportId ?? ""}
                    patientId={v3Target?.patientId ?? ""}
                  />
                ),
              },
              {
                key: "receipt",
                label: (
                  <span>
                    <Receipt className="w-3 h-3 inline mr-1" />
                    {t("reportDelivery.receipt")}
                  </span>
                ),
                children: (
                  <DeliveryReceiptComponent
                    reportId={v3Target?.reportId ?? ""}
                  />
                ),
              },
              {
                key: "portal",
                label: (
                  <span>
                    <Smartphone className="w-3 h-3 inline mr-1" />
                    {t("reportDelivery.portal")}
                  </span>
                ),
                children: (
                  <PatientReportPortal
                    reportId={v3Target?.reportId ?? ""}
                    patientId={v3Target?.patientId ?? ""}
                  />
                ),
              },
            ]}
          />
        </div>
      ) : (
        <>
          <div
            style={{
              marginBottom: "var(--space-4, 16px)",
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
                <Send size={20} color="#07c160" /> {t("reportDelivery.title")}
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
                  R6
                </span>
                <Tag
                  color={recordsSource === "api" ? "green" : "orange"}
                  style={{ margin: 0, fontWeight: 500 }}
                  data-testid="delivery-source-badge"
                >
                  {recordsSource === "api"
                    ? t("reportIntegrity.delivery.sourceApi")
                    : t("reportIntegrity.delivery.sourceSeed")}
                </Tag>
              </Title>
              <p
                style={{
                  fontSize: 12,
                  color: "var(--text-secondary)",
                  margin: "4px 0 0",
                }}
              >
                {t("reportDelivery.classicSubtitle")}
              </p>
            </div>
            <div style={{ display: "flex", gap: "var(--space-2, 8px)" }}>
              <button
                onClick={() => navigate("/report-export")}
                style={{
                  padding: "6px 12px",
                  border: "1px solid var(--border-color)",
                  borderRadius: 6,
                  background: "var(--bg-card)",
                  color: "var(--text-secondary)",
                  fontSize: 12,
                  cursor: "pointer",
                }}
              >
                {t("reportDelivery.exportCenter")}
              </button>
            </div>
          </div>

          {/* KPI */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(4, 1fr)",
              gap: "var(--space-2, 8px)",
              marginBottom: "var(--space-4, 16px)",
            }}
          >
            <KpiCard
              icon={Send}
              label={t("reportDelivery.kpiMonth")}
              value={deliveryKpi.total}
              color="#07c160"
            />
            <KpiCard
              icon={CheckCircle2}
              label={t("reportDelivery.kpiSuccessRate")}
              value={`${deliveryKpi.successRate}%`}
              color="#10b981"
            />
            <KpiCard
              icon={Eye}
              label={t("reportDelivery.kpiReadRate")}
              value={`${deliveryKpi.readRate}%`}
              color="var(--color-primary-500)"
            />
            <KpiCard
              icon={Cloud}
              label={t("reportDelivery.kpiDownloadRate")}
              value={`${deliveryKpi.downloadRate}%`}
              color="#7c3aed"
            />
          </div>

          {/* 渠道分布卡片 */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(8, 1fr)",
              gap: 6,
              marginBottom: "var(--space-4, 16px)",
            }}
          >
            {(Object.keys(CHANNEL_CONFIG) as DeliveryChannel[]).map((c) => {
              const conf = CHANNEL_CONFIG[c];
              const Icon = conf.icon;
              const count = channelStats[c] || 0;
              const isActive = filterChannel === c;
              return (
                <div
                  key={c}
                  role="button"
                  tabIndex={0}
                  onClick={() => setFilterChannel(isActive ? "all" : c)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setFilterChannel(isActive ? "all" : c);
                    }
                  }}
                  style={{
                    background: "var(--bg-card)",
                    padding: 10,
                    borderRadius: 8,
                    border: `2px solid ${isActive ? conf.color : "var(--border-color, #e2e8f0)"}`,
                    cursor: "pointer",
                    textAlign: "center",
                  }}
                >
                  <Icon
                    size={20}
                    color={conf.color}
                    style={{ display: "block", margin: "0 auto 4px" }}
                  />
                  <div
                    style={{
                      fontSize: 12,
                      color: "var(--text-secondary)",
                      fontWeight: 600,
                    }}
                  >
                    {conf.label}
                  </div>
                  <div
                    style={{ fontSize: 14, fontWeight: 700, color: conf.color }}
                  >
                    {count}
                  </div>
                </div>
              );
            })}
          </div>

          {/* 操作栏 */}
          <div
            style={{
              background: "var(--bg-card)",
              borderRadius: 8,
              padding: 10,
              marginBottom: "var(--space-3, 12px)",
              border: "1px solid var(--border-color)",
              display: "flex",
              alignItems: "center",
              gap: "var(--space-2, 8px)",
            }}
          >
            <Filter size={12} color="var(--text-secondary)" />
            <AppSelectField
              value={filterStatus}
              aria-label={t("reportDelivery.fStatus")}
              onChange={(v) => setFilterStatus(String(v ?? ""))}
              options={[
                { value: "all", label: t("reportDelivery.allStatus") },
                { value: "pending", label: t("reportDelivery.statusPending") },
                {
                  value: "delivered",
                  label: t("reportDelivery.statusDelivered"),
                },
                { value: "read", label: t("reportDelivery.statusRead") },
                { value: "failed", label: t("reportDelivery.statusFailed") },
              ]}
              style={selectStyle}
            />
            <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>
              {t("reportDelivery.selected")}{" "}
              <strong style={{ color: "var(--color-error-600)" }}>
                {selectedRecords.size}
              </strong>{" "}
              / {filteredRecords.length} {t("reportDelivery.items")}
            </span>
            <div style={{ marginLeft: "auto", display: "flex", gap: 6 }}>
              <Button
                size="small"
                icon={<Play size={12} />}
                loading={processingQueue}
                onClick={() => void handleProcessQueue()}
              >
                {t("om2.dist.process")}
              </Button>
              {sending && (
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                    fontSize: 12,
                    color: "var(--color-primary-800)",
                  }}
                >
                  <Loader2 size={12} className="spin" />{" "}
                  {t("reportDelivery.pushing")} {sendProgress}%
                  <div
                    style={{
                      width: 100,
                      height: 4,
                      background: "var(--color-info-bg)",
                      borderRadius: 2,
                      overflow: "hidden",
                    }}
                  >
                    <div
                      style={{
                        width: `${sendProgress}%`,
                        height: "100%",
                        background: "var(--color-primary-500)",
                      }}
                    />
                  </div>
                </div>
              )}
              <button
                onClick={handleBatchSend}
                disabled={sending || selectedRecords.size === 0}
                style={{
                  padding: "6px 12px",
                  border: "none",
                  borderRadius: 6,
                  background:
                    sending || selectedRecords.size === 0
                      ? "#cbd5e1"
                      : "#07c160",
                  color: "#fff",
                  fontSize: 12,
                  fontWeight: 600,
                  cursor:
                    sending || selectedRecords.size === 0
                      ? "not-allowed"
                      : "pointer",
                  display: "flex",
                  alignItems: "center",
                  gap: "var(--space-1, 4px)",
                }}
              >
                <Send size={12} /> {t("reportDelivery.batchPush")}
              </button>
            </div>
          </div>

          {/* 记录列表 */}
          <DataTable<DeliveryRecord>
            columns={deliveryColumns}
            dataSource={filteredRecords}
            rowKey="id"
            emptyText={
              records.length === 0
                ? t("reportIntegrity.delivery.empty")
                : t("reportDelivery.noMatch")
            }
            rowSelection={{
              selectedRowKeys: Array.from(selectedRecords),
              onChange: (keys) => setSelectedRecords(new Set(keys.map(String))),
              preserveSelectedRowKeys: true,
            }}
          />

          {/* [G005 Wave6A] 撤回原因 Modal + 本地状态说明 */}
          <Modal
            title={
              recallTarget
                ? `${t("reportDelivery.recallTitle")} · ${recallTarget.patientName}`
                : t("reportDelivery.recallTitle")
            }
            open={recallTarget != null}
            onCancel={() => setRecallTarget(null)}
            onOk={confirmRecall}
            okText={t("reportDelivery.confirmRecall")}
            cancelText={t("reportDelivery.cancel")}
            okButtonProps={{ danger: true }}
            destroyOnHidden
          >
            <p
              style={{
                fontSize: 12,
                color: "var(--text-secondary)",
                marginBottom: "var(--space-2, 8px)",
              }}
            >
              {t("reportDelivery.recallStatePrefix")}{" "}
              <strong>{t("reportDelivery.statusRecalled")}</strong>
              {t("reportDelivery.recallStateMid")}
              <strong>{t("reportDelivery.localRecord")}</strong>。
            </p>
            <textarea
              rows={3}
              value={recallReason}
              onChange={(e) => setRecallReason(e.target.value)}
              placeholder={t("reportDelivery.recallReasonPlaceholder")}
              style={{
                width: "100%",
                padding: "8px 10px",
                border: "1px solid var(--border-color)",
                borderRadius: 6,
                fontSize: 12,
                resize: "vertical",
              }}
            />
          </Modal>

          {/* [G005 Wave2A P1] 推送记录详情 Modal (全字段) */}
          <Modal
            title={t("reportDelivery.detailTitle")}
            open={detailTarget != null}
            onCancel={() => setDetailTarget(null)}
            onOk={() => setDetailTarget(null)}
            okText={t("reportDelivery.close")}
            cancelButtonProps={{ style: { display: "none" } }}
            destroyOnHidden
          >
            {detailTarget && (
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: 10,
                }}
              >
                {[
                  {
                    label: t("reportDelivery.fPatientName"),
                    value: detailTarget.patientName,
                  },
                  {
                    label: t("reportDelivery.fReportId"),
                    value: detailTarget.reportId,
                  },
                  {
                    label: t("reportDelivery.fChannel"),
                    value:
                      CHANNEL_CONFIG[detailTarget.channel]?.label ??
                      detailTarget.channel,
                  },
                  {
                    label: t("reportDelivery.fTemplate"),
                    value:
                      TEMPLATE_LABEL[detailTarget.template] ??
                      detailTarget.template,
                  },
                  {
                    label: t("reportDelivery.fStatus"),
                    value: recalls[detailTarget.id]
                      ? STATUS_CONFIG.recalled.label
                      : STATUS_CONFIG[detailTarget.status]?.label,
                  },
                  {
                    label: t("reportDelivery.fPushTime"),
                    value: detailTarget.deliveredAt || "-",
                  },
                  {
                    label: t("reportDelivery.fReadTime"),
                    value: detailTarget.openedAt ?? "-",
                  },
                  {
                    label: t("reportDelivery.fDownloadCount"),
                    value: `${detailTarget.downloadCount} ${t("reportDelivery.times")}`,
                  },
                  {
                    label: t("reportDelivery.fNotifyDoctor"),
                    value: detailTarget.notifyDoctor,
                  },
                  {
                    label: t("reportDelivery.fPatientPhone"),
                    value: detailTarget.patientPhone ?? "-",
                  },
                  {
                    label: t("reportDelivery.fPatientEmail"),
                    value: detailTarget.patientEmail ?? "-",
                  },
                  {
                    label: t("reportDelivery.fPatientWechat"),
                    value: detailTarget.patientWechat ?? "-",
                  },
                  {
                    label: t("reportDelivery.fFailureReason"),
                    value: detailTarget.failureReason ?? "-",
                  },
                  {
                    label: t("reportDelivery.fRetryCount"),
                    value: `${detailTarget.retryCount} ${t("reportDelivery.times")}`,
                  },
                ].map((item) => (
                  <div
                    key={item.label}
                    style={{
                      padding: "8px 10px",
                      background: "var(--bg-card)",
                      border: "1px solid var(--border-color)",
                      borderRadius: 6,
                    }}
                  >
                    <div
                      style={{
                        fontSize: 12,
                        color: "var(--text-secondary)",
                        marginBottom: 2,
                      }}
                    >
                      {item.label}
                    </div>
                    <div
                      style={{
                        fontSize: 12,
                        fontWeight: 600,
                        color: "var(--text-primary)",
                        wordBreak: "break-all",
                      }}
                    >
                      {item.value}
                    </div>
                  </div>
                ))}
                {recalls[detailTarget.id] &&
                  (() => {
                    const recall = recalls[detailTarget.id]!;
                    return (
                      <div
                        style={{
                          gridColumn: "span 2",
                          padding: "8px 10px",
                          background: "#ede9fe",
                          border: "1px solid #ddd6fe",
                          borderRadius: 6,
                          fontSize: 12,
                          color: "#7c3aed",
                        }}
                      >
                        {t("reportDelivery.recallRecord")}: {recall.reason} ·{" "}
                        {recall.at} ·{" "}
                        <span style={{ color: "var(--text-secondary)" }}>
                          {t("reportDelivery.localState")}
                        </span>
                      </div>
                    );
                  })()}
              </div>
            )}
          </Modal>

          {/* [v3.0.6.16-7] 单任务真实投递回执 (GET /dist/tasks/:id/receipt) */}
          <Modal
            title={t("om2.dist.receiptTitle", { id: receiptTarget?.id ?? "" })}
            open={receiptTarget != null}
            onCancel={() => setReceiptTarget(null)}
            onOk={() => setReceiptTarget(null)}
            okText={t("reportDelivery.close")}
            cancelButtonProps={{ style: { display: "none" } }}
            destroyOnHidden
          >
            {receiptLoading ? (
              <div
                style={{ textAlign: "center", padding: "var(--space-6, 24px)" }}
              >
                <Spin />
              </div>
            ) : receiptError ? (
              <Alert type="error" showIcon message={receiptError} />
            ) : receipt ? (
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: 10,
                }}
              >
                {[
                  {
                    label: t("om2.dist.receiptTaskStatus"),
                    value: receipt.status,
                  },
                  {
                    label: t("om2.dist.receiptStatus"),
                    value:
                      receipt.receiptStatus === "UNKNOWN"
                        ? t("om2.dist.receiptUnknown")
                        : receipt.receiptStatus,
                  },
                  {
                    label: t("om2.dist.receiptProvider"),
                    value: receipt.provider ?? "-",
                  },
                  {
                    label: t("om2.dist.receiptProviderMsgId"),
                    value: receipt.providerMessageId ?? "-",
                  },
                  {
                    label: t("om2.dist.receiptAttempts"),
                    value: String(receipt.attempts ?? "-"),
                  },
                  {
                    label: t("om2.dist.receiptSentAt"),
                    value: receipt.sentAt
                      ? String(receipt.sentAt).replace("T", " ").slice(0, 19)
                      : "-",
                  },
                  {
                    label: t("om2.dist.receiptUpdatedAt"),
                    value: receipt.updatedAt
                      ? String(receipt.updatedAt).replace("T", " ").slice(0, 19)
                      : "-",
                  },
                  {
                    label: t("om2.dist.receiptFailure"),
                    value: receipt.failureReason ?? "-",
                  },
                ].map((item) => (
                  <div
                    key={item.label}
                    style={{
                      padding: "8px 10px",
                      background: "var(--bg-card)",
                      border: "1px solid var(--border-color)",
                      borderRadius: 6,
                    }}
                  >
                    <div
                      style={{
                        fontSize: 12,
                        color: "var(--text-secondary)",
                        marginBottom: 2,
                      }}
                    >
                      {item.label}
                    </div>
                    <div
                      style={{
                        fontSize: 12,
                        fontWeight: 600,
                        color: "var(--text-primary)",
                        wordBreak: "break-all",
                      }}
                    >
                      {item.value}
                    </div>
                  </div>
                ))}
              </div>
            ) : null}
          </Modal>
        </>
      )}
    </div>
  );
}

// ============================================================
// 样式
// ============================================================
const selectStyle: React.CSSProperties = {
  padding: "4px 8px",
  border: "1px solid var(--border-color)",
  borderRadius: 4,
  fontSize: 12,
};

// ============================================================
// KPI
// ============================================================
const KpiCard: React.FC<{
  icon: LucideIcon;
  label: string;
  value: number | string;
  color: string;
}> = ({ icon: Icon, label, value, color }) => {
  const c =
    (
      {
        "var(--color-error-600)": "error",
        "var(--color-error-500)": "error",
        "#ff4d4f": "error",
        "#cf1322": "error",
        "var(--color-warning-500)": "warning",
        "#faad14": "warning",
        "#fa8c16": "warning",
        "#ed8936": "warning",
        "var(--color-success-600)": "success",
        "var(--color-success-500)": "success",
        "#52c41a": "success",
        "#10b981": "success",
        "var(--color-primary-600)": "primary",
        "#1890ff": "primary",
        "var(--color-primary-700)": "primary",
      } as Record<string, string>
    )[color] ?? color;
  return (
    <StatCard title={label} value={value} icon={<Icon size={18} />} color={c} />
  );
};
