import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
  ServiceUnavailableException,
} from "@nestjs/common";
import * as path from "node:path";
import { PrismaService } from "../prisma/prisma.service";
import { QueueService } from "../queue/queue.service";
import {
  createNoopGateway,
  NotificationsGateway,
} from "../notifications/notifications.gateway";
import { currentTenantId } from "../common/tenant/tenant-utils";
import { SystemConfigService } from "../system-storage/system-config.service";
import {
  batchExportStore,
  createBatchExportTaskId,
} from "../queue/batch-export.store";
// [v3.0.6.11-100 Wave2C (报告工作站 P3)] 报告→随访自动触发: 规则匹配 + FollowUpService 创建计划
import { matchFollowUpTriggerRules } from "../modules/followup/followup-trigger-rules";
import { FollowUpService } from "../modules/followup/followup.service";
// [v3.0.6.11-100 Wave 6A (D-4)] 报告→病灶追踪联动: GET /reports/:id/lesions 经 LesionTrackingService 查询
import { LesionTrackingService } from "../modules/lesion-tracking/lesion-tracking.service";
// [G005 Wave 8] 报告→危急值反向引用: 内存链接表 (criticals 模块导出, 与 batchExportStore 同风格直引)
import { criticalReportLinks } from "../criticals/criticals.service";
// [G005 W8-Report] 真实签名 / 内容版本快照 / 召回通知 / 分级审核 / 字段规范
import { ReportSigningService } from "../modules/report-sign-v2/report-signing.service";
import { ReportRevisionContentStore } from "./report-revision-content.store";
import { ReportRecallService } from "./report-recall.service";
import { ReviewTierService } from "../modules/report-rules/review-tier.service";
// [v3.0.6.13] 报告发布 → HIS ORU^R01 (Hl7Service 可选注入, 失败不阻塞)
import { Hl7Service } from "../hl7/hl7.service";
import {
  REPORT_FIELD_SPECS,
  assertReportFieldsValid,
  validateReportFields,
} from "./report-field-specs";
import type {
  SignatureContentSnapshot,
  SignatureVerification,
} from "../modules/report-sign-v2/report-signing.types";
import type {
  AuthorSeniority,
  ReviewTierInput,
  ReviewTierResolution,
} from "../modules/report-rules/review-tier.types";
import type { Prisma, ReportState, Report } from "@prisma/client";
import { Prisma as PrismaRuntime } from "@prisma/client";

// [v3.0.6.11-100 Wave 2B (报告-MIP/3D + 影像标注)] 报告关联影像标注
export type ReportImageAnnotationType = "arrow" | "circle" | "ruler" | "box";

export interface ReportImageAnnotationItem {
  id: string;
  type: ReportImageAnnotationType;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  label: string;
  color: string;
}

export interface SaveReportImageAnnotationsDto {
  studyUid?: string;
  seriesUid?: string;
  instanceUid?: string;
  annotations: ReportImageAnnotationItem[];
  imageBase64?: string;
}

export interface ReportImageAnnotationsRecord {
  reportId: string;
  studyUid: string;
  seriesUid: string;
  instanceUid: string;
  annotations: ReportImageAnnotationItem[];
  imageBase64: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
}

// [G005 Wave 8] 报告冷归档策略 (内存 + seed, 与 VNA lifecycle-policies 同风格)
export interface ReportArchivePolicy {
  enabled: boolean;
  archiveAfterDays: number;
  targetTier: "archive" | "cold";
  deleteSourceAfterDays: number | null;
  updatedAt: string;
}

export interface ReportArchivePolicyView extends ReportArchivePolicy {
  archivedCount: number;
  pendingCount: number;
}

export interface ReportArchiveTask {
  id: string;
  reportId: string;
  status: "archived" | "pending";
  targetTier: string;
  archivedAt: string;
  policyEnabled: boolean;
}

const iso = (offsetMin: number) =>
  new Date(Date.now() - offsetMin * 60_000).toISOString();

// [v3.0.6.11-100 Wave 6B (D-5)] 既往报告摘要: 常见诊断关键词库 (跨报告出现 ≥2 次聚合)
const PRIOR_SUMMARY_DIAG_KEYWORDS = [
  "结节",
  "磨玻璃影",
  "斑片影",
  "纤维化",
  "钙化",
  "占位",
  "囊肿",
  "气胸",
  "胸腔积液",
  "肺炎",
  "结核",
  "肿瘤",
  "淋巴结",
  "狭窄",
  "闭塞",
  "脑梗死",
  "出血",
  "水肿",
  "增生",
  "动脉瘤",
  "结石",
  "肝硬化",
  "骨质疏松",
  "骨折",
  "囊肿",
];

// [v3.0.6.11-103 Wave 13] 报告状态机门禁 (流程质量门禁):
//   主链: WRITING→SUBMITTED→INITIAL_REVIEW→FINAL_REVIEW/CO_SIGN_REVIEW→REVIEWED→SIGNING→SIGNED→PUBLISHED→ARCHIVED
//   退回: REJECTED→WRITING; 升级: ESCALATED→REVIEWED/REJECTED
//   禁止跳级: WRITING 必须先 SUBMITTED 才能进审; SUBMITTED/INITIAL_REVIEW 不可直达 REVIEWED (防跳转)
export const REPORT_TRANSITIONS: Record<ReportState, ReportState[]> = {
  PENDING_ASSIGNMENT: ["ASSIGNED", "WRITING"],
  ASSIGNED: ["WRITING", "REDISTRIBUTING"],
  WRITING: ["SUBMITTED", "REJECTED"],
  SUBMITTED: ["INITIAL_REVIEW", "REJECTED", "ESCALATED"],
  INITIAL_REVIEW: ["FINAL_REVIEW", "CO_SIGN_REVIEW", "REJECTED", "ESCALATED"],
  FINAL_REVIEW: ["CO_SIGN_REVIEW", "REVIEWED", "REJECTED", "ESCALATED"],
  CO_SIGN_REVIEW: ["REVIEWED", "REJECTED", "ESCALATED"],
  REVIEWED: ["SIGNING", "SIGNED", "REJECTED", "ESCALATED"],
  SIGNING: ["SIGNED", "REJECTED"],
  SIGNED: [
    "PUBLISHED",
    "AMENDING",
    "AMENDED",
    "RECTIFYING",
    "SUPPLEMENTING",
    "WITHDRAWN",
  ],
  // [v3.0.6.19] 删除 PUBLISHED → PUBLISHED 自环: 补发必须走 AMENDING/SUPPLEMENTING → 重新 SIGNED → PUBLISHED
  PUBLISHED: ["AMENDING", "AMENDED", "SUPPLEMENTING", "ARCHIVED", "WITHDRAWN"],
  AMENDING: ["AMENDED", "REJECTED"],
  AMENDED: ["SIGNED", "REJECTED", "WITHDRAWN"],
  REJECTED: ["WRITING"],
  WITHDRAWN: [],
  ESCALATED: ["REVIEWED", "REJECTED"],
  ARCHIVED: [],
  RECTIFYING: ["REVIEWED", "REJECTED"],
  SUPPLEMENTING: ["SUPPLEMENTED", "REJECTED"],
  // [v3.0.6.19] 补充后不得直接再次发布: 必须重新签署 (SUPPLEMENTED → SIGNED → PUBLISHED)
  SUPPLEMENTED: ["SIGNED", "REJECTED", "WITHDRAWN"],
  REDISTRIBUTING: ["ASSIGNED"],
};

/** [v3.0.6.19] 已签发/已发布等锁定态: 内容不可静默改写, 必须先进入 AMENDING 修订流程 */
export const REPORT_LOCKED_STATES: ReportState[] = [
  "REVIEWED",
  "SIGNING",
  "SIGNED",
  "PUBLISHED",
  "AMENDED",
  "SUPPLEMENTED",
  "ARCHIVED",
  "WITHDRAWN",
];

/** [v3.0.6.19] 进行中状态: 超时统计覆盖全部未终态 */
export const REPORT_ACTIVE_STATES: ReportState[] = [
  "PENDING_ASSIGNMENT",
  "ASSIGNED",
  "WRITING",
  "SUBMITTED",
  "INITIAL_REVIEW",
  "FINAL_REVIEW",
  "CO_SIGN_REVIEW",
  "REVIEWED",
  "SIGNING",
  "AMENDING",
  "AMENDED",
  "REJECTED",
  "ESCALATED",
  "RECTIFYING",
  "SUPPLEMENTING",
  "SUPPLEMENTED",
  "REDISTRIBUTING",
];

// [v3.0.6.11-95 Wave3B P1] exam 关联派生字段: Report 表无 modality/bodyPart/priority,
//   list 查询 include exam 后在 DTO 透出 (PublishPage/书写页展示用)
type ReportWithExam = Report & {
  patient?: { id: string; name: string; gender: string } | null;
  radiologist?: { id: string; fullName: string; role: string } | null;
  exam?: {
    id: string;
    modality: string;
    bodyPart: string;
    priority: string;
    accessionNumber: string;
  } | null;
};

function toReportDto(r: ReportWithExam) {
  return {
    id: r.id,
    reportId: r.id,
    patientId: r.patientId,
    patientName: r.patient?.name ?? "",
    examId: r.examId ?? "",
    modality: r.exam?.modality ?? "",
    bodyPart: r.exam?.bodyPart ?? "",
    priority: r.exam?.priority ?? "",
    accessionNumber: r.exam?.accessionNumber ?? "",
    status: r.state,
    findings: r.findings,
    // [v3.0.6.11-98 Wave 1A P0] 富文本 HTML 持久化透出
    htmlContent: r.htmlContent ?? "",
    diagnosis: r.diagnosis,
    impression: r.impression,
    recommendations: r.recommendations,
    conclusion: r.conclusion,
    createdTime: r.createdAt?.toISOString() ?? "",
    updatedTime: r.updatedAt?.toISOString() ?? "",
    doctorId: r.radiologistId ?? "",
    radiologistId: r.radiologistId,
    state: r.state,
    isCritical: r.isCritical,
    hasCriticalValue: r.isCritical,
    qualityScore: r.qualityScore,
    reviewerId: r.reviewerId,
    coSignerId: r.coSignerId,
    signedAt: r.signedAt?.toISOString() ?? null,
    signedById: r.signedById ?? null,
    reviewedAt: r.reviewedAt?.toISOString() ?? null,
    publishedAt: r.publishedAt?.toISOString() ?? null,
    rejectReason: r.rejectReason,
  };
}

@Injectable()
export class ReportsService {
  private readonly gateway: NotificationsGateway;
  private readonly logger = new Logger(ReportsService.name);

  // [G005 Wave 8] 报告冷归档: 策略 (内存 + seed) + 归档任务记录
  private readonly archivePolicy: ReportArchivePolicy = {
    enabled: true,
    archiveAfterDays: 365,
    targetTier: "archive",
    deleteSourceAfterDays: 90,
    updatedAt: new Date().toISOString(),
  };
  private readonly archiveTasks: ReportArchiveTask[] = [
    {
      id: "RAT-000001",
      reportId: "RPT-000001",
      status: "archived",
      targetTier: "archive",
      archivedAt: iso(60 * 24 * 30),
      policyEnabled: true,
    },
    {
      id: "RAT-000002",
      reportId: "RPT-000024",
      status: "archived",
      targetTier: "archive",
      archivedAt: iso(60 * 24 * 90),
      policyEnabled: true,
    },
    {
      id: "RAT-000003",
      reportId: "RPT-000085",
      status: "pending",
      targetTier: "archive",
      archivedAt: "",
      policyEnabled: true,
    },
  ];
  private archiveTaskSeq = 100;

  // [G005 W8-Report] 内容版本快照 (DB-less-safe); 未注入时自建 (单测构造兼容)
  private readonly revisions: ReportRevisionContentStore;

  constructor(
    private readonly prisma: PrismaService,
    private readonly queue: QueueService,
    private readonly systemConfig: SystemConfigService,
    gateway?: NotificationsGateway,
    // [v3.0.6.11-100 Wave2C P3] 报告→随访自动触发 (ReportsModule 导入 FollowUpModule), 可空 → 无依赖不阻塞
    private readonly followUp?: FollowUpService,
    // [v3.0.6.11-100 Wave 6A (D-4)] 报告→病灶追踪 (ReportsModule 导入 LesionTrackingModule), 可空 → 返回空列表不阻塞
    @Optional() private readonly lesionTracking?: LesionTrackingService,
    // [G005 W8-Report] 真实签名服务 (ReportsModule 导入 ReportSignV2Module), 可空
    @Optional() private readonly signing?: ReportSigningService,
    // [G005 W8-Report] 内容版本快照 store (可注入以便共享; 缺省自建)
    @Optional() revisionContent?: ReportRevisionContentStore,
    // [G005 W8-Report] 召回通知服务, 可空
    @Optional() private readonly recallService?: ReportRecallService,
    // [G005 W8-Report] 分级审核规则引擎, 可空
    @Optional() private readonly reviewTierService?: ReviewTierService,
    // [v3.0.6.13] 报告发布 → HIS ORU^R01 (ReportsModule 导入 Hl7Module), 可空
    @Optional() private readonly hl7?: Hl7Service,
  ) {
    this.gateway = gateway ?? createNoopGateway();
    this.revisions =
      revisionContent ?? new ReportRevisionContentStore(this.prisma);
  }

  /** 从 Report 记录构造签名内容快照 */
  private toSignatureContent(
    r: ReportWithExam | Report,
  ): SignatureContentSnapshot {
    return {
      findings: (r as Report).findings ?? "",
      impression: (r as Report).impression ?? "",
      conclusion: (r as Report).conclusion ?? "",
      diagnosis: (r as Report).diagnosis ?? "",
      recommendations: (r as Report).recommendations ?? "",
      qualityScore: (r as Report).qualityScore ?? null,
      version: (r as Report).version ?? 0,
    };
  }

  // ══════════════════════════════════════════════════════════════════════
  // [v3.0.6.11-100 Wave2C (报告工作站 P3)] 报告→随访自动触发 (PUBLISHED 后置钩子)
  // 根据 impression/findings/conclusion 关键词匹配 followup-trigger-rules:
  //   mode=auto → 调 followup.service 自动创建随访计划 + auditLog 审计
  //   mode=hint (默认) → 不自动创建, 前端书写页「建议随访」卡片提示 (仅提示)
  // [v3.0.6.11-103 Wave 13] 触发点强化: SUBMITTED → PUBLISHED (报告发布后按规则自动创建)
  // ══════════════════════════════════════════════════════════════════════
  private async maybeTriggerFollowUp(
    report: Report,
    actorId: string,
  ): Promise<void> {
    if (!this.followUp) return;
    try {
      const mode = (
        await this.systemConfig.getString("followup_auto_trigger_mode", "hint")
      ).toLowerCase();
      if (mode !== "auto") return; // 仅提示模式: 不自动创建 (前端 FollowupAutoBookPanel 展示建议)
      const text = [
        report.impression ?? "",
        report.conclusion ?? "",
        report.findings ?? "",
      ].join("\n");
      const matches = matchFollowUpTriggerRules(text);
      if (matches.length === 0) return;
      const patientName =
        (report as unknown as { patient?: { name?: string } }).patient?.name ??
        "";
      const res = await this.followUp.createFollowUpFromReport({
        reportId: report.id,
        patientId: report.patientId,
        patientName,
        examId: report.examId ?? undefined,
        planDate: new Date().toISOString().slice(0, 10),
        matches,
      });
      this.logger.log(
        `[FollowUpTrigger] report ${report.id} matched ${res.matched.join(",")}, created ${res.created} plans (mode=auto)`,
      );
      try {
        await this.prisma.auditLog.create({
          data: {
            tenantId: currentTenantId(),
            userId: actorId,
            action: "FOLLOWUP_TRIGGER",
            resource: "report",
            resourceId: report.id,
            detail: {
              matched: res.matched,
              created: res.created,
              mode,
            } as Prisma.InputJsonValue,
            success: true,
          },
        });
      } catch (err) {
        this.logger.warn(
          `[FollowUpTrigger] audit write failed: ${(err as Error).message}`,
        );
      }
    } catch (err) {
      // 自动触发失败不阻塞状态流转 (仅告警)
      this.logger.warn(
        `[FollowUpTrigger] auto trigger failed for report ${report.id}: ${(err as Error).message}`,
      );
    }
  }

  async list(params: {
    skip?: number;
    take?: number;
    states?: ReportState[];
    modality?: string;
    priority?: string;
    patientId?: string;
    doctorId?: string;
    keyword?: string;
  }) {
    const { skip = 0, states } = params;
    // [v3.0.6.11-79] 默认分页大小读取 admin config default_page_size, 未配置回退 20
    const take =
      params.take ??
      (await this.systemConfig.getNumber("default_page_size", 20));
    const where: any = { tenantId: currentTenantId() };
    // [v3.0.6.11-95 Wave3B P1] list 筛选: 状态数组 / 患者 / 报告医生 (直连字段)
    if (states?.length)
      where.state = states.length === 1 ? states[0] : { in: states };
    if (params.patientId) where.patientId = params.patientId;
    if (params.doctorId) where.radiologistId = params.doctorId;
    // modality/priority 不在 Report 表 → 经 exam 关联派生
    const examFilter: any = {};
    if (params.modality) examFilter.modality = params.modality;
    if (params.priority) examFilter.priority = params.priority;
    if (Object.keys(examFilter).length > 0) where.exam = { is: examFilter };
    // keyword: 模糊匹配患者姓名 / 检查号 (accessionNumber)
    if (params.keyword) {
      where.AND = [
        {
          OR: [
            { patient: { name: { contains: params.keyword } } },
            { exam: { is: { accessionNumber: { contains: params.keyword } } } },
          ],
        },
      ];
    }
    const [items, total] = await Promise.all([
      this.prisma.report.findMany({
        skip,
        take,
        where,
        include: {
          patient: { select: { id: true, name: true, gender: true } },
          exam: {
            select: {
              id: true,
              modality: true,
              bodyPart: true,
              priority: true,
              accessionNumber: true,
            },
          },
        },
        orderBy: { updatedAt: "desc" },
      }),
      this.prisma.report.count({ where }),
    ]);
    return { items: items.map(toReportDto), total, skip, take };
  }

  async get(id: string) {
    const r = await this.prisma.report.findFirst({
      where: { id, tenantId: currentTenantId() },
      include: {
        patient: true,
        radiologist: { select: { id: true, fullName: true, role: true } },
        revisions: { orderBy: { createdAt: "desc" } },
      },
    });
    if (!r) throw new NotFoundException(`Report ${id} not found`);
    return toReportDto(r as any);
  }

  // [v3.0.6.11-100 Wave 6A (D-4)] 报告关联病灶列表 (GET /reports/:id/lesions)
  // 按 reportId 查 from-report 自动创建的病灶记录
  async getReportLesions(id: string) {
    const r = await this.prisma.report.findUnique({
      where: { id, tenantId: currentTenantId() },
    });
    if (!r) throw new NotFoundException(`Report ${id} not found`);
    if (!this.lesionTracking) return { reportId: id, items: [] };
    return this.lesionTracking.listByReport(id);
  }

  async create(dto: {
    patientId: string;
    examId?: string;
    radiologistId?: string;
    findings: string;
    conclusion: string;
    htmlContent?: string;
  }) {
    // [v3.0.6.19] isCritical 由服务端派生 (关联检查存在危急值), 客户端 schema 不接受该字段
    const isCritical = await this.examHasCritical(dto.examId);
    const r = await this.prisma.report.create({
      data: {
        patientId: dto.patientId,
        examId: dto.examId,
        radiologistId: dto.radiologistId,
        findings: dto.findings,
        htmlContent: dto.htmlContent ?? "",
        conclusion: dto.conclusion,
        isCritical,
        state: "PENDING_ASSIGNMENT",
        tenantId: currentTenantId(),
      },
      include: { patient: { select: { id: true, name: true, gender: true } } },
    });
    return toReportDto(r);
  }

  async update(
    id: string,
    dto: {
      findings?: string;
      conclusion?: string;
      htmlContent?: string;
      reason?: string;
    },
    actorId: string,
  ) {
    const { findings, conclusion, htmlContent, reason } = dto;
    if (!actorId?.trim() || actorId === "unknown") {
      throw new BadRequestException("actorId is required for report update");
    }
    const tenantId = currentTenantId();
    const actor = await this.loadActor(actorId);
    return this.prisma.$transaction(async (tx) => {
      const current = await tx.report.findUnique({ where: { id, tenantId } });
      if (!current) throw new NotFoundException(`Report ${id} not found`);
      this.assertReportEditable(current, "直接修改内容");
      this.assertReportWriteAccess(current, actorId, actor);
      try {
        const r = await tx.report.update({
          where: { id, version: current.version, tenantId },
          data: {
            ...(findings !== undefined ? { findings } : {}),
            ...(conclusion !== undefined ? { conclusion } : {}),
            ...(htmlContent !== undefined ? { htmlContent } : {}),
            version: { increment: 1 },
          },
          include: {
            patient: { select: { id: true, name: true, gender: true } },
          },
        });
        // [G005 W8-Report] 内容版本快照: 每次编辑追加一条, 供 /reports/:id/revisions[/diff]
        const prev = await this.revisions.latest(id);
        await this.revisions.append({
          reportId: id,
          findings: r.findings ?? current.findings ?? "",
          impression: r.impression ?? current.impression ?? "",
          conclusion: r.conclusion ?? current.conclusion ?? "",
          diagnosis: r.diagnosis ?? current.diagnosis ?? "",
          recommendations: r.recommendations ?? current.recommendations ?? "",
          qualityScore: (r.qualityScore ?? current.qualityScore ?? null) as
            number | null,
          actorId,
          fromState: current.state,
          toState: current.state,
          reason:
            reason?.trim() || `内容修订 v${(prev?.versionNumber ?? 0) + 1}`,
        });
        return toReportDto(r);
      } catch (error: any) {
        if (error?.code === "P2025")
          throw new ConflictException("版本冲突：该报告已被其他用户修改");
        throw error;
      }
    });
  }

  /** [v3.0.6.19] 锁定态禁止静默改写: 必须走 AMENDING 修订流程 (原因 + actor 记入修订) */
  private assertReportEditable(
    report: { id: string; state: ReportState },
    action: string,
  ): void {
    if (REPORT_LOCKED_STATES.includes(report.state)) {
      throw new ConflictException(
        `REPORT_LOCKED: 报告 ${report.id} 当前状态 ${report.state} 不可${action}, 请先进入 AMENDING 修订流程并重新签名`,
      );
    }
  }

  /** [v3.0.6.20-1D] 内容写权限: 作者/被分配医生本人, 或 ADMIN/DIRECTOR */
  private assertReportWriteAccess(
    report: Pick<Report, "id" | "radiologistId">,
    actorId: string,
    actor: { role?: string | null } | null,
  ): void {
    const role = String(actor?.role ?? "").toUpperCase();
    if (role === "ADMIN" || role === "DIRECTOR") return;
    if (report.radiologistId && report.radiologistId === actorId) return;
    throw new ForbiddenException(
      `REPORT_FORBIDDEN: 无权修改报告 ${report.id} (仅作者/已分配医生/管理员/主任)`,
    );
  }

  async delete(id: string, reason: string, actorId: string) {
    if (!reason || !reason.trim()) {
      throw new BadRequestException("reason is required for report deletion");
    }
    if (!actorId || !actorId.trim()) {
      throw new BadRequestException("actorId is required for report deletion");
    }
    const existing = await this.prisma.report.findUnique({
      where: { id, tenantId: currentTenantId() },
    });
    if (!existing) throw new NotFoundException(`Report ${id} not found`);
    return this.prisma
      .$transaction(async (tx) => {
        const r = await tx.report.update({
          where: { id, tenantId: currentTenantId() },
          data: { state: "WITHDRAWN" },
          include: {
            patient: { select: { id: true, name: true, gender: true } },
          },
        });
        await tx.reportRevision.create({
          data: {
            reportId: id,
            actorId,
            fromState: existing.state,
            toState: "WITHDRAWN",
            reason,
            tenantId: currentTenantId(),
          },
        });
        // [G005 W8-Report] 撤回 = 召回: 作废签名 + 内容快照
        await this.signing?.supersede(id);
        await this.revisions.append({
          reportId: id,
          findings: existing.findings ?? "",
          impression: existing.impression ?? "",
          conclusion: existing.conclusion ?? "",
          diagnosis: existing.diagnosis ?? "",
          recommendations: existing.recommendations ?? "",
          qualityScore: existing.qualityScore ?? null,
          actorId,
          fromState: existing.state,
          toState: "WITHDRAWN",
          reason,
        });
        return toReportDto(r);
      })
      .then(async (dto) => {
        // [G005 W8-Report] 撤回/召回 → HL7 ORU(C) + 通知 + 回执落库
        try {
          await this.recallService?.recall(id, {
            reason,
            actorId,
            patientId: existing.patientId,
            reportSnapshot: {
              findings: existing.findings,
              conclusion: existing.conclusion,
              impression: existing.impression,
            },
          });
        } catch (e) {
          this.logger.warn(
            `[ReportRecall] delete→recall failed: ${(e as Error).message}`,
          );
        }
        return dto;
      });
  }

  async exportReport(
    id: string,
    format: string,
    userId: string,
  ): Promise<{ queued: true }> {
    const report = await this.prisma.report.findUnique({
      where: { id, tenantId: currentTenantId() },
    });
    if (!report) throw new NotFoundException("Report not found");
    await this.queue.addReportExport({ reportId: id, format, userId });
    return { queued: true };
  }

  /**
   * [v3.0.6.11-88 P0] 单报告导出状态: 从 Report 派生
   * - 有 EXPORT_COMPLETED 审计记录 → completed + fileUrl (export-files 下载端点)
   * - 无导出记录 → processing (ReportPage 轮询直至 completed)
   */
  async exportStatus(id: string) {
    const report = await this.prisma.report.findUnique({
      where: { id, tenantId: currentTenantId() },
    });
    if (!report) throw new NotFoundException(`Report ${id} not found`);
    const latest = await this.prisma.auditLog.findFirst({
      where: {
        action: "EXPORT_COMPLETED",
        resource: "report-export",
        resourceId: id,
      },
      orderBy: { createdAt: "desc" },
    });
    if (latest) {
      const detail = (latest.detail ?? {}) as { filePath?: string };
      const fileName = detail.filePath
        ? path.basename(detail.filePath)
        : `report-${id}.html`;
      return {
        status: "completed",
        exportedAt: latest.createdAt?.toISOString() ?? null,
        fileUrl: `/reports/export-files/${encodeURIComponent(fileName)}`,
      };
    }
    return { status: "processing" };
  }

  /** [W4-B] 批量报告导出: 创建任务 + 入队, 返回 taskId (前端轮询状态) */
  async createBatchExport(
    dto: { ids?: string[]; format?: string },
    userId: string,
  ) {
    const ids = (dto.ids ?? []).filter(
      (x) => typeof x === "string" && x.trim().length > 0,
    );
    if (ids.length === 0) throw new BadRequestException("ids is required");
    const format = (dto.format ?? "pdf").toLowerCase();
    const taskId = createBatchExportTaskId();
    const task = batchExportStore.create(taskId, ids.length, format);
    await this.queue.addBatchExport({ taskId, ids, format, userId });
    return { taskId, status: task.status, total: task.total, format };
  }

  async getBatchExport(taskId: string) {
    const task = batchExportStore.get(taskId);
    if (!task)
      throw new NotFoundException(`Batch export task ${taskId} not found`);
    return task;
  }

  /**
   * [SEC] 双签/双阅门禁: 危急报告 (isCritical) 或分级审核链解析为 dual-sign / dual-read 时,
   * 必须先走 CO_SIGN_REVIEW (第二签名) 才能进入 REVIEWED / SIGNED。
   * 分级规则引擎未注入时按 isCritical 兜底。
   * [v3.0.6.19] 传入作者真实资历 (User.seniority), 低资历规则 RT-AUTHOR-JR 才会生效。
   */
  private async requiresCoSignReview(report: Report): Promise<boolean> {
    if (report.isCritical) return true;
    if (!this.reviewTierService) return false;
    try {
      const exam = await this.prisma.exam
        .findFirst({ where: { id: report.examId ?? "" } })
        .catch(() => null);
      const authorSeniority = await this.getAuthorSeniority(report);
      const resolution = this.reviewTierService.resolve({
        reportId: report.id,
        modality: (exam as { modality?: string } | null)?.modality,
        isCritical: report.isCritical,
        authorSeniority,
        authorId: report.radiologistId ?? undefined,
      });
      return (
        resolution.requiredTier === "dual-sign" ||
        resolution.requiredTier === "dual-read"
      );
    } catch (err) {
      this.logger.warn(
        `[ReviewTier] resolve failed for report ${report.id}: ${(err as Error).message}`,
      );
      return false;
    }
  }

  /** [v3.0.6.19] 操作者档案 (角色/资历/姓名); DB 不可用时返回 null, 不阻塞既有流程 */
  private async loadActor(actorId: string): Promise<{
    id: string;
    fullName?: string | null;
    role?: string | null;
    seniority?: string | null;
    title?: string | null;
  } | null> {
    if (!actorId || actorId === "unknown") return null;
    try {
      return await this.prisma.user.findFirst({
        where: { id: actorId, tenantId: currentTenantId() },
        select: {
          id: true,
          fullName: true,
          role: true,
          seniority: true,
          title: true,
        },
      });
    } catch {
      return null;
    }
  }

  private normalizeSeniority(
    value: string | null | undefined,
  ): AuthorSeniority | undefined {
    return value && ["resident", "attending", "senior", "chief"].includes(value)
      ? (value as AuthorSeniority)
      : undefined;
  }

  /** 作者资历: 优先 User.seniority, 缺省按角色推断 (分级审核依赖) */
  private async getAuthorSeniority(
    report: Pick<Report, "radiologistId">,
  ): Promise<AuthorSeniority | undefined> {
    if (!report.radiologistId) return undefined;
    try {
      const u = await this.prisma.user.findFirst({
        where: { id: report.radiologistId, tenantId: currentTenantId() },
        select: { seniority: true, role: true },
      });
      const explicit = this.normalizeSeniority(u?.seniority);
      if (explicit) return explicit;
      if (u?.role === "DIRECTOR" || u?.role === "ADMIN") return "chief";
      if (u?.role === "DOCTOR") return "attending";
    } catch {
      // [v3.0.6.19] DB 不可用 → 无法判定资历
    }
    return undefined;
  }

  /** [v3.0.6.19] 报告是否已关联危急值 (DB 链接或内存链接表) */
  private async hasLinkedCritical(
    report: Pick<Report, "id" | "examId" | "isCritical">,
  ): Promise<boolean> {
    if (report.isCritical) return true;
    if ((criticalReportLinks.get(report.id) ?? []).length > 0) return true;
    if (!report.examId) return false;
    try {
      const critical = await (
        this.prisma as unknown as {
          criticalValue?: {
            findFirst?: (args: unknown) => Promise<{ id: string } | null>;
          };
        }
      ).criticalValue?.findFirst?.({
        where: {
          examId: report.examId,
          tenantId: currentTenantId(),
          state: { not: "CANCELLED" },
        },
        select: { id: true },
      });
      return Boolean(critical);
    } catch {
      return false;
    }
  }

  private async examHasCritical(examId?: string | null): Promise<boolean> {
    if (!examId) return false;
    try {
      const critical = await (
        this.prisma as unknown as {
          criticalValue?: {
            findFirst?: (args: unknown) => Promise<{ id: string } | null>;
          };
        }
      ).criticalValue?.findFirst?.({
        where: {
          examId,
          tenantId: currentTenantId(),
          state: { not: "CANCELLED" },
        },
        select: { id: true },
      });
      return Boolean(critical);
    } catch {
      return false;
    }
  }

  /**
   * [v3.0.6.19] 危急值关联报告 → 服务端置 Report.isCritical=true。
   * 供 criticals 模块在创建/转入危急值时调用 (也可由内部同步逻辑调用), 客户端不可指定。
   */
  async markCritical(
    reportId: string,
    actorId: string,
    criticalValueId?: string,
  ): Promise<{
    reportId: string;
    isCritical: boolean;
    changed: boolean;
    criticalValueId?: string;
  }> {
    const tenantId = currentTenantId();
    const report = await this.prisma.report.findFirst({
      where: { id: reportId, tenantId },
    });
    if (!report) throw new NotFoundException(`Report ${reportId} not found`);
    if (report.isCritical) {
      return { reportId, isCritical: true, changed: false, criticalValueId };
    }
    await this.prisma.report.update({
      where: { id: reportId, tenantId },
      data: { isCritical: true },
    });
    try {
      await this.prisma.auditLog.create({
        data: {
          tenantId,
          userId: actorId,
          action: "REPORT_CRITICAL_MARKED",
          resource: "report",
          resourceId: reportId,
          detail: { criticalValueId } as Prisma.InputJsonValue,
          success: true,
        },
      });
    } catch {
      // [v3.0.6.19] 审计失败不阻塞
    }
    this.gateway.emitWorklistRefresh();
    return { reportId, isCritical: true, changed: true, criticalValueId };
  }

  /** [v3.0.6.19] 角色/资历门禁: 技师不得签发; 住院医师不得终审; 报告人不得自审自签 */
  private assertActorAuthority(
    report: Report,
    to: ReportState,
    actorId: string,
    actor: { role?: string | null; seniority?: string | null } | null,
  ): void {
    const guarded: ReportState[] = ["REVIEWED", "SIGNED", "CO_SIGN_REVIEW"];
    if (!guarded.includes(to)) return;
    if (actor?.role === "TECHNICIAN") {
      throw new BadRequestException(
        `ROLE_FORBIDDEN: 技师不得执行 ${to} (报告签发/终审须医师完成)`,
      );
    }
    if (to === "REVIEWED") {
      if (actor && this.normalizeSeniority(actor.seniority) === "resident") {
        throw new BadRequestException(
          "SENIORITY_REQUIRED: 住院医师不得终审, 须由上级医师终核",
        );
      }
      if (report.radiologistId && report.radiologistId === actorId) {
        throw new BadRequestException(
          "SELF_REVIEW_FORBIDDEN: 报告人不得审核/双签自己的报告",
        );
      }
    }
  }

  /** [v3.0.6.19] 发布前必须存在与当前内容一致的有效电子签名 */
  private async assertSignatureValidForPublish(report: Report): Promise<void> {
    if (!this.signing) {
      throw new ServiceUnavailableException(
        "报告签署服务未启用 (SIGNING_DISABLED)",
      );
    }
    const verification = await this.signing.verifySignature(report.id, {
      content: this.toSignatureContent(report),
    });
    if (!verification.valid) {
      throw new BadRequestException(
        `SIGNATURE_REQUIRED: 报告发布前必须完成有效电子签名 (${verification.reasons.join("; ") || "无签名记录"})`,
      );
    }
  }

  /** [v3.0.6.19] 报告 SLA 小时数: 急诊 2h / 门诊 24h / 住院 48h (SystemConfig 可覆盖) */
  async slaHoursFor(report: {
    exam?: { priority?: string | null } | null;
    patient?: { type?: string | null } | null;
  }): Promise<number> {
    const priority = report.exam?.priority?.toUpperCase();
    const patientType = report.patient?.type;
    if (
      patientType === "EMERGENCY" ||
      priority === "STAT" ||
      priority === "URGENT"
    ) {
      return this.systemConfig.getNumber("report_sla_emergency_hours", 2);
    }
    if (patientType === "INPATIENT") {
      return this.systemConfig.getNumber("report_sla_inpatient_hours", 48);
    }
    return this.systemConfig.getNumber("report_sla_outpatient_hours", 24);
  }

  async transition(
    id: string,
    to: ReportState,
    actorId: string,
    reason?: string,
    qualityScore?: number,
  ) {
    // [v3.0.6.11-100 Wave2C P3] include patient → 随访触发取患者姓名
    const report = await this.prisma.report.findUnique({
      where: { id, tenantId: currentTenantId() },
      include: { patient: { select: { name: true } } },
    });
    if (!report) throw new NotFoundException(`Report ${id} not found`);
    const allowed = REPORT_TRANSITIONS[report.state] ?? [];
    if (!allowed.includes(to)) {
      throw new BadRequestException(
        `INVALID_TRANSITION: ${report.state} → ${to} 不允许`,
      );
    }
    if (to === "REJECTED" && !reason?.trim()) {
      throw new BadRequestException(
        "INVALID_TRANSITION: REJECTED 必须提供 reason",
      );
    }
    if (!actorId?.trim() || actorId === "unknown") {
      throw new BadRequestException(
        "actorId is required for report transition",
      );
    }
    const tenantId = currentTenantId();
    const entity = report as unknown as Report;
    // [v3.0.6.19] 角色/资历/作者门禁: 技师不得签发; 住院医师不得终审; 不得自审自签
    const actor = await this.loadActor(actorId);
    this.assertActorAuthority(entity, to, actorId, actor);
    // [v3.0.6.19] 危急标记以服务端关联为准 (危急值链接 → isCritical), 客户端不可指定
    const isCritical =
      entity.isCritical || (await this.hasLinkedCritical(entity));
    // [v3.0.6.19] 提交/签署前必填字段强校验
    if (to === "SUBMITTED" || to === "SIGNED") {
      // [v3.0.6.21-4A] 独立存储的结构化字段同样参与 field-specs 必填校验
      const storedFields =
        (await this.prisma.reportStructuredField?.findMany({
          where: { reportId: id, tenantId },
        })) ?? [];
      const structuredValues: Record<string, unknown> = {};
      for (const row of storedFields)
        structuredValues[row.fieldKey] = row.value;
      this.assertFieldsForSubmit({
        ...structuredValues,
        findings: entity.findings ?? "",
        conclusion: entity.conclusion ?? "",
        impression: entity.impression ?? "",
        diagnosis: entity.diagnosis ?? "",
        recommendations: entity.recommendations ?? "",
        qualityScore: entity.qualityScore ?? undefined,
      });
    }
    // [SEC] 双签/双阅门禁: 危急/双签报告未走 CO_SIGN_REVIEW 不得进入 REVIEWED/SIGNED
    if (
      (to === "REVIEWED" || to === "SIGNED") &&
      report.state !== "CO_SIGN_REVIEW" &&
      !report.coSignerId &&
      (isCritical ||
        (await this.requiresCoSignReview({ ...entity, isCritical })))
    ) {
      throw new BadRequestException(
        `CO_SIGN_REQUIRED: Report ${id} ${report.state} → ${to} 不允许 (危急/双签报告须先进入 CO_SIGN_REVIEW 完成第二签名)`,
      );
    }
    // [v3.0.6.19] 发布前必须存在有效签名 (防止改完内容绕过重签直接发布; 含发布时质控评分)
    if (to === "PUBLISHED" && this.signing) {
      await this.assertSignatureValidForPublish({
        ...entity,
        qualityScore: qualityScore ?? entity.qualityScore,
      } as Report);
    }
    // [v3.0.6.19] 签署先于状态落库: 签名失败必须抛错, 绝不置 SIGNED
    let signedAt: Date | undefined;
    if (to === "SIGNED") {
      if (!this.signing) {
        throw new ServiceUnavailableException(
          "报告签署服务未启用 (SIGNING_DISABLED)",
        );
      }
      const signature = await this.signing.signReport({
        reportId: id,
        content: this.toSignatureContent(entity),
        signedById: actorId,
        signerName: actor?.fullName ?? actorId,
      });
      signedAt = new Date(signature.signedAt);
    }
    const now = new Date();
    const data: Prisma.ReportUncheckedUpdateInput = { state: to };
    if (isCritical && !entity.isCritical) data.isCritical = true;
    switch (to) {
      case "SIGNED":
        data.signedAt = signedAt ?? now;
        data.signedById = actorId;
        break;
      case "REVIEWED":
        data.reviewedAt = now;
        data.reviewerId = actorId;
        break;
      case "REJECTED":
        data.rejectReason = reason;
        break;
      case "AMENDING":
        if (reason?.trim()) data.amendmentReason = reason.trim();
        break;
      case "AMENDED":
        data.rectificationCount = { increment: 1 };
        if (reason?.trim()) data.amendmentReason = reason;
        break;
      case "SUPPLEMENTING":
        data.supplementCount = { increment: 1 };
        break;
      case "PUBLISHED":
        data.publishedAt = now;
        // [G005 contract] 发布时持久化质控评分 (前端 reportApi.publish 随 transition body 传入)
        if (qualityScore !== undefined) data.qualityScore = qualityScore;
        break;
    }
    const dto = await this.prisma.$transaction(async (tx) => {
      const r = await tx.report.update({
        where: { id, tenantId },
        data,
        include: {
          patient: { select: { id: true, name: true, gender: true } },
        },
      });
      await tx.reportRevision.create({
        data: {
          reportId: id,
          actorId,
          fromState: report.state,
          toState: to,
          reason: reason ?? null,
          tenantId,
        },
      });
      return toReportDto(r);
    });
    // [G005 W8-Report] 状态流转内容快照 (含发布时质控评分); 版本号来自 DB 版本记录
    await this.revisions.append({
      reportId: id,
      findings: report.findings ?? "",
      impression: report.impression ?? "",
      conclusion: report.conclusion ?? "",
      diagnosis: report.diagnosis ?? "",
      recommendations: report.recommendations ?? "",
      qualityScore: (qualityScore ?? report.qualityScore ?? null) as
        number | null,
      actorId,
      fromState: report.state,
      toState: to,
      reason: reason ?? undefined,
    });
    // [v3.0.6.19] 修订/补发/撤回 → 作废旧签名; 新版本必须重新签名
    if (
      to === "AMENDING" ||
      to === "AMENDED" ||
      to === "RECTIFYING" ||
      to === "SUPPLEMENTING" ||
      to === "WITHDRAWN"
    ) {
      await this.signing?.supersede(id);
    }
    // W4-2: 报告状态变化 → 工作列表实时刷新; 签署/发布额外推送 notify
    this.gateway.emitWorklistRefresh();
    // [v3.0.6.11-100 Wave2C P3] 报告→随访自动触发 (auto 模式自动创建, 失败不阻塞)
    // [v3.0.6.11-103 Wave 13] 触发点从 SUBMITTED 强化为 PUBLISHED: 报告发布后按规则自动创建随访计划
    if (to === "PUBLISHED") {
      await this.maybeTriggerFollowUp(entity, actorId);
      // [v3.0.6.13] 报告发布 → 组装 ORU^R01 投递 HIS (MLLP/stub) + 记录 ACK; 失败不阻塞发布
      if (this.hl7) {
        try {
          await this.hl7.publishOruByReportId(
            id,
            (report as any).examId ?? undefined,
          );
        } catch (e) {
          this.logger.warn(
            `[HIS-ORU] publish ORU failed for report ${id}: ${(e as Error).message}`,
          );
        }
      }
    }
    if (to === "SIGNED" || to === "PUBLISHED") {
      this.gateway.push("*", {
        event: "notify",
        type: "REPORT",
        action: to === "SIGNED" ? "signed" : "published",
        title: to === "SIGNED" ? "报告已签署" : "报告已发布",
        content: `报告 ${id} 状态: ${report.state} → ${to}`,
        notification: {
          reportId: id,
          fromState: report.state,
          toState: to,
        },
        timestamp: Date.now(),
      });
    }
    return dto;
  }

  /**
   * [v3.0.6.11-95 Wave3B P1] 批量状态流转 (POST /reports/batch-transition):
   * 逐条校验过渡 (REPORT_TRANSITIONS), 单条失败不阻断其余;
   * 返回 { succeeded: [{ id, state }], failed: [{ id, message }] }
   */
  async batchTransition(
    ids: string[],
    to: ReportState,
    actorId: string,
    reason?: string,
  ) {
    const all = await this.prisma.report.findMany({
      where: { id: { in: ids }, tenantId: currentTenantId() },
      select: { id: true, state: true },
    });
    const stateById = new Map(all.map((r) => [r.id, r.state]));
    const succeeded: { id: string; state: string }[] = [];
    const failed: { id: string; message: string }[] = [];
    for (const id of ids) {
      const fromState = stateById.get(id);
      if (!fromState) {
        failed.push({ id, message: "报告不存在" });
        continue;
      }
      const allowed = REPORT_TRANSITIONS[fromState] ?? [];
      if (!allowed.includes(to)) {
        failed.push({
          id,
          message: `INVALID_TRANSITION: ${fromState} → ${to} 不允许`,
        });
        continue;
      }
      if (to === "REJECTED" && !reason?.trim()) {
        failed.push({
          id,
          message: "INVALID_TRANSITION: REJECTED 必须提供 reason",
        });
        continue;
      }
      try {
        await this.transition(id, to, actorId, reason);
        succeeded.push({ id, state: to });
      } catch (e: any) {
        failed.push({ id, message: e?.message ?? "流转失败" });
      }
    }
    return { succeeded, failed };
  }

  // ══════════════════════════════════════════════════════════════════════
  // [G005 Wave 8] 报告冷归档策略 + 归档执行
  // ══════════════════════════════════════════════════════════════════════

  /** GET /reports/archive-policy — 归档策略视图 (内存 seed: 启用/归档天数/目标层级/删除源副本天数 + 任务统计) */
  getArchivePolicy(): ReportArchivePolicyView {
    return {
      ...this.archivePolicy,
      archivedCount: this.archiveTasks.filter((t) => t.status === "archived")
        .length,
      pendingCount: this.archiveTasks.filter((t) => t.status === "pending")
        .length,
    };
  }

  /** PUT /reports/archive-policy — 更新归档策略 (内存持久, 校验字段合法性) */
  updateArchivePolicy(
    dto: Partial<ReportArchivePolicy>,
  ): ReportArchivePolicyView {
    if (dto.enabled !== undefined && typeof dto.enabled !== "boolean") {
      throw new BadRequestException("enabled 必须是布尔值");
    }
    if (dto.archiveAfterDays !== undefined) {
      const days = Number(dto.archiveAfterDays);
      if (!Number.isInteger(days) || days < 1 || days > 36500) {
        throw new BadRequestException("archiveAfterDays 必须是 1-36500 的整数");
      }
      this.archivePolicy.archiveAfterDays = days;
    }
    if (dto.targetTier !== undefined) {
      if (!["archive", "cold"].includes(dto.targetTier)) {
        throw new BadRequestException("targetTier 仅支持 archive|cold");
      }
      this.archivePolicy.targetTier = dto.targetTier;
    }
    if (dto.deleteSourceAfterDays !== undefined) {
      if (dto.deleteSourceAfterDays !== null) {
        const days = Number(dto.deleteSourceAfterDays);
        if (!Number.isInteger(days) || days < 1 || days > 36500) {
          throw new BadRequestException(
            "deleteSourceAfterDays 必须是 1-36500 的整数或 null",
          );
        }
      }
      this.archivePolicy.deleteSourceAfterDays = dto.deleteSourceAfterDays as
        number | null;
    }
    if (dto.enabled !== undefined) this.archivePolicy.enabled = dto.enabled;
    this.archivePolicy.updatedAt = new Date().toISOString();
    this.logger.log(
      `[ReportArchive] policy updated: ${JSON.stringify(this.archivePolicy)}`,
    );
    return this.getArchivePolicy();
  }

  /**
   * POST /reports/:id/archive — 冷归档单份报告。
   * 前置: 报告须为 PUBLISHED (REPORT_TRANSITIONS.PUBLISHED 含 ARCHIVED); 已归档幂等返回。
   * 落地: state→ARCHIVED + reportRevision + 归档任务记录 (内存) + auditLog。
   */
  async archive(
    id: string,
    actorId = "unknown",
  ): Promise<{
    id: string;
    state: string;
    archivedAt: string;
    task: ReportArchiveTask;
    alreadyArchived?: boolean;
  }> {
    const report = await this.prisma.report.findFirst({
      where: { id, tenantId: currentTenantId() },
    });
    if (!report) throw new NotFoundException(`Report ${id} not found`);
    if (report.state === "ARCHIVED") {
      return {
        id,
        state: "ARCHIVED",
        archivedAt: report.updatedAt?.toISOString() ?? new Date().toISOString(),
        alreadyArchived: true,
        task:
          this.archiveTasks.find((t) => t.reportId === id) ??
          this.makeArchiveTask(id),
      };
    }
    const allowed = REPORT_TRANSITIONS[report.state] ?? [];
    if (!allowed.includes("ARCHIVED")) {
      throw new BadRequestException(
        `INVALID_TRANSITION: ${report.state} → ARCHIVED 不允许 (仅已发布报告可归档)`,
      );
    }
    const archivedAt = new Date();
    const task = this.makeArchiveTask(id, archivedAt.toISOString());
    await this.prisma.$transaction(async (tx) => {
      await tx.report.update({
        where: { id, tenantId: currentTenantId() },
        data: { state: "ARCHIVED" },
      });
      await tx.reportRevision.create({
        data: {
          reportId: id,
          actorId,
          fromState: report.state,
          toState: "ARCHIVED",
          reason: "冷归档",
          tenantId: currentTenantId(),
        },
      });
    });
    try {
      await this.prisma.auditLog.create({
        data: {
          tenantId: currentTenantId(),
          userId: actorId,
          action: "REPORT_ARCHIVED",
          resource: "report",
          resourceId: id,
          detail: {
            targetTier: this.archivePolicy.targetTier,
            archiveAfterDays: this.archivePolicy.archiveAfterDays,
          } as Prisma.InputJsonValue,
          success: true,
        },
      });
    } catch {
      /* DB 不可用时跳过审计 */
    }
    this.gateway.emitWorklistRefresh();
    this.logger.log(
      `[ReportArchive] report ${id} archived (${this.archivePolicy.targetTier})`,
    );
    return {
      id,
      state: "ARCHIVED",
      archivedAt: archivedAt.toISOString(),
      task,
    };
  }

  /** 批量归档 (逐条校验, 单条失败不阻断) — 供批量工具栏使用 */
  async archiveMany(
    ids: string[],
    actorId = "unknown",
  ): Promise<{
    succeeded: Array<{ id: string }>;
    failed: Array<{ id: string; message: string }>;
  }> {
    const succeeded: Array<{ id: string }> = [];
    const failed: Array<{ id: string; message: string }> = [];
    for (const id of ids) {
      try {
        await this.archive(id, actorId);
        succeeded.push({ id });
      } catch (e: any) {
        failed.push({ id, message: e?.message ?? "归档失败" });
      }
    }
    return { succeeded, failed };
  }

  private makeArchiveTask(
    reportId: string,
    archivedAt = "",
  ): ReportArchiveTask {
    const task: ReportArchiveTask = {
      id: `RAT-${String(++this.archiveTaskSeq).padStart(6, "0")}`,
      reportId,
      status: "archived",
      targetTier: this.archivePolicy.targetTier,
      archivedAt,
      policyEnabled: this.archivePolicy.enabled,
    };
    this.archiveTasks.unshift(task);
    return task;
  }

  /**
   * [G005 W8-Report] 版本对比: 优先使用内容版本快照 (真实前后差异), 无快照时回退状态迁移 diff。
   */
  async diff(id: string) {
    const report = await this.prisma.report.findFirst({
      where: { id, tenantId: currentTenantId() },
    });
    if (!report) throw new NotFoundException(`Report ${id} not found`);
    const snapshotDiff = await this.revisions.diff(id);
    if (snapshotDiff && snapshotDiff.before) {
      return {
        source: "snapshot" as const,
        oldVersion: snapshotDiff.before
          ? {
              findings: snapshotDiff.before.findings,
              conclusion: snapshotDiff.before.conclusion,
              state: snapshotDiff.before.fromState,
              versionNumber: snapshotDiff.before.versionNumber,
            }
          : null,
        newVersion: {
          findings: snapshotDiff.after.findings,
          conclusion: snapshotDiff.after.conclusion,
          state: snapshotDiff.after.toState,
          versionNumber: snapshotDiff.after.versionNumber,
        },
        changes: snapshotDiff.changedFields.map((f) => `${f} changed`),
        changedFields: snapshotDiff.changedFields,
        fields: snapshotDiff.fields,
      };
    }
    const dbRevisions = await this.prisma.reportRevision.findMany({
      where: { reportId: id },
      orderBy: { createdAt: "desc" },
      take: 2,
    });
    const oldVersion = dbRevisions.length >= 2 ? dbRevisions[1] : null;
    const newVersion = dbRevisions.length >= 1 ? dbRevisions[0] : null;
    const changes: string[] = [];
    if (
      oldVersion &&
      newVersion &&
      oldVersion.fromState !== newVersion.fromState
    ) {
      changes.push(`State: ${oldVersion.fromState} → ${newVersion.fromState}`);
    }
    return {
      source: "state" as const,
      oldVersion: oldVersion
        ? { findings: "", conclusion: "", state: oldVersion.fromState }
        : null,
      newVersion: newVersion
        ? { findings: "", conclusion: "", state: newVersion.toState }
        : null,
      changes,
      changedFields:
        oldVersion &&
        newVersion &&
        oldVersion.fromState !== newVersion.fromState
          ? ["state"]
          : [],
      fields: [],
    };
  }

  // ══════════════════════════════════════════════════════════════════════
  // [G005 W8-Report] 内容版本修订 / 签名 / 分级审核 / 字段规范 / 召回
  // ══════════════════════════════════════════════════════════════════════

  /** GET /reports/:id/revisions — 内容版本快照列表 (含变更字段) */
  async listRevisionContents(id: string): Promise<{
    reportId: string;
    total: number;
    data: Awaited<ReturnType<ReportRevisionContentStore["list"]>>;
  }> {
    const report = await this.prisma.report.findFirst({
      where: { id, tenantId: currentTenantId() },
    });
    if (!report) throw new NotFoundException(`Report ${id} not found`);
    const data = await this.revisions.list(id);
    return { reportId: id, total: data.length, data };
  }

  /** GET /reports/:id/revisions/:versionId/diff — 指定版本相对前一版本的内容差异 */
  async revisionContentDiff(id: string, versionId: string) {
    const report = await this.prisma.report.findFirst({
      where: { id, tenantId: currentTenantId() },
    });
    if (!report) throw new NotFoundException(`Report ${id} not found`);
    const diff = await this.revisions.diff(id, versionId);
    if (!diff)
      throw new NotFoundException(
        `报告 ${id} 的版本 ${versionId} 不存在或无对比基准`,
      );
    return diff;
  }

  /** GET /reports/:id/signature — 最新数据签名 (含算法/摘要/证书/TSA) */
  async getSignature(id: string) {
    const report = await this.prisma.report.findFirst({
      where: { id, tenantId: currentTenantId() },
    });
    if (!report) throw new NotFoundException(`Report ${id} not found`);
    const signature = this.signing ? await this.signing.getSignature(id) : null;
    const history = this.signing ? await this.signing.listSignatures(id) : [];
    return { reportId: id, signed: Boolean(signature), signature, history };
  }

  /**
   * [v3.0.6.16-7] POST /reports/:id/signature — 创建数据签名。
   *
   * 背景: 前端 `reportApi.recordSignature` 一直 POST 此路径, 后端只有
   * `@Get(':id/signature')` —— 生产 405/404 (演示由 MSW 兜底)。契约门禁
   * 修复后显形。实现直接复用既有的签署机制 (`signing.signReport`), 不新造逻辑。
   * [v3.0.6.19] 客户端不可覆盖 content: 摘要只由数据库当前报告内容计算。
   */
  async recordSignature(
    id: string,
    _body: {
      signerName?: string;
      algorithm?: string;
      content?: Partial<SignatureContentSnapshot>;
    },
    actorId?: string,
  ) {
    const report = await this.prisma.report.findFirst({
      where: { id, tenantId: currentTenantId() },
    });
    if (!report) throw new NotFoundException(`Report ${id} not found`);
    if (!actorId?.trim() || actorId === "unknown") {
      throw new BadRequestException(
        "actorId is required for report signature (JWT)",
      );
    }
    if (
      ["SIGNED", "PUBLISHED", "ARCHIVED", "WITHDRAWN"].includes(report.state)
    ) {
      throw new ConflictException(
        `REPORT_LOCKED: 报告 ${id} 当前状态 ${report.state} 不可追加签名, 请先进入 AMENDING 修订流程`,
      );
    }
    if (!this.signing) {
      throw new ServiceUnavailableException(
        "报告签署服务未启用 (SIGNING_DISABLED)",
      );
    }
    const actor = await this.loadActor(actorId);
    if (actor?.role === "TECHNICIAN") {
      throw new BadRequestException(
        "ROLE_FORBIDDEN: 技师不得签发报告 (须医师完成)",
      );
    }
    const signature = await this.signing.signReport({
      reportId: id,
      // [SEC] 摘要内容只取数据库当前报告, 忽略客户端传入的 content/signerName/algorithm
      content: this.toSignatureContent(report),
      signedById: actorId,
      signerName: actor?.fullName ?? actorId,
    });
    return {
      reportId: id,
      signature,
      history: await this.signing.listSignatures(id),
    };
  }

  /** POST /reports/:id/verify-signature — 验签 (证书/CRL/摘要/签名/TSA) */
  async verifySignature(
    id: string,
    body: { content?: Partial<SignatureContentSnapshot>; signatureId?: string },
  ): Promise<SignatureVerification> {
    const report = await this.prisma.report.findFirst({
      where: { id, tenantId: currentTenantId() },
    });
    if (!report) throw new NotFoundException(`Report ${id} not found`);
    const current = this.toSignatureContent(report);
    const content: SignatureContentSnapshot | undefined = body.content
      ? {
          findings: body.content.findings ?? current.findings,
          impression: body.content.impression ?? current.impression,
          conclusion: body.content.conclusion ?? current.conclusion,
          diagnosis: body.content.diagnosis ?? current.diagnosis,
          recommendations:
            body.content.recommendations ?? current.recommendations,
          qualityScore: body.content.qualityScore ?? current.qualityScore,
          version: body.content.version ?? current.version,
        }
      : current;
    const fallback: SignatureVerification = {
      valid: false,
      reportId: id,
      signatureId: null,
      algorithm: null,
      reasons: ["SIGNING_SERVICE_UNAVAILABLE: 签名服务未启用"],
      digestMatch: false,
      signatureMatch: false,
      certificateValid: false,
      notRevoked: false,
      tsaValid: false,
      certificate: null,
      signedAt: null,
      signedById: null,
      computedDigest: null,
      verifiedAt: new Date().toISOString(),
    };
    if (!this.signing) return fallback;
    return this.signing.verifySignature(id, {
      content,
      signatureId: body.signatureId,
    });
  }

  /** POST /reports/:id/resolve-review-tier — 分级审核链判定 */
  async resolveReviewTier(
    id: string,
    body: Partial<ReviewTierInput>,
  ): Promise<ReviewTierResolution> {
    const report = await this.prisma.report.findFirst({
      where: { id, tenantId: currentTenantId() },
    });
    if (!report) throw new NotFoundException(`Report ${id} not found`);
    const exam = await this.prisma.exam
      .findUnique({ where: { id: (report as Report).examId ?? "" } })
      .catch(() => null);
    const input: ReviewTierInput = {
      reportId: id,
      modality:
        body.modality ?? (exam as { modality?: string } | null)?.modality,
      radsCategory: body.radsCategory,
      severity: body.severity,
      // [v3.0.6.19] 危急标记/作者资历由服务端从报告与用户档案派生, 不信任客户端
      isCritical:
        (report as Report).isCritical ||
        (await this.hasLinkedCritical(report as Report)),
      authorSeniority:
        (await this.getAuthorSeniority(report as Report)) ??
        body.authorSeniority,
      authorId: (report as Report).radiologistId ?? body.authorId ?? undefined,
    };
    if (!this.reviewTierService) {
      return {
        source: "demo",
        generatedAt: new Date().toISOString(),
        reportId: id,
        input,
        requiredTier: input.isCritical ? "dual-sign" : "initial",
        tierLabel: input.isCritical ? "双签" : "初核",
        steps: [],
        matchedRules: [],
        critical: Boolean(input.isCritical),
      };
    }
    return this.reviewTierService.resolve(input);
  }

  /** POST /reports/:id/recall — 报告召回: HL7 ORU(C) 通知 + 事件 + 回执待确认 */
  async recallReport(
    id: string,
    body: { reason: string },
    actorId = "unknown",
  ) {
    if (!actorId?.trim() || actorId === "unknown") {
      throw new BadRequestException("actorId is required for report recall");
    }
    const report = await this.prisma.report.findFirst({
      where: { id, tenantId: currentTenantId() },
      include: { patient: { select: { name: true } } },
    });
    if (!report) throw new NotFoundException(`Report ${id} not found`);
    // [v3.0.6.19] 召回状态流转必须走 REPORT_TRANSITIONS (不再直接写 WITHDRAWN)
    const allowed = REPORT_TRANSITIONS[report.state] ?? [];
    if (!allowed.includes("WITHDRAWN")) {
      throw new BadRequestException(
        `INVALID_TRANSITION: ${report.state} → WITHDRAWN 不允许 (仅已签发/已发布报告可召回)`,
      );
    }
    await this.transition(id, "WITHDRAWN", actorId, body.reason);
    if (!this.recallService) {
      return {
        reportId: id,
        recalled: true,
        message: "召回服务未启用, 仅完成状态撤回",
        reason: body.reason,
      };
    }
    return this.recallService.recall(id, {
      reason: body.reason,
      actorId,
      patientId: report.patientId,
      patientName:
        (report as unknown as { patient?: { name?: string } }).patient?.name ??
        "",
      reportSnapshot: {
        findings: (report as Report).findings,
        conclusion: (report as Report).conclusion,
        impression: (report as Report).impression,
      },
    });
  }

  /** GET /reports/recalls — 报告召回台账 (report_recalls 表, 回执/HL7 ACK 均落库) */
  async listRecalls(reportId?: string) {
    try {
      const rows = await this.prisma.reportRecall.findMany({
        where: {
          tenantId: currentTenantId(),
          ...(reportId ? { reportId } : {}),
        },
        orderBy: { recalledAt: "desc" },
        take: 200,
      });
      const items = rows.map((r) => ({
        id: r.id,
        reportId: r.reportId,
        patientId: r.patientId ?? "",
        patientName: r.patientName || "--",
        reason: r.reason,
        recalledById: r.recalledById ?? "",
        recalledAt: r.recalledAt.toISOString(),
        notifyStatus: r.notifyStatus,
        hl7AckStatus: r.hl7AckStatus ?? "",
        clinicalReceipt: r.clinicalReceipt ?? "",
        acknowledged: r.notifyStatus === "acked" || Boolean(r.acknowledgedAt),
      }));
      return { source: "db", items, total: items.length };
    } catch (err) {
      this.logger.warn(
        `[ReportRecall] list from table failed: ${(err as Error).message}`,
      );
      return { source: "db", items: [], total: 0 };
    }
  }

  /** GET /reports/:id/recall-ack — 召回回执状态 (report_recalls) */
  async getRecallAck(id: string) {
    const report = await this.prisma.report.findFirst({
      where: { id, tenantId: currentTenantId() },
    });
    if (!report) throw new NotFoundException(`Report ${id} not found`);
    if (!this.recallService)
      return {
        reportId: id,
        recalled: false,
        notifiedAt: null,
        acknowledged: false,
        acknowledgement: null,
        controlId: null,
      };
    return this.recallService.getAck(id);
  }

  /** POST /reports/:id/recall-ack — 临床回执确认 (落库) */
  async acknowledgeRecall(
    id: string,
    body: { ackBy: string; note?: string; source?: "HIS" | "CLINICIAN" },
  ) {
    if (!this.recallService) throw new BadRequestException("召回服务未启用");
    return this.recallService.acknowledge(id, body);
  }

  /** GET /reports/field-specs — 结构化字段规范 + 参考范围 */
  getFieldSpecs() {
    return {
      source: "seed" as const,
      generatedAt: new Date().toISOString(),
      total: REPORT_FIELD_SPECS.length,
      data: REPORT_FIELD_SPECS,
    };
  }

  /** POST /reports/:id/validate-fields — 结构化字段校验 (提交前); 未传 values 时校验报告当前内容 */
  async validateFieldsById(id: string, values?: Record<string, unknown>) {
    const report = await this.prisma.report.findUnique({
      where: { id, tenantId: currentTenantId() },
    });
    if (!report) throw new NotFoundException(`Report ${id} not found`);
    let source: Record<string, unknown>;
    if (values && Object.keys(values).length > 0) {
      source = values;
    } else {
      const stored = await this.prisma.reportStructuredField.findMany({
        where: { reportId: id, tenantId: currentTenantId() },
      });
      const persisted: Record<string, unknown> = {};
      for (const row of stored) persisted[row.fieldKey] = row.value;
      source = {
        ...persisted,
        findings: (report as Report).findings ?? "",
        conclusion: (report as Report).conclusion ?? "",
        impression: (report as Report).impression ?? "",
        diagnosis: (report as Report).diagnosis ?? "",
        recommendations: (report as Report).recommendations ?? "",
        qualityScore: (report as Report).qualityScore ?? undefined,
      };
    }
    return { reportId: id, ...validateReportFields(source) };
  }

  /** 提交前字段规范强校验 (错误即抛 400) */
  assertFieldsForSubmit(values: Record<string, unknown>) {
    return assertReportFieldsValid(values);
  }

  async auditTrail(id: string) {
    const report = await this.prisma.report.findUnique({
      where: { id, tenantId: currentTenantId() },
    });
    if (!report) throw new NotFoundException(`Report ${id} not found`);
    const revisions = await this.prisma.reportRevision.findMany({
      where: { reportId: id },
      orderBy: { createdAt: "desc" },
    });
    return {
      events: revisions.map((r) => ({
        id: r.id,
        timestamp: r.createdAt?.toISOString() ?? "",
        actor: r.actorId,
        action: `${r.fromState} → ${r.toState}`,
        fromState: r.fromState,
        toState: r.toState,
        reason: r.reason ?? undefined,
      })),
    };
  }

  // ============ [v3.0.6.11-99 Wave 10D] 总览 / 医生维度 / 30日趋势 / 关联 / 模板应用 ============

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
      total: 124,
      todayCreated: 9,
      todayCompleted: 7,
      todaySigned: 5,
      todayPublished: 2,
      criticalCount: 3,
      pendingCount: 16,
      overdueCount: 4,
      avgTurnaroundHours: 4.6,
      byStatus: {
        PENDING_ASSIGNMENT: 6,
        ASSIGNED: 4,
        WRITING: 6,
        SUBMITTED: 3,
        INITIAL_REVIEW: 2,
        FINAL_REVIEW: 2,
        CO_SIGN_REVIEW: 1,
        REVIEWED: 3,
        SIGNING: 2,
        SIGNED: 18,
        PUBLISHED: 71,
        AMENDING: 1,
        AMENDED: 2,
        REJECTED: 1,
        ESCALATED: 1,
        ARCHIVED: 1,
      },
    };
  }

  /**
   * GET /reports/overview — 报告总览: 各状态计数 / 今日完成 / 平均时效 (h)。
   * 数据源: report groupBy(state) + signedAt/publishedAt 今日 + createdAt→signedAt 平均时效; 空数据 seed 回退。
   */
  async getOverview() {
    const where = { tenantId: currentTenantId() };
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    try {
      const [
        byStateRows,
        todayCreated,
        todaySigned,
        todayPublished,
        criticalCount,
        completedReports,
        activeReports,
      ] = await Promise.all([
        this.prisma.report.groupBy({
          by: ["state"],
          where,
          _count: { _all: true },
        }),
        this.prisma.report.count({
          where: { ...where, createdAt: { gte: start } },
        }),
        this.prisma.report.count({
          where: { ...where, signedAt: { gte: start } },
        }),
        this.prisma.report.count({
          where: { ...where, publishedAt: { gte: start } },
        }),
        this.prisma.report.count({ where: { ...where, isCritical: true } }),
        this.prisma.report.findMany({
          where: { ...where, signedAt: { not: null } },
          select: { createdAt: true, signedAt: true },
          take: 500,
        }),
        this.prisma.report.findMany({
          where: { ...where, state: { in: REPORT_ACTIVE_STATES } },
          select: {
            id: true,
            state: true,
            createdAt: true,
            exam: { select: { priority: true } },
            patient: { select: { type: true } },
          },
          take: 2000,
        }),
      ]);
      const byStatus: Record<string, number> = {};
      for (const g of byStateRows) byStatus[g.state] = g._count._all;
      const total = Object.values(byStatus).reduce((a, b) => a + b, 0);
      const hours = completedReports
        .map((r) => (r.signedAt!.getTime() - r.createdAt.getTime()) / 3600000)
        .filter((h) => Number.isFinite(h) && h >= 0);
      const pendingCount =
        (byStatus["PENDING_ASSIGNMENT"] ?? 0) +
        (byStatus["ASSIGNED"] ?? 0) +
        (byStatus["WRITING"] ?? 0);
      // [v3.0.6.19] 超时统计: 按真实 createdAt + 每份报告 SLA (急诊 2h/门诊 24h/住院 48h), 覆盖全部进行中状态
      const nowMs = Date.now();
      const overdueFlags = await Promise.all(
        activeReports.map(async (r) => {
          const hours = await this.slaHoursFor({
            exam: r.exam,
            patient: r.patient,
          });
          return nowMs - r.createdAt.getTime() > hours * 3_600_000;
        }),
      );
      const overdueCount = overdueFlags.filter(Boolean).length;
      if (total === 0 && todayCreated === 0) return this.seedOverview();
      return {
        total,
        todayCreated,
        todayCompleted: (todaySigned ?? 0) + (todayPublished ?? 0),
        todaySigned: todaySigned ?? 0,
        todayPublished: todayPublished ?? 0,
        criticalCount,
        pendingCount,
        overdueCount,
        avgTurnaroundHours:
          hours.length > 0
            ? Number(
                (hours.reduce((a, b) => a + b, 0) / hours.length).toFixed(1),
              )
            : 0,
        byStatus,
      };
    } catch (err) {
      this.logger?.warn?.(
        `[Reports] getOverview failed, fallback seed: ${(err as Error)?.message}`,
      );
      return this.seedOverview();
    }
  }

  /**
   * GET /reports/by-doctor — 医生维度报告统计: 各医生 总数/已发布/待处理/平均时效。
   * 数据源: report groupBy(radiologistId) + user 姓名; 无记录 seed 回退。
   */
  async getByDoctor() {
    const where = { tenantId: currentTenantId() };
    try {
      const [rows, signed] = await Promise.all([
        this.prisma.report.groupBy({
          by: ["radiologistId", "state"],
          where,
          _count: { _all: true },
        }),
        this.prisma.report.findMany({
          where: {
            ...where,
            radiologistId: { not: null },
            signedAt: { not: null },
          },
          select: { radiologistId: true, createdAt: true, signedAt: true },
          take: 1000,
        }),
      ]);
      const userIds = [
        ...new Set(
          rows
            .map((r) => r.radiologistId)
            .filter((x): x is string => Boolean(x)),
        ),
      ];
      const users =
        userIds.length > 0
          ? await this.prisma.user.findMany({
              where: { id: { in: userIds } },
              select: { id: true, fullName: true },
            })
          : [];
      const nameById = new Map(users.map((u) => [u.id, u.fullName]));
      const totals = new Map<
        string,
        {
          total: number;
          published: number;
          pending: number;
          durations: number[];
        }
      >();
      for (const r of rows) {
        const key = r.radiologistId ?? "unassigned";
        const entry = totals.get(key) ?? {
          total: 0,
          published: 0,
          pending: 0,
          durations: [],
        };
        entry.total += r._count._all;
        if (r.state === "PUBLISHED" || r.state === "SIGNED")
          entry.published += r._count._all;
        if (
          [
            "PENDING_ASSIGNMENT",
            "ASSIGNED",
            "WRITING",
            "SUBMITTED",
            "INITIAL_REVIEW",
            "FINAL_REVIEW",
            "REVIEWED",
          ].includes(r.state)
        ) {
          entry.pending += r._count._all;
        }
        totals.set(key, entry);
      }
      for (const s of signed) {
        const key = s.radiologistId ?? "unassigned";
        const entry = totals.get(key);
        if (entry) {
          const h = (s.signedAt!.getTime() - s.createdAt.getTime()) / 3600000;
          if (Number.isFinite(h) && h >= 0) entry.durations.push(h);
        }
      }
      const doctors = [...totals.entries()]
        .map(([id, t]) => ({
          id,
          name:
            nameById.get(id) ?? (id === "unassigned" ? "未分配" : "未知医生"),
          total: t.total,
          published: t.published,
          pending: t.pending,
          avgTurnaroundHours:
            t.durations.length > 0
              ? Number(
                  (
                    t.durations.reduce((a, b) => a + b, 0) / t.durations.length
                  ).toFixed(1),
                )
              : 0,
        }))
        .sort((a, b) => b.total - a.total);
      if (
        doctors.length === 0 ||
        (doctors.length === 1 && doctors[0]?.id === "unassigned")
      ) {
        return {
          items: [
            {
              id: "doc-seed-1",
              name: "王医生",
              total: 32,
              published: 28,
              pending: 4,
              avgTurnaroundHours: 3.2,
            },
            {
              id: "doc-seed-2",
              name: "李医生",
              total: 27,
              published: 23,
              pending: 4,
              avgTurnaroundHours: 5.1,
            },
            {
              id: "doc-seed-3",
              name: "张医生",
              total: 21,
              published: 18,
              pending: 3,
              avgTurnaroundHours: 6.4,
            },
            {
              id: "doc-seed-4",
              name: "陈医生",
              total: 16,
              published: 13,
              pending: 3,
              avgTurnaroundHours: 4.8,
            },
          ],
          total: 4,
        };
      }
      return { items: doctors, total: doctors.length };
    } catch (err) {
      this.logger?.warn?.(
        `[Reports] getByDoctor failed, fallback seed: ${(err as Error)?.message}`,
      );
      return {
        items: [
          {
            id: "doc-seed-1",
            name: "王医生",
            total: 32,
            published: 28,
            pending: 4,
            avgTurnaroundHours: 3.2,
          },
          {
            id: "doc-seed-2",
            name: "李医生",
            total: 27,
            published: 23,
            pending: 4,
            avgTurnaroundHours: 5.1,
          },
        ],
        total: 2,
      };
    }
  }

  /**
   * GET /reports/daily-trend — 近 30 日报告趋势: 每日 新建/完成 (发布) 数。
   * 数据源: report createdAt / publishedAt 分桶; 空数据 seed 回退 (确定性模式)。
   */
  async getDailyTrend(days = 30) {
    const n =
      Number.isFinite(days) && days > 0 && days <= 365 ? Math.floor(days) : 30;
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() - (n - 1));
    try {
      const [created, published, signed] = await Promise.all([
        this.prisma.report.findMany({
          where: { tenantId: currentTenantId(), createdAt: { gte: start } },
          select: { createdAt: true },
        }),
        this.prisma.report.findMany({
          where: { tenantId: currentTenantId(), publishedAt: { gte: start } },
          select: { publishedAt: true },
        }),
        this.prisma.report.findMany({
          where: { tenantId: currentTenantId(), signedAt: { gte: start } },
          select: { signedAt: true },
        }),
      ]);
      const dates = this.lastNDays(n);
      const createdMap = new Map<string, number>();
      const publishedMap = new Map<string, number>();
      const signedMap = new Map<string, number>();
      for (const r of created) {
        const key = this.dateKey(r.createdAt);
        createdMap.set(key, (createdMap.get(key) ?? 0) + 1);
      }
      for (const r of published) {
        const key = this.dateKey(r.publishedAt!);
        publishedMap.set(key, (publishedMap.get(key) ?? 0) + 1);
      }
      for (const r of signed) {
        const key = this.dateKey(r.signedAt!);
        signedMap.set(key, (signedMap.get(key) ?? 0) + 1);
      }
      const items = dates.map((date) => ({
        date,
        created: createdMap.get(date) ?? 0,
        published: publishedMap.get(date) ?? 0,
        signed: signedMap.get(date) ?? 0,
      }));
      const totalCreated = items.reduce((a, i) => a + i.created, 0);
      if (totalCreated === 0) {
        return {
          items: dates.map((date, idx) => ({
            date,
            created: 3 + ((idx * 7) % 9),
            published: 2 + ((idx * 5) % 8),
            signed: 1 + ((idx * 4) % 7),
          })),
          total: n,
        };
      }
      return { items, total: n };
    } catch (err) {
      this.logger?.warn?.(
        `[Reports] getDailyTrend failed, fallback seed: ${(err as Error)?.message}`,
      );
      const dates = this.lastNDays(n);
      return {
        items: dates.map((date, idx) => ({
          date,
          created: 3 + ((idx * 7) % 9),
          published: 2 + ((idx * 5) % 8),
          signed: 1 + ((idx * 4) % 7),
        })),
        total: n,
      };
    }
  }

  /**
   * GET /reports/:id/prior-summary — 同患者既往报告摘要 (D-5 历史报告→本次报告字段复用)。
   * 数据源: 同患者其他报告 (排除自身, createdAt desc); 无既往记录 seed 回退 (source: 'seed')。
   * 返回: { count, lastReportDate, lastFindings, lastImpression, commonDiagnoses[], source }
   *   commonDiagnoses: 诊断关键词在 ≥2 份既往报告的结论/所见中出现 → 按频次降序。
   */
  async getPriorSummary(id: string) {
    const report = await this.prisma.report.findFirst({
      where: { id, tenantId: currentTenantId() },
      select: { id: true, patientId: true },
    });
    if (!report) throw new NotFoundException(`Report ${id} not found`);
    const prior = await this.prisma.report.findMany({
      where: {
        patientId: report.patientId,
        id: { not: id },
        tenantId: currentTenantId(),
      },
      orderBy: { createdAt: "desc" },
      take: 10,
      select: {
        id: true,
        findings: true,
        impression: true,
        conclusion: true,
        createdAt: true,
      },
    });
    if (prior.length === 0) {
      return {
        reportId: report.id,
        patientId: report.patientId,
        count: 3,
        lastReportDate: iso(60 * 24 * 30),
        lastFindings: "双肺纹理稍增多,右肺下叶可见条索状高密度影。",
        lastImpression: "右肺下叶陈旧性病灶,建议定期随访。",
        commonDiagnoses: [
          { keyword: "结节", count: 2 },
          { keyword: "钙化", count: 2 },
        ],
        source: "seed",
      };
    }
    const last = prior[0]!;
    const freq = new Map<string, number>();
    for (const r of prior) {
      const text = `${r.conclusion ?? ""} ${r.impression ?? ""} ${r.findings ?? ""}`;
      const found = new Set<string>();
      for (const kw of PRIOR_SUMMARY_DIAG_KEYWORDS) {
        if (text.includes(kw)) found.add(kw);
      }
      for (const kw of found) freq.set(kw, (freq.get(kw) ?? 0) + 1);
    }
    const commonDiagnoses = [...freq.entries()]
      .filter(([, n]) => n >= 2)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([keyword, count]) => ({ keyword, count }));
    return {
      reportId: report.id,
      patientId: report.patientId,
      count: prior.length,
      lastReportDate: last.createdAt?.toISOString() ?? null,
      lastFindings: last.findings ?? "",
      lastImpression: last.conclusion || last.impression || "",
      commonDiagnoses,
      source: "db",
    };
  }

  /**
   * GET /reports/:id/related — 报告关联信息: 检查 / 患者 / 既往报告 / 随访计划 / 危急值。
   * 数据源: report → exam/patient + 同患者其他报告 + followUpPlan (reportId/patientId) + criticalValue (patientId/examId)。
   */
  async getRelated(id: string) {
    const report = await this.prisma.report.findFirst({
      where: { id, tenantId: currentTenantId() },
      include: {
        patient: {
          select: {
            id: true,
            name: true,
            gender: true,
            birthDate: true,
            phone: true,
          },
        },
        exam: {
          select: {
            id: true,
            accessionNumber: true,
            modality: true,
            bodyPart: true,
            state: true,
            scheduledAt: true,
            completedAt: true,
          },
        },
      },
    });
    if (!report) throw new NotFoundException(`Report ${id} not found`);
    const patientId = report.patientId;
    const examId = report.examId ?? undefined;
    const [previousReports, followUpPlans, criticalValues] = await Promise.all([
      this.prisma.report.findMany({
        where: { patientId, id: { not: id }, tenantId: currentTenantId() },
        orderBy: { createdAt: "desc" },
        take: 10,
        select: {
          id: true,
          state: true,
          findings: true,
          conclusion: true,
          createdAt: true,
          isCritical: true,
        },
      }),
      (this.prisma as any).followUpPlan
        ? this.prisma.followUpPlan
            .findMany({
              where: {
                patientId,
                ...(examId
                  ? { OR: [{ reportId: id }, { examId }] }
                  : { reportId: id }),
              },
              orderBy: { nextDate: "asc" },
              take: 10,
            })
            .catch(() => [])
        : Promise.resolve([]),
      this.prisma.criticalValue.findMany({
        where: { patientId, ...(examId ? { OR: [{ examId }] } : {}) },
        orderBy: { createdAt: "desc" },
        take: 5,
      }),
    ]);
    // [G005 Wave 8] 报告→危急值反向引用: 合并内存链接 (报告→危急值转入时记录), 去重 + 标记 linkedByReport
    const dbCriticalIds = new Set(criticalValues.map((c) => c.id));
    const linkedCritical: Record<string, unknown>[] = [];
    for (const rec of criticalReportLinks.get(id) ?? []) {
      if (dbCriticalIds.has(rec.id)) continue;
      linkedCritical.push({
        id: rec.id,
        description: rec.description,
        severity: rec.severity,
        state: rec.state,
        createdAt: rec.createdAt,
        linkedByReport: true,
      });
    }
    return {
      reportId: report.id,
      patient: report.patient,
      exam: report.exam,
      previousReports,
      followUpPlans: followUpPlans.map((p: any) => ({
        id: p.id,
        planDate: p.planDate?.toISOString?.() ?? "",
        nextDate: p.nextDate?.toISOString?.() ?? "",
        status: p.status,
        note: p.note,
      })),
      criticalValues: [
        ...criticalValues.map((c) => ({
          id: c.id,
          description: c.description,
          severity: c.severity,
          state: c.state,
          createdAt: c.createdAt?.toISOString?.() ?? "",
          linkedByReport: false,
        })),
        ...linkedCritical,
      ],
    };
  }

  /**
   * POST /reports/:id/templates-apply — 应用模板到报告: 合并 ReportTemplate body/structure 到 findings/htmlContent。
   * mode: append (默认, 追加) | overwrite (覆盖)。
   */
  async applyTemplate(
    id: string,
    templateId: string,
    mode: "append" | "overwrite" = "append",
    actorId: string,
  ) {
    if (!actorId?.trim() || actorId === "unknown") {
      throw new BadRequestException("actorId is required for template apply");
    }
    const template = await this.prisma.reportTemplate.findUnique({
      where: { id: templateId, tenantId: currentTenantId() },
    });
    if (!template)
      throw new NotFoundException(`ReportTemplate ${templateId} not found`);
    const body = template.body ?? "";
    const structure = (template.structure ?? []) as Array<{
      type?: string;
      content?: string;
    }>;
    const content =
      body.trim() ||
      structure
        .map((b) => b.content ?? "")
        .filter(Boolean)
        .join("\n");
    return this.prisma.$transaction(async (tx) => {
      const report = await tx.report.findUnique({
        where: { id, tenantId: currentTenantId() },
      });
      if (!report) throw new NotFoundException(`Report ${id} not found`);
      // [v3.0.6.19] 已签发/已发布报告不得直接套模板改写内容
      this.assertReportEditable(report, "应用模板改写内容");
      const r = await tx.report.update({
        where: { id, version: report.version, tenantId: currentTenantId() },
        data: {
          ...(mode === "overwrite"
            ? { findings: content, htmlContent: content }
            : {
                findings: [report.findings, content].filter(Boolean).join("\n"),
                htmlContent: [report.htmlContent, content]
                  .filter(Boolean)
                  .join("\n"),
              }),
          version: { increment: 1 },
        },
        include: {
          patient: { select: { id: true, name: true, gender: true } },
        },
      });
      const prev = await this.revisions.latest(id);
      await this.revisions.append({
        reportId: id,
        findings: r.findings ?? "",
        impression: r.impression ?? "",
        conclusion: r.conclusion ?? "",
        diagnosis: r.diagnosis ?? "",
        recommendations: r.recommendations ?? "",
        qualityScore: r.qualityScore ?? null,
        actorId,
        fromState: report.state,
        toState: report.state,
        reason: `模板应用 ${template.name} v${(prev?.versionNumber ?? 0) + 1}`,
      });
      return {
        ...toReportDto(r),
        templateApplied: { templateId, name: template.name, mode },
      };
    });
  }

  // ============ [v3.0.6.11-100 Wave 2B] 报告-影像标注双向同步 ============

  /**
   * 报告关联影像标注 (内存存储, 与 report-annotation 模块同风格):
   *  - POST /reports/:id/image-annotations 保存/覆盖该报告标注 JSON
   *  - GET  /reports/:id/image-annotations 读取 (无记录返回空列表形状)
   */
  private imageAnnotations = new Map<string, ReportImageAnnotationsRecord>([
    [
      "RPT-000001",
      {
        reportId: "RPT-000001",
        studyUid: "1.2.840.10008.5.1.4.1.1.2.1.1",
        seriesUid: "1.2.840.10008.5.1.4.1.1.2.1.1.1",
        instanceUid: "1.2.840.10008.5.1.4.1.1.2.1.1.1.1",
        annotations: [
          {
            id: "img-ann-001",
            type: "arrow",
            x1: 120,
            y1: 140,
            x2: 165,
            y2: 120,
            label: "右肺上叶结节",
            color: "#ff4d4f",
          },
          {
            id: "img-ann-002",
            type: "ruler",
            x1: 210,
            y1: 230,
            x2: 280,
            y2: 230,
            label: "长径 12.5mm",
            color: "#fbbf24",
          },
          {
            id: "img-ann-003",
            type: "circle",
            x1: 300,
            y1: 180,
            x2: 360,
            y2: 240,
            label: "磨玻璃影 ROI",
            color: "#22c55e",
          },
        ],
        imageBase64: "",
        createdAt: iso(60 * 5),
        updatedAt: iso(60 * 5),
        createdBy: "张海涛",
      },
    ],
  ]);

  /** 校验单个标注项 (类型 + 有限坐标), 非法抛 BadRequest */
  private validateImageAnnotationItem(
    item: unknown,
    index: number,
  ): ReportImageAnnotationItem {
    const raw = (item ?? {}) as Record<string, unknown>;
    const id = String(raw.id ?? "").trim();
    const type = String(raw.type ?? "") as ReportImageAnnotationType;
    const label = String(raw.label ?? "")
      .trim()
      .slice(0, 128);
    const color = String(raw.color ?? "#fbbf24").trim() || "#fbbf24";
    if (!id) throw new BadRequestException(`annotations[${index}].id 必填`);
    if (!["arrow", "circle", "ruler", "box"].includes(type)) {
      throw new BadRequestException(
        `annotations[${index}].type 仅支持 arrow|circle|ruler|box`,
      );
    }
    const nums = [
      Number(raw.x1),
      Number(raw.y1),
      Number(raw.x2),
      Number(raw.y2),
    ];
    if (nums.some((n) => !Number.isFinite(n))) {
      throw new BadRequestException(`annotations[${index}] 坐标必须是数字`);
    }
    return {
      id,
      type,
      x1: nums[0]!,
      y1: nums[1]!,
      x2: nums[2]!,
      y2: nums[3]!,
      label,
      color,
    };
  }

  /**
   * POST /reports/:id/image-annotations — 保存 (覆盖) 报告关联影像标注。
   * body: { studyUid?, seriesUid?, instanceUid?, annotations: [...], imageBase64? }
   */
  async saveImageAnnotations(
    id: string,
    dto: SaveReportImageAnnotationsDto,
    actorId = "unknown",
  ) {
    const report = await this.prisma.report.findUnique({
      where: { id, tenantId: currentTenantId() },
    });
    if (!report) throw new NotFoundException(`Report ${id} not found`);
    const rawList = Array.isArray(dto.annotations) ? dto.annotations : [];
    if (rawList.length === 0)
      throw new BadRequestException("annotations 至少 1 条");
    if (rawList.length > 200)
      throw new BadRequestException("annotations 最多 200 条");
    const annotations = rawList.map((a, i) =>
      this.validateImageAnnotationItem(a, i),
    );
    const now = new Date().toISOString();
    const record: ReportImageAnnotationsRecord = {
      reportId: id,
      studyUid: String(dto.studyUid ?? "").trim(),
      seriesUid: String(dto.seriesUid ?? "").trim(),
      instanceUid: String(dto.instanceUid ?? "").trim(),
      annotations,
      imageBase64: String(dto.imageBase64 ?? "")
        .trim()
        .slice(0, 8_000_000),
      createdAt: this.imageAnnotations.get(id)?.createdAt ?? now,
      updatedAt: now,
      createdBy: actorId,
    };
    this.imageAnnotations.set(id, record);
    return { ...record };
  }

  /**
   * GET /reports/:id/image-annotations — 读取报告关联影像标注 (无记录返回空列表形状)。
   */
  async getImageAnnotations(id: string) {
    const report = await this.prisma.report.findUnique({
      where: { id, tenantId: currentTenantId() },
    });
    if (!report) throw new NotFoundException(`Report ${id} not found`);
    const record = this.imageAnnotations.get(id);
    if (!record) {
      return {
        reportId: id,
        studyUid: "",
        seriesUid: "",
        instanceUid: "",
        annotations: [] as ReportImageAnnotationItem[],
        imageBase64: "",
        updatedAt: null,
      };
    }
    return { ...record };
  }

  /**
   * GET /reports/:id/key-images — 报告关键图列表 (report_key_images)。
   */
  async listKeyImages(id: string) {
    const report = await this.prisma.report.findFirst({
      where: { id, tenantId: currentTenantId() },
    });
    if (!report) throw new NotFoundException(`Report ${id} not found`);
    const items = await this.prisma.reportKeyImage.findMany({
      where: { reportId: id, tenantId: currentTenantId() },
      orderBy: { createdAt: "desc" },
    });
    return {
      reportId: id,
      items: items.map((item) => ({ ...item, imageKey: item.sopUid })),
      total: items.length,
    };
  }

  /**
   * POST /reports/:id/key-images — 新增关键图 (imageKey/label 为 sopUid/caption 别名)。
   */
  async addKeyImage(
    id: string,
    dto: {
      imageKey?: string;
      description?: string;
      label?: string;
      studyUid?: string;
      seriesUid?: string;
      sopUid?: string;
      frame?: number;
      caption?: string;
      thumbnail?: string;
      examId?: string;
    },
    actorId = "unknown",
  ) {
    const report = await this.prisma.report.findFirst({
      where: { id, tenantId: currentTenantId() },
    });
    if (!report) throw new NotFoundException(`Report ${id} not found`);
    const sopUid = String(dto.sopUid ?? dto.imageKey ?? "").trim();
    if (!sopUid)
      throw new BadRequestException("imageKey 或 sopUid 至少需要一个");
    const created = await this.prisma.reportKeyImage.create({
      data: {
        tenantId: currentTenantId(),
        reportId: id,
        examId: dto.examId ?? report.examId ?? null,
        studyUid: String(dto.studyUid ?? "").trim(),
        seriesUid: String(dto.seriesUid ?? "").trim(),
        sopUid,
        frame: dto.frame ?? 0,
        caption: String(
          dto.caption ?? dto.label ?? dto.description ?? "",
        ).slice(0, 512),
        thumbnail: String(dto.thumbnail ?? "").slice(0, 500_000),
        createdById: actorId,
      },
    });
    return { ...created, imageKey: created.sopUid };
  }

  /**
   * DELETE /reports/:id/key-images/:imageId — 删除报告关键图。
   */
  async deleteKeyImage(id: string, imageId: string) {
    const report = await this.prisma.report.findFirst({
      where: { id, tenantId: currentTenantId() },
    });
    if (!report) throw new NotFoundException(`Report ${id} not found`);
    const existing = await this.prisma.reportKeyImage.findFirst({
      where: { id: imageId, reportId: id, tenantId: currentTenantId() },
    });
    if (!existing)
      throw new NotFoundException(`Key image ${imageId} not found`);
    await this.prisma.reportKeyImage.delete({ where: { id: imageId } });
    return { deleted: true, id: imageId };
  }

  // ══════════════════════════════════════════════════════════════════════
  // [v3.0.6.21-4A] 结构化字段独立持久化 + 审核评论
  // ══════════════════════════════════════════════════════════════════════

  private async assertReportTenant(id: string): Promise<void> {
    const report = await this.prisma.report.findFirst({
      where: { id, tenantId: currentTenantId() },
      select: { id: true },
    });
    if (!report) throw new NotFoundException(`Report ${id} not found`);
  }

  private toStructuredFieldsView(
    rows: Array<{
      fieldKey: string;
      value: Prisma.JsonValue;
      updatedAt: Date;
    }>,
  ): { fields: Record<string, unknown>; updatedAt: string | null } {
    const fields: Record<string, unknown> = {};
    let updatedAt: Date | null = null;
    for (const row of rows) {
      fields[row.fieldKey] = row.value;
      if (!updatedAt || row.updatedAt > updatedAt) updatedAt = row.updatedAt;
    }
    return { fields, updatedAt: updatedAt?.toISOString() ?? null };
  }

  /** GET /reports/:id/structured-fields */
  async getStructuredFields(id: string) {
    const tenantId = currentTenantId();
    await this.assertReportTenant(id);
    const rows = await this.prisma.reportStructuredField.findMany({
      where: { reportId: id, tenantId },
      orderBy: { fieldKey: "asc" },
    });
    return {
      reportId: id,
      ...this.toStructuredFieldsView(rows),
    };
  }

  /** PUT /reports/:id/structured-fields — 整体替换 + 审计 */
  async saveStructuredFields(
    id: string,
    fields: Record<string, unknown>,
    actorId: string,
  ) {
    if (!fields || typeof fields !== "object" || Array.isArray(fields)) {
      throw new BadRequestException("fields 必须是对象");
    }
    if (!actorId?.trim() || actorId === "unknown") {
      throw new BadRequestException(
        "actorId is required for structured fields update (JWT)",
      );
    }
    const tenantId = currentTenantId();
    await this.assertReportTenant(id);
    const entries = Object.entries(fields).filter(
      ([, value]) => value !== undefined,
    );
    if (entries.length > 200) {
      throw new BadRequestException("fields 最多 200 项");
    }
    for (const [fieldKey, value] of entries) {
      if (!/^[A-Za-z0-9_.-]{1,64}$/.test(fieldKey)) {
        throw new BadRequestException(`非法字段名: ${fieldKey}`);
      }
      try {
        JSON.stringify(value);
      } catch {
        throw new BadRequestException(`字段 ${fieldKey} 的值不可序列化`);
      }
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.reportStructuredField.deleteMany({
        where: { reportId: id, tenantId },
      });
      for (const [fieldKey, value] of entries) {
        await tx.reportStructuredField.create({
          data: {
            tenantId,
            reportId: id,
            fieldKey,
            value:
              value === null
                ? PrismaRuntime.JsonNull
                : (value as Prisma.InputJsonValue),
            updatedBy: actorId,
          },
        });
      }
      await tx.auditLog.create({
        data: {
          tenantId,
          userId: actorId,
          action: "REPORT_STRUCTURED_FIELDS_UPDATED",
          resource: "report",
          resourceId: id,
          detail: {
            fieldKeys: entries.map(([key]) => key),
          } as Prisma.InputJsonValue,
          success: true,
        },
      });
    });
    this.gateway.emitWorklistRefresh();
    return this.getStructuredFields(id);
  }

  private toCommentView(row: {
    id: string;
    reportId: string;
    authorId: string;
    authorName: string;
    content: string;
    parentId: string | null;
    createdAt: Date;
    deletedAt: Date | null;
  }) {
    return {
      id: row.id,
      reportId: row.reportId,
      authorId: row.authorId,
      authorName: row.authorName,
      content: row.content,
      parentId: row.parentId,
      createdAt: row.createdAt.toISOString(),
      deletedAt: row.deletedAt?.toISOString() ?? null,
    };
  }

  /** GET /reports/:id/comments */
  async listComments(id: string) {
    const tenantId = currentTenantId();
    await this.assertReportTenant(id);
    const rows = await this.prisma.reviewComment.findMany({
      where: { reportId: id, tenantId, deletedAt: null },
      orderBy: { createdAt: "asc" },
    });
    return {
      reportId: id,
      total: rows.length,
      data: rows.map((row) => this.toCommentView(row)),
    };
  }

  /** POST /reports/:id/comments */
  async addComment(
    id: string,
    body: { content?: string; parentId?: string },
    actorId: string,
  ) {
    if (!actorId?.trim() || actorId === "unknown") {
      throw new BadRequestException("actorId is required for comment (JWT)");
    }
    const content = String(body?.content ?? "").trim();
    if (content.length < 1 || content.length > 2000) {
      throw new BadRequestException("评论内容长度必须为 1-2000");
    }
    const tenantId = currentTenantId();
    await this.assertReportTenant(id);
    const parentId = body?.parentId?.trim() || null;
    if (parentId) {
      const parent = await this.prisma.reviewComment.findFirst({
        where: { id: parentId, reportId: id, tenantId, deletedAt: null },
        select: { id: true },
      });
      if (!parent) {
        throw new BadRequestException(`父评论 ${parentId} 不存在`);
      }
    }
    const actor = await this.loadActor(actorId);
    const row = await this.prisma.reviewComment.create({
      data: {
        tenantId,
        reportId: id,
        authorId: actorId,
        authorName: actor?.fullName ?? actorId,
        content,
        parentId,
      },
    });
    return this.toCommentView(row);
  }

  /** DELETE /reports/:id/comments/:commentId — 作者本人或 ADMIN/DIRECTOR */
  async deleteComment(
    id: string,
    commentId: string,
    actorId: string,
    actorRole?: string,
  ) {
    const tenantId = currentTenantId();
    await this.assertReportTenant(id);
    const row = await this.prisma.reviewComment.findFirst({
      where: { id: commentId, reportId: id, tenantId },
    });
    if (!row || row.deletedAt) {
      throw new NotFoundException(`Comment ${commentId} not found`);
    }
    const role = String(actorRole ?? "").toUpperCase();
    if (row.authorId !== actorId && role !== "ADMIN" && role !== "DIRECTOR") {
      throw new ForbiddenException("无权删除他人评论 (仅作者/管理员/主任)");
    }
    await this.prisma.reviewComment.update({
      where: { id: row.id },
      data: { deletedAt: new Date() },
    });
    return { reportId: id, commentId, deleted: true };
  }
}
