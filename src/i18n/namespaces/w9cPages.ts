// [W9C] Batch C pages UI chrome keys (RegionalReport / CriticalValue / ReportReview /
// ReportRevisions / ReportPage / PatientPage). Merged automatically by appI18n.ts
// via import.meta.glob. flat keys.

export default {
  zh: {
    // ---- RegionalReportPage / CriticalValuePage (危急值 + 区域) ----
    "w9c.regional.settingsSaved": "设置已保存 (机构: {{institution}})",
    "w9c.regional.notFilled": "未填写",
    "w9c.regional.avgResponse18": "18分钟",
    "w9c.regional.avgResponse15": "15分钟",
    "w9c.critical.transferredFollowUp":
      "危急值 {{id}} 已转随访，计划随访日期：{{date}}",
    "w9c.critical.transferFollowUpSuccess":
      "转随访成功！随访编号：{{id}}，计划随访日期：{{date}}",
    "w9c.critical.confirmBatchNotify":
      "确定要批量发送通知给 {{count}} 个危急值吗？",
    "w9c.critical.confirmBatchProcess":
      "确定要批量标记处理 {{count}} 个危急值吗？",
    "w9c.critical.batchNotifySuccess": "已成功发送 {{count}} 条通知",
    "w9c.critical.batchProcessSuccess": "已成功标记处理 {{count}} 条记录",
    "w9c.critical.confirmBatchAck": "确定要批量确认 {{count}} 个危急值吗？",
    "w9c.critical.confirmBatchResolve": "确定要批量处理 {{count}} 个危急值吗？",

    // ---- ReportRevisionsPage ----
    "w9c.reportRev.notifyTitle": "报告已更新（修订）",
    "w9c.reportRev.notifyContent":
      "{{patient}} 的报告 {{reportId}} 已发布修订版（{{version}} · {{action}}），请登录患者端查看。",
    "w9c.reportRev.notifySentTo": "已发送通知给 {{name}}",
    "w9c.reportRev.withdrawConfirm":
      "撤回后报告 {{reportId}} 将置为「已撤回 (WITHDRAWN)」，患者端不可见。是否继续？",
    "w9c.reportRev.withdrawReason": "报告修订页手动撤回",
    "w9c.reportRev.withdrawSuccess": "报告 {{reportId}} 已撤回（WITHDRAWN）",
    "w9c.reportRev.addendumSuccess":
      "报告 {{reportId}} 已置为修订中 (AMENDING)，补发说明已记录",
    "w9c.reportRev.finalPreviewTitle":
      "终版预览 · {{reportId}} {{version}}（{{action}}）",
    "w9c.reportRev.createAddendumTitle": "创建修订/补发 · {{reportId}}",
    "w9c.reportRev.createAddendumBody":
      "将报告 {{reportId}} 置为修订中 (AMENDING)，修订完成后需重新签署发布。当前已有 {{count}} 个版本。",

    // ---- ReportReviewPage ----
    "w9c.reportReview.unknownPatient": "未知患者",
    "w9c.reportReview.defaultBodyPart": "胸部",
    "w9c.reportReview.defaultDoctorName": "报告医师",
    "w9c.reportReview.defaultDoctorTitle": "医师",
    "w9c.reportReview.minutesAgo": "{{count}} 分钟前",
    "w9c.reportReview.hoursAgo": "{{count}} 小时前",
    "w9c.reportReview.daysAgo": "{{count}} 天前",
    "w9c.reportReview.overdueH": "超时 {{hours}}h",
    "w9c.reportReview.hoursWithin": "{{hours}}h 内",
    "w9c.reportReview.hoursAfter": "{{hours}}h 后",
    "w9c.reportReview.approvedWithStage": "已通过 ({{stage}})",
    "w9c.reportReview.criticalNotifyTitle": "审核发布后检测: {{hits}}",
    "w9c.reportReview.criticalNotifyDesc":
      "报告 {{reportId}} 审核后命中危急值关键词: {{hits}}",
    "w9c.reportReview.fullPreviewTitle":
      "报告全屏预览 · {{patient}} {{bodyPart}}",
    "w9c.reportReview.submitLabel": "提交{{stage}}（{{name}}）",

    // ---- ReportPage ----
    "w9c.reportPage.presetLoaded": "已加载筛选预置「{{name}}」",
    "w9c.reportPage.presetSaved": "当前筛选已保存为「{{name}}」",
    "w9c.reportPage.presetDeleted": "预置「{{name}}」已删除",
    "w9c.reportPage.exportQueued": "后端入队中 ({{count}} 份)...",
    "w9c.reportPage.exportInProgress":
      "导出中... 成功 {{done}} 份 / 失败 {{failed}} 份",
    "w9c.reportPage.exportComplete": "导出完成:成功 {{done}} 份{{failSuffix}}",
    "w9c.reportPage.exportFailSuffix": ",失败 {{failed}} 份",
    "w9c.reportPage.exportReport": "导出报表",
    "w9c.reportPage.exportPdf": "导出PDF",
    "w9c.reportPage.bulkExport": "批量导出",
    "w9c.reportPage.reviseStarted": "报告 {{id}} 已进入修订流程",
    "w9c.reportPage.reviseFailed": "修订失败:{{msg}}",
    "w9c.reportPage.unknownError": "未知错误",
    "w9c.reportPage.republishSuccess": "报告 {{id}} 补发成功",
    "w9c.reportPage.republishFailed": "补发失败:{{msg}}",
    "w9c.reportPage.approvalReason":
      "报告导出审批申请: {{id}} ({{patient}} · {{exam}})",
    "w9c.reportPage.approvalFailed": "审批申请失败:{{msg}}",
    "w9c.reportPage.criticalTransferred": "报告 {{id}} 已转入危急值流程",
    "w9c.reportPage.criticalTransferFailed": "转入失败:{{msg}}",
    "w9c.reportPage.deleteReason": "用户 {{name}} 删除报告",
    "w9c.reportPage.deleteSuccess": "报告 {{id}} 已删除",
    "w9c.reportPage.deleteFailed": "删除失败:{{msg}}",
    "w9c.reportPage.lesionCreated":
      "已从报告提取并创建 {{count}} 个病灶追踪记录",
    "w9c.reportPage.offlineTitle": "离线报告",
    "w9c.reportPage.offlineHeading": "影像检查报告",
    "w9c.reportPage.offlinePatientMeta":
      "患者: {{patient}} · {{modality}} {{bodyPart}} · 报告号: {{reportId}} · 检查号: {{accession}}",
    "w9c.reportPage.offlineSavedAt": "离线保存时间: {{time}}",
    "w9c.reportPage.offlineFindings": "检查所见",
    "w9c.reportPage.offlineDiagnosis": "诊断意见",
    "w9c.reportPage.offlineImpression": "影像印象",
    "w9c.reportPage.offlineDisclaimer": "电子报告与纸质报告具有同等法律效力。",
    "w9c.reportPage.offlineSaved": "报告 {{id}} 已保存至离线包",
    "w9c.reportPage.specialSupplementStarted": "已进入补充流程",
    "w9c.reportPage.specialRectifyStarted": "已进入整改",
    "w9c.reportPage.specialRedistributeStarted": "已发起跨院区重分配",
    "w9c.reportPage.specialEscalated": "已升级",
    "w9c.reportPage.specialActionDone": "报告 {{id}} {{result}}",
    "w9c.reportPage.actionFailed": "{{action}}失败:{{msg}}",
    "w9c.reportPage.networkError": "网络错误",
    "w9c.reportPage.actionSupplement": "补充报告",
    "w9c.reportPage.actionRectify": "整改",
    "w9c.reportPage.actionRedistribute": "跨院区重分配",
    "w9c.reportPage.actionEscalate": "升级",
    "w9c.reportPage.weekTotalSub": "本周共 {{count}} 份",
    "w9c.reportPage.pendingShareSub": "占总数 {{pct}}%",
    "w9c.reportPage.criticalPositiveSub": "含阳性 {{count}} 例",
    "w9c.reportPage.positiveRateSub": "阳性率 {{pct}}%",
    "w9c.reportPage.presetTagTooltip":
      "加载预置「{{name}}」(点击加载, 关闭删除)",
    "w9c.reportPage.bulkPublishComplete":
      "批量发布完成:成功 {{done}} 份{{failSuffix}}",
    "w9c.reportPage.bulkDeleteReason": "批量删除",
    "w9c.reportPage.bulkDeleteComplete":
      "批量删除完成:成功 {{done}} 份{{failSuffix}}",
    "w9c.reportPage.bulkSubmitComplete":
      "批量提交审核完成:成功 {{done}} 份{{failSuffix}}",
    "w9c.reportPage.bulkReviewComplete":
      "批量审核完成:成功 {{done}} 份{{failSuffix}}",
    "w9c.reportPage.bulkSignComplete":
      "批量签署完成:成功 {{done}} 份{{failSuffix}}",
    "w9c.reportPage.bulkArchiveComplete":
      "批量归档完成:成功 {{done}} 份{{failSuffix}}",
    "w9c.reportPage.actionSuccessGeneric": "{{action}}成功",
    "w9c.reportPage.actionNamePublish": "发布",
    "w9c.reportPage.actionNameDelete": "删除",
    "w9c.reportPage.currentUser": "当前用户",

    // ---- PatientPage (图表枚举标签) ----
    "w9c.patient.typeOutpatient": "门诊",
    "w9c.patient.typeInpatient": "住院",
    "w9c.patient.typePhysical": "体检",
    "w9c.patient.typeEmergency": "急诊",
    "w9c.patient.genderMale": "男",
    "w9c.patient.genderFemale": "女",
    "w9c.patient.examTimesLabel": "{{count}}次",
  },
};
