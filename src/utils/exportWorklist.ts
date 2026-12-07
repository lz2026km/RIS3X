// [v3.0.6.18-5A] 工作列表真实 CSV 导出: 复用 exportRowsToCsv (前端生成, 无需后端端点)
import { getCurrentLocale, t } from "../i18n/appI18n";
import type { RadiologyExam } from "../types";
import { displayExamStatus, normalizeExamStatus } from "./statusMaps";
import { exportRowsToCsv } from "./exportRowsToCsv";

export type WorklistExportRow = Record<string, string | number>;

const statusLabel = (status: string): string =>
  getCurrentLocale() === "zh-CN"
    ? displayExamStatus(status)
    : normalizeExamStatus(status);

export function buildWorklistExportRows(
  exams: readonly RadiologyExam[],
): WorklistExportRow[] {
  return exams.map((exam) => ({
    [t("worklistActions.export.col.patientName")]: exam.patientName ?? "",
    [t("worklistActions.export.col.patientId")]: exam.patientId ?? "",
    [t("worklistActions.export.col.accessionNumber")]:
      exam.accessionNumber ?? "",
    [t("worklistActions.export.col.modality")]: exam.modality ?? "",
    [t("worklistActions.export.col.bodyPart")]: exam.bodyPart ?? "",
    [t("worklistActions.export.col.status")]: statusLabel(exam.status),
    [t("worklistActions.export.col.priority")]: exam.priority ?? "",
    [t("worklistActions.export.col.device")]: exam.deviceName ?? "",
    [t("worklistActions.export.col.room")]: exam.roomName ?? exam.roomId ?? "",
    [t("worklistActions.export.col.examDate")]: exam.examDate ?? "",
    [t("worklistActions.export.col.examTime")]:
      exam.examTime ?? exam.scheduledTime ?? "",
    [t("worklistActions.export.col.patientType")]: exam.patientType ?? "",
    [t("worklistActions.export.col.gender")]: exam.gender ?? "",
    [t("worklistActions.export.col.age")]: Number.isFinite(exam.age)
      ? exam.age
      : 0,
    [t("worklistActions.export.col.radiologist")]:
      exam.radiologistName ?? exam.radiologistId ?? "",
    [t("worklistActions.export.col.referringDoctor")]:
      exam.referringDoctorName ?? exam.technologistName ?? "",
    [t("worklistActions.export.col.images")]: exam.imagesAcquired ?? 0,
    [t("worklistActions.export.col.createdAt")]: exam.createdTime ?? "",
  }));
}

export function exportWorklistToCsv(
  exams: readonly RadiologyExam[],
  fileName = t("worklistActions.export.fileName"),
): number {
  if (!exams || exams.length === 0) return 0;
  exportRowsToCsv(buildWorklistExportRows(exams), fileName);
  return exams.length;
}

export default exportWorklistToCsv;
