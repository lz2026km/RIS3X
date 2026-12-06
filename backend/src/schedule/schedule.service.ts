import { Injectable, Logger } from "@nestjs/common";
import { Cron, CronExpression } from "@nestjs/schedule";
import type { Prisma, ReportState } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import {
  CriticalsService,
  CRITICAL_ACK_SLA_MIN,
  CRITICAL_NOTIFY_SLA_MIN,
} from "../criticals/criticals.service";
import { BackupService } from "../modules/backup/backup.service";
import { SystemConfigService } from "../system-storage/system-config.service";

const ESCALATION_ACTOR = "system-scheduler";

// [v3.0.6.19] 报告 SLA 统一口径: 急诊 2h / 门诊 24h / 住院 48h (SystemConfig 可覆盖)
const REPORT_WRITE_STATES: ReportState[] = [
  "PENDING_ASSIGNMENT",
  "ASSIGNED",
  "WRITING",
  "REJECTED",
  "REDISTRIBUTING",
  "AMENDING",
  "AMENDED",
  "RECTIFYING",
  "SUPPLEMENTING",
  "SUPPLEMENTED",
];
const REPORT_REVIEW_STATES: ReportState[] = [
  "SUBMITTED",
  "INITIAL_REVIEW",
  "FINAL_REVIEW",
  "CO_SIGN_REVIEW",
  "REVIEWED",
  "SIGNING",
];

interface EscalatableReport {
  id: string;
  tenantId: string;
  state: string;
  radiologistId: string | null;
  reviewerId?: string | null;
}

@Injectable()
export class ScheduleService {
  private readonly logger = new Logger(ScheduleService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly criticals: CriticalsService,
    private readonly backup: BackupService,
    private readonly systemConfig: SystemConfigService,
  ) {}

  /**
   * 报告 SLA 超时升级: 按优先级/患者类型的真实 SLA (急诊 2h、门诊 24h、住院 48h)
   * 扫描全部进行中状态, 基于 createdAt 真实时间戳; 超时 → ESCALATED + ReportRevision + 站内通知 + 审计
   */
  @Cron(CronExpression.EVERY_5_MINUTES)
  async checkReportSlaEscalation(): Promise<void> {
    this.logger.log("Running report SLA escalation check");
    try {
      await this.escalateOverdueReports(REPORT_WRITE_STATES, "书写");
    } catch (err) {
      this.logger.error(
        `Report SLA escalation check failed: ${(err as Error).message}`,
        (err as Error).stack,
      );
    }
  }

  /** [v3.0.6.19] 报告 SLA 小时数: 急诊 2h / 门诊 24h / 住院 48h (SystemConfig 可覆盖) */
  private async reportSlaHours(
    priority?: string | null,
    patientType?: string | null,
  ): Promise<number> {
    const p = priority?.toUpperCase();
    if (patientType === "EMERGENCY" || p === "STAT" || p === "URGENT") {
      return this.systemConfig.getNumber("report_sla_emergency_hours", 2);
    }
    if (patientType === "INPATIENT") {
      return this.systemConfig.getNumber("report_sla_inpatient_hours", 48);
    }
    return this.systemConfig.getNumber("report_sla_outpatient_hours", 24);
  }

  /** [v3.0.6.19] 统一超时扫描: createdAt 起算, 每份报告按自身 SLA 判定, 覆盖全部进行中状态 */
  private async escalateOverdueReports(
    states: ReportState[],
    stage: string,
  ): Promise<void> {
    // [v3.0.6.19] 最小 SLA 为 2h: 先粗筛, 再逐条按真实 SLA 精算
    const minCutoff = new Date(Date.now() - 2 * 60 * 60 * 1000);
    const candidates = await this.prisma.report.findMany({
      where: { state: { in: states }, createdAt: { lt: minCutoff } },
      select: {
        id: true,
        tenantId: true,
        state: true,
        radiologistId: true,
        reviewerId: true,
        createdAt: true,
        exam: { select: { priority: true } },
        patient: { select: { type: true } },
      },
    });
    let escalated = 0;
    for (const report of candidates) {
      const slaHours = await this.reportSlaHours(
        report.exam?.priority,
        report.patient?.type,
      );
      if (Date.now() - report.createdAt.getTime() <= slaHours * 3_600_000) {
        continue;
      }
      await this.escalateReport(
        report,
        `报告${stage}超过 ${slaHours} 小时 SLA 未完成，系统自动升级`,
        "REPORT_SLA_TIMEOUT",
        report.reviewerId ?? report.radiologistId,
      );
      escalated += 1;
      this.logger.warn(
        `SLA breach escalated: report ${report.id} (${slaHours}h)`,
      );
    }
    if (escalated > 0) {
      this.logger.log(`Escalated ${escalated} SLA-overdue reports (${stage})`);
    }
  }

  /**
   * [v3.0.6.17-4] 危急值 SLA 超时升级 cron (每分钟):
   *  - 发现 >5 分钟仍未通报 → 升级
   *  - 发现 >10 分钟仍未接收确认 → 升级
   * 状态推进统一走 CriticalsService.escalate (状态机门禁), 本任务只负责扫描 + 审计。
   */
  @Cron(CronExpression.EVERY_MINUTE)
  async checkCriticalTimeout(): Promise<void> {
    this.logger.log("Running critical value SLA check");
    try {
      const now = Date.now();
      const notifyCutoff = new Date(now - CRITICAL_NOTIFY_SLA_MIN * 60 * 1000);
      const ackCutoff = new Date(now - CRITICAL_ACK_SLA_MIN * 60 * 1000);
      const overdue = await this.prisma.criticalValue.findMany({
        where: {
          OR: [
            // 发现后 5 分钟内必须通报
            { state: "FOUND", createdAt: { lt: notifyCutoff } },
            // 通报后 10 分钟内必须接收确认
            {
              state: { in: ["NOTIFIED", "VOICE_CALLED"] },
              ackedAt: null,
              createdAt: { lt: ackCutoff },
            },
          ],
        },
        select: {
          id: true,
          tenantId: true,
          severity: true,
          description: true,
          state: true,
          createdAt: true,
        },
      });
      const recipients = await this.loadEscalationRecipients();
      for (const c of overdue) {
        const reason = `危急值(${c.severity})超过 SLA (通报 ${CRITICAL_NOTIFY_SLA_MIN} 分钟 / 接收 ${CRITICAL_ACK_SLA_MIN} 分钟) 未完成，系统自动升级`;
        try {
          // 状态机唯一入口: assertCriticalTransition + 状态落库 + 升级通知
          await this.criticals.escalate({
            criticalId: c.id,
            reason,
            newRecipients: recipients,
          });
          await this.prisma.auditLog
            .create({
              data: {
                tenantId: c.tenantId,
                action: "CRITICAL_TIMEOUT_ESCALATED",
                resource: "critical-value",
                resourceId: c.id,
                detail: {
                  notifySlaMin: CRITICAL_NOTIFY_SLA_MIN,
                  ackSlaMin: CRITICAL_ACK_SLA_MIN,
                  fromState: c.state,
                  severity: c.severity,
                  createdAt: c.createdAt.toISOString(),
                  recipients: recipients.map((r) => r.name),
                } as Prisma.InputJsonValue,
              },
            })
            .catch((err) =>
              this.logger.warn(
                `audit log write failed: ${(err as Error).message}`,
              ),
            );
          this.logger.warn(`Critical value ${c.id} breached SLA — ESCALATED`);
        } catch (err) {
          // 单条记录非法流转/失败不阻断其它记录
          this.logger.warn(
            `Critical value ${c.id} escalate failed: ${(err as Error).message}`,
          );
        }
      }
      if (overdue.length > 0)
        this.logger.log(`Escalated ${overdue.length} critical values over SLA`);
    } catch (err) {
      this.logger.error(
        `Critical value SLA check failed: ${(err as Error).message}`,
        (err as Error).stack,
      );
    }
  }

  /**
   * 每日备份(02:00): 调 backup.service.createBackup(CONFIG), 写 BackupRecord + 文件
   */
  @Cron("0 2 * * *")
  async dailyDatabaseBackup(): Promise<void> {
    this.logger.log("Starting daily database backup (CONFIG)");
    try {
      const result = await this.backup.createBackup("CONFIG");
      this.logger.log(
        `Daily backup completed: ${result.filename} (${result.sizeBytes} bytes, ${result.recordCount} records, sha256=${result.checksum.slice(0, 12)}…)`,
      );
    } catch (err) {
      this.logger.error(
        `Daily backup FAILED: ${(err as Error).message}`,
        (err as Error).stack,
      );
    }
  }

  @Cron("0 0 1 * *")
  async archiveAuditLogs(): Promise<void> {
    this.logger.log("Archiving audit logs older than 12 months");
    try {
      const cutoff = new Date();
      cutoff.setFullYear(cutoff.getFullYear() - 1);
      const { count } = await this.prisma.auditLog.deleteMany({
        where: { createdAt: { lt: cutoff } },
      });
      this.logger.log(`Archived ${count} audit log entries`);
    } catch (err) {
      this.logger.error(
        `Audit log archive failed: ${(err as Error).message}`,
        (err as Error).stack,
      );
    }
  }

  /**
   * 设备心跳(15min 无心跳): 在线设备 → OFFLINE + 审计
   */
  @Cron(CronExpression.EVERY_10_MINUTES)
  async checkDeviceHeartbeat(): Promise<void> {
    this.logger.log("Running device status heartbeat check");
    try {
      const cutoff = new Date(Date.now() - 15 * 60 * 1000);
      const stale = await this.prisma.device.findMany({
        where: { state: { in: ["IDLE", "IN_USE"] }, updatedAt: { lt: cutoff } },
        select: {
          id: true,
          tenantId: true,
          code: true,
          name: true,
          updatedAt: true,
        },
      });
      for (const device of stale) {
        await this.prisma.device.update({
          where: { id: device.id },
          data: { state: "OFFLINE" },
        });
        await this.prisma.auditLog
          .create({
            data: {
              tenantId: device.tenantId,
              action: "DEVICE_HEARTBEAT_LOST",
              resource: "device",
              resourceId: device.id,
              detail: {
                code: device.code,
                name: device.name,
                lastSeen: device.updatedAt.toISOString(),
                heartbeatTimeoutMin: 15,
              } as Prisma.InputJsonValue,
            },
          })
          .catch((err) =>
            this.logger.warn(
              `audit log write failed: ${(err as Error).message}`,
            ),
          );
        this.logger.warn(
          `Device ${device.code} (${device.name}) heartbeat lost — marked OFFLINE`,
        );
      }
    } catch (err) {
      this.logger.error(
        `Device heartbeat check failed: ${(err as Error).message}`,
        (err as Error).stack,
      );
    }
  }

  /**
   * 报告审核超时升级: 与书写阶段同一 SLA 口径 (急诊 2h、门诊 24h、住院 48h),
   * 基于 createdAt 真实时间戳, 覆盖全部审核/签署中状态。
   */
  @Cron(CronExpression.EVERY_5_MINUTES)
  async checkReportTimeoutEscalation(): Promise<void> {
    this.logger.log("Running report timeout escalation check");
    try {
      await this.escalateOverdueReports(REPORT_REVIEW_STATES, "审核");
    } catch (err) {
      this.logger.error(
        `Report timeout escalation check failed: ${(err as Error).message}`,
        (err as Error).stack,
      );
    }
  }

  /**
   * 冷存储迁移(每周日 03:00): >12 个月 DICOM 记录 storagePath 加 cold:// 前缀标记
   * (简化实现: 状态标记 + 审计日志, 不动物理文件)
   */
  @Cron("0 3 * * 0")
  async migrateColdStorage(): Promise<void> {
    this.logger.log("Starting cold storage migration for studies > 12 months");
    try {
      const cutoff = new Date();
      cutoff.setFullYear(cutoff.getFullYear() - 1);
      const coldPrefix = "cold://";
      const oldInstances = await this.prisma.dicomInstance.findMany({
        where: { createdAt: { lt: cutoff } },
        select: {
          id: true,
          tenantId: true,
          storagePath: true,
          studyInstanceUid: true,
        },
      });
      const candidates = oldInstances.filter(
        (i) => !(i.storagePath ?? "").startsWith(coldPrefix),
      );
      for (const inst of candidates) {
        await this.prisma.dicomInstance.update({
          where: { id: inst.id },
          data: {
            storagePath: coldPrefix + (inst.storagePath ?? `dicom/${inst.id}`),
          },
        });
      }
      await this.prisma.auditLog
        .create({
          data: {
            tenantId: "default",
            action: "COLD_STORAGE_MIGRATED",
            resource: "dicom-instance",
            detail: {
              eligible: oldInstances.length,
              migrated: candidates.length,
              cutoff: cutoff.toISOString(),
              mode: "prefix-mark",
            } as Prisma.InputJsonValue,
          },
        })
        .catch((err) =>
          this.logger.warn(`audit log write failed: ${(err as Error).message}`),
        );
      this.logger.log(
        `Cold storage migration: ${candidates.length}/${oldInstances.length} instances marked cold (${coldPrefix})`,
      );
    } catch (err) {
      this.logger.error(
        `Cold storage migration failed: ${(err as Error).message}`,
        (err as Error).stack,
      );
    }
  }

  private async escalateReport(
    report: EscalatableReport,
    reason: string,
    actionCode: string,
    notifyUserId: string | null | undefined,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await tx.report.update({
        where: { id: report.id, tenantId: report.tenantId },
        data: { state: "ESCALATED" },
      });
      await tx.reportRevision.create({
        data: {
          reportId: report.id,
          actorId: ESCALATION_ACTOR,
          fromState: report.state as ReportState,
          toState: "ESCALATED",
          reason: `${actionCode}: ${reason}`,
          tenantId: report.tenantId,
        },
      });
      if (notifyUserId) {
        await tx.notification.create({
          data: {
            tenantId: report.tenantId,
            userId: notifyUserId,
            type: "REPORT_ESCALATION",
            severity: "WARNING",
            title: "报告已自动升级",
            content: `报告 ${report.id} ${reason}，请尽快处理`,
            link: `/reports/${report.id}`,
            targetId: report.id,
          },
        });
      }
      await tx.auditLog.create({
        data: {
          tenantId: report.tenantId,
          action: actionCode,
          resource: "report",
          resourceId: report.id,
          detail: {
            reason,
            fromState: report.state,
            actor: ESCALATION_ACTOR,
          } as Prisma.InputJsonValue,
        },
      });
    });
  }

  private async loadEscalationRecipients(): Promise<
    { name: string; dept: string; phone: string }[]
  > {
    try {
      const cfg = await this.prisma.systemConfig.findUnique({
        where: { key: "critical_escalation_recipients" },
      });
      const raw = cfg?.value as
        { name: string; dept: string; phone: string }[] | undefined;
      if (Array.isArray(raw) && raw.length > 0) return raw;
    } catch {
      // systemConfig 不可用 → 无配置接收人
    }
    return [];
  }
}
