// [v3.0.6.19-2] 报告打印内容: 行内 / 批量共用, 字段取报告真实数据。
import { t } from "../../../i18n/appI18n";
import { escapeHtml as esc } from "../../../utils/printDocument";

export interface ReportPrintFields {
  reportId?: string;
  patientName?: string;
  modality?: string;
  bodyPart?: string;
  examItemName?: string;
  reportDoctorName?: string;
  auditorName?: string;
  createdTime?: string;
  signedTime?: string;
  publishedTime?: string;
  examFindings?: string;
  findings?: string;
  impression?: string;
  diagnosis?: string;
  recommendations?: string;
}

const meta = (label: string, value: unknown): string =>
  `<div class="print-meta-item"><b>${esc(label)}</b><span>${esc(value) || "-"}</span></div>`;

export function buildReportPrintHtml(report: ReportPrintFields): string {
  const findings = report.findings || report.examFindings || "";
  const impression = report.impression || report.diagnosis || "";
  const recommendations = report.recommendations ?? "";
  const empty = esc(t("reportPage.print.empty"));
  return [
    `<div class="print-org">${esc(t("reportPage.printHospital"))}</div>`,
    `<div class="print-sub">${esc(t("reportPage.printSubtitle"))}</div>`,
    `<div class="print-title">${esc(t("reportPage.printTitle"))}</div>`,
    `<div class="print-meta">`,
    meta(t("reportPage.print.patient"), report.patientName),
    meta(t("reportPage.print.reportId"), report.reportId),
    meta(
      t("reportPage.print.exam"),
      [report.modality, report.bodyPart].filter(Boolean).join(" · "),
    ),
    meta(t("reportPage.print.examItem"), report.examItemName),
    meta(
      t("reportPage.print.reportDoctor"),
      [report.reportDoctorName, report.auditorName].filter(Boolean).join(" / "),
    ),
    meta(
      t("reportPage.print.createdAt"),
      report.createdTime ?? report.signedTime ?? report.publishedTime,
    ),
    `</div>`,
    `<div class="print-sec">${esc(t("reportPage.print.findings"))}</div>`,
    `<div class="print-body">${esc(findings) || empty}</div>`,
    `<div class="print-sec">${esc(t("reportPage.print.impression"))}</div>`,
    `<div class="print-body">${esc(impression) || empty}</div>`,
    recommendations
      ? `<div class="print-sec">${esc(t("reportPage.print.recommendations"))}</div><div class="print-body">${esc(recommendations)}</div>`
      : "",
    `<div class="print-footer"><span>${esc(t("reportPage.print.printedAt"))} ${esc(new Date().toLocaleString())}</span><span>${esc(t("reportPage.print.disclaimer"))}</span></div>`,
  ].join("");
}

export default buildReportPrintHtml;
