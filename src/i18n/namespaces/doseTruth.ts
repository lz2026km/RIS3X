// [v3.0.6.17-3] 剂量数据真实性文案: DICOM 输入 / 缺失字段 / 来源标注 / 无 DRL 基线
export default {
  zh: {
    "doseTruth.dicomInput": "DICOM JSON (RDSR 数据集)",
    "doseTruth.dicomPlaceholder":
      '粘贴真实 DICOM JSON, 例如 {"BodyPartExamined":"胸部","CTDIvol":12.5,"DLP":320}',
    "doseTruth.dicomRequired":
      "请先提供 DICOM JSON; 无输入时不会生成任何剂量记录",
    "doseTruth.dicomInvalid": "DICOM JSON 无效: 需为非空 JSON 对象",
    "doseTruth.parseFailed": "RDSR 解析失败",
    "doseTruth.warnings": "缺失字段提示",
    "doseTruth.sourceRdsr": "来源: RDSR (DICOM)",
    "doseTruth.sourceManual": "来源: 人工录入",
    "doseTruth.sourceUnknown": "来源未知",
    "doseTruth.noBaseline": "无 DRL 基线",
    "doseTruth.agd": "AGD (腺体平均剂量)",
    "doseTruth.dap": "DAP (剂量面积乘积)",
    "doseTruth.metric": "评估指标",
    "doseTruth.demoBadge": "演示数据",
    "doseTruth.realData": "真实数据",
  },
  en: {
    "doseTruth.dicomInput": "DICOM JSON (RDSR dataset)",
    "doseTruth.dicomPlaceholder":
      'Paste real DICOM JSON, e.g. {"BodyPartExamined":"CHEST","CTDIvol":12.5,"DLP":320}',
    "doseTruth.dicomRequired":
      "Provide DICOM JSON first; no dose record is generated without input",
    "doseTruth.dicomInvalid":
      "Invalid DICOM JSON: expected a non-empty JSON object",
    "doseTruth.parseFailed": "RDSR parsing failed",
    "doseTruth.warnings": "Missing fields",
    "doseTruth.sourceRdsr": "Source: RDSR (DICOM)",
    "doseTruth.sourceManual": "Source: manual entry",
    "doseTruth.sourceUnknown": "Source: unknown",
    "doseTruth.noBaseline": "No DRL baseline",
    "doseTruth.agd": "AGD (average glandular dose)",
    "doseTruth.dap": "DAP (dose area product)",
    "doseTruth.metric": "Metric",
    "doseTruth.demoBadge": "Demo data",
    "doseTruth.realData": "Real data",
  },
};
