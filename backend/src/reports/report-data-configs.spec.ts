// [v3.0.6.21-4A] 结构化字段持久化 + 审核评论 (报告模块)
import { ReportsService } from "./reports.service";

interface StructuredRow {
  id: string;
  tenantId: string;
  reportId: string;
  fieldKey: string;
  value: unknown;
  updatedBy: string;
  updatedAt: Date;
  createdAt: Date;
}

interface CommentRow {
  id: string;
  tenantId: string;
  reportId: string;
  authorId: string;
  authorName: string;
  content: string;
  parentId: string | null;
  createdAt: Date;
  deletedAt: Date | null;
}

const REPORT = { id: "R1", tenantId: "default" };

function makePrisma() {
  const structured: StructuredRow[] = [];
  const comments: CommentRow[] = [];
  const audits: Array<Record<string, unknown>> = [];
  let seq = 0;

  const prisma: any = {
    report: {
      findFirst: jest.fn(async ({ where }: any) =>
        where.id === REPORT.id && where.tenantId === REPORT.tenantId
          ? REPORT
          : null,
      ),
      findUnique: jest.fn(async ({ where }: any) =>
        where.id === REPORT.id && where.tenantId === REPORT.tenantId
          ? REPORT
          : null,
      ),
    },
    reportStructuredField: {
      findMany: jest.fn(async ({ where }: any) =>
        structured
          .filter(
            (r) =>
              r.reportId === where.reportId && r.tenantId === where.tenantId,
          )
          .sort((a, b) => a.fieldKey.localeCompare(b.fieldKey)),
      ),
      deleteMany: jest.fn(async ({ where }: any) => {
        for (let i = structured.length - 1; i >= 0; i--) {
          if (
            structured[i].reportId === where.reportId &&
            structured[i].tenantId === where.tenantId
          ) {
            structured.splice(i, 1);
          }
        }
        return { count: 0 };
      }),
      create: jest.fn(async ({ data }: any) => {
        const row: StructuredRow = {
          id: `sf-${++seq}`,
          updatedAt: new Date(),
          createdAt: new Date(),
          ...data,
        };
        structured.push(row);
        return row;
      }),
    },
    reviewComment: {
      findMany: jest.fn(async ({ where }: any) =>
        comments.filter(
          (c) =>
            c.reportId === where.reportId &&
            c.tenantId === where.tenantId &&
            (where.deletedAt === null ? c.deletedAt === null : true),
        ),
      ),
      findFirst: jest.fn(
        async ({ where }: any) =>
          comments.find(
            (c) =>
              c.id === where.id &&
              c.reportId === where.reportId &&
              c.tenantId === where.tenantId &&
              (where.deletedAt === null ? c.deletedAt === null : true),
          ) ?? null,
      ),
      create: jest.fn(async ({ data }: any) => {
        const row: CommentRow = {
          id: `cm-${++seq}`,
          createdAt: new Date(),
          deletedAt: null,
          ...data,
        };
        comments.push(row);
        return row;
      }),
      update: jest.fn(async ({ where, data }: any) => {
        const row = comments.find((c) => c.id === where.id)!;
        Object.assign(row, data);
        return row;
      }),
    },
    user: {
      findFirst: jest.fn(async ({ where }: any) =>
        where.id === "u2"
          ? { id: "u2", fullName: "李四", role: "DOCTOR" }
          : { id: "u1", fullName: "张三", role: "DOCTOR" },
      ),
    },
    auditLog: {
      create: jest.fn(async ({ data }: any) => {
        audits.push(data);
        return data;
      }),
    },
    $transaction: jest.fn(async (cb: (tx: unknown) => unknown) => cb(prisma)),
  };

  return { prisma, structured, comments, audits };
}

function makeService(prisma: unknown) {
  return new ReportsService(prisma as never, {} as never, {} as never);
}

describe("ReportsService 结构化字段独立持久化", () => {
  it("保存后整体替换, 并写审计", async () => {
    const { prisma, structured, audits } = makePrisma();
    const svc = makeService(prisma);

    const first = await svc.saveStructuredFields(
      "R1",
      { noduleSizeMm: 6, breastDensity: "B" },
      "u1",
    );
    expect(first.fields).toEqual({ noduleSizeMm: 6, breastDensity: "B" });
    expect(structured).toHaveLength(2);
    expect(audits[0]).toEqual(
      expect.objectContaining({
        action: "REPORT_STRUCTURED_FIELDS_UPDATED",
        resourceId: "R1",
      }),
    );

    const second = await svc.saveStructuredFields(
      "R1",
      { noduleSizeMm: 8 },
      "u1",
    );
    expect(second.fields).toEqual({ noduleSizeMm: 8 });
    expect(structured.map((r) => r.fieldKey)).toEqual(["noduleSizeMm"]);

    const read = await svc.getStructuredFields("R1");
    expect(read.fields).toEqual({ noduleSizeMm: 8 });
  });

  it("报告不存在/跨租户 → NotFound", async () => {
    const { prisma } = makePrisma();
    const svc = makeService(prisma);

    await expect(svc.getStructuredFields("R-OTHER")).rejects.toThrow(
      "not found",
    );
  });

  it("非法字段名 → BadRequest", async () => {
    const { prisma } = makePrisma();
    const svc = makeService(prisma);

    await expect(
      svc.saveStructuredFields("R1", { "bad key!": 1 }, "u1"),
    ).rejects.toThrow("非法字段名");
  });
});

describe("ReportsService 审核评论", () => {
  it("新增/列表: 作者由 JWT actor 派生, parentId 需存在", async () => {
    const { prisma } = makePrisma();
    const svc = makeService(prisma);

    const created = await svc.addComment(
      "R1",
      { content: "请补充测量数据" },
      "u1",
    );
    expect(created).toEqual(
      expect.objectContaining({
        reportId: "R1",
        authorId: "u1",
        authorName: "张三",
        content: "请补充测量数据",
        parentId: null,
      }),
    );

    const reply = await svc.addComment(
      "R1",
      { content: "已补充", parentId: created.id },
      "u2",
    );
    expect(reply.parentId).toBe(created.id);

    await expect(
      svc.addComment("R1", { content: "孤儿回复", parentId: "nope" }, "u1"),
    ).rejects.toThrow("父评论");

    const list = await svc.listComments("R1");
    expect(list.total).toBe(2);
  });

  it("内容长度 1-2000 校验", async () => {
    const { prisma } = makePrisma();
    const svc = makeService(prisma);

    await expect(
      svc.addComment("R1", { content: "   " }, "u1"),
    ).rejects.toThrow("1-2000");
    await expect(
      svc.addComment("R1", { content: "x".repeat(2001) }, "u1"),
    ).rejects.toThrow("1-2000");
  });

  it("删除: 仅作者本人或 ADMIN/DIRECTOR, 软删除后列表不可见", async () => {
    const { prisma } = makePrisma();
    const svc = makeService(prisma);
    const c = await svc.addComment("R1", { content: "待删除" }, "u1");

    await expect(svc.deleteComment("R1", c.id, "u2", "DOCTOR")).rejects.toThrow(
      "无权删除",
    );

    const deleted = await svc.deleteComment("R1", c.id, "u2", "ADMIN");
    expect(deleted.deleted).toBe(true);
    const list = await svc.listComments("R1");
    expect(list.total).toBe(0);
  });
});
