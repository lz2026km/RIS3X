import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import { Cron, CronExpression } from "@nestjs/schedule";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { currentTenantId } from "../common/tenant/tenant-utils";
import {
  DeliveryProviders,
  DeliveryResult,
  ReceiptStatus,
  normalizeDistChannel,
} from "./delivery.providers";

export interface CreateDistTaskDto {
  reportId: string;
  channel: string;
  target?: string;
  recipient?: string;
}

export interface ProcessDistDto {
  limit?: number;
  taskId?: string;
}

export interface ProcessDistItem {
  id: string;
  channel: string;
  status: string;
  attempts?: number;
  provider?: string;
  providerMessageId?: string;
  receiptStatus?: ReceiptStatus;
  error?: string;
  nextAttemptAt?: string;
}

export interface ProcessDistResult {
  processed: number;
  sent: number;
  failed: number;
  skipped: number;
  items: ProcessDistItem[];
}

interface DistTaskRow {
  id: string;
  tenantId: string;
  reportId: string;
  channel: string;
  target: string;
  recipient: string | null;
  status: string;
  error: string | null;
  retryCount: number;
  sentAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const PENDING_STATUSES = ["pending", "queued", "PENDING", "QUEUED"];
const FAILED_STATUSES = ["failed", "FAILED"];
const SENDING_STATUSES = ["sending", "SENDING"];
const STALE_SENDING_MS = 15 * 60 * 1000;
const MAX_BACKOFF_MS = 30 * 60 * 1000;

// [v3.0.6.21-4A] 分发渠道配置: 与投递 worker 的网关渠道一一对应
export const DIST_CHANNELS = [
  "PRINT",
  "EMAIL",
  "SMS",
  "HIS",
  "PORTAL",
  "WECHAT",
] as const;
export type DistChannel = (typeof DIST_CHANNELS)[number];

export interface DistChannelConfigView {
  channel: DistChannel;
  enabled: boolean;
  endpoint: string | null;
  config: Record<string, unknown> | null;
  updatedBy: string | null;
  updatedAt: string | null;
  source: "db" | "default";
}

export interface UpdateDistChannelConfigDto {
  enabled: boolean;
  endpoint?: string | null;
  config?: Record<string, unknown> | null;
}

/**
 * 报告分发任务服务 — 真实持久化 (Prisma DistTask) + 投递 worker。
 *
 * 状态机: pending -> sending -> sent | failed
 *   - create: 入队 (pending)
 *   - retry:  failed/sent 均可重试 -> pending, retryCount += 1
 *   - worker: 认领 (乐观锁 status -> sending) 后按渠道投递; 无网关配置一律 failed
 */
@Injectable()
export class DistService {
  private readonly logger = new Logger(DistService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly providers: DeliveryProviders,
  ) {}

  async listTasks(params?: {
    status?: string;
    channel?: string;
    reportId?: string;
  }) {
    const where: Record<string, unknown> = { tenantId: currentTenantId() };
    if (params?.status) where["status"] = params.status;
    if (params?.channel) where["channel"] = params.channel;
    if (params?.reportId) where["reportId"] = params.reportId;
    const data = await this.prisma.distTask.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 500,
    });
    return { data, meta: { total: data.length } };
  }

  async getTask(id: string) {
    const item = await this.prisma.distTask.findFirst({
      where: { id, tenantId: currentTenantId() },
    });
    if (!item) throw new NotFoundException(`分发任务 ${id} 不存在`);
    return { data: item };
  }

  async createTask(body: CreateDistTaskDto) {
    const item = await this.prisma.distTask.create({
      data: {
        tenantId: currentTenantId(),
        reportId: body.reportId,
        channel: body.channel,
        target: body.target ?? "",
        recipient: body.recipient ?? null,
        status: "pending",
      },
    });
    return { data: item };
  }

  /**
   * 重试: 重置为 pending 并累加 retryCount。
   * 投递 worker (cron / POST /dist/process) 消费 pending 任务。
   */
  async retryTask(id: string) {
    const existing = await this.prisma.distTask.findFirst({
      where: { id, tenantId: currentTenantId() },
    });
    if (!existing) throw new NotFoundException(`分发任务 ${id} 不存在`);
    const item = await this.prisma.distTask.update({
      where: { id: existing.id },
      data: {
        status: "pending",
        error: null,
        sentAt: null,
        retryCount: { increment: 1 },
      },
    });
    return { data: item };
  }

  /** 渠道列表 (从既有任务聚合, 附内置默认渠道) */
  async listChannels() {
    const grouped = await this.prisma.distTask.groupBy({
      by: ["channel"],
      where: { tenantId: currentTenantId() },
      _count: { _all: true },
    });
    const counts = new Map(grouped.map((g) => [g.channel, g._count._all]));
    const defaults = [
      { id: "print", name: "院内打印", type: "print" },
      { id: "sms", name: "短信推送", type: "sms" },
      { id: "email", name: "电子邮件", type: "email" },
      { id: "wechat", name: "微信推送", type: "wechat" },
      { id: "inApp", name: "站内信", type: "inApp" },
    ];
    return {
      data: defaults.map((c) => ({
        ...c,
        status: "active",
        taskCount: counts.get(c.id) ?? 0,
      })),
    };
  }

  // ══════════════════════════════════════════════════════════════════════
  // [v3.0.6.21-4A] 渠道配置 (GET/PUT /dist/channel-configs) + worker 读取
  // ══════════════════════════════════════════════════════════════════════

  private toChannelConfigView(
    channel: DistChannel,
    row?: {
      enabled: boolean;
      endpoint: string | null;
      config: Prisma.JsonValue | null;
      updatedBy: string;
      updatedAt: Date;
    } | null,
  ): DistChannelConfigView {
    const config =
      row?.config &&
      typeof row.config === "object" &&
      !Array.isArray(row.config)
        ? (row.config as Record<string, unknown>)
        : null;
    return {
      channel,
      enabled: row?.enabled ?? false,
      endpoint: row?.endpoint ?? null,
      config,
      updatedBy: row?.updatedBy ?? null,
      updatedAt: row?.updatedAt?.toISOString() ?? null,
      source: row ? "db" : "default",
    };
  }

  async listChannelConfigs(): Promise<{ data: DistChannelConfigView[] }> {
    const tenantId = currentTenantId();
    const rows = await this.prisma.distributionChannelConfig.findMany({
      where: { tenantId },
    });
    const byChannel = new Map(rows.map((row) => [row.channel, row]));
    return {
      data: DIST_CHANNELS.map((channel) =>
        this.toChannelConfigView(channel, byChannel.get(channel)),
      ),
    };
  }

  async updateChannelConfig(
    channelRaw: string,
    body: UpdateDistChannelConfigDto,
    actorId: string,
  ): Promise<{ data: DistChannelConfigView }> {
    const channel = normalizeDistChannel(channelRaw);
    if (!DIST_CHANNELS.includes(channel as DistChannel)) {
      throw new BadRequestException(`不支持的渠道: ${channelRaw}`);
    }
    if (!actorId?.trim() || actorId === "unknown") {
      throw new BadRequestException(
        "actorId is required for channel config update (JWT)",
      );
    }
    const tenantId = currentTenantId();
    const endpoint =
      body.endpoint === undefined
        ? undefined
        : body.endpoint?.trim()
          ? body.endpoint.trim()
          : null;
    const configValue =
      body.config === undefined
        ? undefined
        : body.config === null
          ? Prisma.DbNull
          : (body.config as Prisma.InputJsonValue);
    const row = await this.prisma.distributionChannelConfig.upsert({
      where: { tenantId_channel: { tenantId, channel } },
      create: {
        tenantId,
        channel,
        enabled: body.enabled === true,
        endpoint: endpoint ?? null,
        ...(configValue !== undefined ? { config: configValue } : {}),
        updatedBy: actorId,
      },
      update: {
        enabled: body.enabled === true,
        ...(endpoint !== undefined ? { endpoint } : {}),
        ...(configValue !== undefined ? { config: configValue } : {}),
        updatedBy: actorId,
      },
    });
    return { data: this.toChannelConfigView(channel as DistChannel, row) };
  }

  // [v3.0.6.20-4C] 定时 worker: 每分钟跨租户消费一批任务 (每条写入使用任务自身 tenantId)
  @Cron(CronExpression.EVERY_MINUTE)
  async deliveryTick(): Promise<void> {
    try {
      const result = await this.processDueTasks({ limit: 20 });
      if (result.processed > 0) {
        this.logger.log(
          `dist delivery tick: sent=${result.sent} failed=${result.failed} skipped=${result.skipped}`,
        );
      }
    } catch (err) {
      this.logger.warn(`dist delivery tick failed: ${(err as Error).message}`);
    }
  }

  // [v3.0.6.20-4C] 手动处理一批 (POST /dist/process), 仅限当前租户
  async processBatch(body?: ProcessDistDto) {
    const result = await this.runWorker({
      tenantId: currentTenantId(),
      taskId: body?.taskId,
      limit: body?.limit,
    });
    return { data: result };
  }

  // [v3.0.6.20-4C] 无请求上下文 (cron) 时跨租户处理; 可选 now 供测试/补跑
  async processDueTasks(params?: {
    limit?: number;
    now?: Date;
  }): Promise<ProcessDistResult> {
    return this.runWorker({
      limit: params?.limit,
      now: params?.now,
    });
  }

  private async runWorker(opts: {
    tenantId?: string;
    taskId?: string;
    limit?: number;
    now?: Date;
  }): Promise<ProcessDistResult> {
    const now = opts.now ?? new Date();
    const limit = Math.min(Math.max(Math.floor(opts.limit ?? 20), 1), 100);
    const maxAttempts = this.maxAttempts();
    const staleBefore = new Date(now.getTime() - STALE_SENDING_MS);

    const baseWhere: Record<string, unknown> = {};
    if (opts.tenantId) baseWhere["tenantId"] = opts.tenantId;
    if (opts.taskId) baseWhere["id"] = opts.taskId;

    const [activeRows, retryRows] = await Promise.all([
      this.prisma.distTask.findMany({
        where: {
          ...baseWhere,
          OR: [
            { status: { in: PENDING_STATUSES } },
            {
              status: { in: SENDING_STATUSES },
              updatedAt: { lt: staleBefore },
            },
          ],
        },
        orderBy: { createdAt: "asc" },
        take: limit,
      }),
      this.prisma.distTask.findMany({
        where: {
          ...baseWhere,
          status: { in: FAILED_STATUSES },
          retryCount: { lt: maxAttempts },
          updatedAt: { lt: new Date(now.getTime() - this.backoffMs(0)) },
        },
        orderBy: { updatedAt: "asc" },
        take: limit,
      }),
    ]);
    const candidates = [
      ...activeRows,
      ...retryRows,
    ] as unknown as DistTaskRow[];

    const result: ProcessDistResult = {
      processed: 0,
      sent: 0,
      failed: 0,
      skipped: 0,
      items: [],
    };

    for (const task of candidates) {
      if (result.processed >= limit) break;
      if (!this.isEligible(task, now, maxAttempts)) {
        result.skipped += 1;
        continue;
      }
      const claimWhere: Record<string, unknown> = {
        id: task.id,
        tenantId: task.tenantId,
        status: task.status,
      };
      if (SENDING_STATUSES.includes(task.status)) {
        claimWhere["updatedAt"] = { lt: staleBefore };
      }
      const claimed = await this.prisma.distTask.updateMany({
        where: claimWhere,
        data: { status: "sending" },
      });
      if (!claimed || claimed.count === 0) {
        result.skipped += 1;
        continue;
      }
      const item = await this.deliver(task, now, maxAttempts);
      result.items.push(item);
      result.processed += 1;
      if (item.status === "sent") result.sent += 1;
      else result.failed += 1;
    }

    return result;
  }

  private isEligible(
    task: DistTaskRow,
    now: Date,
    maxAttempts: number,
  ): boolean {
    if (PENDING_STATUSES.includes(task.status)) return true;
    if (SENDING_STATUSES.includes(task.status)) {
      return now.getTime() - task.updatedAt.getTime() >= STALE_SENDING_MS;
    }
    if (FAILED_STATUSES.includes(task.status)) {
      if (task.retryCount >= maxAttempts) return false;
      return (
        now.getTime() - task.updatedAt.getTime() >=
        this.backoffMs(task.retryCount)
      );
    }
    return false;
  }

  private maxAttempts(): number {
    const value = Math.floor(Number(process.env["DIST_MAX_ATTEMPTS"] ?? ""));
    return Number.isFinite(value) && value > 0 ? value : 3;
  }

  private backoffMs(retryCount: number): number {
    const base = Number(process.env["DIST_RETRY_BACKOFF_MS"] ?? "") || 60_000;
    const exponent = Math.max(0, retryCount - 1);
    return Math.min(base * 2 ** exponent, MAX_BACKOFF_MS);
  }

  private async deliver(
    task: DistTaskRow,
    now: Date,
    maxAttempts: number,
  ): Promise<ProcessDistItem> {
    const attempts = (task.retryCount ?? 0) + 1;
    let outcome: DeliveryResult = {
      ok: false,
      error: "NO_GATEWAY_CONFIGURED",
    };
    const provider = await this.providers.resolveForTenant(
      task.channel,
      task.tenantId,
    );
    if (provider) {
      try {
        outcome = await provider.send({
          taskId: task.id,
          tenantId: task.tenantId,
          reportId: task.reportId,
          channel: task.channel,
          target: task.target ?? "",
          recipient: task.recipient ?? null,
        });
      } catch (err) {
        outcome = {
          ok: false,
          error: `PROVIDER_ERROR: ${(err as Error).message}`,
        };
      }
    }

    if (outcome.ok) {
      await this.prisma.distTask.updateMany({
        where: { id: task.id, tenantId: task.tenantId, status: "sending" },
        data: { status: "sent", sentAt: now, error: null },
      });
      const receiptStatus: ReceiptStatus = outcome.receiptStatus ?? "UNKNOWN";
      await this.recordDeliveryAudit(task, {
        outcome: "SENT",
        attempts,
        provider: outcome.provider ?? null,
        providerMessageId: outcome.providerMessageId ?? null,
        receiptStatus,
        failureReason: null,
        nextAttemptAt: null,
      });
      return {
        id: task.id,
        channel: task.channel,
        status: "sent",
        attempts,
        provider: outcome.provider,
        providerMessageId: outcome.providerMessageId,
        receiptStatus,
      };
    }

    const failureReason = outcome.error ?? "DELIVERY_FAILED";
    const willRetry = attempts < maxAttempts;
    const nextAttemptAt = willRetry
      ? new Date(now.getTime() + this.backoffMs(attempts))
      : null;
    await this.prisma.distTask.updateMany({
      where: { id: task.id, tenantId: task.tenantId, status: "sending" },
      data: {
        status: "failed",
        error: failureReason.slice(0, 500),
        retryCount: { increment: 1 },
      },
    });
    await this.recordDeliveryAudit(task, {
      outcome: "FAILED",
      attempts,
      provider: outcome.provider ?? null,
      providerMessageId: outcome.providerMessageId ?? null,
      receiptStatus: outcome.receiptStatus ?? "UNKNOWN",
      failureReason,
      nextAttemptAt: nextAttemptAt?.toISOString() ?? null,
    });
    return {
      id: task.id,
      channel: task.channel,
      status: "failed",
      attempts,
      provider: outcome.provider,
      providerMessageId: outcome.providerMessageId,
      receiptStatus: outcome.receiptStatus ?? "UNKNOWN",
      error: failureReason,
      nextAttemptAt: nextAttemptAt?.toISOString(),
    };
  }

  private async recordDeliveryAudit(
    task: DistTaskRow,
    detail: Record<string, unknown>,
  ): Promise<void> {
    try {
      await this.prisma.auditLog.create({
        data: {
          tenantId: task.tenantId,
          action: "DIST_DELIVERY",
          resource: "DistTask",
          resourceId: task.id,
          detail: {
            ...detail,
            channel: task.channel,
            reportId: task.reportId,
          },
          success: detail["outcome"] === "SENT",
        },
      });
    } catch (err) {
      this.logger.warn(
        `dist audit for ${task.id} failed: ${(err as Error).message}`,
      );
    }
  }

  // [v3.0.6.20-4C] 回执读取: 来自投递审计 (DistTask 表无回执列); 无记录即 UNKNOWN
  async getReceipt(id: string) {
    const task = await this.prisma.distTask.findFirst({
      where: { id, tenantId: currentTenantId() },
    });
    if (!task) throw new NotFoundException(`分发任务 ${id} 不存在`);
    const rows = await this.prisma.auditLog.findMany({
      where: {
        tenantId: task.tenantId,
        action: "DIST_DELIVERY",
        resource: "DistTask",
        resourceId: task.id,
      },
      orderBy: { createdAt: "desc" },
      take: 1,
    });
    const latest = rows[0];
    const detail = (latest?.detail ?? {}) as Record<string, unknown>;
    return {
      data: {
        taskId: task.id,
        status: task.status,
        attempts: (detail["attempts"] as number) ?? task.retryCount,
        sentAt: task.sentAt,
        provider: detail["provider"] ?? null,
        providerMessageId: detail["providerMessageId"] ?? null,
        receiptStatus: detail["receiptStatus"] ?? "UNKNOWN",
        failureReason: detail["failureReason"] ?? task.error ?? null,
        updatedAt: latest?.createdAt ?? task.updatedAt,
      },
    };
  }
}
