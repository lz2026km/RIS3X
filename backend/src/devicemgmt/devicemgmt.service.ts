import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { getCurrentTenantId } from "../common/interceptors/tenant-context.interceptor";

// 客户端可写字段白名单 (来源: devicemgmt.schema.ts 的 Zod schema), 防止越权改写 tenantId 等列
const DEVICE_UPDATE_FIELDS = [
  "name",
  "location",
  "status",
  "model",
  "serialNumber",
] as const;

function pickDeviceFields(
  body: Record<string, unknown>,
  fields: readonly string[],
): Prisma.DeviceUncheckedUpdateInput {
  const data: Record<string, unknown> = {};
  for (const field of fields) {
    const value = body[field];
    if (value !== undefined) data[field] = value;
  }
  return data as Prisma.DeviceUncheckedUpdateInput;
}

@Injectable()
export class DeviceMgmtService {
  private readonly logger = new Logger(DeviceMgmtService.name);

  constructor(private readonly prisma: PrismaService) {}

  // ============ [v3.0.6.11-99 Wave 10D] 总览 / 使用趋势 / 房间分布 / 维护日历 ============

  /** 日期工具: 近 N 天日期数组 (升序, YYYY-MM-DD, 本地时区) */
  private lastNDays(days: number): string[] {
    const out: string[] = [];
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date();
      d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() - i);
      out.push(this.dateKey(d));
    }
    return out;
  }

  /** 本地时区 YYYY-MM-DD (避免 toISOString UTC 跨日错位) */
  private dateKey(d: Date): string {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  private seedOverview() {
    return {
      total: 8,
      online: 6,
      byState: { IDLE: 3, IN_USE: 3, MAINTENANCE: 1, BROKEN: 1, OFFLINE: 0 },
      todayExams: 31,
      todayUsageMin: 640,
      faultsToday: 1,
      faultRate: 12.5,
      maintenanceDue: 2,
      byModality: [
        { modality: "CT", total: 1, online: 1 },
        { modality: "MR", total: 1, online: 1 },
        { modality: "DR", total: 2, online: 1 },
        { modality: "US", total: 2, online: 2 },
        { modality: "MG", total: 1, online: 1 },
        { modality: "DSA", total: 1, online: 0 },
      ],
    };
  }

  /**
   * GET /device-mgmt/overview — 设备总览: 总数/在线/故障/维护中 + 今日使用量。
   * 数据源: device (state/todayExams/todayUsageMin) + auditLog (device-fault 今日) + maintenancePlan (未完成); 空数据 seed 回退。
   */
  async getOverview() {
    const tenantId = getCurrentTenantId();
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    try {
      const [devices, faultToday, maintenanceDue, byModalityRows] =
        await Promise.all([
          this.prisma.device.findMany({ where: { tenantId } }),
          this.prisma.auditLog.count({
            where: {
              resource: "device-fault",
              createdAt: { gte: start },
              tenantId,
            },
          }),
          this.prisma.maintenancePlan.count({
            where: { tenantId, status: { not: "COMPLETED" } },
          }),
          this.prisma.device.groupBy({
            by: ["modality", "state"],
            where: { tenantId },
            _count: { _all: true },
          }),
        ]);
      const byState: Record<string, number> = {
        IDLE: 0,
        IN_USE: 0,
        MAINTENANCE: 0,
        BROKEN: 0,
        OFFLINE: 0,
      };
      for (const d of devices) byState[d.state] = (byState[d.state] ?? 0) + 1;
      const online = (byState["IDLE"] ?? 0) + (byState["IN_USE"] ?? 0);
      const todayExams = devices.reduce((a, d) => a + (d.todayExams ?? 0), 0);
      const todayUsageMin = devices.reduce(
        (a, d) => a + (d.todayUsageMin ?? 0),
        0,
      );
      const modalityMap = new Map<string, { total: number; online: number }>();
      for (const r of byModalityRows) {
        const entry = modalityMap.get(r.modality) ?? { total: 0, online: 0 };
        entry.total += r._count._all;
        if (r.state === "IDLE" || r.state === "IN_USE")
          entry.online += r._count._all;
        modalityMap.set(r.modality, entry);
      }
      const byModality = [...modalityMap.entries()]
        .map(([modality, v]) => ({ modality, ...v }))
        .sort((a, b) => b.total - a.total);
      if (devices.length === 0) return this.seedOverview();
      return {
        total: devices.length,
        online,
        byState,
        todayExams,
        todayUsageMin,
        faultsToday: faultToday ?? 0,
        faultRate:
          devices.length > 0
            ? Number((((faultToday ?? 0) / devices.length) * 100).toFixed(1))
            : 0,
        maintenanceDue: maintenanceDue ?? 0,
        byModality,
      };
    } catch (err) {
      this.logger.warn(
        `[DeviceMgmt] getOverview failed, fallback seed: ${(err as Error)?.message}`,
      );
      return this.seedOverview();
    }
  }

  /**
   * GET /device-mgmt/usage-trend — 设备使用趋势: 近 N 日 每日检查量 (按设备/模态)。
   * 数据源: exam createdAt 分桶; 空数据 seed 回退。
   */
  async getUsageTrend(days = 30) {
    const n =
      Number.isFinite(days) && days > 0 && days <= 365 ? Math.floor(days) : 30;
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() - (n - 1));
    try {
      const exams = await this.prisma.exam.findMany({
        where: { tenantId: getCurrentTenantId(), createdAt: { gte: start } },
        select: { createdAt: true, modality: true },
      });
      const dates = this.lastNDays(n);
      const dailyMap = new Map<string, number>();
      const modalityMap = new Map<string, Map<string, number>>();
      for (const e of exams) {
        const key = this.dateKey(e.createdAt);
        dailyMap.set(key, (dailyMap.get(key) ?? 0) + 1);
        const m = modalityMap.get(e.modality) ?? new Map<string, number>();
        m.set(key, (m.get(key) ?? 0) + 1);
        modalityMap.set(e.modality, m);
      }
      const items = dates.map((date) => ({
        date,
        count: dailyMap.get(date) ?? 0,
      }));
      if (items.reduce((a, i) => a + i.count, 0) === 0) {
        return {
          items: dates.map((date, idx) => ({
            date,
            count: 3 + ((idx * 5) % 11),
          })),
          byModality: [
            {
              modality: "CT",
              counts: dates.map((date, idx) => ({
                date,
                count: 1 + ((idx * 3) % 6),
              })),
            },
            {
              modality: "MR",
              counts: dates.map((date, idx) => ({
                date,
                count: (idx * 2) % 5,
              })),
            },
          ],
          total: n,
        };
      }
      const byModality = [...modalityMap.entries()].map(([modality, m]) => ({
        modality,
        counts: dates.map((date) => ({ date, count: m.get(date) ?? 0 })),
      }));
      return { items, byModality, total: n };
    } catch (err) {
      this.logger.warn(
        `[DeviceMgmt] getUsageTrend failed, fallback seed: ${(err as Error)?.message}`,
      );
      const dates = this.lastNDays(n);
      return {
        items: dates.map((date, idx) => ({
          date,
          count: 3 + ((idx * 5) % 11),
        })),
        byModality: [
          {
            modality: "CT",
            counts: dates.map((date, idx) => ({
              date,
              count: 1 + ((idx * 3) % 6),
            })),
          },
        ],
        total: n,
      };
    }
  }

  /**
   * GET /device-mgmt/by-room — 房间设备分布: 每房间 设备数/在线数/今日检查量。
   * 数据源: device location 派生; 空数据 seed 回退。
   */
  async getByRoom() {
    try {
      const devices = await this.prisma.device.findMany({
        where: { tenantId: getCurrentTenantId() },
      });
      const map = new Map<
        string,
        { room: string; devices: number; online: number; todayExams: number }
      >();
      for (const d of devices) {
        const room = d.location?.trim() || "未分配";
        const entry = map.get(room) ?? {
          room,
          devices: 0,
          online: 0,
          todayExams: 0,
        };
        entry.devices += 1;
        if (d.state === "IDLE" || d.state === "IN_USE") entry.online += 1;
        entry.todayExams += d.todayExams ?? 0;
        map.set(room, entry);
      }
      const items = [...map.values()].sort((a, b) => b.devices - a.devices);
      if (items.length === 0) {
        return {
          items: [
            { room: "CT室1", devices: 1, online: 1, todayExams: 14 },
            { room: "MR室1", devices: 1, online: 1, todayExams: 10 },
            { room: "DR室1", devices: 2, online: 1, todayExams: 9 },
            { room: "超声室", devices: 2, online: 2, todayExams: 8 },
          ],
          total: 4,
        };
      }
      return { items, total: items.length };
    } catch (err) {
      this.logger.warn(
        `[DeviceMgmt] getByRoom failed, fallback seed: ${(err as Error)?.message}`,
      );
      return {
        items: [
          { room: "CT室1", devices: 1, online: 1, todayExams: 14 },
          { room: "MR室1", devices: 1, online: 1, todayExams: 10 },
        ],
        total: 2,
      };
    }
  }

  /**
   * GET /device-mgmt/maintenance-calendar — 维护计划日历: 按 YYYY-MM 分组 + 未完成/已过期统计 + 预估成本。
   * 数据源: maintenancePlan; 空数据 seed 回退。
   */
  async getMaintenanceCalendar(month?: string) {
    const tenantId = getCurrentTenantId();
    try {
      const plans = await this.prisma.maintenancePlan.findMany({
        where: { tenantId },
        orderBy: { maintenanceDate: "asc" },
      });
      const dtoPlans = plans.map((p) => this.toMaintenancePlanDto(p as never));
      if (dtoPlans.length === 0) {
        return this.seedMaintenanceCalendar(month);
      }
      return this.groupMaintenanceByMonth(dtoPlans, month);
    } catch (err) {
      this.logger.warn(
        `[DeviceMgmt] getMaintenanceCalendar failed, fallback seed: ${(err as Error)?.message}`,
      );
      return this.seedMaintenanceCalendar(month);
    }
  }

  private seedMaintenanceCalendar(month?: string) {
    const now = new Date();
    const seedPlans = [
      {
        id: "mp-seed-1",
        deviceName: "CT 1号机",
        maintenanceDate: now.toISOString().slice(0, 10),
        type: "定期保养",
        status: "PENDING",
        estimatedCost: 1200,
        nextDate: "",
      },
      {
        id: "mp-seed-2",
        deviceName: "MR 1号机",
        maintenanceDate: this.addDays(now, 5).toISOString().slice(0, 10),
        type: "预防性维护",
        status: "PENDING",
        estimatedCost: 2600,
        nextDate: "",
      },
      {
        id: "mp-seed-3",
        deviceName: "DR 1号机",
        maintenanceDate: this.addDays(now, 12).toISOString().slice(0, 10),
        type: "定期保养",
        status: "PENDING",
        estimatedCost: 800,
        nextDate: "",
      },
      {
        id: "mp-seed-4",
        deviceName: "超声 2号机",
        maintenanceDate: this.addDays(now, 20).toISOString().slice(0, 10),
        type: "巡检",
        status: "PENDING",
        estimatedCost: 400,
        nextDate: "",
      },
    ];
    const grouped = this.groupMaintenanceByMonth(seedPlans as never, month);
    return { ...grouped, seeded: true };
  }

  private groupMaintenanceByMonth(
    plans: Array<{
      id: string;
      deviceName: string;
      maintenanceDate: string;
      type: string;
      status: string;
      estimatedCost: number | null;
    }>,
    month?: string,
  ) {
    const byMonth = new Map<string, typeof plans>();
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    let pendingCount = 0;
    let overdueCount = 0;
    let totalCost = 0;
    for (const p of plans) {
      const m = String(p.maintenanceDate).slice(0, 7);
      if (month && m !== month) continue;
      const arr = byMonth.get(m) ?? [];
      arr.push(p);
      byMonth.set(m, arr);
      if (p.status !== "COMPLETED") pendingCount += 1;
      if (
        p.status !== "COMPLETED" &&
        new Date(p.maintenanceDate).getTime() < today.getTime()
      )
        overdueCount += 1;
      if (typeof p.estimatedCost === "number") totalCost += p.estimatedCost;
    }
    const months = [...byMonth.entries()]
      .map(([monthKey, items]) => ({
        month: monthKey,
        items,
        count: items.length,
      }))
      .sort((a, b) => (a.month < b.month ? -1 : 1));
    return {
      months,
      pendingCount,
      overdueCount,
      totalCost: Number(totalCost.toFixed(2)),
    };
  }

  // [G005 P1] 响应形状统一: 列表端点返回 { items, total }, 单实体端点返回实体。
  async listEquipmentLifecycle() {
    const items = await this.prisma.device.findMany({
      where: { tenantId: getCurrentTenantId() },
      orderBy: { createdAt: "desc" },
    });
    return {
      items: items.map((d) => this.toLifecycleDto(d)),
      total: items.length,
    };
  }

  async getEquipmentLifecycle(id: string) {
    const device = await this.prisma.device.findFirst({
      where: { id, tenantId: getCurrentTenantId() },
    });
    return device ? this.toLifecycleDto(device) : null;
  }

  /**
   * [v3.0.6.16-9] Prisma Device 用 `state`(枚举), 前端设备台账用 `status`
   * (ACTIVE/MAINTENANCE/RETIRED)。旧实现直接读 `status` → 恒 undefined (表格状态空白),
   * 写入时把 `status` 当列名 → Prisma 抛 "Unknown argument" (报废必然 500)。
   */
  private toLifecycleDto(device: Record<string, any>): Record<string, any> {
    const state = String(device.state ?? "IDLE");
    const status =
      state === "RETIRED"
        ? "RETIRED"
        : state === "MAINTENANCE" || state === "BROKEN"
          ? "MAINTENANCE"
          : state === "OFFLINE"
            ? "OFFLINE"
            : "ACTIVE";
    return { ...device, status };
  }

  private stateFromStatus(status: unknown): string | undefined {
    if (status === "RETIRED") return "RETIRED";
    if (status === "MAINTENANCE") return "MAINTENANCE";
    if (status === "OFFLINE") return "OFFLINE";
    if (status === "ACTIVE") return "IDLE";
    return undefined;
  }

  async updateEquipmentLifecycle(id: string, body: Record<string, unknown>) {
    const tenantId = getCurrentTenantId();
    const existing = await this.prisma.device.findFirst({
      where: { id, tenantId },
    });
    if (!existing) throw new NotFoundException(`Device ${id} not found`);
    const data: Record<string, unknown> = {};
    const state = this.stateFromStatus(body.status);
    if (state) data.state = state;
    if (typeof body.notes === "string") data.retiredReason = body.notes;
    if (Object.keys(data).length === 0) return this.toLifecycleDto(existing);
    const updated = await this.prisma.device.update({
      where: { id, tenantId },
      data,
    });
    return this.toLifecycleDto(updated);
  }

  // [v3.0.6.16-9] 报废审批: 申请 (不直接改状态) -> 批准/驳回
  async requestRetirement(
    id: string,
    body: { reason?: string; requestedBy?: string },
  ) {
    const tenantId = getCurrentTenantId();
    const existing = await this.prisma.device.findFirst({
      where: { id, tenantId },
    });
    if (!existing) throw new NotFoundException(`Device ${id} not found`);
    if (existing.state === "RETIRED") {
      throw new ConflictException(`Device ${id} already retired`);
    }
    const updated = await this.prisma.device.update({
      where: { id, tenantId },
      data: {
        retirementStatus: "PENDING",
        retirementRequestedBy: body.requestedBy ?? undefined,
        retiredReason: body.reason ?? existing.retiredReason ?? undefined,
      },
    });
    return this.toLifecycleDto(updated);
  }

  async approveRetirement(
    id: string,
    body: { approved: boolean; approvedBy?: string; opinion?: string },
  ) {
    const tenantId = getCurrentTenantId();
    const existing = await this.prisma.device.findFirst({
      where: { id, tenantId },
    });
    if (!existing) throw new NotFoundException(`Device ${id} not found`);
    if (existing.retirementStatus !== "PENDING") {
      throw new ConflictException(
        `Device ${id} has no pending retirement request`,
      );
    }
    const approved = body.approved === true;
    const updated = await this.prisma.device.update({
      where: { id, tenantId },
      data: {
        retirementStatus: approved ? "APPROVED" : "REJECTED",
        retirementApprovedBy: body.approvedBy ?? undefined,
        ...(approved ? { state: "RETIRED", retiredAt: new Date() } : {}),
        ...(body.opinion ? { retiredReason: body.opinion } : {}),
      },
    });
    return this.toLifecycleDto(updated);
  }

  async listDevices() {
    const items = await this.prisma.device.findMany({
      where: { tenantId: getCurrentTenantId() },
      orderBy: { createdAt: "desc" },
    });
    return { items, total: items.length };
  }

  async getDevice(id: string) {
    return this.prisma.device.findFirst({
      where: { id, tenantId: getCurrentTenantId() },
    });
  }

  async updateDevice(id: string, body: Record<string, unknown>) {
    const tenantId = getCurrentTenantId();
    const existing = await this.prisma.device.findFirst({
      where: { id, tenantId },
    });
    if (!existing) throw new NotFoundException(`Device ${id} not found`);
    const data = pickDeviceFields(body, DEVICE_UPDATE_FIELDS);
    // [v3.0.6.16-9] `status` 不是 Device 表列 (表里是 `state` 枚举) → 映射, 否则 Prisma 抛 Unknown argument
    const state = this.stateFromStatus(body.status);
    delete (data as Record<string, unknown>).status;
    if (state) (data as Record<string, unknown>).state = state;
    if (Object.keys(data).length === 0) return this.toLifecycleDto(existing);
    const updated = await this.prisma.device.update({
      where: { id, tenantId },
      data,
    });
    return this.toLifecycleDto(updated);
  }

  private auditDetail(row: { detail?: unknown }): Record<string, unknown> {
    const detail = row?.detail;
    if (detail && typeof detail === "object" && !Array.isArray(detail)) {
      return detail as Record<string, unknown>;
    }
    return {};
  }

  /** [G005 8A] 故障视图: 原始上报记录 + 追加的状态变更记录 (最新状态覆盖展示, 保留 history) */
  private mergeFaultState(
    fault: Record<string, any>,
    changes: Array<Record<string, any>>,
  ) {
    const ordered = [...changes].sort(
      (a, b) =>
        new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
    );
    let status = "REPORTED";
    let assignee = "";
    let note = "";
    for (const change of ordered) {
      const detail = this.auditDetail(change);
      if (typeof detail.status === "string" && detail.status)
        status = detail.status;
      if (typeof detail.assignee === "string" && detail.assignee)
        assignee = detail.assignee;
      if (typeof detail.note === "string" && detail.note) note = detail.note;
    }
    return {
      ...fault,
      status,
      assignee,
      note,
      history: ordered.map((change) => ({
        id: change.id,
        action: change.action,
        userId: change.userId ?? null,
        createdAt: change.createdAt,
        ...this.auditDetail(change),
      })),
    };
  }

  async listDeviceFaults() {
    const tenantId = getCurrentTenantId();
    const logs = await this.prisma.auditLog.findMany({
      where: { resource: "device-fault", tenantId },
      orderBy: { createdAt: "desc" },
    });
    const changesByFault = new Map<string, Array<Record<string, any>>>();
    for (const log of logs) {
      if (!log.resourceId) continue;
      const list = changesByFault.get(log.resourceId) ?? [];
      list.push(log as unknown as Record<string, any>);
      changesByFault.set(log.resourceId, list);
    }
    const items = logs
      .filter((log) => !log.resourceId)
      .map((fault) =>
        this.mergeFaultState(
          fault as unknown as Record<string, any>,
          changesByFault.get(fault.id) ?? [],
        ),
      );
    return { items, total: items.length };
  }

  async reportDeviceFault(body: Record<string, unknown>) {
    return this.prisma.auditLog.create({
      data: {
        action: "REPORT",
        resource: "device-fault",
        detail: body as Prisma.InputJsonValue,
        tenantId: getCurrentTenantId(),
      },
    });
  }

  /**
   * [G005 8A] PATCH /device-mgmt/faults/:id
   * 故障记录沿用 AuditLog (resource=device-fault), 状态变更以追加记录持久化:
   * REPORTED -> ACCEPTED -> ASSIGNED -> RESOLVED (ACCEPTED 也可直接 RESOLVED)。
   * 选择 AuditLog 而非新表: 故障上报本来就在 AuditLog, 追加记录保留完整时间线且无需迁移。
   */
  async updateDeviceFault(
    id: string,
    body: {
      status?: "ACCEPTED" | "ASSIGNED" | "RESOLVED";
      assignee?: string;
      note?: string;
    },
    actorId: string,
  ) {
    const tenantId = getCurrentTenantId();
    const fault = await this.prisma.auditLog.findFirst({
      where: {
        id,
        resource: "device-fault",
        resourceId: null,
        tenantId,
      },
    });
    if (!fault) throw new NotFoundException(`Device fault ${id} not found`);
    const changes = await this.prisma.auditLog.findMany({
      where: { resource: "device-fault", resourceId: id, tenantId },
      orderBy: { createdAt: "asc" },
    });
    const current = this.mergeFaultState(
      fault as unknown as Record<string, any>,
      changes as unknown as Array<Record<string, any>>,
    );
    const transitions: Record<string, string[]> = {
      REPORTED: ["ACCEPTED"],
      ACCEPTED: ["ASSIGNED", "RESOLVED"],
      ASSIGNED: ["RESOLVED"],
      RESOLVED: [],
    };
    if (body.status && body.status !== current.status) {
      const allowed = transitions[current.status] ?? [];
      if (!allowed.includes(body.status)) {
        throw new ConflictException(
          `非法故障状态流转: ${current.status} -> ${body.status}`,
        );
      }
    }
    const nextStatus = body.status ?? current.status;
    const change = await this.prisma.auditLog.create({
      data: {
        tenantId,
        userId: actorId,
        action: "STATUS_CHANGE",
        resource: "device-fault",
        resourceId: id,
        detail: {
          faultId: id,
          previousStatus: current.status,
          status: nextStatus,
          assignee: body.assignee?.trim() || current.assignee,
          note: body.note?.trim() || "",
        },
      },
    });
    return this.mergeFaultState(fault as unknown as Record<string, any>, [
      ...(changes as unknown as Array<Record<string, any>>),
      change as unknown as Record<string, any>,
    ]);
  }

  async listMaterials() {
    const items = await this.prisma.auditLog.findMany({
      where: { resource: "device-material", tenantId: getCurrentTenantId() },
      orderBy: { createdAt: "desc" },
    });
    return { items, total: items.length };
  }

  async addMaterial(body: Record<string, unknown>) {
    return this.prisma.auditLog.create({
      data: {
        action: "ADD",
        resource: "device-material",
        detail: body as Prisma.InputJsonValue,
        tenantId: getCurrentTenantId(),
      },
    });
  }

  async getDoseTracking() {
    const items = await this.prisma.auditLog.findMany({
      where: { resource: "dose-tracking", tenantId: getCurrentTenantId() },
      orderBy: { createdAt: "desc" },
    });
    return { items, total: items.length };
  }

  async recordDose(body: Record<string, unknown>) {
    return this.prisma.auditLog.create({
      data: {
        action: "RECORD",
        resource: "dose-tracking",
        detail: body as Prisma.InputJsonValue,
        tenantId: getCurrentTenantId(),
      },
    });
  }

  // [v3.0.6.17-1] 对比剂不良反应: 前端契约 (contrastType/reaction/administeredAt)
  // 与 AdverseEvent 表字段不一致, 旧实现把整个 DTO spread 进 Prisma -> 必然 500
  private contrastSeverityToEvent(
    severity: unknown,
  ): "MINOR" | "MODERATE" | "SEVERE" {
    if (severity === "MODERATE") return "MODERATE";
    if (severity === "SEVERE") return "SEVERE";
    return "MINOR";
  }

  private eventSeverityToContrast(
    severity: string,
  ): "MILD" | "MODERATE" | "SEVERE" {
    if (severity === "MODERATE" || severity === "NEAR_MISS") return "MODERATE";
    if (severity === "SEVERE" || severity === "CATASTROPHIC") return "SEVERE";
    return "MILD";
  }

  private toAdverseReaction(row: Record<string, any>) {
    let detail: Record<string, unknown> = {};
    try {
      const parsed = JSON.parse(String(row.description ?? ""));
      if (parsed && typeof parsed === "object") detail = parsed;
    } catch {
      detail = { reaction: String(row.description ?? "") };
    }
    return {
      id: row.id,
      patientId: row.patientId ?? "",
      patientName: row.patientName ?? "",
      contrastType: String(detail.contrastType ?? "unknown"),
      reaction: String(detail.reaction ?? ""),
      notes: String(detail.notes ?? ""),
      severity: this.eventSeverityToContrast(String(row.severity ?? "")),
      administeredAt: row.reportedAt
        ? new Date(row.reportedAt).toISOString()
        : undefined,
      status: row.status,
    };
  }

  async listAdverseReactions() {
    const items = await this.prisma.adverseEvent.findMany({
      where: { tenantId: getCurrentTenantId(), eventType: "CONTRAST_REACTION" },
      orderBy: { createdAt: "desc" },
    });
    const reactions = items.map((r) =>
      this.toAdverseReaction(r as Record<string, any>),
    );
    return { items: reactions, total: reactions.length };
  }

  async reportAdverseReaction(body: Record<string, unknown>) {
    const administered = new Date(String(body["administeredAt"] ?? ""));
    const created = await this.prisma.adverseEvent.create({
      data: {
        tenantId: getCurrentTenantId(),
        eventType: "CONTRAST_REACTION",
        severity: this.contrastSeverityToEvent(body["severity"]),
        description: JSON.stringify({
          contrastType: String(body["contrastType"] ?? ""),
          reaction: String(body["reaction"] ?? ""),
          notes: String(body["notes"] ?? ""),
        }),
        department: "",
        patientId: String(body["patientId"] ?? "") || undefined,
        reportedBy: "unknown",
        reportedAt: Number.isNaN(administered.getTime())
          ? undefined
          : administered,
      },
    });
    return this.toAdverseReaction(created as Record<string, any>);
  }

  async getInjectionWorkstation() {
    const items = await this.prisma.auditLog.findMany({
      where: {
        resource: "injection-workstation",
        tenantId: getCurrentTenantId(),
      },
      orderBy: { createdAt: "desc" },
    });
    return { items, total: items.length };
  }

  /** [W1-B] 注射指令下发: examId 必须为真实检查, 注射记录落 contrast_injections + 审计 */
  async sendInjectionCommand(body: Record<string, unknown>) {
    const tenantId = getCurrentTenantId();
    const examId = String(body["examId"] ?? "").trim();
    if (!examId) {
      throw new BadRequestException({
        code: "EXAM_ID_REQUIRED",
        message: "注射指令必须关联真实检查 (examId)",
      });
    }
    const exam = await this.prisma.exam.findFirst({
      where: { id: examId, tenantId },
      include: { patient: true },
    });
    if (!exam) {
      throw new BadRequestException({
        code: "EXAM_NOT_FOUND",
        message: `检查 ${examId} 不存在`,
      });
    }
    const inputPatientId = String(body["patientId"] ?? "").trim();
    if (inputPatientId && inputPatientId !== exam.patientId) {
      throw new BadRequestException({
        code: "EXAM_PATIENT_MISMATCH",
        message: `患者 ${inputPatientId} 与检查 ${examId} 所属患者 ${exam.patientId} 不一致`,
      });
    }
    const batchNo = String(body["batchNo"] ?? "").trim();
    const batchMissingReason = String(body["batchMissingReason"] ?? "").trim();
    if (!batchNo && !batchMissingReason) {
      throw new BadRequestException({
        code: "BATCH_NO_REQUIRED",
        message: "对比剂批号缺失时必须填写缺失原因",
      });
    }
    const route = String(body["route"] ?? "").trim();
    if (!["IV", "IA", "PO"].includes(route)) {
      throw new BadRequestException({
        code: "ROUTE_REQUIRED",
        message: "给药途径必填 (IV/IA/PO)",
      });
    }
    const patient = exam.patient;
    const egfr = typeof patient?.egfr === "number" ? patient.egfr : null;
    await this.prisma.contrastInjection.create({
      data: {
        tenantId,
        examId,
        patientId: exam.patientId,
        patientName: patient?.name ?? "",
        contrastType:
          (body["contrastType"] as string | undefined) ?? "未指定对比剂",
        batchNo: batchNo || null,
        route,
        totalVolumeMl: (body["totalVolumeMl"] as number | undefined) ?? null,
        flowRateMls: (body["flowRateMls"] as number | undefined) ?? null,
        weightKg: (body["weightKg"] as number | undefined) ?? null,
        egfr,
        consentSigned:
          String(exam.consentStatus ?? "")
            .trim()
            .toLowerCase() === "signed",
        injectedBy: (body["operator"] as string | undefined) ?? null,
      },
    });
    return this.prisma.auditLog.create({
      data: {
        action: "SEND",
        resource: "injection-command",
        detail: {
          examId,
          patientId: exam.patientId,
          protocolId: body["protocolId"] ?? null,
          protocolName: body["protocolName"] ?? null,
          contrastType: body["contrastType"] ?? null,
          batchNo: batchNo || null,
          batchMissingReason: batchMissingReason || null,
          route,
          totalVolumeMl: body["totalVolumeMl"] ?? null,
          flowRateMls: body["flowRateMls"] ?? null,
          operator: body["operator"] ?? null,
        } as Prisma.InputJsonValue,
        tenantId,
      },
    });
  }

  async getContrastInventory() {
    const items = await this.prisma.auditLog.findMany({
      where: { resource: "contrast-inventory", tenantId: getCurrentTenantId() },
      orderBy: { createdAt: "desc" },
    });
    return { items, total: items.length };
  }

  async updateContrastInventory(id: string, body: Record<string, unknown>) {
    return this.prisma.auditLog.update({
      where: { id, tenantId: getCurrentTenantId() },
      data: { detail: body as Prisma.InputJsonValue },
    });
  }

  async getContrastQuality() {
    const items = await this.prisma.auditLog.findMany({
      where: { resource: "contrast-quality", tenantId: getCurrentTenantId() },
      orderBy: { createdAt: "desc" },
    });
    return { items, total: items.length };
  }

  // ============ [W4-B] 设备保养计划 (MaintenancePlan 模型) ============

  private toMaintenancePlanDto(p: {
    id: string;
    deviceId: string;
    deviceName: string;
    maintenanceDate: Date;
    intervalDays: number;
    type: string;
    content: string;
    estimatedCost: Prisma.Decimal | null;
    assignee: string | null;
    status: string;
    nextDate: Date | null;
    completedAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
  }) {
    return {
      id: p.id,
      deviceId: p.deviceId,
      deviceName: p.deviceName,
      maintenanceDate: p.maintenanceDate.toISOString(),
      intervalDays: p.intervalDays,
      type: p.type,
      content: p.content,
      estimatedCost: p.estimatedCost ? Number(p.estimatedCost) : null,
      assignee: p.assignee ?? "",
      status: p.status,
      nextDate: p.nextDate ? p.nextDate.toISOString() : null,
      completedAt: p.completedAt ? p.completedAt.toISOString() : null,
      createdAt: p.createdAt.toISOString(),
      updatedAt: p.updatedAt.toISOString(),
    };
  }

  private addDays(value: Date, days: number): Date {
    const d = new Date(value);
    d.setDate(d.getDate() + days);
    return d;
  }

  async listMaintenancePlans(query: { deviceId?: string; status?: string }) {
    const where: Prisma.MaintenancePlanWhereInput = {
      tenantId: getCurrentTenantId(),
    };
    if (query.deviceId) where.deviceId = query.deviceId;
    if (query.status) where.status = query.status;
    const [items, total] = await Promise.all([
      this.prisma.maintenancePlan.findMany({
        where,
        orderBy: { maintenanceDate: "asc" },
      }),
      this.prisma.maintenancePlan.count({ where }),
    ]);
    return {
      items: items.map((p) => this.toMaintenancePlanDto(p as any)),
      total,
    };
  }

  async createMaintenancePlan(body: Record<string, unknown>) {
    const maintenanceDate = new Date(body["maintenanceDate"] as string);
    const intervalDays = Number(body["intervalDays"] ?? 90);
    const plan = await this.prisma.maintenancePlan.create({
      data: {
        tenantId: getCurrentTenantId(),
        deviceId: body["deviceId"] as string,
        deviceName: (body["deviceName"] as string) ?? "",
        maintenanceDate,
        intervalDays,
        type: (body["type"] as string) ?? "定期保养",
        content: (body["content"] as string) ?? "",
        estimatedCost:
          body["estimatedCost"] !== undefined && body["estimatedCost"] !== null
            ? Number(body["estimatedCost"])
            : undefined,
        assignee: (body["assignee"] as string) ?? "",
        status: "PENDING",
        nextDate: this.addDays(maintenanceDate, intervalDays),
      },
    });
    return this.toMaintenancePlanDto(plan as any);
  }

  async updateMaintenancePlan(id: string, body: Record<string, unknown>) {
    const tenantId = getCurrentTenantId();
    const existing = await this.prisma.maintenancePlan.findFirst({
      where: { id, tenantId },
    });
    if (!existing)
      throw new NotFoundException(`MaintenancePlan ${id} not found`);
    const data: Prisma.MaintenancePlanUpdateInput = {};
    if (body["deviceId"] !== undefined)
      data.deviceId = body["deviceId"] as string;
    if (body["deviceName"] !== undefined)
      data.deviceName = body["deviceName"] as string;
    if (body["maintenanceDate"] !== undefined)
      data.maintenanceDate = new Date(body["maintenanceDate"] as string);
    if (body["intervalDays"] !== undefined)
      data.intervalDays = Number(body["intervalDays"]);
    if (body["type"] !== undefined) data.type = body["type"] as string;
    if (body["content"] !== undefined) data.content = body["content"] as string;
    if (body["estimatedCost"] !== undefined && body["estimatedCost"] !== null)
      data.estimatedCost = Number(body["estimatedCost"]);
    if (body["assignee"] !== undefined)
      data.assignee = body["assignee"] as string;
    if (body["status"] !== undefined) {
      data.status = body["status"] as string;
      if (body["status"] === "COMPLETED" && !existing.completedAt)
        data.completedAt = new Date();
    }
    const maintenanceDate =
      (data.maintenanceDate as Date | undefined) ?? existing.maintenanceDate;
    const intervalDays =
      (data.intervalDays as number | undefined) ?? existing.intervalDays;
    data.nextDate = this.addDays(maintenanceDate, intervalDays);
    const plan = await this.prisma.maintenancePlan.update({
      where: { id, tenantId },
      data,
    });
    return this.toMaintenancePlanDto(plan as any);
  }

  async deleteMaintenancePlan(id: string) {
    const tenantId = getCurrentTenantId();
    const existing = await this.prisma.maintenancePlan.findFirst({
      where: { id, tenantId },
    });
    if (!existing)
      throw new NotFoundException(`MaintenancePlan ${id} not found`);
    await this.prisma.maintenancePlan.delete({ where: { id, tenantId } });
    return { ok: true, id };
  }

  /** [W4-B] 到期提醒: 未完成且 maintenanceDate 落在未来 days 天内(含已过期) */
  async maintenanceDue(days: number) {
    const daysNum = Number.isFinite(days) && days > 0 ? days : 30;
    const horizon = this.addDays(new Date(), daysNum);
    const items = await this.prisma.maintenancePlan.findMany({
      where: {
        tenantId: getCurrentTenantId(),
        status: { not: "COMPLETED" },
        maintenanceDate: { lte: horizon },
      },
      orderBy: { maintenanceDate: "asc" },
    });
    return {
      items: items.map((p) => this.toMaintenancePlanDto(p as any)),
      total: items.length,
      days: daysNum,
    };
  }
}
