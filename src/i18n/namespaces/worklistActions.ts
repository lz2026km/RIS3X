// [v3.0.6.18-5A] 工作列表单行动作 / 改约 / 批量检查室 / 导出文案
// 由 appI18n.ts 通过 import.meta.glob('./namespaces/*.ts') 自动合并。

export default {
  zh: {
    "worklistActions.checkin": "签到",
    "worklistActions.start": "开始检查",
    "worklistActions.pause": "暂停检查",
    "worklistActions.resume": "恢复检查",
    "worklistActions.complete": "完成检查",
    "worklistActions.cancel": "取消检查",
    "worklistActions.retakeRequest": "申请重拍",
    "worklistActions.retakeApprove": "重拍审批",
    "worklistActions.retakeRegister": "重拍登记",
    "worklistActions.detail": "查看详情",
    "worklistActions.export": "导出 CSV",
    "worklistActions.success": "{{action}}成功",
    "worklistActions.failed": "{{action}}失败: {{message}}",
    "worklistActions.noActions": "当前状态无可执行操作",
    "worklistActions.batch.noEligible":
      "选中检查中没有可执行「{{action}}」的记录",
    "worklistActions.batch.skipped": "已跳过 {{count}} 项状态不满足的检查",
    "worklistActions.batch.pickOperation":
      "请先选择批量操作（改优先级 / 分配检查室 / 打印 / 导出）",

    "worklistActions.retake.requestTitle": "申请重拍",
    "worklistActions.retake.requestConfirm":
      "确认为 {{patient}} 申请重拍? 申请后需审批通过才能重新检查。",
    "worklistActions.retake.requested": "重拍申请已提交",
    "worklistActions.retake.approveTitle": "重拍审批",
    "worklistActions.retake.approveConfirm":
      "确认通过 {{patient}} 的重拍申请? 通过后技师可重新开始检查。",
    "worklistActions.retake.approved": "重拍申请已通过",
    "worklistActions.retake.registerConfirm":
      "确认对 {{patient}} 进行重拍登记? 检查将回到进行中。",
    "worklistActions.retake.registered": "重拍登记完成, 检查已回到进行中",

    "worklistActions.cancel.title": "取消检查",
    "worklistActions.cancel.message":
      "取消 {{patient}} 的检查, 该操作不可撤销。请填写取消原因:",
    "worklistActions.cancel.reasonLabel": "取消原因",
    "worklistActions.cancel.reasonPlaceholder": "例如: 患者临时离开 / 重复预约",
    "worklistActions.cancel.reasonRequired": "请填写取消原因",
    "worklistActions.cancel.confirm": "确认取消",
    "worklistActions.cancel.cancelled": "检查已取消",

    "worklistActions.reschedule.title": "改约检查",
    "worklistActions.reschedule.message":
      "调整 {{patient}} 的预约时间、设备与检查室",
    "worklistActions.reschedule.date": "日期",
    "worklistActions.reschedule.time": "时间",
    "worklistActions.reschedule.device": "检查设备",
    "worklistActions.reschedule.room": "检查室",
    "worklistActions.reschedule.unassigned": "不指定",
    "worklistActions.reschedule.save": "保存改约",
    "worklistActions.reschedule.saved": "改约成功",
    "worklistActions.reschedule.failed": "改约失败",
    "worklistActions.reschedule.dateRequired": "请选择改约日期",

    "worklistActions.export.fileName": "工作列表",
    "worklistActions.export.empty": "没有可导出的检查",
    "worklistActions.export.done": "已导出 {{count}} 项检查",
    "worklistActions.export.col.patientName": "患者姓名",
    "worklistActions.export.col.patientId": "患者ID",
    "worklistActions.export.col.accessionNumber": "检查号",
    "worklistActions.export.col.modality": "模态",
    "worklistActions.export.col.bodyPart": "部位",
    "worklistActions.export.col.status": "状态",
    "worklistActions.export.col.priority": "优先级",
    "worklistActions.export.col.device": "设备",
    "worklistActions.export.col.room": "检查室",
    "worklistActions.export.col.examDate": "检查日期",
    "worklistActions.export.col.examTime": "检查时间",
    "worklistActions.export.col.patientType": "患者类型",
    "worklistActions.export.col.gender": "性别",
    "worklistActions.export.col.age": "年龄",
    "worklistActions.export.col.radiologist": "报告医生",
    "worklistActions.export.col.referringDoctor": "申请医生",
    "worklistActions.export.col.images": "图像数",
    "worklistActions.export.col.createdAt": "登记时间",
  },
};
