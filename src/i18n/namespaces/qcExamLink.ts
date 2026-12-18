// [G005 1B P0] 影像质控页检查关联 / 人工评分文案 (ImageQualityControlPage)。
// 扁平 `imageQualityControl.*` 键, 由 appI18n.ts 通过 import.meta.glob 自动合并;
// 同名键覆盖内置字典 (AI 评分 → 人工评分)。

export default {
  zh: {
    "imageQualityControl.aiScoreCard": "人工影像评分 (score-v2)",
    "imageQualityControl.scoreDoneMsg": "评分已保存: {{score}} / 5",
    "imageQualityControl.manualScoreHint":
      "后端未提供自动 AI 评分, 本表单为人工评分: 请逐项录入 1-5 分后保存。",
    "imageQualityControl.dimArtifactMotion": "运动伪影",
    "imageQualityControl.dimArtifactMetal": "金属伪影",
    "imageQualityControl.dimArtifactRing": "环状伪影",
    "imageQualityControl.dimPositioningSetup": "体位",
    "imageQualityControl.dimPositioningRotation": "旋转",
    "imageQualityControl.dimPositioningOffset": "偏移",
    "imageQualityControl.dimExposure": "曝光",
    "imageQualityControl.exposureValueLabel": "曝光评价",
    "imageQualityControl.exposureUnder": "不足",
    "imageQualityControl.exposureNormal": "正常",
    "imageQualityControl.exposureOver": "过度",
    "imageQualityControl.overallComputed": "综合分 (自动求平均)",
    "imageQualityControl.enterAllScores": "请录入全部 7 项评分 (1-5 分)",
    "imageQualityControl.unlinkedExam": "未关联检查",
    "imageQualityControl.unlinkedExamHint":
      "该评分记录未关联真实检查, 无法执行质控通过 / 驳回 / 重拍",
    "imageQualityControl.saveScore": "保存人工评分",
    "imageQualityControl.savingScore": "保存中...",
  },
};
