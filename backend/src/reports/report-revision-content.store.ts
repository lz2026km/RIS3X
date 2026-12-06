// [G005 W8-Report] 内容版本快照存储。
// [v3.0.6.19] 持久化到 report_revision_contents 表 (原内存 Map + 内置假种子已删除):
//   ReportRevision 仅记录状态迁移; 本 store 按修订版本保存
//   findings/impression/conclusion/diagnosis/recommendations/qualityScore,
//   使 /reports/:id/revisions[/:versionId/diff] 返回真实前后差异。
//   版本号由数据库当前最大版本 + 1 生成, 不使用数组下标。
import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { currentTenantId } from "../common/tenant/tenant-utils";

export interface ReportRevisionContent {
  id: string;
  reportId: string;
  versionNumber: number;
  findings: string;
  impression: string;
  conclusion: string;
  diagnosis: string;
  recommendations: string;
  qualityScore: number | null;
  actorId: string;
  fromState: string;
  toState: string;
  reason?: string;
  createdAt: string;
}

export interface RevisionContentDiff {
  reportId: string;
  fromVersionId: string | null;
  toVersionId: string;
  fromVersionNumber: number | null;
  toVersionNumber: number;
  changedFields: string[];
  fields: Array<{
    field: string;
    label: string;
    before: string;
    after: string;
    changed: boolean;
  }>;
  before: ReportRevisionContent | null;
  after: ReportRevisionContent;
}

interface RevisionContentRow {
  id: string;
  reportId: string;
  versionNumber: number;
  findings: string;
  impression: string;
  conclusion: string;
  diagnosis: string;
  recommendations: string;
  qualityScore: number | null;
  actorId: string;
  fromState: string;
  toState: string;
  reason: string | null;
  createdAt: Date;
}

const CONTENT_FIELDS: Array<{
  field: keyof ReportRevisionContent;
  label: string;
}> = [
  { field: "findings", label: "影像所见" },
  { field: "diagnosis", label: "诊断" },
  { field: "impression", label: "印象" },
  { field: "conclusion", label: "结论" },
  { field: "recommendations", label: "建议" },
];

@Injectable()
export class ReportRevisionContentStore {
  constructor(private readonly prisma: PrismaService) {}

  /** [v3.0.6.19] DB 不可用/表未部署时降级 (与其它服务 DB-less-safe 风格一致), 不阻塞报告主流程 */
  private async safe<T>(fn: () => Promise<T>, fallback: T): Promise<T> {
    try {
      return await fn();
    } catch {
      return fallback;
    }
  }

  private toRecord(row: RevisionContentRow): ReportRevisionContent {
    return {
      id: row.id,
      reportId: row.reportId,
      versionNumber: row.versionNumber,
      findings: row.findings,
      impression: row.impression,
      conclusion: row.conclusion,
      diagnosis: row.diagnosis,
      recommendations: row.recommendations,
      qualityScore: row.qualityScore,
      actorId: row.actorId,
      fromState: row.fromState,
      toState: row.toState,
      reason: row.reason ?? undefined,
      createdAt: row.createdAt.toISOString(),
    };
  }

  /** 追加内容快照 (与 ReportRevision 一一对应); 版本号 = 当前最大版本 + 1 */
  async append(
    input: Omit<ReportRevisionContent, "id" | "versionNumber" | "createdAt"> & {
      versionNumber?: number;
      createdAt?: string;
    },
  ): Promise<ReportRevisionContent> {
    const tenantId = currentTenantId();
    const latest = await this.safe(
      () =>
        this.prisma.reportRevisionContent.findFirst({
          where: { reportId: input.reportId, tenantId },
          orderBy: { versionNumber: "desc" },
          select: { versionNumber: true },
        }),
      null,
    );
    const versionNumber =
      input.versionNumber ?? (latest?.versionNumber ?? 0) + 1;
    const fallback: ReportRevisionContent = {
      id: `rrc-${input.reportId}-${versionNumber}`,
      reportId: input.reportId,
      versionNumber,
      findings: input.findings ?? "",
      impression: input.impression ?? "",
      conclusion: input.conclusion ?? "",
      diagnosis: input.diagnosis ?? "",
      recommendations: input.recommendations ?? "",
      qualityScore: input.qualityScore ?? null,
      actorId: input.actorId || "unknown",
      fromState: input.fromState ?? "",
      toState: input.toState ?? "",
      reason: input.reason,
      createdAt: input.createdAt ?? new Date().toISOString(),
    };
    const row = await this.safe(
      () =>
        this.prisma.reportRevisionContent.create({
          data: {
            tenantId,
            reportId: input.reportId,
            versionNumber,
            findings: input.findings ?? "",
            impression: input.impression ?? "",
            conclusion: input.conclusion ?? "",
            diagnosis: input.diagnosis ?? "",
            recommendations: input.recommendations ?? "",
            qualityScore: input.qualityScore ?? null,
            actorId: input.actorId || "unknown",
            fromState: input.fromState ?? "",
            toState: input.toState ?? "",
            reason: input.reason ?? null,
            ...(input.createdAt
              ? { createdAt: new Date(input.createdAt) }
              : {}),
          },
        }),
      null,
    );
    return row ? this.toRecord(row as unknown as RevisionContentRow) : fallback;
  }

  /** 报告全部内容快照 (按版本升序) */
  async list(reportId: string): Promise<ReportRevisionContent[]> {
    const rows = await this.safe(
      () =>
        this.prisma.reportRevisionContent.findMany({
          where: { reportId, tenantId: currentTenantId() },
          orderBy: { versionNumber: "asc" },
        }),
      [],
    );
    return rows.map((r) => this.toRecord(r as unknown as RevisionContentRow));
  }

  async latest(reportId: string): Promise<ReportRevisionContent | null> {
    const row = await this.safe(
      () =>
        this.prisma.reportRevisionContent.findFirst({
          where: { reportId, tenantId: currentTenantId() },
          orderBy: { versionNumber: "desc" },
        }),
      null,
    );
    return row ? this.toRecord(row as unknown as RevisionContentRow) : null;
  }

  async getByVersionId(
    reportId: string,
    versionId: string,
  ): Promise<ReportRevisionContent | null> {
    const rows = await this.list(reportId);
    return (
      rows.find(
        (r) => r.id === versionId || String(r.versionNumber) === versionId,
      ) ?? null
    );
  }

  async count(reportId: string): Promise<number> {
    return this.safe(
      () =>
        this.prisma.reportRevisionContent.count({
          where: { reportId, tenantId: currentTenantId() },
        }),
      0,
    );
  }

  /** 版本差异: 指定版本 vs 其前一版本; 若不指定则最新 vs 前一版本 */
  async diff(
    reportId: string,
    versionId?: string,
  ): Promise<RevisionContentDiff | null> {
    const list = await this.list(reportId);
    if (list.length === 0) return null;
    let toIdx = list.length - 1;
    if (versionId) {
      const idx = list.findIndex(
        (r) => r.id === versionId || String(r.versionNumber) === versionId,
      );
      if (idx < 0) return null;
      toIdx = idx;
    }
    const fromIdx = toIdx - 1;
    return this.buildDiff(
      reportId,
      fromIdx >= 0 ? list[fromIdx]! : null,
      list[toIdx]!,
    );
  }

  /** 两个任意快照的差异 */
  async diffBetween(
    reportId: string,
    fromId: string,
    toId: string,
  ): Promise<RevisionContentDiff | null> {
    const list = await this.list(reportId);
    const from =
      list.find((r) => r.id === fromId || String(r.versionNumber) === fromId) ??
      null;
    const to =
      list.find((r) => r.id === toId || String(r.versionNumber) === toId) ??
      null;
    if (!to) return null;
    return this.buildDiff(reportId, from, to);
  }

  private buildDiff(
    reportId: string,
    before: ReportRevisionContent | null,
    after: ReportRevisionContent,
  ): RevisionContentDiff {
    const fields = CONTENT_FIELDS.map(({ field, label }) => {
      const b = before ? String(before[field] ?? "") : "";
      const a = String(after[field] ?? "");
      return {
        field: String(field),
        label,
        before: b,
        after: a,
        changed: b !== a,
      };
    });
    fields.sort((x, y) => {
      const rank = (f: {
        field: string;
        before: string;
        after: string;
        changed: boolean;
      }) => (f.changed ? 0 : f.after ? 1 : 2);
      return rank(x) - rank(y);
    });
    const changedFields = fields.filter((f) => f.changed).map((f) => f.field);
    return {
      reportId,
      fromVersionId: before?.id ?? null,
      toVersionId: after.id,
      fromVersionNumber: before?.versionNumber ?? null,
      toVersionNumber: after.versionNumber,
      changedFields,
      fields,
      before: before ? { ...before } : null,
      after: { ...after },
    };
  }
}
