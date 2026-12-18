// [v3.0.6.25-1] Round B: 二级页面 UI 标签第五轮 i18n 补齐
// 由 appI18n.ts 的 import.meta.glob("./namespaces/*.ts") 自动合并, 不改 appI18n.ts。
// 仅覆盖 UI 标签/按钮/表头/提示语/空态/单位/文件名; 医疗数据内容保留中文。

export default {
  zh: {
    // ---- 通用 ----
    "secondaryG.common.all": "全部",
    "secondaryG.common.unknown": "未知",
    "secondaryG.common.monthJan": "1月",
    "secondaryG.common.monthFeb": "2月",
    "secondaryG.common.monthMar": "3月",
    "secondaryG.common.monthApr": "4月",
    "secondaryG.common.monthMay": "5月",
    "secondaryG.common.monthJun": "6月",
    "secondaryG.common.monthJul": "7月",
    "secondaryG.common.monthAug": "8月",
    "secondaryG.common.monthSep": "9月",
    "secondaryG.common.monthOct": "10月",
    "secondaryG.common.monthNov": "11月",
    "secondaryG.common.monthDec": "12月",

    // ---- CancerScreenPage ----
    "secondaryG.cancer.screenBreastUs": "乳腺超声",
    "secondaryG.cancer.screenGi": "消化道",
    "secondaryG.cancer.genderFemale": "女",
    "secondaryG.cancer.genderMale": "男",
    "secondaryG.cancer.optNone": "无",
    "secondaryG.cancer.optYes": "有",
    "secondaryG.cancer.optQuitSmoking": "已戒",
    "secondaryG.cancer.optSmoking": "正在吸",
    "secondaryG.cancer.optMild": "轻微",
    "secondaryG.cancer.optObvious": "明显",
    "secondaryG.cancer.optOther": "其他",
    "secondaryG.cancer.optCopdTb": "COPD/结核",
    "secondaryG.cancer.optRiskLow": "低风险",
    "secondaryG.cancer.optRiskMedium": "中风险",
    "secondaryG.cancer.optRiskHigh": "高风险",
    "secondaryG.cancer.ageUnder40": "<40岁",
    "secondaryG.cancer.age40to50": "40-50岁",
    "secondaryG.cancer.age50to60": "50-60岁",
    "secondaryG.cancer.ageOver60": ">60岁",
    "secondaryG.cancer.instCount": "{{count}}家",
    "secondaryG.cancer.personCount": "{{count}}人",
    "secondaryG.cancer.personPercent": "{{count}}人 ({{percent}}%)",

    // ---- ExamPage ----
    "secondaryG.exam.qualityExcellent": "优",
    "secondaryG.exam.qualityGood": "良",
    "secondaryG.exam.qualityPoor": "差",
    "secondaryG.exam.transferEmergencyToInpatient": "急诊→住院",
    "secondaryG.exam.transferInpatientToDepartment": "住院→转科",
    "secondaryG.exam.transferOutpatientToExam": "门诊→检查",

    // ---- StatisticsPage ----
    "secondaryG.stats.ptOutpatient": "门诊",
    "secondaryG.stats.ptInpatient": "住院",
    "secondaryG.stats.ptEmergency": "急诊",
    "secondaryG.stats.ptPhysical": "体检",
    "secondaryG.stats.ptTransferred": "外院转入",
    "secondaryG.stats.statusNormal": "正常",

    // ---- PrintManagementPage ----
    "secondaryG.print.studyFilmPrint": "胶片打印",
    "secondaryG.print.dicomPrinter": "DICOM 打印机",
    "secondaryG.print.system": "系统",
    "secondaryG.print.mediumBlueFilm": "蓝基胶片",

    // ---- DevicePage / EquipmentLifecyclePage ----
    "secondaryG.device.other": "其他",
    "secondaryG.equip.resultQualified": "合格",
    "secondaryG.equip.resultRepaired": "已修复",
    "secondaryG.equip.resultCompleted": "已完成",
    "secondaryG.equip.resultRetireRecommended": "建议报废",
    "secondaryG.equip.resultProcessing": "处理中",

    // ---- FindingLibraryPage / NationalReportPage ----
    "secondaryG.finding.ultrasound": "超声",
    "secondaryG.national.draft": "草稿",
    // @@ZH-END@@
  },
};
