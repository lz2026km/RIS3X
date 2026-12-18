// [v3.0.6.27-1] 由 secondaryI18nC.ts 拆分: en 命名空间字典, 仅在切换 en-US 时懒加载。
export default {
  en: {
    // ---- 通用 ----
    "secondaryC.common.close": "Close",
    "secondaryC.common.delete": "Delete",
    "secondaryC.common.cancel": "Cancel",
    "secondaryC.common.preview": "Preview",
    "secondaryC.common.edit": "Edit",
    "secondaryC.common.print": "Print",
    "secondaryC.common.copy": "Copy",
    "secondaryC.common.all": "All",
    "secondaryC.common.case": "cases",
    "secondaryC.common.item": "items",

    // ---- DevicePage ----
    "secondaryC.device.cechoSuccess":
      "{{ae}} ({{ip}}:{{port}}) C-ECHO succeeded",
    "secondaryC.device.cechoFail": "{{ae}} ({{ip}}:{{port}}) C-ECHO failed",
    "secondaryC.device.cechoDemo":
      "Demo build: C-ECHO requires a real PACS environment and is not connected ({{ae}} · {{ip}}:{{port}})",
    "secondaryC.device.cechoFailShort": "C-ECHO failed",
    "secondaryC.device.demoBadge": "Demo",
    "secondaryC.device.demoHint":
      '"Start exam" is a local demo flow (no device-level exam endpoint on the backend; status changes do not create real exams)',

    // ---- PrintManagementPage ----
    "secondaryC.print.printerUpdated": 'Printer "{{name}}" updated',
    "secondaryC.print.printerAdded": 'Printer "{{name}}" added',
    "secondaryC.print.confirmPrintFilm": "Print the film job for {{name}} now?",
    "secondaryC.print.confirmReprintFilm": "Reprint the film for {{name}}?",
    "secondaryC.print.confirmPrintTask": "Print task {{id}} now?",
    "secondaryC.print.confirmCancelTask":
      "Cancel task {{id}}? This cannot be undone.",
    "secondaryC.print.confirmRetryTask": "Retry task {{id}}?",
    "secondaryC.print.confirmBatchPrint":
      "Batch print the {{count}} selected reports?",

    // ---- EquipmentLifecyclePage ----
    "secondaryC.equip.statusInUse": "In use",
    "secondaryC.equip.statusIdle": "Idle",
    "secondaryC.equip.statusMaintenance": "Under maintenance",

    // ---- StatisticsPage (CSV export headers) ----
    "secondaryC.stats.colDimension": "Dimension",
    "secondaryC.stats.colDate": "Date",
    "secondaryC.stats.colExams": "Exams",
    "secondaryC.stats.colReports": "Reports",
    "secondaryC.stats.colCritical": "Critical values",
    "secondaryC.stats.colRevenue": "Revenue",
    "secondaryC.stats.colTimeSlot": "Time slot",
    "secondaryC.stats.colBodyPart": "Body part",
    "secondaryC.stats.colDoctor": "Doctor",
    "secondaryC.stats.colWritten": "Written",
    "secondaryC.stats.colReviewed": "Reviewed",
    "secondaryC.stats.colAvgTime": "Avg. time",
    "secondaryC.stats.colModality": "Modality",
    "secondaryC.stats.colCriticalRate": "Critical rate",
    "secondaryC.stats.colDevice": "Device",
    "secondaryC.stats.colDailyExams": "Daily exams",
    "secondaryC.stats.colUtilization": "Utilization",
    "secondaryC.stats.colStatus": "Status",

    // ---- TemplateManagementPage ----
    "secondaryC.template.submittedForApproval":
      '"{{name}}" submitted for approval',
    "secondaryC.template.approved": '"{{name}}" approved',
    "secondaryC.template.rejected": '"{{name}}" rejected',
    "secondaryC.template.exported": "Exported {{count}} templates (JSON)",
    "secondaryC.template.rowIndex": "Row {{n}}",
    "secondaryC.template.missingNameOrContent":
      "Row {{n}} is missing a template name/content",
    "secondaryC.template.createFailed": "Creation failed",
    "secondaryC.template.networkError": "Network error",
    "secondaryC.template.importDone":
      "Import complete: {{ok}} succeeded{{failPart}}",
    "secondaryC.template.importFailPart": ", {{fail}} failed",
    "secondaryC.template.importFailed": "Import failed: {{reason}}",
    "secondaryC.template.allFailed": "All failed",
    "secondaryC.template.xray": "X-ray",

    // ---- TermLibraryPage ----
    "secondaryC.term.importDone":
      "Import complete: {{ok}} succeeded, {{fail}} failed",
    "secondaryC.term.typeDescPhrase": "Descriptive phrase",
    "secondaryC.term.typeDiagnosis": "Diagnostic conclusion",
    "secondaryC.term.typeMeasurement": "Measurement",
    "secondaryC.term.typeReference": "Reference range",

    // ---- ClinicalDataPage ----
    "secondaryC.clinical.syncDelayAlert": "Some lab items are delayed in sync",
    "secondaryC.clinical.errorTimeout":
      "Connection timed out; data not returned",
    "secondaryC.clinical.errorTimeoutShort": "Connection timed out",

    // ---- SchedulePage ----
    "secondaryC.schedule.holidayError": "Please fill in all required fields",
    "secondaryC.schedule.conflictLeave": "Leave requested that day ({{type}})",
    "secondaryC.schedule.conflictHoliday": "Public holiday / weekend",
    "secondaryC.schedule.complianceConsecutive":
      "Worked {{days}} consecutive days, above the {{max}}-day limit",
    "secondaryC.schedule.complianceRest": "Insufficient rest during leave",
    "secondaryC.schedule.complianceOverstaff":
      "{{count}} staff scheduled that day (over 50%): overtime risk",
    "secondaryC.schedule.selectStaff": "Select {{name}}",

    // ---- FollowUpPage ----
    "secondaryC.followUp.serviceUnavailable":
      "Follow-up service unavailable; showing demo data ({{reason}})",
    "secondaryC.followUp.networkError": "Network error",
    "secondaryC.followUp.markMissed":
      'Mark "{{name}}" as lost to follow-up. Please enter a reason:',
    "secondaryC.followUp.reasonPhoneUnreachable": "Phone unreachable",
    "secondaryC.followUp.cancelPlan":
      'Cancel "{{name}}"\'s follow-up plan. Please enter a reason:',
    "secondaryC.followUp.reasonPatientRefused": "Patient declined follow-up",
    "secondaryC.followUp.moreItems": " and {{count}} more",
    "secondaryC.followUp.intervalDays": " · every {{days}} days",
    "secondaryC.followUp.chartTooltip":
      "{{month}}: {{total}} total · {{completed}} completed",
    "secondaryC.followUp.monthCount": "{{month}}: {{total}} items",

    // ---- device/** subcomponents ----
    "secondaryC.devComp.searchPlaceholder":
      "Search device name / model / vendor...",
    "secondaryC.devComp.deviceCount": "{{count}} devices in total",
    "secondaryC.devComp.boneDensity": "Bone density",
    "secondaryC.devComp.statusAll": "All",
    "secondaryC.devComp.statusIdle": "Idle",
    "secondaryC.devComp.statusInUse": "In use",
    "secondaryC.devComp.statusMaintenance": "Under maintenance",
    "secondaryC.devComp.statusFault": "Fault",
    "secondaryC.devComp.statusDisabled": "Disabled",
    "secondaryC.devComp.statusRepairing": "Under repair",
    "secondaryC.devComp.statusRetired": "Retired",
    "secondaryC.devComp.selectDevice": "Select device {{name}}",
    "secondaryC.devComp.currentPatient": "Current patient",
    "secondaryC.devComp.room": "Exam room",
    "secondaryC.devComp.todayExams": "Today's exams",
    "secondaryC.devComp.totalExams": "Total exams",
    "secondaryC.devComp.acquisitionYear": "Acquisition year",
    "secondaryC.devComp.yearUnit": "",
    "secondaryC.devComp.minuteUnit": " min",
    "secondaryC.devComp.dayUnit": " days",
    "secondaryC.devComp.monthUnit": " months",
    "secondaryC.devComp.firstMonth": "First month",
    "secondaryC.devComp.casePerMonth": "cases/month",
    "secondaryC.devComp.todayWorkload": "Today's workload",
    "secondaryC.devComp.utilization": "Device utilization",
    "secondaryC.devComp.lastMaintenance": "Last maintenance: ",
    "secondaryC.devComp.detail": "Details",
    "secondaryC.devComp.examInProgress": "Exam in progress",
    "secondaryC.devComp.startExam": "Start exam",
    "secondaryC.devComp.maintenance": "Maintenance",
    "secondaryC.devComp.confirmDeleteDevice": "Delete this device?",
    "secondaryC.devComp.deleteNoRestore": "This cannot be undone",
    "secondaryC.devComp.uptime": "Uptime",
    "secondaryC.devComp.mtbf": "MTBF (mean time between failures)",
    "secondaryC.devComp.maintHistory": "Maintenance history",
    "secondaryC.devComp.recordCount": "{{count}} records in total",
    "secondaryC.devComp.searchMaint": "Search device / engineer / content...",
    "secondaryC.devComp.maintType": "Maintenance type",
    "secondaryC.devComp.engineer": "Engineer",
    "secondaryC.devComp.deviceName": "Device name",
    "secondaryC.devComp.maintDate": "Maintenance date",
    "secondaryC.devComp.maintContent": "Maintenance content",
    "secondaryC.devComp.cost": "Cost",
    "secondaryC.devComp.result": "Result",
    "secondaryC.devComp.nextDate": "Next date",
    "secondaryC.devComp.planList":
      "Maintenance plans (quarterly / semiannual / annual)",
    "secondaryC.devComp.searchPlan": "Search device / assignee / content...",
    "secondaryC.devComp.planType": "Plan type",
    "secondaryC.devComp.assignee": "Assignee",
    "secondaryC.devComp.planDate": "Plan date",
    "secondaryC.devComp.estimatedCost": "Estimated cost",
    "secondaryC.devComp.action": "Action",
    "secondaryC.devComp.complete": "Complete",
    "secondaryC.devComp.ganttPrevPage": "Previous page",
    "secondaryC.devComp.ganttNextPage": "Next page",
  },
};
