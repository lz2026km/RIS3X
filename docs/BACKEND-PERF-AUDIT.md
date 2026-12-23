# 后端性能体检报告 (Prisma 索引审计 + 分页/慢查询检查)

- 版本: v3.0.6.38-1 · E 项
- 范围: `backend/prisma/schema.prisma`、`backend/src/**/*.service.ts`、`backend/prisma/migrations/**`
- 结论先行: 新增 **9 个索引** (6 个模型), 未发现必须立即改代码的分页缺陷; 记录了 254 处无 `take` 的 `findMany`、21 处 `take ≥ 10000` 的导出查询和 28 处循环内串行 `await`。

## 0. 方法与证据

1. 扫描 `backend/src` 下 **203 个 `*.service.ts`**, 用脚本提取全部 Prisma 查询调用点的 `where` 键、`orderBy` 键、`take/skip/cursor`, 共 **966 个查询调用点** (字段名按对象字面量解析, `AND/OR/NOT` 递归展开)。
2. 解析 `schema.prisma` 的 `@@index/@@unique/@id`, 对每个查询组合做**前缀匹配**: 判断现有索引能否服务过滤条件、排序键是否落在索引下一列。
3. 只对「同一组合在多个模块反复出现 + 表会持续增长 + 现有索引无法覆盖」的字段组合新增索引; 低频的管理页/一次性统计不新增, 列在「建议但未新增」。

> 说明: 仓库中已有的 `8_perf_indexes` 迁移 (v3.0.6.11-72) 已经补过一批 `tenant_id + 时间` 索引, 本报告在其基础上做增量审计。

## 1. 索引审计

### 1.1 重点模型已有索引基线

| 模型          | 已有索引                                                                                                                    |
| ------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Exam          | `[patientId,modality]`, `[tenantId]`, `[tenantId,state]`, `[tenantId,createdAt]`, `[tenantId,scheduledAt]`                  |
| Report        | `[state,patientId]`, `[radiologistId]`, `[tenantId]`, `[tenantId,state]`, `[tenantId,radiologistId]`, `[tenantId,signedAt]` |
| Patient       | `[name,phone]`, `[tenantId]`, `idCard@unique`                                                                               |
| CriticalValue | `[state,severity]`, `[tenantId]`, `[patientId]`                                                                             |
| WorklistOp    | `[actorId,createdAt]`, `[tenantId]`                                                                                         |
| AuditLog      | `[userId,createdAt]`, `[action,resource]`, `[createdAt]`, `[tenantId]`                                                      |

### 1.2 本次新增 (9 个, 已写入 schema + 迁移 `44_perf_indexes_v30638`)

| #   | 模型          | 新索引                             | 支撑的真实查询 (where / orderBy)                                              | 证据 (文件:行, 次数)                                                                                                                                                                                                        |
| --- | ------------- | ---------------------------------- | ----------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | AuditLog      | `[tenantId, createdAt]`            | 审计列表/导出: `where tenantId order createdAt desc`                          | `modules/audit/audit.service.ts:133` (分页列表)、`:169` (take 50000 聚合)、`:219` (导出 10000)、`:311/361/400` (导出 100000~200000); 另有 3 处 `tenantId \| order createdAt`                                                |
| 2   | AuditLog      | `[resource, createdAt]`            | 各模块按资源查审计: `where resource order createdAt desc`                     | 19 处 `resource \| order createdAt` + 6 处 `resource+tenantId \| order createdAt`, 分布在 aiplatform / ca / cds / devicemgmt / rqi-2024 / qc-analytics / qc-pdca / report-qc-v2 / worklist / distribution / reports-quality |
| 3   | Report        | `[tenantId, updatedAt]`            | 报告主列表: `where tenantId(+state/patient/doctor) order updatedAt desc` 分页 | `reports/reports.service.ts:454` (`list`, 每页 20, 前端高频)                                                                                                                                                                |
| 4   | Report        | `[tenantId, createdAt]`            | 患者报告时间线、统计、移动端: `where tenantId(+patient) order createdAt desc` | `modules/patient/patient.service.ts:945/982`, `reports/reports.service.ts:2357`, `mobile/mobile.service.ts:80`, `modules/stats/stats.service.ts:412/457/647`, `datareport/datareport.service.ts:95` (take 20000)            |
| 5   | CriticalValue | `[tenantId, state]`                | 危急值列表状态筛选 + 各状态计数                                               | `criticals/criticals.service.ts:268/281` (列表)、`:889-901` (按状态 count); `criticalext/criticalext.service.ts:176` (take 200)                                                                                             |
| 6   | CriticalValue | `[tenantId, createdAt]`            | 危急值列表/告警导出: `where tenantId order createdAt desc`                    | `criticals/criticals.service.ts:281` (主线列表)、`:1728` (take 2000); `criticalext/criticalext.service.ts:85/103`; 另有 9 处仅按 `createdAt` 的 BI/统计查询可受益于索引首列以外的路径                                       |
| 7   | Patient       | `[tenantId, deletedAt, createdAt]` | 患者列表: `where tenantId, deletedAt=null order createdAt desc` 分页          | `modules/patient/patient.service.ts:692` (`list`)、`:613` (年龄分布 `tenantId+deletedAt+birthDate`); 共 7 处 `deletedAt+tenantId`、11 处 `deletedAt`                                                                        |
| 8   | Exam          | `[tenantId, completedAt]`          | 每日趋势/工作列表统计: `where tenantId, completedAt >= start`                 | `modules/exam/exam.service.ts:386` (`getDailyTrend`)、`modules/worklist/worklist.service.ts:971` (`getStats` 今日完成数)                                                                                                    |
| 9   | WorklistOp    | `[examId, createdAt]`              | 检查详情操作日志: `where examId(+tenantId) order createdAt desc take 20`      | `modules/worklist/worklist.service.ts:687`、`:3216`; `modules/exam/exam.service.ts:499`                                                                                                                                     |

迁移文件: `backend/prisma/migrations/44_perf_indexes_v30638/migration.sql` (手写 SQL, 命名沿用 Prisma 默认 `<table>_<cols>_idx` 风格, 与 `8_perf_indexes` 一致)。

### 1.2.1 建议但本次未新增

按「未确认热点 / 会增加大表写放大 / 需先清理冗余索引」暂缓, 后续可按真实慢查询日志再定:

| 模型                           | 建议索引                                                  | 依据                                                                                                 | 暂缓原因                                                  |
| ------------------------------ | --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| Report                         | `[state, createdAt]`                                      | 3 处审核队列 `where state order createdAt` (consultations:474, remote-reading:152, reportquality:95) | 现有 `[state,patientId]` 可先过滤, 队列量通常较小; 先观察 |
| Report                         | `[patientId, createdAt]`                                  | 患者详情报告列表 (`patient.service.ts:945`)                                                          | 与新增的 `[tenantId, createdAt]` 功能重叠; 大租户下再升级 |
| Report                         | `[examId]`                                                | 2 处 `where examId` + 2 处 `examId+tenantId` (FK 无索引)                                             | 每次只有个位数报告, 收益有限                              |
| Report                         | `[createdAt]`, `[signedAt]`                               | BI/统计跨租户范围扫描 (11 / 4 处)                                                                    | 跨租户分析查询, 非用户同步路径                            |
| CriticalValue                  | `[state, createdAt]`, `[ackedAt]`, `[closedAt]`           | 定时 SLA 巡检 (`schedule.service.ts:146`)、指标页 (`:1312/1317`)                                     | 定时任务, 频率低                                          |
| CriticalValueNotification      | `[tenantId, triggeredAt]`                                 | 4 处 `where tenantId order triggeredAt` (take 100~5000)                                              | 表增长慢 (每条危急值才产生通知)                           |
| Exam                           | `[tenantId, state, scheduledAt]`                          | 工作列表带状态筛选并按 `scheduledAt` 排序 (`worklist.service.ts:625`)                                | 会使现有 `[tenantId,state]` 冗余; 需要一起评估删除旧索引  |
| Exam                           | `[createdAt]`, `[scheduledAt]`, `[deviceId, scheduledAt]` | 跨租户 DICOM MWL/自助登记/设备排班                                                                   | 无租户前缀, 需先确认这些入口的租户过滤策略                |
| WorklistOp                     | `[tenantId, op]`                                          | `getStats` 按操作类型统计 (`worklist.service.ts:982`)                                                | 统计可改为 `groupBy` 聚合, 比加索引更合适                 |
| Patient                        | `[createdAt]`                                             | 患者门户/牙科无 where 列表 (6 处)                                                                    | 跨租户入口, 需先定租户过滤                                |
| Patient.name / Report.findings | `pg_trgm` GIN 索引                                        | `contains` 模糊搜索 (`name`, `phone`, `findings`, `diagnosis`)                                       | 需启用扩展并确认写入成本; B-tree 无法服务 `%x%`           |

## 2. 查询性能问题

### 2.1 未分页的 `findMany` (无 take/skip/cursor)

统计: **434 个 `findMany`, 其中 254 个没有 `take/skip/cursor`**。多数是主键/唯一键查询或小配置表 (`systemConfig` 17 处, 均按 `key` 主键), 但以下属于**会随数据量线性变重**的真实风险:

| 位置                                                                                             | 查询                                                          | 风险                                                               |
| ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------- | ------------------------------------------------------------------ |
| `modules/audit/audit.service.ts:169`                                                             | `auditLog.findMany({ where tenantId, take: 50000 })` 内存聚合 | 大租户每次打开审计页都要搬 5 万行                                  |
| `modules/audit/audit.service.ts:311/361/400`                                                     | 审计导出 `take 100000~200000`                                 | 一次性物化到内存, 无流式                                           |
| `hl7/hl7.service.ts:1092/1174/1261/1315`                                                         | HL7 归档导出 `take 50000~200000`                              | 同上, 大表 + 大 payload                                            |
| `datareport/datareport.service.ts:94/95/160/161/162`                                             | 上报数据 `take 20000~50000`                                   | 定时/手动上报, 全量物化                                            |
| `modules/occupancy/occupancy.service.ts:252/322`                                                 | 占用率统计 `take 50000`                                       | 统计页                                                             |
| `modules/tech-ops/tech-ops.service.ts:395`, `modules/tech-overview/tech-overview.service.ts:351` | 技师工作量 `take 100000`                                      | 统计页                                                             |
| `modules/exam/exam.service.ts:868`                                                               | 检查 CSV 导出: `where tenantId(+筛选)` 无 take                | 导出全量检查                                                       |
| `fhir/fhir.service.ts` 多处                                                                      | FHIR 资源检索                                                 | 多数有默认 `take 50`, 但 `patientEverything` 按患者取全量报告/检查 |

建议: 导出类改为游标分批 (keyset pagination) 或流式; 统计类改为 `groupBy/count` 在库内聚合, 而不是取全量到 Node 里循环。

### 2.2 超大 `take`

**21 处 `take ≥ 10000`** (见上表)。`take` 只是上限, 不是分页; 对导出/统计路径建议改为分批读取 (`cursor` + 固定批大小), 避免一次请求占用大量内存和数据库连接。

### 2.3 循环内 `await` (N+1 候选)

脚本检测到 **28 处 `for` 循环体内含 `await prisma.*`**。其中确认有实际影响的:

- `modules/exam/exam.service.ts:671` (`importMany`): 每行 `patient.findFirst` + `exam.create`, 批量导入 N 行 = 2N 次往返。建议 `patient.findMany({ id: { in } })` 预取 + `createMany`/事务批处理。
- `modules/patient/patient.service.ts:1020` (`importMany`): 同上, 逐行查重 + 创建。
- `modules/worklist/worklist.service.ts:567` (`lockReportsOnQcReject`): 每份报告一次 `update`; 可合并为按状态分组的 `updateMany`。
- `modules/hanging/hanging.service.ts:149`: 循环内 2 次查询, 可预取。

其余多为**有界循环** (批量操作 `ids`、单次导入行、配置键列表), 不是无界 N+1: `worklist.batchTransition:2354`、`dicom-dimse:1859/2062`、`similar-case:871` 等。

### 2.4 其他观察

- **跨租户查询**: 部分队列查询只按 `state` 过滤 (如 `consultations.service.ts:474`、`remote-reading.service.ts:152`、`reportquality.service.ts:95`), 未带 `tenantId`。这是租户隔离问题, 也会让索引选择变差; 建议统一走 `currentTenantId()`。
- **模糊搜索**: `Patient.name/phone`、`Report.findings/diagnosis` 使用 `contains`, 现有 B-tree 索引无法服务, 需要 `pg_trgm`。
- **工作列表主查询** (`worklist.service.ts:625`): `tenantId + state? + modality? + scheduledAt 范围`, 现有 `[tenantId, scheduledAt]` 能覆盖无状态筛选的主路径, 带状态时靠 `[tenantId, state]`; 见 1.2.1 的 `[tenantId, state, scheduledAt]` 建议。

## 3. 结论与后续建议

1. **本次新增 9 个索引**全部有多次真实查询证据, 覆盖审计日志、报告列表/时间线、危急值列表、患者列表、检查日趋势和工作列表操作日志。
2. 没有发现必须立即修改代码的分页缺陷: 主列表 (`reports.list`、`worklist.list`、`criticals.list`、`patient.list`、`audit.list`) 均有 `skip/take` 或分页参数。
3. 下一批优先事项:
   - 把审计 / HL7 / 上报导出改为游标分批, 去掉 `take 50000~200000`;
   - `worklist.getStats` 的操作日志统计改为 `groupBy`, 并给 `worklistOp` 补 `[tenantId, op]` 或在查询上加时间范围;
   - 批量导入改预取 + 批量写;
   - 上线后采集 `pg_stat_statements` 慢查询, 再决定 1.2.1 中的候选索引, 并清理被新复合索引覆盖的旧单列索引 (如 `[tenantId, state]`)。

## 4. 验证与限制

| 项目                                                 | 结果                                                    |
| ---------------------------------------------------- | ------------------------------------------------------- |
| `npx prisma validate`                                | ✅ 有效 (`The schema at prisma\schema.prisma is valid`) |
| `npx prisma generate`                                | ✅ 成功 (Prisma Client v5.22.0)                         |
| `npx tsc --noEmit --pretty false`                    | ✅ 0 error                                              |
| `npx jest --passWithNoTests --silent --maxWorkers=4` | ✅ 382 个套件 / 4176 个用例全部通过                     |

**限制**: 本机没有可用的 PostgreSQL (`backend` 下无 `.env`, 未配置 `DATABASE_URL`), 因此:

- 未执行 `prisma migrate dev/deploy`, 迁移 SQL 为手写;
- 索引的实际执行计划 (`EXPLAIN ANALYZE`) 未在真实库上验证;
- 建议在生产库用 `CREATE INDEX CONCURRENTLY` 单独执行 (不能放在事务里), 并在大表上先评估锁时间。
