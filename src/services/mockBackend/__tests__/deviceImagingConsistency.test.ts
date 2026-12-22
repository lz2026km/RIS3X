/**
 * [v3.0.6.36-1] 设备与影像数据一致回归:
 *   1. 机房 CRUD 回写 canonical 'devices' (MOCK-STORE-AUDIT §4.5):
 *      新增后重新查询/重载可见, 修改/删除命中 canonical 记录, 未知 id 返回 404。
 *   2. 影像对比序列明细 (MOCK-STORE-AUDIT §4.6):
 *      canonical 检查的 series 按检查字段确定性派生、字段完整; 无依据时为空数组。
 */
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { setupServer } from "msw/node";
import Dexie from "dexie";
import { IDBKeyRange as FakeIDBKeyRange } from "fake-indexeddb";

// 单元测试环境只注入了 fake-indexeddb 的 indexedDB, 缺少 IDBKeyRange,
// Dexie 打开数据库会抛 MissingAPIError。补齐后「刷新 → 从 IndexedDB 恢复」才可被真实验证。
(globalThis as { IDBKeyRange?: unknown }).IDBKeyRange = FakeIDBKeyRange;
Dexie.dependencies.indexedDB = indexedDB;
Dexie.dependencies.IDBKeyRange = FakeIDBKeyRange;

// 先补齐 Dexie 依赖, 再加载 store/handlers (store 在构造 Dexie 子类时捕获依赖)
const { initStore, create, get, list, flushPersistence } =
  await import("../store");
const { w5ApptHandlers } = await import("../w5ApptHandlers");
const { imagingCompareHandlers } = await import("../imagingCompareHandlers");

type MockCollection = Parameters<typeof list>[0];
type Row = Record<string, unknown>;

const BASE = "http://localhost:5173/api/v1";

const requestJson = async (path: string, init?: RequestInit) => {
  const res = await fetch(`${BASE}${path}`, init);
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
};

const getJson = (path: string) => requestJson(path);

const postJson = (path: string, body: unknown) =>
  requestJson(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

const patchJson = (path: string, body: unknown) =>
  requestJson(path, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

const deleteJson = (path: string) => requestJson(path, { method: "DELETE" });

beforeAll(async () => {
  // Node 无 location: 给相对路径 MSW handler 提供解析基准 (浏览器/jsdom 中已有 location)
  if (typeof window === "undefined") {
    (globalThis as unknown as { location?: { href: string } }).location = {
      href: "http://localhost:5173/",
    };
  }
  await initStore();
});

describe("机房 CRUD 回写 canonical devices", () => {
  const server = setupServer(...w5ApptHandlers);
  beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
  afterAll(() => server.close());

  it("新增机房写入 canonical, 重新查询可见", async () => {
    const created = await postJson("/appointments/rooms", {
      name: "测试 CT 机房",
      modality: "CT",
      location: "门诊楼1F-放射科",
      maxPerSlot: 6,
      status: "ACTIVE",
    });
    expect(created.status).toBe(201);
    const id = created.body.data.id as string;

    // 写的是 canonical devices, 而不是会话级覆盖层
    const device = get<Row>("devices" as MockCollection, id);
    expect(device?.room).toBe("测试 CT 机房");
    expect(device?.modality).toBe("CT");
    expect(device?.status).toBe("运行中");
    expect(device?.maxPerSlot).toBe(6);

    // 重新查询 (列表以 canonical 为准)
    const rooms = await getJson("/appointments/rooms");
    const room = (rooms.body.data as Row[]).find((r) => r.id === id);
    expect(room).toMatchObject({
      id,
      name: "测试 CT 机房",
      modality: "CT",
      location: "门诊楼1F-放射科",
      maxPerSlot: 6,
      status: "ACTIVE",
    });
  });

  it("修改机房更新 canonical 记录", async () => {
    const created = await postJson("/appointments/rooms", {
      name: "待改名机房",
      modality: "MR",
    });
    const id = created.body.data.id as string;

    const patched = await patchJson(`/appointments/rooms/${id}`, {
      name: "改名 MR 机房",
      status: "MAINTENANCE",
      maxPerSlot: 2,
    });
    expect(patched.status).toBe(200);
    expect(patched.body.data.name).toBe("改名 MR 机房");
    expect(patched.body.data.status).toBe("MAINTENANCE");
    expect(patched.body.data.maxPerSlot).toBe(2);

    const device = get<Row>("devices" as MockCollection, id);
    expect(device?.room).toBe("改名 MR 机房");
    expect(device?.status).toBe("维护中");

    const rooms = await getJson("/appointments/rooms");
    expect((rooms.body.data as Row[]).find((r) => r.id === id)).toMatchObject({
      name: "改名 MR 机房",
      status: "MAINTENANCE",
    });
  });

  it("删除机房移除 canonical 记录", async () => {
    const created = await postJson("/appointments/rooms", {
      name: "待删除机房",
      modality: "DR",
    });
    const id = created.body.data.id as string;
    expect(get<Row>("devices" as MockCollection, id)).toBeTruthy();

    const deleted = await deleteJson(`/appointments/rooms/${id}`);
    expect(deleted.status).toBe(200);
    expect(get<Row>("devices" as MockCollection, id)).toBeUndefined();

    const rooms = await getJson("/appointments/rooms");
    expect((rooms.body.data as Row[]).some((r) => r.id === id)).toBe(false);
  });

  it("未知 id 修改/删除返回 404", async () => {
    const patched = await patchJson("/appointments/rooms/ROOM-NOT-EXIST", {
      name: "不存在",
    });
    expect(patched.status).toBe(404);
    expect(patched.body.success).toBe(false);

    const deleted = await deleteJson("/appointments/rooms/ROOM-NOT-EXIST");
    expect(deleted.status).toBe(404);
    expect(deleted.body.success).toBe(false);
  });

  it("刷新 (模块重载 + IndexedDB 恢复) 后新建机房仍可见", async () => {
    const created = await postJson("/appointments/rooms", {
      name: "持久化机房",
      modality: "US",
      location: "门诊楼2F-超声科",
    });
    const id = created.body.data.id as string;
    await flushPersistence();

    // 模拟刷新: 丢弃模块内存态, 从同一个 IndexedDB 重新初始化
    vi.resetModules();
    const freshStore = await import("../store");
    await freshStore.initStore();
    const restored = freshStore.get<Row>(
      "devices" as Parameters<typeof list>[0],
      id,
    );
    expect(restored?.room).toBe("持久化机房");
    expect(
      freshStore
        .list<Row>("devices" as Parameters<typeof list>[0])
        .some((d) => d.id === id),
    ).toBe(true);
  });
});

describe("影像对比序列明细派生", () => {
  const server = setupServer(...imagingCompareHandlers);
  beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
  afterAll(() => server.close());

  it("canonical 检查派生完整且确定的序列明细", async () => {
    createExam("EX-IMG-1", "PAT-IMG-1", {
      modality: "CT",
      bodyPart: "胸部",
      imagesAcquired: 180,
    });

    const first = await getJson("/imaging-compare/patients/PAT-IMG-1/studies");
    expect(first.body.data.source).toBe("db");
    const study = first.body.data.studies[0] as {
      studyInstanceUid: string;
      studyDate: string;
      modality: string;
      seriesSource: string;
      series: Array<Record<string, unknown>>;
    };
    expect(study.modality).toBe("CT");
    expect(study.seriesSource).toBe("modality-derived");
    expect(study.series.length).toBeGreaterThan(0);

    let total = 0;
    for (const s of study.series) {
      expect(String(s.seriesInstanceUid)).toMatch(/^1\.2\.826\./);
      expect(s.studyInstanceUid).toBe(study.studyInstanceUid);
      expect(s.modality).toBe("CT");
      expect(String(s.seriesDescription)).toContain("CT");
      expect(String(s.seriesDescription)).toContain("胸部");
      expect(Number(s.instanceCount)).toBeGreaterThan(0);
      expect(s.studyDate).toBe(study.studyDate);
      total += Number(s.instanceCount);
    }
    // 序列实例数合计 = 检查级实例数
    expect(total).toBe(180);

    // 确定性: 同一检查重复查询结果完全一致
    const second = await getJson("/imaging-compare/patients/PAT-IMG-1/studies");
    expect(second.body.data.studies).toEqual(first.body.data.studies);
  });

  it("行上的 DICOM 序列元数据优先于模态派生", async () => {
    createExam("EX-IMG-2", "PAT-IMG-2", {
      modality: "MR",
      bodyPart: "头颅",
      seriesInstanceUid: "1.2.3.4.5",
      seriesDescription: "T2 矢状位",
      instanceCount: 64,
    });
    const { body } = await getJson(
      "/imaging-compare/patients/PAT-IMG-2/studies",
    );
    const study = body.data.studies[0] as {
      seriesSource: string;
      series: Array<Record<string, unknown>>;
    };
    expect(study.seriesSource).toBe("dicom-fields");
    expect(study.series).toHaveLength(1);
    expect(study.series[0]!.seriesInstanceUid).toBe("1.2.3.4.5");
    expect(study.series[0]!.seriesDescription).toBe("T2 矢状位");
    expect(study.series[0]!.instanceCount).toBe(64);
  });

  it("行自带 series 数组时归一后使用", async () => {
    createExam("EX-IMG-3", "PAT-IMG-3", {
      modality: "CT",
      bodyPart: "腹部",
      series: [
        {
          seriesInstanceUid: "1.2.3.1",
          seriesDescription: "动脉期",
          instanceCount: 50,
        },
        { seriesDescription: "静脉期" },
      ],
    });
    const { body } = await getJson(
      "/imaging-compare/patients/PAT-IMG-3/studies",
    );
    const study = body.data.studies[0] as {
      studyInstanceUid: string;
      seriesSource: string;
      series: Array<Record<string, unknown>>;
    };
    expect(study.seriesSource).toBe("exam-series");
    expect(study.series).toHaveLength(2);
    expect(study.series[0]!.seriesInstanceUid).toBe("1.2.3.1");
    expect(study.series[1]!.seriesInstanceUid).toBe(
      `${study.studyInstanceUid}.2`,
    );
    expect(study.series[1]!.instanceCount).toBe(0);
  });

  it("无派生依据时返回空数组", async () => {
    // 检查行没有 modality/bodyPart/实例数等任何序列依据
    create(
      "exams" as MockCollection,
      {
        id: "EX-IMG-4",
        patientId: "PAT-IMG-4",
      } as { id: string },
    );
    const { body } = await getJson(
      "/imaging-compare/patients/PAT-IMG-4/studies",
    );
    const study = body.data.studies[0] as {
      seriesSource: string;
      series: unknown[];
    };
    expect(study.series).toEqual([]);
    expect(study.seriesSource).toBe("none");
  });

  it("种子患者仍保留演示序列", async () => {
    const { body } = await getJson("/imaging-compare/patients/P1001/studies");
    expect(body.data.source).toBe("seed");
    expect(body.data.studies[0].series.length).toBeGreaterThan(0);
  });
});

/** 新建一条 canonical 检查 (影像对比读 exams) */
function createExam(
  id: string,
  patientId: string,
  extra: Record<string, unknown>,
): void {
  create(
    "exams" as MockCollection,
    {
      id,
      patientId,
      accessionNumber: `ACC-${id}`,
      examAt: "2026-12-20T09:00:00.000Z",
      ...extra,
    } as { id: string },
  );
}
