// [G005 W8-Report] 报告召回/撤回通知服务。
// 报告召回 (recall/withdraw) 时: ① 发召回事件 (WebSocket) ② 向 HIS 发送 HL7 ORU^R01 (结果状态 C=Correction)
// ③ 生成通知记录 ④ 支持临床回执确认 (acknowledgement)。
// [v3.0.6.19] HL7 经 MLLP 真实投递 (失败如实记录, 不谎称已发送); 召回/回执/HL7 ACK 全部落库 report_recalls。
import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { currentTenantId } from "../common/tenant/tenant-utils";
import {
  createNoopGateway,
  NotificationsGateway,
} from "../notifications/notifications.gateway";
import { Hl7Service } from "../hl7/hl7.service";

export interface RecallHl7Message {
  messageType: "ORU^R01";
  controlId: string;
  resultStatus: "C";
  target: "HIS";
  message: string;
  sentAt: string;
  bytes: number;
  ackStatus?: string;
  ackMessage?: string;
}

export interface RecallAcknowledgement {
  ackBy: string;
  ackAt: string;
  note: string;
  source: "HIS" | "CLINICIAN";
}

export interface RecallNotification {
  id: string;
  reportId: string;
  reason: string;
  actorId: string;
  recalledAt: string;
  hl7: RecallHl7Message;
  notify: {
    channel: "websocket";
    event: "report-recall";
    delivered: boolean;
    error?: string;
  };
  acknowledgement?: RecallAcknowledgement;
  persisted: boolean;
}

export interface RecallInput {
  reason: string;
  actorId: string;
  patientId?: string;
  patientName?: string;
  reportSnapshot?: {
    findings?: string;
    conclusion?: string;
    impression?: string;
  };
}

@Injectable()
export class ReportRecallService {
  private readonly logger = new Logger(ReportRecallService.name);
  private readonly gateway: NotificationsGateway;

  constructor(
    private readonly prisma: PrismaService,
    @Optional() gateway?: NotificationsGateway,
    @Optional() private readonly hl7?: Hl7Service,
  ) {
    this.gateway = gateway ?? createNoopGateway();
  }

  /** 召回报告: 生成召回事件 + HL7 ORU C 真实投递 + 落库 */
  async recall(
    reportId: string,
    input: RecallInput,
  ): Promise<RecallNotification> {
    if (!input.reason?.trim())
      throw new BadRequestException("召回原因不能为空");
    const tenantId = currentTenantId();
    const now = new Date().toISOString();
    const controlId = `ORU-G005-${reportId}-${Date.now()}`;
    const message = this.buildOru(
      reportId,
      controlId,
      "C",
      now,
      input.reportSnapshot,
    );
    const hl7: RecallHl7Message = {
      messageType: "ORU^R01",
      controlId,
      resultStatus: "C",
      target: "HIS",
      message,
      sentAt: now,
      bytes: Buffer.byteLength(message, "utf8"),
    };

    let delivered = false;
    let error: string | undefined;
    const endpoint = this.hl7?.getHisEndpoint();
    if (this.hl7 && endpoint?.enabled && endpoint.host) {
      try {
        const ack = await this.hl7.sendMllpMessage(
          endpoint.host,
          endpoint.port,
          message,
        );
        hl7.ackMessage = ack;
        hl7.ackStatus =
          ack
            .split("\r")
            .find((s) => s.startsWith("MSA"))
            ?.split("|")[1] ?? "AA";
        delivered = hl7.ackStatus === "AA";
        if (!delivered) error = `HIS 返回非 AA ACK (${hl7.ackStatus})`;
      } catch (err) {
        error = (err as Error).message;
      }
    } else {
      error = "HIS MLLP 端点未配置, HL7 未发送";
    }
    if (!delivered) {
      this.logger.warn(
        `[ReportRecall] HL7 ORU(C) for ${reportId} not delivered: ${error}`,
      );
    }

    let persisted = false;
    try {
      await this.prisma.reportRecall.create({
        data: {
          tenantId,
          reportId,
          patientId: input.patientId ?? null,
          patientName: input.patientName ?? "",
          reason: input.reason.trim(),
          recalledById: input.actorId,
          recalledAt: new Date(now),
          hl7ControlId: controlId,
          notifyStatus: delivered ? "sent" : "failed",
          hl7AckStatus: hl7.ackStatus ?? null,
          hl7AckMessage: hl7.ackMessage ?? null,
        },
      });
      persisted = true;
    } catch (err) {
      this.logger.warn(
        `[ReportRecall] persist recall failed: ${(err as Error).message}`,
      );
    }

    const record: RecallNotification = {
      id: controlId,
      reportId,
      reason: input.reason.trim(),
      actorId: input.actorId,
      recalledAt: now,
      hl7,
      notify: {
        channel: "websocket",
        event: "report-recall",
        delivered,
        ...(error ? { error } : {}),
      },
      persisted,
    };

    // [v3.0.6.19] 召回事件推送 (工作列表刷新 + notify): 未投递时如实说明, 不谎称已通知临床
    this.gateway.emitWorklistRefresh();
    this.gateway.push("*", {
      event: "notify",
      type: "REPORT",
      action: "recall",
      title: "报告已召回",
      content: delivered
        ? `报告 ${reportId} 已召回, 已通知临床 (HL7 ORU^R01 状态 C)`
        : `报告 ${reportId} 已召回, 但 HL7 通知未送达: ${error}`,
      notification: {
        reportId,
        resultStatus: "C",
        reason: record.reason,
        hl7Delivered: delivered,
      },
      timestamp: Date.now(),
    });
    void this.persistAudit("REPORT_RECALLED", {
      reportId,
      reason: record.reason,
      controlId,
      hl7Delivered: delivered,
      error,
    });
    this.logger.log(
      `[ReportRecall] report ${reportId} recalled, HL7 ${controlId} (C) ${delivered ? "delivered" : "NOT delivered"}`,
    );
    return record;
  }

  /** 临床回执确认 (落库) */
  async acknowledge(
    reportId: string,
    input: { ackBy: string; note?: string; source?: "HIS" | "CLINICIAN" },
  ): Promise<RecallNotification> {
    if (!input.ackBy?.trim()) throw new BadRequestException("确认人不能为空");
    const tenantId = currentTenantId();
    const latest = await this.prisma.reportRecall.findFirst({
      where: { reportId, tenantId },
      orderBy: { recalledAt: "desc" },
    });
    if (!latest) throw new NotFoundException(`报告 ${reportId} 无召回记录`);
    const note = input.note?.trim() ?? "";
    const ackAt = new Date();
    await this.prisma.reportRecall.update({
      where: { id: latest.id },
      data: {
        notifyStatus: "acked",
        clinicalReceipt: note,
        acknowledgedBy: input.ackBy.trim(),
        acknowledgedAt: ackAt,
        hl7AckStatus: latest.hl7AckStatus,
      },
    });
    void this.persistAudit("REPORT_RECALL_ACK", {
      reportId,
      ackBy: input.ackBy.trim(),
    });
    const ack = await this.getAck(reportId);
    return {
      id: latest.id,
      reportId,
      reason: latest.reason,
      actorId: latest.recalledById ?? "",
      recalledAt: latest.recalledAt.toISOString(),
      hl7: {
        messageType: "ORU^R01",
        controlId: latest.hl7ControlId ?? "",
        resultStatus: "C",
        target: "HIS",
        message: "",
        sentAt: latest.recalledAt.toISOString(),
        bytes: 0,
        ackStatus: latest.hl7AckStatus ?? undefined,
        ackMessage: latest.hl7AckMessage ?? undefined,
      },
      notify: {
        channel: "websocket",
        event: "report-recall",
        delivered: latest.notifyStatus !== "failed",
      },
      acknowledgement: ack.acknowledgement ?? {
        ackBy: input.ackBy.trim(),
        ackAt: ackAt.toISOString(),
        note,
        source: input.source ?? "CLINICIAN",
      },
      persisted: true,
    };
  }

  /** 召回回执状态 (从 report_recalls 读取) */
  async getAck(reportId: string): Promise<{
    reportId: string;
    recalled: boolean;
    notifiedAt: string | null;
    acknowledged: boolean;
    acknowledgement: RecallAcknowledgement | null;
    controlId: string | null;
    hl7AckStatus: string | null;
    notifyStatus: string | null;
  }> {
    const latest = await this.prisma.reportRecall.findFirst({
      where: { reportId, tenantId: currentTenantId() },
      orderBy: { recalledAt: "desc" },
    });
    if (!latest) {
      return {
        reportId,
        recalled: false,
        notifiedAt: null,
        acknowledged: false,
        acknowledgement: null,
        controlId: null,
        hl7AckStatus: null,
        notifyStatus: null,
      };
    }
    return {
      reportId,
      recalled: true,
      notifiedAt: latest.recalledAt.toISOString(),
      acknowledged: Boolean(latest.acknowledgedAt),
      acknowledgement: latest.acknowledgedAt
        ? {
            ackBy: latest.acknowledgedBy ?? "",
            ackAt: latest.acknowledgedAt.toISOString(),
            note: latest.clinicalReceipt ?? "",
            source: "CLINICIAN",
          }
        : null,
      controlId: latest.hl7ControlId ?? null,
      hl7AckStatus: latest.hl7AckStatus ?? null,
      notifyStatus: latest.notifyStatus,
    };
  }

  async list(
    reportId?: string,
  ): Promise<{
    source: "db";
    generatedAt: string;
    total: number;
    data: RecallNotification[];
  }> {
    const rows = await this.prisma.reportRecall.findMany({
      where: { tenantId: currentTenantId(), ...(reportId ? { reportId } : {}) },
      orderBy: { recalledAt: "desc" },
      take: 200,
    });
    const data: RecallNotification[] = rows.map((r) => ({
      id: r.id,
      reportId: r.reportId,
      reason: r.reason,
      actorId: r.recalledById ?? "",
      recalledAt: r.recalledAt.toISOString(),
      hl7: {
        messageType: "ORU^R01",
        controlId: r.hl7ControlId ?? "",
        resultStatus: "C",
        target: "HIS",
        message: "",
        sentAt: r.recalledAt.toISOString(),
        bytes: 0,
        ackStatus: r.hl7AckStatus ?? undefined,
        ackMessage: r.hl7AckMessage ?? undefined,
      },
      notify: {
        channel: "websocket",
        event: "report-recall",
        delivered: r.notifyStatus === "sent" || r.notifyStatus === "acked",
      },
      acknowledgement: r.acknowledgedAt
        ? {
            ackBy: r.acknowledgedBy ?? "",
            ackAt: r.acknowledgedAt.toISOString(),
            note: r.clinicalReceipt ?? "",
            source: "CLINICIAN",
          }
        : undefined,
      persisted: true,
    }));
    return {
      source: "db",
      generatedAt: new Date().toISOString(),
      total: data.length,
      data,
    };
  }

  /** 构建 HL7 ORU^R01 消息 (结果状态 C = Correction/召回) */
  private buildOru(
    reportId: string,
    controlId: string,
    status: string,
    dt: string,
    snapshot?: { findings?: string; conclusion?: string; impression?: string },
  ): string {
    const ts = new Date(dt)
      .toISOString()
      .replace(/[-:T.Z]/g, "")
      .slice(0, 14);
    const msh = `MSH|^~\\&|G005_RIS|G005|HIS|HOSPITAL|${ts}||ORU^R01|${controlId}|P|2.5.1`;
    const pid = `PID|1||${reportId}^^^G005&1.2.840.113556.1.8000.2554.1.300&ISO^MR`;
    const obr = `OBR|1|${reportId}|${reportId}||RAD^Radiology Report|||${ts}|||||||||||||||${status}`;
    const obxFind = `OBX|1|TX|FINDINGS^影像所见||${(snapshot?.findings ?? "").replace(/[\r\n|]/g, " ")}||||||F`;
    const obxImp = `OBX|2|TX|IMPRESSION^诊断印象||${(snapshot?.conclusion ?? snapshot?.impression ?? "").replace(/[\r\n|]/g, " ")}||||||F`;
    return [msh, pid, obr, obxFind, obxImp].join("\r");
  }

  private async persistAudit(
    action: string,
    detail: Record<string, unknown>,
  ): Promise<void> {
    try {
      await this.prisma.auditLog.create({
        data: {
          action,
          resource: "report-recall",
          detail: detail as Prisma.InputJsonValue,
          tenantId: currentTenantId(),
        },
      });
    } catch (err) {
      this.logger.warn(
        `[ReportRecall] persist ${action} failed: ${(err as Error).message}`,
      );
    }
  }
}
