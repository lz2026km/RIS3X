const zh: Record<string, string> = {
  "advR.loadFailed": "不良反应列表加载失败",
  "advR.editUnsupported": "后端不支持修改不良反应记录, 请新增记录",

  "deviceFault.submitFailed": "故障报修提交失败",
  "deviceFault.submitSuccess": "故障报修已提交",
  "deviceFault.statusUpdateUnsupported":
    "后端未提供故障状态/工程师更新接口, 该操作已禁用",

  "qcPage.apiUnavailable": "接口不可用",
  "qcPage.derivedStats": "派生统计 (基于接口返回的最近评分)",
  "qcPage.apiDataSource": "接口数据",

  "cqc.derivedStats": "派生统计",

  "opsCenter.materialAdd": "新增耗材",
  "opsCenter.materialName": "耗材名称",
  "opsCenter.materialCategory": "分类",
  "opsCenter.materialQuantity": "库存数量",
  "opsCenter.materialUnit": "单位",
  "opsCenter.materialMinStock": "最低库存",
  "opsCenter.materialNameRequired": "请输入耗材名称",
  "opsCenter.materialCategoryRequired": "请输入分类",
  "opsCenter.materialUnitRequired": "请输入单位",
  "opsCenter.materialAddSuccess": "耗材已新增",
  "opsCenter.materialAddFailed": "新增耗材失败",

  // [v3.0.6.16-4b] 阶段 4b/5 方法级接通
  "stage4b.patient.saveFailed": "保存患者失败",
  "stage4b.patient.registerFailed": "登记患者失败",

  "stage4b.delivery.ackInfo": "真实回执",
  "stage4b.delivery.ackSource": "来源",
  "stage4b.delivery.ackNote": "备注",
  "stage4b.delivery.ackAt": "回执时间",
  "stage4b.delivery.ackLoadFailed": "回执查询失败",

  "w8Report.fieldSpecs.loadFailed": "字段规范加载失败",
  "w8Report.fieldSpecs.required": "必填",
  "w8Report.fieldSpecs.reference": "参考区间",
  "w8Report.fieldSpecs.noReference": "无参考区间",
  "w8Report.fieldSpecs.unit": "单位",
  "w8Report.fieldSpecs.allowed": "允许值",
  "w8Report.fieldSpecs.empty": "暂无字段规范",

  "stage4b.revision.compareVersion": "比对",
  "stage4b.revision.compareTitle": "版本差异 · {{version}}",
  "stage4b.revision.compareFailed": "版本比对失败",
  "stage4b.revision.fromVersion": "起始版本 v{{version}}",
  "stage4b.revision.toVersion": "目标版本 v{{version}}",
  "stage4b.revision.changedFields": "变更字段 {{count}} 项",
  "stage4b.revision.noChange": "无字段变更",
  "stage4b.revision.changed": "已变更",
  "stage4b.revision.before": "变更前",
  "stage4b.revision.after": "变更后",

  "stage4b.critical.nationalDict": "国标 13 类字典",
  "stage4b.critical.dictLoadFailed": "国标字典加载失败",
  "stage4b.critical.dictEmpty": "暂无国标字典数据",

  "contrastObservation.refreshDetail": "刷新详情",
  "contrastObservation.detailLoadFailed": "留观详情加载失败",
  "contrastObservation.detailTitle": "留观详情",
  "contrastObservation.records": "观察记录",

  "stage4b.equip.updateSuccess": "设备台账已更新",
  "stage4b.equip.updateFailed": "更新设备台账失败",
  "stage4b.equip.editTitle": "编辑设备台账 · {{name}}",
  "stage4b.equip.save": "保存",
  "stage4b.equip.nextMaintenance": "下次维保日期",

  "stage4b.appt.avgWaitLoadFailed": "技师看板加载失败",
  "stage4b.appt.capacityLoadFailed": "时段容量加载失败",
  "stage4b.appt.kpiLoadFailed": "KPI 数据加载失败",
  "stage4b.appt.editRoom": "编辑",
  "stage4b.appt.editRoomTitle": "编辑诊室",
  "stage4b.appt.saveRoom": "保存",
  "stage4b.appt.roomUpdated": "诊室已更新",
  "stage4b.appt.roomUpdateFailed": "更新诊室失败",
  "stage4b.appt.template": "提醒模板",
  "stage4b.appt.templatePlaceholder": "选择模板",
  "stage4b.appt.templateLoadFailed": "提醒模板加载失败",
  "stage4b.appt.audit": "操作审计",
  "stage4b.appt.auditLoadFailed": "预约审计加载失败",
  "stage4b.appt.auditEmpty": "暂无预约操作审计",
  "stage4b.appt.colAction": "操作",
  "stage4b.appt.colAppointment": "预约 ID",
  "stage4b.appt.colActor": "操作人",
  "stage4b.appt.colAt": "时间",
};

export default { zh };
