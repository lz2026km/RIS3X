import { BenchmarkService } from "./benchmark.service";
import { CacheService } from "../../cache/cache.service";
import { tenantStorage } from "../../common/interceptors/tenant-context.interceptor";

function makeCache(): CacheService {
  const store = new Map<string, unknown>();
  return {
    get: jest.fn(async (key: string) => store.get(key)),
    set: jest.fn(async (key: string, value: unknown) => {
      store.set(key, value);
    }),
    reset: jest.fn(async () => {
      store.clear();
    }),
  } as unknown as CacheService;
}

describe("BenchmarkService 演示数据规范化", () => {
  let svc: BenchmarkService;

  beforeEach(() => {
    svc = new BenchmarkService(makeCache());
  });

  it("stats 同一请求两次结果一致, 标记 source=demo, 范围保持", async () => {
    const a = await svc.stats();
    const b = await svc.stats();
    expect(b).toEqual(a);
    expect(a.source).toBe("demo");
    expect(a.totalExams).toBeGreaterThanOrEqual(3000);
    expect(a.totalExams).toBeLessThanOrEqual(8000);
    expect(a.positiveRate).toBeGreaterThanOrEqual(30);
    expect(a.positiveRate).toBeLessThanOrEqual(60);
    expect(a.gradeARate).toBeGreaterThanOrEqual(85);
    expect(a.gradeARate).toBeLessThanOrEqual(98);
    expect(a.totalCases).toBeGreaterThanOrEqual(2000);
    expect(a.totalCases).toBeLessThanOrEqual(10000);
  });

  it("stats 按 siteId 独立缓存且仍确定性", async () => {
    const cache = makeCache();
    const service = new BenchmarkService(cache);
    const all = await service.stats();
    const east = await service.stats("site-east");
    expect(await service.stats("site-east")).toEqual(east);
    expect(east.source).toBe("demo");
    const keys = (cache.set as jest.Mock).mock.calls.map((c) => c[0] as string);
    expect(keys.some((k) => k.endsWith(":site-east"))).toBe(true);
    expect(keys.some((k) => k.endsWith(":all"))).toBe(true);
    expect(east).not.toEqual(all);
  });

  it("stats 按 tenantId 隔离: 不同租户得到不同演示值", async () => {
    const a = await tenantStorage.run(
      { tenantId: "tenant-a", enforce: false },
      () => svc.stats(),
    );
    const b = await tenantStorage.run(
      { tenantId: "tenant-b", enforce: false },
      () => svc.stats(),
    );
    expect(a.source).toBe("demo");
    expect(b.source).toBe("demo");
    expect(a).not.toEqual(b);
  });

  it("compare 同一请求确定性, 标记 source=demo, 含 breakdown", async () => {
    const req = {
      metricCode: "positive_rate",
      timeRange: {
        start: "2026-01-01T00:00:00.000Z",
        end: "2026-12-31T00:00:00.000Z",
      },
      compareMode: "yoy" as const,
      dimension: "site" as const,
    };
    const a = await svc.compare(req);
    const b = await svc.compare(req);
    expect(b).toEqual(a);
    expect(a.source).toBe("demo");
    expect(a.current).toBeGreaterThanOrEqual(60);
    expect(a.current).toBeLessThanOrEqual(98);
    expect(a.previous).toBeLessThanOrEqual(a.current);
    expect(a.breakdown).toHaveLength(5);
    for (const item of a.breakdown!) {
      expect(item.current).toBeGreaterThanOrEqual(55);
      expect(item.current).toBeLessThanOrEqual(99);
      expect(item.previous).toBeGreaterThanOrEqual(50);
      expect(item.previous).toBeLessThanOrEqual(95);
    }
  });

  it("crossSite 同一请求确定性, 每院区标记 source=demo, 值域 50-100", async () => {
    const req = {
      metricCodes: ["exam_count", "grade_a_rate"],
      siteIds: ["site-1", "site-2"],
      timeRange: {
        start: "2026-01-01T00:00:00.000Z",
        end: "2026-12-31T00:00:00.000Z",
      },
    };
    const a = await svc.crossSite(req);
    const b = await svc.crossSite(req);
    expect(b).toEqual(a);
    expect(a).toHaveLength(2);
    for (const site of a) {
      expect(site.source).toBe("demo");
      for (const code of req.metricCodes) {
        expect(site.values[code]).toBeGreaterThanOrEqual(50);
        expect(site.values[code]).toBeLessThanOrEqual(100);
      }
    }
  });
});
