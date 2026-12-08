// [v3.0.6.19-2] 打印工具纯函数测试。
import { describe, it, expect } from "vitest";
import {
  buildPrintDocument,
  escapeHtml,
  printTableHtml,
} from "../printDocument";

describe("printDocument", () => {
  it("escapeHtml escapes markup and quotes", () => {
    expect(escapeHtml(`<b>"x"&'y'</b>`)).toBe(
      "&lt;b&gt;&quot;x&quot;&amp;&#39;y&#39;&lt;/b&gt;",
    );
  });

  it("buildPrintDocument embeds title, page css and body", () => {
    const html = buildPrintDocument("T", "<p>x</p>", {
      landscape: true,
      margin: "10mm",
    });
    expect(html).toContain("<title>T</title>");
    expect(html).toContain("@page { size: A4 landscape; margin: 10mm; }");
    expect(html).toContain("<p>x</p>");
  });

  it("printTableHtml renders headers, escapes cells and empty text", () => {
    const html = printTableHtml(["A", "B"], [["<1>", 2]]);
    expect(html).toContain("<th>A</th>");
    expect(html).toContain("&lt;1&gt;");
    expect(printTableHtml(["A"], [], { emptyText: "none" })).toContain("none");
  });
});
