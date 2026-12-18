// [G005 P1-4] 用户职称/资历命名空间字典完整性
// [v3.0.6.27-1] 命名空间已按语言拆分: zh 在 userCredentials.ts, en 在 userCredentials.en.ts
import { describe, it, expect } from "vitest";
import dict from "../namespaces/userCredentials";
import enDict from "../namespaces/userCredentials.en";

describe("userCredentials namespace", () => {
  const merged = { zh: dict.zh, en: enDict.en };

  it("zh/en 键集合一致", () => {
    expect(Object.keys(merged.zh).sort()).toEqual(
      Object.keys(merged.en).sort(),
    );
  });

  it("覆盖全部职称与资历选项", () => {
    for (const k of [
      "chief",
      "associateChief",
      "attending",
      "resident",
      "technician",
      "nurse",
    ]) {
      expect(merged.zh).toHaveProperty(`userCredentials.title.${k}`);
      expect(merged.en).toHaveProperty(`userCredentials.title.${k}`);
    }
    for (const k of ["chief", "senior", "attending", "resident"]) {
      expect(merged.zh).toHaveProperty(`userCredentials.seniority.${k}`);
      expect(merged.en).toHaveProperty(`userCredentials.seniority.${k}`);
    }
  });
});
