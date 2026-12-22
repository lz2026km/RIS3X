// @vitest-environment node
/**
 * [v3.0.6.37-1] canonicalRead 公共读取工具回归 (MOCK-STORE-AUDIT §4.8):
 *   - canonical 命中优先于同 id 的本地 seed;
 *   - canonical 未命中时回退 seed (id 统一字符串化);
 *   - 未知 id 默认返回 null, 传入 notFound 工厂时直接返回 404 响应;
 *   - canonicalRows 返回 canonical 快照。
 */
import { describe, it, expect, beforeAll } from "vitest";
import { initStore, create, list } from "../store";
import {
  canonicalFind,
  canonicalRows,
  findCanonicalOrSeed,
  readCanonicalOrSeed,
  seedFind,
} from "../canonicalRead";

type MockCollection = Parameters<typeof list>[0];
type Row = Record<string, unknown>;

const jsonResponse = (body: unknown, status = 404) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

beforeAll(async () => {
  await initStore();
});

describe("canonicalRead", () => {
  it("canonical 命中优先于同 id 的 seed", () => {
    create(
      "patients" as MockCollection,
      { id: "PAT-CR-1", name: "canonical 患者" } as { id: string },
    );
    const seed: Row[] = [
      { id: "PAT-CR-1", name: "seed 患者" },
      { id: "P001", name: "张伟" },
    ];

    expect(canonicalFind("patients" as MockCollection, "PAT-CR-1")?.name).toBe(
      "canonical 患者",
    );
    expect(
      findCanonicalOrSeed("patients" as MockCollection, "PAT-CR-1", seed)?.name,
    ).toBe("canonical 患者");
  });

  it("canonical 未命中时回退 seed, 数字 id 也能命中", () => {
    const seed: Row[] = [{ id: 7, name: "数字 id seed" }];

    expect(seedFind(seed, "7")?.name).toBe("数字 id seed");
    expect(
      findCanonicalOrSeed("patients" as MockCollection, "PAT-CR-MISS", seed),
    ).toBeNull();
    expect(
      findCanonicalOrSeed("patients" as MockCollection, "7", seed)?.name,
    ).toBe("数字 id seed");
  });

  it("未知 id 默认返回 null", () => {
    expect(
      readCanonicalOrSeed("patients" as MockCollection, "PAT-CR-MISS", []),
    ).toBeNull();
  });

  it("传入 notFound 工厂时未知 id 返回 404 响应", async () => {
    const result = readCanonicalOrSeed(
      "patients" as MockCollection,
      "PAT-CR-MISS",
      [],
      (id) =>
        jsonResponse({
          success: false,
          error: { code: "NOT_FOUND", message: `患者 ${id} 不存在` },
        }),
    );
    expect(result).toBeInstanceOf(Response);
    const response = result as Response;
    expect(response.status).toBe(404);
    const body = (await response.json()) as Row;
    expect((body.error as Row).code).toBe("NOT_FOUND");
    expect((body.error as Row).message).toContain("PAT-CR-MISS");
  });

  it("notFound 工厂在命中时不执行", () => {
    let called = 0;
    const row = readCanonicalOrSeed(
      "patients" as MockCollection,
      "PAT-CR-1",
      [],
      () => {
        called += 1;
        return jsonResponse({});
      },
    );
    expect(row).not.toBeInstanceOf(Response);
    expect((row as Row).name).toBe("canonical 患者");
    expect(called).toBe(0);
  });

  it("canonicalRows 返回包含新建行的快照", () => {
    const rows = canonicalRows("patients" as MockCollection);
    expect(rows.some((r) => String(r.id) === "PAT-CR-1")).toBe(true);
  });
});
