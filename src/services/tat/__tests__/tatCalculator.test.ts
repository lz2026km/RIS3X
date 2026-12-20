/**
 * [v3.0.6.32-1 D] TAT 计算器单元测试
 * 全部使用固定时间戳, 不依赖当前时间。
 */
import { describe, it, expect } from "vitest";
import {
  computeReportTat,
  summarizeTat,
  toEpochMs,
  isCancelledStatus,
  type TatResult,
} from "../tatCalculator";

describe("computeReportTat - 正常值", () => {
  it("检查开始 → 签发: 90 分钟", () => {
    const r = computeReportTat({
      examStartedAt: "2026-08-01T08:00:00.000Z",
      reportSignedAt: "2026-08-01T09:30:00.000Z",
    });
    expect(r).toEqual({
      minutes: 90,
      startAt: "2026-08-01T08:00:00.000Z",
      endAt: "2026-08-01T09:30:00.000Z",
      startNode: "examStartedAt",
      endNode: "reportSignedAt",
      excluded: null,
    });
  });

  it("保留 1 位小数 (30 秒 = 0.5 分钟)", () => {
    const r = computeReportTat({
      examStartedAt: "2026-08-01T08:00:00.000Z",
      reportSignedAt: "2026-08-01T08:00:30.000Z",
    });
    expect(r.minutes).toBe(0.5);
  });

  it("接受 epoch 毫秒与 Date 实例", () => {
    const start = Date.UTC(2026, 7, 1, 8, 0, 0);
    const r = computeReportTat({
      examStartedAt: start,
      reportSignedAt: new Date(start + 45 * 60000),
    });
    expect(r.minutes).toBe(45);
  });
});

describe("computeReportTat - 边界: 未签发不计算", () => {
  it("无 signedAt/publishedAt → not-issued, minutes 为 null", () => {
    const r = computeReportTat({
      examStartedAt: "2026-08-01T08:00:00.000Z",
      reportCreatedAt: "2026-08-01T08:10:00.000Z",
    });
    expect(r.minutes).toBeNull();
    expect(r.excluded).toBe("not-issued");
  });

  it("未签发即便有创建时间也不以创建时间充当签发", () => {
    const r = computeReportTat({
      examStartedAt: "2026-08-01T08:00:00.000Z",
      reportCreatedAt: "2026-08-01T08:10:00.000Z",
    });
    expect(r.endAt).toBeNull();
    expect(r.endNode).toBeNull();
  });

  it("签发缺失时回退 publishedAt", () => {
    const r = computeReportTat({
      examStartedAt: "2026-08-01T08:00:00.000Z",
      reportPublishedAt: "2026-08-01T10:00:00.000Z",
    });
    expect(r.minutes).toBe(120);
    expect(r.endNode).toBe("reportPublishedAt");
  });
});

describe("computeReportTat - 边界: 已取消/已撤回不计算", () => {
  it("examState=CANCELLED → cancelled (即便已签发)", () => {
    const r = computeReportTat({
      examStartedAt: "2026-08-01T08:00:00.000Z",
      reportSignedAt: "2026-08-01T09:00:00.000Z",
      examState: "CANCELLED",
    });
    expect(r.minutes).toBeNull();
    expect(r.excluded).toBe("cancelled");
  });

  it("cancelledAt 存在 → cancelled", () => {
    const r = computeReportTat({
      examStartedAt: "2026-08-01T08:00:00.000Z",
      reportSignedAt: "2026-08-01T09:00:00.000Z",
      cancelledAt: "2026-08-01T08:30:00.000Z",
    });
    expect(r.excluded).toBe("cancelled");
  });

  it("中文/大小写状态均识别", () => {
    expect(isCancelledStatus("已取消")).toBe(true);
    expect(isCancelledStatus("cancelled")).toBe(true);
    expect(isCancelledStatus("WITHDRAWN")).toBe(true);
    expect(isCancelledStatus("PUBLISHED")).toBe(false);
    expect(isCancelledStatus(null)).toBe(false);
  });
});

describe("computeReportTat - 跨天", () => {
  it("23:30 → 次日 01:00 = 90 分钟 (不按自然日切分)", () => {
    const r = computeReportTat({
      examStartedAt: "2026-08-01T23:30:00.000Z",
      reportSignedAt: "2026-08-02T01:00:00.000Z",
    });
    expect(r.minutes).toBe(90);
  });

  it("跨月/跨年同样按毫秒差", () => {
    const r = computeReportTat({
      examStartedAt: "2025-12-31T23:00:00.000Z",
      reportSignedAt: "2026-01-01T01:30:00.000Z",
    });
    expect(r.minutes).toBe(150);
  });
});

describe("computeReportTat - 异常时间戳", () => {
  it("签发时间非法 → invalid-timestamp", () => {
    const r = computeReportTat({
      examStartedAt: "2026-08-01T08:00:00.000Z",
      reportSignedAt: "not-a-date",
    });
    expect(r.excluded).toBe("invalid-timestamp");
  });

  it("开始时间非法 → invalid-timestamp", () => {
    const r = computeReportTat({
      examStartedAt: "oops",
      reportSignedAt: "2026-08-01T09:00:00.000Z",
    });
    expect(r.excluded).toBe("invalid-timestamp");
  });

  it("结束早于开始 (时钟漂移) → negative-duration 而非负值", () => {
    const r = computeReportTat({
      examStartedAt: "2026-08-01T10:00:00.000Z",
      reportSignedAt: "2026-08-01T09:00:00.000Z",
    });
    expect(r.minutes).toBeNull();
    expect(r.excluded).toBe("negative-duration");
  });

  it("toEpochMs: 缺失/非法均为 null, 合法返回毫秒", () => {
    expect(toEpochMs(null)).toBeNull();
    expect(toEpochMs(undefined)).toBeNull();
    expect(toEpochMs("")).toBeNull();
    expect(toEpochMs("bad")).toBeNull();
    expect(toEpochMs("2026-08-01T08:00:00.000Z")).toBe(
      Date.UTC(2026, 7, 1, 8, 0, 0),
    );
  });
});

describe("computeReportTat - 缺失节点", () => {
  it("无任何起点 → missing-start", () => {
    const r = computeReportTat({ reportSignedAt: "2026-08-01T09:00:00.000Z" });
    expect(r.excluded).toBe("missing-start");
  });

  it("起点优先级: examStartedAt > examCompletedAt > reportCreatedAt", () => {
    const base = {
      examStartedAt: "2026-08-01T08:00:00.000Z",
      examCompletedAt: "2026-08-01T08:20:00.000Z",
      reportCreatedAt: "2026-08-01T08:30:00.000Z",
      reportSignedAt: "2026-08-01T09:00:00.000Z",
    };
    expect(computeReportTat(base).startNode).toBe("examStartedAt");
    expect(
      computeReportTat({ ...base, examStartedAt: undefined }).startNode,
    ).toBe("examCompletedAt");
    expect(
      computeReportTat({
        ...base,
        examStartedAt: undefined,
        examCompletedAt: undefined,
      }).startNode,
    ).toBe("reportCreatedAt");
  });

  it("无终点优先于无起点: 未签发先报 not-issued", () => {
    const r = computeReportTat({});
    expect(r.excluded).toBe("not-issued");
  });
});

describe("summarizeTat - 聚合", () => {
  const r = (
    minutes: number | null,
    excluded: TatResult["excluded"] = null,
  ): TatResult => ({
    minutes,
    startAt: null,
    endAt: null,
    startNode: null,
    endNode: null,
    excluded,
  });

  it("平均值/中位数/P90/极值 + 排除计数", () => {
    const summary = summarizeTat([
      r(10),
      r(20),
      r(30),
      r(40),
      r(100),
      r(null, "not-issued"),
      r(null, "cancelled"),
      r(null, "not-issued"),
    ]);
    expect(summary.total).toBe(8);
    expect(summary.counted).toBe(5);
    expect(summary.avgMinutes).toBe(40); // (10+20+30+40+100)/5
    expect(summary.medianMinutes).toBe(30);
    expect(summary.p90Minutes).toBe(100);
    expect(summary.minMinutes).toBe(10);
    expect(summary.maxMinutes).toBe(100);
    expect(summary.excluded["not-issued"]).toBe(2);
    expect(summary.excluded.cancelled).toBe(1);
    expect(summary.excluded["invalid-timestamp"]).toBe(0);
  });

  it("空输入不产生 NaN", () => {
    const summary = summarizeTat([]);
    expect(summary.counted).toBe(0);
    expect(summary.avgMinutes).toBe(0);
    expect(summary.medianMinutes).toBe(0);
    expect(summary.p90Minutes).toBe(0);
  });

  it("P90 最近秩: 10 个样本取第 9 个", () => {
    const values = Array.from({ length: 10 }, (_, i) => r((i + 1) * 10));
    expect(summarizeTat(values).p90Minutes).toBe(90);
  });
});
