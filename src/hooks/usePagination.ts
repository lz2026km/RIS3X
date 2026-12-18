// [W3-C] 受控分页 hook — 前端全量数据切片 + 受控 pagination (current/total/onChange)
import { useEffect, useMemo, useState } from "react";

export interface ControlledPagination {
  current: number;
  pageSize: number;
  total: number;
  showSizeChanger?: boolean;
  onChange: (page: number, pageSize: number) => void;
}

export function usePagination<T>(
  // [v3.0.6.25-1] API 失败时调用方可能传入 null, 统一归一为空数组, 避免整页崩溃
  items: T[] | null | undefined,
  pageSize = 10,
): { pageData: T[]; pagination: ControlledPagination } {
  const list = useMemo(() => items ?? [], [items]);
  const [current, setCurrent] = useState(1);

  // 数据变化时钳制页码, 避免当前页超出总页数
  useEffect(() => {
    const totalPages = Math.max(1, Math.ceil(list.length / pageSize));
    setCurrent((cur) => Math.min(Math.max(1, cur), totalPages));
  }, [list.length, pageSize]);

  const pagination = useMemo<ControlledPagination>(
    () => ({
      current,
      pageSize,
      total: list.length,
      showSizeChanger: false,
      onChange: (page: number, size: number) => {
        setCurrent(page);
        if (size !== pageSize) setCurrent(1);
      },
    }),
    [current, pageSize, list.length],
  );

  const pageData = useMemo(() => {
    const start = (current - 1) * pageSize;
    return list.slice(start, start + pageSize);
  }, [list, current, pageSize]);

  return { pageData, pagination };
}
