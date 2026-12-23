// ============================================================
// 2. 加密分享链接
// ============================================================
export type ShareLinkStatus =
  "active" | "expired" | "revoked" | "exhausted" | "pending";

export type ShareLinkScope =
  "single-report" | "multi-report" | "study-set" | "entire-folder";

export type ShareLinkEncryption =
  "AES-256-GCM" | "ChaCha20-Poly1305" | "SM4-GCM";

export interface ShareLink {
  id: string;
  shortCode: string; // 8 位短码
  shortUrl: string; // 完整短链
  qrPayload: string; // 二维码内容(已加密)
  encryption: ShareLinkEncryption;
  encryptionKeyId: string; // KMS 密钥标识
  scope: ShareLinkScope;
  resourceIds: string[]; // 报告 / 研究 / 文件夹
  resourceSummary: string; // 摘要(医生可见)
  patientId: string;
  patientName: string;
  doctorId: string;
  doctorName: string;
  status: ShareLinkStatus;
  createdAt: string;
  expiresAt: string; // 失效时间(短)
  maxOpens: number; // 最大打开次数
  maxDownloads: number; // 最大下载次数
  currentOpens: number;
  currentDownloads: number;
  requirePhone: boolean; // 是否需要手机号验证
  requireIdCard: boolean; // 是否需要身份证
  requireFace: boolean; // 是否需要人脸
  passwordProtected: boolean;
  passwordHint?: string;
  watermark: string;
  ipWhitelist?: string[]; // IP 白名单
  deviceLock: boolean; // 设备锁定
  notifyOnOpen: boolean; // 打开时通知医生
  notifyOnDownload: boolean; // 下载时通知医生
  auditLog: ShareLinkAuditEvent[];
  lastOpenedAt?: string;
  lastOpenedIp?: string;
}

interface ShareLinkAuditEvent {
  id: string;
  linkId: string;
  occurredAt: string;
  action:
    | "created"
    | "opened"
    | "viewed"
    | "downloaded"
    | "shared"
    | "expired"
    | "revoked"
    | "rejected";
  ip: string;
  userAgent?: string;
  deviceFingerprint?: string;
  geoLocation?: { country?: string; province?: string; city?: string };
  result: "success" | "denied" | "error";
  reason?: string;
}
