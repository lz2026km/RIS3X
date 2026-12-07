/**
 * G005 RIS v3.0.6.11-79 - ReportsService 分页消费者 spec
 * 断言 admin config default_page_size 决定未传 take 时的默认分页大小
 * [v3.0.6.11-92 Wave1B P0] + 审核分步 transition 链 spec (初核→终核→双签→已审核)
 */
import { ReportsService, REPORT_TRANSITIONS } from "./reports.service";

const makePrisma = (overrides: Record<string, unknown> = {}) => {
  const prisma: Record<string, unknown> = {
    report: {
      findMany: jest.fn().mockResolvedValue([]),
      count: jest.fn().mockResolvedValue(0),
      findUnique: jest.fn().mockResolvedValue(null),
      findFirst: jest.fn().mockResolvedValue(null),
      create: jest.fn().mockResolvedValue({}),
      update: jest.fn().mockResolvedValue({}),
    },
    reportRevision: { create: jest.fn().mockResolvedValue({}) },
    // [v3.0.6.19] 内容版本快照改为 DB 存储
    reportRevisionContent: {
      findFirst: jest.fn().mockResolvedValue(null),
      findMany: jest.fn().mockResolvedValue([]),
      create: jest.fn().mockImplementation(async ({ data }: any) => ({
        id: "rrc-1",
        createdAt: new Date(),
        ...data,
      })),
      count: jest.fn().mockResolvedValue(0),
    },
    user: { findFirst: jest.fn().mockResolvedValue(null) },
    criticalValue: { findFirst: jest.fn().mockResolvedValue(null) },
    auditLog: {
      findFirst: jest.fn().mockResolvedValue(null),
      create: jest.fn().mockResolvedValue({}),
    },
    // [v3.0.6.11-92 Wave1B P0] transition() 走 $transaction(tx => ...), tx 复用同款 mock
    $transaction: jest.fn((cb: (tx: Record<string, unknown>) => unknown) =>
      cb({ report: prisma.report, reportRevision: prisma.reportRevision }),
    ),
    ...overrides,
  };
  return prisma;
};

const makeQueue = () =>
  ({ addReportExport: jest.fn().mockResolvedValue({}) }) as never;

const makeSystemConfig = (values: Record<string, unknown> = {}) =>
  ({
    getNumber: jest.fn(async (key: string, fallback: number) => {
      const v = values[key] ?? (key === "default_page_size" ? 20 : undefined);
      return typeof v === "number" ? v : fallback;
    }),
    getString: jest.fn(async (_key: string, fb: string) => fb),
    get: jest.fn(),
    invalidate: jest.fn(),
  }) as never;

const makeService = (values: Record<string, unknown> = {}) =>
  new ReportsService(
    makePrisma() as never,
    makeQueue(),
    makeSystemConfig(values),
  );

describe("ReportsService.list (default_page_size 消费者)", () => {
  it("uses admin config default_page_size when take is not provided", async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const count = jest.fn().mockResolvedValue(0);
    const prisma = makePrisma({ report: { findMany, count } });
    const service = new ReportsService(
      prisma as never,
      makeQueue(),
      makeSystemConfig({ default_page_size: 50 }),
    );

    await service.list({});

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({ take: 50 }),
    );
  });

  it("falls back to 20 when config is not stored", async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const count = jest.fn().mockResolvedValue(0);
    const prisma = makePrisma({ report: { findMany, count } });
    const service = new ReportsService(
      prisma as never,
      makeQueue(),
      makeSystemConfig({}),
    );

    await service.list({});

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({ take: 20 }),
    );
  });

  it("keeps explicit take param as-is", async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const count = jest.fn().mockResolvedValue(0);
    const prisma = makePrisma({ report: { findMany, count } });
    const service = new ReportsService(
      prisma as never,
      makeQueue(),
      makeSystemConfig({ default_page_size: 50 }),
    );

    await service.list({ take: 8 });

    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ take: 8 }));
  });
});

// [v3.0.6.11-88 P0] exportStatus: 从 EXPORT_COMPLETED 审计记录派生状态/fileUrl
describe("ReportsService.exportStatus", () => {
  it("returns completed + fileUrl when an EXPORT_COMPLETED audit log exists", async () => {
    const auditLog = {
      findFirst: jest.fn().mockResolvedValue({
        createdAt: new Date("2026-08-11T10:00:00Z"),
        detail: { filePath: "C:/data/exports/reports/report-RPT-1-1723.html" },
      }),
    };
    const prisma = makePrisma({
      report: { findUnique: jest.fn().mockResolvedValue({ id: "RPT-1" }) },
      auditLog,
    });
    const service = new ReportsService(
      prisma as never,
      makeQueue(),
      makeSystemConfig({}),
    );

    const res = await service.exportStatus("RPT-1");

    expect(res.status).toBe("completed");
    expect(res.exportedAt).toBe("2026-08-11T10:00:00.000Z");
    expect(res.fileUrl).toContain("/reports/export-files/");
    expect(res.fileUrl).toContain("report-RPT-1-1723.html");
    expect(auditLog.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          action: "EXPORT_COMPLETED",
          resourceId: "RPT-1",
        }),
      }),
    );
  });

  it("returns processing when no export record exists", async () => {
    const prisma = makePrisma({
      report: { findUnique: jest.fn().mockResolvedValue({ id: "RPT-2" }) },
      auditLog: { findFirst: jest.fn().mockResolvedValue(null) },
    });
    const service = new ReportsService(
      prisma as never,
      makeQueue(),
      makeSystemConfig({}),
    );

    const res = await service.exportStatus("RPT-2");

    expect(res).toEqual({ status: "processing" });
  });

  it("throws NotFoundException for unknown report", async () => {
    const prisma = makePrisma({ auditLog: { findFirst: jest.fn() } });
    const service = new ReportsService(
      prisma as never,
      makeQueue(),
      makeSystemConfig({}),
    );

    await expect(service.exportStatus("nope")).rejects.toThrow(
      "Report nope not found",
    );
  });
});

// [v3.0.6.11-98 Wave1A P0] 富文本 HTML 持久化: create/update 落库 htmlContent, toReportDto 透出
describe("ReportsService htmlContent 持久化 (Wave1A P0)", () => {
  it("create() persists htmlContent and returns it in DTO", async () => {
    const created = {
      id: "RPT-H1",
      htmlContent: "<h2>所见</h2><p>右肺上叶结节</p>",
      findings: "右肺上叶结节",
      conclusion: "",
      patient: null,
    };
    const create = jest.fn().mockResolvedValue(created);
    const prisma = makePrisma({ report: { create } });
    const service = new ReportsService(
      prisma as never,
      makeQueue(),
      makeSystemConfig({}),
    );

    const res = await service.create({
      patientId: "P1",
      findings: "右肺上叶结节",
      conclusion: "",
      htmlContent: created.htmlContent,
    });

    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          htmlContent: created.htmlContent,
          findings: "右肺上叶结节",
        }),
      }),
    );
    expect(res.htmlContent).toBe(created.htmlContent);
  });

  it("update() writes htmlContent and leaves findings untouched when omitted", async () => {
    const update = jest.fn().mockResolvedValue({
      id: "RPT-H2",
      htmlContent: "<table><tr><td>1</td></tr></table>",
      findings: "旧所见",
      patient: null,
    });
    const prisma = makePrisma({
      report: {
        findUnique: jest
          .fn()
          .mockResolvedValue({ id: "RPT-H2", version: 0, radiologistId: "U1" }),
        update,
      },
    });
    const service = new ReportsService(
      prisma as never,
      makeQueue(),
      makeSystemConfig({}),
    );

    const res = await service.update(
      "RPT-H2",
      { htmlContent: "<table><tr><td>1</td></tr></table>" },
      "U1",
    );

    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          htmlContent: "<table><tr><td>1</td></tr></table>",
        }),
      }),
    );
    expect(res.htmlContent).toBe("<table><tr><td>1</td></tr></table>");
  });

  it("update() skips htmlContent when undefined (保留已有 HTML)", async () => {
    const update = jest.fn().mockResolvedValue({
      id: "RPT-H3",
      htmlContent: "旧HTML",
      findings: "新所见",
      patient: null,
    });
    const prisma = makePrisma({
      report: {
        findUnique: jest
          .fn()
          .mockResolvedValue({ id: "RPT-H3", version: 0, radiologistId: "U1" }),
        update,
      },
    });
    const service = new ReportsService(
      prisma as never,
      makeQueue(),
      makeSystemConfig({}),
    );

    await service.update("RPT-H3", { findings: "新所见" }, "U1");

    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.not.objectContaining({ htmlContent: expect.anything() }),
      }),
    );
  });

  it("toReportDto defaults htmlContent to empty string for legacy rows", async () => {
    const findMany = jest.fn().mockResolvedValue([
      {
        id: "RPT-H4",
        patient: null,
        findings: "x",
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ]);
    const count = jest.fn().mockResolvedValue(1);
    const prisma = makePrisma({ report: { findMany, count } });
    const service = new ReportsService(
      prisma as never,
      makeQueue(),
      makeSystemConfig({}),
    );

    const res = await service.list({});
    expect((res.items[0] as any).htmlContent).toBe("");
  });
});

// [v3.0.6.11-92 Wave1B P0] 审核分步 transition: 不允许跳过中间态 (DRAFT→INITIAL_REVIEW→FINAL_REVIEW→CO_SIGN_REVIEW→REVIEWED)
// [v3.0.6.11-103 Wave 13] 流程质量门禁: 主链 WRITING→SUBMITTED→INITIAL_REVIEW→FINAL_REVIEW/CO_SIGN_REVIEW→...→PUBLISHED→ARCHIVED
describe("ReportsService REPORT_TRANSITIONS 审核链 (Wave1B P0 + Wave13 门禁)", () => {
  it("allows step-wise review chain SUBMITTED → INITIAL_REVIEW → FINAL_REVIEW → CO_SIGN_REVIEW → REVIEWED", () => {
    expect(REPORT_TRANSITIONS.SUBMITTED).toContain("INITIAL_REVIEW");
    expect(REPORT_TRANSITIONS.INITIAL_REVIEW).toContain("FINAL_REVIEW");
    expect(REPORT_TRANSITIONS.FINAL_REVIEW).toContain("CO_SIGN_REVIEW");
    expect(REPORT_TRANSITIONS.CO_SIGN_REVIEW).toContain("REVIEWED");
    expect(REPORT_TRANSITIONS.REVIEWED).toContain("SIGNED");
    expect(REPORT_TRANSITIONS.SIGNED).toContain("PUBLISHED");
  });

  it("[Wave13 门禁] forbids skipping intermediate states (WRITING→INITIAL_REVIEW / SUBMITTED→REVIEWED / INITIAL_REVIEW→REVIEWED 全部拒绝)", () => {
    // 书写必须先提交: WRITING 不可直达 INITIAL_REVIEW (跳过 SUBMITTED)
    expect(REPORT_TRANSITIONS.WRITING).not.toContain("INITIAL_REVIEW");
    expect(REPORT_TRANSITIONS.WRITING).toContain("SUBMITTED");
    // 提交后必须先进初审: SUBMITTED 不可直达 REVIEWED (旧 shortcut 已移除)
    expect(REPORT_TRANSITIONS.SUBMITTED).not.toContain("REVIEWED");
    expect(REPORT_TRANSITIONS.INITIAL_REVIEW).not.toContain("REVIEWED");
    expect(REPORT_TRANSITIONS.INITIAL_REVIEW).toContain("FINAL_REVIEW");
    expect(REPORT_TRANSITIONS.INITIAL_REVIEW).not.toContain("SIGNED");
    expect(REPORT_TRANSITIONS.FINAL_REVIEW).not.toContain("PUBLISHED");
    // 发布后归档: PUBLISHED → ARCHIVED 合法
    expect(REPORT_TRANSITIONS.PUBLISHED).toContain("ARCHIVED");
    // 驳回闭环: REJECTED → WRITING 合法
    expect(REPORT_TRANSITIONS.REJECTED).toContain("WRITING");
  });

  it("[Wave13 门禁] transition() rejects direct review hop WRITING → INITIAL_REVIEW with INVALID_TRANSITION", async () => {
    const prisma = makePrisma({
      report: {
        findUnique: jest.fn().mockResolvedValue({ id: "R1", state: "WRITING" }),
      },
    });
    const service = new ReportsService(
      prisma as never,
      makeQueue(),
      makeSystemConfig({}),
    );
    await expect(
      service.transition("R1", "INITIAL_REVIEW", "U1"),
    ).rejects.toThrow("INVALID_TRANSITION");
  });

  it("transition() rejects invalid state hop with INVALID_TRANSITION", async () => {
    const prisma = makePrisma({
      report: {
        findUnique: jest.fn().mockResolvedValue({ id: "R1", state: "WRITING" }),
      },
    });
    const service = new ReportsService(
      prisma as never,
      makeQueue(),
      makeSystemConfig({}),
    );
    await expect(service.transition("R1", "REVIEWED", "U1")).rejects.toThrow(
      "INVALID_TRANSITION",
    );
  });

  it("transition() steps INITIAL_REVIEW → FINAL_REVIEW and records revision", async () => {
    const update = jest
      .fn()
      .mockResolvedValue({ id: "R1", state: "FINAL_REVIEW" });
    const revisionCreate = jest.fn().mockResolvedValue({});
    const prisma = makePrisma({
      report: {
        findUnique: jest
          .fn()
          .mockResolvedValue({ id: "R1", state: "INITIAL_REVIEW" }),
        update,
      },
      reportRevision: { create: revisionCreate },
    });
    const service = new ReportsService(
      prisma as never,
      makeQueue(),
      makeSystemConfig({}),
    );
    const res = await service.transition("R1", "FINAL_REVIEW", "U1");
    expect(res.state).toBe("FINAL_REVIEW");
    expect(revisionCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          fromState: "INITIAL_REVIEW",
          toState: "FINAL_REVIEW",
        }),
      }),
    );
  });

  it("transition() allows ESCALATED from review states (Wave1B P0 升级入口)", async () => {
    expect(REPORT_TRANSITIONS.INITIAL_REVIEW).toContain("ESCALATED");
    expect(REPORT_TRANSITIONS.FINAL_REVIEW).toContain("ESCALATED");
    expect(REPORT_TRANSITIONS.CO_SIGN_REVIEW).toContain("ESCALATED");
    expect(REPORT_TRANSITIONS.REVIEWED).toContain("ESCALATED");
  });
});

// [v3.0.6.19] 取消补发自环: 已发布报告必须 AMENDING/SUPPLEMENTING → 重新 SIGNED → PUBLISHED
describe("ReportsService 补发/重签门禁 (v3.0.6.19)", () => {
  it("REPORT_TRANSITIONS.PUBLISHED no longer contains PUBLISHED self-loop", () => {
    expect(REPORT_TRANSITIONS.PUBLISHED).not.toContain("PUBLISHED");
    expect(REPORT_TRANSITIONS.PUBLISHED).toContain("AMENDING");
    expect(REPORT_TRANSITIONS.SUPPLEMENTED).not.toContain("PUBLISHED");
    expect(REPORT_TRANSITIONS.SUPPLEMENTED).toContain("SIGNED");
  });

  it("transition() PUBLISHED → PUBLISHED is rejected and records no republish revision", async () => {
    const update = jest.fn().mockResolvedValue({
      id: "R1",
      state: "PUBLISHED",
      publishedAt: new Date(),
    });
    const revisionCreate = jest.fn().mockResolvedValue({});
    const prisma = makePrisma({
      report: {
        findUnique: jest
          .fn()
          .mockResolvedValue({ id: "R1", state: "PUBLISHED" }),
        update,
      },
      reportRevision: { create: revisionCreate },
    });
    const service = new ReportsService(
      prisma as never,
      makeQueue(),
      makeSystemConfig({}),
    );
    await expect(service.transition("R1", "PUBLISHED", "U1")).rejects.toThrow(
      "INVALID_TRANSITION",
    );
    expect(revisionCreate).not.toHaveBeenCalled();
  });
});

// [v3.0.6.19] 已发布不可改写 / 签名不可覆盖 / 资质与危急双签门禁
describe("ReportsService 完整性与权限门禁 (v3.0.6.19)", () => {
  const baseReport = (over: Record<string, unknown> = {}) => ({
    id: "R1",
    tenantId: "default",
    patientId: "P1",
    radiologistId: null,
    state: "WRITING",
    findings: "双肺纹理清晰, 未见明显异常。",
    conclusion: "未见明显异常",
    impression: "",
    diagnosis: "",
    recommendations: "",
    qualityScore: 90,
    isCritical: false,
    coSignerId: null,
    version: 3,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...over,
  });

  it("update() rejects silent rewrite of PUBLISHED report (must go through AMENDING)", async () => {
    const prisma = makePrisma({
      report: {
        findUnique: jest
          .fn()
          .mockResolvedValue(baseReport({ state: "PUBLISHED" })),
      },
    });
    const service = new ReportsService(
      prisma as never,
      makeQueue(),
      makeSystemConfig({}),
    );
    await expect(
      service.update("R1", { findings: "被静默改写" }, "U1"),
    ).rejects.toThrow("REPORT_LOCKED");
  });

  it("update() rejects missing actor (snapshot actor cannot be unknown)", async () => {
    const service = new ReportsService(
      makePrisma() as never,
      makeQueue(),
      makeSystemConfig({}),
    );
    await expect(service.update("R1", { findings: "x" }, "")).rejects.toThrow(
      "actorId is required",
    );
  });

  it("recordSignature() ignores client-supplied content and signs DB content", async () => {
    const signing = {
      signReport: jest.fn(async (input: any) => ({
        ...input,
        signatureId: "sig-1",
        signedAt: new Date().toISOString(),
      })),
      listSignatures: jest.fn(async () => []),
      supersede: jest.fn(async () => 1),
      getSignature: jest.fn(async () => null),
      verifySignature: jest.fn(async () => ({ valid: true, reasons: [] })),
    };
    const report = baseReport({ findings: "数据库中的所见", version: 7 });
    const prisma = makePrisma({
      report: { findFirst: jest.fn().mockResolvedValue(report) },
    });
    const service = new ReportsService(
      prisma as never,
      makeQueue(),
      makeSystemConfig({}),
      undefined,
      undefined,
      undefined,
      signing as never,
    );
    await service.recordSignature(
      "R1",
      { content: { findings: "客户端伪造" } },
      "U1",
    );
    expect(signing.signReport).toHaveBeenCalledWith(
      expect.objectContaining({
        content: expect.objectContaining({
          findings: "数据库中的所见",
          version: 7,
        }),
        signedById: "U1",
      }),
    );
  });

  it("transition() rejects resident final review (must be senior)", async () => {
    const prisma = makePrisma({
      report: {
        findUnique: jest
          .fn()
          .mockResolvedValue(
            baseReport({ state: "FINAL_REVIEW", radiologistId: "AUTHOR" }),
          ),
      },
      user: {
        findFirst: jest.fn().mockResolvedValue({
          id: "U1",
          role: "DOCTOR",
          seniority: "resident",
        }),
      },
    });
    const service = new ReportsService(
      prisma as never,
      makeQueue(),
      makeSystemConfig({}),
    );
    await expect(service.transition("R1", "REVIEWED", "U1")).rejects.toThrow(
      "SENIORITY_REQUIRED",
    );
  });

  it("transition() rejects TECHNICIAN signing", async () => {
    const prisma = makePrisma({
      report: {
        findUnique: jest
          .fn()
          .mockResolvedValue(baseReport({ state: "REVIEWED" })),
      },
      user: {
        findFirst: jest.fn().mockResolvedValue({
          id: "U1",
          role: "TECHNICIAN",
          seniority: "attending",
        }),
      },
    });
    const service = new ReportsService(
      prisma as never,
      makeQueue(),
      makeSystemConfig({}),
    );
    await expect(service.transition("R1", "SIGNED", "U1")).rejects.toThrow(
      "ROLE_FORBIDDEN",
    );
  });

  // REVIEWED 状态必须先双签: 危急标记由关联危急值派生 (不依赖客户端)
  it("linked critical value forces double sign before final review", async () => {
    const prisma = makePrisma({
      report: {
        findUnique: jest.fn().mockResolvedValue(
          baseReport({
            state: "FINAL_REVIEW",
            isCritical: false,
            examId: "E1",
          }),
        ),
      },
      criticalValue: { findFirst: jest.fn().mockResolvedValue({ id: "CV-1" }) },
    });
    const service = new ReportsService(
      prisma as never,
      makeQueue(),
      makeSystemConfig({}),
    );
    await expect(service.transition("R1", "REVIEWED", "U1")).rejects.toThrow(
      "CO_SIGN_REQUIRED",
    );
  });

  it("transition() to SUBMITTED enforces required report fields", async () => {
    const prisma = makePrisma({
      report: {
        findUnique: jest
          .fn()
          .mockResolvedValue(
            baseReport({ state: "WRITING", findings: "", conclusion: "" }),
          ),
      },
    });
    const service = new ReportsService(
      prisma as never,
      makeQueue(),
      makeSystemConfig({}),
    );
    await expect(service.transition("R1", "SUBMITTED", "U1")).rejects.toThrow(
      "字段校验失败",
    );
  });
});

// [v3.0.6.20-1D] PATCH /reports/:id 归属校验: 仅作者/已分配医生/ADMIN/DIRECTOR 可改, 跨租户 404
describe("ReportsService.update 归属与租户校验 (v3.0.6.20-1D)", () => {
  const editableReport = (over: Record<string, unknown> = {}) => ({
    id: "R1",
    tenantId: "default",
    radiologistId: "AUTHOR",
    state: "WRITING",
    version: 1,
    findings: "",
    conclusion: "",
    impression: "",
    diagnosis: "",
    recommendations: "",
    qualityScore: null,
    ...over,
  });

  const makeUpdateService = (
    report: Record<string, unknown> | null,
    user: Record<string, unknown> | null = null,
  ) => {
    const update = jest.fn().mockResolvedValue({ id: "R1", patient: null });
    const findUnique = jest.fn().mockResolvedValue(report);
    const prisma = makePrisma({
      report: { findUnique, update },
      user: { findFirst: jest.fn().mockResolvedValue(user) },
    });
    const service = new ReportsService(
      prisma as never,
      makeQueue(),
      makeSystemConfig({}),
    );
    return { service, update, findUnique };
  };

  it("allows the report author", async () => {
    const { service, update } = makeUpdateService(editableReport(), {
      id: "AUTHOR",
      role: "DOCTOR",
    });
    await service.update("R1", { findings: "作者修改" }, "AUTHOR");
    expect(update).toHaveBeenCalled();
  });

  it("allows the assigned radiologist", async () => {
    const { service, update } = makeUpdateService(
      editableReport({ radiologistId: "ASSIGNED" }),
      { id: "ASSIGNED", role: "DOCTOR" },
    );
    await service.update("R1", { findings: "分配医生修改" }, "ASSIGNED");
    expect(update).toHaveBeenCalled();
  });

  it("rejects an unrelated doctor with REPORT_FORBIDDEN", async () => {
    const { service, update } = makeUpdateService(editableReport(), {
      id: "OTHER",
      role: "DOCTOR",
    });
    await expect(
      service.update("R1", { findings: "越权修改" }, "OTHER"),
    ).rejects.toThrow("REPORT_FORBIDDEN");
    expect(update).not.toHaveBeenCalled();
  });

  it("allows ADMIN and DIRECTOR even when not the author", async () => {
    for (const role of ["ADMIN", "DIRECTOR"]) {
      const { service, update } = makeUpdateService(editableReport(), {
        id: `U-${role}`,
        role,
      });
      await service.update("R1", { findings: role }, `U-${role}`);
      expect(update).toHaveBeenCalled();
    }
  });

  it("returns 404 (tenant-scoped) when the report is outside the current tenant", async () => {
    const { service, findUnique } = makeUpdateService(null, {
      id: "U1",
      role: "ADMIN",
    });
    await expect(service.update("R1", { findings: "x" }, "U1")).rejects.toThrow(
      "Report R1 not found",
    );
    expect(findUnique).toHaveBeenCalledWith({
      where: { id: "R1", tenantId: "default" },
    });
  });
});
