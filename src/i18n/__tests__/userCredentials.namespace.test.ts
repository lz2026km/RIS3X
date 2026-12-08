// [G005 P1-4] 用户职称/资历命名空间字典完整性
import { describe, it, expect } from "vitest";
import dict from "../namespaces/userCredentials";

describe("userCredentials namespace", () => {
  it("zh/en 键集合一致", () => {
    expect(Object.keys(dict.zh).sort()).toEqual(Object.keys(dict.en).sort());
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
      expect(dict.zh).toHaveProperty(`userCredentials.title.${k}`);
      expect(dict.en).toHaveProperty(`userCredentials.title.${k}`);
    }
    for (const k of ["chief", "senior", "attending", "resident"]) {
      expect(dict.zh).toHaveProperty(`userCredentials.seniority.${k}`);
      expect(dict.en).toHaveProperty(`userCredentials.seniority.${k}`);
    }
  });
});
