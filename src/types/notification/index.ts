export type Notification = {
  id: string;
  type: string;
  title: string;
  body: string;
};
export type NotificationChannel = {
  type: "sms" | "email" | "push" | "voice";
  enabled: boolean;
};
export type SmsConfig = { provider: string; apiKey: string };
export type VoiceConfig = { provider: string; voiceId: string };

/** 通知提供商能力描述 (短信/语音) */
export interface NotificationProviderCapabilities {
  sms?: boolean;
  voice?: boolean;
  ivr?: boolean;
  international?: boolean;
  unicode?: boolean;
  rateLimitPerMin?: number;
  regions?: string[];
}

/** 通知提供商计费单价 */
export interface NotificationProviderPricing {
  smsDomestic?: number;
  smsInternational?: number;
  voicePerMin?: number;
}

/** 通知提供商配置 (SMS / Voice) */
export interface NotificationProviderConfig {
  id: string;
  name?: string;
  displayName?: string;
  kind?: "sms" | "voice";
  vendor?: string;
  enabled?: boolean;
  endpoint?: string;
  credentialRef?: string;
  signature?: string;
  priority?: number;
  capabilities?: NotificationProviderCapabilities;
  pricing?: NotificationProviderPricing;
  health?: "healthy" | "degraded" | "offline";
  notes?: string;
}

/** 短信/语音接收人 */
export interface SmsRecipient {
  phone: string;
  name?: string;
  userId?: string;
}

/** 短信发送载荷 */
export interface SmsPayload {
  recipients?: SmsRecipient[];
  content?: string;
  templateId?: string;
  signature?: string;
  priority?: string;
  metadata?: Record<string, unknown>;
}

/** 语音呼叫载荷 */
export interface VoicePayload {
  recipients: SmsRecipient[];
  text?: string;
  ivrMenuId?: string;
  expectedDtmfs?: string[];
  metadata?: Record<string, unknown>;
}

/** 发送结果 (短信/语音统一) */
export interface SendResult {
  success: boolean;
  status?: "SENT" | "FAILED" | string;
  channel?: string;
  providerMessageId?: string;
  messageId?: string;
  callId?: string;
  recordingUrl?: string;
  providerResponse?: unknown;
  raw?: unknown;
  errorCode?: string;
  errorMessage?: string;
  failureReason?: string;
  cost?: number;
  durationMs?: number;
  timestamp: string;
}

/** 短信投递状态 */
export interface SmsStatus {
  providerMessageId: string;
  phone: string;
  status: string;
  sentAt?: string;
  failureReason?: string;
}

/** 语音呼叫状态 */
export interface VoiceStatus {
  providerCallId: string;
  phone: string;
  status: string;
  answeredAt?: string;
  endedAt?: string;
  durationSec?: number;
  recordingUrl?: string;
  dtmfDigits?: string[];
  cost?: number;
  failureReason?: string;
}

/** IVR 菜单按键项 */
export interface IVRMenuItem {
  digit: string;
  label: string;
  action: string;
  nextMenuId?: string;
}

/** IVR 语音菜单 */
export interface IVRMenu {
  id: string;
  name: string;
  greeting: string;
  items: IVRMenuItem[];
  timeoutSec?: number;
  maxRetries?: number;
  fallbackAction?: string;
}

/** 升级链节点 */
export interface EscalationChainNode {
  level: number;
  role: string;
  roleLabel: string;
  triggerAfterMinutes: number;
  channels: string[];
  messageTemplate: string;
  enabled: boolean;
}

/** 危急值升级链 */
export interface EscalationChain {
  id: string;
  name: string;
  criticalLevel: string;
  enabled: boolean;
  nodes: EscalationChainNode[];
}
