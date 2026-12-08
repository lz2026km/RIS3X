import { useMobileStore, type MobileRole } from "../store/mobileStore";
import { apiClient } from "./apiClient";

export interface BiometricAuthResult {
  success: boolean;
  error?: string;
  method: "face" | "fingerprint" | "pin" | "none";
}

export interface TokenInfo {
  accessToken: string;
  refreshToken?: string;
  expiresAt: number;
  role?: string;
  userName?: string;
  userId?: string;
}

export interface AuthUser {
  id: string;
  username: string;
  role: string;
}

export interface LoginResult {
  user: AuthUser;
  totpRequired: boolean;
}

interface LoginPayload {
  token: string;
  expiresAt?: number;
  userId?: string;
  userName?: string;
  role?: string;
  totpRequired?: boolean;
}

interface TotpVerifyPayload {
  verified: true;
  accessToken: string;
  user: AuthUser;
}

interface RefreshPayload {
  token: string;
  expiresAt?: number;
  userId?: string;
  userName?: string;
  role?: string;
}

const STORAGE_KEY = "g005_mobile_auth";
const SESSION_TTL_MS = 15 * 60 * 1000;

export function roleToMobileRole(role: string): MobileRole {
  switch ((role || "").toUpperCase()) {
    case "TECHNICIAN":
      return "tech";
    case "NURSE":
      return "nurse";
    case "DOCTOR":
    case "DIRECTOR":
    case "ADMIN":
      return "doctor";
    default:
      return "patient";
  }
}

export function roleHomePath(role: string): string {
  const paths: Record<MobileRole, string> = {
    doctor: "/doctor",
    tech: "/tech",
    nurse: "/nurse",
    patient: "/patient",
  };
  return paths[roleToMobileRole(role)];
}

function storage(): Storage | null {
  try {
    return typeof localStorage !== "undefined" ? localStorage : null;
  } catch {
    return null;
  }
}

class AuthService {
  private tokenInfo: TokenInfo | null = null;
  private pendingTotpToken: string | null = null;

  constructor() {
    this.loadFromStorage();
  }

  private loadFromStorage(): void {
    const store = storage();
    if (!store) return;
    try {
      const stored = store.getItem(STORAGE_KEY);
      if (!stored) return;
      const info = JSON.parse(stored) as TokenInfo;
      if (
        !info.accessToken ||
        !info.expiresAt ||
        info.expiresAt <= Date.now()
      ) {
        store.removeItem(STORAGE_KEY);
        return;
      }
      this.tokenInfo = info;
      this.applySession(
        info.accessToken,
        info.role ?? "",
        info.userName ?? "",
        "real",
      );
      this.scheduleRefresh();
    } catch {
      store.removeItem(STORAGE_KEY);
    }
  }

  private applySession(
    token: string | null,
    role: string,
    userName: string,
    mode: "real" | "demo",
  ): void {
    useMobileStore.getState().setSession({
      token,
      role: roleToMobileRole(role),
      userRole: role,
      userName,
      mode,
    });
  }

  private persistToken(info: TokenInfo): void {
    this.tokenInfo = info;
    storage()?.setItem(STORAGE_KEY, JSON.stringify(info));
    this.applySession(
      info.accessToken,
      info.role ?? "",
      info.userName ?? "",
      "real",
    );
    this.scheduleRefresh();
  }

  private scheduleRefresh(): void {
    if (!this.tokenInfo || typeof window === "undefined") return;
    const refreshIn = Math.max(
      0,
      this.tokenInfo.expiresAt - Date.now() - 60_000,
    );
    window.setTimeout(() => {
      void this.refreshToken().catch(() => undefined);
    }, refreshIn);
  }

  async login(username: string, password: string): Promise<LoginResult> {
    const data = await apiClient.post<LoginPayload>("/auth/login", {
      username,
      password,
    });
    const user: AuthUser = {
      id: data.userId ?? "",
      username: data.userName ?? username,
      role: data.role ?? "",
    };
    const info: TokenInfo = {
      accessToken: data.token,
      expiresAt: data.expiresAt ?? Date.now() + SESSION_TTL_MS,
      role: user.role,
      userName: user.username,
      userId: user.id,
    };
    if (data.totpRequired) {
      this.pendingTotpToken = info.accessToken;
      useMobileStore.getState().setAuthToken(info.accessToken);
      return { user, totpRequired: true };
    }
    this.persistToken(info);
    return { user, totpRequired: false };
  }

  async verifyTotp(code: string): Promise<LoginResult> {
    if (!this.pendingTotpToken) throw new Error("请先输入账号密码");
    const data = await apiClient.post<TotpVerifyPayload>("/auth/totp/verify", {
      token: code,
    });
    const user = data.user;
    const info: TokenInfo = {
      accessToken: data.accessToken,
      expiresAt: Date.now() + SESSION_TTL_MS,
      role: user.role,
      userName: user.username,
      userId: user.id,
    };
    this.pendingTotpToken = null;
    this.persistToken(info);
    return { user, totpRequired: false };
  }

  async refreshToken(): Promise<void> {
    if (!this.tokenInfo?.accessToken)
      throw new Error("No access token available");
    try {
      const data = await apiClient.post<RefreshPayload>("/auth/refresh", {});
      this.persistToken({
        ...this.tokenInfo,
        accessToken: data.token,
        expiresAt: data.expiresAt ?? Date.now() + SESSION_TTL_MS,
        role: data.role ?? this.tokenInfo.role,
        userName: data.userName ?? this.tokenInfo.userName,
        userId: data.userId ?? this.tokenInfo.userId,
      });
    } catch (err) {
      if ((err as { status?: number }).status === 401) this.logout();
      throw err;
    }
  }

  enterDemoMode(userName = "演示用户", role = "patient"): void {
    this.tokenInfo = null;
    this.pendingTotpToken = null;
    storage()?.removeItem(STORAGE_KEY);
    this.applySession(null, role, userName, "demo");
  }

  async biometricAuth(): Promise<BiometricAuthResult> {
    if ("PublicKeyCredential" in window) {
      try {
        const credential = await navigator.credentials.get({
          publicKey: { challenge: new Uint8Array(32), timeout: 30000 },
        });
        if (credential) {
          return { success: true, method: "face" };
        }
      } catch {
        return {
          success: false,
          error: "Biometric authentication failed",
          method: "none",
        };
      }
    }
    return { success: false, error: "Biometric not supported", method: "none" };
  }

  async checkBiometricSupport(): Promise<boolean> {
    return "PublicKeyCredential" in window;
  }

  logout(): void {
    this.tokenInfo = null;
    this.pendingTotpToken = null;
    storage()?.removeItem(STORAGE_KEY);
    useMobileStore.getState().logout();
  }

  isAuthenticated(): boolean {
    if (useMobileStore.getState().authMode === "demo") return true;
    return !!this.tokenInfo && this.tokenInfo.expiresAt > Date.now();
  }
}

export const authService = new AuthService();
