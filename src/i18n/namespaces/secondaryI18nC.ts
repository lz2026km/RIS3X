// [v3.0.6.21-4] Round C: 二级管理/统计页 UI 标签 i18n 补齐
// 由 appI18n.ts 的 import.meta.glob("./namespaces/*.ts") 自动合并, 不改 appI18n.ts。
// 仅覆盖 UI 标签/按钮/表头/提示语/空态/确认框; 医疗数据内容保留中文。
export default {
  zh: {
    // ---- 通用 ----
    "secondaryC.common.close": "关闭",
    "secondaryC.common.delete": "删除",
    "secondaryC.common.cancel": "取消",
    "secondaryC.common.preview": "预览",
    "secondaryC.common.edit": "编辑",
    "secondaryC.common.print": "打印",
    "secondaryC.common.copy": "复制",
    "secondaryC.common.all": "全部",
    "secondaryC.common.case": "例",
    "secondaryC.common.item": "条",

    // ---- DevicePage ----
    "secondaryC.device.cechoSuccess": "{{ae}} ({{ip}}:{{port}}) C-ECHO 成功",
    "secondaryC.device.cechoFail": "{{ae}} ({{ip}}:{{port}}) C-ECHO 失败",
    "secondaryC.device.cechoDemo":
      "演示版本：C-ECHO 需要真实 PACS 环境，未接入 ({{ae}} · {{ip}}:{{port}})",
    "secondaryC.device.cechoFailShort": "C-ECHO 失败",
    "secondaryC.device.demoBadge": "演示",
    "secondaryC.device.demoHint":
      "「开始检查」为本地演示流程（后端未提供设备级检查执行端点，状态流转不产生真实检查）",

    // ---- PrintManagementPage ----
    "secondaryC.print.printerUpdated": "打印机「{{name}}」已更新",
    "secondaryC.print.printerAdded": "打印机「{{name}}」已添加",
    "secondaryC.print.confirmPrintFilm":
      "确定要立即打印 {{name}} 的胶片任务吗？",
    "secondaryC.print.confirmReprintFilm": "确定要重新打印 {{name}} 的胶片吗？",
    "secondaryC.print.confirmPrintTask": "确定要立即打印任务 {{id}} 吗？",
    "secondaryC.print.confirmCancelTask":
      "确定要取消任务 {{id}} 吗？此操作无法撤销。",
    "secondaryC.print.confirmRetryTask": "确定要重试任务 {{id}} 吗？",
    "secondaryC.print.confirmBatchPrint":
      "确定要批量打印选中的 {{count}} 份报告吗？",

    // ---- EquipmentLifecyclePage ----
    "secondaryC.equip.statusInUse": "在用",
    "secondaryC.equip.statusIdle": "空闲",
    "secondaryC.equip.statusMaintenance": "维保中",

    // ---- StatisticsPage (CSV 导出表头) ----
    "secondaryC.stats.colDimension": "维度",
    "secondaryC.stats.colDate": "日期",
    "secondaryC.stats.colExams": "检查量",
    "secondaryC.stats.colReports": "报告量",
    "secondaryC.stats.colCritical": "危急值",
    "secondaryC.stats.colRevenue": "收入",
    "secondaryC.stats.colTimeSlot": "时段",
    "secondaryC.stats.colBodyPart": "部位",
    "secondaryC.stats.colDoctor": "医生",
    "secondaryC.stats.colWritten": "书写",
    "secondaryC.stats.colReviewed": "审核",
    "secondaryC.stats.colAvgTime": "平均耗时",
    "secondaryC.stats.colModality": "模态",
    "secondaryC.stats.colCriticalRate": "危急值率",
    "secondaryC.stats.colDevice": "设备",
    "secondaryC.stats.colDailyExams": "日均检查",
    "secondaryC.stats.colUtilization": "使用率",
    "secondaryC.stats.colStatus": "状态",

    // ---- TemplateManagementPage ----
    "secondaryC.template.submittedForApproval": "「{{name}}」已提交审批",
    "secondaryC.template.approved": "「{{name}}」已批准",
    "secondaryC.template.rejected": "「{{name}}」已驳回",
    "secondaryC.template.exported": "已导出 {{count}} 条模板 (JSON)",
    "secondaryC.template.rowIndex": "第 {{n}} 条",
    "secondaryC.template.missingNameOrContent": "第 {{n}} 条缺少模板名称/内容",
    "secondaryC.template.createFailed": "创建失败",
    "secondaryC.template.networkError": "网络错误",
    "secondaryC.template.importDone":
      "批量导入完成: 成功 {{ok}} 条{{failPart}}",
    "secondaryC.template.importFailPart": ", 失败 {{fail}} 条",
    "secondaryC.template.importFailed": "批量导入失败: {{reason}}",
    "secondaryC.template.allFailed": "全部失败",
    "secondaryC.template.xray": "X线",

    // ---- TermLibraryPage ----
    "secondaryC.term.importDone":
      "批量导入完成: 成功 {{ok}} 条, 失败 {{fail}} 条",
    "secondaryC.term.typeDescPhrase": "描述短语",
    "secondaryC.term.typeDiagnosis": "诊断结论",
    "secondaryC.term.typeMeasurement": "测量值",
    "secondaryC.term.typeReference": "参考范围",

    // ---- ClinicalDataPage ----
    "secondaryC.clinical.syncDelayAlert": "部分检验项目同步延迟",
    "secondaryC.clinical.errorTimeout": "连接超时，数据未返回",
    "secondaryC.clinical.errorTimeoutShort": "连接超时",

    // ---- SchedulePage ----
    "secondaryC.schedule.holidayError": "请填写完整信息",
    "secondaryC.schedule.conflictLeave": "当日有请假({{type}})",
    "secondaryC.schedule.conflictHoliday": "法定节假日/周末",
    "secondaryC.schedule.complianceConsecutive":
      "连续工作{{days}}天超过{{max}}天上限",
    "secondaryC.schedule.complianceRest": "请假期间休息不足",
    "secondaryC.schedule.complianceOverstaff":
      "当日排班人数{{count}}超过50%，存在加班风险",
    "secondaryC.schedule.selectStaff": "选择 {{name}}",

    // ---- FollowUpPage ----
    "secondaryC.followUp.serviceUnavailable":
      "随访服务暂不可用，当前展示演示数据 ({{reason}})",
    "secondaryC.followUp.networkError": "网络错误",
    "secondaryC.followUp.markMissed":
      "标记患者「{{name}}」失访，请填写失访原因：",
    "secondaryC.followUp.reasonPhoneUnreachable": "电话无法接通",
    "secondaryC.followUp.cancelPlan":
      "取消患者「{{name}}」的随访计划，请填写取消原因：",
    "secondaryC.followUp.reasonPatientRefused": "患者拒绝随访",
    "secondaryC.followUp.moreItems": " 等{{count}}项",
    "secondaryC.followUp.intervalDays": " · 间隔 {{days}} 天",
    "secondaryC.followUp.chartTooltip":
      "{{month}}: 共 {{total}} · 完成 {{completed}}",
    "secondaryC.followUp.monthCount": "{{month}}: {{total}}条",

    // ---- device/** 子组件 ----
    "secondaryC.devComp.searchPlaceholder": "搜索设备名称/型号/厂商...",
    "secondaryC.devComp.deviceCount": "共 {{count}} 台设备",
    "secondaryC.devComp.boneDensity": "骨密度",
    "secondaryC.devComp.statusAll": "全部",
    "secondaryC.devComp.statusIdle": "空闲",
    "secondaryC.devComp.statusInUse": "使用中",
    "secondaryC.devComp.statusMaintenance": "维护中",
    "secondaryC.devComp.statusFault": "故障",
    "secondaryC.devComp.statusDisabled": "停用",
    "secondaryC.devComp.statusRepairing": "维修中",
    "secondaryC.devComp.statusRetired": "已报废",
    "secondaryC.devComp.selectDevice": "选择设备 {{name}}",
    "secondaryC.devComp.currentPatient": "当前患者",
    "secondaryC.devComp.room": "检查室",
    "secondaryC.devComp.todayExams": "今日检查",
    "secondaryC.devComp.totalExams": "累计检查",
    "secondaryC.devComp.acquisitionYear": "购置年份",
    "secondaryC.devComp.yearUnit": "年",
    "secondaryC.devComp.minuteUnit": "分钟",
    "secondaryC.devComp.dayUnit": "天",
    "secondaryC.devComp.monthUnit": "月",
    "secondaryC.devComp.firstMonth": "首月",
    "secondaryC.devComp.casePerMonth": "例/月",
    "secondaryC.devComp.todayWorkload": "今日工作量",
    "secondaryC.devComp.utilization": "设备利用率",
    "secondaryC.devComp.lastMaintenance": "最后维保：",
    "secondaryC.devComp.detail": "详情",
    "secondaryC.devComp.examInProgress": "检查中",
    "secondaryC.devComp.startExam": "开始检查",
    "secondaryC.devComp.maintenance": "维保",
    "secondaryC.devComp.confirmDeleteDevice": "确认删除该设备？",
    "secondaryC.devComp.deleteNoRestore": "删除后不可恢复",
    "secondaryC.devComp.uptime": "开机率",
    "secondaryC.devComp.mtbf": "MTBF（故障间隔）",
    "secondaryC.devComp.maintHistory": "维保历史记录",
    "secondaryC.devComp.recordCount": "共 {{count}} 条记录",
    "secondaryC.devComp.searchMaint": "搜索设备/工程师/内容...",
    "secondaryC.devComp.maintType": "维保类型",
    "secondaryC.devComp.engineer": "工程师",
    "secondaryC.devComp.deviceName": "设备名称",
    "secondaryC.devComp.maintDate": "维保日期",
    "secondaryC.devComp.maintContent": "维保内容",
    "secondaryC.devComp.cost": "费用",
    "secondaryC.devComp.result": "结果",
    "secondaryC.devComp.nextDate": "下次日期",
    "secondaryC.devComp.planList": "保养计划列表（季度/半年/年度）",
    "secondaryC.devComp.searchPlan": "搜索设备/负责人/内容...",
    "secondaryC.devComp.planType": "保养类型",
    "secondaryC.devComp.assignee": "负责人",
    "secondaryC.devComp.planDate": "计划日期",
    "secondaryC.devComp.estimatedCost": "预计费用",
    "secondaryC.devComp.action": "操作",
    "secondaryC.devComp.complete": "完成",
    "secondaryC.devComp.ganttPrevPage": "上一页",
    "secondaryC.devComp.ganttNextPage": "下一页",
  },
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
