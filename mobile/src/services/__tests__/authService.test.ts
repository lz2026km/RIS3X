import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

class MemoryStorage {
  private map = new Map<string, string>();

  get length(): number {
    return this.map.size;
  }

  clear(): void {
    this.map.clear();
  }

  getItem(key: string): string | null {
    return this.map.has(key) ? (this.map.get(key) as string) : null;
  }

  key(index: number): string | null {
    return Array.from(this.map.keys())[index] ?? null;
  }

  removeItem(key: string): void {
    this.map.delete(key);
  }

  setItem(key: string, value: string): void {
    this.map.set(key, String(value));
  }
}

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(body),
    json: async () => body,
  } as unknown as Response;
}

function loginEnvelope(overrides: Record<string, unknown> = {}) {
  const data = {
    token: "access-1",
    expiresAt: Date.now() + 15 * 60 * 1000,
    userId: "u1",
    userName: "dr-li",
    role: "DOCTOR",
    totpRequired: false,
    ...overrides,
  };
  return {
    success: true,
    accessToken: data.token,
    user: {
      id: data.userId,
      username: data.userName,
      role: data.role,
      totpRequired: data.totpRequired,
    },
    data,
  };
}

let storage: MemoryStorage;
let auth: typeof import("../authService");
let storeModule: typeof import("../../store/mobileStore");

beforeEach(async () => {
  vi.resetModules();
  storage = new MemoryStorage();
  vi.stubGlobal("localStorage", storage);
  vi.stubGlobal("fetch", vi.fn());
  auth = await import("../authService");
  storeModule = await import("../../store/mobileStore");
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("authService real login", () => {
  it("logs in against the backend and persists token + role", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(loginEnvelope()));
    vi.stubGlobal("fetch", fetchMock);

    const result = await auth.authService.login("dr-li", "password123");

    expect(result.totpRequired).toBe(false);
    expect(result.user.role).toBe("DOCTOR");

    const state = storeModule.useMobileStore.getState();
    expect(state.authToken).toBe("access-1");
    expect(state.isAuthenticated).toBe(true);
    expect(state.currentRole).toBe("doctor");
    expect(state.authMode).toBe("real");
    expect(state.userName).toBe("dr-li");

    const stored = JSON.parse(storage.getItem("g005_mobile_auth") as string);
    expect(stored.accessToken).toBe("access-1");
    expect(stored.role).toBe("DOCTOR");

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toContain("/auth/login");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual({
      username: "dr-li",
      password: "password123",
    });
  });

  it("surfaces the backend error and keeps the session empty on 401", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          jsonResponse({ statusCode: 401, message: "账号或密码错误" }, 401),
        ),
    );

    await expect(
      auth.authService.login("dr-li", "wrong-password"),
    ).rejects.toMatchObject({
      name: "ApiClientError",
      status: 401,
      message: "账号或密码错误",
    });

    const state = storeModule.useMobileStore.getState();
    expect(state.isAuthenticated).toBe(false);
    expect(state.authToken).toBeNull();
    expect(storage.getItem("g005_mobile_auth")).toBeNull();
  });

  it("offers demo fallback after a network failure and marks the mode", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValue(new TypeError("Failed to fetch")),
    );

    await expect(
      auth.authService.login("dr-li", "password123"),
    ).rejects.toMatchObject({ kind: "network" });

    auth.authService.enterDemoMode("演示用户");

    const state = storeModule.useMobileStore.getState();
    expect(state.authMode).toBe("demo");
    expect(state.isAuthenticated).toBe(true);
    expect(state.authToken).toBeNull();
    expect(auth.authService.isAuthenticated()).toBe(true);
    expect(storage.getItem("g005_mobile_auth")).toBeNull();
  });

  it("clears token, storage and store on logout", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(jsonResponse(loginEnvelope())),
    );
    await auth.authService.login("dr-li", "password123");

    auth.authService.logout();

    const state = storeModule.useMobileStore.getState();
    expect(state.authToken).toBeNull();
    expect(state.isAuthenticated).toBe(false);
    expect(state.currentRole).toBeNull();
    expect(state.authMode).toBeNull();
    expect(state.userName).toBeNull();
    expect(storage.getItem("g005_mobile_auth")).toBeNull();
  });

  it("keeps a pending TOTP session and completes it with the second factor", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse(
          loginEnvelope({
            token: "temp-token",
            role: "ADMIN",
            userName: "admin",
            userId: "a1",
            totpRequired: true,
          }),
        ),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          verified: true,
          accessToken: "final-token",
          user: { id: "a1", username: "admin", role: "ADMIN" },
        }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const first = await auth.authService.login("admin", "password123");
    expect(first.totpRequired).toBe(true);
    expect(storeModule.useMobileStore.getState().authToken).toBe("temp-token");

    const second = await auth.authService.verifyTotp("123456");
    expect(second.totpRequired).toBe(false);

    const state = storeModule.useMobileStore.getState();
    expect(state.authToken).toBe("final-token");
    expect(state.authMode).toBe("real");
    expect(state.currentRole).toBe("doctor");
    expect(storage.getItem("g005_mobile_auth")).toContain("final-token");
  });
});

describe("role routing", () => {
  it("maps backend roles to mobile workstations", () => {
    expect(auth.roleToMobileRole("DOCTOR")).toBe("doctor");
    expect(auth.roleToMobileRole("DIRECTOR")).toBe("doctor");
    expect(auth.roleToMobileRole("ADMIN")).toBe("doctor");
    expect(auth.roleToMobileRole("TECHNICIAN")).toBe("tech");
    expect(auth.roleToMobileRole("NURSE")).toBe("nurse");
    expect(auth.roleToMobileRole("UNKNOWN")).toBe("patient");
    expect(auth.roleHomePath("TECHNICIAN")).toBe("/tech");
    expect(auth.roleHomePath("NURSE")).toBe("/nurse");
  });
});
