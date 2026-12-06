import {
  CheckSquare,
  Search,
  Eye,
  Edit2,
  PlusCircle,
  FileText,
  Download,
  Printer,
  X,
  GitFork,
  User,
  Phone,
  CreditCard,
  Calendar,
  MapPin,
  Contact,
  Shield,
  Activity,
  AlertTriangle,
  Trash2,
} from "lucide-react";
import { Input, Popconfirm } from "antd";
import type { TableColumnsType, TablePaginationConfig } from "antd";
import { useNavigate } from "react-router-dom";
// [v3.0.6.11-103 Wave 6] 表格统一: 自定义 table → DataTable (斑马纹/行高/列头/分页统一)
import { DataTable } from "../../components/common/DataTable";
import { exportRowsToCsv } from "../../utils/exportRowsToCsv";
// [W14-UX] 右键上下文菜单项类型
import type { ContextMenuItem } from "../../components/common/ContextMenu";
import type { Patient } from "../../types";
import type { RadiologyExam } from "../../types";
import type { DuplicateMatch, ToastInfo } from "./types";
import { getPatientExams } from "./utils";
import { t } from "../../i18n/appI18n";

export interface PatientTableProps {
  patients: Patient[];
  filteredPatients: Patient[];
  quickSearch?: string;
  onQuickSearch?: (value: string) => void;
  pagination?: TablePaginationConfig;
  selectedPatientIds: Set<string>;
  selectedPatients?: Patient[];
  onSelectionChange: (ids: Set<string>) => void;
  onViewPatient: (patient: Patient) => void;
  onEditPatient: (patient: Patient) => void;
  // [Wave1B P2] 删除患者 (patientApi.delete)
  onDeletePatient?: (patient: Patient) => void;
  exams: RadiologyExam[];
  visibleDuplicates: DuplicateMatch[];
  onDismissAllDuplicates: () => void;
  selectedPatient: Patient | null;
  onSelectPatient: (patient: Patient | null) => void;
  onToast: (toast: ToastInfo) => void;
}

export function PatientTable({
  patients,
  filteredPatients,
  quickSearch,
  onQuickSearch,
  pagination,
  selectedPatientIds,
  selectedPatients,
  onSelectionChange,
  onViewPatient,
  onEditPatient,
  onDeletePatient,
  exams,
  visibleDuplicates,
  onDismissAllDuplicates,
  selectedPatient,
  onSelectPatient,
  onToast,
}: PatientTableProps) {
  const navigate = useNavigate();
  // [v3.0.6.11-103 Wave 6] 全选/行选已由 DataTable rowSelection 接管 (antd 复选框)
  const handleBulkExport = () => {
    const selected =
      selectedPatients ?? patients.filter((p) => selectedPatientIds.has(p.id));
    const csvContent = [
      [
        "患者ID",
        "姓名",
        "性别",
        "年龄",
        "身份证",
        "电话",
        "患者类型",
        "建档日期",
      ].join(","),
      ...selected.map((p) =>
        [
          p.id,
          p.name,
          p.gender,
          p.age,
          p.idCard,
          p.phone,
          p.patientType,
          p.registrationDate,
        ].join(","),
      ),
    ].join("\n");
    const blob = new Blob(["\ufeff" + csvContent], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `批量导出_${new Date().toISOString().split("T")[0]}.csv`;
    link.click();
    onSelectionChange(new Set());
    onToast({
      show: true,
      type: "success",
      message: `成功导出 ${selected.length} 条患者记录`,
    });
  };

  const escapeHtml = (value: unknown): string =>
    String(value ?? "").replace(
      /[&<>"']/g,
      (ch) =>
        (
          ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;",
          }) as Record<string, string>
        )[ch] ?? ch,
    );

  const printPatientLabels = (items: Patient[]) => {
    const win = window.open("", "_blank", "width=480,height=360");
    if (!win) {
      onToast({
        show: true,
        type: "error",
        message: t("stage6bUi.patient.printBlocked"),
      });
      return;
    }
    const labels = items
      .map(
        (p) => `
      <section class="label">
        <div class="name">${escapeHtml(p.name)}</div>
        <p>${escapeHtml(p.id)} · ${escapeHtml(p.gender)} · ${escapeHtml(p.age)}${t("patientTable.ageSuffix")}</p>
        <p>${escapeHtml(p.patientType)} · ${escapeHtml(p.registrationDate)}</p>
        ${p.idCard ? `<p>${escapeHtml(p.idCard)}</p>` : ""}
        ${p.phone ? `<p>${escapeHtml(p.phone)}</p>` : ""}
      </section>`,
      )
      .join("");
    win.document
      .write(`<!doctype html><html><head><meta charset="utf-8"><title>${t("stage6bUi.patient.labelTitle")}</title><style>
      body{font-family:system-ui,sans-serif;margin:16px;color:black}
      .label{border:1px solid black;border-radius:8px;padding:12px 16px;margin-bottom:12px;page-break-inside:avoid}
      .name{font-size:18px;font-weight:700;margin-bottom:6px}
      p{margin:2px 0;font-size:12px}
      @media print{body{margin:0}}
    </style></head><body>${labels}</body></html>`);
    win.document.close();
    win.focus();
    win.print();
  };

  const handleBulkPrint = () => {
    const selected =
      selectedPatients ?? patients.filter((p) => selectedPatientIds.has(p.id));
    if (selected.length === 0) return;
    printPatientLabels(selected);
    onSelectionChange(new Set());
  };

  // [v3.0.6.11-103 Wave 6] 统一列配置 (DataTable), 复用原自定义表格单元格渲染
  // [W14-UX] 右键行操作 (查看/编辑/导出/打印/删除)
  const buildPatientContextItems = (p: Patient): ContextMenuItem[] => [
    {
      key: "view",
      label: t("patientTable.action.view"),
      onSelect: () => onViewPatient(p),
    },
    {
      key: "edit",
      label: t("patientTable.action.edit"),
      onSelect: () => onEditPatient(p),
    },
    {
      key: "export",
      label: t("w14Ux.contextMenu.export"),
      dividerBefore: true,
      onSelect: () =>
        exportRowsToCsv(
          [
            {
              患者ID: p.id,
              姓名: p.name,
              性别: p.gender,
              年龄: p.age,
              身份证: p.idCard,
              电话: p.phone,
              患者类型: p.patientType,
              建档日期: p.registrationDate,
            },
          ],
          `患者档案_${p.name}`,
        ),
    },
    {
      key: "print",
      label: t("w14Ux.contextMenu.print"),
      onSelect: () => printPatientLabels([p]),
    },
    ...(onDeletePatient
      ? [
          {
            key: "delete",
            label: t("patientTable.action.delete"),
            danger: true,
            confirm: t("patientTable.deleteConfirmTitle"),
            dividerBefore: true,
            onSelect: () => onDeletePatient(p),
          } as ContextMenuItem,
        ]
      : []),
  ];
  const columns: TableColumnsType<Patient> = [
    {
      title: t("patientTable.col.id"),
      dataIndex: "id",
      key: "id",
      width: 110,
      render: (value) => (
        <span
          style={{
            fontFamily: "monospace",
            fontSize: 12,
            color: "var(--text-muted, #64748b)",
          }}
        >
          {String(value)}
        </span>
      ),
    },
    {
      title: t("patientTable.col.name"),
      dataIndex: "name",
      key: "name",
      width: 130,
      render: (_value, p) => {
        getPatientExams(p.id, exams);
        return (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "var(--space-2, 8px)",
            }}
          >
            <div
              style={{
                width: 28,
                height: 28,
                borderRadius: "50%",
                background: p.gender === "男" ? "#dbeafe" : "#fce7f3",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 12,
                fontWeight: 700,
                color:
                  p.gender === "男" ? "var(--color-primary-800)" : "#be185d",
                flexShrink: 0,
              }}
            >
              {p.name.slice(0, 1)}
            </div>
            <span
              style={{ fontWeight: 600, color: "var(--color-primary-800)" }}
            >
              {p.name}
            </span>
          </div>
        );
      },
    },
    {
      title: t("patientTable.col.gender"),
      dataIndex: "gender",
      key: "gender",
      width: 70,
      align: "center",
      render: (value) => (
        <span
          style={{
            padding: "2px 8px",
            borderRadius: 4,
            fontSize: 12,
            fontWeight: 600,
            background: value === "男" ? "#dbeafe" : "#fce7f3",
            color: value === "男" ? "var(--color-primary-800)" : "#be185d",
          }}
        >
          {String(value)}
        </span>
      ),
    },
    {
      title: t("patientTable.col.age"),
      dataIndex: "age",
      key: "age",
      width: 70,
      align: "right",
      render: (value) => (
        <span
          style={{ color: "var(--text-primary, #334155)", fontWeight: 500 }}
        >
          {String(value)}
          {t("patientTable.ageSuffix")}
        </span>
      ),
    },
    {
      title: t("patientTable.col.idCard"),
      dataIndex: "idCard",
      key: "idCard",
      width: 180,
      render: (value) => (
        <span
          style={{
            fontFamily: "monospace",
            fontSize: 12,
            color: "var(--text-muted, #64748b)",
          }}
        >
          {String(value)}
        </span>
      ),
    },
    {
      title: t("patientTable.col.phone"),
      dataIndex: "phone",
      key: "phone",
      width: 130,
      render: (value) => (
        <span style={{ color: "var(--text-primary, #334155)" }}>
          {String(value)}
        </span>
      ),
    },
    {
      title: t("patientTable.col.patientType"),
      dataIndex: "patientType",
      key: "patientType",
      width: 90,
      align: "center",
      render: (value) => (
        <span
          style={{
            padding: "2px 8px",
            borderRadius: 4,
            fontSize: 12,
            fontWeight: 600,
            background: "var(--bg-primary)",
            color: "var(--text-secondary, #475569)",
          }}
        >
          {String(value)}
        </span>
      ),
    },
    {
      title: t("patientTable.col.registrationDate"),
      dataIndex: "registrationDate",
      key: "registrationDate",
      width: 110,
      render: (value) => (
        <span style={{ color: "var(--text-muted, #64748b)", fontSize: 12 }}>
          {String(value)}
        </span>
      ),
    },
    {
      title: t("patientTable.col.examCount"),
      dataIndex: "totalExamCount",
      key: "totalExamCount",
      width: 90,
      align: "right",
      render: (value) => (
        <span style={{ fontWeight: 700, color: "var(--color-primary-800)" }}>
          {(Number(value) || 0).toLocaleString()}
        </span>
      ),
    },
    {
      title: t("patientTable.col.lastExam"),
      dataIndex: "lastExamDate",
      key: "lastExamDate",
      width: 110,
      render: (value) => (
        <span style={{ color: "var(--text-muted, #64748b)", fontSize: 12 }}>
          {String(value || "-")}
        </span>
      ),
    },
    {
      title: t("patientTable.col.actions"),
      dataIndex: "id",
      key: "actions",
      width: 300,
      fixed: "right",
      align: "center",
      render: (_value, p) => (
        <div
          style={{
            display: "flex",
            gap: "var(--space-1, 4px)",
            justifyContent: "center",
          }}
        >
          <button
            onClick={(e) => {
              e.stopPropagation();
              onViewPatient(p);
            }}
            aria-label={`查看 ${p.name}`}
            style={{
              padding: "6px 10px",
              background: "#eff6ff",
              color: "var(--color-primary-600)",
              border: "none",
              borderRadius: 4,
              fontSize: 12,
              fontWeight: 600,
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: "var(--space-1, 4px)",
            }}
          >
            <Eye size={14} />
            {t("patientTable.action.view")}
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation();
              onEditPatient(p);
            }}
            aria-label={`编辑 ${p.name}`}
            style={{
              padding: "6px 10px",
              background: "var(--color-success-bg, #f0fdf4)",
              color: "var(--color-success-600)",
              border: "none",
              borderRadius: 4,
              fontSize: 12,
              fontWeight: 600,
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: "var(--space-1, 4px)",
            }}
          >
            <Edit2 size={14} />
            {t("patientTable.action.edit")}
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation();
              navigate(`/worklist?patientId=${encodeURIComponent(p.id)}`);
            }}
            aria-label={`新增检查 ${p.name}`}
            style={{
              padding: "6px 10px",
              background: "#fef3c7",
              color: "var(--color-warning-600)",
              border: "none",
              borderRadius: 4,
              fontSize: 12,
              fontWeight: 600,
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: "var(--space-1, 4px)",
            }}
          >
            <PlusCircle size={14} />
            {t("patientTable.action.exam")}
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation();
              navigate(`/patients/${encodeURIComponent(p.id)}/360`);
            }}
            aria-label={`查看报告 ${p.name}`}
            style={{
              padding: "6px 10px",
              background: "#f5f3ff",
              color: "#7c3aed",
              border: "none",
              borderRadius: 4,
              fontSize: 12,
              fontWeight: 600,
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: "var(--space-1, 4px)",
            }}
          >
            <FileText size={14} />
            {t("patientTable.action.report")}
          </button>
          {onDeletePatient && (
            <Popconfirm
              title={t("patientTable.deleteConfirmTitle")}
              description={`确定删除患者 "${p.name}" 吗？关联数据将一并处理。`}
              okText={t("patientTable.action.delete")}
              cancelText={t("patientTable.cancel")}
              okButtonProps={{ danger: true }}
              onConfirm={() => onDeletePatient(p)}
            >
              <button
                onClick={(e) => {
                  e.stopPropagation();
                }}
                aria-label={`删除患者 ${p.name}`}
                style={{
                  padding: "6px 10px",
                  background: "#fef2f2",
                  color: "var(--color-error-600)",
                  border: "none",
                  borderRadius: 4,
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  gap: "var(--space-1, 4px)",
                }}
              >
                <Trash2 size={14} />
                {t("patientTable.action.delete")}
              </button>
            </Popconfirm>
          )}
        </div>
      ),
    },
  ];

  return (
    <>
      {visibleDuplicates.length > 0 && (
        <div
          style={{
            marginBottom: "var(--space-4, 16px)",
            padding: "12px 16px",
            background: "var(--color-warning-bg, #fffbeb)",
            border: "1px solid #fde68a",
            borderRadius: 10,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "var(--space-2, 8px)",
            }}
          >
            <GitFork size={18} color="var(--color-warning-600)" />
            <span style={{ fontSize: 12, fontWeight: 600, color: "#92400e" }}>
              {t("patientTable.duplicates.detected", {
                count: visibleDuplicates.length,
              })}
            </span>
            <span style={{ fontSize: 12, color: "#78716c" }}>
              {t("patientTable.duplicates.advice")}
            </span>
          </div>
          <div style={{ display: "flex", gap: "var(--space-2, 8px)" }}>
            {visibleDuplicates.slice(0, 3).map((d, i) => (
              <span
                key={i}
                style={{
                  fontSize: 12,
                  padding: "3px 8px",
                  background: "var(--bg-card)",
                  borderRadius: 4,
                  border: "1px solid #fde68a",
                  color: "#92400e",
                }}
              >
                {d.patients?.[0]?.name ?? ""} ~ {d.patients?.[1]?.name ?? ""} (
                {d.score}
                {t("patientTable.duplicates.scoreSuffix")})
              </span>
            ))}
            {visibleDuplicates.length > 3 && (
              <span
                style={{ fontSize: 12, color: "#78716c", alignSelf: "center" }}
              >
                {t("patientTable.duplicates.andMore", {
                  count: visibleDuplicates.length,
                })}
              </span>
            )}
            <button
              onClick={onDismissAllDuplicates}
              style={{
                padding: "4px 10px",
                borderRadius: 6,
                border: "1px solid var(--border-color, #e2e8f0)",
                background: "var(--bg-card)",
                fontSize: 12,
                cursor: "pointer",
                color: "var(--text-muted, #64748b)",
              }}
            >
              <X size={14} /> {t("patientTable.duplicates.ignore")}
            </button>
          </div>
        </div>
      )}

      {selectedPatientIds.size > 0 && (
        <div
          style={{
            marginBottom: "var(--space-3, 12px)",
            padding: "10px 16px",
            background:
              "linear-gradient(135deg, var(--color-primary-800), var(--color-primary-600))",
            borderRadius: 10,
            display: "flex",
            alignItems: "center",
            gap: "var(--space-3, 12px)",
            boxShadow: "0 4px 12px rgba(30,58,95,0.3)",
          }}
        >
          <span
            style={{
              color: "#fff",
              fontSize: 12,
              fontWeight: 600,
              display: "flex",
              alignItems: "center",
              gap: 6,
            }}
          >
            <CheckSquare size={16} color="#4ade80" />
            {t("patientTable.selected")}{" "}
            <span style={{ fontSize: 18, fontWeight: 800 }}>
              {selectedPatientIds.size}
            </span>{" "}
            {t("patientTable.selectedSuffix")}
          </span>
          <div
            style={{
              width: 1,
              height: 24,
              background: "rgba(255,255,255,0.2)",
            }}
          />
          <button
            onClick={handleBulkExport}
            style={{
              padding: "6px 14px",
              borderRadius: 6,
              background: "rgba(255,255,255,0.15)",
              border: "1px solid rgba(255,255,255,0.2)",
              fontSize: 12,
              color: "#fff",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: 6,
            }}
          >
            <Download size={14} />
            {t("patientTable.bulkExport")}
          </button>
          <button
            onClick={handleBulkPrint}
            style={{
              padding: "6px 14px",
              borderRadius: 6,
              background: "rgba(255,255,255,0.15)",
              border: "1px solid rgba(255,255,255,0.2)",
              fontSize: 12,
              color: "#fff",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: 6,
            }}
          >
            <Printer size={14} />
            {t("patientTable.bulkPrint")}
          </button>
          <button
            onClick={() => onSelectionChange(new Set())}
            style={{
              marginLeft: "auto",
              padding: "6px 12px",
              borderRadius: 6,
              background: "transparent",
              border: "1px solid rgba(255,255,255,0.2)",
              fontSize: 12,
              color: "rgba(255,255,255,0.7)",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: 6,
            }}
          >
            <X size={14} />
            {t("patientTable.clear")}
          </button>
        </div>
      )}

      {onQuickSearch && (
        <div style={{ marginBottom: "var(--space-3, 12px)" }}>
          <Input.Search
            allowClear
            value={quickSearch}
            placeholder={t("patientTable.search")}
            onChange={(e) => onQuickSearch(e.target.value)}
            onSearch={(value) => onQuickSearch(value)}
            style={{ maxWidth: 320 }}
          />
        </div>
      )}

      <div
        style={{
          background: "var(--bg-card)",
          borderRadius: 12,
          border: "1px solid var(--border-color, #e2e8f0)",
          overflow: "auto",
          maxHeight: "min(70vh, 720px)",
          boxShadow: "0 1px 3px rgba(0,0,0,0.05)",
        }}
      >
        <DataTable<Patient>
          columns={columns}
          dataSource={filteredPatients}
          rowKey="id"
          pagination={pagination}
          scroll={{ x: 1400 }}
          columnConfigKey="patient-table"
          alwaysVisibleColumns={["actions"]}
          contextMenuTestId="patient-context-menu"
          contextMenuItems={buildPatientContextItems}
          rowSelection={{
            preserveSelectedRowKeys: true,
            selectedRowKeys: [...selectedPatientIds],
            onChange: (keys) => onSelectionChange(new Set(keys.map(String))),
          }}
          onRow={(p) => ({
            onClick: () => onSelectPatient(p),
            style: { cursor: "pointer" },
          })}
          emptyText={
            <div
              role="status"
              aria-live="polite"
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: "var(--space-2, 8px)",
              }}
            >
              <Search size={32} color="#cbd5e1" aria-hidden />
              <div style={{ fontSize: 12 }}>
                {t("patientTable.empty.noMatch")}
              </div>
              <div style={{ fontSize: 12 }}>
                {t("patientTable.empty.noData")}
              </div>
            </div>
          }
        />
      </div>

      {selectedPatient && (
        <div
          style={{
            marginTop: "var(--space-4, 16px)",
            background: "var(--bg-card)",
            borderRadius: 12,
            border: "1px solid var(--border-color, #e2e8f0)",
            padding: "var(--space-5, 20px)",
            boxShadow: "0 1px 3px rgba(0,0,0,0.05)",
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: "var(--space-4, 16px)",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "var(--space-3, 12px)",
              }}
            >
              <div
                style={{
                  width: 56,
                  height: 56,
                  borderRadius: "50%",
                  background:
                    "linear-gradient(135deg, var(--color-primary-800), var(--color-primary-500))",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <span style={{ fontSize: 20, fontWeight: 700, color: "#fff" }}>
                  {selectedPatient.name.slice(0, 1)}
                </span>
              </div>
              <div>
                <div
                  style={{
                    fontSize: 16,
                    fontWeight: 700,
                    color: "var(--color-primary-800)",
                  }}
                >
                  {selectedPatient.name}
                </div>
                <div
                  style={{ fontSize: 12, color: "var(--text-muted, #64748b)" }}
                >
                  {selectedPatient.gender} · {selectedPatient.age}
                  {t("patientTable.ageSuffix")} · {selectedPatient.patientType}
                </div>
              </div>
            </div>
            <button
              aria-label="关闭"
              onClick={() => onSelectPatient(null)}
              style={{
                width: 32,
                height: 32,
                borderRadius: 8,
                border: "1px solid var(--border-color, #e2e8f0)",
                background: "var(--bg-card)",
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <X size={16} color="#64748b" />
            </button>
          </div>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(4, 1fr)",
              gap: "var(--space-4, 16px)",
            }}
          >
            {[
              {
                labelKey: "patientTable.col.id",
                value: selectedPatient.id,
                icon: <User size={14} />,
              },
              {
                labelKey: "patientTable.col.phone",
                value: selectedPatient.phone,
                icon: <Phone size={14} />,
              },
              {
                labelKey: "patientTable.info.idCard",
                value: selectedPatient.idCard,
                icon: <CreditCard size={14} />,
              },
              {
                labelKey: "patientTable.col.registrationDate",
                value: selectedPatient.registrationDate,
                icon: <Calendar size={14} />,
              },
              {
                labelKey: "patientTable.info.address",
                value: selectedPatient.address,
                icon: <MapPin size={14} />,
              },
              {
                labelKey: "patientTable.info.contact",
                value: `${selectedPatient.emergencyContact} (${selectedPatient.emergencyPhone})`,
                icon: <Contact size={14} />,
              },
              {
                labelKey: "patientTable.info.insuranceType",
                value: selectedPatient.insuranceType || "-",
                icon: <Shield size={14} />,
              },
              {
                labelKey: "patientTable.info.totalExams",
                value: `${selectedPatient.totalExamCount || 0} 次`,
                icon: <Activity size={14} />,
              },
            ].map((item) => (
              <div
                key={item.labelKey}
                style={{
                  padding: "var(--space-3, 12px)",
                  background: "var(--bg-primary)",
                  borderRadius: 8,
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                    marginBottom: "var(--space-1, 4px)",
                  }}
                >
                  <span style={{ color: "var(--text-muted, #94a3b8)" }}>
                    {item.icon}
                  </span>
                  <span
                    style={{
                      fontSize: 12,
                      color: "var(--text-muted, #94a3b8)",
                    }}
                  >
                    {t(item.labelKey)}
                  </span>
                </div>
                <div
                  style={{
                    fontSize: 12,
                    color: "var(--text-primary, #334155)",
                    fontWeight: 500,
                  }}
                >
                  {item.value}
                </div>
              </div>
            ))}
          </div>
          {selectedPatient.allergyHistory &&
            selectedPatient.allergyHistory !== "无" && (
              <div
                style={{
                  marginTop: "var(--space-4, 16px)",
                  padding: "12px 16px",
                  background: "var(--color-error-bg)",
                  border: "1px solid #fecaca",
                  borderRadius: 8,
                  display: "flex",
                  alignItems: "center",
                  gap: "var(--space-2, 8px)",
                }}
              >
                <AlertTriangle size={16} color="var(--color-error-600)" />
                <span
                  style={{ fontSize: 12, color: "#991b1b", fontWeight: 600 }}
                >
                  {t("patientTable.allergyHistory")}
                </span>
                <span style={{ fontSize: 12, color: "#991b1b" }}>
                  {selectedPatient.allergyHistory}
                </span>
              </div>
            )}
          <div style={{ marginTop: "var(--space-4, 16px)" }}>
            <div
              style={{
                fontSize: 12,
                fontWeight: 700,
                color: "var(--color-primary-800)",
                marginBottom: "var(--space-2, 8px)",
              }}
            >
              {t("patientTable.pastHistory")}
            </div>
            <div
              style={{
                fontSize: 12,
                color: "var(--text-primary, #334155)",
                padding: "var(--space-3, 12px)",
                background: "var(--bg-primary)",
                borderRadius: 8,
              }}
            >
              {selectedPatient.medicalHistory || t("patientTable.none")}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
