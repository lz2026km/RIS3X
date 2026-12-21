// [v3.0.6.18-3] 通知网关: 无配置/网关错误如实失败, 成功时保留 provider 真实 ID

import { afterEach, describe, expect, it, vi } from "vitest";
import { HttpSmsGateway, sendSmsViaGateway } from "../SmsGateway";
import { HttpVoiceGateway, sendVoiceViaGateway } from "../VoiceGateway";

const smsProvider = {
  id: "sms-test",
  kind: "sms" as const,
  enabled: true,
  health: "healthy" as const,
  pricing: { smsDomestic: 0.04 },
};

const voiceProvider = {
  id: "voice-test",
  kind: "voice" as const,
  enabled: true,
  health: "healthy" as const,
  pricing: { voicePerMin: 0.5 },
};

function mockResponse(status: number, body: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => (typeof body === "string" ? body : JSON.stringify(body)),
  } as unknown as Response;
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("SMS gateway", () => {
  it("fails honestly when no gateway is configured", async () => {
    const result = await sendSmsViaGateway({
      recipients: [{ phone: "13800000000" }],
      content: "危急值通知",
    });
    expect(result).toMatchObject({
      status: "FAILED",
      channel: "SMS",
      failureReason: "NO_GATEWAY_CONFIGURED",
    });
    expect(result.messageId).toBeUndefined();
  });

  it("fails when the gateway returns 500", async () => {
    vi.stubEnv("VITE_SMS_GATEWAY_URL", "https://sms.test/send");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(mockResponse(500, "gateway exploded")),
    );
    const result = await sendSmsViaGateway({
      recipients: [{ phone: "13800000000" }],
      content: "危急值通知",
    });
    expect(result.status).toBe("FAILED");
    expect(result.failureReason).toBe("GATEWAY_HTTP_500");
    expect(result.providerResponse).toBe("gateway exploded");
  });

  it("posts to the gateway and keeps the real messageId on 200", async () => {
    vi.stubEnv("VITE_SMS_GATEWAY_URL", "https://sms.test/send");
    vi.stubEnv("VITE_SMS_GATEWAY_TOKEN", "gateway-token");
    const fetchMock = vi
      .fn()
      .mockResolvedValue(mockResponse(200, { messageId: "MSG-REAL-9" }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await sendSmsViaGateway({
      recipients: [{ phone: "13800000000" }],
      content: "危急值通知",
    });

    expect(result).toMatchObject({
      status: "SENT",
      channel: "SMS",
      messageId: "MSG-REAL-9",
    });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://sms.test/send");
    expect(init.method).toBe("POST");
    expect((init.headers as Record<string, string>).Authorization).toBe(
      "Bearer gateway-token",
    );
  });

  it("never fabricates success with randomness", async () => {
    const random = vi.spyOn(Math, "random");
    vi.stubEnv("VITE_SMS_GATEWAY_URL", "https://sms.test/send");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(mockResponse(200, { messageId: "m-1" })),
    );
    const gateway = new HttpSmsGateway(smsProvider);
    const result = await gateway.send({
      recipients: [{ phone: "13800000000" }],
      content: "x",
    });
    expect(result.success).toBe(true);
    expect(result.messageId).toBe("m-1");
    expect(random).not.toHaveBeenCalled();
    random.mockRestore();
  });

  it("returns a failed SendResult without gateway config", async () => {
    const gateway = new HttpSmsGateway(smsProvider);
    const result = await gateway.send({
      recipients: [{ phone: "13800000000" }],
      content: "x",
    });
    expect(result.success).toBe(false);
    expect(result.failureReason).toBe("NO_GATEWAY_CONFIGURED");
    expect(result.providerMessageId).toBeUndefined();
  });
});

describe("Voice gateway", () => {
  it("fails honestly when no gateway is configured", async () => {
    const result = await sendVoiceViaGateway({
      recipients: [{ phone: "13800000000" }],
      text: "危急值语音通知",
    });
    expect(result).toMatchObject({
      status: "FAILED",
      channel: "VOICE",
      failureReason: "NO_GATEWAY_CONFIGURED",
    });
    expect(result.recordingUrl).toBeUndefined();
  });

  it("fails when the gateway returns 500", async () => {
    vi.stubEnv("VITE_VOICE_GATEWAY_URL", "https://voice.test/call");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(mockResponse(500, { error: "boom" })),
    );
    const result = await sendVoiceViaGateway({
      recipients: [{ phone: "13800000000" }],
      text: "x",
    });
    expect(result.status).toBe("FAILED");
    expect(result.failureReason).toBe("GATEWAY_HTTP_500");
    expect(result.recordingUrl).toBeUndefined();
  });

  it("parses provider callId and recordingUrl from a real 200 response", async () => {
    vi.stubEnv("VITE_VOICE_GATEWAY_URL", "https://voice.test/call");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        mockResponse(200, {
          callId: "CALL-1",
          recordingUrl: "https://cdn.test/recordings/CALL-1.wav",
        }),
      ),
    );
    const result = await sendVoiceViaGateway({
      recipients: [{ phone: "13800000000" }],
      text: "x",
    });
    expect(result).toMatchObject({
      status: "SENT",
      callId: "CALL-1",
      recordingUrl: "https://cdn.test/recordings/CALL-1.wav",
    });
  });

  it("leaves recordingUrl undefined when provider returns none (never mock://)", async () => {
    vi.stubEnv("VITE_VOICE_GATEWAY_URL", "https://voice.test/call");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(mockResponse(200, { CallSid: "CALL-2" })),
    );
    const gateway = new HttpVoiceGateway(voiceProvider);
    const result = await gateway.call({
      recipients: [{ phone: "13800000000" }],
      text: "x",
    });
    expect(result.success).toBe(true);
    expect(result.providerMessageId).toBe("CALL-2");
    expect(result.recordingUrl).toBeUndefined();
    const status = await gateway.queryCall("CALL-2");
    expect(status.status).toBe("initiated");
    expect(status.recordingUrl).toBeUndefined();
    expect(JSON.stringify(status)).not.toContain("mock://");
  });

  it("never returns a mock:// recording address", async () => {
    vi.stubEnv("VITE_VOICE_GATEWAY_URL", "https://voice.test/call");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        mockResponse(200, {
          callId: "CALL-4",
          recordingUrl: "mock://voice-test/CALL-4.wav",
        }),
      ),
    );
    const result = await sendVoiceViaGateway({
      recipients: [{ phone: "13800000000" }],
      text: "x",
    });
    expect(result.status).toBe("SENT");
    expect(result.callId).toBe("CALL-4");
    expect(result.recordingUrl).toBeUndefined();
  });

  it("never fabricates a recording address with randomness", async () => {
    const random = vi.spyOn(Math, "random");
    vi.stubEnv("VITE_VOICE_GATEWAY_URL", "https://voice.test/call");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(mockResponse(200, { callId: "CALL-3" })),
    );
    await sendVoiceViaGateway({
      recipients: [{ phone: "13800000000" }],
      text: "x",
    });
    expect(random).not.toHaveBeenCalled();
    random.mockRestore();
  });
});
