import type { ApiResponse } from "../../services/api/types";
import type {
  PaymentMethod,
  PaymentOrderDto,
} from "../../services/api/w12PatientApi";
import type { ChargeDto } from "../../services/api/registrationApi";

export function mapPayMethod(method: string): PaymentMethod {
  if (method === "WECHAT") return "WECHAT";
  if (method === "ALIPAY") return "ALIPAY";
  if (method === "INSURANCE") return "INSURANCE";
  if (method === "CARD") return "MIXED";
  return "CASH";
}

export interface RegistrationPaymentDeps {
  createFromRegistration: (body: {
    visitId: string;
    patientId?: string;
    patientName?: string;
    amount?: number;
    method?: PaymentMethod;
  }) => Promise<ApiResponse<PaymentOrderDto>>;
  payOrder: (
    id: string,
    body?: { method?: PaymentMethod },
  ) => Promise<ApiResponse<PaymentOrderDto>>;
  recordLedger: (
    visitId: string,
    body: {
      amount?: number;
      method?: string;
      paymentId?: string;
    },
  ) => Promise<ApiResponse<ChargeDto>>;
}

export interface RegistrationPaymentInput {
  visitId: string;
  patientId: string;
  patientName: string;
  amount: number;
  method: string;
}

export type RegistrationPaymentResult =
  | {
      ok: true;
      order: PaymentOrderDto;
      charge: ChargeDto;
    }
  | {
      ok: false;
      stage: "order" | "pay" | "ledger";
      message: string;
      paymentSucceeded: boolean;
    };

export async function settleRegistrationPayment(
  deps: RegistrationPaymentDeps,
  input: RegistrationPaymentInput,
): Promise<RegistrationPaymentResult> {
  const method = mapPayMethod(input.method);
  const orderRes = await deps.createFromRegistration({
    visitId: input.visitId,
    patientId: input.patientId,
    patientName: input.patientName,
    amount: input.amount,
    method,
  });
  if (!orderRes.success || !orderRes.data) {
    return {
      ok: false,
      stage: "order",
      message: orderRes.error?.message ?? "创建支付订单失败",
      paymentSucceeded: false,
    };
  }
  const order = orderRes.data;
  const payRes = await deps.payOrder(order.id, { method });
  if (!payRes.success || !payRes.data) {
    return {
      ok: false,
      stage: "pay",
      message: payRes.error?.message ?? "支付失败",
      paymentSucceeded: false,
    };
  }
  const ledgerRes = await deps.recordLedger(input.visitId, {
    amount: input.amount,
    method: input.method,
    paymentId: order.id,
  });
  if (!ledgerRes.success || !ledgerRes.data) {
    return {
      ok: false,
      stage: "ledger",
      message: ledgerRes.error?.message ?? "账务落账失败",
      paymentSucceeded: true,
    };
  }
  return { ok: true, order: payRes.data, charge: ledgerRes.data };
}

export interface RegistrationPrintInput {
  patientName: string;
  patientId: string;
  documentNo?: string;
  registrationNo: string;
  accessionNumber?: string;
  modality?: string;
  bodyPart?: string;
  registeredAt: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function makeBarcodeDataUrl(text: string): string {
  if (typeof document === "undefined") return "";
  const canvas = document.createElement("canvas");
  canvas.width = 560;
  canvas.height = 140;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  let seed = 0;
  for (let i = 0; i < text.length; i += 1)
    seed = (seed * 31 + text.charCodeAt(i)) >>> 0;
  let x = 20;
  let barIdx = 0;
  while (x < 540) {
    const w = 1 + (((seed >>> (barIdx * 3)) & 7) % 3);
    ctx.fillStyle = barIdx % 2 === 0 ? "black" : "white";
    ctx.fillRect(x, 12, w, 92);
    x += w + 1;
    barIdx += 1;
    if (barIdx > 15) seed = (seed >>> 1) ^ 0x9e3779b9;
  }
  ctx.fillStyle = "black";
  ctx.font = "12px 'Microsoft YaHei', sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(text, canvas.width / 2, 126);
  return canvas.toDataURL("image/png");
}

export function buildRegistrationPrintHtml(
  input: RegistrationPrintInput,
  kind: "wristband" | "barcode",
  title: string,
): string {
  const number = input.accessionNumber || input.registrationNo;
  const barcode = makeBarcodeDataUrl(number);
  const rows: Array<[string, string]> =
    kind === "wristband"
      ? [
          ["姓名", input.patientName],
          ["患者ID", input.patientId],
          ["证件号", input.documentNo ?? "-"],
          ["登记号", input.registrationNo],
          ["检查号", input.accessionNumber ?? "-"],
          ["检查", `${input.modality ?? "-"} ${input.bodyPart ?? ""}`.trim()],
          ["时间", input.registeredAt],
        ]
      : [
          ["姓名", input.patientName],
          ["检查号", input.accessionNumber ?? input.registrationNo],
          ["检查", `${input.modality ?? "-"} ${input.bodyPart ?? ""}`.trim()],
          ["登记号", input.registrationNo],
        ];
  return `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title>
<style>
  body { font-family: 'Microsoft YaHei', sans-serif; margin: 0; padding: 12px; color: black; }
  .label { border: 1px solid black; border-radius: 4px; padding: 10px 12px; width: ${kind === "wristband" ? "300px" : "360px"}; }
  .title { font-weight: bold; font-size: 14px; margin-bottom: 6px; }
  .row { display: flex; justify-content: space-between; font-size: 11px; line-height: 1.5; border-bottom: 1px dotted gray; }
  .row:last-child { border-bottom: 0; }
  .k { color: dimgray; }
  .v { font-weight: 600; text-align: right; }
  .bar { margin-top: 8px; text-align: center; }
  .bar img { max-width: 100%; height: 64px; }
  .num { font-size: 11px; letter-spacing: 1px; }
</style></head><body>
<div class="label">
  <div class="title">${escapeHtml(title)}</div>
  ${rows
    .map(
      ([k, v]) =>
        `<div class="row"><span class="k">${escapeHtml(k)}</span><span class="v">${escapeHtml(v)}</span></div>`,
    )
    .join("")}
  <div class="bar">${barcode ? `<img alt="barcode" src="${barcode}" />` : ""}<div class="num">${escapeHtml(number)}</div></div>
</div>
</body></html>`;
}

export function printRegistrationLabel(
  input: RegistrationPrintInput,
  kind: "wristband" | "barcode",
  title: string,
): boolean {
  if (typeof window === "undefined") return false;
  const win = window.open("", "_blank", "width=440,height=420");
  if (!win) return false;
  win.document.write(buildRegistrationPrintHtml(input, kind, title));
  win.document.close();
  win.focus();
  win.print();
  return true;
}
