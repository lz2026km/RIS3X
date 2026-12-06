import { CadRadsService, generateDemoHistory } from "./cad-rads.service";

describe("CadRadsService 演示数据与缺失值处理", () => {
  let svc: CadRadsService;

  beforeEach(() => {
    svc = new CadRadsService();
  });

  it("history 按 patientId 确定性生成并标记 source=demo", () => {
    const a = generateDemoHistory("P-100");
    const b = generateDemoHistory("P-100");
    expect(b).toEqual(a);
    expect(a).toHaveLength(6);
    expect(a.every((e) => e.source === "demo")).toBe(true);
    expect(generateDemoHistory("P-101")).not.toEqual(a);
  });

  it("getHistory 同一患者两次返回一致", () => {
    const a = svc.getHistory("P-200");
    const b = svc.getHistory("P-200");
    expect(b).toEqual(a);
    expect(a.every((e) => e.source === "demo")).toBe(true);
  });

  it("肺结节缺少 sizeMm → unknown + missing, 不再随机 2-22mm 定级", () => {
    const a = svc.scoreLung({});
    const b = svc.scoreLung({});
    expect(b).toEqual(a);
    expect(a.score).toBe("unknown");
    expect(a.sizeMm).toBeNull();
    expect(a.missing).toContain("sizeMm");
    expect(a.category).toContain("unknown");
    expect(a.findings.join("")).toContain("sizeMm");
  });

  it("肺结节有 sizeMm → 按阈值正常分级", () => {
    expect(svc.scoreLung({ noduleSizeMm: 5 }).score).toBe("2");
    expect(svc.scoreLung({ noduleSizeMm: 10 }).score).toBe("4A");
    expect(svc.scoreLung({ noduleSizeMm: 20 }).score).toBe("4B");
    expect(
      svc.scoreLung({ noduleSizeMm: 10, spiculatedMargin: true }).score,
    ).toBe("4X");
  });

  it("乳腺缺少 biradsCategory → unknown + missing, 不再随机取字典", () => {
    const a = svc.scoreBreast({});
    const b = svc.scoreBreast({});
    expect(b).toEqual(a);
    expect(a.score).toBe("unknown");
    expect(a.missing).toContain("biradsCategory");
    expect(a.category).toContain("unknown");
  });

  it("乳腺有合法 biradsCategory → 返回对应规则", () => {
    const r = svc.scoreBreast({ biradsCategory: "4A" });
    expect(r.score).toBe("4A");
    expect(r.category).toBe("BI-RADS 4A");
  });

  it("乳腺非法 biradsCategory → unknown, 不再回退到随机/错误分级", () => {
    const r = svc.scoreBreast({ biradsCategory: "NOT-A-CLASS" });
    expect(r.score).toBe("unknown");
    expect(r.category).toContain("unknown");
  });
});
