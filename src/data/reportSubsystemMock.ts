// ============================================================
// G005 放射科RIS系统 v3.0.3.31 - 报告子系统扩展 Mock 数据
// Phase R0：60 条覆盖 20 态状态机（v3.0.3.31 新增 5 状态：CoSign双签/已升级/整改中/补充中/已补充）
// 数据原则：所有患者姓名/ID/描述均为虚构，禁止使用真实医院名称
// ============================================================

import type { RadiologyReport, ReportStatus } from "../types";
import { REPORT_SUBSYSTEM_DATA } from "./reportSubsystemMock.generated";

/**
 * 生成块载荷形状: 每个键对应同名导出, 类型直接复用导出声明的类型,
 * 避免在这里重抄一遍内联对象类型。
 */
type ReportSubsystemData = {
  REPORT_STATUS_GROUPS: typeof REPORT_STATUS_GROUPS;
  REPORT_STATUS_ORDER: typeof REPORT_STATUS_ORDER;
  REPORT_DOCTORS: typeof REPORT_DOCTORS;
  extendedReportMock: typeof extendedReportMock;
  statusTransitionLog: typeof statusTransitionLog;
};

const data = REPORT_SUBSYSTEM_DATA as ReportSubsystemData;

// ---------- 20 态分组（v3.0.3.31 扩 5 态）----------

/**
 * 报告状态机分组(20 态 → 5 大组)
 *
 * 将完整的 20 个报告生命周期状态按业务阶段聚合,用于工作列表的看板视图与
 * Kanban 拖拽编排。组别与单状态机的对应关系:
 *
 * - `draft`     : 待分配 → 已分配 → 书写中(报告书写阶段)
 * - `review`    : 已提交 → 初审中 → 初审通过 → 终审中 → 已审核 → CoSign双签(审核阶段)
 * - `sign`      : 签发中 → 已签发(电子签发阶段)
 * - `published` : 已发布(发布阶段)
 * - `special`   : 修订中/已修订/已撤回/已驳回/已归档/已升级/整改中/补充中/已补充(异常分支)
 */
export const REPORT_STATUS_GROUPS: Record<
  "draft" | "review" | "sign" | "published" | "special",
  ReportStatus[]
> = data.REPORT_STATUS_GROUPS;

// 状态显示顺序

/**
 * 报告状态显示顺序(22 态全量排序)
 *
 * 用于报告列表、统计图例、Sankey 状态流图等需要确定性顺序的 UI 控件。
 * 顺序遵循"正向流转 → 异常分支"的业务逻辑:
 * 1) 书写阶段(待分配 → 书写中)
 * 2) 审核阶段(已提交 → CoSign双签)
 * 3) 签发阶段(签发中 → 已签发)
 * 4) 发布阶段(已发布)
 * 5) 异常分支(修订/撤回/驳回/归档/升级/整改/补充)
 */
export const REPORT_STATUS_ORDER: ReportStatus[] = data.REPORT_STATUS_ORDER;

/**
 * 放射科医生池(8 位,涵盖主任/副主任/主治/住院四级职称)
 *
 * 用于报告分配下拉、医生工作量统计、值班排班等场景。
 * 实际生产环境从 HIS / 用户中心同步,此处仅作前端演示。
 */
export const REPORT_DOCTORS = data.REPORT_DOCTORS as {
  id: string;
  name: string;
  title: string;
}[];

// ---------- 50 条报告 Mock（覆盖 14 态）----------

// 待分配 4 条

// 已分配 4 条

// 书写中 4 条

// 已提交 4 条（待初审）

// 初审中 4 条

// 初审通过 3 条

// 终审中 3 条

// 已审核 4 条（待签发）

// 签发中 3 条

// 已签发 4 条

// 已发布 5 条

// 修订中 2 条

// 已修订 2 条

// 已撤回 1 条

// 已驳回 2 条

// CoSign双签 2 条 (v3.0.3.31 新增)

// 已升级 2 条 (v3.0.3.31 新增 - 疑难病例升级至科主任/专家)

// 整改中 2 条 (v3.0.3.31 新增 - 驳回后重新整改)

// 补充中 2 条 (v3.0.3.31 新增 - 已发布后补充说明)

// 已补充 2 条 (v3.0.3.31 新增 - 补充已完成)

// 已归档 1 条

// ---------- 合并导出 60 条（v3.0.3.31 新增 10 条覆盖 5 个新状态）----------

/**
 * 报告子系统 Mock 数据集(60 条,覆盖全部 20 态)
 *
 * 数据集组成:
 * - 待分配 4 + 已分配 4 + 书写中 4 = 书写阶段 12 条
 * - 已提交 4 + 初审中 4 + 初审通过 3 + 终审中 3 + 已审核 4 + CoSign双签 2 = 审核阶段 20 条
 * - 签发中 3 + 已签发 4 = 签发阶段 7 条
 * - 已发布 5 = 发布阶段 5 条
 * - 修订中 2 + 已修订 2 + 已撤回 1 + 已驳回 2 + 已归档 1 + 已升级 2 + 整改中 2 + 补充中 2 + 已补充 2 = 异常分支 16 条
 *
 * 数据原则:所有患者姓名/ID/描述均为虚构,严禁用于生产数据展示。
 */
export const extendedReportMock: RadiologyReport[] = data.extendedReportMock;

// ---------- 状态变迁日志（用于 StatusTimeline 演示） ----------

/**
 * 状态变迁日志(用于 StatusTimeline 演示)
 *
 * 11 条典型状态变迁样本,覆盖从`书写`到`发布`再到`修订/驳回`的关键节点。
 * 喂给 `StatusTimeline` 组件渲染报告全生命周期时间轴,
 * 重点字段 `comment` 是审核意见原文,可直接渲染为气泡。
 */
export const statusTransitionLog: Array<{
  reportId: string;
  fromStatus: ReportStatus | null;
  toStatus: ReportStatus;
  operator: string;
  operatorName: string;
  timestamp: string;
  comment?: string;
}> = data.statusTransitionLog;

// ---------- 模拟医生池（用于其他模块的引用） ----------
// 注：本文件中的 report mock 已经通过 doctor id 直接引用，这里集中保留为可复用常量

/**
 * 报告子系统 Mock 数据聚合对象(单次导入即可获得完整子集)
 *
 * 字段:
 * - `doctors`      : 医生池(REPORT_DOCTORS 别名)
 * - `statusGroups` : 状态分组(REPORT_STATUS_GROUPS 别名)
 * - `statusOrder`  : 状态显示顺序(REPORT_STATUS_ORDER 别名)
 * - `reports`      : 60 条报告完整集
 * - `transitions`  : 状态变迁日志
 *
 * 推荐用法:
 * ```ts
 * import { reportSubsystemMock } from '@data/reportSubsystemMock';
 * const { doctors, reports } = reportSubsystemMock;
 * ```
 */
export const reportSubsystemMock = {
  doctors: REPORT_DOCTORS,
  statusGroups: REPORT_STATUS_GROUPS,
  statusOrder: REPORT_STATUS_ORDER,
  reports: extendedReportMock,
  transitions: statusTransitionLog,
};

// 默认导出（兼容旧 import）
export default extendedReportMock;
