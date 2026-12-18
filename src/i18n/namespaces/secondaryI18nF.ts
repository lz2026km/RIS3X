// [v3.0.6.24-4] Round D: 二级页面 UI 标签第四轮 i18n 补齐
// 由 appI18n.ts 的 import.meta.glob("./namespaces/*.ts") 自动合并, 不改 appI18n.ts。
// 仅覆盖 UI 标签/按钮/表头/提示语/空态/单位/文件名; 医疗数据内容保留中文。

export default {
  zh: {
    // ---- BenchmarkPageV2 ----
    "secondaryF.benchmark.title": "报表同比环比分析",
    "secondaryF.benchmark.subtitle": "跨院区对比 · 指标矩阵 · 趋势分析",
    "secondaryF.benchmark.siteHeader": "院区",
    "secondaryF.benchmark.metricExamCount": "检查量",
    "secondaryF.benchmark.metricPositiveRate": "阳性率",
    "secondaryF.benchmark.metricGradeARate": "甲级片率",
    "secondaryF.benchmark.metricReportOntimeRate": "报告及时率",
    "secondaryF.benchmark.metricCriticalClosedRate": "危急值闭环率",
    "secondaryF.benchmark.compareLoadFailed": "对比数据加载失败",
    "secondaryF.benchmark.crossSiteLoadFailed": "跨院对比加载失败",
    "secondaryF.benchmark.siteSelect": "院区选择:",
    "secondaryF.benchmark.crossSiteMatrix": "跨院区对比矩阵",
    "secondaryF.benchmark.exportExcel": "导出 Excel",
    "secondaryF.benchmark.best": "最优",
    "secondaryF.benchmark.worst": "最差",
    "secondaryF.benchmark.unitCase": "例",
    "secondaryF.benchmark.kpiTotalExams": "总检查量",
    "secondaryF.benchmark.kpiPositiveRate": "阳性率",
    "secondaryF.benchmark.kpiGradeARate": "甲级片率",
    "secondaryF.benchmark.kpiReportOntimeRate": "报告及时率",
    "secondaryF.benchmark.kpiCriticalClosedRate": "危急值闭环率",

    // ---- TatDashboardPage ----
    "secondaryF.tat.levelExcellent": "优秀 (≤15min)",
    "secondaryF.tat.levelNormal": "正常 (15-30min)",
    "secondaryF.tat.levelWarning": "预警 (30-60min)",
    "secondaryF.tat.levelCritical": "超时 (>60min)",
    "secondaryF.tat.csvModalityHeader":
      "设备,检查数,报告数,平均TAT(min),按时完成率(%)",
    "secondaryF.tat.csvDoctorHeader": "医生,检查数,平均TAT(min),按时完成率(%)",
    "secondaryF.tat.exportFileName": "TAT报表_{{date}}.csv",
    "secondaryF.tat.exportLocalDone":
      "已导出 {{modalities}} 设备 + {{doctors}} 医生 TAT 数据",
    "secondaryF.tat.exportApiDone": "已通过 /olap/export/csv 导出 ({{kb}} KB)",
    "secondaryF.tat.rowFallback": "行{{index}}",

    // ---- QualityManagementPage ----
    "secondaryF.mammoQc.statusPass": "合格",
    "secondaryF.mammoQc.statusFail": "不合格",
    "secondaryF.mammoQc.statusRecheck": "待复评",
    "secondaryF.mammoQc.evalPassed": "通过",
    "secondaryF.mammoQc.evalWarned": "告警",
    "secondaryF.mammoQc.evalFailed": "不合格",
    "secondaryF.mammoQc.csvHeader": "患者,模态,技师,日期,评分,结果,问题",
    "secondaryF.mammoQc.exportFileName": "乳腺影像质量报告-{{date}}.csv",
    "secondaryF.mammoQc.scoreUnit": "分",
    "secondaryF.mammoQc.recordUnit": "条",
    "secondaryF.mammoQc.ruleCategoryDose": "剂量",
    "secondaryF.mammoQc.ruleCategoryExposure": "投照质量",

    // ---- DepartmentOperationsPage ----
    "secondaryF.deptOps.stIdle": "空闲",
    "secondaryF.deptOps.stInUse": "使用中",
    "secondaryF.deptOps.stMaintenance": "维护中",
    "secondaryF.deptOps.stWaiting": "等待中",
    "secondaryF.deptOps.stDone": "已完成",
    "secondaryF.deptOps.stCheckedIn": "已签到",
    "secondaryF.deptOps.stExamining": "检查中",
    "secondaryF.deptOps.roleDirector": "主任医师",
    "secondaryF.deptOps.roleAttending": "主治医师",
    "secondaryF.deptOps.roleTech": "技师",
    "secondaryF.deptOps.roleNurse": "护士",
    "secondaryF.deptOps.shiftMorning": "上午",
    "secondaryF.deptOps.shiftAfternoon": "下午",
    "secondaryF.deptOps.dutyOn": "在岗",
    "secondaryF.deptOps.focusDiagnosis": "诊断",
    "secondaryF.deptOps.focusMgScan": "MG扫描",
    "secondaryF.deptOps.focusTomo": "TOMO",
    "secondaryF.deptOps.focusUltrasound": "超声",
    "secondaryF.deptOps.focusInjection": "注射",
    "secondaryF.deptOps.unassigned": "未分配",

    // ---- BreastSpecialtyPage / shared ----
    "secondaryF.common.close": "关闭",
    "secondaryF.breast.dbtRealtime": "dbtApi 实时 ({{count}} 例)",
    "secondaryF.breast.cadStepDesc":
      "密度分类、病灶检测 (AI 检出 {{count}} 例)",

    // ---- TeleConsultPage ----
    "secondaryF.eyeTele.sessionEnded": "会话 {{id}} 已结束",
    "secondaryF.eyeTele.streamEstablished": "远程流已建立: {{endpoint}}",
    "secondaryF.eyeTele.micToggle": "麦克风开关",
    "secondaryF.eyeTele.cameraToggle": "摄像头开关",
    "secondaryF.eyeTele.recordToggle": "录制开关",

    // ---- ToricPlannerPage ----
    "secondaryF.eyeToric.iolSa60at": "Alcon AcrySof SA60AT (单焦)",
    "secondaryF.eyeToric.iolTecnis1pc": "J&J TECNIS 1-Piece (单焦)",
    "secondaryF.eyeToric.iolCtLucia": "Zeiss CT-LUCIA (单焦)",
    "secondaryF.eyeToric.iolPanOptix": "Alcon PanOptix (三焦)",
    "secondaryF.eyeToric.iolSymfony": "J&J TECNIS Symfony (连续视程)",
    "secondaryF.eyeToric.formulaBarrett": "Barrett Universal II (真实)",
    "secondaryF.eyeToric.formulaKane": "Kane (现代化)",
    "secondaryF.eyeToric.formulaHillRbf": "Hill-RBF 2.0 (RBF 神经网络)",
    "secondaryF.eyeToric.calcFailed": "计算失败: {{msg}}",
    "secondaryF.eyeToric.toricPlanFailed": "Toric 规划失败: {{msg}}",
    "secondaryF.eyeToric.predictFailed": "预测失败: {{msg}}",

    // ---- AiDraftPage ----
    "secondaryF.aiDraft.accept": "确认",
    "secondaryF.aiDraft.edit": "编辑",

    // ---- DentalBillingPage ----
    "secondaryF.dentalBilling.printDocTitle": "发票打印 - {{id}}",
    "secondaryF.dentalBilling.printHeading": "口腔门诊收费单",
    "secondaryF.dentalBilling.printMeta": "单号: {{id}} &nbsp; 日期: {{date}}",
    "secondaryF.dentalBilling.printPatient":
      "患者: {{patient}} &nbsp; 状态: {{status}}",
    "secondaryF.dentalBilling.statusPaid": "已支付",
    "secondaryF.dentalBilling.statusUnpaid": "待支付",
    "secondaryF.dentalBilling.printColItem": "项目",
    "secondaryF.dentalBilling.printColQty": "数量",
    "secondaryF.dentalBilling.printColUnitPrice": "单价",
    "secondaryF.dentalBilling.printColSubtotal": "小计",
    "secondaryF.dentalBilling.printNoDetail": "无明细",
    "secondaryF.dentalBilling.printTotals":
      "总金额: ¥{{total}} &nbsp; 医保报销: ¥{{insurance}} &nbsp; 自付: ¥{{selfPay}}",
    "secondaryF.dentalBilling.printSent": "已发送打印任务: {{id}}",
    "secondaryF.dentalBilling.wechatPayFailed": "微信支付失败: {{msg}}",
    "secondaryF.dentalBilling.chargeError": "收费异常: {{msg}}",
    "secondaryF.dentalBilling.insuranceClassA": "甲类",
    "secondaryF.dentalBilling.insuranceClassB": "乙类",

    // ---- TeleConferencePage ----
    "secondaryF.teleConf.unknownPatient": "未知患者",
    "secondaryF.teleConf.examFallback": "影像检查",
    "secondaryF.teleConf.signalSent": "信令已发送",
    "secondaryF.teleConf.signalSendFailed": "信令发送失败",
    "secondaryF.teleConf.sourceApi": "数据源: 患者/检查接口",
    "secondaryF.teleConf.sourceDemo": "演示数据",
    "secondaryF.teleConf.hostLabel": "主持: {{name}}",
    "secondaryF.teleConf.guestLabel": "嘉宾: {{name}}",
    "secondaryF.teleConf.waitingGuest": "等待嘉宾...",
    "secondaryF.teleConf.signalCount": "信令 {{count}}",
    "secondaryF.teleConf.sendSignal": "发送信令",

    // ---- Viewer tool labels (RealDicomViewerPage / DentalViewerPage) ----
    "secondaryF.viewer.zoomIn": "放大",
    "secondaryF.viewer.zoomOut": "缩小",
    "secondaryF.viewer.rotateCcw": "逆时针旋转",
    "secondaryF.viewer.prevPage": "上一页",
    "secondaryF.viewer.nextPage": "下一页",
  },
};
