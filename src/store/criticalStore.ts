// @deprecated v3.0.4: Consumers should use useStore() hook pattern instead of .getState()
// TODO: Convert all getState() calls to useStore() for reactive subscriptions
import { create } from "zustand";
import { createActor, type Actor } from "xstate";
import { criticalApi } from "../services/api";
import type { CriticalValueDto } from "../services/api";
import type { NotificationMethod as ApiNotificationMethod } from "../services/api/criticalApi";
import {
  criticalValueMachine,
  type CriticalMachine,
  type NotificationMethod as MachineNotificationMethod,
} from "../machines/criticalValueMachine";

type NotificationMethod = MachineNotificationMethod;
type CriticalValueStatus =
  | "pending"
  | "notified"
  | "voice_called"
  | "acknowledged"
  | "receipted"
  | "resolving"
  | "resolved"
  | "closed_loop"
  | "escalated"
  | "cancelled";

const NOTIFICATION_METHOD_MAP: Record<string, MachineNotificationMethod> = {
  PHONE: "phone",
  SMS: "sms",
  SYSTEM: "system",
  EMAIL: "email",
  WECHAT: "wechat",
  DINGTALK: "dingtalk",
};

function toMachineMethod(method?: string): MachineNotificationMethod {
  if (!method) return "system";
  const lower = NOTIFICATION_METHOD_MAP[method];
  return lower ?? (method.toLowerCase() as MachineNotificationMethod);
}

interface CriticalState {
  values: CriticalValueDto[];
  loading: boolean;
  error: string | null;
  actors: Map<string, Actor<CriticalMachine>>;
  load: (params?: {
    take?: number;
    state?: string;
    severity?: string;
    dateFrom?: string;
    dateTo?: string;
  }) => Promise<void>;
  voiceCall: (id: string, phoneNumber: string) => Promise<void>;
  acknowledge: (id: string) => Promise<void>;
  clinicalReceipt: (
    id: string,
    data: {
      readBackText: string;
      signature?: string;
      comment?: string;
      receiveNote?: string;
    },
  ) => Promise<void>;
  resolve: (id: string) => Promise<void>;
  notify: (id: string, method?: ApiNotificationMethod) => Promise<void>;
  escalate: (id: string, to: string) => Promise<void>;
  startEscalationWatcher: () => void;
  stopEscalationWatcher: () => void;
  /** [G005 PERF1] 页面卸载时调用: 停止全部 actor + 清除升级定时器 + 清空数据 */
  dispose: () => void;
}

/** Map criticalMachine state value → store status string */
const MACHINE_STATE_TO_STORE: Record<string, CriticalValueStatus> = {
  found: "pending",
  notified: "notified",
  voice_called: "voice_called",
  acknowledged: "acknowledged",
  receipted: "receipted",
  resolving: "resolving",
  resolved: "resolved",
  closed_loop: "resolved",
  escalated: "escalated",
  cancelled: "cancelled",
};

/** Actor 存在模块级 Map 中(不入 Zustand state,避免序列化问题) */
const actorsMap = new Map<string, Actor<CriticalMachine>>();

/** 动作失败时抛出 (页面据此展示真实错误, 不再静默弹「成功」) */
function toActionError(message: string | undefined, fallback: string): Error {
  const text = message && message.trim() ? message.trim() : fallback;
  return new Error(text);
}

/** 从列表 DTO 重建一个最小的 machine input 上下文。 */
function buildActorFor(value: CriticalValueDto): Actor<CriticalMachine> {
  const actor = createActor(criticalValueMachine, {
    input: {
      criticalId: value.id,
      reportId: value.reportId ?? "",
      examId: value.examId ?? "",
      patientId: value.patientId ?? "",
      patientName: value.patientName,
      finding: value.finding,
      category: value.category ?? "",
      severity:
        (value.severity as "critical" | "urgent" | "high") ?? "critical",
      reportedBy: "",
      reportedAt: value.triggeredAt,
    },
  });
  actor.start();
  // 把 actor 推进到当前 store status,这样后续 send() 才会被状态机接受
  if (
    value.status === "notified" ||
    value.status === "voice_called" ||
    value.status === "acknowledged" ||
    value.status === "receipted" ||
    value.status === "resolved" ||
    value.status === "escalated"
  ) {
    actor.send({
      type: "NOTIFY",
      to: "",
      method: (value.notificationMethod as NotificationMethod) ?? "system",
      by: "",
    });
  }
  if (
    value.status === "voice_called" ||
    value.status === "acknowledged" ||
    value.status === "receipted" ||
    value.status === "resolved"
  ) {
    actor.send({
      type: "VOICE_CALL",
      by: value.voiceCalledBy ?? "",
      phoneNumber: "",
    });
  }
  if (
    value.status === "acknowledged" ||
    value.status === "receipted" ||
    value.status === "resolved"
  ) {
    actor.send({ type: "ACKNOWLEDGE", by: "" });
  }
  if (value.status === "receipted" || value.status === "resolved") {
    actor.send({ type: "RECEIPT", by: value.confirmedBy ?? "" });
  }
  if (value.status === "resolved") {
    actor.send({ type: "START_PROCESSING", doctorId: "" });
    actor.send({ type: "COMPLETE_PROCESSING", note: "" });
  }
  if (value.status === "escalated") {
    actor.send({
      type: "ESCALATE",
      to: (value as unknown as { escalatedTo?: string }).escalatedTo ?? "",
      reason: "replay",
    });
  }
  return actor;
}

let _escalationTimer: ReturnType<typeof setInterval> | null = null;
// [v3.0.6.17-4] SLA 阈值与后端一致: 发现→通知 5 分钟, 发现→接收 10 分钟。
const NOTIFY_SLA_MIN = 5;
const ACK_SLA_MIN = 10;
const SLA_TERMINAL = ["resolved", "closed_loop", "cancelled", "escalated"];

/**
 * [v3.0.6.17-4] 真实 SLA: 优先使用后端 notifyOverdue/ackOverdue,
 * 旧响应缺失时按 createdAt 本地计算, 仅用于展示, 绝不改状态。
 */
export function criticalSlaOf(v: CriticalValueDto): {
  elapsedMin: number;
  notifyOverdue: boolean;
  ackOverdue: boolean;
} {
  const created = Date.parse(v.createdAt ?? v.triggeredAt ?? "");
  const elapsedMin = Number.isNaN(created)
    ? (v.elapsedMin ?? 0)
    : Math.round(((Date.now() - created) / 60000) * 10) / 10;
  if (Number.isNaN(created)) {
    return {
      elapsedMin,
      notifyOverdue: Boolean(v.notifyOverdue),
      ackOverdue: Boolean(v.ackOverdue),
    };
  }
  const status = String(v.status ?? "").toLowerCase();
  const terminal = SLA_TERMINAL.includes(status);
  const notified =
    Boolean(v.notifiedAt || v.voiceCalledAt) ||
    [
      "notified",
      "voice_called",
      "acknowledged",
      "receipted",
      "resolving",
    ].includes(status);
  const received =
    Boolean(v.ackedAt || v.acknowledgedAt) ||
    ["acknowledged", "receipted", "resolving"].includes(status);
  return {
    elapsedMin: Math.max(elapsedMin, v.elapsedMin ?? 0),
    // 后端标记为准, 本地按 createdAt 持续刷新 (后端未返回时也能计时)
    notifyOverdue:
      Boolean(v.notifyOverdue) ||
      (!terminal &&
        !notified &&
        status === "pending" &&
        elapsedMin > NOTIFY_SLA_MIN),
    ackOverdue:
      Boolean(v.ackOverdue) ||
      (!terminal && !received && elapsedMin > ACK_SLA_MIN),
  };
}

export const useCriticalStore = create<CriticalState>((set, get) => ({
  values: [],
  loading: false,
  error: null,
  actors: actorsMap,

  load: async (params) => {
    set({ loading: true, error: null });
    try {
      const res = await criticalApi.list(params);
      // [W2-107] 兼容两种返回: 归一化后的 { items, total } 与旧数组 (测试/旧 mock)
      const payload = res.data as unknown;
      const items: CriticalValueDto[] = Array.isArray(payload)
        ? (payload as CriticalValueDto[])
        : payload &&
            typeof payload === "object" &&
            Array.isArray((payload as { items?: unknown }).items)
          ? (payload as { items: CriticalValueDto[] }).items
          : [];
      if (res.success) {
        const values = items.map((v) => ({ ...v, ...criticalSlaOf(v) }));
        // 清理不再出现的 actor
        const currentIds = new Set(values.map((v) => v.id));
        actorsMap.forEach((actor, id) => {
          if (!currentIds.has(id)) {
            actor.stop();
            actorsMap.delete(id);
          }
        });
        // 为新条目创建 actor
        values.forEach((v) => {
          if (!actorsMap.has(v.id)) {
            actorsMap.set(v.id, buildActorFor(v));
          }
        });
        set({ values, loading: false, error: null });
        get().startEscalationWatcher();
      } else {
        set({ loading: false, error: res.error?.message ?? "加载失败" });
      }
    } catch (err) {
      set({
        loading: false,
        error: err instanceof Error ? err.message : "网络错误",
      });
    }
  },

  startEscalationWatcher: () => {
    if (_escalationTimer) clearInterval(_escalationTimer);
    // [v3.0.6.17-4] 只刷新 SLA 展示标记; 升级由后端定时任务/用户操作走
    //   POST /criticals/escalate, 前端不得本地改状态。
    _escalationTimer = setInterval(() => {
      const { values } = get();
      if (values.length === 0) return;
      set((s) => ({
        values: s.values.map((v) => ({ ...v, ...criticalSlaOf(v) })),
      }));
    }, 30000);
  },

  stopEscalationWatcher: () => {
    if (_escalationTimer) {
      clearInterval(_escalationTimer);
      _escalationTimer = null;
    }
  },

  dispose: () => {
    get().stopEscalationWatcher();
    actorsMap.forEach((actor) => actor.stop());
    actorsMap.clear();
    set({ values: [], loading: false, error: null });
  },

  voiceCall: async (id, phoneNumber) => {
    set({ loading: true, error: null });
    try {
      // 操作人由后端从 JWT 推导, 前端不再伪造 current-user
      const res = await criticalApi.voiceCall(id, { phoneNumber });
      if (!res.success) {
        throw toActionError(res.error?.message, "电话通知失败");
      }
      const dto = res.data;
      const actor = get().actors.get(id);
      if (actor)
        actor.send({
          type: "VOICE_CALL",
          by: dto?.voiceCalledBy ?? "",
          phoneNumber,
        });
      set((s) => ({
        values: s.values.map((v) =>
          v.id === id
            ? {
                ...v,
                ...(dto ?? {}),
                status: "voice_called" as const,
              }
            : v,
        ),
        loading: false,
      }));
    } catch (err) {
      const msg = err instanceof Error ? err.message : "网络错误";
      set({ loading: false, error: msg });
      throw err instanceof Error ? err : new Error(msg);
    }
  },

  clinicalReceipt: async (id, data) => {
    set({ loading: true, error: null });
    try {
      const res = await criticalApi.clinicalReceipt(id, data);
      if (!res.success) {
        throw toActionError(res.error?.message, "回执失败");
      }
      const dto = res.data;
      const actor = get().actors.get(id);
      if (actor)
        actor.send({
          type: "RECEIPT",
          by: dto?.confirmedBy ?? "",
          signature: data.signature,
          comment: data.comment,
        });
      set((s) => ({
        values: s.values.map((v) =>
          v.id === id
            ? {
                ...v,
                ...(dto ?? {}),
                status: "receipted" as const,
              }
            : v,
        ),
        loading: false,
      }));
    } catch (err) {
      const msg = err instanceof Error ? err.message : "网络错误";
      set({ loading: false, error: msg });
      throw err instanceof Error ? err : new Error(msg);
    }
  },

  acknowledge: async (id) => {
    set({ loading: true, error: null });
    try {
      const res = await criticalApi.acknowledge(id);
      if (!res.success) {
        throw toActionError(res.error?.message, "确认失败");
      }
      const dto = res.data;
      const actor = get().actors.get(id);
      if (actor) actor.send({ type: "ACKNOWLEDGE", by: dto?.ackedBy ?? "" });
      set((s) => ({
        values: s.values.map((v) =>
          v.id === id
            ? {
                ...v,
                ...(dto ?? {}),
                status: "acknowledged" as const,
              }
            : v,
        ),
        loading: false,
      }));
    } catch (err) {
      const msg = err instanceof Error ? err.message : "网络错误";
      set({ loading: false, error: msg });
      throw err instanceof Error ? err : new Error(msg);
    }
  },

  resolve: async (id) => {
    set({ loading: true, error: null });
    try {
      const res = await criticalApi.resolve(id);
      if (!res.success) {
        throw toActionError(res.error?.message, "闭环失败");
      }
      const dto = res.data;
      const actor = get().actors.get(id);
      if (actor) {
        actor.send({
          type: "START_PROCESSING",
          doctorId: dto?.resolvedBy ?? "",
        });
        actor.send({ type: "COMPLETE_PROCESSING", note: "已闭环" });
      }
      set((s) => ({
        values: s.values.map((v) =>
          v.id === id
            ? {
                ...v,
                ...(dto ?? {}),
                status: "resolved" as const,
              }
            : v,
        ),
        loading: false,
      }));
    } catch (err) {
      const msg = err instanceof Error ? err.message : "网络错误";
      set({ loading: false, error: msg });
      throw err instanceof Error ? err : new Error(msg);
    }
  },

  notify: async (id, method) => {
    set({ loading: true, error: null });
    try {
      const finalMethod = toMachineMethod(method);
      const apiMethod = method ?? "SYSTEM";
      const target = get().values.find((v) => v.id === id);
      const categoryMap: Record<string, string> = {
        危及生命: "LIFE_THREATENING",
        critical: "LIFE_THREATENING",
        危急: "URGENT",
        urgent: "URGENT",
      };
      const res = await criticalApi.notify(id, apiMethod, {
        patientName: target?.patientName,
        patientId: target?.patientId,
        finding: target?.finding,
        category: target?.severity
          ? (categoryMap[String(target.severity)] ?? "IMPORTANT")
          : undefined,
      });
      if (!res.success) {
        throw toActionError(res.error?.message, "通知失败");
      }
      const actor = get().actors.get(id);
      if (actor)
        actor.send({ type: "NOTIFY", to: "", method: finalMethod, by: "" });
      set((s) => ({
        values: s.values.map((v) =>
          v.id === id
            ? {
                ...v,
                status: "notified" as const,
                notificationMethod: apiMethod as ApiNotificationMethod,
              }
            : v,
        ),
        loading: false,
      }));
    } catch (err) {
      const msg = err instanceof Error ? err.message : "网络错误";
      set({ loading: false, error: msg });
      throw err instanceof Error ? err : new Error(msg);
    }
  },

  escalate: async (id, to) => {
    set({ loading: true, error: null });
    try {
      const res = await criticalApi.escalate(id, to, "通知超时");
      if (!res.success) {
        throw toActionError(res.error?.message, "升级失败");
      }
      const actor = get().actors.get(id);
      if (actor) actor.send({ type: "ESCALATE", to, reason: "通知超时" });
      set((s) => ({
        values: s.values.map((v) =>
          v.id === id
            ? {
                ...v,
                status: "escalated" as const,
                escalatedTo: to,
              }
            : v,
        ),
        loading: false,
      }));
    } catch (err) {
      const msg = err instanceof Error ? err.message : "网络错误";
      set({ loading: false, error: msg });
      throw err instanceof Error ? err : new Error(msg);
    }
  },
}));

// 兼容旧引用:导出 MACHINE_STATE_TO_STORE 供页面使用
export { MACHINE_STATE_TO_STORE };
