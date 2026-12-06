import {
  List,
  LayoutGrid,
  BarChart3,
  AlertOctagon,
  Printer,
  Download,
  CheckCircle,
  XCircle,
  ShieldCheck,
  PenLine,
  Send,
  Archive,
} from "lucide-react";
import type { RadiologyReport } from "../../types";
import { PRIMARY, GRAY, ACCENT, DANGER, SUCCESS, WHITE } from "./reportUtils";
import { normalizeReportStatus } from "../../components/report/statusMeta";
import { useNavigate } from "react-router-dom";

export interface ReportToolbarProps {
  viewMode: "list" | "kanban";
  setViewMode: (v: "list" | "kanban") => void;
  avgQuality: number;
  criticalCount: number;
  selectedIds: Set<string>;
  filteredStats: { critical: number; pending: number; published: number };
  filteredReports: RadiologyReport[];
  allReports: RadiologyReport[];
  setDetailReport: (r: RadiologyReport | null) => void;
  setReviewReport: (r: RadiologyReport | null) => void;
  setExportModal: (v: {
    show: boolean;
    title: string;
    message: string;
    complete: boolean;
  }) => void;
  setPrintModal: (v: { show: boolean; title: string; message: string }) => void;
  setBulkActionModal: (v: {
    show: boolean;
    action: string;
    count: number;
    loading: boolean;
  }) => void;
  showToast: (msg: string, type: "success" | "error" | "info") => void;
  setStatusFilter: (v: string) => void;
  // [W2-3] 批量导出真实化
  onBulkExport?: (list: RadiologyReport[]) => void;
}

export default function ReportToolbar({
  viewMode,
  setViewMode,
  avgQuality,
  criticalCount,
  selectedIds,
  filteredReports,
  allReports,
  setExportModal,
  setBulkActionModal,
  onBulkExport,
}: ReportToolbarProps) {
  useNavigate();

  return (
    <div
      style={{
        background: WHITE,
        borderRadius: 10,
        padding: "10px 14px",
        border: "1px solid var(--border-color, #e2e8f0)",
        marginBottom: 14,
        display: "flex",
        alignItems: "center",
        gap: 10,
        boxShadow: "0 1px 3px rgba(0,0,0,0.05)",
      }}
    >
      <div
        style={{
          display: "flex",
          background: "var(--bg-primary)",
          borderRadius: 7,
          padding: 3,
        }}
      >
        {[
          { key: "list", label: "列表视图", icon: <List size={14} /> },
          { key: "kanban", label: "看板视图", icon: <LayoutGrid size={14} /> },
        ].map((v) => (
          <button
            key={v.key}
            onClick={() => setViewMode(v.key as typeof viewMode)}
            style={{
              padding: "5px 12px",
              borderRadius: 6,
              border: "none",
              background: viewMode === v.key ? WHITE : "transparent",
              color: viewMode === v.key ? PRIMARY : GRAY,
              fontSize: 12,
              fontWeight: viewMode === v.key ? 700 : 500,
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: 5,
              boxShadow:
                viewMode === v.key ? "0 1px 3px rgba(0,0,0,0.1)" : "none",
              transition: "all 0.15s",
            }}
          >
            {v.icon}
            {v.label}
          </button>
        ))}
      </div>

      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 6,
          marginLeft: "var(--space-2, 8px)",
          paddingLeft: "var(--space-3, 12px)",
          borderLeft: "1px solid var(--border-color, #e2e8f0)",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 5,
            padding: "4px 10px",
            borderRadius: 6,
            background: "var(--bg-card)",
            border: "1px solid var(--border-color, #e2e8f0)",
          }}
        >
          <BarChart3
            size={13}
            style={{ color: "var(--text-muted, #64748b)" }}
          />
          <span
            style={{
              fontSize: 12,
              color: "var(--text-muted, #94a3b8)",
              fontWeight: 600,
            }}
          >
            质量
          </span>
          <span
            style={{
              padding: "1px 6px",
              borderRadius: 4,
              fontSize: 12,
              fontWeight: 800,
              background:
                avgQuality >= 90
                  ? "#d1fae5"
                  : avgQuality >= 80
                    ? "#fef3c7"
                    : "#fee2e2",
              color:
                avgQuality >= 90
                  ? "#047857"
                  : avgQuality >= 80
                    ? "#b45309"
                    : "var(--color-error-600)",
            }}
          >
            {avgQuality}
          </span>
          <span style={{ fontSize: 12, color: "var(--text-muted, #94a3b8)" }}>
            /100
          </span>
        </div>

        {criticalCount > 0 && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "var(--space-1, 4px)",
              padding: "4px 10px",
              borderRadius: 6,
              background: "#fff5f5",
              border: "1px solid #fed7d7",
              animation: "criticalPulse 2s infinite",
            }}
          >
            <AlertOctagon size={13} style={{ color: DANGER }} />
            <span style={{ fontSize: 12, fontWeight: 700, color: DANGER }}>
              危急值 {criticalCount} 例
            </span>
          </div>
        )}
      </div>

      <div
        style={{
          display: "flex",
          gap: 6,
          marginLeft: "var(--space-2, 8px)",
          flexWrap: "wrap",
        }}
      >
        {[
          {
            label: "全部",
            count: filteredReports.length,
            color: GRAY,
            key: "__all",
          },
          {
            label: "待分配",
            count: filteredReports.filter(
              (r) => normalizeReportStatus(r.status) === "待分配",
            ).length,
            color: "#6b7280",
            key: "待分配",
          },
          {
            label: "已分配",
            count: filteredReports.filter(
              (r) => normalizeReportStatus(r.status) === "已分配",
            ).length,
            color: "#0369a1",
            key: "已分配",
          },
          {
            label: "书写中",
            count: filteredReports.filter(
              (r) => normalizeReportStatus(r.status) === "书写中",
            ).length,
            color: "var(--color-primary-800)",
            key: "书写中",
          },
          {
            label: "初审中",
            count: filteredReports.filter(
              (r) => normalizeReportStatus(r.status) === "初审中",
            ).length,
            color: "#7c2d12",
            key: "初审中",
          },
          {
            label: "终审中",
            count: filteredReports.filter(
              (r) => normalizeReportStatus(r.status) === "终审中",
            ).length,
            color: "#a16207",
            key: "终审中",
          },
          {
            label: "已签发",
            count: filteredReports.filter(
              (r) => normalizeReportStatus(r.status) === "已签发",
            ).length,
            color: "#047857",
            key: "已签发",
          },
          {
            label: "已发布",
            count: filteredReports.filter(
              (r) => normalizeReportStatus(r.status) === "已发布",
            ).length,
            color: SUCCESS,
            key: "已发布",
          },
        ].map((s) => (
          <div
            key={s.key}
            style={{
              padding: "3px 10px",
              borderRadius: 6,
              background: `${s.color}12`,
              border: `1px solid ${s.color}30`,
            }}
          >
            <span style={{ fontSize: 12, color: s.color, fontWeight: 600 }}>
              {s.label}:{" "}
            </span>
            <span style={{ fontSize: 12, fontWeight: 800, color: s.color }}>
              {s.count}
            </span>
          </div>
        ))}
      </div>

      <div
        style={{
          marginLeft: "auto",
          display: "flex",
          gap: "var(--space-2, 8px)",
          alignItems: "center",
        }}
      >
        {selectedIds.size > 0 && (
          <>
            <span style={{ fontSize: 12, color: ACCENT, fontWeight: 600 }}>
              已选 {selectedIds.size} 份报告
            </span>
            <button
              onClick={() => {
                // [v3.0.6.18-1] 原实现 forEach 里反复 setDetailReport + window.print(),
                // 只会把同一页详情打印多次。改为一次性生成包含全部选中报告的打印窗口。
                const toPrint = allReports.filter((r) => selectedIds.has(r.id));
                if (toPrint.length === 0) return;
                const esc = (v: unknown) =>
                  String(v ?? "")
                    .replace(/&/g, "&amp;")
                    .replace(/</g, "&lt;")
                    .replace(/>/g, "&gt;");
                const sections = toPrint
                  .map(
                    (r) => `<section>
  <div class="rt-title">${esc(r.examItemName)} · ${esc(r.patientName)} ${esc(r.gender)}/${esc(r.age)}</div>
  <div class="meta">检查号 ${esc(r.accessionNumber)} · ${esc(r.examDate)} · ${esc(r.modality)} ${esc(r.bodyPart)}</div>
  <div class="rt-sub">检查所见</div><p>${esc(r.examFindings)}</p>
  <div class="rt-sub">诊断意见</div><p>${esc(r.impression || r.diagnosis)}</p>
  ${r.recommendations ? `<div class="rt-sub">建议</div><p>${esc(r.recommendations)}</p>` : ""}
  <div class="meta">报告医师 ${esc(r.reportDoctorName ?? "--")} · 审核医师 ${esc(r.auditorName ?? "--")} · ${esc(r.publishedTime ?? r.signedTime ?? "")}</div>
</section>`,
                  )
                  .join("");
                const w = window.open("", "_blank");
                if (!w) return;
                w.document
                  .write(`<!doctype html><html><head><meta charset="utf-8"><title>报告批量打印</title>
<style>body{font-family:"Microsoft YaHei",sans-serif;color:#111;margin:24px;font-size:13px}
section{page-break-after:always;line-height:1.6}.rt-title{font-size:16px;font-weight:600;margin:0 0 4px}
.rt-sub{font-size:13px;font-weight:600;margin:12px 0 4px}.meta{color:#555;font-size:12px}</style></head>
<body>${sections}</body></html>`);
                w.document.close();
                w.focus();
                setTimeout(() => w.print(), 300);
              }}
              style={{
                padding: "5px 12px",
                borderRadius: 6,
                border: "1px solid var(--border-color, #e2e8f0)",
                background: WHITE,
                color: GRAY,
                fontSize: 12,
                fontWeight: 600,
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                gap: "var(--space-1, 4px)",
              }}
            >
              <Printer size={12} /> 批量打印
            </button>
            <button
              onClick={() => {
                const list = allReports.filter((r) => selectedIds.has(r.id));
                if (onBulkExport) onBulkExport(list);
                else {
                  setExportModal({
                    show: true,
                    title: "批量导出",
                    message: `正在导出 ${selectedIds.size} 份报告 PDF...`,
                    complete: false,
                  });
                  setTimeout(() => {
                    setExportModal({
                      show: true,
                      title: "批量导出",
                      complete: true,
                      message: `已导出 ${selectedIds.size} 份报告 PDF`,
                    });
                    setTimeout(
                      () =>
                        setExportModal({
                          show: false,
                          title: "批量导出",
                          complete: true,
                          message: `已导出 ${selectedIds.size} 份报告 PDF`,
                        }),
                      2000,
                    );
                  }, 1500);
                }
              }}
              style={{
                padding: "5px 12px",
                borderRadius: 6,
                border: "1px solid var(--border-color, #e2e8f0)",
                background: WHITE,
                color: GRAY,
                fontSize: 12,
                fontWeight: 600,
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                gap: "var(--space-1, 4px)",
              }}
            >
              <Download size={12} /> 批量导出
            </button>
            <button
              onClick={() =>
                setBulkActionModal({
                  show: true,
                  action: "review",
                  count: selectedIds.size,
                  loading: false,
                })
              }
              style={{
                padding: "5px 12px",
                borderRadius: 6,
                border: "1px solid var(--border-color, #e2e8f0)",
                background: WHITE,
                color: "#6d28d9",
                fontSize: 12,
                fontWeight: 600,
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                gap: "var(--space-1, 4px)",
              }}
            >
              <ShieldCheck size={12} /> 批量审核
            </button>
            <button
              onClick={() =>
                setBulkActionModal({
                  show: true,
                  action: "sign",
                  count: selectedIds.size,
                  loading: false,
                })
              }
              style={{
                padding: "5px 12px",
                borderRadius: 6,
                border: "1px solid var(--border-color, #e2e8f0)",
                background: WHITE,
                color: "#0284c7",
                fontSize: 12,
                fontWeight: 600,
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                gap: "var(--space-1, 4px)",
              }}
            >
              <PenLine size={12} /> 批量签署
            </button>
            <button
              onClick={() =>
                setBulkActionModal({
                  show: true,
                  action: "publish",
                  count: selectedIds.size,
                  loading: false,
                })
              }
              style={{
                padding: "5px 12px",
                borderRadius: 6,
                border: "1px solid var(--border-color, #e2e8f0)",
                background: WHITE,
                color: SUCCESS,
                fontSize: 12,
                fontWeight: 600,
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                gap: "var(--space-1, 4px)",
              }}
            >
              <CheckCircle size={12} /> 批量发布
            </button>
            <button
              onClick={() =>
                setBulkActionModal({
                  show: true,
                  action: "submit",
                  count: selectedIds.size,
                  loading: false,
                })
              }
              style={{
                padding: "5px 12px",
                borderRadius: 6,
                border: "1px solid var(--border-color, #e2e8f0)",
                background: WHITE,
                color: "#4338ca",
                fontSize: 12,
                fontWeight: 600,
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                gap: "var(--space-1, 4px)",
              }}
            >
              <Send size={12} /> 批量提交审核
            </button>
            {/* [G005 Wave 8] 报告冷归档: 批量归档 (选中已发布报告 → ARCHIVED + 归档任务) */}
            <button
              onClick={() =>
                setBulkActionModal({
                  show: true,
                  action: "archive",
                  count: selectedIds.size,
                  loading: false,
                })
              }
              style={{
                padding: "5px 12px",
                borderRadius: 6,
                border: "1px solid var(--border-color, #e2e8f0)",
                background: WHITE,
                color: "#57534e",
                fontSize: 12,
                fontWeight: 600,
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                gap: "var(--space-1, 4px)",
              }}
              data-testid="bulk-archive-btn"
            >
              <Archive size={12} /> 批量归档
            </button>
            <button
              onClick={() =>
                setBulkActionModal({
                  show: true,
                  action: "delete",
                  count: selectedIds.size,
                  loading: false,
                })
              }
              style={{
                padding: "5px 12px",
                borderRadius: 6,
                border: "1px solid var(--border-color, #e2e8f0)",
                background: WHITE,
                color: DANGER,
                fontSize: 12,
                fontWeight: 600,
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                gap: "var(--space-1, 4px)",
              }}
            >
              <XCircle size={12} /> 批量删除
            </button>
          </>
        )}
      </div>
    </div>
  );
}
