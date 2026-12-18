// [v3.0.6.18-6b] 阶段 6B 控件与布局修复文案 (报告审核 / 质控 / 患者 / 工作列表打印 / 及时率)
// 由 appI18n.ts 通过 import.meta.glob('./namespaces/*.ts') 自动合并, 扁平键。

export default {
  zh: {
    "stage6bUi.reportReview.contentMissing": "报告内容缺失, 无法审核",
    "stage6bUi.qc.exportCsv": "导出 CSV",
    "stage6bUi.qc.peerReviewNoApi":
      "盲审评分需在统一质控评分台的抽查双盲流程中完成",
    "stage6bUi.qc.agreementUnavailable": "一致性数据不可用",
    "stage6bUi.patient.printBlocked": "浏览器拦截了打印窗口, 请允许弹窗后重试",
    "stage6bUi.patient.labelTitle": "患者信息标签",
    "stage6bUi.worklist.examNotFound": "未找到该检查记录",
    "stage6bUi.worklist.examTime": "检查时间",
    "stage6bUi.timeliness.noTarget": "未设目标",
  },
};
