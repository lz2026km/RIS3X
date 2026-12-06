import { useMobileStore } from "../store/mobileStore";

const DEFAULT_BASE_URL = "http://localhost:3001/api";
const AUTH_STORAGE_KEY = "g005_mobile_auth";
const REQUEST_TIMEOUT_MS = 10_000;

export type ApiErrorKind = "network" | "timeout" | "http" | "business";

export class ApiClientError extends Error {
  readonly kind: ApiErrorKind;
  readonly status?: number;
  readonly code?: string;

  constructor(
    message: string,
    kind: ApiErrorKind,
    options?: { status?: number; code?: string },
  ) {
    super(message);
    this.name = "ApiClientError";
    this.kind = kind;
    this.status = options?.status;
    this.code = options?.code;
  }
}

export type ApiBody = BodyInit | Record<string, unknown> | unknown[] | null;

export interface ApiRequestInit extends Omit<RequestInit, "body"> {
  body?: ApiBody;
}

export function apiBaseUrl(): string {
  const configured = import.meta.env.VITE_API_BASE_URL as string | undefined;
  const value = configured?.trim() ? configured.trim() : DEFAULT_BASE_URL;
  return value.replace(/\/+$/, "");
}

export function getAuthToken(): string | null {
  const fromStore = useMobileStore.getState().authToken;
  if (fromStore) return fromStore;
  try {
    const stored = localStorage.getItem(AUTH_STORAGE_KEY);
    if (!stored) return null;
    const parsed = JSON.parse(stored) as { accessToken?: string };
    return parsed.accessToken ?? null;
  } catch {
    return null;
  }
}

function errorMessageOf(body: unknown): string {
  if (!body || typeof body !== "object") {
    return typeof body === "string" ? body : "";
  }
  const record = body as Record<string, unknown>;
  const error = record.error;
  if (typeof error === "string") return error;
  if (error && typeof error === "object") {
    const message = (error as Record<string, unknown>).message;
    if (typeof message === "string") return message;
  }
  if (Array.isArray(record.message))
    return record.message.map(String).join("; ");
  if (typeof record.message === "string") return record.message;
  return "";
}

function errorCodeOf(body: unknown): string | undefined {
  if (!body || typeof body !== "object") return undefined;
  const record = body as Record<string, unknown>;
  const error = record.error;
  if (error && typeof error === "object") {
    const code = (error as Record<string, unknown>).code;
    if (typeof code === "string") return code;
  }
  if (typeof error === "string") return error;
  return typeof record.code === "string" ? record.code : undefined;
}

export function normalizeApiEnvelope<T>(body: unknown): T {
  if (body && typeof body === "object") {
    const record = body as Record<string, unknown>;
    const flag =
      typeof record.success === "boolean"
        ? record.success
        : typeof record.ok === "boolean"
          ? record.ok
          : undefined;
    if (flag === false) {
      throw new ApiClientError(
        errorMessageOf(body) || "接口返回失败",
        "business",
        { code: errorCodeOf(body) },
      );
    }
    if (flag === true && "data" in record) {
      return record.data as T;
    }
  }
  return body as T;
}

function prepareBody(body: ApiBody | undefined): BodyInit | undefined {
  if (body === undefined || body === null) return undefined;
  if (typeof body === "string") return body;
  if (typeof FormData !== "undefined" && body instanceof FormData) return body;
  if (typeof Blob !== "undefined" && body instanceof Blob) return body;
  if (
    typeof URLSearchParams !== "undefined" &&
    body instanceof URLSearchParams
  ) {
    return body;
  }
  return JSON.stringify(body);
}

export async function request<T>(
  path: string,
  init: ApiRequestInit = {},
): Promise<T> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  const externalSignal = init.signal;
  const abortFromExternal = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) controller.abort();
    else
      externalSignal.addEventListener("abort", abortFromExternal, {
        once: true,
      });
  }

  const headers = new Headers(init.headers);
  const body = prepareBody(init.body);
  const isFormData =
    typeof FormData !== "undefined" && body instanceof FormData;
  if (!isFormData && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const token = getAuthToken();
  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const url = `${apiBaseUrl()}${path.startsWith("/") ? path : `/${path}`}`;

  try {
    const response = await fetch(url, {
      ...init,
      headers,
      body,
      signal: controller.signal,
    });
    const text = await response.text();
    let payload: unknown = null;
    if (text) {
      try {
        payload = JSON.parse(text);
      } catch {
        payload = text;
      }
    }
    if (!response.ok) {
      throw new ApiClientError(
        errorMessageOf(payload) || `请求失败 (${response.status})`,
        "http",
        {
          status: response.status,
          code: errorCodeOf(payload) ?? `HTTP_${response.status}`,
        },
      );
    }
    return normalizeApiEnvelope<T>(payload);
  } catch (err) {
    if (err instanceof ApiClientError) throw err;
    const aborted = (err as { name?: string } | null)?.name === "AbortError";
    if (aborted) {
      throw new ApiClientError("请求超时，请稍后重试", "timeout");
    }
    throw new ApiClientError(
      (err as Error)?.message || "网络错误，请检查连接",
      "network",
    );
  } finally {
    clearTimeout(timeoutId);
    externalSignal?.removeEventListener("abort", abortFromExternal);
  }
}

export function unwrapList<T>(payload: unknown): T[] {
  if (Array.isArray(payload)) return payload as T[];
  if (payload && typeof payload === "object") {
    const record = payload as Record<string, unknown>;
    if (Array.isArray(record.items)) return record.items as T[];
    if (Array.isArray(record.data)) return record.data as T[];
    if (record.data && typeof record.data === "object") {
      const nested = record.data as Record<string, unknown>;
      if (Array.isArray(nested.items)) return nested.items as T[];
      if (Array.isArray(nested.data)) return nested.data as T[];
    }
  }
  return [];
}

export async function requestList<T>(
  path: string,
  init: ApiRequestInit = {},
): Promise<T[]> {
  return unwrapList<T>(await request<unknown>(path, init));
}

export function describeApiError(error: unknown): string {
  if (error instanceof ApiClientError) return error.message;
  if (error instanceof Error) return error.message;
  return "请求失败";
}

export const apiClient = {
  request,
  list: requestList,
  get: <T>(path: string, init?: ApiRequestInit) =>
    request<T>(path, { ...init, method: "GET" }),
  post: <T>(path: string, body?: ApiBody, init?: ApiRequestInit) =>
    request<T>(path, { ...init, method: "POST", body }),
  patch: <T>(path: string, body?: ApiBody, init?: ApiRequestInit) =>
    request<T>(path, { ...init, method: "PATCH", body }),
  delete: <T>(path: string, init?: ApiRequestInit) =>
    request<T>(path, { ...init, method: "DELETE" }),
};
