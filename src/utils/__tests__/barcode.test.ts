// [v3.0.6.19-3] Code128-B 编码测试: 校验和 / 模块数 / 静区 / 可读文本。
import { describe, it, expect } from "vitest";
import { code128BToSvg, encodeCode128B, isCode128BEncodable } from "../barcode";

describe("barcode Code128-B", () => {
  it("encodes 1234 with the standard checksum and module count", () => {
    const encoding = encodeCode128B("1234");
    expect(encoding.ok).toBe(true);
    expect(encoding.checksum).toBe(88);
    expect(encoding.moduleCount).toBe(6 * 11 + 13);
    expect(encoding.widths[0]).toBe(2);
  });

  it("rejects empty and non-ASCII values", () => {
    expect(encodeCode128B("").ok).toBe(false);
    expect(encodeCode128B("检查号").ok).toBe(false);
    expect(isCode128BEncodable("A20260608-001")).toBe(true);
    expect(isCode128BEncodable("号")).toBe(false);
  });

  it("renders svg with quiet zone, module width and human readable text", () => {
    const svg = code128BToSvg("ACC-001", { moduleWidth: 2, quietZone: 10 });
    expect(svg).toContain("<svg");
    expect(svg).toContain("<rect");
    expect(svg).toContain(">ACC-001</text>");
    expect(svg).toContain(
      `width="${(encodeCode128B("ACC-001").moduleCount + 20) * 2}"`,
    );
    expect(code128BToSvg("号")).toBe("");
  });
});
