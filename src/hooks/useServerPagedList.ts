// [v3.0.6.17-3] 通用服务端分页/筛选列表 hook
// - fetcher 由调用方提供, 统一收到 { page, pageSize, filters }
// - 后端返回 { items, total } (或裸数组 + meta.total) 时统一解包
// - 300ms 防抖 + 请求序号竞态保护 (只接受最后一次请求的结果)
// - mode: "page" 单页拉取; "all" 从第 1 页循环拉取完整集合 (单页上限仍由调用方控制)
import { useCallback, useEffect, useRef, useState } from "react";
import { listItems } from "../services/api/client";

export interface ServerListResponse<T> {
  success?: boolean;
  data?: unknown;
  error?: { message?: string } | null;
  meta?: { total?: number } | null;
  items?: T[];
  total?: number;
}

export interface ServerListPage<T> {
  items: T[];
  total: number;
}

export interface ServerPageParams<F> {
  page: number;
  pageSize: number;
  filters: F;
}

export type ServerListFetcher<T, F> = (
  params: ServerPageParams<F>,
) => Promise<ServerListResponse<T>>;

export interface UseServerPagedListOptions<T, F> {
  fetcher: ServerListFetcher<T, F>;
  initialFilters: F;
  pageSize?: number;
  mode?: "page" | "all";
  maxPages?: number;
  enabled?: boolean;
  debounceMs?: number;
}

export interface UseServerPagedListResult<T, F> {
  items: T[];
  total: number;
  loading: boolean;
  error: string | null;
  page: number;
  setPage: (page: number) => void;
  pageSize: number;
  setPageSize: (size: number) => void;
  filters: F;
  setFilters: (next: F | ((prev: F) => F)) => void;
  reload: () => void;
}

export function readListPage<T>(
  res: ServerListResponse<T> | null | undefined,
): ServerListPage<T> {
  const items = listItems<T>(res ?? undefined);
  let total: number | undefined;
  const d = res?.data;
  if (d && typeof d === "object" && !Array.isArray(d)) {
    const raw = (d as { total?: unknown }).total;
    if (typeof raw === "number" && Number.isFinite(raw)) total = raw;
  }
  if (total === undefined && typeof res?.total === "number") {
    total = res.total;
  }
  if (total === undefined && typeof res?.meta?.total === "number") {
    total = res.meta.total;
  }
  return { items, total: total ?? items.length };
}

function sameFilters<F>(a: F, b: F): boolean {
  if (Object.is(a, b)) return true;
  try {
    return JSON.stringify(a) === JSON.stringify(b);
  } catch {
    return false;
  }
}

export function useServerPagedList<T, F>(
  options: UseServerPagedListOptions<T, F>,
): UseServerPagedListResult<T, F> {
  const {
    fetcher,
    initialFilters,
    pageSize: initialPageSize = 20,
    mode = "page",
    maxPages = 50,
    enabled = true,
    debounceMs = 300,
  } = options;

  const [items, setItems] = useState<T[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState<string | null>(null);
  const [page, setPageState] = useState(1);
  const [pageSize, setPageSizeState] = useState(initialPageSize);
  const [filters, setFiltersState] = useState<F>(initialFilters);
  const [reloadTick, setReloadTick] = useState(0);

  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;
  const seqRef = useRef(0);

  useEffect(() => {
    if (!enabled) {
      seqRef.current += 1;
      setLoading(false);
      return undefined;
    }
    const seq = ++seqRef.current;
    setLoading(true);

    const timer = setTimeout(() => {
      void (async () => {
        try {
          if (mode === "all") {
            const collected: T[] = [];
            const seen = new Set<string>();
            let serverTotal = 0;
            for (let p = 1; p <= maxPages; p += 1) {
              const res = await fetcherRef.current({
                page: p,
                pageSize,
                filters,
              });
              if (seq !== seqRef.current) return;
              if (res && res.success === false) {
                throw new Error(res.error?.message || "列表加载失败");
              }
              const chunk = readListPage<T>(res);
              serverTotal = Math.max(serverTotal, chunk.total);
              for (const item of chunk.items) {
                const key = String((item as { id?: unknown } | null)?.id ?? "");
                if (key) {
                  if (seen.has(key)) continue;
                  seen.add(key);
                }
                collected.push(item);
              }
              if (chunk.items.length === 0 || collected.length >= serverTotal) {
                break;
              }
            }
            if (seq !== seqRef.current) return;
            setItems(collected);
            setTotal(serverTotal || collected.length);
          } else {
            const res = await fetcherRef.current({
              page,
              pageSize,
              filters,
            });
            if (seq !== seqRef.current) return;
            if (res && res.success === false) {
              throw new Error(res.error?.message || "列表加载失败");
            }
            const chunk = readListPage<T>(res);
            setItems(chunk.items);
            setTotal(chunk.total);
          }
          setError(null);
        } catch (err) {
          if (seq !== seqRef.current) return;
          setItems([]);
          setTotal(0);
          setError(err instanceof Error ? err.message : String(err));
        } finally {
          if (seq === seqRef.current) setLoading(false);
        }
      })();
    }, debounceMs);

    return () => {
      clearTimeout(timer);
    };
  }, [
    enabled,
    mode,
    maxPages,
    debounceMs,
    page,
    pageSize,
    filters,
    reloadTick,
  ]);

  const setPage = useCallback((next: number) => {
    setPageState(Math.max(1, Math.trunc(next) || 1));
  }, []);

  const setPageSize = useCallback((size: number) => {
    const next = Math.max(1, Math.trunc(size) || 1);
    setPageSizeState(next);
    setPageState(1);
  }, []);

  const setFilters = useCallback((next: F | ((prev: F) => F)) => {
    setFiltersState((prev) => {
      const value =
        typeof next === "function" ? (next as (p: F) => F)(prev) : next;
      return sameFilters(prev, value) ? prev : value;
    });
    setPageState(1);
  }, []);

  const reload = useCallback(() => {
    setReloadTick((n) => n + 1);
  }, []);

  return {
    items,
    total,
    loading,
    error,
    page,
    setPage,
    pageSize,
    setPageSize,
    filters,
    setFilters,
    reload,
  };
}
