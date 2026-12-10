// [v3.0.6.21-2] 确定性工具自检: 同种子同结果, 不同种子分散取值。
import { hashString, pickBySeed, seededUnit } from "./deterministic.util";

describe("deterministic.util", () => {
  it("hashString / seededUnit 对同一输入恒定", () => {
    expect(hashString("study-1")).toBe(hashString("study-1"));
    expect(seededUnit("study-1")).toBe(seededUnit("study-1"));
    expect(seededUnit("study-1")).toBeGreaterThanOrEqual(0);
    expect(seededUnit("study-1")).toBeLessThan(1);
  });

  it("pickBySeed 稳定选取且空数组返回 undefined", () => {
    const items = ["CT", "MR", "US", "DR"] as const;
    expect(pickBySeed(items, "exam-1")).toBe(pickBySeed(items, "exam-1"));
    expect(items).toContain(pickBySeed(items, "exam-1"));
    expect(pickBySeed([], "exam-1")).toBeUndefined();
  });
});
