// [v3.0.6.28-1] Round C: 二级页面 UI 标签第八轮 i18n 补齐
// 由 appI18n.ts 的 import.meta.glob("./namespaces/*.ts") 自动合并, 不改 appI18n.ts。
// 仅覆盖剩余 UI 标签/枚举展示/单位后缀/弹窗/toast; 医疗数据内容保留中文, 数据键保持原值。

export default {
  zh: {
    // ---- InsuranceAuditPage ----
    "secondaryJ.insurance.violationBeyondIndication": "超出适应证",
    "secondaryJ.insurance.violationOverdose": "剂量超标",
    "secondaryJ.insurance.violationRepeated": "重复使用",
    "secondaryJ.insurance.violationIndicationMismatch": "适应证不符",
    "secondaryJ.insurance.violationTimeWindow": "超时间窗",
    "secondaryJ.insurance.violationNoSkinTest": "未做皮试",
    "secondaryJ.insurance.violationDeptPermission": "科室权限",
    "secondaryJ.insurance.deptCardiology": "心内科",
    "secondaryJ.insurance.deptNeurology": "神经内科",
    "secondaryJ.insurance.deptRespiratory": "呼吸内科",
    "secondaryJ.insurance.deptGastroenterology": "消化内科",
    "secondaryJ.insurance.deptOncology": "肿瘤科",
    "secondaryJ.insurance.deptVascularSurgery": "血管外科",
    "secondaryJ.insurance.deptOther": "其他科室",

    // ---- QCPage ----
    "secondaryJ.qc.gradeA": "甲",
    "secondaryJ.qc.gradeB": "乙",
    "secondaryJ.qc.gradeC": "丙",
    "secondaryJ.qc.gradeD": "丁",

    // ---- DevicePage ----
    "secondaryJ.device.downtimeTubeFault": "球管故障",
    "secondaryJ.device.downtimeGradientAmpFault": "梯度放大器故障",
    "secondaryJ.device.downtimeFlatPanelFault": "平板探测器故障",
    "secondaryJ.device.downtimeCArmDriveFault": "C型臂驱动故障",
    "secondaryJ.device.downtimeNoFault": "无故障",

    // ---- ClinicalDataPage ----
    "secondaryJ.clinical.systemHis": "医院信息系统",
    "secondaryJ.clinical.systemLis": "检验信息系统",
    "secondaryJ.clinical.systemRis": "放射信息系统",
    "secondaryJ.clinical.systemPacs": "影像归档系统",
    "secondaryJ.clinical.systemEmr": "电子病历系统",
  },
};
