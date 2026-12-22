# 演示后端 Store 统一审计 (MOCK-STORE-AUDIT)

> 版本: v3.0.6.37-1 (审计基线 v3.0.6.36-1) · 范围: `src/services/mockBackend/**`
> 目的: 找出「模块内本地种子副本」与 canonical store 并存导致的读写分裂, 修复影响主流程的部分, 其余登记风险。

## 0. 结论摘要

- canonical store: `src/services/mockBackend/store.ts` (内存集合 + IndexedDB 持久化)。
- 扫描方式: 脚本逐文件提取顶层 `const xxx = [...]` / `= SEED.map(...)` 形式的本地数组, 并与 `store.list/get/create/update/remove` 实际访问的集合名对账。
- 本轮 (v3.0.6.33-1) 修复:
  1. **刷新后新建报告打不开** (书写页假 404): 读路径新增 `ensureHydrated()`, 等待 IDB 恢复完成。
  2. **w5MissingHandlers 的 5 份本地种子副本** (患者/工作列表/检查/报告/危急值): 详情与写操作改为 canonical 优先, 不再回退到「种子第 0 条」。
  3. **p0ReportDataConfigHandlers 的 3 个模块内 Map** (结构化字段/批注/分发渠道配置): 迁入 canonical 集合并持久化。
- 本轮 (v3.0.6.34-1) 修复: 4. **§3 中剩余 7 个患者/医生/设备本地副本** 统一为 canonical 优先、seed 兜底 (登记/路径/预约/影像对比/占用/患者服务/患者门户)。
  5. **w5MissingHandlers 的 8 个统计端点** 改为按 canonical `exams` / `patients` 派生 (趋势窗口与分桶等演示展示规模不变)。
- 本轮 (v3.0.6.35-1) 修复: 6. **`reports` 正文索引与 `exams` 报告主行双写不同步**: `exams` 写入 (编辑正文/状态流转/结构化字段) 时由 store 同步镜像到 `reports` 索引, 读路径以 canonical 主行为准 (见 §2.6)。
  7. **`/critical-alert` 链路仍主要使用 `criticalStore`**: 告警列表/创建/通知/确认/处置/关闭/统计/时间线统一 canonical `criticalEvents` 优先、seed 兜底, 未知 id 返回 404 (见 §2.7)。
- 本轮 (v3.0.6.36-1) 修复: 8. **`w12PatientHandlers` 模块级演示种子**与**患者门户医生电话派生值**: 演示种子改为惰性初始化、患者池 canonical 优先; `DoctorMaster` 补 `phone` 字段, 门户直接读取 (见 §2.8)。
  9. **机房 CRUD 为会话级覆盖层**: 新增/修改/删除改为回写 canonical `devices`, 未知 id 返回 404 (见 §2.9)。
  10. **影像对比缺序列明细**: canonical 检查的 series 按检查字段确定性派生, 无依据时返回空数组并标注来源 (见 §2.9)。
- 本轮 (v3.0.6.37-1) 收尾: 11. **抽取公共读取工具 `src/services/mockBackend/canonicalRead.ts`** (canonical 优先、seed 兜底、未知 id 可选 404), `w5MissingHandlers` 的内部读 helper 替换为公共实现, 行为不变 (见 §2.10)。
  12. **w12 演示种子与 canonical 完全同步**: 首个请求先等待 IndexedDB 恢复再播种; 本地 20 人兜底池也改为惰性构建 (见 §2.10)。
  13. **`toReportDto.examId` 折叠**已在 v3.0.6.36-1 修复 (`adapters.resolveReportExamId`), 本文档 §4.1 补标状态。
- 仍存在风险的本地副本: 见 §3 表格中「状态=可接受」的行与 §4。

## 1. Canonical 集合职责 (与本审计相关的部分)

| 集合                       | 职责                                                                                        | 写入方                                                      |
| -------------------------- | ------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| `exams`                    | **检查 + 报告主行** (一行一次检查/报告, 报告 id 即行 id)                                    | `handlers.ts` POST/PATCH `/reports`、检查登记、IDB 恢复     |
| `reports`                  | **报告正文索引** (来自 `unified-reports.json`), 读路径兜底; `exams` 写入后由 store 同步正文 | 启动懒加载 `loadGeneratedExamDataAsync`; store 正文写穿同步 |
| `patients`                 | 患者主数据 (4.9 万)                                                                         | 患者登记/导入、IDB 恢复                                     |
| `criticalEvents`           | 危急值事件 (500 条种子)                                                                     | 危急值流程、IDB 恢复                                        |
| `report_structured_fields` | 报告结构化字段 (本轮新增)                                                                   | `p0ReportDataConfigHandlers`                                |
| `report_comments`          | 报告批注 (本轮新增)                                                                         | `p0ReportDataConfigHandlers`                                |
| `dist_channel_configs`     | 报告分发渠道配置 (本轮新增)                                                                 | `p0ReportDataConfigHandlers`                                |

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

### 2.4 剩余 7 个本地副本统一 (v3.0.6.34-1)

统一原则: **读路径 canonical 优先、seed 兜底; 写路径写 canonical, 纯演示域在代码与本节注明**。canonical 患者字段口径为 `PatientMaster` / `POST /patients`, 各模块用只读映射适配自己的视图, 不改 UI 字段。

| 文件                        | 统一方式                                                                                                                                                                                            | 写路径                                                                    |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| `w6RegHandlers.ts`          | `SEED_PATIENTS` → canonical `patients`: 扫码检索 (`/registration/scan`, `source=db`)、临床档案缺省、登记患者名; `/registration/candidates` 改由 canonical `exams` 派生本次可登记检查                | 临床档案 PATCH 仍为登记会话演示态 (不回写患者主数据)                      |
| `shellBatch3Handlers.ts`    | `PATHWAY_PATIENTS` → canonical `patients`: 路径入组数据存于患者记录 `pathwayEnrollment` 字段, 列表/统计/步骤读 canonical 优先                                                                       | 入组/推进/退出写 canonical 患者记录; 无匹配患者时写本地演示数组           |
| `w5ApptHandlers.ts`         | `seedRooms` → canonical `devices`; `seedTechnicians` → canonical `doctors` (技师)                                                                                                                   | 机房 CRUD 回写 canonical `devices` (新增/修改/删除, 未知 id 404; 见 §2.9) |
| `imagingCompareHandlers.ts` | `PATIENTS` → canonical `patients` + `exams` 聚合 (患者下拉/检查列表); study 的 series 由检查字段派生                                                                                                | 只读; 对比会话仍是本地演示域; 序列派生见 §2.9                             |
| `occupancyHandlers.ts`      | `PATIENTS` → canonical `patients` (占用房间当前患者/排队队列)                                                                                                                                       | 房间状态仍由本模块演示态维护                                              |
| `w12PatientHandlers.ts`     | `PATIENTS` → canonical `patients`: 微信绑定/支付/自助登记等**请求读路径**按条件查 canonical; 演示种子 (微信绑定/支付/通知/满意度/自助登记) 惰性初始化, 患者池 canonical 最新在前 + 本地 20 人池补齐 | 患者只读; 支付/微信/通知/满意度演示态由各自 Map 维护 (不回写患者主数据)   |
| `patientPortalHandlers.ts`  | `PORTAL_DOCTORS_SEED` → canonical `doctors`; `PORTAL_REPORTS_SEED` → canonical `exams` 报告行; 医生电话读 `DoctorMaster.phone` 数据字段                                                             | 只读; 预约/反馈/宣教仍为门户演示域                                        |

### 2.5 w5MissingHandlers 统计端点 canonical 派生 (v3.0.6.34-1)

§4.3 列出的 8 个端点及同类趋势端点 `/exams/daily-trend` 不再按本地 seed 或常量计数, 统一由 canonical `exams` (检查/报告行) 与 `patients` 派生; canonical 为空时回退本地 seed。响应字段与展示规模 (趋势窗口天数、年龄分桶、byDoctor 前 20 名、byHour 24 小时) 不变; canonical 缺少数值字段时 (耗时/机房名) 回退演示常量。

| 端点                             | 派生来源                                                                |
| -------------------------------- | ----------------------------------------------------------------------- |
| `GET /worklist/overview`         | canonical `exams` (状态/模态/设备房间/时段分布), 平均耗时由时间戳差均值 |
| `GET /exams/overview`            | canonical `exams` (状态分布/今日量/重拍率/平均耗时)                     |
| `GET /exams/by-modality`         | canonical `exams` 按模态分组                                            |
| `GET /exams/daily-trend`         | canonical `exams` 按日期分桶 (新建/完成)                                |
| `GET /patients/overview`         | canonical `patients` (总数/今日新增/月新增/类型与性别分布)              |
| `GET /patients/age-distribution` | canonical `patients` (年龄字段, 缺失时按出生日期推算)                   |
| `GET /reports/overview`          | canonical `exams` 报告行 (状态/今日/危急值/待处理/超时/平均时效)        |
| `GET /reports/by-doctor`         | canonical `exams` 按报告医生分组, 医生名读 canonical `doctors`          |
| `GET /reports/daily-trend`       | canonical `exams` 报告行按日期分桶 (新建/发布/签发)                     |

### 2.6 `reports` 正文索引写穿 (v3.0.6.35-1)

- **根因**: `exams` 是报告主行 (canonical), `reports` 只是启动时从 `unified-reports.json` 加载的正文索引快照。书写页编辑正文只写 `exams`, 索引仍是旧快照; AI 草稿/RAG 上下文、BI/OLAP 等直接读 `reports` 的端点看到旧正文, `GET /reports/:id` 的补齐逻辑也优先取索引值。
- **修复**:
  - `store.ts`: `exams` 的 `create/update/remove` 统一触发索引镜像 (`syncReportIndexOnWrite/Remove`), 按 id/reportId/examId 匹配 `reports` 中已存在的条目并同步 findings/impression/diagnosis/conclusion/recommendations/htmlContent/structuredFields/reportDoctorName, 同时持久化到 IDB; 不新增索引条目 (避免与 `exams` 重复计数)。删除报告主行时同步移除索引。
  - `handlers.ts`: `GET /reports`、`GET /reports/:id`、`GET /reports/:id/prior-summary` 的正文合并改为 **canonical 主行优先**, 索引快照仅在主行缺字段时兜底。
  - `p0ReportDataConfigHandlers.ts`: 结构化字段保存时回写报告主行 (`exams.structuredFields`), 由 store 再镜像到索引。
- **验证**: `__tests__/storeAuditRemainingRisk.test.ts` (PATCH 后 RAG 上下文/详情读到新正文、索引旧快照不覆盖主行、结构化字段双写)。

### 2.7 `/critical-alert` 链路 canonical 统一 (v3.0.6.35-1)

- **根因**: `w5MissingHandlers` 的 `/critical-alert` 列表、5 步流程 (notify/confirm/treat/close) 与 `/criticals/overview`、`/criticals/:id/timeline` 只读写模块内 `criticalStore`; canonical `criticalEvents` 仅在 `/reports/:id/related` 合并过, 通过 API 产生的危急值在告警链路里「不存在」, 未知 id 还会伪装成功、时间线回退种子第 0 条。
- **修复** (canonical 优先、seed 兜底, 与 §2.2 同一原则):
  - 列表/统计: `criticalEvents` + 本地 seed 按 id 合并 (canonical 覆盖同名 seed), 并把危急值状态归一为告警展示字段 (active/acknowledged/resolved/escalated、severity、flowStatus/step)。
  - 写路径: 创建写 canonical; notify/confirm/treat/close 先写 canonical, 未命中写 seed; 两边都不存在返回 404。
  - `/critical-alert/for-report/:reportId`: 报告先查 canonical `exams`, 再查正文索引, 最后 seed; 告警按患者过滤 (不再混入其他患者)。
- **验证**: `__tests__/storeAuditRemainingRisk.test.ts` (canonical 告警出现在列表并可推进/关闭、seed 兜底、未知 id 404、按报告关联与时间线)。

### 2.8 患者服务链路统一 (v3.0.6.36-1)

- **w12PatientHandlers 模块级演示种子**:
  - **根因**: `SEED_PATIENTS` (患者主数据前 20 人) 在模块加载时一次性固化微信绑定用户、支付订单、通知日志、满意度应答与自助登记队列; 请求读路径虽已查 canonical, 但初始演示数据不随 canonical 增删变化, 刷新后也不会重建。
  - **修复**: 演示种子改为首次请求时惰性初始化 (`ensureDemoSeeded`, 由本模块 handler 包装器统一触发, 不再在模块加载时执行); 患者池 `patientPool()` 改为 canonical `patients` **最新在前**取前 20 条, 不足时用本地 20 人池按 id 去重补齐。canonical 新增患者立即进入演示域, 删除患者后刷新即消失。
  - **只读演示域**: 微信绑定、支付订单/退款、通知投递日志、满意度应答、自助登记队列对患者主数据只读; 运行时的绑定/下单/退款/应答只写各自 Map, 不回写 canonical `patients`。
- **患者门户医生电话**:
  - **根因**: canonical `doctors` (DoctorMaster) 无电话字段, `/patient-portal/mobile/doctors` 的号码按医生 id 确定性派生。
  - **修复**: `DoctorMaster` 新增 `phone` 字段 (主数据确定性生成), store 的 `doctors` 行自带该字段; 门户直接读取, IDB 旧快照缺字段时回退 `DOCTOR_BY_ID.phone`, 不再在门户侧派生。
- **验证**: `__tests__/patientServiceUnification.test.ts` (canonical 新增患者在微信用户/支付订单/通知日志/满意度应答/自助登记读路径可见; 门户医生电话等于数据字段并随 canonical 修改)。

### 2.9 设备与影像数据一致 (v3.0.6.36-1)

- **机房 CRUD 回写 canonical `devices`** (`w5ApptHandlers.ts`):
  - **根因**: 机房列表读 canonical `devices`, 但新增/修改/删除只作用于模块内会话覆盖表 (`overrides/created/deleted`), 设备主数据不变, 刷新后恢复原样。
  - **修复**: 新增 = `store.create` (完整 DeviceMaster 形状 + 机房调度字段 `maxPerSlot/openTime/closeTime`); 修改 = 按 id 定位 canonical 记录后 `store.update` (机房字段映射回 `room/modality/building/floor/status` 等设备字段); 删除 = `store.remove` (同步删除 IndexedDB)。未知 id 返回 404, 不再伪造成功。
  - **演示兜底**: 仅当 canonical `devices` 为空时, 列表仍用 `seedRooms`, 此时保留会话级覆盖表 (代码内有注释说明)。
- **影像对比序列明细** (`imagingCompareHandlers.ts`):
  - **根因**: 由 canonical 检查派生的 study 没有 series (恒为空数组), 影像对比页对 canonical 患者无可选序列。
  - **修复**: `deriveSeries` 按优先级派生: ① 检查行自带 `series` 数组 → 字段归一后使用; ② 行上的 DICOM 序列元数据 (`seriesInstanceUid` / `seriesDescription` / 序列级 `instanceCount` 等) → 单序列; ③ `modality + bodyPart` → 按模态采集协议确定性派生 (序列数/描述/实例数由 study UID 哈希决定, 实例数合计等于检查级实例数)。
  - **无依据时**: 返回空数组, 并在 `seriesSource='none'` 显式标注来源 (`exam-series` / `dicom-fields` / `modality-derived` / `none`), 不硬编码假序列。全程只使用检查级字段, 不生成患者姓名/ID/生日等隐私信息。
- **验证**: `__tests__/deviceImagingConsistency.test.ts` (机房新增后重新查询、模块重载 + IndexedDB 恢复仍可见; 修改/删除命中 canonical; 未知 id 404; 序列字段完整、实例数合计一致、重复查询结果相同、无依据为空)。

### 2.10 公共读取工具与患者服务惰性同步 (v3.0.6.37-1)

- **抽取 `canonicalRead.ts`** (`src/services/mockBackend/canonicalRead.ts`):
  - 统一「canonical 优先、本地 seed 兜底」的读取语义: `canonicalRows` / `canonicalFind` / `seedFind` / `findCanonicalOrSeed`;
  - `readCanonicalOrSeed(collection, id, seed, notFound?)`: 未知 id 默认返回 `null`, 传入 `notFound` 工厂时直接返回 404 响应 (重载保证返回类型 `StoreRow | Response`, 调用方 `instanceof Response` 转发);
  - store 未就绪时读取返回空值而不抛错, 与各文件旧实现一致。
- **`w5MissingHandlers.ts` 改用公共工具**: 删除文件内重复的 4 个读 helper, 时间线/报告关联等端点用 `readCanonicalOrSeed` 生成 404; 写路径 (`patchCanonicalOrSeed` / `removeCanonicalOrSeed`) 仍在文件内, 行为与响应体保持不变。
- **`w12PatientHandlers.ts` 演示种子完全惰性且与 canonical 同步**:
  - 模块加载时不构建任何患者演示数据; 首个请求 (`lazyResolver`) 先 `await ensureHydrated()`, 等 IndexedDB 恢复完成后再执行 `ensureDemoSeeded()`, 避免基于恢复前的基线快照播种后本会话不再重建;
  - 本地 20 人兜底池由模块级常量改为 `seedPatients()` 惰性构建 (canonical 患者不足时才派生);
  - 播种仍是一次性的: 之后不重建, 以免覆盖运行时产生的绑定/订单/退款/应答; 按条件查找的读路径继续实时查 canonical。
- **验证**: `__tests__/canonicalRead.test.ts` (canonical 优先于同 id seed、seed 兜底与数字 id、未知 id 默认 null / 可选 404、notFound 命中时不执行); `__tests__/w12PatientLazyInit.test.ts` (写入患者并落盘 → 模块重载 → 首个请求不预先 initStore, 仍能在微信绑定用户中看到刷新前的患者; 播种后新增患者可被 identify 实时命中)。

## 3. 本地种子副本对照表

状态说明: **已修复** = 已统一到 canonical (canonical 优先、seed 兜底); **可接受** = 仅缺省兜底且不影响主流程。

| 文件                            | 本地副本                                                                 | 对应 canonical                      | 状态   | 风险                                                                                                                             |
| ------------------------------- | ------------------------------------------------------------------------ | ----------------------------------- | ------ | -------------------------------------------------------------------------------------------------------------------------------- |
| `store.ts`                      | `memoryStore` (+ IDB)                                                    | 全部                                | 已修复 | 读路径竞态由 `ensureHydrated()` 消除; 写入持久化由 `flushPersistence()` 保证                                                     |
| `handlers.ts`                   | — (直接读写 `exams`)                                                     | `exams` / `reports`                 | 已修复 | `toReportDto.examId` 恒等于报告 id, 丢失真实检查关联 (见 §4); `reports` 索引已由 store 正文写穿同步 (§2.6)                       |
| `w5MissingHandlers.ts`          | `patientStore` `worklistStore` `examStore` `reportStore` `criticalStore` | `patients` `exams` `criticalEvents` | 已修复 | 统计端点已改 canonical 派生 (§2.5); `/critical-alert` 链路已统一 canonical 优先 (§2.7); 读 helper 已抽到 `canonicalRead` (§2.10) |
| `p0ReportDataConfigHandlers.ts` | `structuredFields` `comments` `channelConfigs` (Map)                     | 新增 3 个 canonical 集合            | 已修复 | 无                                                                                                                               |
| `w6RegHandlers.ts`              | `SEED_PATIENTS`                                                          | `patients`                          | 已修复 | 扫码/档案/登记名读 canonical 映射; 可登记检查由 canonical `exams` 派生; 临床档案 PATCH 仍为登记会话演示态                        |
| `shellBatch3Handlers.ts`        | `PATHWAY_PATIENTS`                                                       | `patients`                          | 已修复 | 入组数据存 canonical 患者 `pathwayEnrollment` 字段; 无匹配患者时写本地演示数组                                                   |
| `w5ApptHandlers.ts`             | `seedRooms` `seedTechnicians`                                            | `devices` / `doctors`               | 已修复 | 机房/技师读 canonical; 机房 CRUD 回写 canonical `devices`, 未知 id 404 (见 §2.9)                                                 |
| `imagingCompareHandlers.ts`     | `PATIENTS`                                                               | `patients`                          | 已修复 | 患者下拉由 canonical 患者+检查聚合; 序列明细按检查字段确定性派生, 无依据为空 (见 §2.9)                                           |
| `occupancyHandlers.ts`          | `PATIENTS`                                                               | `patients`                          | 已修复 | 患者名取自 canonical; 房间占用状态仍为本模块演示态                                                                               |
| `w12PatientHandlers.ts`         | `PATIENTS = PATIENT_MASTER.slice(0,20).map(...)`                         | `patients`                          | 已修复 | 请求读路径按条件查 canonical; 演示种子惰性初始化且在 IDB 恢复后播种, 患者池 canonical 优先 (§2.8/§2.10)                          |
| `patientPortalHandlers.ts`      | `PORTAL_DOCTORS_SEED` `PORTAL_REPORTS_SEED`                              | `doctors` / `exams`                 | 已修复 | 医生/报告读 canonical; 医生电话读 `DoctorMaster.phone` 数据字段 (见 §2.8); 报告列表取演示规模 20 条                              |
| `kioskHandlers.ts`              | `FALLBACK_PATIENTS`                                                      | `patients`                          | 可接受 | 仅当 canonical 无 idCard 命中时兜底                                                                                              |
| `dataReportHandlers.ts`         | `examStatisticsSeed` `reportLogsSeed` `monthlyTrendsSeed`                | 统计派生 (无 canonical 表)          | 可接受 | 数据报表为演示统计, 与 canonical 实时值可能不同                                                                                  |
| `examOrderHandlers.ts`          | `seedTemplates`                                                          | `writing_templates`                 | 可接受 | 模板为空时的演示兜底                                                                                                             |
| `iheHandlers.ts`                | `seedPix`                                                                | `patients` (交叉索引)               | 可接受 | PIX 演示映射, 非主流程                                                                                                           |
| `teachHandlers.ts`              | `seedLectures`                                                           | 无 (示教域)                         | 可接受 | 示教课程为自有演示域                                                                                                             |
| `typicalCaseHandlers.ts`        | `caseStore`                                                              | 无 (典型病例域)                     | 可接受 | 本地 CRUD, 刷新回种子                                                                                                            |
| `w3MissingHandlers.ts`          | `feedbackStore`                                                          | 无 (临床反馈域)                     | 可接受 | 本地 CRUD, 刷新回种子                                                                                                            |
| `eyeHandlers.ts`                | 眼科 `eye_reports` 集合                                                  | 无 (眼科域)                         | 可接受 | `/api/v1/eye/reports` 与放射报告命名空间分离, 不冲突                                                                             |

## 4. 剩余风险 (未在本轮修复)

1. ~~**`toReportDto` 把 `examId` 折叠为报告 id** (`adapters.ts`)~~: 已在 v3.0.6.36-1 修复 (本次 v3.0.6.37-1 补标): `resolveReportExamId` 按 `examId → sourceExamId → id → reportId` 取真实检查号, `id/reportId` 字段保持不变; 仅当演示数据确实没有检查号时兜底报告 id。影响面广的 examId/reportId 混用问题仍需各页面逐一体检, 但 DTO 不再主动折叠。
2. ~~**`reports` 正文索引与 `exams` 报告主行双写不同步**~~: 已在 v3.0.6.35-1 修复 (§2.6): store 正文写穿 + 读路径 canonical 优先。
3. ~~**w12PatientHandlers 的模块级演示种子**仍以本地 20 人池 (`SEED_PATIENTS`) 初始化~~: 已在 v3.0.6.36-1 修复 (§2.8): 种子改为惰性初始化, 患者池 canonical 最新在前、本地池补齐; v3.0.6.37-1 进一步改为首个请求等待 IndexedDB 恢复后再播种, 本地 20 人池也惰性构建 (§2.10)。
4. ~~**患者门户医生电话为派生值**~~: 已在 v3.0.6.36-1 修复 (§2.8): `DoctorMaster` 新增 `phone` 数据字段, 门户直接读取。
5. ~~**机房 CRUD 为会话级覆盖层**~~: 已在 v3.0.6.36-1 修复 (§2.9): 新增/修改/删除回写 canonical `devices`, 未知 id 404。
6. ~~**影像对比缺序列明细**~~: 已在 v3.0.6.36-1 修复 (§2.9): canonical 检查的 series 由检查字段确定性派生, 无依据时为空数组; 种子患者 P1001-P1005 仍保留完整演示序列。
7. ~~**`/critical-alert` 链路**仍主要使用 `criticalStore`~~: 已在 v3.0.6.35-1 修复 (§2.7): 列表/流程/统计/时间线统一 canonical 优先、seed 兜底, 未知 id 404。
8. ~~建议后续给这些本地副本引入统一的 `readCanonicalOrSeed` 工具~~: v3.0.6.37-1 已完成第一步 (§2.10): 公共工具 `canonicalRead.ts` 落地, `w5MissingHandlers` 的读 helper 已迁移。纯本地 CRUD 种子数组 (kiosk/dataReport/examOrder/ihe/teach/typicalCase/w3Missing/eye, 见 §3「可接受」行) 仍保留, 后续可逐个评估迁移; 这些域不影响主流程。

## 5. 复现与验证

```powershell
# 1) 启动演示服务 (dist 静态站)
node scripts/serve-local.mjs   # PORT=9191

# 2) 端到端 (含书写页打开断言)
npx playwright test e2e/workflow-end-to-end.spec.ts e2e/critical-loop.spec.ts --project=chromium --workers=1

# 3) 类型与守卫
npx tsc --noEmit --pretty false
pnpm guard:all

# 4) mockBackend 单元测试 (含 storeUnification / storeRiskUnification / storeAuditRemainingRisk / canonicalRead / w12PatientLazyInit)
npx vitest run --reporter=dot src/services/mockBackend/__tests__ src/__tests__/p0Regression.test.tsx
```
