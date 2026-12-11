// [v3.0.6.19-2] 统一表格导出: exceljs 真实 .xlsx + CSV 兜底。
// [v3.0.6.23-1] exceljs 改为运行时动态 import, 不进入首屏静态依赖图。

export interface ExportTableInput {
  fileName: string;
  sheetName?: string;
  headers: ReadonlyArray<string>;
  rows: ReadonlyArray<ReadonlyArray<unknown>>;
  columnWidths?: ReadonlyArray<number>;
}

export type ExportTableResult =
  | { ok: true; rows: number; format: "xlsx" | "csv" }
  | { ok: false; reason: "empty" | "error" };

const XLSX_MIME =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

const sanitizeFileName = (name: string): string =>
  name.replace(/[\\/:*?"<>|]+/g, "_").trim() || "export";

const sanitizeSheetName = (name: string): string =>
  name.replace(/[\\/*?:[\]]+/g, "_").slice(0, 31) || "Sheet1";

const toCellValue = (value: unknown): string | number | boolean => {
  if (value === null || value === undefined) return "";
  if (typeof value === "number" || typeof value === "boolean") return value;
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
};

function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function exportTableToXlsx(
  input: ExportTableInput,
): Promise<ExportTableResult> {
  if (input.rows.length === 0) return { ok: false, reason: "empty" };
  try {
    // [v3.0.6.23-1] exceljs 按需加载 (真实 .xlsx, 保持格式不变)
    const { default: ExcelJS } = await import("exceljs");
    const workbook = new ExcelJS.Workbook();
    workbook.creator = "G005 RIS";
    workbook.created = new Date();
    const worksheet = workbook.addWorksheet(
      sanitizeSheetName(input.sheetName ?? input.fileName),
    );
    worksheet.columns = input.headers.map((header, index) => ({
      header,
      key: `col${index}`,
      width:
        input.columnWidths?.[index] ??
        Math.min(42, Math.max(12, String(header).length * 2 + 8)),
    }));
    const headerRow = worksheet.getRow(1);
    headerRow.height = 22;
    headerRow.font = { bold: true };
    headerRow.alignment = { horizontal: "center", vertical: "middle" };
    headerRow.eachCell((cell) => {
      cell.border = { bottom: { style: "thin" } };
    });
    input.rows.forEach((row) => {
      worksheet.addRow(row.map(toCellValue));
    });
    worksheet.views = [{ state: "frozen", ySplit: 1 }];
    worksheet.autoFilter = {
      from: { row: 1, column: 1 },
      to: { row: 1, column: Math.max(1, input.headers.length) },
    };
    const buffer = await workbook.xlsx.writeBuffer();
    downloadBlob(
      new Blob([buffer], { type: XLSX_MIME }),
      `${sanitizeFileName(input.fileName)}.xlsx`,
    );
    return { ok: true, rows: input.rows.length, format: "xlsx" };
  } catch {
    return { ok: false, reason: "error" };
  }
}

export function exportTableToCsv(input: ExportTableInput): ExportTableResult {
  if (input.rows.length === 0) return { ok: false, reason: "empty" };
  const esc = (value: unknown): string => {
    const text = String(value ?? "");
    return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const lines = [
    input.headers.map(esc).join(","),
    ...input.rows.map((row) => row.map(esc).join(",")),
  ];
  downloadBlob(
    new Blob(["\uFEFF" + lines.join("\r\n")], {
      type: "text/csv;charset=utf-8",
    }),
    `${sanitizeFileName(input.fileName)}.csv`,
  );
  return { ok: true, rows: input.rows.length, format: "csv" };
}

export default exportTableToXlsx;
