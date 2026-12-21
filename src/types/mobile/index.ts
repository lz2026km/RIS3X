export type BiometricCredential = { id: string; type: string };
export type GesturePattern = { points: { x: number; y: number; t: number }[] };
export type OfflineCache = { key: string; data: unknown; timestamp: number };
export type PushChannel = "web-push" | "apns" | "fcm";
export type PushSubscription = {
  endpoint: string;
  keys: { p256dh: string; auth: string };
  userId?: string;
  deviceId?: string;
  channel?: PushChannel;
  createdAt?: string;
  topics?: string[];
  silent?: boolean;
};
export type MobileSyncStatus = { lastSync: string; pending: number };

/** Push 通知动作按钮 */
export interface PushAction {
  action: string;
  title: string;
  icon?: string;
}

/** Web Push / 本地通知载荷 (PushService / MobilePushPage) */
export interface PushPayload {
  title: string;
  body: string;
  data?: Record<string, unknown>;
  tag?: string;
  icon?: string;
  badge?: string;
  actions?: PushAction[];
  silent?: boolean;
  topic?: string;
  severity?: string;
  requireInteraction?: boolean;
}
