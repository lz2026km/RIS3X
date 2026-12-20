# G005 放射 RIS 对标国内头部产品能力基线

> 版本：v3.0.6.30-1 · 生成日期：2026-12-20
> 对标对象：国内头部放射 RIS/PACS 产品（联影、东软医疗、卫宁健康、岱嘉、深睿、推想、数坤、万里云、麦迪斯顿、安科等，作为参考集合）
> 方法：以公开资料中的**通用 RIS 能力域**为基线（放射科信息系统标准功能定义、HIS/RIS/PACS 集成原则、FHIR/DICOM/IHE 标准交互），逐项对照本仓库代码实证（路由/服务/注释）。

## 1. 对标方法

1. **不引用厂商营销口径**：本表只使用行业通用能力域与公开标准（FHIR R4、DICOMweb、HL7 v2、IHE SWF），避免「某某厂商有 X」这类无法核实的断言。
2. **代码实证优先**：每个能力给出本仓库的证据（路由、模块或文件）；标 ◐ 的表示「有实现但依赖演示数据或部分端点」。
3. **缺口只登记可验证的**：表格中的 ✗ 均对应代码中的明确注释、`MOCK-ONLY` 标记或缺失的端点；本轮已修复的标注 ✅（本轮）。

状态：✅ 已实现 · ◐ 部分/演示数据 · ✗ 缺口

## 2. 能力矩阵

### 2.1 登记、预约与分诊

| 能力               | 状态 | 证据                                           |
| ------------------ | ---- | ---------------------------------------------- |
| 患者登记/编辑/合并 | ✅   | `/registration`、`/patients`、PatientMergeTool |
| 检查预约与改约     | ✅   | `/appointments`、`/appointment-management`     |
| 排队叫号与大屏     | ✅   | `/queue-call`                                  |
| 自助签到           | ✅   | `/kiosk/check-in`、`/patient/self-service`     |
| 检查申请单管理     | ✅   | `/exam-orders`                                 |
| 分诊看板           | ✅   | `/triage`、`/triage/board`                     |

### 2.2 检查执行与设备

| 能力                     | 状态 | 证据                                                           |
| ------------------------ | ---- | -------------------------------------------------------------- |
| 检查工作列表             | ✅   | `/worklist`、`/exams`                                          |
| DICOM 工作站/Web 查看器  | ✅   | `/dicom/workstation`、`/dicom-viewer`、`/dicom-viewer-classic` |
| MWL（Modality Worklist） | ✅   | `/smart-mwl`、backend `dicom-dimse`                            |
| MPPS                     | ◐    | backend `dicom-dimse`（DIMSE 页面有说明）                      |
| 设备状态与 OEE           | ✅   | `/devices`、`/equipment-lifecycle`、`/oee`                     |

### 2.3 报告书写与结构化

| 能力               | 状态 | 证据                                          |
| ------------------ | ---- | --------------------------------------------- |
| 报告书写/审核/签发 | ✅   | `/write-report`、`/review-center`、`/publish` |
| 模板与短语库       | ✅   | `/template-management`、`/report-phrase-bank` |
| 结构化报告         | ✅   | `/ai-structured-report`、`/report/v3-write`   |
| DICOM SR           | ✅   | `/dicom-sr`、`/dicom-sr-template`、`/rdsr`    |
| 报告修订/对比      | ✅   | `/report-revisions`、`/report-compare-v2`     |
| 智能质控           | ✅   | `/ai-qc`、`/report-score-rule`                |

### 2.4 审核、双签与电子签名

| 能力            | 状态 | 证据                               |
| --------------- | ---- | ---------------------------------- |
| 多级审核        | ✅   | `/review-center`、`/report-review` |
| 双签（Co-sign） | ✅   | `/cosign`                          |
| CA 电子签名     | ✅   | `/ca-signature`、backend `ca`      |
| 区块链存证      | ✅   | `/blockchain-proof`                |

### 2.5 危急值闭环

| 能力            | 状态 | 证据                        |
| --------------- | ---- | --------------------------- |
| 危急值 5 步闭环 | ✅   | `/critical-value?tab=5step` |
| 规则配置        | ✅   | `/critical-value-rule`      |
| 超时升级        | ✅   | CriticalEscalationV2        |
| 统计大屏        | ✅   | `/critical-value-stats`     |

### 2.6 质控与评价

| 能力         | 状态 | 证据                  |
| ------------ | ---- | --------------------- |
| 质控中心     | ✅   | `/qc`、`/qc/pdca`     |
| 缺陷库与整改 | ✅   | `/defect-management`  |
| 特殊评估     | ✅   | `/special-assessment` |
| RQI 指标     | ✅   | `/rqi-indicator`      |

### 2.7 剂量与对比剂安全

| 能力                 | 状态 | 证据                              |
| -------------------- | ---- | --------------------------------- |
| 剂量追踪/DRL         | ✅   | `/dose-track`、`/dose-monitoring` |
| RDSR 解析            | ✅   | `/rdsr`                           |
| 对比剂管理与不良反应 | ✅   | `/contrast/*`                     |
| 辐射安全             | ✅   | `/safety/radiation-safety`        |

### 2.8 影像平台与打印

| 能力                          | 状态 | 证据                                                          |
| ----------------------------- | ---- | ------------------------------------------------------------- |
| DICOMweb（QIDO/WADO/STOW）    | ✅   | backend `dicom-web`、`/dicom-web`                             |
| WADO-RS study/series/instance | ✅   | backend `GET studies/:study`、`studies/:study/series/:series` |
| DICOM 打印/胶片               | ✅   | `/system/dicom-print`、`/print-management`                    |
| PWA 离线能力                  | ✅   | `src/sw.ts`、离线报告包                                       |

### 2.9 AI 辅助

| 能力             | 状态 | 证据                                |
| ---------------- | ---- | ----------------------------------- |
| AI 辅助诊断/草稿 | ✅   | `/ai-assist`、`/ai-report-draft`    |
| AI 质控          | ✅   | `/ai-qc`                            |
| AI 编排与平台    | ✅   | `/ai-orchestration`、`/ai-platform` |
| AI 医疗器械管理  | ✅   | `/ai-medical-device`                |

### 2.10 区域协同与互操作

| 能力             | 状态 | 证据                                              |
| ---------------- | ---- | ------------------------------------------------- |
| HL7 v2 / MLLP    | ✅   | `/integration/hl7-*`、`/integration/mllp-monitor` |
| FHIR R4          | ✅   | `/integration/fhir-server`、backend `fhir`        |
| IHE Connectathon | ✅   | `/integration/ihe-connectathon`                   |
| 区域影像/医联体  | ✅   | `/regional-imaging`、`/hie/medical-alliance`      |
| DIMSE            | ✅   | `/integration/dimse`                              |

### 2.11 患者服务

| 能力     | 状态 | 证据                                                 |
| -------- | ---- | ---------------------------------------------------- |
| 患者门户 | ✅   | `/patient-portal`、`/patient-report-portal`          |
| 自助服务 | ✅   | `/patient/self-service`                              |
| 宣教     | ✅   | `/education/patient-education`                       |
| 移动端   | ✅   | `/mobile/patient`、`/mobile/doctor`、`/mobile/nurse` |

### 2.12 运营、设备与安全

| 能力             | 状态 | 证据                                                                 |
| ---------------- | ---- | -------------------------------------------------------------------- |
| 统计分析与驾驶舱 | ✅   | `/statistics`、`/director-dashboard`、`/department-dashboard`        |
| 行业对标         | ✅   | `/analytics/benchmark-v2`                                            |
| 成本与财务       | ✅   | `/cost-analysis`、`/finance/*`                                       |
| 设备全生命周期   | ✅   | `/equipment-lifecycle`、`/device-fault`                              |
| RBAC/审计/多租户 | ✅   | `/user-management`、`/operation-log`、backend `backend-guard` 0 违规 |

### 2.13 教学科研

| 能力          | 状态 | 证据                                   |
| ------------- | ---- | -------------------------------------- |
| 典型病例库    | ✅   | `/typical-cases`                       |
| 征象库/术语库 | ✅   | `/finding-library`、`/term-library`    |
| 科研导出      | ✅   | `/research`、`/research/export-center` |

## 3. 差距清单（可验证）

| #   | 差距                                                            | 来源证据                                                                              | 本轮处理                                                                           |
| --- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| 1   | FHIR `batch` Bundle 不支持                                      | `fhir-capability.service.ts` 的 gaps 声明；前端 `fhirHandlers.ts` CapabilityStatement | ✅ 已实现（后端 `POST /fhir/r4`，见 4.1）                                          |
| 2   | FHIR `transaction` 不支持（需要整体回滚）                       | 同上                                                                                  | ✗ 保留，明确返回 400 并说明原因                                                    |
| 3   | FHIR conditional create/update/delete、PATCH、Practitioner 资源 | 同上                                                                                  | ✗ 保留（CapabilityStatement 如实声明）                                             |
| 4   | 缺陷整改创建/提醒依赖「整改池缺陷 ID」                          | `defectService.ts:349,392` 明确抛出未实现                                             | ✗ 保留：后端 `qc-analytics/loop/*` 目前仅 MSW 演示实现                             |
| 5   | 眼科 PACS 测量写端点曾被标为 MOCK-ONLY                          | `eyeApi.ts:439` 旧注释                                                                | ✅ 核验为过时注释：后端 `eye.controller.ts` 已有 POST/DELETE/export-sr，注释已更正 |
| 6   | WADO-RS study/series retrieve 曾被标为 MOCK-ONLY                | `dicomApi.ts:158` 旧注释                                                              | ✅ 核验为过时注释：后端 `dicom-web.controller.ts` 已有对应 GET，注释已更正         |

## 4. 本轮落地

### 4.1 FHIR batch Bundle（后端）

- 新增 `POST /fhir/r4`（`BatchBundleSchema` 校验，最多 100 条 entry），逐条执行 `Patient`（POST/PUT/DELETE）与 `DiagnosticReport`（POST），返回 `Bundle.type=batch-response`，单条失败只影响该条（`OperationOutcome` + 422）。
- `transaction` 明确拒绝（非原子实现会误导调用方）。
- CapabilityStatement 的 gaps 移除 `batch`，保留 `transaction`/`conditional-*`/`patch`。
- 测试：`backend/src/fhir/fhir-batch.spec.ts`（成功、失败隔离、transaction 拒绝、非法资源）。

## 5. 不适用于本系统的对标项

- 放疗（RT）计划/剂量验证、核医学后处理等属于 PACS/治疗计划系统范畴，非 RIS 核心。
- 厂商私有协议与硬件绑定能力（如特定打印机/采集卡）不纳入对标。

## 6. 维护方式

每轮优化后更新本文件的状态列，并在 `CHANGELOG.md` 记录新增的 ✅；差距清单中已修复的条目保留编号并标注版本，便于追溯。
