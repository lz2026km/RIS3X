// [v3.0.6.18-3] 外部通知网关: 统一结果模型 + 真实 HTTP 发送 (无配置即失败, 不伪造成功)

export type GatewayStatus = "SENT" | "FAILED";

export interface GatewayResult {
  status: GatewayStatus;
  channel: string;
  messageId?: string;
  providerResponse?: unknown;
  failureReason?: string;
}

export interface VoiceGatewayResult extends GatewayResult {
  callId?: string;
  recordingUrl?: string;
}

export interface SmsGatewayInput {
  to: string;
  content: string;
  templateId?: string;
  metadata?: Record<string, unknown>;
}

export interface VoiceGatewayInput {
  to: string;
  text?: string;
  ivrMenuId?: string;
  metadata?: Record<string, unknown>;
}

export interface ChannelGatewayInput {
  to: string;
  content: string;
  title?: string;
  metadata?: Record<string, unknown>;
}

const DEFAULT_TIMEOUT_MS = 10_000;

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

const CHANNEL_ENV_KEYS: Record<string, string> = {
  SMS: "SMS_GATEWAY_URL",
  PHONE: "VOICE_GATEWAY_URL",
  VOICE: "VOICE_GATEWAY_URL",
  WECHAT: "WECHAT_GATEWAY_URL",
  WECHAT_TEMPLATE: "WECHAT_GATEWAY_URL",
  DINGTALK: "DINGTALK_GATEWAY_URL",
  EMAIL: "EMAIL_GATEWAY_URL",
};

function readEnv(key: string): string | undefined {
  const value = process.env[key];
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function tokenFor(urlKey: string): string | undefined {
  const base = urlKey.replace(/_URL$/, "");
  return readEnv(`${base}_TOKEN`);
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
  const status = obj["status"];
  if (
    typeof status === "string" &&
    ["failed", "failure", "error", "rejected"].includes(status.toLowerCase())
  ) {
    const reason =
      extractByKeys(obj, ["error", "errorMessage", "message", "reason"]) ??
      status;
    return `PROVIDER_REJECTED: ${reason}`;
  }
  return undefined;
}

async function parseProviderResponse(response: Response): Promise<unknown> {
  const text = await response.text().catch(() => "");
  if (!text) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

interface PostGatewayOptions {
  channel: string;
  urlKey: string;
  url: string | undefined;
  body: Record<string, unknown>;
  timeoutMs?: number;
}

async function postGateway(
  options: PostGatewayOptions,
): Promise<GatewayResult> {
  const { channel, url, urlKey, body } = options;
  if (!url) {
    return {
      status: "FAILED",
      channel,
      failureReason: "NO_GATEWAY_CONFIGURED",
    };
  }
  const token = tokenFor(urlKey);
  const controller = new AbortController();
  const timer = setTimeout(
    () => controller.abort(),
    options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
  );
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const providerResponse = await parseProviderResponse(response);
    if (!response.ok) {
      return {
        status: "FAILED",
        channel,
        providerResponse,
        failureReason: `GATEWAY_HTTP_${response.status}`,
      };
    }
    const rejected = explicitFailure(providerResponse);
    if (rejected) {
      return {
        status: "FAILED",
        channel,
        providerResponse,
        failureReason: rejected,
      };
    }
    const messageId = extractByKeys(providerResponse, MESSAGE_ID_KEYS);
    return { status: "SENT", channel, messageId, providerResponse };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const aborted = controller.signal.aborted || /abort/i.test(message);
    return {
      status: "FAILED",
      channel,
      failureReason: aborted ? "GATEWAY_TIMEOUT" : `GATEWAY_ERROR: ${message}`,
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function sendSmsViaGateway(
  input: SmsGatewayInput,
): Promise<GatewayResult> {
  const urlKey = "SMS_GATEWAY_URL";
  const url = readEnv(urlKey);
  if (!url) {
    return {
      status: "FAILED",
      channel: "SMS",
      failureReason: "NO_GATEWAY_CONFIGURED",
    };
  }
  const to = input.to?.trim();
  if (!to) {
    return { status: "FAILED", channel: "SMS", failureReason: "NO_RECIPIENT" };
  }
  return postGateway({
    channel: "SMS",
    urlKey,
    url,
    body: {
      to,
      phone: to,
      content: input.content,
      message: input.content,
      templateId: input.templateId,
      ...input.metadata,
    },
  });
}

export async function sendVoiceViaGateway(
  input: VoiceGatewayInput,
): Promise<VoiceGatewayResult> {
  const urlKey = "VOICE_GATEWAY_URL";
  const url = readEnv(urlKey);
  if (!url) {
    return {
      status: "FAILED",
      channel: "VOICE",
      failureReason: "NO_GATEWAY_CONFIGURED",
    };
  }
  const to = input.to?.trim();
  if (!to) {
    return {
      status: "FAILED",
      channel: "VOICE",
      failureReason: "NO_RECIPIENT",
    };
  }
  const result = await postGateway({
    channel: "VOICE",
    urlKey,
    url,
    body: {
      to,
      phone: to,
      text: input.text,
      message: input.text,
      ivrMenuId: input.ivrMenuId,
      ...input.metadata,
    },
  });
  if (result.status !== "SENT") return result;
  const callId =
    result.messageId ?? extractByKeys(result.providerResponse, CALL_ID_KEYS);
  const rawRecordingUrl = extractByKeys(
    result.providerResponse,
    RECORDING_URL_KEYS,
  );
  const recordingUrl =
    rawRecordingUrl && /^https?:\/\//i.test(rawRecordingUrl)
      ? rawRecordingUrl
      : undefined;
  return { ...result, callId, recordingUrl };
}

export async function sendChannelViaGateway(
  channel: string,
  input: ChannelGatewayInput,
): Promise<GatewayResult> {
  const normalized = channel.toUpperCase();
  if (normalized === "SMS") {
    return sendSmsViaGateway({
      to: input.to,
      content: input.content,
      metadata: input.metadata,
    });
  }
  if (normalized === "PHONE" || normalized === "VOICE") {
    return sendVoiceViaGateway({
      to: input.to,
      text: input.content,
      metadata: input.metadata,
    });
  }
  const urlKey = CHANNEL_ENV_KEYS[normalized] ?? `${normalized}_GATEWAY_URL`;
  const url = readEnv(urlKey);
  if (!url) {
    return {
      status: "FAILED",
      channel: normalized,
      failureReason: "NO_GATEWAY_CONFIGURED",
    };
  }
  const to = input.to?.trim();
  if (!to) {
    return {
      status: "FAILED",
      channel: normalized,
      failureReason: "NO_RECIPIENT",
    };
  }
  return postGateway({
    channel: normalized,
    urlKey,
    url,
    body: {
      to,
      recipient: to,
      channel: normalized,
      title: input.title,
      content: input.content,
      message: input.content,
      ...input.metadata,
    },
  });
}
