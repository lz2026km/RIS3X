// [v3.0.6.18-3] 语音网关: 真实 HTTP 发送, 未配置网关即失败; 只返回 provider 给的录音地址

import type {
  VoicePayload,
  VoiceStatus,
  SendResult,
} from "../../types/notification";
import { VOICE_PROVIDERS, IVR_MENUS } from "../../data/notificationProviders";
import type { NotificationProviderConfig } from "../../types/notification";

export interface VoiceGatewayResult {
  status: "SENT" | "FAILED";
  channel: string;
  messageId?: string;
  callId?: string;
  recordingUrl?: string;
  providerResponse?: unknown;
  failureReason?: string;
}

export interface IVoiceGateway {
  readonly providerId: string;
  call(payload: VoicePayload): Promise<SendResult>;
  queryCall(providerCallId: string): Promise<VoiceStatus>;
  playIvr(
    ivrMenuId: string,
    phone: string,
    vars: Record<string, string>,
  ): Promise<SendResult>;
  healthCheck(): Promise<{ healthy: boolean; latencyMs: number }>;
}

const GATEWAY_URL_KEY = "VOICE_GATEWAY_URL";
const GATEWAY_TOKEN_KEY = "VOICE_GATEWAY_TOKEN";
const TIMEOUT_MS = 10_000;

const CALL_ID_KEYS = [
  "callId",
  "call_id",
  "CallSid",
  "callSid",
  "sid",
  "id",
  "requestId",
  "request_id",
];

const RECORDING_URL_KEYS = [
  "recordingUrl",
  "RecordingUrl",
  "recording_url",
  "recordUrl",
  "record_url",
  "audioUrl",
  "audio_url",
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

export async function sendVoiceViaGateway(
  payload: VoicePayload,
): Promise<VoiceGatewayResult> {
  const url = readEnv(GATEWAY_URL_KEY);
  if (!url) {
    return {
      status: "FAILED",
      channel: "VOICE",
      failureReason: "NO_GATEWAY_CONFIGURED",
    };
  }
  const recipients = payload?.recipients ?? [];
  const to = String(recipients[0]?.phone ?? "").trim();
  if (!to) {
    return {
      status: "FAILED",
      channel: "VOICE",
      failureReason: "NO_RECIPIENT",
    };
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
        text: payload?.text,
        message: payload?.text,
        ivrMenuId: payload?.ivrMenuId,
        expectedDtmfs: payload?.expectedDtmfs,
        metadata: payload?.metadata,
      }),
      signal: controller.signal,
    });
    const providerResponse = await parseResponse(response);
    if (!response.ok) {
      return {
        status: "FAILED",
        channel: "VOICE",
        providerResponse,
        failureReason: `GATEWAY_HTTP_${response.status}`,
      };
    }
    const rejected = explicitFailure(providerResponse);
    if (rejected) {
      return {
        status: "FAILED",
        channel: "VOICE",
        providerResponse,
        failureReason: rejected,
      };
    }
    const callId = extractByKeys(providerResponse, CALL_ID_KEYS);
    const rawRecordingUrl = extractByKeys(providerResponse, RECORDING_URL_KEYS);
    const recordingUrl =
      rawRecordingUrl && /^https?:\/\//i.test(rawRecordingUrl)
        ? rawRecordingUrl
        : undefined;
    return {
      status: "SENT",
      channel: "VOICE",
      messageId: callId,
      callId,
      recordingUrl,
      providerResponse,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const aborted = controller.signal.aborted || /abort/i.test(message);
    return {
      status: "FAILED",
      channel: "VOICE",
      failureReason: aborted ? "GATEWAY_TIMEOUT" : `GATEWAY_ERROR: ${message}`,
    };
  } finally {
    clearTimeout(timer);
  }
}

function toSendResult(result: VoiceGatewayResult): SendResult {
  const timestamp = new Date().toISOString();
  if (result.status === "SENT") {
    return {
      success: true,
      status: "SENT",
      channel: result.channel,
      providerMessageId: result.callId,
      messageId: result.messageId,
      callId: result.callId,
      recordingUrl: result.recordingUrl,
      providerResponse: result.providerResponse,
      timestamp,
    };
  }
  return {
    success: false,
    status: "FAILED",
    channel: result.channel,
    errorCode: result.failureReason ?? "DELIVERY_FAILED",
    errorMessage: result.failureReason ?? "呼叫失败",
    failureReason: result.failureReason,
    providerResponse: result.providerResponse,
    timestamp,
  };
}

export class HttpVoiceGateway implements IVoiceGateway {
  readonly providerId: string;
  private config: NotificationProviderConfig;
  private calls = new Map<string, VoiceStatus>();

  constructor(config: NotificationProviderConfig) {
    this.providerId = config.id;
    this.config = config;
  }

  async call(payload: VoicePayload): Promise<SendResult> {
    const result = await sendVoiceViaGateway(payload);
    if (result.status === "SENT" && result.callId) {
      this.calls.set(result.callId, {
        providerCallId: result.callId,
        phone: String(payload?.recipients?.[0]?.phone ?? ""),
        status: "initiated",
        recordingUrl: result.recordingUrl,
      });
    }
    return toSendResult(result);
  }

  async queryCall(providerCallId: string): Promise<VoiceStatus> {
    return (
      this.calls.get(providerCallId) ?? {
        providerCallId,
        phone: "",
        status: "failed",
        failureReason: "NOT_FOUND",
      }
    );
  }

  async playIvr(
    ivrMenuId: string,
    phone: string,
    _vars: Record<string, string>,
  ): Promise<SendResult> {
    const menu = IVR_MENUS.find((m) => m.id === ivrMenuId);
    if (!menu) {
      return {
        success: false,
        status: "FAILED",
        channel: "VOICE",
        errorCode: "IVR_NOT_FOUND",
        errorMessage: `未找到 IVR 菜单 ${ivrMenuId}`,
        failureReason: "IVR_NOT_FOUND",
        timestamp: new Date().toISOString(),
      };
    }
    return this.call({
      recipients: [{ phone }],
      ivrMenuId,
      text: menu.greeting,
      expectedDtmfs: [],
    });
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

export class VoiceGatewayRouter {
  private providers: NotificationProviderConfig[];
  private gateways = new Map<string, IVoiceGateway>();

  constructor(
    providers: NotificationProviderConfig[] = VOICE_PROVIDERS.filter(
      (p) => p.kind === "voice",
    ),
  ) {
    this.providers = providers.filter((p) => p.enabled);
  }

  pick(
    prefer: "cost" | "priority" | "ivrtts" = "priority",
  ): NotificationProviderConfig | null {
    if (this.providers.length === 0) return null;
    const sorted = this.providers.slice().sort((a, b) => {
      if (prefer === "cost") {
        return (a.pricing?.voicePerMin ?? 99) - (b.pricing?.voicePerMin ?? 99);
      }
      return (a.priority ?? 99) - (b.priority ?? 99);
    });
    return sorted[0] ?? null;
  }

  getGateways(): IVoiceGateway[] {
    return this.providers.map((p) => {
      const existing = this.gateways.get(p.id);
      if (existing) return existing;
      const gateway = new HttpVoiceGateway(p);
      this.gateways.set(p.id, gateway);
      return gateway;
    });
  }
}

export const defaultVoiceRouter = new VoiceGatewayRouter();
