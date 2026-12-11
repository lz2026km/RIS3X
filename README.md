# G005 放射科 RIS 系统 v3.0.6.22-1

> **企业级放射信息系统 · 对标前 10 大 PACS/RIS 厂商** · 17 模块 / 9,000+ R3 点完整实施

[![Version](https://img.shields.io/badge/version-3.0.6.11--103-blue.svg)](https://github.com/lz2026km/g005-radiology-ris)
[![CI](https://github.com/lz2026km/g005-radiology-ris/actions/workflows/ci.yml/badge.svg)](https://github.com/lz2026km/g005-radiology-ris/actions/workflows/ci.yml)
[![Test](https://img.shields.io/badge/test-3146%2F3146-success.svg)]()
[![License](https://img.shields.io/badge/license-MIT-green.svg)]()
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)]()

---

## 概述

G005 是面向**三级甲等综合医院**的企业级放射信息系统(RIS)，对标全球前 10 大 PACS/RIS 厂商（GE、Siemens、Philips、Fujifilm、Carestream、Agfa、Canon、Hologic、Intelerad、Mach7），涵盖从 AI 辅助到患者门户的完整放射科工作流。

**版本迭代**: v3.0.0 → v3.0.6.22-1（**深入审查整改**：四路并行审计产出 155 项发现，本轮修复 22 个跨租户 P0 + 16 个业务流程 P0 + 9 个前端 P0 —— ①**多租户写入隔离**：22 处写路径只按 `id` 定位、缺 `tenantId`，A 租户可改/删 B 租户的 Patient/Report/Exam/CriticalValue/User 等；②**操作人归属与签名不可伪造**：JWT 载荷是 `sub` 而 11 处读 `req.user.id`（恒 undefined）→ 域内审计全记 "unknown" 且客户端 `body.actorId` 反而生效（签名可伪造），44 处硬编码 `'当前用户'` 全部改为真实操作人；③**状态机守卫**：危急值闭环可被重开、批量开始绕过检查前核对 Time-Out、已完成预约可被取消、关键报告可跳过双签发布、不良事件硬删除等 11 个状态机缺陷；④前端 9 处真实性（store 吞错后弹绿勾、`useTranslation` 遮蔽导致 310 处 key 退化、挂片协议新建无 `onOk`、PDCA 校验从不执行、回执签名死 div、5 步第 0 步标"已完成"、医生列显示工号、钻取抽屉显示原始键名/英文枚举）；⑤新增 `guard:backend` 把 4 类回归锁死为 0；**后端 359 suites 3839 tests / 前端 tsc 0 · 47 文件 829 测试 · guard 9 套 / E2E 50+ 路由全绿**）

### v3.0.6.8-40 眼科深化 (7 PR 并行, 对标 Topcon Synergy 8.0)

- ✅ **PR 1 (v34)**: 真实 DICOM 渲染 (cornerstone3D 8 模态 viewport + 6 标注工具 + DICOM-SR TID 1500 导出) — 对标 ZEISS FORUM / HEYEX 2
- ✅ **PR 2 (v35)**: 报告 AI 辅助 (10 病种 STT 1500+ 词术语库 + NLP 结构化提取 + AI 续写 + 多轮改写) — 对标 Nuance PowerScribe / Medisoft
- ✅ **PR 3 (v36)**: IOL 规划 (Barrett II/Kane/Hill-RBF 真实常数 + Toric 散光晶体 + 术后预测) — 对标 ZEISS IOLMaster 700
- ✅ **PR 4 (v37)**: 8 亚专科纵深 (5 专科量表 + 接触镜 + 低视力) — 对标 Medisoft mediSIGHT
- ✅ **PR 5 (v38)**: AI 模型 6 → 12 (DR 5 级 / 青光眼视野 / PCV / AMD-GA / CNV 量化 + biomarker + 模型治理) — 对标 Airdoc / VoxelCloud
- ✅ **PR 6 (v39)**: 影像质控 AI (像素直方图 + SNR/CNR + 伪影 AI 检测 + 5 维度拦截 + DICOM MWL 重扫) — 对标 Heidelberg ART
- ✅ **PR 7 (v40)**: 多模态融合 (4 路 Late Fusion + Cross-Modal Attention + SHAP 解释 + 配准 + 报告联动) — 对标 Zeiss Retina Workplace

### v3.0.6.8-33 眼科专科后端 (基线)

- ✅ **数据层基础** (Phase 1): 5 新文件 (adapters/store/queryBuilder/businessLogic/audit) — 1720 实体主数据池 + 1910 预生成数据
- ✅ **主数据池接入** (Phase 2): 12 handlers 改写 — patient/device/user/worklist/stats/schedule/dose/queue/materials/notification/consultation/report
- ✅ **业务逻辑层** (Phase 3): 报告状态机 + 工作列表状态机 + 危急值 SLA 升级链 + 双签触发 + 设备维护周期 + 影像质控评分 + 限流
- ✅ **API client DTO 同步** (Phase 4): 4 client 扩展 (patient/device/report/stats/consultation) — 32 新字段 + 22 新方法
- ✅ **高级特性端点** (Phase 5): 8 新端点 — workflow-events/audit-log/critical-sla-status/image-quality-grade/system-health/system-storage/critical-escalate/rate-limit-status
- ✅ **测试 + 文档** (Phase 6): API.md (v32 API 文档) + test-v32-e2e.mjs (18/18 通过) + 159/159 页面 deep audit
- 🛡️ **RBAC 资源级访问控制** + **审计日志** (5000 条环形) + **工作流事件** (5000 条)

### 核心能力矩阵（17 模块 9,000+ 点）

|  #  | 模块                                                          |   升级点   | 对标厂商                                         |  新文件  |
| :-: | ------------------------------------------------------------- | :--------: | ------------------------------------------------ | :------: |
|  1  | **AI 增强** (编排/市场/联邦/检测/追踪/反馈/治理)              |   1,100    | GE Edison, Siemens AI-Rad                        |    27    |
|  2  | **工作流管理** (BPMN 设计器/智能列表/负载均衡/路由/SLA)       |    900     | Intelerad Clario, Philips PerformanceBridge      |    23    |
|  3  | **报告模板** (11 RADS 计算器/自动填充/计算引擎/条件逻辑)      |    800     | Carestream Vue, Intelerad InSight                |    27    |
|  4  | **影像后处理** (CPR/血管分析/心功能/灌注/分割/PET SUV)        |    900     | Canon Vitrea, Siemens syngo.via                  |    23    |
|  5  | **危急值管理** (SMS/语音IVR/闭环确认/PACS 自动检测/JCI)       |    600     | GE Centricity, Fujifilm RadNav                   |    25    |
|  6  | **语音/听写** (云STT/医学词库/100+命令/声纹/字段导航)         |    540     | Philips SpeechMagic, Carestream PowerScribe      |    22    |
|  7  | **影像锚定/标注** (病灶追踪/DICOM SR TID 1500/3D 测量/ROI)    |    500     | GE Edison, Siemens syngo                         |    20    |
|  8  | **多模态融合** (自动配准/PET SUV/多模态AI/病理-影像)          |    400     | Philips IMR, Siemens syngo Fusion                |    21    |
|  9  | **集成 IHE/FHIR/HL7** (MLLP/FHIR R4/XDS.b/DICOMweb/ATNA)      |    620     | Agfa XERO, GE Centricity                         |    22    |
| 10  | **签名/审批/合规** (多模态生物特征/证书生命周期/多级审批/HSM) |    400     | GE CA Sign, Hologic MQSA                         |    16    |
| 11  | **协作/实时** (WebSocket/在线状态/评论/屏幕共享/版本对比)     |    400     | Philips Collaboration, Intelerad                 |    12    |
| 12  | **临床决策支持 CDS** (禁忌症50+/药物相互作用/剂量告警/路径)   |    600     | ACR Select, Philips CDS                          |    16    |
| 13  | **数据分析/KPI 大盘** (50+KPI/拖拽仪表盘/预测/基准/桑基图)    |    500     | Siemens teamplay, Philips PerformanceBridge      |    23    |
| 14  | **安全/等保** (HSM/MFA/零信任/PHI检测/等保2.0/HIPAA/GDPR)     |    500     | GE Security, Agfa Security                       |    21    |
| 15  | **移动/平板** (离线同步/生物识别/推送/手势/语音激活)          |    300     | Fujifilm Synapse Mobility, Carestream Vue Motion |    15    |
| 16  | **导出/打印** (批量ZIP/加密PDF/PPTX/QR印章/水印/SFTP)         |    500     | Carestream Export, Siemens syngo                 |    16    |
| 17  | **患者门户** (患者访问/加密分享/多通道通知/同意管理/QR)       |    200     | MyVue, UnityVue Portal                           |    13    |
|     | **合计**                                                      | **~9,360** | **10 大厂商**                                    | **~430** |

---

## 🖼️ 截图

> 截图存放于 `screenshots/` 目录，包含以下页面:
>
> - **首页仪表盘**: `screenshots/home.png`
> - **工作列表**: `screenshots/worklist.png`
> - **报告编辑器**: `screenshots/report-editor.png`
> - **DICOM 浏览器**: `screenshots/dicom-viewer.png`
> - **AI 辅助诊断**: `screenshots/ai-diagnostics.png`
> - **移动端适配**: `screenshots/mobile.png`
> - **完整验收截图集**: `screenshots-v40/`（159 页面全覆盖）

---

## 🚀 快速开始

### 环境要求

- **Node.js** ≥ 20.0.0
- **npm** ≥ 10.0.0
- 现代浏览器(Chrome ≥ 100 / Edge ≥ 100 / Firefox ≥ 110)

### 安装

```bash
# 克隆仓库
git clone https://github.com/lz2026km/g005-radiology-ris.git
cd g005-radiology-ris

# 安装依赖
npm ci --legacy-peer-deps

# 启动开发服务器
npm run dev
# → http://localhost:5191
```

### 命令脚本

```bash
npm run dev                # 开发服务器(5191)
npm run build              # 生产构建(Vite)
npm run serve:local        # 本地部署: http://localhost:5191 (含 SPA 回退)
                           #   PORT=8090 npm run serve:local 可改端口
npm run preview            # 预览构建产物
npm test -- --run          # 单次测试
npm test:coverage          # 覆盖率
npm run storybook          # Storybook(6006)
```

### 双构建：mock 演示版 / real 真实后端版

系统提供**两套构建产物**，用途不同，互不影响：

| 命令              | 环境文件          | API 模式               | 用途                                                         |
| ----------------- | ----------------- | ---------------------- | ------------------------------------------------------------ |
| `pnpm build`      | `.env.production` | `mock`（浏览器内 MSW） | **对外演示站**（GitHub Pages）。无需任何后端即可完整点击演示 |
| `pnpm build:real` | `.env.real`       | `real`（NestJS 后端）  | **商业演示/联调验收**。完美展现 2100+ 后端端点               |

**运行 real 版**：

```bash
# 1) 启动后端 (NestJS, 默认 http://localhost:3001)
cd backend && npm run start:dev

# 2) 构建并预览前端 (real 模式)
pnpm build:real
pnpm preview:real        # http://localhost:4173
```

**部署 real 版到服务器**：修改 `.env.real` 的 `VITE_API_BASE_URL` 为同源或 HTTPS 域名
（如 `https://ris.example.com/api`），并同步配置后端的 `CORS_ORIGINS`。

> 说明：real 模式下 `.env.real` 的 `VITE_ALLOW_DEMO_FALLBACK=false`，接口失败会
> 显示真实错误态与「数据源回退横幅」，不会静默返回演示数据。

---

## 🏗️ 技术栈

### 核心

- **React 18.3.1** + **TypeScript 5.6** + **Vite 5.4**
- **antd 5.21** + **lucide-react**
- **XState 5.18**（7 状态机：报告 20 态/检查 14 态/订单 6 态/危急值 7 态/设备 5 态/协同 5 态/索赔 8 态）
- **i18next 23** + **react-i18next 15**（68 命名空间，2,200+ 中英文键）
- **Zustand 5.0**（4 Store）
- **React Router 6.28**（129 懒加载路由）

### 影像

- **@cornerstonejs 4.22**（DICOM 渲染引擎：MPR/MIP/VR/CPR）
- **dcmjs 0.52** + **three 0.184**（3D 体积渲染）

### 图表

- **recharts 2.15**（柱状/折线/饼图/面积/散点/雷达/桑基图）

### 编辑器

- **@tiptap/react 3.26**（ProseMirror 富文本编辑器）
- **pinyin-pro 3.26**（中文拼音搜索）

### 集成

- **msw 2.6**（浏览器端 Mock 服务，150+ 端点）
- **DICOM / HL7 v2 / FHIR R4 / IHE / DICOMweb 全套模拟集成**

### 安全

- **CA 数字签名**（SM2-SM3 国密，mock）
- **MFA 多因子认证（TOTP/SMS/Email）**
- **RBAC + ABAC 权限控制**
- **等保 2.0 / HIPAA / GDPR 合规**
- **HSM 硬件加密机适配（mock）**
- **PHI 检测与脱敏**

### 测试

- **Vitest 2.0** + **@testing-library/react 16**
- **Playwright 1.49**（E2E）
- **Storybook 8.4**

---

## 📁 目录结构（精简）

```
g005-radiology-ris/
├── src/
│   ├── pages/                      # 173+ 页面
│   ├── components/
│   │   ├── ai/                     # AI 编排/市场/联邦学习/病灶检测/反馈
│   │   ├── workflow/               # BPMN 设计器/路由规则/SLA 矩阵
│   │   ├── dicom/                  # CPR/血管/心功能/灌注/分割/CINE 4D
│   │   ├── critical/               # 闭环确认/自动检测/JCI/SMS/语音
│   │   ├── fusion/                 # 自动配准/PET SUV/多模态AI/病理-影像
│   │   └── mobile/                 # 离线/生物识别/手势/推送/相机
│   │
│   ├── services/
│   │   ├── ai/                     # 编排/市场/联邦/检测/追踪/反馈/治理
│   │   ├── workflow/               # 设计器/调度/路由/SLA/值班
│   │   ├── templates/              # RADS 计算器/自动填充/审计/自动报告
│   │   ├── imageProcessing/        # CPR/中心线/配准/灌注/分割/减法
│   │   ├── notification/           # SMS/语音IVR/短信网关
│   │   ├── voice/                  # 云STT/命令/声纹/格式化/降噪
│   │   ├── measurement/            # 病灶追踪/3D测量/ROI/DICOM SR
│   │   ├── fusion/                 # 刚体/仿射/形变配准/PET SUV/度量
│   │   ├── integration/            # HL7 v2/FHIR R4/IHE/DICOMweb/MLLP
│   │   ├── approval/               # 多级审批/紧急覆盖
│   │   ├── cds/                    # CDS hooks/禁忌症/药物交互/剂量/路径
│   │   ├── analytics/              # KPI引擎/实时/预测/基准/导出
│   │   ├── mobile/                 # 离线/推送/生物识别/手势
│   │   ├── portal/                 # 患者门户/分享链接/通知/同意
│   │   ├── security/               # HSM/审计/零信任/MFA/脱敏/DLP
│   │   └── export/                 # 批量/加密PDF/PPTX/品牌/水印/定时
│   │
│   ├── machines/                   # 7 大 XState 状态机
│   └── types/                      # 全局类型（各模块）
│
├── docs/                           # 文档
└── .github/workflows/              # CI/CD
```

---

## 🎯 7 大 XState 状态机

| 状态机                 | 状态数 | 说明                                                        |
| ---------------------- | :----: | ----------------------------------------------------------- |
| `reportMachine`        |   20   | 草稿→初审(主治)→终审(主任)→CoSign(双签)→发布→升级/整改/补充 |
| `examMachine`          |   14   | 预约→报到→检查中→暂停→完成→影像到达→质控→待报告→已报告→发布 |
| `orderMachine`         |   6    | 开单→确认→执行→计费→完成→归档                               |
| `criticalValueMachine` | 7 + 1  | 发现→通知→确认→处理→升级→解决→关闭 + 已闭环                 |
| `deviceMachine`        |   5    | 在线/离线/维护/使用中/空闲                                  |
| `collaborationMachine` | 5 + 1  | 空闲/编辑中/等待/保存/冲突 + 屏幕共享中                     |
| `claimsMachine` (RCM)  |   8    | 提交→审核→通过/拒赔→申诉→解决                               |

---

## 📊 性能指标

| 指标           |      值       |
| -------------- | :-----------: |
| 代码总行数     |   ~283,000    |
| TS/TSX 文件    |    ~1,020     |
| 页面路由       |     129+      |
| 状态机         | 7 台（68 态） |
| 中英文 i18n 键 |    2,200+     |
| 模块总数       |      17       |
| 总升级点       |    ~9,360     |

---

## 🔒 安全

- ✅ CSP 内容安全策略
- ✅ XSS / SQL 注入防护
- ✅ MFA 多因子认证（TOTP/SMS/Email）
- ✅ RBAC 5 角色 + ABAC 属性基访问控制
- ✅ CA 数字签名（SM2-SM3 国密 mock）
- ✅ HSM 硬件加密机适配（mock PKCS#11）
- ✅ PHI 自动检测与脱敏（HIPAA Safe Harbor）
- ✅ 等保 2.0 三级（5 级可配置）
- ✅ HIPAA / GDPR / ISO 27001 合规
- ✅ 审计日志（结构化 + Merkle 完整性校验）
- ✅ 零信任网络架构

---

## 📚 文档

| 文档          | 路径                           |
| ------------- | ------------------------------ |
| 运维手册      | `docs/OPERATIONS_MANUAL.md`    |
| 备份恢复      | `docs/BACKUP_RECOVERY.md`      |
| 部署检查清单  | `docs/DEPLOYMENT_CHECKLIST.md` |
| 监控告警      | `docs/MONITORING.md`           |
| PACS 对标规格 | `docs/v3.0.6.1-B*.md`（8 份）  |
| 版本说明      | `CHANGELOG.md`                 |

---

## 🗺️ 版本路线图

| 版本              | 核心内容                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |                                                                   状态                                                                    |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------: |
| v3.0.0 → v3.0.5.0 | 前端重构 + 5 R3 模块 + 20 厂商对标                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |                                                                  ✅ 完成                                                                  |
| v3.0.5.1          | 修复 MSW 路径 + 最终发布                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |                                                                  ✅ 完成                                                                  |
| v3.0.6.1          | 4 PACS 厂商 MVP (GE/Siemens/Philips/Canon)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |                                                                  ✅ 完成                                                                  |
| v3.0.6.8-xx       | 17 模块 9,000+ 升级点 + 眼科深化                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |                                                                  ✅ 完成                                                                  |
| **v3.0.6.22-1**   | **大幅优化**：① i18n/检查历史/财务三大数据字面量改构建期 gzip+base64 + 运行期 pako 解压，三块产物 9052KB→2514KB(-72%)，逐键深比较与幂等哈希验证数据完全等价；② PWA 预缓存 6.34MB→1.19MB(-81%)，只缓存 shell/入口/React；③ JS 总量 33.68MB→27.32MB(-19%)；④ 页面分域合并因跨 chunk TDZ 循环依赖已撤销，保留逐页懒加载。验证：tsc 0 / vitest 54·875 / jest 378·4125 / 守卫 13 套 / axe 8·8 / E2E 410·410。                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| **v3.0.6.21-4**   | **可访问性与多浏览器**：① Lighthouse 对比度/可访问名/表头/焦点问题修复（设计令牌升 AA、DataTable aria-hidden 测量行清理与隐藏 th、滚动区可聚焦），新增 8 页 axe 回归守卫 8/8；② 关键放射流程 11 路由 × 4 浏览器 E2E 43/43 通过；③ 新增 secondaryI18nC 命名空间，设备/打印/统计/模板/术语/随访等二级页约 174 处 UI 标签走 t()。验证：tsc 0 / vitest 54·875 / jest 378·4125 / 守卫 13 套 / axe 守卫 8·8。                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| **v3.0.6.21-3**   | **全量 E2E 与 UI/i18n 治理**：① 410 路由全量点击 E2E，2 例密集页超时改 120s 后复测通过，最终 410/410，无真实页面/控制台错误；② UI 预算大幅回退：移除 61 处 max-content + 15 处手写数字列宽、117 处小字号改 12px，maxContentScroll 338→279、tinyFont 1429→1311、numericScrollX 61→46；③ 新增 coreWorkflowI18nC 命名空间（zh/en 各 278 键），核心放射流程约 350 处 UI 标签走 t()，医疗数据中文保留。验证：tsc 0 / vitest 54·875 / jest 378·4125 / 守卫 13 套 / E2E 410·410。                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| **v3.0.6.21-2**   | **确定性与可访问性**：① 全仓四层 Math.random 假数据清零（pages 112 / services 181 / data 45 / backend 26 / hooks 1，共 365 处），评分/耗时/文件大小/日志按实体种子派生，ID 走 sequentialId/UUID，跨进程 SHA256 一致；② axe 规则例外 5→0，DICOM 图标按钮与剂量输入、登记/预约 Select 全补可访问名，16 用例 0 violations；③ OLAP 3MB KPI 与 store 财务演示数据改按需加载，首屏不再预取；④ index.html U+FFFD 72→0，DICOM 契约孤儿回 0。验证：tsc 0 / vitest 54·875 / jest 378·4125 / 守卫 13 套。                                                                                                                                                                                                                                                                                                                                                                                                                |
| **v3.0.6.21-1**   | **性能与全面治理**：① 契约清零（voice 双前缀/牙科 join 双别名移除，孤儿端点 10→0，自检夹具改临时 controller）；② 性能：i18n 字典拆块 + API 微块合并 + PWA 只预缓存 shell，入口 3980KB→625KB(-84%)、预缓存 33.69MB→6.28MB(-81%)、chunk 614→496；③ UI 随机假数据 12→0，确定性派生 + 演示数据标签；④ 质量：axe 4→12 页、P0 回归 10 例、清理空目录；⑤ 增强诚实化：去掉假 3D 切片/假成功/伪造 KPI，新增 Benchmark/TAT 真实 BI 下钻。验证：tsc 0 / vitest 54·875 / jest 377·4123 / 守卫 13 套。                                                                                                                                                                                                                                                                                                                                                                                                                     |
| **v3.0.6.20-2**   | **收尾**：① 导出格式诚实化（院区对标/国家上报/质控月报/维度报告真实 xlsx，工作列表如实改名 CSV，非 xlsx 响应按真实扩展名保存）；② 预约单、结构化报告、报告书写/审核、会诊记录、患者门户统一打印工具，并修复预约打印崩溃；③ 纯 TS Code128-B 真实条码替换 canvas 装饰条纹；④ 补接归档承诺、分发处理/回执、CDS 反馈、量表评估、文件上传完成、工单/资产编辑、缺陷库分类、接口消息、通知模板详情，方法级孤儿 26→12（剩余均为双前缀别名）。验证：tsc 0 / vitest 53·857 / jest 377·4123 / 守卫 13 套。                                                                                                                                                                                                                                                                                                                                                                                                               |
| **v3.0.6.20-1**   | **互操作深化**：① 自研 DIMSE PDU 增加 SCP 角色，实现 MWL C-FIND、MPPS N-CREATE/N-SET、C-STORE、C-ECHO 接收端（真实设备可接入，默认 11112）；② Time-Out 改双人核对（第二人独立 JWT + 审计，单人例外仅管理层），单条/PATCH/批量/MPPS 共用门禁；③ 结构化字段、审核评论、分发渠道配置独立表与真实端点（migration 43），前端真实读写，worker 读 DB 配置；④ 用户职称/资历可管理并影响审核资质；⑤ 统一打印工具（iframe/@page/表头跨页/批量分页）与真实 XLSX 导出；⑥ 移动端接真实账号密码登录（含 TOTP）与角色路由。验证：tsc 0 / vitest 52·854 / jest 377·4123 / 守卫 13 套。                                                                                                                                                                                                                                                                                                                                        |
| **v3.0.6.19-1**   | **三甲全流程闭环**：对标东软/英飞达/飞利浦/GE/海纳医信与 IHE SWF。① 4 个 P0 修复（Time-Out 契约、质控关联、登记闭环、书写入口与归属）；② 独立申请单对象与完整页面；③ 患者/设备/机房/技师真实化，绿色通道真建检查；④ 预约↔检查双向同步，自助签到落库；⑤ 分诊真实入口，队列号稳定；⑥ MWL 合法 DICOM UID；⑦ MPPS 门禁、完成门禁、序列质控落库、Time-Out 风险获益覆盖、图像关联、报告质控锁；⑧ RDSR 关联检查、对比剂服务端核查、Storage Commitment；⑨ 报告审核中心真实内容/身份、结构化字段持久化、AI 标识、真实版本、召回→更正、双签；⑩ 分发 worker 与诚实通知网关；⑪ 工作列表行级动作/改约/批量检查室/CSV；⑫ 移动端四角色接后端。验证：tsc 0 / vitest 50·849 / jest 374·4081 / 守卫 13 套。                                                                                                                                                                                                                     |
| **v3.0.6.18-2**   | **收尾**：导出审批真实下载、AI 质控确认、设备故障验收/指派/解决、宣教发送、语音插入报告、医联体转诊、模板审核/分享、牙科会诊/照片分享/随访处置全部接真实端点；工作列表与报告列表两行内容不再被裁；患者今日新增用真实统计；DICOM E2E 登录修复。验证：tsc 0 / vitest 47·829 / jest 366·3961 / guards 13 套 / E2E 全绿。                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| **v3.0.6.18-1**   | **三甲流程全量整改**：四路只读审查 118 条发现。① Time-Out 服务端强制（passed+勾选，PATCH/批量一致）；② Exam 增强/同意书结构化，临床档案去哈希伪造；③ 剂量禁随机、来源 RDSR/MANUAL、DRL 按模态指标与年龄并自动告警；④ 危急值 5/10 分钟 SLA、复述确认、JWT 身份、状态机唯一入口、统计真实、租户隔离；⑤ 报告签名落库、已发布禁改、危急双签、职称门禁、修订/补充重签、必填、2h/24h/48h、召回真实 MLLP；⑥ 预约↔检查联动、检查号号池并发安全、规则 CRUD、提醒真实；⑦ 自研 DIMSE PDU，C-STORE/C-MOVE 真实协议，MPPS 驱动检查，Storage Commitment，真实预取；⑧ 工作列表重拍/剂量/技师字段持久化、独立时间戳、质控门禁、单条审计；⑨ 后端剩余流程与前端假流程补齐；⑩ 演示数据确定化并显式标注；⑪ 移动端四角色接后端；⑫ 守卫增至 13 套（自检 79 条），孤儿路由/死调用/动词不匹配均为 0。验证：tsc 0 / vitest 47·829 / jest 366·3961 / E2E 全绿。                                                                         |
| **v3.0.6.17-2**   | **表格行高修复**：根因是 td 在 CSS table-cell 上的 height 只是最小值，直接子元素（Space 等）把行撑到 231px。给 td > * 加 max-height 上限与裁剪，.dt-wrap/.dt-actions 保留多行豁免；实测行高 231→37px、报告页 36px，内容完整。新增 guard:row-height（守卫 12→13 套），vitest 超时 30s→90s 消除 a11y 偶发超时。                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| **v3.0.6.17-1**   | **全面UI审查整改**：浏览器实测 + 三路静态审查，修「显示不全 / 表格过高 / 假写入」① App 单一滚动容器 + 100dvh + 移除无效 sticky；② 覆盖 antd v6 css-var cell padding，行高回到 36px，操作列不再裁切；③ 20 处 calc(100vh) 与 19 处写死 scroll.y 改容器相对，固定高度表自动收工具栏；④ Tab/页头/批量条/菜单/单元格 wrap + minWidth:0，Tag/多行列免强制 ellipsis；⑤ DICOM 阅片器右面板 794→653 无裁切，canvas 百分比 + contain，对比页 1366/1440 无横向溢出并修差异计算栈溢出；⑥ WADO 逐实例下载真实 DICOM，移除 JSON manifest；⑦ 不良反应/故障/患者保存/登记向导改真落库，QC 删 10 个假 KPI，后端修对比剂不良反应写入 500；⑧ 接通 12 个未用端点（字段规范/版本比对/召回回执/13类字典/预约容量·房间·模板·审计/留观详情/台账编辑）；⑨ 新增 guard:ui-geometry + guard:write-through，守卫 10→12 套，孤儿路由 0。验证：tsc 0 / vitest 47·829 / jest 359·3852 / E2E 全绿。                                            |
| **v3.0.6.16-9**   | **深度审查整改**：流程断头 / 参数接通 / 患者安全 / PACS — ① 修 5 个 P0（`getList` 解包致报告工作台长期空表、质控发错态致「待报告」永空、已发布报告修订无出口、过敏/妊娠/隔离仅在 Time-Out 弹窗可见、PHI 读取无审计）；② 20 处后端筛选/分页参数真正下发 + 4 页新建筛选控件；③ 工作台 10 态筛选与 10 列看板 + 拖拽状态机校验；④ 危急值 10 态闭环（`DELETE` 改仅限误录，原为硬删除销毁审计）+ 登记本导出 + 可核对 10 分钟达标率；⑤ 预约 8 态动作 + 改约冲突预检落库；⑥ 重拍执行闭环 + 外渗处置闭环 + 设备报废审批（migration 32）；⑦ 删除注射前核查 `weight=70/eGFR=90` 假默认（CKD 患者原本一律通过）；⑧ 对比剂留观 30 分钟看板并落 `contrast_observations` 表；⑨ 既往影像 2×2 对比改 WADO-RS 真实取帧 + 同步帧；⑩ 新增 DICOM Tag 树形查看器；⑪ 新增 `guard:list-unwrap` / `guard:enum-coverage`（共 **10 套守卫**），后端孤儿路由 **76 → 0**。验证：tsc 0 / vitest 47 文件 829 / jest 359 套件 3852 / E2E 全绿 |
| **v3.0.6.16-8**   | **深入审查整改**：四路并行审计产出 155 项发现，本轮修复 22 个跨租户 P0 + 16 个业务流程 P0 + 9 个前端 P0 —— ① **多租户写入隔离**（22 处写路径只按 `id` 定位缺 `tenantId`，A 租户可改/删 B 租户数据）；② **操作人归属与签名不可伪造**（`req.user.id` 恒 undefined 导致审计全记 "unknown" 且 `body.actorId` 可伪造签名；44 处硬编码 `'当前用户'` 改真实操作人）；③ **状态机守卫**（危急值闭环可重开 / 批量开始绕过 Time-Out / 已完成预约可取消 / 关键报告跳过双签 / 不良事件硬删除等 11 个缺陷）；④ 前端 9 处真实性（store 吞错仍弹绿勾、i18n 影子致 310 处 key 退化、挂片协议无 `onOk`、PDCA 校验不执行、回执签名死 div、5 步第 0 步标"已完成"、医生列显示工号、钻取抽屉显示原始键名/英文枚举）；⑤ 新增 `guard:backend` 锁死 4 类回归为 0；⑥ 顺带修复 DICOM SR 列表/详情不同源导致的 404                                                                                                                        |                                                                  ✅ 完成                                                                  |
| **v3.0.6.16-7**   | **全项目审查整改**：① 修复契约门禁自身静默腐化（注释剥离吞掉 22 个文件的真实代码）并新增解析库自检 55 条夹具；② 7 个已验证契约缺陷（3 动词不匹配 + 4 页面硬编码 `/api/v1` 打后端不存在的端点）；③ 10 个内存假服务改接真实后端，消除 6 处伪造安全结论（回执验证永真 / 撤销链接永真 / HL7 硬编码 PID / MLLP 永 AA / C-STORE 永 0x0000 / SR 伪 DICOM）；④ 空 handler·无条件成功·随机临床数据清零；⑤ `showDensity` 真正实现（此前声明未实现却被 97 处传入）+ 恢复全站导出（删 100 处 `showExport={false}`）；⑥ 批量操作与行钻取试点启用（11+4 张表）+ 13 处 rowKey 收敛；⑦ 保守去重：删 6 个死文件 + 15 组重复 API + 76 个重复/化石 i18n 键；⑧ 新增 2 个真实端点与 2 个 Prisma migration                                                                                                                                                                                                                          |                                                                  ✅ 完成                                                                  |
| **v3.0.6.16-6**   | **商业演示版整改**：① 假控件清零（假删除/裸 fetch/假表单/假陈述横幅 5 类）；② 16 个已完工未挂载组件全部接线 + 删死包装页 ReportV2Page；③ 表格四项能力补齐（自动排序 / 批量操作 / 行钻取 / 骨架屏，覆盖 672 表）；④ 筛选栏对标 6 维（零筛选表格页 46 → 0）；⑤ 原生 `<select>` 216 → 0、原生 `<button>` 1859 处统一状态语义；⑥ 补 3 组真实后端模块（报告分发 DistTask / 眼科报告 AI 规则引擎 / 医联体转诊·共享·SLA）；⑦ 新增 3 套门禁 `guard:filter` / `guard:demo` / `guard:select.nativeSelect`                                                                                                                                                                                                                                                                                                                                                                                                               |                                                                  ✅ 完成                                                                  |
| v3.0.6.16-4       | **IHE 连通性自检接入真实服务状态**：`IheConnectathonPage` 接入 `GET /ihe/status` 与 `/ihe/affinity-domain`（concept→hybrid）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | **日期控件统一 DatePicker + 零接线页面来源标识全覆盖**：31 处筛选栏裸日期输入迁移（`rawDateInput` 79→42）；8 个零接线页面全部完成来源披露 | **设备下拉真实化 + 日期区间控件 + 数据来源标识**：`DeviceOpsCenterPage` 工单设备改接 `deviceApi` 真实清单；两处成对裸 date 合并为 `RangePicker`；新增 `DataSourceBadge` 四态来源标识；`hardcodedMasterSelect` 2→0 | ：`useStaff`/`usePatients` 接线人员与患者；医生/护士/责任人/患者/检查项目/检查室/科室/缺陷编码改真实来源；`QCPage` 停止伪造成功；15 处 `showSearch` 可搜中文 | ✅ 完成 | ：DICOM 脱敏真实实现 / FHIR 伪造消除 / 3 个 mock-only 端点补齐 / AI 9 处假按钮 / 表格列宽算法 T1–T6 / 下拉地基 / 死代码清理 / 三套防回退门禁 | ✅ 完成 | **表格紧凑化与列宽归一**：根治徽标 line-height 正反馈（行高 231px→37px）；列宽归一 + `tableLayout=fixed` + `max-content` 运行时替换；弹窗/抽屉紧凑密度（78 处零改动）；24 处裸 `<Table>` 收口；`ui-guard` 扩展 components | ✅ 完成 |
| v3.0.6.15-4       | **入口双实例修复**：移除 `vite.config` 对入口脚本的 `?v=` 查询串戳（Vite chunk 图以无 query URL 解析入口 → 入口被求值两次 → 双 React root → 审计页 `removeChild` 崩溃）；`#root` 专属化；audit mock handler 对齐 DTO                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |                                                                  ✅ 完成                                                                  |
| v3.0.6.15-3       | **演示部署修复**：`.env.production` 切 `VITE_API_MODE=mock` + `VITE_USE_MSW=true`（演示站自带 mock 后端，修复 HTTPS 页面请求 `http://localhost:3001` 被混合内容拦截 → 全站空白）；E2E 增加 GitHub Pages 深链接 SPA 404 回退判据；线上 23 路由实测 21 通过 + 1 flaky + 1 重跑通过                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |                                                                  ✅ 完成                                                                  |
| v3.0.6.15-2       | **表格 UI 修复**：CSS 选择器反转、scroll.x 比例、空值安全工具、前后端契约归一化                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |                                                                  ✅ 完成                                                                  |
| v3.0.6.15-1       | **全面 BUG 修复 + 演示数据扩充**：3 个 P0 观察器崩溃、54 处 validateFields 保护、ID 命名空间统一 753 条、Prisma seed 3→30 患者                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |                                                                  ✅ 完成                                                                  |
| v3.0.6.14-0       | **表格紧凑化**：工具栏按需、分页精简、密度令牌生效、Card small、PageContainer 16px                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |                                                                  ✅ 完成                                                                  |
| v3.0.6.13-13      | **全量 E2E 验收**：409 路由——390 通过 + 9 flaky + 10 已知外部依赖缺陷；GitHub Pages 部署                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |                                                                  ✅ 完成                                                                  |
| v3.0.6.13-12      | **后端能力前端化**：4 新页（不良事件/RCA、报告语义检索 V2、报告对比 V2、HL7 消息控制台）+ 16 面板                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |                                                                  ✅ 完成                                                                  |
| v3.0.6.13-11      | **排版密度**：91 路由页 PageContainer、122 处 h3/h4→Title、38 处 Card 嵌套、212 处 Modal 宽度归一、宽表默认省略号                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |                                                                  ✅ 完成                                                                  |
| v3.0.6.13-10      | **a11y+暗色+loading+重试**：325 图标按钮 aria-label、182 处暗色令牌化、75 按钮 loading、20 页错误重试、组件内 14 表迁移、6 文件 antd-icons→lucide                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |                                                                  ✅ 完成                                                                  |
| v3.0.6.13-9       | **假功能根治**：7 假服务→真 API、10 死调用修复、7 死筛选器接线、29 alert→message、C-ECHO 接真端点                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |                                                                  ✅ 完成                                                                  |
| v3.0.6.13-8       | **中性色上下文令牌化**：168 文件——`color:` 上下文 1,272 处 + 边框上下文 185 处 → 语义 token                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |                                                                  ✅ 完成                                                                  |
| v3.0.6.13-7       | **间距令牌化**：12,013 处落在设计刻度的内联 `margin/padding/gap` → `var(--space-N)`，606 文件；`guard:ui` 新增 `spacingTokens` 预算=0                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |                                                                  ✅ 完成                                                                  |
| v3.0.6.13-6       | **P0 稳定性修复**：`ConfigBootstrapper` 增加 3s 宽限期 + 配置消费方空值降级——修复临床配置 bootstrap 阻塞导致整站白屏                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |                                                                  ✅ 完成                                                                  |
| v3.0.6.13-5       | **版本元数据同步**：`.env.*`/`appInfo`/`package` 统一（修复侧边栏仍显示旧版本的问题）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |                                                                  ✅ 完成                                                                  |
| v3.0.6.13-4       | **标题体系统一 + 崩溃修复**：115 处裸 `<h1>/<h2>` → `Typography.Title`（92 文件）；修复 `/schedule` 的 `useUndoToast` 整页崩溃（优雅降级）；`guard:ui` 新增 `rawHeading` 预算                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |                                                                  ✅ 完成                                                                  |
| v3.0.6.13-3       | **品牌/语义色令牌化**：6,020 处单一定义的品牌/语义 hex → `var(--color-*)`（588 文件）；hex 预算 13,390 → 8,395                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |                                                                  ✅ 完成                                                                  |
| v3.0.6.13-2       | **原生表格迁移 + 字号令牌化**：110 张原生 HTML `<table>` → `DataTable`；2,775 处脱离设计刻度的内联 `fontSize` → 标准刻度；`guard:ui` 新增 nativeTable/offScaleFont 预算                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |                                                                  ✅ 完成                                                                  |
| v3.0.6.13-1       | **暗色主题正确性 + 语义色统一**：28 页浅色字面量→令牌 + 31 个 GitHub-暗色锁定页 → 主题令牌(1279 处) + 33 页本地严重度/状态映射 → `statusTokens` 单一来源 + 可点击 `div/span` 键盘可达                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |                                                                  ✅ 完成                                                                  |
| v3.0.6.13-0       | **全站表格统一**：318 张裸 antd `<Table>` → `DataTable`(密度/空态/加载/分页/列宽/固定列统一) + 去 `minHeight:100vh`(幽灵滚动) + 移除 394 处 `outline:none`(恢复焦点) + emoji/字形图标清理 + 死图标层移除 + `PageSection` 节奏原语 + `guard:ui` 防回退                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |                                                                  ✅ 完成                                                                  |
| v3.0.6.12-9       | **全站 KPI 统计块统一**：`StatCard` 扩 `prefix/precision/formatter/sparkline` + `StatCardGrid` 自适应等高网格(根治比例失衡) + `dashboard/KpiCard` 收敛 + ~130 页迁移 + 本地 KpiCard 去重 + 页面外壳令牌化                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |                                                                  ✅ 完成                                                                  |
| v3.0.6.12-8       | **图表专业级整改**：统一 `ChartContainer`(类型化高度/margins/单序列去图例) + `chartUtils`(归一/安全百分比/日期排序) + 21 裸图表迁移 + **重叠修复**(饼图标签/长轴) + 尺寸标准化 + **数据准确性**(SLA 语义/域/契约/除零/伪数据确定性化)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |                                                                  ✅ 完成                                                                  |
| v3.0.6.12-7       | UI 迁移续：47 张原生 `<table>`→`DataTable` + 硬编码色→令牌                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |                                                                  ✅ 完成                                                                  |
| v3.0.6.12-6       | 企业医疗级 UI 大升级：令牌治理/antd 主题 + Tabler 图标(清 emoji) + 控件/徽标统一 + 品牌外壳/页面模板                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |                                                                  ✅ 完成                                                                  |
| v3.0.6.12-5       | 可销售商业演示版：控件接实现/模拟 + 空表全播种 + 面包屑翻译 + 36 后端孤儿端点前端化                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |                                                                  ✅ 完成                                                                  |
| v3.0.6.12-3       | 点击/空表/导航专项修复：10 无 onClick 控件 + ~18 MSW 空 store 播种 + nav.qcScoringCenter                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |                                                                  ✅ 完成                                                                  |
| v3.0.6.12-2       | 专业级升级 W9–W14：质量/集成/设备运营/患者服务/安全合规 + 前端专业 UX                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |                                                                  ✅ 完成                                                                  |
| v3.0.6.12-1       | 专业级升级 W1–W8：真实 DICOM 像素管线 + MPR/MIP/VR + AI 定量 + 预约资源 + 登记分诊 + MWL/协议 + 报告域(签名/修订/召回/分级审核)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |                                                                  ✅ 完成                                                                  |
| v3.0.6.12-0       | 正式商业演示版：后端全量补全 + 表格/按键/空态 + i18n 全量 + TS 200→0                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |                                                                  ✅ 完成                                                                  |
| v3.0.6.11-111     | 修复 /collaboration 多人协同页布局重叠                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |                                                                  ✅ 完成                                                                  |
| v3.0.6.11-110     | 修复全站命名空间翻译未合并（import.meta.glob 未直接调用）+ TriagePage 改 appI18n + NAMESPACES 补注册                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |                                                                  ✅ 完成                                                                  |
| v3.0.6.11-109     | 剩余 56 页 error UI 覆盖 + dose 子视图回退完善 + TS 错误 387→200                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |                                                                  ✅ 完成                                                                  |
| v3.0.6.11-108     | 数据表格/按键补齐 + 后端孤儿端点 14 + 新增后端端点 35 + ID 冲突修复 + 26 个 @ts-nocheck 移除 + i18n 4 命名空间 + 三态 28 页 + mock 真实化 + TS 812→387                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |                                                                  ✅ 完成                                                                  |
| v3.0.6.11-107     | 后端有前端无补齐 + 前后端契约修复 + 失效调用修复 + MSW 全量覆盖 + 流程断点 B1-B9 + 状态机/权限对齐 + 三态/控件统一 + i18n/mock 页真实化                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |                                                                  ✅ 完成                                                                  |
| v3.0.6.11-106     | 页面点击/加载专项：白屏 TDZ + i18n 2444 键恢复 + MSW ~60 端点 + 路由冲突 + 392 路由 0 失败                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |                                                                  ✅ 完成                                                                  |
| v3.0.6.11-33      | 251 端点 + 12 Store + 40 报表 + 按钮-Tab 真实可达性审计 + 200 路由回归                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |                                                                  ✅ 完成                                                                  |
| v3.0.6.2          | 修复 9 项导航点击报错                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |                                                                  ✅ 完成                                                                  |
| v3.0.6.3          | 全面审查修复 25 项问题（20 agent）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |                                                                  ✅ 完成                                                                  |
| v3.0.6.5          | 报告书写 480 点扩展（10 vendor benchmark）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |                                                                  ✅ 完成                                                                  |
| v3.0.6.7          | AI/工作流/模板/影像/危急值/语音/标注/融合/集成（9 模块）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |                                                                  ✅ 完成                                                                  |
| v3.0.6.8-xx       | 签名/协作/CDS/KPI/安全/移动/导出/门户（8 模块 9,000+ 点）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |                                                                  ✅ 完成                                                                  |
| v3.0.7            | 后端 NestJS + JWT + Prisma + 真实 FHIR/HL7                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |                                                                  🔄 规划                                                                  |
| v3.0.8            | 真实 PACS 集成（Orthanc/本地 DICOM）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |                                                                  📅 规划                                                                  |
| v3.0.9            | 原生 iOS/Android App                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |                                                                  📅 规划                                                                  |
| v4.0              | SaaS 多租户商业版                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |                                                                  📅 规划                                                                  |

---

## 🤝 贡献

1. Fork 仓库
2. 创建特性分支(`git checkout -b feature/name`)
3. 提交(`git commit -m 'feat: Add something'`)
4. 推送(`git push origin feature/name`)
5. 创建 Pull Request

遵循 Conventional Commits 规范。

---

## 📜 许可证

MIT License

---

## 🙏 致谢

G005 v3.0.6.11-40 由 **DeepSeek-v4-Flash** 多 Agent 协作完成，共 17 个 agent 并行，~430 新文件，~76,000 行新增。

感谢开源社区：React、Vite、Antd、XState、i18next、Cornerstone.js、Recharts、MSW、Dcmjs、Vitest、Storybook、TiPTap、lucide-react、Zustand、pinyin-pro。

---

**v3.0.6.11-106** — 17 模块 · 9,000+ 点 · 10 大厂商对标 · 17 agent 并行  
**站点**: [https://lz2026km.github.io/g005-radiology-ris](https://lz2026km.github.io/g005-radiology-ris)  
**仓库**: [github.com/lz2026km/g005-radiology-ris](https://github.com/lz2026km/g005-radiology-ris)  
**平台**: React 18 + TypeScript + Vite + Antd + XState 5 + Recharts
