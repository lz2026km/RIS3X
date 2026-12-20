/**
 * 状态机一致性契约测试 (v3.0.6.32-1 · C 项「流程状态机一致性」)
 *
 * 对照来源:
 *   1. src/machines/{order,exam,report,criticalValue}Machine.ts   状态机 + 展示标签
 *   2. backend/prisma/schema.prisma                               ReportState / AppointmentState / CriticalState
 *   3. backend/src/modules/worklist/worklist.service.ts           WORKLIST_STATES + EXAM_TRANSITIONS
 *   4. backend/src/{appointments,reports,criticals}/*.service.ts  APPOINTMENT/REPORT/CRITICAL_TRANSITIONS
 *   5. src/components/report/statusMeta.ts                        报告状态中英文展示映射
 *   6. src/services/mockBackend/businessLogic.ts                  MSW 报告 / 工作列表演示状态机
 *   7. src/pages/critical/types.ts                                危急值页面展示映射 STATUS_CONFIG
 *   8. src/utils/statusMaps.ts                                    检查状态展示映射 EXAM_STATUS_MAP
 *
 * 数据驱动: 遍历枚举与映射表做集合断言; 后端新增状态而前端未接线时测试直接失败。
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { ORDER_STATE_LABEL, orderMachine } from "../orderMachine";
import {
  EXAM_STATE_GROUPS,
  EXAM_STATE_LABEL,
  examMachine,
} from "../examMachine";
import {
  REPORT_STATE_GROUPS,
  REPORT_STATE_LABEL,
  reportMachine,
} from "../reportMachine";
import {
  CRITICAL_STATE_ALIAS,
  CRITICAL_STATE_LABEL,
  criticalValueMachine,
  normalizeCriticalState,
} from "../criticalValueMachine";
import {
  displayStatus,
  EN_STATE_TO_CN,
  LEGACY_STATUS_ALIAS,
  normalizeReportStatus,
  REPORT_EN_STATES,
  REPORT_STATUS_GROUPS,
  REPORT_STATUS_META,
  REPORT_STATUS_ORDER,
  toEnState,
} from "../../components/report/statusMeta";
import {
  normalizeWorklistStatus,
  REPORT_STATUS_LABELS,
  WORKLIST_STATUS_ALIASES,
} from "../../services/mockBackend/businessLogic";
import {
  CN_STATUS_TO_STORE,
  STATUS_CONFIG as CRITICAL_STATUS_CONFIG,
} from "../../pages/critical/types";
import { EXAM_STATUS_MAP } from "../../utils/statusMaps";
import { validateOrderStatus } from "../../utils/orderStateAdapter";

// ============================================================
// 工具: 读取后端权威来源 + 状态机结构断言
// ============================================================
const ROOT = process.cwd();

function readSource(relativePath: string): string {
  return readFileSync(resolve(ROOT, relativePath), "utf8");
}

/** 解析 Prisma `enum <Name> { ... }` */
function prismaEnum(name: string): string[] {
  const block = readSource("backend/prisma/schema.prisma").match(
    new RegExp(`enum\\s+${name}\\s*\\{([^}]*)\\}`),
  )?.[1];
  if (!block) throw new Error(`schema.prisma 缺少 enum ${name}`);
  return block
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(
      (line) =>
        line &&
        !line.startsWith("//") &&
        !line.startsWith("@@") &&
        !line.startsWith("@"),
    )
    .map((line) => line.split(/\s+/)[0]!);
}

/** 解析后端 `export const <NAME>: Record<...> = { FROM: ["TO", ...] }` 流转表 */
function backendTransitions(
  relativePath: string,
  constName: string,
): Record<string, string[]> {
  const block = readSource(relativePath).match(
    new RegExp(`export const ${constName}[^=]*=\\s*\\{([\\s\\S]*?)\\n\\};`),
  )?.[1];
  if (!block) throw new Error(`${relativePath} 缺少 ${constName}`);
  const map: Record<string, string[]> = {};
  for (const entry of block.matchAll(/([A-Z_]+):\s*\[([^\]]*)\]/g)) {
    map[entry[1]!] = [...entry[2]!.matchAll(/"([A-Z_]+)"/g)].map((m) => m[1]!);
  }
  return map;
}

/** 解析后端 WORKLIST_STATES 常量 (WorklistState 为字符串联合, 非 Prisma enum) */
function worklistStates(): string[] {
  const block = readSource(
    "backend/src/modules/worklist/worklist.service.ts",
  ).match(/export const WORKLIST_STATES = \[([\s\S]*?)\] as const/)?.[1];
  if (!block) throw new Error("worklist.service.ts 缺少 WORKLIST_STATES");
  return [...block.matchAll(/"([A-Z_]+)"/g)].map((m) => m[1]!);
}

/** SCREAMING_SNAKE → camelCase */
function toCamel(state: string): string {
  return state
    .toLowerCase()
    .replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());
}

interface StateNodeLike {
  type?: string;
}
interface MachineLike {
  states: Record<string, StateNodeLike>;
}

function statesOf(machine: unknown): string[] {
  return Object.keys((machine as MachineLike).states);
}

function finalsOf(machine: unknown): string[] {
  return Object.entries((machine as MachineLike).states)
    .filter(([, node]) => node.type === "final")
    .map(([name]) => name);
}

/** 集合断言 (去重 + 排序, 与数组顺序无关) */
function expectSetEqual(
  actual: Iterable<string>,
  expected: Iterable<string>,
  message?: string,
): void {
  expect([...new Set(actual)].sort(), message).toEqual(
    [...new Set(expected)].sort(),
  );
}

// ============================================================
// 四状态机契约表
// ============================================================
interface MachineContract {
  name: string;
  machine: unknown;
  label: Record<string, string>;
  groups?: Record<string, string[]>;
  /** 后端状态全集 (Prisma enum 或后端常量) */
  backendStates: string[];
  backendSource: string;
  /** 后端 SCREAMING_SNAKE → 机器态的默认归一 */
  baseNormalize: (state: string) => string;
  /** 默认归一不成立的语义重命名 (后端态 → 机器态) */
  renames: Record<string, string>;
  /** 机器独有 (后端无对应) 的前端扩展态 */
  frontendExtensions: string[];
  /** 机器独有终态 (后端无对应) */
  frontendFinalExtensions: string[];
  transitionSource: { file: string; constName: string };
}

const CONTRACTS: MachineContract[] = [
  {
    name: "order",
    machine: orderMachine,
    label: ORDER_STATE_LABEL,
    backendStates: prismaEnum("AppointmentState"),
    backendSource: "prisma.AppointmentState",
    baseNormalize: toCamel,
    renames: {},
    // submitted/approved/rejected = 前端申请单审批前缀 (Appointment 从 SCHEDULED 起)
    frontendExtensions: ["submitted", "approved", "rejected"],
    frontendFinalExtensions: ["rejected"],
    transitionSource: {
      file: "backend/src/appointments/appointments.service.ts",
      constName: "APPOINTMENT_TRANSITIONS",
    },
  },
  {
    name: "exam",
    machine: examMachine,
    label: EXAM_STATE_LABEL,
    groups: EXAM_STATE_GROUPS,
    backendStates: worklistStates(),
    backendSource: "worklist.WORKLIST_STATES",
    baseNormalize: toCamel,
    // 后端 IMAGE_READY 前端命名为 imageAvailable (见 examMachine 文件头注释)
    renames: { IMAGE_READY: "imageAvailable" },
    frontendExtensions: [],
    frontendFinalExtensions: [],
    transitionSource: {
      file: "backend/src/modules/worklist/worklist.service.ts",
      constName: "EXAM_TRANSITIONS",
    },
  },
  {
    name: "report",
    machine: reportMachine,
    label: REPORT_STATE_LABEL,
    groups: REPORT_STATE_GROUPS,
    backendStates: prismaEnum("ReportState"),
    backendSource: "prisma.ReportState",
    baseNormalize: toCamel,
    renames: {},
    frontendExtensions: [],
    frontendFinalExtensions: [],
    transitionSource: {
      file: "backend/src/reports/reports.service.ts",
      constName: "REPORT_TRANSITIONS",
    },
  },
  {
    name: "critical",
    machine: criticalValueMachine,
    label: CRITICAL_STATE_LABEL,
    backendStates: prismaEnum("CriticalState"),
    backendSource: "prisma.CriticalState",
    // 危急值机器态为 snake_case: VOICE_CALLED → voice_called
    baseNormalize: (state) => state.toLowerCase(),
    renames: {},
    frontendExtensions: [],
    frontendFinalExtensions: [],
    transitionSource: {
      file: "backend/src/criticals/criticals.service.ts",
      constName: "CRITICAL_TRANSITIONS",
    },
  },
];

for (const contract of CONTRACTS) {
  describe(`${contract.name}Machine 契约 (${contract.backendSource})`, () => {
    const machineStates = statesOf(contract.machine);
    const backendStates = contract.backendStates;
    const effective = (state: string): string =>
      contract.renames[state] ?? contract.baseNormalize(state);
    const mapped = backendStates.map(effective);

    it("标签表与状态节点一一对应且标签非空唯一", () => {
      expectSetEqual(
        Object.keys(contract.label),
        machineStates,
        "标签表必须覆盖全部状态节点",
      );
      for (const [state, label] of Object.entries(contract.label)) {
        expect(label.trim(), `${contract.name}.${state} 缺中文展示`).not.toBe(
          "",
        );
      }
      const labels = Object.values(contract.label);
      expect(new Set(labels).size, "两个状态不应展示同名").toBe(labels.length);
    });

    it("状态分组 (若有) 是状态集合的精确划分", () => {
      const groups = contract.groups;
      if (!groups) return;
      for (const [group, states] of Object.entries(groups)) {
        expect(states.length, `分组 ${group} 不应为空`).toBeGreaterThan(0);
      }
      const grouped = Object.values(groups).flat();
      expectSetEqual(grouped, machineStates, "分组必须覆盖全部状态");
      expect(grouped.length, "状态不得同时出现在多个分组").toBe(
        machineStates.length,
      );
    });

    it("后端状态全集映射到机器状态 (无非预期未映射)", () => {
      expect(backendStates.length).toBeGreaterThan(0);
      for (const state of mapped)
        expect(machineStates, `未映射: ${state}`).toContain(state);
      // 默认归一失败的项必须恰好被 renames 显式覆盖: 后端新增状态不会被静默吞掉
      expectSetEqual(
        backendStates.filter(
          (state) => !machineStates.includes(contract.baseNormalize(state)),
        ),
        Object.keys(contract.renames),
        "重命名表必须与默认归一的失败集合完全一致",
      );
      for (const [from, to] of Object.entries(contract.renames)) {
        expect(backendStates, `rename 源不存在: ${from}`).toContain(from);
        expect(machineStates, `rename 目标不存在: ${to}`).toContain(to);
      }
      // 机器状态 = 后端映射 ∪ 前端扩展, 且两者不重叠
      expectSetEqual(
        [...mapped, ...contract.frontendExtensions],
        machineStates,
      );
      expect(
        mapped.filter((state) => contract.frontendExtensions.includes(state)),
      ).toEqual([]);
      expect(new Set(mapped).size, "多个后端态不应折叠到同一机器态").toBe(
        backendStates.length,
      );
    });

    it("后端终态与机器终态一致 (含显式前端扩展终态)", () => {
      const transitions = backendTransitions(
        contract.transitionSource.file,
        contract.transitionSource.constName,
      );
      expectSetEqual(
        Object.keys(transitions),
        backendStates,
        "后端流转表必须覆盖全部后端状态",
      );
      for (const [from, targets] of Object.entries(transitions)) {
        for (const to of targets) {
          expect(backendStates, `${from} → ${to} 目标不在枚举内`).toContain(to);
        }
      }
      const backendTerminals = Object.entries(transitions)
        .filter(([, targets]) => targets.length === 0)
        .map(([state]) => state);
      const mappedTerminals = backendTerminals.map(effective);
      const finals = finalsOf(contract.machine);
      for (const state of mappedTerminals) {
        expect(finals, `后端终态未落到机器终态: ${state}`).toContain(state);
      }
      // 非终态不得映射到机器终态
      expect(
        mapped.filter(
          (state) => !mappedTerminals.includes(state) && finals.includes(state),
        ),
      ).toEqual([]);
      expectSetEqual(finals, [
        ...mappedTerminals,
        ...contract.frontendFinalExtensions,
      ]);
    });
  });
}

// ============================================================
// 报告展示映射层 (statusMeta.ts)
// ============================================================
describe("report 展示映射层 statusMeta", () => {
  const metaKeys = Object.keys(REPORT_STATUS_META);
  const reportMachineStates = statesOf(reportMachine);

  it("REPORT_STATUS_META 每项字段完整且 order 唯一", () => {
    for (const [key, meta] of Object.entries(REPORT_STATUS_META)) {
      expect(meta.label.trim(), key).not.toBe("");
      expect(meta.color.trim(), key).not.toBe("");
      expect(meta.bg.trim(), key).not.toBe("");
      expect(meta.border.trim(), key).not.toBe("");
      expect(meta.description.trim(), key).not.toBe("");
      expect(meta.icon, key).toBeTruthy();
    }
    const orders = Object.values(REPORT_STATUS_META).map((meta) => meta.order);
    expect(new Set(orders).size).toBe(orders.length);
  });

  it("REPORT_STATUS_ORDER 与分组覆盖全部展示状态, 不重不漏", () => {
    expectSetEqual(REPORT_STATUS_ORDER, metaKeys);
    expect(REPORT_STATUS_ORDER.length).toBe(metaKeys.length);
    const grouped = Object.values(REPORT_STATUS_GROUPS).flatMap(
      (group) => group.statuses,
    );
    expectSetEqual(grouped, metaKeys);
    expect(grouped.length).toBe(metaKeys.length);
  });

  it("机器状态全部可展示 (21 态 → 中文 + 英文枚举)", () => {
    for (const state of reportMachineStates) {
      const cn = normalizeReportStatus(state);
      const meta = REPORT_STATUS_META[cn as keyof typeof REPORT_STATUS_META];
      expect(meta, `${state} → ${cn} 缺展示元数据`).toBeDefined();
      expect(displayStatus(state)).toBe(meta.label);
      expect(REPORT_EN_STATES, `${state} 无法反查英文枚举`).toContain(
        toEnState(state),
      );
    }
  });

  it("Prisma ReportState 全部可归一且英文往返一致", () => {
    const backendStates = prismaEnum("ReportState");
    for (const state of backendStates) {
      expect(REPORT_EN_STATES).toContain(state);
      expect(toEnState(state)).toBe(state);
      const cn = normalizeReportStatus(state);
      expect(
        REPORT_STATUS_META[cn as keyof typeof REPORT_STATUS_META],
        state,
      ).toBeDefined();
    }
    // EN 映射比后端多出的仅 MSW/旧版草稿态 DRAFT
    expectSetEqual(
      REPORT_EN_STATES.filter((state) => !backendStates.includes(state)),
      ["DRAFT"],
    );
    expectSetEqual(Object.keys(EN_STATE_TO_CN), REPORT_EN_STATES);
    for (const cn of Object.values(EN_STATE_TO_CN)) {
      expect(
        REPORT_STATUS_META[cn as keyof typeof REPORT_STATUS_META],
        cn,
      ).toBeDefined();
    }
  });

  it("MSW 报告演示状态全部可归一", () => {
    for (const state of Object.keys(REPORT_STATUS_LABELS)) {
      const cn = normalizeReportStatus(state);
      expect(
        REPORT_STATUS_META[cn as keyof typeof REPORT_STATUS_META],
        state,
      ).toBeDefined();
      expect(REPORT_EN_STATES, state).toContain(toEnState(state));
    }
  });

  it("LEGACY_STATUS_ALIAS 目标全部是合法展示状态", () => {
    for (const [legacy, target] of Object.entries(LEGACY_STATUS_ALIAS)) {
      expect(
        REPORT_STATUS_META[target as keyof typeof REPORT_STATUS_META],
        legacy,
      ).toBeDefined();
    }
  });

  it("展示层独有中文态 (无后端枚举对应) 有明确清单", () => {
    const enLabels = new Set(Object.values(EN_STATE_TO_CN));
    const displayOnly = metaKeys.filter((key) => !enLabels.has(key));
    // 初审通过 = 初审→终审之间的 UI 里程碑; 已暂停/质控退回 = 检查域历史状态 (LEGACY_STATUS_ALIAS 兼容)
    expectSetEqual(displayOnly, ["初审通过", "已暂停", "质控退回"]);
  });
});

// ============================================================
// 危急值展示映射 (pages/critical/types.ts STATUS_CONFIG)
// ============================================================
describe("critical 展示映射 STATUS_CONFIG", () => {
  const machineStates = statesOf(criticalValueMachine);
  const displayKeys = Object.keys(CRITICAL_STATUS_CONFIG);
  const isChinese = (key: string): boolean => /[\u4e00-\u9fa5]/.test(key);
  const englishKeys = displayKeys.filter((key) => !isChinese(key));

  it("每个机器状态都有页面展示条目 (found 经别名 pending)", () => {
    for (const state of machineStates) {
      const covered =
        englishKeys.includes(state) ||
        Object.entries(CRITICAL_STATE_ALIAS).some(
          ([alias, target]) => target === state && englishKeys.includes(alias),
        );
      expect(covered, `${state} 缺页面展示条目`).toBe(true);
    }
  });

  it("页面英文展示键 = 机器状态 ∪ 别名 ∪ 纯展示派生态", () => {
    const extra = englishKeys.filter(
      (key) => !machineStates.includes(key) && !(key in CRITICAL_STATE_ALIAS),
    );
    // overdue = SLA 超时派生的徽标, 不是生命周期状态
    expectSetEqual(extra, ["overdue"]);
  });

  it("页面中文旧状态与 CN_STATUS_TO_STORE 完全一致", () => {
    expectSetEqual(
      displayKeys.filter(isChinese),
      Object.keys(CN_STATUS_TO_STORE),
    );
  });

  it("MSW / 后端 / 页面状态统一归一", () => {
    // 镜像 src/services/mockBackend/businessLogic.ts CriticalStatus (类型无运行时值)
    const mswStatuses = [
      "pending",
      "notified",
      "acknowledged",
      "processed",
      "closed",
    ];
    for (const state of mswStatuses) {
      expect(normalizeCriticalState(state), state).not.toBeNull();
    }
    for (const state of prismaEnum("CriticalState")) {
      expect(normalizeCriticalState(state), state).not.toBeNull();
    }
    for (const state of englishKeys) {
      const normalized = normalizeCriticalState(state);
      // overdue 为纯展示派生, 其余展示键必须可归一到机器状态
      if (state === "overdue") expect(normalized).toBeNull();
      else expect(normalized, state).not.toBeNull();
    }
  });
});

// ============================================================
// 检查 / 预约 演示状态
// ============================================================
describe("exam / order 演示状态", () => {
  it("EXAM_STATUS_MAP 镜像后端 WORKLIST_STATES 全集", () => {
    expectSetEqual(Object.keys(EXAM_STATUS_MAP), worklistStates());
  });

  it("MSW 工作列表别名全部落到后端 WorklistState", () => {
    const backendStates = worklistStates();
    for (const key of Object.keys(WORKLIST_STATUS_ALIASES)) {
      expect(backendStates, key).toContain(normalizeWorklistStatus(key));
    }
  });

  it("MSW 预约状态全部能被 order 状态机适配器识别", () => {
    // 镜像 src/services/mockBackend/handlers.ts appointment stateMap 的展示值
    const mswAppointmentStatuses = [
      "pending",
      "confirmed",
      "registered",
      "checked-in",
      "in-progress",
      "completed",
      "cancelled",
      "no-show",
    ];
    for (const status of mswAppointmentStatuses) {
      expect(validateOrderStatus(status), status).toBe(true);
    }
  });
});
