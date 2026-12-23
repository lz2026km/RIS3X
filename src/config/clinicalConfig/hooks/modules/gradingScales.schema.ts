export const gradingScalesSchema = {};
// hooks 侧兼容占位: 类型复用临床配置正式 schema (zod 推导), 保持唯一事实源。
export type GradingScale =
  import("../../modules/gradingScales.schema").GradingScaleConfig;
