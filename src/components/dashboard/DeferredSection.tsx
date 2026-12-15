// [v3.0.6.24-4] 首屏以下的区块延迟挂载容器:
// 进入视口 (rootMargin 预加载) 或浏览器空闲后再渲染 children, 其余时间只占位。
import type { CSSProperties, ReactNode } from "react";
import { useDeferredMount } from "../../hooks/useDeferredMount";

export interface DeferredSectionProps {
  children: ReactNode;
  /** 占位最小高度, 减少挂载时的布局跳动 */
  minHeight?: number | string;
  /** 提前挂载距离 (默认 "480px 0px") */
  rootMargin?: string;
  /** 空闲兜底超时 (ms), 默认 800; <= 0 关闭 */
  idleTimeout?: number;
  style?: CSSProperties;
  className?: string;
  testId?: string;
}

export function DeferredSection({
  children,
  minHeight = 96,
  rootMargin,
  idleTimeout,
  style,
  className,
  testId,
}: DeferredSectionProps) {
  const { ref, mounted } = useDeferredMount<HTMLDivElement>({
    rootMargin,
    idleTimeout,
  });

  return (
    <div
      ref={ref}
      className={className}
      data-testid={testId}
      style={style}
      data-deferred={mounted ? "mounted" : "pending"}
    >
      {mounted ? (
        children
      ) : (
        <div aria-hidden="true" style={{ minHeight, opacity: 0 }} />
      )}
    </div>
  );
}

export default DeferredSection;
