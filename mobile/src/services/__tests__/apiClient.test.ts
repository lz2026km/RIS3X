import { describe, expect, it } from "vitest";
import { ApiClientError, normalizeApiEnvelope, unwrapList } from "../apiClient";

describe("normalizeApiEnvelope", () => {
  it("unwraps success envelopes", () => {
    expect(
      normalizeApiEnvelope<{ id: string }>({
        success: true,
        data: { id: "R1" },
      }),
    ).toEqual({ id: "R1" });
  });

  it("passes raw payloads through", () => {
    expect(
      normalizeApiEnvelope<{ items: number[] }>({ items: [1, 2] }),
    ).toEqual({
      items: [1, 2],
    });
  });

  it("throws ApiClientError on failure envelopes", () => {
    expect(() =>
      normalizeApiEnvelope({
        success: false,
        error: { code: "E1", message: "请求失败" },
      }),
    ).toThrowError(ApiClientError);
  });
});

describe("unwrapList", () => {
  it("accepts bare arrays", () => {
    expect(unwrapList<number>([1, 2, 3])).toEqual([1, 2, 3]);
  });

  it("accepts { items } payloads", () => {
    expect(unwrapList<string>({ items: ["a"], total: 1 })).toEqual(["a"]);
  });

  it("accepts { data } payloads", () => {
    expect(unwrapList<{ id: string }>({ data: [{ id: "P1" }] })).toEqual([
      { id: "P1" },
    ]);
  });

  it("returns an empty array for unknown shapes", () => {
    expect(unwrapList({ total: 0 })).toEqual([]);
    expect(unwrapList(null)).toEqual([]);
  });
});
