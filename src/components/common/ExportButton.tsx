import React, { useState } from "react";
// [v3.0.6.23-1] 重导出库 (exceljs / jspdf / docx) 改为运行时动态 import:
// 只有真正点击对应导出格式时才加载, 不再进入首屏静态依赖图。
import { Download, FileSpreadsheet, FileText, FileCode } from "lucide-react";

export type ExportFormat = "csv" | "json" | "xlsx" | "pdf" | "docx";

/** 一行导出数据: 列名 → 单元格值 */
export type ExportRow = Record<string, unknown>;

export interface ExportButtonProps {
  data: unknown[] | (() => unknown[]);
  filename?: string;
  formats?: ExportFormat[];
  label?: string;
  size?: "small" | "middle" | "large";
  disabled?: boolean;
  ariaLabel?: string;
  onBeforeExport?: (data: unknown[]) => unknown[];
  onExport?: (format: ExportFormat, data: unknown[]) => void;
}

function isExportRow(value: unknown): value is ExportRow {
  return typeof value === "object" && value !== null;
}

/** 取一行中的某列 (非对象行按无该列处理) */
function rowCell(row: unknown, key: string): unknown {
  return isExportRow(row) ? row[key] : undefined;
}

/** 表头取自第一行的列名 */
function rowKeys(rows: unknown[]): string[] {
  const first = rows[0];
  return isExportRow(first) ? Object.keys(first) : [];
}

/** ExcelJS 单元格可写入的值 */
type XlsxCellValue = string | number | boolean | Date | null | undefined;

function toXlsxCell(value: unknown): XlsxCellValue {
  if (value === null || value === undefined) return value;
  if (
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean" ||
    value instanceof Date
  ) {
    return value;
  }
  return String(value);
}

const FORMAT_META: Record<
  ExportFormat,
  { label: string; icon: React.ReactNode; mime: string; ext: string }
> = {
  csv: {
    label: "CSV",
    icon: <FileSpreadsheet size={14} />,
    mime: "text/csv;charset=utf-8",
    ext: ".csv",
  },
  json: {
    label: "JSON",
    icon: <FileCode size={14} />,
    mime: "application/json",
    ext: ".json",
  },
  xlsx: {
    label: "Excel",
    icon: <FileSpreadsheet size={14} />,
    mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ext: ".xlsx",
  },
  pdf: {
    label: "PDF",
    icon: <FileText size={14} />,
    mime: "application/pdf",
    ext: ".pdf",
  },
  docx: {
    label: "Word",
    icon: <FileText size={14} />,
    mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ext: ".docx",
  },
};

function toCSV(rows: unknown[]): string {
  if (!rows || rows.length === 0) return "";
  const keys = rowKeys(rows);
  const header = keys.join(",");
  const body = rows
    .map((r) =>
      keys
        .map((k) => {
          const v = rowCell(r, k);
          if (v === null || v === undefined) return "";
          const s = String(v).replace(/"/g, '""');
          return /[",\n]/.test(s) ? `"${s}"` : s;
        })
        .join(","),
    )
    .join("\n");
  return "\uFEFF" + header + "\n" + body;
}

function downloadBlob(blob: Blob, filename: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

async function exportXLSX(rows: unknown[], filename: string) {
  // [v3.0.6.23-1] exceljs 按需加载 (真实 .xlsx, 保持格式不变)
  const { default: ExcelJS } = await import("exceljs");
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet("Sheet1");
  if (!rows || rows.length === 0) {
    worksheet.getCell("A1").value = "无数据";
  } else {
    const keys = rowKeys(rows);
    const headerRow = worksheet.addRow(keys);
    headerRow.eachCell((cell) => {
      cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FF1E3A5F" },
      };
      cell.alignment = { horizontal: "center" };
    });
    rows.forEach((r) => {
      worksheet.addRow(keys.map((k) => toXlsxCell(rowCell(r, k)) ?? ""));
    });
    worksheet.columns = keys.map(() => ({ width: 18 }));
  }
  const buffer = await workbook.xlsx.writeBuffer();
  downloadBlob(
    new Blob([buffer], { type: FORMAT_META.xlsx.mime }),
    filename + FORMAT_META.xlsx.ext,
  );
}

async function exportPDF(rows: unknown[], filename: string) {
  // [v3.0.6.23-1] jspdf 按需加载 (真实 .pdf, 保持格式不变)
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 10;
  const colGap = 2;
  const rowH = 7;
  const fontSize = 7;
  const headerSize = 8;

  if (!rows || rows.length === 0) {
    doc.setFontSize(12);
    doc.text("无数据可导出", margin, margin + 10);
    doc.save(filename + ".pdf");
    return;
  }

  const keys = rowKeys(rows);
  const colW = (pageW - margin * 2 - colGap * (keys.length - 1)) / keys.length;

  let y = margin + 10;
  doc.setFontSize(14);
  doc.setFont("helvetica", "bold");
  doc.text(filename || "导出报表", pageW / 2, y, { align: "center" });
  y += 8;
  doc.setFontSize(8);
  doc.setFont("helvetica", "normal");
  doc.text(new Date().toLocaleString("zh-CN"), pageW - margin, y, {
    align: "right",
  });
  y += 6;

  const drawTable = (startY: number, data: unknown[], maxY: number): number => {
    let curY = startY;
    doc.setFontSize(headerSize);
    doc.setFont("helvetica", "bold");
    doc.setFillColor(30, 58, 95);
    doc.setTextColor(255, 255, 255);
    keys.forEach((k, i) => {
      const x = margin + i * (colW + colGap);
      doc.rect(x, curY, colW, rowH, "F");
      doc.text(k, x + 0.5, curY + rowH - 1.5);
    });
    curY += rowH;
    doc.setFontSize(fontSize);
    doc.setFont("helvetica", "normal");
    for (let r = 0; r < data.length; r++) {
      if (curY + rowH > maxY) {
        doc.addPage();
        curY = margin + 10;
        doc.setFontSize(headerSize);
        doc.setFont("helvetica", "bold");
        doc.setFillColor(30, 58, 95);
        doc.setTextColor(255, 255, 255);
        keys.forEach((k, i) => {
          const x = margin + i * (colW + colGap);
          doc.rect(x, curY, colW, rowH, "F");
          doc.text(k, x + 0.5, curY + rowH - 1.5);
        });
        curY += rowH;
        doc.setFontSize(fontSize);
        doc.setFont("helvetica", "normal");
        doc.setTextColor(0, 0, 0);
      }
      const row = data[r];
      const bg: [number, number, number] =
        r % 2 === 0 ? [255, 255, 255] : [248, 250, 252];
      keys.forEach((k, i) => {
        const x = margin + i * (colW + colGap);
        doc.setFillColor(...bg);
        doc.rect(x, curY, colW, rowH, "F");
        const cell = rowCell(row, k);
        const val = cell === null || cell === undefined ? "-" : String(cell);
        doc.setTextColor(51, 65, 85);
        doc.text(
          val.substring(0, Math.floor(colW / 1.5)),
          x + 0.5,
          curY + rowH - 1.5,
        );
      });
      curY += rowH;
    }
    return curY;
  };

  doc.setTextColor(0, 0, 0);
  drawTable(y, rows, pageH - margin);
  doc.save(filename + ".pdf");
}

async function exportDOCX(rows: unknown[], filename: string) {
  // [v3.0.6.23-1] docx 按需加载 (真实 .docx, 保持格式不变)
  const {
    Document,
    Packer,
    Paragraph,
    Table,
    TableRow,
    TableCell,
    TextRun,
    WidthType,
    AlignmentType,
  } = await import("docx");
  if (!rows || rows.length === 0) {
    const emptyDoc = new Document({
      sections: [{ children: [new Paragraph("无数据")] }],
    });
    const buffer = await Packer.toBuffer(emptyDoc);
    downloadBlob(
      new Blob([new Uint8Array(buffer)], { type: FORMAT_META.docx.mime }),
      filename + FORMAT_META.docx.ext,
    );
    return;
  }
  const keys = rowKeys(rows);
  const headerCells = keys.map(
    (k) =>
      new TableCell({
        children: [
          new Paragraph({
            children: [new TextRun({ text: k, bold: true, color: "FFFFFF" })],
            alignment: AlignmentType.CENTER,
          }),
        ],
      }),
  );
  const headerRow = new TableRow({ children: headerCells, tableHeader: true });
  const dataRows = rows.map(
    (r) =>
      new TableRow({
        children: keys.map(
          (k) =>
            new TableCell({
              children: [
                new Paragraph({
                  children: [new TextRun(String(rowCell(r, k) ?? ""))],
                }),
              ],
            }),
        ),
      }),
  );
  const table = new Table({
    rows: [headerRow, ...dataRows],
    width: { size: 100, type: WidthType.PERCENTAGE },
  });
  const doc = new Document({
    sections: [
      {
        children: [
          new Paragraph({
            children: [
              new TextRun({
                text: filename || "导出报表",
                bold: true,
                size: 28,
              }),
            ],
            alignment: AlignmentType.CENTER,
          }),
          new Paragraph({
            children: [
              new TextRun({
                text: new Date().toLocaleString("zh-CN"),
                size: 16,
                color: "888888",
              }),
            ],
            alignment: AlignmentType.RIGHT,
          }),
          table,
        ],
      },
    ],
  });
  const buffer = await Packer.toBuffer(doc);
  downloadBlob(
    new Blob([new Uint8Array(buffer)], { type: FORMAT_META.docx.mime }),
    filename + FORMAT_META.docx.ext,
  );
}

export function ExportButton({
  data,
  filename = "export",
  formats = ["csv", "json"],
  label = "导出",
  size = "middle",
  disabled,
  ariaLabel,
  onBeforeExport,
  onExport,
}: ExportButtonProps) {
  const [open, setOpen] = useState(false);

  const handleExport = async (fmt: ExportFormat) => {
    setOpen(false);
    let rows = typeof data === "function" ? data() : data;
    if (onBeforeExport) rows = onBeforeExport(rows);
    if (onExport) onExport(fmt, rows);
    if (fmt === "csv") {
      downloadBlob(
        new Blob([toCSV(rows)], { type: FORMAT_META.csv.mime }),
        filename + FORMAT_META.csv.ext,
      );
    } else if (fmt === "json") {
      downloadBlob(
        new Blob([JSON.stringify(rows, null, 2)], {
          type: FORMAT_META.json.mime,
        }),
        filename + FORMAT_META.json.ext,
      );
    } else if (fmt === "xlsx") {
      await exportXLSX(rows, filename);
    } else if (fmt === "pdf") {
      await exportPDF(rows, filename);
    } else if (fmt === "docx") {
      await exportDOCX(rows, filename);
    }
  };

  const padding =
    size === "small" ? "4px 10px" : size === "large" ? "8px 18px" : "6px 14px";
  const fSize = size === "small" ? 12 : size === "large" ? 14 : 13;

  return (
    <div style={{ position: "relative", display: "inline-block" }}>
      <button
        type="button"
        disabled={disabled}
        aria-label={ariaLabel || label}
        onClick={() => setOpen(!open)}
        style={{
          padding,
          fontSize: fSize,
          fontWeight: 600,
          background: "var(--bg-card)",
          color: "var(--color-primary-800)",
          border: "1px solid var(--border-color)",
          borderRadius: 6,
          cursor: disabled ? "not-allowed" : "pointer",
          display: "inline-flex",
          alignItems: "center",
          gap: 6,
          opacity: disabled ? 0.5 : 1,
        }}
      >
        <Download size={14} />
        {label}
      </button>
      {open && (
        <div
          role="menu"
          style={{
            position: "absolute",
            top: "calc(100% + 4px)",
            right: 0,
            background: "var(--bg-card)",
            border: "1px solid var(--border-color)",
            borderRadius: 8,
            boxShadow: "0 4px 16px rgba(0,0,0,0.12)",
            padding: "var(--space-1, 4px)",
            minWidth: 140,
            zIndex: 200,
          }}
        >
          {formats.map((fmt) => {
            const meta = FORMAT_META[fmt];
            return (
              <button
                key={fmt}
                role="menuitem"
                onClick={() => handleExport(fmt)}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "var(--space-2, 8px)",
                  width: "100%",
                  padding: "8px 12px",
                  background: "transparent",
                  border: "none",
                  borderRadius: 4,
                  cursor: "pointer",
                  fontSize: 12,
                  color: "#1e293b",
                  textAlign: "left",
                }}
                onMouseEnter={(e) =>
                  (e.currentTarget.style.background = "#f1f5f9")
                }
                onMouseLeave={(e) =>
                  (e.currentTarget.style.background = "transparent")
                }
              >
                {meta.icon}
                导出为 {meta.label}
              </button>
            );
          })}
        </div>
      )}
      {open && (
        <div
          role="presentation"
          style={{ position: "fixed", inset: 0, zIndex: 99 }}
          onClick={() => setOpen(false)}
        />
      )}
    </div>
  );
}

export default ExportButton;
