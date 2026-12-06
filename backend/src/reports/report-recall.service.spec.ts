// [G005 W8-Report] ReportRecallService spec — 召回事件 + HL7 ORU(C) 真实投递 + 回执落库
// [v3.0.6.19] 回执/HL7 ACK 持久化到 report_recalls; 未配置或失败时不得谎称已发送
import { ReportRecallService } from "./report-recall.service";

const makePrisma = () => {
  const rows: Array<Record<string, any>> = [];
  let seq = 0;
  const match = (row: Record<string, any>, where: Record<string, any> = {}) => {
    if (where.id && row.id !== where.id) return false;
    if (where.reportId && row.reportId !== where.reportId) return false;
    if (where.tenantId && row.tenantId !== where.tenantId) return false;
    return true;
  };
  return {
    reportRecall: {
      create: jest.fn(async ({ data }: any) => {
        const row = {
          id: `RCL-${String(++seq).padStart(6, "0")}`,
          createdAt: new Date(),
          updatedAt: new Date(),
          patientId: null,
          patientName: "",
          hl7AckStatus: null,
          hl7AckMessage: null,
          clinicalReceipt: null,
          acknowledgedBy: null,
          acknowledgedAt: null,
          ...data,
        };
        rows.push(row);
        return row;
      }),
      findFirst: jest.fn(async ({ where, orderBy }: any) => {
        const found = rows.filter((r) => match(r, where));
        if (orderBy?.recalledAt === "desc") {
          found.sort(
            (a, b) =>
              new Date(b.recalledAt).getTime() -
              new Date(a.recalledAt).getTime(),
          );
        }
        return found[0] ?? null;
      }),
      findMany: jest.fn(async ({ where }: any) =>
        rows.filter((r) => match(r, where)),
      ),
      update: jest.fn(async ({ where, data }: any) => {
        const row = rows.find((r) => r.id === where.id)!;
        Object.assign(row, data);
        return row;
      }),
    },
    auditLog: { create: jest.fn(async () => ({})) },
  };
};

const makeHl7 = (
  opts: { enabled?: boolean; ack?: string; fail?: Error } = {},
) => ({
  getHisEndpoint: () => ({
    enabled: opts.enabled ?? false,
    host: opts.enabled ? "127.0.0.1" : "",
    port: 2575,
  }),
  sendMllpMessage: jest.fn(async () => {
    if (opts.fail) throw opts.fail;
    return (
      opts.ack ?? "MSH|^~\\&|HIS|HIS|G005|G005||ACK^R01|1|P|2.5.1\rMSA|AA|1\r"
    );
  }),
});

const make = (hl7 = makeHl7()) => {
  const prisma = makePrisma();
  const svc = new ReportRecallService(prisma as never, undefined, hl7 as never);
  return { svc, prisma, hl7 };
};

describe("ReportRecallService (W8 召回通知)", () => {
  it("recall 生成 HL7 ORU^R01 且结果状态 C; 未配置端点时如实标记未送达", async () => {
    const { svc } = make();
    const rec = await svc.recall("RPT-R1", {
      reason: "结果有误需召回",
      actorId: "D001",
      reportSnapshot: { findings: "所见", conclusion: "结论" },
    });
    expect(rec.reportId).toBe("RPT-R1");
    expect(rec.hl7.messageType).toBe("ORU^R01");
    expect(rec.hl7.resultStatus).toBe("C");
    expect(rec.hl7.target).toBe("HIS");
    expect(rec.hl7.message).toContain("ORU^R01");
    expect(rec.hl7.message).toContain("||C");
    expect(rec.hl7.bytes).toBeGreaterThan(0);
    expect(rec.notify.delivered).toBe(false);
    expect(rec.notify.error).toContain("未配置");
    expect(rec.persisted).toBe(true);
  });

  it("MLLP 投递成功 → delivered=true + ACK 落库", async () => {
    const hl7 = makeHl7({ enabled: true });
    const { svc, prisma } = make(hl7);
    const rec = await svc.recall("RPT-R1B", {
      reason: "召回更正",
      actorId: "D001",
    });
    expect(hl7.sendMllpMessage).toHaveBeenCalled();
    expect(rec.notify.delivered).toBe(true);
    expect(rec.hl7.ackStatus).toBe("AA");
    const row = await prisma.reportRecall.findFirst({
      where: { reportId: "RPT-R1B" },
    });
    expect(row.notifyStatus).toBe("sent");
    expect(row.hl7AckStatus).toBe("AA");
  });

  it("MLLP 投递失败 → delivered=false + 错误记录 (不谎称已发送)", async () => {
    const hl7 = makeHl7({
      enabled: true,
      fail: new Error("connection refused"),
    });
    const { svc, prisma } = make(hl7);
    const rec = await svc.recall("RPT-R1C", {
      reason: "召回更正",
      actorId: "D001",
    });
    expect(rec.notify.delivered).toBe(false);
    expect(rec.notify.error).toContain("connection refused");
    const row = await prisma.reportRecall.findFirst({
      where: { reportId: "RPT-R1C" },
    });
    expect(row.notifyStatus).toBe("failed");
  });

  it("空原因 → 抛错", async () => {
    const { svc } = make();
    await expect(
      svc.recall("RPT-R2", { reason: "  ", actorId: "D001" }),
    ).rejects.toThrow("召回原因不能为空");
  });

  it("回执: 召回后未确认, acknowledge 后 acknowledged=true (读库)", async () => {
    const { svc } = make();
    await svc.recall("RPT-R3", { reason: "召回", actorId: "D001" });
    const before = await svc.getAck("RPT-R3");
    expect(before.recalled).toBe(true);
    expect(before.acknowledged).toBe(false);
    expect(before.controlId).toContain("ORU-G005-RPT-R3");

    const acked = await svc.acknowledge("RPT-R3", {
      ackBy: "临床-张医生",
      note: "已收到",
      source: "CLINICIAN",
    });
    expect(acked.acknowledgement?.ackBy).toBe("临床-张医生");
    const after = await svc.getAck("RPT-R3");
    expect(after.acknowledged).toBe(true);
    expect(after.acknowledgement?.note).toBe("已收到");
  });

  it("无召回记录确认 → NotFound", async () => {
    const { svc } = make();
    await expect(svc.acknowledge("RPT-NONE", { ackBy: "x" })).rejects.toThrow();
  });

  it("list 按报告过滤", async () => {
    const { svc } = make();
    await svc.recall("RPT-R4", { reason: "r1", actorId: "D001" });
    await svc.recall("RPT-R5", { reason: "r2", actorId: "D002" });
    const list = await svc.list("RPT-R4");
    expect(list.total).toBe(1);
    expect(list.data[0]!.reportId).toBe("RPT-R4");
  });
});
