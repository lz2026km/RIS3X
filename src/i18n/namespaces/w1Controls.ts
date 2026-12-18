// [G005 W1-Controls] P0/P1/P2 无效果控件真实化新增文案 (平面键 zh + en)
// 由 appI18n.ts 的 import.meta.glob('./namespaces/*.ts') 自动合并。

export default {
  zh: {
    // ── 1. 眼科 EMR 新建 ──
    "w1Controls.emr.title": "新建眼科病历",
    "w1Controls.emr.patientName": "患者姓名",
    "w1Controls.emr.patientNamePlaceholder": "请输入患者姓名",
    "w1Controls.emr.patientId": "患者ID",
    "w1Controls.emr.patientIdPlaceholder": "如 P100006 (选填)",
    "w1Controls.emr.chiefComplaint": "主诉",
    "w1Controls.emr.chiefComplaintPlaceholder": "如: 右眼视物模糊 3 天",
    "w1Controls.emr.diagnosis": "初步诊断",
    "w1Controls.emr.diagnosisPlaceholder": "如: 老年性白内障 (OD)",
    "w1Controls.emr.plan": "诊疗计划",
    "w1Controls.emr.planPlaceholder": "如: 完善术前检查, 择期手术",
    "w1Controls.emr.doctor": "接诊医师",
    "w1Controls.emr.cancel": "取消",
    "w1Controls.emr.create": "创建病历",
    "w1Controls.emr.creating": "创建中...",
    "w1Controls.emr.required": "请填写患者姓名",
    "w1Controls.emr.created": "病历已创建: {{id}}",
    "w1Controls.emr.failed": "病历创建失败, 请重试",

    // ── 2. IHE XDS-I 文档调阅 ──
    "w1Controls.regional.retrieveTitle": "文档调阅 (XDS-I Retrieve)",
    "w1Controls.regional.retrieving": "正在调阅文档...",
    "w1Controls.regional.retrieved": "文档已调阅: {{title}}",
    "w1Controls.regional.retrieveFailed": "文档调阅失败, 请重试",
    "w1Controls.regional.close": "关闭",
    "w1Controls.regional.download": "下载文档",
    "w1Controls.regional.downloaded": "文档已下载: {{name}}",
    "w1Controls.regional.institution": "来源机构",
    "w1Controls.regional.reportDate": "报告日期",
    "w1Controls.regional.size": "文档大小",
    "w1Controls.regional.content": "文档内容",
    "w1Controls.regional.patient": "患者",
    "w1Controls.regional.studyUid": "检查 UID",

    // ── 3. 影像锚定 Cine 播放 ──
    "w1Controls.imageAnchor.play": "播放动态序列",
    "w1Controls.imageAnchor.pause": "暂停动态序列",
    "w1Controls.imageAnchor.playing": "播放中",
    "w1Controls.imageAnchor.paused": "已暂停",
    "w1Controls.imageAnchor.playTip": "播放/暂停动态帧序列",

    // ── 4. 结构化字段签名 ──
    "w1Controls.structured.signTitle": "报告电子签名",
    "w1Controls.structured.signerLabel": "签署人",
    "w1Controls.structured.signerPlaceholder": "请输入签署人姓名",
    "w1Controls.structured.algorithm": "签名算法",
    "w1Controls.structured.algorithmSha": "SHA-256",
    "w1Controls.structured.algorithmSm3": "SM3 (国密)",
    "w1Controls.structured.reasonLabel": "签名说明 (选填)",
    "w1Controls.structured.reasonPlaceholder": "如: 主任医师终签",
    "w1Controls.structured.cancel": "取消",
    "w1Controls.structured.confirm": "确认签名",
    "w1Controls.structured.signing": "签名中...",
    "w1Controls.structured.signerRequired": "请输入签署人姓名",
    "w1Controls.structured.signSuccess": "报告已电子签名 ({{algorithm}})",
    "w1Controls.structured.signFailed": "签名失败, 请重试",
    "w1Controls.structured.signedBy": "已签名: {{name}}",
    "w1Controls.structured.signFieldLabel": "签名",

    // ── 5. 自助领取凭证 ──
    "w1Controls.selfService.voucherSuccess": "凭证已生成: {{code}}",
    "w1Controls.selfService.voucherFailed": "凭证生成失败, 请重试",
    "w1Controls.selfService.voucherBooth": "领取点",
    "w1Controls.selfService.voucherType": "凭证类型",

    // ── 6. 科室财务实时数据 ──
    "w1Controls.deptFinance.apiSource":
      "数据源: /finance/revenue-analysis + /finance/cost-accounting (真实接口)",
    "w1Controls.deptFinance.revenueProfit": "收入与利润 (接口)",
    "w1Controls.deptFinance.costByItem": "成本构成 (接口)",
    "w1Controls.deptFinance.periodLabel": "统计周期",
    "w1Controls.deptFinance.labor": "人力成本",
    "w1Controls.deptFinance.equipment": "设备折旧",
    "w1Controls.deptFinance.material": "耗材",
    "w1Controls.deptFinance.maintenance": "维护保养",
    "w1Controls.deptFinance.other": "其他",
    "w1Controls.deptFinance.costTotal": "成本合计",
    "w1Controls.deptFinance.revenue": "收入",
    "w1Controls.deptFinance.cost": "成本",
    "w1Controls.deptFinance.profit": "利润",
    "w1Controls.deptFinance.noApiData": "暂无接口数据",

    // ── 7. 设备故障 / 生命周期 ──
    "w1Controls.device.faultsTitle": "设备故障记录 (接口)",
    "w1Controls.device.faultsEmpty": "暂无故障记录",
    "w1Controls.device.lifecycleTitle": "设备生命周期 (接口)",
    "w1Controls.device.lifecycleEmpty": "暂无生命周期数据",
    "w1Controls.device.colDevice": "设备",
    "w1Controls.device.colFaultType": "故障类型",
    "w1Controls.device.colSeverity": "严重度",
    "w1Controls.device.colStatus": "状态",
    "w1Controls.device.colOccurredAt": "发生时间",
    "w1Controls.device.colModel": "型号",
    "w1Controls.device.colInstallDate": "安装日期",
    "w1Controls.device.colWarranty": "保修至",
    "w1Controls.device.colStage": "生命周期阶段",
    "w1Controls.device.colDepartment": "科室",

    // ── 8. 患者财务 缴费/发票 ──
    "w1Controls.patientFinance.invoicesTitle": "发票记录",
    "w1Controls.patientFinance.colInvoice": "发票号",
    "w1Controls.patientFinance.colPatient": "患者",
    "w1Controls.patientFinance.colAmount": "金额",
    "w1Controls.patientFinance.colBalance": "余额",
    "w1Controls.patientFinance.colStatus": "状态",
    "w1Controls.patientFinance.colIssuedAt": "开票日期",
    "w1Controls.patientFinance.noInvoices": "暂无发票记录",
    "w1Controls.patientFinance.paymentsMadeTitle": "缴费流水",

    // ── 9. AI 审核 所见/结论 ──
    "w1Controls.aiReview.findings": "检查所见",
    "w1Controls.aiReview.findingsPlaceholder": "输入或粘贴检查所见正文...",
    "w1Controls.aiReview.conclusion": "诊断意见",
    "w1Controls.aiReview.conclusionPlaceholder": "输入或粘贴诊断意见正文...",

    // ── 10. 报告详情 历史版本切换 ──
    "w1Controls.reportDetail.historyShow": "展开历史版本",
    "w1Controls.reportDetail.historyHide": "收起历史版本",
  },
};
