// [v3.0.6.24-2] Round D: 二级页面 UI 标签第三轮 i18n 补齐
// 由 appI18n.ts 的 import.meta.glob("./namespaces/*.ts") 自动合并, 不改 appI18n.ts。
// 仅覆盖 UI 标签/按钮/表头/提示语/空态/单位/文件名; 医疗数据内容保留中文。
export default {
  zh: {
    // ---- ClinicalDataPage ----
    "secondaryE.clinical.dimCompleteness": "完整性",
    "secondaryE.clinical.dimTimeliness": "及时性",
    "secondaryE.clinical.dimAccuracy": "准确性",
    "secondaryE.clinical.dimConsistency": "一致性",
    "secondaryE.clinical.subCompleteness": "完整度",
    "secondaryE.clinical.subTimeliness": "及时度",
    "secondaryE.clinical.subAccuracy": "准确度",
    "secondaryE.clinical.subConsistency": "一致度",

    // ---- SchedulePage ----
    "secondaryE.schedule.weekdaySun": "周日",
    "secondaryE.schedule.weekdayMon": "周一",
    "secondaryE.schedule.weekdayTue": "周二",
    "secondaryE.schedule.weekdayWed": "周三",
    "secondaryE.schedule.weekdayThu": "周四",
    "secondaryE.schedule.weekdayFri": "周五",
    "secondaryE.schedule.weekdaySat": "周六",
    "secondaryE.schedule.dateCht": "{{month}}月{{day}}日{{weekday}}",
    "secondaryE.schedule.rangeSameMonth": "{{sm}}月{{sd}}日 - {{ed}}日",
    "secondaryE.schedule.rangeCrossMonth":
      "{{sm}}月{{sd}}日 - {{em}}月{{ed}}日",
    "secondaryE.schedule.exportFileName": "排班表-{{date}}",
    // ---- InsuranceAuditPage ----
    "secondaryE.insurance.voucherTypeExam": "检查费",
    "secondaryE.insurance.voucherTypeDrug": "药品费",
    "secondaryE.insurance.voucherTypeMaterial": "材料费",
    "secondaryE.insurance.drugCatCt": "CT对比剂",
    "secondaryE.insurance.drugCatMri": "MRI对比剂",
    "secondaryE.insurance.voucherCancelled": "已作废",
    "secondaryE.insurance.avgReviewMinutes": "{{value}}分钟",
    // ---- StatisticsPage ----
    "secondaryE.stats.gradeExcellent": "优秀",
    "secondaryE.stats.gradeGood": "良好",
    "secondaryE.stats.gradeQualified": "合格",
    "secondaryE.stats.gradeUnqualified": "不合格",
    "secondaryE.stats.revenueWan": "¥{{value}}万",

    // ---- DevicePage ----
    "secondaryE.common.weekdayMon": "周一",
    "secondaryE.common.weekdayTue": "周二",
    "secondaryE.common.weekdayWed": "周三",
    "secondaryE.common.weekdayThu": "周四",
    "secondaryE.common.weekdayFri": "周五",
    "secondaryE.common.weekdaySat": "周六",
    "secondaryE.common.weekdaySun": "周日",
    "secondaryE.device.csvHeader": "设备ID,名称,模态,状态,利用率(%)",
    "secondaryE.device.exportFileName": "设备批量导出_{{count}}",
    "secondaryE.device.unitDevices": "{{count}} 台",
    "secondaryE.device.unitHours": "{{count}} 小时",
    "secondaryE.device.unitWan": "¥{{value}} 万",
    "secondaryE.device.unitDays": "{{count}} 天",

    // ---- TermLibraryPage ----
    "secondaryE.term.uncategorized": "未分类",
    // @@ZH-END@@
  },
  en: {
    // @@EN-START@@
    // ---- StatisticsPage ----
    "secondaryE.stats.gradeExcellent": "Excellent",
    "secondaryE.stats.gradeGood": "Good",
    "secondaryE.stats.gradeQualified": "Qualified",
    "secondaryE.stats.gradeUnqualified": "Unqualified",
    "secondaryE.stats.revenueWan": "¥{{amount}}",

    // ---- DevicePage ----
    "secondaryE.common.weekdayMon": "Mon",
    "secondaryE.common.weekdayTue": "Tue",
    "secondaryE.common.weekdayWed": "Wed",
    "secondaryE.common.weekdayThu": "Thu",
    "secondaryE.common.weekdayFri": "Fri",
    "secondaryE.common.weekdaySat": "Sat",
    "secondaryE.common.weekdaySun": "Sun",
    "secondaryE.device.csvHeader":
      "Device ID,Name,Modality,Status,Utilization(%)",
    "secondaryE.device.exportFileName": "devices-export-{{count}}",
    "secondaryE.device.unitDevices": "{{count}} devices",
    "secondaryE.device.unitHours": "{{count}} h",
    "secondaryE.device.unitWan": "¥{{amount}}",
    "secondaryE.device.unitDays": "{{count}} days",

    // ---- TermLibraryPage ----
    "secondaryE.term.uncategorized": "Uncategorized",
    // ---- InsuranceAuditPage ----
    "secondaryE.insurance.voucherTypeExam": "Exam fee",
    "secondaryE.insurance.voucherTypeDrug": "Drug fee",
    "secondaryE.insurance.voucherTypeMaterial": "Material fee",
    "secondaryE.insurance.drugCatCt": "CT contrast",
    "secondaryE.insurance.drugCatMri": "MRI contrast",
    "secondaryE.insurance.voucherCancelled": "Voided",
    "secondaryE.insurance.avgReviewMinutes": "{{value}} min",
    // ---- ClinicalDataPage ----
    "secondaryE.clinical.dimCompleteness": "Completeness",
    "secondaryE.clinical.dimTimeliness": "Timeliness",
    "secondaryE.clinical.dimAccuracy": "Accuracy",
    "secondaryE.clinical.dimConsistency": "Consistency",
    "secondaryE.clinical.subCompleteness": "Completeness",
    "secondaryE.clinical.subTimeliness": "Timeliness",
    "secondaryE.clinical.subAccuracy": "Accuracy",
    "secondaryE.clinical.subConsistency": "Consistency",

    // ---- SchedulePage ----
    "secondaryE.schedule.weekdaySun": "Sun",
    "secondaryE.schedule.weekdayMon": "Mon",
    "secondaryE.schedule.weekdayTue": "Tue",
    "secondaryE.schedule.weekdayWed": "Wed",
    "secondaryE.schedule.weekdayThu": "Thu",
    "secondaryE.schedule.weekdayFri": "Fri",
    "secondaryE.schedule.weekdaySat": "Sat",
    "secondaryE.schedule.dateCht": "{{weekday}}, {{month}}/{{day}}",
    "secondaryE.schedule.rangeSameMonth": "{{sm}}/{{sd}} - {{ed}}",
    "secondaryE.schedule.rangeCrossMonth": "{{sm}}/{{sd}} - {{em}}/{{ed}}",
    "secondaryE.schedule.exportFileName": "schedule-{{date}}",
    // @@EN-END@@
  },
};
