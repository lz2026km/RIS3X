/**
 * G005 Radiology RIS - chart helpers (CH-1)
 * Small, pure utilities shared by chart pages to keep rendering deterministic
 * and free of NaN / rounding drift.
 */

/** Percentage of `part` over `total`; 0 for non-finite input or total <= 0. */
export function safePercent(part: number, total: number): number {
  if (!Number.isFinite(part) || !Number.isFinite(total) || total <= 0) return 0;
  const pct = (part / total) * 100;
  return Number.isFinite(pct) ? pct : 0;
}

/**
 * Scale pie values so they sum to exactly 100 (percent).
 * Values are rounded to 2 decimals and the last slice absorbs the remainder
 * so rounding never produces a 99.9% / 100.1% pie.
 */
export function normalizePie<T extends Record<string, unknown>>(
  items: T[],
  valueKey: keyof T & string,
): Array<T & { percent: number }> {
  if (items.length === 0) return [];
  const values = items.map((item) => {
    const raw = Number(item[valueKey]);
    return Number.isFinite(raw) && raw > 0 ? raw : 0;
  });
  const total = values.reduce((sum, value) => sum + value, 0);
  if (total <= 0) {
    return items.map((item) => {
      const next = { ...item, [valueKey]: 0, percent: 0 } as unknown as T & {
        percent: number;
      };
      return next;
    });
  }
  let consumed = 0;
  return items.map((item, index) => {
    const isLast = index === items.length - 1;
    const percent = isLast
      ? Math.round((100 - consumed) * 100) / 100
      : Math.round((values[index]! / total) * 100 * 100) / 100;
    consumed += percent;
    return { ...item, [valueKey]: percent, percent } as unknown as T & {
      percent: number;
    };
  });
}
type AxisInterval = number | "preserveStartEnd";

/** XAxis interval: 0 for <= 8 ticks, otherwise preserve start & end. */
export function autoInterval(count: number): AxisInterval {
  return count <= 8 ? 0 : "preserveStartEnd";
}
