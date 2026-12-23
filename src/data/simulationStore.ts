// G005 放射科RIS系统 - localStorage 模拟存储基础设施 v1.0.0
// 提供本地存储封装和API调用模拟
// [v3.0.6.21-2] 本地模拟 ID 后缀由计数器 + 种子确定性派生。
import { seededUnit } from "@/utils/deterministicSeed";

// ==================== 类型定义 ====================
type LoadingState = "idle" | "loading" | "success" | "error";

interface ApiCallOptions {
  delay?: number;
  successRate?: number;
  errorMessage?: string;
}
// ==================== localStorage 封装 ====================
export const storage = {
  getItem: <T>(key: string, defaultValue?: T): T | null => {
    try {
      const item = localStorage.getItem(key);
      if (item === null) return defaultValue ?? null;
      return JSON.parse(item) as T;
    } catch {
      return defaultValue ?? null;
    }
  },

  setItem: <T>(key: string, value: T): boolean => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (e) {
      console.error(`[storage] Failed to set item ${key}:`, e);
      return false;
    }
  },

  removeItem: (key: string): boolean => {
    try {
      localStorage.removeItem(key);
      return true;
    } catch {
      return false;
    }
  },

  clear: (): void => {
    try {
      localStorage.clear();
    } catch (e) {
      console.error("[storage] Failed to clear:", e);
    }
  },

  hasItem: (key: string): boolean => {
    return localStorage.getItem(key) !== null;
  },
};

// ==================== ID 生成器 ====================
let idCounter = Date.now();
const PREFIX_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

export const generateId = (prefix: string = "ID"): string => {
  idCounter++;
  const timestamp = idCounter.toString(36).toUpperCase();
  const randomPart = Array.from(
    { length: 4 },
    (_, i) =>
      PREFIX_CHARS[
        Math.floor(
          seededUnit(`simulation-store:${idCounter}:${i}`) *
            PREFIX_CHARS.length,
        )
      ],
  ).join("");
  return `${prefix}-${timestamp}-${randomPart}`;
};

// ==================== 日期工具 ====================

export const formatDate = (date: Date = new Date()): string => {
  return date.toISOString().slice(0, 10);
};

export const formatDateTime = (date: Date = new Date()): string => {
  return date.toISOString().slice(0, 19).replace("T", " ");
};

export const addDays = (days: number, fromDate: Date = new Date()): Date => {
  const result = new Date(fromDate);
  result.setDate(result.getDate() + days);
  return result;
}; // ==================== 导出类型供外部使用 ====================
export type { LoadingState, ApiCallOptions };
