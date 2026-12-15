// [v3.0.6.24-4] DeferredSection: 首屏外区块延迟挂载的行为验证
import { describe, it, expect, vi, afterEach } from "vitest";
import { act, render, screen } from "@testing-library/react";
import { DeferredSection } from "../DeferredSection";

class FakeIntersectionObserver {
  static instances: FakeIntersectionObserver[] = [];
  callback: IntersectionObserverCallback;
  observed: Element[] = [];
  constructor(callback: IntersectionObserverCallback) {
    this.callback = callback;
    FakeIntersectionObserver.instances.push(this);
  }
  observe(el: Element): void {
    this.observed.push(el);
  }
  unobserve(): void {
    /* noop */
  }
  disconnect(): void {
    /* noop */
  }
  takeRecords(): IntersectionObserverEntry[] {
    return [];
  }
}

function fireIntersect(instance: FakeIntersectionObserver): void {
  instance.callback(
    [{ isIntersecting: true } as IntersectionObserverEntry],
    instance as unknown as IntersectionObserver,
  );
}

afterEach(() => {
  vi.useRealTimers();
  FakeIntersectionObserver.instances = [];
});

describe("DeferredSection", () => {
  it("首屏外内容先占位, 进入视口后才挂载", () => {
    vi.stubGlobal(
      "IntersectionObserver",
      FakeIntersectionObserver as unknown as typeof IntersectionObserver,
    );
    render(
      <DeferredSection testId="deferred" minHeight={120}>
        <div>重型图表</div>
      </DeferredSection>,
    );
    expect(screen.queryByText("重型图表")).toBeNull();
    expect(screen.getByTestId("deferred")).toHaveAttribute(
      "data-deferred",
      "pending",
    );

    const instance = FakeIntersectionObserver.instances[0]!;
    expect(instance.observed.length).toBe(1);
    act(() => fireIntersect(instance));

    expect(screen.getByText("重型图表")).toBeInTheDocument();
    expect(screen.getByTestId("deferred")).toHaveAttribute(
      "data-deferred",
      "mounted",
    );
  });

  it("未滚动时在空闲兜底超时后也会挂载", async () => {
    vi.stubGlobal(
      "IntersectionObserver",
      FakeIntersectionObserver as unknown as typeof IntersectionObserver,
    );
    vi.useFakeTimers();
    render(
      <DeferredSection minHeight={80} idleTimeout={500}>
        <div>兜底内容</div>
      </DeferredSection>,
    );
    expect(screen.queryByText("兜底内容")).toBeNull();
    await act(async () => {
      vi.advanceTimersByTime(500);
    });
    expect(screen.getByText("兜底内容")).toBeInTheDocument();
  });

  it("IntersectionObserver 不可用时立即挂载", () => {
    vi.stubGlobal("IntersectionObserver", undefined);
    render(
      <DeferredSection>
        <div>直接挂载</div>
      </DeferredSection>,
    );
    expect(screen.getByText("直接挂载")).toBeInTheDocument();
  });
});
