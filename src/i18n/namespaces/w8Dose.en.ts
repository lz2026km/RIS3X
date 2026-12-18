// [v3.0.6.27-1] 由 w8Dose.ts 拆分: en 命名空间字典, 仅在切换 en-US 时懒加载。
export default {
  en: {
    "w8Dose.demoBadge": "Demo data",
    "w8Dose.sourceApi": "Source: API",
    "w8Dose.sourceDemo": "Source: demo data",
    "w8Dose.staffDemo":
      "Demo data: rdsrApi /rdsr/staff unavailable or empty; staff dose is locally simulated",
    "w8Dose.controlDemo":
      "Demo data: control chart derived from /rdsr/stats trend; falls back to local simulation",
    "w8Dose.breastDemo":
      "Demo data: rdsrApi /rdsr/breast unavailable or empty; AGD records are locally simulated",
    "w8Dose.pediatricProtocolDemo":
      "Demo data: derived from /rdsr/pediatric; falls back to local simulation",
    "w8Dose.deviceHistoryDemo": "Demo data (simulated 7-day history)",
    "w8Dose.doseTrackDemo":
      "Demo data: /rdsr/overview unavailable or empty; trends are locally simulated",
    "w8Dose.benchmarkDemo":
      "Demo data: benchmarkApi unavailable or empty; charts are locally simulated",
    "w8Dose.dicomLocalParse":
      "API unavailable; fell back to local DICOM parsing (reads CTDIvol/DLP from the file)",
  },
};
