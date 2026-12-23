// ---------- 审计日志 ----------
export type AuditSeverity =
  | "debug"
  | "info"
  | "notice"
  | "warning"
  | "error"
  | "critical"
  | "alert"
  | "emergency";

export type AuditCategory =
  | "auth" // 认证/登录
  | "authorization" // 授权/权限
  | "data_access" // 数据访问
  | "data_change" // 数据变更
  | "system" // 系统事件
  | "security" // 安全事件
  | "compliance" // 合规事件
  | "phi" // PHI/PII 访问
  | "admin"; // 管理操作

export interface AuditLogEntry {
  id: string;
  seq: number;
  timestamp: string;
  category: AuditCategory;
  severity: AuditSeverity;
  actor: {
    userId: string;
    userName: string;
    role: string;
    department?: string;
  };
  action: string;
  target: {
    type: string; // report/patient/exam/system
    id: string;
    name?: string;
  };
  outcome: "success" | "failure" | "denied" | "partial";
  source: {
    ipAddress: string;
    userAgent: string;
    sessionId: string;
    geoLocation?: string;
  };
  detail?: Record<string, unknown>;
  riskScore: number;
  prevHash: string;
  hash: string;
  signature?: string;
  certSerial?: string;
}

export interface IntegrityCheckResult {
  valid: boolean;
  totalChecked: number;
  totalEntries: number;
  brokenAt?: number;
  reason?: string;
  merkleRoot: string;
  verifiedAt: string;
}

// ---------- MFA 多因素认证 ----------
export type MfaMethod =
  "totp" | "sms" | "email" | "push" | "fido2" | "backup-code";
type MfaChallengeStatus =
  "pending" | "verified" | "expired" | "failed" | "locked";

export interface MfaEnrollment {
  userId: string;
  methods: MfaMethod[];
  primaryMethod: MfaMethod;
  totpSecret?: string;
  phoneNumber?: string;
  email?: string;
  backupCodes: string[];
  enrolledAt: string;
  lastUsedAt?: string;
  enabled: boolean;
}

export interface MfaChallenge {
  challengeId: string;
  userId: string;
  method: MfaMethod;
  code: string;
  issuedAt: string;
  expiresAt: string;
  attempts: number;
  maxAttempts: number;
  status: MfaChallengeStatus;
  ipAddress: string;
}

export interface MfaVerificationResult {
  success: boolean;
  method: MfaMethod;
  reason?: string;
  trustScore?: number;
  remainingAttempts?: number;
  nextStep?: MfaMethod;
}

// ---------- TOTP ----------
export interface TotpConfig {
  secret: string;
  digits: 6 | 8;
  period: number; // seconds
  algorithm: "SHA-1" | "SHA-256" | "SHA-512";
  issuer: string;
  accountName: string;
}

export interface TotpQrPayload {
  uri: string;
  secret: string;
  manualEntryKey: string;
}

// ---------- 会话管理 ----------
export type SessionStatus =
  "active" | "idle" | "expired" | "revoked" | "concurrent";
