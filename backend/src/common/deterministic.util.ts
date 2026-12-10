// [v3.0.6.21-2] 后端确定性演示数据工具: 数值全部由稳定输入派生, 不使用 Math.random。

/** FNV-1a 32 位哈希: 同输入恒定输出, 供后端 service 派生演示数据 */
export function hashString(input: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** [0, 1) 区间确定性小数, 种子相同则结果相同 */
export function seededUnit(seed: string): number {
  return hashString(seed) / 0x100000000;
}

/** 由种子从数组中稳定选取一项; 空数组返回 undefined */
export function pickBySeed<T>(
  items: readonly T[],
  seed: string,
): T | undefined {
  if (items.length === 0) return undefined;
  return items[hashString(seed) % items.length];
}
