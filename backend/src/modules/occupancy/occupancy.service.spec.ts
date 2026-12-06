import { OccupancyService } from "./occupancy.service";

const makePrisma = (rooms: Array<Record<string, unknown>> = []) =>
  ({
    examRoom: { findMany: jest.fn().mockResolvedValue(rooms) },
  }) as never;

describe("OccupancyService 24h 趋势演示数据", () => {
  it("同一时刻两次请求结果一致, 历史点标记 demo, 当前小时标记 db", async () => {
    const svc = new OccupancyService(
      makePrisma([
        { id: "room-1", roomNo: "CT1", status: "occupied" },
        { id: "room-2", roomNo: "MR1", status: "idle" },
      ]),
    );
    const a = await svc.getTrends();
    const b = await svc.getTrends();
    expect(b).toEqual(a);
    expect(a).toHaveLength(24);
    expect(a[a.length - 1]!.source).toBe("db");
    expect(a[a.length - 1]!.occupied).toBe(1);
    expect(a[0]!.source).toBe("demo");
    for (const point of a) {
      expect(point.occupied).toBeGreaterThanOrEqual(0);
      expect(point.occupied).toBeLessThanOrEqual(point.total);
      expect(point.rate).toBeGreaterThanOrEqual(0);
      expect(point.rate).toBeLessThanOrEqual(100);
      expect(point.time).toMatch(/^\d{2}:00$/);
    }
  });

  it("无房间时全部为确定性 demo 数据", async () => {
    const svc = new OccupancyService(makePrisma([]));
    const a = await svc.getTrends();
    const b = await svc.getTrends();
    expect(b).toEqual(a);
    expect(a.every((p) => p.source === "demo")).toBe(true);
    expect(a.every((p) => p.total === 1)).toBe(true);
  });
});
