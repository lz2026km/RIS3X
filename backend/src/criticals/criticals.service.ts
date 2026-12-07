import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import type { CriticalState } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import {
  createNoopGateway,
  NotificationsGateway,
} from "../notifications/notifications.gateway";
import { currentTenantId } from "../common/tenant/tenant-utils";
import {
  sendChannelViaGateway,
  type GatewayResult,
} from "../common/notifications/gateway";
import { SystemConfigService } from "../system-storage/system-config.service";
import {
  NATIONAL_CRITICAL_COUNT,
  NATIONAL_CRITICAL_DIAGNOSES,
  NATIONAL_NOTIFY_DEADLINE_MIN,
  criticalRqiOverlay,
  isNationalDiagnosisCode,
  matchNationalDiagnosis,
  notifyMinutes,
  recordCriticalNotification,
  seedRqiRecords,
  type CriticalRqiOverlayRecord,
} from "./national-critical";

export interface NotifyDto {
  criticalId: string;
  patientName?: string;
  patientId?: string;
  category?: "LIFE_THREATENING" | "URGENT" | "IMPORTANT";
  finding?: string;
  channels: (
    "SMS" | "WECHAT" | "PHONE" | "DINGTALK" | "APP" | "SYSTEM" | "EMAIL"
  )[];
  recipientName?: string;
  recipientDept?: string;
  recipientPhone?: string;
}

export interface EscalateDto {
  criticalId: string;
  reason: string;
  newRecipients: { name: string; dept: string; phone: string }[];
}

export interface VoiceCallDto {
  /** 兼容旧客户端; 实际操作人优先取 JWT (currentUserId) */
  calledBy?: string;
  phoneNumber: string;
  note?: string;
}

export interface ClinicalReceiptDto {
  /** 兼容旧客户端; 实际操作人优先取 JWT (currentUserId) */
  confirmedBy?: string;
  confirmedAt?: string;
  signature?: string;
  comment?: string;
  /** 接收人复述的危急值原文 (read-back, 必填并由服务端校验) */
  readBackText?: string;
  /** 接收备注 */
  receiveNote?: string;
}

// [G005 Wave 8] 报告→危急值反向引用: 内存链接表 reportId → 创建时的危急值记录
//   (CriticalValue 表无 reportId 列, 与 critical-alert extras 同风格内存兼容)
export interface ReportCriticalLinkRecord {
  id: string;
  description: string;
  severity: string;
  state: string;
  createdAt: string;
  examId?: string | null;
  patientId?: string | null;
  method?: string | null;
}

export const criticalReportLinks = new Map<
  string,
  ReportCriticalLinkRecord[]
>();

// ============ [v3.0.6.11-105 Wave 1B] 国标 13 类危急值字典 / 10 分钟 RQI 统计 ============

export interface NationalDiagnosisResponse {
  items: {
    code: string;
    name: string;
    category: string;
    isNational: boolean;
  }[];
  total: number;
  nationalCount: number;
  standard: string;
  generatedAt: string;
}

export interface CriticalRqiDetail {
  criticalId: string;
  patientId?: string;
  patientName?: string;
  diagnosisCode: string;
  diagnosisName: string;
  foundAt: string;
  notifiedAt?: string;
  notifiedBy?: string;
  receivedBy?: string;
  receiveNote?: string;
  /** 发现→通报耗时 (分钟) */
  notifyMinutes?: number;
  within10Min: boolean;
  signatureComplete: boolean;
}

export interface CriticalRqiStats {
  months: number;
  windowStart: string;
  standard: string;
  deadlineMin: number;
  source: "db" | "seed";
  /** 分母: 国标 13 类危急值总例数 */
  nationalTotal: number;
  /** 未归入国标 13 类的危急值例数 (单列, 不静默丢弃) */
  unclassifiedCount: number;
  /** 分子: 发现→通报 ≤10min 的例数 */
  within10MinCount: number;
  overdueCount: number;
  /** 10 分钟内通报完成率 (%) */
  completionRate: number;
  details: CriticalRqiDetail[];
  signatureIntegrity: {
    total: number;
    notifiedAtCount: number;
    notifiedByCount: number;
    receivedByCount: number;
    receiveNoteCount: number;
    completeCount: number;
    completenessRate: number;
  };
}

const SEVERITY_TO_CATEGORY: Record<
  string,
  "LIFE_THREATENING" | "URGENT" | "IMPORTANT"
> = {
  CRITICAL: "LIFE_THREATENING",
  URGENT: "URGENT",
  HIGH: "IMPORTANT",
  LOW: "IMPORTANT",
};

const SEVERITY_LABEL: Record<string, string> = {
  CRITICAL: "危及生命",
  URGENT: "危急",
  HIGH: "高危",
  LOW: "警告",
};

// [v3.0.6.11-104 Wave 1B] 危急值状态机合法流转表 (5 步闭环门禁, 对齐 Prisma CriticalState 10 态):
//   主链: FOUND→NOTIFIED/VOICE_CALLED→ACKNOWLEDGED→RECEIPTED→RESOLVING→RESOLVED→CLOSED_LOOP
//   侧链: 未终态可 ESCALATED (升级); ESCALATED→ACKNOWLEDGED/CANCELLED; 部分态可 CANCELLED
//   终态: CLOSED_LOOP (闭环) / CANCELLED 不可再流转。
//   ACKNOWLEDGED 不得跳过临床回执 (RECEIPTED) 直接处置。
export const CRITICAL_TRANSITIONS: Record<CriticalState, CriticalState[]> = {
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

/** [v3.0.6.17-4] 危急值 SLA: 发现→电话通知 5 分钟, 发现→接收确认 10 分钟 (三甲/国标) */
export const CRITICAL_NOTIFY_SLA_MIN = 5;
export const CRITICAL_ACK_SLA_MIN = 10;

/**
 * [v3.0.6.17-4] 状态机唯一门禁: 所有危急值状态变更 (criticals / critical-alert /
 * criticalext / schedule) 必须调用本函数, 禁止任意态直接写库。
 * 同态幂等放行; 非法跳转抛 400 并给出当前态可去向列表。
 */
export function assertCriticalTransition(
  from: string,
  to: string,
  id: string,
): void {
  if (from === to) return;
  const allowed =
    (CRITICAL_TRANSITIONS as Record<string, CriticalState[]>)[from] ?? [];
  if (!allowed.includes(to as CriticalState)) {
    throw new BadRequestException(
      `INVALID_TRANSITION: CriticalValue ${id} ${from} → ${to} 不允许 (非法跳转; 合法流转: ${from} → ${allowed.length > 0 ? allowed.join("/") : "无 (终态)"})`,
    );
  }
}

/**
 * [v3.0.6.17-4] read-back 校验: 复述内容规范化后必须包含原始危急值的关键数值;
 * 原文无数值时要求非空且长度 ≥4。缺失/过短统一 400 CRITICAL_READBACK_REQUIRED。
 */
export function assertCriticalReadBack(
  description: string,
  readBackText?: string,
): string {
  const text = (readBackText ?? "").trim();
  if (!text) {
    throw new BadRequestException(
      "CRITICAL_READBACK_REQUIRED: 接收人复述确认 (readBackText) 必填",
    );
  }
  if (text.length < 4) {
    throw new BadRequestException(
      "CRITICAL_READBACK_REQUIRED: 复述内容过短 (至少 4 个字符)",
    );
  }
  const normalize = (s: string) =>
    s
      .toLowerCase()
      .replace(/\s+/g, "")
      .replace(/[，。；、,.;:：]/g, "");
  const normalized = normalize(text);
  const keyNumbers = description.match(/\d+(?:\.\d+)?/g) ?? [];
  if (
    keyNumbers.length > 0 &&
    !keyNumbers.some((n) => normalized.includes(normalize(n)))
  ) {
    throw new BadRequestException(
      `CRITICAL_READBACK_MISMATCH: 复述内容未包含危急值关键数值 (${keyNumbers.join("/")})`,
    );
  }
  return text;
}

@Injectable()
export class CriticalsService {
  private readonly gateway: NotificationsGateway;
  private readonly logger = new Logger(CriticalsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly systemConfig: SystemConfigService,
    gateway?: NotificationsGateway,
  ) {
    this.gateway = gateway ?? createNoopGateway();
  }

  async list(params: {
    skip?: number;
    take?: number;
    state?: string;
    severity?: string;
    dateFrom?: string;
    dateTo?: string;
    patientId?: string;
  }) {
    const where: any = { tenantId: currentTenantId() };
    if (params.state) where.state = params.state;
    if (params.severity) where.severity = params.severity;
    if (params.patientId) where.patientId = params.patientId;
    if (params.dateFrom || params.dateTo) {
      where.createdAt = {};
      if (params.dateFrom) where.createdAt.gte = new Date(params.dateFrom);
      if (params.dateTo) where.createdAt.lte = new Date(params.dateTo);
    }
    // [v3.0.6.11-79] 默认分页大小读取 admin config default_page_size, 未配置回退 20
    const take =
      params.take ??
      (await this.systemConfig.getNumber("default_page_size", 20));
    const [items, total] = await Promise.all([
      this.prisma.criticalValue.findMany({
        where,
        skip: params.skip ?? 0,
        take,
        orderBy: { createdAt: "desc" },
        // [v3.0.6.17-4] 列表带出患者/检查信息 + 真实 SLA 计时字段
        include: {
          patient: { select: { name: true, gender: true, birthDate: true } },
          exam: {
            select: {
              accessionNumber: true,
              modality: true,
              bodyPart: true,
              referringDept: true,
            },
          },
        },
      }),
      this.prisma.criticalValue.count({ where }),
    ]);
    return { items: items.map((v) => this.toListDto(v)), total };
  }

  /** [v3.0.6.17-4] 列表 DTO: 患者/检查字段 + notifyOverdue/ackOverdue/elapsedMin */
  private toListDto(v: any) {
    const patient = v.patient ?? {};
    const exam = v.exam ?? {};
    const sla = CriticalsService.slaOf(v);
    return {
      ...v,
      patientName: patient.name ?? "未知患者",
      patientGender: patient.gender ?? undefined,
      patientAge: CriticalsService.ageFromBirthDate(patient.birthDate),
      examItem: exam.bodyPart ?? exam.modality ?? undefined,
      accessionNumber: exam.accessionNumber ?? undefined,
      modality: exam.modality ?? undefined,
      bodyPart: exam.bodyPart ?? undefined,
      referringDept: exam.referringDept ?? undefined,
      ...sla,
    };
  }

  /** 由出生日期计算年龄 (岁), 无出生日期返回 undefined */
  private static ageFromBirthDate(
    birthDate?: Date | string | null,
  ): number | undefined {
    if (!birthDate) return undefined;
    const d = new Date(birthDate);
    if (Number.isNaN(d.getTime())) return undefined;
    const now = new Date();
    let age = now.getFullYear() - d.getFullYear();
    const beforeBirthday =
      now.getMonth() < d.getMonth() ||
      (now.getMonth() === d.getMonth() && now.getDate() < d.getDate());
    if (beforeBirthday) age -= 1;
    return age >= 0 ? age : undefined;
  }

  /**
   * [v3.0.6.17-4] 真实 SLA:
   *  - notifyOverdue: 尚未通报 (notifiedAt/voiceCalledAt 均空且未越过 FOUND) 且发现 >5 分钟
   *  - ackOverdue: 尚未接收 (ackedAt 空且未进入回执/处置/终态) 且发现 >10 分钟
   *  - elapsedMin: 发现至今分钟数
   */
  static slaOf(
    v: any,
    now: Date = new Date(),
  ): {
    elapsedMin: number;
    notifyOverdue: boolean;
    ackOverdue: boolean;
  } {
    const createdAt = v?.createdAt ? new Date(v.createdAt) : undefined;
    if (!createdAt || Number.isNaN(createdAt.getTime())) {
      return { elapsedMin: 0, notifyOverdue: false, ackOverdue: false };
    }
    const elapsedMin =
      Math.round(((now.getTime() - createdAt.getTime()) / 60000) * 10) / 10;
    const state = String(v.state ?? "FOUND");
    const notifiedAt = v.notifiedAt ?? v.voiceCalledAt;
    const received =
      Boolean(v.ackedAt) ||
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
        elapsedMin > CRITICAL_NOTIFY_SLA_MIN,
      ackOverdue:
        !received && !terminalOrEscalated && elapsedMin > CRITICAL_ACK_SLA_MIN,
    };
  }

  async get(id: string) {
    const c = await this.prisma.criticalValue.findFirst({
      where: { id, tenantId: currentTenantId() },
    });
    if (!c) throw new NotFoundException(`CriticalValue ${id} not found`);
    return c;
  }

  /**
   * [G005 Wave 8] GET /criticals/for-report/:reportId — 按报告查询关联危急值 (反向引用)。
   * 数据源: 内存链接表 criticalReportLinks (报告→危急值转入时写入) + DB criticalValue (examId 匹配), 去重合并。
   */
  async forReport(reportId: string) {
    let examId: string | null = null;
    try {
      const report = await this.prisma.report.findFirst({
        where: { id: reportId, tenantId: currentTenantId() },
      });
      if (!report) throw new NotFoundException(`Report ${reportId} not found`);
      examId = report.examId;
    } catch {
      // DB 不可用 → 仅内存链接
    }
    const dbItems: any[] = [];
    if (examId) {
      try {
        dbItems.push(
          ...(await this.prisma.criticalValue.findMany({
            where: { examId, tenantId: currentTenantId() },
            orderBy: { createdAt: "desc" },
            take: 50,
          })),
        );
      } catch {
        /* DB 不可用 */
      }
    }
    const linked = criticalReportLinks.get(reportId) ?? [];
    const seen = new Set<string>(dbItems.map((c) => c.id));
    for (const rec of linked) {
      if (seen.has(rec.id)) continue;
      seen.add(rec.id);
      dbItems.push({
        id: rec.id,
        examId: rec.examId,
        patientId: rec.patientId,
        description: rec.description,
        severity: rec.severity,
        state: rec.state,
        method: rec.method,
        createdAt: new Date(rec.createdAt),
      });
    }
    return {
      reportId,
      items: dbItems.map((c) => ({
        id: c.id,
        examId: c.examId ?? undefined,
        patientId: c.patientId ?? undefined,
        description: c.description,
        severity: String(c.severity),
        state: String(c.state),
        method: c.method ? String(c.method) : undefined,
        createdAt: c.createdAt ? new Date(c.createdAt).toISOString() : "",
        linkedByReport: true,
      })),
      total: dbItems.length,
    };
  }

  async create(dto: {
    examId?: string;
    description: string;
    severity: string;
    method: string;
    reportId?: string;
  }) {
    let patientId: string | undefined;
    if (dto.examId) {
      const exam = await this.prisma.exam.findFirst({
        where: { id: dto.examId, tenantId: currentTenantId() },
      });
      if (!exam) throw new BadRequestException(`Exam ${dto.examId} not found`);
      patientId = exam.patientId;
    }
    return this.prisma.criticalValue
      .create({
        data: {
          examId: dto.examId,
          patientId,
          description: dto.description,
          severity: dto.severity as any,
          method: dto.method as any,
          state: "FOUND",
          tenantId: currentTenantId(),
        },
      })
      .then((created) => {
        // [G005 Wave 8] 报告→危急值反向引用: 记录 reportId → criticalValue 内存链接
        if (dto.reportId) {
          const rec: ReportCriticalLinkRecord = {
            id: created.id,
            description: created.description,
            severity: String(created.severity),
            state: String(created.state),
            createdAt: created.createdAt.toISOString(),
            examId: created.examId,
            patientId: created.patientId,
            method: String(created.method ?? dto.method ?? ""),
          };
          const list = criticalReportLinks.get(dto.reportId) ?? [];
          list.unshift(rec);
          criticalReportLinks.set(dto.reportId, list);
        }
        // W4-2: 实时推送 - 危急值创建即时提示 + 工作列表刷新
        this.gateway.push("*", {
          event: "notify",
          type: "CRITICAL",
          action: "created",
          title: "新危急值",
          content: dto.description,
          notification: created,
          timestamp: Date.now(),
        });
        this.gateway.emitWorklistRefresh();
        return created;
      });
  }

  /**
   * [v3.0.6.11-104 Wave 1B] 危急值状态机门禁: 校验 from → to 是否在 CRITICAL_TRANSITIONS 合法流转表内。
   * 同态幂等放行; 非法跳转抛 400 并给出当前态可去向列表。
   */
  private assertCriticalTransition(from: string, to: string, id: string): void {
    assertCriticalTransition(from, to, id);
  }

  async update(
    id: string,
    dto: {
      description?: string;
      severity?: string;
      state?: string;
      notifiedTo?: string;
      ackedBy?: string;
      resolvedBy?: string;
      closedBy?: string;
      readBackText?: string;
      receiveNote?: string;
    },
    actorId?: string,
  ) {
    const tenantId = currentTenantId();
    const existing = await this.prisma.criticalValue.findFirst({
      where: { id, tenantId },
    });
    if (!existing) throw new NotFoundException(`CriticalValue ${id} not found`);
    const actor = actorId?.trim() || undefined;
    const now = new Date();
    // [v3.0.6.17-4] 白名单取字段, 不把请求体整体展开进 Prisma
    const data: any = {};
    if (dto.description !== undefined) data.description = dto.description;
    if (dto.severity !== undefined) data.severity = dto.severity;
    if (dto.notifiedTo !== undefined) data.notifiedTo = dto.notifiedTo;
    // [v3.0.6.11-104 Wave 1B] 流程质量门禁: state 变更走合法流转表, 非法跳转 (如 FOUND→RESOLVED 跳过通知/确认) 拒绝
    if (dto.state !== undefined) {
      this.assertCriticalTransition(String(existing.state), dto.state, id);
      data.state = dto.state;
      // [v3.0.6.17-4] 时间戳/身份由服务端写入, 不信任 body
      if (dto.state === "NOTIFIED") {
        data.notifiedAt = existing.notifiedAt ?? now;
        data.notifiedBy = existing.notifiedBy ?? actor ?? "unknown";
      } else if (dto.state === "VOICE_CALLED") {
        data.voiceCalledAt = now;
        data.voiceCalledBy = actor ?? dto.ackedBy ?? "unknown";
        data.notifiedAt = existing.notifiedAt ?? now;
        data.notifiedBy = existing.notifiedBy ?? data.voiceCalledBy;
      } else if (dto.state === "ACKNOWLEDGED") {
        data.ackedAt = now;
        data.ackedBy = actor ?? dto.ackedBy ?? "unknown";
      } else if (dto.state === "RECEIPTED") {
        const readBackText = assertCriticalReadBack(
          existing.description,
          dto.readBackText,
        );
        data.readBackText = readBackText;
        data.readBackBy = actor ?? "unknown";
        data.readBackAt = now;
        data.receivedBy = actor ?? "unknown";
        data.receiveNote = dto.receiveNote ?? null;
        data.confirmedBy = actor ?? "unknown";
        data.confirmedAt = now;
      } else if (dto.state === "RESOLVED") {
        data.resolvedAt = now;
        data.resolvedBy = actor ?? dto.resolvedBy ?? "unknown";
      } else if (dto.state === "ESCALATED") {
        data.notifiedAt = existing.notifiedAt ?? now;
        data.notifiedBy = existing.notifiedBy ?? actor ?? "unknown";
      } else if (dto.state === "CLOSED_LOOP") {
        data.closedAt = now;
        data.closedBy = actor ?? dto.closedBy ?? dto.resolvedBy ?? "unknown";
        data.resolvedAt = existing.resolvedAt ?? now;
        data.resolvedBy = existing.resolvedBy ?? data.closedBy;
      }
    }
    const result = this.prisma.criticalValue.update({
      where: { id, tenantId },
      data,
    });
    // W4-2: 危急值状态变化实时推送 (危急值页面即时刷新)
    this.gateway.push("*", {
      event: "notify",
      type: "CRITICAL",
      action: "updated",
      title: "危急值状态更新",
      content: `危急值 ${id} 状态变更为 ${dto.state ?? "更新"}`,
      notification: { id, state: dto.state },
      timestamp: Date.now(),
    });
    this.gateway.emitWorklistRefresh();
    return result;
  }

  async voiceCall(id: string, dto: VoiceCallDto, actorId?: string) {
    const tenantId = currentTenantId();
    const existing = await this.prisma.criticalValue.findFirst({
      where: { id, tenantId },
    });
    if (!existing) throw new NotFoundException(`CriticalValue ${id} not found`);
    // [v3.0.6.11-104 Wave 1B] 状态机门禁: 电话通知同样走合法流转表, 不得重开已闭环危急值
    this.assertCriticalTransition(String(existing.state), "VOICE_CALLED", id);
    const actor = actorId?.trim() || dto.calledBy?.trim() || "unknown";
    const now = new Date();
    return this.prisma.criticalValue.update({
      where: { id, tenantId },
      data: {
        state: "VOICE_CALLED",
        voiceCalledAt: now,
        voiceCalledBy: actor,
        notifiedAt: existing.notifiedAt ?? now,
        notifiedBy: existing.notifiedBy ?? actor,
      },
    });
  }

  async clinicalReceipt(id: string, dto: ClinicalReceiptDto, actorId?: string) {
    const tenantId = currentTenantId();
    const existing = await this.prisma.criticalValue.findFirst({
      where: { id, tenantId },
    });
    if (!existing) throw new NotFoundException(`CriticalValue ${id} not found`);
    // [v3.0.6.11-104 Wave 1B] 状态机门禁: 临床回执走合法流转表 (须先 ACKNOWLEDGED)
    this.assertCriticalTransition(String(existing.state), "RECEIPTED", id);
    // [v3.0.6.17-4] read-back: 接收人必须复述危急值原文, 关键数值须匹配
    const readBackText = assertCriticalReadBack(
      existing.description,
      dto.readBackText,
    );
    const actor = actorId?.trim() || dto.confirmedBy?.trim() || "unknown";
    const now = new Date();
    const result = this.prisma.criticalValue.update({
      where: { id, tenantId },
      data: {
        state: "RECEIPTED",
        confirmedBy: actor,
        confirmedAt: now,
        confirmedSignature: dto.signature,
        confirmedComment: dto.comment,
        readBackText,
        readBackBy: actorId?.trim() || dto.confirmedBy?.trim() || "unknown",
        readBackAt: now,
        receivedBy: actor,
        receiveNote: dto.receiveNote ?? dto.comment ?? null,
      },
    });
    this.gateway.push("*", {
      event: "notify",
      type: "CRITICAL",
      action: "receipted",
      title: "临床回执已确认",
      content: `危急值 ${id} 临床回执确认 (${actor})`,
      notification: { criticalId: id, confirmedBy: actor },
      timestamp: Date.now(),
    });
    return result;
  }

  async delete(id: string) {
    const tenantId = currentTenantId();
    const existing = await this.prisma.criticalValue.findFirst({
      where: { id, tenantId },
    });
    if (!existing) throw new NotFoundException(`CriticalValue ${id} not found`);
    // [v3.0.6.11-107] 审计保留: 仅允许删除 FOUND 误录, 已进入流程的记录只能作废(CANCELLED)
    if (String(existing.state) !== "FOUND") {
      throw new ConflictException(
        "危急值已进入流程, 不允许删除; 请使用作废(CANCELLED)",
      );
    }
    await this.prisma.criticalValue.delete({ where: { id, tenantId } });
    return { ok: true };
  }

  async notify(dto: NotifyDto, actorId?: string) {
    const tenantId = currentTenantId();
    const existing = await this.prisma.criticalValue.findFirst({
      where: { id: dto.criticalId, tenantId },
    });
    if (!existing)
      throw new NotFoundException(`CriticalValue ${dto.criticalId} not found`);
    // [v3.0.6.11-104 Wave 1B] 状态机门禁: 通知走合法流转表, 不得重开已闭环危急值
    this.assertCriticalTransition(
      String(existing.state),
      "NOTIFIED",
      dto.criticalId,
    );
    const now = new Date();
    const operator = actorId?.trim() || "unknown";
    const finding = dto.finding?.trim() || existing.description;
    const category =
      dto.category ?? SEVERITY_TO_CATEGORY[existing.severity] ?? "URGENT";
    const patientName = dto.patientName?.trim() || "未知患者";
    const deliveries = await Promise.all(
      dto.channels.map(async (channel) => ({
        channel,
        result: await this.deliverCriticalChannel(channel, {
          criticalId: dto.criticalId,
          phone: dto.recipientPhone,
          content: `【危急值】${patientName} ${finding}`,
          patientName,
          category,
          finding,
        }),
      })),
    );
    const records = deliveries.map(({ channel, result }) => ({
      criticalId: dto.criticalId,
      patientName,
      patientId: dto.patientId ?? "",
      category,
      finding,
      channel,
      recipientName: dto.recipientName?.trim() || "临床医生",
      recipientDept: dto.recipientDept?.trim() || "临床科室",
      recipientPhone: dto.recipientPhone ?? "",
      status: result.status,
      triggeredAt: now,
      tenantId,
    }));
    await this.prisma.criticalValueNotification.createMany({ data: records });
    await Promise.all(
      deliveries.map(({ result }) =>
        this.recordDeliveryResult(tenantId, dto.criticalId, operator, result),
      ),
    );
    await this.prisma.criticalValue.update({
      where: { id: dto.criticalId, tenantId },
      data: {
        state: "NOTIFIED",
        notifiedTo: dto.recipientName || null,
        // [v3.0.6.17-4] 通报时间/通报人落库 (JWT 身份, 不信任 body)
        notifiedAt: existing.notifiedAt ?? now,
        notifiedBy: existing.notifiedBy ?? operator,
      },
    });
    // W4-2: 危急值通知发送后即时推送 (通知中心 / 危急值页面)
    const sentChannels = deliveries
      .filter((d) => d.result.status === "SENT")
      .map((d) => d.result.channel);
    const failedChannels = deliveries
      .filter((d) => d.result.status === "FAILED")
      .map((d) => d.result.channel);
    this.gateway.push("*", {
      event: "notify",
      type: "CRITICAL",
      action: "notified",
      title:
        failedChannels.length > 0 ? "危急值通知部分失败" : "危急值通知已发送",
      content: `${patientName} 危急值通知: 成功 ${sentChannels.join("/") || "无"}; 失败 ${failedChannels.join("/") || "无"}`,
      notification: {
        criticalId: dto.criticalId,
        patientName,
        category,
        finding,
      },
      timestamp: Date.now(),
    });
    return {
      count: records.length,
      status: "NOTIFIED",
    };
  }

  async escalate(dto: EscalateDto, actorId?: string) {
    const tenantId = currentTenantId();
    const existing = await this.prisma.criticalValue.findFirst({
      where: { id: dto.criticalId, tenantId },
    });
    if (!existing)
      throw new NotFoundException(`CriticalValue ${dto.criticalId} not found`);
    // [v3.0.6.17-4] 升级同样走唯一状态机门禁 (禁止重置 FOUND / 终态重开)
    this.assertCriticalTransition(
      String(existing.state),
      "ESCALATED",
      dto.criticalId,
    );
    // [SEC] 升级通知使用真实危急值记录的患者与严重度, 不再写占位数据
    let patientName = "未知患者";
    if (existing.patientId) {
      try {
        const patient = await this.prisma.patient.findFirst({
          where: { id: existing.patientId, tenantId },
          select: { name: true },
        });
        if (patient?.name) patientName = patient.name;
      } catch {
        // 患者表不可用不阻断升级通知
      }
    }
    const patientId = existing.patientId ?? "";
    const category = SEVERITY_TO_CATEGORY[existing.severity] ?? "URGENT";
    const now = new Date();
    const operator = actorId?.trim() || "unknown";
    const deliveries = await Promise.all(
      dto.newRecipients.flatMap((r) =>
        (["SMS", "PHONE", "APP"] as const).map(async (channel) => ({
          recipient: r,
          channel,
          result: await this.deliverCriticalChannel(channel, {
            criticalId: dto.criticalId,
            phone: r.phone,
            content: `【危急值升级】${patientName} ${dto.reason}`,
            patientName,
            category,
            finding: dto.reason,
          }),
        })),
      ),
    );
    const records = deliveries.map(({ recipient, channel, result }) => ({
      criticalId: dto.criticalId,
      patientName,
      patientId,
      category,
      finding: dto.reason,
      channel,
      recipientName: recipient.name,
      recipientDept: recipient.dept,
      recipientPhone: recipient.phone,
      status: result.status,
      escalated: true,
      triggeredAt: now,
      tenantId,
    }));
    const result =
      records.length > 0
        ? await this.prisma.criticalValueNotification.createMany({
            data: records,
          })
        : { count: 0 };
    await Promise.all(
      deliveries.map(({ result: delivery }) =>
        this.recordDeliveryResult(tenantId, dto.criticalId, operator, delivery),
      ),
    );
    // 状态由服务端推进 (调用方不再直接 update 覆盖状态)
    if (String(existing.state) !== "ESCALATED") {
      await this.prisma.criticalValue.update({
        where: { id: dto.criticalId, tenantId },
        data: {
          state: "ESCALATED",
          notifiedAt: existing.notifiedAt ?? now,
          notifiedBy: existing.notifiedBy ?? operator,
        },
      });
    }
    this.gateway.push("*", {
      event: "notify",
      type: "CRITICAL",
      action: "escalated",
      title: "危急值升级",
      content: `危急值 ${dto.criticalId} 已升级: ${dto.reason}`,
      notification: { criticalId: dto.criticalId, reason: dto.reason },
      timestamp: Date.now(),
    });
    return result;
  }

  async listHistory(criticalId: string) {
    return this.prisma.criticalValueNotification.findMany({
      where: { criticalId, tenantId: currentTenantId() },
      orderBy: { triggeredAt: "desc" },
    });
  }

  async getStats() {
    const tenantId = currentTenantId();
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const [grouped, total, todayCount] = await Promise.all([
      this.prisma.criticalValue.groupBy({
        by: ["state"],
        where: { tenantId },
        _count: { _all: true },
      }),
      this.prisma.criticalValue.count({ where: { tenantId } }),
      this.prisma.criticalValue.count({
        where: { tenantId, createdAt: { gte: todayStart } },
      }),
    ]);
    const count = (state: string) =>
      grouped.find((g) => g.state === state)?._count?._all ?? 0;
    return {
      pending: count("FOUND"),
      notified: count("NOTIFIED"),
      acknowledged: count("ACKNOWLEDGED"),
      receipted: count("RECEIPTED"),
      resolved: count("RESOLVED") + count("CLOSED_LOOP"),
      escalated: count("ESCALATED"),
      total,
      todayCount,
    };
  }

  async getMissedStats() {
    const tenantId = currentTenantId();
    const missed = await this.prisma.criticalValue.count({
      where: { tenantId, state: "FOUND" },
    });
    const total = await this.prisma.criticalValue.count({
      where: { tenantId },
    });
    return {
      missed,
      total,
      totalExams: total,
      missedCount: missed,
      missedRate:
        total > 0 ? `${((missed / total) * 100).toFixed(1)}%` : "0.0%",
      topMissedReasons: [] as { reason: string; count: number }[],
    };
  }

  /**
   * [v3.0.6.17-4] 真实通报统计: 发现→通报 ≤10 分钟的病例数 (基于时间戳, 非投递成功数),
   * 完成率 = 分子/分母 (全部危急值), 平均通报耗时按真实时间戳平均 (无数据 null)。
   */
  async getNotificationStats() {
    const tenantId = currentTenantId();
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const [values, byStatus] = await Promise.all([
      this.prisma.criticalValue.findMany({
        where: { tenantId },
        select: {
          id: true,
          state: true,
          createdAt: true,
          notifiedAt: true,
          voiceCalledAt: true,
          ackedAt: true,
        },
      }),
      this.prisma.criticalValueNotification.groupBy({
        by: ["status"],
        where: { tenantId },
        _count: { id: true },
      }),
    ]);
    const notifyDurations = values
      .map((v) => {
        const at = v.notifiedAt ?? v.voiceCalledAt;
        if (!at || !v.createdAt) return undefined;
        const mins = (at.getTime() - v.createdAt.getTime()) / 60000;
        return Number.isFinite(mins) && mins >= 0 ? mins : undefined;
      })
      .filter((m): m is number => m !== undefined);
    const within10 = notifyDurations.filter(
      (m) => m <= NATIONAL_NOTIFY_DEADLINE_MIN,
    ).length;
    const avgNotificationTime =
      notifyDurations.length > 0
        ? Math.round(
            (notifyDurations.reduce((a, b) => a + b, 0) /
              notifyDurations.length) *
              10,
          ) / 10
        : null;
    const todayValues = values.filter(
      (v) => v.createdAt && v.createdAt >= todayStart,
    );
    const todayCompleted = todayValues.filter((v) => {
      const at = v.notifiedAt ?? v.voiceCalledAt;
      if (!at) return false;
      const mins = (at.getTime() - v.createdAt.getTime()) / 60000;
      return mins >= 0 && mins <= NATIONAL_NOTIFY_DEADLINE_MIN;
    }).length;
    return {
      total: values.length,
      byStatus,
      totalCount: values.length,
      notifiedCount: notifyDurations.length,
      completedWithin10Min: within10,
      completionRate:
        values.length > 0 ? Math.round((within10 / values.length) * 100) : 0,
      avgNotificationTime,
      todayCount: todayValues.length,
      todayCompleted,
      todayRate: `${todayValues.length > 0 ? Math.round((todayCompleted / todayValues.length) * 100) : 0}%`,
    };
  }

  async runEscalationChain(id: string, actorId?: string) {
    const tenantId = currentTenantId();
    const existing = await this.prisma.criticalValue.findFirst({
      where: { id, tenantId },
    });
    if (!existing) throw new NotFoundException(`CriticalValue ${id} not found`);
    // [v3.0.6.11-104 Wave 1B] 状态机门禁: 升级走合法流转表, 不得重开已闭环危急值
    this.assertCriticalTransition(String(existing.state), "ESCALATED", id);
    const now = new Date();
    return this.prisma.criticalValue.update({
      where: { id, tenantId },
      data: {
        state: "ESCALATED",
        notifiedAt: existing.notifiedAt ?? now,
        notifiedBy: existing.notifiedBy ?? (actorId?.trim() || "unknown"),
      },
    });
  }

  /**
   * 5 步工作流记录:从 criticalValue + criticalValueNotification 聚合。
   * 步骤: 发现(0) → 电话通知(1) → 临床确认(2) → 临床回执(3) → 闭环完成(4, currentStep=5)
   */
  async getValue5StepList() {
    const [values, notifications] = await Promise.all([
      this.prisma.criticalValue.findMany({
        where: { tenantId: currentTenantId() },
        orderBy: { createdAt: "desc" },
        take: 200,
      }),
      this.prisma.criticalValueNotification.findMany({
        where: { tenantId: currentTenantId() },
        orderBy: { triggeredAt: "desc" },
        take: 2000,
      }),
    ]);
    const notifByCritical = new Map<
      string,
      Array<{
        channel: string;
        status: string;
        triggeredAt: Date;
        recipientPhone: string;
      }>
    >();
    for (const n of notifications) {
      const arr = notifByCritical.get(n.criticalId) ?? [];
      arr.push(n);
      notifByCritical.set(n.criticalId, arr);
    }
    let nameByExam = new Map<string, string>();
    const examIds = values
      .map((v) => v.examId)
      .filter((x): x is string => Boolean(x));
    if (examIds.length > 0) {
      const exams = await this.prisma.exam.findMany({
        where: { id: { in: examIds }, tenantId: currentTenantId() },
      });
      const patientIds = [...new Set(exams.map((e) => e.patientId))];
      const patients =
        patientIds.length > 0
          ? await this.prisma.patient.findMany({
              where: { id: { in: patientIds }, tenantId: currentTenantId() },
            })
          : [];
      const nameById = new Map(patients.map((p) => [p.id, p.name]));
      nameByExam = new Map(
        exams.map((e) => [e.id, nameById.get(e.patientId) ?? ""]),
      );
    }
    const items = values.map((v) =>
      this.to5StepRecord(
        v,
        notifByCritical.get(v.id) ?? [],
        nameByExam.get(v.examId ?? "") ?? "",
      ),
    );
    return { items, total: items.length };
  }

  private to5StepRecord(v: any, notifications: any[], patientName: string) {
    const state = String(v.state ?? "");
    const cancelled = state === "CANCELLED";
    let currentStep = 0;
    if (state === "NOTIFIED") currentStep = 1;
    else if (state === "VOICE_CALLED" || state === "ESCALATED") currentStep = 2;
    else if (state === "ACKNOWLEDGED") currentStep = 3;
    else if (state === "RECEIPTED") currentStep = 4;
    else if (state === "RESOLVED" || state === "CLOSED_LOOP") currentStep = 5;
    else if (cancelled) {
      // [v3.0.6.17-4] 作废≠闭环: 按已留痕步骤展示, 不得计为第 5 步完成
      if (v.confirmedAt) currentStep = 4;
      else if (v.ackedAt) currentStep = 3;
      else if (v.voiceCalledAt || v.notifiedAt) currentStep = 2;
    }
    const fmt = (d?: Date | string | null) =>
      d ? new Date(d).toLocaleString("zh-CN", { hour12: false }) : undefined;
    const deliveryNotif =
      notifications.find(
        (n) => n.status === "SUCCESS" || n.status === "SENT",
      ) ?? notifications[0];
    return {
      id: v.id,
      patientName: patientName || "未知患者",
      finding: v.description || "危急值",
      severity: SEVERITY_LABEL[v.severity] ?? String(v.severity),
      currentStep,
      cancelled,
      statusLabel: cancelled ? "已作废" : undefined,
      steps: {
        discovered: { done: true, time: fmt(v.createdAt), user: "放射科" },
        voiceCall: {
          done: currentStep >= 2,
          time: fmt(v.voiceCalledAt ?? v.notifiedAt),
          user: v.voiceCalledBy ?? v.notifiedBy ?? undefined,
          phone: deliveryNotif?.recipientPhone ?? undefined,
        },
        acknowledged: {
          done: currentStep >= 3,
          time: fmt(v.ackedAt),
          user: v.ackedBy ?? undefined,
        },
        receipted: {
          done: currentStep >= 4,
          time: fmt(v.confirmedAt),
          user: v.confirmedBy ?? v.receivedBy ?? undefined,
          comment: v.confirmedComment ?? v.receiveNote ?? undefined,
          readBackText: v.readBackText ?? undefined,
          readBackBy: v.readBackBy ?? undefined,
        },
        closed: {
          done: !cancelled && currentStep >= 5,
          time: fmt(v.closedAt ?? v.resolvedAt),
          user: v.closedBy ?? v.resolvedBy ?? undefined,
        },
      },
    };
  }

  /**
   * [v3.0.6.18-3] 真实投递: 每通道独立尝试并返回网关结果, 无配置/网关错误一律 FAILED。
   *  - APP / SYSTEM → 站内 WebSocket 推送 (成功记为 SENT, channel: IN_APP)
   *  - SMS / PHONE / WECHAT / DINGTALK / EMAIL → 对应 *_GATEWAY_URL 真实 HTTP POST
   *  - critical_channel_<CHANNEL> = { enabled: false } → FAILED (CHANNEL_DISABLED)
   */
  private async deliverCriticalChannel(
    channel: string,
    context: {
      criticalId: string;
      phone?: string;
      content: string;
      patientName: string;
      category: string;
      finding: string;
    },
  ): Promise<GatewayResult> {
    const normalized = channel.toUpperCase();
    if (!(await this.channelEnabled(normalized))) {
      return {
        status: "FAILED",
        channel: normalized,
        failureReason: "CHANNEL_DISABLED",
      };
    }
    if (normalized === "APP" || normalized === "SYSTEM") {
      try {
        this.gateway.push("*", {
          event: "notify",
          type: "CRITICAL",
          action: "in-app",
          title: "危急值站内通知",
          content: context.content,
          notification: {
            criticalId: context.criticalId,
            patientName: context.patientName,
            category: context.category,
            finding: context.finding,
            channel: "IN_APP",
          },
          timestamp: Date.now(),
        });
        return { status: "SENT", channel: "IN_APP" };
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        return {
          status: "FAILED",
          channel: "IN_APP",
          failureReason: `IN_APP_PUSH_FAILED: ${message}`,
        };
      }
    }
    return sendChannelViaGateway(normalized, {
      to: context.phone ?? "",
      content: context.content,
      title: "危急值通知",
      metadata: {
        criticalId: context.criticalId,
        patientName: context.patientName,
        category: context.category,
        finding: context.finding,
      },
    });
  }

  private async channelEnabled(channel: string): Promise<boolean> {
    try {
      const cfg = await this.prisma.systemConfig.findUnique({
        where: { key: `critical_channel_${channel}` },
      });
      const value = (cfg?.value ?? {}) as { enabled?: boolean };
      return value.enabled !== false;
    } catch {
      return true;
    }
  }

  private async recordDeliveryResult(
    tenantId: string,
    criticalId: string,
    operator: string,
    result: GatewayResult,
  ): Promise<void> {
    try {
      const audit = (
        this.prisma as unknown as {
          auditLog?: { create?: (args: unknown) => Promise<unknown> };
        }
      ).auditLog;
      if (!audit?.create) return;
      await audit.create({
        data: {
          tenantId,
          userId: operator && operator !== "unknown" ? operator : null,
          action: "CRITICAL_NOTIFY",
          resource: "critical_notification",
          resourceId: criticalId,
          success: result.status === "SENT",
          detail: {
            channel: result.channel,
            status: result.status,
            messageId: result.messageId ?? null,
            failureReason: result.failureReason ?? null,
            providerResponse: result.providerResponse ?? null,
          },
        },
      });
    } catch {
      return;
    }
  }

  // ============ [v3.0.6.11-99 Wave 10D] 总览 / 30日趋势 / 科室维度 / 全流程时间线 ============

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

  /**
   * GET /criticals/overview — 危急值总览: 今日 / 未处置 / 超时 (30 分钟未闭环) / 严重度分布。
   * 数据源: criticalValue (createdAt/state/severity) 派生; 空数据 seed 回退。
   */
  async getOverview() {
    const where = { tenantId: currentTenantId() };
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const timeoutBefore = new Date(Date.now() - 30 * 60 * 1000);
    try {
      const [
        todayCount,
        unhandled,
        timeoutCount,
        bySeverityRows,
        byStateRows,
        responseValues,
        closedValues,
      ] = await Promise.all([
        this.prisma.criticalValue.count({
          where: { ...where, createdAt: { gte: start } },
        }),
        this.prisma.criticalValue.count({
          where: { ...where, state: { in: ["FOUND", "NOTIFIED"] } },
        }),
        this.prisma.criticalValue.count({
          where: {
            ...where,
            createdAt: { lte: timeoutBefore },
            state: {
              in: ["FOUND", "NOTIFIED", "VOICE_CALLED", "ACKNOWLEDGED"],
            },
          },
        }),
        this.prisma.criticalValue.groupBy({
          by: ["severity"],
          where,
          _count: { _all: true },
        }),
        this.prisma.criticalValue.groupBy({
          by: ["state"],
          where,
          _count: { _all: true },
        }),
        this.prisma.criticalValue.findMany({
          where: { ...where, ackedAt: { not: null } },
          select: { createdAt: true, ackedAt: true },
          take: 500,
        }),
        this.prisma.criticalValue.findMany({
          where: { ...where, closedAt: { not: null } },
          select: { createdAt: true, closedAt: true },
          take: 500,
        }),
      ]);
      const bySeverity: Record<string, number> = {};
      for (const g of bySeverityRows) bySeverity[g.severity] = g._count._all;
      const byState: Record<string, number> = {};
      for (const g of byStateRows) byState[g.state] = g._count._all;
      const total = Object.values(byState).reduce((a, b) => a + b, 0);
      const responseMin = responseValues
        .map((c) => (c.ackedAt!.getTime() - c.createdAt.getTime()) / 60000)
        .filter((m) => Number.isFinite(m) && m >= 0);
      const closeMin = closedValues
        .map((c) => (c.closedAt!.getTime() - c.createdAt.getTime()) / 60000)
        .filter((m) => Number.isFinite(m) && m >= 0);
      if (total === 0 && todayCount === 0) {
        return {
          source: "seed" as const,
          total: 18,
          todayCount: 3,
          unhandled: 5,
          timeoutCount: 2,
          avgResponseMin: 12,
          avgCloseMin: 86,
          bySeverity: { CRITICAL: 4, URGENT: 6, HIGH: 6, LOW: 2 },
          byState: {
            FOUND: 3,
            NOTIFIED: 2,
            ACKNOWLEDGED: 2,
            RECEIPTED: 1,
            RESOLVED: 7,
            CLOSED_LOOP: 3,
          },
        };
      }
      return {
        source: "db" as const,
        total,
        todayCount,
        unhandled,
        timeoutCount,
        avgResponseMin:
          responseMin.length > 0
            ? Math.round(
                responseMin.reduce((a, b) => a + b, 0) / responseMin.length,
              )
            : 0,
        avgCloseMin:
          closeMin.length > 0
            ? Math.round(closeMin.reduce((a, b) => a + b, 0) / closeMin.length)
            : 0,
        bySeverity,
        byState,
      };
    } catch (err) {
      this.logger.warn(
        `[Criticals] getOverview failed, fallback seed: ${(err as Error)?.message}`,
      );
      return {
        source: "seed" as const,
        total: 18,
        todayCount: 3,
        unhandled: 5,
        timeoutCount: 2,
        avgResponseMin: 12,
        avgCloseMin: 86,
        bySeverity: { CRITICAL: 4, URGENT: 6, HIGH: 6, LOW: 2 },
        byState: {
          FOUND: 3,
          NOTIFIED: 2,
          ACKNOWLEDGED: 2,
          RECEIPTED: 1,
          RESOLVED: 7,
          CLOSED_LOOP: 3,
        },
      };
    }
  }

  /**
   * GET /criticals/daily-trend — 近 30 日危急值趋势: 每日 发现/闭环 数。
   * 数据源: criticalValue createdAt / closedAt 分桶; 空数据 seed 回退。
   */
  async getDailyTrend(days = 30) {
    const n =
      Number.isFinite(days) && days > 0 && days <= 365 ? Math.floor(days) : 30;
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() - (n - 1));
    try {
      const [found, closed] = await Promise.all([
        this.prisma.criticalValue.findMany({
          where: { tenantId: currentTenantId(), createdAt: { gte: start } },
          select: { createdAt: true },
        }),
        this.prisma.criticalValue.findMany({
          where: { tenantId: currentTenantId(), closedAt: { gte: start } },
          select: { closedAt: true },
        }),
      ]);
      const dates = this.lastNDays(n);
      const foundMap = new Map<string, number>();
      const closedMap = new Map<string, number>();
      for (const c of found)
        foundMap.set(
          this.dateKey(c.createdAt),
          (foundMap.get(this.dateKey(c.createdAt)) ?? 0) + 1,
        );
      for (const c of closed)
        closedMap.set(
          this.dateKey(c.closedAt!),
          (closedMap.get(this.dateKey(c.closedAt!)) ?? 0) + 1,
        );
      const items = dates.map((date) => ({
        date,
        found: foundMap.get(date) ?? 0,
        closed: closedMap.get(date) ?? 0,
      }));
      if (items.reduce((a, i) => a + i.found, 0) === 0) {
        return {
          source: "seed" as const,
          items: dates.map((date, idx) => ({
            date,
            found: (idx * 3) % 6,
            closed: (idx * 2) % 5,
          })),
          total: n,
        };
      }
      return { source: "db" as const, items, total: n };
    } catch (err) {
      this.logger.warn(
        `[Criticals] getDailyTrend failed, fallback seed: ${(err as Error)?.message}`,
      );
      const dates = this.lastNDays(n);
      return {
        source: "seed" as const,
        items: dates.map((date, idx) => ({
          date,
          found: (idx * 3) % 6,
          closed: (idx * 2) % 5,
        })),
        total: n,
      };
    }
  }

  /**
   * GET /criticals/by-department — 科室维度: 按通知收件科室聚合危急值处理量。
   * 数据源: criticalValueNotification recipientDept 派生; 空数据 seed 回退。
   */
  async getByDepartment() {
    try {
      const notifications =
        await this.prisma.criticalValueNotification.findMany({
          where: { tenantId: currentTenantId() },
          select: {
            recipientDept: true,
            status: true,
            criticalId: true,
            escalated: true,
          },
          take: 5000,
        });
      const map = new Map<
        string,
        {
          department: string;
          total: number;
          success: number;
          pending: number;
          escalated: number;
        }
      >();
      for (const n of notifications) {
        const dept = n.recipientDept?.trim() || "未分配科室";
        const entry = map.get(dept) ?? {
          department: dept,
          total: 0,
          success: 0,
          pending: 0,
          escalated: 0,
        };
        entry.total += 1;
        if (n.status === "SUCCESS" || n.status === "SENT") entry.success += 1;
        else entry.pending += 1;
        if (n.escalated === true) entry.escalated += 1;
        map.set(dept, entry);
      }
      const items = [...map.values()]
        .map((e) => ({
          ...e,
          successRate:
            e.total > 0 ? Number(((e.success / e.total) * 100).toFixed(1)) : 0,
        }))
        .sort((a, b) => b.total - a.total);
      if (items.length === 0) {
        return {
          source: "seed" as const,
          items: [
            {
              department: "急诊科",
              total: 12,
              success: 11,
              pending: 1,
              escalated: 1,
              successRate: 91.7,
            },
            {
              department: "呼吸内科",
              total: 8,
              success: 8,
              pending: 0,
              escalated: 0,
              successRate: 100,
            },
            {
              department: "神经内科",
              total: 6,
              success: 5,
              pending: 1,
              escalated: 1,
              successRate: 83.3,
            },
            {
              department: "心内科",
              total: 5,
              success: 5,
              pending: 0,
              escalated: 0,
              successRate: 100,
            },
          ],
          total: 4,
        };
      }
      return { source: "db" as const, items, total: items.length };
    } catch (err) {
      this.logger.warn(
        `[Criticals] getByDepartment failed, fallback seed: ${(err as Error)?.message}`,
      );
      return {
        source: "seed" as const,
        items: [
          {
            department: "急诊科",
            total: 12,
            success: 11,
            pending: 1,
            escalated: 1,
            successRate: 91.7,
          },
          {
            department: "呼吸内科",
            total: 8,
            success: 8,
            pending: 0,
            escalated: 0,
            successRate: 100,
          },
        ],
        total: 2,
      };
    }
  }

  /**
   * GET /criticals/:id/timeline — 全流程时间线: 发现→通知→电话→确认→回执→解决→闭环。
   * 数据源: criticalValue 各时间字段 + criticalValueNotification 事件流。
   */
  async getTimeline(id: string) {
    const c = await this.prisma.criticalValue.findFirst({
      where: { id, tenantId: currentTenantId() },
    });
    if (!c) throw new NotFoundException(`CriticalValue ${id} not found`);
    type TLEvent = {
      type: string;
      label: string;
      timestamp: string;
      actor?: string;
      note?: string;
    };
    const events: TLEvent[] = [];
    const push = (
      type: string,
      label: string,
      ts?: Date | null,
      opts?: { actor?: string; note?: string },
    ) => {
      if (!ts) return;
      events.push({
        type,
        label,
        timestamp: ts.toISOString(),
        actor: opts?.actor,
        note: opts?.note,
      });
    };
    push("found", "危急值发现", c.createdAt, { note: c.description });
    push("voice-call", "电话通知", c.voiceCalledAt, {
      actor: c.voiceCalledBy ?? undefined,
    });
    push("acknowledged", "临床确认", c.ackedAt, {
      actor: c.ackedBy ?? undefined,
    });
    push("receipted", "临床回执", c.confirmedAt, {
      actor: c.confirmedBy ?? undefined,
      note: c.confirmedComment ?? undefined,
    });
    push("resolved", "解决", c.resolvedAt, {
      actor: c.resolvedBy ?? undefined,
    });
    push("closed", "闭环完成", c.closedAt ?? c.resolvedAt, {
      actor: c.closedBy ?? c.resolvedBy ?? undefined,
    });
    try {
      const notifications =
        await this.prisma.criticalValueNotification.findMany({
          where: { criticalId: id, tenantId: currentTenantId() },
          orderBy: { triggeredAt: "asc" },
          select: {
            channel: true,
            status: true,
            recipientName: true,
            recipientDept: true,
            triggeredAt: true,
          },
        });
      for (const n of notifications) {
        push("notification", `通知 ${n.channel}`, n.triggeredAt, {
          actor: `${n.recipientName} (${n.recipientDept})`,
          note: `状态: ${n.status}`,
        });
      }
    } catch {
      /* 通知表不可用不阻断 */
    }
    events.sort((a, b) => (a.timestamp < b.timestamp ? -1 : 1));
    const steps = {
      found: Boolean(c.createdAt),
      notified: [
        "NOTIFIED",
        "VOICE_CALLED",
        "ACKNOWLEDGED",
        "RECEIPTED",
        "RESOLVING",
        "RESOLVED",
        "CLOSED_LOOP",
      ].includes(c.state),
      voiceCalled: Boolean(c.voiceCalledAt),
      acknowledged: Boolean(c.ackedAt),
      receipted: Boolean(c.confirmedAt),
      // [v3.0.6.17-4] 作废不是闭环完成
      closed: ["RESOLVED", "CLOSED_LOOP"].includes(c.state),
      cancelled: c.state === "CANCELLED",
    };
    return {
      criticalId: id,
      state: c.state,
      severity: c.severity,
      steps,
      totalEvents: events.length,
      events,
    };
  }

  // ============ [v3.0.6.11-105 Wave 1B] 国标 13 类危急值字典 / 10 分钟 RQI 统计 ============

  /** GET /criticals/national-diagnoses — 返回国标 13 类危急值诊断字典 (编码 + 名称 + 是否国标) */
  getNationalDiagnoses(): NationalDiagnosisResponse {
    return {
      items: NATIONAL_CRITICAL_DIAGNOSES.map((d) => ({
        code: d.code,
        name: d.name,
        category: d.category,
        isNational: d.isNational,
      })),
      total: NATIONAL_CRITICAL_DIAGNOSES.length,
      nationalCount: NATIONAL_CRITICAL_COUNT,
      standard: "国标 13 类危急值诊断",
      generatedAt: new Date().toISOString(),
    };
  }

  /** 写入危急值记录补充字段 notifiedAt/notifiedBy/receivedBy/receiveNote (内存 overlay 回退) */
  patchCriticalNotification(
    id: string,
    patch: Partial<Omit<CriticalRqiOverlayRecord, "criticalId">>,
  ): CriticalRqiOverlayRecord {
    return recordCriticalNotification(id, patch);
  }

  /**
   * GET /criticals/rqi-stats?months= — 国标口径统计。
   * 10 分钟内通报完成率 = 发现→通报 ≤10min 的例数 ÷ 国标 13 类危急值总例数 ×100%。
   * 含分子/分母 + 明细清单可下钻 + 署名记录完整性统计; DB 不可用时 seed 回退。
   */
  async getRqiStats(months = 1): Promise<CriticalRqiStats> {
    const m =
      Number.isFinite(months) && months > 0 && months <= 24
        ? Math.floor(months)
        : 1;
    const windowStart = new Date();
    windowStart.setMonth(windowStart.getMonth() - m);
    const windowStartIso = windowStart.toISOString();

    let dbRows: any[] = [];
    let usedDb = false;
    try {
      dbRows = await this.prisma.criticalValue.findMany({
        where: { tenantId: currentTenantId(), createdAt: { gte: windowStart } },
        orderBy: { createdAt: "desc" },
        take: 2000,
      });
      usedDb = Array.isArray(dbRows) && dbRows.length > 0;
    } catch {
      usedDb = false;
    }

    const overlayRecords = [...criticalRqiOverlay.values()].filter(
      (r) => !r.foundAt || r.foundAt >= windowStartIso,
    );

    let merged: CriticalRqiOverlayRecord[];
    let source: "db" | "seed";
    if (usedDb) {
      source = "db";
      const overlayById = new Map(overlayRecords.map((r) => [r.criticalId, r]));
      const fromDb = dbRows.map((v) =>
        this.mergeRqiRow(v, overlayById.get(v.id)),
      );
      const dbIds = new Set(fromDb.map((r) => r.criticalId));
      merged = [
        ...fromDb,
        ...overlayRecords.filter((r) => !dbIds.has(r.criticalId)),
      ];
    } else {
      source = "seed";
      const map = new Map<string, CriticalRqiOverlayRecord>();
      for (const r of seedRqiRecords()) map.set(r.criticalId, r);
      for (const r of overlayRecords)
        map.set(r.criticalId, { ...(map.get(r.criticalId) ?? {}), ...r });
      merged = [...map.values()];
    }

    // [v3.0.6.17-4] 分母 = 全部国标相关危急值; 未归入国标字典的病例单列, 不静默丢弃
    const allDetails: CriticalRqiDetail[] = merged
      .map((r) => {
        const foundAt = r.foundAt ?? new Date().toISOString();
        const mins = notifyMinutes(foundAt, r.notifiedAt);
        return {
          criticalId: r.criticalId,
          patientId: r.patientId,
          patientName: r.patientName,
          diagnosisCode: r.diagnosisCode ?? "UNCLASSIFIED",
          diagnosisName: r.diagnosisName ?? "未分类",
          foundAt,
          notifiedAt: r.notifiedAt,
          notifiedBy: r.notifiedBy || undefined,
          receivedBy: r.receivedBy || undefined,
          receiveNote: r.receiveNote || undefined,
          notifyMinutes: mins,
          within10Min:
            mins !== undefined && mins <= NATIONAL_NOTIFY_DEADLINE_MIN,
          signatureComplete: !!(
            r.notifiedAt &&
            r.notifiedBy &&
            r.receivedBy &&
            r.receiveNote
          ),
        };
      })
      .sort((a, b) => b.foundAt.localeCompare(a.foundAt));
    const details = allDetails.filter((d) =>
      isNationalDiagnosisCode(d.diagnosisCode),
    );
    const unclassifiedCount = allDetails.length - details.length;

    const total = details.length;
    const within = details.filter((d) => d.within10Min).length;
    const completeCount = details.filter((d) => d.signatureComplete).length;
    return {
      months: m,
      windowStart: windowStartIso,
      standard: "国标 13 类危急值",
      deadlineMin: NATIONAL_NOTIFY_DEADLINE_MIN,
      source,
      nationalTotal: total,
      unclassifiedCount,
      within10MinCount: within,
      overdueCount: total - within,
      completionRate: total ? Math.round((within / total) * 1000) / 10 : 0,
      details,
      signatureIntegrity: {
        total,
        notifiedAtCount: details.filter((d) => !!d.notifiedAt).length,
        notifiedByCount: details.filter((d) => !!d.notifiedBy).length,
        receivedByCount: details.filter((d) => !!d.receivedBy).length,
        receiveNoteCount: details.filter((d) => !!d.receiveNote).length,
        completeCount,
        completenessRate: total
          ? Math.round((completeCount / total) * 1000) / 10
          : 0,
      },
    };
  }

  /** DB 行 → RQI 记录 (优先真实 DB 列, 内存 overlay 仅作 seed/演示回退) */
  private mergeRqiRow(
    v: any,
    overlay?: CriticalRqiOverlayRecord,
  ): CriticalRqiOverlayRecord {
    const description = String(v.description ?? "");
    const matched = matchNationalDiagnosis(description);
    return {
      criticalId: v.id,
      diagnosisCode: overlay?.diagnosisCode ?? matched?.code,
      diagnosisName: overlay?.diagnosisName ?? matched?.name,
      patientId: overlay?.patientId ?? v.patientId ?? undefined,
      patientName: overlay?.patientName,
      foundAt:
        overlay?.foundAt ??
        (v.createdAt ? new Date(v.createdAt).toISOString() : undefined),
      notifiedAt:
        (v.notifiedAt ? new Date(v.notifiedAt).toISOString() : undefined) ??
        (v.voiceCalledAt
          ? new Date(v.voiceCalledAt).toISOString()
          : undefined) ??
        overlay?.notifiedAt,
      notifiedBy:
        v.notifiedBy ?? v.voiceCalledBy ?? overlay?.notifiedBy ?? undefined,
      receivedBy:
        v.receivedBy ?? v.confirmedBy ?? overlay?.receivedBy ?? undefined,
      receiveNote:
        v.receiveNote ??
        v.confirmedComment ??
        overlay?.receiveNote ??
        undefined,
    };
  }
}
