// [v3.0.6.24-1] CSP meta 指令回归测试
// WebKit 本地 HTTPS 升级回归: meta CSP 里不得出现 upgrade-insecure-requests,
// frame-ancestors 在 meta 中也会被忽略, 两者都只能由 HTTP 响应头负责。
import { describe, expect, it } from "vitest";
import { CSP_HEADER } from "../csp";

describe("CSP_HEADER [v3.0.6.24-1]", () => {
  for (const isDev of [false, true]) {
    it(`isDev=${isDev} 不含 upgrade-insecure-requests / frame-ancestors`, () => {
      const csp = CSP_HEADER(isDev);

      expect(csp).not.toMatch(/upgrade-insecure-requests/i);
      expect(csp).not.toMatch(/frame-ancestors/i);
    });

    it(`isDev=${isDev} 保留必要 CSP 指令`, () => {
      const csp = CSP_HEADER(isDev);

      expect(csp).toContain("default-src 'self'");
      expect(csp).toContain("script-src ");
      expect(csp).toContain("style-src ");
      expect(csp).toContain("img-src ");
      expect(csp).toContain("connect-src ");
      expect(csp).toContain("base-uri 'self'");
      expect(csp).toContain("form-action 'self'");
      expect(csp).toContain("object-src 'none'");
    });

    it(`isDev=${isDev} 指令以分号分隔且无空段`, () => {
      const directives = CSP_HEADER(isDev)
        .split("; ")
        .map((d) => d.trim());

      expect(directives.length).toBeGreaterThan(5);
      expect(directives.every((d) => d.length > 0)).toBe(true);
    });
  }
});
