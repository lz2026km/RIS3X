// [v3.0.6.24-4] 首屏渲染解耦: 元素进入视口 (或浏览器空闲) 后再挂载子树,
// 避免首页一次同步挂载全部图表/长列表阻塞首屏。
import { useEffect, useRef, useState, type RefObject } from "react";

export interface UseDeferredMountOptions {
  /** 提前挂载距离, 例如 "480px 0px" (视口外 480px 即开始挂载) */
  rootMargin?: string;
  /** 兜底: 浏览器空闲或超时后强制挂载 (ms); <= 0 关闭兜底 */
  idleTimeout?: number;
  /** 是否启用延迟挂载 (默认 true) */
  enabled?: boolean;
}

export interface UseDeferredMountResult<T extends HTMLElement> {
  ref: RefObject<T | null>;
  mounted: boolean;
}

export function useDeferredMount<T extends HTMLElement = HTMLDivElement>(
  options: UseDeferredMountOptions = {},
): UseDeferredMountResult<T> {
  const {
    rootMargin = "480px 0px",
    idleTimeout = 800,
    enabled = true,
  } = options;
  const ref = useRef<T | null>(null);
  const [mounted, setMounted] = useState(!enabled);

  useEffect(() => {
    if (mounted) return;
    let cancelled = false;
    const mount = () => {
      if (!cancelled) setMounted(true);
    };

    const el = ref.current;
    let observer: IntersectionObserver | null = null;
    try {
      if (el && typeof IntersectionObserver !== "undefined") {
        const candidate = new IntersectionObserver(
          (entries) => {
            if (entries.some((entry) => entry.isIntersecting)) {
              mount();
              observer?.disconnect();
            }
          },
          { rootMargin },
        );
        // 测试环境/旧浏览器的 IO 可能是残缺实现, 不可用时直接挂载
        if (candidate && typeof candidate.observe === "function") {
          observer = candidate;
          observer.observe(el);
        } else {
          mount();
        }
      } else {
        mount();
      }
    } catch {
      mount();
    }

    // 空闲兜底: 即使从未滚动, 也在浏览器空闲后补齐全部内容 (不阻塞首屏)
    let timer: ReturnType<typeof setTimeout> | null = null;
    let idleId: number | null = null;
    if (idleTimeout > 0) {
      const ric = (
        window as unknown as {
          requestIdleCallback?: (
            cb: () => void,
            opts?: { timeout: number },
          ) => number;
        }
      ).requestIdleCallback;
      if (typeof ric === "function") {
        idleId = ric(mount, { timeout: idleTimeout });
      } else {
        timer = setTimeout(mount, idleTimeout);
      }
    }

    return () => {
      cancelled = true;
      if (observer && typeof observer.disconnect === "function") {
        observer.disconnect();
      }
      if (timer !== null) clearTimeout(timer);
      if (idleId !== null) {
        const cic = (
          window as unknown as {
            cancelIdleCallback?: (id: number) => void;
          }
        ).cancelIdleCallback;
        if (typeof cic === "function") cic(idleId);
      }
    };
  }, [mounted, rootMargin, idleTimeout, enabled]);

  return { ref, mounted };
}

export default useDeferredMount;
