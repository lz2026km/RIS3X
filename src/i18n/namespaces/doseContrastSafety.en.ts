// [v3.0.6.27-1] 由 doseContrastSafety.ts 拆分: en 命名空间字典, 仅在切换 en-US 时懒加载。
export default {
  en: {
    "doseSafety.examSelect": "Linked exam",
    "doseSafety.examSearchPlaceholder":
      "Search patient name / accession / exam ID",
    "doseSafety.examUnlinked":
      "No exam linked: this dose record will not update exam totals",
    "doseSafety.examLinked": "Linked exam {{examId}}",
    "doseSafety.examLoadFailed": "Failed to load exams",
    "doseSafety.examOptional":
      "Optional: linking an exam writes DLP/CTDIvol back to it",
    "contrastSafety.examRequired":
      "No exam linked: open this page from an exam before injecting contrast",
    "contrastSafety.overrideReason":
      "Authorized override reason (missing items only)",
    "contrastSafety.overridePlaceholder":
      "Enter an override reason for the audit trail",
    "contrastSafety.checkFailed":
      "Pre-injection check failed; injection is blocked",
    "contrastSafety.source.db": "server",
    "contrastSafety.source.client": "client claim",
    "contrastSafety.source.missing": "missing",
    "contrastSafety.blocker.ALLERGY_HISTORY_UNVERIFIED":
      "Allergy history unverified; confirm iodinated contrast allergy",
    "contrastSafety.blocker.PREGNANCY_UNKNOWN":
      "Pregnancy status unknown; verify",
    "contrastSafety.blocker.CHECK_REQUIRED":
      "Server-side pre-injection check not completed",
  },
};
