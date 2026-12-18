// [v3.0.6.27-1] 由 secondaryI18nF.ts 拆分: en 命名空间字典, 仅在切换 en-US 时懒加载。
export default {
  en: {
    // ---- BenchmarkPageV2 ----
    "secondaryF.benchmark.title": "Report YoY & MoM Analysis",
    "secondaryF.benchmark.subtitle":
      "Cross-site comparison · Metric matrix · Trend analysis",
    "secondaryF.benchmark.siteHeader": "Site",
    "secondaryF.benchmark.metricExamCount": "Exam Volume",
    "secondaryF.benchmark.metricPositiveRate": "Positive Rate",
    "secondaryF.benchmark.metricGradeARate": "Grade-A Image Rate",
    "secondaryF.benchmark.metricReportOntimeRate": "Report On-time Rate",
    "secondaryF.benchmark.metricCriticalClosedRate":
      "Critical Value Closure Rate",
    "secondaryF.benchmark.compareLoadFailed": "Failed to load comparison data",
    "secondaryF.benchmark.crossSiteLoadFailed":
      "Failed to load cross-site comparison",
    "secondaryF.benchmark.siteSelect": "Select sites:",
    "secondaryF.benchmark.crossSiteMatrix": "Cross-site Comparison Matrix",
    "secondaryF.benchmark.exportExcel": "Export Excel",
    "secondaryF.benchmark.best": "Best",
    "secondaryF.benchmark.worst": "Worst",
    "secondaryF.benchmark.unitCase": "cases",
    "secondaryF.benchmark.kpiTotalExams": "Total Exams",
    "secondaryF.benchmark.kpiPositiveRate": "Positive Rate",
    "secondaryF.benchmark.kpiGradeARate": "Grade-A Rate",
    "secondaryF.benchmark.kpiReportOntimeRate": "Report On-time Rate",
    "secondaryF.benchmark.kpiCriticalClosedRate": "Critical Closure Rate",

    // ---- TatDashboardPage ----
    "secondaryF.tat.levelExcellent": "Excellent (≤15min)",
    "secondaryF.tat.levelNormal": "Normal (15-30min)",
    "secondaryF.tat.levelWarning": "Warning (30-60min)",
    "secondaryF.tat.levelCritical": "Overdue (>60min)",
    "secondaryF.tat.csvModalityHeader":
      "Modality,Exams,Reports,Avg TAT (min),On-time Rate (%)",
    "secondaryF.tat.csvDoctorHeader":
      "Doctor,Exams,Avg TAT (min),On-time Rate (%)",
    "secondaryF.tat.exportFileName": "TAT-Report_{{date}}.csv",
    "secondaryF.tat.exportLocalDone":
      "Exported TAT data for {{modalities}} modalities + {{doctors}} doctors",
    "secondaryF.tat.exportApiDone": "Exported via /olap/export/csv ({{kb}} KB)",
    "secondaryF.tat.rowFallback": "Row {{index}}",

    // ---- QualityManagementPage ----
    "secondaryF.mammoQc.statusPass": "Pass",
    "secondaryF.mammoQc.statusFail": "Fail",
    "secondaryF.mammoQc.statusRecheck": "Pending Review",
    "secondaryF.mammoQc.evalPassed": "Passed",
    "secondaryF.mammoQc.evalWarned": "Warning",
    "secondaryF.mammoQc.evalFailed": "Failed",
    "secondaryF.mammoQc.csvHeader":
      "Patient,Modality,Technologist,Date,Score,Result,Issue",
    "secondaryF.mammoQc.exportFileName":
      "Mammography-Quality-Report-{{date}}.csv",
    "secondaryF.mammoQc.scoreUnit": "pts",
    "secondaryF.mammoQc.recordUnit": "records",
    "secondaryF.mammoQc.ruleCategoryDose": "Dose",
    "secondaryF.mammoQc.ruleCategoryExposure": "Exposure Quality",

    // ---- DepartmentOperationsPage ----
    "secondaryF.deptOps.stIdle": "Idle",
    "secondaryF.deptOps.stInUse": "In Use",
    "secondaryF.deptOps.stMaintenance": "Maintenance",
    "secondaryF.deptOps.stWaiting": "Waiting",
    "secondaryF.deptOps.stDone": "Completed",
    "secondaryF.deptOps.stCheckedIn": "Checked In",
    "secondaryF.deptOps.stExamining": "Examining",
    "secondaryF.deptOps.roleDirector": "Chief Physician",
    "secondaryF.deptOps.roleAttending": "Attending Physician",
    "secondaryF.deptOps.roleTech": "Technologist",
    "secondaryF.deptOps.roleNurse": "Nurse",
    "secondaryF.deptOps.shiftMorning": "Morning",
    "secondaryF.deptOps.shiftAfternoon": "Afternoon",
    "secondaryF.deptOps.dutyOn": "On Duty",
    "secondaryF.deptOps.focusDiagnosis": "Diagnosis",
    "secondaryF.deptOps.focusMgScan": "MG Scan",
    "secondaryF.deptOps.focusTomo": "TOMO",
    "secondaryF.deptOps.focusUltrasound": "Ultrasound",
    "secondaryF.deptOps.focusInjection": "Injection",
    "secondaryF.deptOps.unassigned": "Unassigned",

    // ---- BreastSpecialtyPage / shared ----
    "secondaryF.common.close": "Close",
    "secondaryF.breast.dbtRealtime": "dbtApi live ({{count}} studies)",
    "secondaryF.breast.cadStepDesc":
      "Density classification, lesion detection (AI detected {{count}} cases)",

    // ---- TeleConsultPage ----
    "secondaryF.eyeTele.sessionEnded": "Session {{id}} ended",
    "secondaryF.eyeTele.streamEstablished":
      "Remote stream established: {{endpoint}}",
    "secondaryF.eyeTele.micToggle": "Toggle microphone",
    "secondaryF.eyeTele.cameraToggle": "Toggle camera",
    "secondaryF.eyeTele.recordToggle": "Toggle recording",

    // ---- ToricPlannerPage ----
    "secondaryF.eyeToric.iolSa60at": "Alcon AcrySof SA60AT (Monofocal)",
    "secondaryF.eyeToric.iolTecnis1pc": "J&J TECNIS 1-Piece (Monofocal)",
    "secondaryF.eyeToric.iolCtLucia": "Zeiss CT-LUCIA (Monofocal)",
    "secondaryF.eyeToric.iolPanOptix": "Alcon PanOptix (Trifocal)",
    "secondaryF.eyeToric.iolSymfony": "J&J TECNIS Symfony (EDOF)",
    "secondaryF.eyeToric.formulaBarrett": "Barrett Universal II (Real)",
    "secondaryF.eyeToric.formulaKane": "Kane (Modern)",
    "secondaryF.eyeToric.formulaHillRbf": "Hill-RBF 2.0 (RBF Neural Network)",
    "secondaryF.eyeToric.calcFailed": "Calculation failed: {{msg}}",
    "secondaryF.eyeToric.toricPlanFailed": "Toric planning failed: {{msg}}",
    "secondaryF.eyeToric.predictFailed": "Prediction failed: {{msg}}",

    // ---- AiDraftPage ----
    "secondaryF.aiDraft.accept": "Accept",
    "secondaryF.aiDraft.edit": "Edit",

    // ---- DentalBillingPage ----
    "secondaryF.dentalBilling.printDocTitle": "Invoice Print - {{id}}",
    "secondaryF.dentalBilling.printHeading": "Dental Clinic Charge Slip",
    "secondaryF.dentalBilling.printMeta": "No.: {{id}} &nbsp; Date: {{date}}",
    "secondaryF.dentalBilling.printPatient":
      "Patient: {{patient}} &nbsp; Status: {{status}}",
    "secondaryF.dentalBilling.statusPaid": "Paid",
    "secondaryF.dentalBilling.statusUnpaid": "Unpaid",
    "secondaryF.dentalBilling.printColItem": "Item",
    "secondaryF.dentalBilling.printColQty": "Qty",
    "secondaryF.dentalBilling.printColUnitPrice": "Unit Price",
    "secondaryF.dentalBilling.printColSubtotal": "Subtotal",
    "secondaryF.dentalBilling.printNoDetail": "No details",
    "secondaryF.dentalBilling.printTotals":
      "Total: ¥{{total}} &nbsp; Insurance: ¥{{insurance}} &nbsp; Self-pay: ¥{{selfPay}}",
    "secondaryF.dentalBilling.printSent": "Print job sent: {{id}}",
    "secondaryF.dentalBilling.wechatPayFailed": "WeChat Pay failed: {{msg}}",
    "secondaryF.dentalBilling.chargeError": "Charge error: {{msg}}",
    "secondaryF.dentalBilling.insuranceClassA": "Class A",
    "secondaryF.dentalBilling.insuranceClassB": "Class B",

    // ---- TeleConferencePage ----
    "secondaryF.teleConf.unknownPatient": "Unknown patient",
    "secondaryF.teleConf.examFallback": "Imaging exam",
    "secondaryF.teleConf.signalSent": "Signal sent",
    "secondaryF.teleConf.signalSendFailed": "Failed to send signal",
    "secondaryF.teleConf.sourceApi": "Source: patient/exam API",
    "secondaryF.teleConf.sourceDemo": "Demo data",
    "secondaryF.teleConf.hostLabel": "Host: {{name}}",
    "secondaryF.teleConf.guestLabel": "Guest: {{name}}",
    "secondaryF.teleConf.waitingGuest": "Waiting for guest...",
    "secondaryF.teleConf.signalCount": "Signals {{count}}",
    "secondaryF.teleConf.sendSignal": "Send signal",

    // ---- Viewer tool labels (RealDicomViewerPage / DentalViewerPage) ----
    "secondaryF.viewer.zoomIn": "Zoom in",
    "secondaryF.viewer.zoomOut": "Zoom out",
    "secondaryF.viewer.rotateCcw": "Rotate counterclockwise",
    "secondaryF.viewer.prevPage": "Previous page",
    "secondaryF.viewer.nextPage": "Next page",
  },
};
