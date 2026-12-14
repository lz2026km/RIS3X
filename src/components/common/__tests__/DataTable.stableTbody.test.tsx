// [v3.0.6.24-4] DataTable tbody 身份稳定性回归
//
// 背景: antd `components.body.wrapper` 的类型即 tbody 元素类型。列配置 hook
// 挂载后 setOrder/setVisibility 造成列数组身份变化 -> wrapper 组件身份变化 ->
// React 卸载重建整个 tbody (行内状态丢失 + 测试抖动)。
//
// 本文件用 layout 阶段抓取首帧 tbody + MutationObserver 计数, 断言:
//  1) 挂载后 tbody 不被卸载重建 (同一 node 引用)
//  2) 隐藏表头行仍在 tbody 内 (td-has-header 的 axe 结果不变)
//  3) 列真正变化时 tbody 身份保持, 隐藏表头行内容同步更新
//  4) 勾选列存在时隐藏表头行包含选择列头
import { describe, it, expect } from "vitest";
import { render, act } from "@testing-library/react";
import { useLayoutEffect, useRef } from "react";
import { DataTable } from "../DataTable";

interface Row {
  id: number;
  name: string;
  age: number;
}

const nameColumn = { title: "姓名", dataIndex: "name", key: "name" };
const ageColumn = { title: "年龄", dataIndex: "age", key: "age" };
const baseColumns = [nameColumn, ageColumn];

const dataSource: Row[] = [
  { id: 1, name: "张三", age: 30 },
  { id: 2, name: "李四", age: 40 },
];

interface TbodyAudit {
  firstTbody: HTMLTableSectionElement | null;
  removedTbody: number;
}

// [v3.0.6.24-4] layout effect 早于列配置 hook 的 passive effect, 因此 firstTbody
// 一定是首帧; MutationObserver 统计整个生命周期内被移除的 tbody 节点数。
function TbodyAuditHost({ audit }: { audit: TbodyAudit }) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  useLayoutEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    audit.firstTbody = host.querySelector("tbody");
    const observer = new MutationObserver((records) => {
      for (const record of records) {
        record.removedNodes.forEach((node) => {
          if (node.nodeName === "TBODY") audit.removedTbody += 1;
        });
      }
    });
    observer.observe(host, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [audit]);
  return (
    <div ref={hostRef}>
      <DataTable<Row>
        columns={baseColumns}
        dataSource={dataSource}
        rowKey="id"
      />
    </div>
  );
}

async function flushObserver(): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

function hiddenHeaderTexts(tbody: Element | null): string[] {
  const row = tbody?.querySelector("tr.dt-a11y-hidden-row");
  if (!row) return [];
  return Array.from(row.querySelectorAll("th")).map(
    (th) => th.textContent ?? "",
  );
}

describe("DataTable tbody stability", () => {
  it("列配置挂载后 tbody 不被卸载重建", async () => {
    const audit: TbodyAudit = { firstTbody: null, removedTbody: 0 };
    const { container } = render(<TbodyAuditHost audit={audit} />);
    await flushObserver();

    expect(audit.firstTbody).not.toBeNull();
    expect(audit.removedTbody).toBe(0);
    expect(container.querySelector("tbody")).toBe(audit.firstTbody);
  });

  it("隐藏表头行仍在 tbody 内且标题齐全 (td-has-header)", async () => {
    const { container } = render(
      <DataTable<Row>
        columns={baseColumns}
        dataSource={dataSource}
        rowKey="id"
      />,
    );
    await flushObserver();

    const tbody = container.querySelector("tbody");
    const hiddenRow = tbody?.querySelector("tr.dt-a11y-hidden-row");
    expect(hiddenRow).not.toBeNull();
    expect(hiddenRow).toHaveAttribute("aria-hidden", "true");
    expect(hiddenHeaderTexts(tbody)).toEqual(["姓名", "年龄"]);
    for (const th of Array.from(hiddenRow?.querySelectorAll("th") ?? [])) {
      expect(th).toHaveAttribute("scope", "col");
    }
  });

  it("列真正变化时 tbody 身份保持, 隐藏表头行内容同步更新", async () => {
    const { container, rerender } = render(
      <DataTable<Row>
        columns={baseColumns}
        dataSource={dataSource}
        rowKey="id"
      />,
    );
    await flushObserver();
    const tbodyBefore = container.querySelector("tbody");
    expect(tbodyBefore).not.toBeNull();

    rerender(
      <DataTable<Row>
        columns={[{ ...nameColumn, title: "患者姓名" }, ageColumn]}
        dataSource={dataSource}
        rowKey="id"
      />,
    );
    await flushObserver();

    expect(container.querySelector("tbody")).toBe(tbodyBefore);
    expect(hiddenHeaderTexts(container.querySelector("tbody"))).toEqual([
      "患者姓名",
      "年龄",
    ]);
  });

  it("勾选列存在时隐藏表头行包含选择列头", async () => {
    const { container } = render(
      <DataTable<Row>
        columns={baseColumns}
        dataSource={dataSource}
        rowKey="id"
        rowSelection={{}}
      />,
    );
    await flushObserver();

    const texts = hiddenHeaderTexts(container.querySelector("tbody"));
    expect(texts[0]).toBe("选择");
    expect(texts.slice(1)).toEqual(["姓名", "年龄"]);
  });
});
