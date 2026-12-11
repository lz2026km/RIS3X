/**
 * pako stub - pako 2.x 不随包发布 .d.ts, 仓库未安装 @types/pako。
 * 本仓库仅使用同步 inflate(..., { to: 'string' }) 解压构建期 gzip 数据。
 */

declare module "pako" {
  export function inflate(data: Uint8Array, options: { to: "string" }): string;
  export function inflate(
    data: Uint8Array,
    options?: { to?: "string" | "Uint8Array" },
  ): string | Uint8Array;
}
