import { AiDiagnosisService } from "./ai-diagnosis.service";

describe("AiDiagnosisService 演示数据规范化", () => {
  let svc: AiDiagnosisService;

  beforeEach(() => {
    svc = new AiDiagnosisService();
  });

  it("analyzeLungCad 无真实模型结果 → 空病灶 + simulated + modelVersion demo + notice", async () => {
    const res = await svc.analyzeLungCad("STUDY-DEMO-001");
    const data = res.data;
    expect(data.nodules).toEqual([]);
    expect(data.noduleCount).toBe(0);
    expect(data.simulated).toBe(true);
    expect(data.modelVersion).toBe("demo");
    expect(data.notice).toBeTruthy();
    expect(data.recommendation).toContain("复核");
  });

  it("analyzeLungCad 同一 studyId 两次结果一致, 不再按哈希虚构解剖", async () => {
    const a = await svc.analyzeLungCad("STUDY-DEMO-002");
    const b = await svc.analyzeLungCad("STUDY-DEMO-002");
    expect(b.data).toEqual(a.data);
    expect(a.data.nodules).toEqual([]);
    expect(a.data.noduleCount).toBe(0);
  });

  it("accuracy 返回固定演示值且标记 simulated, 两次一致", async () => {
    const req = {
      startDate: "2026-01-01T00:00:00.000Z",
      endDate: "2026-01-31T00:00:00.000Z",
    };
    const a = await svc.accuracy(req);
    const b = await svc.accuracy(req);
    expect(b).toEqual(a);
    expect(a.simulated).toBe(true);
    expect(a.accuracy).toBe(91.2);
    expect(a.totalCases).toBe(1200);
    expect(a.aiPositive + a.aiNegative).toBe(a.totalCases);
    expect(a.physicianPositive + a.physicianNegative).toBe(a.totalCases);
  });

  it("trend 确定性生成且每个点标记 simulated", async () => {
    const req = {
      startDate: "2026-01-01T00:00:00.000Z",
      endDate: "2026-01-10T00:00:00.000Z",
    };
    const a = await svc.trend(req);
    const b = await svc.trend(req);
    expect(b).toEqual(a);
    expect(a).toHaveLength(9);
    expect(a.every((p) => p.simulated === true)).toBe(true);
    for (const point of a) {
      expect(point.sensitivity).toBeGreaterThanOrEqual(88);
      expect(point.sensitivity).toBeLessThanOrEqual(96);
      expect(point.specificity).toBeGreaterThanOrEqual(86);
      expect(point.specificity).toBeLessThanOrEqual(94);
      expect(point.accuracy).toBeGreaterThanOrEqual(87);
      expect(point.accuracy).toBeLessThanOrEqual(95);
    }
  });
});
