// [v3.0.6.18-3] 短信网关: 真实 HTTP 发送, 未配置网关即失败 (不再 mock/随机成功)

import type {
  SmsPayload,
  SmsRecipient,
  SmsStatus,
  SendResult,
} from "../../types/notification";
import { SMS_PROVIDERS } from "../../data/notificationProviders";
import type { NotificationProviderConfig } from "../../types/notification";

export interface SmsGatewayResult {
  status: "SENT" | "FAILED";
  channel: string;
  messageId?: string;
  providerResponse?: unknown;
  failureReason?: string;
}

export interface ISmsGateway {
  readonly providerId: string;
  send(payload: SmsPayload): Promise<SendResult>;
  sendBatch(payload: SmsPayload): Promise<SendResult[]>;
  queryStatus(providerMessageId: string): Promise<SmsStatus>;
  healthCheck(): Promise<{ healthy: boolean; latencyMs: number }>;
}

const GATEWAY_URL_KEY = "SMS_GATEWAY_URL";
const GATEWAY_TOKEN_KEY = "SMS_GATEWAY_TOKEN";
const TIMEOUT_MS = 10_000;

const MESSAGE_ID_KEYS = [
  "messageId",
  "MessageId",
  "message_id",
  "msgId",
  "MsgId",
  "msg_id",
  "id",
  "sid",
  "requestId",
  "request_id",
];

function readEnv(key: string): string | undefined {
  const env = (import.meta.env ?? {}) as Record<string, unknown>;
  const viteValue = env[`VITE_${key}`] ?? env[key];
  if (typeof viteValue === "string" && viteValue.trim())
    return viteValue.trim();
  const proc = (
    globalThis as {
      process?: { env?: Record<string, string | undefined> };
    }
  ).process;
  const processValue = proc?.env?.[key];
  return typeof processValue === "string" && processValue.trim()
    ? processValue.trim()
    : undefined;
}

function extractByKeys(payload: unknown, keys: string[]): string | undefined {
  if (!payload || typeof payload !== "object") return undefined;
  const obj = payload as Record<string, unknown>;
  for (const key of keys) {
    const value = obj[key];
    if (typeof value === "string" && value.trim()) return value.trim();
    if (typeof value === "number") return String(value);
  }
  for (const nested of ["data", "result", "response", "payload"]) {
    const child = obj[nested];
    if (child && typeof child === "object") {
      const found = extractByKeys(child, keys);
      if (found) return found;
    }
  }
  return undefined;
}

function explicitFailure(payload: unknown): string | undefined {
  if (!payload || typeof payload !== "object") return undefined;
  const obj = payload as Record<string, unknown>;
  const success = obj["success"] ?? obj["ok"];
  if (success === false) {
    const reason =
      extractByKeys(obj, [
        "error",
        "errorMessage",
        "message",
        "reason",
        "code",
      ]) ?? "PROVIDER_REJECTED";
    return `PROVIDER_REJECTED: ${reason}`;
  }
  return undefined;
}

async function parseResponse(response: Response): Promise<unknown> {
  const text = await response.text().catch(() => "");
  if (!text) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

export async function sendSmsViaGateway(
  payload: SmsPayload,
): Promise<SmsGatewayResult> {
  const url = readEnv(GATEWAY_URL_KEY);
  if (!url) {
    return {
      status: "FAILED",
      channel: "SMS",
      failureReason: "NO_GATEWAY_CONFIGURED",
    };
  }
  const recipients = (payload?.recipients ?? []) as SmsRecipient[];
  const to = String(recipients[0]?.phone ?? "").trim();
  if (!to) {
    return { status: "FAILED", channel: "SMS", failureReason: "NO_RECIPIENT" };
  }
  const token = readEnv(GATEWAY_TOKEN_KEY);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({
        to,
        phone: to,
        content: payload?.content,
        message: payload?.content,
        templateId: payload?.templateId,
        signature: payload?.signature,
        priority: payload?.priority,
        metadata: payload?.metadata,
      }),
      signal: controller.signal,
    });
    const providerResponse = await parseResponse(response);
    if (!response.ok) {
      return {
        status: "FAILED",
        channel: "SMS",
        providerResponse,
        failureReason: `GATEWAY_HTTP_${response.status}`,
      };
    }
    const rejected = explicitFailure(providerResponse);
    if (rejected) {
      return {
        status: "FAILED",
        channel: "SMS",
        providerResponse,
        failureReason: rejected,
      };
    }
    return {
      status: "SENT",
      channel: "SMS",
      messageId: extractByKeys(providerResponse, MESSAGE_ID_KEYS),
      providerResponse,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const aborted = controller.signal.aborted || /abort/i.test(message);
    return {
      status: "FAILED",
      channel: "SMS",
      failureReason: aborted ? "GATEWAY_TIMEOUT" : `GATEWAY_ERROR: ${message}`,
    };
  } finally {
    clearTimeout(timer);
  }
}

function toSendResult(result: SmsGatewayResult): SendResult {
  const timestamp = new Date().toISOString();
  if (result.status === "SENT") {
    return {
      success: true,
      status: "SENT",
      channel: result.channel,
      providerMessageId: result.messageId,
      messageId: result.messageId,
      providerResponse: result.providerResponse,
      timestamp,
    };
  }
  return {
    success: false,
    status: "FAILED",
    channel: result.channel,
    errorCode: result.failureReason ?? "DELIVERY_FAILED",
    errorMessage: result.failureReason ?? "发送失败",
    failureReason: result.failureReason,
    providerResponse: result.providerResponse,
    timestamp,
  };
}

export class HttpSmsGateway implements ISmsGateway {
  readonly providerId: string;
  private config: NotificationProviderConfig;
  private sentStore = new Map<string, SmsStatus>();

  constructor(config: NotificationProviderConfig) {
    this.providerId = config.id;
    this.config = config;
  }

  async send(payload: SmsPayload): Promise<SendResult> {
    const result = await sendSmsViaGateway(payload);
    if (result.status === "SENT" && result.messageId) {
      const recipients = (payload?.recipients ?? []) as SmsRecipient[];
      for (const recipient of recipients) {
        this.sentStore.set(result.messageId, {
          providerMessageId: result.messageId,
          phone: recipient.phone,
          status: "sent",
          sentAt: new Date().toISOString(),
        });
      }
    }
    return toSendResult(result);
  }

  async sendBatch(payload: SmsPayload): Promise<SendResult[]> {
    const results: SendResult[] = [];
    for (const recipient of (payload?.recipients ?? []) as SmsRecipient[]) {
      results.push(await this.send({ ...payload, recipients: [recipient] }));
    }
    return results;
  }

  async queryStatus(providerMessageId: string): Promise<SmsStatus> {
    return (
      this.sentStore.get(providerMessageId) ?? {
        providerMessageId,
        phone: "",
        status: "failed",
        failureReason: "NOT_FOUND",
      }
    );
  }

  async healthCheck(): Promise<{ healthy: boolean; latencyMs: number }> {
    const url = readEnv(GATEWAY_URL_KEY);
    if (!url) return { healthy: false, latencyMs: 0 };
    const start = Date.now();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const response = await fetch(url, {
        method: "HEAD",
        signal: controller.signal,
      });
      return { healthy: response.ok, latencyMs: Date.now() - start };
    } catch {
      return { healthy: false, latencyMs: Date.now() - start };
    } finally {
      clearTimeout(timer);
    }
  }

  getConfig(): NotificationProviderConfig {
    return this.config;
  }
}

export class SmsGatewayRouter {
  private providers: NotificationProviderConfig[];
  private gateways = new Map<string, HttpSmsGateway>();

  constructor(
    providers: NotificationProviderConfig[] = SMS_PROVIDERS.filter(
      (p) => p.kind === "sms",
    ),
  ) {
    this.providers = providers.filter((p) => p.enabled);
  }

  pick(
    prefer: "cost" | "priority" | "health" = "health",
  ): NotificationProviderConfig | null {
    if (this.providers.length === 0) return null;
    const candidates = this.providers.filter((p) => p.health !== "offline");
    if (candidates.length === 0) return this.providers[0]!;
    if (prefer === "priority") {
      return (
        candidates
          .slice()
          .sort((a, b) => (a.priority ?? 99) - (b.priority ?? 99))[0] ?? null
      );
    }
    if (prefer === "cost") {
      return (
        candidates
          .slice()
          .sort(
            (a, b) =>
              (a.pricing?.smsDomestic ?? 99) - (b.pricing?.smsDomestic ?? 99),
          )[0] ?? null
      );
    }
    const healthyFirst = candidates.filter((p) => p.health === "healthy");
    return (healthyFirst[0] ?? candidates[0])!;
  }

  async dispatch(
    payload: SmsPayload,
    options: {
      prefer?: "cost" | "priority" | "health";
      perProviderLimit?: number;
    } = {},
  ): Promise<SendResult[]> {
    const limit = options.perProviderLimit ?? 100;
    const recipients = (payload?.recipients ?? []) as SmsRecipient[];
    const results: SendResult[] = [];
    for (let i = 0; i < recipients.length; i += limit) {
      const chunk = recipients.slice(i, i + limit);
      const provider = this.pick(options.prefer ?? "health");
      if (!provider) {
        results.push(
          ...chunk.map(
            () =>
              ({
                success: false,
                status: "FAILED",
                channel: "SMS",
                errorCode: "NO_PROVIDER",
                errorMessage: "无可用 SMS 通道",
                failureReason: "NO_PROVIDER",
                timestamp: new Date().toISOString(),
              }) as SendResult,
          ),
        );
        continue;
      }
      const gateway = this.gatewayFor(provider);
      for (const recipient of chunk) {
        results.push(
          await gateway.send({ ...payload, recipients: [recipient] }),
        );
      }
    }
    return results;
  }

  private gatewayFor(provider: NotificationProviderConfig): HttpSmsGateway {
    const existing = this.gateways.get(provider.id);
    if (existing) return existing;
    const gateway = new HttpSmsGateway(provider);
    this.gateways.set(provider.id, gateway);
    return gateway;
  }

  getProviders(): NotificationProviderConfig[] {
    return this.providers;
  }
}

export function buildSmsGateways(): ISmsGateway[] {
  return SMS_PROVIDERS.filter((p) => p.enabled).map(
    (p) => new HttpSmsGateway(p),
  );
}

export const defaultSmsRouter = new SmsGatewayRouter();
