// [v3.0.6.17-4] 危急值合规对齐 (read-back / SLA / 单步状态机 / 作废与闭环区分)
// 由 appI18n.ts 通过 import.meta.glob 自动合并。

export default {
  zh: {
    "cvModals.readBackLabel": "复述危急值内容",
    "cvModals.readBackPlaceholder": "请复述危急值原文 (须包含关键数值)",
    "cvModals.readBackHint":
      "接收人必须复述原文；关键数值不一致时后端将拒绝 (400)",
    "cvModals.readBackRequired": "请先复述危急值内容 (至少 4 个字符)",
    "criticalCompliance.slaNotifyOverdue": "通知超时 (>5 分钟)",
    "criticalCompliance.slaAckOverdue": "接收超时 (>10 分钟)",
    "criticalCompliance.elapsed": "已发现 {{min}} 分钟",
    "criticalCompliance.cancelled": "已作废",
    "criticalCompliance.closedLoop": "已闭环",
    "criticalCompliance.readBack": "复述内容",
    "criticalCompliance.readBackBy": "复述人",
    "criticalCompliance.readBackAt": "复述时间",
    "criticalCompliance.receivedBy": "接收人",
    "criticalCompliance.receiveNote": "接收备注",
    "criticalCompliance.severity.CRITICAL": "危及生命",
    "criticalCompliance.severity.URGENT": "危急",
    "criticalCompliance.severity.HIGH": "高危",
    "criticalCompliance.severity.LOW": "警告",
    "criticalCompliance.trendEmpty": "近 7 日暂无危急值数据",
    "criticalCompliance.timeDistEmpty": "暂无可统计的处理时长",
    "criticalCompliance.noData": "暂无数据",
    "criticalCompliance.triggerResolve": "处理触发",
    "criticalCompliance.triggerResolveComment": "处理备注",
    "criticalCompliance.triggerResolvePlaceholder": "填写处理措施/结果",
    "criticalCompliance.triggerResolved": "触发项已处理",
    "criticalV2.resolveFailed": "处理触发失败",
    "cv5.startProcessing": "开始处理",
    "cv5.phoneCall": "电话通知",
  },
};
