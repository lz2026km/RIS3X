import { describe, expect, it, vi } from "vitest";
import {
  mapPayMethod,
  settleRegistrationPayment,
  type RegistrationPaymentDeps,
} from "./registrationFlow";

const order = { id: "PAY-1", orderNo: "PAY202612070001" } as any;
const charge = { visitId: "EXM-1", balance: 0, status: "PAID" } as any;

const makeDeps = (
  overrides: Partial<RegistrationPaymentDeps> = {},
): RegistrationPaymentDeps => ({
  createFromRegistration: vi
    .fn()
    .mockResolvedValue({ success: true, data: order }),
  payOrder: vi.fn().mockResolvedValue({ success: true, data: order }),
  recordLedger: vi.fn().mockResolvedValue({ success: true, data: charge }),
  ...overrides,
});

const input = {
  visitId: "EXM-1",
  patientId: "P1",
  patientName: "张伟",
  amount: 380,
  method: "WECHAT",
};

describe("settleRegistrationPayment", () => {
  it("reports failure at order stage and does not pay or write the ledger", async () => {
    const deps = makeDeps({
      createFromRegistration: vi
        .fn()
        .mockResolvedValue({
          success: false,
          error: { code: "ERR", message: "下单失败" },
        }),
    });
    const r = await settleRegistrationPayment(deps, input);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.stage).toBe("order");
      expect(r.paymentSucceeded).toBe(false);
      expect(r.message).toBe("下单失败");
    }
    expect(deps.payOrder).not.toHaveBeenCalled();
    expect(deps.recordLedger).not.toHaveBeenCalled();
  });

  it("reports failure at pay stage and does not write the ledger", async () => {
    const deps = makeDeps({
      payOrder: vi
        .fn()
        .mockResolvedValue({
          success: false,
          error: { code: "ERR", message: "支付失败" },
        }),
    });
    const r = await settleRegistrationPayment(deps, input);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.stage).toBe("pay");
      expect(r.paymentSucceeded).toBe(false);
    }
    expect(deps.recordLedger).not.toHaveBeenCalled();
  });

  it("reports ledger failure after payment succeeded", async () => {
    const deps = makeDeps({
      recordLedger: vi
        .fn()
        .mockResolvedValue({
          success: false,
          error: { code: "ERR", message: "落账失败" },
        }),
    });
    const r = await settleRegistrationPayment(deps, input);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.stage).toBe("ledger");
      expect(r.paymentSucceeded).toBe(true);
    }
  });

  it("returns success only when order, payment and ledger all succeed", async () => {
    const deps = makeDeps();
    const r = await settleRegistrationPayment(deps, input);
    expect(r.ok).toBe(true);
    expect(deps.createFromRegistration).toHaveBeenCalledWith(
      expect.objectContaining({
        visitId: "EXM-1",
        patientId: "P1",
        patientName: "张伟",
        amount: 380,
        method: "WECHAT",
      }),
    );
    expect(deps.payOrder).toHaveBeenCalledWith("PAY-1", { method: "WECHAT" });
    expect(deps.recordLedger).toHaveBeenCalledWith("EXM-1", {
      amount: 380,
      method: "WECHAT",
      paymentId: "PAY-1",
    });
  });
});

describe("mapPayMethod", () => {
  it("maps UI methods to payment methods", () => {
    expect(mapPayMethod("WECHAT")).toBe("WECHAT");
    expect(mapPayMethod("ALIPAY")).toBe("ALIPAY");
    expect(mapPayMethod("INSURANCE")).toBe("INSURANCE");
    expect(mapPayMethod("CARD")).toBe("MIXED");
    expect(mapPayMethod("CASH")).toBe("CASH");
  });
});
