// @vitest-environment node
/**
 * [v3.0.6.37-1] w12PatientHandlers 演示种子「完全惰性 + 与 canonical 同步」回归
 * (MOCK-STORE-AUDIT §4.3):
 *   - 模块加载时不固化演示数据, 首个请求才播种;
 *   - 首个请求先等待 IndexedDB 恢复完成, 因此「刷新前」写入 canonical 的患者
 *     会出现在演示域 (微信绑定用户等), 而不是基于恢复前的基线快照播种后一错到底。
 *
 * 模拟刷新: 第一会话写入患者并落盘 → vi.resetModules() 丢弃内存态 →
 * 重新导入 store/handlers → 首个请求不预先 initStore, 由 handler 自己完成恢复与播种。
 */
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { setupServer } from "msw/node";
import Dexie from "dexie";
import { IDBKeyRange as FakeIDBKeyRange } from "fake-indexeddb";

// 单元测试只注入了 fake-indexeddb 的 indexedDB, 缺 IDBKeyRange 时 Dexie 打开数据库会抛错
(globalThis as { IDBKeyRange?: unknown }).IDBKeyRange = FakeIDBKeyRange;
Dexie.dependencies.indexedDB = indexedDB;
Dexie.dependencies.IDBKeyRange = FakeIDBKeyRange;

const BASE = "http://localhost:5173/api/v1";

const LAZY_PATIENT = {
  id: "PAT-W12-LAZY",
  name: "惰性种子患者",
  gender: "女",
  phone: "13800009999",
  idCard: "110101199001019999",
};

type MockCollection = Parameters<typeof import("../store").list>[0];

let server: ReturnType<typeof setupServer> | null = null;

beforeAll(async () => {
  (globalThis as unknown as { location?: { href: string } }).location = {
    href: "http://localhost:5173/",
  };

  // 第一会话: 写入患者并持久化到 IndexedDB
  const firstStore = await import("../store");
  await firstStore.initStore();
  firstStore.create(
    "patients" as MockCollection,
    LAZY_PATIENT as { id: string },
  );
  await firstStore.flushPersistence();

  // 模拟刷新: 丢弃所有模块内存态 (IndexedDB 保留)
  vi.resetModules();

  // 刷新后的新模块图: handler 首个请求时才初始化演示种子
  const { wechatHandlers, w12PatientHandlers } =
    await import("../w12PatientHandlers");
  server = setupServer(...wechatHandlers, ...w12PatientHandlers);
  server.listen({ onUnhandledRequest: "error" });
});

afterAll(async () => {
  server?.close();
  const freshStore = await import("../store");
  await freshStore.resetStore();
});

describe("w12 演示种子惰性同步 canonical", () => {
  it("刷新恢复完成后播种: 刷新前写入的患者出现在首个响应", async () => {
    // 不预先 initStore: 首个请求触发 ensureHydrated → ensureDemoSeeded
    const res = await fetch(`${BASE}/wechat/users`);
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      data: { items: Array<{ boundPatientId?: string }> };
    };
    const bound = body.data.items.map((u) => u.boundPatientId);
    expect(bound).toContain(LAZY_PATIENT.id);
    // 患者池按 id 去重, 不产生重复绑定
    expect(new Set(bound).size).toBe(bound.length);
  });

  it("首请求之后 canonical 增删仍由请求读路径实时反映", async () => {
    const freshStore = await import("../store");
    // 演示种子已构建后再新增患者: 列表类种子不重建 (保留运行时演示态),
    // 但按条件查找的读路径直接查 canonical, 必须立即命中。
    freshStore.create(
      "patients" as MockCollection,
      {
        id: "PAT-W12-AFTER",
        name: "播种后患者",
        phone: "13700007777",
        idCard: "110101199002027777",
      } as { id: string },
    );

    const res = await fetch(`${BASE}/self-registration/identify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone: "13700007777" }),
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      data: { matched: { patientId: string }; source: string };
    };
    expect(body.data.matched.patientId).toBe("PAT-W12-AFTER");
    expect(body.data.source).toBe("db");
  });
});
