// [v3.0.6.27-1] 由 w9ePages.ts 拆分: en 命名空间字典, 仅在切换 en-US 时懒加载。
export default {
  en: {
    // ---- pages/rcm/RevenueAnalysisPage ----
    "w9e.revenueAnalysis.loadFailed":
      "Failed to load revenue data, fell back to demo data",
    "w9e.revenueAnalysis.title": "Revenue Analysis",
    "w9e.revenueAnalysis.sourceApi": "Source: financeApi live",
    "w9e.revenueAnalysis.sourceDemo": "Demo data (API unavailable)",
    "w9e.revenueAnalysis.loading": "Loading...",
    "w9e.revenueAnalysis.exportReport": "Export Report",
    "w9e.revenueAnalysis.fallbackSuffix": " (fell back to demo data)",
    "w9e.revenueAnalysis.csvMonth": "Month",
    "w9e.revenueAnalysis.csvExamVolume": "Exam Volume",
    "w9e.revenueAnalysis.csvDevice": "Device",
    "w9e.revenueAnalysis.monthlyRevenue": "Monthly Revenue (10k CNY)",
    "w9e.revenueAnalysis.monthlyProfit": "Monthly Profit (10k CNY)",
    "w9e.revenueAnalysis.monthlyExams": "Monthly Exams",
    "w9e.revenueAnalysis.avgRevenue": "Avg Revenue per Exam (CNY)",
    "w9e.revenueAnalysis.revenueCapacity": "Revenue per Capita",
    "w9e.revenueAnalysis.momSuffix": "MoM",
    "w9e.revenueAnalysis.tabTrend": "Revenue Trend",
    "w9e.revenueAnalysis.tabModality": "Modality Mix",
    "w9e.revenueAnalysis.tabPayer": "Payer",
    "w9e.revenueAnalysis.tabDoctor": "Physician Ranking",
    "w9e.revenueAnalysis.trendTitle": "Monthly Revenue / Cost / Profit Trend",
    "w9e.revenueAnalysis.trendApiNote":
      "Invoices aggregated monthly · Cost derived from cost-revenue ratio",
    "w9e.revenueAnalysis.demoData": "Demo data",
    "w9e.revenueAnalysis.noMonthlyData": "No monthly revenue data",
    "w9e.revenueAnalysis.revenueWan": "Revenue (10k CNY)",
    "w9e.revenueAnalysis.costWan": "Cost (10k CNY)",
    "w9e.revenueAnalysis.profitWan": "Profit (10k CNY)",
    "w9e.revenueAnalysis.modalityShareTitle": "Revenue Share by Modality",
    "w9e.revenueAnalysis.derivedFromInvoices": "Derived from invoices",
    "w9e.revenueAnalysis.noModalityData": "No modality revenue data",
    "w9e.revenueAnalysis.modalityRevenueTitle": "Revenue by Modality (10k CNY)",
    "w9e.revenueAnalysis.payerTitle": "Payer Revenue Distribution",
    "w9e.revenueAnalysis.payerApiNote":
      "Insurance / self-pay derived from invoices",
    "w9e.revenueAnalysis.noPayerData": "No payer data",
    "w9e.revenueAnalysis.doctorTitle": "Physician Revenue Ranking (10k CNY)",
    "w9e.revenueAnalysis.doctorNote": "Demo data (no physician-dimension API)",
    "w9e.revenueAnalysis.noDoctorData": "No physician revenue data",
    "w9e.revenueAnalysis.exportFileName": "revenue_analysis_report",

    // ---- pages/rcm/CostAccountingPage ----
    "w9e.costAccounting.loadFailed":
      "Failed to load cost data, fell back to demo data",
    "w9e.costAccounting.csvSubject": "Category",
    "w9e.costAccounting.csvBudgetYuan": "Budget (CNY)",
    "w9e.costAccounting.csvActualYuan": "Actual (CNY)",
    "w9e.costAccounting.csvVarianceYuan": "Variance (CNY)",
    "w9e.costAccounting.csvMonth": "Month",
    "w9e.costAccounting.csvVarianceRate": "Variance Rate (%)",
    "w9e.costAccounting.exportFileName": "cost_accounting_report",
    "w9e.costAccounting.title": "Cost Accounting",
    "w9e.costAccounting.exportReport": "Export Report",
    "w9e.costAccounting.monthTotalCost": "Total Cost This Month",
    "w9e.costAccounting.overspend": "Over budget",
    "w9e.costAccounting.laborCostShare": "Labor Cost Share",
    "w9e.costAccounting.materialCostShare": "Material Cost Share",
    "w9e.costAccounting.costRevenueRatio": "Cost-Revenue Ratio",
    "w9e.costAccounting.realtime": "financeApi live",
    "w9e.costAccounting.momDemo": "+2.3% MoM (demo)",
    "w9e.costAccounting.tabOverview": "Cost Overview",
    "w9e.costAccounting.tabModality": "Modality Cost",
    "w9e.costAccounting.tabBudget": "Budget Execution",
    "w9e.costAccounting.compositionTitle": "Cost Composition (10k CNY)",
    "w9e.costAccounting.noCompositionData": "No cost composition data",
    "w9e.costAccounting.budgetVsActual": "Budget vs Actual (CNY)",
    "w9e.costAccounting.modalityTitle":
      "Cost / Revenue / Profit per Exam by Modality (CNY)",
    "w9e.costAccounting.modalityApiNote":
      "Per-exam values derived from financeApi cost / revenue",
    "w9e.costAccounting.noModalityData": "No modality cost data",
    "w9e.costAccounting.costPerExam": "Cost per Exam",
    "w9e.costAccounting.revenuePerExam": "Revenue per Exam",
    "w9e.costAccounting.profitPerExam": "Profit per Exam",
    "w9e.costAccounting.budgetTitle": "Monthly Budget Execution (CNY)",
    "w9e.costAccounting.budgetApiNote":
      "Actual = invoices aggregated monthly; budget = demo-derived",
    "w9e.costAccounting.noBudgetData": "No budget data",
    "w9e.costAccounting.budget": "Budget",
    "w9e.costAccounting.actual": "Actual",
    "w9e.costAccounting.colMonth": "Month",
    "w9e.costAccounting.colVariance": "Variance",
    "w9e.costAccounting.colVarianceRate": "Variance Rate",

    // ---- pages/rcm/AccountsReceivablePage ----
    "w9e.ar.csvHeader":
      "ID,Patient,Exam Item,Exam Date,Payer,Total (CNY),Paid (CNY),Balance (CNY),Due Date,Aging,Status",
    "w9e.ar.exportFileName": "accounts_receivable_report",
    "w9e.ar.payerEmployee": "Insurance (Urban Employee)",
    "w9e.ar.payerResident": "Insurance (Urban-Rural Resident)",
    "w9e.ar.payerCommercial": "Commercial Insurance",
    "w9e.ar.payerSelf": "Self-pay",

    // ---- pages/ops/TechSchedulePage ----
    "w9e.techSchedule.shiftDay": "Day",
    "w9e.techSchedule.shiftNight": "Night",
    "w9e.techSchedule.shiftWeekend": "Weekend",
    "w9e.techSchedule.shiftBackup": "Backup",
    "w9e.techSchedule.statusScheduled": "Scheduled",
    "w9e.techSchedule.statusConfirmed": "Confirmed",
    "w9e.techSchedule.statusSwapped": "Swapped",
    "w9e.techSchedule.statusOnLeave": "On Leave",
    "w9e.techSchedule.createdMsg": "Schedule created: {{name}} {{shift}}",
    "w9e.techSchedule.batchDoneMsg":
      "Batch generation complete: {{count}} schedule(s)",
    "w9e.techSchedule.swapDoneMsg": "Swap succeeded: {{source}} {{target}}",
    "w9e.techSchedule.leaveNeedsCoverMsg":
      "{{name}} is on leave; please arrange coverage",
    "w9e.techSchedule.addScheduleTitle":
      "Add schedule for {{name}} on {{date}}",
    "w9e.techSchedule.detailTitle": "Schedule Detail · {{date}} {{shift}}",
    "w9e.techSchedule.swapModalTitle": "Swap · {{name}} ({{shift}})",
    "w9e.techSchedule.techOption": "{{name}} ({{group}})",

    // ---- components/report/v3/R3.WRITING/FollowupAutoBookPanel ----
    "w9e.followup.toggleAutoMsg":
      "Auto-create enabled: follow-up plans will be generated by rules when the report is submitted for review",
    "w9e.followup.toggleHintMsg":
      "Switched to hint-only: submission shows suggestions only; physicians create plans manually",
    "w9e.followup.unknownPatient": "Unknown patient",
    "w9e.followup.noteText":
      'Report → follow-up auto trigger: {{label}} (matched "{{keyword}}") review on day {{days}}',
    "w9e.followup.createdMsg":
      "Created {{count}} follow-up plan(s), navigating to Follow-up Management",
    "w9e.followup.createFailedRetry":
      "Failed to create follow-up plan, please retry later",
    "w9e.followup.createFailed": "Failed to create follow-up plan",
    "w9e.followup.title": "Suggested Follow-up",
    "w9e.followup.matchTag": "{{rules}} rule(s) matched · {{plans}} plan(s)",
    "w9e.followup.autoModeTip":
      "Auto mode: follow-up plans generated by rules on submission for review",
    "w9e.followup.hintModeTip":
      "Hint-only mode: created manually by physicians (default)",
    "w9e.followup.autoCreate": "Auto-create",
    "w9e.followup.hintOnly": "Hint only",
    "w9e.followup.expand": "Expand",
    "w9e.followup.collapse": "Collapse",
    "w9e.followup.hintAlert":
      'Currently in "hint-only" mode: follow-up plans are not auto-created on submission; use the button below to create manually or enable auto-create',
    "w9e.followup.monthsUnit": "{{count}} mo",
    "w9e.followup.patientLabel": "Patient {{name}}",
    "w9e.followup.missingPatient":
      "This report is missing patient info; cannot create a follow-up plan",
    "w9e.followup.createdCount": "Created {{count}} plan(s)",
    "w9e.followup.createButton": "Create Follow-up Plan",
    "w9e.followup.manage": "Follow-up Management",

    // ---- pages/regional/RegionalReportServiceWire ----
    "w9e.regionalWire.consultationSubmitted": "Consultation request submitted",
    "w9e.regionalWire.consultationSubmitFailed":
      "Failed to submit consultation request",
    "w9e.regionalWire.consultationAccepted": "Accepted consultation {{id}}",
    "w9e.regionalWire.consultationAcceptFailed":
      "Failed to accept consultation",
    "w9e.regionalWire.opinionSubmitted": "Consultation opinion submitted",
    "w9e.regionalWire.opinionSubmitFailed":
      "Failed to submit consultation opinion",
    "w9e.regionalWire.reviewReport": "Report {{reportId}} {{result}}",
    "w9e.regionalWire.approved": "approved",
    "w9e.regionalWire.rejected": "rejected",
    "w9e.regionalWire.reviewFailed": "Failed to review report",
    "w9e.regionalWire.criticalAcknowledged":
      "Critical value {{id}} acknowledged",
    "w9e.regionalWire.criticalAckFailed":
      "Failed to acknowledge critical value",
    "w9e.regionalWire.criticalClosed": "Critical value {{id}} closed",
    "w9e.regionalWire.criticalCloseFailed": "Failed to close critical value",
    "w9e.regionalWire.remoteSubmitted": "Report submitted",
    "w9e.regionalWire.remoteSubmitFailed": "Failed to submit remote report",
    "w9e.regionalWire.syncSuccess": "Data synced",
    "w9e.regionalWire.syncFailed": "Data sync failed",
    "w9e.regionalWire.statsRefreshed": "Statistics refreshed",
    "w9e.regionalWire.statsRefreshFailed": "Failed to refresh statistics",
    "w9e.regionalWire.exportSuccess": "{{type}} records exported",
    "w9e.regionalWire.exportFailed": "Export failed",
    "w9e.regionalWire.noBackend":
      "Demo build is not wired to the backend: this action was not executed",

    // ---- pages/regional/RegionalReportList ----
    "w9e.regionalReportList.filterAll": "All",
    "w9e.regionalReportList.filterTertiary": "Tertiary Hospital",
    "w9e.regionalReportList.filterSecondary": "Secondary Hospital",
    "w9e.regionalReportList.filterPrimary": "Primary Hospital",
    "w9e.regionalReportList.filterPending": "Pending Review",
    "w9e.regionalReportList.priorityNormal": "Normal",
    "w9e.regionalReportList.priorityUrgent": "Urgent",
    "w9e.regionalReportList.priorityImmediate": "Immediate",
    "w9e.regionalReportList.applySubmittedId":
      "Consultation request submitted: {{id}}",
    "w9e.regionalReportList.submitFailedPrefix": "Submit failed: ",
    "w9e.regionalReportList.apiUnavailable": "API unavailable",
    "w9e.regionalReportList.genderMale": "Male",
    "w9e.regionalReportList.genderFemale": "Female",
    "w9e.regionalReportList.modalityUltrasound": "Ultrasound",
    "w9e.regionalReportList.modalityGi": "GI",
    "w9e.regionalReportList.newPatient": "New Patient",
    "w9e.regionalReportList.currentUser": "Current User",

    // ---- components/v3/stats/RealtimeOpsDashboard ----
    "w9e.realtimeOps.snapshotUpdate": "Ops snapshot update",
    "w9e.realtimeOps.snapshotDesc":
      "Today's exams {{exams}} · reports {{reports}} · criticals {{criticals}}",
    "w9e.realtimeOps.onlineUsers": "Online Users",
    "w9e.realtimeOps.realtimePush": "Realtime push",
    "w9e.realtimeOps.pollingMode": "Polling mode",
    "w9e.realtimeOps.examsLastHour": "Exams (1h)",
    "w9e.realtimeOps.reportsLastHour": "Reports (1h)",
    "w9e.realtimeOps.criticalsLastHour": "Criticals (1h)",
    "w9e.realtimeOps.deviceOnlineRate": "Device Online Rate",
    "w9e.realtimeOps.deviceBusy": "Devices in Use",
    "w9e.realtimeOps.avgUtilization": "Avg Utilization",
    "w9e.realtimeOps.systemErrorsLastHour": "System Errors (1h)",
    "w9e.realtimeOps.eventStream": "Realtime Event Stream",
    "w9e.realtimeOps.realtime": "Realtime",
    "w9e.realtimeOps.noData": "No data",
    "w9e.realtimeOps.deviceStatus": "Device Status",
    "w9e.realtimeOps.patientLabel": "Patient: {{name}}",
    "w9e.realtimeOps.queueLabel": "Queue: {{count}}",
    "w9e.realtimeOps.eventDistribution": "Event Distribution",
    "w9e.realtimeOps.noEventData": "No event data",
    "w9e.realtimeOps.deviceUtilization": "Device Utilization",
    "w9e.realtimeOps.noDeviceData": "No device data",
    "w9e.realtimeOps.systemStatus": "System Status",
    "w9e.realtimeOps.database": "Database",
    "w9e.realtimeOps.dicomGateway": "DICOM Gateway",
    "w9e.realtimeOps.hl7Engine": "HL7 Engine",
    "w9e.realtimeOps.messageQueue": "Message Queue",
    "w9e.realtimeOps.aiService": "AI Service",
    "w9e.realtimeOps.cache": "Cache",
    "w9e.realtimeOps.normal": "Healthy",
    "w9e.realtimeOps.running": "Running",
    "w9e.realtimeOps.cacheHitRate": "Hit rate 92%",

    // ---- components/report/v3/R3.QUALITY/CriticalEscalationV2 ----
    "w9e.criticalEscalationV2.autoEscalatedMsg":
      "{{id}}: timeout at the current level without confirmation; auto-escalated to {{level}}",
    "w9e.criticalEscalationV2.escalatedMsg": "{{id}} escalated to {{level}}",
    "w9e.criticalEscalationV2.closedMsg": "{{id}} closed",
    "w9e.criticalEscalationV2.confirmedMsg": "{{id}} confirmed at {{level}}",
    "w9e.criticalEscalationV2.escalatedTimesSuffix": " (escalated ×{{count}})",
    "w9e.criticalEscalationV2.confirmTitle": "Confirm Critical Value · {{id}}",
    "w9e.criticalEscalationV2.staircaseTitle": "Escalation Staircase · {{id}}",
    "w9e.criticalEscalationV2.statusCurrent":
      "Status: {{status}} · Current {{current}}",

    // ---- components/report/v3/R3.QUALITY/ReportQcV2Panel ----
    "w9e.reportQcV2.taskCreated": "QC task {{id}} created",
    "w9e.reportQcV2.scoreDone":
      "Scoring complete: {{score}} pts · Grade {{grade}} (model {{model}})",
    "w9e.reportQcV2.taskHistoryTitle": "Task {{id}} · Transition History",
    "w9e.reportQcV2.reviewTitle": "{{round}} · {{id}}",
    "w9e.reportQcV2.firstReviewRound": "First Review",
    "w9e.reportQcV2.secondReviewRound": "Second Review (Dual)",

    // ---- components/report/v3/R3.WRITING/SectionTemplateEngine ----
    "w9e.sectionTemplateEngine.paraN": "Paragraph {{n}}",
    "w9e.sectionTemplateEngine.structuredParagraph": "Structured Paragraph",
    "w9e.sectionTemplateEngine.levelExact": "Exact",
    "w9e.sectionTemplateEngine.levelModality": "Modality",
    "w9e.sectionTemplateEngine.levelBodyPart": "Body Part",
    "w9e.sectionTemplateEngine.noTemplateForModality":
      "No section template for the current modality/body part; create one in the template library or switch templates",
    "w9e.sectionTemplateEngine.loadFailed": "Failed to load section templates",
    "w9e.sectionTemplateEngine.emptyParagraph": "(empty paragraph)",
    "w9e.sectionTemplateEngine.unresolvedVar": "Unrecognized variable",
    "w9e.sectionTemplateEngine.title": "Template Section Tree",
    "w9e.sectionTemplateEngine.matchTag": "Matched by {{mod}} / {{bp}}",
    "w9e.sectionTemplateEngine.footerSummary":
      "{{sections}} sections · {{chars}} chars",
    "w9e.sectionTemplateEngine.unresolvedSummary":
      "{{count}} unrecognized variable(s) (kept as-is; edit manually)",
    "w9e.sectionTemplateEngine.cancel": "Cancel",
    "w9e.sectionTemplateEngine.applyAll": "Fill Editor",
    "w9e.sectionTemplateEngine.matching": "Matching section templates…",
    "w9e.sectionTemplateEngine.noMatchHint":
      'No matching section templates — create one in the template library (save type "Section")',
    "w9e.sectionTemplateEngine.previewNote":
      "Preview shows interpolated variables: variables from the current report context are filled automatically; unrecognized placeholders are kept as-is",
    "w9e.sectionTemplateEngine.noSections":
      "This template has no generatable sections",
    "w9e.sectionTemplateEngine.varHint":
      "Template variables: {{vars}} (auto-filled on insert)",
    "w9e.sectionTemplateEngine.recentUsed":
      "Recently used (by updated time, top 5)",
    "w9e.sectionTemplateEngine.matchedGroup": "Matched by modality / body part",

    // ---- components/report/v3/R3.WRITING/AiLesionAutoInjector ----
    "w9e.aiInjector.insertedOne": 'Inserted "{{label}}" into the report editor',
    "w9e.aiInjector.noPending": "No AI findings pending adoption",
    "w9e.aiInjector.insertedCount":
      "Inserted {{count}} AI finding(s) into the report editor",
    "w9e.aiInjector.ignoredAll": "Ignored all AI findings",
    "w9e.aiInjector.title": "One-click AI Finding Insert",
    "w9e.aiInjector.targetReport": "Target report: {{id}}",
    "w9e.aiInjector.insertAll": "Insert All ({{count}})",
    "w9e.aiInjector.ignoreAll": "Ignore All",
    "w9e.aiInjector.cacheAlert":
      "The image viewer cached {{count}} AI finding(s) — adopt one by one into the report body, or insert all at once (via the insertHtml channel)",
    "w9e.aiInjector.allHandled": "All findings handled",
    "w9e.aiInjector.confidence": "Confidence {{value}}%",
    "w9e.aiInjector.riskLabel": "Risk: ",
    "w9e.aiInjector.insertOneTip":
      "Insert this AI finding into the report editor",
    "w9e.aiInjector.ignoreOneTip": "Ignore this finding",

    // ---- components/report/v3/R3.WRITING/ImageAnchor ----
    "w9e.imageAnchor.catFinding": "Finding",
    "w9e.imageAnchor.catLesion": "Lesion",
    "w9e.imageAnchor.catOrgan": "Organ",
    "w9e.imageAnchor.catMeasurement": "Measurement",
    "w9e.imageAnchor.catCritical": "Critical",
    "w9e.imageAnchor.catReference": "Reference",
    "w9e.imageAnchor.catComparison": "Comparison",
    "w9e.imageAnchor.toolArrow": "Arrow",
    "w9e.imageAnchor.toolRectangle": "Rectangle",
    "w9e.imageAnchor.toolEllipse": "Ellipse",
    "w9e.imageAnchor.toolArrowDown": "Down Arrow",
    "w9e.imageAnchor.toolPen": "Pen",
    "w9e.imageAnchor.toolText": "Text",
    "w9e.imageAnchor.toolCobbAngle": "Cobb Angle",
    "w9e.imageAnchor.toolLength": "Length",
    "w9e.imageAnchor.toolArea": "Area",
    "w9e.imageAnchor.toolVolume": "Volume",
    "w9e.imageAnchor.toolHU": "HU Measurement",
    "w9e.imageAnchor.pinned": "Pinned",
    "w9e.imageAnchor.inserted": "Inserted into report",
    "w9e.imageAnchor.uploaded": "Uploaded {{name}}",
    "w9e.imageAnchor.title": "Image Anchoring",
    "w9e.imageAnchor.countTag": "{{count}}",
    "w9e.imageAnchor.keyTag": "Key {{count}}",
    "w9e.imageAnchor.onlyKeyTip": "Show key images only",
    "w9e.imageAnchor.upload": "Upload",
    "w9e.imageAnchor.toolSelect": "Select",
    "w9e.imageAnchor.toolCircleTip": "Circle",
    "w9e.imageAnchor.toolLineTip": "Line / Distance",
    "w9e.imageAnchor.toolTextTip": "Text",
    "w9e.imageAnchor.frameSingle": "Single Frame",
    "w9e.imageAnchor.frameCine": "Cine",
    "w9e.imageAnchor.keyImage": "Key Image",
    "w9e.imageAnchor.cineFrame": "Frame {{frame}}/60",
    "w9e.imageAnchor.tipArrow": "Click the image to place an arrow",
    "w9e.imageAnchor.tipCircle": "Drag to draw a circular ROI",
    "w9e.imageAnchor.tipLine": "Drag to measure distance",
    "w9e.imageAnchor.tipText": "Click to add a text annotation",
    "w9e.imageAnchor.selectImage": "Select an image on the left",
    "w9e.imageAnchor.noAnchors": "No anchors",
    "w9e.imageAnchor.annotationCount":
      "{{count}} annotation(s) · Frame {{frame}}",
    "w9e.imageAnchor.usageCount": "Used {{count}} time(s)",
    "w9e.imageAnchor.toolsTitle": "Annotation Tools",
    "w9e.imageAnchor.annotationsTitle": "Annotations ({{count}})",
    "w9e.imageAnchor.srTitle": "DICOM SR Metadata",
    "w9e.imageAnchor.templateId": "Template ID: ",
    "w9e.imageAnchor.observationContext": "Observation Context: ",
    "w9e.imageAnchor.measurementCount": "Measurement Count: ",
    "w9e.imageAnchor.studyUid": "Study UID: ",
    "w9e.imageAnchor.seriesUid": "Series UID: ",

    // ---- components/report/v3/R3.WRITING/MipScreenshotModal ----
    "w9e.mipScreenshot.dirAxial": "Axial",
    "w9e.mipScreenshot.dirSagittal": "Sagittal",
    "w9e.mipScreenshot.dirCoronal": "Coronal",
    "w9e.mipScreenshot.selectSeriesFirst": "Select a study series first",
    "w9e.mipScreenshot.seriesReal":
      "{{modality}} #{{count}} slices {{w}}x{{h}}",
    "w9e.mipScreenshot.seriesSynthetic":
      "{{modality}} #{{count}} slices (synthetic fallback)",
    "w9e.mipScreenshot.syntheticData": "Synthetic data (no volume available)",
    "w9e.mipScreenshot.watermark": "MIP Reconstruction",
    "w9e.mipScreenshot.canvasInfo":
      "{{uid}} | {{dir}} {{thickness}}mm | {{source}}",
    "w9e.mipScreenshot.realInline": "Real DICOM",
    "w9e.mipScreenshot.syntheticInline": "Synthetic",
    "w9e.mipScreenshot.title": "Insert MIP Screenshot",
    "w9e.mipScreenshot.tag3d": "Maximum Intensity Projection",
    "w9e.mipScreenshot.cancel": "Cancel",
    "w9e.mipScreenshot.generateMip": "Generate MIP",
    "w9e.mipScreenshot.insertReport": "Insert into Report",
    "w9e.mipScreenshot.studyLabel": "Study:",
    "w9e.mipScreenshot.selectSeriesPlaceholder": "Select a study series",
    "w9e.mipScreenshot.directionLabel": "Direction:",
    "w9e.mipScreenshot.thicknessLabel": "Thickness:",
    "w9e.mipScreenshot.computing": "Computing MIP projection…",
    "w9e.mipScreenshot.pickHint":
      'Select a study and click "Generate MIP" to preview',
    "w9e.mipScreenshot.realDicom": "Real DICOM",
    "w9e.mipScreenshot.syntheticDataTag": "Synthetic data",
    "w9e.mipScreenshot.footerNote":
      'The inserted image will carry a "MIP Reconstruction" watermark and source study info; the report body shows it as a figure caption.',
    "w9e.mipScreenshot.seriesOption":
      "{{modality}} {{uid}} ({{count}} slices {{rows}}x{{cols}})",

    // ---- components/report/v3/R3.WRITING/DicomAnnotationEmbed ----
    "w9e.annotationEmbed.typeArrow": "Arrow",
    "w9e.annotationEmbed.typeCircle": "Circle",
    "w9e.annotationEmbed.typeRuler": "Ruler",
    "w9e.annotationEmbed.typeBox": "Box",
    "w9e.annotationEmbed.typeLength": "Length",
    "w9e.annotationEmbed.typeEllipse": "Ellipse",
    "w9e.annotationEmbed.typeText": "Text",
    "w9e.annotationEmbed.loadFailed": "Failed to load annotations",
    "w9e.annotationEmbed.loadFailedNetwork":
      "Failed to load annotations: network error",
    "w9e.annotationEmbed.watermark": "Image Annotations (Report-linked)",
    "w9e.annotationEmbed.title": "Image Annotations (Two-way Sync)",
    "w9e.annotationEmbed.countTag": "{{count}}",
    "w9e.annotationEmbed.refreshTip": "Refresh annotations",
    "w9e.annotationEmbed.emptyHint":
      'No image annotations yet — annotate in the DICOM viewer and click "Send to Report" to view them here',
    "w9e.annotationEmbed.jumpTip": "Locate in viewer",
    "w9e.annotationEmbed.studyLabel": "Study: ",
    "w9e.annotationEmbed.seriesSuffix": " · Series: ",
    "w9e.annotationEmbed.footerNote":
      'Click a row to highlight the thumbnail; click the icon on the right to jump the viewer to the corresponding study/series. Annotations come from the viewer\'s "Send to Report" and are persisted via POST /reports/:id/image-annotations.',

    // ---- pages/regional/RegionalCollaborationPage ----
    "w9e.regionalCollab.crossQueryFound":
      "Found {{count}} cross-institution study(ies)",
    "w9e.regionalCollab.accessRecorded":
      "Recorded access to {{patient}}'s study ({{institution}})",
    "w9e.regionalCollab.accessInfo":
      "Cross-institution image access recorded. The original DICOM resides at {{institution}}; open the viewer and retrieve/render by Study UID {{uid}}.",
    "w9e.regionalCollab.applyFailed": "Failed to start consultation: {{msg}}",
    "w9e.regionalCollab.unknownError": "unknown error",
    "w9e.regionalCollab.accepted":
      "Joined consultation for {{patient}} ({{hospital}})",

    // ---- components/report/v3/R3.QUALITY/CriticalValueLevelSelector ----
    "w9e.criticalLevelSelector.channelPhone": "Phone",
    "w9e.criticalLevelSelector.channelSms": "SMS",
    "w9e.criticalLevelSelector.channelWechat": "WeChat",
    "w9e.criticalLevelSelector.channelInApp": "In-app",
    "w9e.criticalLevelSelector.channelEmail": "Email",
    "w9e.criticalLevelSelector.channelPager": "Pager",
    "w9e.criticalLevelSelector.loadFailed":
      "Failed to load level configuration",
    "w9e.criticalLevelSelector.ariaLabel": "Critical value level selector",
    "w9e.criticalLevelSelector.title": "Critical Value Level Classifier",
    "w9e.criticalLevelSelector.viewGrid": "Cards",
    "w9e.criticalLevelSelector.viewList": "List",
    "w9e.criticalLevelSelector.statLevelCount": "Levels",
    "w9e.criticalLevelSelector.statMaxResponse": "Fastest Response",
    "w9e.criticalLevelSelector.minutes": "min",
    "w9e.criticalLevelSelector.statChannels": "Channels",
    "w9e.criticalLevelSelector.statMonthTriggers": "Triggered This Month",
    "w9e.criticalLevelSelector.alertTitle":
      "Critical values are classified into 4 levels by response time and impact scope; the level determines default notification channels and escalation rules",
    "w9e.criticalLevelSelector.alertDesc":
      "Classification follows the 2024 National Health Commission radiology critical value catalog and the hospital critical value management SOP",
    "w9e.criticalLevelSelector.loading": "Loading...",
    "w9e.criticalLevelSelector.levelAria": "{{label}} level",
    "w9e.criticalLevelSelector.responseTime": "Response Time",
    "w9e.criticalLevelSelector.monthShare": "Share this month:",
    "w9e.criticalLevelSelector.thisMonth": "This month",
    "w9e.criticalLevelSelector.distribution": "Level Distribution",

    // ---- components/v3/stats/KpiDashboard ----
    "w9e.kpiDashboard.noData": "No data",
    "w9e.kpiDashboard.range7d": "7 days",
    "w9e.kpiDashboard.range30d": "30 days",
    "w9e.kpiDashboard.range90d": "90 days",
    "w9e.kpiDashboard.range1y": "1 year",
    "w9e.kpiDashboard.totalExams": "Total Exams",
    "w9e.kpiDashboard.dailyAvg": "Daily avg ",
    "w9e.kpiDashboard.totalReports": "Total Reports",
    "w9e.kpiDashboard.reportPerExam": "Reports/Exams ",
    "w9e.kpiDashboard.avgReportTime": "Avg Report Time",
    "w9e.kpiDashboard.minutes": "min",
    "w9e.kpiDashboard.criticalValues": "Critical Values",
    "w9e.kpiDashboard.shareOfExams": "Share of exams ",
    "w9e.kpiDashboard.approvalRate": "Report Approval Rate",
    "w9e.kpiDashboard.positiveRate": "Positive Rate",
    "w9e.kpiDashboard.deviceBusyHours": "Device Busy Hours",
    "w9e.kpiDashboard.hours": "h",
    "w9e.kpiDashboard.doctorCount": "Physicians",
    "w9e.kpiDashboard.trendTitle": "Exams & Reports Trend",
    "w9e.kpiDashboard.noTrend": "No trend data",
    "w9e.kpiDashboard.examsLegend": "Exams",
    "w9e.kpiDashboard.reportsLegend": "Reports",
    "w9e.kpiDashboard.modalityTitle": "Modality Distribution",
    "w9e.kpiDashboard.noModality": "No modality data",
    "w9e.kpiDashboard.reportTimeTitle": "Report Time (min)",
    "w9e.kpiDashboard.noDataShort": "No data",
    "w9e.kpiDashboard.topDoctorsTitle": "Top Physicians",
    "w9e.kpiDashboard.noDoctors": "No physician data",

    // ---- components/v3/mobile/MobileCriticalResponse ----
    "w9e.mobileCritical.catLifeThreatening": "Life-threatening",
    "w9e.mobileCritical.catUrgent": "Urgent",
    "w9e.mobileCritical.catImportant": "Important",
    "w9e.mobileCritical.ackReceived": "Acknowledged",
    "w9e.mobileCritical.sent": "Sent",
    "w9e.mobileCritical.offline": "Offline mode",
    "w9e.mobileCritical.pendingStat": "Pending",
    "w9e.mobileCritical.lifeThreatening": "Life-threatening",
    "w9e.mobileCritical.acked": "Acknowledged",
    "w9e.mobileCritical.alertBanner":
      "{{count}} life-threatening critical value(s) require immediate response",
    "w9e.mobileCritical.statePending": "Pending",
    "w9e.mobileCritical.stateNotified": "Notified",
    "w9e.mobileCritical.stateAcked": "Acknowledged",
    "w9e.mobileCritical.stateCompleted": "Completed",
    "w9e.mobileCritical.noCritical": "No critical values",
    "w9e.mobileCritical.detailTitle": "Critical Value Details",
    "w9e.mobileCritical.male": "Male",
    "w9e.mobileCritical.female": "Female",
    "w9e.mobileCritical.ageSuffix": "{{age}}y",
    "w9e.mobileCritical.outpatient": "Outpatient",
    "w9e.mobileCritical.bedSuffix": "· Bed {{bed}}",
    "w9e.mobileCritical.finding": "Findings",
    "w9e.mobileCritical.recipient": "Recipient",
    "w9e.mobileCritical.triggeredPrefix": "Triggered ",
    "w9e.mobileCritical.iAck": "Acknowledge",
    "w9e.mobileCritical.oneClickCall": "One-tap Call",
    "w9e.mobileCritical.sendMessage": "Send Message",
    "w9e.mobileCritical.ackModalTitle": "Confirm Acknowledgement",
    "w9e.mobileCritical.ackPerson": "Acknowledged By",
    "w9e.mobileCritical.notifyMethod": "Notify Method",
    "w9e.mobileCritical.methodCall": "Phone",
    "w9e.mobileCritical.methodSms": "SMS",
    "w9e.mobileCritical.methodWechat": "WeChat",
    "w9e.mobileCritical.msgContent": "Message",
    "w9e.mobileCritical.msgPlaceholder": "Enter message...",
    "w9e.mobileCritical.callUnavailable":
      "Phone call is not available in this demo build (no recipient number); please contact manually",
    "w9e.mobileCritical.callStarted": "Call started",
    "w9e.mobileCritical.messageUnavailable":
      "Messaging is not wired; message not sent",
    "w9e.mobileCritical.sendFailed": "Failed to send message",
    "w9e.mobileCritical.msgTitle": "Critical value message · {{patient}}",
    "w9e.mobileCritical.ackUnavailable":
      "Acknowledge channel is not wired; not submitted",
    "w9e.mobileCritical.ackNameRequired": "Please enter the responder name",

    // ---- components/v3/patient/PatientMergeTool ----
    "w9e.patientMerge.male": "Male",
    "w9e.patientMerge.female": "Female",
    "w9e.patientMerge.other": "Other",
    "w9e.patientMerge.ageSuffix": "{{age}}y",
    "w9e.patientMerge.visitSummary": "{{count}} visit(s) · last {{last}}",
    "w9e.patientMerge.statDuplicate": "Duplicate Candidates",
    "w9e.patientMerge.statHigh": "High Risk (≥80)",
    "w9e.patientMerge.statMedium": "Medium Risk (60-79)",
    "w9e.patientMerge.statLow": "Low Risk (<60)",
    "w9e.patientMerge.searchPlaceholder": "Search patient name / ID...",
    "w9e.patientMerge.noDuplicate": "No duplicate patients",
    "w9e.patientMerge.matchScore": "Match {{score}}%",
    "w9e.patientMerge.matchedFields": "Matched:{fields}",
    "w9e.patientMerge.merge": "Merge",
    "w9e.patientMerge.dismiss": "Ignore",
    "w9e.patientMerge.factorLine":
      "Name {{name}}% · ID Card {{idCard}}% · Phone {{phone}}% · Birth {{birth}}% · Gender {{gender}}% · Address {{address}}%",
    "w9e.patientMerge.confirmTitle": "Confirm Merge",
    "w9e.patientMerge.confirmAlert":
      "Merging keeps 1 patient record; the other {{kept}} will be archived. All exams/reports will be migrated to the kept record.",
    "w9e.patientMerge.keptMatch": "match",
    "w9e.patientMerge.keptSource": "source",
    "w9e.patientMerge.keepArchive": "Keep record:",
    "w9e.patientMerge.visitsSuffix": " - {{count}} visit(s)",

    // ---- components/report/v3/R3.REVIEW/RejectTemplateModal ----
    "w9e.rejectTemplate.catUnclear": "Unclear Description",
    "w9e.rejectTemplate.catTerminology": "Terminology Error",
    "w9e.rejectTemplate.catLeftRight": "Left/Right Confusion",
    "w9e.rejectTemplate.catMissingKey": "Missing Key Finding",
    "w9e.rejectTemplate.catInconsistent": "Inconsistent with Image",
    "w9e.rejectTemplate.catMissingRec": "Missing Recommendation",
    "w9e.rejectTemplate.catCritical": "Critical Value Not Marked",
    "w9e.rejectTemplate.catOther": "Other",
    "w9e.rejectTemplate.reasonTooShort":
      "Rejection reason must be at least 5 characters",
    "w9e.rejectTemplate.rejected": "Rejected",
    "w9e.rejectTemplate.rejectFailed": "Rejection failed",
    "w9e.rejectTemplate.title": "Return Report",
    "w9e.rejectTemplate.cancel": "Cancel",
    "w9e.rejectTemplate.confirmReject": "Confirm Return",
    "w9e.rejectTemplate.alertMsg":
      "After returning, the report enters rectification; the physician must revise and resubmit",
    "w9e.rejectTemplate.selectTemplate":
      "Select a return template (click to apply)",
    "w9e.rejectTemplate.categoryLabel": "Rejection Category",
    "w9e.rejectTemplate.reasonLabel": "Rejection Reason",
    "w9e.rejectTemplate.reasonHint": "Required, 5–500 characters",
    "w9e.rejectTemplate.reasonPlaceholder":
      "Describe the rejection reason in detail...",
    "w9e.rejectTemplate.footer":
      "Rejected by: {{name}} ({{id}}) · The reporting physician will be notified after rejection",

    // ---- components/report/v3/R3.QUALITY/DefectCategoryTree ----
    "w9e.defectCategoryTree.itemsCount": "{{count}} item(s)",
    "w9e.defectCategoryTree.triggerCount": "{{count}} triggered",
    "w9e.defectCategoryTree.timesCount": "{{count}} times",
    "w9e.defectCategoryTree.sevCritical": "Critical",
    "w9e.defectCategoryTree.sevMajor": "Major",
    "w9e.defectCategoryTree.sevMinor": "Minor",
    "w9e.defectCategoryTree.ariaLabel": "Defect category tree",
    "w9e.defectCategoryTree.title": "Defect Category Tree",
    "w9e.defectCategoryTree.levelTag": "Levels: L1 10 / L2 N",
    "w9e.defectCategoryTree.statTopCategories": "Top Categories",
    "w9e.defectCategoryTree.statTotalDefects": "Total Defects",
    "w9e.defectCategoryTree.statLogicCritical": "Logic + Critical",
    "w9e.defectCategoryTree.statLevel": "Levels",
    "w9e.defectCategoryTree.searchPlaceholder": "Search category or defect",
    "w9e.defectCategoryTree.filterAll": "All Severities",
    "w9e.defectCategoryTree.visibleCount":
      "{{visible}} / {{total}} categories visible",
    "w9e.defectCategoryTree.hierarchy": "Category Hierarchy",
    "w9e.defectCategoryTree.expandTip": "Click to expand/collapse categories",
    "w9e.defectCategoryTree.detail": "Category Details",
    "w9e.defectCategoryTree.totalTrigger": "Total Triggered",
    "w9e.defectCategoryTree.subItems": "Sub-items",
    "w9e.defectCategoryTree.sortOrder": "Order",
    "w9e.defectCategoryTree.defectSamples": "Defect Samples",
    "w9e.defectCategoryTree.selectHint": "Select a category on the left",
    "w9e.defectCategoryTree.noMatch": "No matching categories",

    // ---- components/v3/admin/DeviceManagement ----
    "w9e.deviceManagement.stateOnline": "Online",
    "w9e.deviceManagement.stateOffline": "Offline",
    "w9e.deviceManagement.stateMaintenance": "Maintenance",
    "w9e.deviceManagement.stateBusy": "In Use",
    "w9e.deviceManagement.stateIdle": "Idle",
    "w9e.deviceManagement.statTotal": "Total Devices",
    "w9e.deviceManagement.statOnline": "Online",
    "w9e.deviceManagement.statBusy": "In Use",
    "w9e.deviceManagement.statOfflineMaint": "Offline/Maintenance",
    "w9e.deviceManagement.createDevice": "New Device",
    "w9e.deviceManagement.colName": "Name",
    "w9e.deviceManagement.colModality": "Modality",
    "w9e.deviceManagement.colManufacturer": "Manufacturer",
    "w9e.deviceManagement.colModel": "Model",
    "w9e.deviceManagement.colRoom": "Location",
    "w9e.deviceManagement.colState": "Status",
    "w9e.deviceManagement.colTodayTotal": "Today/Total",
    "w9e.deviceManagement.colEnabled": "Enabled",
    "w9e.deviceManagement.colActions": "Actions",
    "w9e.deviceManagement.noDevices": "No devices",
    "w9e.deviceManagement.editDevice": "Edit Device",
    "w9e.deviceManagement.updated": "Updated",
    "w9e.deviceManagement.created": "Created",
    "w9e.deviceManagement.saveFailed": "Save failed",
    "userMgmt.saveFailed": "Save failed",
    "w9e.deviceManagement.formName": "Name",
    "w9e.deviceManagement.formModality": "Modality",
    "w9e.deviceManagement.formManufacturer": "Manufacturer",
    "w9e.deviceManagement.formModel": "Model",
    "w9e.deviceManagement.formSerial": "Serial Number",
    "w9e.deviceManagement.formAeTitle": "DICOM AE Title",
    "w9e.deviceManagement.formIp": "IP Address",
    "w9e.deviceManagement.formPort": "DICOM Port",
    "w9e.deviceManagement.formRoom": "Exam Room",
    "w9e.deviceManagement.formEnabled": "Enabled",

    // ---- components/v3/patient/PatientProfile360 ----
    "w9e.patientProfile360.genderM": "Male",
    "w9e.patientProfile360.genderF": "Female",
    "w9e.patientProfile360.genderO": "Other",
    "w9e.patientProfile360.statusScheduled": "Scheduled",
    "w9e.patientProfile360.statusInProgress": "In Progress",
    "w9e.patientProfile360.statusCompleted": "Completed",
    "w9e.patientProfile360.statusCancelled": "Cancelled",
    "w9e.patientProfile360.reportPending": "Pending",
    "w9e.patientProfile360.reportInReview": "In Review",
    "w9e.patientProfile360.reportApproved": "Approved",
    "w9e.patientProfile360.ageSuffix": "{{age}}y",
    "w9e.patientProfile360.bloodType": "Blood type {{type}}",
    "w9e.patientProfile360.allergy": "Allergy:{{list}}",
    "w9e.patientProfile360.idCard": "ID card:{{id}}",
    "w9e.patientProfile360.insurance": "Insurance:{{name}}",
    "w9e.patientProfile360.statExams": "Exams",
    "w9e.patientProfile360.statReports": "Reports",
    "w9e.patientProfile360.statCritical": "Critical Values",
    "w9e.patientProfile360.tabOverview": "Overview",
    "w9e.patientProfile360.timelineTitle": "Visit Timeline",
    "w9e.patientProfile360.noVisit": "No visit records",
    "w9e.patientProfile360.chronicTitle": "Chronic Diseases",
    "w9e.patientProfile360.allergyTitle": "Allergy History",
    "w9e.patientProfile360.none": "None",
    "w9e.patientProfile360.examsTab": "Exams ({{count}})",
    "w9e.patientProfile360.detail": "Details",
    "w9e.patientProfile360.critical": "Critical Value",
    "w9e.patientProfile360.examDoctor": "Exam Physician {{name}}",
    "w9e.patientProfile360.noExam": "No exams",
    "w9e.patientProfile360.reportsTab": "Reports ({{count}})",
    "w9e.patientProfile360.verified": "Verified",
    "w9e.patientProfile360.reportAuthor": "Reporting Physician {{name}}",
    "w9e.patientProfile360.noReport": "No reports",

    // ---- components/v3/exam/ExamWorkflowBoard ----
    "w9e.examWorkflow.stageScheduled": "Scheduled",
    "w9e.examWorkflow.stageCheckingIn": "Check-in",
    "w9e.examWorkflow.stageInExam": "In Exam",
    "w9e.examWorkflow.stagePostExam": "Post Exam",
    "w9e.examWorkflow.stageReportPending": "Report Pending",
    "w9e.examWorkflow.stageReportInReview": "In Review",
    "w9e.examWorkflow.stageReportApproved": "Approved",
    "w9e.examWorkflow.stageReleased": "Released",
    "w9e.examWorkflow.priorityRoutine": "Routine",
    "w9e.examWorkflow.priorityUrgent": "Urgent",
    "w9e.examWorkflow.priorityStat": "STAT",
    "w9e.examWorkflow.statTotal": "Total Tasks",
    "w9e.examWorkflow.statStat": "STAT",
    "w9e.examWorkflow.statCritical": "Critical Values",
    "w9e.examWorkflow.statInExam": "In Exam",
    "w9e.examWorkflow.priorityLabel": "Priority:",
    "w9e.examWorkflow.filterAll": "All",
    "w9e.examWorkflow.empty": "Empty",
    "w9e.examWorkflow.critical": "Critical Value",
    "w9e.examWorkflow.devicePrefix": "Device:",
    "w9e.examWorkflow.roleTech": "Tech {{name}}",
    "w9e.examWorkflow.roleRadio": "Rad {{name}}",
    "w9e.examWorkflow.roleReview": "Rev {{name}}",
    "w9e.examWorkflow.assignTitle": "Assign",
    "w9e.examWorkflow.assigned": "Assigned",
    "w9e.examWorkflow.assignLine": "Assign {{role}} - {{id}}",
    "w9e.examWorkflow.assignPlaceholder": "Enter physician/technician name",

    // ---- components/report/v3/R3.REVIEW/ReviewHistory ----
    "w9e.reviewHistory.actionSubmit": "Submit",
    "w9e.reviewHistory.actionAssign": "Assign",
    "w9e.reviewHistory.actionStartInitial": "Start Initial Review",
    "w9e.reviewHistory.actionApproveInitial": "Initial Review Passed",
    "w9e.reviewHistory.actionReject": "Reject",
    "w9e.reviewHistory.actionStartFinal": "Start Final Review",
    "w9e.reviewHistory.actionApproveFinal": "Final Review Passed",
    "w9e.reviewHistory.actionStartCosign": "Start Co-sign",
    "w9e.reviewHistory.actionCompleteCosign": "Complete Co-sign",
    "w9e.reviewHistory.actionEscalate": "Escalate",
    "w9e.reviewHistory.actionWithdraw": "Withdraw",
    "w9e.reviewHistory.actionReopen": "Reopen",
    "w9e.reviewHistory.actionRectify": "Rectify",
    "w9e.reviewHistory.actionRequestInfo": "Request Info",
    "w9e.reviewHistory.loadFailed": "Failed to load review history",
    "w9e.reviewHistory.exported": "Exported {{format}}",
    "w9e.reviewHistory.exportFailed": "Export failed",
    "w9e.reviewHistory.ariaLabel": "Review history",
    "w9e.reviewHistory.title": "Review History",
    "w9e.reviewHistory.filterAll": "All",
    "w9e.reviewHistory.actionFilterAria": "Filter by action",
    "w9e.reviewHistory.countSummary": "{{total}} total · {{shown}} shown",
    "w9e.reviewHistory.noHistory": "No history records",
    "w9e.reviewHistory.scoreTag": "Score {{score}}",
    "w9e.reviewHistory.reasonPrefix": "Reason: {{reason}}",

    // ---- components/v3/dicom/VolumeRenderer ----
    "w9e.volumeRenderer.webglUnavailable": "WebGL unavailable",
    "w9e.volumeRenderer.webglInitFailed": "WebGL initialization failed",
    "w9e.volumeRenderer.title": "Volume Rendering",
    "w9e.volumeRenderer.webglDegraded":
      "WebGL unavailable, degraded to 2D view",
    "w9e.volumeRenderer.webgl2Degraded":
      "WebGL2 unavailable, volume rendering degraded",
    "w9e.volumeRenderer.webgl2dFallback":
      "WebGL initialization failed, degraded to 2D view ({{msg}})",
    "w9e.volumeRenderer.windowWidth": "Window Width",
    "w9e.volumeRenderer.windowLevel": "Window Level",
    "w9e.volumeRenderer.opacity": "Opacity",
    "w9e.volumeRenderer.brightness": "Brightness",
    "w9e.volumeRenderer.reset": "Reset",

    // ---- components/report/v3/R3.REVIEW/ReviewCommentThread ----
    "w9e.reviewComment.timeNow": "Just now",
    "w9e.reviewComment.minutesAgo": "{{count}} min ago",
    "w9e.reviewComment.hoursAgo": "{{count}} h ago",
    "w9e.reviewComment.daysAgo": "{{count}} d ago",
    "w9e.reviewComment.loadFailed": "Failed to load comments",
    "w9e.reviewComment.tooShort": "Comment must be at least 2 characters",
    "w9e.reviewComment.added": "Comment added",
    "w9e.reviewComment.addFailed": "Failed to add comment",
    "w9e.reviewComment.resolved": "Comment resolved",
    "w9e.reviewComment.opFailed": "Operation failed",
    "w9e.reviewComment.ariaLabel": "Review comments",
    "w9e.reviewComment.title": "Review Comments",
    "w9e.reviewComment.countUnit": "{{count}}",
    "w9e.reviewComment.placeholder":
      "Add a comment... use @ to mention a physician",
    "w9e.reviewComment.inputAria": "Comment input",
    "w9e.reviewComment.mention": "Mention",
    "w9e.reviewComment.publish": "Publish",
    "w9e.reviewComment.noComments": "No comments",
    "w9e.reviewComment.resolvedTag": "Resolved",
    "w9e.reviewComment.reply": "Reply",
    "w9e.reviewComment.resolveBtn": "Resolve",
    "w9e.reviewComment.replyAria": "Reply",
    "w9e.reviewComment.resolveAria": "Mark resolved",

    // ---- pages/department/DepartmentSchedule ----
    "w9e.deptSchedule.queryResult":
      "Queried {{from}} ~ {{to}}; retrieved {{count}} schedule/attendance record(s)",

    // ---- components/report/v3/R3.QUALITY/AutoCallSmsLog ----
    "w9e.autoCallSmsLog.statusConnected": "Connected",
    "w9e.autoCallSmsLog.statusInitiated": "Ringing",
    "w9e.autoCallSmsLog.statusFailed": "Failed",
    "w9e.autoCallSmsLog.statusSent": "Delivered",
    "w9e.autoCallSmsLog.ariaLabel": "Phone/SMS notification logs",
    "w9e.autoCallSmsLog.title": "Notification Logs",
    "w9e.autoCallSmsLog.sourceTitle": "Communication log data source",
    "w9e.autoCallSmsLog.sourceLive": "Live records",
    "w9e.autoCallSmsLog.sourceNone": "No records",
    "w9e.autoCallSmsLog.totalCount": "{{count}} total",
    "w9e.autoCallSmsLog.loading": "Loading…",
    "w9e.autoCallSmsLog.noRecords": "No phone/SMS notification records",
    "w9e.autoCallSmsLog.phoneCall": "Phone Call",
    "w9e.autoCallSmsLog.smsSend": "SMS Sent",
    "w9e.autoCallSmsLog.duration": "{{min}}m{{sec}}s",
    "w9e.autoCallSmsLog.recordingTip": "Call recording can be replayed",
    "w9e.autoCallSmsLog.recording": "Recording",

    // ---- components/v3/dicom/HangingProtocol ----
    "w9e.hangingProtocol.managerTip": "Manage protocols",
    "w9e.hangingProtocol.manageTitle": "Hanging Protocol Management",
    "w9e.hangingProtocol.delete": "Delete",
    "w9e.hangingProtocol.newProtocol": "New Protocol",
    "w9e.hangingProtocol.formName": "Name",
    "w9e.hangingProtocol.formDescription": "Description",
    "w9e.hangingProtocol.formModality": "Modality",
    "w9e.hangingProtocol.formPriority": "Priority",

    // ---- components/v3/critical/CriticalStatsDashboard ----
    "w9e.criticalStats.noDataDays":
      "No critical value data in the last {{days}} days",
    "w9e.criticalStats.recentDays": "Critical values (last {{days}} days)",
    "w9e.criticalStats.avgResponse": "Avg Response",
    "w9e.criticalStats.seconds": "{{value}}s",
    "w9e.criticalStats.overdueRate": "Overdue Rate",
    "w9e.criticalStats.completedCount": "Completed",
    "w9e.criticalStats.byCategory": "By Category",
    "w9e.criticalStats.noCategoryData": "No category data",
    "w9e.criticalStats.byStatus": "By Status",
    "w9e.criticalStats.noStatusData": "No status data",
    "w9e.criticalStats.daily30": "Daily Triggers (last 30 days, by category)",
    "w9e.criticalStats.noDailyData": "No trigger data in the last 30 days",
    "w9e.criticalStats.recipientTop10": "Top 10 Recipients",
    "w9e.criticalStats.physician": "Physician",
    "w9e.criticalStats.count": "Count",

    // ---- pages/department/DepartmentFinanceSummary ----
    "w9e.deptFinance.scoreUnit": "{{value}} pts",

    // ---- components/v3/mobile/MobileWorklist ----
    "w9e.mobileWorklist.statePending": "Pending",
    "w9e.mobileWorklist.stateInReview": "In Review",
    "w9e.mobileWorklist.stateApproved": "Approved",
    "w9e.mobileWorklist.stateRejected": "Returned",
    "w9e.mobileWorklist.stateCritical": "Critical",
    "w9e.mobileWorklist.priorityRoutine": "Routine",
    "w9e.mobileWorklist.priorityUrgent": "Urgent",
    "w9e.mobileWorklist.priorityStat": "STAT",
    "w9e.mobileWorklist.offline": "Offline mode",
    "w9e.mobileWorklist.statPending": "Pending",
    "w9e.mobileWorklist.statCritical": "Critical",
    "w9e.mobileWorklist.statCompleted": "Completed",
    "w9e.mobileWorklist.searchPlaceholder": "Search patients",
    "w9e.mobileWorklist.tabAll": "All ({{count}})",
    "w9e.mobileWorklist.tabPending": "Pending ({{count}})",
    "w9e.mobileWorklist.tabCritical": "Critical ({{count}})",
    "w9e.mobileWorklist.tabMine": "Mine",
    "w9e.mobileWorklist.pullRefresh": "Pull to Refresh",
    "w9e.mobileWorklist.noTasks": "No tasks",
    "w9e.mobileWorklist.criticalBadge": "Critical",
    "w9e.mobileWorklist.unassigned": "Unassigned",

    // ---- pages/integration/Hl7BuilderPage ----
    "w9e.hl7Builder.sentWithControl": "Message sent (control ID: {{id}})",
    "w9e.hl7Builder.batchSent":
      "Batch ORU sent ({{count}} records, POST /hl7/batch)",
    "w9e.hl7Builder.oruPushed": "ORU pushed to external system",

    // ---- pages/department/DepartmentHeader ----
    "w9e.departmentHeader.title": "Imaging Department Management",
    "w9e.departmentHeader.exportReport": "Export Report",
    "w9e.departmentHeader.addStaff": "Add Staff",

    // ---- pages/regional/RegionalReportFilter ----
    "w9e.regionalReportFilter.searchPlaceholder": "Search...",

    // ---- components/report/v3/R3.WRITING/AIDraftPanel ----
    "w9e.aiDraftPanel.structFieldsFailed":
      "Failed to generate structured fields: {{msg}}",
    "w9e.aiDraftPanel.unknownError": "unknown error",

    // ---- components/report/v4/StructuredReportEditorV3 ----
    "w9e.structuredEditorV3.toolbarBold": "Bold",
    "w9e.structuredEditorV3.toolbarItalic": "Italic",
    "w9e.structuredEditorV3.toolbarUnderline": "Underline",
    "w9e.structuredEditorV3.toolbarBulletList": "Bulleted List",
    "w9e.structuredEditorV3.toolbarNumberedList": "Numbered List",
    "w9e.structuredEditorV3.toolbarUndo": "Undo",
    "w9e.structuredEditorV3.toolbarRedo": "Redo",

    // ---- components/report/v3/R3.REVIEW/FinalCheckList ----
    "w9e.finalCheckList.timeMinutesAgo": "{{count}} min ago",
    "w9e.finalCheckList.timeHoursAgo": "{{count}} h ago",
    "w9e.finalCheckList.timeDaysAgo": "{{count}} d ago",
    "w9e.finalCheckList.updateFailed": "Update failed: {{msg}}",
    "w9e.finalCheckList.completeFailed": "Complete failed: {{msg}}",
    "w9e.finalCheckList.rejectFailed": "Reject failed: {{msg}}",
    "w9e.finalCheckList.addFailed": "Add failed: {{msg}}",
    "w9e.finalCheckList.triggerFailed": "Trigger failed: {{msg}}",
    "w9e.finalCheckList.saveFailed": "Save failed: {{msg}}",
    "w9e.finalCheckList.launchFailed": "Start failed: {{msg}}",
    "w9e.finalCheckList.signFailed": "Sign failed: {{msg}}",
    "w9e.finalCheckList.unknownError": "unknown error",
    "w9e.finalCheckList.overdue": "Overdue {{hours}}h",

    // ---- components/report/v3/R3.QUALITY/CriticalValueCard ----
    "w9e.criticalValueCard.timeMinutesAgo": "{{count}} min ago",
    "w9e.criticalValueCard.timeHoursAgo": "{{count}} h ago",
    "w9e.criticalValueCard.timeDaysAgo": "{{count}} d ago",
    "w9e.criticalValueCard.callNoAnswer": "Call failed ({{phone}}): no answer",
    "w9e.criticalValueCard.callConnected":
      "Call connected to {{phone}} · duration {{duration}}s (recording saved)",
    "w9e.criticalValueCard.callFailed": "Call failed:{{msg}}",
    "w9e.criticalValueCard.smsFailed": "SMS failed ({{phone}})",
    "w9e.criticalValueCard.smsSent": "SMS sent to {{phone}}",
    "w9e.criticalValueCard.smsFailedMsg": "SMS failed:{{msg}}",
    "w9e.criticalValueCard.recordFailed": "Record failed:{{msg}}",
    "w9e.criticalValueCard.unknownError": "unknown error",
    "w9e.criticalValueCard.smsPlaceholder":
      "[Critical Value Alert] {{patient}}: {{title}}, please review and handle promptly.",

    // ---- components/report/ReportAnnotationPanel ----
    "w9e.reportAnnotation.timeMinutesAgo": "{{count}} min ago",
    "w9e.reportAnnotation.timeHoursAgo": "{{count}} h ago",
    "w9e.reportAnnotation.timeDaysAgo": "{{count}} d ago",

    // ---- pages/ops/KpiWallPage ----
    "w9e.kpiWall.templateSaved": 'Template "{{name}}" saved ({{layout}})',

    // ---- components/report/v3/R3.QUALITY/QualityDimensionCard ----
    "w9e.qualityDimensionCard.dimCompleteness": "Completeness",
    "w9e.qualityDimensionCard.dimAccuracy": "Accuracy",
    "w9e.qualityDimensionCard.dimTimeliness": "Timeliness",
    "w9e.qualityDimensionCard.weightInvalid":
      "Total weight {{value}}% must equal 100%",
    "w9e.qualityDimensionCard.ariaEnable": "Enable {{name}}",
    "w9e.qualityDimensionCard.ariaWeight": "{{name}} weight",
    "w9e.qualityDimensionCard.weightTooltip": "{{name}} (weight {{weight}}%)",
    "w9e.qualityDimensionCard.thresholdSaved":
      "Threshold configuration saved, version v{{version}}",
    "w9e.qualityDimensionCard.gradeOption": "Grade {{grade}}",
    "w9e.qualityDimensionCard.scoreHistoryTitle": "Score History ({{count}})",
    "w9e.qualityDimensionCard.scoreDetailTitle": "Score Details {{id}}",
    "w9e.qualityDimensionCard.reportDownloaded": "{{format}} report downloaded",
    "w9e.qualityDimensionCard.mockNote":
      "Backend is a mock URL; a local simulated file was generated ({{format}} content is HTML, printable as PDF)",
    "w9e.qualityDimensionCard.reportGenerated": "{{format}} report generated",
    "w9e.qualityDimensionCard.rewardTriggerContent":
      "Will trigger {{name}} (threshold {{score}} pts)",
    "w9e.qualityDimensionCard.rewardTriggered": "{{name}} triggered",
    "w9e.qualityDimensionCard.templateScoreDone":
      "Template scoring complete: {{score}} pts",

    // ---- pages/ops/DeviceOpsPage ----
    "w9e.deviceOps.stateOnline": "Online",
    "w9e.deviceOps.stateOffline": "Offline",
    "w9e.deviceOps.stateMaintenance": "Maintenance",
    "w9e.deviceOps.stateFault": "Fault",
    "w9e.deviceOps.deviceUpdated": "Device {{id}} status updated: {{state}}",
    "w9e.deviceOps.unknownFault": "Unknown fault",
    "w9e.deviceOps.maintenanceFallback": "Maintenance",
    "w9e.deviceOps.resultPass": "Passed",
    "w9e.deviceOps.resultCancelled": "Cancelled",
    "w9e.deviceOps.resultPending": "Pending",
    "w9e.deviceOps.deviceTypeFallback": "Device",

    // ---- components/report/v2/CriticalValuePanelV2 ----
    "w9e.criticalValuePanelV2.triggeredCount":
      "Generated {{count}} critical value trigger record(s); auto-notifications sent",

    // ---- pages/integration/FhirServerPage ----
    "w9e.fhirServer.statusActive": "Active",
    "w9e.fhirServer.statusDraft": "Draft",
    "w9e.fhirServer.statusRetired": "Retired",
    "w9e.fhirServer.resourceTitle": "Resource: {{type}} ({{count}})",

    // ---- components/report/v3/R3.QUALITY/CriticalValueEscalation ----
    "w9e.criticalValueEscalation.deleteConfirm":
      "Delete rule {{id}} (trigger: {{minutes}} min)?",
    "w9e.criticalValueEscalation.enableRuleAria": "Enable rule {{id}}",

    // ---- components/report/v3/R3.QUALITY/CriticalValueAlerter ----
    "w9e.criticalValueAlerter.timeMinutesAgo": "{{count}} min ago",
    "w9e.criticalValueAlerter.timeHoursAgo": "{{count}} h ago",
    "w9e.criticalValueAlerter.timeDaysAgo": "{{count}} d ago",
    "w9e.criticalValueAlerter.notifiedChannels":
      "Notified {{recipient}} via {{count}} channel(s)",
    "w9e.criticalValueAlerter.eventAria":
      "Critical value event {{patient}} {{rule}}",

    // ---- components/report/v3/R3.QUALITY/DefectRemediationTracker ----
    "w9e.defectRemediation.timeMinutesAgo": "{{count}} min ago",
    "w9e.defectRemediation.timeHoursAgo": "{{count}} h ago",
    "w9e.defectRemediation.timeDaysAgo": "{{count}} d ago",
    "w9e.defectRemediation.filterAll": "All ({{count}})",
    "w9e.defectRemediation.filterPending": "Pending ({{count}})",
    "w9e.defectRemediation.filterInProgress": "In Progress ({{count}})",
    "w9e.defectRemediation.filterRectified": "Rectified ({{count}})",
    "w9e.defectRemediation.filterOverdue": "Overdue ({{count}})",
    "w9e.defectRemediation.submitTitle": "Rectification Submission - {{name}}",
    "w9e.defectRemediation.detailTitle": "Rectification Details - {{code}}",

    // ---- pages/rcm/ChargeItemPage ----
    "w9e.chargeItem.deleteConfirm":
      'Delete "{{name}}"? This action cannot be undone.',

    // ---- pages/department/RemoteReadingPage ----
    "w9e.remoteReading.assignedTask": "Assigned remote reading task: {{id}}",
    "w9e.remoteReading.startedReading": "Started reading: {{id}}",

    // ---- components/report/v3/R3.QUALITY/DefectLibrary ----
    "w9e.defectLibrary.deleteConfirm":
      "Delete defect {{code}}? This action cannot be undone.",
    "w9e.defectLibrary.tagsPrefix": " · Tags: {{tags}}",

    // ---- components/report/v3/R3.QUALITY/QualityMonthlyReport ----
    "w9e.qualityMonthlyReport.exported": "Exported {{format}}",

    // ---- pages/integration/DimsePage ----
    "w9e.dimse.statusSuccess": "Success",
    "w9e.dimse.statusFail": "Failed",
    "w9e.dimse.moveDone": "Move complete: {{count}} instance(s) transferred",

    // ---- components/report/v3/R3.QUALITY/QualityScorePanel ----
    "w9e.qualityScorePanel.scoreDone":
      "Scoring complete: {{score}} pts (Grade {{grade}})",
    "w9e.qualityScorePanel.reportGenerated":
      "{{format}} scoring report generated",
    "w9e.qualityScorePanel.evidenceTitle": "Score Evidence ({{count}})",

    // ---- components/report/v3/R3.DIST/PatientReportPortal ----
    "w9e.patientReportPortal.watermark":
      "Patient:{{patient}} Report:{{report}}",

    // ---- pages/integration/Hl7SiuPage ----
    "w9e.hl7Siu.sent": "SIU^S12 sent (control ID: {{id}})",
    "w9e.hl7Siu.previewTitle": "SIU^S12 Message Preview - {{id}}",

    // ---- pages/department/DeptDashboardPage ----
    "w9e.deptDashboard.partialLoadFailed":
      "Some data sources failed to load ({{failed}}/{{total}}); showing available data",
    "w9e.deptDashboard.updatedAt": "Updated at {{time}}",

    // ---- components/report/v3/R3.REVIEW/InitialCheckList ----
    "w9e.initialCheckList.timeMinutesAgo": "{{count}} min ago",
    "w9e.initialCheckList.timeHoursAgo": "{{count}} h ago",
    "w9e.initialCheckList.timeDaysAgo": "{{count}} d ago",
    "w9e.initialCheckList.overdue": "Overdue {{hours}}h",
    "w9e.initialCheckList.withinHours": "within {{hours}}h",
    "w9e.initialCheckList.afterHours": "in {{hours}}h",
  },
};
