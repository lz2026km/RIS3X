# 演示后端 Store 统一审计 (MOCK-STORE-AUDIT)

> 版本: v3.0.6.33-1 · 范围: `src/services/mockBackend/**`
> 目的: 找出「模块内本地种子副本」与 canonical store 并存导致的读写分裂, 修复影响主流程的部分, 其余登记风险。

## 0. 结论摘要

- canonical store: `src/services/mockBackend/store.ts` (内存集合 + IndexedDB 持久化)。
- 扫描方式: 脚本逐文件提取顶层 `const xxx = [...]` / `= SEED.map(...)` 形式的本地数组, 并与 `store.list/get/create/update/remove` 实际访问的集合名对账。
- 本轮修复:
  1. **刷新后新建报告打不开** (书写页假 404): 读路径新增 `ensureHydrated()`, 等待 IDB 恢复完成。
  2. **w5MissingHandlers 的 5 份本地种子副本** (患者/工作列表/检查/报告/危急值): 详情与写操作改为 canonical 优先, 不再回退到「种子第 0 条」。
  3. **p0ReportDataConfigHandlers 的 3 个模块内 Map** (结构化字段/批注/分发渠道配置): 迁入 canonical 集合并持久化。
- 仍存在风险的本地副本: 见 §3 表格中「状态=未统一」的行。

## 1. Canonical 集合职责 (与本审计相关的部分)

| 集合                       | 职责                                                                                             | 写入方                                                  |
| -------------------------- | ------------------------------------------------------------------------------------------------ | ------------------------------------------------------- |
| `exams`                    | **检查 + 报告主行** (一行一次检查/报告, 报告 id 即行 id)                                         | `handlers.ts` POST/PATCH `/reports`、检查登记、IDB 恢复 |
| `reports`                  | **报告正文索引** (来自 `unified-reports.json`), 仅供 `GET /reports/:id` 补齐 findings/impression | 启动懒加载 `loadGeneratedExamDataAsync`                 |
| `patients`                 | 患者主数据 (4.9 万)                                                                              | 患者登记/导入、IDB 恢复                                 |
| `criticalEvents`           | 危急值事件 (500 条种子)                                                                          | 危急值流程、IDB 恢复                                    |
| `report_structured_fields` | 报告结构化字段 (本轮新增)                                                                        | `p0ReportDataConfigHandlers`                            |
| `report_comments`          | 报告批注 (本轮新增)                                                                              | `p0ReportDataConfigHandlers`                            |
| `dist_channel_configs`     | 报告分发渠道配置 (本轮新增)                                                                      | `p0ReportDataConfigHandlers`                            |

`exams` 同时承载检查与报告是现有演示后端的既定设计; `reports` 只是正文索引, 不是报告主表。

## 2. 本轮修复明细

### 2.1 刷新后新建报告打不开 (流程断点)

- **现象**: `POST /api/v1/reports` 新建报告后, 整页打开 `/write-report?reportId=<id>` 提示「报告不存在或无权访问」; 而稍后 `GET /api/v1/reports/<id>` 却返回 200。
- **根因**: 新建报告只存在于 IndexedDB。刷新后 `ensureInitialized()` 同步写入基线种子并**在后台**启动 `hydrateFromIdb()`; `GET /reports/:id` 在恢复完成前同步读内存集合 → 假 404。恢复完成后同一请求即可命中, 因此表现为「一会儿有一会儿没有」。
- **修复** (`store.ts` + `handlers.ts`):
  - 新增 `ensureHydrated()`: 幂等等待 IDB 恢复完成 (无 IDB 时立即 resolve)。
  - `GET /reports/:id`、`GET /exams/:id` 未命中时 `await ensureHydrated()` 后重试一次; `GET /reports` 列表同样先等待恢复。
  - 新增 `flushPersistence()`: 写 handler (`POST /reports`、`PATCH /reports/:id`、状态流转、`POST /exams`) 在返回响应前等待在途 IDB 写入完成, 修复「新建 → 立刻跳转」时异步落盘未完成、刷新后记录丢失的第二种假 404。
- **验证**:
  - `e2e/workflow-end-to-end.spec.ts` 新增「书写页按 id 打开」断言 (整页跳转, 30s 内患者名可见且不出现「报告不存在或无权访问」)。
  - `src/services/mockBackend/__tests__/storeUnification.test.ts` 回归 canonical 读写与新集合持久化。

### 2.2 w5MissingHandlers 本地种子副本

文件内原有 `patientStore` / `worklistStore` / `examStore` / `reportStore` / `criticalStore` 五份副本, 与 canonical `patients` / `exams` / `criticalEvents` 并存。典型症状: `GET /reports/:id/related` 对未知 id 回退 `reportStore[0]`, 返回**错误患者**的数据。

修复 (canonical 优先, seed 兜底, 写操作写 canonical):

| 端点                                | 修复前                                              | 修复后                                                                    |
| ----------------------------------- | --------------------------------------------------- | ------------------------------------------------------------------------- |
| `GET /reports/:id/related`          | 只读 `reportStore`, 未知 id 返回第 0 条             | canonical `exams` → seed; 未知 id 返回 404                                |
| `POST /reports/:id/templates-apply` | 只改 `reportStore`                                  | 写 canonical `exams` (未命中写 seed); 未知 id 404                         |
| `GET /exams/timeline/:id`           | 只读 `examStore`, 未知 id 返回第 0 条               | canonical `exams` → seed; 未知 id 404                                     |
| `POST /exams/:id/notes`             | 只改 `examStore` 且总是返回成功                     | 写 canonical (未命中写 seed); 未知 id 404                                 |
| `DELETE /exams/:id`                 | 只删 `examStore`                                    | 同时删 canonical, 避免删除后「复活」; 未知 id 404                         |
| `POST /exams`                       | 本地 unshift + canonical create (id 按本地长度递增) | id 生成避开 canonical 已有 id, 不再覆盖上一会话的记录                     |
| `GET /patients/:id/summary`         | 只读 `patientStore`, 未知 id 返回第 0 条            | canonical `patients` → seed; 检查/报告取自 canonical `exams`; 未知 id 404 |
| `GET /patients/:id/visit-history`   | 固定 4 条假事件                                     | 由 canonical `exams` 按患者派生; 仅 seed 患者保留演示事件                 |
| `PATCH /patients/:id`               | 只改 `patientStore`, 未知 id 返回伪造对象           | 写 canonical (未命中写 seed); 未知 id 404                                 |

### 2.3 p0ReportDataConfigHandlers 模块内 Map

`structuredFields` / `comments` / `channelConfigs` 原为模块级 `Map`, 刷新即丢。书写页保存的结构化字段在重开后读不回来。已迁入 canonical 集合 (`report_structured_fields` / `report_comments` / `dist_channel_configs`, 声明于 `store.ts` 的 `COLLECTIONS` 与 Dexie `version(5)`), 读路径同样先 `ensureHydrated()`; 评论 id 改为「时间戳 + 会话序号」避免刷新后撞 id。

## 3. 本地种子副本对照表

状态说明: **已修复** = 本轮统一到 canonical; **可接受** = 仅缺省兜底且不影响主流程; **未统一** = 仍为独立事实源, 记录风险。

| 文件                            | 本地副本                                                                 | 对应 canonical                      | 状态   | 风险                                                                                    |
| ------------------------------- | ------------------------------------------------------------------------ | ----------------------------------- | ------ | --------------------------------------------------------------------------------------- |
| `store.ts`                      | `memoryStore` (+ IDB)                                                    | 全部                                | 已修复 | 读路径竞态由 `ensureHydrated()` 消除; 写入持久化由 `flushPersistence()` 保证            |
| `handlers.ts`                   | — (直接读写 `exams`)                                                     | `exams` / `reports`                 | 已修复 | `toReportDto.examId` 恒等于报告 id, 丢失真实检查关联 (见 §4)                            |
| `w5MissingHandlers.ts`          | `patientStore` `worklistStore` `examStore` `reportStore` `criticalStore` | `patients` `exams` `criticalEvents` | 已修复 | 统计类端点 (`/exams/overview`、`/reports/overview` 等) 仍按本地 seed 计数 (见 §4)       |
| `p0ReportDataConfigHandlers.ts` | `structuredFields` `comments` `channelConfigs` (Map)                     | 新增 3 个 canonical 集合            | 已修复 | 无                                                                                      |
| `w6RegHandlers.ts`              | `SEED_PATIENTS`                                                          | `patients`                          | 未统一 | 登记页患者搜索/详情只看本地 4 条种子, 看不到 canonical 新建患者                         |
| `shellBatch3Handlers.ts`        | `PATHWAY_PATIENTS`                                                       | `patients`                          | 未统一 | 患者路径 CRUD 为本地数组, 刷新即回种子                                                  |
| `w5ApptHandlers.ts`             | `seedRooms` `seedTechnicians`                                            | `devices` / `doctors`               | 未统一 | 预约模块的机房/技师与设备、医生主数据可能不一致                                         |
| `imagingCompareHandlers.ts`     | `PATIENTS`                                                               | `patients`                          | 未统一 | 影像对比的患者下拉为静态演示                                                            |
| `occupancyHandlers.ts`          | `PATIENTS`                                                               | `patients`                          | 未统一 | 检查室占用看板的患者为静态演示                                                          |
| `w12PatientHandlers.ts`         | `PATIENTS = PATIENT_MASTER.slice(0,20).map(...)`                         | `patients`                          | 未统一 | 患者服务演示仅取主数据前 20 条, 与 canonical 增删不同步                                 |
| `patientPortalHandlers.ts`      | `PORTAL_DOCTORS_SEED` `PORTAL_REPORTS_SEED`                              | `doctors` / `exams`                 | 未统一 | 患者门户 (`/patient-portal/*`) 使用独立静态列表, 医生与报告与 canonical 不同步 (低风险) |
| `kioskHandlers.ts`              | `FALLBACK_PATIENTS`                                                      | `patients`                          | 可接受 | 仅当 canonical 无 idCard 命中时兜底                                                     |
| `dataReportHandlers.ts`         | `examStatisticsSeed` `reportLogsSeed` `monthlyTrendsSeed`                | 统计派生 (无 canonical 表)          | 可接受 | 数据报表为演示统计, 与 canonical 实时值可能不同                                         |
| `examOrderHandlers.ts`          | `seedTemplates`                                                          | `writing_templates`                 | 可接受 | 模板为空时的演示兜底                                                                    |
| `iheHandlers.ts`                | `seedPix`                                                                | `patients` (交叉索引)               | 可接受 | PIX 演示映射, 非主流程                                                                  |
| `teachHandlers.ts`              | `seedLectures`                                                           | 无 (示教域)                         | 可接受 | 示教课程为自有演示域                                                                    |
| `typicalCaseHandlers.ts`        | `caseStore`                                                              | 无 (典型病例域)                     | 可接受 | 本地 CRUD, 刷新回种子                                                                   |
| `w3MissingHandlers.ts`          | `feedbackStore`                                                          | 无 (临床反馈域)                     | 可接受 | 本地 CRUD, 刷新回种子                                                                   |
| `eyeHandlers.ts`                | 眼科 `eye_reports` 集合                                                  | 无 (眼科域)                         | 可接受 | `/api/v1/eye/reports` 与放射报告命名空间分离, 不冲突                                    |

## 4. 剩余风险 (未在本轮修复)

1. **`toReportDto` 把 `examId` 折叠为报告 id** (`adapters.ts`): 报告详情拿不到真实检查号, 书写页 `examApi.getById(d.examId)` 实际读的是报告行本身, 性别/年龄等检查信息可能为空。影响面广 (多个页面把 examId 与 reportId 混用), 需单独任务评估后再改。
2. **`reports` 正文索引与 `exams` 报告主行双写不同步**: 用户编辑后的正文只落在 `exams`, `reports` 索引仍是启动时的旧快照。AI 草稿/RAG 上下文等读 `reports` 的端点可能看到旧正文。
3. **w5MissingHandlers 的统计端点** (`/worklist/overview`、`/exams/overview`、`/exams/by-modality`、`/patients/overview`、`/patients/age-distribution`、`/reports/overview`、`/reports/by-doctor`、`/reports/daily-trend`) 仍按本地 seed 或常量计数, 与 canonical 实际数据量不一致。
4. **`/critical-alert` 链路**仍主要使用 `criticalStore`, 与 canonical `criticalEvents` 只做了 `related` 端点的合并。
5. 建议后续给这些本地副本引入统一的 `readCanonicalOrSeed` 工具 (本轮已在 `w5MissingHandlers` 内实现, 可抽到公共模块), 并逐步删除纯本地 CRUD 的种子数组。

## 5. 复现与验证

```powershell
# 1) 启动演示服务 (dist 静态站)
node scripts/serve-local.mjs   # PORT=9191

# 2) 端到端 (含书写页打开断言)
npx playwright test e2e/workflow-end-to-end.spec.ts --project=chromium --workers=1

# 3) 类型与守卫
npx tsc --noEmit --pretty false
pnpm guard:all

# 4) mockBackend 单元测试 (含 storeUnification.test.ts)
npx vitest run --reporter=dot src/services/mockBackend/__tests__ src/__tests__/p0Regression.test.tsx
```
