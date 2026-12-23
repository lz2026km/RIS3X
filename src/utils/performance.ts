/**
 * G005 放射RIS系统 v3.0.0 - 性能优化工具
 * Phase T4-W9: 性能基线
 *
 * 提供:
 *   - useDebounce / useThrottle(高频事件)
 *   - useIntersection(懒加载)
 *   - prefetchRoute / preloadImage(预加载)
 *   - runWhenIdle(空闲调度)
 *   - getMemoryUsage(内存监控)
 */

import { useEffect, useState } from "react";

/** 性能标记集合 - 用于 PerformanceObserver 追踪 */
export const performanceMarks = {
  mark: (name: string): void => {
    if (typeof performance !== "undefined" && performance.mark) {
      performance.mark(name);
    }
  },
  measure: (name: string, start: string, end?: string): number => {
    if (typeof performance === "undefined" || !performance.measure) return 0;
    try {
      performance.measure(name, start, end);
      const entries = performance.getEntriesByName(name);
      return entries[entries.length - 1]?.duration ?? 0;
    } catch {
      return 0;
    }
  },
  clear: (name?: string): void => {
    if (typeof performance === "undefined") return;
    if (name) {
      performance.clearMeasures(name);
      performance.clearMarks(name);
    } else {
      performance.clearMeasures();
      performance.clearMarks();
    }
  },
};

/** 防抖 hook(用于 resize / scroll / search) */
export function useDebounce<T>(value: T, delay = 300): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}
/** 内存使用估算 */
export function getMemoryUsage(): { used: number; limit: number } | null {
  if (typeof performance === "undefined") return null;
  const memory = (
    performance as unknown as {
      memory?: { usedJSHeapSize: number; jsHeapSizeLimit: number };
    }
  ).memory;
  if (!memory) return null;
  return { used: memory.usedJSHeapSize, limit: memory.jsHeapSizeLimit };
}

/** 性能标记 */
export function mark(name: string): void {
  if (typeof performance !== "undefined" && performance.mark) {
    performance.mark(name);
  }
}

/** 测量两点 */
export function measure(
  name: string,
  startMark: string,
  endMark?: string,
): number | null {
  if (typeof performance === "undefined" || !performance.measure) return null;
  try {
    performance.measure(name, startMark, endMark);
    const entries = performance.getEntriesByName(name, "measure");
    return entries[entries.length - 1]?.duration ?? null;
  } catch {
    return null;
  }
}

/** 导航计时 */
export function getNavigationTiming(): {
  ttfb: number;
  domContentLoaded: number;
  load: number;
} | null {
  if (typeof performance === "undefined") return null;
  const [entry] = performance.getEntriesByType(
    "navigation",
  ) as PerformanceNavigationTiming[];
  if (!entry) return null;
  return {
    ttfb: entry.responseStart - entry.requestStart,
    domContentLoaded: entry.domContentLoadedEventEnd - entry.startTime,
    load: entry.loadEventEnd - entry.startTime,
  };
}

export function debounce<A extends unknown[]>(
  fn: (...args: A) => void,
  delay: number,
): (...args: A) => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return (...args) => {
    if (timer !== undefined) clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  };
}
export function throttle<A extends unknown[]>(
  fn: (...args: A) => void,
  delay: number,
): (...args: A) => void {
  let last = 0;
  return (...args) => {
    const now = Date.now();
    if (now - last >= delay) {
      last = now;
      fn(...args);
    }
  };
}
