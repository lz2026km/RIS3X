// [G005-P0] 危急值前缀统一:
//   API     = /api/v1/criticals     → backend criticals.controller.ts (@Controller('criticals'))
//   EXT_API = /api/v1/critical-ext  → backend criticalext.controller.ts (@Controller('critical-ext'))
// [v3.0.6.21-2] demo 数据确定性化: Math.random 改为 seededUnit
import { seededUnit } from "../../utils/deterministicSeed";
import { http, HttpResponse, delay } from "msw";
import { list, create, update, remove } from "./store";
import { parseQuery, applyQuery } from "./queryBuilder";
import { v4 as uuidv4 } from "uuid";

const API_BASE = (() => {
  try {
    return window.location.origin + "/api/v1";
  } catch {
    return "http://localhost/api/v1";
  }
})();

const API = `${API_BASE}/criticals`;
const EXT_API = `${API_BASE}/critical-ext`;

// 危急值/规则记录: store 内为动态对象, 只声明本文件读写到的字段, 其余走宽松索引
interface CriticalRecord {
  id: string;
  status?: string;
  state?: string;
  createdAt?: string;
  triggeredAt?: string;
  notifiedAt?: string;
  notifiedBy?: string;
  voiceCalledAt?: string;
  voiceCalledBy?: string;
  ackedAt?: string;
  ackedBy?: string;
  resolvedAt?: string;
  resolvedBy?: string;
  closedAt?: string;
  closedBy?: string;
  patientName?: string;
  patientGender?: string;
  gender?: string;
  patientAge?: number;
  age?: number;
  examItem?: string;
  examItemName?: string;
  accessionNumber?: string;
  modality?: string;
  bodyPart?: string;
  description?: string;
  finding?: string;
  findingDetails?: string;
  criticalFinding?: string;
  severity?: string;
  phone?: string;
  readBackText?: string;
  readBackBy?: string;
  readBackAt?: string;
  receivedBy?: string;
  receivingTime?: string;
  receivingDoctorName?: string;
  confirmedAt?: string;
  confirmedBy?: string;
  confirmedComment?: string;
  processingMeasure?: string;
  acknowledgedTime?: string;
  acknowledgedBy?: string;
  reportedTime?: string;
  reportedByName?: string;
  reportId?: string;
  examId?: string;
  criticalId?: string;
  notifiedTo?: string;
  referringDept?: string;
  newRecipients?: Array<{ name?: string }>;
  [key: string]: unknown;
}

const delayMs = (min = 50, max = 150) =>
  Math.floor(
    seededUnit("a2:src/services/mockBackend/criticalExtHandlers.ts:1") *
      (max - min) +
      min,
  );

const countByStatus = (items: CriticalRecord[], statuses: string[]) =>
  items.filter((i) => statuses.includes(i.status as string)).length;

// [v3.0.6.17-4] 与后端 CRITICAL_TRANSITIONS 对齐的合法流转表 (PATCH /criticals/:id 门禁)
const CRITICAL_TRANSITIONS: Record<string, string[]> = {
  FOUND: ["NOTIFIED", "VOICE_CALLED", "ESCALATED", "CANCELLED"],
  NOTIFIED: ["VOICE_CALLED", "ACKNOWLEDGED", "ESCALATED", "CANCELLED"],
  VOICE_CALLED: ["ACKNOWLEDGED", "ESCALATED", "CANCELLED"],
  ACKNOWLEDGED: ["RECEIPTED", "ESCALATED"],
  RECEIPTED: ["RESOLVING", "ESCALATED"],
  RESOLVING: ["RESOLVED", "ESCALATED"],
  RESOLVED: ["CLOSED_LOOP", "CANCELLED"],
  CLOSED_LOOP: [],
  ESCALATED: ["ACKNOWLEDGED", "CANCELLED"],
  CANCELLED: [],
};

// 模拟后端 JWT 身份: 前端不再传操作人
function mockCurrentUser(): string {
  try {
    const raw = window.localStorage.getItem("ris_current_user");
    if (raw) {
      const parsed = JSON.parse(raw) as { name?: string; username?: string };
      const name = parsed?.name ?? parsed?.username;
      if (name) return name;
    }
  } catch {
    // localStorage 不可用时使用演示身份
  }
  return "演示用户";
}

const NOTIFY_SLA_MIN = 5;
const ACK_SLA_MIN = 10;

/** 与后端 slaOf 对齐: 5 分钟通知 / 10 分钟接收 */
function slaOf(record: CriticalRecord) {
  const createdAt = record?.createdAt ? new Date(record.createdAt) : undefined;
  if (!createdAt || Number.isNaN(createdAt.getTime())) {
    return { elapsedMin: 0, notifyOverdue: false, ackOverdue: false };
  }
  const elapsedMin =
    Math.round(((Date.now() - createdAt.getTime()) / 60000) * 10) / 10;
  const state = String(record.state ?? "FOUND").toUpperCase();
  const notifiedAt = record.notifiedAt ?? record.voiceCalledAt;
  const received =
    Boolean(record.ackedAt) ||
    [
      "ACKNOWLEDGED",
      "RECEIPTED",
      "RESOLVING",
      "RESOLVED",
      "CLOSED_LOOP",
    ].includes(state);
  const terminalOrEscalated = ["CANCELLED", "ESCALATED"].includes(state);
  return {
    elapsedMin,
    notifyOverdue:
      !notifiedAt &&
      !terminalOrEscalated &&
      state === "FOUND" &&
      elapsedMin > NOTIFY_SLA_MIN,
    ackOverdue: !received && !terminalOrEscalated && elapsedMin > ACK_SLA_MIN,
  };
}

function withListFields(record: CriticalRecord) {
  const createdAt =
    record.createdAt ?? record.triggeredAt ?? new Date().toISOString();
  const state = String(record.state ?? "FOUND").toUpperCase();
  return {
    ...record,
    createdAt,
    triggeredAt: record.triggeredAt ?? createdAt,
    state,
    status: record.status ?? CRITICAL_STATE_TO_STATUS[state] ?? "pending",
    patientName: record.patientName ?? "--",
    patientGender: record.patientGender ?? record.gender ?? undefined,
    patientAge: record.patientAge ?? record.age ?? undefined,
    examItem: record.examItem ?? record.examItemName ?? undefined,
    accessionNumber: record.accessionNumber ?? undefined,
    modality: record.modality ?? undefined,
    bodyPart: record.bodyPart ?? undefined,
    ...slaOf({ ...record, createdAt, state }),
  };
}

const CRITICAL_STATE_TO_STATUS: Record<string, string> = {
  FOUND: "pending",
  NOTIFIED: "notified",
  VOICE_CALLED: "voice_called",
  ACKNOWLEDGED: "acknowledged",
  RECEIPTED: "receipted",
  RESOLVING: "resolving",
  RESOLVED: "resolved",
  CLOSED_LOOP: "closed_loop",
  ESCALATED: "escalated",
  CANCELLED: "cancelled",
};

const CRITICAL_STATUS_TO_STATE: Record<string, string> = Object.fromEntries(
  Object.entries(CRITICAL_STATE_TO_STATUS).map(([state, status]) => [
    status,
    state,
  ]),
);

/** 归一化危急值记录的后端大写状态 */
function criticalStateOf(record: CriticalRecord): string {
  const raw = String(record?.state ?? "").toUpperCase();
  if (CRITICAL_TRANSITIONS[raw]) return raw;
  const byStatus =
    CRITICAL_STATUS_TO_STATE[String(record?.status ?? "").toLowerCase()];
  return byStatus ?? "FOUND";
}

const VALUE5STEP_FALLBACK = [
  {
    id: "CV5-001",
    patientName: "张明远",
    finding: "颅内出血",
    severity: "危急",
    currentStep: 1,
    steps: {
      discovered: { done: true, time: "2026-08-03 07:45", user: "自动检测" },
      voiceCall: { done: false },
      acknowledged: { done: false },
      receipted: { done: false },
      closed: { done: false },
    },
  },
  {
    id: "CV5-002",
    patientName: "李静",
    finding: "主动脉夹层",
    severity: "危及生命",
    currentStep: 2,
    steps: {
      discovered: { done: true, time: "2026-08-03 08:02", user: "自动检测" },
      voiceCall: {
        done: true,
        time: "2026-08-03 08:08",
        user: "值班医生",
        phone: "13800000001",
      },
      acknowledged: { done: false },
      receipted: { done: false },
      closed: { done: false },
    },
  },
  {
    id: "CV5-003",
    patientName: "王强",
    finding: "急性心肌梗死",
    severity: "危及生命",
    currentStep: 3,
    steps: {
      discovered: { done: true, time: "2026-08-03 07:20", user: "自动检测" },
      voiceCall: {
        done: true,
        time: "2026-08-03 07:25",
        user: "值班医生",
        phone: "13800000002",
      },
      acknowledged: {
        done: true,
        time: "2026-08-03 07:30",
        user: "心内科陈医生",
      },
      receipted: { done: false },
      closed: { done: false },
    },
  },
  {
    id: "CV5-004",
    patientName: "赵敏",
    finding: "蛛网膜下腔出血",
    severity: "危急",
    currentStep: 5,
    steps: {
      discovered: { done: true, time: "2026-08-02 21:10", user: "自动检测" },
      voiceCall: {
        done: true,
        time: "2026-08-02 21:16",
        user: "值班医生",
        phone: "13800000003",
      },
      acknowledged: {
        done: true,
        time: "2026-08-02 21:22",
        user: "神经外科刘医生",
      },
      receipted: {
        done: true,
        time: "2026-08-02 21:35",
        user: "神经外科刘医生",
        comment: "已收治，急诊手术",
      },
      closed: { done: true, time: "2026-08-03 06:00", user: "系统" },
    },
  },
];

const FOLLOW_UP_FALLBACK = [
  {
    id: "FU-001",
    time: "2026-08-02 10:30",
    type: "电话回访",
    result: "已回复",
    operator: "王护士",
    content: "患者自述症状缓解，嘱按计划复查。",
    relatedCVId: "CV5-004",
  },
  {
    id: "FU-002",
    time: "2026-08-02 15:10",
    type: "短信确认",
    result: "转接成功",
    operator: "李护士",
    content: "短信随访确认，患者状态稳定。",
    relatedCVId: "CV5-003",
  },
  {
    id: "FU-003",
    time: "2026-08-03 09:05",
    type: "现场走访",
    result: "已回复",
    operator: "张医生",
    content: "术后复查恢复良好，建议 1 月后复查影像。",
    relatedCVId: "CV5-001",
  },
];

// [W5] 通知通道开关配置 (后端 criticalext.controller GET/PUT /channels → critical_channel_<CHANNEL>)
const CHANNEL_DEFAULTS = [
  { channel: "SYSTEM", label: "站内通知", enabled: true },
  { channel: "SMS", label: "短信", enabled: true },
  { channel: "PHONE", label: "电话", enabled: true },
  { channel: "WECHAT", label: "微信", enabled: true },
  { channel: "EMAIL", label: "邮件", enabled: true },
];
const channelSettings: Record<string, boolean> = {};
const channelList = () =>
  CHANNEL_DEFAULTS.map((c) => ({
    ...c,
    enabled: channelSettings[c.channel] ?? c.enabled,
  }));

export const criticalExtHandlers = [
  // ==================== /critical-ext (criticalext.controller.ts) ====================
  http.get(`${EXT_API}/rules`, async ({ request }) => {
    await delay(delayMs());
    const url = new URL(request.url);
    const opts = parseQuery(url);
    // [W2-A] 规则库 CRUD 列表: 默认全量返回, 避免新建规则被 applyQuery 20 条分页截断
    opts.pageSize = 200;
    let items: CriticalRecord[] = [];
    try {
      items = list<CriticalRecord>("criticalRules");
    } catch {}
    if (!items.length)
      items = [
        {
          id: "CR001",
          name: "危急值规则1",
          condition: "WBC>30",
          severity: "URGENT",
        },
      ];
    const result = applyQuery(items, opts);
    return HttpResponse.json({
      success: true,
      data: result.data,
      meta: { total: result.total },
    });
  }),
  http.post(`${EXT_API}/rules`, async ({ request }) => {
    await delay(delayMs());
    const body = (await request.json()) as Partial<CriticalRecord>;
    const newItem = {
      id: body.id || uuidv4(),
      ...body,
      createdAt: new Date().toISOString(),
    };
    try {
      create("criticalRules", newItem);
    } catch {}
    return HttpResponse.json({ success: true, data: newItem }, { status: 201 });
  }),
  http.put(`${EXT_API}/rules/:id`, async ({ params, request }) => {
    await delay(delayMs());
    const body = (await request.json()) as Partial<CriticalRecord>;
    try {
      update("criticalRules", params.id as string, {
        id: params.id as string,
        ...body,
      });
    } catch {}
    return HttpResponse.json({
      success: true,
      data: { id: params.id, ...body },
    });
  }),
  http.delete(`${EXT_API}/rules/:id`, async ({ params }) => {
    await delay(delayMs());
    try {
      remove("criticalRules", params.id as string);
    } catch {}
    return HttpResponse.json({ success: true, data: {} });
  }),
  // 统计: 后端 criticals.controller 与 criticalext.controller 均有 GET stats
  http.get(`${EXT_API}/stats`, async () => {
    await delay(delayMs());
    let items: CriticalRecord[] = [];
    try {
      items = list<CriticalRecord>("criticalEvents");
    } catch {}
    const countByStatus = (st: string) =>
      items.filter((i) => i.status === st).length;
    const today = new Date().toISOString().slice(0, 10);
    return HttpResponse.json({
      success: true,
      data: {
        pending: countByStatus("pending"),
        notified: countByStatus("notified"),
        acknowledged: countByStatus("acknowledged"),
        receipted: countByStatus("receipted"),
        resolved: countByStatus("resolved") + countByStatus("closed_loop"),
        escalated: countByStatus("escalated"),
        total: items.length,
        todayCount: items.filter((i) =>
          String(i.reportedTime ?? i.triggeredAt ?? "").startsWith(today),
        ).length,
      },
    });
  }),
  http.get(`${API}/stats`, async () => {
    await delay(delayMs());
    let items: CriticalRecord[] = [];
    try {
      items = list<CriticalRecord>("criticalEvents");
    } catch {}
    const countByStatus = (st: string) =>
      items.filter((i) => i.status === st).length;
    const today = new Date().toISOString().slice(0, 10);
    return HttpResponse.json({
      success: true,
      data: {
        pending: countByStatus("pending"),
        notified: countByStatus("notified"),
        acknowledged: countByStatus("acknowledged"),
        receipted: countByStatus("receipted"),
        resolved: countByStatus("resolved") + countByStatus("closed_loop"),
        escalated: countByStatus("escalated"),
        total: items.length,
        todayCount: items.filter((i) =>
          String(i.reportedTime ?? i.triggeredAt ?? "").startsWith(today),
        ).length,
      },
    });
  }),
  http.get(`${EXT_API}/stats/summary`, async () => {
    await delay(delayMs());
    let items: CriticalRecord[] = [];
    try {
      items = list<CriticalRecord>("criticalEvents");
    } catch {}
    const today = new Date().toISOString().slice(0, 10);
    const now = new Date();
    const startOfWeek = new Date(now);
    startOfWeek.setDate(now.getDate() - now.getDay());
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const ts = (v: unknown) => new Date(String(v ?? "")).getTime();
    const todayCount = items.filter((i) =>
      String(i.reportedTime ?? i.triggeredAt ?? "").startsWith(today),
    ).length;
    const weeklyCount = items.filter(
      (i) => ts(i.reportedTime ?? i.triggeredAt ?? "") >= startOfWeek.getTime(),
    ).length;
    const monthlyCount = items.filter(
      (i) =>
        ts(i.reportedTime ?? i.triggeredAt ?? "") >= startOfMonth.getTime(),
    ).length;
    return HttpResponse.json({
      success: true,
      data: {
        todayCount: items.length ? todayCount : 3,
        weeklyCount: items.length ? weeklyCount : 18,
        monthlyCount: items.length ? monthlyCount : 62,
        avgResponseTime: items.length ? 11 : 12,
      },
    });
  }),
  http.get(`${EXT_API}/stats/timeline`, async () => {
    await delay(delayMs());
    let items: CriticalRecord[] = [];
    try {
      items = list<CriticalRecord>("criticalEvents");
    } catch {}
    if (!items.length) {
      const FALLBACK_TIMELINE = [
        { date: "07-31", count: 14, resolved: 12, escalated: 1 },
        { date: "08-01", count: 17, resolved: 15, escalated: 2 },
        { date: "08-02", count: 15, resolved: 14, escalated: 1 },
        { date: "08-03", count: 19, resolved: 17, escalated: 2 },
        { date: "08-04", count: 13, resolved: 12, escalated: 0 },
        { date: "08-05", count: 16, resolved: 15, escalated: 1 },
        { date: "08-06", count: 18, resolved: 16, escalated: 1 },
      ];
      return HttpResponse.json({ success: true, data: FALLBACK_TIMELINE });
    }
    const byDate = new Map<
      string,
      { count: number; resolved: number; escalated: number }
    >();
    for (const i of items) {
      const d =
        String(i.reportedTime ?? i.triggeredAt ?? "").slice(5, 10) || "—";
      const cur = byDate.get(d) ?? { count: 0, resolved: 0, escalated: 0 };
      cur.count += 1;
      if (["resolved", "closed_loop", "receipted"].includes(i.status as string))
        cur.resolved += 1;
      if (i.status === "escalated") cur.escalated += 1;
      byDate.set(d, cur);
    }
    const timeline = Array.from(byDate.entries())
      .map(([date, v]) => ({ date, ...v }))
      .slice(-14);
    return HttpResponse.json({ success: true, data: timeline });
  }),
  http.get(`${EXT_API}/center`, async ({ request }) => {
    await delay(delayMs());
    const url = new URL(request.url);
    const opts = parseQuery(url);
    // [W2-A] 中心列表默认全量返回 + 按触发时间倒序 (对齐后端 orderBy createdAt desc),
    //        避免新检测事件被 applyQuery 分页截断或沉底
    opts.pageSize = 1000;
    let items: CriticalRecord[] = [];
    try {
      items = list<CriticalRecord>("criticalEvents");
    } catch {}
    if (!items.length)
      items = [
        {
          id: "CC001",
          patientName: "赵六",
          finding: "颅内出血",
          status: "ACKNOWLEDGED",
        },
      ];
    items = [...items].sort((a, b) =>
      String(b.triggeredAt ?? b.createdAt ?? "").localeCompare(
        String(a.triggeredAt ?? a.createdAt ?? ""),
      ),
    );
    const result = applyQuery(items, opts);
    return HttpResponse.json({
      success: true,
      data: result.data,
      meta: { total: result.total },
    });
  }),
  http.get(`${EXT_API}/center/:id`, async ({ params }) => {
    await delay(delayMs());
    let items: CriticalRecord[] = [];
    try {
      items = list<CriticalRecord>("criticalEvents");
    } catch {}
    const found = items.find((i) => i.id === params.id);
    return HttpResponse.json({
      success: true,
      data: found ?? {
        id: params.id,
        patientName: "未知",
        finding: "未知",
        status: "PENDING",
      },
    });
  }),
  // [W2-A] auto-detect: 对齐后端 autoDetectCritical (创建 criticalValue 事件, PENDING)
  http.post(`${EXT_API}/auto-detect`, async ({ request }) => {
    await delay(delayMs());
    const body = (await request.json()) as Partial<CriticalRecord>;
    const newItem = {
      id: body.id || uuidv4(),
      examId: body.examId,
      reportContent: body.reportContent,
      patientName: "待确认",
      finding: body.reportContent,
      severity: "HIGH",
      state: "PENDING",
      status: "pending",
      triggeredAt: new Date().toISOString(),
    };
    try {
      create("criticalEvents", newItem);
    } catch {}
    return HttpResponse.json({ success: true, data: newItem }, { status: 201 });
  }),
  // [W2-A] close-loop: 对齐后端 closeCriticalLoop (更新 criticalValue 为 CLOSED_LOOP 终态)
  http.post(`${EXT_API}/close-loop`, async ({ request }) => {
    await delay(delayMs());
    const body = (await request.json()) as Partial<CriticalRecord>;
    const now = new Date().toISOString();
    let updated: CriticalRecord = {
      id: body.criticalId || uuidv4(),
      resolution: body.resolution,
      resolvedBy: body.resolvedBy,
      closedAt: now,
    };
    try {
      const items = list<CriticalRecord>("criticalEvents");
      const existing = items.find((i) => i.id === body.criticalId);
      if (existing) {
        updated = {
          ...existing,
          state: "CLOSED_LOOP",
          status: "closed_loop",
          resolution: body.resolution,
          resolvedBy: body.resolvedBy,
          closedAt: now,
        };
        update("criticalEvents", existing.id, updated);
      } else {
        updated = { ...updated, state: "CLOSED_LOOP", status: "closed_loop" };
        create("criticalEvents", updated);
      }
    } catch {
      updated = { ...updated, state: "CLOSED_LOOP", status: "closed_loop" };
    }
    return HttpResponse.json({ success: true, data: updated }, { status: 201 });
  }),
  http.get(`${EXT_API}/receiver`, async () => {
    await delay(delayMs());
    let items: CriticalRecord[] = [];
    try {
      items = list<CriticalRecord>("criticalEvents");
    } catch {}
    if (!items.length)
      items = [
        {
          id: "CV5-004",
          patientName: "赵敏",
          finding: "蛛网膜下腔出血",
          state: "ACKNOWLEDGED",
          status: "acknowledged",
          createdAt: new Date().toISOString(),
        },
      ];
    // [v3.0.6.17-4] 接收门户: 已通知未接收 (NOTIFIED/VOICE_CALLED/ACKNOWLEDGED), 对齐后端
    const receiverItems = items
      .map(withListFields)
      .filter((i) =>
        ["NOTIFIED", "VOICE_CALLED", "ACKNOWLEDGED"].includes(
          String(i.state).toUpperCase(),
        ),
      )
      .map((i) => ({
        ...i,
        criticalId: i.id,
        finding: i.description ?? i.finding,
        receiverName: i.receivedBy ?? i.ackedBy ?? i.notifiedTo ?? undefined,
        receiverDept: i.referringDept ?? undefined,
        receiverPhone: undefined,
      }));
    return HttpResponse.json({
      success: true,
      data: { items: receiverItems, total: receiverItems.length },
    });
  }),
  // [G005-P0] 随访记录 (前端 /critical-ext/follow-up-records)
  http.get(`${EXT_API}/follow-up-records`, async () => {
    await delay(delayMs());
    return HttpResponse.json({ success: true, data: FOLLOW_UP_FALLBACK });
  }),

  // [W5] 通知通道开关: GET / PUT (落库 critical_channel_<CHANNEL>)
  http.get(`${EXT_API}/channels`, async () => {
    await delay(delayMs());
    return HttpResponse.json({ success: true, data: channelList() });
  }),
  http.put(`${EXT_API}/channels`, async ({ request }) => {
    await delay(delayMs());
    const body = (await request.json().catch(() => null)) as
      | Array<{ channel?: unknown; enabled?: unknown }>
      | { channels?: Array<{ channel?: unknown; enabled?: unknown }> }
      | null;
    const items = Array.isArray(body) ? body : body?.channels;
    if (!Array.isArray(items)) {
      return HttpResponse.json(
        {
          success: false,
          error: { code: "VALIDATION_ERROR", message: "channels 数组不能为空" },
        },
        { status: 400 },
      );
    }
    for (const item of items) {
      if (
        item &&
        typeof item.channel === "string" &&
        typeof item.enabled === "boolean"
      ) {
        channelSettings[item.channel] = item.enabled;
      }
    }
    return HttpResponse.json({ success: true, data: channelList() });
  }),

  // ==================== /criticals (criticals.controller.ts) ====================
  // voice-call bridge (操作人取模拟 JWT, 状态走合法流转)
  http.post(`${API}/:criticalId/voice-call`, async ({ params }) => {
    await delay(delayMs());
    const id = String(params.criticalId);
    const now = new Date().toISOString();
    const operator = mockCurrentUser();
    let updated: CriticalRecord = {
      id,
      voiceCalledBy: operator,
      voiceCalledAt: now,
    };
    try {
      const existing = list<CriticalRecord>("criticalEvents").find(
        (i) => i.id === id,
      );
      if (!existing) {
        return HttpResponse.json(
          {
            success: false,
            error: {
              code: "NOT_FOUND",
              message: `CriticalValue ${id} not found`,
            },
          },
          { status: 404 },
        );
      }
      const from = criticalStateOf(existing);
      if (
        from !== "VOICE_CALLED" &&
        !(CRITICAL_TRANSITIONS[from] ?? []).includes("VOICE_CALLED")
      ) {
        return HttpResponse.json(
          {
            success: false,
            error: {
              code: "INVALID_TRANSITION",
              message: `INVALID_TRANSITION: CriticalValue ${id} ${from} → VOICE_CALLED 不允许`,
            },
          },
          { status: 400 },
        );
      }
      updated = {
        ...existing,
        state: "VOICE_CALLED",
        status: "voice_called",
        voiceCalledBy: operator,
        voiceCalledAt: now,
        notifiedAt: existing.notifiedAt ?? now,
        notifiedBy: existing.notifiedBy ?? operator,
      };
      update("criticalEvents", id, updated);
    } catch {
      /* 集合未就绪忽略 */
    }
    return HttpResponse.json({ success: true, data: updated, meta: {} });
  }),

  // clinical receipt (必须复述原文 readBackText)
  http.post(
    `${API}/:criticalId/clinical-receipt`,
    async ({ params, request }) => {
      await delay(delayMs());
      const body = (await request.json()) as Partial<CriticalRecord>;
      const id = String(params.criticalId);
      const readBackText = String(body.readBackText ?? "").trim();
      if (readBackText.length < 4) {
        return HttpResponse.json(
          {
            success: false,
            error: {
              code: "CRITICAL_READBACK_REQUIRED",
              message:
                "CRITICAL_READBACK_REQUIRED: 接收人复述确认 (readBackText) 必填",
            },
          },
          { status: 400 },
        );
      }
      const now = new Date().toISOString();
      const operator = mockCurrentUser();
      let updated: CriticalRecord = {
        id,
        readBackText,
        readBackBy: operator,
        readBackAt: now,
      };
      try {
        const existing = list<CriticalRecord>("criticalEvents").find(
          (i) => i.id === id,
        );
        if (!existing) {
          return HttpResponse.json(
            {
              success: false,
              error: {
                code: "NOT_FOUND",
                message: `CriticalValue ${id} not found`,
              },
            },
            { status: 404 },
          );
        }
        const from = criticalStateOf(existing);
        if (
          from !== "RECEIPTED" &&
          !(CRITICAL_TRANSITIONS[from] ?? []).includes("RECEIPTED")
        ) {
          return HttpResponse.json(
            {
              success: false,
              error: {
                code: "INVALID_TRANSITION",
                message: `INVALID_TRANSITION: CriticalValue ${id} ${from} → RECEIPTED 不允许`,
              },
            },
            { status: 400 },
          );
        }
        updated = {
          ...existing,
          state: "RECEIPTED",
          status: "receipted",
          confirmedBy: operator,
          confirmedAt: now,
          confirmedSignature: body.signature,
          confirmedComment: body.comment as string | undefined,
          readBackText,
          readBackBy: operator,
          readBackAt: now,
          receivedBy: operator,
          receiveNote: body.receiveNote ?? body.comment ?? null,
        };
        update("criticalEvents", id, updated);
      } catch {
        /* 集合未就绪忽略 */
      }
      return HttpResponse.json({ success: true, data: updated, meta: {} });
    },
  ),

  // ---- 5 步工作流记录 (对齐后端 /criticals/value5step/list, 从 criticalEvents 聚合) ----
  http.get(`${API}/value5step/list`, async () => {
    await delay(delayMs());
    let items: CriticalRecord[] = [];
    try {
      items = list<CriticalRecord>("criticalEvents");
    } catch {}
    if (!items.length) {
      return HttpResponse.json({
        success: true,
        data: { items: VALUE5STEP_FALLBACK, total: VALUE5STEP_FALLBACK.length },
      });
    }
    const STEP_ORDER: Record<string, number> = {
      pending: 0,
      notified: 1,
      voice_called: 2,
      overdue: 1,
      acknowledged: 3,
      receipted: 4,
      resolving: 4,
      resolved: 5,
      closed_loop: 5,
      cancelled: 5,
      escalated: 2,
    };
    const data = items.slice(0, 50).map((cv) => {
      const currentStep = STEP_ORDER[String(cv.status)] ?? 0;
      const cancelled =
        String(cv.state ?? "").toUpperCase() === "CANCELLED" ||
        cv.status === "cancelled";
      return {
        id: cv.id,
        patientName: cv.patientName ?? "--",
        finding:
          cv.description ??
          cv.criticalFinding ??
          cv.finding ??
          cv.findingDetails ??
          "危急值",
        severity: cv.severity ?? "HIGH",
        currentStep,
        cancelled,
        statusLabel: cancelled ? "已作废" : undefined,
        steps: {
          discovered: {
            done: true,
            time: cv.createdAt ?? cv.reportedTime ?? cv.triggeredAt,
            user: cv.reportedByName ?? "放射科",
          },
          voiceCall: {
            done: currentStep >= 2,
            time: cv.voiceCalledAt ?? cv.notifiedAt ?? cv.receivingTime,
            user: cv.voiceCalledBy ?? cv.notifiedBy ?? cv.receivingDoctorName,
            phone: cv.phone,
          },
          acknowledged: {
            done: currentStep >= 3,
            time: cv.ackedAt ?? cv.acknowledgedTime,
            user: cv.ackedBy ?? cv.acknowledgedBy,
          },
          receipted: {
            done: currentStep >= 4,
            time: cv.confirmedAt ?? cv.receivingTime,
            user: cv.confirmedBy ?? cv.receivingDoctorName,
            comment: cv.confirmedComment ?? cv.processingMeasure,
            readBackText: cv.readBackText,
            readBackBy: cv.readBackBy,
          },
          closed: {
            done: !cancelled && currentStep >= 5,
            time: cv.closedAt ?? cv.resolvedAt,
            user: cv.closedBy ?? cv.resolvedBy,
          },
        },
      };
    });
    return HttpResponse.json({
      success: true,
      data: { items: data, total: data.length },
    });
  }),

  // ---- 基础 CRUD（对齐后端 criticals.controller.ts @Controller('criticals')）----
  http.get(`${API}`, async ({ request }) => {
    await delay(delayMs());
    const url = new URL(request.url);
    const opts = parseQuery(url);
    let items: CriticalRecord[] = [];
    try {
      items = list<CriticalRecord>("criticalEvents");
    } catch {}
    if (!items.length) {
      // [v3.0.6.11-107] 补后端 CriticalState 大写 state (前端 normalizeCritical 以后端 state 为准)
      items = [
        {
          id: "CV001",
          patientName: "张明远",
          finding: "颅内出血",
          severity: "critical",
          state: "FOUND",
          status: "pending",
          modality: "CT",
          deviceName: "CT-01",
          triggeredAt: new Date().toISOString(),
        },
        {
          id: "CV002",
          patientName: "李静",
          finding: "主动脉夹层",
          severity: "urgent",
          state: "NOTIFIED",
          status: "notified",
          modality: "CT",
          deviceName: "CT-02",
          triggeredAt: new Date().toISOString(),
          notifiedAt: new Date().toISOString(),
        },
        {
          id: "CV003",
          patientName: "王强",
          finding: "急性心肌梗死",
          severity: "high",
          state: "ACKNOWLEDGED",
          status: "acknowledged",
          modality: "MR",
          deviceName: "MR-01",
          triggeredAt: new Date().toISOString(),
          notifiedAt: new Date().toISOString(),
        },
      ];
    }
    const result = applyQuery(items, opts);
    return HttpResponse.json({
      success: true,
      data: result.data.map(withListFields),
      meta: { total: result.total },
    });
  }),
  http.get(`${API}/stats/missed`, async () => {
    await delay(delayMs());
    let items: CriticalRecord[] = [];
    try {
      items = list<CriticalRecord>("criticalEvents");
    } catch {}
    const total = items.length;
    const missed = countByStatus(items, ["pending", "notified"]);
    const missedRate =
      total > 0 ? `${((missed / total) * 100).toFixed(1)}%` : "0.0%";
    return HttpResponse.json({
      success: true,
      data: {
        missed,
        total,
        totalExams: total,
        missedCount: missed,
        missedRate,
        topMissedReasons: [
          {
            reason: "登记信息不完整",
            count: Math.max(1, Math.round(missed / 2)),
          },
          {
            reason: "值班电话无人接听",
            count: Math.max(0, Math.round(missed / 3)),
          },
          {
            reason: "临床暂拒收",
            count: Math.max(
              0,
              missed - Math.round(missed / 2) - Math.round(missed / 3),
            ),
          },
        ],
      },
    });
  }),
  http.get(`${API}/stats/notification`, async () => {
    await delay(delayMs());
    let items: CriticalRecord[] = [];
    try {
      items = list<CriticalRecord>("criticalEvents");
    } catch {}
    const total = items.length;
    const success = items.filter(
      (i) => !["pending", "overdue"].includes(i.status as string),
    ).length;
    const today = new Date().toISOString().slice(0, 10);
    const todayCount = items.filter((i) =>
      String(i.reportedTime ?? i.triggeredAt ?? "").startsWith(today),
    ).length;
    return HttpResponse.json({
      success: true,
      data: {
        total,
        byStatus: { SUCCESS: success, PENDING: items.length - success },
        totalCount: total,
        completedWithin10Min: Math.round(success * 0.9),
        completionRate: total > 0 ? Math.round((success / total) * 100) : 0,
        avgNotificationTime: "10",
        todayCount,
        todayCompleted: Math.round(todayCount * 0.9),
        todayRate: `${todayCount > 0 ? 90 : 0}%`,
      },
    });
  }),
  // [G005 Wave 8] 报告→危急值反向引用: GET /criticals/for-report/:reportId (按报告查关联危急值)
  //   数据源: criticalEvents 中 reportId 字段 (POST /criticals create 时透传) + 种子兜底
  http.get(`${API}/for-report/:reportId`, async ({ params }) => {
    await delay(delayMs());
    const reportId = params.reportId as string;
    let items: CriticalRecord[] = [];
    try {
      items = list<CriticalRecord>("criticalEvents");
    } catch {}
    const linked = items.filter((i) => String(i.reportId ?? "") === reportId);
    if (
      linked.length === 0 &&
      (reportId === "RPT-000001" || reportId === "RPT-2026001")
    ) {
      return HttpResponse.json({
        success: true,
        data: {
          reportId,
          total: 1,
          items: [
            {
              id: "CV-RPT-001",
              examId: "EX-001",
              patientId: "RAD-P003",
              patientName: "李明",
              description: "胸部CT危急值: 主动脉夹层可能",
              finding: "胸部CT危急值: 主动脉夹层可能",
              severity: "CRITICAL",
              state: "FOUND",
              status: "active",
              triggeredAt: new Date(Date.now() - 45 * 60_000).toISOString(),
              createdAt: new Date(Date.now() - 45 * 60_000).toISOString(),
              reportId,
            },
          ],
        },
      });
    }
    return HttpResponse.json({
      success: true,
      data: { reportId, items: linked, total: linked.length },
    });
  }),

  http.get(`${API}/:id`, async ({ params }) => {
    await delay(delayMs());
    let items: CriticalRecord[] = [];
    try {
      items = list<CriticalRecord>("criticalEvents");
    } catch {}
    const found = items.find((i) => i.id === params.id);
    return HttpResponse.json({
      success: true,
      data: found ?? {
        id: params.id,
        patientName: "未知",
        finding: "未知",
        severity: "critical",
        status: "pending",
        modality: "CT",
        triggeredAt: new Date().toISOString(),
      },
    });
  }),
  http.post(`${API}`, async ({ request }) => {
    await delay(delayMs());
    const body = (await request.json()) as Partial<CriticalRecord>;
    const newItem = {
      id: body.id || uuidv4(),
      ...body,
      severity: body.severity ?? "critical",
      status: body.status ?? "pending",
      triggeredAt: body.triggeredAt || new Date().toISOString(),
    };
    try {
      create("criticalEvents", newItem);
    } catch {}
    return HttpResponse.json({ success: true, data: newItem }, { status: 201 });
  }),
  http.patch(`${API}/:id`, async ({ params, request }) => {
    await delay(delayMs());
    const body = (await request.json()) as Partial<CriticalRecord>;
    let items: CriticalRecord[] = [];
    try {
      items = list<CriticalRecord>("criticalEvents");
    } catch {}
    const found = items.find((i) => i.id === params.id);
    const existing: CriticalRecord = found ?? { id: params.id as string };
    const target = String(body.state ?? "").toUpperCase();
    const from = criticalStateOf(existing);
    const now = new Date().toISOString();
    const operator = mockCurrentUser();
    // [v3.0.6.17-4] 状态机门禁: 单步推进, 非法直达返回 400
    if (body.state) {
      const known =
        target === "CLOSED_LOOP" ||
        target === "CANCELLED" ||
        Boolean(CRITICAL_TRANSITIONS[target]);
      if (
        !known ||
        (from !== target &&
          !(CRITICAL_TRANSITIONS[from] ?? []).includes(target))
      ) {
        return HttpResponse.json(
          {
            success: false,
            error: {
              code: "INVALID_TRANSITION",
              message: `INVALID_TRANSITION: CriticalValue ${params.id} ${from} → ${target} 不允许`,
            },
          },
          { status: 400 },
        );
      }
    }
    // 操作人字段一律由服务端 (模拟 JWT) 写入, 不信任 body
    const {
      ackedBy: _ackedBy,
      resolvedBy: _resolvedBy,
      closedBy: _closedBy,
      ...rest
    } = body;
    void _ackedBy;
    void _resolvedBy;
    void _closedBy;
    const patch: Partial<CriticalRecord> = { ...rest };
    if (body.state) {
      patch.state = target;
      patch.status = CRITICAL_STATE_TO_STATUS[target] ?? existing.status;
      if (target === "NOTIFIED") {
        patch.notifiedAt = existing.notifiedAt ?? now;
        patch.notifiedBy = existing.notifiedBy ?? operator;
      } else if (target === "VOICE_CALLED") {
        patch.voiceCalledAt = now;
        patch.voiceCalledBy = operator;
        patch.notifiedAt = existing.notifiedAt ?? now;
        patch.notifiedBy = existing.notifiedBy ?? operator;
      } else if (target === "ACKNOWLEDGED") {
        patch.ackedAt = now;
        patch.ackedBy = operator;
      } else if (target === "RECEIPTED") {
        const readBackText = String(body.readBackText ?? "").trim();
        if (readBackText.length < 4) {
          return HttpResponse.json(
            {
              success: false,
              error: {
                code: "CRITICAL_READBACK_REQUIRED",
                message:
                  "CRITICAL_READBACK_REQUIRED: 接收人复述确认 (readBackText) 必填",
              },
            },
            { status: 400 },
          );
        }
        patch.readBackText = readBackText;
        patch.readBackBy = operator;
        patch.readBackAt = now;
        patch.receivedBy = operator;
        patch.confirmedBy = operator;
        patch.confirmedAt = now;
      } else if (target === "RESOLVED") {
        patch.resolvedAt = now;
        patch.resolvedBy = operator;
      } else if (target === "CLOSED_LOOP") {
        patch.closedAt = now;
        patch.closedBy = operator;
        patch.resolvedAt = existing.resolvedAt ?? now;
      }
    }
    const updated = { ...existing, ...patch };
    try {
      if (found) update("criticalEvents", params.id as string, updated);
      else create("criticalEvents", updated);
    } catch {
      /* 集合未就绪 */
    }
    return HttpResponse.json({ success: true, data: updated });
  }),
  http.delete(`${API}/:id`, async ({ params }) => {
    await delay(delayMs());
    try {
      remove("criticalEvents", params.id as string);
    } catch {}
    return HttpResponse.json({ success: true, data: {} });
  }),
  http.post(`${API}/:id/escalation-chain`, async ({ params }) => {
    await delay(delayMs());
    return HttpResponse.json({
      success: true,
      data: {
        id: params.id,
        chain: ["值班医生", "科主任", "医务处"],
        escalated: true,
      },
    });
  }),
  http.get(`${API}/:criticalId/history`, async ({ params }) => {
    await delay(delayMs());
    return HttpResponse.json({
      success: true,
      data: [
        {
          id: "H1",
          criticalId: params.criticalId,
          action: "REPORTED",
          by: "放射技师",
          at: new Date().toISOString(),
        },
        {
          id: "H2",
          criticalId: params.criticalId,
          action: "NOTIFIED",
          by: "值班医生",
          at: new Date().toISOString(),
        },
      ],
    });
  }),
  http.post(`${API}/notify`, async ({ request }) => {
    await delay(delayMs());
    const body = (await request.json()) as Partial<CriticalRecord>;
    const id = String(body.criticalId ?? body.id ?? "");
    const existing = (() => {
      try {
        return list<CriticalRecord>("criticalEvents").find((i) => i.id === id);
      } catch {
        return undefined;
      }
    })();
    if (!existing) {
      return HttpResponse.json(
        {
          success: false,
          error: {
            code: "NOT_FOUND",
            message: `CriticalValue ${id} not found`,
          },
        },
        { status: 404 },
      );
    }
    const from = criticalStateOf(existing);
    if (
      from !== "NOTIFIED" &&
      !(CRITICAL_TRANSITIONS[from] ?? []).includes("NOTIFIED")
    ) {
      return HttpResponse.json(
        {
          success: false,
          error: {
            code: "INVALID_TRANSITION",
            message: `INVALID_TRANSITION: CriticalValue ${id} ${from} → NOTIFIED 不允许`,
          },
        },
        { status: 400 },
      );
    }
    const now = new Date().toISOString();
    const operator = mockCurrentUser();
    try {
      update("criticalEvents", id, {
        ...existing,
        state: "NOTIFIED",
        status: "notified",
        notifiedAt: existing.notifiedAt ?? now,
        notifiedBy: existing.notifiedBy ?? operator,
      });
    } catch {
      /* 集合未就绪 */
    }
    return HttpResponse.json({
      success: true,
      data: {
        id,
        status: "NOTIFIED",
        notifiedAt: now,
        count: Array.isArray(body.channels) ? body.channels.length : 1,
      },
    });
  }),
  http.post(`${API}/escalate`, async ({ request }) => {
    await delay(delayMs());
    const body = (await request.json()) as Partial<CriticalRecord>;
    const id = String(body.criticalId ?? body.id ?? "");
    let existing: CriticalRecord | undefined;
    try {
      existing = list<CriticalRecord>("criticalEvents").find(
        (i) => i.id === id,
      );
    } catch {
      existing = undefined;
    }
    if (!existing) {
      return HttpResponse.json(
        {
          success: false,
          error: {
            code: "NOT_FOUND",
            message: `CriticalValue ${id} not found`,
          },
        },
        { status: 404 },
      );
    }
    const from = criticalStateOf(existing);
    if (
      from !== "ESCALATED" &&
      !(CRITICAL_TRANSITIONS[from] ?? []).includes("ESCALATED")
    ) {
      return HttpResponse.json(
        {
          success: false,
          error: {
            code: "INVALID_TRANSITION",
            message: `INVALID_TRANSITION: CriticalValue ${id} ${from} → ESCALATED 不允许`,
          },
        },
        { status: 400 },
      );
    }
    const now = new Date().toISOString();
    try {
      update("criticalEvents", id, {
        ...existing,
        state: "ESCALATED",
        status: "escalated",
        escalatedAt: now,
        escalatedTo: Array.isArray(body.newRecipients)
          ? body.newRecipients
              .map((r) => r?.name)
              .filter(Boolean)
              .join("/")
          : existing.escalatedTo,
      });
    } catch {
      /* 集合未就绪 */
    }
    return HttpResponse.json({
      success: true,
      data: { id, status: "escalated", escalatedAt: now },
    });
  }),
];
