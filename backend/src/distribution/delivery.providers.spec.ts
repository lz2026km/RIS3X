import {
  DeliveryProviders,
  HttpDeliveryProvider,
  extractProviderMessageId,
  extractReceiptStatus,
  resolveGatewayConfig,
} from "./delivery.providers";

describe("delivery providers", () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  describe("resolveGatewayConfig", () => {
    it("未配置网关 → null (不得投递)", () => {
      expect(resolveGatewayConfig("EMAIL", {})).toBeNull();
      expect(resolveGatewayConfig("UNKNOWN_CHANNEL", {})).toBeNull();
    });

    it("按渠道读取网关 URL/token/超时", () => {
      const cfg = resolveGatewayConfig("email", {
        EMAIL_GATEWAY_URL: "https://mail.example/send",
        EMAIL_GATEWAY_TOKEN: "secret",
        DIST_GATEWAY_TIMEOUT_MS: "2500",
      });
      expect(cfg).toEqual({
        url: "https://mail.example/send",
        token: "secret",
        timeoutMs: 2500,
      });
    });

    it("DIST_<CHANNEL>_GATEWAY_URL 优先于通用渠道变量", () => {
      const cfg = resolveGatewayConfig("SMS", {
        SMS_GATEWAY_URL: "https://legacy/sms",
        DIST_SMS_GATEWAY_URL: "https://dist/sms",
      });
      expect(cfg?.url).toBe("https://dist/sms");
    });

    it("DeliveryProviders 无配置返回 null, 有配置返回 provider", () => {
      const providers = new DeliveryProviders();
      expect(providers.resolve("HIS", {})).toBeNull();
      expect(
        providers.resolve("HIS", { HIS_GATEWAY_URL: "https://his.example" }),
      ).not.toBeNull();
    });
  });

  describe("HttpDeliveryProvider", () => {
    const provider = () =>
      new HttpDeliveryProvider("EMAIL", {
        url: "https://mail.example/send",
        token: "t-1",
        timeoutMs: 1000,
      });
    const request = {
      taskId: "task-1",
      tenantId: "default",
      reportId: "rep-1",
      channel: "email",
      target: "a@b.com",
      recipient: "患者A",
    };

    it("2xx + messageId → ok, 记录 messageId 与回执", async () => {
      const fetchMock = jest.fn().mockResolvedValue({
        ok: true,
        status: 200,
        text: async () =>
          JSON.stringify({ messageId: "m-1", status: "delivered" }),
      });
      global.fetch = fetchMock as unknown as typeof fetch;

      const result = await provider().send(request);

      expect(result).toEqual({
        ok: true,
        provider: "http:EMAIL",
        providerMessageId: "m-1",
        receiptStatus: "DELIVERED",
      });
      const [url, init] = fetchMock.mock.calls[0];
      expect(url).toBe("https://mail.example/send");
      expect(init.method).toBe("POST");
      expect(init.headers.authorization).toBe("Bearer t-1");
      expect(JSON.parse(init.body)).toEqual(
        expect.objectContaining({
          taskId: "task-1",
          tenantId: "default",
          reportId: "rep-1",
          channel: "EMAIL",
          target: "a@b.com",
        }),
      );
    });

    it("HTTP 非 2xx → ok:false, 携带状态码", async () => {
      global.fetch = jest.fn().mockResolvedValue({
        ok: false,
        status: 502,
        text: async () => "bad gateway",
      }) as unknown as typeof fetch;

      const result = await provider().send(request);

      expect(result.ok).toBe(false);
      expect(result.error).toContain("HTTP_502");
    });

    it("2xx 但 provider 回执 FAILED → ok:false", async () => {
      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        status: 200,
        text: async () =>
          JSON.stringify({ messageId: "m-2", status: "REJECTED" }),
      }) as unknown as typeof fetch;

      const result = await provider().send(request);

      expect(result.ok).toBe(false);
      expect(result.error).toBe("PROVIDER_REJECTED");
      expect(result.receiptStatus).toBe("FAILED");
    });

    it("网络异常 → ok:false GATEWAY_ERROR", async () => {
      global.fetch = jest
        .fn()
        .mockRejectedValue(
          new Error("ECONNREFUSED"),
        ) as unknown as typeof fetch;

      const result = await provider().send(request);

      expect(result.ok).toBe(false);
      expect(result.error).toContain("ECONNREFUSED");
    });
  });

  describe("响应解析", () => {
    it("messageId 支持嵌套 data.id", () => {
      expect(extractProviderMessageId({ data: { id: 42 } })).toBe("42");
      expect(extractProviderMessageId({ msgId: "x" })).toBe("x");
      expect(extractProviderMessageId({})).toBeUndefined();
    });

    it("回执状态映射, 未知来源 → UNKNOWN", () => {
      expect(extractReceiptStatus({ status: "read" })).toBe("READ");
      expect(extractReceiptStatus({ data: { status: "accepted" } })).toBe(
        "ACCEPTED",
      );
      expect(extractReceiptStatus({ status: "bounced" })).toBe("FAILED");
      expect(extractReceiptStatus({})).toBe("UNKNOWN");
      expect(extractReceiptStatus(null)).toBe("UNKNOWN");
    });
  });

  // [v3.0.6.21-4A] worker 优先读 DB 渠道配置, 回退环境变量
  describe("resolveForTenant (DB 优先)", () => {
    const fakePrisma = (row: unknown) => ({
      distributionChannelConfig: {
        findFirst: jest.fn(async () => row),
      },
    });

    it("DB 有启用配置 → 使用 DB 配置", async () => {
      const prisma = fakePrisma({
        enabled: true,
        endpoint: "https://db.example/email",
        config: { token: "db-token" },
      });
      const providers = new DeliveryProviders(prisma as never);

      const provider = await providers.resolveForTenant("email", "tenant-1", {
        EMAIL_GATEWAY_URL: "https://env.example/email",
      });

      expect(provider).not.toBeNull();
      expect(prisma.distributionChannelConfig.findFirst).toHaveBeenCalledWith({
        where: { tenantId: "tenant-1", channel: "EMAIL" },
      });
    });

    it("DB 显式停用 → null, 即使环境变量已配置", async () => {
      const providers = new DeliveryProviders(
        fakePrisma({
          enabled: false,
          endpoint: "https://db.example/email",
          config: null,
        }) as never,
      );

      const provider = await providers.resolveForTenant("EMAIL", "tenant-1", {
        EMAIL_GATEWAY_URL: "https://env.example/email",
      });

      expect(provider).toBeNull();
    });

    it("DB 无配置 → 回退环境变量", async () => {
      const providers = new DeliveryProviders(fakePrisma(null) as never);

      const fallback = await providers.resolveForTenant("EMAIL", "tenant-1", {
        EMAIL_GATEWAY_URL: "https://env.example/email",
      });
      const none = await providers.resolveForTenant("EMAIL", "tenant-1", {});

      expect(fallback).not.toBeNull();
      expect(none).toBeNull();
    });
  });
});
