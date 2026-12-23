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
/** Push 通知动作按钮 */
interface PushAction {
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
