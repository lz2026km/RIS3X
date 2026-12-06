import { Injectable, NotFoundException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { getCurrentTenantId } from "../common/interceptors/tenant-context.interceptor";

@Injectable()
export class QcExtService {
  constructor(private readonly prisma: PrismaService) {}

  async getQcDashboard() {
    const totalScored = await this.prisma.reportQualityScore.count();
    const recent = await this.prisma.reportQualityScore.findMany({
      orderBy: { evaluatedAt: "desc" },
      take: 20,
    });
    return { data: { totalScored, recent } };
  }

  async getQcDashboardItem(id: string) {
    const data = await this.prisma.reportQualityScore.findUnique({
      where: { id },
    });
    return { data: data ? [data] : [] };
  }

  async listQcImages(pagination: { skip?: number; take?: number } = {}) {
    const data = await this.prisma.dicomInstance.findMany({
      orderBy: { createdAt: "desc" },
      skip: pagination.skip,
      take: pagination.take,
    });
    return { data };
  }

  async getQcImage(id: string) {
    const data = await this.prisma.dicomInstance.findUnique({ where: { id } });
    return { data: data ? [data] : [] };
  }

  async rateQcImage(id: string, body: Record<string, unknown>) {
    const { id: _bodyId, imageId, ...rest } = body;
    void _bodyId;
    void imageId;
    const tenantId = getCurrentTenantId();
    const existing = await this.prisma.dicomInstance.findFirst({
      where: { id, tenantId },
    });
    if (!existing) throw new NotFoundException(`DicomInstance ${id} not found`);
    const data = await this.prisma.dicomInstance.update({
      where: { id, tenantId },
      data: rest as any,
    });
    return { data: [data] };
  }

  // [G005 8A] 影像质控确认: 租户内更新 DicomInstance 质控状态, 写审计并记录 JWT 操作人
  async confirmQcImage(
    id: string,
    body: { conclusion: "PASS" | "REJECT"; note?: string },
    actorId: string,
  ) {
    const tenantId = getCurrentTenantId();
    const existing = await this.prisma.dicomInstance.findFirst({
      where: { id, tenantId },
    });
    if (!existing) throw new NotFoundException(`DicomInstance ${id} not found`);
    const data = await this.prisma.dicomInstance.update({
      where: { id, tenantId },
      data: {
        qcStatus: body.conclusion === "PASS" ? "PASSED" : "REJECTED",
        qcNote: body.note?.trim() || null,
        qcConfirmedBy: actorId,
        qcConfirmedAt: new Date(),
      },
    });
    await this.prisma.auditLog.create({
      data: {
        tenantId,
        userId: actorId,
        action: "QC_CONFIRM",
        resource: "qc-image",
        resourceId: id,
        detail: {
          conclusion: body.conclusion,
          note: body.note?.trim() || "",
        },
      },
    });
    return { data: [data] };
  }

  async listRadiologistAnnual(
    pagination: { skip?: number; take?: number } = {},
  ) {
    const data = await this.prisma.auditLog.findMany({
      where: { resource: "radiologist-annual" },
      orderBy: { createdAt: "desc" },
      skip: pagination.skip,
      take: pagination.take,
    });
    return { data };
  }

  async getRadiologistAnnual(id: string) {
    const data = await this.prisma.auditLog.findUnique({ where: { id } });
    return { data: data ? [data] : [] };
  }

  async listQcDefects(pagination: { skip?: number; take?: number } = {}) {
    const data = await this.prisma.auditLog.findMany({
      where: { resource: "qc-defect" },
      orderBy: { createdAt: "desc" },
      skip: pagination.skip,
      take: pagination.take,
    });
    return { data };
  }

  async reportQcDefect(body: Record<string, unknown>) {
    const data = await this.prisma.auditLog.create({
      data: {
        action: "REPORT",
        resource: "qc-defect",
        detail: body as Prisma.InputJsonValue,
        tenantId: getCurrentTenantId(),
      },
    });
    return { data: [data] };
  }

  async getQcStats() {
    const total = await this.prisma.reportQualityScore.count();
    const byGrade = await this.prisma.reportQualityScore.groupBy({
      by: ["grade"],
      _count: { id: true },
    });
    return { data: { total, byGrade } };
  }

  async listQcScores(pagination: { skip?: number; take?: number } = {}) {
    const data = await this.prisma.reportQualityScore.findMany({
      orderBy: { evaluatedAt: "desc" },
      skip: pagination.skip,
      take: pagination.take,
    });
    return { data };
  }
}
