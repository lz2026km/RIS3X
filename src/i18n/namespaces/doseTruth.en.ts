// [v3.0.6.27-1] 由 doseTruth.ts 拆分: en 命名空间字典, 仅在切换 en-US 时懒加载。
export default {
  en: {
    "doseTruth.dicomInput": "DICOM JSON (RDSR dataset)",
    "doseTruth.dicomPlaceholder":
      'Paste real DICOM JSON, e.g. {"BodyPartExamined":"CHEST","CTDIvol":12.5,"DLP":320}',
    "doseTruth.dicomRequired":
      "Provide DICOM JSON first; no dose record is generated without input",
    "doseTruth.dicomInvalid":
      "Invalid DICOM JSON: expected a non-empty JSON object",
    "doseTruth.parseFailed": "RDSR parsing failed",
    "doseTruth.warnings": "Missing fields",
    "doseTruth.sourceRdsr": "Source: RDSR (DICOM)",
    "doseTruth.sourceManual": "Source: manual entry",
    "doseTruth.sourceUnknown": "Source: unknown",
    "doseTruth.noBaseline": "No DRL baseline",
    "doseTruth.agd": "AGD (average glandular dose)",
    "doseTruth.dap": "DAP (dose area product)",
    "doseTruth.metric": "Metric",
    "doseTruth.demoBadge": "Demo data",
    "doseTruth.realData": "Real data",
  },
};
