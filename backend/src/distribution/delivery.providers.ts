// [v3.0.6.20-4C] 报告分发投递提供方: 仅使用真实网关配置, 未配置即失败, 绝不伪造 SENT。
import { Injectable, Optional } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

export type ReceiptStatus =
  "UNKNOWN" | "ACCEPTED" | "DELIVERED" | "READ" | "FAILED";

export interface DeliveryRequest {
  taskId: string;
  tenantId: string;
  reportId: string;
  channel: string;
  target: string;
  recipient?: string | null;
}

export interface DeliveryResult {
  ok: boolean;
  provider?: string;
  providerMessageId?: string;
  receiptStatus?: ReceiptStatus;
  error?: string;
}

export interface DeliveryProvider {
  readonly name: string;
  send(req: DeliveryRequest): Promise<DeliveryResult>;
}

export interface GatewayConfig {
  url: string;
  token?: string;
  timeoutMs: number;
}

const CHANNEL_GATEWAY_ENV: Record<string, string[]> = {
  PRINT: ["DIST_PRINT_GATEWAY_URL", "PRINT_GATEWAY_URL"],
  EMAIL: ["DIST_EMAIL_GATEWAY_URL", "EMAIL_GATEWAY_URL"],
  SMS: ["DIST_SMS_GATEWAY_URL", "SMS_GATEWAY_URL"],
  HIS: ["DIST_HIS_GATEWAY_URL", "HIS_GATEWAY_URL", "HIS_INTERFACE_URL"],
  PORTAL: ["DIST_PORTAL_GATEWAY_URL", "PORTAL_GATEWAY_URL"],
  WECHAT: ["DIST_WECHAT_GATEWAY_URL", "WECHAT_GATEWAY_URL"],
};

export function normalizeDistChannel(channel: string): string {
  return (channel ?? "").trim().toUpperCase();
}

export function resolveGatewayConfig(
  channel: string,
  env: NodeJS.ProcessEnv = process.env,
): GatewayConfig | null {
  const normalized = normalizeDistChannel(channel);
  const keys = CHANNEL_GATEWAY_ENV[normalized];
  if (!keys) return null;
  const url = keys.map((key) => env[key]?.trim()).find(Boolean);
  if (!url) return null;
  const token =
    env[`DIST_${normalized}_GATEWAY_TOKEN`]?.trim() ||
    env[`${normalized}_GATEWAY_TOKEN`]?.trim() ||
    env["DIST_GATEWAY_TOKEN"]?.trim();
  const timeoutMs = Number(env["DIST_GATEWAY_TIMEOUT_MS"] ?? "") || 10_000;
  return { url, token: token || undefined, timeoutMs };
}

function parseJson(text: string): unknown {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function pickString(obj: unknown, keys: string[]): string | undefined {
  if (!obj || typeof obj !== "object") return undefined;
  const record = obj as Record<string, unknown>;
  for (const key of keys) {
    const value = record[key];
    if (typeof value === "string" && value.trim()) return value.trim();
    if (typeof value === "number") return String(value);
  }
  return undefined;
}

const MESSAGE_ID_KEYS = ["messageId", "msgId", "message_id", "requestId", "id"];

export function extractProviderMessageId(payload: unknown): string | undefined {
  const direct = pickString(payload, MESSAGE_ID_KEYS);
  if (direct) return direct;
  if (payload && typeof payload === "object") {
    const record = payload as Record<string, unknown>;
    for (const key of ["data", "result", "response"]) {
      const nested = pickString(record[key], MESSAGE_ID_KEYS);
      if (nested) return nested;
    }
  }
  return undefined;
}

export function extractReceiptStatus(payload: unknown): ReceiptStatus {
  const nested =
    payload && typeof payload === "object"
      ? (payload as Record<string, unknown>)["data"]
      : undefined;
  const raw = (
    pickString(payload, ["receiptStatus", "status", "state"]) ??
    pickString(nested, ["receiptStatus", "status", "state"]) ??
    ""
  ).toUpperCase();
  if (["READ", "SEEN"].includes(raw)) return "READ";
  if (["DELIVERED", "DELIVERY_SUCCESS"].includes(raw)) return "DELIVERED";
  if (
    ["ACCEPTED", "SENT", "OK", "SUCCESS", "QUEUED", "PENDING"].includes(raw)
  ) {
    return "ACCEPTED";
  }
  if (["FAILED", "ERROR", "REJECTED", "BOUNCED", "UNDELIVERED"].includes(raw)) {
    return "FAILED";
  }
  return "UNKNOWN";
}

export class HttpDeliveryProvider implements DeliveryProvider {
  readonly name: string;

  constructor(
    private readonly channel: string,
    private readonly config: GatewayConfig,
  ) {
    this.name = `http:${channel}`;
  }

  async send(req: DeliveryRequest): Promise<DeliveryResult> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.config.timeoutMs);
    try {
      const res = await fetch(this.config.url, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(this.config.token
            ? { authorization: `Bearer ${this.config.token}` }
            : {}),
        },
        body: JSON.stringify({
          ...req,
          channel: this.channel,
          message: `报告 ${req.reportId} 已签发, 请查收。`,
        }),
        signal: controller.signal,
      });
      const bodyText = await res.text();
      if (!res.ok) {
        return {
          ok: false,
          provider: this.name,
          error: `HTTP_${res.status}${bodyText ? `: ${bodyText.slice(0, 200)}` : ""}`,
        };
      }
      const payload = parseJson(bodyText);
      const providerMessageId = extractProviderMessageId(payload);
      const receiptStatus = extractReceiptStatus(payload);
      if (receiptStatus === "FAILED") {
        return {
          ok: false,
          provider: this.name,
          providerMessageId,
          receiptStatus,
          error: "PROVIDER_REJECTED",
        };
      }
      return {
        ok: true,
        provider: this.name,
        providerMessageId,
        receiptStatus,
      };
    } catch (err) {
      const error = err as Error;
      return {
        ok: false,
        provider: this.name,
        error:
          error.name === "AbortError"
            ? "GATEWAY_TIMEOUT"
            : `GATEWAY_ERROR: ${error.message}`,
      };
    } finally {
      clearTimeout(timer);
    }
  }
}

@Injectable()
export class DeliveryProviders {
  constructor(@Optional() private readonly prisma?: PrismaService) {}

  /**
   * [v3.0.6.21-4A] 投递 worker 用: 优先读租户渠道配置 (distribution_channel_configs),
   * 未配置或 DB 不可用时回退环境变量。enabled=false 显式停用。
   */
  async resolveForTenant(
    channel: string,
    tenantId: string,
    env: NodeJS.ProcessEnv = process.env,
  ): Promise<DeliveryProvider | null> {
    const normalized = normalizeDistChannel(channel);
    if (this.prisma && tenantId) {
      try {
        const row = await this.prisma.distributionChannelConfig.findFirst({
          where: { tenantId, channel: normalized },
        });
        if (row) {
          if (!row.enabled) return null;
          const endpoint = row.endpoint?.trim();
          if (endpoint) {
            const cfg =
              row.config &&
              typeof row.config === "object" &&
              !Array.isArray(row.config)
                ? (row.config as Record<string, unknown>)
                : {};
            const rawToken = cfg["token"] ?? cfg["apiKey"];
            const token =
              typeof rawToken === "string" ? rawToken.trim() : undefined;
            const timeoutMs =
              Number(
                cfg["timeoutMs"] ?? env["DIST_GATEWAY_TIMEOUT_MS"] ?? "",
              ) || 10_000;
            return new HttpDeliveryProvider(normalized, {
              url: endpoint,
              token: token || undefined,
              timeoutMs,
            });
          }
        }
      } catch {
        // [v3.0.6.21-4A] DB 不可用 → 环境变量回退
      }
    }
    const config = resolveGatewayConfig(channel, env);
    if (!config) return null;
    return new HttpDeliveryProvider(normalized, config);
  }

  resolve(
    channel: string,
    env: NodeJS.ProcessEnv = process.env,
  ): DeliveryProvider | null {
    const config = resolveGatewayConfig(channel, env);
    if (!config) return null;
    return new HttpDeliveryProvider(normalizeDistChannel(channel), config);
  }

  isConfigured(channel: string, env: NodeJS.ProcessEnv = process.env): boolean {
    return resolveGatewayConfig(channel, env) !== null;
  }
}
