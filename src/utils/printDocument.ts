// [v3.0.6.19-2] 统一打印出口: 隐藏 iframe + 完整 HTML 模板 + 打印 CSS。
// 各页面不再各自 window.print 整页或重复打印同一页。

export interface PrintOptions {
  pageSize?: "A4" | "A5" | "Letter";
  landscape?: boolean;
  margin?: string;
  styles?: string;
  lang?: string;
}

export interface PrintSection {
  title?: string;
  html: string;
}

export function escapeHtml(value: unknown): string {
  return String(value ?? "").replace(
    /[<>&"']/g,
    (ch) =>
      ({
        "<": "&lt;",
        ">": "&gt;",
        "&": "&amp;",
        '"': "&quot;",
        "'": "&#39;",
      })[ch] ?? ch,
  );
}

const BASE_CSS = (pageSize: string, orientation: string, margin: string) => `
@page { size: ${pageSize} ${orientation}; margin: ${margin}; }
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; background: white; color: rgb(17, 24, 39); }
body {
  font-family: "Microsoft YaHei", "PingFang SC", "Segoe UI", sans-serif;
  font-size: 13px;
  line-height: 1.7;
  padding: 0;
}
.print-org { font-size: 20px; font-weight: 700; text-align: center; letter-spacing: 4px; margin: 0 0 4px; }
.print-sub { font-size: 11px; text-align: center; color: rgb(100, 116, 139); margin-bottom: 14px; }
.print-title { font-size: 17px; font-weight: 700; text-align: center; margin: 8px 0 14px; }
.print-sec-title { font-size: 15px; font-weight: 700; margin: 12px 0 6px; }
.print-meta {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 4px 16px;
  border: 1px solid rgb(203, 213, 225);
  border-radius: 6px;
  padding: 10px 14px;
  margin-bottom: 16px;
  font-size: 12px;
}
.print-meta-item { display: flex; gap: 6px; min-width: 0; }
.print-meta-item b { font-weight: 600; white-space: nowrap; color: rgb(71, 85, 105); }
.print-meta-item span { overflow-wrap: anywhere; }
.print-sec {
  font-size: 14px;
  font-weight: 700;
  margin: 14px 0 6px;
  padding-left: 8px;
  border-left: 3px solid rgb(30, 58, 138);
}
.print-body { white-space: pre-wrap; overflow-wrap: anywhere; }
.print-footer {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  margin-top: 28px;
  padding-top: 8px;
  border-top: 1px solid rgb(203, 213, 225);
  font-size: 12px;
  color: rgb(71, 85, 105);
}
.print-empty { color: rgb(100, 116, 139); margin: 8px 0; }
.print-sign { display: flex; justify-content: space-between; gap: 24px; margin-top: 24px; font-size: 14px; }
.print-barcode { font-family: "Courier New", monospace; font-size: 16px; letter-spacing: 2px; margin-top: 6px; }
.print-label-card {
  border: 1px solid rgb(17, 24, 39);
  border-radius: 8px;
  padding: 12px 16px;
  margin-bottom: 12px;
  break-inside: avoid;
  page-break-inside: avoid;
}
.print-label-name { font-size: 18px; font-weight: 700; margin-bottom: 6px; }
.print-label-line { margin: 2px 0; font-size: 12px; }
table.print-table { width: 100%; border-collapse: collapse; margin: 8px 0 16px; }
table.print-table thead { display: table-header-group; }
table.print-table tr { break-inside: avoid; page-break-inside: avoid; }
table.print-table th,
table.print-table td {
  border: 1px solid rgb(148, 163, 184);
  padding: 6px 8px;
  text-align: left;
  vertical-align: top;
  font-size: 12px;
  overflow-wrap: anywhere;
}
table.print-table th { background: rgb(241, 245, 249); font-weight: 700; }
table.print-table tbody tr:nth-child(even) td { background: rgb(248, 250, 252); }
.print-section { break-after: page; page-break-after: always; }
.print-section:last-child { break-after: auto; page-break-after: auto; }
@media print {
  a { color: inherit; text-decoration: none; }
  .print-no-print { display: none !important; }
}
`;

export function buildPrintDocument(
  title: string,
  bodyHtml: string,
  opts: PrintOptions = {},
): string {
  const pageSize = opts.pageSize ?? "A4";
  const orientation = opts.landscape ? "landscape" : "portrait";
  const margin = opts.margin ?? "14mm";
  const lang = opts.lang ?? "zh-CN";
  return `<!doctype html>
<html lang="${escapeHtml(lang)}">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(title)}</title>
<style>${BASE_CSS(pageSize, orientation, margin)}${opts.styles ?? ""}</style>
</head>
<body>${bodyHtml}</body>
</html>`;
}

let printing = false;

export function printHtml(
  title: string,
  bodyHtml: string,
  opts: PrintOptions = {},
): boolean {
  if (typeof document === "undefined") return false;
  if (printing) return false;
  const iframe = document.createElement("iframe");
  iframe.setAttribute("aria-hidden", "true");
  iframe.setAttribute("title", title);
  iframe.style.position = "fixed";
  iframe.style.right = "0";
  iframe.style.bottom = "0";
  iframe.style.width = "0";
  iframe.style.height = "0";
  iframe.style.border = "0";
  document.body.appendChild(iframe);
  const frameWindow = iframe.contentWindow;
  const doc = frameWindow?.document;
  if (!frameWindow || !doc || typeof frameWindow.print !== "function") {
    iframe.remove();
    return false;
  }
  const cleanup = () => {
    printing = false;
    iframe.remove();
  };
  printing = true;
  try {
    doc.open();
    doc.write(buildPrintDocument(title, bodyHtml, opts));
    doc.close();
    window.setTimeout(() => {
      try {
        frameWindow.focus();
        frameWindow.print();
      } finally {
        window.setTimeout(cleanup, 1000);
      }
    }, 150);
    return true;
  } catch {
    cleanup();
    return false;
  }
}

export function printSections(
  title: string,
  sections: ReadonlyArray<PrintSection | string>,
  opts: PrintOptions = {},
): boolean {
  if (!sections || sections.length === 0) return false;
  const body = sections
    .map((entry) => {
      const section = typeof entry === "string" ? { html: entry } : entry;
      const heading = section.title
        ? `<div class="print-sec-title">${escapeHtml(section.title)}</div>`
        : "";
      return `<section class="print-section">${heading}${section.html}</section>`;
    })
    .join("");
  return printHtml(title, body, opts);
}

export function printTableHtml(
  headers: ReadonlyArray<string>,
  rows: ReadonlyArray<ReadonlyArray<unknown>>,
  opts: { emptyText?: string } = {},
): string {
  if (rows.length === 0) {
    return `<p class="print-empty">${escapeHtml(opts.emptyText ?? "")}</p>`;
  }
  const head = headers
    .map((header) => `<th>${escapeHtml(header)}</th>`)
    .join("");
  const body = rows
    .map(
      (row) =>
        `<tr>${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join("")}</tr>`,
    )
    .join("");
  return `<table class="print-table"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`;
}

export function printKeyValueHtml(
  rows: ReadonlyArray<readonly [string, unknown]>,
  opts: { emptyText?: string } = {},
): string {
  if (rows.length === 0) {
    return `<p class="print-empty">${escapeHtml(opts.emptyText ?? "")}</p>`;
  }
  const body = rows
    .map(
      ([label, value]) =>
        `<tr><th>${escapeHtml(label)}</th><td>${escapeHtml(value) || "-"}</td></tr>`,
    )
    .join("");
  return `<table class="print-table"><tbody>${body}</tbody></table>`;
}

export default printHtml;
