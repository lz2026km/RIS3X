// [G005] 死按钮修复批 (W1): 通道编辑 / 初核详情 / 挂片删除 / AI报告保存 / PACS导出 / 通话 / 导板预览
// 平面键 zh + en, 由 appI18n 的 import.meta.glob 自动合并

export default {
  zh: {
    "w1Buttons.channel.title": "编辑通道配置",
    "w1Buttons.channel.name": "通道名称",
    "w1Buttons.channel.host": "主机地址",
    "w1Buttons.channel.port": "端口",
    "w1Buttons.channel.rateLimit": "限流 (次/分)",
    "w1Buttons.channel.maxRetries": "最大重试次数",
    "w1Buttons.channel.save": "保存",
    "w1Buttons.channel.cancel": "取消",
    "w1Buttons.channel.saved": "通道配置已保存: {{name}}",
    "w1Buttons.channel.nameRequired": "请输入通道名称",

    "w1Buttons.checklist.detailTitle": "初核清单详情",
    "w1Buttons.checklist.close": "关闭",
    "w1Buttons.checklist.openReport": "打开报告",
    "w1Buttons.checklist.patient": "患者",
    "w1Buttons.checklist.modality": "模态",
    "w1Buttons.checklist.bodyPart": "检查部位",
    "w1Buttons.checklist.priority": "优先级",
    "w1Buttons.checklist.status": "状态",
    "w1Buttons.checklist.deadline": "截止",
    "w1Buttons.checklist.qualityScore": "质量评分",
    "w1Buttons.checklist.author": "报告医生",
    "w1Buttons.checklist.submittedAt": "提交时间",
    "w1Buttons.checklist.reportId": "报告 ID",
    "w1Buttons.checklist.rectify": "整改次数",
    "w1Buttons.checklist.critical": "危急发现",
    "w1Buttons.checklist.cosign": "需双签",
    "w1Buttons.checklist.yes": "是",
    "w1Buttons.checklist.no": "否",

    "w1Buttons.hanging.deleteConfirm": "确认删除协议「{{name}}」？",
    "w1Buttons.hanging.deleted": "协议已删除: {{name}}",
    "w1Buttons.hanging.ok": "删除",
    "w1Buttons.hanging.cancel": "取消",

    "w1Buttons.aiReport.saved": "报告草稿已保存到本地",
    "w1Buttons.aiReport.saveFailed": "保存失败，请重试",

    "w1Buttons.pacs.exported": "DICOM 检查清单已导出: {{name}}",

    "w1Buttons.tele.call": "呼叫",
    "w1Buttons.tele.calling": "正在呼叫... 已发起会诊通话",
    "w1Buttons.tele.callEnded": "通话已结束",

    "w1Buttons.dental.previewTitle": "导板设计预览",
    "w1Buttons.dental.previewHint":
      "演示数据预览，实际导板文件需由后端导出 STL。",
    "w1Buttons.dental.close": "关闭",
  },
};
