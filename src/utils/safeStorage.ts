// ============================================================
// G005 放射RIS系统 v3.0.6.8-14 - LocalStorage 安全访问
// 避免 SPA 跳转中或 context 销毁时 localStorage 抛 SecurityError
// ============================================================

export function safeGetItem(key: string): string | null {
  try {
    if (typeof localStorage === "undefined") return null;
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
