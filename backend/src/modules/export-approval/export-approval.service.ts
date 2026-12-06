import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "../../prisma/prisma.service";
import { getCurrentTenantId } from "../../common/interceptors/tenant-context.interceptor";

export type ExportFormat = "csv" | "ndjson";

export interface ExportFileResult {
  id: string;
  resource: string;
  resourceId: string | null;
  format: ExportFormat;
  filename: string;
  contentType: string;
  content: string;
  bytes: number;
  rows: number;
}

function csvCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  const raw =
    value instanceof Date
      ? value.toISOString()
      : typeof value === "object"
        ? JSON.stringify(value)
        : String(value);
  return /[",\r\n]/.test(raw) ? `"${raw.replace(/"/g, '""')}"` : raw;
}

function toCsv(rows: Array<Record<string, unknown>>): string {
  if (rows.length === 0) return "";
  const headers: string[] = [];
  for (const row of rows) {
    for (const key of Object.keys(row)) {
      if (!headers.includes(key)) headers.push(key);
    }
  }
  const lines = [headers.join(",")];
  for (const row of rows) {
    lines.push(headers.map((header) => csvCell(row[header])).join(","));
  }
  return `\ufeff${lines.join("\r\n")}`;
}

function toNdjson(rows: Array<Record<string, unknown>>): string {
  return rows.map((row) => JSON.stringify(row)).join("\n");
}

@Injectable()
export class ExportApprovalService {
  constructor(private readonly prisma: PrismaService) {}

  async request(params: {
    requesterId: string;
    resource: string;
    resourceId?: string;
    reason: string;
  }) {
    const resource = params.resource?.trim();
    if (!resource) throw new BadRequestException("导出资源类型不能为空");
    return this.prisma.exportApproval.create({
      data: {
        requesterId: params.requesterId,
        resource,
        resourceId: params.resourceId?.trim() || null,
        reason: params.reason,
        tenantId: getCurrentTenantId(),
      },
    });
  }

  private async findTenantItem(id: string) {
    const item = await this.prisma.exportApproval.findFirst({
      where: { id, tenantId: getCurrentTenantId() },
    });
    if (!item) throw new NotFoundException("导出请求不存在");
    return item;
  }

  async approve(id: string, approverId: string) {
    const item = await this.findTenantItem(id);
    if (item.status !== "PENDING") throw new BadRequestException("请求已处理");
    return this.prisma.exportApproval.update({
      where: { id: item.id, tenantId: item.tenantId },
      data: { status: "APPROVED", approverId, approvedAt: new Date() },
    });
  }

  async reject(id: string, approverId: string, reason: string) {
    const item = await this.findTenantItem(id);
    if (item.status !== "PENDING") throw new BadRequestException("请求已处理");
    return this.prisma.exportApproval.update({
      where: { id: item.id, tenantId: item.tenantId },
      data: { status: "REJECTED", approverId, rejectReason: reason },
    });
  }

  async list(query: {
    page?: number;
    pageSize?: number;
    status?: string;
    requesterId?: string;
  }) {
    const page = query.page || 1;
    const pageSize = query.pageSize || 20;
    const where: { tenantId: string; status?: string; requesterId?: string } = {
      tenantId: getCurrentTenantId(),
    };
    if (query.status) where.status = query.status;
    if (query.requesterId) where.requesterId = query.requesterId;

    const [items, total] = await Promise.all([
      this.prisma.exportApproval.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.exportApproval.count({ where }),
    ]);
    return { items, total, page, pageSize };
  }

  async download(
    id: string,
    actor: { userId: string; role?: string },
    formatInput?: string,
  ): Promise<ExportFileResult> {
    const tenantId = getCurrentTenantId();
    const item = await this.findTenantItem(id);
    if (item.status !== "APPROVED") {
      throw new ForbiddenException(`导出请求 ${id} 未批准, 禁止下载`);
    }
    const privileged = actor.role === "ADMIN" || actor.role === "DIRECTOR";
    if (
      !privileged &&
      actor.userId !== item.requesterId &&
      actor.userId !== item.approverId
    ) {
      throw new ForbiddenException("无权下载该导出请求的产物");
    }

    const normalizedFormat = (formatInput ?? "").toLowerCase();
    const format: ExportFormat =
      normalizedFormat === "ndjson" || normalizedFormat === "jsonl"
        ? "ndjson"
        : "csv";
    const resource = String(item.resource ?? "").toUpperCase();
    const resourceId = item.resourceId?.trim() || "";
    let rows: Array<Record<string, unknown>> = [];

    if (["REPORT", "REPORTS", "REPORT_EXPORT"].includes(resource)) {
      if (!resourceId) throw new BadRequestException("报告导出缺少 resourceId");
      const report = await this.prisma.report.findFirst({
        where: { id: resourceId, tenantId },
        include: {
          patient: { select: { name: true, idCard: true } },
          exam: { select: { modality: true, bodyPart: true, state: true } },
        },
      });
      if (!report) throw new NotFoundException(`报告 ${resourceId} 不存在`);
      rows = [
        {
          id: report.id,
          patientId: report.patientId,
          patientName: report.patient?.name ?? "",
          examId: report.examId ?? "",
          modality: report.exam?.modality ?? "",
          bodyPart: report.exam?.bodyPart ?? "",
          state: report.state,
          findings: report.findings,
          diagnosis: report.diagnosis,
          impression: report.impression,
          conclusion: report.conclusion,
          recommendations: report.recommendations,
          qualityScore: report.qualityScore ?? "",
          signedAt: report.signedAt?.toISOString() ?? "",
          publishedAt: report.publishedAt?.toISOString() ?? "",
          createdAt: report.createdAt.toISOString(),
        },
      ];
    } else if (["PATIENT", "PATIENT_EXPORT"].includes(resource)) {
      if (!resourceId)
        throw new BadRequestException("患者资料导出缺少 resourceId");
      const patient = await this.prisma.patient.findFirst({
        where: { id: resourceId, tenantId },
      });
      if (!patient) throw new NotFoundException(`患者 ${resourceId} 不存在`);
      rows = [
        {
          id: patient.id,
          name: patient.name,
          gender: patient.gender,
          birthDate: patient.birthDate?.toISOString() ?? "",
          phone: patient.phone ?? "",
          type: patient.type,
          state: patient.state,
          createdAt: patient.createdAt.toISOString(),
        },
      ];
    } else if (["DATA", "STATS", "STATISTICS"].includes(resource)) {
      const groups = await this.prisma.report.groupBy({
        by: ["state"],
        where: { tenantId },
        _count: { _all: true },
      });
      rows = groups.map((group) => ({
        state: group.state,
        count: group._count._all,
      }));
    } else {
      throw new BadRequestException(`不支持的导出资源类型: ${item.resource}`);
    }

    const content = format === "ndjson" ? toNdjson(rows) : toCsv(rows);
    const ext = format === "ndjson" ? "ndjson" : "csv";
    const filename = `export-${item.id}-${new Date().toISOString().slice(0, 10)}.${ext}`;
    const result: ExportFileResult = {
      id: item.id,
      resource: item.resource,
      resourceId: item.resourceId,
      format,
      filename,
      contentType:
        format === "ndjson"
          ? "application/x-ndjson; charset=utf-8"
          : "text/csv; charset=utf-8",
      content,
      bytes: Buffer.byteLength(content, "utf8"),
      rows: rows.length,
    };

    await this.prisma.auditLog.create({
      data: {
        tenantId,
        userId: actor.userId,
        action: "EXPORT_DOWNLOAD",
        resource: "export-approval",
        resourceId: item.id,
        detail: {
          exportResource: item.resource,
          exportResourceId: item.resourceId,
          format,
          rows: result.rows,
          bytes: result.bytes,
        },
      },
    });

    return result;
  }
}
