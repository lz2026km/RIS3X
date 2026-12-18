/**
 * G005 放射RIS系统 v3.0.2.1 - a11y 全面验证
 * v3.0.2.1 迁移 jest-axe → vitest-axe
 *
 * 验收:Lighthouse a11y ≥ 90 / axe-core 0 violations
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, render } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import { ConfigProvider, App as AntdApp, message, notification } from "antd";
import { MemoryRouter } from "react-router-dom";
import { axe, AxeMatchers } from "vitest-axe";
import i18n from "@/i18n";

// v3.0.2.1:Vitest 模块扩展 — Assertion 包含 toHaveNoViolations
declare module "vitest" {
  interface Assertion<T = any> extends AxeMatchers {
    // [v3.0.6.27-1] T 必须与 vitest 的泛型声明一致; 幻影可选字段避免 no-unused-vars。
    readonly __assertionType?: T;
  }
}

// 测试包装器
function TestWrapper({ children }: { children: React.ReactNode }) {
  return (
    <I18nextProvider i18n={i18n}>
      <ConfigProvider>
        <AntdApp>
          <MemoryRouter initialEntries={["/"]}>{children}</MemoryRouter>
        </AntdApp>
      </ConfigProvider>
    </I18nextProvider>
  );
}

// 动态导入 V3 页面(懒加载)
const lazyImport = async (path: string) => {
  return await import(/* @vite-ignore */ path);
};

// [v3.0.6.27-1] axe 扫描前先冲刷挂起的状态更新: 页面 render 后的异步 effect
// (mock 接口 / 定时器) 若在扫描期间改 DOM, axe 会读到半更新的树而偶发失败。
const settle = async (): Promise<void> => {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
};

// [v3.0.6.27-1] 用例间状态隔离: 主题 / 登录态 / 页面缓存都写 localStorage,
// 上一个页面写的键会影响下一个页面的渲染结果 (深色主题会让对比度断言偶发失败)。
beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  localStorage.setItem("g005-ris-theme", "light");
});

afterEach(() => {
  // antd 静态 message/notification 的 Portal 挂在 body 上, 不被 RTL cleanup 清理
  message.destroy();
  notification.destroy();
  document
    .querySelectorAll(".ant-message, .ant-notification")
    .forEach((node) => node.remove());
  localStorage.clear();
  sessionStorage.clear();
  vi.useRealTimers();
});

// [v3.0.6.21-1] 业务页面普遍通过 useAuth 读取 localStorage 登录态, 未登录会跳 /login
// 这里沿用项目现有的 localStorage 注入方式构造已登录医生
const AUTH_KEY = "ris_current_user";

function injectUser(): void {
  localStorage.setItem(
    AUTH_KEY,
    JSON.stringify({
      id: "a11y-doctor",
      name: "测试医生",
      role: "医生",
      department: "放射科",
      phone: "13800000000",
      username: "a11y_doctor",
      title: "主治医师",
    }),
  );
}

// [v3.0.6.21-2] 所有页面统一按 axe 默认规则检查 0 违规, 无规则例外。
// [v3.0.6.23-1] Round C 已清除剩余 serious/critical 例外 (骨架屏/表单标签/图表), 仍无规则例外。
async function expectPageNoViolations(
  modulePath: string,
  options?: Parameters<typeof axe>[1],
): Promise<void> {
  const { default: Page } = await lazyImport(modulePath);
  const { container } = render(
    <TestWrapper>
      <Page />
    </TestWrapper>,
  );
  await settle();
  const results = await axe(container as Element, options);
  expect(results).toHaveNoViolations();
}

describe("当前页面 a11y 验证", () => {
  it("HomePage 无严重 a11y 违规", async () => {
    const { default: Page } = await lazyImport("../pages/HomePage");
    const { container } = render(
      <TestWrapper>
        <Page />
      </TestWrapper>,
    );
    await settle();
    const results = await axe(container as Element);
    expect(results).toHaveNoViolations();
  }, 90000);

  it("PatientPage 无严重 a11y 违规", async () => {
    const { default: Page } = await lazyImport("../pages/PatientPage");
    const { container } = render(
      <TestWrapper>
        <Page />
      </TestWrapper>,
    );
    await settle();
    const results = await axe(container as Element);
    expect(results).toHaveNoViolations();
  }, 90000);

  it("StatisticsPage 无严重 a11y 违规", async () => {
    const { default: Page } = await lazyImport("../pages/StatisticsPage");
    const { container } = render(
      <TestWrapper>
        <Page />
      </TestWrapper>,
    );
    await settle();
    const results = await axe(container as Element);
    expect(results).toHaveNoViolations();
  }, 90000);

  it("DirectorDashboardPage 无严重 a11y 违规", async () => {
    const { default: Page } = await lazyImport(
      "../pages/DirectorDashboardPage",
    );
    const { container } = render(
      <TestWrapper>
        <Page />
      </TestWrapper>,
    );
    await settle();
    const results = await axe(container as Element);
    expect(results).toHaveNoViolations();
  }, 90000);
});

describe("V3 业务组件 a11y", () => {
  it("AppEmpty 无 a11y 违规", async () => {
    const { AppEmpty } = await lazyImport("../components/feedback");
    const { container } = render(
      <TestWrapper>
        <AppEmpty />
      </TestWrapper>,
    );
    await settle();
    const results = await axe(container as Element);
    expect(results).toHaveNoViolations();
  });

  it("AppProgress role=progressbar aria-valuenow 正确", async () => {
    const { AppProgress } = await lazyImport("../components/feedback");
    const { container } = render(
      <TestWrapper>
        <AppProgress percent={75} ariaLabel="加载中" />
      </TestWrapper>,
    );
    const bar = container.querySelector('[role="progressbar"]') as HTMLElement;
    expect(bar).toHaveAttribute("aria-valuenow", "75");
    expect(bar).toHaveAttribute("aria-valuemin", "0");
    expect(bar).toHaveAttribute("aria-valuemax", "100");
    expect(bar).toHaveAttribute("aria-label", "加载中");
    await settle();
    const results = await axe(container as Element);
    expect(results).toHaveNoViolations();
  });

  it("AppSkeleton 用 role=status + 可读文本, 装饰块无 aria-label", async () => {
    const { AppSkeleton } = await lazyImport("../components/feedback/Toast");
    const { container, getByRole } = render(
      <TestWrapper>
        <AppSkeleton rows={2} columns={2} />
      </TestWrapper>,
    );
    const status = getByRole("status");
    expect(status.textContent).toContain("正在加载内容");
    // [v3.0.6.23-1] aria-prohibited-attr 回归: 任何元素都不应再带 aria-label
    expect(container.querySelector("[aria-label]")).toBeNull();
    await settle();
    const results = await axe(container as Element);
    expect(results).toHaveNoViolations();
  });

  it("antd Select aria-label 透传到 combobox 输入框", async () => {
    const { Select } = await import("antd");
    const { container } = render(
      <TestWrapper>
        <Select
          aria-label="测试筛选"
          value="全部"
          options={[{ value: "全部", label: "全部" }]}
        />
      </TestWrapper>,
    );
    const input = container.querySelector(
      'input[role="combobox"]',
    ) as HTMLElement;
    expect(input).toHaveAttribute("aria-label", "测试筛选");
  });

  it("AppAlert role 正确(error→alert,success→status)", async () => {
    const { AppAlert } = await lazyImport("../components/feedback");
    const { rerender, getByRole } = render(
      <TestWrapper>
        <AppAlert type="error" message="错误" />
      </TestWrapper>,
    );
    expect(getByRole("alert")).toBeInTheDocument();

    rerender(
      <TestWrapper>
        <AppAlert type="success" message="成功" />
      </TestWrapper>,
    );
    expect(getByRole("status")).toBeInTheDocument();
  });
});

describe("V3 Hook a11y", () => {
  it("useScreenReaderAnnouncer 提供 announce 函数", async () => {
    const { useScreenReaderAnnouncer } = await lazyImport("../a11y/SkipLink");
    const { renderHook } = await import("@testing-library/react");
    const { result } = renderHook(() => useScreenReaderAnnouncer());
    expect(result.current.announce).toBeTypeOf("function");
    expect(result.current.Announcement).toBeTypeOf("function");
  });
});

// [v3.0.6.21-1] 业务页面扩展到 12 个: 报告书写 / 工作列表 / DICOM / 危急值 /
// 登记 / 审核中心 / 预约 / 质控 (路由名与实际组件路径不一致时以实际组件为准)
describe("业务页面 a11y 验证", () => {
  beforeEach(() => {
    injectUser();
    // [v3.0.6.21-1] 业务页接口失败会调用全局 message/notification,
    // 其 Portal 挂在 document.body 上不被 RTL cleanup 清理, 会污染后续测试文件
    for (const key of [
      "error",
      "warning",
      "info",
      "success",
      "loading",
      "open",
    ] as const) {
      vi.spyOn(message, key).mockImplementation(() => undefined as never);
    }
    for (const key of [
      "error",
      "warning",
      "info",
      "success",
      "open",
    ] as const) {
      vi.spyOn(notification, key).mockImplementation(() => undefined as never);
    }
  });

  afterEach(() => {
    localStorage.removeItem(AUTH_KEY);
  });

  it("ReportWritePage (/write-report) 无严重 a11y 违规", async () => {
    await expectPageNoViolations("../pages/ReportWritePage");
  }, 90000);

  it("WorklistPage (/worklist) 无严重 a11y 违规", async () => {
    await expectPageNoViolations("../pages/WorklistPage");
  }, 90000);

  it("DicomViewerPage (/dicom-viewer-classic) 无严重 a11y 违规", async () => {
    await expectPageNoViolations("../pages/DicomViewerPage");
  }, 90000);

  it("CriticalValuePage (/critical-value) 无严重 a11y 违规", async () => {
    await expectPageNoViolations("../pages/critical/CriticalValuePage");
  }, 90000);

  it("RegistrationWorkstationPage (/registration) 无严重 a11y 违规", async () => {
    await expectPageNoViolations(
      "../pages/registration/RegistrationWorkstationPage",
    );
  }, 90000);

  it("ReviewCenterPage (/review-center) 无严重 a11y 违规", async () => {
    await expectPageNoViolations("../pages/ReviewCenterPage");
  }, 90000);

  it("AppointmentPage (/appointments) 无严重 a11y 违规", async () => {
    await expectPageNoViolations("../pages/AppointmentPage");
  }, 90000);

  it("QCPage (/qc) 无严重 a11y 违规", async () => {
    await expectPageNoViolations("../pages/QCPage");
  }, 90000);
});
