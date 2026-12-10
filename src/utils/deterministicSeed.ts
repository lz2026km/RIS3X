// [v3.0.6.21-1] UI 层确定性演示数据工具: 所有数值由稳定输入派生, 不使用 Math.random。

export function hashString(input: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function seededUnit(seed: string): number {
  return hashString(seed) / 0x100000000;
}

export function pickBySeed<T>(
  items: readonly T[],
  seed: string,
): T | undefined {
  if (items.length === 0) return undefined;
  return items[hashString(seed) % items.length];
}

let seq = 0;

export function sequentialId(prefix: string): string {
  seq = (seq + 1) % Number.MAX_SAFE_INTEGER;
  return `${prefix}-${seq.toString(36)}`;
}
