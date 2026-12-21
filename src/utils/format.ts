export function fmtNum(v: unknown, digits = 0): string {
  const n = Number(v);
  return Number.isFinite(n)
    ? n.toLocaleString(undefined, { maximumFractionDigits: digits })
    : "-";
}

export function fmtDate(v: unknown): string {
  if (!v) return "-";
  try {
    return new Date(String(v)).toLocaleString();
  } catch {
    return "-";
  }
}

export function fmtPct(v: unknown, digits = 1): string {
  const n = Number(v);
  return Number.isFinite(n) ? `${n.toFixed(digits)}%` : "-";
}

export function fmtToFixed(v: unknown, digits = 1): string {
  return Number.isFinite(Number(v)) ? Number(v).toFixed(digits) : "-";
}

/** 边界收窄: unknown → 普通对象 (null/undefined/原始值返回空对象, 数组按对象处理) */
export function asRecord(v: unknown): Record<string, unknown> {
  return v && typeof v === "object" ? (v as Record<string, unknown>) : {};
}

/** 从 unknown 错误中提取 message, 无法提取返回 undefined */
export function errorMessage(e: unknown): string | undefined {
  if (e instanceof Error) return e.message;
  const rec = asRecord(e);
  return typeof rec.message === "string" ? rec.message : undefined;
}
