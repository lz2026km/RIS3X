// [v3.0.6.24-1] 统一危急值数据代理
// 原 500 条静态字面量 (1.22MB 源码 / ~875KB chunk) 已迁移至
// src/data/criticalValuesData.generated.ts: 构建期 gzip+base64 固化,
// 运行期由 pako.inflate 同步解压, 数据逐条逐键完全等价。
// 生成/校验命令: node scripts/seed/compress-data-modules.mjs [--check]
export { GENERATED_CRITICAL_VALUES } from "./criticalValuesData.generated";
export type { CriticalValue } from "../pages/critical/types";
