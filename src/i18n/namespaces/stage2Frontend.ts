// 阶段2C 前端对接 (预约/签到/分诊/叫号/MWL) 命名空间字典
// 注意: 使用完整点分键名; zh 与 en 一一对应

export default {
  zh: {
    // ---- 预约 ----
    "stage2Frontend.appt.patientRequired": "请选择真实患者 (患者 ID 不能为空)",
    "stage2Frontend.appt.patientSearch": "患者搜索 (ID / 身份证 / 电话)",
    "stage2Frontend.appt.patientSearchPlaceholder":
      "输入患者 ID、身份证号或手机号",
    "stage2Frontend.appt.noPatient": "未找到匹配患者",
    "stage2Frontend.appt.rulesSaveFailed": "预约规则保存失败",
    "apptPage.autoAssignFailed": "候补自动分配失败",
    "apptPage.waitlistAssigned": "候补已自动分配并创建预约",
    // ---- 预约管理行级动作 ----
    "stage2Frontend.apptMgmt.batchSelected": "已选 {{count}} 条",
    "stage2Frontend.apptMgmt.batchConfirm": "批量确认",
    "stage2Frontend.apptMgmt.batchCheckIn": "批量签到",
    "stage2Frontend.apptMgmt.batchCancel": "批量取消",
    "stage2Frontend.apptMgmt.actionDone": "操作成功",
    "stage2Frontend.apptMgmt.actionFailed": "操作失败",
    "stage2Frontend.apptMgmt.createFailed": "新建预约失败",
    "stage2Frontend.apptMgmt.createFieldsRequired":
      "请选择患者、检查项目与设备",
    "apptMgmt.invalidTime": "时间格式无效",
    "stage2Frontend.apptMgmt.print": "打印预约单",
    "stage2Frontend.apptMgmt.remind": "发送提醒",
    "stage2Frontend.apptMgmt.remindSent": "提醒计划已创建",
    "stage2Frontend.apptMgmt.confirm": "确认预约",
    "stage2Frontend.apptMgmt.register": "登记",
    "stage2Frontend.apptMgmt.checkIn": "签到",
    "stage2Frontend.apptMgmt.start": "开始检查",
    "stage2Frontend.apptMgmt.complete": "完成",
    "stage2Frontend.apptMgmt.noShow": "标记失约",
    "stage2Frontend.apptMgmt.restore": "恢复预约",
    // ---- 自助签到机 ----
    "stage2Frontend.kiosk.confirmExam": "检查项目",
    "stage2Frontend.kiosk.examAt": "检查时间",
    "stage2Frontend.kiosk.examAtUnknown": "以现场安排为准",
    "stage2Frontend.kiosk.confirmTime": "签到时间",
    "stage2Frontend.kiosk.queueNumber": "您的队列号",
    "stage2Frontend.kiosk.room": "检查室",
    // ---- 患者门户 ----
    "stage2Frontend.portal.checkInFailed": "签到失败",
    // ---- 分诊 ----
    "stage2Frontend.triage.newTriage": "新增分诊",
    "stage2Frontend.triage.selectArrived": "选择已到检患者",
    "stage2Frontend.triage.arrivedEmpty": "暂无已到检患者",
    "stage2Frontend.triage.arrivedExam": "到检检查",
    "stage2Frontend.triage.doctorRequired": "请选择分诊医生",
    "stage2Frontend.triage.created": "分诊已创建",
    "stage2Frontend.triage.createFailed": "分诊创建失败",
    "stage2Frontend.triage.selectDoctor": "选择医生",
    "stage2Frontend.triage.noDoctor": "未加载到医生列表",
    "stage2Frontend.triage.realExamRequired": "请选择真实的到检检查",
    // ---- 叫号 ----
    "stage2Frontend.queue.loadFailed": "叫号队列加载失败",
    "stage2Frontend.queue.callFailed": "叫号失败",
    "stage2Frontend.queue.recallFailed": "重呼失败",
    "stage2Frontend.queue.completeFailed": "完成失败",
    "stage2Frontend.queue.skip": "过号",
    "stage2Frontend.queue.skipped": "已过号",
    "stage2Frontend.queue.checkedIn": "已签到",
    "stage2Frontend.queue.call": "叫号",
    "stage2Frontend.queue.recall": "重呼",
    "stage2Frontend.queue.complete": "完成",
    "stage2Frontend.queue.roomEmpty": "暂无检查室数据",
    // ---- MWL ----
    "stage2Frontend.mwl.studyUid": "Study Instance UID",
    "stage2Frontend.mwl.invalidUid": "非法 UID",
    "stage2Frontend.mwl.sourceSeed": "SEED",
    "stage2Frontend.mwl.sourceDb": "DB",
    "stage2Frontend.mwl.aeTitle": "AE Title",
  },
};
