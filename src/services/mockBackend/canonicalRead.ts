/**
 * [v3.0.6.37-1] canonical store 优先、模块内演示 seed 兜底的统一读取工具。
 *
 * 背景 (docs/MOCK-STORE-AUDIT.md §4.8): 多个 handler 文件同时持有 canonical 集合与
 * 模块内 seed 数组, 读路径各自实现「先查 store、再回退 seed」, 未知 id 的处理也不一致
 * (返回 null / 回退种子第 0 条 / 伪造成功)。本模块把这些读取语义收拢到一处:
 *
 *   - `canonicalRows` / `canonicalFind`: canonical 集合快照 / 单条, store 未就绪时不抛错。
 *   - `seedFind`: 本地 seed 单条 (id 统一字符串化)。
 *   - `findCanonicalOrSeed`: canonical 命中优先, 未命中回退 seed。
 *   - `readCanonicalOrSeed`: 同上, 并可选在未知 id 时直接返回 404 响应,
 *     调用方用 `instanceof Response` 一行转发。
 *
 * 写路径不在此模块: canonical 是唯一事实源, 写操作应直接写 store (patch/remove)。
 */
import { get as storeGet, list as storeList } from "./store";

export type MockCollection = Parameters<typeof storeList>[0];
export type StoreRow = Record<string, unknown> & { id?: string };

/** canonical 集合快照; store 未就绪时返回空数组 (与各文件旧实现一致) */
export function canonicalRows(collection: MockCollection): StoreRow[] {
  try {
    return storeList<StoreRow>(collection);
  } catch {
    return [];
  }
}

/** canonical 单条; store 未就绪或未命中返回 null */
export function canonicalFind(
  collection: MockCollection,
  id: string,
): StoreRow | null {
  try {
    return storeGet<StoreRow>(collection, id) ?? null;
  } catch {
    return null;
  }
}

/** 本地 seed 单条 (id 统一字符串化, 数字 id 的 seed 也能命中) */
export function seedFind(seed: StoreRow[], id: string): StoreRow | null {
  return seed.find((x) => String(x.id) === id) ?? null;
}

/** canonical 优先, 本地 seed 兜底 */
export function findCanonicalOrSeed(
  collection: MockCollection,
  id: string,
  seed: StoreRow[],
): StoreRow | null {
  return canonicalFind(collection, id) ?? seedFind(seed, id);
}

/** 未知 id 时生成 404 响应 (由调用方决定响应体, 通常用 msw 的 HttpResponse.json) */
export type NotFoundFactory = (id: string) => Response;

/**
 * canonical 优先、seed 兜底; 传入 `notFound` 时未知 id 直接返回 404 响应。
 *
 * 重载保证返回类型:
 *   - 不传 notFound: `StoreRow | null`
 *   - 传 notFound:   `StoreRow | Response` (调用方 `if (r instanceof Response) return r;`)
 */
export function readCanonicalOrSeed(
  collection: MockCollection,
  id: string,
  seed: StoreRow[],
): StoreRow | null;
export function readCanonicalOrSeed(
  collection: MockCollection,
  id: string,
  seed: StoreRow[],
  notFound: NotFoundFactory,
): StoreRow | Response;
export function readCanonicalOrSeed(
  collection: MockCollection,
  id: string,
  seed: StoreRow[],
  notFound?: NotFoundFactory,
): StoreRow | Response | null {
  const row = findCanonicalOrSeed(collection, id, seed);
  if (row) return row;
  return notFound ? notFound(id) : null;
}
