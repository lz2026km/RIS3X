import {
  deterministicDicomUid,
  generateDicomUid,
  isValidDicomUid,
} from "./dicom-uid";

describe("dicom-uid", () => {
  it("生成纯数字点分且不超过 64 字符的合法 UID", () => {
    const uid = generateDicomUid();
    expect(uid).toMatch(/^2\.25\.\d+$/);
    expect(uid.length).toBeLessThanOrEqual(64);
    expect(isValidDicomUid(uid)).toBe(true);
  });

  it("多次生成不重复", () => {
    const set = new Set(Array.from({ length: 100 }, () => generateDicomUid()));
    expect(set.size).toBe(100);
  });

  it("确定性 UID 同一 seed 恒同值, 不同 seed 不同值", () => {
    expect(deterministicDicomUid("exam:t1:e1")).toBe(
      deterministicDicomUid("exam:t1:e1"),
    );
    expect(deterministicDicomUid("exam:t1:e1")).not.toBe(
      deterministicDicomUid("exam:t1:e2"),
    );
  });

  it("非法 UID 被拒绝", () => {
    expect(isValidDicomUid("1.2.840.10008.EX1")).toBe(false);
    expect(isValidDicomUid("1..2")).toBe(false);
    expect(isValidDicomUid("")).toBe(false);
  });
});
