// [G005 W8-Report] ReportRevisionContentStore spec — 内容版本快照 + 真实前后差异
// [v3.0.6.19] 改为 DB 持久化 (report_revision_contents), 无内置假种子
import { ReportRevisionContentStore } from "./report-revision-content.store";

const makePrisma = () => {
  const rows: Array<Record<string, any>> = [];
  let seq = 0;
  const match = (row: Record<string, any>, where: Record<string, any> = {}) => {
    if (where.reportId && row.reportId !== where.reportId) return false;
    if (where.tenantId && row.tenantId !== where.tenantId) return false;
    return true;
  };
  return {
    reportRevisionContent: {
      create: jest.fn(async ({ data }: any) => {
        const row = { id: `rrc-${++seq}`, createdAt: new Date(), ...data };
        rows.push(row);
        return row;
      }),
      findFirst: jest.fn(async ({ where, orderBy }: any) => {
        const found = rows.filter((r) => match(r, where));
        if (orderBy?.versionNumber === "desc")
          found.sort((a, b) => b.versionNumber - a.versionNumber);
        return found[0] ?? null;
      }),
      findMany: jest.fn(async ({ where, orderBy }: any) => {
        const found = rows.filter((r) => match(r, where));
        if (orderBy?.versionNumber === "asc")
          found.sort((a, b) => a.versionNumber - b.versionNumber);
        return found;
      }),
      count: jest.fn(
        async ({ where }: any) => rows.filter((r) => match(r, where)).length,
      ),
    },
  };
};

const base = (reportId: string) => ({
  reportId,
  findings: "",
  impression: "",
  conclusion: "",
  diagnosis: "",
  recommendations: "",
  qualityScore: null as number | null,
  actorId: "D001",
  fromState: "WRITING",
  toState: "SUBMITTED",
});

describe("ReportRevisionContentStore (W8 内容版本)", () => {
  it("同一报告多版本快照, diff 返回真实前后差异", async () => {
    const store = new ReportRevisionContentStore(makePrisma() as never);
    await store.append({
      ...base("RPT-000001"),
      findings: "v1 所见",
      conclusion: "右肺上叶结节 5mm。",
    });
    await store.append({
      ...base("RPT-000001"),
      findings: "v2 所见",
      conclusion: "右肺上叶结节 6mm, 较前增大。",
    });
    await store.append({
      ...base("RPT-000001"),
      findings: "v3 所见",
      conclusion: "右肺上叶结节 6mm, 考虑肿瘤性病变, 建议穿刺活检。",
      qualityScore: 90,
    });

    const list = await store.list("RPT-000001");
    expect(list.length).toBeGreaterThanOrEqual(3);
    const diff = await store.diff("RPT-000001");
    expect(diff).not.toBeNull();
    expect(diff!.changedFields.length).toBeGreaterThan(0);
    expect(diff!.before).not.toBeNull();
    expect(diff!.after).toBeTruthy();
    const conclusionField = diff!.fields.find((f) => f.field === "conclusion");
    expect(conclusionField?.changed).toBe(true);
  });

  it("append 递增版本号并可对比指定版本", async () => {
    const store = new ReportRevisionContentStore(makePrisma() as never);
    await store.append({
      ...base("RPT-NEW"),
      findings: "v1 所见",
      conclusion: "v1 结论",
    });
    const v2 = await store.append({
      ...base("RPT-NEW"),
      findings: "v2 所见",
      conclusion: "v2 结论",
    });
    expect(v2.versionNumber).toBe(2);
    const diff = await store.diff("RPT-NEW", v2.id);
    expect(diff!.fromVersionNumber).toBe(1);
    expect(diff!.toVersionNumber).toBe(2);
    expect(diff!.changedFields).toContain("findings");
    expect(diff!.changedFields).toContain("conclusion");
  });

  it("diffBetween 两个任意版本", async () => {
    const store = new ReportRevisionContentStore(makePrisma() as never);
    await store.append({
      ...base("RPT-1001"),
      findings: "v1",
      conclusion: "v1",
    });
    await store.append({
      ...base("RPT-1001"),
      findings: "v2",
      conclusion: "v2",
    });
    const list = await store.list("RPT-1001");
    const a = list[0]!;
    const b = list[1]!;
    const diff = await store.diffBetween("RPT-1001", a.id, b.id);
    expect(diff!.before?.versionNumber).toBe(1);
    expect(diff!.after.versionNumber).toBe(2);
    expect(diff!.changedFields.length).toBeGreaterThan(0);
  });

  it("不存在版本 → diff 返回 null", async () => {
    const store = new ReportRevisionContentStore(makePrisma() as never);
    await store.append({ ...base("RPT-000001"), findings: "v1" });
    expect(await store.diff("RPT-GONE")).toBeNull();
    expect(await store.diff("RPT-000001", "no-such-version")).toBeNull();
  });
});
