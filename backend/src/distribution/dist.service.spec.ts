import { DistService } from "./dist.service";
import { DeliveryProviders, DeliveryProvider } from "./delivery.providers";

interface Row {
  id: string;
  tenantId: string;
  reportId: string;
  channel: string;
  target: string;
  recipient: string | null;
  status: string;
  error: string | null;
  retryCount: number;
  sentAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

function matchesWhere(row: Record<string, unknown>, where: any): boolean {
  for (const [key, cond] of Object.entries(where ?? {})) {
    if (key === "OR") {
      if (!(cond as any[]).some((w) => matchesWhere(row, w))) return false;
      continue;
    }
    const value = row[key];
    if (cond && typeof cond === "object" && !(cond instanceof Date)) {
      const c = cond as any;
      if ("in" in c && !c.in.includes(value)) return false;
      if ("lt" in c && !((value as any) < c.lt)) return false;
      if ("lte" in c && !((value as any) <= c.lte)) return false;
      if ("gt" in c && !((value as any) > c.gt)) return false;
    } else if (value !== cond) {
      return false;
    }
  }
  return true;
}

function applyData(row: Record<string, unknown>, data: any): void {
  for (const [key, val] of Object.entries(data ?? {})) {
    if (val && typeof val === "object" && "increment" in (val as any)) {
      row[key] = ((row[key] as number) ?? 0) + (val as any).increment;
    } else {
      row[key] = val;
    }
  }
  row["updatedAt"] = new Date();
}

function makePrisma(initial: Row[]) {
  const store: any[] = initial.map((r) => ({ ...r }));
  const audits: any[] = [];
  const prisma: any = {
    distTask: {
      findMany: jest.fn(async ({ where, take }: any) =>
        store
          .filter((r) => matchesWhere(r, where))
          .slice(0, take ?? store.length),
      ),
      updateMany: jest.fn(async ({ where, data }: any) => {
        const targets = store.filter((r) => matchesWhere(r, where));
        for (const target of targets) applyData(target, data);
        return { count: targets.length };
      }),
      findFirst: jest.fn(
        async ({ where }: any) =>
          store.find((r) => matchesWhere(r, where)) ?? null,
      ),
      create: jest.fn(async ({ data }: any) => {
        const row: Row = {
          id: `task-${store.length + 1}`,
          target: "",
          recipient: null,
          status: "pending",
          error: null,
          retryCount: 0,
          sentAt: null,
          createdAt: new Date(),
          updatedAt: new Date(),
          ...data,
        };
        store.push(row);
        return row;
      }),
      update: jest.fn(async ({ where, data }: any) => {
        const row = store.find((r) => r.id === where.id);
        applyData(row, data);
        return row;
      }),
      groupBy: jest.fn(async () => []),
    },
    auditLog: {
      create: jest.fn(async ({ data }: any) => {
        const entry = {
          id: `audit-${audits.length + 1}`,
          createdAt: new Date(),
          ...data,
        };
        audits.push(entry);
        return entry;
      }),
      findMany: jest.fn(async ({ where, take }: any) =>
        audits
          .filter((a) => matchesWhere(a, where))
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
          .slice(0, take ?? audits.length),
      ),
    },
  };
  return { prisma, store, audits };
}

function makeProviders(provider: DeliveryProvider | null): DeliveryProviders {
  return {
    resolve: jest.fn(() => provider),
    resolveForTenant: jest.fn(async () => provider),
    isConfigured: jest.fn(() => Boolean(provider)),
  } as unknown as DeliveryProviders;
}

let seq = 0;
function task(overrides: Partial<Row> = {}): Row {
  return {
    id: `task-${++seq}`,
    tenantId: "default",
    reportId: "rep-1",
    channel: "EMAIL",
    target: "patient@example.com",
    recipient: "患者A",
    status: "pending",
    error: null,
    retryCount: 0,
    sentAt: null,
    createdAt: new Date("2026-01-01T00:00:00Z"),
    updatedAt: new Date("2026-01-01T00:00:00Z"),
    ...overrides,
  };
}

const ENV_KEYS = ["DIST_MAX_ATTEMPTS", "DIST_RETRY_BACKOFF_MS"];
let savedEnv: Record<string, string | undefined> = {};

beforeEach(() => {
  seq = 0;
  savedEnv = {};
  for (const key of ENV_KEYS) savedEnv[key] = process.env[key];
  process.env["DIST_MAX_ATTEMPTS"] = "3";
  process.env["DIST_RETRY_BACKOFF_MS"] = "60000";
});

afterEach(() => {
  for (const key of ENV_KEYS) {
    if (savedEnv[key] === undefined) delete process.env[key];
    else process.env[key] = savedEnv[key];
  }
});

describe("DistService delivery worker", () => {
  it("无网关配置 → FAILED + NO_GATEWAY_CONFIGURED, 绝不标记 SENT", async () => {
    const { prisma, store, audits } = makePrisma([task()]);
    const svc = new DistService(prisma, makeProviders(null));

    const res = await svc.processDueTasks({ now: new Date() });

    expect(res.sent).toBe(0);
    expect(res.failed).toBe(1);
    expect(store[0].status).toBe("failed");
    expect(store[0].error).toBe("NO_GATEWAY_CONFIGURED");
    expect(store[0].sentAt).toBeNull();
    expect(store[0].retryCount).toBe(1);
    expect(audits[0].detail).toEqual(
      expect.objectContaining({
        outcome: "FAILED",
        failureReason: "NO_GATEWAY_CONFIGURED",
        receiptStatus: "UNKNOWN",
      }),
    );
  });

  it("网关成功 → SENT + sentAt + provider messageId/receipt 持久化到审计", async () => {
    const send = jest.fn().mockResolvedValue({
      ok: true,
      provider: "http:EMAIL",
      providerMessageId: "msg-1",
      receiptStatus: "ACCEPTED",
    });
    const { prisma, store, audits } = makePrisma([task()]);
    const svc = new DistService(
      prisma,
      makeProviders({ name: "http:EMAIL", send }),
    );
    const now = new Date();

    const res = await svc.processDueTasks({ now });

    expect(send).toHaveBeenCalledTimes(1);
    expect(res.sent).toBe(1);
    expect(store[0].status).toBe("sent");
    expect(store[0].sentAt).toEqual(now);
    expect(store[0].error).toBeNull();
    expect(audits[0].detail).toEqual(
      expect.objectContaining({
        outcome: "SENT",
        providerMessageId: "msg-1",
        receiptStatus: "ACCEPTED",
      }),
    );
  });

  it("网关失败 → FAILED, 指数退避到期后才重试, 成功后不再重发", async () => {
    const send = jest
      .fn()
      .mockResolvedValueOnce({ ok: false, error: "GATEWAY_DOWN" })
      .mockResolvedValueOnce({
        ok: true,
        providerMessageId: "msg-2",
        receiptStatus: "DELIVERED",
      });
    const { prisma, store } = makePrisma([task()]);
    const svc = new DistService(prisma, makeProviders({ name: "fake", send }));
    const t0 = new Date();

    const first = await svc.processDueTasks({ now: t0 });
    expect(first.failed).toBe(1);
    expect(store[0].status).toBe("failed");
    expect(store[0].retryCount).toBe(1);

    const tooEarly = await svc.processDueTasks({
      now: new Date(t0.getTime() + 1_000),
    });
    expect(tooEarly.processed).toBe(0);
    expect(send).toHaveBeenCalledTimes(1);

    const retried = await svc.processDueTasks({
      now: new Date(t0.getTime() + 61_000),
    });
    expect(retried.sent).toBe(1);
    expect(send).toHaveBeenCalledTimes(2);
    expect(store[0].status).toBe("sent");

    const afterSent = await svc.processDueTasks({
      now: new Date(t0.getTime() + 10 * 60_000),
    });
    expect(afterSent.processed).toBe(0);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it("达到最大重试次数后不再尝试", async () => {
    const send = jest.fn().mockResolvedValue({ ok: false, error: "DOWN" });
    const { prisma, store } = makePrisma([task()]);
    const svc = new DistService(prisma, makeProviders({ name: "fake", send }));
    let now = new Date();

    await svc.processDueTasks({ now });
    now = new Date(now.getTime() + 61_000);
    await svc.processDueTasks({ now });
    now = new Date(now.getTime() + 121_000);
    await svc.processDueTasks({ now });

    expect(store[0].retryCount).toBe(3);
    const capped = await svc.processDueTasks({
      now: new Date(now.getTime() + 60 * 60_000),
    });
    expect(capped.processed).toBe(0);
    expect(send).toHaveBeenCalledTimes(3);
    expect(store[0].status).toBe("failed");
  });

  it("并发处理同一任务只投递一次 (乐观锁幂等)", async () => {
    const send = jest
      .fn()
      .mockResolvedValue({ ok: true, providerMessageId: "once" });
    const { prisma } = makePrisma([task()]);
    const svc = new DistService(prisma, makeProviders({ name: "fake", send }));
    const now = new Date();

    const [a, b] = await Promise.all([
      svc.processDueTasks({ now }),
      svc.processDueTasks({ now }),
    ]);

    expect(send).toHaveBeenCalledTimes(1);
    expect(a.processed + b.processed).toBe(1);
  });

  it("processBatch 仅处理当前租户; processDueTasks 跨租户", async () => {
    const send = jest.fn().mockResolvedValue({ ok: true });
    const { prisma, store } = makePrisma([
      task({ tenantId: "default" }),
      task({ tenantId: "tenant-2" }),
    ]);
    const svc = new DistService(prisma, makeProviders({ name: "fake", send }));

    const scoped = await svc.processBatch();
    expect(scoped.data.sent).toBe(1);
    expect(
      store.filter((r) => r.status === "sent").map((r) => r.tenantId),
    ).toEqual(["default"]);

    const global = await svc.processDueTasks();
    expect(global.sent).toBe(1);
    expect(
      store
        .filter((r) => r.status === "sent")
        .map((r) => r.tenantId)
        .sort(),
    ).toEqual(["default", "tenant-2"]);
  });

  it("queued 状态同样被消费", async () => {
    const send = jest.fn().mockResolvedValue({ ok: true });
    const { prisma, store } = makePrisma([task({ status: "queued" })]);
    const svc = new DistService(prisma, makeProviders({ name: "fake", send }));

    const res = await svc.processDueTasks();

    expect(res.sent).toBe(1);
    expect(store[0].status).toBe("sent");
  });

  it("卡在 sending 超过 15 分钟的任务可被重新认领", async () => {
    const send = jest.fn().mockResolvedValue({ ok: true });
    const { prisma, store } = makePrisma([
      task({
        status: "sending",
        updatedAt: new Date(Date.now() - 20 * 60_000),
      }),
    ]);
    const svc = new DistService(prisma, makeProviders({ name: "fake", send }));

    const res = await svc.processDueTasks();

    expect(res.sent).toBe(1);
    expect(store[0].status).toBe("sent");
  });

  it("retryTask 重置为 pending 并清理 sentAt/error", async () => {
    const { prisma, store } = makePrisma([
      task({
        status: "failed",
        error: "DOWN",
        sentAt: new Date(),
        retryCount: 1,
      }),
    ]);
    const svc = new DistService(prisma, makeProviders(null));

    const res = await svc.retryTask(store[0].id);

    expect(res.data.status).toBe("pending");
    expect(res.data.error).toBeNull();
    expect(res.data.sentAt).toBeNull();
    expect(store[0].retryCount).toBe(2);
  });

  it("getReceipt: 无回执来源 → UNKNOWN; 有投递审计 → 返回真实 messageId", async () => {
    const send = jest.fn().mockResolvedValue({
      ok: true,
      provider: "http:SMS",
      providerMessageId: "sms-9",
      receiptStatus: "DELIVERED",
    });
    const { prisma, store } = makePrisma([task({ channel: "SMS" })]);
    const svc = new DistService(
      prisma,
      makeProviders({ name: "http:SMS", send }),
    );

    const before = await svc.getReceipt(store[0].id);
    expect(before.data.receiptStatus).toBe("UNKNOWN");
    expect(before.data.providerMessageId).toBeNull();

    await svc.processDueTasks({ now: new Date() });
    const after = await svc.getReceipt(store[0].id);
    expect(after.data.receiptStatus).toBe("DELIVERED");
    expect(after.data.providerMessageId).toBe("sms-9");
    expect(after.data.provider).toBe("http:SMS");
  });
});

// [v3.0.6.21-4A] 渠道配置真实读写
describe("DistService channel configs", () => {
  function makeConfigPrisma() {
    const rows: any[] = [];
    const prisma: any = {
      distributionChannelConfig: {
        findMany: jest.fn(async ({ where }: any) =>
          rows.filter((r) => r.tenantId === where.tenantId),
        ),
        upsert: jest.fn(async ({ where, create, update }: any) => {
          const key = where.tenantId_channel;
          const existing = rows.find(
            (r) => r.tenantId === key.tenantId && r.channel === key.channel,
          );
          if (existing) {
            Object.assign(existing, update, { updatedAt: new Date() });
            return existing;
          }
          const row = {
            id: `cfg-${rows.length + 1}`,
            updatedAt: new Date(),
            ...create,
          };
          rows.push(row);
          return row;
        }),
      },
      distTask: { groupBy: jest.fn(async () => []) },
    };
    return { prisma, rows };
  }

  it("默认返回六个渠道: source=default 且未启用", async () => {
    const { prisma } = makeConfigPrisma();
    const svc = new DistService(prisma, makeProviders(null));

    const res = await svc.listChannelConfigs();

    expect(res.data.map((c) => c.channel)).toEqual([
      "PRINT",
      "EMAIL",
      "SMS",
      "HIS",
      "PORTAL",
      "WECHAT",
    ]);
    expect(res.data.every((c) => c.enabled === false)).toBe(true);
    expect(res.data.every((c) => c.source === "default")).toBe(true);
  });

  it("更新渠道配置: 按 tenantId+channel upsert 并返回真实值", async () => {
    const { prisma, rows } = makeConfigPrisma();
    const svc = new DistService(prisma, makeProviders(null));

    const res = await svc.updateChannelConfig(
      "email",
      {
        enabled: true,
        endpoint: "https://mail.example/send",
        config: { token: "t-1", timeoutMs: 3000 },
      },
      "u-admin",
    );

    expect(res.data.channel).toBe("EMAIL");
    expect(res.data.enabled).toBe(true);
    expect(res.data.endpoint).toBe("https://mail.example/send");
    expect(res.data.config).toEqual({ token: "t-1", timeoutMs: 3000 });
    expect(res.data.source).toBe("db");
    expect(rows[0]).toEqual(
      expect.objectContaining({
        tenantId: "default",
        channel: "EMAIL",
        updatedBy: "u-admin",
      }),
    );

    const listed = await svc.listChannelConfigs();
    expect(listed.data.find((c) => c.channel === "EMAIL")?.enabled).toBe(true);
  });

  it("非法渠道 → BadRequest", async () => {
    const { prisma } = makeConfigPrisma();
    const svc = new DistService(prisma, makeProviders(null));

    await expect(
      svc.updateChannelConfig("FAX", { enabled: true }, "u-admin"),
    ).rejects.toThrow("不支持的渠道");
  });
});
